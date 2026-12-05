
import { DomainError } from "../domain/errors.js";

export function createMaintenanceJob(repository, waitlistService, options = {}) {
  const clock = options.clock ?? { now: () => new Date() };

  // Pending bookings hold seats for 15 minutes by default.
  const bookingHoldMs = options.bookingHoldMs ?? 30 * 60 * 1000;

  // Run the maintenance job every minute by default.
  const intervalMs = options.intervalMs ?? 60 * 1000;

  if (
    !repository ||
    typeof repository.listExpiredPendingBookings !== "function" ||
    typeof repository.cancelBookingAndReleaseSeats !== "function"
  ) {
    throw new TypeError("A valid maintenance repository is required.");
  }

  if (
    !waitlistService ||
    typeof waitlistService.offerAvailableSeats !== "function" ||
    typeof waitlistService.expireOffers !== "function"
  ) {
    throw new TypeError("A valid waitlist service is required.");
  }

  if (
    !Number.isFinite(bookingHoldMs) ||
    bookingHoldMs <= 0 ||
    !Number.isFinite(intervalMs) ||
    intervalMs <= 0
  ) {
    throw new TypeError("Maintenance durations must be positive numbers.");
  }

  let timer = null;
  let running = false;

  async function run() {
    // Prevent overlapping maintenance runs.
    if (running) {
      return { skipped: true };
    }

    running = true;

    try {
      const now = clock.now();
      const cutoff = new Date(
        now.getTime() - bookingHoldMs
      ).toISOString();

      // First process expired waitlist offers.
      const expiredOffers = await waitlistService.expireOffers();

      // Find pending bookings that have exceeded their hold time.
      const expiredBookings =
        await repository.listExpiredPendingBookings(cutoff);

      const results = [];

      for (const booking of expiredBookings) {
        try {
          // Compare-and-set prevents releasing seats twice.
          const cancelled = await repository.cancelBookingAndReleaseSeats(
            booking.id,
            "pending",
            0,
            now.toISOString()
          );

          // Offer the released seats to the next waitlist attendee.
          const offer = await waitlistService.offerAvailableSeats(
            booking.tierId,
            booking.quantity
          );

          results.push({
            bookingId: booking.id,
            cancelled: true,
            offerCreated: offer.offered,
          });
        } catch (error) {
          // Another operation may already have cancelled this booking.
          if (
            error instanceof DomainError &&
            error.code === "INVALID_TRANSITION"
          ) {
            continue;
          }

          throw error;
        }
      }

      return {
        skipped: false,
        expiredOffers,
        expiredBookings: results,
      };
    } finally {
      running = false;
    }
  }

  function start() {
    if (timer) return;

    timer = setInterval(() => {
      run().catch((error) => {
        console.error("Maintenance job failed:", error);
      });
    }, intervalMs);
  }

  function stop() {
    if (!timer) return;

    clearInterval(timer);
    timer = null;
  }

  return {
    run,
    start,
    stop,
  };
}
