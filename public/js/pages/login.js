
import { login, signup } from "../api.js";
import { setSession } from "../session.js";

const loginForm = document.querySelector("#login-form");
const signupForm = document.querySelector("#signup-form");
const loginButton = document.querySelector("#show-login");
const signupButton = document.querySelector("#show-signup");
const message = document.querySelector("#auth-message");

// Display messages safely without inserting HTML.
function showMessage(text, isError = false) {
  message.textContent = text;
  message.className = isError ? "error-message" : "empty-state";
}

// Switch between login and signup forms.
loginButton.addEventListener("click", () => {
  loginForm.hidden = false;
  signupForm.hidden = true;
  showMessage("");
});

signupButton.addEventListener("click", () => {
  signupForm.hidden = false;
  loginForm.hidden = true;
  showMessage("");
});

// Decide where the authenticated user should go.
// Send each authenticated role to its correct dashboard.
function redirectUser(user) {
  const returnTo = new URLSearchParams(window.location.search)
    .get("returnTo");

  if (user.role === "staff") {
    window.location.assign("./checkin.html");
    return;
  }

  if (user.role === "attendee") {
    if (returnTo?.startsWith("/event.html")) {
      window.location.assign(returnTo);
      return;
    }

    window.location.assign("./tickets.html");
    return;
  }

  if (user.role === "organizer") {
    window.location.assign("./organizer.html");
    return;
  }

  window.location.assign("./index.html");
}

// Handle login.
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(loginForm);

  try {
    const result = await login({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    setSession(result.data);
    redirectUser(result.data.user);
  } catch (error) {
    showMessage(error.message, true);
  }
});

// Handle account registration.
signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(signupForm);

  try {
    const result = await signup({
      email: formData.get("email"),
      password: formData.get("password"),
      role: formData.get("role"),
    });

    setSession(result.data);
    redirectUser(result.data.user);
  } catch (error) {
    showMessage(error.message, true);
  }
});
