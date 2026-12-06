
import { randomUUID } from "node:crypto";
import { DomainError } from "../domain/errors.js";
import { hashPassword } from "../lib/password.js";

// Organizers can create staff accounts only for events they own.
export function createStaffService(repository) {
  if (!repository) {
    throw new Error("A repository is required.");
  }

  return {
    async createStaffAccount(organizerId, details = {}) {
      const { name, email, password, eventId } = details;

      // Validate the staff member's name.
      if (typeof name !== "string" || !name.trim()) {
        throw new DomainError("VALIDATION", "Staff name is required.");
      }

      // Validate email format.
      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        throw new DomainError("VALIDATION", "A valid email address is required.");
      }

      // Require a temporary password of at least eight characters.
      if (typeof password !== "string" || password.length < 8) {
        throw new DomainError(
          "VALIDATION",
          "Temporary password must contain at least 8 characters."
        );
      }

      if (typeof eventId !== "string" || !eventId.trim()) {
        throw new DomainError("VALIDATION", "An event must be selected.");
      }

      // Confirm that the event exists and belongs to this organizer.
      const event = await repository.findEventById(eventId);

      if (!event) {
        throw new DomainError("NOT_FOUND", "Event not found.");
      }

      if (event.organizerId !== organizerId) {
        throw new DomainError(
          "FORBIDDEN",
          "You can only assign staff to your own events."
        );
      }

      const normalizedEmail = email.trim().toLowerCase();
      const passwordHash = await hashPassword(password);

      // Create the staff account with the staff role.
      const staff = await repository.createUser({
        id: randomUUID(),
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: "staff",
      });

      // Link the new staff account to the organizer's event.
      await repository.createStaffAssignment({
        id: randomUUID(),
        staffId: staff.id,
        eventId,
        organizerId,
      });

      // Never return the password hash to the client.
      return {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        eventId,
      };
    },
  };
}
