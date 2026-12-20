# YouTube Shorts Controller

A Chrome/Edge extension that lets you control the YouTube Shorts feed using videos from a playlist you choose.

## Current status

**Stage 1 — Extension foundation**

- Manifest V3 configuration
- Popup UI with an ON/OFF switch
- Persistent setting using `chrome.storage.local`
- Background service worker
- YouTube content-script foundation

> The switch currently saves the setting only. Playlist authentication and Shorts filtering are not implemented yet.

## Run locally

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose this project folder.
6. Open the extension popup and test the ON/OFF switch.

## Planned stages

1. Extension foundation
2. Google OAuth and private YouTube playlist access
3. Playlist video ID synchronization
4. YouTube Shorts detection and allow-list filtering
5. Navigation handling, testing, and polish

## Privacy

The extension will use Google authorization to access the playlist selected by the user. OAuth credentials and tokens must not be committed to this repository.