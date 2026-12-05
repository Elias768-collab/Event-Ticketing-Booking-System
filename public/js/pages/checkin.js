import { checkInTicket } from "../api.js";
import { getUser, clearSession } from "../session.js";

const user = getUser();

const message = document.querySelector("#checkin-message");
const video = document.querySelector("#scanner-video");
const canvas = document.querySelector("#scanner-canvas");
const context = canvas.getContext("2d");
const startButton = document.querySelector("#start-camera");
const stopButton = document.querySelector("#stop-camera");
const manualForm = document.querySelector("#manual-form");
const tokenInput = document.querySelector("#ticket-token");
const logoutButton = document.querySelector("#logout-button");

let stream = null;
let scanning = false;
let processing = false;

function stopCamera() {
  scanning = false;

  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = null;
  }

  video.srcObject = null;
  video.style.display = "none";
}

async function processToken(token) {
  if (!token || processing) return;

  processing = true;
  stopCamera();
  message.textContent = "Verifying ticket...";

  try {
    const response = await checkInTicket(token);

    message.textContent =
      `SUCCESS: ${response.message} Booking reference: ${response.data.reference}`;

    tokenInput.value = "";
  } catch (error) {
    message.textContent =
      `CHECK-IN FAILED: ${error.message}`;
  } finally {
    processing = false;
  }
}

async function startCamera() {
  if (!window.jsQR) {
    message.textContent = "QR scanner library could not be loaded.";
    return;
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });

    video.srcObject = stream;
    video.style.display = "block";
    await video.play();

    scanning = true;
    message.textContent = "Camera active. Point it at a ticket QR code.";

    requestAnimationFrame(scanFrame);
  } catch (error) {
    message.textContent =
      `Camera unavailable: ${error.message}. Use manual token entry instead.`;
    stopCamera();
  }
}

function scanFrame() {
  if (!scanning || processing) return;

  if (video.readyState === video.HAVE_ENOUGH_DATA) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const result = window.jsQR(
      imageData.data,
      imageData.width,
      imageData.height,
      { inversionAttempts: "attemptBoth" }
    );

    if (result?.data) {
      processToken(result.data);
      return;
    }
  }

  requestAnimationFrame(scanFrame);
}

if (!user) {
  window.location.assign("./login.html");
} else if (user.role !== "staff") {
  message.textContent = "Access denied. Staff accounts only.";
  startButton.disabled = true;
  manualForm.hidden = true;
} else {
  startButton.addEventListener("click", startCamera);

  stopButton.addEventListener("click", () => {
    stopCamera();
    message.textContent = "Camera stopped.";
  });

  manualForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await processToken(tokenInput.value.trim());
  });
}

logoutButton.addEventListener("click", () => {
  stopCamera();
  clearSession();
  window.location.assign("./login.html");
});
