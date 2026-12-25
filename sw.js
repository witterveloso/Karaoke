// Internet primeiro; sem internet, usa a última cópia. As letras abertas ficam no próprio aparelho.
const CAIXA = 'letra-1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CAIXA).then(c => c.addAll(['./', 'letra.js', 'letra.css', 'codigos.json'].map(u => new Request(u, { cache: 'reload' })))).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || (u.origin !== location.origin && !u.host.startsWith('fonts.'))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CAIXA).then(x => x.put(e.request, c)); } return r; }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || Response.error()));
});
