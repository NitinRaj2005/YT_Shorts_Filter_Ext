const enableToggle = document.getElementById("enableToggle");
const statusText = document.getElementById("statusText");
const helpText = document.getElementById("helpText");

async function loadSettings() {
  const { isEnabled = false } = await chrome.storage.local.get({
    isEnabled: false
  });

  renderState(isEnabled);
}

function renderState(isEnabled) {
  enableToggle.checked = isEnabled;
  statusText.textContent = isEnabled ? "ON" : "OFF";
  statusText.classList.toggle("enabled", isEnabled);

  helpText.textContent = isEnabled
    ? "Controller is enabled. Playlist filtering will be added in the next stages."
    : "Controller is disabled. YouTube will work normally.";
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

loadSettings().catch((error) => {
  console.error("Could not load extension settings:", error);
  statusText.textContent = "ERROR";
  helpText.textContent = "Could not load settings. Reload the extension.";
});