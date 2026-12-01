
import {
  listMyEvents,
  createEvent,
  addTicketTier,
  publishEvent,
  unpublishEvent
} from "../api.js";

import { getUser, clearSession } from "../session.js";

const message = document.querySelector("#organizer-message");
const createEventForm = document.querySelector("#create-event-form");
const eventsContainer = document.querySelector("#organizer-events");
const logoutButton = document.querySelector("#logout-button");

// Prevent selecting an event date earlier than today.
const eventDateInput = document.querySelector("#event-date");

const today = new Date();
const localToday = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, "0"),
  String(today.getDate()).padStart(2, "0"),
].join("-");

eventDateInput.min = localToday;

// Only authenticated organizers can access this dashboard.
const user = getUser();

if (!user) {
  window.location.href = "./login.html";
} else if (user.role !== "organizer") {
  window.location.href = "./index.html";
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "#fca5a5" : "#86efac";
}

function makeElement(tag, text, className) {
  const node = document.createElement(tag);

  if (text !== undefined) {
    node.textContent = text;
  }

  if (className) {
    node.className = className;
  }

  return node;
}

function formatPrice(priceCents) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
  }).format(priceCents / 100);
}

function formatDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-NG", {
    dateStyle: "medium",
  });
}

// Build the ticket-tier form for an event.
function createTierForm(eventId) {
  const form = makeElement("form", undefined, "organizer-form");
  const heading = makeElement("h3", "Add a ticket tier");

  const nameLabel = makeElement("label", "Tier name");
  const nameInput = makeElement("input");
  nameInput.name = "name";
  nameInput.required = true;
  nameInput.placeholder = "e.g. Regular or VIP";
  nameLabel.append(nameInput);

  const priceLabel = makeElement("label", "Price (NGN)");
  const priceInput = makeElement("input");
  priceInput.name = "price";
  priceInput.type = "number";
  priceInput.min = "0";
  priceInput.step = "0.01";
  priceInput.required = true;
  priceInput.placeholder = "e.g. 5000";
  priceLabel.append(priceInput);

  const capacityLabel = makeElement("label", "Ticket capacity");
  const capacityInput = makeElement("input");
  capacityInput.name = "capacity";
  capacityInput.type = "number";
  capacityInput.min = "1";
  capacityInput.step = "1";
  capacityInput.required = true;
  capacityInput.placeholder = "e.g. 100";
  capacityLabel.append(capacityInput);

  const submitButton = makeElement(
    "button",
    "Add ticket tier",
    "primary-button"
  );
  submitButton.type = "submit";

  form.append(
    heading,
    nameLabel,
    priceLabel,
    capacityLabel,
    submitButton
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const priceNaira = Number(formData.get("price"));
    const capacity = Number(formData.get("capacity"));

    const priceCents = Math.round(priceNaira * 100);

    if (
      !Number.isFinite(priceNaira) ||
      !Number.isSafeInteger(priceCents) ||
      priceNaira < 0 ||
      !Number.isSafeInteger(capacity) ||
      capacity <= 0
    ) {
      showMessage("Enter a valid price and ticket capacity.", true);
      return;
    }

    submitButton.disabled = true;

    try {
      await addTicketTier(eventId, {
        name: formData.get("name").trim(),
        priceCents,
        capacity,
      });

      showMessage("Ticket tier added successfully.");
      await loadEvents();
    } catch (error) {
      showMessage(error.message || "Could not add ticket tier.", true);
      submitButton.disabled = false;
    }
  });

  return form;
}

// Build one event card.
function renderEvent(event) {
  const card = makeElement("article", undefined, "organizer-event-card");

  card.append(
    makeElement("h3", event.title),
    makeElement("p", `Location: ${event.venue}, ${event.city}`),
    makeElement("p", `Date: ${formatDate(event.date)}`),
    makeElement("p", `Status: ${event.status}`)
  );

  // Display the event's existing ticket tiers.
  const tiersHeading = makeElement("h4", "Ticket tiers");
  card.append(tiersHeading);

  if (!event.tiers || event.tiers.length === 0) {
    card.append(
      makeElement("p", "No ticket tiers yet. Add at least one before publishing.")
    );
  } else {
    const tiersList = makeElement("ul");

    for (const tier of event.tiers) {
      const tierItem = makeElement(
        "li",
        `${tier.name} — ${formatPrice(tier.priceCents)} | ` +
        `${tier.sold}/${tier.capacity} sold`
      );

      tiersList.append(tierItem);
    }

    card.append(tiersList);
  }

  // Draft events can receive additional ticket tiers.
  if (event.status === "draft") {
    card.append(createTierForm(event.id));

    const publishButton = makeElement(
      "button",
      "Publish event",
      "primary-button"
    );

    publishButton.type = "button";

    // An event must have at least one ticket tier before publishing.
    publishButton.disabled = !event.tiers || event.tiers.length === 0;

    publishButton.addEventListener("click", async () => {
      publishButton.disabled = true;

      try {
        await publishEvent(event.id);
        showMessage("Event published successfully.");
        await loadEvents();
      } catch (error) {
        showMessage(error.message || "Could not publish event.", true);
        publishButton.disabled = false;
      }
    });

    card.append(publishButton);
  }

  if (event.status === "published") {
    const unpublishButton = makeElement(
      "button",
      "Unpublish event",
      "secondary-button"
    );

    unpublishButton.type = "button";

    unpublishButton.addEventListener("click", async () => {
      unpublishButton.disabled = true;

      try {
        await unpublishEvent(event.id);

        showMessage(
          "Event unpublished. It is now a draft and no longer appears in public discovery."
        );

        await loadEvents();
      } catch (error) {
        showMessage(error.message || "Could not unpublish event.", true);
        unpublishButton.disabled = false;
      }
    });

    card.append(unpublishButton);
  }

  return card;
}


// Retrieve and display only this organizer's events.
async function loadEvents() {
  eventsContainer.replaceChildren(
    makeElement("p", "Loading your events...")
  );

  try {
    const response = await listMyEvents();
    const events = response.data;

    eventsContainer.replaceChildren();

    if (!Array.isArray(events) || events.length === 0) {
      eventsContainer.append(
        makeElement("p", "You have not created any events yet.")
      );
      return;
    }

    for (const event of events) {
      eventsContainer.append(renderEvent(event));
    }
  } catch (error) {
    eventsContainer.replaceChildren(
      makeElement("p", error.message || "Could not load your events.")
    );
  }
}

// Create a new event.
createEventForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = createEventForm.querySelector(
    'button[type="submit"]'
  );

  const formData = new FormData(createEventForm);

  const details = {
    title: formData.get("title").trim(),
    city: formData.get("city").trim(),
    venue: formData.get("venue").trim(),
    date: formData.get("date"),
  };

  submitButton.disabled = true;

  try {
    await createEvent(details);

    createEventForm.reset();
    showMessage("Event created successfully. Add ticket tiers before publishing.");
    await loadEvents();
  } catch (error) {
    showMessage(error.message || "Could not create event.", true);
  } finally {
    submitButton.disabled = false;
  }
});

// Sign out.
logoutButton.addEventListener("click", () => {
  clearSession();
  window.location.href = "./index.html";
});

// Load the organizer's events when the page opens.
if (user?.role === "organizer") {
  loadEvents();
}
