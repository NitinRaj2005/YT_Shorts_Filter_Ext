let isControllerEnabled = false;
let playlistVideoIds = [];
let lastAllowedIndex = -1;
let isNavigatingToPlaylist = false;
let lastSeenVideoId = "";

async function readControllerState() {
  const settings = await chrome.storage.local.get({
    isEnabled: false,
    selectedVideoIds: []
  });

  isControllerEnabled = settings.isEnabled === true;
  playlistVideoIds = Array.isArray(settings.selectedVideoIds)
    ? settings.selectedVideoIds.filter((id) => typeof id === "string" && id.length > 0)
    : [];

  console.log(
    "[Shorts Controller] State:",
    isControllerEnabled ? "ON" : "OFF",
    "| Playlist videos:",
    playlistVideoIds.length
  );

  enforcePlaylistFeed();
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes.isEnabled) {
    isControllerEnabled = changes.isEnabled.newValue === true;
    console.log("[Shorts Controller] State changed:", isControllerEnabled ? "ON" : "OFF");
  }

  if (changes.selectedVideoIds) {
    const ids = changes.selectedVideoIds.newValue;
    playlistVideoIds = Array.isArray(ids)
      ? ids.filter((id) => typeof id === "string" && id.length > 0)
      : [];
    lastAllowedIndex = -1;
    console.log("[Shorts Controller] Playlist updated:", playlistVideoIds.length, "videos");
  }

  enforcePlaylistFeed();
});

function getCurrentShortId() {
  const match = window.location.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : "";
}

function goToPlaylistIndex(index, reason = "playlist navigation") {
  if (!isControllerEnabled || playlistVideoIds.length === 0 || isNavigatingToPlaylist) {
    return;
  }

  const safeIndex = ((index % playlistVideoIds.length) + playlistVideoIds.length) % playlistVideoIds.length;
  const nextVideoId = playlistVideoIds[safeIndex];
  const currentVideoId = getCurrentShortId();

  if (!nextVideoId) return;

  lastAllowedIndex = safeIndex;
  if (currentVideoId === nextVideoId) return;

  isNavigatingToPlaylist = true;
  console.log("[Shorts Controller] Opening playlist video:", nextVideoId, "|", reason);
  window.location.assign(`https://www.youtube.com/shorts/${nextVideoId}`);
}

function enforcePlaylistFeed() {
  if (!isControllerEnabled || playlistVideoIds.length === 0) {
    isNavigatingToPlaylist = false;
    lastSeenVideoId = getCurrentShortId();
    return;
  }

  const currentVideoId = getCurrentShortId();
  if (!currentVideoId) return;

  const currentIndex = playlistVideoIds.indexOf(currentVideoId);

  if (currentIndex !== -1) {
    lastAllowedIndex = currentIndex;
    lastSeenVideoId = currentVideoId;
    isNavigatingToPlaylist = false;
    return;
  }

  // If the user scrolls/swipes into a random Short, move to the next
  // playlist item instead of waiting for that item to appear in YouTube's feed.
  const nextIndex = lastAllowedIndex === -1 ? 0 : lastAllowedIndex + 1;
  lastSeenVideoId = currentVideoId;
  goToPlaylistIndex(nextIndex, "outside selected playlist");
}

function handlePlaylistNext(event) {
  if (!isControllerEnabled || playlistVideoIds.length === 0) return;

  const target = event.target instanceof Element ? event.target : null;
  const nextButton = target?.closest(
    "#navigation-button-down button, " +
    "#navigation-button-down [role='button'], " +
    "ytd-shorts-navigation-button[direction='down'] button"
  );

  if (!nextButton) return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();

  const nextIndex = lastAllowedIndex === -1 ? 0 : lastAllowedIndex + 1;
  goToPlaylistIndex(nextIndex, "Next button");
}

// Intercept YouTube's Next button so it opens the next saved playlist video.
document.addEventListener("click", handlePlaylistNext, true);

// Also monitor URL changes so swipe/scroll navigation cannot escape the playlist.
window.setInterval(() => {
  const currentVideoId = getCurrentShortId();
  if (currentVideoId !== lastSeenVideoId) {
    lastSeenVideoId = currentVideoId;
    enforcePlaylistFeed();
  }
}, 250);

readControllerState().catch((error) => {
  console.error("[Shorts Controller] Could not read settings:", error);
});
