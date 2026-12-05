# Security Checklist

## Authentication and Access Control

- [x] Passwords are hashed using Node.js scrypt.
- [x] Authentication uses signed JWT tokens.
- [x] Public registration permits only attendee and organizer roles.
- [x] Staff account creation is restricted to trusted provisioning; public staff registration is disabled.
- [x] Organizer routes enforce organizer permissions.
- [x] Check-in routes require an authenticated staff account.

## Ticket QR Security

- [x] Ticket QR tokens are signed using HMAC-SHA256.
- [x] Ticket tokens contain booking identifiers, not attendee passwords or personal details.
- [x] Ticket signatures are verified before check-in.
- [x] Forged tokens are rejected.
- [x] Only paid bookings can be checked in.
- [x] Repeated check-ins are rejected.
- [x] Repository check-in updates use a conditional status change to prevent duplicate check-ins.

## Application Security

- [x] X-Content-Type-Options: nosniff.
- [x] X-Frame-Options: DENY.
- [x] Referrer-Policy: strict-origin-when-cross-origin.
- [x] Permissions-Policy restricts camera access to the same origin.
- [x] Login and check-in endpoints have request rate limits.
- [x] Frontend user-facing messages are rendered using textContent.
- [x] Environment files containing secrets are excluded from Git.

## Secrets and Configuration

- [x] JWT_SECRET must contain at least 32 characters.
- [x] TICKET_TOKEN_SECRET must contain at least 32 characters.
- [x] .env.example documents the required environment variables.
- [ ] Production secrets must be configured outside the source repository.
- [ ] Production deployment must use HTTPS.

## Testing and Deployment

- [x] Automated tests cover forged ticket tokens.
- [x] Automated tests cover duplicate check-in attempts.
- [x] Automated tests cover simultaneous check-in attempts.
- [x] The complete automated test suite passes.
- [ ] GitHub Actions CI must pass on the final Build 9 push and pull request.

## Known Limitations

- The rate limiter uses in-memory storage. A multi-instance production deployment
  should use shared storage such as Redis.
- The payment gateway is a mock implementation, not a live payment integration.
- Camera access requires localhost or a secure HTTPS context in supported browsers.
