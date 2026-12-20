// Keeps a full copy of the app on the device so it works with no internet. It never touches the
// log, which is in IndexedDB. Bump VERSION with src/version.js on every release.
const VERSION = '0.1.0';
const CACHE = `vpl-${VERSION}`;
const FILES = [
  './index.html', './manifest.webmanifest', './LICENSE',
  './css/app.css', './css/print.css',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-180.png',
  './src/app.js', './src/ui.js', './src/version.js',
  './src/data/backup.js', './src/data/db.js', './src/data/pins.js', './src/data/seeds.js', './src/data/store.js',
  './src/logic/chart.js', './src/logic/entryform.js', './src/logic/stats.js',
  './src/text/certifications.js', './src/text/notice.js',
  './src/utils/dates.js', './src/utils/html.js', './src/utils/vocab.js',
  './src/views/checkin.js', './src/views/entry.js', './src/views/fields.js', './src/views/help.js', './src/views/lock.js',
  './src/views/report.js', './src/views/settings.js', './src/views/welcome.js',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vpl-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// The page sends this when the veteran taps "A new version is ready".
self.addEventListener('message', (ev) => { if (ev.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const home = new URL('./', self.location).pathname;
  const key = url.pathname === home ? './index.html' : ev.request;
  ev.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || fetch(ev.request)));
});
