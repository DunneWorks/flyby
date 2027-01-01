/* Flyby service worker: lets the game open with no connection, or with a bad one.
 * Network first, so players get the newest build when they are online; the saved
 * copy is the fallback, also when the network takes too long. Bump VERSION to drop old caches. */
var VERSION = 'flyby-79';
var SHELL = [
  './', 'index.html', 'style.css', 'look.css', 'core.js', 'stories.js', 'de.js', 'space.js', 'build.js', 'flown.js', 'stars.js', 'app.js', 'manifest.webmanifest', 'privacy.html', 'art/qr-home.svg',
  'fonts/jost-latin-wght-normal.woff2', 'art/station.webp', 'art/dock-tunnel.webp', 'art/rocket.webp', 'art/rocket-needle.webp', 'art/rocket-capsule.webp', 'art/rocket-moonrocket.webp', 'art/rocket-lander.webp', 'art/rocket-landerfold.webp', 'art/rocket-redstone.webp', 'art/rocket-plane.webp', 'art/rocket-apollo.webp', 'art/rocket-sls.webp', 'art/rocket-shuttle.webp',
  'art/real-moonrocket.webp', 'art/real-lander.webp', 'art/real-redstone.webp', 'art/real-plane.webp', 'art/real-apollo.webp', 'art/real-sls.webp', 'art/real-shuttle.webp',
  'art/mural-nebula.webp', 'art/mural-ice.webp', 'art/mural-ember.webp', 'art/mural-orchid.webp', 'art/mural-aurora.webp', 'art/mural-tide.webp', 'art/booster.webp', 'art/clouds.webp', 'art/plate.webp', 'art/places.webp', 'art/album.webp', 'art/badge-guest.webp', 'art/voyager.webp', 'art/ch-ships.webp', 'art/ch-flybys.webp', 'art/ch-planets.webp', 'art/ch-sun.webp', 'art/ch-strange.webp', 'art/ch-far.webp',
  'art/at-moon.webp', 'art/at-mars.webp', 'art/at-ceres.webp', 'art/at-jupiter.webp', 'art/at-io.webp', 'art/at-europa.webp', 'art/at-saturn.webp', 'art/at-titan.webp', 'art/at-uranus.webp', 'art/at-neptune.webp', 'art/at-pluto.webp', 'art/at-edge.webp',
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
  ev.respondWith(answer(req));
});

// Network first, but never wait long for it. On a weak connection, or on a wifi that is up but leads nowhere
// (a museum stand, a train), the saved copy is shown after 3 seconds. The network's answer, when it does come,
// still refreshes the saved copy for next time.
var WAIT = 3000;
function answer(req) {
  var saved = caches.match(req, { ignoreSearch: true });
  var net = fetch(req).then(function (res) {
    // Keep only the game's own files. A wifi login page that answers in their place must never be saved as the game.
    if (res && res.ok && !res.redirected && res.type === 'basic') {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(req, copy); });
    }
    return res;
  });
  return new Promise(function (resolve) {
    var done = false;
    function give(r) { if (!done && r) { done = true; resolve(r); } }
    var timer = setTimeout(function () { saved.then(give); }, WAIT);
    net.then(function (res) { clearTimeout(timer); give(res); }, function () {
      clearTimeout(timer);
      saved.then(function (hit) { return hit || caches.match('index.html'); }).then(function (r) { give(r || Response.error()); });
    });
  });
}
