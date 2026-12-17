# Gemini Search Engine

A small Chrome/Chromium extension that lets you search [Google Gemini](https://gemini.google.com/) straight from your browser's address bar using custom search engine shortcuts, with support for Temporary Chat.

Type `gem <your question>` in the address bar and it opens Gemini, drops your prompt in, and sends it. Use `ge <your question>` to do the same thing in a Temporary Chat.

## Install

1. Clone this repo or click **Code → Download ZIP** and extract it somewhere you won't delete it.
2. Open `chrome://extensions/` (or `brave://extensions/`, `edge://extensions/`, etc.).
3. Turn on **Developer mode** in the top right.
4. Click **Load unpacked** and pick the folder containing `manifest.json`.

## Set up the address bar shortcuts

1. Open your browser's search engine settings:
   - Chrome: `chrome://settings/searchEngines`
   - Edge: `edge://settings/searchEngines`
   - Brave: `brave://settings/searchEngines`
2. Under **Site search**, click **Add** and create whichever shortcuts you want:

| Name | Shortcut | URL |
|---|---|---|
| Gemini | `gem` | `https://gemini.google.com/app?q=%s` |
| Gemini Temp | `ge` | `https://gemini.google.com/app?q=%s&temp=1` |

You can pick any shortcut letters you like. If you stick with `gem` and `ge`, typing just the shortcut with no query also works as a quick launcher (see below).

## Usage

- **Normal search:** Type `gem`, press `Space` or `Tab`, type your prompt, and hit `Enter`.
- **Temporary Chat search:** Type `ge`, press `Space` or `Tab`, type your prompt, and hit `Enter`. It turns on Temporary Chat before submitting. If Temporary Chat doesn't activate for any reason, it won't submit your prompt to your normal chat history.
- **Open a blank prompt (`gem` or `ge` with no query):** If you open `https://gemini.google.com/app?q=gem`, `?q=`, `?q=ge&temp=1`, or `?q=&temp=1`, it focuses the input box and clears any leftover unsent draft without submitting. If you start typing or pasting right away, auto-clear stops so it won't erase what you typed.
- **Normal Gemini visits:** Going to `https://gemini.google.com/app` without URL parameters does nothing, so your normal drafts stay untouched.

## URL parameters

If you want to use this with bookmarks, launchers, or scripts:

- `?q=...` or `?prompt=...` — Text to enter and submit. Leave it empty (or pass `gem` / `ge`) to just open, clear, and focus the box.
- `&temp=1` — Turns on Temporary Chat mode (any value other than `0` or `false` enables it).

## Notes & Troubleshooting

- **Permissions:** The extension only runs on `https://gemini.google.com/*` and doesn't ask for any extra browser permissions or send data anywhere else.
- **Not working after a Gemini update?** Gemini's web UI changes occasionally. Pull the latest version of this repo and click the reload button on the extension card in `chrome://extensions/`.
- **Make sure you're signed in** to `gemini.google.com` in the browser profile where you installed the extension.
