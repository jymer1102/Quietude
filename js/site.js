(function () {
  'use strict';
  const NOTICE_KEY = 'quietude_notice_v1';
  const root = document.documentElement;

  // Legal pages follow the theme chosen on the timer.
  if (document.body.classList.contains('legal-page')) {
    let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    try {
      const cfg = JSON.parse(localStorage.getItem('neumorphic_focus_cfg_v5'));
      if (cfg && (cfg.theme === 'dark' || cfg.theme === 'light')) theme = cfg.theme;
    } catch (_) {}
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#24272C' : '#E5E2DB';
    document.getElementById('favicon').href = `icons/Quietude_logo_circle_${theme}.png`;
  }

  try { if (localStorage.getItem(NOTICE_KEY)) return; } catch (_) {}

  const banner = document.createElement('section');
  banner.className = 'soft-card cookie-banner';
  banner.setAttribute('aria-label', 'Storage notice');
  banner.innerHTML =
    '<p>Quietude sets no cookies of its own. It saves your settings and sessions in your browser. ' +
    '<a href="cookies.html">Learn more</a></p>' +
    '<button type="button" class="soft-btn cookie-ok">Got it</button>';
  banner.querySelector('button').addEventListener('click', () => {
    try { localStorage.setItem(NOTICE_KEY, '1'); } catch (_) {}
    banner.remove();
  });
  document.body.appendChild(banner);
})();
