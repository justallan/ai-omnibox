// content.js
(function() {
    'use strict';

    // =========================================================================
    // USER CONFIGURABLE PARAMETERS
    // =========================================================================
    const PARAM_TEMP_CHAT = 'temp';
    const PARAM_PROMPT_1 = 'prompt';
    const PARAM_PROMPT_2 = 'q';
    const UI_REBUILD_DELAY = 600;
    // =========================================================================

    const params = new URLSearchParams(window.location.search);
    let promptText = params.get(PARAM_PROMPT_1) || params.get(PARAM_PROMPT_2);
    const isTempModeRequested = params.has(PARAM_TEMP_CHAT) && params.get(PARAM_TEMP_CHAT) !== 'false' && params.get(PARAM_TEMP_CHAT) !== '0';

    // --- NEW LOGIC: IGNORE SEARCH ENGINE KEYWORDS ---
    // If the captured text is just your shortcut, clear it so we don't type it.
    if (promptText) {
        const textLower = promptText.trim().toLowerCase();
        if (textLower === 'ge' || textLower === 'gem') {
            promptText = null;
        }
    }

    let hasInjected = false;
    let hasToggledTemp = false;
    let isWaitingForUI = false;

    function fillAndSubmitGeminiInput() {
        if (hasInjected) return true;
        if (isWaitingForUI) return false;

        // --- TEMPORARY CHAT TOGGLE ---
        if (isTempModeRequested && !hasToggledTemp) {
            const tempSelectors = [
                '[data-test-id="temp-chat-button-container"] button',
                'mat-icon[data-mat-icon-name="gemini_chat_temp"]',
                'button[aria-label*="Temporary"]'
            ];

            let targetButton = null;
            for (const selector of tempSelectors) {
                targetButton = document.querySelector(selector);
                if (targetButton) break;
            }

            if (targetButton) {
                const clickableElement = targetButton.closest('button') || targetButton;
                clickableElement.click();

                hasToggledTemp = true;
                isWaitingForUI = true;

                setTimeout(() => {
                    isWaitingForUI = false;
                    fillAndSubmitGeminiInput();
                }, UI_REBUILD_DELAY);

                return false;
            }
            return false;
        }

        // --- INPUT FOCUS AND INJECTION ---
        const inputBoxes = document.querySelectorAll('[contenteditable="true"]');
        let targetBox = null;

        for (const box of inputBoxes) {
            if (box.getAttribute('role') === 'textbox') {
                targetBox = box;
                break;
            }
        }

        if (!targetBox && inputBoxes.length > 0) {
            targetBox = inputBoxes[0];
        }

        if (targetBox) {
            hasInjected = true;

            // Always focus the box so the user can start typing immediately
            targetBox.focus();

            // --- NEW LOGIC: ONLY TYPE IF WE HAVE A REAL PROMPT ---
            if (promptText) {
                document.execCommand('selectAll', false, null);
                document.execCommand('insertText', false, promptText);
                targetBox.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));

                setTimeout(() => {
                    const keyOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                    targetBox.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
                    targetBox.dispatchEvent(new KeyboardEvent('keyup', keyOpts));

                    setTimeout(() => {
                        const sendButton = document.querySelector('button[aria-label*="Send"], button[aria-label*="send"], button[aria-label*="Submit"]');
                        if (sendButton && !sendButton.disabled) {
                            sendButton.click();
                        }
                    }, 100);
                }, 125);
            }
            return true;
        }
        return false;
    }

    const observer = new MutationObserver((mutations, obs) => {
        if (fillAndSubmitGeminiInput()) {
            obs.disconnect();
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    let attempts = 0;
    const intervalId = setInterval(() => {
        attempts++;
        if (fillAndSubmitGeminiInput() || attempts > 20) {
            clearInterval(intervalId);
        }
    }, 500);
})();
