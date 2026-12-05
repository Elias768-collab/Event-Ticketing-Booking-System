
import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../src/repositories/memory.js";
import { createEventService } from "../src/services/eventService.js";
import { createWaitlistService } from "../src/services/waitlistService.js";
import { createMaintenanceJob } from "../src/jobs/maintenance.js";
import { createClock } from "../src/lib/clock.js";

async function createMaintenanceContext() {
  const repository = createMemoryRepository();
  const eventService = createEventService(repository);
  const clock = createClock();

  const organizerId = "organizer-1";

  const event = await eventService.createEvent(
    {
      title: "Maintenance Test Event",
      description: "Testing booking expiry",
      city: "Lagos",
      venue: "Test Venue",
      date: "2027-03-15",
    },
   organizerId
  );

  const tier = await eventService.addTier(event.id, {
    name: "Regular",
    priceCents: 500000,
    capacity: 1,
  },
  organizerId
);

  const waitlistService = createWaitlistService(repository, {
    clock,
    offerDurationMs: 10 * 60 * 1000,
  });

  const maintenanceJob = createMaintenanceJob(
    repository,
    waitlistService,
    {
      clock,
      bookingHoldMs: 15 * 60 * 1000,
    }
  );

  return {
    repository,
    eventService,
    tier,
    clock,
    waitlistService,
    maintenanceJob,
  };
}

test("expires an old pending booking and offers its seat to the waitlist", async () => {
  const {
    repository,
    tier,
    clock,
    waitlistService,
    maintenanceJob,
  } = await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "attendee-1"
  );

  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-2",
  });

  // Advance beyond the 15-minute booking hold.
  clock.set(
    new Date(
      new Date(booking.createdAt).getTime() + 16 * 60 * 1000
    )
  );

  const result = await maintenanceJob.run();

  const updatedBooking = await repository.findBookingByReference(
    booking.reference
  );

  const updatedTier = await repository.findTierById(tier.id);

  assert.equal(updatedBooking.status, "cancelled");

  // The seat is released and immediately reserved for the waitlist offer.
  assert.equal(updatedTier.sold, 1);

  assert.equal(result.expiredBookings.length, 1);
  assert.equal(result.expiredBookings[0].offerCreated, true);

  const offers = await repository.listExpiredWaitlistOffers(
    new Date(clock.now().getTime() + 11 * 60 * 1000).toISOString()
  );

  assert.equal(offers.length, 1);
  assert.equal(offers[0].status, "active");
});

test("running maintenance twice does not release the same booking twice", async () => {
  const {
    repository,
    tier,
    clock,
    maintenanceJob,
  } = await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "attendee-1"
  );

  clock.set(
    new Date(
      new Date(booking.createdAt).getTime() + 16 * 60 * 1000
    )
  );

  const firstRun = await maintenanceJob.run();
  const secondRun = await maintenanceJob.run();

  const updatedTier = await repository.findTierById(tier.id);

  assert.equal(firstRun.expiredBookings.length, 1);
  assert.equal(secondRun.expiredBookings.length, 0);
  assert.equal(updatedTier.sold, 0);
});

test("does not expire a pending booking still inside its hold period", async () => {
  const { repository, tier, clock, maintenanceJob } =
    await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "attendee-1"
  );

  clock.set(
    new Date(
      new Date(booking.createdAt).getTime() + 15 * 60 * 1000 - 1000
    )
  );

  const result = await maintenanceJob.run();

  const updatedBooking = await repository.findBookingByReference(
    booking.reference
  );

  assert.equal(updatedBooking.status, "pending");
  assert.equal(result.expiredBookings.length, 0);
});

test("passes an expired waitlist offer to the next attendee", async () => {
  const {
    repository,
    tier,
    clock,
    waitlistService,
    maintenanceJob,
  } = await createMaintenanceContext();

  // Fill the only seat.
  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "original-attendee"
  );

  // A joins first; B joins second.
  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-A",
  });

  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-B",
  });

  // Release the seat and offer it to A.
  await repository.cancelPendingBooking(booking.id);

  const firstOffer = await waitlistService.offerAvailableSeats(
    tier.id,
    1
  );

  assert.equal(firstOffer.offered, true);

  // Move the clock to the offer's expiry.
  clock.set(firstOffer.offer.expiresAt);

  // Maintenance expires A's offer and passes the seat to B.
  await maintenanceJob.run();

  const expiredOffer = await repository.findWaitlistOffer(
    firstOffer.offer.id
  );

  assert.equal(expiredOffer.status, "expired");

  const secondOffer = await repository.findWaitlistOffer(
    (await repository.listExpiredWaitlistOffers(
      new Date(clock.now().getTime() + 11 * 60 * 1000).toISOString()
    ))[0]?.id
  );

  assert.ok(secondOffer);
  assert.equal(secondOffer.status, "active");

  const updatedTier = await repository.findTierById(tier.id);

  // The seat remains reserved for B.
  assert.equal(updatedTier.sold, 1);
});

test("rejects acceptance of an expired waitlist offer", async () => {
  const {
    repository,
    tier,
    clock,
    waitlistService,
  } = await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "original-attendee"
  );

  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-A",
  });

  await repository.cancelPendingBooking(booking.id);

  const offer = await waitlistService.offerAvailableSeats(
    tier.id,
    1
  );

  assert.equal(offer.offered, true);

  // Set the clock exactly at the offer expiry.
  clock.set(offer.offer.expiresAt);

  await assert.rejects(
    waitlistService.acceptOffer(
      offer.offer.id,
      "attendee-A"
    ),
    { code: "OFFER_EXPIRED" }
  );
});

test("releases reserved seats when an offer expires and nobody else is waiting", async () => {
  const {
    repository,
    tier,
    clock,
    waitlistService,
    maintenanceJob,
  } = await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "original-attendee"
  );

  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-A",
  });

  await repository.cancelPendingBooking(booking.id);

  const offer = await waitlistService.offerAvailableSeats(
    tier.id,
    1
  );

  assert.equal(offer.offered, true);

  clock.set(offer.offer.expiresAt);

  await maintenanceJob.run();

  const updatedOffer = await repository.findWaitlistOffer(
    offer.offer.id
  );

  const updatedTier = await repository.findTierById(tier.id);

  assert.equal(updatedOffer.status, "expired");
  assert.equal(updatedTier.sold, 0);
});

test("does not expire a paid booking", async () => {
  const { repository, tier, clock, maintenanceJob } =
    await createMaintenanceContext();

  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "attendee-1"
  );

  booking.status = "paid";
  booking.transactionId = "test-transaction";
  await repository.saveBooking(booking);

  clock.set(
    new Date(
      new Date(booking.createdAt).getTime() + 16 * 60 * 1000
    )
  );

  const result = await maintenanceJob.run();

  const updatedBooking = await repository.findBookingByReference(
    booking.reference
  );

  assert.equal(updatedBooking.status, "paid");
  assert.equal(result.expiredBookings.length, 0);
});