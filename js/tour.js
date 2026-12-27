/* Optional tutorial: opens only from the ? button. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const dialog = $('tourDialog');
  const spot = $('tourSpot');
  const card = $('tourCard');

  // [elements to highlight, title, explanation]
  const STEPS = [
    [[], 'Welcome to Quietude',
      'A calm timer for working in focus sessions, with breaks when you want them. This short tour shows what each control is for.'],
    [['#dialContainer'], 'The timer',
      'The ring shows how much time is left. Select the minutes or seconds to type your own time (up to 180:59). While selected, arrow keys or the scroll wheel adjust it. Selecting a number pauses a running timer.'],
    [['.modes-grid'], 'Modes',
      'Focus is for work, Short Break for a quick rest and Long Break for a longer one. Each remembers its own length. Switching modes stops the current countdown.'],
    [['.stepper-row'], 'Fine-tune the time',
      'Add or remove a minute or a second. Hold to repeat, or Shift-click to move by 5. Before you start, the new time is saved for this mode.'],
    [['.presets-grid'], 'Quick presets',
      'Jump straight to a common length. This stops the current countdown and saves that length for the mode you are in.'],
    [['#startPauseBtn'], 'Start and pause',
      'Start, pause or resume (or press Space). When a focus session ends, nothing starts by itself: choose Start Focus to keep going, or Take a break if you want one.'],
    [['#resetBtn'], 'Reset',
      'Puts the current timer back to its full length (or press R). An unfinished session is not counted.'],
    [['#skipBtn'], 'Skip',
      'Moves from focus to a break, or from a break back to focus, without starting it. Skipping an unfinished focus session does not count it.'],
    [['.tracker-title-group', '#capsulesBar'], 'Sessions',
      'Counts the focus sessions you finish today against your goal. Each bar fills as you work, and the count starts fresh each day.'],
    [['#goalDownBtn', '#goalUpBtn'], 'Session goal',
      'Choose a goal from 1 to 12 sessions. Each time you complete that many, the break on offer is a long one instead of a short one.'],
    [['#clearTrackerBtn'], 'Clear',
      'Resets today’s session count and focused time to zero. Your timer lengths and settings stay. There is no undo.'],
    [['.tracker-stats-row'], 'Focused and Cycle',
      'Focused is your total focus time today, including unfinished sessions. Cycle shows your progress toward the goal or the session now running.'],
    [['#muteBtn'], 'Sound',
      'Turns the completion tune and button clicks on or off.'],
    [['#themeSlider'], 'Light and dark',
      'Tap or drag to switch. With a keyboard, use the left and right arrows.'],
    [['#helpBtn'], 'That’s everything',
      'Open this tutorial again any time with the question mark.']
  ];

  let index = 0;

  function targetRect(selectors) {
    const rects = selectors.map((s) => document.querySelector(s).getBoundingClientRect());
    if (!rects.length) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const right = Math.max(...rects.map((r) => r.right));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

  function place() {
    const rect = targetRect(STEPS[index][0]);
    const vw = dialog.clientWidth, vh = dialog.clientHeight;
    const w = card.offsetWidth, h = card.offsetHeight;
    const pad = 8, gap = 14, edge = 12;

    if (!rect) {
      Object.assign(spot.style, { left: '50%', top: '50%', width: '0px', height: '0px', borderRadius: '999px', opacity: 1 });
      Object.assign(card.style, { left: `${(vw - w) / 2}px`, top: `${(vh - h) / 2}px` });
      spot.style.boxShadow = '0 0 0 200vmax var(--scrim)';
      return;
    }
    spot.style.boxShadow = '';
    Object.assign(spot.style, {
      left: `${rect.left - pad}px`, top: `${rect.top - pad}px`,
      width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px`,
      borderRadius: rect.height > 90 ? '30px' : '999px'
    });

    const midX = clamp(rect.left + rect.width / 2 - w / 2, edge, vw - w - edge);
    const midY = clamp(rect.top + rect.height / 2 - h / 2, edge, vh - h - edge);
    let x = midX, y;
    if (rect.bottom + gap + h <= vh - edge) y = rect.bottom + gap;
    else if (rect.top - gap - h >= edge) y = rect.top - gap - h;
    else if (rect.right + gap + w <= vw - edge) { x = rect.right + gap; y = midY; }
    else if (rect.left - gap - w >= edge) { x = rect.left - gap - w; y = midY; }
    else y = vh - h - edge; // very small screens: pin to the bottom
    Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
  }

  function show(i) {
    index = clamp(i, 0, STEPS.length - 1);
    const [selectors, title, text] = STEPS[index];
    $('tourCount').textContent = `${index + 1} OF ${STEPS.length}`;
    $('tourTitle').textContent = title;
    $('tourText').textContent = text;
    $('tourBack').style.visibility = index ? 'visible' : 'hidden';
    $('tourNextText').textContent = index === STEPS.length - 1 ? 'Done' : 'Next';

    // Bring the highlighted control on screen, leaving room for the card.
    const rect = targetRect(selectors);
    if (rect) {
      const room = (dialog.clientHeight - rect.height - card.offsetHeight - 14) / 2;
      window.scrollBy({ top: rect.top - Math.max(16, room), behavior: 'instant' });
    }
    place();
  }

  function next() {
    if (index === STEPS.length - 1) dialog.close();
    else show(index + 1);
  }

  const reposition = () => { if (dialog.open) place(); };

  $('helpBtn').addEventListener('click', () => {
    dialog.showModal();
    show(0);
    $('tourNext').focus();
  });
  $('tourNext').addEventListener('click', next);
  $('tourBack').addEventListener('click', () => {
    show(index - 1);
    if (!index) $('tourNext').focus();
  });
  $('tourClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
  });
  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, { passive: true });
})();
