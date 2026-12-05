# Event Ticketing and Booking System

VenueLink is an event ticketing and booking system built with JavaScript and Node.js, with a browser-based frontend and a SQLite-backed REST API.

The system supports attendee and organizer accounts, event creation and publishing, ticket inventory management, event discovery, bookings, mock payments, cancellations and refunds, timed waitlist offers, and automatic expiry of unpaid bookings.

The project is being developed incrementally as a backend engineering capstone, with emphasis on data structures, algorithms, software architecture, database operations, concurrency and automated testing.

## Project Objectives

The project demonstrates practical backend development concepts, including:

- Data structures and algorithms.
- Inventory and booking management.
- Input validation and error handling.
- Event searching, filtering and sorting.
- REST API development.
- Repository and service-layer architecture.
- Relational database design and SQL.
- Transaction management and concurrency control.
- Automated testing and regression prevention.

## Current Features

### Event Management
- Create events with unique IDs.
- Maintain draft and published event statuses.
- Require ticket tiers before publishing.
- Generate event summaries.
- Store event records persistently in SQLite.

### Ticket Inventory
- Create ticket tiers with prices and capacities.
- Track tickets sold and remaining inventory.
- Prevent bookings when inventory is insufficient.
- Use database constraints to protect inventory integrity.
- Reserve tickets through atomic SQL operations.

### Booking Management
- Book between 1 and 10 tickets per booking.
- Generate unique booking references.
- Find bookings using their references.
- Cancel pending bookings and restore available inventory.
- Prevent duplicate cancellation.
- Process successful and declined payments using a mock payment gateway.
- Enforce booking ownership checks.

### Waitlist Management
- Allow attendees to join a ticket-tier waitlist.
- Prevent duplicate active waitlist entries.
- Maintain FIFO waitlist order.
- Create time-limited offers when tickets become available.
- Allow attendees to accept active offers.
- Expire unaccepted offers and offer released inventory to the next eligible attendee.

### Authentication and Authorization
- Register and authenticate users.
- Hash passwords using Node.js crypto.
- Authenticate API requests using signed JWT bearer tokens.
- Support attendee and organizer roles.
- Protect routes using role-based authorization.
- Enforce event and booking ownership.

### Cancellation and Refunds
- Preview cancellation refunds before confirmation.
- Apply time-based refund rules to paid bookings:
  - 100% refund at least 7 days before the event.
  - 50% refund at least 2 days before the event.
  - 0% refund less than 2 days before the event.
- Cancel pending bookings without a refund.
- Release inventory when bookings are cancelled.
- Prevent duplicate cancellation and inventory release.

### Booking Expiry
- Apply a configurable hold period to unpaid bookings.
- Expire unpaid bookings and release their reserved inventory.
- Process expiry safely to avoid releasing inventory more than once.

### Event Discovery
- Search by event title and venue.
- Filter by city, date, ticket price and availability.
- Sort events by date, ticket price and available seats.
- Use stable merge sort without modifying the original data.

### Database and Inventory Protection
- Persist application data using SQLite and Node.js's built-in `node:sqlite` module.
- Define primary keys, foreign keys, unique constraints and check constraints.
- Use parameterised SQL queries.
- Use transactions for booking inventory operations.
- Prevent overselling when multiple customers attempt to reserve the last available ticket.
- Provide a database seed script that skips seeding when event data already exists.

## Technology Stack

- JavaScript (ES Modules)
- Node.js
- Node.js built-in HTTP module
- Node.js built-in SQLite module (`node:sqlite`)
- SQLite
- Node.js built-in test runner (`node:test`)
- Git and GitHub

No external npm dependencies are currently required.

## Project Structure

```text
event-ticketing-booking-system/
├── docs/
│   ├── PRD.md
│   ├── architecture.md
│   ├── user-stories.md
│   ├── milestones.md
│   ├── ai-log.md
│   └── api-examples.md
├── public/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── pages/
│   │   │   ├── event.js
│   │   │   ├── home.js
│   │   │   ├── login.js
│   │   │   ├── organizer.js
│   │   │   └── tickets.js
│   │   ├── api.js
│   │   ├── mockData.js
│   │   ├── session.js
│   │   └── ui.js
│   ├── event.html
│   ├── index.html
│   ├── login.html
│   ├── organizer.html
│   └── tickets.html
├── scripts/
├── src/
│   ├── db/
│   ├── domain/
│   ├── http/
│   ├── jobs/
│   ├── lib/
│   ├── repositories/
│   ├── routes/
│   ├── services/
│   ├── config.js
│   └── server.js
├── test/
├── .gitignore
├── package.json
└── README.md
```

The SQLite database is created under `data/` at runtime. The database directory is excluded from Git so local database files are not committed.

## Getting Started

### Prerequisites

- Node.js installed (Node.js v24 or a compatible version supporting `node:sqlite`).
- Git installed.

### Installation

Clone the repository:

```bash
git clone https://github.com/Elias768-collab/Event-Ticketing-Booking-System.git
```

Navigate into the project:

```bash
cd Event-Ticketing-Booking-System
```

### Seed the Database

Run:

```bash
npm run seed
```

The seed script creates sample event data when the database does not already contain events. If event data already exists, seeding is skipped to avoid duplicates.

### Start the Application

```bash
npm start
```

The server runs at:

```text
http://localhost:4000
```

The port can be configured through the `PORT` environment variable.

### Health Check

```bash
curl http://localhost:4000/health
```

### Run the Demo

```bash
npm run demo
```

### Run Automated Tests

```bash
npm test
```

### Run the Overselling Demonstration

```bash
npm run oversell
```

This demonstration creates a ticket tier with one available seat and sends 50 simultaneous booking attempts. The expected result is one successful booking and 49 `SOLD_OUT` responses.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/events` | Create an event |
| POST | `/api/events/:id/tiers` | Add a ticket tier |
| POST | `/api/events/:id/publish` | Publish an event |
| GET | `/api/events` | Search and filter events |
| POST | `/api/bookings` | Create a booking |
| POST | `/api/bookings/:reference/pay` | Pay for a booking |
| GET | `/api/bookings/:reference/cancellation-preview` | Preview cancellation and refund details |
| POST | `/api/bookings/:reference/cancel` | Cancel a booking |
| POST | `/api/waitlist` | Join a ticket-tier waitlist |
| GET | `/api/waitlist/offers` | List the attendee's active waitlist offers |
| POST | `/api/waitlist/offers/:offerId/accept` | Accept a waitlist offer |

See [`docs/api-examples.md`](docs/api-examples.md) for request examples and instructions for testing the endpoints with curl.

## Testing

The project uses Node.js built-in testing tools:

- `node:test`
- `node:assert/strict`

The automated test suite covers:

- Event creation and validation.
- Ticket-tier creation and inventory management.
- Event publishing and unpublishing.
- Event searching, filtering and sorting.
- Booking creation, payment and cancellation.
- Booking state transitions.
- HTTP routing and application behaviour.
- SQLite inventory reservation.
- Concurrent booking attempts and overselling prevention.

**Latest verification: 118 tests passing, 0 failures.**

## Development Approach

The project is being developed incrementally through defined builds and milestones.

Each build introduces specific functionality, followed by implementation reviews, testing and documentation.

The development process also involves reviewing AI-assisted suggestions, troubleshooting implementation issues and verifying behaviour through automated tests and manual API requests.

## Project Status

### Build 1 – Core Inventory and Booking Logic
**Completed.**

Implemented event and ticket-tier management, booking creation and cancellation, booking-reference lookup, and the waitlist queue.

### Build 2 – Event Search, Sorting and Testing
**Completed.**

Added event publishing and unpublishing, event summaries, search and filtering, stable merge sorting, and automated tests.

### Build 3 – Architecture and Server Skeleton
**Completed.**

Introduced layered architecture, booking lifecycle validation, a lightweight HTTP router, the HTTP application handler, static-file serving, JSON error handling and the health endpoint.

### Build 4 – Working REST API
**Completed.**

Implemented the in-memory repository, event and booking services, REST API routes, mock payment processing, booking ownership checks and API-level tests.

### Build 5 – SQLite and the Overselling Fix
**Implementation and core verification completed.**

Introduced persistent SQLite storage using `node:sqlite`, relational database constraints, a SQLite repository, parameterised SQL queries and transaction-based inventory reservation.

The overselling demonstration and regression test verified that, with one ticket remaining and 50 simultaneous booking attempts, exactly one booking succeeds while 49 receive `SOLD_OUT`.

Data persistence was also manually verified across a server restart.

The seed script has been implemented with protection against duplicate seeding.

Further builds will extend the system according to the project milestones.

### Build 6 – Frontend Website
**Frontend implementation completed; backend integration pending.**

Implemented the VenueLink event discovery and ticket booking website using plain HTML, CSS and browser JavaScript ES modules, without a frontend framework or build tool.

The frontend includes:

- Event listing and navigation.
- Event search and filtering by city.
- Maximum ticket price filtering and event sorting.
- Event details and ticket-tier selection.
- Quantity validation, including a maximum of 10 tickets per booking.
- Sold-out ticket handling.
- Booking summary and checkout interface.
- Mock payment processing with successful and declined payment outcomes.
- Local Storage persistence for mock events, inventory and bookings.

The browser frontend is integrated with the production SQLite-backed REST API. Authentication, attendee and organizer workflows, booking management and event publishing are implemented.

The existing backend regression suite remained green during frontend development.

## Important Implementation Notes

- The production server uses the SQLite repository.
- The in-memory repository remains available for isolated application tests.
- Payments are simulated through a mock payment gateway. No real payment provider or card details are involved.
- Protected API requests use JWT bearer-token authentication. Attendee and organizer permissions are enforced on the server.
- SQLite database files are generated locally and are not committed to the repository.


### Build 7 – Authentication, Authorization and Frontend Integration
**Completed.**

Implemented user registration and login, password hashing, JWT authentication, attendee and organizer roles, protected routes and resource ownership checks.

Connected the browser frontend to the production REST API. Added login and signup, My Tickets and Organizer Dashboard workflows, including event creation, ticket-tier management, publishing, unpublishing, booking and payment.

**Verification:** 97 automated tests passed at the completion of Build 7.

### Build 8 – Refunds, Waitlists and Booking Expiry
**Implementation and verification completed.**

Implemented time-based cancellation refund policies for paid bookings:

- 100% refund at least 7 days before an event.
- 50% refund at least 2 days before an event.
- 0% refund less than 2 days before an event.

Added cancellation previews, refund tracking and inventory release when paid bookings are cancelled.

Implemented FIFO waitlist management with duplicate-entry protection, time-limited ticket offers, active-offer listing, offer acceptance and offer expiry.

Added configurable unpaid-booking holds and maintenance processing to expire pending bookings and release reserved inventory safely.

Updated the attendee event and My Tickets pages to support waitlist registration, cancellation previews and active waitlist offers.

**Verification:** 118 automated tests passed, with 0 failures. Manual browser checks verified booking, cancellation and refund behaviour, waitlist registration and duplicate-entry prevention.
