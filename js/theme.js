/* Light/dark theme switch.
   The initial theme is set by an inline script in <head> to avoid a flash;
   this file wires up the toggle and tells canvases to repaint. */
(() => {
  const root = document.documentElement;
  const KEY = 'theme';

  function current() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function sync(btn) {
    const dark = current() === 'dark';
    btn.setAttribute('aria-checked', String(dark));
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function apply(theme, btn) {
    root.classList.add('theme-switching');
    root.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch (e) { /* storage blocked */ }
    sync(btn);
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
    clearTimeout(apply.t);
    apply.t = setTimeout(() => root.classList.remove('theme-switching'), 500);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.querySelector('.theme-toggle');
    if (!btn) return;
    sync(btn);
    btn.addEventListener('click', () => apply(current() === 'dark' ? 'light' : 'dark', btn));
  });
})();
