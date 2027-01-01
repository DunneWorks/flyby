/* Flyby service worker: lets the game open with no connection, or with a bad one.
 *
 * The game is kept on the phone as one whole set of files and always opens from there, so it starts at once and a weak connection
 * cannot mix old files with new ones. A new version is fetched as a whole set too, in the background: every file has to match its
 * sum in SUMS, or the old set stays and the phone tries again the next time. It shows the next time the
 * game is opened. It used to ask the network first, file by file, and could end up with half of each version.
 *
 * After any change to a file in the list: node tools/stamp.cjs. It writes SUMS and raises nothing; VERSION is raised by hand. */
var VERSION = 'flyby-88';
var SHELL = [
  './', 'index.html', 'style.css', 'look.css', 'core.js', 'stories.js', 'de.js', 'space.js', 'build.js', 'flown.js', 'stars.js', 'app.js', 'manifest.webmanifest', 'privacy.html', 'art/qr-home.svg',
  'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2', 'art/name.webp', 'art/moon.webp', 'art/pointer.png', 'art/pointer-2x.png', 'art/pointer-on.png', 'art/pointer-on-2x.png', 'art/station.webp', 'art/dock-tunnel.webp', 'art/rocket.webp', 'art/rocket-needle.webp', 'art/rocket-capsule.webp', 'art/rocket-moonrocket.webp', 'art/rocket-lander.webp', 'art/rocket-landerfold.webp', 'art/rocket-redstone.webp', 'art/rocket-plane.webp', 'art/rocket-apollo.webp', 'art/rocket-sls.webp', 'art/rocket-shuttle.webp',
  'art/real-moonrocket.webp', 'art/real-lander.webp', 'art/real-redstone.webp', 'art/real-plane.webp', 'art/real-apollo.webp', 'art/real-sls.webp', 'art/real-shuttle.webp',
  'art/mural-nebula.webp', 'art/mural-ice.webp', 'art/mural-ember.webp', 'art/mural-orchid.webp', 'art/mural-aurora.webp', 'art/mural-tide.webp', 'art/booster.webp', 'art/clouds.webp', 'art/plate.webp', 'art/places.webp', 'art/album.webp', 'art/album-wide.webp', 'art/badge-guest.webp', 'art/voyager.webp', 'art/ch-ships.webp', 'art/ch-flybys.webp', 'art/ch-planets.webp', 'art/ch-sun.webp', 'art/ch-strange.webp', 'art/ch-far.webp',
  'art/at-moon.webp', 'art/at-mars.webp', 'art/at-ceres.webp', 'art/at-jupiter.webp', 'art/at-io.webp', 'art/at-europa.webp', 'art/at-saturn.webp', 'art/at-titan.webp', 'art/at-uranus.webp', 'art/at-neptune.webp', 'art/at-pluto.webp', 'art/at-edge.webp',
  'art/pad.webp',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];
var SUMS = {"./":"73530674ec57429a", "index.html":"73530674ec57429a", "style.css":"e524b8771de193bf", "look.css":"2f66a09d28e417a2", "core.js":"fd0562b588222f62", "stories.js":"62961c29eec7472f", "de.js":"2e865fa48481955c", "space.js":"ddc9313ff9b7ca67", "build.js":"7b2f39795a7b8b86", "flown.js":"3ddf9ddbdd993712", "stars.js":"7baf0a1702c0f796", "app.js":"03dc2b6e0e08c2ed", "manifest.webmanifest":"323ba8b47fc78221", "privacy.html":"d60ca3f6f5d69bdc", "art/qr-home.svg":"a60785609c2915c9", "fonts/barlow-latin-500-normal.woff2":"80e7dc5605dd451b", "fonts/barlow-latin-600-normal.woff2":"488b58098126c00b", "fonts/barlow-condensed-latin-700-normal.woff2":"e3e520cb7468f2ef", "art/name.webp":"60311278ac96d049", "art/moon.webp":"1b7f232e7c461db7", "art/pointer.png":"6b0142aaffdb882b", "art/pointer-2x.png":"35ed8a7df7aef8bc", "art/pointer-on.png":"94b9dfef7dd64907", "art/pointer-on-2x.png":"f9d4e6858d1e5043", "art/station.webp":"4f2f157064562cd5", "art/dock-tunnel.webp":"8fc55452532dd44b", "art/rocket.webp":"a2749f99ceb0fde4", "art/rocket-needle.webp":"e052cf84f49b8b92", "art/rocket-capsule.webp":"156feeff85086a30", "art/rocket-moonrocket.webp":"f01ea601c73d85fd", "art/rocket-lander.webp":"b2c5a5f9e91f6b73", "art/rocket-landerfold.webp":"ab8069d9b8755816", "art/rocket-redstone.webp":"6fde355a3cf10b8b", "art/rocket-plane.webp":"971e6ec01031569a", "art/rocket-apollo.webp":"78c57df80b716e5f", "art/rocket-sls.webp":"52e8ad96406a4c27", "art/rocket-shuttle.webp":"c665abb887f91416", "art/real-moonrocket.webp":"9d1310413cba27ff", "art/real-lander.webp":"15b68931269f12e3", "art/real-redstone.webp":"f7543a27c54a6293", "art/real-plane.webp":"beeee51c342dfb43", "art/real-apollo.webp":"5431e6c7c5bc396f", "art/real-sls.webp":"983ba93a474fe9c2", "art/real-shuttle.webp":"da29d7b8b4b9ab77", "art/mural-nebula.webp":"9d0a6992a7ee3a16", "art/mural-ice.webp":"dccfb3db681362e5", "art/mural-ember.webp":"3553811a0d0669fc", "art/mural-orchid.webp":"ab4998eab83a8283", "art/mural-aurora.webp":"cb03baf3c928c26f", "art/mural-tide.webp":"1a962bd39c232a72", "art/booster.webp":"8ac3155dc3e89321", "art/clouds.webp":"9935a9939aed6788", "art/plate.webp":"47a12d8010642c3c", "art/places.webp":"9786674bee20bbcf", "art/album.webp":"22ea75e33c6bb462", "art/album-wide.webp":"52506f238c452492", "art/badge-guest.webp":"1d803425944b0073", "art/voyager.webp":"0e0301549e5fb432", "art/ch-ships.webp":"08af6e229d1c3a72", "art/ch-flybys.webp":"bf550676c64dc9fe", "art/ch-planets.webp":"a984c7f8329cea2e", "art/ch-sun.webp":"ebd34394a54fddeb", "art/ch-strange.webp":"7c0147563d5a232d", "art/ch-far.webp":"2851aeba9176ebd3", "art/at-moon.webp":"0ff06faea9833dad", "art/at-mars.webp":"d1a185af900b1db9", "art/at-ceres.webp":"2e3dcf8e37ae16d8", "art/at-jupiter.webp":"df441aab61cfdd86", "art/at-io.webp":"043c270dd6cb60e4", "art/at-europa.webp":"299134c7b4cbff71", "art/at-saturn.webp":"5a78c3783ea70e5a", "art/at-titan.webp":"c6834b24076ff3d6", "art/at-uranus.webp":"d784674fcb1783bf", "art/at-neptune.webp":"8c71dfc32687ecbe", "art/at-pluto.webp":"92e1bf56ceb27ca9", "art/at-edge.webp":"48cef124111bfbf1", "art/pad.webp":"5c7f53794e3cf91d", "icons/icon-192.png":"79706f3bbd832c8f", "icons/icon-512.png":"76947b5ac5bb9f59", "icons/apple-touch-icon.png":"e04f4b310908734e"};

function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
function sumOf(res) { return res.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (d) { return hex(d).slice(0, 16); }); }
// One file. Most of them have not changed since the version before, so they are taken from there and cost no data.
// Otherwise straight from the server, not from the browser's own store, and only if it is the file this version was made with.
function take(cache, name) {
  return caches.match(name, { ignoreSearch: true }).then(function (had) {
    return had && sumOf(had.clone()).then(function (s) { return s === SUMS[name] ? had : null; });
  }).catch(function () { return null; }).then(function (had) {
    if (had) return cache.put(name, had);
    return fetch(new Request(name, { cache: 'reload' })).then(function (res) {
      if (!res.ok || res.redirected) throw new Error(name + ' ' + res.status);
      return sumOf(res.clone()).then(function (s) {
        if (s !== SUMS[name]) throw new Error(name + ' is not from ' + VERSION);
        return cache.put(name, res);
      });
    });
  });
}

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(VERSION).then(function (c) { return Promise.all(SHELL.map(function (n) { return take(c, n); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('flyby-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  ev.respondWith(answer(req));
});

// The saved copy if there is one. Anything else (the photographs) comes from the network and is kept for the next time.
function answer(req) {
  return caches.open(VERSION).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        // Keep only the game's own files. A wifi login page that answers in their place must never be saved as the game.
        if (res.ok && !res.redirected && res.type === 'basic' && !(req.destination === 'image' && !/^image\//.test(res.headers.get('Content-Type') || ''))) c.put(req, res.clone()).catch(function () { /* no room */ });
        return res;
      }, function (err) {
        if (req.mode === 'navigate') return c.match('./').then(function (r) { if (r) return r; throw err; });
        throw err;
      });
    });
  });
}
