import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../src/repositories/memory.js";
import { createEventService } from "../src/services/eventService.js";
import { createBookingService } from "../src/services/bookingService.js";
import { createMockPaymentGateway } from "../src/lib/mockPaymentGateway.js";
import { createCheckinService } from "../src/services/checkinService.js";
import { createTicketToken } from "../src/lib/ticketToken.js";

const SECRET = "build-nine-test-secret-at-least-32-characters";

async function createCheckinContext() {
  const repository = createMemoryRepository();
  const eventService = createEventService(repository);
  const bookingService = createBookingService(
    repository,
    createMockPaymentGateway()
  );

  const event = await eventService.createEvent({
    title: "Check-in Test Event",
    description: "Event for automated check-in tests",
    city: "Lagos",
    venue: "Test Venue",
    date: "2027-03-15",
  }, "organizer-1");

  const tier = await eventService.addTier(event.id, {
    name: "Regular",
    priceCents: 1500000,
    capacity: 10,
  }, "organizer-1");

  await eventService.publishEvent(event.id, "organizer-1");

  // Assign two staff members so normal and simultaneous scans can be tested.
  await repository.createStaffAssignment({
    id: "assignment-1",
    staffId: "staff-1",
    eventId: event.id,
    organizerId: "organizer-1",
  });

  await repository.createStaffAssignment({
    id: "assignment-2",
    staffId: "staff-2",
    eventId: event.id,
    organizerId: "organizer-1",
  });

  const pendingBooking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-1",
  });

  const paidBooking = await bookingService.payBooking(
    pendingBooking.reference,
    "attendee-1"
  );

  const token = createTicketToken(paidBooking, SECRET);
  const checkinService = createCheckinService(repository, SECRET);

  return { repository, paidBooking, token, checkinService };
}

test("checks in a valid paid ticket", async () => {
  const { checkinService, paidBooking } = await createCheckinContext();

  const result = await checkinService.checkIn(
    createTicketToken(paidBooking, SECRET),
    "staff-1"
  );

  assert.equal(result.status, "checked_in");
  assert.equal(result.checkedInBy, "staff-1");
  assert.ok(result.checkedInAt);
});

test("rejects check-in by staff not assigned to the event", async () => {
  const { checkinService, token } = await createCheckinContext();

  await assert.rejects(
    checkinService.checkIn(token, "unassigned-staff"),
    {
      code: "FORBIDDEN",
      message: "You are not assigned to this event.",
    }
  );
});

test("rejects a forged ticket token", async () => {
  const { checkinService, token } = await createCheckinContext();

  const forgedToken = `${token.slice(0, -4)}fake`;

  await assert.rejects(
    checkinService.checkIn(forgedToken, "staff-1"),
    { code: "INVALID_TICKET_TOKEN" }
  );
});

test("rejects a second scan of an already checked-in ticket", async () => {
  const { checkinService, token } = await createCheckinContext();

  await checkinService.checkIn(token, "staff-1");

  await assert.rejects(
    checkinService.checkIn(token, "staff-1"),
    { code: "ALREADY_CHECKED_IN" }
  );
});

test("allows only one successful check-in from simultaneous scans", async () => {
  const { checkinService, token } = await createCheckinContext();

  const results = await Promise.allSettled([
    checkinService.checkIn(token, "staff-1"),
    checkinService.checkIn(token, "staff-2"),
  ]);

  const successfulScans = results.filter(
    (result) => result.status === "fulfilled"
  );

  const rejectedScans = results.filter(
    (result) => result.status === "rejected"
  );

  assert.equal(successfulScans.length, 1);
  assert.equal(rejectedScans.length, 1);
  assert.equal(rejectedScans[0].reason.code, "ALREADY_CHECKED_IN");
});
