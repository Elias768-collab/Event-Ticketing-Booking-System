
import {
  listMyEvents,
  getOrganizerSales,
  createEvent,
  updateEvent,
  addTicketTier,
  publishEvent,
  unpublishEvent,
  createStaffAccount
} from "../api.js";

import { getUser, clearSession } from "../session.js";

const message = document.querySelector("#organizer-message");
const createEventForm = document.querySelector("#create-event-form");
const eventsContainer = document.querySelector("#organizer-events");
const salesContainer = document.querySelector("#organizer-sales");
const logoutButton = document.querySelector("#logout-button");

// Staff account form elements.
const staffForm = document.querySelector("#create-staff-form");
const staffEventSelect = document.querySelector("#staff-event");
const staffMessage = document.querySelector("#staff-message");
// Store the ID of the draft currently being edited.
let editingEventId = null;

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

function formatEventTime(timeValue) {
  if (!timeValue) return "Time not specified";

  const [hour, minute] = timeValue.split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}

// Show only this organizer's events in the staff assignment dropdown.
function populateStaffEventOptions(events) {
  if (!staffEventSelect) return;

  const placeholder = makeElement("option", "Select an event");
  placeholder.value = "";

  const eventOptions = events.map((event) => {
    const option = makeElement("option", event.title);
    option.value = event.id;
    return option;
  });

  staffEventSelect.replaceChildren(placeholder, ...eventOptions);

  if (events.length === 0) {
    placeholder.textContent = "Create an event first";
  }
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
    makeElement("p", `Category: ${event.category || "Other"}`),
    makeElement("p", `Location: ${event.venue}, ${event.city}`),
    makeElement(
      "p",
      `Date: ${formatDate(event.date)} • ${formatEventTime(event.startTime)}`
    ),
    makeElement("p", `Status: ${event.status}`)
  );

  if (event.description) {
    card.append(makeElement("p", `Description: ${event.description}`));
  }

  if (event.imageUrl) {
    const image = document.createElement("img");
    image.className = "event-card-image";
    image.src = event.imageUrl;
    image.alt = event.title;
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove());
    card.append(image);
  }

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
    // Allow organizers to edit their own draft events.
    const editButton = makeElement(
      "button",
      "Edit event",
      "secondary-button"
    );

    editButton.type = "button";
    editButton.addEventListener("click", () => {
      startEditingEvent(event);
    });

    card.append(editButton);

    card.append(createTierForm(event.id));

    const publishButton = makeElement(
      "button",
      "Publish event",
      "primary-button"
    );

    publishButton.type = "button";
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

// Retrieve and display sales summaries for this organizer's events.
async function loadSales() {
  salesContainer.replaceChildren(
    makeElement("p", "Loading sales overview...")
  );

  try {
    const response = await getOrganizerSales();
    const sales = response.data;

    salesContainer.replaceChildren();

    if (!Array.isArray(sales) || sales.length === 0) {
      salesContainer.append(
        makeElement("p", "No sales information available yet.")
      );
      return;
    }

    for (const sale of sales) {
      const card = makeElement(
        "article",
        undefined,
        "organizer-event-card"
      );

      card.append(
        makeElement("h3", sale.title),
        makeElement(
          "p",
          `Tickets sold: ${sale.ticketsSold}/${sale.capacity}`
        ),
        makeElement(
          "p",
          `Revenue: ${formatPrice(sale.revenueCents)}`
        ),
        makeElement(
          "p",
          `Tier fill rate: ${sale.fillRate}%`
        ),
        makeElement(
          "p",
          `Tickets checked in: ${sale.checkedInCount}`
        )
      );

      salesContainer.append(card);
    }
  } catch (error) {
    salesContainer.replaceChildren(
      makeElement(
        "p",
        error.message || "Could not load sales information."
      )
    );
  }
}

// Retrieve and display only this organizer's events.
async function loadEvents() {
  eventsContainer.replaceChildren(
    makeElement("p", "Loading your events...")
  );

  try {
    const response = await listMyEvents();
    const events = response.data;
    populateStaffEventOptions(events);

    eventsContainer.replaceChildren();

    if (!Array.isArray(events) || events.length === 0) {
      eventsContainer.append(
        makeElement("p", "You have not created any events yet.")
      );
    } else {
      for (const event of events) {
        eventsContainer.append(renderEvent(event));
      }
    }
  } catch (error) {
    eventsContainer.replaceChildren(
      makeElement("p", error.message || "Could not load your events.")
    );
  }

  // Refresh sales whenever the organizer's events are refreshed.
  await loadSales();
}

// Load a draft event's details into the form for editing.
function startEditingEvent(event) {
  editingEventId = event.id;

  createEventForm.elements.title.value = event.title;
  createEventForm.elements.city.value = event.city;
  createEventForm.elements.venue.value = event.venue;
  createEventForm.elements.date.value = event.date;
  createEventForm.elements.description.value = event.description || "";
  createEventForm.elements.imageUrl.value = event.imageUrl || "";
  createEventForm.elements.category.value = event.category || "Other";

  // Convert the saved 24-hour time back into 12-hour form fields.
  const [hour24, minute] = (event.startTime || "18:00")
    .split(":")
    .map(Number);

  createEventForm.elements.startHour.value = String(hour24 % 12 || 12);
  createEventForm.elements.startMinute.value = String(minute);
  createEventForm.elements.startPeriod.value = hour24 >= 12 ? "PM" : "AM";

  const submitButton = createEventForm.querySelector(
    'button[type="submit"]'
  );

  submitButton.textContent = "Save changes";

  createEventForm.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });

  showMessage("Editing draft event. Make your changes and save.");
}

// Create a new event.
createEventForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = createEventForm.querySelector(
    'button[type="submit"]'
  );

  const formData = new FormData(createEventForm);

  // Convert the selected 12-hour time into HH:MM for the backend.
  const hour12 = Number(formData.get("startHour"));
  const minute = Number(formData.get("startMinute"));
  const period = formData.get("startPeriod");

  const hour24 = (hour12 % 12) + (period === "PM" ? 12 : 0);
  const startTime = `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  const details = {
    title: formData.get("title").trim(),
    city: formData.get("city").trim(),
    venue: formData.get("venue").trim(),
    date: formData.get("date"),
    startTime,
    description: formData.get("description").trim(),
    imageUrl: formData.get("imageUrl").trim(),
    category: formData.get("category"),
  };

  submitButton.disabled = true;

  try {
    if (editingEventId) {
      await updateEvent(editingEventId, details);
      showMessage("Draft event updated successfully.");
    } else {
      await createEvent(details);
      showMessage(
        "Event created successfully. Add ticket tiers before publishing."
      );
    }

    editingEventId = null;
    createEventForm.reset();
    submitButton.textContent = "Create event";

    await loadEvents();

  } catch (error) {
    showMessage(error.message || "Could not create event.", true);
  } finally {
    submitButton.disabled = false;
  }
});

// Create a staff account and assign the staff member to an event.
if (staffForm) {
  staffForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const submitButton = staffForm.querySelector(
      'button[type="submit"]'
    );

    const formData = new FormData(staffForm);

    const details = {
      name: formData.get("name").trim(),
      email: formData.get("email").trim(),
      password: formData.get("password"),
      eventId: formData.get("eventId"),
    };

    submitButton.disabled = true;
    staffMessage.textContent = "Creating staff account...";

    try {
      const response = await createStaffAccount(details);

      staffMessage.textContent =
        response.data?.message || "Staff account created successfully.";

      staffForm.reset();
    } catch (error) {
      staffMessage.textContent =
        error.message || "Could not create staff account.";
    } finally {
      submitButton.disabled = false;
    }
  });
}

// Sign out.
logoutButton.addEventListener("click", () => {
  clearSession();
  window.location.href = "./index.html";
});

// Load the organizer's events when the page opens.
if (user?.role === "organizer") {
  loadEvents();
}
