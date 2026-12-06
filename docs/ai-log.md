# AI Usage Log

This document records AI assistance used during the development of the Event Ticketing and Booking System capstone.

It documents areas where AI supported implementation, troubleshooting and learning, alongside the developer's review, testing and contributions.

## Build 1 – Core Inventory and Booking Logic

- Used AI to clarify implementation requirements and explain JavaScript concepts.
- Used AI assistance to troubleshoot implementation issues.
- Reviewed, tested and worked to understand the code before committing.

## Build 2 – Event Search, Sorting, Backlog and First Tests

### 1. Stable Merge Sort

- **AI assistance:** Discussed and implemented a stable merge sort algorithm.
- **Purpose:** Sort event summaries without modifying the original array.
- **My contribution:** Reviewed the implementation and ran automated tests for ascending order, stability, empty arrays and immutability.

### 2. Event Publishing

- **AI assistance:** Worked through event publishing and event summary functionality.
- **Purpose:** Ensure events require at least one ticket tier before publication and that public listings contain published events.
- **My contribution:** Integrated the functions into the inventory module and tested publishing behaviour.

### 3. Event Search and Filtering

- **AI assistance:** Developed search, filtering and sorting logic.
- **Purpose:** Support title, venue, city, date, price and availability filters.
- **My contribution:** Integrated the implementation and tested filtering, sorting, validation and input immutability.

### 4. Automated Testing

- **AI assistance:** Guided the creation of tests using Node.js built-in `node:test` and `node:assert/strict`.
- **Purpose:** Verify domain behaviour and prevent regressions.
- **My contribution:** Created and ran the test files, investigated failures, corrected the DomainError argument order and reran the complete test suite.

### 5. Validation and Error Handling

- **AI assistance:** Helped identify inconsistencies in error construction and improve date validation.
- **My contribution:** Applied the corrections and verified them through automated tests.

## Build 3 – Architecture, State Machine and Server Skeleton

### AI Assistance

- Used AI assistance to implement and understand the booking state machine, HTTP router, HTTP application handler, server configuration and server entry point.
- Reviewed architectural separation between domain logic, HTTP handling and server startup.
- Used AI-assisted debugging to identify and fix an undeclared `matchedRoute` variable in the HTTP application.

### Implementation

- Added explicit booking lifecycle transitions and invalid-transition protection.
- Implemented a lightweight HTTP router supporting HTTP methods, paths and route parameters.
- Implemented a Node.js HTTP application with JSON responses, request-body parsing, static-file serving and consistent error responses.
- Added protection against path traversal outside the public directory.
- Added server configuration and startup through `npm start`.
- Added a public homepage and `/health` endpoint.

### Testing

- Added booking state-machine tests for permitted and prohibited transitions.
- Added router tests for matching, parameters and HTTP methods.
- Added HTTP application tests covering health checks, static files, unknown routes, invalid JSON, valid JSON, path traversal and internal error handling.
- Verified the server through actual HTTP requests.

### Outcome

- All 59 project tests passed at the completion of this build.
- Server startup and HTTP health checks were verified successfully.
- Build 3 implementation completed.

## Build 4 – Working REST API

### Areas Where AI Assisted

- Designing the in-memory repository and separating data access from business logic.
- Implementing the event and booking services.
- Implementing the mock payment gateway.
- Connecting event and booking routes to the HTTP application.
- Writing API-level tests using Node.js `node:test`.
- Preparing curl examples for the REST API.

### Implementation Completed

- Event creation, ticket-tier creation and publishing.
- Event search, filtering and sorting.
- Booking creation with inventory reservation.
- Mock payment processing for successful and declined payments.
- Booking ownership verification.
- Booking cancellation.
- Consistent API error responses.

### My Review and Learning

I reviewed the implementation and tested the services and API behaviour. I learned how repositories, services and routes work together, how asynchronous operations are handled, and how HTTP status codes communicate API outcomes.

I also used curl to test the API independently of the automated test suite.

### Reflection

This build helped me understand how to connect domain logic to a working REST API while keeping responsibilities separated across application layers.

## Build 5 – SQLite and the Overselling Fix

### 1. SQLite Database Design

- **AI assistance:** Guided the design and implementation of the SQLite schema and database connection using Node.js's built-in `node:sqlite` module.
- **Purpose:** Replace the production server's temporary in-memory storage with persistent relational storage.
- **Implementation:** Created tables for users, events, ticket tiers and bookings, with primary keys, foreign keys, unique constraints and check constraints.
- **My contribution:** Integrated the database files and verified that the schema created the expected tables.

### 2. SQLite Repository

- **AI assistance:** Helped adapt the existing repository interface to SQLite while keeping the service layer unchanged.
- **Purpose:** Separate database operations from business logic and maintain compatibility with the existing application architecture.
- **Implementation:** Added `src/repositories/sqlite.js` with parameterised SQL queries using `?` placeholders.
- **My contribution:** Integrated the repository and verified its behaviour through the existing API and automated tests.

### 3. Reproducing the Overselling Problem

- **AI assistance:** Helped design a demonstration involving 50 simultaneous booking attempts for a ticket tier with only one available seat.
- **Purpose:** Understand why checking inventory in application code alone is insufficient for protecting shared inventory under concurrent requests.
- **Initial observation:** The first implementation allowed multiple booking records to be created even though the inventory counter remained constrained by the database.
- **Learning:** A database constraint on the final inventory value does not, by itself, make a multi-step booking operation safe. The reservation and booking-record creation must be handled as one protected operation.

### 4. Atomic Inventory Reservation

- **AI assistance:** Guided the implementation of a conditional SQL update and transaction-based booking operation.
- **Purpose:** Ensure that a ticket reservation succeeds only when sufficient inventory remains.
- **Implementation:** Used a conditional SQL statement:

```sql
UPDATE ticket_tiers
SET sold = sold + ?
WHERE id = ?
  AND sold + ? <= capacity;
```

The application checks the number of affected rows. If no row is updated, the operation returns a `SOLD_OUT` error.

The inventory update and booking insertion are performed within a database transaction so that a failed operation does not leave a partial booking record.

- **My contribution:** Integrated the fix, ran the overselling demonstration and verified the resulting inventory and booking records.

### 5. Overselling Regression Test

- **AI assistance:** Helped design an automated regression test for the concurrency scenario.
- **Purpose:** Prevent future changes from reintroducing the overselling problem.
- **Implementation:** Added `test/oversell.test.js`.
- **Verification:** The test sends 50 booking attempts for one available seat and checks that exactly one succeeds, 49 return `SOLD_OUT`, and only one booking record is created.

### 6. Database Persistence and Seeding

- **AI assistance:** Guided the integration of the SQLite repository into the production server and the creation of a database seed script.
- **Purpose:** Ensure data survives server restarts and provide a repeatable way to populate an empty database.
- **Implementation:** Added `scripts/seed.js` and the `npm run seed` command. The script checks for existing events before inserting sample data.
- **My contribution:** Created an event through the API, stopped and restarted the server, and queried the event again to verify that its data persisted.
- **Verification:** Ran the seed command twice against an already populated database. Both runs correctly skipped seeding.

### 7. Build 5 Verification

The complete automated test suite passed:

- **Total tests:** 72
- **Passed:** 72
- **Failed:** 0

The overselling demonstration produced:

| Measurement | Result |
|---|---:|
| Booking attempts | 50 |
| Successful bookings | 1 |
| Failed bookings | 49 |
| `SOLD_OUT` responses | 49 |
| Seats sold | 1 |
| Booking records created | 1 |
| Available seats | 0 |

Data persistence was also verified through a server restart.

### Learning Outcomes

- Understanding relational database design and SQL constraints.
- Using Node.js's built-in SQLite module.
- Understanding parameterised SQL queries and why they matter.
- Understanding why a multi-step inventory operation needs transaction protection.
- Learning how conditional SQL updates can enforce inventory limits.
- Understanding the difference between an application-level availability check and a database-level atomic reservation.
- Using automated regression tests to verify concurrency-sensitive behaviour.
- Understanding how persistent repositories fit into a layered backend architecture.

### Reflection

Build 5 helped me understand that protecting inventory is not simply about checking whether tickets are available before creating a booking.

The important lesson was that the database must enforce the reservation safely. A conditional SQL update, combined with a transaction, ensures that competing booking requests cannot reserve more tickets than the available capacity.

This build also introduced me to persistent database integration and gave me practical experience investigating and fixing an overselling problem rather than only implementing the expected successful booking flow.

## Overall Development Practice

Throughout the project, AI assistance was used as a development and learning aid for understanding requirements, exploring implementation approaches, troubleshooting errors and reviewing technical concepts.

The implementation was integrated and verified through local execution, automated tests and manual API requests. The objective has been to understand the decisions behind the code rather than simply copy generated solutions.

### Build 6 – Frontend Website

- **AI assistance:** Used AI guidance to structure the frontend, implement reusable DOM utilities, connect page modules to a mock API layer, and troubleshoot booking and payment behaviour.
- **Purpose:** Build a functional event discovery and ticket booking interface without introducing a frontend framework or build step.
- **Implementation:** Added `public/index.html`, `public/event.html`, `public/css/styles.css`, and JavaScript modules under `public/js/` for UI utilities, mock data, API abstraction, event discovery and event details.
- **Key features:** Event search, city and price filtering, sorting, ticket selection, quantity validation, booking summaries, countdown display and mock payment processing.
- **Persistence:** Used browser Local Storage to persist mock event inventory and booking records across page refreshes.
- **Payment behaviour:** Verified that declined payments leave bookings pending and that successful payment updates the existing booking. The retry interface still requires further verification, particularly when returning to a page after a reload.
- **My contribution:** Implemented and tested the frontend, investigated inventory persistence and payment behaviour, and verified the existing backend test suite.
- **Verification:** All 72 existing automated backend tests passed, with 0 failures.

**Known limitation:** The frontend currently uses mock data rather than the production SQLite-backed API. The active booking reference is held in page memory, so pending-booking recovery after a page reload is not yet implemented.

## Build 7 – Authentication, Authorization and Frontend Integration

### 1. User Authentication

- **AI assistance:** Used AI guidance to design and implement user registration, login, password hashing and token-based authentication.
- **Purpose:** Ensure users can securely access the application using registered accounts.
- **Implementation:** Added password hashing with Node.js `crypto.scrypt`, signed JWT authentication using HMAC SHA-256, and authentication services and routes.
- **My contribution:** Integrated the authentication modules, reviewed the password and token handling, and tested registration, login, invalid credentials and current-user retrieval.

### 2. Role-Based Access Control

- **AI assistance:** Helped design role-based authorization and protected API routes.
- **Purpose:** Restrict application operations according to user roles.
- **Implementation:** Added attendee and organizer roles, bearer-token verification and reusable authorization guards. Public registration is restricted to attendee and organizer roles.
- **My contribution:** Integrated the guards into the event and booking routes and tested unauthorized requests, invalid tokens and incorrect user roles.

### 3. Resource Ownership and Security

- **AI assistance:** Guided the implementation of ownership checks for events and bookings.
- **Purpose:** Prevent users from accessing or modifying resources belonging to other users.
- **Implementation:** Connected event ownership to authenticated organizer IDs and booking ownership to authenticated attendee IDs. Added protected endpoints for retrieving personal bookings and organizer events.
- **My contribution:** Reviewed the ownership checks and added API tests to verify that attendees cannot access other users' bookings and organizers cannot modify other organizers' events.

### 4. Frontend Integration

- **AI assistance:** Helped connect the browser-based frontend to the production REST API and implement authentication session handling.
- **Purpose:** Replace the mock frontend workflow with real API communication.
- **Implementation:** Added the API client, session management, login and signup page, My Tickets page and Organizer Dashboard. Integrated event creation, ticket-tier management, publishing, unpublishing, booking and payment workflows.
- **My contribution:** Integrated the frontend modules, tested the pages in the browser and verified that attendee and organizer operations were restricted to the appropriate roles.

### 5. Event Publishing and Unpublishing

- **AI assistance:** Helped connect the existing domain-level unpublishing functionality to the repositories, event service, protected API route and organizer dashboard.
- **Purpose:** Allow organizers to remove their published events from public discovery without deleting the event or its ticket tiers.
- **Implementation:** Added unpublishing support to both SQLite and in-memory repositories and exposed a protected `POST /api/events/:id/unpublish` endpoint.
- **My contribution:** Implemented the dashboard interaction and added API tests for ownership protection, public visibility and republishing. Verified the feature manually in the browser.

### 6. Testing and Verification

- **AI assistance:** Guided the creation and troubleshooting of authentication, token, password and API security tests.
- **Purpose:** Verify authentication, authorization, ownership enforcement and frontend integration.
- **My contribution:** Reviewed test failures, corrected implementation issues, ran syntax checks and tested the application through the browser.
- **Verification:** All 97 automated tests passed, with 0 failures. The unpublish feature and organizer workflow were also verified manually in the browser.

### Learning Outcomes

- Understanding password hashing and secure password verification.
- Understanding JWT signing, verification, expiration and algorithm validation.
- Understanding authentication versus authorization.
- Implementing role-based access control and resource ownership checks.
- Connecting browser-based JavaScript modules to a protected REST API.
- Understanding how session storage can maintain authentication state in a browser tab.
- Understanding how authentication and authorization fit into a layered backend architecture.

### Reflection

Build 7 helped me understand that authentication is more than checking whether a user has logged in. The server must verify the user's identity, establish their role and enforce ownership before allowing access to protected resources.

I also learned how to connect a frontend application to a production API while keeping identity and authorization decisions on the server rather than trusting information supplied by the browser.


## Build 8 – Refunds, Waitlists and Booking Expiry

### 1. Refund Policy and Cancellation Preview

- **AI assistance:** Helped design and implement a time-based refund policy and cancellation preview workflow.
- **Purpose:** Apply consistent refund rules when attendees cancel paid bookings.
- **Implementation:** Added a refund policy module with 100%, 50% and 0% refund levels based on the time remaining before an event. Added a cancellation-preview endpoint and refund details to booking cancellation.
- **My contribution:** Integrated the policy into the booking service, tested refund boundaries and verified the cancellation flow manually in the browser.

### 2. Waitlist Management and Timed Offers

- **AI assistance:** Guided the implementation of waitlist services, repository operations, API routes and attendee-facing functionality.
- **Purpose:** Allow attendees to access tickets that become available after a booking is cancelled or an offer expires.
- **Implementation:** Added FIFO waitlist entries, duplicate-entry protection, timed ticket offers, active-offer listing, offer acceptance and expiry handling. Updated both the in-memory and SQLite repositories.
- **My contribution:** Integrated the routes and frontend interactions, ran automated tests and manually verified waitlist registration and duplicate-entry prevention.

### 3. Unpaid Booking Expiry and Inventory Release

- **AI assistance:** Helped implement configurable booking holds and maintenance processing for expired pending bookings.
- **Purpose:** Prevent unpaid bookings from holding ticket inventory indefinitely.
- **Implementation:** Added an injectable clock, configurable booking hold duration and maintenance jobs that expire pending bookings and release inventory safely.
- **My contribution:** Integrated the maintenance logic and verified the relevant automated tests.

### 4. Frontend Integration

- **AI assistance:** Helped connect cancellation previews, refund confirmation and waitlist functionality to the attendee pages.
- **Purpose:** Make the new booking lifecycle features available through the website.
- **Implementation:** Updated the event page to support joining a waitlist when a ticket tier is sold out. Updated My Tickets to display bookings, preview cancellation refunds, cancel eligible bookings and display and accept active waitlist offers.
- **My contribution:** Tested the flows in the browser and investigated a quantity-validation issue caused by the event API returning `capacity` and `sold` rather than `seatsLeft`. Corrected the availability calculation using `capacity - sold`.

### 5. Database Migration and Debugging

- **AI assistance:** Helped investigate a server startup failure caused by duplicate SQLite column additions.
- **Purpose:** Ensure refund-related database migrations work with both existing and newly created databases.
- **Implementation:** Removed unconditional refund-column `ALTER TABLE` statements from the schema and retained conditional column checks in the database migration logic.
- **My contribution:** Applied the correction, restarted the server successfully and verified that the migration no longer failed.

### 6. Testing and Verification

- **AI assistance:** Helped design and troubleshoot tests for refund policies, cancellation, waitlist offers and maintenance behaviour.
- **Purpose:** Verify the new booking lifecycle functionality and prevent regressions.
- **My contribution:** Ran the complete automated suite and manually tested booking, cancellation, refund confirmation, waitlist registration and duplicate-entry prevention.
- **Verification:** All 118 automated tests passed, with 0 failures.

### Learning Outcomes

- Understanding time-based refund calculations and boundary conditions.
- Understanding how cancellation previews can separate user confirmation from the actual cancellation operation.
- Implementing FIFO waitlist processing and time-limited offers.
- Understanding how to release reserved inventory safely.
- Using an injectable clock to make time-dependent behaviour testable.
- Understanding safe database migrations for existing SQLite databases.
- Connecting backend booking lifecycle features to browser-based attendee workflows.

### Reflection

Build 8 extended the booking lifecycle beyond creating and paying for tickets. I learned how cancellation, refunds, waitlist offers and unpaid-booking expiry affect ticket inventory and must work together without releasing the same seats more than once.

I also gained experience debugging a real database migration issue and a frontend availability calculation issue. The final implementation was verified through automated tests and manual browser checks.

## Build 9 – QR Check-in, CI and Security

### 1. Signed QR Tickets

- **AI assistance:** Helped implement signed ticket tokens and QR code generation.
- **Purpose:** Give attendees a verifiable digital ticket for event entry.
- **Implementation:** Added HMAC-SHA256 ticket tokens containing booking identifiers. Generated QR code images for paid bookings and displayed them on the My Tickets page.
- **My contribution:** Integrated the ticket data into the booking service and frontend, installed the QR generation dependency and verified that paid bookings display QR codes.

### 2. Staff Check-in

- **AI assistance:** Guided the implementation of the check-in service, protected API route and browser scanner.
- **Purpose:** Allow authorized event staff to validate tickets and record attendee entry.
- **Implementation:** Added a staff-only check-in endpoint, camera-based QR scanning, manual token entry and check-in records containing the staff ID and timestamp. Invalid, forged and repeated scans are rejected.
- **My contribution:** Created a staff account through the trusted provisioning script, logged in through the browser and tested successful and repeated scans.

### 3. Security Improvements

- **AI assistance:** Helped implement application security headers and request rate limiting.
- **Purpose:** Add basic protections to sensitive application endpoints.
- **Implementation:** Added security response headers and rate limits for login and check-in requests. Added environment configuration for separate JWT and ticket-token secrets.
- **My contribution:** Configured local secrets, tested the application and documented security considerations.

### 4. Automated Testing and CI

- **AI assistance:** Helped create tests for ticket verification and duplicate check-in protection and configure a GitHub Actions workflow.
- **Purpose:** Detect regressions and automatically run tests when code is pushed or submitted through a pull request.
- **Implementation:** Added tests for valid check-in, forged tokens, repeated scans and simultaneous scans. Configured GitHub Actions to install dependencies and run `npm test`.
- **My contribution:** Ran the complete test suite locally and verified the browser check-in workflow.
- **Verification:** All 122 automated tests passed locally, with 0 failures. The final GitHub Actions result is pending verification.

### 5. Learning Outcomes

- Understanding HMAC signing and signature verification.
- Understanding how QR codes can carry verifiable ticket tokens.
- Understanding why ticket tokens must be validated on the server.
- Implementing role-protected staff operations.
- Preventing duplicate check-ins through conditional repository updates.
- Understanding basic security headers and request rate limiting.
- Configuring automated testing with GitHub Actions.

### 6. Reflection

Build 9 extended the project from ticket booking into event entry management. I learned how to generate signed QR tickets, verify them on the server and prevent a ticket from being used for multiple check-ins.

I also learned that staff account creation and event-level staff assignment are separate concerns. The current implementation provisions staff through a trusted CLI process, while organizer-managed invitations and event-specific staff permissions remain future enhancements.

## Build 10 – Event and Account Enhancements

### 1. Event Categories and Discovery

- **AI assistance:** Helped implement event categories and category-based filtering.
- **Purpose:** Make event discovery more organized and allow attendees to find events by category.
- **Implementation:** Added event category support to event data and the event discovery interface.
- **My contribution:** Integrated the changes into the existing event creation and search workflows and tested them in the browser.

### 2. Event Management Improvements

- **AI assistance:** Guided the implementation of event descriptions, optional image URLs, start times and draft editing.
- **Purpose:** Provide organizers with more complete event information and the ability to update unpublished events.
- **Implementation:** Extended event creation and update functionality and added the corresponding frontend controls.
- **My contribution:** Tested event creation and draft editing through the Organizer Dashboard.

### 3. Organizer Sales Dashboard

- **AI assistance:** Helped implement the organizer sales overview.
- **Purpose:** Allow organizers to monitor event sales and ticket check-in activity.
- **Implementation:** Added sales summaries and ticket statistics to the Organizer Dashboard.
- **My contribution:** Integrated the dashboard into the browser frontend and verified the displayed information.

### 4. Attendee Password Management

- **AI assistance:** Guided the implementation of attendee password changes.
- **Purpose:** Allow authenticated attendees to update their account passwords.
- **Implementation:** Added the password-change workflow with password validation and secure password hashing.
- **My contribution:** Tested the password-change workflow through the browser.

### 5. Testing and Verification

- **AI assistance:** Helped troubleshoot implementation issues and review automated test failures.
- **Purpose:** Maintain existing functionality while introducing new event and account features.
- **My contribution:** Ran the automated test suite and manually verified the new browser workflows.

### Learning Outcomes

- Understanding how event categories improve search and filtering.
- Updating draft resources through API operations.
- Presenting sales information through a dashboard.
- Implementing authenticated password changes.
- Connecting new backend features to an existing browser frontend.

### Reflection

Build 10 expanded the event management and account functionality of VenueLink. I gained practical experience extending an existing application without introducing a frontend framework and learned how to connect new API capabilities to existing user workflows.

## Build 11 – Organizer-Managed Staff Accounts and Event-Level Check-in Authorization

### 1. Staff Account Creation

- **AI assistance:** Helped implement the staff service, API route, repository operations and organizer dashboard form.
- **Purpose:** Allow organizers to create staff accounts without enabling public staff registration.
- **Implementation:** Added `POST /api/staff`, staff account validation, password hashing and staff account creation.
- **My contribution:** Integrated the feature into the Organizer Dashboard and manually created a staff account using organizer credentials.

### 2. Event-Level Staff Assignment

- **AI assistance:** Guided the implementation of staff-event assignment storage in SQLite and the in-memory repository.
- **Purpose:** Ensure staff members can only check in tickets for events assigned to them.
- **Implementation:** Added the `staff_event_assignments` table, repository methods and organizer ownership validation.
- **My contribution:** Integrated the database and service changes and tested staff assignment through the browser.

### 3. Check-in Authorization

- **AI assistance:** Helped update the check-in service to verify staff assignment before accepting a ticket.
- **Purpose:** Prevent staff members from checking in tickets for events they are not assigned to.
- **Implementation:** The check-in service retrieves the ticket's event and verifies the staff-event assignment before recording check-in.
- **My contribution:** Tested successful check-in for an assigned event and rejection for an unassigned event.

### 4. Frontend Integration and Debugging

- **AI assistance:** Helped connect the staff creation form to the API and populate the event selector using the organizer's events.
- **Purpose:** Make staff account creation available directly from the Organizer Dashboard.
- **Implementation:** Added the staff form, API client function and JavaScript submission handler.
- **My contribution:** Investigated an event-loading issue and discovered that `organizer.html` was missing its JavaScript module reference. Added the correct script reference and verified that organizer events loaded and staff creation worked.

### 5. Testing and Verification

- **AI assistance:** Helped create and update tests for staff assignments and unauthorized check-in attempts.
- **Purpose:** Verify staff authorization and prevent regressions.
- **My contribution:** Ran the complete automated test suite and manually tested staff creation, login and event-level check-in restrictions.
- **Verification:** The automated test suite passed during development. The final test count will be recorded after the final submission run.

### Learning Outcomes

- Understanding how organizers can provision staff accounts securely.
- Understanding relational database relationships between users and events.
- Implementing event-level authorization in addition to role-based authorization.
- Understanding why authorization must be enforced by the backend.
- Debugging missing frontend JavaScript module references.
- Testing both successful and unauthorized check-in attempts.

### Reflection

Build 11 extended VenueLink's staff workflow by allowing organizers to create staff accounts and assign them to events they own. I learned that checking a user's role alone is not enough for event operations; the backend must also verify that the staff member has permission to access the specific event.
