const CACHE_NAME = 'nshn-pwa-v27';
const PRECACHE_URLS = [
  './',
  './index.html',
  './api-client.js?v=14',
  './audio-engine.js?v=18',
  './pronunciation-coach.js?v=2',
  './pwa-cache-manager.js?v=6',
  './custom-story-manager.js?v=2',
  './assistant-chat.js?v=2',
  './level-adapter.js?v=4',
  './hanzi-writer-studio.js?v=4',
  './hanli-demo.js?v=1',
  './hsk-curriculum-data.js?v=1',
  './hsk-course-ui.js?v=3',
  './hsk-dict.json?v=1',
  './manifest.json?v=7',
  './icon-192.png?v=7',
  './icon-512.png?v=7'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache-first for Hanzi Writer library & stroke JSON data on jsDelivr for smooth offline writing
  if (
    url.hostname === 'cdn.jsdelivr.net' &&
    (url.pathname.includes('hanzi-writer') || url.pathname.includes('pinyin-pro'))
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  if (!req.url.startsWith(self.location.origin)) return;
  if (url.pathname.startsWith('/api/')) return;

  const isNavigationOrCore =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.json') ||
    req.url.includes('api-client.js') ||
    req.url.includes('audio-engine.js') ||
    req.url.includes('pronunciation-coach.js') ||
    req.url.includes('pwa-cache-manager.js') ||
    req.url.includes('custom-story-manager.js') ||
    req.url.includes('assistant-chat.js') ||
    req.url.includes('level-adapter.js') ||
    req.url.includes('hanzi-writer-studio.js') ||
    req.url.includes('hanli-demo.js') ||
    req.url.includes('hsk-curriculum-data.js') ||
    req.url.includes('hsk-course-ui.js') ||
    req.url.includes('hsk-dict.json') ||
    req.url.includes('manifest.json') ||
    req.url.includes('icon-192.png') ||
    req.url.includes('icon-512.png');

  // Network-First for HTML & core JS (fallback cleanly to cache when offline)
  event.respondWith(
    fetch(isNavigationOrCore ? new Request(req, { cache: 'no-cache' }) : req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
