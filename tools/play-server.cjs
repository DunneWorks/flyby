/* Serves the game for a test run in a browser, with one extra line in app.js
 * that hands the test the game's insides as window.__flyby (game, store,
 * launch, core) and takes out the ranking address, so a test run never posts
 * to the live ranking. The files on disk are not changed.
 *   node tools/play-server.cjs [port]      default 8766 */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), port = +process.argv[2] || 8766;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer(function (req, res) {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  let body = fs.readFileSync(file);
  if (p === '/app.js') {
    // a test run must never post to the live ranking, so the test copy has no ranking address
    const s = body.toString('utf8').replace(/var BOARD_URL = '[^']*';/, "var BOARD_URL = '';"), at = s.lastIndexOf('})();');
    body = Buffer.from(s.slice(0, at) + '  window.__flyby = { game: game, store: store, launch: launch, C: C, view: view,\n' +
      // goTo(n) opens level n of the day straight away, without playing the ones before it
      '    goTo: function (n) { game.rec.stage = n - 1; store.cache = null; nextSystem(); },\n' +
      // leaveAt(ms) stops the home picture and draws the rocket leaving the station as it is ms after Play was pressed
      '    leaveAt: function (ms) { cancelAnimationFrame(homeRaf); homeRaf = 1e9; homeLeave = { t0: 0 }; drawHome(ms); } };\n' + s.slice(at));
  }
  // no service worker in a test run, so every load is the file on disk
  if (p === '/sw.js') body = Buffer.from('self.addEventListener("install", function () { self.skipWaiting(); });');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
}).listen(port, '127.0.0.1', function () { console.log('Flyby test copy on http://127.0.0.1:' + port); });
