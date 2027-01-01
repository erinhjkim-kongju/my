// 건강관리 앱 서비스 워커
// 인터넷이 되면 최신 파일을, 안 되면 저장해 둔 파일을 보여 줍니다.
// 건강 기록은 LocalStorage에 있으며 이 파일은 기록을 건드리지 않습니다.
const PREFIX = 'health-app-';        // 같은 주소의 다른 앱 캐시와 섞이지 않게 구분
const CACHE = PREFIX + 'v1';
const FILES = ['health.html', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !font) return;
  e.respondWith(font ? cacheFirst(req) : networkFirst(e, req));
});

async function cacheFirst(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}

async function networkFirst(e, req) {
  const c = await caches.open(CACHE);
  const net = fetch(req.url, { cache: 'no-cache' }).then(async res => {
    if (res.ok && !res.redirected) await c.put(req.url, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = async () => (await c.match(req, { ignoreSearch: true })) ||
    (req.mode === 'navigate' ? c.match('health.html') : undefined);
  try {
    // 인터넷이 4초 넘게 느리면 저장해 둔 화면을 먼저 보여 줌
    const slow = new Promise(r => setTimeout(r, 4000)).then(saved);
    return (await Promise.race([net, slow])) || await net;
  } catch {
    return (await saved()) || Response.error();
  }
}
