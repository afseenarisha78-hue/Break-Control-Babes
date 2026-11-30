/* ==========================================================
   Break Control Babes - sw.js (service worker)
   Saves the app, fonts, icons and your assets on the phone so it
   opens and plays sounds without internet after the first visit.
   If you change any file later, bump CACHE_NAME (v1 -> v2).
   ========================================================== */
const CACHE_NAME = 'bcb-v21';

const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './fx.css',
  './fx.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/' + encodeURIComponent('Penguins Of Madagascar Hello GIF.gif'),
  './assets/' + encodeURIComponent('Stay Hydrated Drink Water GIF by VeeFriends.gif'),
  './assets/' + encodeURIComponent('Bye Bye Goodbye GIF.gif'),
  './assets/' + encodeURIComponent('candle light.jpg'),
  './assets/' + encodeURIComponent('red velvet.jpg'),
  './assets/' + encodeURIComponent('midnight.jpg'),
  './assets/' + encodeURIComponent('creamy skyfall.jpg'),
  './assets/' + encodeURIComponent('applause sound.mp3'),
  './assets/' + encodeURIComponent('fountain.mp3'),
  './assets/' + encodeURIComponent('ghost bell sound.mp3'),
  './assets/' + encodeURIComponent('Timer terminer.mp3'),
  'https://unpkg.com/lucide@latest/dist/umd/lucide.min.js'
];

// Tapping a break notification brings the app to the front.
// Its buttons (End break / End session) work from the notification itself: the app stays in
// the background and is only told what to do.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action; // empty when the notification body was tapped
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      if (action) {
        if (list.length) { list.forEach((c) => c.postMessage({ type: 'bcb-action', action })); return; }
        return self.clients.openWindow('./');
      }
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow('./');
    })
  );
});

// Install: save everything we can. One missing file will not break the rest.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

// Activate: delete old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Audio players ask for byte ranges; answer them from the saved full file
async function rangeResponse(request, response) {
  const buf = await response.arrayBuffer();
  const match = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  const start = match && match[1] ? parseInt(match[1], 10) : 0;
  const end = match && match[2] ? Math.min(parseInt(match[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Content-Length': String(end - start + 1)
    }
  });
}

// Fetch: saved copy first, refresh it from the network in the background
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const isRange = req.headers.has('range');
    const cached = await cache.match(req, { ignoreSearch: true });

    if (cached) {
      if (!isRange) {
        // refresh quietly for next time
        fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); }).catch(() => {});
      }
      return isRange ? rangeResponse(req, cached.clone()) : cached;
    }

    try {
      const res = await fetch(req);
      if (!isRange && res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    } catch (err) {
      // Offline and not saved: fall back to the app page for navigations
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
