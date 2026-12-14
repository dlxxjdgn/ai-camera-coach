const root = new URL('./', self.location.href);
const prefix = `camera-coach:${root.pathname}:`;
// Increment with each published app revision so the offline files stay in sync.
const version = `${prefix}2`;
const assets = new Set([
  'index.html', 'styles.css', 'manifest.webmanifest',
  'icons/camera-180.png', 'icons/camera-192.png', 'icons/camera-512.png',
  'src/app.js', 'src/auto-capture.js', 'src/camera.js', 'src/coach.js', 'src/composition.js',
  'src/diagnostics.js', 'src/level.js', 'src/offline.js', 'src/photo.js', 'src/reference.js',
  'src/shooting-guide.js', 'src/vision.js', 'src/voice.js', 'src/scene.js', 'src/zoom.js',
  'vendor/mediapipe/vision_bundle.mjs', 'vendor/mediapipe/pose_landmarker_lite.task',
  'vendor/mediapipe/blaze_face_short_range.tflite',
  ...['internal', 'nosimd_internal'].flatMap(name => ['js', 'wasm'].map(ext => `vendor/mediapipe/wasm/vision_wasm_${name}.${ext}`)),
].map(path => new URL(path, root).href));
const home = new URL('index.html', root).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== version).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'APPLY_CAMERA_COACH_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requested = new URL(event.request.url);
  if (requested.origin !== root.origin) return;
  requested.search = '';
  const key = event.request.mode === 'navigate' && requested.href === root.href ? home : requested.href;
  if (!assets.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return await cache.match(key) || fetch(event.request);
  })());
});
