
import { requireUser, requireRole } from "../http/guards.js";

export function registerStaffRoutes(router, staffService, authService) {
  // Only authenticated organizers can create staff accounts.
  router.post("/api/staff", async ({ req, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const staff = await staffService.createStaffAccount(user.id, body);

    return {
      status: 201,
      body: {
        message: "Staff account created and assigned successfully.",
        data: staff,
      },
    };
  });
}
