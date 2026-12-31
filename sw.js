/* Offline support: fetch from the network when possible, fall back to the saved copy. */
var CACHE = 'routine-tracker-1';
var FILES = [
  './', 'index.html', 'style.css', 'app.js', 'art/icon.png',
  'art/sit-1.png', 'art/sit-2.png', 'art/sit-3.png', 'art/sit-4.png', 'art/sit-5.png',
  'art/jump-1.png', 'art/jump-2.png', 'art/jump-3.png', 'art/jump-4.png', 'art/jump-5.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') { return; }
  // Video goes straight to the network: Safari does not play video from this cache.
  if (/\.mp4(\?|$)/.test(event.request.url)) { return; }
  event.respondWith(
    fetch(event.request).then(function (response) {
      var copy = response.clone();
      caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      return response;
    }).catch(function () {
      return caches.match(event.request).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});
