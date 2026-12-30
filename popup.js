// popup.js
(function() {
    'use strict';

    async function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch (_) {
                // Fall back to execCommand below.
            }
        }
        const input = document.createElement('textarea');
        input.value = text;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand('copy');
        input.remove();
        return ok;
    }

    document.querySelectorAll('.copy-btn').forEach((btn) => {
        let resetTimer = null;
        btn.addEventListener('click', async () => {
            const text = btn.getAttribute('data-copy');
            if (!text) return;
            const ok = await copyText(text);
            if (!ok) return;

            btn.textContent = 'Copied!';
            btn.classList.add('copied');
            if (resetTimer) clearTimeout(resetTimer);
            resetTimer = setTimeout(() => {
                btn.textContent = 'Copy';
                btn.classList.remove('copied');
            }, 1500);
        });
    });
})();
