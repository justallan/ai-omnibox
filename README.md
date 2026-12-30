# AI Omnibox

A lightweight, zero-dependency browser extension for Chrome/Chromium and Firefox that lets you prompt AI chat apps straight from your address bar using custom search shortcuts, with support for Temporary Chat.

Type `ge <your question>` in the address bar and it opens [Google Gemini](https://gemini.google.com/), drops your prompt in, and sends it. Use `gt <your question>` to do the same thing in a Temporary Chat.

<!-- Demo GIF: record a short clip, save it as assets/demo.gif (exclude assets/ when zipping for store uploads), or drag-and-drop an MP4/GIF directly into GitHub's README editor, then uncomment:
![AI Omnibox demo](assets/demo.gif)
-->

## Install

### Chrome / Edge / Brave (Chromium)

1. Clone this repo or click **Code → Download ZIP** and extract it somewhere you won't delete it.
2. Open `chrome://extensions/` (or `brave://extensions/`, `edge://extensions/`, etc.).
3. Turn on **Developer mode** in the top right.
4. Click **Load unpacked** and pick the folder containing `manifest.json`.

### Firefox

1. Clone or download this repo.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select the **`manifest.json`** file inside the folder (not the folder itself).

> Once installed, click the **AI Omnibox** icon in your browser toolbar anytime to view and one-click copy the shortcut URLs below.

## Set up the address bar shortcuts

Browser APIs don't let extensions silently add custom Site Search shortcuts on their own, so you add them once in your browser settings:

### Chrome / Edge / Brave

1. Open your browser's search engine settings:
   - Chrome: `chrome://settings/searchEngines`
   - Edge: `edge://settings/searchEngines`
   - Brave: `brave://settings/searchEngines`
2. Under **Site search**, click **Add** and create whichever shortcuts you want:

### Firefox

Open **Settings → Search → Search Shortcuts** and add a custom search engine (or save the URL as a Bookmark and set its **Keyword** field to the shortcut).

### Gemini shortcut URLs

| Name | Shortcut | URL |
|---|---|---|
| Gemini | `ge` | `https://gemini.google.com/app?q=%s&aio=1` |
| Gemini Temp | `gt` | `https://gemini.google.com/app?q=%s&temp=1&aio=1` |

You can pick any shortcut letters you like. If you stick with `ge` and `gt`, typing just the shortcut with no query also works as a quick launcher (see below); custom shortcut names won't trigger bare-launch clearing unless the URL uses an empty `?q=&aio=1`.

## Usage

- **Normal search:** Type `ge`, press `Space` or `Tab`, type your prompt, and hit `Enter`.
- **Temporary Chat search:** Type `gt`, press `Space` or `Tab`, type your prompt, and hit `Enter`. It turns on Temporary Chat before submitting. If Temporary Chat doesn't activate for any reason, it won't submit your prompt to your normal chat history.
- **Open a blank prompt (`ge` or `gt` with no query):** If you open `https://gemini.google.com/app?q=ge&aio=1`, `?q=&aio=1`, `?q=gt&temp=1&aio=1`, or `?q=&temp=1&aio=1`, it focuses the input box and clears any leftover unsent draft without submitting. If you start typing or pasting right away, auto-clear stops so it won't erase what you typed.
- **Normal Gemini visits:** Going to `https://gemini.google.com/app` without `&aio=1` does nothing, so your normal drafts stay untouched.

## URL parameters

If you want to use this with bookmarks, launchers, or scripts:

- `&aio=1` — **Required** trigger flag that tells AI Omnibox to act on the page load. Requiring this flag prevents external or third-party links that happen to contain `?q=` or `?prompt=` from accidentally auto-submitting inside your logged-in session.
- `?q=...` or `?prompt=...` — Text to enter and submit. Leave it empty (or pass `ge` / `gt`) to just open, clear, and focus the box.
- `&temp=1` — Turns on Temporary Chat mode (any value other than `0` or `false` enables it).

## Roadmap & Planned Providers

Gemini is supported today. Planned additions:

- **More AI providers** with a consistent shortcut convention:

| Provider | Normal | Temporary Chat | Status |
|---|---|---|---|
| Gemini | `ge` | `gt` | Supported |
| Claude | `cl` | `ct` | Planned |
| ChatGPT | `cg` | `cgt` | Planned |

- **Per-provider script layout:** When adding ChatGPT, Claude, and other providers, content scripts will be split into separate per-provider files so each site only loads its own script and DOM selector updates stay isolated.
- **Automated daily smoke tests:** A scheduled test runner that verifies each supported provider daily and sends a notification if a site's UI update breaks selectors.

## Notes & Troubleshooting

- **Privacy & auditability:** The extension has zero dependencies, makes zero network calls, asks for no extra browser permissions, and only runs on `https://gemini.google.com/*`. The entire page script ([content.js](content.js)) is a single readable ~440-line vanilla JS file.
- **Not working after a Gemini update?** Gemini's web UI changes occasionally. Pull the latest version of this repo and click reload on the extension card, or open an issue describing what stopped working.
- **Make sure you're signed in** to `gemini.google.com` in the browser profile where you installed the extension.

## License

[MIT](LICENSE)
