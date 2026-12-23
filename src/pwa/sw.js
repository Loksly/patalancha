// Template of the service worker: the build fills in the version and the list of files (see vite.config.ts).
const CACHE = 'patalancha-__HASH__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  // Past the HTTP cache: a new version must not be assembled from old answers.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('patalancha-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// A new version waits until the player accepts it.
self.addEventListener('message', (event) => { if (event.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: request.mode === 'navigate', ignoreVary: true });
    return hit ?? fetch(request);
  })());
});
