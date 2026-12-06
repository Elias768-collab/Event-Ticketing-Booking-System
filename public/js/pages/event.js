
import {
  getEvent,
  createBooking,
  pay,
  joinWaitlist
} from "../api.js";

import { getUser } from "../session.js";

import {
  element,
  formatPrice,
} from "../ui.js";

// Get the event ID from the URL.
// Example: event.html?id=event-123
const params = new URLSearchParams(window.location.search);
const eventId = params.get("id");

// Page elements
const eventContent = document.querySelector("#event-content");
const checkoutPanel = document.querySelector("#checkout-panel");
const bookingSummary = document.querySelector("#booking-summary");
const holdMessage = document.querySelector("#hold-message");
const paymentForm = document.querySelector("#payment-form");
const paymentMessage = document.querySelector("#payment-message");
const payButton = document.querySelector("#pay-button");

// Keep track of the active booking.
let currentBooking = null;

// Format the date without shifting it because of timezone differences.
function formatDate(dateValue) {
  const [year, month, day] = dateValue.slice(0, 10).split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Convert 24-hour time into a visitor-friendly 12-hour format.
function formatTime(timeValue) {
  if (!timeValue) return "Time not specified";

  const [hour, minute] = timeValue.split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}


// Display an error without inserting untrusted HTML.
function showPageError(message, replaceContent = true) {
  // Remove any previous page-level error.
  eventContent.querySelector(".page-error")?.remove();

  const errorElement = element("p", {
    className: "page-error",
    role: "alert",
    textContent: message,
  });

  if (replaceContent) {
    // Used when the page cannot load the event at all.
    eventContent.replaceChildren(errorElement);
  } else {
    // Used when an individual reservation attempt fails.
    eventContent.prepend(errorElement);
  }
}


// Create the event heading and information.
function renderEvent(event) {
  const heading = element("div", { className: "event-heading" }, [
    element("p", { className: "eyebrow", textContent: "EVENT DETAILS" }),
    element("h1", { textContent: event.title }),
    element("p", {
      className: "event-category",
      textContent: event.category || "Other",
    }),
    element("p", {
      className: "event-location",
      textContent: `${event.venue}, ${event.city}`,
    }),
    element("p", {
      className: "event-date",
      textContent: `${formatDate(event.date)} • ${formatTime(event.startTime)}`,
    }),
  ]);

  // Display the optional event image when the organizer provides one.
  if (event.imageUrl) {
    const eventImage = element("img", {
      className: "event-detail-image",
      src: event.imageUrl,
      alt: event.title,
      loading: "lazy",
    });

    // Hide the image if its URL cannot be loaded.
    eventImage.addEventListener("error", () => eventImage.remove());

    heading.appendChild(eventImage);
  }

  // Display the optional event description.
  if (event.description) {
    heading.appendChild(
      element("p", {
        className: "event-description",
        textContent: event.description,
      })
    );
  }

  const tiersHeading = element("h2", {
    textContent: "Choose your ticket",
  });

  const tiersContainer = element("div", {
    className: "tiers-container",
  });

  // Each tier gets its own quantity picker and reservation button.
  for (const tier of event.tiers) {
    tiersContainer.appendChild(renderTier(tier));
  }

  eventContent.replaceChildren(
    heading,
    tiersHeading,
    tiersContainer
  );
}


function renderTier(tier) {
  // Get the number of tickets still available for this tier.
  // If zero or less, the tier is considered sold out.
  const seatsLeft = Math.max(0, tier.capacity - tier.sold);
  const soldOut = seatsLeft <= 0;

  // Give each quantity input a unique ID so its label can reference it.
  const quantityId = `quantity-${tier.id}`;

  // Create a label for the ticket quantity input.
  const quantityLabel = element("label", {
    htmlFor: quantityId,
    textContent: "Number of tickets",
  });

  // Create the quantity input.
  // A sold-out tier still allows users to choose how many tickets
  // they want to request through the waitlist (maximum 10).
  // For available tiers, users cannot request more than the seats left.
  const quantityInput = element("input", {
    id: quantityId,
    name: "quantity",
    type: "number",
    min: 1,
    max: soldOut ? 10 : Math.min(10, seatsLeft),
    value: 1,
    required: true,
    disabled: false,
  });

  // Change the button label depending on ticket availability.
  // Both actions use the same button, but execute different logic below.
  const reserveButton = element("button", {
    type: "button",
    className: "primary-button",
    textContent: soldOut ? "Join waitlist" : "Reserve tickets",
    disabled: false,
  });

  // Validate the quantity whenever the visitor changes the input.
  // This prevents zero, negative numbers, decimals and excessive quantities.
  quantityInput.addEventListener("change", () => {
    const maximum = soldOut ? 10 : Math.min(10, seatsLeft);
    let quantity = Number(quantityInput.value);

    if (!Number.isInteger(quantity) || quantity < 1) {
      quantity = 1;
    }

    // Keep the requested quantity within the permitted limit.
    quantityInput.value = Math.min(quantity, maximum);
  });

  // Handle both waitlist registration and normal ticket reservation.
  reserveButton.addEventListener("click", async () => {
    // Check whether the visitor is logged in.
    const user = getUser();

    // Visitors must log in before joining a waitlist or booking tickets.
    if (!user) {
      const returnTo = `/event.html?id=${encodeURIComponent(eventId)}`;

      // Send the visitor to login and preserve the event they were viewing.
      window.location.assign(
        `/login.html?returnTo=${encodeURIComponent(returnTo)}`
      );
      return;
    }

    // Only attendees are permitted to reserve tickets or join waitlists.
    if (user.role !== "attendee") {
      showPageError("Only attendee accounts can book tickets.");
      return;
    }

    // Read and validate the requested ticket quantity.
    const quantity = Number(quantityInput.value);
    const maximum = soldOut ? 10 : Math.min(10, seatsLeft);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > maximum
    ) {
      showPageError("Please choose a valid ticket quantity.");
      return;
    }

    // Prevent repeated clicks while the API request is processing.
    reserveButton.disabled = true;
    reserveButton.textContent = soldOut
      ? "Joining..."
      : "Reserving...";

    try {
      // SOLD-OUT TIER: Add the attendee to the waitlist.
      if (soldOut) {
        await joinWaitlist({
          tierId: tier.id,
          quantity,
        });

        // Remove an earlier page-level message, if one exists.
        eventContent.querySelector(".page-message")?.remove();

        // Inform the attendee that their waitlist registration succeeded.
        const message = element("p", {
          className: "page-message",
          role: "status",
          textContent: "You have successfully joined the waitlist.",
        });

        eventContent.prepend(message);

        // Keep the button disabled to prevent duplicate submissions.
        reserveButton.textContent = "Joined waitlist";
        return;
      }

      // AVAILABLE TIER: Create a normal pending booking.
      const response = await createBooking({
        tierId: tier.id,
        quantity,
      });

      // Save the booking so it can be used by the checkout process.
      currentBooking = response.data;

      // Reload the event to get the latest inventory after reservation.
      const updatedEvent = await getEvent(eventId);

      // Refresh the ticket cards with the updated availability.
      renderEvent(updatedEvent.data);

      // Display payment and booking details.
      showCheckout(currentBooking);
    } catch (error) {
      // Display API errors such as NOT_SOLD_OUT or ALREADY_ON_WAITLIST.
      showPageError(
        error.message || "Unable to complete your request.",
        false
      );

      // Re-enable the button so the attendee can try again.
      reserveButton.disabled = false;
      reserveButton.textContent = soldOut
        ? "Join waitlist"
        : "Reserve tickets";
    }
  });

  // Show whether tickets are available or sold out.
  const availability = element("p", {
    className: soldOut ? "sold-out-label" : "availability-label",
    textContent: soldOut
      ? "Sold out — join the waitlist"
      : `${seatsLeft} seats remaining`,
  });

  // Return the complete ticket card to renderEvent().
  // The UI helper uses safe DOM methods rather than innerHTML.
  return element("article", { className: "tier-card" }, [
    element("div", { className: "tier-card-header" }, [
      element("h3", { textContent: tier.name }),
      element("p", {
        className: "tier-price",
        textContent: formatPrice(tier.priceCents),
      }),
    ]),
    availability,
    quantityLabel,
    quantityInput,
    reserveButton,
  ]);
}

// Reveal checkout after the API successfully creates a booking.
function showCheckout(booking) {
  checkoutPanel.hidden = false;

  bookingSummary.replaceChildren(
    element("p", {
      textContent: `Booking reference: ${booking.reference}`,
    }),
    element("p", {
      textContent: `Quantity: ${booking.quantity} ticket(s)`,
    }),
    element("p", {
      textContent: `Total: ${formatPrice(booking.amountCents)}`,
    })
  );

  paymentMessage.textContent = "";
  holdMessage.textContent = "Your booking is pending payment.";
  payButton.disabled = false;
  payButton.textContent = "Pay now";

  // Bring the checkout section into view.
  checkoutPanel.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}


// Handle authenticated payment.
paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentBooking) {
    paymentMessage.textContent = "There is no active booking to pay for.";
    return;
  }

  payButton.disabled = true;
  payButton.textContent = "Processing...";
  paymentMessage.textContent = "";

  try {
    const response = await pay(currentBooking.reference);

    currentBooking = response.data;

    holdMessage.textContent = "Payment successful.";

    paymentMessage.textContent =
      `Your booking is confirmed. Reference: ${currentBooking.reference}`;

    payButton.textContent = "Payment complete";
  } catch (error) {
    paymentMessage.textContent =
      error.message || "Payment failed. Please try again.";

    payButton.disabled = false;
    payButton.textContent = "Try payment again";
  }
});

// Load the selected event.
async function loadEvent() {
  if (!eventId) {
    showPageError("No event was selected. Return to the events page.");
    return;
  }

  try {
    const response = await getEvent(eventId);
    renderEvent(response.data);
  } catch (error) {
    showPageError(error.message || "Unable to load this event.");
  }
}

loadEvent();
