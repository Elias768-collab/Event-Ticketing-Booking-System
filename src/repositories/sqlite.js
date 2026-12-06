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

// Convert database user fields to the application's naming convention.
function mapUser(row) {
    if (!row) return null;

    return {
        id: row.id,
        email: row.email,
        name: row.name ?? null,
        passwordHash: row.password_hash,
        role: row.role,
        createdAt: row.created_at,
    };
}

function mapEvent(row) {
    if (!row) return null;

    return {
        id: row.id,
        title: row.title,
        city: row.city,
        venue: row.venue,
        date: row.date,
        startTime: row.start_time ?? "00:00",
        description: row.description ?? "",
        imageUrl: row.image_url ?? "",
        category: row.category ?? "Other",
        status: row.status,
        organizerId: row.organizer_id ?? null,
    };
}

function mapTier(row) {
    if (!row) return null;

    return {
        id: row.id,
        eventId: row.event_id,
        name: row.name,
        priceCents: row.price_cents,
        capacity: row.capacity,
        sold: row.sold,
    };
}

function mapBooking(row) {
    if (!row) return null;

    return {
        id: row.id,
        reference: row.reference,
        tierId: row.tier_id,
        userId: row.user_id,
        quantity: row.quantity,
        amountCents: row.amount_cents,
        status: row.status,
        transactionId: row.transaction_id,
        createdAt: row.created_at,
        refundAmountCents: row.refund_amount_cents ?? 0,
        cancelledAt: row.cancelled_at ?? null,
        checkedInAt: row.checked_in_at ?? null,
        checkedInBy: row.checked_in_by ?? null,
    };
}

export function createSQLiteRepository(db) {
    if (!db) {
        throw new Error("A SQLite database connection is required.");
    }

    function getBookingById(bookingId) {
        const row = db.prepare(
            "SELECT * FROM bookings WHERE id = ?"
        ).get(bookingId);

        return mapBooking(row);
    }

    function getStoreForDomainOperations() {
        const store = createStore();

        const events = db.prepare(
            "SELECT * FROM events"
        ).all();

        const tiers = db.prepare(
            "SELECT * FROM ticket_tiers"
        ).all();

        for (const row of events) {
            const event = mapEvent(row);
            store.events.set(event.id, event);
        }

        for (const row of tiers) {
            const tier = mapTier(row);
            store.tiers.set(tier.id, tier);
        }

        return store;
  }
    function insertBooking(booking) {
        db.prepare(`
            INSERT INTO bookings (
                id,
                reference,
                tier_id,
                user_id,
                quantity,
                amount_cents,
                status,
                transaction_id,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            booking.id,
            booking.reference,
            booking.tierId,
            booking.userId,
            booking.quantity,
            booking.amountCents,
            booking.status,
            booking.transactionId,
            booking.createdAt ?? new Date().toISOString()
        );
    }


    return {
        // -------------------------
        // Users
        // -------------------------

        async createUser(user) {
            const email = user.email.trim().toLowerCase();

            const existingUser = db.prepare(`
                SELECT id FROM users
                WHERE email = ?
            `).get(email);

            if (existingUser) {
                throw new DomainError(
                    "EMAIL_TAKEN",
                    "Email is already registered."
                );
            }

            try {
                db.prepare(`
                    INSERT INTO users (
                        id,
                        email,
                        name,
                        password_hash,
                        role
                    )
                    VALUES (?, ?, ?, ?, ?)
                `).run(
                    user.id,
                    email,
                    user.name ?? null,
                    user.passwordHash,
                    user.role
                );
            } catch (error) {
                // Also handle a duplicate email caused by a concurrent signup.
                if (error.code?.includes("CONSTRAINT")) {
                    throw new DomainError(
                        "EMAIL_TAKEN",
                        "Email is already registered."
                    );
                }

                throw error;
            }

            return mapUser(
                db.prepare(
                    "SELECT * FROM users WHERE id = ?"
                ).get(user.id)
            );
        },

        async findUserByEmail(email) {
            const row = db.prepare(`
                SELECT * FROM users
                WHERE email = ?
            `).get(email.trim().toLowerCase());

            return mapUser(row);
        },

        async findUserById(userId) {
            const row = db.prepare(`
                SELECT * FROM users
                WHERE id = ?
            `).get(userId);

            return mapUser(row);
        },

        // Update the stored password hash for an existing user.
        async updateUserPassword(userId, passwordHash) {
            const result = db.prepare(`
                UPDATE users
                SET password_hash = ?
                WHERE id = ?
            `).run(passwordHash, userId);

            if (result.changes === 0) {
                return null;
            }

            return mapUser(
                db.prepare(
                    "SELECT * FROM users WHERE id = ?"
                ).get(userId)
            );
        },

        // -------------------------
        // Staff assignments
        // -------------------------

        async createStaffAssignment(assignment) {
            try {
                db.prepare(`
                    INSERT INTO staff_event_assignments (
                        id,
                        staff_id,
                        event_id,
                        organizer_id
                    )
                    VALUES (?, ?, ?, ?)
                `).run(
                    assignment.id,
                    assignment.staffId,
                    assignment.eventId,
                    assignment.organizerId
                );
            } catch (error) {
                if (error.code?.includes("CONSTRAINT")) {
                    throw new DomainError(
                        "STAFF_ALREADY_ASSIGNED",
                        "This staff member is already assigned to the event."
                    );
                }

                throw error;
            }

            return {
                ...assignment,
                createdAt: new Date().toISOString(),
            };
        },

        async isStaffAssignedToEvent(staffId, eventId) {
            const row = db.prepare(`
                SELECT id
                FROM staff_event_assignments
                WHERE staff_id = ? AND event_id = ?
            `).get(staffId, eventId);

            return Boolean(row);
        },

        // -------------------------
        // Events
        // -------------------------

        async createEvent(details, organizerId = null) {
            const store = createStore();
            const event = createDomainEvent(store, details);

            // Ownership comes from the authenticated application,
            // not from client-submitted event details.
            event.organizerId = organizerId;

            db.prepare(`
                INSERT INTO events (
                    id,
                    title,
                    city,
                    venue,
                    date,
                    start_time,
                    description,
                    image_url,
                    category,
                    status,
                    organizer_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                event.id,
                event.title,
                event.city,
                event.venue,
                event.date,
                event.startTime,
                event.description,
                event.imageUrl,
                event.category,
                event.status,
                organizerId
            );

            return event;
        },

        async findEventById(eventId) {
            const row = db.prepare(
                "SELECT * FROM events WHERE id = ?"
            ).get(eventId);

            return mapEvent(row);
        },

        async listEvents() {
            return db.prepare(
                "SELECT * FROM events"
            ).all().map(mapEvent);
        },

        async listEventsByOrganizerId(organizerId) {
            return db.prepare(`
                SELECT * FROM events
                WHERE organizer_id = ?
            `).all(organizerId).map(mapEvent);
        },

        // Update an existing draft event in SQLite.
        async updateEvent(eventId, details) {
            const store = getStoreForDomainOperations();
            const event = updateDomainEvent(store, eventId, details);

            db.prepare(`
                UPDATE events
                SET title = ?,
                    city = ?,
                    venue = ?,
                    date = ?,
                    start_time = ?,
                    description = ?,
                    image_url = ?,
                    category = ?
                WHERE id = ? AND status = 'draft'
            `).run(
                event.title,
                event.city,
                event.venue,
                event.date,
                event.startTime,
                event.description,
                event.imageUrl,
                event.category,
                eventId
            );

            return event;
        },

        async publishEvent(eventId) {
            const store = getStoreForDomainOperations();

            const event = publishDomainEvent(store, eventId);

            db.prepare(`
                UPDATE events
                SET status = ?
                WHERE id = ?
            `).run(event.status, eventId);

            return event;
        },

        async unpublishEvent(eventId) {
            const store = getStoreForDomainOperations();

            const event = unpublishDomainEvent(store, eventId);

            db.prepare(`
                UPDATE events
                SET status = ?
                WHERE id = ?
            `).run(event.status, eventId);

            return event;
        },

        async listEventSummaries(options = {}) {
            const store = getStoreForDomainOperations();

            return listEventSummaries(store, options);
        },

        // -------------------------
        // Ticket tiers
        // -------------------------

        async createTier(eventId, details) {
            const store = getStoreForDomainOperations();

            const tier = addDomainTier(store, eventId, details);

            db.prepare(`
                INSERT INTO ticket_tiers (
                    id,
                    event_id,
                    name,
                    price_cents,
                    capacity,
                    sold
                )
                VALUES (?, ?, ?, ?, ?, ?)
            `).run(
                tier.id,
                tier.eventId,
                tier.name,
                tier.priceCents,
                tier.capacity,
                tier.sold
            );

            return tier;
        },

        async findTierById(tierId) {
            const row = db.prepare(
                "SELECT * FROM ticket_tiers WHERE id = ?"
            ).get(tierId);

            return mapTier(row);
        },

        async listTiersByEventId(eventId) {
            return db.prepare(
                "SELECT * FROM ticket_tiers WHERE event_id = ?"
            ).all(eventId).map(mapTier);
        },

        // -------------------------
        // Bookings
        // -------------------------

        async createBooking(booking) {
            // Retain compatibility with older placeholder users.
            db.prepare(
                "INSERT OR IGNORE INTO users (id) VALUES (?)"
            ).run(booking.userId);

            insertBooking(booking);

            return booking;
        },

        async createPendingBooking(tierId, quantity, userId) {
            const row = db.prepare(
                "SELECT * FROM ticket_tiers WHERE id = ?"
            ).get(tierId);

            if (!row) {
                throw new DomainError(
                    "NOT_FOUND",
                    "Ticket tier not found."
                );
            }

            // Reuse existing domain validation and booking creation.
            const store = createStore();
            store.tiers.set(tierId, mapTier(row));

            const booking = createDomainPendingBooking(
                store,
                tierId,
                quantity,
                userId
            );

            // Start a write transaction to prevent overselling.
            db.exec("BEGIN IMMEDIATE");

            try {
                const reservation = db.prepare(`
                    UPDATE ticket_tiers
                    SET sold = sold + ?
                    WHERE id = ?
                    AND sold + ? <= capacity
                `).run(quantity, tierId, quantity);

                if (reservation.changes === 0) {
                    throw new DomainError(
                        "SOLD_OUT",
                        "Not enough tickets available."
                    );
                }

                // This does not overwrite an existing registered user.
                db.prepare(
                    "INSERT OR IGNORE INTO users (id) VALUES (?)"
                ).run(userId);

                insertBooking(booking);

                db.exec("COMMIT");

                return booking;
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }
        },


        async listExpiredPendingBookings(cutoff) {
            return db.prepare(`
                SELECT *
                FROM bookings
                WHERE status = 'pending'
                AND created_at <= ?
                ORDER BY created_at ASC
            `).all(cutoff).map(mapBooking);
        },


        async listBookingsByUserId(userId) {
            return db.prepare(`
                SELECT * FROM bookings
                WHERE user_id = ?
                ORDER BY created_at DESC
            `).all(userId).map(mapBooking);
        },

        async listBookingsByEventId(eventId) {
            return db.prepare(`
                SELECT bookings.*
                FROM bookings
                JOIN ticket_tiers ON bookings.tier_id = ticket_tiers.id
                WHERE ticket_tiers.event_id = ?
            `).all(eventId).map(mapBooking);
        },

        async cancelBookingAndReleaseSeats(
            bookingId,
            expectedStatus = "pending",
            refundAmountCents = 0,
            cancelledAt = new Date().toISOString()
        ) {
            db.exec("BEGIN IMMEDIATE");

            try {
                const booking = getBookingById(bookingId);

                if (!booking) {
                    throw new DomainError(
                        "NOT_FOUND",
                        "Booking not found."
                    );
                }

                // Compare-and-set: only the first request can change this status.
                const update = db.prepare(`
                    UPDATE bookings
                    SET status = ?,
                        refund_amount_cents = ?,
                        cancelled_at = ?
                    WHERE id = ? AND status = ?
                `).run(
                    refundAmountCents > 0 ? "refunded" : "cancelled",
                    refundAmountCents,
                    cancelledAt,
                    bookingId,
                    expectedStatus
                );

                if (update.changes !== 1) {
                    throw new DomainError(
                        "INVALID_TRANSITION",
                        "This booking can no longer be cancelled."
                    );
                }

                const release = db.prepare(`
                    UPDATE ticket_tiers
                    SET sold = sold - ?
                    WHERE id = ? AND sold >= ?
                `).run(
                    booking.quantity,
                    booking.tierId,
                    booking.quantity
                );

                if (release.changes !== 1) {
                    throw new DomainError(
                        "INVENTORY_ERROR",
                        "Could not release the reserved tickets."
                    );
                }

                db.exec("COMMIT");

                return getBookingById(bookingId);
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }
        },

        async cancelPendingBooking(bookingId) {
            return this.cancelBookingAndReleaseSeats(bookingId);
        },

        async findBookingByReference(reference) {
            const row = db.prepare(
                "SELECT * FROM bookings WHERE reference = ?"
            ).get(reference);

            return mapBooking(row);
        },

                // -------------------------
        // Waitlist
        // -------------------------

        async createWaitlistEntry(entry) {
            db.exec("BEGIN IMMEDIATE");

            try {
                const tier = db.prepare(
                    "SELECT * FROM ticket_tiers WHERE id = ?"
                ).get(entry.tierId);

                if (!tier) {
                    throw new DomainError("NOT_FOUND", "Ticket tier not found.");
                }

                if (tier.sold < tier.capacity) {
                    throw new DomainError(
                        "NOT_SOLD_OUT",
                        "This ticket tier still has available seats."
                    );
                }

                const duplicate = db.prepare(`
                    SELECT id FROM waitlist_entries
                    WHERE tier_id = ?
                    AND user_id = ?
                    AND status IN ('waiting', 'offered')
                `).get(entry.tierId, entry.userId);

                if (duplicate) {
                    throw new DomainError(
                        "ALREADY_ON_WAITLIST",
                        "You are already on this waitlist."
                    );
                }

                db.prepare(
                    "INSERT OR IGNORE INTO users (id) VALUES (?)"
                ).run(entry.userId);

                db.prepare(`
                    INSERT INTO waitlist_entries (
                        id, tier_id, user_id, quantity, status, created_at
                    )
                    VALUES (?, ?, ?, ?, 'waiting', ?)
                `).run(
                    entry.id,
                    entry.tierId,
                    entry.userId,
                    entry.quantity,
                    entry.createdAt ?? new Date().toISOString()
                );

                db.exec("COMMIT");

                return { ...entry, status: "waiting" };
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }
        },

        async listWaitingEntries(tierId) {
            return db.prepare(`
                SELECT
                    id,
                    tier_id AS tierId,
                    user_id AS userId,
                    quantity,
                    status,
                    created_at AS createdAt
                FROM waitlist_entries
                WHERE tier_id = ? AND status = 'waiting'
                ORDER BY created_at ASC, rowid ASC
            `).all(tierId);
        },

        async createWaitlistOffer(offer, { reserveSeats = true } = {}) {
            db.exec("BEGIN IMMEDIATE");

            try {
                const entry = db.prepare(
                    "SELECT * FROM waitlist_entries WHERE id = ?"
                ).get(offer.waitlistEntryId);

                if (!entry || entry.status !== "waiting") {
                    throw new DomainError(
                        "INVALID_TRANSITION",
                        "Waitlist entry is no longer waiting."
                    );
                }

                const tier = db.prepare(
                    "SELECT * FROM ticket_tiers WHERE id = ?"
                ).get(offer.tierId);

                if (!tier) {
                    throw new DomainError("NOT_FOUND", "Ticket tier not found.");
                }

                if (reserveSeats) {
                    const reservation = db.prepare(`
                        UPDATE ticket_tiers
                        SET sold = sold + ?
                        WHERE id = ?
                        AND sold + ? <= capacity
                    `).run(offer.quantity, offer.tierId, offer.quantity);

                    if (reservation.changes !== 1) {
                        throw new DomainError(
                            "SOLD_OUT",
                            "Not enough seats are available for this offer."
                        );
                    }
                }

                db.prepare(`
                    INSERT INTO waitlist_offers (
                        id, waitlist_entry_id, tier_id, quantity,
                        status, expires_at, created_at
                    )
                    VALUES (?, ?, ?, ?, 'active', ?, ?)
                `).run(
                    offer.id,
                    offer.waitlistEntryId,
                    offer.tierId,
                    offer.quantity,
                    offer.expiresAt,
                    offer.createdAt ?? new Date().toISOString()
                );

                db.prepare(`
                    UPDATE waitlist_entries
                    SET status = 'offered'
                    WHERE id = ? AND status = 'waiting'
                `).run(offer.waitlistEntryId);

                db.exec("COMMIT");

                return { ...offer, status: "active" };
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }
        },


        async findWaitlistEntryById(entryId) {
        const row = db.prepare(`
            SELECT
            id,
            tier_id AS tierId,
            user_id AS userId,
            quantity,
            status,
            created_at AS createdAt
            FROM waitlist_entries
            WHERE id = ?
        `).get(entryId);

        return row ?? null;
        },

        async listExpiredWaitlistOffers(now) {
        return db.prepare(`
            SELECT
            id,
            waitlist_entry_id AS waitlistEntryId,
            tier_id AS tierId,
            quantity,
            status,
            expires_at AS expiresAt,
            created_at AS createdAt
            FROM waitlist_offers
            WHERE status = 'active'
            AND expires_at <= ?
            ORDER BY expires_at ASC, created_at ASC
        `).all(now);
        },


        async findWaitlistOffer(offerId) {
            const row = db.prepare(
                "SELECT * FROM waitlist_offers WHERE id = ?"
            ).get(offerId);

            if (!row) return null;

            return {
                id: row.id,
                waitlistEntryId: row.waitlist_entry_id,
                tierId: row.tier_id,
                quantity: row.quantity,
                status: row.status,
                expiresAt: row.expires_at,
                createdAt: row.created_at,
            };
        },

        async listActiveWaitlistOffers(userId) {
            return db.prepare(`
                SELECT
                    offers.id,
                    offers.waitlist_entry_id AS waitlistEntryId,
                    offers.tier_id AS tierId,
                    offers.quantity,
                    offers.status,
                    offers.expires_at AS expiresAt,
                    offers.created_at AS createdAt
                FROM waitlist_offers AS offers
                JOIN waitlist_entries AS entries
                    ON entries.id = offers.waitlist_entry_id
                WHERE entries.user_id = ?
                    AND offers.status = 'active'
                ORDER BY offers.expires_at ASC
            `).all(userId);
        },

        async updateWaitlistOffer(offerId, updates) {
            const allowed = {
                status: "status",
                expiresAt: "expires_at",
            };

            const fields = Object.keys(updates).filter(
                (key) => allowed[key]
            );

            if (fields.length === 0) {
                return this.findWaitlistOffer(offerId);
            }

            const assignments = fields.map(
                (key) => `${allowed[key]} = ?`
            ).join(", ");

            const values = fields.map((key) => updates[key]);

            const result = db.prepare(`
                UPDATE waitlist_offers
                SET ${assignments}
                WHERE id = ? AND status = 'active'
            `).run(...values, offerId);

            if (result.changes !== 1) {
                throw new DomainError(
                    "INVALID_TRANSITION",
                    "This offer is no longer active."
                );
            }

            return this.findWaitlistOffer(offerId);
        },

        async updateWaitlistEntry(entryId, updates) {
            const allowedStatuses = [
                "waiting",
                "offered",
                "accepted",
                "removed",
            ];

            if (!allowedStatuses.includes(updates.status)) {
                throw new DomainError(
                    "VALIDATION",
                    "Invalid waitlist entry status."
                );
            }

            const result = db.prepare(`
                UPDATE waitlist_entries
                SET status = ?
                WHERE id = ?
            `).run(updates.status, entryId);

            if (result.changes !== 1) {
                throw new DomainError(
                    "NOT_FOUND",
                    "Waitlist entry not found."
                );
            }

            return db.prepare(
                "SELECT * FROM waitlist_entries WHERE id = ?"
            ).get(entryId);
        },

        async acceptWaitlistOffer(offerId, booking) {
            db.exec("BEGIN IMMEDIATE");

            try {
                const offer = db.prepare(`
                    SELECT * FROM waitlist_offers
                    WHERE id = ? AND status = 'active'
                `).get(offerId);

                if (!offer) {
                    throw new DomainError(
                        "OFFER_EXPIRED",
                        "This waitlist offer is no longer active."
                    );
                }

                const entry = db.prepare(`
                    SELECT * FROM waitlist_entries
                    WHERE id = ? AND status = 'offered'
                `).get(offer.waitlist_entry_id);

                if (!entry) {
                    throw new DomainError(
                        "INVALID_TRANSITION",
                        "This waitlist entry cannot be accepted."
                    );
                }

                db.prepare(`
                    UPDATE waitlist_offers
                    SET status = 'accepted'
                    WHERE id = ? AND status = 'active'
                `).run(offerId);

                db.prepare(`
                    UPDATE waitlist_entries
                    SET status = 'accepted'
                    WHERE id = ? AND status = 'offered'
                `).run(entry.id);

                // The seats were already reserved when the offer was created.
                // Do not increment ticket_tiers.sold again.
                insertBooking(booking);

                db.exec("COMMIT");

                return booking;
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }
        },

        async releaseReservedSeats(tierId, quantity) {
            const result = db.prepare(`
                UPDATE ticket_tiers
                SET sold = sold - ?
                WHERE id = ? AND sold >= ?
            `).run(quantity, tierId, quantity);

            if (result.changes !== 1) {
                throw new DomainError(
                    "INVENTORY_ERROR",
                    "Could not release reserved seats."
                );
            }

            return this.findTierById(tierId);
        },

        async saveBooking(booking) {
            const result = db.prepare(`
                UPDATE bookings
                SET status = ?, transaction_id = ?
                WHERE id = ?
            `).run(
                booking.status,
                booking.transactionId,
                booking.id
            );

            if (result.changes === 0) {
                throw new DomainError(
                    "NOT_FOUND",
                    "Booking not found."
                );
            }

            return booking;
        },

        async checkInBooking(bookingId, staffId, checkedInAt) {
            const result = db.prepare(`
                UPDATE bookings
                SET status = 'checked_in',
                    checked_in_at = ?,
                    checked_in_by = ?
                WHERE id = ?
                AND status = 'paid'
            `).run(
                checkedInAt,
                staffId,
                bookingId
            );

            if (result.changes !== 1) {
                throw new DomainError(
                    "ALREADY_CHECKED_IN",
                    "This ticket has already been checked in or is not eligible."
                );
            }

            return getBookingById(bookingId);
        },


        // Close the connection when the application shuts down.
        close() {
            db.close();
        },
    };
}