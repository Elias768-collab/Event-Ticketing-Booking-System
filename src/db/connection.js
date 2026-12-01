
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

        db.exec("COMMIT");
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

export function createDatabase({
    path = DEFAULT_DATABASE_PATH,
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
