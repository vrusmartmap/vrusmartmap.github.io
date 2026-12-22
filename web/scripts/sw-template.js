/* VRU Smart Map service worker — สร้างโดย vite.config.ts (serviceWorker) ห้ามแก้ dist/sw.js ตรง ๆ */
const VERSION = '__VERSION__';
const CACHE = 'vru-' + VERSION;
const FILES = __FILES__;
const FONT = 'vru-fonts';

self.addEventListener('install', (e) => {
  // เก็บทีละไฟล์: ไฟล์ไหนโหลดไม่ได้ก็ข้าม ไม่ให้ทั้งชุดล้ม
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vru-') && k !== CACHE && k !== FONT).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ฟอนต์ Google: ใช้ของที่เก็บไว้ แล้วอัปเดตเบื้องหลัง
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // หน้าเว็บ (?b= ?r=): เอาจากเน็ตก่อนเพื่อให้ได้ข้อมูลล่าสุด เน็ตล่มค่อยใช้ index ที่เก็บไว้
  if (req.mode === 'navigate') {
    // no-cache = ถามเซิร์ฟเวอร์ทุกครั้งว่ามีเวอร์ชันใหม่ไหม (GitHub Pages ให้เบราว์เซอร์จำหน้าเดิมไว้ 10 นาที)
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; })
      .catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
    return;
  }

  // ไฟล์อื่น (JS/CSS ที่มี hash, โมเดล, รูป): ของที่เก็บไว้ก่อน ไม่มีค่อยโหลดแล้วเก็บ
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
