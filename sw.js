// ทำให้เว็บติดตั้งเป็นแอปได้
//  - เปิดจากแอป (?app=1) : ใช้รุ่นที่อยู่ในเครื่อง หน้าเว็บจะถามก่อนอัปเดต
//  - เปิดจากเบราว์เซอร์    : โหลดรุ่นใหม่จากเน็ตก่อนเสมอ ใช้สำเนาเฉพาะตอนไม่มีเน็ต
// ไม่เก็บข้อมูลสมาชิกไว้ในเครื่อง
const CACHE = 'runner-v1';
const FILES = ['./', 'manifest.json', 'logo.webp', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  // ไฟล์ที่มีอยู่แล้วไม่โหลดทับ เพื่อไม่ให้อัปเดตก่อนเจ้าของเครื่องตอบตกลง
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f =>
    c.match(f).then(hit => hit || c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('runner-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== home.origin || url.searchParams.has('check')) return;
  const isHome = url.pathname === home.pathname || url.pathname === home.pathname + 'index.html';
  const key = isHome ? './' : FILES.find(f => new URL(f, home).pathname === url.pathname);
  if (!key) return;
  const fromNet = () => fetch(url.href, { cache: 'no-cache' }).then(res => {
    if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return res;
  });
  const saved = () => caches.open(CACHE).then(c => c.match(key));
  e.respondWith(isHome && url.searchParams.has('app')
    ? saved().then(hit => hit || fromNet())
    : fromNet().catch(() => saved().then(hit => hit || Response.error())));
});
