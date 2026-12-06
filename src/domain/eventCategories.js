
import { DomainError } from "./errors.js";

// Only these categories are accepted when creating an event.
export const EVENT_CATEGORIES = [
  "Technology",
  "Education",
  "Music",
  "Business",
  "Sports",
  "Entertainment",
  "Health",
  "Other",
];

// Validate the submitted category and provide a safe default.
export function validateEventCategory(category = "Other") {
  if (
    typeof category !== "string" ||
    !EVENT_CATEGORIES.includes(category)
  ) {
    throw new DomainError(
      "VALIDATION",
      `Category must be one of: ${EVENT_CATEGORIES.join(", ")}.`
    );
  }

  return category;
}
