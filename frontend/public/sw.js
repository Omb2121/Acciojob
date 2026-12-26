// Krikbuzz Live — Offline Scorecard & App-Shell Service Worker
const STATIC_CACHE = 'krikbuzz-static-v1';
const DATA_CACHE = 'krikbuzz-data-v1';
const SHELL_ASSETS = ['/', '/index.html', '/icon.svg', '/manifest.webmanifest', '/stadium-hero.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== DATA_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.pathname.startsWith('/ws')) return;

  // Network-first with offline cache fallback for live scorecard & match snapshot APIs
  if (url.pathname.includes('/scorecard') || /^\/api\/matches\/[^/]+$/.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(DATA_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(
            (hit) =>
              hit ||
              new Response(JSON.stringify({ error: 'Offline and no cached copy available.' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          )
        )
    );
    return;
  }

  // Cache-first for hashed static assets
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => {});
            }
            return res;
          })
      )
    );
    return;
  }

  // App shell navigation fallback when offline
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/index.html')));
  }
});

// Receive real server-pushed VAPID Web Push wicket alerts even when tab is closed
self.addEventListener('push', (event) => {
  let data = {
    title: 'WICKET! Live Update',
    body: 'A wicket just fell in Krikbuzz Live!',
    tag: 'krikbuzz-wicket',
    url: '/live',
  };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    if (event.data) {
      data.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: data.tag,
      data: { url: data.url || '/live' },
    })
  );
});

// Focus active Krikbuzz tab when a user clicks a wicket push notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        return clients[0].focus();
      }
      return self.clients.openWindow('/live');
    })
  );
});
