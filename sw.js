// Service Worker for Yousef Live Hub (FR-PWA).
// Caches only the static app shell. It NEVER caches live.json or Firebase
// requests (those are cross-origin and bypass the worker entirely).
// Bump CACHE_VERSION when releasing a new app shell.

const CACHE_VERSION = 'v2.8.10';
const CACHE_PREFIX = 'ylh-static-';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

// Everything the app needs to boot, including the shared ES modules and fonts.
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './config.js',
  './default-channels.mjs',
  './tournament-config.js',
  './support-config.js',
  './theme-init.js',
  './manifest.json',
  './privacy.html',
  './terms.html',
  './scripts/lib/validate.mjs',
  './scripts/lib/merge.mjs',
  './scripts/lib/tournament.mjs',
  './scripts/lib/support.mjs',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './fonts/cairo-arabic.woff2',
  './fonts/cairo-latin.woff2',
  './bg/promo-bg.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // cache: 'reload' bypasses the HTTP cache so a new SW gets fresh files.
      await cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' })));
      // New worker waits; the page will prompt the user then send SKIP_WAITING.
      // (If no page is listening, the next navigation will still pick it up
      // because navigation requests are network-first.)
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never touch cross-origin traffic: Firebase Auth, Firestore, gstatic SDK.
  if (url.origin !== self.location.origin) return;

  // live.json and version.json are network-only and must never be stored in the Cache Storage.
  if (url.pathname.endsWith('/live.json') || url.pathname.endsWith('/version.json')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, true));
    return;
  }

  event.respondWith(networkFirst(request, false));
});

// Network-first keeps the app fresh when online (one refresh shows new code),
// and falls back to the cached shell when offline.
async function networkFirst(request, isNavigation) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // Revalidate with the server so a new deploy is picked up immediately
    // instead of being masked by the browser's HTTP cache (e.g. GitHub Pages'
    // 10-minute max-age). Falls back to the cache below when offline.
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) {
      try {
        await cache.put(request, response.clone());
      } catch {
        // Cache quota or unsupported request: the network response still wins.
      }
    }
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: !isNavigation });
    if (cached) return cached;

    if (isNavigation) {
      const url = new URL(request.url);
      const fallback = url.pathname.endsWith('/privacy.html')
        ? './privacy.html'
        : './index.html';
      const page = await cache.match(fallback);
      if (page) return page;
    }

    return new Response('أنت أوفلاين', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

// Live notifications: clicking a notification focuses the app and opens the
// live URL (or the channel page) in a browser tab.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : './';
  const safeUrl = targetUrl.startsWith('https://') ? targetUrl : './';
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          if (safeUrl !== './' && 'openWindow' in self.clients) {
            await self.clients.openWindow(safeUrl);
          }
          return;
        }
      }
      if ('openWindow' in self.clients) {
        await self.clients.openWindow(safeUrl === './' ? './' : safeUrl);
      }
    })()
  );
});


// Allow the page to activate a waiting worker when the user taps "Update now".
self.addEventListener('message', (event) => {
  if (event && event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
