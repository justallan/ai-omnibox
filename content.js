// content.js
(function() {
    'use strict';

    // =========================================================================
    // USER CONFIGURABLE PARAMETERS
    // =========================================================================
    // Require `&aio=1` so external links with `?q=` or `?prompt=` don't accidentally auto-submit.
    const PARAM_TRIGGER = 'aio';
    const PARAM_TEMP_CHAT = 'temp';
    const PARAM_PROMPT_1 = 'prompt';
    const PARAM_PROMPT_2 = 'q';
    const TEMP_SETTLE_DELAY = 80;
    const TEMP_RETRY_DELAY = 350;
    const BARE_CLEAR_WINDOW_MS = 3500;
    const BARE_CLEAR_RETRY_MS = 120;
    // =========================================================================

    // Capture URL params immediately before Gemini's router can strip them.
    const params = new URLSearchParams(window.location.search);
    const aioParam = params.get(PARAM_TRIGGER);
    const isExtensionLaunch =
        params.has(PARAM_TRIGGER) &&
        aioParam !== null &&
        aioParam.toLowerCase() !== 'false' &&
        aioParam !== '0';

    if (!isExtensionLaunch) return;

    let promptText = params.get(PARAM_PROMPT_1) || params.get(PARAM_PROMPT_2);
    const tempParam = params.get(PARAM_TEMP_CHAT);
    const isTempModeRequested =
        params.has(PARAM_TEMP_CHAT) &&
        tempParam !== null &&
        tempParam.toLowerCase() !== 'false' &&
        tempParam !== '0';

    // Ignore bare search-engine keywords (`ge` / `gt`) so we just clear & focus input.
    if (promptText !== null) {
        const trimmed = promptText.trim();
        const textLower = trimmed.toLowerCase();
        if (!trimmed || textLower === 'ge' || textLower === 'gt') {
            promptText = null;
        }
    }

    const TEMP_SELECTORS = [
        'button[data-test-id="temp-chat-button"]',
        '[data-test-id="temp-chat-button-container"] button',
        'button[aria-label*="temporary" i]',
        'mat-icon[data-mat-icon-name="gemini_chat_temp"]'
    ];
    const INPUT_SELECTORS = [
        '[data-test-id="prompt-input"][contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        '[contenteditable="true"]',
        'textarea'
    ];
    const USER_INPUT_EVENTS = ['keydown', 'paste', 'beforeinput', 'compositionstart'];

    let hasInjected = false;
    let hasToggledTemp = false;
    let isWaitingForUI = false;
    let hasTriedSidebar = false;
    let startTime = 0;
    let tempClickAttempts = 0;
    let tempClickTime = 0;
    let isClearing = false;
    let bareClear = null;
    let cleanupLaunch = null;

    function createFrameScheduler(fn) {
        let rafId = null;
        let timerId = null;

        const isScheduled = () => rafId !== null || timerId !== null;

        const schedule = () => {
            if (isScheduled()) return;
            const run = () => {
                rafId = null;
                timerId = null;
                fn();
            };
            if (document.hidden) {
                timerId = setTimeout(run, 50);
            } else {
                rafId = requestAnimationFrame(run);
            }
        };

        const cancel = () => {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            if (timerId !== null) {
                clearTimeout(timerId);
                timerId = null;
            }
        };

        return { schedule, cancel, isScheduled };
    }

    function isVisible(el) {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.right > 0;
    }

    function hasText(el) {
        if (!el) return false;
        const text = 'value' in el ? el.value : el.textContent || '';
        return text.replace(/[\u200B\uFEFF]/g, '').trim().length > 0;
    }

    function clearInputBox(targetBox, shouldAbort, onDone) {
        if (isClearing || !targetBox || !targetBox.isConnected || !hasText(targetBox)) return false;
        if (shouldAbort && shouldAbort()) return false;

        targetBox.focus();
        if ('value' in targetBox) {
            targetBox.value = '';
            targetBox.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
            targetBox.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
            if (onDone) onDone();
            return true;
        }

        // Gemini's Lexical editor clears its internal state via Ctrl/Cmd+A + Backspace.
        // Dispatching Backspace synchronously first avoids painting a selection highlight;
        // 0ms and 25ms fallbacks handle async command batching without losing reliability.
        isClearing = true;
        const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || '');
        const finish = () => {
            isClearing = false;
            if (onDone) onDone();
        };
        const canClear = () =>
            targetBox.isConnected && hasText(targetBox) && !(shouldAbort && shouldAbort());
        const sendSelectAll = () => {
            if (!canClear()) return false;
            targetBox.focus();
            targetBox.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'a',
                code: 'KeyA',
                keyCode: 65,
                which: 65,
                ctrlKey: !isMac,
                metaKey: isMac,
                bubbles: true,
                cancelable: true
            }));
            return true;
        };
        const sendBackspace = () => {
            if (!canClear()) return false;
            targetBox.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Backspace',
                code: 'Backspace',
                keyCode: 8,
                which: 8,
                bubbles: true,
                cancelable: true
            }));
            targetBox.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
            targetBox.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
            return true;
        };

        sendSelectAll();
        sendBackspace();

        if (!canClear()) {
            finish();
            return true;
        }

        setTimeout(() => {
            sendBackspace();
            if (!canClear()) {
                finish();
                return;
            }
            setTimeout(() => {
                if (sendSelectAll()) sendBackspace();
                finish();
            }, 25);
        }, 0);

        return true;
    }

    function findTempButton() {
        for (const selector of TEMP_SELECTORS) {
            const match = document.querySelector(selector);
            if (!match) continue;
            const btn = match.closest('button') || match;
            if (isVisible(btn) && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
                return btn;
            }
        }
        return null;
    }

    function isTempActive(tempBtn) {
        if (tempBtn && tempBtn.getAttribute('aria-pressed') === 'true') {
            return true;
        }
        if (tempBtn && /turn off/i.test(tempBtn.getAttribute('aria-label') || '')) {
            return true;
        }
        return Boolean(document.querySelector('[data-test-id="temporary-chat-zero-state"]'));
    }

    function findInputBox() {
        for (const selector of INPUT_SELECTORS) {
            for (const el of document.querySelectorAll(selector)) {
                if (!el.hidden && el.getAttribute('aria-hidden') !== 'true' && isVisible(el)) {
                    return el;
                }
            }
        }
        return null;
    }

    function startBareClear(initialBox) {
        // Bare launch (`ge` / `gt`): clear any leftover or late-restored draft as
        // early as possible, cancelling immediately on the first trusted user input.
        let stopped = false;
        let activeBox = initialBox;
        let needsRecheck = false;
        let retryId = null;
        let windowTimeoutId = null;

        const isAborted = () => stopped;

        const resolveBox = () => {
            if (activeBox && activeBox.isConnected && isVisible(activeBox)) {
                return activeBox;
            }
            const nextBox = findInputBox();
            if (nextBox) {
                activeBox = nextBox;
                if (!document.activeElement || document.activeElement === document.body) {
                    activeBox.focus();
                }
            }
            return activeBox && activeBox.isConnected && isVisible(activeBox) ? activeBox : null;
        };

        const attemptClear = (fromMutation = false) => {
            if (stopped) return;
            if (isClearing) {
                if (fromMutation) needsRecheck = true;
                return;
            }
            const box = resolveBox();
            if (!box || !hasText(box)) return;

            clearInputBox(box, isAborted, () => {
                if (stopped) return;
                if (needsRecheck) {
                    needsRecheck = false;
                    setTimeout(attemptClear, 0);
                }
            });
        };

        const clearScheduler = createFrameScheduler(() => {
            if (!stopped) attemptClear(true);
        });

        const draftObserver = new MutationObserver((mutations) => {
            if (stopped || clearScheduler.isScheduled()) return;
            const boxTouched =
                !activeBox ||
                !activeBox.isConnected ||
                mutations.some((m) => activeBox.contains(m.target));
            if (!boxTouched) return;
            clearScheduler.schedule();
        });

        const stopWatching = () => {
            if (stopped) return;
            stopped = true;
            draftObserver.disconnect();
            clearScheduler.cancel();
            if (retryId) clearInterval(retryId);
            if (windowTimeoutId) clearTimeout(windowTimeoutId);
            for (const evt of USER_INPUT_EVENTS) {
                document.removeEventListener(evt, onUserInput, true);
            }
        };
        const onUserInput = (e) => {
            if (e.isTrusted) stopWatching();
        };

        for (const evt of USER_INPUT_EVENTS) {
            document.addEventListener(evt, onUserInput, true);
        }
        draftObserver.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });

        attemptClear();
        retryId = setInterval(attemptClear, BARE_CLEAR_RETRY_MS);
        windowTimeoutId = setTimeout(stopWatching, BARE_CLEAR_WINDOW_MS);

        return { attemptClear };
    }

    function fillAndSubmitGeminiInput() {
        if (hasInjected) return true;

        // Bare `gt` doesn't submit anything and shares the same prompt box, so clear
        // any leftover draft as soon as the box mounts instead of waiting for temp chat.
        if (isTempModeRequested && !hasToggledTemp && !promptText && !bareClear) {
            const earlyBox = findInputBox();
            if (earlyBox) {
                earlyBox.focus();
                bareClear = startBareClear(earlyBox);
            }
        }

        if (isWaitingForUI) return false;

        // --- TEMPORARY CHAT TOGGLE (click as early as possible, before input box) ---
        if (isTempModeRequested && !hasToggledTemp) {
            const tempBtn = findTempButton();

            if (isTempActive(tempBtn)) {
                hasToggledTemp = true;
                if (tempClickAttempts > 0) {
                    isWaitingForUI = true;
                    setTimeout(() => {
                        isWaitingForUI = false;
                        fillAndSubmitGeminiInput();
                    }, TEMP_SETTLE_DELAY);
                    return false;
                }
            } else if (tempBtn) {
                const elapsed = tempClickTime ? Date.now() - tempClickTime : 0;

                if (tempClickAttempts === 0) {
                    tempClickAttempts = 1;
                    tempClickTime = Date.now();
                    tempBtn.click();
                    return false;
                }

                // Retry once if the initial click fired before hydration bound its handler.
                if (tempClickAttempts === 1 && elapsed >= TEMP_RETRY_DELAY) {
                    tempClickAttempts = 2;
                    tempClickTime = Date.now();
                    tempBtn.click();
                    return false;
                }

                return false;
            } else {
                // On narrow viewports where the temp button is inside a collapsed sidebar.
                if (!hasTriedSidebar && Date.now() - startTime >= 450) {
                    const menuBtn = document.querySelector(
                        '[data-test-id="side-nav-menu-button"] button, button[aria-label*="Main menu" i]'
                    );
                    if (menuBtn && isVisible(menuBtn)) {
                        hasTriedSidebar = true;
                        isWaitingForUI = true;
                        menuBtn.click();
                        setTimeout(() => {
                            isWaitingForUI = false;
                            fillAndSubmitGeminiInput();
                        }, TEMP_RETRY_DELAY);
                    }
                }
                return false;
            }
        }

        const targetBox = findInputBox();
        if (!targetBox) return false;

        // --- INPUT FOCUS, DIRECT REPLACE (QUERIES), OR REACTIVE CLEAR (BARE) ---
        targetBox.focus();

        if (promptText) {
            document.execCommand('selectAll', false, null);
            const inserted = document.execCommand('insertText', false, promptText);
            const boxText = 'value' in targetBox ? targetBox.value : targetBox.textContent || '';
            if (!inserted && !boxText.includes(promptText.trim())) {
                return false;
            }

            hasInjected = true;
            if (cleanupLaunch) cleanupLaunch();
            targetBox.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));

            setTimeout(() => {
                const keyOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                targetBox.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
                targetBox.dispatchEvent(new KeyboardEvent('keyup', keyOpts));

                setTimeout(() => {
                    if (!hasText(targetBox)) return;
                    const sendButtons = document.querySelectorAll(
                        'button[data-test-id*="send"], button[aria-label*="send" i], button[aria-label*="submit" i]'
                    );
                    for (const sendButton of sendButtons) {
                        if (
                            isVisible(sendButton) &&
                            !sendButton.disabled &&
                            sendButton.getAttribute('aria-disabled') !== 'true'
                        ) {
                            sendButton.click();
                            break;
                        }
                    }
                }, 150);
            }, 125);
        } else {
            hasInjected = true;
            if (cleanupLaunch) cleanupLaunch();
            if (bareClear) {
                bareClear.attemptClear();
            } else {
                bareClear = startBareClear(targetBox);
            }
        }

        return true;
    }

    function start() {
        if (!document.body) return;
        startTime = Date.now();

        let intervalId = null;
        const launchScheduler = createFrameScheduler(() => {
            if (fillAndSubmitGeminiInput() && cleanupLaunch) {
                cleanupLaunch();
            }
        });
        const observer = new MutationObserver(() => {
            launchScheduler.schedule();
        });

        cleanupLaunch = () => {
            observer.disconnect();
            launchScheduler.cancel();
            if (intervalId) {
                clearInterval(intervalId);
                intervalId = null;
            }
        };

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-pressed']
        });

        let attempts = 0;
        intervalId = setInterval(() => {
            attempts++;
            if (fillAndSubmitGeminiInput() || attempts > 30) {
                if (cleanupLaunch) cleanupLaunch();
            }
        }, 300);

        if (fillAndSubmitGeminiInput() && cleanupLaunch) {
            cleanupLaunch();
        }
    }

    if (document.body) {
        start();
    } else {
        document.addEventListener('DOMContentLoaded', start, { once: true });
    }
})();
