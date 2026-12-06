
import { DomainError } from "../domain/errors.js";

function getBearerToken(req) {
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

export function registerAuthRoutes(router, authService) {
  // Register a new attendee or organizer.
  router.post("/api/auth/signup", async ({ body }) => {
    const result = await authService.signup(body);

    return {
      status: 201,
      body: {
        data: result,
      },
    };
  });

  // Authenticate an existing user.
  router.post("/api/auth/login", async ({ body }) => {
    const result = await authService.login(body);

    return {
      status: 200,
      body: {
        data: result,
      },
    };
  });

  // Return the profile belonging to the token owner.
  router.get("/api/auth/me", async ({ req }) => {
    const token = getBearerToken(req);
    const user = await authService.getCurrentUser(token);

    return {
      status: 200,
      body: {
        data: user,
      },
    };
  });

  // Allow an authenticated user to change their password.
  router.post("/api/auth/change-password", async ({ req, body }) => {
    const token = getBearerToken(req);
    const user = await authService.getCurrentUser(token);

    const result = await authService.changePassword(user.id, body);

    return {
      status: 200,
      body: {
        data: result,
      },
    };
  });
}