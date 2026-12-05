import { requireUser, requireRole } from "../http/guards.js";

export function registerCheckinRoutes(router, checkinService, authService) {
  router.post("/api/checkin", async ({ req, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "staff");

    const booking = await checkinService.checkIn(
      body?.token,
      user.id
    );

    return {
      status: 200,
      body: {
        message: "Ticket checked in successfully.",
        data: booking,
      },
    };
  });
}
