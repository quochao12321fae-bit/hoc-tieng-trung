const CACHE_NAME = 'nshn-pwa-v14';
const PRECACHE_URLS = [
  './',
  './index.html',
  './api-client.js?v=10',
  './audio-engine.js?v=11',
  './assistant-chat.js?v=1',
  './level-adapter.js?v=2',
  './hanzi-writer-studio.js?v=1',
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
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  if (new URL(req.url).pathname.startsWith('/api/')) return;

  const isNavigationOrCore =
    req.mode === 'navigate' ||
    req.url.includes('api-client.js') ||
    req.url.includes('audio-engine.js') ||
    req.url.includes('assistant-chat.js') ||
    req.url.includes('level-adapter.js') ||
    req.url.includes('hanzi-writer-studio.js') ||
    req.url.includes('manifest.json') ||
    req.url.includes('icon-192.png') ||
    req.url.includes('icon-512.png');

  event.respondWith(
    fetch(isNavigationOrCore ? new Request(req, { cache: 'no-cache' }) : req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
