/* ==========================================================
   Break Control Babes - script.js
   Sections:
   1. ASSETS (all your file paths live here)
   2. Small helpers + saved settings
   3. Themes
   4. Screens + dock
   5. Sounds (alarm, preview, applause)
   6. Wake lock
   6c. Keep-alive (break alert while you are in other apps)
   6b. Break notifications
   7. Timer / session logic
   8. Ambient particles (a different look for each theme)
   8b. Tutorial modal + keyboard shortcuts
   8c. Break-end chime
   8d. Wrap-up confetti burst
   8e. Cursor trail
   9. Start-up
   ========================================================== */
'use strict';

/* ---------- 1. ASSETS ----------
   Put the files in an "assets" folder next to index.html.
   file() turns spaces into %20 so the URLs are safe on GitHub Pages.
   Names are case-sensitive on GitHub Pages, so keep them exactly the same. */
const ASSET_DIR = './assets/';
const file = (name) => ASSET_DIR + encodeURIComponent(name);

const ASSETS = {
  penguin:  file('Penguins Of Madagascar Hello GIF.gif'),
  hydrate:  file('Stay Hydrated Drink Water GIF by VeeFriends.gif'),
  bye:      file('Bye Bye Goodbye GIF.gif'),
  applause: file('applause sound.mp3'),
  sounds: {
    fountain:  { label: 'Fountain',        src: file('fountain.mp3') },
    ghostBell: { label: 'Ghost Bell',      src: file('ghost bell sound.mp3') },
    timer:     { label: 'Timer Terminer',  src: file('Timer terminer.mp3') }
  }
};

const APP_TITLE = 'Break Control Babes';
const ALARM_MAX_MS = 30000; // alarm + vibration stop after exactly 30 seconds

/* ---------- 2. Helpers + saved settings ---------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Re-draw Lucide icons (needed after we change any button's inner HTML)
const refreshIcons = () => { if (window.lucide) window.lucide.createIcons(); };

// localStorage can fail in private mode, so everything is wrapped in try/catch
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem('bcb_' + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('bcb_' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }
};

const waterLabel = (n) => `${n} ${n === 1 ? 'glass' : 'glasses'} of water`;
const pad = (n) => String(n).padStart(2, '0');

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function formatDuration(totalSeconds) {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${pad(m)} min`;
  if (m > 0) return sec ? `${m} min ${pad(sec)} s` : `${m} min`;
  return `${sec} sec`;
}

/* ---------- 3. Themes ---------- */
const THEMES = [
  { key: 'rose',     name: 'Velvet Rose',        meta: '#4B0F1E', swatch: 'linear-gradient(135deg,#4B0F1E,#CC5671)' },
  { key: 'amber',    name: 'Candlelight Amber',  meta: '#2B0B0D', swatch: 'linear-gradient(135deg,#59171B,#FED7B8)' },
  { key: 'midnight', name: 'Midnight Hourglass', meta: '#05070A', swatch: 'linear-gradient(135deg,#05070A,#38BDF8)' },
  { key: 'cream',    name: 'Cream Skyfall',      meta: '#FFCDCD', swatch: 'linear-gradient(135deg,#FFCDCD,#5C70A4)' }
];

let currentTheme = 'amber';
const themeBtn  = $('#themeBtn');
const themeMenu = $('#themeMenu');

function buildThemeMenu() {
  themeMenu.innerHTML = THEMES.map((t) => `
    <li role="none">
      <button type="button" role="menuitemradio" data-theme-key="${t.key}" aria-checked="false">
        <span class="swatch" style="background:${t.swatch}"></span>
        <span>${t.name}</span>
        <i data-lucide="check" class="check"></i>
      </button>
    </li>`).join('');
  refreshIcons();
}

function applyTheme(key) {
  const theme = THEMES.find((t) => t.key === key) || THEMES[0];
  currentTheme = theme.key;
  document.documentElement.dataset.theme = theme.key;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.meta);
  $$('#themeMenu button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeKey === theme.key)));
  store.set('theme', theme.key);
  syncMotes();
}

function setMenu(open) {
  themeMenu.classList.toggle('open', open);
  themeBtn.setAttribute('aria-expanded', String(open));
}

themeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setMenu(!themeMenu.classList.contains('open'));
});
themeMenu.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-theme-key]');
  if (!btn) return;
  applyTheme(btn.dataset.themeKey);
  setMenu(false);
});
document.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

/* ---------- 4. Screens + dock ---------- */
const dock = $('#dock');
const screens = $$('.screen');

// A sliding pill behind the active dock button
const dockPill = document.createElement('span');
dockPill.className = 'dock-pill';
dock.prepend(dockPill);

function moveDockPill() {
  const active = $('.dock-btn.is-active');
  if (!active) return;
  dockPill.style.width = active.offsetWidth + 'px';
  dockPill.style.transform = `translateX(${active.offsetLeft}px)`;
}

// App state (one object so it is easy to follow)
const S = {
  phase: 'idle',      // idle | focus | break | done
  running: false,     // is the focus countdown ticking?
  intervalSec: 1200,  // chosen interval
  totalSec: 0,        // total session length in focus seconds (0 = open-ended)
  focusDone: 0,       // focus seconds already completed
  curLen: 0,          // length of the current interval
  remaining: 0,       // seconds left in the current interval
  endAt: 0,           // timestamp when the interval ends (keeps time accurate)
  water: 0,
  screen: 'home',
  muteId: null,
  vibId: null
};

// Pages glide vertically: fx.js parks every waiting screen above/below (--fy) and style.css
// animates it with `translate`. The glide length lives in ONE place: --glide in style.css.
const readMs = (name, fallback) => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return v > 0 ? v : fallback;
};
const GLIDE_MS = readMs('--glide', 800);

function show(name) {
  const prevName = S.screen;
  S.screen = name;
  document.body.dataset.screen = name; // lets the CSS react to the current screen
  screens.forEach((el) => {
    const key = el.dataset.screen;
    const active = key === name;
    if (!active && key === prevName) {
      // Outgoing: keep its size while it glides away, then let it collapse
      clearTimeout(el._leaveT);
      el.classList.add('is-leaving');
      el._leaveT = setTimeout(() => el.classList.remove('is-leaving'), GLIDE_MS + 50);
    } else if (active) {
      clearTimeout(el._leaveT);
      el.classList.remove('is-leaving');
    }
    el.classList.toggle('is-active', active);
    el.inert = !active; // keeps hidden screens out of tab order / screen readers
  });
  dock.classList.toggle('is-hidden', name === 'bye');
  $$('.dock-btn').forEach((b) => {
    const which = name === 'home' ? 'home' : name === 'settings' ? 'settings' : 'studio';
    b.classList.toggle('is-active', b.dataset.dock === which);
  });
  moveDockPill(); // after the active button is updated, so the pill slides to it
  if (name !== 'settings') stopPreview();
  // Instant, not smooth: a smooth scroll runs for ~0.5s while the page is gliding and the
  // next wheel/touch event cancels or fights it, which felt like the page "stuck".
  window.scrollTo(0, 0);
}

function timerScreenName() {
  if (S.phase === 'focus') return 'active';
  if (S.phase === 'break') return 'break';
  return 'start';
}

$$('.dock-btn').forEach((b) => b.addEventListener('click', () => {
  const target = b.dataset.dock;
  show(target === 'home' ? 'home' : target === 'settings' ? 'settings' : timerScreenName());
}));

/* ---------- 5. Sounds ---------- */
const alarm    = new Audio();
const preview  = new Audio();
const applause = new Audio(ASSETS.applause);
alarm.preload = 'auto';
applause.preload = 'auto';

let selectedSound = store.get('sound', 'fountain');
if (!ASSETS.sounds[selectedSound]) selectedSound = 'fountain';
let previewKey = null;

// Mobile browsers only allow sound after a tap. We "unlock" the audio
// elements silently when Start Session is tapped so the break alarm can play later.
function unlockAudio() {
  [[alarm, ASSETS.sounds[selectedSound].src], [applause, ASSETS.applause]].forEach(([a, src]) => {
    try {
      if (!a.src || !a.src.endsWith(src.replace('./', ''))) a.src = src;
      a.muted = true;
      const p = a.play();
      if (p && p.then) {
        p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; })
         .catch(() => { a.muted = false; });
      }
    } catch (e) { a.muted = false; }
  });
}

function startAlarm() {
  stopAlarm();
  alarm.src = ASSETS.sounds[selectedSound].src;
  alarm.loop = true;
  alarm.currentTime = 0;
  alarm.muted = false;
  const p = alarm.play();
  if (p && p.catch) p.catch(() => { /* blocked by browser: the visual break still shows */ });

  if (navigator.vibrate) {
    navigator.vibrate([500, 250, 500]);
    S.vibId = setInterval(() => navigator.vibrate([500, 250, 500]), 1500);
  }
  // Auto-mute after exactly 30 seconds; the break screen stays open
  S.muteId = setTimeout(stopAlarm, ALARM_MAX_MS);
}

function stopAlarm() {
  clearTimeout(S.muteId);
  clearInterval(S.vibId);
  S.muteId = null;
  S.vibId = null;
  alarm.pause();
  if (navigator.vibrate) navigator.vibrate(0);
}

function stopPreview() {
  preview.pause();
  previewKey = null;
  $$('.sound-preview').forEach((b) => {
    b.classList.remove('playing');
    b.innerHTML = '<i data-lucide="play"></i>';
  });
  refreshIcons();
}

function buildSoundList() {
  const list = $('#soundList');
  list.innerHTML = Object.entries(ASSETS.sounds).map(([key, s]) => `
    <div class="sound">
      <button type="button" class="sound-select" role="radio" data-sound="${key}" aria-checked="${key === selectedSound}">
        <i data-lucide="music"></i><span>${s.label}</span><i data-lucide="check" class="check"></i>
      </button>
      <button type="button" class="sound-preview" data-preview="${key}" aria-label="Preview ${s.label}">
        <i data-lucide="play"></i>
      </button>
    </div>`).join('');
  refreshIcons();

  list.addEventListener('click', (e) => {
    const sel = e.target.closest('.sound-select');
    const prev = e.target.closest('.sound-preview');
    if (sel) {
      selectedSound = sel.dataset.sound;
      store.set('sound', selectedSound);
      $$('.sound-select').forEach((b) => b.setAttribute('aria-checked', String(b === sel)));
    }
    if (prev) {
      const key = prev.dataset.preview;
      const wasPlaying = previewKey === key;
      stopPreview();
      if (!wasPlaying) {
        preview.src = ASSETS.sounds[key].src;
        preview.currentTime = 0;
        preview.play().catch(() => {});
        previewKey = key;
        prev.classList.add('playing');
        prev.innerHTML = '<i data-lucide="square"></i>';
        refreshIcons();
      }
    }
  });
  preview.addEventListener('ended', stopPreview);
}

/* ---------- 6. Wake lock (keeps the screen on during a session) ---------- */
let wakeLock = null;

async function requestWake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { /* not supported or denied: no problem */ }
}

function releaseWake() {
  if (wakeLock) wakeLock.release().catch(() => {});
  wakeLock = null;
}

/* ---------- 6c. Keep-alive: lets the break alert fire while you are in other apps ----------
   Android freezes a web page once you leave it, so the timer can never ring. Playing a
   near-silent looping sound tells the phone the app is "playing media", so it keeps running. */
const keepAlive = new Audio();
keepAlive.loop = true;
let keepAliveUrl = null;

function makeQuietWavUrl() {
  const rate = 8000, n = rate;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, i % 80 < 40 ? 127 : 129); // far too quiet to hear
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function startKeepAlive() {
  try {
    if (!keepAliveUrl) { keepAliveUrl = makeQuietWavUrl(); keepAlive.src = keepAliveUrl; }
    const p = keepAlive.play();
    if (p && p.catch) p.catch(() => {});
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Focus session running', artist: APP_TITLE });
      // Stops a tap on the media notification's pause button from switching the keep-alive off
      navigator.mediaSession.setActionHandler('pause', () => { keepAlive.play().catch(() => {}); });
    }
  } catch (e) { /* ignore */ }
}
function stopKeepAlive() { try { keepAlive.pause(); } catch (e) { /* ignore */ } }

// The browser drops the wake lock when you leave the tab, so ask again on return
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (S.phase === 'focus' || S.phase === 'break') requestWake();
    clearBreakNotification();
    tick();
  }
});

/* ---------- 6b. Break notifications ----------
   Shows a notification only if the break starts while the app is in the
   background. We use the service worker to show it because Android Chrome
   does not allow notifications straight from the page. */
const notifyToggle = $('#notifyToggle');
const notifyHint   = $('#notifyHint');
const NOTIFY_TAG   = 'bcb-break';
// Buzz 500 ms, pause 250 ms, repeated to last as long as the alarm (30 s).
// This is how the phone vibrates while the app is in the background.
const BREAK_VIBRATION = Array.from(
  { length: Math.floor(ALARM_MAX_MS / 750) },
  () => [500, 250]
).flat();
let notifyOn = store.get('notify', true);

const notifySupported = () => 'Notification' in window;

function updateNotifyUI() {
  const perm = notifySupported() ? Notification.permission : 'unsupported';
  notifyToggle.setAttribute('aria-checked', String(notifyOn && perm !== 'denied' && perm !== 'unsupported'));
  if (perm === 'denied') {
    notifyHint.textContent = 'Blocked. Allow notifications for this site in your browser settings.';
  } else if (perm === 'unsupported') {
    notifyHint.textContent = 'Notifications are not supported in this browser.';
  } else {
    notifyHint.textContent = 'A notice appears if the break starts while you are in another app.';
  }
}

// Asks at most ONCE on its own (right after the first Start Session tap), so restarting the app
// never nags again. If you dismissed the prompt, flip the switch in Audio to be asked again.
async function askNotifyPermission(force = false) {
  const alreadyAsked = store.get('notifyAsked', false);
  if (notifySupported() && Notification.permission === 'default' && (force || !alreadyAsked)) {
    store.set('notifyAsked', true);
    try { await Notification.requestPermission(); } catch (e) { /* ignore */ }
  }
  updateNotifyUI();
}

notifyToggle.addEventListener('click', async () => {
  notifyOn = !notifyOn;
  store.set('notify', notifyOn);
  if (notifyOn) await askNotifyPermission(true); // you tapped the switch, so asking again is welcome
  updateNotifyUI();
});

async function showBreakNotification() {
  if (!notifyOn || !notifySupported() || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return; // the screen already shows the break
  const options = {
    body: 'On break — come back soon babygurl',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: NOTIFY_TAG,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: BREAK_VIBRATION,
    actions: [
      { action: 'end-break',   title: 'End break' },
      { action: 'end-session', title: 'End session' }
    ]
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.showNotification(APP_TITLE, options); return; }
    }
    new Notification(APP_TITLE, options); // fallback for desktop / no service worker
  } catch (e) { /* ignore */ }
}

// Buttons on the notification arrive here (sent by sw.js), so they work without opening the app
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type !== 'bcb-action') return;
    if (d.action === 'end-break' && S.phase === 'break') endBreak();
    else if (d.action === 'end-session' && (S.phase === 'break' || S.phase === 'focus')) endSession();
  });
}

async function clearBreakNotification() {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    const list = await reg.getNotifications({ tag: NOTIFY_TAG });
    list.forEach((n) => n.close());
  } catch (e) { /* ignore */ }
}

/* ---------- 7. Timer / session logic ---------- */
const intervalInput = $('#intervalInput');
const sessionInput  = $('#sessionInput');
const breakInput    = $('#breakInput');
const breakBadge    = $('#breakBadge');
const breakLeft     = $('#breakLeft');
const timeText   = $('#timeText');
const phaseText  = $('#phaseText');
const ringProg   = $('#ringProg');
const pauseBtn   = $('#pauseBtn');
const RING_LEN   = 2 * Math.PI * 112;

// Theme scenes (candle in Amber, hourglass in Midnight)
const dialEl      = $('#dial');
const candleGroup = $('#candleGroup');
const sandTop     = $('#sandTop');
const sandBottom  = $('#sandBottom');
const CANDLE_DROP = 104; // how far the candle sinks by the end of an interval

// frac = 1 at the start of an interval, 0 at the end
function renderScenes(frac) {
  candleGroup.style.transform = `translateY(${(1 - frac) * CANDLE_DROP}px)`;
  sandTop.style.transform     = `translateY(${(1 - frac) * 62}px)`;
  sandBottom.style.transform  = `translateY(${frac * 58}px)`;
  dialEl.dataset.running = String(S.running && frac > 0);
}
ringProg.style.strokeDasharray = RING_LEN;

function setBtn(btn, icon, label) {
  btn.innerHTML = `<i data-lucide="${icon}"></i><span>${label}</span>`;
  refreshIcons();
}

function renderWater() {
  $$('.water-text').forEach((el) => { el.textContent = waterLabel(S.water); });
}

function renderTimer() {
  timeText.textContent = formatClock(S.remaining);
  const frac = S.curLen > 0 ? S.remaining / S.curLen : 0;
  ringProg.style.strokeDashoffset = RING_LEN * (1 - frac);
  phaseText.textContent = S.running ? 'Focus' : 'Paused';
  renderScenes(frac);

  if (S.phase === 'focus') {
    document.title = `${formatClock(S.remaining)} - ${APP_TITLE}`;
  } else if (S.phase === 'break') {
    document.title = `On break - ${APP_TITLE}`;
  } else {
    document.title = APP_TITLE;
  }
}

function startInterval() {
  // If a total session length is set, the last interval is shortened to fit
  S.curLen = S.totalSec ? Math.min(S.intervalSec, S.totalSec - S.focusDone) : S.intervalSec;
  S.remaining = S.curLen;
  S.endAt = Date.now() + S.curLen * 1000;
  S.running = true;
  S.phase = 'focus';
  setBtn(pauseBtn, 'pause', 'Pause');
  renderTimer();
  show('active');
}

function startSession() {
  unlockAudio();
  startKeepAlive();
  stopPreview();

  if (notifyOn) askNotifyPermission(); // asks once, right after the tap

  const mins = parseFloat(intervalInput.value);
  // Any positive number works (0.083 min = 5 seconds). Empty or invalid falls back to 20.
  S.intervalSec = isFinite(mins) && mins > 0
    ? Math.max(1, Math.round(Math.min(mins, 240) * 60))
    : 20 * 60;
  intervalInput.value = +(S.intervalSec / 60).toFixed(3);

  const total = parseFloat(sessionInput.value);
  S.totalSec = isFinite(total) && total > 0 ? Math.round(total * 60) : 0; // empty = open-ended

  const brk = parseFloat(breakInput.value);
  S.breakSec = isFinite(brk) && brk > 0 ? Math.max(1, Math.round(Math.min(brk, 240) * 60)) : 0; // empty = open-ended
  S.breakEndAt = 0;
  primeChime(); // phones only allow sound after a tap

  S.focusDone = 0;
  S.water = 0;
  renderWater();
  requestWake();
  startInterval();
}

function onIntervalDone() {
  S.focusDone += S.curLen;
  S.running = false;
  if (S.totalSec && S.focusDone >= S.totalSec - 0.5) {
    finishSession();
  } else {
    startBreak();
  }
}

function startBreak() {
  S.phase = 'break';
  S.breakEndAt = S.breakSec ? Date.now() + S.breakSec * 1000 : 0; // 0 = open-ended
  renderBreakBadge();
  renderTimer();
  show('break');
  showBreakNotification();
  startAlarm();
}

// Optional break countdown. Blank duration = no badge, no timer: the break lasts until End Break.
function renderBreakBadge() {
  const timed = S.phase === 'break' && S.breakEndAt > 0;
  breakBadge.hidden = !timed;
  if (timed) breakLeft.textContent = `${formatClock((S.breakEndAt - Date.now()) / 1000)} left`;
}

function tickBreak() {
  if (!S.breakEndAt) return;
  const left = (S.breakEndAt - Date.now()) / 1000;
  if (left > 0) { renderBreakBadge(); return; }
  S.breakEndAt = 0;
  endBreak();   // stops the alarm and starts the next focus interval
  playChime();  // after the alarm is stopped, so the chime is heard on its own
}

function endBreak() {
  S.breakEndAt = 0;
  clearBreakNotification();
  stopAlarm();
  startInterval();
}

function togglePause() {
  if (S.phase !== 'focus') return;
  if (S.running) {
    S.remaining = Math.max(0, (S.endAt - Date.now()) / 1000);
    S.running = false;
    stopKeepAlive();
    setBtn(pauseBtn, 'play', 'Resume');
  } else {
    S.endAt = Date.now() + S.remaining * 1000;
    S.running = true;
    startKeepAlive();
    setBtn(pauseBtn, 'pause', 'Pause');
  }
  renderTimer();
}

// Reset = restart the current interval; the session keeps going
function resetInterval() {
  if (S.phase !== 'focus') return;
  S.remaining = S.curLen;
  S.endAt = Date.now() + S.curLen * 1000;
  S.running = true;
  startKeepAlive();
  setBtn(pauseBtn, 'pause', 'Pause');
  renderTimer();
}

function endSession() {
  if (S.phase === 'focus') {
    const left = S.running ? Math.max(0, (S.endAt - Date.now()) / 1000) : S.remaining;
    S.focusDone += Math.max(0, S.curLen - left); // count the part you actually focused
  }
  finishSession();
}

function finishSession() {
  S.phase = 'done';
  S.running = false;
  stopAlarm();
  releaseWake();
  stopKeepAlive();
  document.title = APP_TITLE;

  clearBreakNotification();
  $('#sumFocus').textContent = formatDuration(S.focusDone);
  $('#sumWater').textContent = `${S.water} ${S.water === 1 ? 'glass' : 'glasses'}`;
  show('bye');

  applause.loop = false;
  applause.currentTime = 0;
  if (document.visibilityState === 'visible') applause.play().catch(() => {}); // quiet when ended from the notification
  celebrate();
}

function backToStudio() {
  stopConfetti();
  applause.pause();
  applause.currentTime = 0;
  S.phase = 'idle';
  S.running = false;
  document.title = APP_TITLE;
  show('start');
}

function logWater() {
  S.water += 1;
  renderWater();
}

// Runs 4 times a second. It compares against the real clock (endAt),
// so the countdown stays accurate even if the phone throttles the page.
function tick() {
  if (S.phase === 'break') { tickBreak(); return; }
  if (S.phase !== 'focus' || !S.running) return;
  S.remaining = Math.max(0, (S.endAt - Date.now()) / 1000);
  renderTimer();
  if (S.remaining <= 0) onIntervalDone();
}

$('#startBtn').addEventListener('click', startSession);
$('#homeStartBtn').addEventListener('click', () => show(timerScreenName()));
pauseBtn.addEventListener('click', togglePause);
$('#resetBtn').addEventListener('click', resetInterval);
$('#endSessionBtn').addEventListener('click', endSession);
$('#waterPlus').addEventListener('click', logWater);
$('#breakWaterBtn').addEventListener('click', logWater);
$('#endBreakBtn').addEventListener('click', endBreak);
$('#backBtn').addEventListener('click', backToStudio);
setInterval(tick, 250);

// Desktop shortcut: press Space to pause or resume during a focus interval
document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (e.code !== 'Space' || tag === 'input' || tag === 'button') return;
  if (S.screen === 'active') { e.preventDefault(); togglePause(); }
});

/* ---------- 8. Ambient particles (a different look for each theme) ----------
   Amber: dust + passing yellow glitter   Rose: string lights switching on / off
   Midnight: blue jar lights pulsing + fireflies   Cream: drifting sakura petals */
const moteCanvas = $('#motes');
const mctx = moteCanvas.getContext('2d');
let motes = [];
let moteRaf = null;
let moteLast = 0;
let moteTheme = null;
let motionOn = true;
let moteW = window.innerWidth;
let moteH = window.innerHeight;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const TAU = Math.PI * 2;

// A soft round glow, drawn once per colour and then stamped (much cheaper than gradients every frame)
const glowCache = {};
function glowSprite(rgb) {
  if (glowCache[rgb]) return glowCache[rgb];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb}, 1)`);
  gr.addColorStop(0.35, `rgba(${rgb}, 0.42)`);
  gr.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (glowCache[rgb] = c);
}
function stamp(rgb, x, y, r, alpha) {
  if (alpha <= 0.01) return;
  mctx.globalAlpha = alpha;
  mctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  mctx.globalAlpha = 1;
}
// Smooth "light switch": 0 = off, 1 = on, with soft edges
function lightCycle(t, freq, ph, floor = 0) {
  const v = Math.sin((t / 1000) * freq * TAU + ph);
  const a = Math.min(1, Math.max(0, (v + 0.35) * 1.8));
  return floor + (1 - floor) * a * a * (3 - 2 * a);
}

function sizeMotes() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  moteW = window.innerWidth;
  moteH = window.innerHeight;
  moteCanvas.width = moteW * dpr;
  moteCanvas.height = moteH * dpr;
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* --- builders: what each theme is made of --- */
const makeDust = (n, rgb) => Array.from({ length: n }, () => ({
  k: 'dust', rgb, x: rnd(0, moteW), y: rnd(0, moteH), r: rnd(0.6, 2.3),
  vy: rnd(5, 15), vx: rnd(-4, 4), ph: rnd(0, TAU), tw: rnd(0.5, 1.7)
}));
const makeGlitter = (n) => Array.from({ length: n }, () => ({
  k: 'glitter', x: rnd(-60, moteW), y: rnd(0, moteH), s: rnd(1.3, 3.4),
  vx: rnd(20, 52), vy: rnd(-16, -3), ph: rnd(0, TAU), tw: rnd(1.4, 3.4)
}));
const makeBulbs = (n) => Array.from({ length: n }, () => ({
  k: 'bulb', fx: rnd(0.05, 0.95), fy: rnd(0.15, 0.92), r: rnd(14, 34),
  f: rnd(0.12, 0.38), ph: rnd(0, TAU), rgb: pick(['255,170,120', '255,196,150', '255,150,135'])
}));
// Where the lantern jars hang in the Midnight photo (as a fraction of the screen)
const JARS = [[0.62, 0.2, 54], [0.6, 0.31, 46], [0.52, 0.46, 28], [0.64, 0.54, 30], [0.9, 0.58, 60], [0.94, 0.1, 52], [0.43, 0.58, 26]];
const makeJars = () => JARS.map(([fx, fy, r]) => ({ k: 'jar', fx, fy, r, f: rnd(0.1, 0.26), ph: rnd(0, TAU) }));
const makeFlies = (n) => Array.from({ length: n }, () => ({
  k: 'fly', x: rnd(0, moteW), y: rnd(0, moteH), r: rnd(1.2, 3), vx: rnd(-6, 6), vy: rnd(-9, -2),
  ph: rnd(0, TAU), tw: rnd(0.6, 1.6)
}));
const makePetals = (n) => Array.from({ length: n }, () => ({
  k: 'petal', x: rnd(0, moteW * 1.15), y: rnd(-moteH * 0.1, moteH), s: rnd(5, 10),
  vy: rnd(22, 48), vx: -rnd(14, 34), sw: rnd(0, TAU), swf: rnd(0.6, 1.4),
  rot: rnd(0, TAU), vr: rnd(-1.4, 1.4), fl: rnd(0.8, 1.8),
  rgb: pick(['244,150,178', '255,176,196', '252,200,212'])
}));

function buildMotes(theme) {
  if (theme === 'amber')    return [...makeDust(34, '255,205,140'), ...makeGlitter(30)];
  if (theme === 'rose')     return [...makeBulbs(18), ...makeDust(16, '255,190,170')];
  if (theme === 'midnight') return [...makeJars(), ...makeFlies(24)];
  return makePetals(26); // cream
}

/* --- drawing: one small function per kind --- */
const DRAW = {
  dust(p, t, dt) {
    p.y -= p.vy * dt;
    p.x += (p.vx + Math.sin(t / 2000 + p.ph) * 5) * dt;
    if (p.y < -6) { p.y = moteH + 6; p.x = rnd(0, moteW); }
    const a = 0.2 + 0.45 * Math.pow(Math.sin((t / 1000) * p.tw + p.ph), 2);
    mctx.fillStyle = `rgba(${p.rgb}, ${a})`;
    mctx.beginPath();
    mctx.arc(p.x, p.y, p.r, 0, TAU);
    mctx.fill();
  },
  glitter(p, t, dt) {
    p.x += p.vx * dt;
    p.y += (p.vy + Math.sin(t / 900 + p.ph) * 8) * dt;
    if (p.x > moteW + 30 || p.y < -30) { p.x = -30; p.y = rnd(moteH * 0.1, moteH); }
    const a = Math.pow(Math.max(0, Math.sin((t / 1000) * p.tw + p.ph)), 2);
    stamp('255,222,110', p.x, p.y, p.s * 4, a * 0.85);
    if (p.s > 2.3 && a > 0.2) { // a little 4-point sparkle on the bigger ones
      const L = p.s * 2.4;
      mctx.strokeStyle = `rgba(255, 240, 170, ${a * 0.9})`;
      mctx.lineWidth = 0.8;
      mctx.beginPath();
      mctx.moveTo(p.x - L, p.y); mctx.lineTo(p.x + L, p.y);
      mctx.moveTo(p.x, p.y - L); mctx.lineTo(p.x, p.y + L);
      mctx.stroke();
    }
  },
  bulb(p, t) {
    stamp(p.rgb, p.fx * moteW, p.fy * moteH, p.r, lightCycle(t, p.f, p.ph) * 0.7);
  },
  jar(p, t) {
    const x = p.fx * moteW + Math.sin(t / 1700 + p.ph) * 4;
    const y = p.fy * moteH + Math.cos(t / 2100 + p.ph) * 5;
    stamp('80,190,255', x, y, p.r, lightCycle(t, p.f, p.ph, 0.12) * 0.7);
  },
  fly(p, t, dt) {
    p.x += (p.vx + Math.sin(t / 1300 + p.ph) * 6) * dt;
    p.y += p.vy * dt;
    if (p.y < -8) { p.y = moteH + 8; p.x = rnd(0, moteW); }
    if (p.x < -8) p.x = moteW + 8;
    if (p.x > moteW + 8) p.x = -8;
    const a = 0.3 + 0.55 * Math.pow(Math.sin((t / 1000) * p.tw + p.ph), 2);
    stamp('150,225,255', p.x, p.y, p.r * 3.2, a);
  },
  petal(p, t, dt) {
    p.y += p.vy * dt;
    p.x += (p.vx + Math.sin((t / 1000) * p.swf + p.sw) * 18) * dt;
    p.rot += p.vr * dt;
    if (p.y > moteH + 20 || p.x < -30) { p.y = -20; p.x = rnd(moteW * 0.15, moteW * 1.15); }
    const flip = 0.45 + 0.55 * Math.abs(Math.cos((t / 1000) * p.fl + p.sw)); // petal turning in the air
    const s = p.s;
    mctx.save();
    mctx.translate(p.x, p.y);
    mctx.rotate(p.rot);
    mctx.scale(1, flip);
    mctx.fillStyle = `rgba(${p.rgb}, 0.8)`;
    mctx.beginPath();
    mctx.moveTo(0, -s);
    mctx.bezierCurveTo(s * 0.95, -s * 0.7, s * 0.8, s * 0.6, 0, s);
    mctx.bezierCurveTo(-s * 0.8, s * 0.6, -s * 0.95, -s * 0.7, 0, -s);
    mctx.fill();
    mctx.restore();
  }
};

function moteLoop(t) {
  const dt = Math.min(0.05, (t - moteLast) / 1000 || 0.016);
  moteLast = t;
  mctx.clearRect(0, 0, moteW, moteH);
  for (const p of motes) DRAW[p.k](p, t, dt);
  moteRaf = requestAnimationFrame(moteLoop);
}

function syncMotes() {
  moteCanvas.hidden = !motionOn;
  if (motionOn) {
    if (!moteRaf) sizeMotes();
    if (moteTheme !== currentTheme || !motes.length) { // new theme = new particles
      motes = buildMotes(currentTheme);
      moteTheme = currentTheme;
    }
    if (!moteRaf) { moteLast = performance.now(); moteRaf = requestAnimationFrame(moteLoop); }
  } else if (moteRaf) {
    cancelAnimationFrame(moteRaf);
    moteRaf = null;
    mctx.clearRect(0, 0, moteW, moteH);
  }
}

window.addEventListener('resize', () => { if (moteRaf) sizeMotes(); });

const motionToggle = $('#motionToggle');
function applyMotion(on) {
  motionOn = on;
  document.body.classList.toggle('no-motion', !on);
  motionToggle.setAttribute('aria-checked', String(on));
  store.set('motion', on);
  syncMotes();
}
motionToggle.addEventListener('click', () => applyMotion(!motionOn));

/* ---------- 8b. Tutorial modal + keyboard shortcuts ---------- */
const tutBtn   = $('#tutorialBtn');
const tutModal = $('#tutModal');
const tutSheet = $('.tut-sheet', tutModal);
const tutClose = $('#tutClose');
let tutIO = null;
let tutReturnFocus = null;

// While the modal is open, everything behind it is inert (no tabbing into it)
const tutBackdrop = () => [$('.app'), dock, $('.fx-tab')].filter(Boolean);

function openTutorial() {
  if (!tutModal.hidden) return;
  setMenu(false);
  tutReturnFocus = document.activeElement;
  tutBackdrop().forEach((el) => { el.inert = true; });
  tutModal.hidden = false;
  tutSheet.scrollTop = 0;

  // Blocks pop in one by one as they scroll into view (reduced motion: style.css shows them at once)
  const steps = $$('.tut-step', tutModal);
  tutIO = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.transitionDelay = i * 80 + 'ms';
      e.target.classList.add('is-revealed');
      tutIO.unobserve(e.target);
    });
  }, { root: tutSheet, threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  steps.forEach((s) => tutIO.observe(s));

  tutClose.focus({ preventScroll: true });
}

function closeTutorial() {
  if (tutModal.hidden) return;
  if (tutIO) { tutIO.disconnect(); tutIO = null; }
  tutModal.hidden = true;
  $$('.tut-step', tutModal).forEach((s) => { s.classList.remove('is-revealed'); s.style.transitionDelay = ''; });
  tutBackdrop().forEach((el) => { el.inert = false; });
  if (tutReturnFocus && tutReturnFocus.focus) tutReturnFocus.focus({ preventScroll: true });
  tutReturnFocus = null;
}

tutBtn.addEventListener('click', (e) => { e.stopPropagation(); openTutorial(); });
tutClose.addEventListener('click', closeTutorial);
tutModal.addEventListener('click', (e) => { if (e.target.closest('[data-tut-close]')) closeTutorial(); });

// fx.js turns wheel / swipe into page changes on the window. Keep those gestures inside the modal.
tutSheet.style.overscrollBehavior = 'contain';
tutModal.addEventListener('wheel', (e) => {
  e.stopPropagation();
  if (!tutSheet.contains(e.target) && e.cancelable) e.preventDefault(); // scrolling the dark backdrop does nothing
}, { passive: false });
tutModal.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
tutModal.addEventListener('touchend', (e) => e.stopPropagation(), { passive: true });

// Shortcuts: Space (pause / resume) is handled in section 7. Here: R, W and Esc.
const isTyping = (el) => !!el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName || ''));

document.addEventListener('keydown', (e) => {
  if (e.isComposing) return;

  if (e.key === 'Escape') {
    closeTutorial(); // the theme menu and the page menu close themselves on Esc
    return;
  }

  if (!tutModal.hidden) {
    // Space on the open tutorial should scroll it, not pause the timer behind it
    if (e.code === 'Space') e.stopPropagation();
    return;
  }

  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;

  const key = (e.key || '').toLowerCase();
  if (key === 'r' && S.screen === 'active' && S.phase === 'focus') {
    e.preventDefault();
    resetInterval();
  } else if (key === 'w' && (S.screen === 'active' || S.screen === 'break')) {
    e.preventDefault();
    logWater();
  }
}, true);

/* ---------- 8c. Break-end chime ----------
   A soft three-note chime made with the Web Audio API, so no extra sound file is needed. */
let chimeCtx = null;

function primeChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!chimeCtx) chimeCtx = new AC();
    if (chimeCtx.state === 'suspended') chimeCtx.resume().catch(() => {});
  } catch (e) { /* no chime: the next focus interval still starts */ }
}

function playChime() {
  try {
    primeChime();
    if (!chimeCtx) return;
    const t0 = chimeCtx.currentTime + 0.03;
    [[784, 0], [1046.5, 0.3], [1318.5, 0.6]].forEach(([freq, delay]) => {
      [[1, 0.14], [2, 0.035]].forEach(([mult, peak]) => { // fundamental + a quiet bell overtone
        const osc = chimeCtx.createOscillator();
        const gain = chimeCtx.createGain();
        const t = t0 + delay;
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
        osc.connect(gain).connect(chimeCtx.destination);
        osc.start(t);
        osc.stop(t + 1.6);
      });
    });
  } catch (e) { /* ignore */ }
}

/* ---------- 8d. Wrap-up confetti burst (theme colours, on the Session complete card) ---------- */
const confettiCanvas = $('#confettiCanvas');
const cfx = confettiCanvas.getContext('2d');
let confetti = [];
let confettiRaf = null;
let confettiTimer = null;
let confettiLast = 0;

const confettiColors = () => {
  const cs = getComputedStyle(document.documentElement);
  const list = ['--accent', '--orb-b', '--orb-a', '--text'].map((v) => cs.getPropertyValue(v).trim()).filter(Boolean);
  return list.length ? list : ['#F0AC68', '#FFE3CA'];
};

function spawnConfetti(count, x, y, aim, spread, colors) {
  for (let i = 0; i < count; i++) {
    const a = aim + (Math.random() - 0.5) * spread;
    const sp = 380 + Math.random() * 420;
    confetti.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 9,
      life: 0,
      max: 1.9 + Math.random() * 1.1,
      color: colors[(Math.random() * colors.length) | 0],
      shape: ['rect', 'dot', 'star'][(Math.random() * 3) | 0]
    });
  }
}

function drawStar(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 ? r * 0.3 : r;
    const ang = (i * Math.PI) / 4;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(ang) * rad, Math.sin(ang) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

function confettiLoop(now) {
  const dt = Math.min(0.05, (now - confettiLast) / 1000 || 0.016);
  confettiLast = now;
  cfx.clearRect(0, 0, confettiCanvas.clientWidth, confettiCanvas.clientHeight);

  confetti = confetti.filter((p) => p.life < p.max);
  for (const p of confetti) {
    p.life += dt;
    p.vy += 900 * dt;                      // gravity
    p.vx *= 1 - 1.5 * dt;                  // air drag
    p.vy *= 1 - 0.6 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;

    const left = 1 - p.life / p.max;
    cfx.save();
    cfx.globalAlpha = Math.min(1, left / 0.35); // fade over the last third of its life
    cfx.fillStyle = p.color;
    cfx.translate(p.x, p.y);
    cfx.rotate(p.rot);
    if (p.shape === 'rect') cfx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else if (p.shape === 'dot') { cfx.beginPath(); cfx.arc(0, 0, p.size / 3, 0, Math.PI * 2); cfx.fill(); }
    else drawStar(cfx, p.size * 0.8);
    cfx.restore();
  }

  confettiRaf = confetti.length ? requestAnimationFrame(confettiLoop) : null;
  if (!confettiRaf) cfx.clearRect(0, 0, confettiCanvas.clientWidth, confettiCanvas.clientHeight);
}

function stopConfetti() {
  clearTimeout(confettiTimer);
  confettiTimer = null;
  if (confettiRaf) cancelAnimationFrame(confettiRaf);
  confettiRaf = null;
  confetti = [];
  cfx.clearRect(0, 0, confettiCanvas.clientWidth, confettiCanvas.clientHeight);
}

function celebrate() {
  stopConfetti();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!motionOn || reduce) return; // respects Ambient motion OFF and the phone's reduced-motion setting

  // Wait a moment so the card is already gliding into view
  confettiTimer = setTimeout(() => {
    const w = confettiCanvas.clientWidth;
    const h = confettiCanvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = w * dpr;
    confettiCanvas.height = h * dpr;
    cfx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = confettiColors();
    spawnConfetti(60, w * 0.5, h * 0.3, -Math.PI / 2, 2.6, colors);            // main fan from the top centre
    setTimeout(() => {                                                          // two small side cannons
      spawnConfetti(24, w * 0.06, h * 0.6, -Math.PI / 3, 0.9, colors);
      spawnConfetti(24, w * 0.94, h * 0.6, (-2 * Math.PI) / 3, 0.9, colors);
      if (!confettiRaf && confetti.length) { confettiLast = performance.now(); confettiRaf = requestAnimationFrame(confettiLoop); }
    }, 260);
    confettiLast = performance.now();
    if (!confettiRaf) confettiRaf = requestAnimationFrame(confettiLoop);
  }, 450);
}

/* ---------- 8e. Cursor trail ----------
   A thin ring that glides after the mouse, with a trail of soft dots. It is skipped on touch
   screens, when Ambient motion is off, and when the phone / computer asks for reduced motion. */
const cursorCv = $('#cursorFx');
const ccx = cursorCv.getContext('2d');
const reduceMotionMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const cur = { x: 0, y: 0, rx: 0, ry: 0, on: false, seen: false, big: 0, alpha: 0 };
let curDots = [];
let curRaf = null;
let curLast = 0;
let curColor = '#F0AC68';
let curTheme = null;
let curW = window.innerWidth;
let curH = window.innerHeight;

function sizeCursor() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  curW = window.innerWidth;
  curH = window.innerHeight;
  cursorCv.width = curW * dpr;
  cursorCv.height = curH * dpr;
  ccx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const touchOnlyMq = window.matchMedia ? window.matchMedia('(hover: none), (pointer: coarse)') : { matches: false };
const cursorAllowed = () => motionOn && !reduceMotionMq.matches && !touchOnlyMq.matches; // phones / tablets: no trail

function cursorFrame(now) {
  curRaf = null;
  const dt = Math.min(0.05, (now - curLast) / 1000 || 0.016);
  curLast = now;
  ccx.clearRect(0, 0, curW, curH);
  if (!cursorAllowed()) { curDots = []; return; }

  if (curTheme !== currentTheme) {
    curTheme = currentTheme;
    curColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || curColor;
  }

  // The ring lags behind the pointer, which gives the flowy feel
  const k = 1 - Math.exp(-dt * 11);
  cur.rx += (cur.x - cur.rx) * k;
  cur.ry += (cur.y - cur.ry) * k;
  cur.alpha += ((cur.on ? 1 : 0) - cur.alpha) * (1 - Math.exp(-dt * 9));
  cur.big += ((cur.target || 0) - cur.big) * (1 - Math.exp(-dt * 12));

  // Drop a dot whenever the ring has travelled a little
  const last = curDots[curDots.length - 1];
  if (cur.on && (!last || Math.hypot(cur.rx - last.x, cur.ry - last.y) > 7)) curDots.push({ x: cur.rx, y: cur.ry, life: 0 });
  curDots.forEach((d) => { d.life += dt; });
  curDots = curDots.filter((d) => d.life < 0.75);

  ccx.fillStyle = curColor;
  curDots.forEach((d) => {
    const f = 1 - d.life / 0.75;
    ccx.globalAlpha = f * 0.5;
    ccx.beginPath();
    ccx.arc(d.x, d.y, 0.8 + f * 2.6, 0, TAU);
    ccx.fill();
  });

  if (cur.alpha > 0.02) {
    ccx.globalAlpha = cur.alpha * 0.6;
    ccx.strokeStyle = curColor;
    ccx.lineWidth = 1.25;
    ccx.beginPath();
    ccx.arc(cur.rx, cur.ry, 13 + cur.big * 7, 0, TAU);
    ccx.stroke();
    ccx.globalAlpha = cur.alpha * 0.9;
    ccx.beginPath();
    ccx.arc(cur.x, cur.y, 1.8, 0, TAU);
    ccx.fill();
  }
  ccx.globalAlpha = 1;

  const settled = Math.abs(cur.x - cur.rx) < 0.3 && Math.abs(cur.y - cur.ry) < 0.3 && cur.alpha < 0.02 && !cur.on;
  if (curDots.length || !settled || cur.on) curRaf = requestAnimationFrame(cursorFrame);
}

const kickCursor = () => { if (!curRaf) { curLast = performance.now(); curRaf = requestAnimationFrame(cursorFrame); } };

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || !cursorAllowed()) return; // fingers get no trail
  cur.x = e.clientX; cur.y = e.clientY;
  if (!cur.seen) { cur.rx = cur.x; cur.ry = cur.y; cur.seen = true; sizeCursor(); }
  cur.on = true;
  cur.target = e.target.closest && e.target.closest('button, a, input, .switch, .chip') ? 1 : 0; // ring swells over controls
  kickCursor();
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { cur.on = false; kickCursor(); });
window.addEventListener('blur', () => { cur.on = false; kickCursor(); });
window.addEventListener('resize', () => { if (cur.seen) sizeCursor(); });

/* ---------- 9. Start-up ---------- */
function init() {
  // Wire images from the ASSETS config
  $('#imgPenguin').src = ASSETS.penguin;
  $('#imgHydrate').src = ASSETS.hydrate;
  $('#imgBye').src = ASSETS.bye;

  buildThemeMenu();
  buildSoundList();

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  applyMotion(store.get('motion', !reduce));
  applyTheme(store.get('theme', 'amber'));

  renderWater();
  refreshIcons();

  document.body.dataset.screen = 'home';

  // Place the dock pill once layout is ready, and again when fonts or the window size change
  requestAnimationFrame(moveDockPill);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveDockPill);
  window.addEventListener('resize', moveDockPill);
  updateNotifyUI();
  renderScenes(1);

  // Offline support: only works on https (GitHub Pages) or localhost
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
  }
}

// Scripts are deferred, so the page is ready by the time this runs
init();
