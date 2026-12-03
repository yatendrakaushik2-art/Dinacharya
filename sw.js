/*
 * Dinacharya service worker: makes the app installable and usable offline.
 * Own files: network first (ask the server every time), so a new release shows at once;
 * the cached copy is the fallback when offline. Calls to Google (Drive bridge) are never cached.
 * Releasing: bump SHELL and the ?v= on art.js and app.js here and in index.html.
 */
const SHELL = 'dinacharya-v4';
const FILES = ['./', './index.html', './art.js?v=3.0.0', './app.js?v=3.0.0', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(SHELL).then(async (cache) => {
    try {
      const res = await fetch(req.url, { cache: 'no-cache' });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./index.html'));
    }
  }));
});
