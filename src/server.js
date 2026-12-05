
import { createServer } from "node:http";

import { createApp } from "./http/app.js";
import { config } from "./config.js";
import { createDatabase } from "./db/connection.js";
import { createSQLiteRepository } from "./repositories/sqlite.js";
import { createWaitlistService } from "./services/waitlistService.js";
import { createMaintenanceJob } from "./jobs/maintenance.js";

if (
  typeof config.jwtSecret !== "string" ||
  config.jwtSecret.length < 32
) {
  throw new Error(
    "JWT_SECRET is missing or too short. Configure a secret of at least 32 characters."
  );
}

if (
  typeof config.ticketTokenSecret !== "string" ||
  config.ticketTokenSecret.length < 32
) {
  throw new Error(
    "TICKET_TOKEN_SECRET is missing or too short. Configure a secret of at least 32 characters."
  );
}

// Create the SQLite database connection.
const db = createDatabase();

// Create the SQLite repository.
const repository = createSQLiteRepository(db);

const waitlistService = createWaitlistService(repository);

const maintenanceJob = createMaintenanceJob(
  repository,
  waitlistService
);

// Pass the SQLite repository into the application.
const app = createApp({
  repository,
  authSecret: config.jwtSecret,
  ticketTokenSecret: config.ticketTokenSecret,
  waitlistService
});

// Create the HTTP server.
const server = createServer(app);

// Start listening for incoming requests.
server.listen(config.port, () => {
    console.log(
        `Event Ticketing System running at http://localhost:${config.port}`
    );

    maintenanceJob.start();
    console.log("Booking and waitlist maintenance job started.");

    console.log("Database: SQLite");
});

// Gracefully shut down the server and database connection.
function shutdown() {
  maintenanceJob.stop();
    console.log("\nShutting down server...");

    server.close((error) => {
        if (error) {
            console.error("Server shutdown error:", error);
            process.exitCode = 1;
        }

        repository.close();
        console.log("Database connection closed.");
    });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
