
import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../src/repositories/memory.js";
import { createBookingService } from "../src/services/bookingService.js";
import { createEventService } from "../src/services/eventService.js";
import { createMockPaymentGateway } from "../src/lib/mockPaymentGateway.js";
import { createClock } from "../src/lib/clock.js";

async function createBookingTestContext() {
  const repository = createMemoryRepository();
  const eventService = createEventService(repository);
  const paymentGateway = createMockPaymentGateway();
  const clock = createClock();

  const bookingService = createBookingService(
    repository,
    paymentGateway,
    { clock }
  );


  // Create and publish an event with an available ticket tier.
  const organizerId = "organizer-1";

  const event = await eventService.createEvent(
    {
      title: "Backend Conference",
      description: "A test event",
      city: "Lagos",
      venue: "Landmark Centre",
      date: "2027-03-15",
    },
    organizerId
  );

  const tier = await eventService.addTier(
    event.id,
    {
      name: "Regular",
      priceCents: 1500000,
      capacity: 100,
    },
    organizerId
  );

  await eventService.publishEvent(event.id, organizerId);

  return {
    repository,
    bookingService,
    paymentGateway,
    tier,
    clock,
    event,
  };
}

// Test 1: A user can create a pending booking.
test("creates a pending booking and reserves tickets", async () => {
  const { bookingService, repository, tier } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 2,
    userId: "user-1",
  });

  assert.equal(booking.status, "pending");
  assert.equal(booking.quantity, 2);
  assert.equal(booking.amountCents, 3000000);
  assert.equal(
    (await repository.findTierById(tier.id)).sold,
    2
  );
});

// Test 2: Successful payment changes the booking status to paid.
test("successfully pays for a pending booking", async () => {
  const { bookingService, tier} = await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "user-1",
  });

  const paidBooking = await bookingService.payBooking(
    booking.reference,
    "user-1"
  );

  assert.equal(paidBooking.status, "paid");
  assert.ok(paidBooking.transactionId);
});

// Test 3: Declined payment leaves the booking pending.
test("keeps booking pending when payment is declined", async () => {
  const { bookingService, repository, tier } = 
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "user-1",
  });

  await assert.rejects(
    bookingService.payBooking(booking.reference, "user-1", {
      outcome: "declined",
    }),
    { code: "PAYMENT_DECLINED" }
  );

  const unchangedBooking = await repository.findBookingByReference(
    booking.reference
  );

  assert.equal(unchangedBooking.status, "pending");
});

// Test 4: Another user cannot pay for the booking.
test("prevents another user from paying for a booking", async () => {
  const { bookingService, tier } = await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "user-1",
  });

  await assert.rejects(
    bookingService.payBooking(booking.reference, "user-2"),
    { code: "FORBIDDEN" }
  );

  assert.equal(booking.status, "pending");
});

// Test 5: A booking cannot be paid for twice.
test("prevents double payment", async () => {
  const { bookingService, tier } = await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "user-1",
  });

  await bookingService.payBooking(booking.reference, "user-1");

  await assert.rejects(
    bookingService.payBooking(booking.reference, "user-1"),
    { code: "INVALID_TRANSITION" }
  );

  assert.equal(booking.status, "paid");
});

// Test 6: Cancelling a pending booking releases reserved tickets.
test("cancels a pending booking and releases reserved tickets", async () => {
  const { bookingService, repository, tier } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 3,
    userId: "user-1",
  });

  await bookingService.cancelBooking(booking.reference, "user-1");

  const updatedTier = await repository.findTierById(tier.id);

  assert.equal(booking.status, "cancelled");
  assert.equal(updatedTier.sold, 0);
});

// Test 7: Cancelling a paid booking 10 days before the event gives a full refund.
test("refunds 100% when a paid booking is cancelled 10 days before the event", async () => {
  const { bookingService, repository, tier, clock } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 2,
    userId: "user-1",
  });

  await bookingService.payBooking(booking.reference, "user-1");

  clock.set("2027-03-05T00:00:00.000Z");

  const result = await bookingService.cancelBooking(
    booking.reference,
    "user-1"
  );

  assert.equal(result.status, "refunded");
  assert.equal(result.refundPercentage, 100);
  assert.equal(result.refundAmountCents, 3000000);
  assert.equal(
    (await repository.findTierById(tier.id)).sold,
    0
  );
});

// Test 8: Cancelling a paid booking 3 days before the event gives a 50% refund.
test("refunds 50% when a paid booking is cancelled 3 days before the event", async () => {
  const { bookingService, repository, tier, clock } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 2,
    userId: "user-1",
  });

  await bookingService.payBooking(booking.reference, "user-1");

  clock.set("2027-03-12T00:00:00.000Z");

  const result = await bookingService.cancelBooking(
    booking.reference,
    "user-1"
  );

  assert.equal(result.status, "refunded");
  assert.equal(result.refundPercentage, 50);
  assert.equal(result.refundAmountCents, 1500000);
  assert.equal(
    (await repository.findTierById(tier.id)).sold,
    0
  );
});

// Test 9: Cancelling a paid booking 1 day before the event gives no refund.
test("gives no refund but releases seats when cancelled 1 day before the event", async () => {
  const { bookingService, repository, tier, clock } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 2,
    userId: "user-1",
  });

  await bookingService.payBooking(booking.reference, "user-1");

  clock.set("2027-03-14T00:00:00.000Z");

  const result = await bookingService.cancelBooking(
    booking.reference,
    "user-1"
  );

  assert.equal(result.status, "cancelled");
  assert.equal(result.refundPercentage, 0);
  assert.equal(result.refundAmountCents, 0);
  assert.equal(
    (await repository.findTierById(tier.id)).sold,
    0
  );
});

// Test 10: Cancelling an already cancelled or refunded booking is rejected.
test("prevents cancelling the same paid booking twice", async () => {
  const { bookingService, repository, tier, clock } =
    await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 2,
    userId: "user-1",
  });

  await bookingService.payBooking(booking.reference, "user-1");

  clock.set("2027-03-05T00:00:00.000Z");

  await bookingService.cancelBooking(booking.reference, "user-1");

  await assert.rejects(
    bookingService.cancelBooking(booking.reference, "user-1"),
    { code: "INVALID_TRANSITION" }
  );

  assert.equal(
    (await repository.findTierById(tier.id)).sold,
    0
  );
});

test("rejects payment for a pending booking after its hold expires", async () => {
  const {
    bookingService,
    tier,
    clock,
  } = await createBookingTestContext();

  const booking = await bookingService.createBooking({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-1",
  });

  // Move the clock to exactly 15 minutes after booking creation.
  clock.set(
    new Date(
      new Date(booking.createdAt).getTime() + 30 * 60 * 1000
    )
  );

  await assert.rejects(
    bookingService.payBooking(booking.reference, "attendee-1"),
    { code: "BOOKING_EXPIRED" }
  );
});