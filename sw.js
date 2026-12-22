// 오프라인 캐시. 파일을 바꾸면 VERSION을 올려야 폰에 새 버전이 반영돼요.
const VERSION = 'gainlab-v14';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './css/demo.css',
  './js/app.js', './js/videos.js', './js/store.js', './js/analysis.js', './js/charts.js', './js/photo.js',
  './js/data/exercises.js', './js/data/foods.js', './js/data/mealplan.js', './js/data/recommend.js', './js/data/routines.js',
  './js/demo/engine.js', './js/demo/demos.js', './js/demo/mannequin.js',
  './js/demo/moves.js', './js/demo/moves2.js', './js/demo/pose-kit.js', './js/demo/gear.js', './js/demo/muscles.js',
  './models/mannequin.glb', './models/muscles.bin',
  './vendor/three/three.module.js', './vendor/three/three.core.js', './vendor/three/addons/RoomEnvironment.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 유튜브 등 외부 영상은 캐시하지 않음
  if (url.origin !== location.origin && !url.host.includes('fonts.g')) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: url.origin === location.origin }).then((hit) => {
      // 큰 파일은 VERSION이 바뀔 때만 다시 받음 (데이터 절약)
      if (hit && /\/(models|vendor)\//.test(url.pathname)) return hit;
      const net = fetch(req).then((res) => {
        if (res.ok && (url.origin === location.origin || res.type === 'cors')) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});
