
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = dirname(fileURLToPath(import.meta.url));

// Store the database in the project's data directory.
const DEFAULT_DATABASE_PATH = resolve(
    currentDirectory,
    "../../data/ticketing.sqlite"
);

// Check whether a table already contains a column.
function hasColumn(db, tableName, columnName) {
    const columns = db.prepare(
        `PRAGMA table_info(${tableName})`
    ).all();

    return columns.some((column) => column.name === columnName);
}

// Add columns to databases created before Build 7.
function migrateDatabase(db) {
    db.exec("BEGIN IMMEDIATE");

    try {
        if (!hasColumn(db, "users", "email")) {
            db.exec("ALTER TABLE users ADD COLUMN email TEXT");
        }

        if (!hasColumn(db, "users", "password_hash")) {
            db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
        }

        if (!hasColumn(db, "users", "name")) {
            db.exec("ALTER TABLE users ADD COLUMN name TEXT");
        }

        if (!hasColumn(db, "users", "role")) {
            db.exec(`
                ALTER TABLE users
                ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee'
                CHECK (role IN ('attendee', 'organizer', 'staff'))
            `);
        }

        if (!hasColumn(db, "events", "organizer_id")) {
            db.exec(`
                ALTER TABLE events
                ADD COLUMN organizer_id TEXT
                REFERENCES users(id)
            `);
        }

        db.exec(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
            ON users(email)
            WHERE email IS NOT NULL
        `);

                if (!hasColumn(db, "bookings", "refund_amount_cents")) {
            db.exec(`
                ALTER TABLE bookings
                ADD COLUMN refund_amount_cents INTEGER NOT NULL DEFAULT 0
                CHECK (refund_amount_cents >= 0)
            `);
        }

        if (!hasColumn(db, "bookings", "cancelled_at")) {
            db.exec(`
                ALTER TABLE bookings
                ADD COLUMN cancelled_at TEXT
            `);
        }

        // Check in Audit fields
        if (!hasColumn(db, "bookings", "checked_in_at")) {
            db.exec(`
                ALTER TABLE bookings
                ADD COLUMN checked_in_at TEXT
            `);
        }

        if (!hasColumn(db, "bookings", "checked_in_by")) {
            db.exec(`
                ALTER TABLE bookings
                ADD COLUMN checked_in_by TEXT
            `);
        }

        // Waitlist table creation
        db.exec(`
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
        `);

        // Add event categories to existing databases.
        if (!hasColumn(db, "events", "category")) {
            db.exec(`
                ALTER TABLE events
                ADD COLUMN category TEXT NOT NULL DEFAULT 'Other'
            `);
        }

         // Add event starting time to existing databases.
        if (!hasColumn(db, "events", "start_time")) {
            db.exec(`
                ALTER TABLE events
                ADD COLUMN start_time TEXT NOT NULL DEFAULT '00:00'
            `);
        }

        // Add event description to existing databases.
        if (!hasColumn(db, "events", "description")) {
            db.exec(`
                ALTER TABLE events
                ADD COLUMN description TEXT NOT NULL DEFAULT ''
            `);
        }

        // Add optional event image URL to existing databases.
        if (!hasColumn(db, "events", "image_url")) {
            db.exec(`
                ALTER TABLE events
                ADD COLUMN image_url TEXT NOT NULL DEFAULT ''
            `);
        }

         // Store staff-to-event assignments.
        db.exec(`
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

            CREATE INDEX IF NOT EXISTS idx_staff_event_assignments
            ON staff_event_assignments(staff_id, event_id);
        `);

        db.exec("COMMIT");
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

export function createDatabase({
    path = process.env.DATABASE_PATH || DEFAULT_DATABASE_PATH,
} = {}) {
    // Create the directory if it does not exist.
    mkdirSync(dirname(path), { recursive: true });

    // Open an existing database or create a new one.
    const db = new DatabaseSync(path);

    try {
        // Enable foreign-key enforcement.
        db.exec("PRAGMA foreign_keys = ON");

        // Wait up to 5 seconds if the database is busy.
        db.exec("PRAGMA busy_timeout = 5000");

        // Load and execute the database schema.
        const schema = readFileSync(
            new URL("./schema.sql", import.meta.url),
            "utf8"
        );

        db.exec(schema);

        // Upgrade existing databases without deleting their records.
        migrateDatabase(db);

        return db;
    } catch (error) {
        db.close();
        throw error;
    }
}
