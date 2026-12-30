const CACHE = 'nau-so-cong-v25';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Mở là có ngay từ bộ nhớ máy (không chờ mạng), tải ngầm bản mới; có bản mới thì app báo "Tải lại". */
async function notifyUpdated() {
  const cs = await self.clients.matchAll({ type: 'window' });
  cs.forEach(c => c.postMessage({ type: 'updated' }));
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const key = url.origin + url.pathname;
  if (url.origin !== location.origin) {
    // font và tài nguyên ngoài: có sẵn thì dùng, chưa có thì tải rồi lưu
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return res;
    })));
    return;
  }
  const isDoc = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isDoc) {
    // Trang chính: ưu tiên bản mới nhất từ mạng (chờ tối đa 3 giây), mất mạng thì dùng bản đã lưu
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(e.request.url, { cache: 'no-cache' }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3000))
        ]);
        if (res && res.ok) { cache.put(key, res.clone()); return res; }
      } catch (err) {}
      return (await cache.match(key)) || (await cache.match('index.html')) || fetch(e.request);
    })());
    return;
  }
  const update = fetch(e.request.url, { cache: 'no-cache' }).then(async res => {
    if (res && res.ok) { const cache = await caches.open(CACHE); await cache.put(key, res.clone()); }
    return res;
  }).catch(() => null);
  e.waitUntil(update);
  e.respondWith(caches.match(key).then(hit => hit || update.then(r => r || caches.match('index.html'))));
});
