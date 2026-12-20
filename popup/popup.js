const enableToggle = document.getElementById("enableToggle");
const statusText = document.getElementById("statusText");
const helpText = document.getElementById("helpText");
const googleButton = document.getElementById("googleButton");
const accountStatus = document.getElementById("accountStatus");
const authMessage = document.getElementById("authMessage");
const playlistSection = document.getElementById("playlistSection");
const playlistSelect = document.getElementById("playlistSelect");
const refreshPlaylistsButton = document.getElementById("refreshPlaylists");
const savePlaylistButton = document.getElementById("savePlaylist");
const playlistMessage = document.getElementById("playlistMessage");

let playlists = [];

async function loadSettings() {
  const settings = await chrome.storage.local.get({
    isEnabled: false,
    isGoogleConnected: false,
    selectedPlaylistId: "",
    selectedPlaylistTitle: ""
  });

  renderState(settings.isEnabled);
  renderGoogleState(settings.isGoogleConnected);
  if (settings.isGoogleConnected) {
    playlistSection.hidden = false;
    await loadPlaylists(settings.selectedPlaylistId);
  }
}

function renderState(isEnabled) {
  enableToggle.checked = isEnabled;
  statusText.textContent = isEnabled ? "ON" : "OFF";
  statusText.classList.toggle("enabled", isEnabled);
  helpText.textContent = isEnabled
    ? "Only videos classified as Shorts from your saved playlist will play."
    : "Controller is disabled. YouTube will work normally.";
}

function renderGoogleState(isConnected) {
  accountStatus.textContent = isConnected ? "Connected" : "Not connected";
  accountStatus.classList.toggle("connected", isConnected);
  googleButton.textContent = isConnected ? "Disconnect" : "Connect Google";
  authMessage.textContent = isConnected
    ? "Google account connected. Choose your Shorts playlist below."
    : "Connect the Google account that owns your YouTube playlist.";
  playlistSection.hidden = !isConnected;
}

function setPlaylistMessage(message, type = "") {
  playlistMessage.textContent = message;
  playlistMessage.className = "playlist-message";
  if (type) playlistMessage.classList.add(type);
}

async function getGoogleToken(interactive = false) {
  const result = await chrome.identity.getAuthToken({ interactive });
  if (!result || !result.token) {
    throw new Error("Google sign-in is required. Please connect your account again.");
  }
  return result.token;
}

async function youtubeGet(endpoint, params, token) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, value);
    }
  });

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      await chrome.identity.removeCachedAuthToken({ token }).catch(() => {});
    }
    throw new Error(data.error?.message || `YouTube API request failed (${response.status}).`);
  }
  return data;
}

function durationToSeconds(duration) {
  const match = duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return Number.POSITIVE_INFINITY;

  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

async function getPlaylistShortIds(videoIds, token) {
  const shortIds = [];

  // YouTube Data API accepts up to 50 video IDs per videos.list request.
  for (let start = 0; start < videoIds.length; start += 50) {
    const batch = videoIds.slice(start, start + 50);
    const data = await youtubeGet("videos", {
      part: "contentDetails",
      id: batch.join(",")
    }, token);

    for (const video of data.items || []) {
      const duration = durationToSeconds(video.contentDetails?.duration);
      // YouTube Shorts can be up to 3 minutes. Duration is a practical filter,
      // but the public Data API does not expose a definitive Shorts flag.
      if (duration > 0 && duration <= 180) {
        shortIds.push(video.id);
      }
    }
  }

  return shortIds;
}

async function connectGoogleAccount() {
  const token = await getGoogleToken(true);
  const data = await youtubeGet("channels", { part: "id", mine: "true" }, token);

  if (!Array.isArray(data.items)) {
    throw new Error("No YouTube channel was found for this Google account.");
  }

  await chrome.storage.local.set({ isGoogleConnected: true });
  renderGoogleState(true);
  authMessage.textContent = "Google account connected. Loading your playlists…";
  await loadPlaylists();
}

async function disconnectGoogleAccount() {
  const token = await getGoogleToken(false).catch(() => null);
  if (token) {
    await chrome.identity.removeCachedAuthToken({ token }).catch(() => {});
  }

  await chrome.storage.local.set({
    isGoogleConnected: false,
    selectedPlaylistId: "",
    selectedPlaylistTitle: "",
    selectedVideoIds: [],
    selectedPlaylistVideoIds: []
  });
  playlists = [];
  renderGoogleState(false);
  setPlaylistMessage("");
  authMessage.textContent = "Google account disconnected.";
}

async function loadPlaylists(preferredPlaylistId = "") {
  playlistSection.hidden = false;
  playlistSelect.innerHTML = '<option value="">Loading playlists…</option>';
  playlistSelect.disabled = true;
  savePlaylistButton.disabled = true;
  refreshPlaylistsButton.disabled = true;
  setPlaylistMessage("Fetching your YouTube playlists…");

  try {
    const token = await getGoogleToken(false);
    const allPlaylists = [];
    let pageToken = "";

    do {
      const data = await youtubeGet("playlists", {
        part: "snippet,contentDetails",
        mine: "true",
        maxResults: 50,
        pageToken
      }, token);

      allPlaylists.push(...(data.items || []));
      pageToken = data.nextPageToken || "";
    } while (pageToken);

    playlists = allPlaylists;
    playlistSelect.innerHTML = "";

    if (playlists.length === 0) {
      playlistSelect.innerHTML = '<option value="">No playlists found</option>';
      setPlaylistMessage("No playlists were found on this YouTube account.");
      return;
    }

    playlists.forEach((playlist) => {
      const option = document.createElement("option");
      option.value = playlist.id;
      option.textContent = `${playlist.snippet.title} (${playlist.contentDetails?.itemCount ?? 0} videos)`;
      playlistSelect.appendChild(option);
    });

    const stored = await chrome.storage.local.get("selectedPlaylistId");
    const selectedId = preferredPlaylistId || stored.selectedPlaylistId || "";
    if (playlists.some((playlist) => playlist.id === selectedId)) {
      playlistSelect.value = selectedId;
    }

    const selected = playlists.find((playlist) => playlist.id === playlistSelect.value);
    if (selected) {
      savePlaylistButton.disabled = false;
      setPlaylistMessage(
        selected.id === selectedId ? "Your previously saved playlist is selected." : "Select a playlist and save it."
      );
    } else {
      setPlaylistMessage("Select a playlist and click Save playlist.");
    }
  } catch (error) {
    console.error("Could not load YouTube playlists:", error);
    setPlaylistMessage(error.message || "Could not load playlists. Try reconnecting Google.", "error");
  } finally {
    playlistSelect.disabled = false;
    refreshPlaylistsButton.disabled = false;
  }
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

playlistSelect.addEventListener("change", () => {
  savePlaylistButton.disabled = !playlistSelect.value;
  setPlaylistMessage("Click Save playlist to find Shorts in this playlist.");
});

savePlaylistButton.addEventListener("click", async () => {
  const selected = playlists.find((playlist) => playlist.id === playlistSelect.value);
  if (!selected) return;

  savePlaylistButton.disabled = true;
  setPlaylistMessage("Loading playlist videos and checking their duration…");
  try {
    const token = await getGoogleToken(false);
    const allVideoIds = [];
    let pageToken = "";

    do {
      const data = await youtubeGet("playlistItems", {
        part: "contentDetails",
        playlistId: selected.id,
        maxResults: 50,
        pageToken
      }, token);

      for (const item of data.items || []) {
        const videoId = item.contentDetails?.videoId;
        if (videoId) allVideoIds.push(videoId);
      }
      pageToken = data.nextPageToken || "";
    } while (pageToken);

    const shortVideoIds = await getPlaylistShortIds(allVideoIds, token);

    await chrome.storage.local.set({
      selectedPlaylistId: selected.id,
      selectedPlaylistTitle: selected.snippet.title,
      selectedPlaylistVideoIds: allVideoIds,
      selectedVideoIds: shortVideoIds
    });

    const excludedCount = allVideoIds.length - shortVideoIds.length;
    setPlaylistMessage(
      `Saved: ${selected.snippet.title} · ${shortVideoIds.length} videos (up to 3 min) kept; ${excludedCount} longer/unavailable videos excluded.`,
      "success"
    );
  } catch (error) {
    console.error("Could not save playlist:", error);
    setPlaylistMessage(error.message || "Could not save this playlist. Please try again.", "error");
  } finally {
    savePlaylistButton.disabled = !playlistSelect.value;
  }
});

refreshPlaylistsButton.addEventListener("click", async () => {
  const { selectedPlaylistId = "" } =
    await chrome.storage.local.get({ selectedPlaylistId: "" });
  await loadPlaylists(selectedPlaylistId);
});

loadSettings().catch((error) => {
  console.error("Could not load settings:", error);
  statusText.textContent = "ERROR";
  helpText.textContent = "Could not load settings. Reload the extension.";
});
