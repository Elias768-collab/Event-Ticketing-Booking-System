
import { getToken } from "./session.js";

// Send requests to the backend API.
async function request(path, options = {}) {
  const headers = {};
  const token = getToken();

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body:
      options.body === undefined
        ? undefined
        : JSON.stringify(options.body),
  });

  let result = {};

  try {
    result = await response.json();
  } catch {
    // The response may not contain JSON.
  }

  if (!response.ok) {
    const error = new Error(
      result.error?.message ??
      result.message ??
      "Something went wrong. Please try again."
    );

    error.code = result.error?.code ?? result.code;
    error.status = response.status;

    throw error;
  }

  return result;
}

// Public event search.
export function listEvents(options = {}) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }

  const query = params.toString();

  return request(`/api/events${query ? `?${query}` : ""}`);
}

// Get one published event and its ticket tiers.
export function getEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}`);
}

// Authentication.
export function signup(details) {
  return request("/api/auth/signup", {
    method: "POST",
    body: details,
  });
}

export function login(credentials) {
  return request("/api/auth/login", {
    method: "POST",
    body: credentials,
  });
}

export function getCurrentUser() {
  return request("/api/auth/me");
}

// Change the password of the authenticated user.
export function changePassword(details) {
  return request("/api/auth/change-password", {
    method: "POST",
    body: details,
  });
}

// Attendee bookings.
export function createBooking(details) {
  return request("/api/bookings", {
    method: "POST",
    body: details,
  });
}

export function listMyBookings() {
  return request("/api/bookings");
}

export function pay(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/pay`,
    { method: "POST" }
  );
}

export function cancelBooking(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/cancel`,
    { method: "POST" }
  );
}

// Attendee's operation
export function previewCancellation(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/cancellation-preview`
  );
}

export function joinWaitlist(details) {
  return request("/api/waitlist", {
    method: "POST",
    body: details,
  });
}

export function listMyWaitlistOffers() {
  return request("/api/waitlist/offers");
}

export function acceptWaitlistOffer(offerId) {
  return request(
    `/api/waitlist/offers/${encodeURIComponent(offerId)}/accept`,
    { method: "POST" }
  );
}

// Organizer operations.
export function listMyEvents() {
  return request("/api/events/mine");
}

// Create a staff account and assign the staff member to an event.
export function createStaffAccount(details) {
  return request("/api/staff", {
    method: "POST",
    body: details,
  });
}

// Retrieve sales summaries for the logged-in organizer's events.
export function getOrganizerSales() {
  return request("/api/events/mine/sales");
}

export function createEvent(details) {
  return request("/api/events", {
    method: "POST",
    body: details,
  });
}

// Update an existing draft event.
export function updateEvent(eventId, details) {
  return request(`/api/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    body: details,
  });
}

export function addTicketTier(eventId, details) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/tiers`,
    {
      method: "POST",
      body: details,
    }
  );
}

export function publishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/publish`,
    { method: "POST" }
  );
}

export function unpublishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/unpublish`,
    { method: "POST" }
  );
}

// STAFF: Validate and check in a ticket.
export function checkInTicket(token) {
  return request("/api/checkin", {
    method: "POST",
    body: { token },
  });
}
