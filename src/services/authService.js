
import { randomUUID } from "node:crypto";

import { DomainError } from "../domain/errors.js";
import {
  hashPassword,
  verifyPassword,
} from "../lib/password.js";
import {
  signToken,
  verifyToken,
} from "../lib/token.js";

// Public users may register as attendees or organizers.
// Staff accounts must be provisioned through a trusted process.
const ALLOWED_SIGNUP_ROLES = ["attendee", "organizer"];

// Remove internal security fields before sending user data to clients.
function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function validateSignupDetails({ email, password, role }) {
  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    throw new DomainError("VALIDATION", "A valid email address is required.");
  }

  if (typeof password !== "string" || password.length < 8) {
    throw new DomainError(
      "VALIDATION",
      "Password must contain at least 8 characters."
    );
  }

  if (!ALLOWED_SIGNUP_ROLES.includes(role)) {
    throw new DomainError(
      "VALIDATION",
      "Role must be attendee or organizer."
    );
  }
}

export function createAuthService(repository, jwtSecret) {
  if (!repository) {
    throw new Error("A repository is required.");
  }

  return {
    async signup(details = {}) {
      const { email, password, role } = details;

      validateSignupDetails({ email, password, role });

      const normalizedEmail = email.trim().toLowerCase();

      const passwordHash = await hashPassword(password);

      const user = await repository.createUser({
        id: randomUUID(),
        email: normalizedEmail,
        passwordHash,
        role,
      });

      const token = signToken(
        { sub: user.id, role: user.role },
        jwtSecret
      );

      return {
        user: publicUser(user),
        token,
      };
    },

    async login(details = {}) {
      const { email, password } = details;

      if (
        typeof email !== "string" ||
        typeof password !== "string"
      ) {
        throw new DomainError(
          "INVALID_CREDENTIALS",
          "Email or password is incorrect."
        );
      }

      const user = await repository.findUserByEmail(
        email.trim().toLowerCase()
      );

      // Use the same error for unknown email and incorrect password.
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        throw new DomainError(
          "INVALID_CREDENTIALS",
          "Email or password is incorrect."
        );
      }

      const token = signToken(
        { sub: user.id, role: user.role },
        jwtSecret
      );

      return {
        user: publicUser(user),
        token,
      };
   },

        // Change a password after verifying the user's current password.
    async changePassword(userId, details = {}) {
      const { currentPassword, newPassword } = details;

      if (
        typeof currentPassword !== "string" ||
        typeof newPassword !== "string"
      ) {
        throw new DomainError(
          "VALIDATION",
          "Current password and new password are required."
        );
      }

      if (newPassword.length < 8) {
        throw new DomainError(
          "VALIDATION",
          "New password must contain at least 8 characters."
        );
      }

      const user = await repository.findUserById(userId);

      if (
        !user ||
        !(await verifyPassword(currentPassword, user.passwordHash))
      ) {
        throw new DomainError(
          "INVALID_CREDENTIALS",
          "Current password is incorrect."
        );
      }

      const passwordHash = await hashPassword(newPassword);

      await repository.updateUserPassword(userId, passwordHash);

      return {
        message: "Password changed successfully.",
      };
    },

    async getCurrentUser(token) {
      const claims = verifyToken(token, jwtSecret);

      const user = await repository.findUserById(claims.sub);

      if (!user) {
        throw new DomainError(
          "UNAUTHORIZED",
          "Authentication token is invalid or expired."
        );
      }

      return publicUser(user);
    },
  };
}
