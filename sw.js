/* sw.js — 离线缓存（首次联网打开后可用） */
var CACHE = 'diet-app-v10-restart-20261228';
var ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './manifest.json',
  './icons/icon.svg',
  './js/config.js',
  './js/utils.js',
  './js/store.js',
  './js/domain.js',
  './js/ui.js',
  './js/views/day.js',
  './js/views/calendar.js',
  './js/views/inventory.js',
  './js/views/ledger.js',
  './js/views/settings.js',
  './js/app.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(e.request).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        if (e.request.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});
