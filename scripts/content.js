let isControllerEnabled = false;
let allowedVideoIds = new Set();
let lastHandledVideoId = "";
let skipAttempts = 0;
let skipInProgress = false;
let lastSkipTime = 0;

async function readControllerState() {
  const settings = await chrome.storage.local.get({
    isEnabled: false,
    selectedVideoIds: []
  });

  isControllerEnabled = settings.isEnabled === true;
  allowedVideoIds = new Set(
    Array.isArray(settings.selectedVideoIds) ? settings.selectedVideoIds : []
  );

  console.log("[Shorts Controller] State:", isControllerEnabled ? "ON" : "OFF");
  checkCurrentShort();
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes.isEnabled) {
    isControllerEnabled = changes.isEnabled.newValue === true;
    console.log("[Shorts Controller] State changed:", isControllerEnabled ? "ON" : "OFF");
  }

  if (changes.selectedVideoIds) {
    const ids = changes.selectedVideoIds.newValue;
    allowedVideoIds = new Set(Array.isArray(ids) ? ids : []);
    console.log("[Shorts Controller] Allowed videos updated:", allowedVideoIds.size);
  }

  checkCurrentShort();
});

function getCurrentShortId() {
  const match = window.location.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : "";
}

function findNextButton() {
  return document.querySelector(
    "ytd-shorts #navigation-button-down button, " +
    "ytd-reel-video-renderer[is-active] #navigation-button-down button, " +
    "#navigation-button-down button"
  );
}

function skipCurrentShort(videoId) {
  if (skipInProgress || skipAttempts >= 4) return;

  const now = Date.now();
  if (now - lastSkipTime < 900) return;

  const nextButton = findNextButton();
  if (!nextButton) return;

  skipInProgress = true;
  skipAttempts += 1;
  lastSkipTime = now;

  console.log(
    `[Shorts Controller] Skipping video ${videoId} (attempt ${skipAttempts})`
  );
  nextButton.click();

  window.setTimeout(() => {
    skipInProgress = false;
    const currentId = getCurrentShortId();

    if (currentId && currentId !== videoId) {
      lastHandledVideoId = "";
      skipAttempts = 0;
      checkCurrentShort();
    } else if (currentId === videoId && skipAttempts < 4) {
      // YouTube may still be updating its Shorts player. The next poll retries.
      lastSkipTime = 0;
    } else if (skipAttempts >= 4) {
      console.warn("[Shorts Controller] Could not move past this video. You can scroll manually.");
    }
  }, 1100);
}

function checkCurrentShort() {
  const videoId = getCurrentShortId();

  if (!videoId) {
    lastHandledVideoId = "";
    skipAttempts = 0;
    return;
  }

  if (videoId !== lastHandledVideoId) {
    lastHandledVideoId = videoId;
    skipAttempts = 0;
  }

  if (!isControllerEnabled || allowedVideoIds.size === 0) return;
  if (allowedVideoIds.has(videoId)) return;

  skipCurrentShort(videoId);
}

// YouTube is a single-page app, so the URL can change without a page reload.
window.setInterval(checkCurrentShort, 700);

const shortsObserver = new MutationObserver(() => {
  checkCurrentShort();
});

shortsObserver.observe(document.documentElement, {
  childList: true,
  subtree: true
});

readControllerState().catch((error) => {
  console.error("[Shorts Controller] Could not read settings:", error);
});
