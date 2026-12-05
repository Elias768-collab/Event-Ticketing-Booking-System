import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createMemoryRepository } from "../src/repositories/memory.js";
import { createEventService } from "../src/services/eventService.js";
import { createSQLiteRepository } from "../src/repositories/sqlite.js";
import { createDatabase } from "../src/db/connection.js";
import { createWaitlistService } from "../src/services/waitlistService.js";
import { createClock } from "../src/lib/clock.js";

async function verifyOffers(repository, createTier) {
  const clock = createClock();
  clock.set("2026-12-04T00:00:00.000Z");

  const tier = await createTier(repository);

  // Fill the tier so attendees can join its waitlist.
  const booking = await repository.createPendingBooking(
    tier.id,
    1,
    "buyer-1"
  );

  const waitlistService = createWaitlistService(repository, { clock });

  await waitlistService.joinWaitlist({
    tierId: tier.id,
    quantity: 1,
    userId: "attendee-A",
  });

  // Release the seat and offer it to the first attendee.
  await repository.cancelPendingBooking(booking.id);
  const result = await waitlistService.offerAvailableSeats(tier.id, 1);

  assert.equal(result.offered, true);

  const attendeeOffers = await waitlistService.listMyOffers("attendee-A");
  const otherOffers = await waitlistService.listMyOffers("attendee-B");

  assert.equal(attendeeOffers.length, 1);
  assert.equal(attendeeOffers[0].status, "active");
  assert.equal(otherOffers.length, 0);
}

test("memory repository lists active offers only for their attendee", async () => {
  const repository = createMemoryRepository();
  const eventService = createEventService(repository);

  await verifyOffers(repository, async () => {
    const event = await eventService.createEvent({
      title: "Waitlist Test Event",
      description: "Testing offers",
      city: "Lagos",
      venue: "Test Venue",
      date: "2027-03-15",
    }, "organizer-1");

    return eventService.addTier(event.id, {
      name: "Regular",
      priceCents: 500000,
      capacity: 1,
    }, "organizer-1");
  });
});

test("SQLite repository lists active offers only for their attendee", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "ticketing-waitlist-"));
  const db = createDatabase({
    path: join(directory, "test.sqlite"),
  });
  const repository = createSQLiteRepository(db);

  t.after(() => {
    repository.close();
    rmSync(directory, { recursive: true, force: true });
  });

  await verifyOffers(repository, async () => {
    const event = await repository.createEvent({
      title: "Waitlist Test Event",
      city: "Lagos",
      venue: "Test Venue",
      date: "2027-03-15",
    });

    return repository.createTier(event.id, {
      name: "Regular",
      priceCents: 500000,
      capacity: 1,
    });
  });
});
