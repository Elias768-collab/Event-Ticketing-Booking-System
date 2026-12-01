
import { DomainError } from "../domain/errors.js";
import {
    createStore,
    createEvent as createDomainEvent,
    addTier as addDomainTier,
    publishEvent as publishDomainEvent,
    unpublishEvent as unpublishDomainEvent,
    listEventSummaries,
    createPendingBooking as createDomainPendingBooking,
} from "../domain/inventory.js";

// Convert database user fields to the application's naming convention.
function mapUser(row) {
    if (!row) return null;

    return {
        id: row.id,
        email: row.email,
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
                transaction_id
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            booking.id,
            booking.reference,
            booking.tierId,
            booking.userId,
            booking.quantity,
            booking.amountCents,
            booking.status,
            booking.transactionId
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
                        password_hash,
                        role
                    )
                    VALUES (?, ?, ?, ?)
                `).run(
                    user.id,
                    email,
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
                    status,
                    organizer_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
                event.id,
                event.title,
                event.city,
                event.venue,
                event.date,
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

        async listBookingsByUserId(userId) {
            return db.prepare(`
                SELECT * FROM bookings
                WHERE user_id = ?
                ORDER BY created_at DESC
            `).all(userId).map(mapBooking);
        },

        async cancelPendingBooking(bookingId) {
            const booking = getBookingById(bookingId);

            if (!booking) {
                throw new DomainError(
                    "NOT_FOUND",
                    "Booking not found."
                );
            }

            db.exec("BEGIN IMMEDIATE");

            try {
                db.prepare(`
                    UPDATE ticket_tiers
                    SET sold = sold - ?
                    WHERE id = ? AND sold >= ?
                `).run(
                    booking.quantity,
                    booking.tierId,
                    booking.quantity
                );

                db.prepare(`
                    UPDATE bookings
                    SET status = ?
                    WHERE id = ? AND status = ?
                `).run("cancelled", bookingId, "pending");

                db.exec("COMMIT");
            } catch (error) {
                db.exec("ROLLBACK");
                throw error;
            }

            return getBookingById(bookingId);
        },

        async findBookingByReference(reference) {
            const row = db.prepare(
                "SELECT * FROM bookings WHERE reference = ?"
            ).get(reference);

            return mapBooking(row);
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

        // Close the connection when the application shuts down.
        close() {
            db.close();
        },
    };
}
