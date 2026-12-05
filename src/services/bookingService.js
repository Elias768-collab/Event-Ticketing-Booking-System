
import { assertTransition } from "../domain/bookingStateMachine.js";
import { calculateRefund } from "../domain/refundPolicy.js";
import { DomainError } from "../domain/errors.js";
import { createTicketToken } from "../lib/ticketToken.js";
import QRCode from "qrcode";

export function createBookingService(repository, paymentGateway, options = {}) {
  if (
    !repository ||
    typeof repository.createPendingBooking !== "function" ||
    typeof repository.findBookingByReference !== "function" ||
    typeof repository.saveBooking !== "function" ||
    typeof repository.cancelPendingBooking !== "function" ||
    typeof repository.listBookingsByUserId !== "function" ||
    typeof repository.findTierById !== "function" ||
    typeof repository.findEventById !== "function"
  ) {
    throw new TypeError("A valid booking repository is required.");
  }

  if (!paymentGateway || typeof paymentGateway.charge !== "function") {
    throw new TypeError("A valid payment gateway is required.");
  }

  const clock = options.clock ?? { now: () => new Date() };
  const bookingHoldMs = options.bookingHoldMs ?? 15 * 60 * 1000;
  const ticketTokenSecret = options.ticketTokenSecret;

  async function findOwnedBooking(reference, userId) {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new DomainError("VALIDATION", "A valid user ID is required.");
    }

    const booking = await repository.findBookingByReference(reference);

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking not found.");
    }

    if (booking.userId !== userId.trim()) {
      throw new DomainError("FORBIDDEN", "You cannot access this booking.");
    }

    return booking;
  }

  return {
    async createBooking({ tierId, quantity, userId }) {
      return repository.createPendingBooking(tierId, quantity, userId);
    },

    async listUserBookings(userId) {
      if (typeof userId !== "string" || !userId.trim()) {
        throw new DomainError("VALIDATION", "A valid user ID is required.");
      }

      const bookings = await repository.listBookingsByUserId(userId.trim());

      return Promise.all(
        bookings.map(async (booking) => {
          const tier = await repository.findTierById(booking.tierId);

          const event = tier
            ? await repository.findEventById(tier.eventId)
            : null;

          const ticketToken =
            ticketTokenSecret &&
            (booking.status === "paid" || booking.status === "checked_in")
              ? createTicketToken(booking, ticketTokenSecret)
              : null;

          const qrCode = ticketToken
            ? await QRCode.toDataURL(ticketToken)
            : null;

          return {
            ...booking,
            ticketToken,
            qrCode,
            event: event
              ? {
                  id: event.id,
                  title: event.title,
                  city: event.city,
                  venue: event.venue,
                  date: event.date,
                }
              : null,
          };
        })
      );
    },

    async payBooking(reference, userId, { outcome = "success" } = {}) {
      const booking = await findOwnedBooking(reference, userId);

      // Reject pending bookings whose 15-minute hold has expired.
      if (booking.status === "pending") {
        const createdAt = new Date(booking.createdAt).getTime();
        const now = clock.now().getTime();

        if (
          !Number.isFinite(createdAt) ||
          now - createdAt >= bookingHoldMs
        ) {
          throw new DomainError(
            "BOOKING_EXPIRED",
            "This booking has expired. Please make a new booking."
          );
        }
      }

      // Also identify bookings already cancelled by the expiry job.
      if (
        booking.status === "cancelled" &&
        booking.cancelledAt &&
        booking.createdAt &&
        new Date(booking.cancelledAt).getTime() -
          new Date(booking.createdAt).getTime() >= bookingHoldMs
      ) {
        throw new DomainError(
          "BOOKING_EXPIRED",
          "This booking has expired. Please make a new booking."
        );
      }

      assertTransition(booking.status, "paid");

      const payment = await paymentGateway.charge({
        amountCents: booking.amountCents,
        outcome,
      });

      if (!payment || typeof payment.success !== "boolean") {
        throw new DomainError(
          "PAYMENT_ERROR",
          "The payment gateway returned an invalid response."
        );
      }

      if (!payment.success) {
        throw new DomainError(
          payment.code || "PAYMENT_DECLINED",
          payment.message || "The payment was declined."
        );
      }

      booking.status = "paid";
      booking.transactionId = payment.transactionId;

      return repository.saveBooking(booking);
    },

    async previewCancellation(reference, userId) {
      const booking = await findOwnedBooking(reference, userId);

      assertTransition(booking.status, "cancelled");

      if (booking.status === "pending") {
        return {
          status: booking.status,
          refundPercentage: 0,
          refundAmountCents: 0,
        };
      }

      const tier = await repository.findTierById(booking.tierId);
      const event = tier
        ? await repository.findEventById(tier.eventId)
        : null;

      if (!event) {
        throw new DomainError("NOT_FOUND", "Event not found.");
      }

      const refund = calculateRefund({
        amountCents: booking.amountCents,
        startsAt: event.date,
        now: clock.now(),
      });

      return {
        status: booking.status,
        refundPercentage: refund.percentage,
        refundAmountCents: refund.refundAmountCents,
      };
    },

    async cancelBooking(reference, userId) {
      const booking = await findOwnedBooking(reference, userId);

      assertTransition(booking.status, "cancelled");

      // Pending bookings have not been paid.
      if (booking.status === "pending") {
        return repository.cancelPendingBooking(booking.id);
      }

      // Paid bookings follow the refund policy.
      if (booking.status === "paid") {
        const tier = await repository.findTierById(booking.tierId);
        const event = tier
          ? await repository.findEventById(tier.eventId)
          : null;

        if (!event) {
          throw new DomainError("NOT_FOUND", "Event not found.");
        }

        const refund = calculateRefund({
          amountCents: booking.amountCents,
          startsAt: event.date,
          now: clock.now(),
        });

        if (refund.refundAmountCents > 0) {
          if (typeof paymentGateway.refund !== "function") {
            throw new DomainError(
              "PAYMENT_ERROR",
              "The payment gateway does not support refunds."
            );
          }

          const result = await paymentGateway.refund({
            transactionId: booking.transactionId,
            amountCents: refund.refundAmountCents,
          });

          if (!result || result.success !== true) {
            throw new DomainError(
              "REFUND_FAILED",
              "The payment refund could not be completed."
            );
          }
        }

        const cancelled = await repository.cancelBookingAndReleaseSeats(
          booking.id,
          "paid",
          refund.refundAmountCents,
          clock.now().toISOString()
        );

        return {
          ...cancelled,
          refundPercentage: refund.percentage,
          refundAmountCents: refund.refundAmountCents,
        };
      }

      throw new DomainError(
        "INVALID_TRANSITION",
        "This booking can no longer be cancelled."
      );
    },
  };
}
