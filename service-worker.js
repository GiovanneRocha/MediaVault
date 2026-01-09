const CACHE = 'mediavault-static-v8';
const ASSETS = [
  './',
  './index.html',
  './films.html',
  './games.html',
  './details.html',
  './manifest.json',
  './assets/css/base.css',
  './assets/css/home.css',
  './assets/css/films.css',
  './assets/css/games.css',
  './assets/css/details.css',
  './assets/js/utils.js',
  './assets/js/storage.js',
  './assets/js/home.js',
  './assets/js/films.js',
  './assets/js/games.js',
  './assets/js/details.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => (k !== CACHE ? caches.delete(k) : null))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
