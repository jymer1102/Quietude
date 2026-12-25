(function () {
  'use strict';

  const CFG_KEY = 'neumorphic_focus_cfg_v5';
  const TRK_KEY = 'neumorphic_focus_trk_v5';
  const APP_NAME = 'Quietude';
  const C = 160, R = 122, CIRC = 2 * Math.PI * R;
  const MAX_SECS = 180 * 60 + 59;
  const TRAVEL = 36;
  const MODES = {
    focus:      { run: 'FOCUSING', name: 'Focus' },
    shortBreak: { run: 'BREAK',    name: 'Short Break' },
    longBreak:  { run: 'BREAK',    name: 'Long Break' }
  };

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const slider = $('themeSlider');
  const minInput = $('minInput');
  const secInput = $('secInput');
  const startBtn = $('startPauseBtn');
  const capsules = $('capsulesBar');
  const modeBtns = [...document.querySelectorAll('.mode-btn')];
  const presetBtns = [...document.querySelectorAll('.preset-btn')];

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  const state = {
    mode: 'focus',
    durations: { focus: 1500, shortBreak: 300, longBreak: 900 },
    totalMs: 1500000,
    remainingMs: 1500000,
    isRunning: false,
    runStatus: 'READY',
    muted: false,
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    goal: 4,
    date: todayKey(),
    focusedMs: 0,
    sessions: 0
  };

  let endTime = 0, lastFrame = 0, shownRatio = 1, saveAccum = 0;
  let fills = [];
  let fitScale = 1;

  /* ---------- storage ---------- */
  function load() {
    try {
      const cfg = JSON.parse(localStorage.getItem(CFG_KEY));
      if (cfg) {
        Object.keys(state.durations).forEach((k) => {
          const v = Number(cfg.durations && cfg.durations[k]);
          if (v >= 1 && v <= MAX_SECS) state.durations[k] = Math.round(v);
        });
        state.muted = !!cfg.muted;
        if (cfg.theme === 'dark' || cfg.theme === 'light') state.theme = cfg.theme;
        if (Number.isFinite(cfg.sessionGoal)) state.goal = Math.max(1, Math.min(12, cfg.sessionGoal));
      }
      const trk = JSON.parse(localStorage.getItem(TRK_KEY));
      if (trk && trk.date === state.date) {
        state.focusedMs = Number(trk.focusedMs) || 0;
        state.sessions = Number(trk.completedSessions) || 0;
      }
    } catch (_) {}
    state.totalMs = state.remainingMs = state.durations.focus * 1000;
  }

  function saveConfig() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({
        durations: state.durations, muted: state.muted,
        theme: state.theme, sessionGoal: state.goal
      }));
    } catch (_) {}
  }

  function rollDay() {
    if (state.date === todayKey()) return;
    state.date = todayKey();
    state.focusedMs = 0;
    state.sessions = 0;
  }

  function saveTracker() {
    rollDay();
    try {
      localStorage.setItem(TRK_KEY, JSON.stringify({
        date: state.date, focusedMs: Math.round(state.focusedMs), completedSessions: state.sessions
      }));
    } catch (_) {}
  }

  function announce(msg) {
    const el = $('srAnnouncer');
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 30);
  }

  /* ---------- audio ---------- */
  let audioCtx = null, master = null, melodyBus = null;

  function unlockAudio() {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        master = audioCtx.createDynamicsCompressor();
        master.connect(audioCtx.destination);
      }
      if (audioCtx.state !== 'running') audioCtx.resume();
    } catch (_) {}
  }

  function bell(freq, delay, dur, peak, out = master) {
    if (!audioCtx || !out) return;
    const t = audioCtx.currentTime + 0.03 + delay;
    [[1, peak], [2, peak * 0.12]].forEach(([mult, level]) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq * mult;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.06);
      gain.gain.setTargetAtTime(0, t + 0.06, dur / 5);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + dur * 1.5);
    });
  }

  function click() {
    if (state.muted) return;
    unlockAudio();
    bell(190, 0, 0.08, 0.07);
  }

  function melody(reward = false) {
    if (state.muted) return;
    unlockAudio();
    if (!audioCtx) return;
    melodyBus = audioCtx.createGain();
    melodyBus.connect(master);
    [[523.25, 0], [659.25, 0.28], [783.99, 0.56], [1046.5, 0.84],
     [659.25, 1.5], [783.99, 1.5], [1046.5, 1.5]]
      .forEach(([f, d]) => bell(f, d, 1.6, 0.18, melodyBus));
    if (reward) [[1318.5, 2.2], [1568, 2.4], [2093, 2.6]]
      .forEach(([f, d]) => bell(f, d, 1.4, 0.12, melodyBus));
  }

  /* ---------- theme ---------- */
  const knob = { p: 0, target: 0, id: null, x: 0, start: 0, moved: false };

  function syncAttributes() {
    root.dataset.theme = state.theme;
    root.dataset.mode = state.mode;
    slider.setAttribute('aria-checked', state.theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    const icon = $('favicon');
    const href = `icons/Quietude_logo_circle_${state.theme}.png`;
    if (icon && icon.getAttribute('href') !== href) icon.setAttribute('href', href);
  }

  function drawKnob() {
    const p = knob.p;
    $('themeKnob').style.transform = `translateX(${p * TRAVEL}px)`;
    $('knobSun').style.opacity = 1 - p;
    $('knobSun').style.transform = `rotate(${p * 85}deg)`;
    $('knobMoon').style.opacity = p;
    $('knobMoon').style.transform = `rotate(${(p - 1) * 85}deg)`;
  }

  function setTheme(theme) {
    knob.target = theme === 'dark' ? 1 : 0;
    if (theme === state.theme) return;
    state.theme = theme;
    syncAttributes();
    saveConfig();
    click();
    announce(`${theme === 'dark' ? 'Dark' : 'Light'} mode enabled.`);
  }

  const toggleTheme = () => setTheme(state.theme === 'dark' ? 'light' : 'dark');

  slider.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    unlockAudio();
    slider.setPointerCapture(e.pointerId);
    Object.assign(knob, { id: e.pointerId, x: e.clientX, start: knob.p, moved: false });
    slider.classList.add('is-dragging');
  });

  slider.addEventListener('pointermove', (e) => {
    if (e.pointerId !== knob.id) return;
    const dx = (e.clientX - knob.x) / fitScale; // screen px -> design px
    if (Math.abs(dx) >= 5) knob.moved = true;
    if (!knob.moved) return;
    knob.p = Math.max(0, Math.min(1, knob.start + dx / TRAVEL));
    drawKnob();
  });

  function endDrag(e) {
    if (e.pointerId !== knob.id) return;
    knob.id = null;
    slider.classList.remove('is-dragging');
    if (e.type === 'pointercancel') return;
    if (knob.moved) setTheme(knob.p >= 0.5 ? 'dark' : 'light');
    else toggleTheme();
  }
  slider.addEventListener('pointerup', endDrag);
  slider.addEventListener('pointercancel', endDrag);
  slider.addEventListener('click', (e) => { if (e.detail === 0) toggleTheme(); });
  slider.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); setTheme('light'); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setTheme('dark'); }
  });

  /* ---------- rendering ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const secsLeft = () => Math.ceil(state.remainingMs / 1000);
  const clock = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

  function buildTicks() {
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const a = (i * 6 - 90) * Math.PI / 180;
      const outer = major ? 137.8 : 135.5;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', C + 132.5 * Math.cos(a));
      line.setAttribute('y1', C + 132.5 * Math.sin(a));
      line.setAttribute('x2', C + outer * Math.cos(a));
      line.setAttribute('y2', C + outer * Math.sin(a));
      line.setAttribute('stroke', major ? 'var(--tick-major)' : 'var(--tick-minor)');
      $('dialTicksGroup').appendChild(line);
    }
  }

  function drawRing(ratio) {
    const r = Math.max(0, Math.min(1, ratio));
    const vis = r > 0.001 ? 'visible' : 'hidden';
    [$('ringMainArc'), $('ringGlowArc')].forEach((arc) => {
      arc.style.strokeDasharray = CIRC;
      arc.style.strokeDashoffset = CIRC * (1 - r);
      arc.style.visibility = vis;
    });
    const a = (r * 360 - 90) * Math.PI / 180;
    [$('ringTipHalo'), $('ringTipBead')].forEach((dot) => {
      dot.setAttribute('cx', C + R * Math.cos(a));
      dot.setAttribute('cy', C + R * Math.sin(a));
    });
    $('ringTipGroup').style.visibility = vis;
  }

  function buildCapsules() {
    const cols = state.goal <= 6 ? state.goal : Math.ceil(state.goal / 2);
    capsules.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    capsules.setAttribute('aria-valuemax', state.goal);
    capsules.innerHTML = '<div class="capsule-track"><div class="capsule-fill"></div></div>'.repeat(state.goal);
    fills = [...capsules.querySelectorAll('.capsule-fill')];
  }

  // Long break after every full set of `goal` sessions, otherwise a short one.
  const setDone = () => state.sessions > 0 && state.sessions % state.goal === 0;
  function nextMode() {
    if (state.mode !== 'focus') return 'focus';
    return setDone() ? 'longBreak' : 'shortBreak';
  }

  function renderTracker() {
    rollDay();
    const { goal, sessions, mode, isRunning, runStatus } = state;
    const done = 1 - state.remainingMs / state.totalMs;
    const active = mode === 'focus' && (isRunning || runStatus === 'PAUSED');
    const bonus = Math.max(0, sessions - goal);

    fills.forEach((el, i) => {
      el.dataset.target = i < sessions ? 100 : (i === sessions && active ? done * 100 : 0);
      el.classList.toggle('is-bonus', i < bonus);
    });
    capsules.setAttribute('aria-valuenow', Math.min(sessions, goal));
    const pill = $('sessionsCountPill');
    pill.textContent = `${sessions} / ${goal}`;
    pill.classList.toggle('is-reached', sessions >= goal);
    const f = Math.floor(state.focusedMs / 1000);
    $('focusedReadout').textContent = f >= 3600
      ? `${Math.floor(f / 3600)}h ${pad(Math.floor(f % 3600 / 60))}m`
      : `${Math.floor(f / 60)}m ${pad(f % 60)}s`;
    $('trackerLed').classList.toggle('is-lit', isRunning || sessions >= goal);
    $('cycleStatusReadout').textContent =
      isRunning && mode === 'focus'
        ? `${sessions >= goal ? `Bonus ${bonus + 1}` : `Session ${sessions + 1}`} · ${Math.floor(done * 100)}%`
      : isRunning ? `${MODES[mode].name} active`
      : bonus ? `+${bonus} bonus ✦`
      : sessions === goal ? 'Goal reached ✦'
      : `${goal - sessions} to go`;
  }

  function renderDial() {
    const s = secsLeft();
    const m = pad(Math.floor(s / 60));
    if (document.activeElement !== minInput) {
      minInput.value = m;
      minInput.classList.toggle('minutes-wide', m.length > 2);
    }
    if (document.activeElement !== secInput) secInput.value = pad(s % 60);
    $('targetLabel').textContent = `Target ${clock(Math.round(state.totalMs / 1000))}`;

    const lit = state.isRunning || state.runStatus === 'COMPLETE';
    $('statusText').textContent = state.isRunning ? MODES[state.mode].run : state.runStatus;
    $('statusBadge').classList.toggle('is-active', lit);
    $('statusLed').classList.toggle('is-lit', lit);
    document.title = state.isRunning ? `${clock(s)} · ${MODES[state.mode].name}` : APP_NAME;
  }

  function render() {
    syncAttributes();
    modeBtns.forEach((btn) => {
      const on = btn.dataset.mode === state.mode;
      btn.classList.toggle('is-latched', on);
      btn.setAttribute('aria-selected', on);
      btn.tabIndex = on ? 0 : -1;
      btn.querySelector('.mode-dot').classList.toggle('is-lit', on);
    });
    presetBtns.forEach((btn) => {
      btn.classList.toggle('is-latched', !state.isRunning && Number(btn.dataset.secs) * 1000 === state.totalMs);
    });

    startBtn.classList.toggle('is-latched', state.isRunning);
    $('iconPlay').style.display = state.isRunning ? 'none' : 'block';
    $('iconPause').style.display = state.isRunning ? 'block' : 'none';
    const label = state.isRunning ? 'Pause'
      : state.runStatus === 'PAUSED' ? 'Resume'
      : state.runStatus === 'COMPLETE' ? { focus: 'Start Focus', shortBreak: 'Start Break', longBreak: 'Long Break' }[nextMode()]
      : 'Start';
    $('startPauseText').textContent = label;
    startBtn.setAttribute('aria-label', label);

    $('muteBtn').classList.toggle('is-latched', state.muted);
    $('muteBtn').setAttribute('aria-pressed', state.muted);
    $('iconSpeakerOn').style.display = state.muted ? 'none' : 'block';
    $('iconSpeakerOff').style.display = state.muted ? 'block' : 'none';

    renderDial();
    renderTracker();
  }

  /* ---------- timer ---------- */
  function tick() {
    if (!state.isRunning) return;
    const left = Math.max(0, endTime - Date.now());
    const used = Math.max(0, state.remainingMs - left);
    state.remainingMs = left;
    if (state.mode === 'focus') {
      state.focusedMs += used;
      saveAccum += used;
      if (saveAccum >= 1000) { saveAccum = 0; saveTracker(); }
    }
    renderDial();
    renderTracker();
    if (left <= 0) complete();
  }

  function pulse(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function complete() {
    state.isRunning = false;
    state.runStatus = 'COMPLETE';
    if (state.mode === 'focus') state.sessions += 1;
    saveTracker();
    const reward = state.mode === 'focus' && setDone();
    melody(reward);
    pulse($('dialContainer'), 'is-complete-pulse');
    if (reward) pulse(document.querySelector('.tracker-card'), 'is-celebrate');
    announce(`${MODES[state.mode].name} complete!`);
    render();
  }

  function start() {
    unlockAudio();
    click();
    if (state.runStatus === 'COMPLETE') {
      state.mode = nextMode();
      state.totalMs = state.remainingMs = state.durations[state.mode] * 1000;
    }
    if (state.remainingMs <= 0) state.totalMs = state.remainingMs = state.durations[state.mode] * 1000;
    state.isRunning = true;
    state.runStatus = 'RUNNING';
    endTime = Date.now() + state.remainingMs;
    render();
    announce(`${MODES[state.mode].name} timer started.`);
  }

  function pause() {
    tick();
    if (!state.isRunning) return;
    state.isRunning = false;
    state.runStatus = 'PAUSED';
    saveTracker();
    render();
  }

  function reset(mode = state.mode) {
    click();
    state.mode = mode;
    state.isRunning = false;
    state.runStatus = 'READY';
    state.totalMs = state.remainingMs = state.durations[mode] * 1000;
    saveTracker();
    render();
  }

  // Skipping an unfinished focus session earns no credit.
  function skip() {
    if (state.mode !== 'focus') return reset('focus');
    reset(state.runStatus === 'COMPLETE' ? nextMode() : 'shortBreak');
  }

  function setSeconds(secs) {
    const ms = Math.max(1, Math.min(MAX_SECS, secs)) * 1000;
    if (state.isRunning || state.runStatus === 'PAUSED') {
      state.remainingMs = ms;
      if (ms > state.totalMs) {
        state.totalMs = ms;
        state.durations[state.mode] = ms / 1000;
      }
      endTime = Date.now() + ms;
    } else {
      state.runStatus = 'READY';
      state.totalMs = state.remainingMs = ms;
      state.durations[state.mode] = ms / 1000;
    }
    saveConfig();
    render();
  }

  function step(delta) {
    click();
    tick();
    setSeconds(secsLeft() + delta);
  }

  function commitInput() {
    const m = Math.min(180, parseInt(minInput.value, 10) || 0);
    const s = Math.min(59, parseInt(secInput.value, 10) || 0);
    const value = m * 60 + s;
    if (!(state.runStatus === 'COMPLETE' && value === 0) && value !== secsLeft()) setSeconds(value);
    renderDial();
  }

  /* ---------- controls ---------- */
  [minInput, secInput].forEach((input) => {
    const unit = input === minInput ? 60 : 1;
    const nudge = (dir) => { input.blur(); step(dir * unit); };
    input.addEventListener('focus', () => {
      if (state.isRunning) pause();
      setTimeout(() => input.select(), 0);
    });
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); });
    input.addEventListener('blur', commitInput);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        nudge(e.key === 'ArrowUp' ? 1 : -1);
        input.focus();
      }
    });
    input.addEventListener('wheel', (e) => {
      if (document.activeElement !== input) return;
      e.preventDefault();
      nudge(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  });

  [['minDownBtn', -60], ['minUpBtn', 60], ['secDownBtn', -1], ['secUpBtn', 1]].forEach(([id, delta]) => {
    const btn = $(id);
    let wait = null, repeat = null;
    const stop = () => { clearTimeout(wait); clearInterval(repeat); };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      stop();
      const amount = e.shiftKey ? delta * 5 : delta;
      step(amount);
      wait = setTimeout(() => { repeat = setInterval(() => step(amount), 80); }, 340);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => btn.addEventListener(t, stop));
    btn.addEventListener('click', (e) => { if (e.detail === 0) step(delta); });
  });

  presetBtns.forEach((btn) => btn.addEventListener('click', () => {
    reset();
    setSeconds(Number(btn.dataset.secs));
  }));

  modeBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => { if (btn.dataset.mode !== state.mode) reset(btn.dataset.mode); });
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const next = modeBtns[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
      next.focus();
      reset(next.dataset.mode);
    });
  });

  startBtn.addEventListener('click', () => (state.isRunning ? pause() : start()));
  $('resetBtn').addEventListener('click', () => reset());
  $('skipBtn').addEventListener('click', skip);

  $('muteBtn').addEventListener('click', () => {
    state.muted = !state.muted;
    saveConfig();
    render();
    if (state.muted) {
      if (melodyBus) melodyBus.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    } else {
      unlockAudio();
      bell(659.25, 0, 0.5, 0.18);
    }
  });

  function changeGoal(delta) {
    click();
    state.goal = Math.max(1, Math.min(12, state.goal + delta));
    saveConfig();
    buildCapsules();
    renderTracker();
    fitScreen(); // more than 6 sessions adds a second row
  }
  $('goalDownBtn').addEventListener('click', () => changeGoal(-1));
  $('goalUpBtn').addEventListener('click', () => changeGoal(1));
  $('clearTrackerBtn').addEventListener('click', () => {
    click();
    state.focusedMs = 0;
    state.sessions = 0;
    saveTracker();
    renderTracker();
  });

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && tag !== 'BUTTON') {
      e.preventDefault();
      state.isRunning ? pause() : start();
    } else if (e.key.toLowerCase() === 'r') {
      reset();
    }
  });

  /* ---------- fit to screen (no scrolling on any ratio) ---------- */
  const shell = document.querySelector('.app-shell');
  const LAYOUTS = ['tall', 'wide', 'strip'];

  function fitScreen() {
    const availW = document.body.clientWidth;
    const availH = document.body.clientHeight;
    if (!availW || !availH) return;

    // Try each layout at its natural size and keep the one that can be drawn largest.
    shell.style.width = shell.style.height = '';
    let best = null;
    LAYOUTS.forEach((name) => {
      shell.dataset.layout = name;
      const w = shell.offsetWidth, h = shell.offsetHeight;
      const scale = Math.min(availW / w, availH / h);
      if (!best || scale > best.scale) best = { name, scale, w, h };
    });

    shell.dataset.layout = best.name;
    fitScale = best.scale;
    // Use a little of any spare room for breathing space between sections.
    shell.style.width = `${Math.min(availW / fitScale, best.w * 1.08)}px`;
    shell.style.height = `${Math.min(availH / fitScale, best.h * 1.15)}px`;
    shell.style.setProperty('--fit', fitScale);
  }

  // An on-screen keyboard shrinks the page; don't shrink the whole app while typing.
  let lastWidth = 0;
  window.addEventListener('resize', () => {
    const typing = document.activeElement === minInput || document.activeElement === secInput;
    if (typing && window.innerWidth === lastWidth && matchMedia('(pointer: coarse)').matches) return;
    lastWidth = window.innerWidth;
    fitScreen();
  });
  [minInput, secInput].forEach((input) => input.addEventListener('blur', () => setTimeout(fitScreen, 250)));

  /* ---------- animation loop ---------- */
  function frame(now) {
    const dt = lastFrame ? Math.min(now - lastFrame, 50) : 16;
    lastFrame = now;
    tick();

    const ease = 1 - Math.exp(-dt * 0.015);
    shownRatio += (state.remainingMs / state.totalMs - shownRatio) * ease;
    drawRing(shownRatio);

    fills.forEach((el) => {
      const target = Number(el.dataset.target) || 0;
      let shown = Number(el.dataset.shown) || 0;
      shown += (target - shown) * ease;
      el.dataset.shown = shown;
      el.style.width = `${shown}%`;
    });

    if (knob.id === null && knob.p !== knob.target) {
      knob.p += (knob.target - knob.p) * ease;
      if (Math.abs(knob.target - knob.p) < 0.002) knob.p = knob.target;
      drawKnob();
    }
    requestAnimationFrame(frame);
  }

  setInterval(tick, 250);
  load();
  knob.p = knob.target = state.theme === 'dark' ? 1 : 0;
  drawKnob();
  buildTicks();
  buildCapsules();
  render();
  lastWidth = window.innerWidth;
  fitScreen();
  if (document.fonts) document.fonts.ready.then(fitScreen);
  requestAnimationFrame(frame);
})();
