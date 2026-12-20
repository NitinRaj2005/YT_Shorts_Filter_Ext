let isControllerEnabled = false;

async function readControllerState() {
  const { isEnabled = false } = await chrome.storage.local.get({
    isEnabled: false
  });

  isControllerEnabled = isEnabled;
  console.log(
    "[Shorts Controller] State:",
    isControllerEnabled ? "ON" : "OFF"
  );
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes.isEnabled) return;

  isControllerEnabled = changes.isEnabled.newValue === true;
  console.log(
    "[Shorts Controller] State changed:",
    isControllerEnabled ? "ON" : "OFF"
  );
});

readControllerState().catch((error) => {
  console.error("[Shorts Controller] Could not read settings:", error);
});