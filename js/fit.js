/* Locks the timer to the screen: picks the layout that shows largest, then scales it to fit. */
(function () {
  'use strict';

  const shell = document.querySelector('.app-shell');
  const LAYOUTS = ['', 'is-mid', 'is-wide', 'is-banner'];
  const MAX_SCALE = 2.5;
  let lastWidth = 0;

  function use(layout) {
    LAYOUTS.forEach((name) => name && shell.classList.toggle(name, name === layout));
  }

  function fit() {
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    // An on-screen keyboard shortens the screen. Don't shrink the timer while typing.
    const typing = document.activeElement && document.activeElement.classList.contains('dial-input');
    if (typing && width === lastWidth) return;
    lastWidth = width;

    let best = '', scale = 0;
    LAYOUTS.forEach((layout) => {
      use(layout);
      const s = Math.min(width / shell.offsetWidth, height / shell.offsetHeight, MAX_SCALE);
      if (s > scale) { scale = s; best = layout; }
    });
    use(best);
    shell.style.setProperty('--fit', scale);
  }

  window.addEventListener('resize', fit);
  // Also refit when the content changes height (fonts loading, more session bars).
  if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(fit)).observe(shell);
  document.addEventListener('focusout', () => setTimeout(() => { fit(); window.scrollTo(0, 0); }, 250));
  fit();
})();
