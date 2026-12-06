
import { DomainError } from "../domain/errors.js";
import { searchEvents as filterEvents } from "../domain/eventSearch.js";

// Coordinate event-related operations and enforce event ownership.
export function createEventService(repository) {
  if (
    !repository ||
    typeof repository.createEvent !== "function" ||
     typeof repository.updateEvent !== "function" ||
    typeof repository.createTier !== "function" ||
    typeof repository.publishEvent !== "function" ||
    typeof repository.unpublishEvent !== "function" ||
    typeof repository.listEventSummaries !== "function" ||
    typeof repository.findEventById !== "function" ||
    typeof repository.listEventsByOrganizerId !== "function" ||
    typeof repository.listBookingsByEventId !== "function" ||
    typeof repository.listTiersByEventId !== "function"
  ) {
    throw new TypeError("A valid event repository is required.");
  }

  // Verify that the event exists and belongs to this organizer.
  async function findOwnedEvent(eventId, organizerId) {
    const event = await repository.findEventById(eventId);

    if (!event) {
      throw new DomainError("NOT_FOUND", "Event not found.");
    }

    if (event.organizerId !== organizerId) {
      throw new DomainError(
        "FORBIDDEN",
        "You cannot modify an event you do not own."
      );
    }

    return event;
  }

  return {
    // Ownership comes from the authenticated user, not request data.
    async createEvent(details, organizerId) {
      return repository.createEvent(details, organizerId);
    },

    // Only the owner can edit an event, and only while it is a draft.
    async updateEvent(eventId, details, organizerId) {
      const existingEvent = await findOwnedEvent(eventId, organizerId);

      if (existingEvent.status !== "draft") {
        throw new DomainError(
          "INVALID_STATE",
          "Only draft events can be edited."
        );
      }

      return repository.updateEvent(eventId, details);
    },

    // Only the event's owner can add ticket tiers.
    async addTier(eventId, details, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.createTier(eventId, details);
    },

    // Only the event's owner can publish it.
    async publishEvent(eventId, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.publishEvent(eventId);
    },

    // Only the event's owner can unpublish it
    async unpublishEvent(eventId, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.unpublishEvent(eventId);
    },

    // Return events belonging to one organizer.
    async listOrganizerEvents(organizerId) {
      const events = await repository.listEventsByOrganizerId(organizerId);

      return Promise.all(
        events.map(async (event) => ({
          ...event,
          tiers: await repository.listTiersByEventId(event.id),
        }))
      );
    },

    // Return sales statistics for events owned by this organizer.
    async getOrganizerSales(organizerId) {
      const events = await repository.listEventsByOrganizerId(organizerId);

      return Promise.all(events.map(async (event) => {
        const tiers = await repository.listTiersByEventId(event.id);
        const bookings = await repository.listBookingsByEventId(event.id);

        const capacity = tiers.reduce((sum, tier) => sum + tier.capacity, 0);

        const ticketsSold = bookings
          .filter((booking) => ["paid", "checked_in"].includes(booking.status))
          .reduce((sum, booking) => sum + booking.quantity, 0);

        const checkedInCount = bookings
          .filter((booking) => booking.status === "checked_in")
          .reduce((sum, booking) => sum + booking.quantity, 0);

        const revenueCents = bookings
          .filter((booking) =>
            ["paid", "checked_in", "refunded"].includes(booking.status)
          )
          .reduce(
            (sum, booking) =>
              sum + Math.max(
                0,
                booking.amountCents - (booking.refundAmountCents || 0)
              ),
            0
          );

        return {
          eventId: event.id,
          title: event.title,
          category: event.category || "Other",
          ticketsSold,
          revenueCents,
          capacity,
          fillRate: capacity
            ? Math.round((ticketsSold / capacity) * 100)
            : 0,
          checkedInCount,
        };
      }));
    },

    // Return a published event together with its ticket tiers.
    async getPublishedEvent(eventId) {
      const event = await repository.findEventById(eventId);

      if (!event || event.status !== "published") {
        throw new DomainError("NOT_FOUND", "Event not found.");
      }

      const tiers = await repository.listTiersByEventId(eventId);

      return {
        ...event,
        tiers,
      };
    },

    // Public event search remains available without authentication.
    async searchEvents(options = {}) {
      const summaries = await repository.listEventSummaries({
        publishedOnly: true,
      });

      return filterEvents(summaries, options);
    },
  };
}
