/* The audit: plays the game in a hidden Chrome and tries everything that could stop somebody from playing.
 * Why: a walk by hand always starts from a healthy game. Players have weak wifi, full phones, old saves, wrong clocks and quick fingers.
 *
 *   node tools/audit.mjs              all checks, about two minutes
 *   node tools/audit.mjs offline save only the checks whose name has one of these words
 *   OLD=/folder/of/the/live/version node tools/audit.mjs update    also: does a phone with that version get the new one
 *   ROOT=/some/folder node tools/audit.mjs     another copy of the game, for example the one that is live
 *
 * It uses its own servers, its own browser profile and a pretend ranking, so it touches neither the test copy's save nor the live ranking.
 * Needs Google Chrome and Node 22 or newer. Run it before every publish, after node tools/stamp.cjs. */
import http from 'http'; import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { spawn } from 'child_process'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const ROOT = process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), TOOLS = path.dirname(fileURLToPath(import.meta.url));
const C = createRequire(import.meta.url)(path.join(ROOT, 'core.js')), sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

// ---------- a server per check, so every check has its own origin and its own save ----------
// net: ok, off (no connection), slow (every answer takes net.wait), portal (a wifi login page answers everything)
async function serve() {
  const s = { net: 'ok', wait: 15000, build: 'A', half: false, board: 'down', miss: [], hits: 0 };
  const rootOf = b => b === 'A' && s.old ? process.env.OLD : ROOT;      // build A can be the version that is live now
  const body = (p, build) => {
    let b = fs.readFileSync(path.join(rootOf(build), p));
    if (p === '/app.js') {
      let t = b.toString().replace(/var BOARD_URL = '[^']*';/, "var BOARD_URL = location.origin + '/__board';"), at = t.lastIndexOf('})();');
      t = t.slice(0, at) + '  window.__flyby = { game: game, store: store, launch: launch, C: C, view: view, build: "' + build + '", goTo: function (n) { game.rec.stage = n - 1; store.cache = null; nextSystem(); } };\n' + t.slice(at);
      b = Buffer.from(t);
    }
    if (p === '/core.js') b = Buffer.from(b.toString() + '\nself.__coreBuild = "' + build + '";');
    return b;
  };
  const worker = build => {
    let t = fs.readFileSync(path.join(rootOf(build), 'sw.js')).toString().replace(/var VERSION = '[^']+'/, "var VERSION = 'flyby-" + build + "'");
    if (/var SUMS/.test(t)) { const shell = eval(/var SHELL = (\[[\s\S]*?\]);/.exec(t)[1]), sums = {}; for (const n of shell) sums[n] = crypto.createHash('sha256').update(body('/' + (n === './' ? 'index.html' : n), build)).digest('hex').slice(0, 16); t = t.replace(/var SUMS = \{[^}]*\};/, () => 'var SUMS = ' + JSON.stringify(sums) + ';'); }
    return Buffer.from(t);
  };
  const srv = http.createServer(async (q, r) => {
    s.hits++;
    if (s.net === 'off') return q.socket.destroy();
    if (s.net === 'slow') await sleep(s.wait);
    if (s.net === 'portal') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<h1>Hotel wifi: please log in</h1>'); }
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.startsWith('/__board')) { if (s.board === 'down') return q.socket.destroy(); if (s.board === 'hang') return; r.writeHead(s.board === 'broken' ? 200 : 500, { 'Content-Type': 'text/plain' }); return r.end(s.board === 'broken' ? '{"day":' : '<html>error'); }
    if (p === '/__empty') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<title>empty</title>'); }
    if (p === '/tools/regress.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(fs.readFileSync(path.join(TOOLS, 'regress.js'))); }
    if (p.endsWith('/')) p += 'index.html';
    if (s.miss.includes(p) || !fs.existsSync(path.join(ROOT, p))) { r.writeHead(404); return r.end('not found'); }
    const b = p === '/sw.js' ? worker(s.build) : body(p, s.half ? 'A' : s.build);
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); r.end(b);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); s.url = 'http://localhost:' + srv.address().port + '/'; s.close = () => { srv.closeAllConnections(); srv.close(); };
  return s;
}

// ---------- Chrome, spoken to directly ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flyby-audit-'));
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--host-resolver-rules=MAP *.supabase.co 127.0.0.1:1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, no) => { let t = ''; chrome.stderr.on('data', d => { t += d; const m = /ws:\/\/\S+/.exec(t); if (m) ok(m[0]); }); setTimeout(() => no(new Error('Chrome did not start')), 15000); });
const ws = new WebSocket(wsUrl); await new Promise(r => { ws.onopen = r; });
let seq = 0; const calls = new Map(), ears = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const c = calls.get(d.id); calls.delete(d.id); d.error ? c.no(new Error(d.error.message)) : c.ok(d.result); } else if (d.sessionId && ears.has(d.sessionId)) ears.get(d.sessionId)(d.method, d.params); };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; calls.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

// What every page gets: small helpers to play with.
const LIB = `window.T = {
  $: function (id) { return document.getElementById(id); },
  sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
  until: async function (what, fn, ms) { var t = Date.now(); for (;;) { var v = false; try { v = fn(); } catch (e) { v = false; } if (v) return v; if (Date.now() - t > (ms || 15000)) throw new Error('waited in vain for: ' + what + ' (state ' + (window.__flyby && __flyby.game.state) + ', level ' + (window.__flyby && __flyby.game.stage) + ')'); await T.sleep(25); } },
  up: function () { return T.until('the home screen', function () { return window.__flyby && !T.$('home').hidden; }); },
  play: async function () { await T.up(); if (!T.$('opening').hidden) { T.$('opening').click(); await T.sleep(300); } for (var i = 0; i < 60 && !T.$('home').hidden; i++) { T.$('home-play').click(); await T.sleep(120); } await T.until('a level', function () { return T.$('home').hidden; }); },
  fly: async function (miss) { var g = __flyby.game; await T.until('a level to fly', function () { return g.state === 'aim' && T.$('sheet-arrive') ? T.$('sheet-arrive').hidden : g.state === 'aim'; }); var so = g.level.solution, b = g.level.bodies[0], dx = b.x - g.level.pad.x, dy = b.y - g.level.pad.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    g.aim = miss ? { vx: dx / d * 200, vy: dy / d * 200 } : { vx: so.vx, vy: so.vy }; __flyby.launch(); if (g.flight) g.flight.rate = 60; await T.until('the end of the flight', function () { return g.state !== 'fly'; }); return g.state; },
  next: async function () { var g = __flyby.game, was = g.stage; T.$('launch').click(); await T.until('the next level', function () { var a = T.$('sheet-arrive'); if (a && !a.hidden) T.$('arrive-go').click(); return g.stage === was + 1 && g.state === 'aim'; }); },
  // plays from here to the end of the day: misses[n] tries lost at level n
  day: async function (misses) { var g = __flyby.game, n; misses = misses || {}; for (;;) { var k = misses[g.stage] || 0; while (k-- > 0 && g.state === 'aim') await T.fly(true); if (g.state === 'over') break; await T.fly(); if (g.state === 'over') break; await T.next(); }
    await T.until('the page at the end of the day', function () { if (!T.$('flown').hidden && T.$('flown').classList.contains('late')) T.$('flown-next').click(); return !T.$('sheet-result').hidden; }, 20000); return g.rec.done; },
  save: function () { return JSON.parse(localStorage.getItem('flyby.v3')); }
};`;
async function open(url, o = {}) {
  const bc = o.in || (await send('Target.createBrowserContext')).browserContextId;
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId: bc, newWindow: true });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const p = { bc, errors: [], on: (m, x) => send(m, x, sessionId) }; let loaded = null;
  ears.set(sessionId, (m, x) => {
    if (m === 'Runtime.exceptionThrown') p.errors.push((x.exceptionDetails.exception?.description || x.exceptionDetails.text).split('\n').slice(0, 2).join(' '));
    if (m === 'Page.loadEventFired' && loaded) loaded();
    if (m === 'Page.javascriptDialogOpening') p.errors.push('a dialog: ' + x.message);
  });
  await p.on('Page.enable'); await p.on('Runtime.enable');
  await p.on('Emulation.setDeviceMetricsOverride', { width: o.w || 390, height: o.h || 844, deviceScaleFactor: o.dpr || 1, mobile: (o.w || 390) < 1000 });
  await p.on('Emulation.setTouchEmulationEnabled', { enabled: (o.w || 390) < 1000 });
  await p.on('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (o.reduce !== undefined) await p.on('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: o.reduce ? 'reduce' : 'no-preference' }] });
  if (o.tz) await p.on('Emulation.setTimezoneOverride', { timezoneId: o.tz });
  if (o.cpu) await p.on('Emulation.setCPUThrottlingRate', { rate: o.cpu });
  await p.on('Page.addScriptToEvaluateOnNewDocument', { source: LIB + (o.init || '') });
  p.load = async (u, wait = 20000) => { const done = new Promise(r => { loaded = r; }); await p.on('Page.navigate', { url: u }); await Promise.race([done, sleep(wait)]); loaded = null; };
  p.reload = async (wait = 20000) => { const done = new Promise(r => { loaded = r; }); await p.on('Page.reload'); await Promise.race([done, sleep(wait)]); loaded = null; };
  p.eval = async js => { const r = await p.on('Runtime.evaluate', { expression: '(async function () { ' + js + ' })()', awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).split('\n')[0]); return r.result.value; };
  // a real tap, at the middle of an element; n: 2 for a double tap
  p.tap = async (sel, n = 1, gap = 90) => { const q = await p.eval(`var e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];`); if (!q) throw new Error('nothing to tap: ' + sel);
    for (let i = 0; i < n; i++) { if (i) await sleep(gap); for (const type of ['mousePressed', 'mouseReleased']) await p.on('Input.dispatchMouseEvent', { type, x: q[0], y: q[1], button: 'left', clickCount: 1 }); } };
  p.back = async () => { const h = await p.on('Page.getNavigationHistory'); if (h.currentIndex < 1) return false; await p.on('Page.navigateToHistoryEntry', { entryId: h.entries[h.currentIndex - 1].id }); await sleep(700); return true; };
  p.shot = async f => fs.writeFileSync(f, Buffer.from((await p.on('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  p.close = async () => { ears.delete(sessionId); await send('Target.closeTarget', { targetId }); };
  if (url) await p.load(url);
  return p;
}
const ready = p => p.eval(`await navigator.serviceWorker.ready; await T.until('the saved copy', async function () { return true; }); for (var i = 0; i < 200; i++) { if (navigator.serviceWorker.controller) return true; await T.sleep(50); } throw new Error('no service worker');`);
// Can it be played from here? Home opens, a level opens, the rocket flies, the level is won.
const playable = `await T.up(); await T.play(); await T.fly(); if (!/cleared|over/.test(__flyby.game.state)) throw new Error('the right shot did not win');`;
const seedSave = (o = {}) => `if (!localStorage.getItem('flyby.v3')) localStorage.setItem('flyby.v3', JSON.stringify(Object.assign({ v: 3, sound: false, coached: true, days: {}, stats: { played: 3, cleared: 3, streak: 3, best: 3, last: '2026-12-31', bestRun: 11 }, look: { paint: 'classic', trail: 'line', boost: 'twin' }, seen: ['classic', 'line', 'twin'], stories: {}, kept: [] }, ${JSON.stringify(o)})));`;
const clock = iso => `(function () { var D = Date, off = new D('${iso}').getTime() - D.now(); window.__shift = function (ms) { off += ms; }; function F(a, b, c, d, e, f, g) { if (!(this instanceof F)) return new F().toString(); var n = arguments.length; return n === 0 ? new D(D.now() + off) : n === 1 ? new D(a) : new D(a, b, c === undefined ? 1 : c, d || 0, e || 0, f || 0, g || 0); } F.prototype = D.prototype; F.now = function () { return D.now() + off; }; F.UTC = D.UTC; F.parse = D.parse; window.Date = F; })();`;
const HIDE = `(function () { var h = false; Object.defineProperty(document, 'hidden', { get: function () { return h; } }); Object.defineProperty(document, 'visibilityState', { get: function () { return h ? 'hidden' : 'visible'; } }); window.__hide = function (v) { h = v; document.dispatchEvent(new Event('visibilitychange')); }; })();`;

const checks = {};
const check = (name, fn) => { checks[name] = fn; };
const must = (ok, what) => { if (!ok) throw new Error(what); };

// ---------- connection ----------
check('first visit, film and lesson', async (s, bag) => { const p = await bag(s.url + '?lang=en'); await p.eval(`await T.until('the film', function () { return !T.$('opening').hidden; }); await T.until('the end of the film', function () { return T.$('opening').hidden; }, 12000);` + playable); await p.reload(); await p.eval(`await T.play(); if (__flyby.game.stage !== 2) throw new Error('reopened at level ' + __flyby.game.stage + ', not 2');`); });
check('offline, whole day', async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: seedSave() }); await ready(p); await p.reload(); s.net = 'off'; await p.reload(); await p.eval(`await T.play(); var d = await T.day({ 2: 1 }); if (d !== 'won') throw new Error('the day ended ' + d);`); });
check('offline, lost in the middle of a level', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.eval(playable); s.net = 'off'; await p.eval('await T.next(); await T.fly(true); await T.fly();'); await p.reload(); await p.eval(`await T.play(); if (__flyby.game.stage !== 3) throw new Error('reopened at level ' + __flyby.game.stage);`); });
check('offline, opened by another address', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); s.net = 'off'; for (const u of ['index.html', '?lang=de', '?source=pwa']) { await p.load(s.url + u); await p.eval(playable.replace('await T.fly();', '').replace(/if \(!.*$/, '')); } });
check('slow connection, second visit', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); s.net = 'slow'; const t = Date.now(); p.load(s.url, 1); await sleep(300); await p.eval('await T.up();'); must(Date.now() - t < 2500, 'home took ' + (Date.now() - t) + ' ms to open'); await p.eval(playable); });
check('hotel wifi login page', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); s.net = 'portal'; await p.reload(); await p.eval(playable); await p.eval(`await fetch('art/at-mars.webp').catch(function () {});`); s.net = 'ok'; await p.reload(); await p.eval('await T.up();'); const t = await p.eval(`return (await fetch('art/at-mars.webp')).headers.get('Content-Type');`); must(/image/.test(t), 'the login page was kept as a picture'); });
check('a file is missing on the first visit', async (s, bag) => { s.miss = ['/core.js']; const p = await bag(s.url, { init: seedSave() }); const t = await p.eval(`await T.sleep(500); var n = T.$('no-start'); return [n && n.textContent, !!localStorage.getItem('flyby.v3')];`); must(t[0], 'the page stays dead and says nothing'); must(t[1], 'the save was taken away'); s.miss = []; await p.on('Network.enable'); await p.on('Network.setCacheDisabled', { cacheDisabled: true }); await p.reload(); await p.eval(playable); p.errors.length = 0; });
// ---------- updates ----------
check('update while in a level', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); await p.eval('await T.play();'); s.build = 'B'; await p.eval(`window.__same = 1; await (await navigator.serviceWorker.getRegistration()).update(); await T.sleep(2500); if (!window.__same) throw new Error('reloaded in the middle of a level');`); await p.eval(`await T.fly(); T.$('btn-home').click();`).catch(() => 0); await sleep(3500); const b = await p.eval('await T.up(); return [__flyby.build, self.__coreBuild];'); must(b.join() === 'B,B', 'on the home screen the version is ' + b); await p.eval(`await T.play(); if (__flyby.game.stage !== 2) throw new Error('the level won was lost');`); });
check('update while on the home screen', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); await p.eval('await T.up();'); s.build = 'B'; await p.reload(); await sleep(4500); const b = await p.eval('await T.up(); return [__flyby.build, self.__coreBuild];'); must(b.join() === 'B,B', 'the version is ' + b); await p.eval(playable); });
if (process.env.OLD) check('update from the live version', async (s, bag) => { s.old = true; const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); await p.eval(playable); s.build = 'B'; s.old = true; for (let i = 0; i < 3; i++) { await p.reload(); await sleep(3000); } const b = await p.eval(`await T.up(); return [__flyby.build, self.__coreBuild, !!window.__flybyUp];`); must(b.join() === 'B,B,true', 'the version is ' + b); await p.eval(`await T.play(); if (__flyby.game.stage !== 2) throw new Error('progress lost');`); s.net = 'off'; await p.reload(); await p.eval(`await T.play(); await T.fly();`); });
check('update only half there', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); s.build = 'B'; s.half = true; await p.reload(); await sleep(2500); await p.eval('await T.up();'); s.half = false; for (let i = 0; i < 2; i++) { await p.reload(); await sleep(3000); } const b = await p.eval('await T.up(); return [__flyby.build, self.__coreBuild];'); must(b.join() === 'B,B', 'stuck at ' + b); await p.eval(playable); });
check('update on a weak connection', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await ready(p); await p.reload(); s.build = 'B'; s.net = 'slow'; s.wait = 2990; for (let i = 0; i < 3; i++) { p.load(s.url, 1); await sleep(6500); const b = await p.eval('await T.up(); return [__flyby.build, self.__coreBuild];'); must(b[0] === b[1], 'mixed: app ' + b[0] + ' with core ' + b[1]); } });
// ---------- the phone ----------
const broken = { 'storage blocked': `Object.defineProperty(window, 'localStorage', { get: function () { throw new DOMException('no', 'SecurityError'); } }); Object.defineProperty(window, 'sessionStorage', { get: function () { throw new DOMException('no', 'SecurityError'); } });`,
  'storage full': `Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };`, 'no 3D graphics': `var gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k) { return /webgl/.test(k) ? null : gc.apply(this, arguments); };`,
  'no background worker': `window.Worker = function () { throw new Error('no'); };`, 'worker file fails': `var WK = window.Worker; window.Worker = function () { return new WK('no-such-file.js'); };`, 'no sound': `delete window.AudioContext; delete window.webkitAudioContext;`, 'sound throws': `window.AudioContext = function () { throw new Error('no'); };`,
  'no service worker': `delete Navigator.prototype.serviceWorker;`, 'an old browser': `delete window.ResizeObserver; delete window.visualViewport; delete navigator.__proto__.vibrate; delete window.AbortController; delete Document.prototype.fonts; if (window.crypto) delete Crypto.prototype.randomUUID;` };
for (const k in broken) check('phone: ' + k, async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: broken[k] }); await p.eval(`await T.play(); var d = await T.day(); if (d !== 'won') throw new Error('the day ended ' + d);`); });
check('phone: graphics chip lost and back', async (s, bag) => { const p = await bag(s.url, { init: seedSave() + `var gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k) { var g = gc.apply(this, arguments); if (/webgl/.test(k) && g) window.__gl = g; return g; };` }); const ok = await p.eval(`await T.up(); var x = __gl.getExtension('WEBGL_lose_context'); x.loseContext(); await T.sleep(400); x.restoreContext(); await T.sleep(600); return FlybySpace.ok;`); must(ok, 'the planets stay flat until the game is opened again'); await p.eval(playable); });
check('phone: very slow', async (s, bag) => { const p = await bag(s.url, { init: seedSave(), cpu: 8 }); const t = Date.now(); await p.eval('await T.up();'); await p.eval(playable); must(Date.now() - t < 20000, 'took ' + (Date.now() - t)); });
check('phone: slowest level of the year', async (s, bag) => { const p = await bag(s.url, { init: seedSave() + clock('2027-12-31T09:00:00'), cpu: 4 }); await p.eval(`await T.play(); for (var i = 1; i < 8; i++) { await T.fly(); var t = performance.now(), g = __flyby.game; window.__gap = 0; var l = t, iv = setInterval(function () { var n = performance.now(); __gap = Math.max(__gap, n - l); l = n; }, 20); await T.until('level ' + (i + 1), function () { var a = T.$('sheet-arrive'); if (a && !a.hidden) T.$('arrive-go').click(); else if (g.state === 'cleared' && !T.$('launch').disabled) T.$('launch').click(); return g.stage === i + 1 && g.state === 'aim'; }, 40000); clearInterval(iv); if (__gap > 2500) throw new Error('the screen froze for ' + Math.round(__gap) + ' ms before level ' + (i + 1)); }`); });
check('phone: less motion, whole day', async (s, bag) => { const p = await bag(s.url, { init: seedSave(), reduce: true }); await p.eval(`await T.play(); var d = await T.day({ 1: 2 }); if (d !== 'won') throw new Error(d);`); });
// ---------- the clock ----------
for (const d of ['1970-01-01T12:00:00', '2026-12-01T12:00:00', '2027-02-28T23:30:00', '2027-03-28T01:30:00', '2027-10-31T02:30:00', '2028-02-29T12:00:00', '2031-07-14T12:00:00']) check('clock: ' + d.slice(0, 10), async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: seedSave() + clock(d) }); await p.eval(playable); const t = await p.eval(`T.$('btn-home').click(); await T.sleep(600); return document.getElementById('home').innerText.replace(/\\s+/g, ' ');`); must(!/NaN|undefined|Invalid|Day -|Day 0\b/.test(t), 'the home screen says: ' + t.slice(0, 120)); });
for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kathmandu']) check('time zone: ' + tz, async (s, bag) => { const p = await bag(s.url, { init: seedSave(), tz }); await p.eval(playable); });
check('clock: a whole day before day 1', async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: seedSave() + clock('2026-11-05T12:00:00') }); await p.eval(`await T.play(); var d = await T.day(); if (d !== 'won') throw new Error(d);`); });
check('midnight: in a level, on home, on a page', async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: seedSave() + clock('2027-01-05T23:58:00') + HIDE }); await p.eval(playable + `await T.next(); await T.fly(true); __hide(true); __shift(300000); __hide(false); await T.sleep(600); var g = __flyby.game; if (g.key !== '2027-01-06' || g.stage !== 1 || g.state !== 'aim') throw new Error('in a level: ' + g.key + ' level ' + g.stage + ' ' + g.state); await T.fly(); T.$('btn-home').click(); await T.sleep(600); __hide(true); __shift(864e5); __hide(false); await T.sleep(500); if (!/7 Jan/.test(T.$('home').innerText)) throw new Error('the home screen still shows the old day'); T.$('btn-help').click(); await T.sleep(200); __hide(true); __shift(864e5); __hide(false); await T.sleep(600); await T.play(); await T.fly(); if (g.key !== '2027-01-08') throw new Error(g.key);`); });
check('midnight: while the game stays open', async (s, bag) => { const p = await bag(s.url, { init: seedSave() + clock('2027-01-05T23:58:00') }); await p.eval(playable + `await T.next(); __shift(300000); await T.fly(); await T.next(); if (__flyby.game.key !== '2027-01-05') throw new Error('the day changed in the middle');`); });
// ---------- the save ----------
const junk = [null, 0, -1, 1e9, 'x', '', true, [], [1], {}, { a: 1 }, { '2027-01-01': 1 }];
const today = `(function () { var d = new Date(); function p(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })()`;
const fuzz = (name, build) => check('save: ' + name, async (s, bag) => {
  const bad = [], list = build();       // three windows side by side, each with a save of its own
  await Promise.all([0, 1, 2].map(async () => { const p = await bag(s.url + '__empty', {}); while (list.length) { const [label, js] = list.shift();
    p.errors.length = 0;
    await p.load(s.url + '__empty'); await p.eval(`localStorage.clear(); var key = ${today}; var s = { v: 3, sound: false, coached: true, name: 'Comet-12', id: 'abc', days: {}, stats: { played: 3, cleared: 2, streak: 2, best: 2, last: '2026-12-31', bestRun: 11 }, look: { paint: 'classic', trail: 'line', boost: 'twin', body: 'classic' }, seen: ['classic'], kept: ['classic'], prizes: [], special: {}, stories: { 1: 1 }, chapters: {}, trip: { fuel: 13, got: [3, 2], leg: [1, 1], days: {} }, cache: null }; s.days[key] = { gen: ${C.GEN}, stage: 2, used: [1, 2], shots: [], log: [[[1, -90]], [[1, -90], [2, -90]]], done: null }; ${js}; localStorage.setItem('flyby.v3', typeof s === 'string' ? s : JSON.stringify(s));`);
    await p.load(s.url + '?lang=en');
    try { await p.eval(`await T.until('home', function () { return window.__flyby && !T.$('home').hidden; }, 6000); T.$('btn-log') && T.$('btn-log').click(); await T.sleep(120); document.querySelectorAll('.sheet:not([hidden]) [data-close]').forEach(function (b) { b.click(); }); if (__flyby.game.rec.done) { T.$('home-play').click(); await T.until('the end page', function () { return !T.$('sheet-result').hidden || !T.$('flown').hidden; }); return; } await T.play(); await T.until('a level', function () { return /aim|cleared|over/.test(__flyby.game.state); }); if (T.$('sheet-arrive') && !T.$('sheet-arrive').hidden) { T.$('arrive-go').click(); await T.sleep(200); } if (__flyby.game.state === 'aim') await T.fly();`); if (p.errors.length) bad.push(label + ': ' + p.errors[0]); } catch (e) { bad.push(label + ': ' + e.message.slice(0, 90) + (p.errors[0] ? ' / ' + p.errors[0].slice(0, 110) : '')); }
  } p.errors.length = 0; }));
  must(!bad.length, bad.length + ' of them: ' + bad.slice(0, 6).join(' | '));
});
const J = JSON.stringify;
fuzz('not a save at all', () => ['', 'x', '{', 'null', '[]', '5', '{"v":3}', '{"v":2,"days":{}}'].map(v => ['"' + v + '"', `s = ${J(v)}`]));
for (const f of ['days', 'stats', 'look', 'seen']) fuzz('damaged ' + f, () => junk.map(v => [f + '=' + J(v), `s.${f} = ${J(v)}`]));
for (const f of ['kept', 'prizes', 'special', 'stories']) fuzz('damaged ' + f, () => junk.map(v => [f + '=' + J(v), `s.${f} = ${J(v)}`]));
for (const f of ['chapters', 'trip', 'cache', 'name']) fuzz('damaged ' + f, () => junk.map(v => [f + '=' + J(v), `s.${f} = ${J(v)}`]));
fuzz('damaged level in the save', () => ['{}', '{ beacons: [] }', '{ bodies: null, beacons: [{}] }', 'null'].map(v => ['level=' + v, `s.cache = { seed: key + '/3', gen: ${C.GEN}, level: ${v} }`]));
for (const f of ['stage', 'used', 'shots']) fuzz('damaged run, ' + f, () => junk.concat([[[1]], [['a', 'b']], [1, 2, 3, 4, 5, 6, 7, 8, 9], 7, 8, 9]).map(v => [f + '=' + J(v), `s.days[key].${f} = ${J(v)}`]));
for (const f of ['log', 'done', 'hops', 'arrive', 'gen']) fuzz('damaged run, ' + f, () => junk.concat(['won', 'lost', [99], 99]).map(v => [f + '=' + J(v), `s.days[key].${f} = ${J(v)}`]));
check('save: open twice, app and browser', async (s, bag) => { const a = await bag(s.url, { init: seedSave() + HIDE }); await a.eval('await T.up(); __hide(true);'); const b = await bag(s.url, { in: a.bc }); await b.eval(`await T.play(); await T.fly(); await T.next(); await T.fly();`); await a.eval('__hide(false);').catch(() => 0); await sleep(1500); await a.eval(`await T.play(); if (__flyby.game.stage !== 3) throw new Error('the first window shows level ' + __flyby.game.stage + ', not 3'); await T.fly(); if (T.save().days[__flyby.game.key].used.length !== 3) throw new Error('progress lost');`); });
// ---------- closing, double taps, Back ----------
const shut = `__flyby.launch();`;
const aimRight = `var g = __flyby.game; g.aim = { vx: g.level.solution.vx, vy: g.level.solution.vy };`;
check('closed while the winning rocket flies', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await p.eval(`await T.play(); ${aimRight} ${shut}`); await p.reload(); await p.eval(`await T.sleep(400); var u = T.save().days[__flyby.game.key].used; if (u.join() !== '1') throw new Error('the win was not counted: ' + u); await T.play(); await T.next(); if (__flyby.game.stage !== 2) throw new Error('level ' + __flyby.game.stage);`); });
check('closed while the last winning rocket flies', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await p.eval(`await T.play(); for (var i = 1; i < 8; i++) { await T.fly(); await T.next(); } ${aimRight} ${shut}`); await p.reload(); await p.eval(`await T.sleep(3000); var r = T.save().days[__flyby.game.key]; if (r.done !== 'won') throw new Error('the day is ' + r.done); if (!T.$('flown').hidden || !T.$('sheet-result').hidden) throw new Error('the end opened by itself over the home screen'); T.$('home-play').click(); await T.until('the end page', function () { if (!T.$('flown').hidden && T.$('flown').classList.contains('late')) T.$('flown-next').click(); return !T.$('sheet-result').hidden; }, 20000);`); });
check('closed during a miss, and on the last try', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await p.eval(`await T.play(); var g = __flyby.game; for (var i = 0; i < __flyby.C.PROBES - 1; i++) await T.fly(true); if (g.state !== 'aim') throw new Error('over too early'); var b = g.level.bodies[0]; g.aim = { vx: b.x - g.level.pad.x, vy: b.y - g.level.pad.y }; __flyby.launch();`); await p.reload(); await p.eval(`await T.sleep(500); var r = T.save().days[__flyby.game.key]; if (r.done !== 'lost') throw new Error('out of tries, but the day is ' + r.done); T.$('home-play').click(); await T.until('the end page', function () { return !T.$('sheet-result').hidden; });`); });
check('a lost day, and all tries gone at level 4', async (s, bag) => { const p = await bag(s.url + '?lang=de', { init: seedSave() }); await p.eval(`await T.play(); var d = await T.day({ 4: 99 }); if (d !== 'lost') throw new Error(d); T.$('btn-dock').click(); await T.sleep(900); if (T.$('home').hidden) throw new Error('not back home'); T.$('home-play').click(); await T.until('the end page again', function () { if (!T.$('flown').hidden && T.$('flown').classList.contains('late')) T.$('flown-next').click(); return !T.$('sheet-result').hidden; }, 20000);`); });
check('double taps', async (s, bag) => { const p = await bag(s.url, { init: seedSave({ trip: { fuel: 3, got: [], leg: [3, 3], days: {} } }) }); await p.eval('await T.up();'); await p.tap('#home-play', 2); await p.eval(`await T.until('a level', function () { return T.$('home').hidden; }); await T.sleep(700);`); let g = await p.eval('return [__flyby.game.state, __flyby.game.rec.shots.length];'); must(g.join() === 'aim,0', 'after a double tap on Play: ' + g);
  await p.eval(aimRight); await p.tap('#launch', 2); await p.eval(`__flyby.game.flight.rate = 60; await T.until('the win', function () { return __flyby.game.state === 'cleared'; }); await T.sleep(600);`);
  await p.tap('#launch', 2); await sleep(1200); const a = await p.eval(`return T.$('sheet-arrive') ? [!T.$('sheet-arrive').hidden, __flyby.game.stage] : [];`); must(a[0] === true, 'a double tap on Next level closed the page for the Moon'); await p.tap('#arrive-go', 2); await sleep(1300); g = await p.eval('return [__flyby.game.state, __flyby.game.stage, __flyby.game.rec.shots.length];'); must(g.join() === 'aim,2,0', 'after a double tap on Next level: ' + g);
  await p.eval(aimRight + 'await T.fly(); await T.sleep(600);'); await p.tap('#launch', 2); await sleep(900); g = await p.eval('return [__flyby.game.state, __flyby.game.stage, __flyby.game.rec.shots.length];'); must(g.join() === 'aim,3,0', 'a double tap on Next level cost a try: ' + g); await p.eval('await T.sleep(500);'); await p.tap('#btn-home', 2); await sleep(900); must(await p.eval(`return !T.$('home').hidden && document.querySelectorAll('.sheet:not([hidden])').length === 0;`), 'a double tap on Home opened something'); });
check('the Back button', async (s, bag) => { const p = await bag(s.url + '?lang=en', { init: seedSave() }); const at = () => p.eval(`var o = document.querySelector('.sheet:not([hidden])'); return !window.__flyby ? 'left' : o ? o.id : T.$('home').hidden ? 'level' : 'home';`); await p.eval('await T.up();'); const ids = await p.eval(`return ['home-hangar', 'home-trip', 'home-log'].filter(function (i) { return T.$(i); });`);
  for (const id of ids) { await p.eval(`T.$('${id}').click(); await T.until('a page', function () { return document.querySelector('.sheet:not([hidden])'); }, 5000); await T.sleep(700);`); await p.back(); await sleep(900); const w = await at(); must(w === 'home', 'Back from ' + id + ' leads to ' + w); await sleep(900); }
  await p.eval('await T.play(); await T.sleep(500);'); await p.back(); let w = await at(); must(w === 'home', 'Back from a level leads to ' + w); await sleep(600); await p.eval(`await T.play(); await T.sleep(500); T.$('btn-help').click(); await T.sleep(700);`); await p.back(); w = await at(); must(w === 'level', 'Back from the help page leads to ' + w); await p.eval(`await T.sleep(500); T.$('btn-home').click(); await T.sleep(900);`); const n = await p.on('Page.getNavigationHistory'); must(n.currentIndex === 1, 'the home screen is ' + n.currentIndex + ' steps deep: leaving takes more than one Back'); });
check('turned sideways and resized in flight', async (s, bag) => { const p = await bag(s.url, { init: seedSave() }); await p.eval(`await T.play(); ${aimRight} ${shut}`); for (const [w, h] of [[844, 390], [390, 844], [390, 500], [1024, 768], [320, 568]]) { await p.on('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true }); await sleep(250); } await p.eval(`if (__flyby.game.flight) __flyby.game.flight.rate = 60; await T.until('the win', function () { return __flyby.game.state === 'cleared'; }); await T.next(); await T.fly();`); });
// ---------- the ranking is down ----------
for (const b of ['down', 'error', 'broken', 'hang']) check('ranking: ' + b, async (s, bag) => { s.board = b; const p = await bag(s.url + '?lang=en', { init: seedSave({ name: 'Comet-12', id: 'abc' }) }); await p.eval(`await T.play(); var d = await T.day(); if (d !== 'won') throw new Error(d); T.$('result-rank').click(); await T.sleep(${b === 'hang' ? 1500 : 5000}); document.querySelector('.sheet:not([hidden]) [data-close]').click(); await T.sleep(700);`); });
// ---------- the trip: every place, its page and its rocket ----------
for (const lang of ['en', 'de']) check('every place reached, ' + lang, async (s, bag) => { const at = [4, 12, 22, 34, 46, 58, 72, 86, 102, 120, 140, 164]; for (const [w, h] of [[320, 568], [390, 844]]) for (let i = 0; i < 12; i++) { const p = await bag(s.url + '?lang=' + lang, { w, h, init: `localStorage.removeItem('flyby.v3');` + seedSave({ trip: { fuel: at[i] - 1, got: Array(i).fill(2), leg: [1, 1], days: {} } }) }); const r = await p.eval(`await import('/tools/regress.js'); await T.play(); await T.fly(); T.$('launch').click(); await T.until('the page for the place', function () { return !T.$('sheet-arrive').hidden; }, 4000); await T.sleep(900); var i = T.$('arrive-pic'); return [__regress.audit(), i.naturalWidth > 0, T.$('arrive-title').textContent, window.FlybyLang.missed()];`); must(!r[0].length, r[2] + ' ' + w + ': ' + r[0]); must(r[1], r[2] + ': no photograph'); must(!r[3].length, 'not in German: ' + r[3]); if (process.env.SHOTS) await p.shot(path.join(process.env.SHOTS, `arrive-${lang}-${w}-${i}.png`)); await p.close(); } });
check('stand mode, offline, two visitors', async (s, bag) => { const p = await bag(s.url + '?stand&lang=de', {}); await ready(p); await p.reload(); s.net = 'off'; for (let i = 0; i < 2; i++) { await p.eval(`await T.play(); for (var i = 1; i <= 3; i++) { await T.fly(); if (i < 3) await T.next(); } await T.until('the end page', function () { return !T.$('sheet-stand').hidden; }); T.$('stand-next').click();`).catch(e => { if (!/context|navigat/i.test(e.message)) throw e; }); await sleep(2500); } });

// ---------- every screen, for text that is cut, overlaps or runs off the side ----------
const sizes = { 'small phone': [320, 568], phone: [375, 740], 'tall phone': [412, 915], tablet: [768, 1024], computer: [1280, 800] };
for (const lang of ['en', 'de']) for (const k in sizes) for (const walk of [['walkHome', 'walkRocket'], ['walkHomeStates', 'walkFacts'], ['walkLevels', 'walkBar', 'walkSky'], ['walkResult', 'walkEnding']]) check('screens: ' + lang + ', ' + k + ', ' + walk.join(' '), async (s, bag) => {
  for (const w of walk) { const p = await bag(s.url + '?lang=' + lang, { w: sizes[k][0], h: sizes[k][1], init: seedSave({ name: 'Comet-12', id: 'abc', trip: w === 'walkEnding' ? { fuel: 164, got: Array(12).fill(2), leg: [0, 0], days: {}, lap: 1, pos: 0, lf: 0, end: '2026-12-31' } : { fuel: 47, got: [3, 2, 1, 3, 2], leg: [1, 1], days: {} }, stories: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1 } }) });
    await p.eval(`await T.up(); await import('/tools/regress.js');`);
    if (/Result|Ending|Sky/.test(w)) { await p.eval(`var y = new Date(); y.setDate(y.getDate() - 1); __regress.fakeDay([1, 1, 2, 1, 1, 3, 1, 1], false, y.getFullYear() + '-' + ('0' + (y.getMonth() + 1)).slice(-2) + '-' + ('0' + y.getDate()).slice(-2)); __regress.fakeDay([1, 2, 1, 3, 1, 2, 1, 2]); var v = localStorage.getItem('flyby.v3'); window.addEventListener('pagehide', function () { localStorage.setItem('flyby.v3', v); });`); await p.reload(); await p.eval(`await T.up(); await import('/tools/regress.js');`); }
    if (w === 'walkSky') await p.eval('await T.sleep(4000);');       // the Logbook makes its pictures of both days first
    if (/Levels|Bar/.test(w)) await p.eval('await T.play();');
    const r = await p.eval(`var r = await __regress.${w}(); return [r, __regress.errors, window.FlybyLang.missed()];`), bad = r[0] && Object.keys(r[0]).length ? JSON.stringify(r[0]) : '';
    must(!bad, w + ': ' + bad.slice(0, 700)); must(!r[1].length, w + ': ' + r[1]); must(lang === 'en' || !r[2].length, w + ', not in German: ' + r[2].slice(0, 5)); await p.close(); }
});

// ---------- run ----------
const want = process.argv.slice(2), names = Object.keys(checks).filter(n => !want.length || want.some(w => n.includes(w))), t0 = Date.now(); let next = 0, fails = 0; const lines = [];
async function lane() {
  while (next < names.length) {
    const n = names[next++], s = await serve(), pages = []; let why = '';
    const bag = async (u, o) => { const p = await open(u, o); pages.push(p); return p; };
    try { await Promise.race([checks[n](s, bag), sleep(+process.env.LIMIT || 100000).then(() => { throw new Error('took too long'); })]); const e = pages.flatMap(p => p.errors); if (e.length) why = 'script errors: ' + [...new Set(e)].slice(0, 3).join(' | '); } catch (e) { why = e.message + (pages.some(p => p.errors.length) ? '  [' + pages.flatMap(p => p.errors)[0].slice(0, 160) + ']' : ''); }
    if (why) fails++; lines.push([n, why]); console.log((why ? 'FAIL  ' : 'ok    ') + n + (why ? '\n        ' + why : ''));
    for (const p of pages) { await p.close().catch(() => 0); } s.close();
  }
}
await Promise.all(Array.from({ length: Math.min(+process.env.LANES || 6, names.length) }, lane));
console.log('\n' + (names.length - fails) + ' of ' + names.length + ' checks passed, ' + Math.round((Date.now() - t0) / 1000) + ' s');
ws.close(); chrome.kill(); await sleep(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* Chrome still closing */ }
process.exit(fails ? 1 : 0);
