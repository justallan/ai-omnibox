# AGENTS.md — AI Omnibox Extension

Context and engineering notes for AI coding agents working on this repository.

## Project Purpose

A lightweight, zero-dependency Manifest V3 browser extension for **both Chrome/Chromium and Firefox** that lets the user prompt AI chat apps (currently Google Gemini, with Claude and ChatGPT planned) via address-bar custom search engine shortcuts (no background worker, no `omnibox` API, no build step).

### User's Four Launch Flows (Gemini)
Configured in browser custom search engines:
- **Normal search (`ge <query>`)** → `https://gemini.google.com/app?q=%s&aio=1` (or `?prompt=%s&aio=1`): opens Gemini, replaces any leftover draft in the prompt box with `<query>`, and auto-submits.
- **Temporary chat search (`gt <query>`)** → `https://gemini.google.com/app?q=%s&temp=1&aio=1`: activates Gemini's Temporary Chat mode first, replaces any leftover draft with `<query>`, and auto-submits.
- **Bare normal launch (`ge`)** → `https://gemini.google.com/app?q=ge&aio=1` (or `?q=&aio=1`): opens Gemini, clears any leftover/restored draft text without submitting, and focuses the prompt box.
- **Bare temporary launch (`gt`)** → `https://gemini.google.com/app?q=gt&temp=1&aio=1` (or `?q=&temp=1&aio=1`): clears any leftover/restored draft text immediately as soon as the prompt box mounts (in parallel with activating Temporary Chat, since the prompt box is shared and nothing is submitted), re-focuses after Temporary Chat settles, and never submits.
- **Normal Gemini visits / links without `&aio=1`**: extension exits immediately and must **not** clear drafts, auto-submit, or interfere with the page.

## Repository Layout

- `manifest.json` — Shared Chrome + Firefox MV3 manifest; injects `content.js` on `https://gemini.google.com/*` at `run_at: "document_start"`, exposes `popup.html` via `action`, and includes `browser_specific_settings.gecko` for Firefox. No extra permissions or background scripts.
- `content.js` — Single vanilla JS IIFE handling URL param capture (`aio`, `q`/`prompt`, `temp`), temporary chat activation, prompt injection/clearing, and submission. (When adding more providers like Claude/ChatGPT, split into separate per-provider content script files.)
- `popup.html` / `popup.js` — Toolbar popup displaying setup instructions and one-click copyable shortcut URLs (no inline `<script>` for MV3 CSP compliance).
- `icons/` — Extension icons (`16`–`128`px).
- `scripts/package.sh` — Packages an explicit allowlist of runtime files into `dist/ai-omnibox-v<version>.zip` (gitignored via `.gitignore`), using relative paths from the repo root. Update its `FILES` array when adding new runtime files (e.g., per-provider content scripts).
- `.github/workflows/release.yml` — Runs on pushing a `v*` tag: validates JS/manifest syntax, checks that the tag matches `manifest.json`'s `version`, runs `./scripts/package.sh`, and creates a GitHub Release with `dist/*.zip` attached. To publish a new release, bump `version` in `manifest.json`, commit, tag `v<version>`, and push the tag.
- `README.md` — User-facing setup instructions and roadmap.
- `LICENSE` — MIT license.

## Cross-Browser Compatibility (Chrome & Firefox)

This extension **must work as a single shared package on both Chrome/Chromium and Firefox**—never introduce Chrome-only APIs, Firefox-only syntax, or manifest changes that break either browser:
- Keep `manifest.json` valid for both Chrome Web Store and Firefox AMO (preserve `browser_specific_settings.gecko`, including `id`, `strict_min_version: "140.0"`, and `data_collection_permissions`).
- Stick to standard Web/DOM APIs in `content.js` and `popup.js`.
- Never use inline `<script>` or `eval` in extension pages (`popup.html`) so MV3 CSP passes on both browsers.
- When updating DOM injection or keyboard clearing logic, verify it in both Chromium and Firefox (`about:debugging#/runtime/this-firefox` → Load Temporary Add-on → select `manifest.json`).

## Hard-Won Gemini DOM & Behavior Gotchas

Keep these in mind before modifying `content.js`—they have all been verified against live `gemini.google.com/app`:

1. **URL stripping on SPA transition (`run_at: "document_start"`)**
   - When temporary chat activates, Gemini rewrites `/app?q=gt&temp=1&aio=1` → `/app` client-side. `content.js` must capture `window.location.search` immediately at `document_start` and wait for `DOMContentLoaded` before touching `document.body`.
2. **Gemini's prompt box uses Meta Lexical (`<span data-lexical-text="true">`)**
   - Primary selector: `[data-test-id="prompt-input"][contenteditable="true"]` (with `[contenteditable="true"][role="textbox"]`, `[contenteditable="true"]`, and `textarea` fallbacks). `findInputBox()` must filter out `hidden`, `aria-hidden="true"`, and non-visible elements (`isVisible`) so early bare launches don't latch onto hidden DOM nodes before the real prompt box mounts.
   - **Query injection**: `document.execCommand('selectAll')` + `document.execCommand('insertText', false, promptText)` + plain `new Event('input', { bubbles: true, cancelable: true })` cleanly replaces any existing draft in a single step. Check the return value of `execCommand('insertText')` (falling back to checking whether the box contains the text) before marking `hasInjected = true` and submitting.
   - **Do NOT dispatch `new InputEvent('input', { inputType: 'insertText', data: text })` after `execCommand('insertText')`** and **do NOT fall back to overwriting `textContent` right after `execCommand('insertText')`**: Lexical interprets that as a second insertion and duplicates the query (`queryquery`).
   - **Clearing without replacement (bare `ge` / `gt`)**: Lexical ignores `document.execCommand('delete')` and reconciles direct `textContent = ''` edits right back from its internal `EditorState`. Clearing requires `Ctrl+A` (or `Cmd+A` on macOS) + `Backspace` `keydown` events so Lexical executes its own `SELECT_ALL_COMMAND` and `KEY_BACKSPACE_COMMAND`. Always check `hasText(el)` (non-empty after stripping `\u200B`/`\uFEFF` and trimming) first—**skip clearing if the box is empty**.
   - **Async draft restoration & early-typing guard**: Gemini restores unsent drafts into the editor *after* initial mount and may replace the editor container during hydration/routing. On bare launches, `startBareClear()` observes `document.body` (filtering to active-box mutations or detachment) with a `120ms` hydration retry inside a `3500ms` window (no-op when empty), and cancels immediately—including aborting in-flight `0ms`/`25ms` fallback timers—on the first **trusted** (`e.isTrusted`) `keydown`, `paste`, `beforeinput`, or `compositionstart` event (never on our own synthetic events).
3. **Temporary Chat toggle & privacy guard**
   - Primary button: `button[data-test-id="temp-chat-button"]` (`aria-label`: `"Turn on temporary chat"` → `"Turn off temporary chat"`, lowercase `t`—always use case-insensitive matching `i`).
   - Active state indicators: `aria-pressed="true"` on `temp-chat-button`, `"Turn off"` in `aria-label`, and `[data-test-id="temporary-chat-zero-state"]` appearing in the DOM.
   - **Privacy invariant (`gt <query>`)**: Never fall through and submit a `gt <query>` prompt into normal saved chat history unless one of the active state indicators confirms Temporary Chat is on.
   - **Parallel clearing (`gt` bare)**: Because bare `gt` shares the same prompt box and never submits, it starts `startBareClear()` as soon as the prompt box mounts rather than waiting for Temporary Chat to finish activating, then re-focuses and re-checks once Temporary Chat settles.
   - **Collapsed sidebar fallback**: On narrow viewports, the sidebar toggle is `[data-test-id="side-nav-menu-button"] button` (`<gem-icon-button>` wrapping `<button aria-label="Main menu">`).
4. **Dynamic Send button**
   - The Send button is not in the DOM while the prompt box is empty; it mounts dynamically after text is inserted. Submission uses `Enter` `keydown`/`keyup` with a short guarded Send-button fallback (`isVisible && !disabled && aria-disabled !== 'true'`, only if text still remains).

## Coding Preferences & Constraints

- **Prioritize resilience and cross-browser compatibility (Chrome + Firefox)**: Treat working reliably across both Chrome/Chromium and Firefox—and surviving minor upstream DOM/routing tweaks on target sites—as top priorities (while acknowledging major upstream rewrites may still require updates). Avoid brittle optimizations that trade away resilience—for example, don't narrow `startBareClear()`'s `MutationObserver` from `document.body` to a single editor element that Gemini may detach or replace mid-hydration, and don't strip working fallbacks in favor of a single fragile DOM assumption.
- **Keep it small, simple, and targeted**: Vanilla JavaScript only, no external dependencies, no build tooling, and avoid unnecessary bloat or overcomplication—prefer small, simple, targeted fixes over heavy abstractions or speculative workarounds.
- **Prefer durable selectors and standard DOM APIs**: Prioritize `data-test-id`, `aria-*`, and `role` attributes over generated atomic CSS classes (e.g., `x1n2onr6 ...`, which change frequently).
- **Preserve smoothness**: Query flows (`ge <query>`, `gt <query>`) should replace text directly in one step (no visible delete pause); temp chat should be clicked as soon as its button mounts rather than waiting for the rest of the page.

## Verification Checklist

1. Syntax check: `node --check content.js && node --check popup.js` and validate `manifest.json` JSON.
2. Reload unpacked extension at `chrome://extensions/` and in Firefox at `about:debugging#/runtime/this-firefox`.
3. Click the toolbar icon to verify `popup.html` renders cleanly and Copy buttons work.
4. Manually test with unsent leftover draft text in Gemini's prompt box:
   - `ge what is 2 + 2` (`?q=what+is+2+%2B+2&aio=1`) → normal mode, replaces draft with `what is 2 + 2` once, submits.
   - `gt what is 2 + 2` (`?q=what+is+2+%2B+2&temp=1&aio=1`) → activates temporary chat, replaces draft with `what is 2 + 2` once, submits (not saved to history).
   - `ge` bare (`?q=ge&aio=1` or `?q=&aio=1`) → normal mode, clears draft cleanly, focuses box, does **not** submit; typing immediately is preserved.
   - `gt` bare (`?q=gt&temp=1&aio=1` or `?q=&temp=1&aio=1`) → activates temporary chat, clears draft cleanly, focuses box, does **not** submit.
   - Direct visit to `https://gemini.google.com/app` or `?q=test` (without `&aio=1`) → leaves any existing draft untouched and does **not** submit.
