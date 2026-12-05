import { verifyTicketToken } from "../lib/ticketToken.js";
import { DomainError } from "../domain/errors.js";

export function createCheckinService(repository, secret, options = {}) {
  const clock = options.clock ?? { now: () => new Date() };

  return {
    async checkIn(token, staffId) {
      const decoded = verifyTicketToken(token, secret);

      const booking = await repository.findBookingByReference(
        decoded.reference
      );

      if (!booking || booking.id !== decoded.bookingId) {
        throw new DomainError(
          "INVALID_TICKET_TOKEN",
          "This ticket QR code is invalid."
        );
      }

      if (booking.status !== "paid") {
        throw new DomainError(
          "ALREADY_CHECKED_IN",
          "This booking is not eligible for check-in."
        );
      }

      return repository.checkInBooking(
        booking.id,
        staffId,
        clock.now().toISOString()
      );
    },
  };
}
