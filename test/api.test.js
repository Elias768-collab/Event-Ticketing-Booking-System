
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

import { createApp } from "../src/http/app.js";
import { createMemoryRepository } from "../src/repositories/memory.js";

// Dedicated secret for isolated API tests.
const TEST_JWT_SECRET = "test-secret-for-api-tests-at-least-32-characters";

async function startTestServer() {
  const repository = createMemoryRepository();

  const server = createServer(
    createApp({
      repository,
      authSecret: TEST_JWT_SECRET,
    })
  );

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });

        server.closeAllConnections();
      });
    },
  };
}

// Register a user and obtain their authentication token.
async function registerUser(baseUrl, email, role) {
  const response = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: "StrongPassword123",
      role,
    }),
  });

  assert.equal(response.status, 201);

  const body = await response.json();
  return body.data;
}

// Reusable event details for API requests.
const eventDetails = {
  title: "Backend Conference",
  description: "A conference for backend developers.",
  city: "Lagos",
  venue: "Landmark Centre",
  date: "2027-03-15",
};

const tierDetails = {
  name: "Regular",
  priceCents: 1500000,
  capacity: 100,
};

// Create an event and ticket tier using an organizer's token.
async function createPublishedEvent(baseUrl, organizerToken) {
  const authorization = `Bearer ${organizerToken}`;

  const eventResponse = await fetch(`${baseUrl}/api/events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body: JSON.stringify(eventDetails),
  });

  assert.equal(eventResponse.status, 201);

  const { data: event } = await eventResponse.json();

  const tierResponse = await fetch(
    `${baseUrl}/api/events/${event.id}/tiers`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
      body: JSON.stringify(tierDetails),
    }
  );

  assert.equal(tierResponse.status, 201);

  const { data: tier } = await tierResponse.json();

  const publishResponse = await fetch(
    `${baseUrl}/api/events/${event.id}/publish`,
    {
      method: "POST",
      headers: {
        Authorization: authorization,
      },
    }
  );

  assert.equal(publishResponse.status, 200);

  return { event, tier };
}

// Create a pending booking using an attendee's token.
async function createBooking(baseUrl, tierId, attendeeToken) {
  const response = await fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${attendeeToken}`,
    },
    body: JSON.stringify({
      tierId,
      quantity: 2,
    }),
  });

  return {
    response,
    body: await response.json(),
  };
}



test("API creates, publishes, searches and books an event", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee = await registerUser(
      baseUrl,
      "attendee@example.com",
      "attendee"
    );

    const { event, tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    assert.equal(event.title, eventDetails.title);

    // Search published events without authentication.
    const searchResponse = await fetch(
      `${baseUrl}/api/events?q=backend&city=Lagos&sortBy=date`
    );

    assert.equal(searchResponse.status, 200);

    const searchBody = await searchResponse.json();

    assert.equal(searchBody.count, 1);
    assert.equal(searchBody.data[0].id, event.id);

    // Create a booking as an attendee.
    const { response: bookingResponse, body: bookingBody } =
      await createBooking(baseUrl, tier.id, attendee.token);

    assert.equal(bookingResponse.status, 201);
    assert.equal(bookingBody.data.status, "pending");
    assert.equal(bookingBody.data.quantity, 2);
    assert.ok(bookingBody.data.reference);
  } finally {
    await server.close();
  }
});

test("API successfully pays for a pending booking", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee = await registerUser(
      baseUrl,
      "attendee@example.com",
      "attendee"
    );

    const { tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    const { body } = await createBooking(
      baseUrl,
      tier.id,
      attendee.token
    );

    const paymentResponse = await fetch(
      `${baseUrl}/api/bookings/${body.data.reference}/pay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${attendee.token}`,
        },
        body: JSON.stringify({ outcome: "success" }),
      }
    );

    assert.equal(paymentResponse.status, 200);

    const paymentBody = await paymentResponse.json();

    assert.equal(paymentBody.data.status, "paid");
    assert.ok(paymentBody.data.transactionId);
  } finally {
    await server.close();
  }
});

test("API keeps a booking pending when payment is declined", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee = await registerUser(
      baseUrl,
      "attendee@example.com",
      "attendee"
    );

    const { tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    const { body } = await createBooking(
      baseUrl,
      tier.id,
      attendee.token
    );

    const paymentResponse = await fetch(
      `${baseUrl}/api/bookings/${body.data.reference}/pay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${attendee.token}`,
        },
        body: JSON.stringify({ outcome: "declined" }),
      }
    );

    const paymentBody = await paymentResponse.json();

    assert.equal(paymentBody.error.code, "PAYMENT_DECLINED");
    assert.equal(paymentResponse.status, 402);

    // Retry after the declined payment.
    const retryResponse = await fetch(
      `${baseUrl}/api/bookings/${body.data.reference}/pay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${attendee.token}`,
        },
        body: JSON.stringify({ outcome: "success" }),
      }
    );

    assert.equal(retryResponse.status, 200);

    const retryBody = await retryResponse.json();
    assert.equal(retryBody.data.status, "paid");
  } finally {
    await server.close();
  }
});

test("API prevents another user from paying for a booking", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee1 = await registerUser(
      baseUrl,
      "attendee1@example.com",
      "attendee"
    );

    const attendee2 = await registerUser(
      baseUrl,
      "attendee2@example.com",
      "attendee"
    );

    const { tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    const { body } = await createBooking(
      baseUrl,
      tier.id,
      attendee1.token
    );

    const response = await fetch(
      `${baseUrl}/api/bookings/${body.data.reference}/pay`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${attendee2.token}`,
        },
        body: JSON.stringify({ outcome: "success" }),
      }
    );

    const result = await response.json();

    assert.equal(result.error.code, "FORBIDDEN");
    assert.equal(response.status, 403);
  } finally {
    await server.close();
  }
});

test("API cancels a pending booking", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee = await registerUser(
      baseUrl,
      "attendee@example.com",
      "attendee"
    );

    const { tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    const { body } = await createBooking(
      baseUrl,
      tier.id,
      attendee.token
    );

    const cancelResponse = await fetch(
      `${baseUrl}/api/bookings/${body.data.reference}/cancel`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${attendee.token}`,
        },
      }
    );

    assert.equal(cancelResponse.status, 200);

    const cancelBody = await cancelResponse.json();

    assert.equal(cancelBody.data.status, "cancelled");
  } finally {
    await server.close();
  }
});

test("API returns a consistent JSON error for an unknown route", async () => {
  const server = await startTestServer();

  try {
    const response = await fetch(`${server.baseUrl}/api/unknown`);

    assert.equal(response.status, 404);

    const body = await response.json();

    assert.equal(body.error.code, "NOT_FOUND");
    assert.ok(body.error.message);
  } finally {
    await server.close();
  }
});

test("API rejects event creation without an authentication token", async () => {
  const server = await startTestServer();

  try {
    const response = await fetch(`${server.baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eventDetails),
    });

    const result = await response.json();

    assert.equal(response.status, 401);
    assert.equal(result.error.code, "UNAUTHORIZED");
  } finally {
    await server.close();
  }
});

test("API rejects event creation with an invalid authentication token", async () => {
  const server = await startTestServer();

  try {
    const response = await fetch(`${server.baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer invalid-token-123",
      },
      body: JSON.stringify(eventDetails),
    });

    const result = await response.json();

    assert.equal(response.status, 401);
    assert.equal(result.error.code, "UNAUTHORIZED");
  } finally {
    await server.close();
  }
});

test("API prevents an attendee from creating an event", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const attendee = await registerUser(
      baseUrl,
      "attendee-role@example.com",
      "attendee"
    );

    const response = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${attendee.token}`,
      },
      body: JSON.stringify(eventDetails),
    });

    const result = await response.json();

    assert.equal(response.status, 403);
    assert.equal(result.error.code, "FORBIDDEN");
  } finally {
    await server.close();
  }
});

test("API prevents an organizer from publishing another organizer's event", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer1 = await registerUser(
      baseUrl,
      "organizer1@example.com",
      "organizer"
    );

    const organizer2 = await registerUser(
      baseUrl,
      "organizer2@example.com",
      "organizer"
    );

    const { event } = await createPublishedEvent(
      baseUrl,
      organizer1.token
    );

    const response = await fetch(
      `${baseUrl}/api/events/${event.id}/publish`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${organizer2.token}`,
        },
      }
    );

    const result = await response.json();

    assert.equal(response.status, 403);
    assert.equal(result.error.code, "FORBIDDEN");
  } finally {
    await server.close();
  }
});

test("API returns only the authenticated attendee's bookings", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "organizer@example.com",
      "organizer"
    );

    const attendee1 = await registerUser(
      baseUrl,
      "attendee1@example.com",
      "attendee"
    );

    const attendee2 = await registerUser(
      baseUrl,
      "attendee2@example.com",
      "attendee"
    );

    const { tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    // Each attendee creates a separate booking.
    const booking1 = await createBooking(
      baseUrl,
      tier.id,
      attendee1.token
    );

    await createBooking(
      baseUrl,
      tier.id,
      attendee2.token
    );

    // Attendee 1 retrieves their bookings.
    const response = await fetch(`${baseUrl}/api/bookings`, {
      headers: {
        Authorization: `Bearer ${attendee1.token}`,
      },
    });

    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(result.count, 1);
    assert.equal(result.data.length, 1);
    assert.equal(
      result.data[0].reference,
      booking1.body.data.reference
    );
  } finally {
    await server.close();
  }
});

test("API retrieves a published event with its ticket tiers", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "event-owner@example.com",
      "organizer"
    );

    const { event, tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    // Public event details should not require authentication.
    const response = await fetch(
      `${baseUrl}/api/events/${event.id}`
    );

    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(result.data.id, event.id);
    assert.equal(result.data.title, eventDetails.title);
    assert.equal(result.data.tiers.length, 1);
    assert.equal(result.data.tiers[0].id, tier.id);
    assert.equal(result.data.tiers[0].name, tierDetails.name);
  } finally {
    await server.close();
  }
});

test("API does not expose an unpublished event publicly", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "draft-owner@example.com",
      "organizer"
    );

    const response = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${organizer.token}`,
      },
      body: JSON.stringify(eventDetails),
    });

    const { data: event } = await response.json();

    const detailResponse = await fetch(
      `${baseUrl}/api/events/${event.id}`
    );

    const result = await detailResponse.json();

    assert.equal(detailResponse.status, 404);
    assert.equal(result.error.code, "NOT_FOUND");
  } finally {
    await server.close();
  }
});


test("API allows an organizer to unpublish and republish their own event", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const organizer = await registerUser(
      baseUrl,
      "unpublish-owner@example.com",
      "organizer"
    );

    const { event, tier } = await createPublishedEvent(
      baseUrl,
      organizer.token
    );

    // Unpublish the event.
    const unpublishResponse = await fetch(
      `${baseUrl}/api/events/${event.id}/unpublish`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${organizer.token}`,
        },
      }
    );

    const unpublished = await unpublishResponse.json();

    assert.equal(unpublishResponse.status, 200);
    assert.equal(unpublished.data.status, "draft");

    // The public should no longer be able to retrieve it.
    const hiddenResponse = await fetch(
      `${baseUrl}/api/events/${event.id}`
    );

    assert.equal(hiddenResponse.status, 404);

    // The organizer can publish it again.
    const publishResponse = await fetch(
      `${baseUrl}/api/events/${event.id}/publish`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${organizer.token}`,
        },
      }
    );

    const republished = await publishResponse.json();

    assert.equal(publishResponse.status, 200);
    assert.equal(republished.data.status, "published");

    // The original ticket tier should still exist.
    const visibleResponse = await fetch(
      `${baseUrl}/api/events/${event.id}`
    );

    const visible = await visibleResponse.json();

    assert.equal(visibleResponse.status, 200);
    assert.equal(visible.data.tiers.length, 1);
    assert.equal(visible.data.tiers[0].id, tier.id);
  } finally {
    await server.close();
  }
});

test("API prevents another organizer from unpublishing an event", async () => {
  const server = await startTestServer();

  try {
    const { baseUrl } = server;

    const owner = await registerUser(
      baseUrl,
      "original-owner@example.com",
      "organizer"
    );

    const anotherOrganizer = await registerUser(
      baseUrl,
      "another-owner@example.com",
      "organizer"
    );

    const { event } = await createPublishedEvent(
      baseUrl,
      owner.token
    );

    const response = await fetch(
      `${baseUrl}/api/events/${event.id}/unpublish`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${anotherOrganizer.token}`,
        },
      }
    );

    const result = await response.json();

    assert.equal(response.status, 403);
    assert.equal(result.error.code, "FORBIDDEN");

    // The original owner's event must remain published.
    const detailResponse = await fetch(
      `${baseUrl}/api/events/${event.id}`
    );

    const detail = await detailResponse.json();

    assert.equal(detailResponse.status, 200);
    assert.equal(detail.data.status, "published");
  } finally {
    await server.close();
  }
});
