
import { DomainError } from "../domain/errors.js";
import { searchEvents as filterEvents } from "../domain/eventSearch.js";

// Coordinate event-related operations and enforce event ownership.
export function createEventService(repository) {
  if (
    !repository ||
    typeof repository.createEvent !== "function" ||
    typeof repository.createTier !== "function" ||
    typeof repository.publishEvent !== "function" ||
    typeof repository.unpublishEvent !== "function" ||
    typeof repository.listEventSummaries !== "function" ||
    typeof repository.findEventById !== "function" ||
    typeof repository.listEventsByOrganizerId !== "function" ||
    typeof repository.listTiersByEventId !== "function"
  ) {
    throw new TypeError("A valid event repository is required.");
  }

  // Verify that the event exists and belongs to this organizer.
  async function findOwnedEvent(eventId, organizerId) {
    const event = await repository.findEventById(eventId);

    if (!event) {
      throw new DomainError("NOT_FOUND", "Event not found.");
    }

    if (event.organizerId !== organizerId) {
      throw new DomainError(
        "FORBIDDEN",
        "You cannot modify an event you do not own."
      );
    }

    return event;
  }

  return {
    // Ownership comes from the authenticated user, not request data.
    async createEvent(details, organizerId) {
      return repository.createEvent(details, organizerId);
    },

    // Only the event's owner can add ticket tiers.
    async addTier(eventId, details, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.createTier(eventId, details);
    },

    // Only the event's owner can publish it.
    async publishEvent(eventId, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.publishEvent(eventId);
    },

    // Only the event's owner can unpublish it
    async unpublishEvent(eventId, organizerId) {
      await findOwnedEvent(eventId, organizerId);
      return repository.unpublishEvent(eventId);
    },

    // Return events belonging to one organizer.
    async listOrganizerEvents(organizerId) {
      const events = await repository.listEventsByOrganizerId(organizerId);

      return Promise.all(
        events.map(async (event) => ({
          ...event,
          tiers: await repository.listTiersByEventId(event.id),
        }))
      );
    },

    // Return a published event together with its ticket tiers.
    async getPublishedEvent(eventId) {
      const event = await repository.findEventById(eventId);

      if (!event || event.status !== "published") {
        throw new DomainError("NOT_FOUND", "Event not found.");
      }

      const tiers = await repository.listTiersByEventId(eventId);

      return {
        ...event,
        tiers,
      };
    },

    // Public event search remains available without authentication.
    async searchEvents(options = {}) {
      const summaries = await repository.listEventSummaries({
        publishedOnly: true,
      });

      return filterEvents(summaries, options);
    },
  };
}
