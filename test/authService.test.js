
import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../src/repositories/memory.js";
import { createAuthService } from "../src/services/authService.js";

const SECRET = "auth-service-test-secret-1234567890";

function createTestService() {
  const repository = createMemoryRepository();
  const authService = createAuthService(repository, SECRET);

  return { repository, authService };
}

test("attendee can register successfully", async () => {
  const { authService } = createTestService();

  const result = await authService.signup({
    email: "attendee@example.com",
    password: "password123",
    role: "attendee",
  });

  assert.equal(result.user.email, "attendee@example.com");
  assert.equal(result.user.role, "attendee");
  assert.ok(result.user.id);
  assert.ok(result.token);
  assert.equal("passwordHash" in result.user, false);
  assert.equal("password" in result.user, false);
});

test("organizer can register successfully", async () => {
  const { authService } = createTestService();

  const result = await authService.signup({
    email: "organizer@example.com",
    password: "password123",
    role: "organizer",
  });

  assert.equal(result.user.role, "organizer");
});

test("duplicate email registration is rejected", async () => {
  const { authService } = createTestService();

  const details = {
    email: "duplicate@example.com",
    password: "password123",
    role: "attendee",
  };

  await authService.signup(details);

  await assert.rejects(
    () => authService.signup(details),
    { code: "EMAIL_TAKEN" }
  );
});

test("staff self-registration is rejected", async () => {
  const { authService } = createTestService();

  await assert.rejects(
    () => authService.signup({
      email: "staff@example.com",
      password: "password123",
      role: "staff",
    }),
    { code: "VALIDATION" }
  );
});

test("login succeeds with correct credentials", async () => {
  const { authService } = createTestService();

  await authService.signup({
    email: "login@example.com",
    password: "password123",
    role: "attendee",
  });

  const result = await authService.login({
    email: "LOGIN@example.com",
    password: "password123",
  });

  assert.equal(result.user.email, "login@example.com");
  assert.ok(result.token);
  assert.equal("passwordHash" in result.user, false);
});

test("login rejects incorrect credentials with a generic error", async () => {
  const { authService } = createTestService();

  await authService.signup({
    email: "login@example.com",
    password: "password123",
    role: "attendee",
  });

  await assert.rejects(
    () => authService.login({
      email: "login@example.com",
      password: "wrongpassword",
    }),
    { code: "INVALID_CREDENTIALS" }
  );

  await assert.rejects(
    () => authService.login({
      email: "unknown@example.com",
      password: "password123",
    }),
    { code: "INVALID_CREDENTIALS" }
  );
});

test("authenticated user can retrieve their profile", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "profile@example.com",
    password: "password123",
    role: "organizer",
  });

  const profile = await authService.getCurrentUser(registration.token);

  assert.equal(profile.id, registration.user.id);
  assert.equal(profile.email, "profile@example.com");
  assert.equal(profile.role, "organizer");
  assert.equal("passwordHash" in profile, false);
});
