// ทำให้เว็บติดตั้งเป็นแอปได้ : โหลดหน้าใหม่จากเน็ตก่อนเสมอ ใช้สำเนาเฉพาะตอนไม่มีเน็ต
// ไม่เก็บข้อมูลสมาชิกไว้ในเครื่อง
const CACHE = 'runner-v1';
const FILES = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('runner-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== home.origin) return;
  const isHome = url.pathname === home.pathname || url.pathname === home.pathname + 'index.html';
  const key = isHome ? './' : FILES.find(f => new URL(f, home).pathname === url.pathname);
  if (!key) return;
  e.respondWith(
    fetch(url.href, { cache: 'no-cache' }).then(res => {
      if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
      return res;
    }).catch(() => caches.open(CACHE).then(c => c.match(key)).then(hit => hit || Response.error()))
  );
});
