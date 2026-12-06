import { DomainError } from "../domain/errors.js";
import {
  createStore,
  createEvent as createDomainEvent,
  addTier as addDomainTier,
  publishEvent as publishDomainEvent,
  unpublishEvent as unpublishDomainEvent,
  listEventSummaries,
  createPendingBooking as createDomainPendingBooking,
  updateEvent as updateDomainEvent
} from "../domain/inventory.js";

// Create an isolated in-memory repository.
export function createMemoryRepository() {
  const store = createStore();
  const users = new Map();
  const usersByEmail = new Map();

  // Store staff-to-event assignments for in-memory tests.
  const staffEventAssignments = new Map();

  return {
    // -------------------------
    // Users
    // -------------------------

    async createUser(user) {
      const normalizedEmail = user.email.trim().toLowerCase();

      if (usersByEmail.has(normalizedEmail)) {
        throw new DomainError("EMAIL_TAKEN", "Email is already registered.");
      }

      const savedUser = {
        id: user.id,
        email: normalizedEmail,
        name: user.name ?? null,
        passwordHash: user.passwordHash,
        role: user.role,
        createdAt: user.createdAt ?? new Date().toISOString(),
      };

      users.set(savedUser.id, savedUser);
      usersByEmail.set(normalizedEmail, savedUser.id);

      return { ...savedUser };
    },

    async findUserByEmail(email) {
      const userId = usersByEmail.get(email.trim().toLowerCase());

      return userId ? { ...users.get(userId) } : null;
    },

    async findUserById(userId) {
      const user = users.get(userId);

      return user ? { ...user } : null;
    },

    // Replace a user's stored password hash.
    async updateUserPassword(userId, passwordHash) {
      const user = users.get(userId);

      if (!user) {
        return null;
      }

      const updatedUser = {
        ...user,
        passwordHash,
      };

      users.set(userId, updatedUser);

      return { ...updatedUser };
    },

    // -------------------------
    // Staff assignments
    // -------------------------

    async createStaffAssignment(assignment) {
      const key = `${assignment.staffId}:${assignment.eventId}`;

      if (staffEventAssignments.has(key)) {
        throw new DomainError(
          "STAFF_ALREADY_ASSIGNED",
          "This staff member is already assigned to the event."
        );
      }

      const savedAssignment = {
        id: assignment.id,
        staffId: assignment.staffId,
        eventId: assignment.eventId,
        organizerId: assignment.organizerId,
        createdAt: new Date().toISOString(),
      };

      staffEventAssignments.set(key, savedAssignment);

      return { ...savedAssignment };
    },

    async isStaffAssignedToEvent(staffId, eventId) {
      const key = `${staffId}:${eventId}`;

      return staffEventAssignments.has(key);
    },

    // -------------------------
    // Events
    // -------------------------

    async createEvent(details, organizerId = null) {
      const event = createDomainEvent(store, details);

      // Ownership is supplied by the authenticated application,
      // never by the event details submitted by the client.
      event.organizerId = organizerId;

      return event;
    },

    async findEventById(eventId) {
      return store.events.get(eventId) ?? null;
    },

    async listEvents() {
      return [...store.events.values()];
    },

    async listEventsByOrganizerId(organizerId) {
      return [...store.events.values()].filter(
        (event) => event.organizerId === organizerId
      );
    },

    // Update an existing draft event.
    async updateEvent(eventId, details) {
      return updateDomainEvent(store, eventId, details);
    },

    async publishEvent(eventId) {
      return publishDomainEvent(store, eventId);
    },

    async unpublishEvent(eventId) {
      return unpublishDomainEvent(store, eventId);
},

    async listEventSummaries(options = {}) {
      return listEventSummaries(store, options);
    },

    // -------------------------
    // Ticket tiers
    // -------------------------

    async createTier(eventId, details) {
      return addDomainTier(store, eventId, details);
    },

    async findTierById(tierId) {
      return store.tiers.get(tierId) ?? null;
    },

    async listTiersByEventId(eventId) {
      return [...store.tiers.values()].filter(
        (tier) => tier.eventId === eventId
      );
    },

    // -------------------------
    // Bookings
    // -------------------------

    async createBooking(booking) {
      store.bookings.set(booking.id, booking);
      store.bookingsByReference.set(booking.reference, booking.id);

      return booking;
    },

    async createPendingBooking(tierId, quantity, userId) {
      return createDomainPendingBooking(
        store,
        tierId,
        quantity,
        userId
      );
    },


    async listExpiredPendingBookings(cutoff) {
      const cutoffTime = new Date(cutoff).getTime();

      return [...store.bookings.values()]
        .filter(
          (booking) =>
            booking.status === "pending" &&
            booking.createdAt &&
            new Date(booking.createdAt).getTime() <= cutoffTime
        )
        .map((booking) => ({ ...booking }));
    },

    async listBookingsByUserId(userId) {
      return [...store.bookings.values()].filter(
        (booking) => booking.userId === userId
      );
    },

    async listBookingsByEventId(eventId) {
      const tierIds = new Set(
        [...store.tiers.values()]
          .filter((tier) => tier.eventId === eventId)
          .map((tier) => tier.id)
      );

      return [...store.bookings.values()].filter(
        (booking) => tierIds.has(booking.tierId)
      );
    },

        async cancelBookingAndReleaseSeats(
          bookingId,
          expectedStatus = "pending",
          refundAmountCents = 0,
          cancelledAt = new Date().toISOString()
        ) {
          const booking = store.bookings.get(bookingId);

          if (!booking) {
            throw new DomainError("NOT_FOUND", "Booking not found.");
          }

          if (booking.status !== expectedStatus) {
            throw new DomainError(
              "INVALID_TRANSITION",
              "This booking can no longer be cancelled."
            );
          }

          const tier = store.tiers.get(booking.tierId);

          if (!tier) {
            throw new DomainError("NOT_FOUND", "Ticket tier not found.");
          }

          // Change status before releasing seats.
          booking.status = refundAmountCents > 0 ? "refunded" : "cancelled";
          booking.refundAmountCents = refundAmountCents;
          booking.cancelledAt = cancelledAt;

          tier.sold -= booking.quantity;

          return { ...booking };
        },

        async cancelPendingBooking(bookingId) {
          return this.cancelBookingAndReleaseSeats(bookingId);
        },

     // -------------------------
    // Waitlist
    // -------------------------

    async createWaitlistEntry(entry) {
      const tier = store.tiers.get(entry.tierId);

      if (!tier) {
        throw new DomainError("NOT_FOUND", "Ticket tier not found.");
      }

      if (tier.sold < tier.capacity) {
        throw new DomainError(
          "NOT_SOLD_OUT",
          "This ticket tier still has available seats."
        );
      }

      const duplicate = [...store.waitlists.values()].some(
        (item) =>
          item.tierId === entry.tierId &&
          item.userId === entry.userId &&
          ["waiting", "offered"].includes(item.status)
      );

      if (duplicate) {
        throw new DomainError(
          "ALREADY_ON_WAITLIST",
          "You are already on this waitlist."
        );
      }

      const savedEntry = {
        ...entry,
        status: "waiting",
        createdAt: entry.createdAt ?? new Date().toISOString(),
      };

      store.waitlists.set(savedEntry.id, savedEntry);

      return { ...savedEntry };
    },

    async listWaitingEntries(tierId) {
      return [...store.waitlists.values()]
        .filter(
          (entry) =>
            entry.tierId === tierId &&
            entry.status === "waiting"
        )
        .sort(
          (a, b) =>
            new Date(a.createdAt) - new Date(b.createdAt)
        )
        .map((entry) => ({ ...entry }));
    },

    async createWaitlistOffer(offer, { reserveSeats = true } = {}) {
      const entry = store.waitlists.get(offer.waitlistEntryId);
      const tier = store.tiers.get(offer.tierId);

      if (!entry || entry.status !== "waiting") {
        throw new DomainError(
          "INVALID_TRANSITION",
          "Waitlist entry is no longer waiting."
        );
      }

      if (
        !tier ||
        (reserveSeats && tier.capacity - tier.sold < offer.quantity)
      ) {
        throw new DomainError(
          "SOLD_OUT",
          "Not enough seats are available for this offer."
        );
      }

      // Reserve seats only for the first offer.
      // Passing an expired offer to another attendee keeps the existing reservation.
      if (reserveSeats) {
        if (tier.capacity - tier.sold < offer.quantity) {
          throw new DomainError(
            "SOLD_OUT",
            "Not enough seats are available for this offer."
          );
        }

        tier.sold += offer.quantity;
      }

      const savedOffer = {
        ...offer,
        status: "active",
        createdAt: offer.createdAt ?? new Date().toISOString(),
      };

      entry.status = "offered";
      store.waitlistOffers.set(savedOffer.id, savedOffer);

      return { ...savedOffer };
    },

    async findWaitlistEntryById(entryId) {
      const entry = store.waitlists.get(entryId);
      return entry ? { ...entry } : null;
    },

    async listExpiredWaitlistOffers(now) {
      return [...store.waitlistOffers.values()]
        .filter(
          (offer) =>
            offer.status === "active" &&
            new Date(offer.expiresAt).getTime() <= new Date(now).getTime()
        )
        .sort(
          (a, b) =>
            new Date(a.expiresAt).getTime() -
            new Date(b.expiresAt).getTime()
        )
        .map((offer) => ({ ...offer }));
    },


    async findWaitlistOffer(offerId) {
      const offer = store.waitlistOffers.get(offerId);
      return offer ? { ...offer } : null;
    },

    async listActiveWaitlistOffers(userId) {
      return [...store.waitlistOffers.values()]
        .filter((offer) => {
          const entry = store.waitlists.get(offer.waitlistEntryId);

          return (
            offer.status === "active" &&
            entry &&
            entry.userId === userId
          );
        })
        .sort(
          (a, b) =>
            new Date(a.expiresAt).getTime() -
            new Date(b.expiresAt).getTime()
        )
        .map((offer) => ({ ...offer }));
    },

    async updateWaitlistOffer(offerId, updates) {
      const offer = store.waitlistOffers.get(offerId);

      if (!offer) {
        throw new DomainError("NOT_FOUND", "Waitlist offer not found.");
      }

      if (offer.status !== "active") {
        throw new DomainError(
          "INVALID_TRANSITION",
          "This offer is no longer active."
        );
      }

      Object.assign(offer, updates);

      return { ...offer };
    },

    async updateWaitlistEntry(entryId, updates) {
      const entry = store.waitlists.get(entryId);

      if (!entry) {
        throw new DomainError("NOT_FOUND", "Waitlist entry not found.");
      }

      Object.assign(entry, updates);

      return { ...entry };
    },

    async acceptWaitlistOffer(offerId, booking) {
      const offer = store.waitlistOffers.get(offerId);

      if (!offer || offer.status !== "active") {
        throw new DomainError(
          "OFFER_EXPIRED",
          "This waitlist offer is no longer active."
        );
      }

      const entry = store.waitlists.get(offer.waitlistEntryId);

      if (!entry || entry.status !== "offered") {
        throw new DomainError(
          "INVALID_TRANSITION",
          "This waitlist entry cannot be accepted."
        );
      }

      // Seats are already reserved. Do not increment tier.sold again.
      offer.status = "accepted";
      entry.status = "accepted";

      store.bookings.set(booking.id, booking);
      store.bookingsByReference.set(booking.reference, booking.id);

      return { ...booking };
    },

    async releaseReservedSeats(tierId, quantity) {
      const tier = store.tiers.get(tierId);

      if (!tier || tier.sold < quantity) {
        throw new DomainError(
          "INVENTORY_ERROR",
          "Could not release reserved seats."
        );
      }

      tier.sold -= quantity;

      return { ...tier };
    },

    async findBookingByReference(reference) {
      const bookingId = store.bookingsByReference.get(reference);

      if (!bookingId) {
        return null;
      }

      return store.bookings.get(bookingId) ?? null;
    },

    async saveBooking(booking) {
      store.bookings.set(booking.id, booking);
      store.bookingsByReference.set(booking.reference, booking.id);

      return booking;
    },

    async checkInBooking(bookingId, staffId, checkedInAt) {
      const booking = store.bookings.get(bookingId);

      if (!booking || booking.status !== "paid") {
        throw new DomainError(
          "ALREADY_CHECKED_IN",
          "This ticket has already been checked in or is not eligible."
        );
      }

      booking.status = "checked_in";
      booking.checkedInAt = checkedInAt;
      booking.checkedInBy = staffId;

      return { ...booking };
    },
  };
}