const TOKEN_KEY = "venuelink-token";
const USER_KEY = "venuelink-user";

// Save the authenticated user's session for this browser tab.
export function setSession({ token, user }) {
  if (!token || !user) {
    throw new Error("A valid token and user are required.");
  }

  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

// Retrieve the saved authentication token.
export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

// Retrieve the saved user information.
export function getUser() {
  try {
    const savedUser = sessionStorage.getItem(USER_KEY);
    return savedUser ? JSON.parse(savedUser) : null;
  } catch {
    clearSession();
    return null;
  }
}

// Check whether a token exists.
export function isAuthenticated() {
  return Boolean(getToken());
}

// Clear the current browser-tab session.
export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}