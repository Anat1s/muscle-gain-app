// 오프라인 캐시. 파일을 바꾸면 VERSION을 올려야 폰에 새 버전이 반영돼요.
const VERSION = 'gainlab-v17';
// 영상 분석 파일(약 13MB)은 처음 쓸 때 한 번만 받고, 앱 버전이 바뀌어도 지우지 않음. 그 파일을 바꿀 때만 숫자를 올림
const POSE = 'gainlab-pose-1';
const isPose = (path) => /\/(vendor\/mediapipe|models\/pose)/.test(path);
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './css/demo.css', './css/features.css', './css/wide.css',
  './js/app.js', './js/ui.js', './js/workout.js', './js/rest-clock.js', './js/timer.js', './js/videos.js', './js/store.js', './js/analysis.js', './js/charts.js', './js/photo.js', './js/claude.js', './js/trainer-core.js',
  './js/sound.js', './js/idb.js', './js/photos.js', './js/body-state.js',
  './js/features/play.js', './js/features/body.js', './js/features/photos.js', './js/features/scan.js', './js/features/form-check.js', './js/features/trainer.js',
  './js/pose/joints.js', './js/pose/posture.js', './js/pose/guide.js', './js/pose/engine.js', './js/pose/camera.js', './js/pose/draw.js', './js/pose/shot.js', './js/pose/stage.js',
  './js/pose/form.js', './js/pose/form-rules.js', './js/pose/form-view.js', './js/pose/form-live.js', './js/pose/back.js', './js/pose/replay.js', './js/pose/sync.js',
  './js/data/exercises.js', './js/data/foods.js', './js/data/mealplan.js', './js/data/recommend.js', './js/data/routines.js',
  './js/demo/engine.js', './js/demo/demos.js', './js/demo/mannequin.js', './js/demo/body-viewer.js', './js/demo/guide-view.js',
  './js/demo/moves.js', './js/demo/moves2.js', './js/demo/pose-kit.js', './js/demo/gear.js', './js/demo/muscles.js',
  './models/mannequin.glb', './models/muscles.bin', './models/slim.bin',
  './vendor/three/three.module.js', './vendor/three/three.core.js', './vendor/three/addons/RoomEnvironment.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // no-cache: 브라우저에 남은 옛 파일이 새 버전에 섞이지 않게 서버에 확인하고 받음
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== POSE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 유튜브 등 외부 영상은 캐시하지 않음
  if (url.origin !== location.origin && !url.host.includes('fonts.g')) return;
  const store = url.origin === location.origin && isPose(url.pathname) ? POSE : VERSION;
  e.respondWith(
    caches.match(req, { ignoreSearch: url.origin === location.origin }).then((hit) => {
      // 큰 파일은 VERSION이 바뀔 때만 다시 받음 (데이터 절약)
      if (hit && /\/(models|vendor)\//.test(url.pathname)) return hit;
      const net = fetch(req).then((res) => {
        if (res.ok && (url.origin === location.origin || res.type === 'cors')) {
          const copy = res.clone();
          caches.open(store).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});

// 쉬는 시간 알림을 누르면 운동 중 화면으로
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./#/play'))));
});
