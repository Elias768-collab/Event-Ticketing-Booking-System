
import { requireUser, requireRole } from "../http/guards.js";

export function registerBookingRoutes(router, bookingService, authService) {

  // ATTENDEE: Create a booking.
  router.post("/api/bookings", async ({ req, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const booking = await bookingService.createBooking({
      tierId: body?.tierId,
      quantity: body?.quantity,
      userId: user.id,
    });

    return {
      status: 201,
      body: { data: booking },
    };
  });

  // ATTENDEE: View only their own bookings.
  router.get("/api/bookings", async ({ req }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const bookings = await bookingService.listUserBookings(user.id);

    return {
      status: 200,
      body: {
        data: bookings,
        count: bookings.length,
      },
    };
  });

  // ATTENDEE: Pay for their own booking.
  router.post("/api/bookings/:reference/pay", async ({ req, params, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const booking = await bookingService.payBooking(
      params.reference,
      user.id,
      { outcome: body?.outcome ?? "success" }
    );

    return {
      status: 200,
      body: { data: booking },
    };
  });

  // ATTENDEE: Preview the refund before cancelling.
  router.get(
    "/api/bookings/:reference/cancellation-preview",
    async ({ req, params }) => {
      const user = await requireUser(req, authService);
      requireRole(user, "attendee");

      const preview = await bookingService.previewCancellation(
        params.reference,
        user.id
      );

      return {
        status: 200,
        body: { data: preview },
      };
    }
  );
  // ATTENDEE: Cancel their own booking.
  router.post("/api/bookings/:reference/cancel", async ({ req, params }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const booking = await bookingService.cancelBooking(
      params.reference,
      user.id
    );

    return {
      status: 200,
      body: { data: booking },
    };
  });
}
