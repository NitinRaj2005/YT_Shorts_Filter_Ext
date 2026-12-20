chrome.runtime.onInstalled.addListener(async () => {
  const settings = await chrome.storage.local.get("isEnabled");

  // Set the default only on first install. Do not reset the user's choice
  // when the extension is updated.
  if (typeof settings.isEnabled !== "boolean") {
    await chrome.storage.local.set({ isEnabled: false });
  }

  console.log("YouTube Shorts Controller installed.");
});