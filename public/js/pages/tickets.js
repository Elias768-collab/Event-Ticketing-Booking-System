import {
  listMyBookings,
  pay,
  cancelBooking,
  previewCancellation,
  listMyWaitlistOffers,
  acceptWaitlistOffer,
  changePassword
} from "../api.js";

import {
  getUser,
  clearSession,
} from "../session.js";

const ticketsList = document.querySelector("#tickets-list");
const ticketsMessage = document.querySelector("#tickets-message");
const logoutButton = document.querySelector("#logout-button");

// Password change form elements.
const changePasswordForm = document.querySelector(
  "#change-password-form"
);
const passwordMessage = document.querySelector("#password-message");

let countdownInterval = null;
let countdownNodes = [];

// Create elements using textContent to avoid inserting unsafe HTML.
function createElement(tag, className, text = "") {
  const node = document.createElement(tag);

  if (className) node.className = className;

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

  if (booking.status === "pending" || booking.status === "paid") {
    const actions = createElement("div", "ticket-actions");

    if (booking.status === "pending") {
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

      actions.append(payButton);
    }

    const cancelButton = createElement(
      "button",
      "secondary-button",
      "Cancel booking"
    );

    cancelButton.type = "button";

    cancelButton.addEventListener("click", async () => {
      cancelButton.disabled = true;
      cancelButton.textContent = "Checking refund...";

      try {
        const response = await previewCancellation(booking.reference);
        const preview = response.data;

        const refundAmount = formatPrice(
          preview.refundAmountCents
        );

        const confirmed = window.confirm(
          `Cancel this booking?\n\n` +
          `Refund percentage: ${preview.refundPercentage}%\n` +
          `Refund amount: ${refundAmount}\n\n` +
          `Your reserved seats will be released.`
        );

        if (!confirmed) {
          cancelButton.disabled = false;
          cancelButton.textContent = "Cancel booking";
          return;
        }

        cancelButton.textContent = "Cancelling...";

        await cancelBooking(booking.reference);
        await loadBookings();
      } catch (error) {
        ticketsMessage.textContent =
          error.message || "Booking could not be cancelled.";

        cancelButton.disabled = false;
        cancelButton.textContent = "Cancel booking";
      }
    });

    actions.append(cancelButton);
    card.append(actions);
  }

    // Display the signed QR ticket only for paid or checked-in bookings.
  if (
    (booking.status === "paid" || booking.status === "checked_in") &&
    booking.qrCode
  ) {
    const qrSection = createElement("div", "ticket-qr-section");

    qrSection.append(
      createElement("h3", "ticket-detail", "Your Entry QR Code")
    );

    const qrImage = document.createElement("img");
    qrImage.src = booking.qrCode;
    qrImage.alt = "Ticket entry QR code";
    qrImage.className = "ticket-qr-image";

    qrSection.append(qrImage);
    card.append(qrSection);
  }
  return card;
}

function updateCountdowns() {
  const now = Date.now();

  for (const item of countdownNodes) {
    const remaining = item.expiresAt - now;

    if (remaining <= 0) {
      item.node.textContent = "Offer expired";
      item.button.disabled = true;
      item.button.textContent = "Expired";
      continue;
    }

    const totalSeconds = Math.floor(remaining / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    item.node.textContent =
      `Time remaining: ${minutes}:${String(seconds).padStart(2, "0")}`;
  }
}

function renderOffer(offer) {
  const card = createElement("article", "ticket-card");

  const expiresAt = new Date(offer.expiresAt).getTime();

  card.append(
    createElement("h2", "ticket-title", "You have a ticket offer"),
    createElement(
      "p",
      "ticket-detail",
      `Quantity offered: ${offer.quantity}`
    ),
    createElement(
      "p",
      "ticket-detail",
      `Offer ID: ${offer.id}`
    )
  );

  const countdown = createElement(
    "p",
    "ticket-detail",
    "Calculating time..."
  );

  const acceptButton = createElement(
    "button",
    "primary-button",
    "Accept offer"
  );

  acceptButton.type = "button";

  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    countdown.textContent = "Offer expired";
    acceptButton.disabled = true;
    acceptButton.textContent = "Expired";
  } else {
    countdownNodes.push({
      node: countdown,
      button: acceptButton,
      expiresAt,
    });
  }

  acceptButton.addEventListener("click", async () => {
    acceptButton.disabled = true;
    acceptButton.textContent = "Accepting...";

    try {
      await acceptWaitlistOffer(offer.id);
      ticketsMessage.textContent =
        "Waitlist offer accepted. Your booking has been created.";
      await loadBookings();
    } catch (error) {
      ticketsMessage.textContent =
        error.message || "Unable to accept this offer.";

      acceptButton.disabled = false;
      acceptButton.textContent = "Accept offer";
    }
  });

  card.append(countdown, acceptButton);

  return card;
}

async function loadBookings() {
  ticketsMessage.textContent = "Loading your tickets...";
  ticketsList.replaceChildren();

  countdownNodes = [];

  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }

  try {
    const [bookingResponse, offerResponse] = await Promise.all([
      listMyBookings(),
      listMyWaitlistOffers(),
    ]);

    const bookings = bookingResponse.data || [];
    const offers = offerResponse.data || [];

    if (bookings.length === 0 && offers.length === 0) {
      ticketsMessage.textContent =
        "You don't have any bookings or active waitlist offers.";
      return;
    }

    ticketsMessage.textContent =
      `${bookings.length} booking(s), ${offers.length} active waitlist offer(s).`;

    for (const booking of bookings) {
      ticketsList.append(renderBooking(booking));
    }

    if (offers.length > 0) {
      ticketsList.append(
        createElement("h2", "section-title", "Your Waitlist Offers")
      );

      for (const offer of offers) {
        ticketsList.append(renderOffer(offer));
      }

      updateCountdowns();

      countdownInterval = setInterval(updateCountdowns, 1000);
    }
  } catch (error) {
    ticketsMessage.textContent =
      error.message || "Unable to load your tickets.";
  }
}

// Handle an attendee's password change.
changePasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = changePasswordForm.querySelector(
    'button[type="submit"]'
  );

  const formData = new FormData(changePasswordForm);

  const currentPassword = formData.get("currentPassword");
  const newPassword = formData.get("newPassword");

  // Prevent users from submitting the same password.
  if (currentPassword === newPassword) {
    passwordMessage.textContent =
      "Your new password must be different from your current password.";
    return;
  }

  submitButton.disabled = true;
  passwordMessage.textContent = "Updating password...";

  try {
    const response = await changePassword({
      currentPassword,
      newPassword,
    });

    passwordMessage.textContent =
      response.data?.message || "Password changed successfully.";

    changePasswordForm.reset();
  } catch (error) {
    passwordMessage.textContent =
      error.message || "Could not change your password.";
  } finally {
    submitButton.disabled = false;
  }
});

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