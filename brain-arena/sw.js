// 오프라인 지원 서비스 워커.
// 배포 시 CACHE_VERSION을 올리면 이전 캐시가 정리되고 새 파일이 설치된다.
// (js/app.js의 APP_VERSION과 같아야 함 — tests/release.test.mjs가 검사)
const CACHE_VERSION = '0.6.1';
const CACHE = `brain-arena-${CACHE_VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './privacy.html',
  './terms.html',
  './manifest.webmanifest',
  './css/style.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/games.js',
  './js/config.js',
  './js/core/rng.js',
  './js/core/ui.js',
  './js/core/storage.js',
  './js/core/profile.js',
  './js/core/dealer.js',
  './js/core/dialogue.js',
  './js/core/fx.js',
  './js/core/game-kit.js',
  './js/core/analytics.js',
  './js/logic/codebreaker.js',
  './js/logic/nim.js',
  './js/logic/bid.js',
  './js/logic/boxes.js',
  './js/logic/economy.js',
  './js/logic/season.js',
  './js/logic/highlow.js',
  './js/logic/blocks.js',
  './js/logic/poker.js',
  './js/logic/roulette.js',
  './js/logic/walls.js',
  './js/logic/stones.js',
  './js/logic/flip.js',
  './js/logic/retention.js',
  './js/screens/codebreaker.js',
  './js/screens/nim.js',
  './js/screens/bid.js',
  './js/screens/boxes.js',
  './js/screens/lobby.js',
  './js/screens/season.js',
  './js/screens/dealer-room.js',
  './js/screens/blocks.js',
  './js/screens/nuts.js',
  './js/screens/roulette.js',
  './js/screens/walls.js',
  './js/screens/stones.js',
  './js/screens/flip.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('brain-arena-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 캐시 우선 + 백그라운드 갱신 (stale-while-revalidate)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
