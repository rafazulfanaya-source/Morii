/* Morii DEV.62 — brief mode-change transition. No state is mutated by the overlay. */
(() => {
  'use strict';

  const MODES = {
    kanji: { label: 'Kanji', mark: '漢' },
    vocabulary: { label: 'Kosakata', mark: '語' },
    dokkai: { label: 'Dokkai', mark: '読' }
  };
  let overlay = null;
  let hideTimer = 0;
  let sequence = 0;

  function ensureOverlay() {
    if (overlay?.isConnected) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'moriiModeTransition';
    overlay.className = 'morii-mode-transition';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = '<div class="morii-mode-transition-card"><span class="morii-mode-transition-mark"></span><span class="morii-mode-transition-label"></span></div>';
    document.body.append(overlay);
    return overlay;
  }

  function showModeTransition(type) {
    const item = MODES[type];
    if (!item || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const node = ensureOverlay();
    const token = ++sequence;
    const mark = node.querySelector('.morii-mode-transition-mark');
    const label = node.querySelector('.morii-mode-transition-label');
    if (mark) mark.textContent = item.mark;
    if (label) label.textContent = item.label;
    window.clearTimeout(hideTimer);
    node.classList.remove('is-visible');
    // Reflow restarts the short, intentional entrance after each mode selection.
    void node.offsetWidth;
    node.classList.add('is-visible');
    hideTimer = window.setTimeout(() => {
      if (token === sequence) node.classList.remove('is-visible');
    }, 720);
  }

  function installModeWrapper() {
    const original = window.setFocusMode;
    if (typeof original !== 'function' || original.__moriiDev62Wrapped) return;
    function wrappedSetFocusMode(type, ...args) {
      let current = '';
      try { current = typeof state !== 'undefined' ? state.settings.focusMode : ''; } catch (_) { /* Startup-safe. */ }
      const shouldAnimate = MODES[type] && type !== current;
      const result = original.apply(this, [type, ...args]);
      if (shouldAnimate) showModeTransition(type);
      return result;
    }
    wrappedSetFocusMode.__moriiDev62Wrapped = true;
    wrappedSetFocusMode.__moriiOriginal = original;
    window.setFocusMode = wrappedSetFocusMode;
  }

  if (document.readyState === 'loading') {
    // This listener is registered after the application bundle, so its mode wrapper remains outermost.
    document.addEventListener('DOMContentLoaded', installModeWrapper, { once: true });
  } else {
    installModeWrapper();
  }
})();
