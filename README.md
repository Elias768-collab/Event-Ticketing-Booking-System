# VenueLink – Event Ticketing and Booking System

VenueLink is a full-stack event ticketing and booking system built with JavaScript and Node.js. It provides a browser-based interface supported by a SQLite-backed REST API.

The application allows attendees to discover events, book tickets, make payments through a mock payment gateway, manage bookings and access digital tickets. Organizers can create and manage events, monitor ticket sales and manage event staff. Staff members can validate tickets and check in attendees using QR codes.

The project was developed as a software engineering capstone, with emphasis on backend architecture, database management, authentication, data structures, algorithms, concurrency control and automated testing.

## Project Objectives

The project demonstrates practical software engineering and backend development concepts, including:

- Data structures and algorithms.
- REST API development.
- Authentication and role-based authorization.
- Relational database design and SQL.
- Repository and service-layer architecture.
- Event, ticket and booking management.
- Input validation and error handling.
- Transaction management and concurrency control.
- Automated testing and regression prevention.
- Frontend and backend integration.

## Features

### 1. User Authentication and Authorization

- User registration and login.
- Secure password hashing using Node.js crypto.
- JWT-based authentication.
- Attendee, organizer and staff roles.
- Role-based route protection.
- Resource ownership checks.
- Attendee password changes.
- Public staff registration is disabled.

### 2. Event Management

- Create and manage events.
- Create events with descriptions, categories, venues, cities, dates, start times and optional image URLs.
- Maintain draft and published event statuses.
- Edit draft events.
- Publish and unpublish events.
- Generate event summaries.
- Restrict event management to the owning organizer.

### 3. Event Discovery

- Browse published events.
- Search by event title and venue.
- Filter by category and city.
- Filter by date, ticket price and availability.
- Sort events by date, ticket price and available seats.
- Use stable merge sort without modifying the original data.

### 4. Ticket Inventory Management

- Create ticket tiers with prices and capacities.
- Track tickets sold and remaining inventory.
- Support multiple ticket tiers per event.
- Prevent bookings when inventory is insufficient.
- Reserve tickets through atomic database operations.
- Protect inventory using database constraints and transactions.
- Prevent overselling during concurrent booking attempts.

### 5. Booking and Payment Management

- Book between 1 and 10 tickets per booking.
- Generate unique booking references.
- Retrieve bookings using their references.
- Enforce booking ownership.
- Process successful and declined payments through a mock payment gateway.
- Cancel eligible bookings.
- Restore available inventory when bookings are cancelled.
- Prevent duplicate cancellation and inventory release.

### 6. Cancellation and Refunds

The system applies time-based refund policies to paid bookings:

| Time before event | Refund |
|---|---:|
| At least 7 days | 100% |
| At least 2 days | 50% |
| Less than 2 days | 0% |

Additional functionality:

- Preview refund amounts before cancellation.
- Track refund amounts and booking status.
- Cancel pending bookings without a refund.
- Process refunds through the mock payment gateway.
- Release inventory after successful cancellation.
- Prevent duplicate cancellation and refund processing.

### 7. Waitlist Management

- Allow attendees to join a ticket-tier waitlist when tickets are unavailable.
- Prevent duplicate active waitlist entries.
- Maintain first-in, first-out (FIFO) ordering.
- Create time-limited ticket offers when inventory becomes available.
- Allow attendees to view and accept active offers.
- Expire unaccepted offers.
- Offer released inventory to the next eligible attendee.

### 8. Automatic Booking Expiry

- Apply a configurable hold period to unpaid bookings.
- Automatically expire unpaid bookings.
- Release reserved inventory after expiry.
- Prevent inventory from being released more than once.
- Run maintenance jobs to process expired bookings and waitlist offers.

### 9. Digital QR Tickets and Staff Check-in

- Generate signed HMAC-SHA256 ticket tokens for paid bookings.
- Generate QR code images from signed ticket tokens.
- Display digital tickets on the attendee's My Tickets page.
- Provide camera-based QR scanning and manual token entry.
- Verify ticket signatures on the server.
- Reject forged, invalid and repeated ticket scans.
- Record the staff member and timestamp associated with successful check-in.

### 10. Organizer-Managed Staff Accounts

- Allow organizers to create staff accounts using a name, email and temporary password.
- Assign staff members to events owned by the organizer.
- Allow staff members to authenticate through the existing login page.
- Restrict staff check-in to events assigned to the authenticated staff member.
- Reject check-in attempts for events to which the staff member is not assigned.
- Keep public staff registration disabled.

### 11. Organizer Dashboard

- View events created by the authenticated organizer.
- Create, edit, publish and unpublish events.
- Manage ticket tiers.
- View ticket sales summaries.
- Monitor ticket check-in statistics.
- Create and assign staff accounts to events.

### 12. Security and Continuous Integration

- Apply security response headers.
- Rate-limit login and ticket check-in requests.
- Store application secrets in environment variables.
- Protect API routes using JWT authentication.
- Enforce role and resource ownership checks.
- Use parameterised SQL queries.
- Exclude environment files and local database files from Git.
- Run automated tests through GitHub Actions on pushes and pull requests.

See [`docs/security-checklist.md`](docs/security-checklist.md) for the security implementation checklist and remaining production considerations.

## Technology Stack

| Technology | Purpose |
|---|---|
| JavaScript (ES Modules) | Application development |
| Node.js | Backend runtime |
| Node.js HTTP module | HTTP server |
| Node.js `node:sqlite` | SQLite database integration |
| SQLite | Relational database |
| HTML | Browser interface |
| CSS | Frontend styling |
| Browser JavaScript | Frontend functionality |
| `qrcode` | QR code generation |
| `jsqr` | Browser-based QR scanning |
| `node:test` | Automated testing |
| Git and GitHub | Version control and collaboration |
| GitHub Actions | Continuous integration |

The frontend uses plain HTML, CSS and JavaScript ES modules without a frontend framework or build tool.

## Project Structure

```text
event-ticketing-booking-system/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── PRD.md
│   ├── architecture.md
│   ├── user-stories.md
│   ├── milestones.md
│   ├── ai-log.md
│   ├── api-examples.md
│   └── security-checklist.md
├── public/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── pages/
│   │   ├── vendor/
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
│   └── create-staff.js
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
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

The SQLite database is created locally under the `data/` directory by default. Database files are excluded from Git.

## Getting Started

### Prerequisites

Install the following:

- Node.js v24 or a compatible version that supports `node:sqlite`.
- npm.
- Git.

### 1. Clone the Repository

```bash
git clone https://github.com/Elias768-collab/Event-Ticketing-Booking-System.git
```

### 2. Navigate into the Project

```bash
cd Event-Ticketing-Booking-System
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Generate two separate secrets:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Add the generated values to `.env`:

```env
PORT=4000
JWT_SECRET=your_generated_jwt_secret
TICKET_TOKEN_SECRET=your_generated_ticket_token_secret
```

Use different values for the two secrets. Never commit `.env` or share its contents.

Refer to `.env.example` for the environment variables supported by the application.

### 5. Seed the Database

```bash
npm run seed
```

The seed script creates sample event data when the database does not already contain events. If event data already exists, seeding is skipped to avoid duplicate records.

### 6. Start the Application

```bash
npm start
```

The application runs locally at:

```text
http://localhost:4000
```

The port can be changed through the `PORT` environment variable.

### 7. Check Server Health

```bash
curl http://localhost:4000/health
```

A successful response confirms that the server is running.

## Running the Application

## Production Deployment

VenueLink is deployed and accessible through Render.

**Live Application:** https://event-ticketing-booking-system.onrender.com

### Deployment Configuration

The application is deployed as a Node.js web service using the `main` branch of this GitHub repository.

| Setting | Value |
|---|---|
| Hosting platform | Render |
| Runtime | Node.js |
| Build command | `npm install` |
| Start command | `node src/server.js` |
| Database | SQLite |
| Deployment branch | `main` |

### Environment Variables

The deployed application requires the following environment variables:

| Variable | Purpose |
|---|---|
| `PORT` | HTTP server port provided by Render |
| `JWT_SECRET` | Signs authentication tokens |
| `TICKET_TOKEN_SECRET` | Signs digital ticket tokens |
| `DATABASE_PATH` | Configures the SQLite database file location |

The JWT and ticket-token secrets must be separate, randomly generated values of at least 32 characters. Secret values must never be committed to the repository.

### Deployment Verification

The deployed application was tested successfully.

Verified workflows include:

- Homepage and health endpoint availability.
- Organizer and attendee registration and login.
- Event creation, ticket-tier management and publishing.
- Organizer-managed staff account creation.
- Ticket booking and simulated payment.
- QR ticket generation.
- Staff login and QR ticket check-in.
- Rejection of duplicate ticket scans.
- Mobile browser compatibility on Android.

### Hosting Limitations

The application currently uses SQLite on Render's free web-service filesystem. Render Free does not provide persistent disks, so database records may be lost when the service restarts, redeploys or spins down.

The deployed application is suitable for demonstration and evaluation, but persistent production data storage requires a persistent database solution.

The application provides the following main workflows:

- **Attendees:** Register, log in, discover events, book tickets, make mock payments, manage bookings and access QR tickets.
- **Organizers:** Create and manage events, manage ticket tiers, monitor sales and create event staff accounts.
- **Staff:** Log in and validate tickets for events assigned to them.

## API Endpoints

The REST API provides the following main endpoints:

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register an attendee or organizer |
| POST | `/api/auth/login` | Authenticate a user |
| POST | `/api/auth/change-password` | Change attendee password |
| POST | `/api/events` | Create an event |
| GET | `/api/events` | Search and filter published events |
| GET | `/api/events/mine` | List the organizer's events |
| POST | `/api/events/:id/tiers` | Add a ticket tier |
| POST | `/api/events/:id/publish` | Publish an event |
| POST | `/api/events/:id/unpublish` | Unpublish an event |
| PATCH | `/api/events/:id` | Update an eligible draft event |
| POST | `/api/bookings` | Create a booking |
| POST | `/api/bookings/:reference/pay` | Pay for a booking |
| GET | `/api/bookings/:reference/cancellation-preview` | Preview cancellation and refund details |
| POST | `/api/bookings/:reference/cancel` | Cancel a booking |
| POST | `/api/waitlist` | Join a ticket-tier waitlist |
| GET | `/api/waitlist/offers` | List active waitlist offers |
| POST | `/api/waitlist/offers/:offerId/accept` | Accept a waitlist offer |
| POST | `/api/staff` | Create a staff account and assign it to an event |
| POST | `/api/checkin` | Validate and check in a ticket |

Protected endpoints require a valid JWT bearer token and the appropriate user role.

For request and response examples, see [`docs/api-examples.md`](docs/api-examples.md).

## Testing

The project uses Node.js's built-in testing tools:

- `node:test`
- `node:assert/strict`

Run the complete automated test suite:

```bash
npm test
```
**Latest verified test result: 137 tests passed, 0 failed.**

The automated tests cover:

- Event creation, editing and validation.
- Event publishing and unpublishing.
- Event searching, filtering and sorting.
- Ticket-tier creation and inventory management.
- Booking creation, payment and cancellation.
- Booking ownership and state transitions.
- Refund calculations and cancellation rules.
- Waitlist registration, offers and expiry.
- Automatic expiry of pending bookings.
- HTTP routing and application behaviour.
- SQLite inventory reservation and database operations.
- Signed ticket token generation and verification.
- Valid, forged, duplicate and simultaneous ticket check-in attempts.
- Staff authorization and event-level assignment.
- Concurrent booking attempts and overselling prevention.

### Overselling Demonstration

Run:

```bash
npm run oversell
```

The demonstration creates a ticket tier with one available seat and sends 50 simultaneous booking attempts.

Expected result:

- 1 successful booking.
- 49 `SOLD_OUT` responses.

This demonstrates how atomic database operations protect ticket inventory against overselling.

### Demo Script

Run:

```bash
npm run demo
```

This executes the project's demonstration workflow.

## Important Implementation Notes

- The production application uses the SQLite repository.
- The in-memory repository is available for isolated application tests.
- Payments are simulated through a mock payment gateway; no real payment provider or card details are involved.
- Authentication uses signed JWT bearer tokens.
- Ticket QR tokens are signed using HMAC-SHA256.
- Staff check-in authorization is enforced by the backend.
- Organizers can only manage events they own and assign staff to those events.
- SQLite database files are generated locally and excluded from the repository.
- Automated tests are configured to run through GitHub Actions.

## Documentation

Additional project documentation is available in the `docs/` directory:

| Document | Description |
|---|---|
| `PRD.md` | Product requirements and scope |
| `architecture.md` | System architecture and design |
| `user-stories.md` | User requirements and workflows |
| `milestones.md` | Development milestones |
| `ai-log.md` | Development history, AI assistance, challenges and learning outcomes |
| `api-examples.md` | API request and response examples |
| `security-checklist.md` | Security implementation checklist |

## Project Status

**Core implementation completed through Build 11.**

VenueLink includes event management, event discovery, ticket inventory, bookings, mock payments, refunds, waitlists, booking expiry, authentication, digital QR tickets, staff check-in and organizer-managed staff assignments.

The application has been successfully deployed to Render and verified through its live user workflows on desktop and Android mobile browsers.

The automated test suite has 137 passing tests.

The project is ready for final demonstration and submission.


## Author

**Software Engineering Capstone Project**

GitHub: [Elias768-collab](https://github.com/Elias768-collab)

Repository: [Event Ticketing and Booking System](https://github.com/Elias768-collab/Event-Ticketing-Booking-System)