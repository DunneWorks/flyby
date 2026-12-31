/* Flyby service worker: lets the installed app open with no connection.
 * Network first, so testers always get the newest build when they are online;
 * the cache is only the fallback. Bump VERSION to drop old caches. */
var VERSION = 'flyby-74';
var SHELL = [
  './', 'index.html', 'style.css', 'look.css', 'core.js', 'stories.js', 'de.js', 'space.js', 'build.js', 'app.js', 'manifest.webmanifest', 'privacy.html', 'art/qr-home.svg',
  'fonts/jost-latin-wght-normal.woff2', 'art/station.webp', 'art/latch-l.webp', 'art/latch-r.webp', 'art/rocket.webp', 'art/rocket-needle.webp', 'art/rocket-capsule.webp', 'art/booster.webp', 'art/clouds.webp', 'art/plate.webp', 'art/places.webp', 'art/album.webp', 'art/badge-guest.webp', 'art/voyager.webp', 'art/ch-ships.webp', 'art/ch-flybys.webp', 'art/ch-planets.webp', 'art/ch-sun.webp', 'art/ch-strange.webp', 'art/ch-far.webp',
  'art/pad.webp', 'fonts/tilt-warp-latin-400-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match('index.html');
      });
    })
  );
});
