
import { DomainError } from "../domain/errors.js";
import { requireUser, requireRole } from "../http/guards.js";

export function registerEventRoutes(router, eventService, authService) {
  // ORGANIZER: Create an event.
  router.post("/api/events", async ({ req, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const event = await eventService.createEvent(body, user.id);

    return {
      status: 201,
      body: { data: event },
    };
  });

  // ORGANIZER: Edit a draft event they own.
  router.patch("/api/events/:id", async ({ req, params, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const event = await eventService.updateEvent(
      params.id,
      body,
      user.id
    );

    return {
      status: 200,
      body: { data: event },
    };
  });

  // ORGANIZER: Add a ticket tier to an event they own.
  router.post("/api/events/:id/tiers", async ({ req, params, body }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const tier = await eventService.addTier(
      params.id,
      body,
      user.id
    );

    return {
      status: 201,
      body: { data: tier },
    };
  });

  // ORGANIZER: Publish an event they own.
  router.post("/api/events/:id/publish", async ({ req, params }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const event = await eventService.publishEvent(
      params.id,
      user.id
    );

    return {
      status: 200,
      body: { data: event },
    };
  });

  // ORGANIZER: Unpublish an event they own.
  router.post("/api/events/:id/unpublish", async ({ req, params }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const event = await eventService.unpublishEvent(params.id, user.id);

    return {
      status: 200,
      body: { data: event },
    };
  });

  // ORGANIZER: View only their own events.
  router.get("/api/events/mine", async ({ req }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const events = await eventService.listOrganizerEvents(user.id);

    return {
      status: 200,
      body: {
        data: events,
        count: events.length,
      },
    };
  });

  // ORGANIZER: View sales statistics for owned events.
  router.get("/api/events/mine/sales", async ({ req }) => {
    const user = await requireUser(req, authService);
    requireRole(user, "organizer");

    const sales = await eventService.getOrganizerSales(user.id);

    return {
      status: 200,
      body: {
        data: sales,
        count: sales.length,
      },
    };
  });

  // PUBLIC: Search published events.
  router.get("/api/events", async ({ query }) => {
    const options = {
      q: query.q,
      city: query.city,
      from: query.from,
      to: query.to,
      sortBy: query.sortBy,
      category: query.category,
    };

    if (query.maxPriceCents !== undefined) {
      options.maxPriceCents = Number(query.maxPriceCents);

      if (
        !Number.isInteger(options.maxPriceCents) ||
        options.maxPriceCents < 0
      ) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "maxPriceCents must be a non-negative integer."
        );
      }
    }

    if (query.onlyAvailable !== undefined) {
      if (!["true", "false"].includes(query.onlyAvailable)) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "onlyAvailable must be true or false."
        );
      }

      options.onlyAvailable = query.onlyAvailable === "true";
    }

    const events = await eventService.searchEvents(options);

    return {
      status: 200,
      body: {
        data: events,
        count: events.length,
      },
    };
  });

    // PUBLIC: View a published event and its ticket tiers.
  router.get("/api/events/:id", async ({ params }) => {
    const event = await eventService.getPublishedEvent(params.id);

    return {
      status: 200,
      body: { data: event },
    };
  });
}
