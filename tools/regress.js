/* Layout and wording checks for the test copy (node tools/play-server.cjs).
 *
 * Why: German words are longer than English ones and phones come in many sizes, so a
 * screen that looks right on one phone in English can break on another in German.
 * These checks look at the screen that is open right now and list what is wrong.
 *
 * Use, in the browser console of the test copy:
 *   await import('/tools/regress.js'); __regress.audit()   // problems on this screen, [] when clean
 *   __regress.errors                                        // script errors since it was loaded
 * It only reads the page. It never plays, saves or sends anything.
 */
(function () {
  if (window.__regress) return;
  var errors = [];
  window.addEventListener('error', function (e) { errors.push(String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { errors.push('promise: ' + String(e.reason)); });
  function shown(el) {
    if (!el.getClientRects().length) return false;
    var s = getComputedStyle(el);
    return s.visibility !== 'hidden' && +s.opacity > 0.05;
  }
  function name(el) { return (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && el.className.baseVal === undefined ? '.' + String(el.className).split(' ')[0] : '')) + ' "' + (el.textContent || '').trim().slice(0, 28) + '"'; }
  function hit(a, b, gap) { return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap; }
  // Every text on the screen, by typeface, weight and size: window.__types collects them over all screens that are visited.
  function lettering(el, out) {
    var s = getComputedStyle(el), key = (/Condensed/.test(s.fontFamily.split(',')[0]) ? 'narrow' : /Barlow/.test(s.fontFamily.split(',')[0]) ? 'wide' : s.fontFamily.split(',')[0]) + ' ' + s.fontWeight + ' ' + Math.round(parseFloat(s.fontSize) * 10) / 10;
    var all = window.__types = window.__types || {}, path = [], e = el;
    for (var i = 0; i < 3 && e && e !== document.body; i++, e = e.parentElement) path.unshift(e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : ''));
    (all[key] = all[key] || {})[path.join(' ')] = (el.textContent || '').trim().slice(0, 34);
  }
  // The seven letterings of style.css (--f-page to --f-note) are the only ones allowed, so a new size cannot slip in by the back door.
  var seven = null;
  function wrongLettering(el) {
    var s = getComputedStyle(el), root = getComputedStyle(document.documentElement), narrow = /Condensed/.test(s.fontFamily.split(',')[0]), size = parseFloat(s.fontSize), w = +s.fontWeight;
    if (size === 0 || el.closest('.lib-set')) return '';
    var key = (narrow ? 'narrow ' : 'wide ') + w + ' ' + Math.round(size * 10) / 10;
    if (el.matches('button:not(.text)') && !narrow) return 'a key in the wide lettering';
    if (el.closest('#album-page')) return size < 10 ? key : '';                     // printed on the page, so it grows with the page
    seven = ['page', 'head', 'part', 'name', 'lead', 'body', 'note'].map(function (n) { var m = /(\d+) (\d+)px/.exec(root.getPropertyValue('--f-' + n)); return [+m[1] === 700, +m[2]]; });
    return seven.some(function (f) { return f[0] === narrow && Math.abs(f[1] - size) < 0.1; }) && (narrow ? w >= 600 : w === 500 || w === 600) ? '' : key;
  }
  function audit() {
    var out = [], W = window.innerWidth, H = window.innerHeight;
    // the top open layer: a sheet if one is open, else home if shown, else the level
    var sheet = document.querySelector('.sheet:not([hidden]):not(.behind)'), home = document.getElementById('home');
    var fl = document.getElementById('flown');
    var root = fl && !fl.hidden && !fl.classList.contains('under') ? fl : (sheet || (home && !home.hidden ? home : document.body));
    // the ink stamp on the result floats over the page: it must not lie on the title, the date or the badges
    var stamp = document.getElementById('result-stamp');
    if (sheet && sheet.id === 'sheet-result' && stamp && stamp.firstChild) {
      var sr = stamp.getBoundingClientRect(), pad = 6;   // the rotated box and the line box both hold some air
      ['result-title', 'result-sub'].forEach(function (id) {
        var rg = document.createRange(); rg.selectNodeContents(document.getElementById(id));
        var rs = rg.getClientRects();
        for (var k = 0; k < rs.length; k++) if (rs[k].right > sr.left + pad && rs[k].left < sr.right - pad && rs[k].bottom > sr.top + pad && rs[k].top < sr.bottom - pad) { out.push('the stamp lies on #' + id); break; }
      });
    }
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!shown(el) || el.tagName === 'CANVAS' || el.closest('svg')) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 3 || r.height < 3 || el.closest('.vh')) continue;   // .vh is text for screen readers only
      var own = false;
      for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.nodeValue.trim()) own = true;
      if (own) { lettering(el, out); var odd = wrongLettering(el); if (odd) out.push('lettering ' + odd + ': ' + name(el)); }
      if (own && (r.right > W + 1 || r.left < -1)) out.push('off the side: ' + name(el) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      if (own && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') out.push('text cut off: ' + name(el));
      if (/^(BUTTON|A)$/.test(el.tagName) && el.matches('.btn, .pin, .launch, [role=tab], .seg button')) {
        var lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.2;
        var rg = document.createRange(); rg.selectNodeContents(el);
        var rows = {}, rs = rg.getClientRects();
        for (var k = 0; k < rs.length; k++) if (rs[k].width > 1) rows[Math.round(rs[k].top / (lh * 0.6))] = 1;
        if (Object.keys(rows).length > 1 && !el.querySelector('br, strong, small')) out.push('button text on two lines: ' + name(el));
        if (!sheet && (r.bottom > H + 1)) out.push('button below the screen: ' + name(el));
      }
    }
    // home: labels apart from each other and from the words below
    if (root === home) {
      var pins = [].slice.call(home.querySelectorAll('.pin')).filter(shown), big = document.getElementById('home-big'), sub = document.getElementById('home-sub');
      for (var a = 0; a < pins.length; a++) {
        var ra = pins[a].getBoundingClientRect();
        for (var b = a + 1; b < pins.length; b++) if (hit(ra, pins[b].getBoundingClientRect(), 2)) out.push('labels overlap: ' + name(pins[a]) + ' and ' + name(pins[b]));
        if (big && hit(ra, big.getBoundingClientRect(), 0)) out.push('label on the headline: ' + name(pins[a]));
        if (sub && hit(ra, sub.getBoundingClientRect(), 0)) out.push('label on the date line: ' + name(pins[a]));
      }
    }
    return out.filter(function (x, n, l) { return l.indexOf(x) === n; });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function $(id) { return document.getElementById(id); }
  async function until(fn, ms) { for (var t = Date.now(); Date.now() - t < (ms || 9000) && !fn();) await sleep(50); }      // a busy computer needs longer, a broken page never gets there
  async function shut() { [].forEach.call(document.querySelectorAll('.sheet:not([hidden]) [data-close]'), function (b) { b.click(); }); if (!$('sheet-result').hidden) { await sleep(700); $('btn-dock').click(); } await sleep(1500); }   // the view flies back for 0.7 s and takes no taps meanwhile
  // A page off the home screen. A tap is ignored while the view still flies back, and on a busy computer that takes longer than a fixed
  // wait: so look for the page, and tap once more if it is not there. Then wait until it stands still.
  async function openPage(key, sheet) {
    for (var i = 0; i < 2 && $(sheet).hidden; i++) { $(key).click(); await until(function () { return !$(sheet).hidden; }, 6000); }
    await sleep(1100);
  }
  function note(rep, key) { var a = audit(); if (a.length) rep[key] = a; }
  // Opens every page that hangs off the home screen and checks each one. Start on the home screen.
  async function walkHome() {
    var rep = {}, i, tabs;
    note(rep, 'home');
    await openPage('home-hangar', 'sheet-hangar');
    if ($('sheet-hangar').hidden) rep.hangar = ['My rocket did not open'];
    tabs = document.querySelectorAll('#hangar-tabs button');
    for (i = 0; i < tabs.length; i++) { tabs[i].click(); await sleep(350); note(rep, 'my rocket, tab ' + (i + 1)); }
    await shut();
    await openPage('home-log', 'sheet-stats');
    if ($('sheet-stats').hidden) rep.facts = ['Space facts did not open'];
    note(rep, 'space facts');
    var got = document.querySelector('#log-cards .tile:not(.locked)');
    if (got) { got.click(); await sleep(500); note(rep, 'one fact'); }
    await shut();
    $('home-trip').click(); await sleep(900);
    if ($('sheet-stats').hidden || $('trip-view').hidden) rep.album = ['My trip did not open in the logbook'];
    if (document.querySelectorAll('#log-cards .chapter').length !== 6) rep.albumFacts = ['opened on My trip, the Space facts tab is empty'];
    note(rep, 'album');
    await shut();
    $('home-help').click(); await sleep(800);
    if ($('sheet-help').hidden) rep.help = ['How to play did not open'];
    note(rep, 'how to play');
    await shut();
    return await finish(rep);
  }
  // Checks the result page of a finished day. Start on the home screen of a day that is done.
  async function walkResult() {
    var rep = {};
    // from home it goes straight to the result; the film plays only right after the last level
    $('home-play').click(); await until(function () { return !$('sheet-result').hidden; }); await sleep(700);
    if (!$('flown').hidden) rep.flown = ['the film started again from home'];
    if ($('sheet-result').hidden) rep.result = ['the result did not open'];
    note(rep, 'result');
    // it has to stay calm: one screen and few words
    var sh = $('sheet-result'), words = sh.innerText.trim().split(/\s+/).length;
    if (words > 40) rep.words = [words + ' words on the result page'];
    var wd = sh.querySelector('.result-words'), sky = $('result-sky').getBoundingClientRect(), key = $('btn-dock').getBoundingClientRect();
    if (innerWidth >= 360 && wd.scrollHeight > wd.clientHeight + 2) rep.tall = ['the result page scrolls: ' + wd.scrollHeight + ' of ' + wd.clientHeight];
    if (sky.height < 84 || sky.top < 0 || key.bottom > innerHeight) rep.room = ['no room: stars ' + Math.round(sky.height) + ', key ends at ' + Math.round(key.bottom) + ' of ' + innerHeight];
    // the ranking opens from it, holds the name form while the day is not sent, and leads back
    if ($('result-rank')) {
      var sent = window.__flyby.game.rec.sent === true;
      $('result-rank').click(); await sleep(1500);
      if ($('sheet-board').hidden) rep.board = ['the ranking did not open'];
      else { note(rep, 'ranking'); if (!sent && $('board-form').hidden) rep.form = ['the name form is missing']; $('sheet-board').querySelector('[data-close]').click(); await sleep(900); if ($('sheet-result').hidden) rep.back = ['the ranking did not lead back to the result']; }
    }
    await shut();
    return await finish(rep);
  }
  // Checks the level screen at levels 1, 4 and 8. Start inside a level, in the test copy.
  async function walkLevels() {
    var rep = {}, F = window.__flyby, n, list = [1, 4, 8];
    for (n = 0; n < list.length; n++) { F.goTo(list[n]); await sleep(1300); note(rep, 'level ' + list[n]); }
    return await finish(rep);
  }
  // Plays today's levels with the level maker's own solution until the result opens. Start on the home screen
  // or inside a level, in the test copy. `miss` is a list of level numbers to fail once first (for a silver day),
  // or 'all' to miss every try and see the day lost.
  // Runs in the background: read __regress.played ('playing', 'done' or 'stuck') to see where it is.
  function playDay(miss) {
    var F = window.__flyby, t0 = Date.now(), failed = {};
    window.__regress.played = 'playing';
    if (!$('home').hidden) { $('home-play').click(); setTimeout(function () { if (!$('home').hidden) $('home-play').click(); }, 400); }
    var iv = setInterval(function () {
      if (!$('sheet-result').hidden) { clearInterval(iv); window.__regress.played = 'done'; return; }
      // the flight at the end of the day leads to the result by itself
      if (!$('flown').hidden) { if (window.__regress.hold) { clearInterval(iv); window.__regress.played = 'flown'; } return; }
      if (Date.now() - t0 > 240000) { clearInterval(iv); window.__regress.played = 'stuck'; return; }
      if (!$('home').hidden) return;
      if (!$('sheet-arrive').hidden) { $('arrive-go').click(); return; }      // a place was reached
      var g = F.game;
      if (g.state === 'cleared' || g.state === 'over') { $('launch').click(); return; }
      if (g.state !== 'aim') return;
      var L = g.level, so = L.solution, n = g.stage;
      if (miss === 'all') {            // straight into the first planet at full burn: the quickest way to lose a try
        var b = L.bodies[0], dx = b.x - L.pad.x, dy = b.y - L.pad.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        g.aim = { vx: dx / d * F.C.VMAX, vy: dy / d * F.C.VMAX };
      } else if (miss && miss.indexOf(n) >= 0 && !failed[n]) { failed[n] = 1; g.aim = { vx: -so.vx, vy: -so.vy }; }
      else g.aim = { vx: so.vx, vy: so.vy };
      F.launch();
    }, 700);
  }
  // Writes a finished day into the save without playing it: tries per level, and whether the day was lost at the last one.
  // Reload afterwards, then walkResult() or the Play key shows its ending. It replaces today's run in the test copy's save.
  // A browser pane that nobody is looking at paints about three times a second, and every walk then fails with "did not open".
  // awake() lets a timer drive the animation instead. Call it right after importing this file; it lasts until the page reloads.
  function awake() { window.requestAnimationFrame = function (f) { return setTimeout(function () { f(performance.now()); }, 16); }; window.cancelAnimationFrame = clearTimeout; }
  // key: another day, for example '2026-12-31'. The Logbook's copy of that day is dropped, so the game has to make it again.
  function fakeDay(tries, lost, day) {
    var F = window.__flyby, C = F.C, key = day || F.game.key, n = lost ? tries.length - 1 : tries.length, log = [], i, k;
    for (i = 0; i < tries.length; i++) {
      var so = C.generate(key + '/' + (i + 1), C.tierForStage(i + 1, key)).solution, t = [];
      for (k = 1; k < tries[i] + (i < n ? 0 : 1); k++) { var a = (k % 2 ? 1 : -1) * (0.12 + 0.07 * k), v = C.clampSpeed(so.vx * Math.cos(a) - so.vy * Math.sin(a), so.vx * Math.sin(a) + so.vy * Math.cos(a)); t.push([v.vx, v.vy]); }
      if (i < n) t.push([so.vx, so.vy]);
      log.push(t);
    }
    var s = JSON.parse(localStorage.getItem('flyby.v3'));
    s.days[key] = { gen: C.GEN, stage: n >= 8 ? 7 : n, used: tries.slice(0, n), shots: lost ? log[n] : log[7], log: log, done: lost ? 'lost' : 'won', counted: true };
    localStorage.setItem('flyby.v3', JSON.stringify(s));
    var fl = JSON.parse(localStorage.getItem('flyby.flights') || 'null'); if (fl && fl.d && fl.d[key]) { delete fl.d[key]; localStorage.setItem('flyby.flights', JSON.stringify(fl)); }
  }
  // The bottom bar of a level in every state the key can be in, with a one- and a two-digit try counter.
  // Start inside a level, in the test copy. Found on 31 Dec 2026: the German "next level" key hung off the edge.
  async function walkBar() {
    var l = $('launch'), n = $('probes-n'), keep = [l.textContent, n.textContent, document.body.getAttribute('data-state')], rep = {};
    var cases = [['aim', 'Launch'], ['fly', 'In flight'], ['cleared', 'Next level'], ['over', 'Today\u2019s result'], ['over', 'Mission report']];
    for (var i = 0; i < cases.length; i++) for (var k = 0; k < 3; k++) {
      document.body.setAttribute('data-state', cases[i][0]); l.textContent = cases[i][1]; n.textContent = ['1', '12', '32'][k];
      await sleep(70);
      var a = audit(), r = l.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) a.push('the key ends ' + Math.round(r.right) + ' of ' + window.innerWidth);
      if (a.length) rep[cases[i][0] + ' "' + l.textContent + '" ' + n.textContent] = a;
    }
    l.textContent = keep[0]; n.textContent = keep[1]; document.body.setAttribute('data-state', keep[2]);
    return await finish(rep);
  }
  // The home screen with the longest text each of its states can show. Start on the home screen, in the test copy.
  // It writes the English text into the page, as the game does, so the German layer translates it on the way.
  async function walkHomeStates() {
    var rep = {}, ids = ['home-big', 'home-dim', 'home-play', 'home-hangar-n', 'home-board-n', 'home-trip-t', 'home-trip-s', 'home-prize-s'];
    var keep = ids.map(function (id) { return $(id).textContent; });
    var fresh = $('home-hangar').classList.contains('fresh');
    var states = {
      'new day': { big: '8 new levels are ready', dim: 'Yesterday is over. Today is a new set.', key: 'Play' },
      'first day': { big: '8 new levels today', dim: 'Today mixes everything.', key: 'Play' },
      'started': { big: 'Level 8 of 8', dim: 'Today is a black hole day. You\u2019ve played 128 days in a row. Your best: 32 tries.', key: 'Keep playing', n: '12 new', rank: 'You\u2019re 100th', tt: 'Next stop: The edge', ts: 'Trip 12 \u00B7 24 of 24 badges' },
      'won': { big: 'Done for today!', dim: 'New levels in 23 h 59 min.', key: 'See today\u2019s result', n: '3 new', tt: 'All 12 places reached', ts: 'Open your logbook',
        },
      'won, two facts': { big: 'Done for today!', dim: 'New levels in 7 h 2 min.', key: 'See today\u2019s result' },
      'lost': { big: 'No tries left today', dim: 'New levels in 23 h 59 min.', key: 'See today\u2019s result' }
    };
    for (var name in states) {
      var x = states[name];
      $('home-big').textContent = x.big; $('home-dim').textContent = x.dim; $('home-play').textContent = x.key;
      $('home-hangar-n').textContent = x.n || ''; $('home-hangar').classList.toggle('fresh', !!x.n);
      $('home-board-n').textContent = x.rank || '';
      $('home-trip-t').textContent = x.tt || 'Next stop: Mars'; $('home-trip-s').textContent = x.ts || '3 of 8 badges';
      $('home-prize-s').textContent = 'the Pennant paint';
      window.dispatchEvent(new Event('resize'));
      await sleep(900);     // the labels glide to their new places; measured too early they look as if they overlap
      var a = audit(); if (a.length) rep[name] = a;
    }
    ids.forEach(function (id, i) { $(id).textContent = keep[i]; });
    $('home-hangar').classList.toggle('fresh', fresh);
    window.dispatchEvent(new Event('resize'));
    return await finish(rep);
  }
  // Checks the ending's last picture and its card. Needs a save that has found Voyager (store.trip.end); start on the home screen.
  async function walkEnding() {
    var rep = {};
    await openPage('home-trip', 'sheet-stats');
    note(rep, 'album');
    if ($('album-far').disabled) { rep.ending = ['Voyager has not been found in this save, so the film cannot be opened from the album']; await shut(); return await finish(rep); }
    $('album-far').click(); await sleep(900);
    if ($('ending').hidden) rep.ending = ['the ending did not open'];
    $('ending-film').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await sleep(1500);
    if ($('ending-card').hidden) rep.card = ['a tap did not bring up the card'];
    note(rep, 'ending card');
    $('ending-go').click(); await sleep(500);
    if (!$('ending').hidden) rep.close = ['the ending did not close'];
    await shut();
    return await finish(rep);
  }
  // Space facts: every chapter in view once, a fact opened, and the card of a finished chapter if there is one.
  async function walkFacts() {
    var rep = {}, secs, i;
    await openPage('home-log', 'sheet-stats');
    note(rep, 'facts top');
    secs = document.querySelectorAll('#log-cards .chapter');
    if (secs.length !== 6) rep.chapters = ['expected 6 chapters, found ' + secs.length];
    if (document.querySelectorAll('#log-cards .chfact').length !== 36) rep.tiles = ['expected 36 facts, found ' + document.querySelectorAll('#log-cards .chfact').length];
    var bad = [].filter.call(document.querySelectorAll('#log-cards .chph'), function (im) { im.loading = 'eager'; return false; });
    await sleep(900);
    bad = [].filter.call(document.querySelectorAll('#log-cards .chph'), function (im) { return !im.complete || !im.naturalWidth; });
    if (bad.length) rep.photos = [bad.length + ' chapter photos did not load'];
    for (i = 0; i < secs.length; i++) { secs[i].scrollIntoView({ block: 'start' }); await sleep(160); note(rep, 'chapter ' + (i + 1)); }
    // the two tabs of the logbook: over to My trip and back
    var tabs = $('log-tabs').querySelectorAll('button');
    tabs[0].click(); await sleep(400);
    if ($('trip-view').hidden || !$('stats-list').hidden) rep.tabTrip = ['the My trip tab did not show the trip'];
    if (document.querySelectorAll('#album-page .slot').length < 12) rep.places = ['expected 12 places on My trip'];
    // every place opens, with its photograph, and fits the screen
    for (var pl = 0; pl < 12; pl++) {
      $('log-tabs').querySelector('[data-tab="trip"]').click(); document.querySelector('#album-page [data-place="' + pl + '"]').click(); await sleep(260);
      var ps = $('sheet-stats'), pa = [];
      if ($('place-view').hidden) pa.push('did not open');
      if (!$('place-pic').naturalWidth) { await sleep(500); if (!$('place-pic').naturalWidth) pa.push('has no photograph'); }
      if (ps.scrollHeight > ps.clientHeight + 2) pa.push('is taller than the screen: ' + ps.scrollHeight + ' of ' + ps.clientHeight);
      pa = pa.concat(audit()); if (pa.length) rep['place ' + pl] = pa;
      $('place-back').click(); await sleep(120); if ($('trip-view').hidden) rep.placeBack = ['did not come back to My trip'];
    }
    note(rep, 'my trip');
    tabs[2].click(); await sleep(400);
    if (!$('trip-view').hidden || $('stats-list').hidden) rep.tabFacts = ['the Space facts tab did not come back'];
    var open = document.querySelector('#log-cards button.chfact');
    if (open) { open.click(); await sleep(500); note(rep, 'one fact'); $('fact-back').click(); await sleep(300); }
    var done = document.querySelector('#log-cards .chapter.done .chopen');
    if (done) {
      done.click(); await sleep(900);
      if ($('card-view').hidden) rep.card = ['the card did not open'];
      if (!$('log-tabs').hidden) rep.cardTabs = ['the tabs still show over the card'];
      note(rep, 'card');
      if (document.querySelectorAll('#card-links a').length < 3) rep.links = ['the lessons of the chapter are missing'];
      $('card-links').scrollIntoView({ block: 'end' }); await sleep(200); note(rep, 'lessons');
      $('card-back').click(); await sleep(300);
      if (!$('card-view').hidden || $('stats-list').hidden || $('log-tabs').hidden) rep.cardBack = ['the card did not close'];
    }
    await shut();
    return await finish(rep);
  }
  // My sky: the tab, every constellation, one opened, its day flown, and back. Needs at least two kept days:
  // fakeDay([...], false, '2026-12-31') and a reload before it.
  async function walkSky() {
    var rep = {}, i, rows, ready = function () { return ![].some.call(document.querySelectorAll('#sky-list canvas'), function (c) { return c.width === 300 && c.height === 150; }); };
    $('home-log').click();
    for (i = 0; i < 40 && $('sheet-stats').hidden; i++) await sleep(200);
    await sleep(700);
    $('log-tabs').querySelector('[data-tab="sky"]').click();
    for (i = 0; i < 40; i++) { await sleep(300); rows = document.querySelectorAll('#sky-list .con'); if (i > 6 && rows.length > 1) break; }
    for (i = 0; i < 40 && !ready(); i++) await sleep(200);
    note(rep, 'my sky');
    rows = document.querySelectorAll('#sky-list .con');
    if (rows.length < 2) { rep.rows = ['expected two constellations or more, found ' + rows.length]; await shut(); return await finish(rep); }
    if (!$('stats-list').hidden || !$('trip-view').hidden) rep.tab = ['another tab still shows'];
    if (!$('sheet-stats').classList.contains('night')) rep.night = ['the page did not turn to night'];
    var names = {}; [].forEach.call(rows, function (b) { names[b.getAttribute('data-con')] = 1; }); if (Object.keys(names).length !== rows.length) rep.twice = ['a constellation is there twice'];
    rows[rows.length - 1].scrollIntoView({ block: 'end' }); await sleep(200); note(rep, 'the end of the sky');
    rows[1].click(); await sleep(500);
    if ($('con-view').hidden) rep.open = ['the constellation did not open'];
    note(rep, 'one constellation'); if ($('sheet-stats').scrollHeight > $('sheet-stats').clientHeight + 2) rep.tall = ['an opened constellation is taller than the screen'];
    $('con-fly').click(); await sleep(700);
    if ($('flown').hidden) rep.fly = ['the day did not fly'];
    else {
      // the rocket and the view must never jump: no step faster than 320 px a second, warp gates included
      var R = window.__flyby.game.film.tr, top = 0; for (i = 1; i < R.t.length; i++) { var dt = R.t[i] - R.t[i - 1]; if (dt > 0) top = Math.max(top, Math.hypot(R.x[i] - R.x[i - 1], R.y[i] - R.y[i - 1]) / dt * 1000); else if (Math.hypot(R.x[i] - R.x[i - 1], R.y[i] - R.y[i - 1]) > 2) top = 1e6; }
      if (top > 320 && innerWidth < 500) rep.speed = ['the film goes too fast: ' + Math.round(top) + ' px a second'];
      $('flown').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await sleep(900);
      note(rep, 'an old day'); if (!$('flown').classList.contains('late')) rep.skip = ['a tap did not skip'];
      if (!$('flown-next').offsetParent) rep.key = ['an old day has no key back to the Logbook'];
      $('flown-next').click(); await sleep(500);
      if (!$('flown').hidden || $('sheet-stats').hidden || $('con-view').hidden) rep.back = ['did not come back to the constellation'];
    }
    $('con-back').click(); await sleep(400);
    if ($('sky-view').hidden || !$('con-view').hidden) rep.list = ['did not come back to the sky'];
    $('log-tabs').querySelector('[data-tab="facts"]').click(); await sleep(300);
    if ($('sheet-stats').classList.contains('night')) rep.day = ['the page stayed dark on another tab'];
    await shut();
    return await finish(rep);
  }
  // Every walk ends by looking once more at the screen it came back to. A page that closes fills the home screen again,
  // and that is where the German words once came in after the measuring, leaving a label on the headline.
  async function finish(rep) {
    await sleep(700);
    var back = audit(); if (back.length) rep['after coming back'] = back;
    if (errors.length) rep.errors = errors.slice();
    var miss = window.FlybyLang && window.FlybyLang.missed ? window.FlybyLang.missed() : [];
    if (miss.length) rep['left in English'] = miss;
    return rep;
  }
  // The stand mode, start to end. Open the test copy with ?stand first and wait for the start screen.
  // Checks: nothing to wander off into on the start screen, three levels, the end screen with its QR code, no link out.
  async function walkStand() {
    var rep = {}, F = window.__flyby, i, a;
    function note(k, v) { (rep[k] = rep[k] || []).push(v); }
    if (!document.body.classList.contains('stand')) { note('stand', 'open the game with ?stand first'); return rep; }
    ['home-hangar', 'home-log', 'home-board', 'home-trip', 'home-prize'].forEach(function (id) { if (!$(id).hidden) note('home', id + ' is shown'); });
    a = audit(); if (a.length) rep.homeAudit = a;
    $('home-play').click(); await sleep(3200);
    if (document.querySelectorAll('.top li').length !== 3) note('level', 'not three dots');
    for (i = 0; i < 70 && $('sheet-stand').hidden; i++) {
      var g = F.game;
      if (g.state === 'aim') { g.aim = { vx: g.level.solution.vx, vy: g.level.solution.vy }; F.launch(); }
      else if (g.state === 'cleared') { $('launch').click(); await sleep(2300); }
      await sleep(450);
    }
    await sleep(1000);
    if ($('sheet-stand').hidden) { note('end', 'the end screen did not open'); return rep; }
    var im = $('sheet-stand').querySelector('img');
    if (!im.complete || !im.naturalWidth) note('end', 'the QR code did not load');
    if (!/\d/.test($('stand-count').textContent)) note('end', 'no countdown');
    if (document.querySelectorAll('#sheet-stand a').length) note('end', 'a link out of the stand');
    a = audit(); if (a.length) rep.endAudit = a;
    return rep;
  }
  // My rocket: every tab, every body put on in turn, and every locked part says how to get it
  async function walkRocket() {
    var rep = {}, a, i, tabs, n = 0;
    await openPage('home-hangar', 'sheet-hangar');
    if ($('sheet-hangar').hidden) return { open: ['My rocket did not open'] };
    tabs = document.querySelectorAll('#hangar-tabs button');
    for (i = 0; i < tabs.length; i++) { tabs[i].click(); await sleep(350); a = audit(); if (a.length) rep['tab ' + tabs[i].getAttribute('data-tab')] = a; }
    [].forEach.call(document.querySelectorAll('#sheet-hangar .tile.locked span'), function (x) { if (!x.textContent || /more days$/.test(x.textContent)) rep.how = ['a locked part does not say how to get it']; });
    tabs[0].click(); await sleep(200);
    n = document.querySelectorAll('#hangar-bodies .tile').length; if (n !== 10) rep.bodies = ['expected 10 bodies, got ' + n];
    var realPage = async function (i) {
      var s = $('sheet-stats'), p = []; await sleep(300); if (!$('place-pic').naturalWidth) await sleep(600);
      if (s.hidden || $('place-view').hidden) p.push('the real one did not open'); else { if (!$('place-pic').naturalWidth) p.push('has no photograph'); if (s.scrollHeight > s.clientHeight + 2) p.push('is taller than the screen: ' + s.scrollHeight + ' of ' + s.clientHeight); p = p.concat(audit()); }
      if (p.length) rep['real ' + i] = p; $('place-back').click(); await sleep(500); if ($('sheet-hangar').hidden) rep['back ' + i] = ['did not come back to My rocket'];
    };
    for (i = 0; i < n; i++) {
      var t = document.querySelectorAll('#hangar-bodies .tile')[i]; if (t.disabled) continue;
      if (t.classList.contains('locked')) { t.click(); await realPage(i); continue; }
      t.click(); await sleep(250); a = audit(); if ($('hangar-now').clientHeight > 30) a.push('the caption on the picture wraps: ' + $('hangar-now').textContent); if (a.length) rep['body ' + i] = a;
      if (i > 2) { [].filter.call(document.querySelectorAll('#hangar-from button'), function (x) { return /real one|Original/.test(x.textContent); })[0].click(); await realPage(i); }
    }
    $('sheet-hangar').querySelector('[data-close]').click(); await sleep(1000); a = audit(); if (a.length) rep.home = a;
    return rep;
  }
  window.__regress = { walkRocket: walkRocket, awake: awake, fakeDay: fakeDay, walkSky: walkSky, walkStand: walkStand, audit: audit, errors: errors, walkHome: walkHome, walkResult: walkResult, walkLevels: walkLevels, walkBar: walkBar, walkHomeStates: walkHomeStates, walkEnding: walkEnding, walkFacts: walkFacts, playDay: playDay, played: '' };
})();
