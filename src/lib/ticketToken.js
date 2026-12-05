
import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError } from "../domain/errors.js";

// Create a signed token containing only the booking identifiers.
export function createTicketToken(booking, secret) {
  if (!secret || secret.length < 32) {
    throw new Error("Ticket token secret must be at least 32 characters.");
  }

  const payload = Buffer.from(JSON.stringify({
    bookingId: booking.id,
    reference: booking.reference,
  })).toString("base64url");

  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

// Verify the signature before trusting the booking information.
export function verifyTicketToken(token, secret) {
  if (!secret || secret.length < 32) {
    throw new Error("Ticket token secret must be at least 32 characters.");
  }

  if (typeof token !== "string") {
    throw new DomainError(
      "INVALID_TICKET_TOKEN",
      "The ticket QR code is invalid."
    );
  }

  const parts = token.split(".");

  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new DomainError(
      "INVALID_TICKET_TOKEN",
      "The ticket QR code is invalid."
    );
  }

  const [payload, suppliedSignature] = parts;

  const expectedSignature = createHmac("sha256", secret)
    .update(payload)
    .digest();

  let actualSignature;

  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    throw new DomainError(
      "INVALID_TICKET_TOKEN",
      "The ticket QR code is invalid."
    );
  }

  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    throw new DomainError(
      "INVALID_TICKET_TOKEN",
      "The ticket QR code is invalid."
    );
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );

    if (
      typeof decoded.bookingId !== "string" ||
      typeof decoded.reference !== "string" ||
      !decoded.bookingId ||
      !decoded.reference
    ) {
      throw new Error("Invalid payload.");
    }

    return decoded;
  } catch {
    throw new DomainError(
      "INVALID_TICKET_TOKEN",
      "The ticket QR code is invalid."
    );
  }
}
