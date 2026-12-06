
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


test("authenticated user can change their password", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "change@example.com",
    password: "password123",
    role: "attendee",
  });

  const result = await authService.changePassword(
    registration.user.id,
    {
      currentPassword: "password123",
      newPassword: "newpassword123",
    }
  );

  assert.equal(result.message, "Password changed successfully.");

  const login = await authService.login({
    email: "change@example.com",
    password: "newpassword123",
  });

  assert.equal(login.user.id, registration.user.id);
});

test("password change rejects an incorrect current password", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "incorrect@example.com",
    password: "password123",
    role: "attendee",
  });

  await assert.rejects(
    () => authService.changePassword(registration.user.id, {
      currentPassword: "wrongpassword",
      newPassword: "newpassword123",
    }),
    { code: "INVALID_CREDENTIALS" }
  );
});

test("password change rejects a new password shorter than eight characters", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "short@example.com",
    password: "password123",
    role: "attendee",
  });

  await assert.rejects(
    () => authService.changePassword(registration.user.id, {
      currentPassword: "password123",
      newPassword: "short",
    }),
    { code: "VALIDATION" }
  );
});

test("old password no longer works after a successful password change", async () => {
  const { authService } = createTestService();

  await authService.signup({
    email: "oldpassword@example.com",
    password: "password123",
    role: "attendee",
  });

  const user = await authService.login({
    email: "oldpassword@example.com",
    password: "password123",
  });

  await authService.changePassword(user.user.id, {
    currentPassword: "password123",
    newPassword: "newpassword123",
  });

  await assert.rejects(
    () => authService.login({
      email: "oldpassword@example.com",
      password: "password123",
    }),
    { code: "INVALID_CREDENTIALS" }
  );
});

test("password change does not expose the new password hash", async () => {
  const { authService, repository } = createTestService();

  const registration = await authService.signup({
    email: "secure@example.com",
    password: "password123",
    role: "attendee",
  });

  const result = await authService.changePassword(
    registration.user.id,
    {
      currentPassword: "password123",
      newPassword: "newpassword123",
    }
  );

  const updatedUser = await repository.findUserById(
    registration.user.id
  );

  assert.equal("passwordHash" in result, false);
  assert.notEqual(updatedUser.passwordHash, "newpassword123");
  assert.notEqual(updatedUser.passwordHash, "");
});


test("authenticated user can change their password", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "change@example.com",
    password: "password123",
    role: "attendee",
  });

  const result = await authService.changePassword(
    registration.user.id,
    {
      currentPassword: "password123",
      newPassword: "newpassword123",
    }
  );

  assert.equal(result.message, "Password changed successfully.");

  const login = await authService.login({
    email: "change@example.com",
    password: "newpassword123",
  });

  assert.equal(login.user.id, registration.user.id);
});

test("password change rejects an incorrect current password", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "incorrect@example.com",
    password: "password123",
    role: "attendee",
  });

  await assert.rejects(
    () => authService.changePassword(registration.user.id, {
      currentPassword: "wrongpassword",
      newPassword: "newpassword123",
    }),
    { code: "INVALID_CREDENTIALS" }
  );
});

test("password change rejects a new password shorter than eight characters", async () => {
  const { authService } = createTestService();

  const registration = await authService.signup({
    email: "short@example.com",
    password: "password123",
    role: "attendee",
  });

  await assert.rejects(
    () => authService.changePassword(registration.user.id, {
      currentPassword: "password123",
      newPassword: "short",
    }),
    { code: "VALIDATION" }
  );
});

test("old password no longer works after a successful password change", async () => {
  const { authService } = createTestService();

  await authService.signup({
    email: "oldpassword@example.com",
    password: "password123",
    role: "attendee",
  });

  const user = await authService.login({
    email: "oldpassword@example.com",
    password: "password123",
  });

  await authService.changePassword(user.user.id, {
    currentPassword: "password123",
    newPassword: "newpassword123",
  });

  await assert.rejects(
    () => authService.login({
      email: "oldpassword@example.com",
      password: "password123",
    }),
    { code: "INVALID_CREDENTIALS" }
  );
});

test("password change does not expose the new password hash", async () => {
  const { authService, repository } = createTestService();

  const registration = await authService.signup({
    email: "secure@example.com",
    password: "password123",
    role: "attendee",
  });

  const result = await authService.changePassword(
    registration.user.id,
    {
      currentPassword: "password123",
      newPassword: "newpassword123",
    }
  );

  const updatedUser = await repository.findUserById(
    registration.user.id
  );

  assert.equal("passwordHash" in result, false);
  assert.notEqual(updatedUser.passwordHash, "newpassword123");
  assert.notEqual(updatedUser.passwordHash, "");
});
