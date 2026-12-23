// Service Worker: hält die App auf dem Gerät. Wird von werkzeug/version.py erzeugt, bitte nicht von Hand ändern.
const APP = 'app-__APP__', DATEIEN = __DATEIEN__;
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(DATEIEN.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'neu') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(APP);
    if (e.request.mode === 'navigate') return await c.match('./', { ignoreVary: true }) || fetch(e.request);
    return await c.match(e.request, { ignoreVary: true }) || await caches.match(e.request, { ignoreVary: true }) || fetch(e.request);
  })());
});
