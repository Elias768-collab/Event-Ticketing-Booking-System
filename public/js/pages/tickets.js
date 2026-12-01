import {
  listMyBookings,
  pay,
  cancelBooking,
} from "../api.js";

import {
  getUser,
  clearSession,
} from "../session.js";

const ticketsList = document.querySelector("#tickets-list");
const ticketsMessage = document.querySelector("#tickets-message");
const logoutButton = document.querySelector("#logout-button");

// Create elements using textContent to avoid inserting unsafe HTML.
function createElement(tag, className, text = "") {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  node.textContent = text;

  return node;
}

function formatPrice(amountCents) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountCents / 100);
}

function formatDate(date) {
  if (!date) return "Date unavailable";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsedDate);
}

function renderBooking(booking) {
  const card = createElement("article", "ticket-card");

  const eventTitle = booking.event?.title || "Event details unavailable";
  const tierName = booking.tier?.name || "Ticket details unavailable";

  card.append(
    createElement("h2", "ticket-title", eventTitle),
    createElement(
      "p",
      "ticket-detail",
      `Venue: ${booking.event?.venue || "Unavailable"}`
    ),
    createElement(
      "p",
      "ticket-detail",
      `Location: ${booking.event?.city || "Unavailable"}`
    ),
    createElement(
      "p",
      "ticket-detail",
      `Date: ${formatDate(booking.event?.date)}`
    ),
    createElement("p", "ticket-detail", `Ticket: ${tierName}`),
    createElement("p", "ticket-detail", `Quantity: ${booking.quantity}`),
    createElement(
      "p",
      "ticket-detail",
      `Amount: ${formatPrice(booking.amountCents)}`
    ),
    createElement(
      "p",
      "ticket-reference",
      `Booking reference: ${booking.reference}`
    ),
    createElement(
      "p",
      `ticket-status status-${booking.status}`,
      `Status: ${booking.status}`
    )
  );

  if (booking.status === "pending") {
    const actions = createElement("div", "ticket-actions");

    const payButton = createElement(
      "button",
      "primary-button",
      "Pay now"
    );

    payButton.type = "button";

    payButton.addEventListener("click", async () => {
      payButton.disabled = true;
      payButton.textContent = "Processing...";

      try {
        await pay(booking.reference);
        await loadBookings();
      } catch (error) {
        ticketsMessage.textContent =
          error.message || "Payment could not be completed.";

        payButton.disabled = false;
        payButton.textContent = "Try payment again";
      }
    });

    const cancelButton = createElement(
      "button",
      "secondary-button",
      "Cancel booking"
    );

    cancelButton.type = "button";

    cancelButton.addEventListener("click", async () => {
      cancelButton.disabled = true;
      cancelButton.textContent = "Cancelling...";

      try {
        await cancelBooking(booking.reference);
        await loadBookings();
      } catch (error) {
        ticketsMessage.textContent =
          error.message || "Booking could not be cancelled.";

        cancelButton.disabled = false;
        cancelButton.textContent = "Cancel booking";
      }
    });

    actions.append(payButton, cancelButton);
    card.append(actions);
  }

  return card;
}

async function loadBookings() {
  ticketsMessage.textContent = "Loading your tickets...";
  ticketsList.replaceChildren();

  try {
    const response = await listMyBookings();
    const bookings = response.data || [];

    if (bookings.length === 0) {
      ticketsMessage.textContent = "You don't have any bookings yet.";
      return;
    }

    ticketsMessage.textContent = `You have ${bookings.length} booking(s).`;

    for (const booking of bookings) {
      ticketsList.append(renderBooking(booking));
    }
  } catch (error) {
    ticketsMessage.textContent =
      error.message || "Unable to load your tickets.";
  }
}

// Only authenticated attendees can access this page.
const user = getUser();

if (!user) {
  window.location.assign("./login.html");
} else if (user.role !== "attendee") {
  window.location.assign("./index.html");
} else {
  loadBookings();
}

logoutButton.addEventListener("click", () => {
  clearSession();
  window.location.assign("./index.html");
});