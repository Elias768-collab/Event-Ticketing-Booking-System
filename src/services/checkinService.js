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

      // Find the event connected to the ticket's tier.
      const tier = await repository.findTierById(booking.tierId);

      if (!tier) {
        throw new DomainError(
          "INVALID_TICKET_TOKEN",
          "This ticket is invalid."
        );
      }

      // Staff can only check in tickets for events assigned to them.
      const isAssigned = await repository.isStaffAssignedToEvent(
        staffId,
        tier.eventId
      );

      if (!isAssigned) {
        throw new DomainError(
          "FORBIDDEN",
          "You are not assigned to this event."
        );
      }

      // The repository performs the final check-in atomically.
      return repository.checkInBooking(
        booking.id,
        staffId,
        clock.now().toISOString()
      );
    },
  };
}
