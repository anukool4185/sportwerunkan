// ทำให้เว็บติดตั้งเป็นแอปได้
//  - เครื่องที่ติดตั้งแอปแล้ว : ใช้รุ่นที่อยู่ในเครื่อง แล้วหน้าเว็บจะถามก่อนอัปเดต
//  - เครื่องที่ยังไม่ติดตั้ง      : โหลดรุ่นใหม่จากเน็ตก่อนเสมอ ใช้สำเนาเฉพาะตอนไม่มีเน็ต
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
  // หน้าเว็บวางเครื่องหมาย app-installed ไว้เมื่อเคยเปิดแบบแอป (รวมแอปที่ติดตั้งไว้ก่อนมีระบบถาม)
  const isApp = () => url.searchParams.has('app') ? Promise.resolve(true)
    : caches.open(CACHE).then(c => c.match('app-installed')).then(Boolean);
  const netFirst = () => fromNet().catch(() => saved().then(hit => hit || Response.error()));
  e.respondWith(isHome
    ? isApp().then(app => app ? saved().then(hit => hit || fromNet()) : netFirst())
    : netFirst());
});

/* ---------- แจ้งเตือนเมื่อมีผู้ดูแลเข้ามาดูหรือจัดการข้อมูล (แม้ปิดแอปอยู่) ----------
   สัญญาณที่ส่งมาไม่มีข้อมูลใด ๆ เครื่องนี้ถามจำนวนจากระบบเอง แล้วแสดงที่ไอคอนแอป */
const NOTE = 'note-v1';   // note-n = จำนวนที่ยังไม่ได้ดู   note-api = ที่อยู่ระบบ   note-test = เวลาที่กดเปิดแจ้งเตือน
const noteGet = k => caches.open(NOTE).then(c => c.match('note-' + k)).then(r => r ? r.text() : '');
const notePut = (k, v) => caches.open(NOTE).then(c => c.put('note-' + k, new Response(String(v))));
async function countNew() {
  const was = Number(await noteGet('n')) || 0;
  try {
    const api = await noteGet('api'), sub = await self.registration.pushManager.getSubscription();
    const ask = fetch(api, { method: 'POST', body: JSON.stringify({ action: 'pushCount', endpoint: sub.endpoint }) }).then(r => r.json());
    const out = await Promise.race([ask, new Promise((ok, no) => setTimeout(() => no(new Error('ช้า')), 10000))]);
    if (out.ok) return { n: Number(out.n) || 0, say: String(out.say || '') };
  } catch (e) { /* ถามไม่ได้ : นับเพิ่มเอง */ }
  return { n: was + 1, say: '' };
}
self.addEventListener('push', e => e.waitUntil((async () => {
  const { n, say } = await countNew(), test = Date.now() - (Number(await noteGet('test')) || 0) < 60000;
  await notePut('n', n);
  try { if (self.navigator.setAppBadge) await (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()); } catch (x) { /* เครื่องไม่รองรับ */ }
  const body = n && say ? say + (n > 1 ? ' และอีก ' + (n - 1) + ' รายการ' : '') : n ? 'มีผู้ดูแลเข้ามาดูหรือจัดการข้อมูลของท่าน ' + n + ' รายการ แตะเพื่อตรวจสอบ' : test ? 'เปิดการแจ้งเตือนในเครื่องนี้แล้ว' : 'ตรวจสอบรายการทั้งหมดแล้ว';
  await self.registration.showNotification('DATA WERUN KAN', { body, tag: 'log', renotify: true, icon: 'icon-192.png', lang: 'th' });
  (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage({ t: 'log' }));
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const win = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (win) { try { await win.focus(); } catch (x) { /* เบราว์เซอร์ไม่ให้สลับ */ } return win.postMessage({ t: 'open-log' }); }
    return self.clients.openWindow('./?app=1&go=log');
  })());
});
