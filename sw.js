/* Keeps a copy of the app on the phone, so it opens without internet. Records are not kept here. */
const CACHE = 'collection-v1';
const FILES = ['./', 'index.html', 'styles.css', 'core.js', 'lock.js', 'sheet.js', 'signin.js', 'app.js', 'manifest.webmanifest', 'fonts/inter.woff2', 'fonts/inter-rupee.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/* The newest version when there is internet; the kept one when there is none or it is very slow. */
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const cache = caches.open(CACHE);
  const kept = cache.then((c) => c.match(request, { ignoreSearch: true }));
  const fresh = fetch(request).then(async (res) => {
    if (res.ok) await (await cache).put(request, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(
    kept.then((old) => {
      if (!old) return fresh;
      const slow = new Promise((done) => setTimeout(() => done(old), 3000));
      return Promise.race([fresh.then((res) => (res.ok ? res : old), () => old), slow]);
    }),
  );
});
