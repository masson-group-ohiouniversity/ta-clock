// TA Clock: keeps a copy of the app on the phone so it opens without a connection.
// The network is tried first (so an updated app arrives on its own); if it does
// not answer within 3 seconds, the copy kept on the phone is used.
var CACHE = 'taclock-1';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// The app is a single page: whatever address opened it, the page is kept under one key,
// so the copy on the phone is always the newest one that was downloaded.
function keyOf(req) { return req.mode === 'navigate' ? self.registration.scope : req; }
function fromCache(req) {
  if (req.mode !== 'navigate') return caches.match(req, { ignoreSearch: true });
  return caches.match(self.registration.scope).then(function (r) { return r || caches.match('index.html'); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(new Promise(function (resolve, reject) {
    var done = false;
    function useCache() {
      if (done) return;
      fromCache(req).then(function (r) {
        if (done) return;
        if (r) { done = true; resolve(r); }
      });
    }
    var timer = setTimeout(useCache, 3000);
    fetch(req).then(function (res) {
      clearTimeout(timer);
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(keyOf(req), copy); });
      }
      if (!done) { done = true; resolve(res); }
    }).catch(function () {
      clearTimeout(timer);
      if (done) return;
      fromCache(req).then(function (r) {
        if (done) return;
        done = true;
        if (r) resolve(r); else reject(new TypeError('offline'));
      });
    });
  }));
});
