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
  // A pretend ranking, so the ranking page, the weekly prize strip and the join form can be looked at
  // without the live one. It is only used when the test page asks for it:
  //   localStorage.setItem('flyby.board', location.origin + '/mock-board')   (and not on a ?try day)
  if (p.indexOf('/mock-board/') === 0) {
    let raw = '';
    req.on('data', function (c) { raw += c; });
    req.on('end', function () {
      let q = {}; try { q = JSON.parse(raw); } catch (e) { q = {}; }
      const names = ['Lena', 'Maximilian K.', 'ROCKETMAN', 'Sophie', 'Jonas', 'Wolfgang Amadeus', 'Mia', 'Ben', 'Emma', 'Noah', 'Lea', 'Finn'];
      const me = q.name || 'You', day = q.day || '2027-01-01', d = new Date(day + 'T12:00:00'), mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
      const key = function (x) { return x.toISOString().slice(0, 10); };
      const sent = p === '/mock-board/runs' || !!q.id;
      const top = names.slice(0, 10).map(function (n, i) { return { rank: i + 1, name: n, won: i < 8, probes: 9 + i * 2, cleared: 8 - (i > 7 ? i - 6 : 0) }; });
      const wtop = names.slice(0, 10).map(function (n, i) { return { rank: i + 1, name: n, points: 148 - i * 9 }; });
      const you = sent ? { rank: 4, name: me, won: true, probes: 14, cleared: 8 } : null, wyou = sent ? { rank: 7, name: me, points: 96 } : null;
      if (you) { top[3] = Object.assign({ you: true }, you); wtop[6] = Object.assign({ you: true }, wyou); }
      const out = { gen: 0, day: { count: 37, top: top, you: you }, week: { count: 112, from: key(mon), to: key(sun), top: wtop, you: wyou }, last: null };
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(out));
    });
    return;
  }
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
