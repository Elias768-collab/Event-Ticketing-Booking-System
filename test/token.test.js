
import test from "node:test";
import assert from "node:assert/strict";

import {
  signToken,
  verifyToken,
} from "../src/lib/token.js";

const SECRET = "test-secret-for-authentication-123456";
const USER = {
  sub: "user-123",
  role: "attendee",
};

test("a valid token can be signed and verified", () => {
  const token = signToken(USER, SECRET, { now: 1000 });

  const claims = verifyToken(token, SECRET, 1001);

  assert.equal(claims.sub, USER.sub);
  assert.equal(claims.role, USER.role);
  assert.equal(claims.iat, 1000);
  assert.equal(claims.exp, 4600);
});

test("tokens with an incorrect signature are rejected", () => {
  const token = signToken(USER, SECRET, { now: 1000 });

  assert.throws(
    () => verifyToken(token, "another-test-secret-123456789012"),
    { code: "UNAUTHORIZED" }
  );
});

test("expired tokens are rejected", () => {
  const token = signToken(USER, SECRET, {
    now: 1000,
    expiresInSeconds: 60,
  });

  assert.throws(
    () => verifyToken(token, SECRET, 1060),
    { code: "UNAUTHORIZED" }
  );
});

test("tokens using an algorithm other than HS256 are rejected", () => {
  const token = signToken(USER, SECRET, { now: 1000 });
  const parts = token.split(".");

  const alteredHeader = Buffer.from(
    JSON.stringify({ alg: "none", typ: "JWT" })
  ).toString("base64url");

  const alteredToken = `${alteredHeader}.${parts[1]}.${parts[2]}`;

  assert.throws(
    () => verifyToken(alteredToken, SECRET, 1001),
    { code: "UNAUTHORIZED" }
  );
});

test("tokens with a modified payload are rejected", () => {
  const token = signToken(USER, SECRET, { now: 1000 });
  const parts = token.split(".");

  const alteredPayload = Buffer.from(
    JSON.stringify({
      sub: "another-user",
      role: "organizer",
      iat: 1000,
      exp: 4600,
    })
  ).toString("base64url");

  const alteredToken = `${parts[0]}.${alteredPayload}.${parts[2]}`;

  assert.throws(
    () => verifyToken(alteredToken, SECRET, 1001),
    { code: "UNAUTHORIZED" }
  );
});
