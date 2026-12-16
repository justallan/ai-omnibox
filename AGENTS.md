# AGENTS.md — Gemini Search Engine Extension

Context and engineering notes for AI coding agents working on this repository.

## Project Purpose

A lightweight, zero-dependency Manifest V3 browser extension that lets the user use Google Gemini as a browser custom search engine via address-bar nicknames (no background worker, no `omnibox` API, no build step).

### User's Four Launch Flows
Configured in browser custom search engines:
- **Normal search (`gem <query>`)** → `https://gemini.google.com/app?q=%s` (or `?prompt=%s`): opens Gemini, replaces any leftover draft in the prompt box with `<query>`, and auto-submits.
- **Temporary chat search (`ge <query>`)** → `https://gemini.google.com/app?q=%s&temp=1`: activates Gemini's Temporary Chat mode first, replaces any leftover draft with `<query>`, and auto-submits.
- **Bare normal launch (`gem`)** → `https://gemini.google.com/app?q=gem` (or `?q=`): opens Gemini, clears any leftover/restored draft text without submitting, and focuses the prompt box.
- **Bare temporary launch (`ge`)** → `https://gemini.google.com/app?q=ge&temp=1` (or `?q=&temp=1`): clears any leftover/restored draft text immediately as soon as the prompt box mounts (in parallel with activating Temporary Chat, since the prompt box is shared and nothing is submitted), re-focuses after Temporary Chat settles, and never submits.
- **Normal Gemini visits** (no `q`, `prompt`, or `temp` URL params): extension exits immediately and must **not** clear drafts or interfere with the page.

## Repository Layout

- `manifest.json` — MV3 manifest; injects `content.js` on `https://gemini.google.com/*` at `run_at: "document_start"`. No extra permissions or background scripts.
- `content.js` — Single vanilla JS IIFE handling URL param capture, temporary chat activation, prompt injection/clearing, and submission.
- `icons/` — Extension icons (`16`–`128`px).
- `README.md` — User-facing setup instructions.
- `Roadmap.md` — Planned future work (expanding to ChatGPT/Claude/others, daily automated breakage checks + notifications).

## Hard-Won Gemini DOM & Behavior Gotchas

Keep these in mind before modifying `content.js`—they have all been verified against live `gemini.google.com/app`:

1. **URL stripping on SPA transition (`run_at: "document_start"`)**
   - When temporary chat activates, Gemini rewrites `/app?q=ge&temp=1` → `/app` client-side. `content.js` must capture `window.location.search` immediately at `document_start` and wait for `DOMContentLoaded` before touching `document.body`.
2. **Gemini's prompt box uses Meta Lexical (`<span data-lexical-text="true">`)**
   - Primary selector: `[data-test-id="prompt-input"][contenteditable="true"]` (with `[contenteditable="true"][role="textbox"]`, `[contenteditable="true"]`, and `textarea` fallbacks). `findInputBox()` must filter out `hidden`, `aria-hidden="true"`, and non-visible elements (`isVisible`) so early bare `gem` launches don't latch onto hidden DOM nodes before the real prompt box mounts.
   - **Query injection**: `document.execCommand('selectAll')` + `document.execCommand('insertText', false, promptText)` + plain `new Event('input', { bubbles: true, cancelable: true })` cleanly replaces any existing draft in a single step.
   - **Do NOT dispatch `new InputEvent('input', { inputType: 'insertText', data: text })` after `execCommand('insertText')`** and **do NOT fall back to overwriting `textContent` right after `execCommand('insertText')`**: Lexical interprets that as a second insertion and duplicates the query (`queryquery`).
   - **Clearing without replacement (bare `gem` / `ge`)**: Lexical ignores `document.execCommand('delete')` and reconciles direct `textContent = ''` edits right back from its internal `EditorState`. Clearing requires `Ctrl+A` (or `Cmd+A` on macOS) + `Backspace` `keydown` events so Lexical executes its own `SELECT_ALL_COMMAND` and `KEY_BACKSPACE_COMMAND`. Always check `hasText(el)` (non-empty after stripping `\u200B`/`\uFEFF` and trimming) first—**skip clearing if the box is empty**.
   - **Async draft restoration & early-typing guard**: Gemini restores unsent drafts into the editor *after* initial mount and may replace the editor container during hydration/routing. On bare launches, `startBareClear()` observes `document.body` (filtering to active-box mutations or detachment) with a `120ms` hydration retry inside a `3500ms` window (no-op when empty), and cancels immediately—including aborting in-flight `0ms`/`25ms` fallback timers—on the first **trusted** (`e.isTrusted`) `keydown`, `paste`, `beforeinput`, or `compositionstart` event (never on our own synthetic events).
3. **Temporary Chat toggle & privacy guard**
   - Primary button: `button[data-test-id="temp-chat-button"]` (`aria-label`: `"Turn on temporary chat"` → `"Turn off temporary chat"`, lowercase `t`—always use case-insensitive matching `i`).
   - Active state indicators: `aria-pressed="true"` on `temp-chat-button`, and `[data-test-id="temporary-chat-zero-state"]` appearing in the DOM.
   - **Privacy invariant (`ge <query>`)**: If `temp-chat-button` exposes `aria-pressed="false"` and does not flip to `"true"` even after a hydration retry, **never** fall through and submit a `ge <query>` prompt into normal saved chat history.
   - **Parallel clearing (`ge` bare)**: Because bare `ge` shares the same prompt box and never submits, it starts `startBareClear()` as soon as the prompt box mounts rather than waiting for Temporary Chat to finish activating, then re-focuses and re-checks once Temporary Chat settles.
   - **Collapsed sidebar fallback**: On narrow viewports, the sidebar toggle is `[data-test-id="side-nav-menu-button"] button` (`<gem-icon-button>` wrapping `<button aria-label="Main menu">`).
4. **Dynamic Send button**
   - The Send button is not in the DOM while the prompt box is empty; it mounts dynamically after text is inserted. Submission uses `Enter` `keydown`/`keyup` with a short guarded Send-button fallback (`!disabled && aria-disabled !== 'true'`, only if text still remains).

## Coding Preferences & Constraints

- **Keep it small and readable**: Vanilla JavaScript only, no external dependencies, no build tooling, and avoid unnecessary defensive bloat.
- **Prefer durable selectors and standard DOM APIs**: Prioritize `data-test-id`, `aria-*`, and `role` attributes over generated atomic CSS classes (e.g., `x1n2onr6 ...`, which change frequently).
- **Preserve smoothness**: Query flows (`gem <query>`, `ge <query>`) should replace text directly in one step (no visible delete pause); temp chat should be clicked as soon as its button mounts rather than waiting for the rest of the page.

## Verification Checklist

1. Syntax check: `node --check content.js` and validate `manifest.json` JSON.
2. Reload unpacked extension at `chrome://extensions/`.
3. Manually test with unsent leftover draft text in Gemini's prompt box:
   - `gem what is 2 + 2` → normal mode, replaces draft with `what is 2 + 2` once, submits.
   - `ge what is 2 + 2` → activates temporary chat, replaces draft with `what is 2 + 2` once, submits (not saved to history).
   - `gem` (bare) → normal mode, clears draft cleanly, focuses box, does **not** submit; typing immediately is preserved.
   - `ge` (bare) → activates temporary chat, clears draft cleanly, focuses box, does **not** submit.
   - Direct visit to `https://gemini.google.com/app` (no query params) → leaves any existing draft untouched.
