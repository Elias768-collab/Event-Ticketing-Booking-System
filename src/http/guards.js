
import { DomainError } from "../domain/errors.js";

/**
 * Extracts the bearer token from the Authorization header.
 */
function extractBearerToken(req) {
  const authorization = req.headers.authorization;

  if (
    typeof authorization !== "string" ||
    !authorization.startsWith("Bearer ")
  ) {
    throw new DomainError(
      "UNAUTHORIZED",
      "A valid authentication token is required."
    );
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    throw new DomainError(
      "UNAUTHORIZED",
      "A valid authentication token is required."
    );
  }

  return token;
}

/**
 * Authentication guard.
 *
 * Verifies the bearer token and retrieves the actual user
 * from the repository through authService.
 */
export async function requireUser(req, authService) {
  const token = extractBearerToken(req);

  const user = await authService.getCurrentUser(token);

  return user;
}

/**
 * Authorization guard.
 *
 * Checks whether the authenticated user has one of
 * the roles permitted to perform an operation.
 */
export function requireRole(user, ...allowedRoles) {
  if (!user || !allowedRoles.includes(user.role)) {
    throw new DomainError(
      "FORBIDDEN",
      "You do not have permission to perform this action."
    );
  }

  return user;
}
