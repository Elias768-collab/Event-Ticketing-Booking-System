
import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import { DomainError } from "../domain/errors.js";

const TOKEN_LIFETIME_SECONDS = 60 * 60; // 1 hour

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decode(value) {
  return JSON.parse(
    Buffer.from(value, "base64url").toString("utf8")
  );
}

function createSignature(input, secret) {
  return createHmac("sha256", secret)
    .update(input)
    .digest("base64url");
}

function rejectToken() {
  throw new DomainError(
    "UNAUTHORIZED",
    "Authentication token is invalid or expired."
  );
}

/**
 * Creates a signed HS256 token for an authenticated user.
 */
export function signToken(
  payload,
  secret,
  { expiresInSeconds = TOKEN_LIFETIME_SECONDS, now = Math.floor(Date.now() / 1000) } = {}
) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new TypeError("JWT secret must contain at least 32 characters.");
  }

  if (
    !payload ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    typeof payload.role !== "string"
  ) {
    throw new TypeError("Token requires a user ID and role.");
  }

  if (!Number.isInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new TypeError("Token expiry must be a positive integer.");
  }

  const header = {
    alg: "HS256",
    typ: "JWT",
  };

  const claims = {
    sub: payload.sub,
    role: payload.role,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const unsignedToken = `${encode(header)}.${encode(claims)}`;
  const signature = createSignature(unsignedToken, secret);

  return `${unsignedToken}.${signature}`;
}

/**
 * Verifies a token and returns its claims.
 * Invalid, expired or incorrectly signed tokens are rejected.
 */
export function verifyToken(
  token,
  secret,
  now = Math.floor(Date.now() / 1000)
) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new TypeError("JWT secret must contain at least 32 characters.");
  }

  if (typeof token !== "string") {
    return rejectToken();
  }

  const parts = token.split(".");

  if (parts.length !== 3 || parts.some((part) => !part)) {
    return rejectToken();
  }

  const [encodedHeader, encodedPayload, suppliedSignature] = parts;

  let header;
  let claims;

  try {
    header = decode(encodedHeader);
    claims = decode(encodedPayload);
  } catch {
    return rejectToken();
  }

  // Never accept another algorithm or an unsigned token.
  if (header.alg !== "HS256" || header.typ !== "JWT") {
    return rejectToken();
  }

  const unsignedToken = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = createSignature(unsignedToken, secret);

  const expectedBuffer = Buffer.from(expectedSignature, "base64url");
  const suppliedBuffer = Buffer.from(suppliedSignature, "base64url");

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    return rejectToken();
  }

  if (
    typeof claims.sub !== "string" ||
    !claims.sub ||
    typeof claims.role !== "string" ||
    !Number.isInteger(claims.iat) ||
    !Number.isInteger(claims.exp) ||
    claims.exp <= now ||
    claims.iat > now
  ) {
    return rejectToken();
  }

  return claims;
}
