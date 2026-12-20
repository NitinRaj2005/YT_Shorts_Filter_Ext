const enableToggle = document.getElementById("enableToggle");
const statusText = document.getElementById("statusText");
const helpText = document.getElementById("helpText");
const googleButton = document.getElementById("googleButton");
const accountStatus = document.getElementById("accountStatus");
const authMessage = document.getElementById("authMessage");

async function loadSettings() {
  const { isEnabled = false, isGoogleConnected = false } =
    await chrome.storage.local.get({
      isEnabled: false,
      isGoogleConnected: false
    });

  renderState(isEnabled);
  renderGoogleState(isGoogleConnected);
}

function renderState(isEnabled) {
  enableToggle.checked = isEnabled;
  statusText.textContent = isEnabled ? "ON" : "OFF";
  statusText.classList.toggle("enabled", isEnabled);

  helpText.textContent = isEnabled
    ? "Controller is enabled. Playlist filtering will be added in the next stages."
    : "Controller is disabled. YouTube will work normally.";
}

function renderGoogleState(isConnected) {
  accountStatus.textContent = isConnected ? "Connected" : "Not connected";
  accountStatus.classList.toggle("connected", isConnected);
  googleButton.textContent = isConnected ? "Disconnect" : "Connect Google";
  authMessage.textContent = isConnected
    ? "Google account connected. Playlist selection is the next step."
    : "Connect the Google account that owns your YouTube playlist.";
}

enableToggle.addEventListener("change", async () => {
  const isEnabled = enableToggle.checked;

  try {
    await chrome.storage.local.set({ isEnabled });
    renderState(isEnabled);
  } catch (error) {
    console.error("Could not save extension setting:", error);
    await loadSettings();
    helpText.textContent = "Unable to save the setting. Please try again.";
  }
});

async function connectGoogleAccount() {
  const token = await chrome.identity.getAuthToken({ interactive: true });

  if (!token || !token.token) {
    throw new Error("Google did not return an access token.");
  }

  const response = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
    { headers: { Authorization: `Bearer ${token.token}` } }
  );

  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.error?.message || "Could not verify YouTube access.");
  }

  const data = await response.json();
  if (!Array.isArray(data.items)) {
    throw new Error("No YouTube channel was found for this Google account.");
  }

  await chrome.storage.local.set({ isGoogleConnected: true });
  renderGoogleState(true);
  authMessage.textContent = "Google account verified. You can now access your YouTube playlists.";
}

async function disconnectGoogleAccount() {
  const token = await chrome.identity.getAuthToken({ interactive: false })
    .catch(() => null);

  if (token?.token) {
    await chrome.identity.removeCachedAuthToken({ token: token.token });
  }

  await chrome.storage.local.set({ isGoogleConnected: false });
  renderGoogleState(false);
}

googleButton.addEventListener("click", async () => {
  googleButton.disabled = true;
  authMessage.textContent = "Please wait…";

  try {
    const { isGoogleConnected = false } =
      await chrome.storage.local.get({ isGoogleConnected: false });

    if (isGoogleConnected) {
      await disconnectGoogleAccount();
    } else {
      await connectGoogleAccount();
    }
  } catch (error) {
    console.error("Google authentication failed:", error);
    authMessage.textContent = error.message || "Google sign-in failed. Please try again.";
  } finally {
    googleButton.disabled = false;
  }
});

loadSettings().catch((error) => {
  console.error("Could not load settings:", error);
  statusText.textContent = "ERROR";
  helpText.textContent = "Could not load settings. Reload the extension.";
});