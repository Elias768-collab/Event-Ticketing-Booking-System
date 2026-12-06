
-- Users who create bookings and manage events.
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'attendee'
        CHECK (role IN ('attendee', 'organizer', 'staff')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Events created by organisers.
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    city TEXT NOT NULL,
    venue TEXT NOT NULL,
    date TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    start_time TEXT NOT NULL DEFAULT '00:00',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published')),
    organizer_id TEXT,

    FOREIGN KEY (organizer_id)
        REFERENCES users(id)
);

-- Ticket categories belonging to events.
CREATE TABLE IF NOT EXISTS ticket_tiers (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    price_cents INTEGER NOT NULL
        CHECK (price_cents >= 0),
    capacity INTEGER NOT NULL
        CHECK (capacity > 0),
    sold INTEGER NOT NULL DEFAULT 0
        CHECK (sold >= 0 AND sold <= capacity),

    FOREIGN KEY (event_id)
        REFERENCES events(id),

    UNIQUE (event_id, name)
);

-- Staff members assigned by organizers to manage event check-in.
CREATE TABLE IF NOT EXISTS staff_event_assignments (
    id TEXT PRIMARY KEY,
    staff_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    organizer_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (staff_id) REFERENCES users(id),
    FOREIGN KEY (event_id) REFERENCES events(id),
    FOREIGN KEY (organizer_id) REFERENCES users(id),

    UNIQUE (staff_id, event_id)
);

-- Bookings made by users.
CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    tier_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    quantity INTEGER NOT NULL
        CHECK (quantity BETWEEN 1 AND 10),
    amount_cents INTEGER NOT NULL
        CHECK (amount_cents >= 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'paid',
                'cancelled',
                'refunded',
                'checked_in'
            )
        ),
    transaction_id TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        checked_in_at TEXT,
        checked_in_by TEXT,

    FOREIGN KEY (tier_id)
        REFERENCES ticket_tiers(id),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
);

--Attendees waiting for sold-out ticket tiers.
CREATE TABLE IF NOT EXISTS waitlist_entries (
    id TEXT PRIMARY KEY,
    tier_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
    status TEXT NOT NULL DEFAULT 'waiting'
        CHECK (status IN ('waiting', 'offered', 'accepted', 'removed')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_waitlist_queue
ON waitlist_entries(tier_id, status, created_at);

--Temporary seat offers to waitlisted attendees.
CREATE TABLE IF NOT EXISTS waitlist_offers (
    id TEXT PRIMARY KEY,
    waitlist_entry_id TEXT NOT NULL,
    tier_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'accepted', 'expired')),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (waitlist_entry_id) REFERENCES waitlist_entries(id),
    FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id)
);

CREATE INDEX IF NOT EXISTS idx_waitlist_offers_expiry
ON waitlist_offers(status, expires_at);
