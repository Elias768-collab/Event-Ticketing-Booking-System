import { requireUser, requireRole } from "../http/guards.js";

export function registerWaitlistRoutes(
  router,
  waitlistService,
  authService
) {

    // ATTENDEE: View their active waitlist offers.
  router.get("/api/waitlist/offers", async ({ req }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const offers = await waitlistService.listMyOffers(user.id);

    return {
        status: 200,
        body: {
        data: offers,
        count: offers.length,
        },
    };
    });
  // ATTENDEE: Join a sold-out ticket tier's waitlist.
  router.post("/api/waitlist", async ({ req, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "attendee");

    const entry = await waitlistService.joinWaitlist({
      tierId: body?.tierId,
      quantity: body?.quantity ?? 1,
      userId: user.id,
    });

    return {
      status: 201,
      body: { data: entry },
    };
  });

  // ATTENDEE: Accept their own waitlist offer.
  router.post(
    "/api/waitlist/offers/:offerId/accept",
    async ({ req, params }) => {
      const user = await requireUser(req, authService);
      requireRole(user, "attendee");

      const booking = await waitlistService.acceptOffer(
        params.offerId,
        user.id
      );

      return {
        status: 200,
        body: { data: booking },
      };
    }
  );
}