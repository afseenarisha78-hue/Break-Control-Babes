/* ==========================================================
   Break Control Babes - fx.js  (EXTRA effects, loaded after script.js)
   Only touches the look: it never changes your timer, sounds or themes.
   1. Tag elements   2. Reveal on scroll   3. Tilt + glow loop
   4. Camera layout  5. Wheel / swipe paging + page menu
   ========================================================== */
(function () {
  'use strict';

  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const body = document.body;
  const root = document.documentElement;
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  // Motion is skipped if the phone asks for it, or Ambient motion is OFF in Audio
  const motionOK = () => !body.classList.contains('no-motion') && !reduceMq.matches;

  // One timing source for every glide-related timer: --glide in style.css (milliseconds)
  const cssMs = (name, fallback) => {
    const v = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return v > 0 ? v : fallback;
  };
  const GLIDE_MS = cssMs('--glide', 800);

  /* ---------- 1. Tag elements ---------- */
  const REVEAL = '.hero-title, .perks li, .stat, .sound, .field';          // rise in one by one
  const GLOW   = '.card, .perks li, .stat, .hydration, .sound-select, .frame'; // glowing border
  $$(REVEAL).forEach((el) => el.classList.add('fx-item'));
  $$(GLOW).forEach((el) => el.classList.add('fx-glow'));

  /* ---------- 2. Reveal + light-up when something scrolls (or slides) into view ---------- */
  const screens = $$('.screen');
  let lastShow = performance.now();
  let activeScreen = null;
  let activeGlows = [];

  const io = new IntersectionObserver((entries) => {
    const fresh = [];
    entries.forEach((e) => {
      const el = e.target;
      const seen = e.intersectionRatio >= 0.12;
      if (seen && !el._fx) fresh.push(e);
      else if (!seen && el._fx) { el._fx = false; el.classList.remove('fx-in', 'fx-lit'); }
    });
    // Top to bottom, so they build in reading order
    fresh.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
    const base = performance.now() - lastShow < GLIDE_MS ? 140 : 0; // wait for the screen to glide in first
    fresh.forEach((e, i) => {
      const el = e.target;
      el._fx = true;
      el.style.setProperty('--fx-d', base + Math.min(i * 70, 700) + 'ms');
      el.classList.add('fx-in', 'fx-lit');
    });
  }, { threshold: [0, 0.12], rootMargin: '0px 0px -4% 0px' });

  new Set([...$$(REVEAL), ...$$(GLOW)]).forEach((el) => io.observe(el));

  /* ---------- 3. Tilt + border spotlight loop (only runs while something moves) ---------- */
  const ambient = $$('.ambient')[0];
  const P = { x: 0, y: 0, on: false };   // finger / mouse position
  const C = { rx: 0, ry: 0, px: 0, py: 0 }; // current (smoothed) tilt
  let raf = 0;
  let lastY = window.scrollY;
  let lastScroll = -1;

  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function refreshActive() {
    activeScreen = screens.find((s) => s.classList.contains('is-active')) || null;
    activeGlows = activeScreen ? $$('.fx-glow', activeScreen) : [];
  }

  function frame() {
    raf = 0;
    const ok = motionOK();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let busy = false;

    // Scroll speed makes the card lean, then it springs back when you stop
    const vel = window.scrollY - lastY;
    lastY = window.scrollY;
    if (Math.abs(vel) > 0.1) busy = true;

    if (ambient && ok && window.scrollY !== lastScroll) {
      lastScroll = window.scrollY;
      ambient.style.setProperty('--fx-scroll', lastScroll.toFixed(1));
    }

    const s = activeScreen;
    if (s) {
      let rx = 0, ry = 0, px = 0, py = 0;
      if (ok) {
        const nx = P.on ? clamp((P.x / vw) * 2 - 1, -1, 1) : 0;
        const ny = P.on ? clamp((P.y / vh) * 2 - 1, -1, 1) : 0;
        const amp = clamp(520 / Math.max(s.offsetWidth, 1), 0.5, 1); // softer on wide desktop cards
        rx = (-ny * 5 + clamp(vel * 0.3, -5, 5)) * amp;
        ry = nx * 6 * amp;
        px = nx; py = ny;
      }
      C.rx += (rx - C.rx) * 0.14;
      C.ry += (ry - C.ry) * 0.14;
      C.px += (px - C.px) * 0.14;
      C.py += (py - C.py) * 0.14;
      if (Math.abs(rx - C.rx) < 0.01 && Math.abs(ry - C.ry) < 0.01 && Math.abs(px - C.px) < 0.002 && Math.abs(py - C.py) < 0.002) {
        C.rx = rx; C.ry = ry; C.px = px; C.py = py;
      } else busy = true;
      const flat = Math.abs(C.rx) < 0.02 && Math.abs(C.ry) < 0.02;
      // Tilt uses `transform`; the page glide uses `translate` (style.css), so they never overwrite each other
      s.style.transform = flat ? '' : `perspective(1100px) rotateX(${C.rx.toFixed(2)}deg) rotateY(${C.ry.toFixed(2)}deg)`;
      s.style.setProperty('--px', C.px.toFixed(3));
      s.style.setProperty('--py', C.py.toFixed(3));
    }

    // Borders glow toward your finger / mouse
    activeGlows.forEach((el) => {
      const r = el.getBoundingClientRect();
      let target = 0;
      if (P.on) {
        const d = Math.hypot(P.x - clamp(P.x, r.left, r.right), P.y - clamp(P.y, r.top, r.bottom));
        target = clamp(1 - d / 240, 0, 1);
      }
      const n = (el._n || 0) + (target - (el._n || 0)) * 0.18;
      if (n < 0.01 && target === 0) {
        if (el._n) { el._n = 0; el.style.setProperty('--fx-near', 0); }
      } else {
        el._n = n;
        el.style.setProperty('--mx', (P.x - r.left).toFixed(0) + 'px');
        el.style.setProperty('--my', (P.y - r.top).toFixed(0) + 'px');
        el.style.setProperty('--fx-near', n.toFixed(3));
        busy = true;
      }
    });

    if (busy) kick();
  }

  const press = (e) => { P.x = e.clientX; P.y = e.clientY; P.on = true; kick(); };
  const release = () => { P.on = false; kick(); };
  window.addEventListener('pointermove', press, { passive: true });
  window.addEventListener('pointerdown', press, { passive: true });
  window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') release(); }, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  document.documentElement.addEventListener('pointerleave', release);
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
  window.addEventListener('blur', release);
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', kick);
  new MutationObserver(kick).observe(body, { attributes: true, attributeFilter: ['class'] });

  // When the active screen changes: tidy the screen that left, restart the reveal clock
  const mo = new MutationObserver((list) => {
    list.forEach((m) => {
      const s = m.target;
      const on = s.classList.contains('is-active');
      if (on === s._was) return;           // ignore other class changes (e.g. is-leaving)
      s._was = on;
      if (on) {
        lastShow = performance.now();
      } else {
        // Drop the tilt right away; style.css eases it out while the page glides off
        s.style.transform = '';
        s.style.removeProperty('--px');
        s.style.removeProperty('--py');
      }
      lastY = window.scrollY;              // show() jumps to the top: that is not "scroll speed"
    });
    refreshActive();
    layoutScreens();
    kick();
  });
  screens.forEach((s) => mo.observe(s, { attributes: true, attributeFilter: ['class'] }));

  /* ---------- 4. Camera layout ----------
     Every waiting screen is parked below (later screens) or above (earlier screens) the visible one,
     so when it becomes active it already starts from the right side. style.css turns --fy into a
     `translate` glide (--glide long). */
  const ORDER = { home: 0, start: 1, active: 2, break: 3, bye: 4, settings: 5 };
  function layoutScreens() {
    const a = activeScreen;
    if (!a) return;
    const H = Math.round(window.innerHeight * 0.55);
    screens.forEach((s) => {
      const below = ORDER[s.dataset.screen] > ORDER[a.dataset.screen];
      s.style.setProperty('--fy', (s === a ? 0 : below ? H : -H) + 'px');
    });
    if (ambient) ambient.style.setProperty('--fx-world', ORDER[a.dataset.screen] * 100); // background travels too
  }
  window.addEventListener('resize', layoutScreens);
  screens.forEach((s) => { s._was = s.classList.contains('is-active'); });

  /* ---------- 5. Mouse wheel + swipe change page, three-bar menu lists all pages ---------- */
  const PAGES = [
    { key: 'home',     label: 'Home',   icon: 'house' },
    { key: 'studio',   label: 'Studio', icon: 'timer' },
    { key: 'settings', label: 'Audio',  icon: 'sliders-horizontal' }
  ];
  const pageIndex = () => { const s = body.dataset.screen; return s === 'home' ? 0 : s === 'settings' ? 2 : 1; };

  const LOCK_MS    = Math.round(GLIDE_MS * 0.75); // no second page change until the glide is mostly done
  const GESTURE_GAP = 100;   // ms of wheel silence that ends one flick and starts the next
  const SWALLOW_MAX = 2500;  // ms: safety cap on ignoring the (continuous) momentum tail of a flick that already paged
  const EDGE_PUSH   = 24;    // px of wheel input pushed against an edge before the page changes
  const SWIPE_MIN   = 56;    // px a finger must travel to count as a swipe

  let lockUntil = 0;
  let navOpen = false;
  function goPage(i) {
    if (i < 0 || i >= PAGES.length || i === pageIndex() || performance.now() < lockUntil) return false;
    lockUntil = performance.now() + LOCK_MS;
    const btn = document.querySelector('.dock-btn[data-dock="' + PAGES[i].key + '"]');
    if (btn) btn.click();                                 // reuses your own dock logic
    return !!btn;
  }

  // Edges. A page that overflows only a little (usually just the space kept clear for the dock)
  // counts as "paged": the very first flick moves on instead of first nudging the page a few pixels.
  const range = () => Math.max(0, root.scrollHeight - window.innerHeight);
  const fits  = () => range() <= Math.max(160, window.innerHeight * 0.3);
  const atTop = () => window.scrollY <= 2 || fits();
  const atEnd = () => range() - window.scrollY <= 2 || fits();

  // Desktop wheel: a flick is a burst of events (trackpad inertia can trail on for ~2s). A flick that
  // BEGINS at the top/bottom edge changes the page exactly once and its whole tail is swallowed; a flick
  // that begins mid-page only scrolls, so reading a long page never flips it by accident.
  let flick = { dir: 0, edge: false, push: 0, fired: false, firedAt: 0 };
  let lastWheel = 0;
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.deltaY === 0 || navOpen) return;   // Ctrl+wheel is browser zoom
    const now = performance.now();
    const fresh = now - lastWheel > GESTURE_GAP;
    lastWheel = now;
    if (fresh || (flick.fired && now - flick.firedAt > SWALLOW_MAX)) flick = { dir: 0, edge: false, push: 0, fired: false, firedAt: 0 };

    if (flick.fired) { if (e.cancelable) e.preventDefault(); return; } // tail of the flick that already paged
    if (now < lockUntil) return;                                        // gliding: scroll normally, don't page again

    const dir = e.deltaY > 0 ? 1 : -1;
    if (dir !== flick.dir) { flick.dir = dir; flick.push = 0; flick.edge = dir > 0 ? atEnd() : atTop(); }
    if (!flick.edge) return;                                            // began mid-page: just scroll, the next flick pages

    flick.push += Math.abs(e.deltaY);
    if (flick.push >= EDGE_PUSH && goPage(pageIndex() + dir)) {
      flick.fired = true;
      flick.firedAt = now;
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  // Chrome stops letting us cancel wheel events once a flick is under way, so the inertia of the flick
  // that just changed the page would still scroll the NEW page (it arrived already drifted down).
  // While that tail lasts, keep the new page pinned at the top.
  window.addEventListener('scroll', () => {
    const now = performance.now();
    if (flick.fired && now - lastWheel < GESTURE_GAP * 2 && now - flick.firedAt < SWALLOW_MAX && window.scrollY !== 0) window.scrollTo(0, 0);
  }, { passive: true });

  // Phone: swipe up = next page, swipe down = previous. The finger travel the page could not absorb
  // (or any swipe on a page that barely scrolls) pages; ordinary scrolling inside a long page does not.
  let t0 = null;
  window.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    t0 = e.touches.length === 1 && !e.target.closest('input, .fx-nav') ? { x: t.clientX, y: t.clientY, sy: window.scrollY } : null;
  }, { passive: true });
  window.addEventListener('touchend', (e) => {
    if (!t0 || navOpen) return;
    const t = e.changedTouches[0];
    const dy = t.clientY - t0.y, dx = t.clientX - t0.x;
    const moved = Math.abs(window.scrollY - t0.sy);       // how far the page itself scrolled during the swipe
    const pushed = Math.abs(dy) - moved;                  // finger travel left over at the edge
    t0 = null;
    if (Math.abs(dy) < SWIPE_MIN || Math.abs(dy) < Math.abs(dx) * 1.5) return;
    const dir = dy < 0 ? 1 : -1;
    if ((dir > 0 ? atEnd() : atTop()) && (fits() || pushed >= 40)) goPage(pageIndex() + dir);
  }, { passive: true });

  // Three-bar tab on the right edge + page list
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'fx-tab';
  tab.setAttribute('aria-label', 'Open page menu');
  tab.setAttribute('aria-expanded', 'false');
  tab.innerHTML = '<i data-lucide="menu"></i>';
  const nav = document.createElement('div');
  nav.className = 'fx-nav';
  nav.innerHTML = '<div class="fx-nav-scrim"></div><div class="fx-nav-panel" role="menu">' +
    PAGES.map((p, i) => '<button type="button" class="fx-nav-item" role="menuitem" data-i="' + i + '"><i data-lucide="' + p.icon + '"></i><span>' + p.label + '</span><span class="num">0' + (i + 1) + '</span></button>').join('') +
    '</div>';
  body.append(tab, nav);
  if (window.lucide) window.lucide.createIcons();

  function setNav(open) {
    navOpen = open;
    nav.classList.toggle('open', open);
    tab.setAttribute('aria-expanded', String(open));
    $$('.fx-nav-item', nav).forEach((b, i) => b.classList.toggle('is-here', i === pageIndex()));
  }
  tab.addEventListener('click', (e) => { e.stopPropagation(); setNav(!navOpen); });
  nav.addEventListener('click', (e) => {
    const item = e.target.closest('.fx-nav-item');
    if (item) { lockUntil = 0; setNav(false); goPage(+item.dataset.i); }
    else if (e.target.classList.contains('fx-nav-scrim')) setNav(false);
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && navOpen) setNav(false); });

  refreshActive();
  layoutScreens();
  kick();
})();
