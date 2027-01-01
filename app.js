/* Flyby app: drawing, input, the daily run. Physics lives in core.js.
 *
 * The game: each day brings a run of eight star systems, the same for
 * everyone, each harder than the last. One pool of probes has to last the
 * whole run. Clear all eight and your score is the launches you used.
 */
(function () {
  'use strict';
  window.__flybyRan = true;     // index.html tells by this that this file is here, see the script at its end

  var C = window.FlybyCore;
  var W = C.W, DT = C.DT, STAGES = C.STAGES;

  // The six two-ink editions a chart can be printed in.
  // bg ground, fg paper (type, trails), a spot colour, b light and flames, ink type on paper.
  // One red for the rocket, the station, the rings and the name, on every sky that is not red or pink itself. There it is navy.
  // gold is only for things that are gold themselves: paints and tanks. star: a star you lit on the first try.
  // The painted tin of the Moonerang look: c the face, side its thickness, edge a rim round it, hi the light along the top.
  // line: the strip the rocket leaves. on: a ring you flew through, and the line of a finished level. off: a ring still to fly through.
  var TIN = {
    line: { c: '#F5EAD2', side: '#B8351B', hi: 'rgba(255,255,255,0.9)' },
    on: { c: '#D2401F', edge: '#F5EAD2', side: '#8E7C56', hi: 'rgba(255,214,190,0.65)' },
    navy: { c: '#1E2C6E', edge: '#F5EAD2', side: '#8E7C56', hi: 'rgba(190,205,255,0.6)' },
    lineNavy: { c: '#F5EAD2', side: '#1E2C6E', hi: 'rgba(255,255,255,0.9)' },
    off: { c: '#9AA5A9', side: '#3B444A', hi: 'rgba(255,255,255,0.75)' },
    red: '#DE4826', glow: '#FFC9B0', star: '#FF6A3E'
  };
  var EDITIONS = [
    { name: 'Cobalt',    bg: '#2340C4', fg: '#F5F0E1', a: TIN.red, b: TIN.glow, gold: '#FFC83A', ink: '#0B1445' },
    { name: 'Pine',      bg: '#0F6B5E', fg: '#F4EBD2', a: TIN.red, b: TIN.glow, gold: '#F7C948', ink: '#062B26' },
    { name: 'Vermilion', bg: '#C23A22', fg: '#FBF1DE', a: '#17225C', b: TIN.glow, gold: '#FFD45E', ink: '#3A0E06', navy: true },
    { name: 'Plum',      bg: '#5A2A82', fg: '#F6EEDD', a: TIN.red, b: TIN.glow, gold: '#F8D75E', ink: '#230C38' },
    { name: 'Rose',      bg: '#B0256E', fg: '#FBEFE3', a: '#1C1F6B', b: TIN.glow, gold: '#FFD152', ink: '#3B0A24', navy: true },
    { name: 'Azure',     bg: '#17699C', fg: '#F4F0E2', a: TIN.red, b: TIN.glow, gold: '#FFD152', ink: '#06283E' }
  ];

  // The lettering on canvases, the same as in look.css: one for titles, one for reading.
  var FACE_BIG = '"Barlow Condensed", "Arial Narrow", sans-serif', FACE = 'Barlow, "Helvetica Neue", Arial, sans-serif';
  var AIM_K = 0.9;                 // world units of arrow per unit of launch speed
  var START_SPEED = 64;            // where the arrow starts: the middle of the power range
  var PROBES = C.PROBES;           // probes for the whole daily run
  var HINT_AFTER = 3;              // misses at one system before a working power is marked
  var FIRST_DAY = Date.UTC(2026, 11, 30);
  // For testers: ?try=3 in the address plays the day three days ahead (1 to 14). It keeps its own save and
  // never reaches the ranking, so trying a day changes nothing in the real game.
  // ?try=N plays a later day. It is a testing tool, so it only works on a test copy (localhost), never on the live game:
  // before the launch anyone could skip ahead with it.
  var TRY = (function () {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return 0;
    var m = /[?&]try=(\d{1,2})(&|$)/.exec(location.search); return m ? Math.max(1, Math.min(14, +m[1])) : 0;
  })();
  function today() { var d = new Date(); if (TRY) d.setDate(d.getDate() + TRY); return d; }
  // Stand mode: ?stand in the address. It is for one fixed screen that many visitors share, at a museum for example.
  // A visit is three levels and ends with a QR code to carry on at home. Every visitor starts fresh: the page loads
  // again for each new game, and every load in stand mode starts from an empty save of its own. It never reaches the ranking.
  var STAND = /[?&]stand(=|&|$)/.test(location.search);
  var STAND_IDLE = 90, STAND_END = 45;   // seconds without a touch before a new game starts: during a game, and on the end screen
  if (STAND) STAGES = 3;

  var PLACES_N = 12;              // the places of the trip, see PLACES
  var STORE_KEY = 'flyby.v3';
  if (TRY) STORE_KEY += '.try';
  if (STAND) { STORE_KEY += '.stand'; try { localStorage.removeItem(STORE_KEY); } catch (e) { /* private mode: nothing was kept anyway */ } }
  var STORIES = window.FlybyStories || [];
  // Where the shared board lives. Empty: the game keeps scores on the phone only.
  var BOARD_URL = 'https://zhpeukepiusngurqkmpv.supabase.co/functions/v1/board';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('field'), ctx = canvas.getContext('2d');
  var elMsg = $('msg'), elLaunch = $('launch'), elEdition = $('edition');
  var elRun = $('run'), elProbesN = $('probes-n'), elProbesWord = $('probes-word');
  var elPower = $('power'), elTrack = $('power-track'), elMark = $('power-mark');
  var PLANETS = window.FlybyPlanets || null;
  var SPACE = window.FlybySpace || null;
  // One set of colours for the whole game now: a near-black sky, paper white, wax-pencil
  // yellow for what the player marks, and the rocket's red.
  // The sky has a colour again: one of these grounds per system, with the stars over it.
  var GROUNDS = ['#141E52', '#0C3238', '#2A1A4C', '#0F2A4C', '#33163A'];   // deep and muted: a tint of the dark, not a paint colour
  // Each system is printed in one of the six bright colour sets, with stars over the ground.
  function edFor(level) {
    var n = level && level.edition != null ? level.edition : (level ? level.seed : 0), base = EDITIONS[Math.abs(n | 0) % EDITIONS.length], e = {}, k;
    for (k in base) e[k] = base[k];
    e.ghost = base.ink;            // missed flights are dark and thin, the flight you are on is light
    return e;
  }
  function rgb01(hex) { return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255]; }
  var REAL = { name: 'Night', bg: '#05060A', fg: '#EEF0F2', a: '#D8412C', b: TIN.glow, gold: '#F0C27B', ink: '#161B2B', ghost: '#7F97BD' };
  var PROBE_K = 1.9;                          // how large the rocket is drawn on the chart
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Saved state ----------

  var store = loadStore();

  function blankStats() {
    return { played: 0, cleared: 0, streak: 0, best: 0, last: null, bestRun: 0 };
  }
  function loadStore() {
    var s = null, k;
    try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
    s = broughtBack(s);
    if (!isObj(s) || s.v !== 3) s = { v: 3, sound: true, days: {}, stats: blankStats() };
    // A missing or damaged part of the save is replaced and the rest is kept, so the game always opens.
    if (!isObj(s.days)) s.days = {};
    for (k in s.days) if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !goodRun(s.days[k])) delete s.days[k];
    var blank = blankStats();
    if (!isObj(s.stats)) s.stats = blank;
    for (k in blank) if (k === 'last' ? typeof s.stats.last !== 'string' : !(s.stats[k] >= 0 && s.stats[k] < 1e6)) s.stats[k] = blank[k];
    if (!isObj(s.look)) s.look = { paint: 'classic', trail: 'line' };
    if (!s.look.boost) s.look.boost = 'twin';
    if (!Array.isArray(s.seen)) s.seen = ['classic', 'line', 'twin'];
    if (!isObj(s.special)) s.special = {};
    for (k in s.special) if (!/^\d{4}-\d{2}-\d{2}$/.test(s.special[k])) s.special[k] = dayKey(today());
    ['trip', 'chapters', 'stories', 'cache'].forEach(function (p) { if (s[p] !== undefined && !isObj(s[p])) delete s[p]; });
    ['kept', 'prizes'].forEach(function (p) { if (s[p] !== undefined && !Array.isArray(s[p])) delete s[p]; });
    ['name', 'id'].forEach(function (p) { if (s[p] !== undefined && typeof s[p] !== 'string') delete s[p]; });
    return s;
  }
  // flyby-80 could put a healthy save aside by mistake, right after an update, and start from nothing. Here it comes back, once,
  // together with whatever was played since.
  function broughtBack(s) {
    var a = null, k;
    if (TRY || STAND) return s;
    try { a = JSON.parse(localStorage.getItem(STORE_KEY + '.aside')); localStorage.removeItem(STORE_KEY + '.aside'); } catch (e) { a = null; }
    if (!isObj(a) || a.v !== 3 || !isObj(a.days)) return s;
    if (!isObj(s) || s.v !== 3 || !isObj(s.days)) return a;
    var far = function (x) { return (isObj(x.trip) && x.trip.fuel > 0 ? x.trip.fuel * 1000 : 0) + (isObj(x.stats) && x.stats.played > 0 ? x.stats.played : 0); };
    var big = far(a) >= far(s) ? a : s, small = big === a ? s : a, size = function (r) { return isObj(r) && Array.isArray(r.used) ? r.used.length : -1; };
    for (k in small.days) if (size(small.days[k]) > size(big.days[k])) big.days[k] = small.days[k];
    if (isObj(small.stories)) { if (!isObj(big.stories)) big.stories = {}; for (k in small.stories) big.stories[k] = small.stories[k]; }
    return big;
  }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  // A day's run as it was saved: every number the game counts with has to be one.
  function goodRun(r) {
    if (!isObj(r) || !Array.isArray(r.used) || !Array.isArray(r.shots) || !(r.stage >= 0 && r.stage <= C.STAGES && r.stage % 1 === 0)) return false;
    if (r.done && r.done !== 'won' && r.done !== 'lost') return false;
    if (r.used.length > C.STAGES || r.used.length < r.stage || !r.used.every(function (n) { return n >= 1 && n <= PROBES; })) return false;
    if (!r.shots.every(function (v) { return Array.isArray(v) && isFinite(v[0]) && isFinite(v[1]) && typeof v[0] === 'number' && typeof v[1] === 'number'; })) return false;
    if (r.done === 'won' && r.used.length < C.STAGES) r.done = null;
    ['log', 'hops', 'chapters', 'facts'].forEach(function (p) { if (r[p] !== undefined && !Array.isArray(r[p])) delete r[p]; });
    if (r.prize !== undefined && !(r.prize >= 0 && r.prize < PLACES_N && r.prize % 1 === 0)) delete r.prize;
    if (r.hops) r.hops = r.hops.filter(function (i) { return PLACES_N > i && i >= 0; });
    return true;
  }
  // The same game can be open twice, in the app and in a browser tab. Whoever was in the background holds an old save:
  // it must never write that over the newer one, so it reads the game again when it comes back to the front.
  var stale = false;
  window.addEventListener('storage', function (ev) { if (ev.key === STORE_KEY && document.hidden) stale = true; });
  function saveStore() {
    if (stale) return;
    // Keep the last 45 days; older runs are only history.
    var keys = Object.keys(store.days).sort();
    while (keys.length > 45) delete store.days[keys.shift()];
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* private mode: play on */ }
  }

  // ---------- Dates ----------

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dayNumber(d) {
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - FIRST_DAY) / 86400000) + 1;
  }
  function dayLabel(d) { return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function yesterdayKey(d) { var y = new Date(d); y.setDate(y.getDate() - 1); return dayKey(y); }

  // ---------- The trip: badges are fuel ----------

  // Why: a badge used to be a picture on the day's result and nothing more. Now every badge is fuel,
  // and fuel carries the rocket to twelve real places, one after the other. Each place reached is a tin
  // badge in the album. `at` is the fuel a place needs in all. The rim of its badge says how well the way
  // there was flown: gold when two thirds of the badges on that leg were first tries, silver for one third.
  var PLACES = [
    { name: 'The Moon', to: 'the Moon', at: 4, fact: 'The Moon is 384,400 kilometres away on average. The Apollo crews took three days to get there.' },
    { name: 'Mars', to: 'Mars', at: 12, fact: 'At its closest, Mars is about 55 million kilometres away. A trip takes about seven months.' },
    { name: 'Ceres', to: 'Ceres', at: 22, fact: 'Ceres is the largest thing in the asteroid belt, about 940 kilometres across. The Dawn probe went into orbit around it in 2015.' },
    { name: 'Jupiter', to: 'Jupiter', at: 34, fact: 'Jupiter is 318 times as heavy as Earth. That is more than twice all the other planets put together.' },
    { name: 'Io', to: 'Io', at: 46, fact: 'Io has more than 400 active volcanoes. Nothing else in the solar system erupts as much.' },
    { name: 'Europa', to: 'Europa', at: 58, fact: 'Under Europa\u2019s shell of ice there is very likely a salt-water ocean, with about twice as much water as all of Earth\u2019s seas.' },
    { name: 'Saturn', to: 'Saturn', at: 72, fact: 'Saturn\u2019s main rings are about 270,000 kilometres across. In many places they are only about ten metres thick.' },
    { name: 'Titan', to: 'Titan', at: 86, fact: 'Titan is the only moon with thick air, and it has lakes of liquid methane. The Huygens probe landed there in January 2005.' },
    { name: 'Uranus', to: 'Uranus', at: 102, fact: 'Uranus lies on its side, tipped over by 98 degrees. One trip round the Sun takes it 84 years.' },
    { name: 'Neptune', to: 'Neptune', at: 120, fact: 'Neptune has the fastest winds in the solar system, about 2,000 kilometres an hour.' },
    { name: 'Pluto', to: 'Pluto', at: 140, fact: 'Pluto has a pale heart about 1,600 kilometres across. Its western half is a plain of nitrogen ice. New Horizons photographed it in July 2015.' },
    { name: 'The edge', to: 'the edge of the Sun\u2019s reach', at: 164, fact: 'About 18 billion kilometres out, the wind from the Sun gives way to the gas between the stars. Voyager 1 crossed that line in August 2012.' }
  ];
  var METAL = ['', 'bronze', 'silver', 'gold'];
  // Counts every badge that has not been counted yet, oldest day first, and returns the places reached by it.
  // It can run as often as you like: a badge is only ever counted once.
  function tripCount() {
    var t = store.trip, reached = [], keys = Object.keys(store.days).sort(), k, i;
    // a save from before the trip has none; a damaged one is mended, never trusted, so the game always opens
    if (!t || typeof t !== 'object') t = store.trip = { fuel: 0, got: [], leg: [0, 0], days: {} };
    if (typeof t.fuel !== 'number' || !(t.fuel >= 0)) t.fuel = 0;
    if (!Array.isArray(t.got)) t.got = [];
    if (!Array.isArray(t.leg) || t.leg.length !== 2) t.leg = [0, 0];
    if (!t.days || typeof t.days !== 'object') t.days = {};
    if (t.got.length > PLACES.length) t.got.length = PLACES.length;
    // After the last place the trip starts again (t.lap counts the trips finished). The album keeps its badges;
    // a place reached again with a better rim gets that rim, never a worse one. t.pos is the next place of the
    // trip under way and t.lf its fuel. That gives a finished player a goal that lasts: twelve gold rims.
    if (t.end && !/^\d{4}-\d{2}-\d{2}$/.test(t.end)) delete t.end;
    if (t.got.length < PLACES.length) { t.lap = 0; t.pos = 0; t.lf = 0; delete t.end; }
    else {
      if (!(t.lap >= 1) || t.lap !== Math.floor(t.lap)) { t.lap = 1; t.pos = 0; t.lf = 0; }
      if (!(t.pos >= 0 && t.pos < PLACES.length) || t.pos !== Math.floor(t.pos)) t.pos = 0;
      if (typeof t.lf !== 'number' || !(t.lf >= 0)) t.lf = t.pos ? PLACES[t.pos - 1].at : 0;
    }
    var held = false;
    for (k = 0; k < keys.length && !held; k++) {
      var rec0 = store.days[keys[k]], used = (rec0 && Array.isArray(rec0.used)) ? rec0.used : [], mask = t.days[keys[k]] || 0;
      for (i = 0; i < used.length && i < STAGES; i++) {
        if (used[i] > 3 || used[i] < 1 || (mask & (1 << i))) continue;
        // The next trip waits until Voyager has been found: badges earned in between are kept and counted then.
        if (t.lap && !t.end) { held = true; break; }
        mask |= 1 << i; t.fuel++; t.leg[0]++; if (used[i] === 1) t.leg[1]++;
        if (t.lap) t.lf++;
        var pos = t.lap ? t.pos : t.got.length, next = PLACES[pos];
        if (next && (t.lap ? t.lf : t.fuel) >= next.at) {
          var rim = t.leg[1] * 3 >= t.leg[0] * 2 ? 3 : (t.leg[1] * 3 >= t.leg[0] ? 2 : 1);
          if (!t.lap) t.got.push(rim);
          else { if (rim > t.got[pos]) t.got[pos] = rim; t.pos++; }
          t.leg = [0, 0]; reached.push(pos);
          if (pos === PLACES.length - 1) { t.lap = (t.lap || 0) + 1; t.pos = 0; t.lf = 0; }
        }
      }
      if (mask) t.days[keys[k]] = mask;
    }
    for (var d in t.days) if (!store.days[d]) delete t.days[d];
    return reached;
  }
  // Badges earned on one day.
  function badgesOf(rec) { var n = 0, u = (rec && rec.used) || []; for (var i = 0; i < u.length; i++) if (u[i] >= 1 && u[i] <= 3) n++; return n; }
  // Where the trip stands: the next place, how much fuel the leg needs and how much of it is there.
  function tripNow() {
    var t = store.trip, lap = t.lap || 0, n = lap ? t.pos : t.got.length, fuel = lap ? t.lf : t.fuel, next = PLACES[n], from = n ? PLACES[n - 1].at : 0;
    return { n: n, lap: lap, next: next, have: next ? fuel - from : 0, need: next ? next.at - from : 0, left: next ? next.at - fuel : 0 };
  }
  function tripLine() {
    var w = tripNow();
    return w.next ? (w.lap ? 'Trip ' + (w.lap + 1) + '. ' : '') + 'Next stop: ' + w.next.name + '. ' + (w.left === 1 ? '1 more badge.' : w.left + ' more badges.') : 'You have reached all 12 places.';
  }
  // The trip is over when the last place is reached. What waits there is Voyager 1 (see the ending film).
  function tripDone() { return store.trip.got.length >= PLACES.length; }
  function endingDue() { return tripDone() && !store.trip.end; }
  // A place's tin badge as a picture: one cell of art/places.webp, with the rim tinted.
  function placeBadge(i, metal) {
    return '<span class="pb' + (metal ? ' ' + METAL[metal] : '') + '" style="background-position:' + (i % 4) * 33.3333 + '% ' + Math.floor(i / 4) * 50 + '%"><i></i></span>';
  }
  tripCount();       // players from before the trip get the badges of their saved days

  // ---------- A badge you can only collect at a place ----------
  // Why: a museum can hang up a code in one of its halls. Whoever scans it opens the game with ?badge=<word>
  // at the end of the address and gets a badge that cannot be earned by playing. That gives a place a reason
  // to show the game and a visitor a reason to open it there.
  // The list holds a fingerprint of each word and not the word, so reading this file does not hand the badge out.
  // To add one: a picture in art/, a line here, and the picture in sw.js. `guest` is a stand-in to show how it works.
  var SPECIALS = [
    { key: 'guest', hash: '1lpi8n4', name: 'Station guest', art: 'art/badge-guest.webp', line: 'A badge for guests of the station. You cannot earn it by playing.' }
  ];
  function codeHash(w) { var x = 2166136261; for (var i = 0; i < w.length; i++) { x ^= w.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); }
  // Reads the code from the address, once. Returns the badge that was just collected, a badge already held, or null.
  var specialNow = (function () {
    var m = /[?&]badge=([A-Za-z0-9-]{3,40})(&|$)/.exec(location.search), found = null, fresh = false, i;
    if (!m) return null;
    var h = codeHash(m[1].toLowerCase());
    for (i = 0; i < SPECIALS.length; i++) if (SPECIALS[i].hash === h) found = i;
    if (found !== null) {
      if (!store.special) store.special = {};
      if (!store.special[SPECIALS[found].key]) { store.special[SPECIALS[found].key] = dayKey(new Date()); fresh = true; saveStore(); }
    }
    // the code leaves the address, so a reload or a shared screenshot does not carry it
    try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]badge=[^&]*/, '').replace(/^&/, '?')); } catch (e) { /* stays in the address */ }
    return { i: found, fresh: fresh };
  })();

  // ---------- Game state ----------

  var game = {
    key: '',              // today's day key
    date: null,
    rec: null,            // today's saved run: {gen, stage, used[], shots[], log[], done, sent}
    stage: 1,             // which of today's eight systems is on the chart
    level: null,
    nq: 0,                // beacons in this system
    ed: REAL,
    shots: [],            // flights at this system: {vx, vy, got, end, endStep, path, warps}
    solved: false,        // this system is cleared
    failed: false,        // the run is over: out of probes
    aim: { vx: 0, vy: -START_SPEED },
    state: 'aim',         // 'aim' | 'fly' | 'cleared' | 'over'
    flight: null,         // the flight being played back
    preview: null,
    reveal: null,         // a flight that works, shown after a loss
    revealAt: 0,
    fx: [],               // short-lived effects
    pop: {},              // beacon index -> when it was reached, for the pop
    winAt: 0,             // when the winning flight landed, for the red sweep
    shake: null,
    iris: null            // the chart opening out from the pad
  };
  window.__flyby = game;  // read by the playtest script

  var view = { s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
  var backdrop = document.createElement('canvas');
  var prevChart = document.createElement('canvas');
  var rafId = 0;

  function usedSoFar() {
    var n = 0, u = game.rec ? game.rec.used : [];
    for (var i = 0; i < u.length; i++) n += u[i];
    return n;
  }
  // Probes left in today's pool, counting the flights at the current system.
  function probesLeft() {
    if (!game.rec) return PROBES;
    var here = game.rec.done === 'won' ? 0 : game.rec.shots.length;
    return PROBES - usedSoFar() - here;
  }

  function startDaily() {
    var now = today();
    game.date = now;
    game.key = dayKey(now);
    var rec = store.days[game.key];
    // A run saved against an older build's systems means nothing on this one.
    if (rec && rec.gen !== C.GEN) rec = null;
    if (!rec) rec = { gen: C.GEN, stage: 0, used: [], shots: [], log: [], done: null };
    store.days[game.key] = rec;
    board = null; boardErr = '';
    game.rec = rec;
    game.stage = rec.stage + 1;
    loadSystem(game.key + '/' + game.stage, C.tierForStage(game.stage, game.key));
    buildAhead();
    for (var i = 0; i < rec.shots.length; i++) {
      var sim = C.simulate(game.level, rec.shots[i][0], rec.shots[i][1], true);
      game.shots.push(shotFrom(rec.shots[i][0], rec.shots[i][1], sim));
      if (sim.end === 'win') game.solved = true;
    }
    if (game.shots.length) {
      var lastShot = game.shots[game.shots.length - 1];
      game.aim = { vx: lastShot.vx, vy: lastShot.vy };
    }
    if (rec.done === 'lost') showLoss(0);
    coachStart();
    settle();
  }

  function nextSystem() {
    if (stillBuilding(game.key + '/' + (game.rec.stage + 1))) return;
    calm();
    game.stage = game.rec.stage + 1;
    loadSystem(game.key + '/' + game.stage, C.tierForStage(game.stage, game.key));
    buildAhead();
    settle();
  }

  // All the levels still to come today are built in the background, from the first moment on. A few rare ones take seconds on a
  // slow phone, so they must be done long before they are needed.
  var builder = null, ahead = {}, asked = {}, waiting = '';
  try {
    var ownSrc = document.currentScript ? document.currentScript.src : '';
    builder = new Worker('build.js' + (ownSrc.indexOf('?') > 0 ? ownSrc.slice(ownSrc.indexOf('?')) : ''));      // the same version as this file
    builder.onmessage = function (e) { if (e.data && 'flown' in e.data) { flownIn(e.data); return; } if (!e.data || !e.data.seed) return; if (e.data.level && e.data.gen === C.GEN) ahead[e.data.seed] = e.data.level; asked[e.data.seed] = 'done'; waited(e.data.seed); };
    builder.onerror = function () { builder = null; waited(waiting); };
  } catch (err) { builder = null; }
  function buildAhead() {
    for (var n = game.stage + 1; builder && n <= STAGES; n++) {
      var seed = game.key + '/' + n;
      if (asked[seed]) continue;
      asked[seed] = 'busy'; builder.postMessage({ seed: seed, stage: n, day: game.key });
    }
  }
  // Is the next level still being built? Then wait for it. Building it here as well would freeze the screen for just as long.
  function stillBuilding(seed) {
    if (!builder || asked[seed] !== 'busy' || (store.cache && store.cache.seed === seed)) return false;
    waiting = seed; elLaunch.disabled = true; setMsg('One moment, this level is still being built.');
    return true;
  }
  function waited(seed) {
    if (!waiting || waiting !== seed) return;
    waiting = '';
    if (game.state === 'cleared' && game.key + '/' + (game.rec.stage + 1) === seed) nextSystem(); else elLaunch.disabled = false;
  }

  // A level read from the save is flown once with its own answer. If that fails, it is built again.
  function goodLevel(level) {
    try { return C.simulate(level, level.solution.vx, level.solution.vy, true).end === 'win' && level.beacons.length > 0; } catch (e) { return false; }
  }
  function loadSystem(seed, tier) {
    // Building a system takes a moment on a phone, so keep the last one.
    var kept = store.cache && store.cache.seed === seed && store.cache.gen === C.GEN ? store.cache.level : null;
    if (kept && !goodLevel(kept)) { kept = null; store.cache = null; }
    if (!kept && ahead[seed]) kept = ahead[seed];
    game.level = kept || C.generate(seed, tier);
    if (!store.cache || store.cache.seed !== seed || store.cache.gen !== C.GEN) { store.cache = { seed: seed, gen: C.GEN, level: game.level }; saveStore(); }
    game.nq = game.level.beacons.length;
    game.ed = edFor(game.level);
    game.aim = { vx: 0, vy: -START_SPEED };
    game.shots = [];
    game.solved = false;
    game.failed = false;
    game.reveal = null;
    game.revealAt = 0;
    game.flight = null;
    game.fx = [];
    game.pop = {};
    game.winAt = 0;
    game.shake = null;
    // Keep the outgoing chart so the new one can open over it.
    var hadChart = backdrop.width > 0 && view.w > 0;
    if (hadChart) {
      prevChart.width = backdrop.width; prevChart.height = backdrop.height;
      prevChart.getContext('2d').drawImage(canvas.width === backdrop.width ? canvas : backdrop, 0, 0);
    }
    game.iris = reduceMotion ? null : { t0: 0, dur: 1000, fresh: !hadChart };
    applyEdition();
    paintBackdrop();
  }

  var NAMES = { hole: 'a black hole', gates: 'warp gates', pulsar: 'a pulsar', dust: 'a dust cloud', wind: 'a solar wind', giant: 'a gas giant' };
  var INTRO = {
    hole: 'Black hole. It pulls hard.',
    gates: 'Warp gates. In one, out the other.',
    pulsar: 'Pulsar. It pushes you away.',
    dust: 'Dust. It slows you down.',
    wind: 'Solar wind. It blows you along the streaks.',
    giant: 'Gas giant. You crash in its rings.'
  };
  // What is new on this chart, in a line.
  function introText() {
    var f = game.level.features || [];
    if (!f.length) return goalText();
    if (f.length === 1) return INTRO[f[0]];
    var both = NAMES[f[0]] + ' and ' + NAMES[f[1]] + '.';
    return both.charAt(0).toUpperCase() + both.slice(1) + (game.stage === STAGES ? ' Last level.' : '');
  }
  // The player's very first day, from the first look at the home screen until that day is over.
  // Used to keep the first minute simple: the home screen leaves out the ranking and the weekly prize, and says the goal.
  function firstDay() {
    var st = store.stats, r = game.rec;
    return !st.played || (st.played === 1 && !st.cleared && !!r && !r.done && (r.stage > 0 || r.shots.length > 0));
  }
  function hinted() { return !game.solved && !game.failed && game.shots.length >= HINT_AFTER; }

  // ---------- First run: three steps, each waits until you have done it ----------
  var coach = null;
  var COACH = {
    aim: 'Drag until the dotted line goes through the ring.',   // says the goal too: a newcomer was told how to turn but never why
    power: 'Slide to set how hard the boosters burn.',
    launch: 'Press Launch.'
  };
  function coachPaint() {
    if (coach) document.body.setAttribute('data-coach', coach.step); else document.body.removeAttribute('data-coach');
    if (coach && game.state === 'aim') setMsg(COACH[coach.step]);
  }
  function coachStart() {
    coach = null;
    if (!store.coached && !store.stats.played && game.stage === 1 && !game.shots.length && !game.rec.done) {
      coach = { step: 'aim', turned: 0, an: Math.atan2(game.aim.vy, game.aim.vx), sp0: speedOf(game.aim), powered: false };
    }
    coachPaint();
  }
  // Called whenever the aim changes: has the step in hand been done?
  function coachSee() {
    if (!coach) return;
    var an = Math.atan2(game.aim.vy, game.aim.vx), d = Math.abs(an - coach.an);
    if (d > Math.PI) d = 2 * Math.PI - d;
    coach.an = an;
    if (Math.abs(speedOf(game.aim) - coach.sp0) > 3) coach.powered = true;
    var was = coach.step;
    if (coach.step === 'aim') { coach.turned += d; if (coach.turned > 0.1) coach.step = coach.powered ? 'launch' : 'power'; }
    else if (coach.step === 'power' && coach.powered) coach.step = 'launch';
    if (coach.step !== was) { coachPaint(); buzz(8); }
  }
  function coachEnd() {
    if (!store.coached) store.coached = true;
    if (coach) { coach = null; coachPaint(); }
  }
  // The first step shows the gesture: a fingertip drags sideways under the rocket, and the rocket turns with it.
  function drawCoach(g, e, now) {
    var pad = game.level.pad, t = now ? (now % 2600) / 2600 : 0.5, alpha = Math.min(1, t / 0.12, (1 - t) / 0.12);
    var x = pad.x + Math.sin(t * Math.PI * 2) * 46, low = pad.y + 62;
    if (view.side) low = Math.min(low, C.H + view.ox / view.s - 18);      // lying on its side it must not leave the screen on the left
    var y = low;
    g.strokeStyle = rgba(e.fg, 0.4 * alpha); g.lineWidth = 1.4; g.setLineDash([2, 5]);
    g.beginPath(); g.moveTo(pad.x - 46, y); g.lineTo(pad.x + 46, y); g.stroke();
    g.setLineDash([]);
    g.fillStyle = rgba(e.fg, 0.22 * alpha);
    g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = rgba(e.fg, 0.9 * alpha); g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.stroke();
  }

  // Put the board, the labels and the launch key in step with the game.
  function settle() {
    var n = game.shots.length;
    elLaunch.disabled = false;
    if (game.failed) {
      game.state = 'over';
      elLaunch.textContent = 'Mission report';
      setMsg('No tries left today. The dotted line shows one way to do it.');
    } else if (game.solved) {
      var lastOne = game.rec.done === 'won';
      game.state = lastOne ? 'over' : 'cleared';
      elLaunch.textContent = lastOne ? 'Today\u2019s result' : 'Next level';
      setMsg(lastOne ? (STAND ? 'All 3 levels done!' : 'All 8 levels done!') : (n === 1 ? 'First try!' : 'Done in ' + n + ' tries.'));
    } else {
      game.state = 'aim';
      elLaunch.textContent = 'Launch';
      if (hinted()) setMsg('The mark on the slider is the right power. Now find the aim.');
      else if (n) setMsg('Try again.');
      else if (coach) setMsg(COACH[coach.step]);
      else setMsg(introText());
    }
    document.body.setAttribute('data-state', game.state);
    updateHeader();
    syncPower();
    updatePreview();
    requestFrame();
  }

  function updateHeader() {
    var left = probesLeft(), i;
    elEdition.textContent = !STAND && game.rec && game.rec.done === 'won' ? 'Done for today' : 'Level ' + game.stage + ' of ' + STAGES;
    // Which attempt this is at this system. The day's pool of launches is only spoken of when it runs low.
    var tries = game.state === 'aim' && !game.solved && !game.failed ? game.rec.shots.length + 1 : Math.max(1, game.flight ? game.rec.shots.length : game.shots.length);
    elProbesN.textContent = tries;
    elProbesWord.textContent = 'Attempt';
    // The run so far: one slot per system, holding the probes it cost. The ring is
    // the system in hand, counting as it goes.
    while (elRun.children.length < STAGES) elRun.appendChild(document.createElement('li'));
    var used = game.rec.used || [], said = [];
    for (i = 0; i < STAGES; i++) {
      var slot = elRun.children[i], here = i === game.stage - 1, n = here ? game.shots.length : (i < game.stage - 1 ? used[i] : 0);
      slot.className = here ? (game.failed ? 'lost' : (game.solved ? 'done' : 'now')) : (i < game.stage - 1 ? 'done' : '');
      slot.textContent = '';
      if (n) said.push('level ' + (i + 1) + ': ' + n);
    }
    elRun.setAttribute('aria-label', said.length ? 'Tries used. ' + said.join(', ') + '.' : 'No tries used yet.');
    paintCountShip();
    hangarBadge();
  }

  function shotFrom(vx, vy, sim) {
    return { vx: vx, vy: vy, got: sim.got, end: sim.end, endStep: sim.endStep, path: sim.path, crashBody: sim.crashBody, ring: sim.ring, warps: sim.warps };
  }
  function probesText(n) { return n === 1 ? '1 try' : n + ' tries'; }
  function speedOf(v) { return Math.sqrt(v.vx * v.vx + v.vy * v.vy); }
  function misses() { return game.solved ? game.shots.length - 1 : game.shots.length; }
  function forecastSeconds() {
    return Math.min(game.level.fore0 + game.level.fore1 * misses(), C.MAX_T);
  }
  function goalText() {
    return game.nq === 1 ? 'Fly through the ring.' : (game.nq === 2 ? 'Fly through both rings in one go.' : game.nq === 3 ? 'Fly through all three rings in one go.' : 'Fly through all four rings in one go.');
  }
  function beaconTally(got) { return game.nq === 1 ? 'Missed the ring.' : got + ' of ' + game.nq + ' rings.'; }

  function setMsg(t) { elMsg.textContent = t; }

  function applyEdition() {
    var e = game.ed, st = document.documentElement.style;
    st.setProperty('--bg', e.bg); st.setProperty('--fg', e.fg);
    st.setProperty('--a', e.a); st.setProperty('--b', e.b); st.setProperty('--ink', e.ink);
    st.setProperty('--tin', onTin().c);
    plateOn(e.ink);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', e.bg);
  }

  // ---------- Layout ----------

  // A screen that is clearly wider than tall gets the wide game: the same levels lying on their side, and pages in two halves.
  // The same two lines stand as media queries under "A wide screen" in look.css. slim: a phone held sideways, or a very small window.
  function wide() { return window.innerWidth > window.innerHeight; }
  function slim() { return wide() && (window.innerHeight <= 480 || window.innerWidth < 700); }
  function layout() {
    var cw = window.innerWidth, ch = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    langFlush();
    var top = document.querySelector('.top').getBoundingClientRect().bottom + 6;
    var bottom = document.querySelector('.bottom').getBoundingClientRect().top - 6;
    if (bottom - top < 120) { top = 0; bottom = ch; }
    view.side = wide(); view.slim = slim();
    var left = 0, right = cw, pb = null;
    if (view.slim) {      // sideways phone: the words and keys stand beside the level, so it gets the whole height
      pb = getComputedStyle(document.querySelector('.bottom'));
      left = parseFloat(pb.paddingLeft) + 46; right = cw - parseFloat(pb.paddingRight) - 138; top = parseFloat(pb.paddingTop); bottom = ch - parseFloat(pb.paddingBottom) - 24;
    } else if (view.side) { left = 12; right = cw - 12; }
    var long = view.side ? C.H : W, high = view.side ? W : C.H, s = Math.min((right - left) / long, (bottom - top) / high);
    view.s = s; view.dpr = dpr; view.w = cw; view.h = ch;
    view.ox = left + (right - left - long * s) / 2;
    view.oy = top + (bottom - top - high * s) / 2;
    elTrack.setAttribute('aria-orientation', view.slim ? 'vertical' : 'horizontal');
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    paintBackdrop();
    requestFrame();
  }

  // On a wide screen the same level lies on its side: the rocket starts at the left and flies right. Only the picture turns, the flight is the same.
  function seenAt(v, x, y) { return v.side ? [v.ox + (C.H - y) * v.s, v.oy + x * v.s] : [v.ox + x * v.s, v.oy + y * v.s]; }
  function inWorld(g, v, d, sx, sy) { if (v.side) g.setTransform(0, d * v.s, -d * v.s, 0, d * (v.ox + C.H * v.s) + sx, d * v.oy + sy); else g.setTransform(d * v.s, 0, 0, d * v.s, d * v.ox + sx, d * v.oy + sy); }
  function onSide(g) { var m = g.getTransform(); return Math.abs(m.a) < 1e-6 && m.b > 0; }

  // ---------- Drawing ----------

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  var waxC = document.createElement('canvas'), waxG = null, heldProbes = null, waxTile = null, waxPat = null;
  // The grain of a wax pencil: mostly solid, with small gaps where the wax skipped.
  function waxGrain(g) {
    if (waxPat) return waxPat;
    var n = 192, t = document.createElement('canvas'); t.width = t.height = n;
    var tg = t.getContext('2d'), img = tg.createImageData(n, n), rnd = C.mulberry32(41), coarse = [], i, x, y;
    for (i = 0; i < 24 * 24; i++) coarse.push(rnd());
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var cx = x / 8, cy = y / 8, x0 = Math.floor(cx) % 24, y0 = Math.floor(cy) % 24, x1 = (x0 + 1) % 24, y1 = (y0 + 1) % 24, fx = cx % 1, fy = cy % 1;
      var c = (coarse[y0 * 24 + x0] * (1 - fx) + coarse[y0 * 24 + x1] * fx) * (1 - fy) + (coarse[y1 * 24 + x0] * (1 - fx) + coarse[y1 * 24 + x1] * fx) * fy;
      var a = 0.62 + 0.9 * (c * 0.55 + rnd() * 0.6 - 0.32);
      var k = (y * n + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
    tg.putImageData(img, 0, 0);
    waxTile = t; waxPat = g.createPattern(t, 'repeat');
    return waxPat;
  }
  // A ring drawn by hand: a little uneven, and the same every time for the same place.
  var grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    var t = document.createElement('canvas');
    t.width = t.height = 128;
    var g = t.getContext('2d'), img = g.createImageData(128, 128), rnd = C.mulberry32(7);
    for (var i = 0; i < img.data.length; i += 4) {
      var c = rnd() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
      img.data[i + 3] = Math.floor(rnd() * 26);
    }
    g.putImageData(img, 0, 0);
    grainTile = t;
    return t;
  }

  /* Equipotential lines of the whole system, by marching squares. They are the
   * chart's texture and its one honest hint: where lines crowd, gravity is steep. */
  function contourPaths(bodies, x0, y0, x1, y1, cell) {
    var nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
    var grid = new Float32Array(nx * ny), i, j;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      grid[j * nx + i] = C.potential(bodies, x0 + i * cell, y0 + j * cell);
    }
    var levels = [], lv = 2400;
    for (var k = 0; k < 10; k++) { levels.push(lv); lv *= 1.4; }
    var out = [];
    for (k = 0; k < levels.length; k++) {
      var L = levels[k], segs = [];
      for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
        var a = grid[j * nx + i], b = grid[j * nx + i + 1];
        var c = grid[(j + 1) * nx + i + 1], d = grid[(j + 1) * nx + i];
        var idx = (a > L ? 1 : 0) | (b > L ? 2 : 0) | (c > L ? 4 : 0) | (d > L ? 8 : 0);
        if (idx === 0 || idx === 15) continue;
        var X = x0 + i * cell, Y = y0 + j * cell;
        var tx = X + cell * (L - a) / (b - a), ty = Y;              // top edge
        var rx = X + cell, ry = Y + cell * (L - b) / (c - b);        // right edge
        var bx = X + cell * (L - d) / (c - d), by = Y + cell;        // bottom edge
        var lx = X, ly = Y + cell * (L - a) / (d - a);               // left edge
        switch (idx) {
          case 1: case 14: segs.push(lx, ly, tx, ty); break;
          case 2: case 13: segs.push(tx, ty, rx, ry); break;
          case 3: case 12: segs.push(lx, ly, rx, ry); break;
          case 4: case 11: segs.push(rx, ry, bx, by); break;
          case 6: case 9: segs.push(tx, ty, bx, by); break;
          case 7: case 8: segs.push(lx, ly, bx, by); break;
          case 5: segs.push(lx, ly, tx, ty, rx, ry, bx, by); break;
          case 10: segs.push(tx, ty, rx, ry, lx, ly, bx, by); break;
        }
      }
      out.push(segs);
    }
    return out;
  }

  // A black hole: an ink disc inside tightening rings. No world shares the form.
  function drawHole(g, b, e, now) {
    var r = b.r, t = now ? now * 0.00032 : 0, i;
    // Rings of light falling inward, slower and brighter the closer they get.
    g.lineWidth = 1.2;
    for (i = 0; i < 4; i++) {
      var ph = 1 - ((t + i / 4) % 1);
      g.strokeStyle = rgba(e.fg, 0.08 + 0.5 * (1 - ph));
      g.beginPath(); g.arc(b.x, b.y, r + 2 + ph * ph * 15, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = e.ink;
    g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = e.fg; g.lineWidth = 2.2;
    g.beginPath(); g.arc(b.x, b.y, r + 1.1, 0, Math.PI * 2); g.stroke();
    // Two bright arcs chasing each other round the edge.
    g.strokeStyle = e.b; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath(); g.arc(b.x, b.y, r + 3.6, t * 7, t * 7 + 1.5); g.stroke();
    g.beginPath(); g.arc(b.x, b.y, r + 3.6, t * 7 + Math.PI, t * 7 + Math.PI + 1.5); g.stroke();
  }

  // A pulsar: a small paper disc throwing rays outward, the way it pushes.
  function drawPulsar(g, b, e, now) {
    var r = b.r - 2, t = now ? now * 0.001 : 0, i;
    // Two long beams sweeping round, the way a pulsar's do.
    g.lineCap = 'round';
    g.strokeStyle = rgba(e.fg, 0.4); g.lineWidth = 1.4;
    g.beginPath();
    for (i = 0; i < 2; i++) {
      var ba = t * 0.9 + i * Math.PI;
      g.moveTo(b.x + Math.cos(ba) * (r + 5), b.y + Math.sin(ba) * (r + 5));
      g.lineTo(b.x + Math.cos(ba) * (r + 17), b.y + Math.sin(ba) * (r + 17));
    }
    g.stroke();
    g.fillStyle = e.fg;
    g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = e.b;
    g.beginPath(); g.arc(b.x, b.y, r * 0.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = e.fg; g.lineWidth = 2;
    g.beginPath();
    for (i = 0; i < 12; i++) {
      var an = i * Math.PI / 6 + t * 0.25, c = Math.cos(an), sn = Math.sin(an);
      var far = (i % 2 ? 8 : 12) + Math.sin(t * 5 + i * 1.7) * 1.6;
      g.moveTo(b.x + c * (r + 4), b.y + sn * (r + 4));
      g.lineTo(b.x + c * (r + far), b.y + sn * (r + far));
    }
    g.stroke();
  }

  // A dust cloud: halftone stipple, heaviest in the middle.
  function drawDust(g, z, e) {
    var rnd = C.mulberry32(C.hashString('dust' + Math.round(z.x) + ':' + Math.round(z.y)));
    var step = 6.4, row = 0;
    g.fillStyle = rgba(e.fg, 0.6);
    for (var y = -z.r; y <= z.r; y += step * 0.866, row++) {
      for (var x = -z.r + (row % 2 ? step / 2 : 0); x <= z.r; x += step) {
        var jx = x + (rnd() - 0.5) * 2.2, jy = y + (rnd() - 0.5) * 2.2;
        var q = (jx * jx + jy * jy) / (z.r * z.r);
        if (q >= 1) continue;
        g.beginPath(); g.arc(z.x + jx, z.y + jy, 0.55 + 1.5 * (1 - q), 0, Math.PI * 2); g.fill();
      }
    }
  }

  // A solar wind: streaks across a disc, running the way it blows.
  function drawWind(g, z, e, now, k) {
    var px = -z.ny, py = z.nx, n = 0;
    g.strokeStyle = rgba(e.fg, 0.62); g.lineWidth = 1.5 * k; g.lineCap = 'round';
    for (var o = -z.r + 7; o < z.r - 3; o += 10.5, n++) {
      var half = Math.sqrt(z.r * z.r - o * o) - 2;
      if (half < 8) continue;
      var cx = z.x + px * o, cy = z.y + py * o;
      var hx = cx + z.nx * half, hy = cy + z.ny * half;
      g.setLineDash([9, 7]);
      g.lineDashOffset = now ? -(now * 0.028 + n * 5) : n * 5;
      g.beginPath(); g.moveTo(cx - z.nx * half, cy - z.ny * half); g.lineTo(hx - z.nx * 4, hy - z.ny * 4); g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(hx - z.nx * 6 + px * 3.6, hy - z.ny * 6 + py * 3.6);
      g.lineTo(hx, hy);
      g.lineTo(hx - z.nx * 6 - px * 3.6, hy - z.ny * 6 - py * 3.6);
      g.stroke();
    }
    g.lineDashOffset = 0;
  }

  // Every body in the system. Worlds are lit spheres from planets.js where the
  // graphics chip allows; otherwise the flat discs below.
  function drawBodies(g, level, e, now, px) {
    var worlds = [], i, b;
    if (game.sky) {                          // the worlds are already in the backdrop
      for (i = 0; i < level.bodies.length; i++) { b = level.bodies[i]; if (b.hole || b.pulsar) drawBody(g, b, e, now); }
      return;
    }
    // A gas giant is drawn flat here: this painter's rings do not lie where the giant's do, and you crash in those.
    for (i = 0; i < level.bodies.length; i++) { b = level.bodies[i]; if (!b.hole && !b.pulsar && !b.giant) worlds.push(b); }
    var lit = PLANETS && PLANETS.ok && worlds.length <= PLANETS.max && PLANETS.paint(g, worlds, e, now / 1000, px);
    for (i = 0; i < level.bodies.length; i++) {
      b = level.bodies[i];
      if (b.hole || b.pulsar || b.giant || !lit) drawBody(g, b, e, now);
    }
  }

  // One half of a gas giant's rings, exactly where the probe crashes in them: the far half goes under the world, the near half over it.
  function ringHalf(g, b, e, near) {
    g.save(); g.rotate(Math.atan2(b.ty, b.tx)); g.scale(1, b.tk);
    g.beginPath(); g.arc(0, 0, b.r * C.RING_OUT, near ? 0 : Math.PI, near ? Math.PI : Math.PI * 2); g.arc(0, 0, b.r * C.RING_IN, near ? Math.PI : Math.PI * 2, near ? 0 : Math.PI, true); g.closePath();
    g.fillStyle = rgba(e.fg, 0.82); g.fill();
    g.restore();
  }
  function drawBody(g, b, e, now) {
    if (b.hole) { drawHole(g, b, e, now); return; }
    if (b.pulsar) { drawPulsar(g, b, e, now); return; }
    var col = [e.fg, e.a, e.gold][b.tint % 3];
    var r = b.r;
    g.save();
    g.translate(b.x, b.y);
    if (b.giant) ringHalf(g, b, e, false);
    else if (b.kind === 1) {                 // ringed: the far half of the ring first
      g.strokeStyle = e.fg; g.lineWidth = Math.max(1.6, r * 0.13);
      g.beginPath(); g.ellipse(0, 0, r * 1.75, r * 0.5, -0.4, Math.PI, Math.PI * 2); g.stroke();
    }
    g.fillStyle = col;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = rgba(e.ink, 0.2);
    if (b.kind === 2) {                      // banded
      g.fillRect(-r, -r * 0.42, r * 2, r * 0.22);
      g.fillRect(-r, r * 0.08, r * 2, r * 0.34);
    } else if (b.kind === 3) {               // cratered
      g.beginPath(); g.arc(-r * 0.3, -r * 0.25, r * 0.22, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(r * 0.35, r * 0.05, r * 0.14, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(-r * 0.05, r * 0.5, r * 0.17, 0, Math.PI * 2); g.fill();
    }
    // The second ink, printed slightly off register: one crescent stays bright.
    g.fillStyle = rgba(e.ink, 0.17);
    g.beginPath(); g.arc(r * 0.34, r * 0.3, r, 0, Math.PI * 2); g.fill();
    g.restore();
    if (b.tint % 3 !== 0) {                  // spot-colour worlds get a paper keyline, so none hides in the ground
      g.strokeStyle = e.fg; g.lineWidth = 1.3;
      g.beginPath(); g.arc(0, 0, r - 0.65, 0, Math.PI * 2); g.stroke();
    }
    if (b.giant) ringHalf(g, b, e, true);
    else if (b.kind === 1) {
      g.strokeStyle = e.fg; g.lineWidth = Math.max(1.6, r * 0.13);
      g.beginPath(); g.ellipse(0, 0, r * 1.75, r * 0.5, -0.4, 0, Math.PI); g.stroke();
    }
    g.restore();
  }

  // Ground, contours, grain and worlds: everything that holds still.
  function drawBackdrop(g, v, level, e, x0, y0, x1, y1) {
    g.save();
    g.fillStyle = e.bg;
    g.fillRect(0, 0, v.w, v.h);
    var worlds = [], wi, wb;
    for (wi = 0; wi < level.bodies.length; wi++) {
      wb = level.bodies[wi];
      if (!wb.hole && !wb.pulsar) { var sa = seenAt(v, wb.x, wb.y); worlds.push({ x: sa[0], y: sa[1], r: wb.r * v.s, kind: wb.kind, tint: wb.tint, giant: wb.giant, tx: v.side ? -wb.ty : wb.tx, ty: v.side ? wb.tx : wb.ty, tk: wb.tk }); }
    }
    var real = !!(SPACE && SPACE.ok && worlds.length <= SPACE.max && SPACE.paint(g, v.w, v.h, g.canvas.width / v.w, worlds, C.hashString('sky' + level.seed), rgb01(e.bg).map(function (x) { return x * 0.74; })));
    if (real) skyWash(g, e, level.seed);
    if (v === view) game.sky = real;
    if (v.side) g.transform(0, v.s, -v.s, 0, v.ox + C.H * v.s, v.oy); else { g.translate(v.ox, v.oy); g.scale(v.s, v.s); }
    // Without the graphics chip: a few far stars, small and still.
    var srnd = C.mulberry32(C.hashString('stars' + level.seed));
    for (var sn = 0; sn < (real ? 0 : 46); sn++) {
      var stx = x0 + srnd() * (x1 - x0), sty = y0 + srnd() * (y1 - y0), big = srnd(), sa = 0.22 + srnd() * 0.5;
      g.fillStyle = rgba(e.fg, sa);
      if (big > 0.9) {                      // one in ten is a four-point glint
        g.beginPath();
        g.moveTo(stx, sty - 3.2); g.quadraticCurveTo(stx, sty, stx + 3.2, sty); g.quadraticCurveTo(stx, sty, stx, sty + 3.2);
        g.quadraticCurveTo(stx, sty, stx - 3.2, sty); g.quadraticCurveTo(stx, sty, stx, sty - 3.2);
        g.fill();
      } else { g.beginPath(); g.arc(stx, sty, 0.45 + big * 0.75, 0, Math.PI * 2); g.fill(); }
    }
    var paths = contourPaths(level.bodies, x0, y0, x1, y1, 4);
    g.lineCap = 'round';
    for (var k = 0; k < paths.length; k++) {
      var segs = paths[k];
      var strong = k % 3 === 2;
      g.strokeStyle = rgba(e.fg, (strong ? 0.3 : 0.17) * (real ? 0.42 : 1));
      g.lineWidth = (strong ? 1.25 : 0.9) / Math.max(1, v.s * 0.9);
      g.beginPath();
      for (var i = 0; i < segs.length; i += 4) {
        g.moveTo(segs[i], segs[i + 1]); g.lineTo(segs[i + 2], segs[i + 3]);
      }
      g.stroke();
    }
    castShadows(g, level.bodies);
    var zones = level.zones || [];
    for (var z = 0; z < zones.length; z++) if (zones[z].type === 'dust') drawDust(g, zones[z], e);
    g.restore();
  }

  // Space is not one flat colour: a warm glow in one corner, a pale one opposite, and a deeper floor.
  function skyWash(g, e, seed) {
    var cw = g.canvas.width, ch = g.canvas.height, r = Math.max(cw, ch), s = Math.abs(seed | 0);
    var ax = cw * (0.12 + 0.76 * ((s % 7) / 6)), ay = ch * (s % 2 ? 0.16 : 0.8), bx = cw - ax, by = ch - ay;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'screen';
    if (ART.clouds) {
      // painted clouds of light, turned a different way for each system
      g.save(); g.globalAlpha = 0.72; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      if (s % 2) { g.translate(cw, 0); g.scale(-1, 1); }
      if (s % 3 === 0) { g.translate(0, ch); g.scale(1, -1); }
      g.drawImage(ART.clouds, 0, 0, cw, ch);
      g.restore();
    }
    var w1 = g.createRadialGradient(ax, ay, 0, ax, ay, r * 0.7);
    w1.addColorStop(0, rgba(e.a, ART.clouds ? 0.14 : 0.34)); w1.addColorStop(0.45, rgba(e.a, ART.clouds ? 0.04 : 0.1)); w1.addColorStop(1, rgba(e.a, 0));
    g.fillStyle = w1; g.fillRect(0, 0, cw, ch);
    var w2 = g.createRadialGradient(bx, by, 0, bx, by, r * 0.62);
    w2.addColorStop(0, rgba(e.b, 0.2)); w2.addColorStop(1, rgba(e.b, 0));
    g.fillStyle = w2; g.fillRect(0, 0, cw, ch);
    g.globalCompositeOperation = 'multiply';
    var w3 = g.createLinearGradient(0, 0, 0, ch);
    w3.addColorStop(0, rgba(e.ink, 0)); w3.addColorStop(0.55, rgba(e.ink, 0.08)); w3.addColorStop(1, rgba(e.ink, 0.5));
    g.fillStyle = w3; g.fillRect(0, 0, cw, ch);
    g.restore();
  }
  function paintBackdrop() {
    if (!game.level || !view.w) return;
    backdrop.width = canvas.width; backdrop.height = canvas.height;
    var g = backdrop.getContext('2d');
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    var x0 = -view.ox / view.s - 4, y0 = -view.oy / view.s - 4;
    var x1 = (view.w - view.ox) / view.s + 4, y1 = (view.h - view.oy) / view.s + 4;
    if (view.side) { x0 = -view.oy / view.s - 4; x1 = (view.h - view.oy) / view.s + 4; y0 = C.H - (view.w - view.ox) / view.s - 4; y1 = C.H + view.ox / view.s + 4; }
    drawBackdrop(g, view, game.level, game.ed, x0, y0, x1, y1);
  }

  // A flight as a path. A warp is a jump: the line lifts there, it is not drawn across.
  function tracePath(g, path, from, to, stride, warps) {
    g.beginPath();
    g.moveTo(path[from * 2], path[from * 2 + 1]);
    var w = 0, nw = warps ? warps.length : 0, prev = from;
    while (w < nw && warps[w] <= from) w++;
    for (var i = from + stride; ; i += stride) {
      if (i > to) i = to;
      while (w < nw && warps[w] <= i) {
        var k = warps[w]; w++;
        if (k - 1 > prev) g.lineTo(path[(k - 1) * 2], path[(k - 1) * 2 + 1]);
        g.moveTo(path[k * 2], path[k * 2 + 1]);
      }
      g.lineTo(path[i * 2], path[i * 2 + 1]);
      prev = i;
      if (i >= to) break;
    }
  }

  // A painted strip of tin along a path. draw() sets the path and strokes it. Four layers from the bottom up: the shadow on
  // the sky, the thickness below, the face, a line of light along the top. No blur: it runs on every frame, also on old phones.
  function tinPass(g, draw, w, o, pass) {
    var W = w * (o.edge ? 1.5 : 1), h = Math.max(0.5, w * 0.36), sd = onSide(g);
    function lay(col, lw, dx, dy) { g.strokeStyle = col; g.lineWidth = lw; if (sd) { g.translate(dy, -dx); draw(); g.translate(-dy, dx); } else { g.translate(dx, dy); draw(); g.translate(-dx, -dy); } }
    if (pass === 0) { lay('rgba(0,6,24,0.10)', W * 1.55, w * 0.34, w * 0.72); lay('rgba(0,6,24,0.16)', W * 1.22, w * 0.3, w * 0.64); lay('rgba(0,6,24,0.2)', W * 0.92, w * 0.26, w * 0.56); }
    else if (pass === 1) { lay(o.side, W, 0, h); lay(o.side, W, 0, h * 0.5); }
    else if (pass === 2) { if (o.edge) lay(o.edge, W, 0, 0); lay(o.c, w, 0, 0); }
    else lay(o.hi, w * 0.15, -w * 0.15, -w * 0.22);
  }
  function tin(g, draw, w, o) {
    g.save(); g.setLineDash([]); g.lineJoin = 'round'; g.lineCap = 'round';
    for (var i = 0; i < 4; i++) tinPass(g, draw, w, o, i);
    g.restore();
  }
  // Everything else the player marks on the sky is broken up by a crayon grain (see render). Tin is solid, so it waits and is painted on top.
  var heldTin = null;
  function solid(g, fn) { if (heldTin && g === waxG) heldTin.push(fn); else fn(g); }
  // On the red and the pink sky red tin would sink into the sky, so there it is navy, like the rocket.
  function onTin() { return game.ed && game.ed.navy ? TIN.navy : TIN.on; }
  function lineTin() { return game.ed && game.ed.navy ? TIN.lineNavy : TIN.line; }
  function tinRing(g, x, y, R, w, on) { tin(g, function () { g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke(); }, on ? w * 0.85 : w, on ? onTin() : TIN.off); }
  // The trail of a flight up to this step: the strip for the plain line, everything else keeps its own look (see trailStyle).
  function tinTrail(g, sim, to, w, o) { tin(g, function () { tracePath(g, sim.path, 0, to, 2, sim.warps); g.stroke(); }, w, o); }
  // Worlds cast a shadow on the sky, down and to the right like the strip. Painted once, into the picture behind.
  function castShadows(g, bodies) {
    var m0 = g.getTransform(), k = Math.sqrt(m0.a * m0.a + m0.b * m0.b), far = 4000, sd = onSide(g);
    bodies.forEach(function (b) {
      if (b.hole || b.pulsar) return;
      var r = b.r, u = r * 0.24 + 1.2;
      g.save(); g.beginPath(); g.rect(b.x - r * 9, b.y - r * 9, r * 18, r * 18); g.arc(b.x, b.y, r, 0, Math.PI * 2, true); g.clip('evenodd');
      g.shadowColor = 'rgba(0,6,24,0.6)'; g.shadowBlur = u * 1.3 * k; g.shadowOffsetX = far + u * 0.95 * k; g.shadowOffsetY = u * 1.6 * k;
      g.fillStyle = '#000'; g.beginPath(); g.arc(sd ? b.x : b.x - far / k, sd ? b.y + far / k : b.y, r * 0.99, 0, Math.PI * 2); g.fill(); g.restore();
    });
  }

  // A ring is the same strip, closed: grey tin until you fly through it, then red with a cream edge.
  function drawBeacon(g, q, e, lit, now, popAt) {
    var R = game.level.beaconR, pt = lit && now && popAt ? (now - popAt) / 380 : 1, sc = pt < 1 && pt >= 0 ? 1 + 0.32 * Math.pow(1 - pt, 3) : 1;
    solid(g, function (g) {
      tinRing(g, q.x, q.y, (R - 2) * sc, 5.4, lit);
      if (lit) return;
      // a glint runs round the grey tin, so the eye finds the ring
      var an = (now ? now * 0.0011 : 0) + q.x;
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.7; g.lineCap = 'round';
      g.beginPath(); g.arc(q.x, q.y, R - 2.3, an, an + 0.6); g.stroke();
    });
  }

  // A warp gate: a dark hole in the sky with a swirl turning in it, and chevrons leaving it the way it throws.
  // It must not pass for a ring to fly through, so it is the only thing in a level that is dark inside.
  function drawGate(g, q, e, now, spin, k) {
    var R = C.GATE_R, t = now ? now * 0.001 : 0, i, arm;
    var hole = g.createRadialGradient(q.x, q.y, 1, q.x, q.y, R + 3);
    hole.addColorStop(0, 'rgba(6, 8, 20, 0.94)'); hole.addColorStop(0.72, 'rgba(6, 8, 20, 0.74)'); hole.addColorStop(1, 'rgba(6, 8, 20, 0)');
    g.fillStyle = hole; g.beginPath(); g.arc(q.x, q.y, R + 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = rgba(e.fg, 0.9); g.lineWidth = 1.5 * k;
    for (arm = 0; arm < 3; arm++) {
      g.beginPath();
      for (i = 0; i <= 12; i++) {
        var f = i / 12, an = arm * Math.PI * 2 / 3 + f * 3.1 * spin + t * 1.5 * spin, rr = 1.6 + f * (R - 3.2);
        if (i) g.lineTo(q.x + Math.cos(an) * rr, q.y + Math.sin(an) * rr); else g.moveTo(q.x + Math.cos(an) * rr, q.y + Math.sin(an) * rr);
      }
      g.stroke();
    }
    g.strokeStyle = e.fg; g.lineWidth = 2.3 * k;
    g.beginPath(); g.arc(q.x, q.y, R, 0, Math.PI * 2); g.stroke();
    // the way out: three chevrons, moving away from the gate
    for (i = 0; i < 3; i++) {
      var ph = now ? (t * 0.8 + i / 3) % 1 : i / 3, d = R + 6 + ph * 17, al = now ? Math.sin(ph * Math.PI) : 0.85 - i * 0.2;
      var cx = q.x + q.nx * d, cy = q.y + q.ny * d;
      g.strokeStyle = rgba(e.fg, al); g.lineWidth = 2.2 * k;
      g.beginPath();
      g.moveTo(cx - q.nx * 4 - q.ny * 4.6, cy - q.ny * 4 + q.nx * 4.6); g.lineTo(cx, cy); g.lineTo(cx - q.nx * 4 + q.ny * 4.6, cy - q.ny * 4 - q.nx * 4.6);
      g.stroke();
    }
  }
  // The two gates are one pair: a faint dotted line joins them.
  function drawGateLink(g, a, b, e, k) {
    var dx = b.x - a.x, dy = b.y - a.y, m = Math.sqrt(dx * dx + dy * dy) || 1, R = C.GATE_R + 5;
    g.strokeStyle = rgba(e.fg, 0.45); g.lineWidth = 1.6 * k; g.setLineDash([1, 6]);
    g.beginPath(); g.moveTo(a.x + dx / m * R, a.y + dy / m * R); g.lineTo(b.x - dx / m * R, b.y - dy / m * R); g.stroke();
    g.setLineDash([]);
  }
  // Before the first try at a level with gates, a small light shows what they do: it flies into one gate
  // and comes out of the other, the way that gate's chevrons point. Then the same the other way round.
  var GATE_DEMO = 3600;
  function drawGateDemo(g, gates, e, now, k) {
    var run = Math.floor(now / GATE_DEMO), p = (now % GATE_DEMO) / GATE_DEMO, a = gates[run % 2], b = gates[1 - run % 2];
    var sx = a.x - a.nx * 62, sy = a.y - a.ny * 62, ex = b.x + b.nx * 70, ey = b.y + b.ny * 70, fade = Math.min(1, p * 8, (1 - p) * 8);
    // the route, so a single look explains it: in here, out there
    g.strokeStyle = rgba(e.b, 0.85 * fade); g.lineWidth = 2.3 * k; g.setLineDash([4, 5]);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(a.x - a.nx * (C.GATE_R + 2), a.y - a.ny * (C.GATE_R + 2));
    g.moveTo(b.x + b.nx * (C.GATE_R + 2), b.y + b.ny * (C.GATE_R + 2)); g.lineTo(ex, ey); g.stroke();
    g.setLineDash([]);
    var x, y, on = true;
    if (p < 0.42) { var u = p / 0.42; x = sx + (a.x - sx) * u; y = sy + (a.y - sy) * u; }
    else if (p < 0.5) on = false;
    else { var v = Math.min(1, (p - 0.5) / 0.42); x = b.x + (ex - b.x) * v; y = b.y + (ey - b.y) * v; }
    // both gates flash at the jump
    if (p > 0.4 && p < 0.62) {
      var fl = (p - 0.4) / 0.22;
      g.strokeStyle = rgba(e.b, (1 - fl) * 0.9); g.lineWidth = 2.4 * k;
      g.beginPath(); g.arc(a.x, a.y, C.GATE_R + 2 + fl * 9, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(b.x, b.y, C.GATE_R + 2 + fl * 9, 0, Math.PI * 2); g.stroke();
    }
    if (on) {
      g.fillStyle = rgba(e.b, 0.4 * fade); g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba('#FFF6D8', fade); g.beginPath(); g.arc(x, y, 4.4, 0, Math.PI * 2); g.fill();
    }
  }

  // The moving parts, in world coordinates. Shared by the screen and the poster.
  function drawPlay(g, e, opts) {
    var level = game.level, i, now = opts.now || 0, k = opts.k || 1;
    g.lineCap = 'round'; g.lineJoin = 'round';
    var zones = level.zones || [];
    for (i = 0; i < zones.length; i++) if (zones[i].type === 'wind') drawWind(g, zones[i], e, now, k);
    // After a win the red line sweeps along the flight and the misses recede.
    var wk = 1;
    if (now && game.winAt) {
      var wt = (now - game.winAt) / 900;
      wk = wt >= 1 ? 1 : (wt <= 0 ? 0 : 1 - Math.pow(1 - wt, 3));
    }
    var recede = game.solved ? 1 - 0.5 * wk : 1;

    // Earlier flights, dashed so they never pass for contour lines; oldest faintest.
    var shots = game.shots, firstGhost = Math.max(0, shots.length - 5);   // only the last few: more than that is a tangle
    for (i = firstGhost; i < shots.length; i++) {
      var sh = shots[i];
      if (sh.end === 'win') continue;
      var newest = i === shots.length - 1 || (game.solved && i === shots.length - 2);
      // A miss is the past, so it is cool and thin; the flight you are on is warm.
      g.strokeStyle = rgba(e.ghost || e.fg, (newest ? 0.8 : 0.42) * recede);
      g.lineWidth = (newest ? 1.7 : 1.2) * k;
      g.setLineDash([7, 5]);
      tracePath(g, sh.path, 0, sh.endStep, 3, sh.warps);
      g.stroke();
      g.setLineDash([]);
      if (sh.end === 'crash') {
        var cx = sh.path[sh.endStep * 2], cy = sh.path[sh.endStep * 2 + 1];
        g.beginPath();
        g.moveTo(cx - 3.2, cy - 3.2); g.lineTo(cx + 3.2, cy + 3.2);
        g.moveTo(cx + 3.2, cy - 3.2); g.lineTo(cx - 3.2, cy + 3.2);
        g.stroke();
      }
    }

    // After a loss: a flight that works, as a dotted line.
    if (game.failed && game.reveal) {
      var rk = 1;
      if (now && game.revealAt) {
        var rt = (now - game.revealAt) / 1600;
        rk = rt >= 1 ? 1 : (rt <= 0 ? 0 : 1 - Math.pow(1 - rt, 3));
      }
      if (rk > 0) {
        g.strokeStyle = e.b; g.lineWidth = 3.2;
        g.setLineDash([0.1, 7]);
        tracePath(g, game.reveal.path, 0, Math.max(2, Math.floor(game.reveal.endStep * rk)), 2, game.reveal.warps);
        g.stroke();
        g.setLineDash([]);
      }
    }

    if (level.gates) {
      drawGateLink(g, level.gates[0], level.gates[1], e, k);
      drawGate(g, level.gates[0], e, now, 1, k);
      drawGate(g, level.gates[1], e, now, -1, k);
      if (now && opts.aim && !game.shots.length && !game.solved) drawGateDemo(g, level.gates, e, now, k);
    }

    // Which beacons are lit right now.
    var fl = opts.flight;
    for (i = 0; i < game.nq; i++) {
      var lit = fl ? fl.sim.hits[i] >= 0 && fl.sim.hits[i] <= fl.step : game.solved;
      drawBeacon(g, level.beacons[i], e, lit, now, game.pop[i]);
    }

    // The pad, and the probe standing on it with its boosters, nose the way it will fly.
    var pad = level.pad, sl = opts.aim ? opts.sling : null;
    var asp = speedOf(game.aim), aux = game.aim.vx / asp, auy = game.aim.vy / asp;
    drawPad(g, e, pad.x, pad.y, 19, k);
    if (sl) {
      // Let go inside this ring and nothing is spent.
      g.strokeStyle = rgba(e.fg, sl.armed ? 0.4 : 0.9); g.lineWidth = 1.3 * k; g.setLineDash([2.5, 4.5]);
      g.beginPath(); g.arc(pad.x, pad.y, SLING_MIN, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      // The throttle: a line from the engine out to the fingertip.
      g.strokeStyle = rgba(e.fg, 0.5); g.lineWidth = 1.2 * k; g.setLineDash([1, 5]);
      g.beginPath(); g.moveTo(pad.x, pad.y); g.lineTo(sl.px, sl.py); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = rgba(e.fg, 0.85); g.lineWidth = 1.6 * k;
      g.beginPath(); g.arc(sl.px, sl.py, 6, 0, Math.PI * 2); g.stroke();
    }
    if (opts.aim) {
      // Pulling back opens the throttle: the further the pull, the longer the flame.
      var burn = now ? 1.2 + 6.5 * powerShare(asp) : 0;
      drawProbe(g, e, pad.x, pad.y, aux, auy, burn, true, now);
    }

    // Aim arrow and the dotted forecast.
    if (opts.aim) {
      var p = game.preview;
      if (p) {
        var n = Math.min(p.endStep, Math.round(forecastSeconds() / DT));
        // The dots drift along the path, so the forecast reads as a flow.
        var flow = now ? (now * 0.018) % 9 : 0;
        for (var f = 12 + flow; f <= n; f += 9) {
          var i0 = Math.floor(f), mix = f - i0, i1 = i0 < p.endStep ? i0 + 1 : i0;
          if (p.warps.indexOf(i1) >= 0) mix = 0;      // never draw a dot mid-jump
          var fx = p.path[i0 * 2] * (1 - mix) + p.path[i1 * 2] * mix;
          var fy = p.path[i0 * 2 + 1] * (1 - mix) + p.path[i1 * 2 + 1] * mix;
          var fade = (1 - f / (n + 40)) * Math.min(1, (f - 12) / 9, (n - f) / 9 + 0.35);
          g.fillStyle = rgba(e.fg, 0.35 + 0.6 * fade);
          g.beginPath(); g.arc(fx, fy, 1.6 * k, 0, Math.PI * 2); g.fill();
        }
        // Where the dotted line runs into a gas giant's rings, a small warm mark, so the crash is no surprise.
        if (p.end === 'crash' && p.ring && p.endStep <= n) {
          var wx = p.path[p.endStep * 2], wy = p.path[p.endStep * 2 + 1], beat = now ? 0.5 + 0.5 * Math.sin(now / 260) : 0.5;
          g.strokeStyle = rgba(e.a, 0.55 + 0.4 * beat); g.lineWidth = 2 * k;
          g.beginPath(); g.arc(wx, wy, (5.5 + 2.5 * beat) * k, 0, Math.PI * 2); g.stroke();
          g.fillStyle = rgba(e.a, 0.95); g.beginPath(); g.arc(wx, wy, 2.4 * k, 0, Math.PI * 2); g.fill();
        }
      }
      if (!sl || !sl.armed) {               // while the band is pulled, the band is the arrow
        var tx = pad.x + game.aim.vx * AIM_K, ty = pad.y + game.aim.vy * AIM_K;
        var len = Math.sqrt(game.aim.vx * game.aim.vx + game.aim.vy * game.aim.vy) * AIM_K;
        var ux = (tx - pad.x) / len, uy = (ty - pad.y) / len;
        g.strokeStyle = e.fg; g.lineWidth = 2.8 * k;
        g.beginPath(); g.moveTo(pad.x + ux * 16, pad.y + uy * 16); g.lineTo(tx - ux * 4, ty - uy * 4); g.stroke();
        g.fillStyle = e.fg;
        g.beginPath();
        g.moveTo(tx + ux * 3, ty + uy * 3);
        g.lineTo(tx - ux * 8 - uy * 6, ty - uy * 8 + ux * 6);
        g.lineTo(tx - ux * 8 + uy * 6, ty - uy * 8 - ux * 6);
        g.closePath(); g.fill();
      }
    }

    // The flight in progress, or the winning one.
    var live = fl || (game.solved ? { sim: shots[shots.length - 1], step: shots[shots.length - 1].endStep, won: true } : null);
    if (live && live.step > 0) {
      var won = live.won || (live.sim.end === 'win' && live.step >= live.sim.endStep);
      var trail = lookNow('trail'), strip = trail === 'line';
      if (strip && (!won || wk < 1)) solid(g, function (g) { tinTrail(g, live.sim, live.step, 6.8, lineTin()); });
      else if (!won || wk < 1) {
        g.save();
        g.strokeStyle = e.fg; g.lineWidth = 2.6;
        trailStyle(g, e, trail);
        tracePath(g, live.sim.path, 0, live.step, 2, live.sim.warps);
        g.stroke();
        if (trail === 'ribbon') { g.strokeStyle = e.fg; g.lineWidth = 1.6; g.stroke(); }
        g.restore();
      }
      if (won) solid(g, function (g) { tinTrail(g, live.sim, Math.max(2, Math.floor(live.step * wk)), 5.4, onTin()); });
      else if (fl && live.step > 4 && !strip) {
        // A heavier stroke just behind the probe: the wet end of the line.
        if (trail === 'comet') {
          var tail = [], tp = live.sim.path, ti, tx, ty;
          for (ti = Math.max(0, live.step - 130); ti <= live.step; ti += 2) {
            tx = tp[ti * 2]; ty = tp[ti * 2 + 1];
            if (tail.length && Math.abs(tx - tail[tail.length - 1][0]) + Math.abs(ty - tail[tail.length - 1][1]) > 30) tail = [];      // through a warp gate
            tail.push([tx, ty]);
          }
          cometTail(g, e, tail, 7);
        }
        else {
          g.strokeStyle = rgba(e.fg, 0.55); g.lineWidth = 4.4;
          tracePath(g, live.sim.path, Math.max(0, live.step - 30), live.step, 2, live.sim.warps);
          g.stroke();
        }
      }
      var px = live.sim.path[live.step * 2], py = live.sim.path[live.step * 2 + 1];
      if (!(live.sim.end === 'crash' && live.step >= live.sim.endStep) && !(live.won && !fl && !reduceMotion)) {
        var s0 = Math.max(0, live.step - 2), hx = px - live.sim.path[s0 * 2], hy = py - live.sim.path[s0 * 2 + 1];
        var hl = Math.sqrt(hx * hx + hy * hy);
        if (hl < 0.001) { hx = aux; hy = auy; hl = 1; }
        // A short hard burn off the pad, then it coasts: the rest is momentum and gravity.
        drawProbe(g, e, px, py, hx / hl, hy / hl, fl ? (6 + 18 * powerShare(speedOf(fl))) * Math.max(0, 1 - live.step / 84) / PROBE_K : 0, false, now);
      }
    }
  }

  // The probe: a small rocket with one window, nose first. flame is the length of
  // its exhaust in chart units; boosters are the two it sheds when it leaves the pad.
  function hullPath(g) {
    g.beginPath();
    g.moveTo(10.4, 0);
    g.bezierCurveTo(8.6, -1.1, 5.6, -2.6, 2.2, -2.6);
    g.lineTo(-5, -2.6); g.quadraticCurveTo(-6.2, -2.6, -6.4, -2.1);
    g.lineTo(-6.4, 2.1); g.quadraticCurveTo(-6.2, 2.6, -5, 2.6); g.lineTo(2.2, 2.6);
    g.bezierCurveTo(5.6, 2.6, 8.6, 1.1, 10.4, 0);
  }
  // Light across a round tin body: a bright band on one side, shade on the other.
  function tinShade(g, y0, y1) {
    var sh = g.createLinearGradient(0, y0, 0, y1);
    sh.addColorStop(0, 'rgba(0,0,0,0.16)'); sh.addColorStop(0.2, 'rgba(255,255,255,0.5)');
    sh.addColorStop(0.42, 'rgba(255,255,255,0)'); sh.addColorStop(0.62, 'rgba(0,0,0,0.06)'); sh.addColorStop(1, 'rgba(0,0,0,0.46)');
    return sh;
  }
  // B: half-length, half-width and the kind of tip.
  function boosterShape(g, x, y, B) {
    var L = B.len, w = B.wid;
    g.beginPath();
    g.moveTo(x + L, y);
    if (B.tip === 'point') g.lineTo(x + L - 2.6, y - w); else g.quadraticCurveTo(x + L - 0.8, y - w, x + L - 2.2, y - w);
    g.lineTo(x - L + 0.4, y - w); g.lineTo(x - L + 0.4, y + w);
    if (B.tip === 'point') { g.lineTo(x + L - 2.6, y + w); g.lineTo(x + L, y); }
    else { g.lineTo(x + L - 2.2, y + w); g.quadraticCurveTo(x + L - 0.8, y + w, x + L, y); }
    g.fill();
  }
  // ---------- Painted art: one photo of a tin rocket and one of a booster, repainted for every paint job ----------
  // The photos are cream with red parts. Each pixel is sorted into hull, nose, fin, porthole rim, glass or bare
  // metal, and the painted parts take the paint job's colour while keeping the photo's light and shade.
  var ART = {}, artTint = {}, artCount = 0, artVer = 0, artAsked = {};
  function loadArt(name, src, wide) {
    if (artAsked[name]) return;
    artAsked[name] = 1;
    var im = new Image();
    im.onerror = function () { artAsked[name] = 2; artHere(name); };
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = wide; c.height = Math.round(wide * im.height / im.width);
      var cg = c.getContext('2d', { willReadFrequently: true }); cg.drawImage(im, 0, 0, c.width, c.height);
      ART[name] = /^(clouds|pad|moon|name)$/.test(name) ? c : { w: c.width, h: c.height, px: cg.getImageData(0, 0, c.width, c.height) };
      artHere(name);
    };
    im.src = src;
  }
  // A picture has arrived. Before the start it only counts as one less to wait for. After it, only what shows this picture is painted again.
  function artHere(name) {
    artVer++;
    if (!booted) { bootDone(name); return; }
    var own = byId(BODIES, lookNow('body'));
    if (name === own.art || (own.docked && name === own.docked.art) || /^(booster|clouds|pad|moon|mural-.*)$/.test(name)) {
      paintBackdrop(); paintCountShip(); requestFrame();
      if (homeOn) { fillHome(); paintHome(); }
    }
    if (openSheet && openSheet.id === 'sheet-hangar') paintHangar();
  }

  // ---------- The start: one loading picture until everything the home screen shows is here, then all of it at once ----------
  // Why: the pictures used to appear one after the other, and the station, the rocket and the sky changed three or four times.
  // The loading picture is in index.html (#boot), so it is there before this file is.
  var booted = false, bootLeft = {}, bootTimer = 0;
  function bootDone(name) { delete bootLeft[name]; if (!booted && !Object.keys(bootLeft).length) bootEnd(); }
  function bootStart() {
    var Bd = byId(BODIES, lookNow('body')), P = byId(PAINTS, lookNow('paint')), need = ['font', 'station', 'tunnel', 'booster', 'clouds', 'pad', 'moon', 'name', Bd.art];
    if (Bd.docked) need.push(Bd.docked.art);
    var Z = BOARD ? prizeFor(game.date) : null;                                  // the little rocket in the prize strip
    if (P.mural) need.push('mural-' + P.mural);
    if (Z && Z.mural) need.push('mural-' + Z.mural);
    need.forEach(function (n) { if (!ART[n]) bootLeft[n] = 1; });
    bootTimer = setTimeout(bootEnd, 6000);          // never wait longer than this, whatever is missing
    if (stationOk || stationLost) delete bootLeft.station;
    if (TUNNEL.ok || TUNNEL.lost) delete bootLeft.tunnel;
    if (document.fonts && document.fonts.load) { var f = function () { bootDone('font'); }; Promise.all([document.fonts.load('600 20px Barlow'), document.fonts.load('500 20px Barlow'), document.fonts.load('700 30px "Barlow Condensed"')]).then(f, f); } else delete bootLeft.font;
    need.forEach(function (n) { if (ART_SRC[n]) loadArt(n, ART_SRC[n][0], ART_SRC[n][1]); });
    muralAt(P); if (Z) muralAt(Z);
    bootDone('');
  }
  function bootEnd() {
    if (booted) return;
    booted = true; clearTimeout(bootTimer);
    paintBackdrop(); paintCountShip(); requestFrame();
    if (homeOn) { fillHome(); paintHome(); }
    var b = $('boot');
    if (b) { setTimeout(function () { b.classList.add('gone'); }, 40); setTimeout(function () { b.hidden = true; }, 440); }
    if (bootThen) bootThen();
    setTimeout(function () { for (var n in ART_SRC) loadArt(n, ART_SRC[n][0], ART_SRC[n][1]); }, 300);   // the other rockets, for My rocket
  }
  var bootThen = null;
  function tintArt(name, key, paintPx) {
    var a = ART[name], c = document.createElement('canvas'), cg, out, s = a.px.data, d, n = a.w * a.h, i;
    c.width = a.w; c.height = a.h; cg = c.getContext('2d'); out = cg.createImageData(a.w, a.h); d = out.data;
    for (i = 0; i < n; i++) {
      if (s[i * 4 + 3] < 4) continue;
      paintPx(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], (i % a.w) / a.w, ((i / a.w) | 0) / a.h, d, i * 4);
      d[i * 4 + 3] = s[i * 4 + 3];
    }
    cg.putImageData(out, 0, 0);
    if (++artCount > 90) { artTint = {}; artCount = 1; }
    return (artTint[key] = c);
  }
  // One painted pixel: colour T, as bright as the photo was there (f), with the photo's shine (hl) kept white.
  function tinPx(d, o, T, f, hl, v) {
    for (var k = 0; k < 3; k++) {
      var base = T[k] * Math.min(f, 1) + (f > 1 ? (255 - T[k]) * Math.min(1, (f - 1) * 2.5) : 0);
      d[o + k] = base + (v - base) * hl;
    }
  }
  function paintRgb(e, key) { return rgb01(pc(e, key)).map(function (x) { return x * 255; }); }
  function isRed(r, g, b) { return r > g * 1.25 && r > b * 1.25 && r - Math.max(g, b) > 28; }
  function shine(r, g, b) { var mx = Math.max(r, g, b); return Math.max(0, Math.min(1, (0.6 - (mx ? (mx - Math.min(r, g, b)) / mx : 0)) / 0.4)); }
  // A prize paint's mural, loaded the first time it is needed. Returns the colour at a spot, or null while it is on its way.
  var muralAsked = {};
  function muralAt(P) {
    if (!P.mural) return null;
    var k = 'mural-' + P.mural, a = ART[k];
    if (!a) { if (!muralAsked[k]) { muralAsked[k] = 1; loadArt(k, 'art/' + k + '.webp', 640); } return null; }
    return function (u, v) { var x = Math.max(0, Math.min(a.w - 1, Math.round(u * a.w))), y = Math.max(0, Math.min(a.h - 1, Math.round(a.h / 2 + v * a.w))), o = (y * a.w + x) * 4, d = a.px.data; return [d[o], d[o + 1], d[o + 2]]; };
  }
  function rocketSprite(e, P, Bd) {
    var mural = muralAt(P), key = 'r|' + (mural ? 'm' : '') + '|' + Bd.id + '|' + P.id + '|' + e.fg + e.a + e.gold + e.ink, asp = ART[Bd.art].w / ART[Bd.art].h;
    if (artTint[key]) return artTint[key];
    var hull = paintRgb(e, P.hull), nose = paintRgb(e, P.nose), fin = paintRgb(e, P.fin), rim = P.rim ? paintRgb(e, P.rim) : P.hull === 'fg' ? fin : paintRgb(e, 'fg');
    var stripe = P.stripes ? paintRgb(e, P.stripes) : null, check = P.checks ? paintRgb(e, P.checks) : null, glass = P.win === 'ink' ? null : paintRgb(e, P.win);
    return tintArt(Bd.art, key, function (r, g, b, fx, fy, d, o) {
      var lum = 0.3 * r + 0.59 * g + 0.11 * b, red = isRed(r, g, b), T, M = mural ? mural(fx, (fy - 0.5) / asp) : null;
      if (Bd.gold && !(M && Bd.art === 'sls') && r > g * 1.12 && g > b * 1.3 && g > r * 0.42) { d[o] = r; d[o + 1] = g; d[o + 2] = b; return; }
      if (fx > Bd.noseAll || red) {
        T = M || (fx > Bd.nose ? nose : (fx < Bd.fin ? fin : rim));
        tinPx(d, o, T, Math.max(r, lum) / 205, shine(r, g, b), Math.min(255, lum * 1.2));
      } else if (b > r + 12 && b >= g && fx > Bd.glass[0] && fx < Bd.glass[1]) {
        if (glass) tinPx(d, o, glass, 0.5 + lum / 150, 0, lum); else { d[o] = r; d[o + 1] = g; d[o + 2] = b; }
      } else if (fx < Bd.bell) {
        d[o] = r; d[o + 1] = g; d[o + 2] = b;                       // the engine bell stays bare metal
      } else {
        T = hull;
        if (stripe && ((fx > Bd.stripes[0][0] && fx < Bd.stripes[0][1]) || (fx > Bd.stripes[1][0] && fx < Bd.stripes[1][1]))) T = stripe;
        if (check && fx > Bd.checks[0] && fx < Bd.checks[1] && (Math.floor((fx - Bd.checks[0]) / Bd.checks[2]) + Math.floor(fy / (Bd.checks[2] * asp))) % 2 === 0) T = check;
        if (M) { T = M; tinPx(d, o, T, lum / 196, 0, lum); return; }
        tinPx(d, o, T, lum / (Bd.real ? 205 : 226), 0, lum);
      }
    });
  }
  function boosterSprite(e, B, P) {
    var mural = muralAt(P), colKey = B.col || P.fin, key = 'b|' + (mural ? P.mural : '') + '|' + colKey + '|' + (B.band || '') + '|' + e.fg + e.a + e.gold + e.ink;
    if (artTint[key]) return artTint[key];
    var col = paintRgb(e, colKey), band = B.band ? paintRgb(e, B.band) : null;
    return tintArt('booster', key, function (r, g, b, fx, fy, d, o) {
      var lum = 0.3 * r + 0.59 * g + 0.11 * b;
      if (fx < 0.115 && !isRed(r, g, b)) { d[o] = r; d[o + 1] = g; d[o + 2] = b; return; }
      tinPx(d, o, mural ? mural(0.2 + fx * 0.4, (fy - 0.5) * 0.15 + 0.12) : band && fx > 0.2 && fx < 0.3 ? band : col, Math.max(r, lum) / 205, shine(r, g, b), Math.min(255, lum * 1.2));
    });
  }
  // What there is to load, and how wide it is kept.
  var ART_SRC = { rocket: ['art/rocket.webp', 440], needle: ['art/rocket-needle.webp', 500], capsule: ['art/rocket-capsule.webp', 400], booster: ['art/booster.webp', 200], clouds: ['art/clouds.webp', 256], pad: ['art/pad.webp', 256], moon: ['art/moon.webp', 520], name: ['art/name.webp', 1320] };
  ['moonrocket', 'lander', 'landerfold', 'redstone', 'plane', 'apollo', 'sls', 'shuttle'].forEach(function (n) { ART_SRC[n] = ['art/rocket-' + n + '.webp', n.indexOf('lander') === 0 ? 420 : 600]; });
  // The launch pad the rocket stands and turns on: the painted tin one, or a plain ring until it has loaded.
  function drawPad(g, e, x, y, r, k) {
    if (ART.pad) {
      g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.fillStyle = rgba(e.ink, 0.28); g.beginPath(); g.arc(x + r * 0.06, y + r * 0.1, r * 0.98, 0, Math.PI * 2); g.fill();
      g.drawImage(ART.pad, x - r, y - r, r * 2, r * 2);
      g.restore();
      return;
    }
    g.setLineDash([]); g.strokeStyle = rgba(e.fg, 0.55); g.lineWidth = 1.6 * (k || 1);
    g.beginPath(); g.arc(x, y, r * 0.84, 0, Math.PI * 2); g.stroke();
  }

  // The station is painted as seen from about 27 degrees above, the rockets flat from the side. A rocket that stands beside the station is
  // therefore turned to the same view: a little shorter, and everything that runs round the hull bends down in the middle, because the
  // near side of a tube sits lower in such a view. Works on the finished picture, so every paint, mural and booster is turned too.
  var VIEW = { cos: 0.889, sin: 0.458 }, turned = false;
  // Where the boosters sit: [how far from the middle, how far back]. The outer two of four are drawn first, behind the inner two.
  function boosterSpots(Bp, offp) { return (Bp.four ? [[offp + Bp.wid * 1.7, 1.5]] : []).concat([[offp, 0]]); }
  function putBoosters(g, bs, Bp, offp) {
    boosterSpots(Bp, offp).forEach(function (p) { for (var sd = -1; sd <= 1; sd += 2) g.drawImage(bs, -4.3 - Bp.len - p[1], sd * p[0] - Bp.wid * 1.05, (Bp.len + 1.6) * 1.15, Bp.wid * 2.1); });
  }
  function turnedSprite(spr, Bd, bs, Bp, offp) {
    var key = Bp ? Bp.id : 'none', kept = spr.turned || (spr.turned = {});
    if (kept[key] && kept[key].bs === bs) return kept[key];
    var q = Math.min(44, spr.width / Bd.draw[1]), sh = Bd.draw[1] * spr.height / spr.width, dy = Bd.dy || 0;
    var half = Math.max(sh / 2 + Math.abs(dy), Bp ? boosterSpots(Bp, offp)[0][0] + Bp.wid * 1.1 : 0) + 0.2, x0 = Math.min(Bd.draw[0], Bp ? -4.5 - Bp.len - boosterSpots(Bp, offp)[0][1] : 0) - 0.2, x1 = Bd.draw[0] + Bd.draw[1] + 0.2;
    var w = Math.ceil((x1 - x0) * q), h = Math.ceil(half * 2 * q), flat = document.createElement('canvas'); flat.width = w; flat.height = h;
    var f = flat.getContext('2d'); f.setTransform(q, 0, 0, q, -x0 * q, half * q); f.imageSmoothingQuality = 'high';
    f.drawImage(spr, Bd.draw[0], -sh / 2 + dy, Bd.draw[1], sh);
    if (Bp) putBoosters(f, bs, Bp, offp);
    var src = f.getImageData(0, 0, w, h).data, out = document.createElement('canvas'); out.width = w; out.height = h;
    var o = out.getContext('2d'), im = o.createImageData(w, h), dst = im.data, X, Y, i, mid = half * q;
    // the round parts side by side: where their middle line is and how thick they are; the hull gets thinner with its outline towards the nose
    var rounds = (Bd.rounds || [[0, Bd.hw]]).concat(Bp ? [].concat.apply([], boosterSpots(Bp, offp).reverse().map(function (p) { return [[-p[0], Bp.wid], [p[0], Bp.wid]]; })) : []), hull = new Float32Array(w);
    for (X = 0; X < w; X++) { for (Y = Math.round(mid), i = 0; Y > 0 && src[((Y - 1) * w + X) * 4 + 3] > 128; Y--) i++; hull[X] = i; }
    for (Y = 0; Y < h; Y++) {
      var ya = (Y - mid) / q, best = null;
      for (i = 0; i < rounds.length; i++) if (Math.abs(ya - rounds[i][0]) < rounds[i][1]) { best = rounds[i]; break; }
      var off = best ? (ya - best[0]) * q : 0, full = best ? best[1] * q : 0;
      for (X = 0; X < w; X++) {
        // X is measured from the rocket's own zero, which stays where it is
        var t = (X + x0 * q) / VIEW.cos, a = t;
        if (best) for (i = 0; i < 4; i++) {
          var c = Math.max(0, Math.min(w - 1, Math.round(a - x0 * q))), R = best[0] ? full : Math.min(full, hull[c]), dd = R * R - off * off;
          a = (X + x0 * q + (dd > 0 ? Math.sqrt(dd) : 0) * VIEW.sin) / VIEW.cos;
        }
        var sx = a - x0 * q, n = Math.floor(sx), m = sx - n; if (n < 0 || n >= w - 1) continue;
        var A = (Y * w + n) * 4, B = A + 4, D = (Y * w + X) * 4, aa = src[A + 3] * (1 - m), ab = src[B + 3] * m, al = aa + ab; if (al < 1) continue;
        dst[D] = (src[A] * aa + src[B] * ab) / al; dst[D + 1] = (src[A + 1] * aa + src[B + 1] * ab) / al; dst[D + 2] = (src[A + 2] * aa + src[B + 2] * ab) / al; dst[D + 3] = al;
      }
    }
    o.putImageData(im, 0, 0);
    return kept[key] = { c: out, x: x0, y: -half, w: w / q, h: h / q, bs: bs };
  }
  // The same rocket, seen the way the station is.
  function drawTurned(g, e, x, y, ux, uy, flame, now, size, body) { turned = true; drawProbe(g, e, x, y, ux, uy, flame, true, now, null, size, body); turned = false; }
  function drawProbe(g, e, x, y, ux, uy, flame, boosters, now, paint, size, body) {
    if (heldProbes && g === waxG) { heldProbes.push([e, x, y, ux, uy, flame, boosters, now, paint, size, body]); return; }
    var P = paint || byId(PAINTS, lookNow('paint')), i, j;
    var Bd = body || byId(BODIES, lookNow('body'));
    if (!ART[Bd.art]) Bd = BODIES[0];
    var painted = !!ART[Bd.art];
    if (Bd.real && P.id === 'classic') P = Bd.real;
    if (boosters && (boosters === true ? byId(BOOSTS, lookNow('boost')) : boosters).none) boosters = false;
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(uy, ux));
    g.scale(size || PROBE_K, size || PROBE_K);
    if (flame > 0.2) {
      if (turned && painted) { g.save(); g.scale(VIEW.cos, 1); }
      if (painted) { g.save(); g.translate(Bd.flame[0] - 7.6, 0); g.scale(Bd.flame[1], Bd.flame[1]); g.translate(7.6, 0); }   // each body's flame starts at its own engine bell
      // Three tongues of flame, each flickering at its own pace.
      var f1 = flame * (now ? 0.84 + 0.16 * Math.sin(now * 0.06) : 1), f2 = flame * (now ? 0.9 + 0.1 * Math.sin(now * 0.091 + 2) : 1);
      var gr = 1.6 + Math.min(flame, 2.2) * 1.1, glow = g.createRadialGradient(-7.6, 0, 0, -7.6, 0, gr);
      glow.addColorStop(0, 'rgba(255,176,96,0.5)'); glow.addColorStop(1, 'rgba(255,120,60,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(-7.6, 0, gr, 0, Math.PI * 2); g.fill();
      g.translate(-1.2, 0);                 // the flame leaves the engine bell, not the hull
      g.fillStyle = e.a;
      g.beginPath();
      g.moveTo(-6.4, -2.4); g.quadraticCurveTo(-6.4 - f2 * 0.6, -3, -6.4 - f2 * 1.12, 0); g.quadraticCurveTo(-6.4 - f2 * 0.6, 3, -6.4, 2.4);
      g.fill();
      g.fillStyle = e.b;
      g.beginPath();
      g.moveTo(-6.4, -1.9); g.quadraticCurveTo(-6.4 - f1 * 0.5, -2.3, -6.4 - f1 * 0.86, 0); g.quadraticCurveTo(-6.4 - f1 * 0.5, 2.3, -6.4, 1.9);
      g.fill();
      g.fillStyle = e.fg;
      g.beginPath();
      g.moveTo(-6.4, -1); g.quadraticCurveTo(-6.4 - f2 * 0.26, -1.25, -6.4 - f2 * 0.46, 0); g.quadraticCurveTo(-6.4 - f2 * 0.26, 1.25, -6.4, 1);
      g.fill();
      g.translate(1.2, 0);
      if (painted) g.restore();
      if (turned && painted) g.restore();
    }
    if (painted) {
      // The painted rocket, with its boosters over the fins.
      var spr = rocketSprite(e, P, Bd), sh = Bd.draw[1] * spr.height / spr.width;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      var withB = boosters && ART.booster, Bp = withB ? (boosters === true ? byId(BOOSTS, lookNow('boost')) : boosters) : null, offp = withB ? Bd.hw + Bp.wid : 0, bs = withB ? boosterSprite(e, Bp, P) : null;
      if (turned) {
        var T = turnedSprite(spr, Bd, bs, Bp, offp); g.drawImage(T.c, T.x, T.y, T.w, T.h);
        if (P.mural && now && !reduceMotion) { g.scale(VIEW.cos, 1); glitter(g, spr, P, Bd, sh, now, flame); }
        g.restore(); return;
      }
      g.drawImage(spr, Bd.draw[0], -sh / 2 + (Bd.dy || 0), Bd.draw[1], sh);
      if (withB) putBoosters(g, bs, Bp, offp);
      if (P.mural && now && !reduceMotion) glitter(g, spr, P, Bd, sh, now, flame);
      g.restore();
      return;
    }
    // Swept fins, the engine bell, the two boosters, then the hull with its painted nose,
    // a seam, an engine band and a porthole. Each round part is shaded like pressed tin.
    g.fillStyle = pc(e, P.fin);
    g.beginPath();
    g.moveTo(-1.6, -2.5); g.quadraticCurveTo(-5.2, -3.4, -8.8, -5.9); g.lineTo(-7.6, -2.3);
    g.moveTo(-1.6, 2.5); g.quadraticCurveTo(-5.2, 3.4, -8.8, 5.9); g.lineTo(-7.6, 2.3);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)';                                     // the fin away from the light
    g.beginPath(); g.moveTo(-1.6, 2.5); g.quadraticCurveTo(-5.2, 3.4, -8.8, 5.9); g.lineTo(-7.6, 2.3); g.fill();
    g.fillStyle = '#2B2622';
    g.beginPath(); g.moveTo(-6.2, -1.5); g.lineTo(-7.7, -2); g.lineTo(-7.7, 2); g.lineTo(-6.2, 1.5); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-7.7, -2, 0.45, 1.5);
    if (boosters) {
      var B = boosters === true ? byId(BOOSTS, lookNow('boost')) : boosters, off = 3 + B.wid, side;
      for (side = -1; side <= 1; side += 2) {
        g.fillStyle = pc(e, B.col || P.fin);
        boosterShape(g, -3.2, side * off, B);
        if (B.band) { g.fillStyle = pc(e, B.band); g.fillRect(-3.9, side * off - B.wid, 1.1, B.wid * 2); }
        g.fillStyle = tinShade(g, side * off - B.wid, side * off + B.wid);
        boosterShape(g, -3.2, side * off, B);
        g.fillStyle = '#2B2622';
        g.fillRect(-3.6 - B.len, side * off - B.wid * 0.83, 0.8, B.wid * 1.66);
      }
    }
    g.fillStyle = pc(e, P.hull);
    hullPath(g); g.fill();
    g.save();
    hullPath(g); g.clip();
    g.fillStyle = pc(e, P.nose); g.fillRect(6, -4, 5, 8);
    if (P.stripes) { g.fillStyle = pc(e, P.stripes); g.fillRect(-4.6, -4, 0.8, 8); g.fillRect(-3.2, -4, 0.8, 8); }
    if (P.checks) {
      g.fillStyle = pc(e, P.checks);
      for (i = 0; i < 6; i++) for (j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.fillRect(-4.9 + j * 0.95, -2.85 + i * 0.95, 0.95, 0.95);
    }
    g.fillStyle = P.hull === 'ink' ? rgba(e.fg, 0.55) : rgba(e.ink, 0.6); g.fillRect(-6.4, -4, 1.1, 8);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(5.86, -4, 0.28, 8); g.fillRect(-0.9, -4, 0.2, 8);   // seams
    g.fillStyle = tinShade(g, -2.6, 2.6); g.fillRect(-7, -4, 18, 8);
    g.restore();
    hullPath(g); g.strokeStyle = P.edge ? pc(e, P.edge) : 'rgba(0,0,0,0.5)'; g.lineWidth = P.edge ? 0.45 : 0.3; g.stroke();
    // The porthole: a pressed rim, dark glass and one glint.
    g.fillStyle = P.hull === 'fg' ? pc(e, P.fin) : e.fg;
    g.beginPath(); g.arc(2.6, 0, 1.75, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath(); g.arc(2.6, 0.25, 1.75, 0.15, Math.PI - 0.15); g.fill();
    g.fillStyle = P.win === 'ink' ? '#15263A' : pc(e, P.win);
    g.beginPath(); g.arc(2.6, 0, 1.15, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(2.25, -0.4, 0.36, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // A prize paint has metal flakes in it: round points catch the light in turn, as on a show car (no four-pointed sparkles), and in flight a little of it blows off behind.
  function glitter(g, spr, P, Bd, sh, now, flame) {
    var i, n, t, k, p, a, L = spr.spots;
    if (!L) {
      L = spr.spots = []; var px = spr.getContext('2d').getImageData(0, 0, spr.width, spr.height).data;
      for (i = 0; i < 4000 && L.length < 60; i++) { var sx = Math.floor((i * 0.61803 % 1) * spr.width), sy = Math.floor((i * 0.41421 % 1) * spr.height), o = (sy * spr.width + sx) * 4; if (px[o + 3] > 240 && sx > spr.width * (Bd.bell + 0.03)) L.push([sx / spr.width, sy / spr.height]); }
    }
    if (!L.length) return;
    for (i = 0; i < 26; i++) {
      n = now / (700 + i % 5 * 170) + i * 0.37; k = Math.floor(n); t = n - k; p = L[(k * 7 + i * 13) % L.length]; a = Math.sin(t * Math.PI); a *= a;
      var x = Bd.draw[0] + p[0] * Bd.draw[1], y = -sh / 2 + (Bd.dy || 0) + p[1] * sh, r = i % 6 ? 0.06 + (i % 3) * 0.025 : 0.13;
      g.fillStyle = rgba(P.sparks[i % P.sparks.length], 0.22 * a);
      g.beginPath(); g.arc(x, y, r * 2.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    if (flame > 0.2) for (i = 0; i < 16; i++) {
      n = now / 900 + i * 0.618; k = Math.floor(n); t = n - k; a = ((k * 37 + i * 53) % 100) / 100 - 0.5;
      g.fillStyle = rgba(P.sparks[i % P.sparks.length], (1 - t) * 0.9);
      g.beginPath(); g.arc(Bd.draw[0] - t * 15, a * (3.4 + t * 5), 0.17 * (1 - t * 0.5), 0, Math.PI * 2); g.fill();
    }
  }
  // ---------- The hangar: paint jobs, boosters and trails, earned by flying ----------
  // None of it changes how the rocket flies. The supporter set (pack) is the
  // one thing that is bought: it shows only once SUPPORT_URL is a payment
  // page, and that page sends the buyer back to ?thanks=flyby.
  var SUPPORT_URL = '';
  game.support = SUPPORT_URL;
  function backer() { return !!store.supporter; }
  function pc(e, key) { return key && key.charAt(0) === '#' ? key : e[key]; }
  var PAINTS = [
    { id: 'classic', name: 'Factory', hull: 'fg', nose: 'a', fin: 'a', win: 'ink', how: '', ok: function () { return true; } },
    { id: 'bluebird', name: 'Pale blue', hull: '#F5F0E1', nose: '#2B6FD6', fin: '#2B6FD6', win: 'ink', stripes: '#2B6FD6', how: '', ok: function () { return true; } },
    { id: 'mint', name: 'Little green', hull: '#DFF5E6', nose: '#1E9E7A', fin: '#1E9E7A', win: 'ink', how: '', ok: function () { return true; } },
    { id: 'sunday', name: 'Sunday best', hull: 'fg', nose: 'gold', fin: 'gold', win: 'ink', how: 'Finish all 8 levels in a day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'racer', name: 'Grand Tour', hull: 'fg', nose: 'a', fin: 'a', win: 'ink', stripes: 'a', how: 'Finish all 8, 3 days in a row.', ok: function (s) { return s.best >= 3; } },
    { id: 'pilot', name: 'Test pilot', hull: 'fg', nose: 'ink', fin: 'ink', win: 'ink', checks: 'ink', how: 'Finish all 8 on 5 days.', ok: function (s) { return s.cleared >= 5; } },
    { id: 'night', name: 'Night flight', hull: 'ink', nose: 'gold', fin: 'fg', win: 'gold', edge: 'fg', how: 'Finish all 8 in 20 tries or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 20; } },
    { id: 'candy', name: 'Sunbeam', hull: 'a', nose: 'fg', fin: 'gold', win: 'ink', stripes: 'fg', how: 'Finish all 8, 7 days in a row.', ok: function (s) { return s.best >= 7; } },
    { id: 'flamingo', name: 'Venus', hull: '#FF9DBB', nose: '#FBEFE3', fin: '#C22C74', win: 'ink', how: 'Finish all 8, 2 days in a row.', ok: function (s) { return s.best >= 2; } },
    { id: 'bumble', name: 'Pioneer', hull: '#F6C453', nose: '#1C2230', fin: '#1C2230', win: 'ink', stripes: '#1C2230', how: 'Finish all 8 on 10 days.', ok: function (s) { return s.cleared >= 10; } },
    { id: 'shadow', name: 'Shadow', hull: '#14151C', nose: '#FF8A2B', fin: '#FF8A2B', win: 'gold', edge: '#FF8A2B' },
    { id: 'shield', name: 'Heat shield', hull: '#F7F3EA', nose: '#2A2A2E', fin: '#E2572B', win: 'ink', stripes: '#E2572B' },
    { id: 'solar', name: 'Solar wind', hull: '#FFE9A8', nose: '#F08A1C', fin: '#F08A1C', win: 'ink', stripes: '#F08A1C' },
    { id: 'farside', name: 'Far side', hull: '#B9BBC2', nose: '#5B5E6B', fin: '#5B5E6B', win: 'ink' },
    { id: 'mirror', name: 'Gold mirror', hull: '#E8B93A', nose: '#7A4E12', fin: '#F5F0E1', win: 'ink', checks: '#7A4E12' },
    { id: 'moondust', name: 'Moon dust', hull: '#E6E2D6', nose: '#8E8B82', fin: '#8E8B82', win: 'ink', stripes: '#8E8B82' },
    { id: 'neptune', name: 'Neptune', hull: '#3D6BE0', nose: '#BFE0FF', fin: '#BFE0FF', win: 'gold' },
    { id: 'jupiter', name: 'Jupiter', hull: '#E7C9A0', nose: '#B5532C', fin: '#B5532C', win: 'ink', stripes: '#B5532C' },
    { id: 'eclipse', name: 'Eclipse', hull: '#22242E', nose: '#F5F0E1', fin: '#F5F0E1', win: 'gold', edge: '#F5F0E1' },
    { id: 'tail', name: 'Comet tail', hull: '#EAFBF4', nose: '#35C9B0', fin: '#8BE3F2', win: 'ink' },
    { id: 'mercury', name: 'Mercury', hull: '#C9CDD3', nose: '#E0A23B', fin: '#E0A23B', win: 'ink', checks: '#6B6F78' },
    { id: 'deep', name: 'Deep space', hull: '#2B1E57', nose: '#C8B8FF', fin: '#C8B8FF', win: 'gold', edge: '#C8B8FF' },
    { id: 'polar', name: 'Polar', hull: '#FFFFFF', nose: '#2B8FD6', fin: '#D8412C', win: 'ink', stripes: '#2B8FD6' },
    { id: 'halley', name: 'Halley', hull: '#F5F0E1', nose: '#6B3FA0', fin: '#6B3FA0', win: 'ink', stripes: '#F2A900' },
    { id: 'record', name: 'Golden record', end: true, hull: '#E3B341', nose: '#1C2230', fin: '#F5F0E1', win: 'ink', stripes: '#9A6B14', how: 'Find Voyager 1.', ok: function () { return !!(store.trip && store.trip.end); } },
    // One paint for each chapter of Space facts, given when all six of its facts are found.
    { id: 'ch-ships', name: 'Apollo', ch: 'ships', hull: '#F4F1EA', nose: '#1C2230', fin: '#1C2230', win: 'ink', checks: '#1C2230', how: 'Finish the chapter \u201CShips and probes\u201D in Space facts.', ok: function () { return chapterDone('ships'); } },
    { id: 'ch-flybys', name: 'Mariner', ch: 'flybys', hull: '#DDE3EA', nose: '#2D4A8A', fin: '#2D4A8A', win: 'ink', stripes: '#E2572B', how: 'Finish the chapter \u201CFlybys\u201D in Space facts.', ok: function () { return chapterDone('flybys'); } },
    { id: 'ch-planets', name: 'Saturn', ch: 'planets', hull: '#E9D6A6', nose: '#B8742A', fin: '#8A5A2B', win: 'ink', stripes: '#B8742A', how: 'Finish the chapter \u201CPlanets and moons\u201D in Space facts.', ok: function () { return chapterDone('planets'); } },
    { id: 'ch-sun', name: 'Corona', ch: 'sun', hull: '#FFB23E', nose: '#FFF3C4', fin: '#E2572B', win: 'ink', stripes: '#FFF3C4', how: 'Finish the chapter \u201CAround the Sun\u201D in Space facts.', ok: function () { return chapterDone('sun'); } },
    { id: 'ch-strange', name: 'Wormhole', ch: 'strange', hull: '#2A1E4F', nose: '#7DE3E1', fin: '#7DE3E1', win: 'gold', edge: '#7DE3E1', stripes: '#C77DFF', how: 'Finish the chapter \u201CStrange things\u201D in Space facts.', ok: function () { return chapterDone('strange'); } },
    { id: 'ch-far', name: 'Andromeda', ch: 'far', hull: '#5B3FA8', nose: '#F4B6D8', fin: '#F4B6D8', win: 'ink', stripes: '#CFE3FF', how: 'Finish the chapter \u201CGravity and distance\u201D in Space facts.', ok: function () { return chapterDone('far'); } },
    { id: 'brass', name: 'Brass band', pack: true, hull: 'gold', nose: 'ink', fin: 'ink', win: 'ink', stripes: 'ink', how: 'Supporter set', ok: backer },
    { id: 'hotrod', name: 'Hot rod', pack: true, hull: 'a', nose: 'ink', fin: 'ink', win: 'ink', checks: 'fg', how: 'Supporter set', ok: backer }
  ];
  // One of these is the prize each week, in turn, for finishing that week in the top 10. Each is a mural around the whole rocket
  // (art/mural-*.webp, painted by flyby-looks/murals/paint.py); hull, nose and fin are only for the moment before it has loaded.
  // The ids are in people's saves, so they stay as they were.
  function wonPrize(id) { return function () { return !!store.prizes && store.prizes.indexOf(id) >= 0; }; }
  var PRIZES = [
    { id: 'wk-pennant', name: 'Nebula', mural: 'nebula', hull: '#8A1FA0', nose: '#FF8A3C', fin: '#12A7C4', win: 'ink', sparks: ['#FF8A3C', '#F0357F', '#9CF7E4'] },
    { id: 'wk-ice', name: 'Ice comet', mural: 'ice', hull: '#1670B8', nose: '#BFF4FF', fin: '#6FD0F2', win: 'ink', sparks: ['#FFFFFF', '#8FEBFF', '#BFF4FF'] },
    { id: 'wk-ember', name: 'Ember', mural: 'ember', hull: '#E2420F', nose: '#FFD23C', fin: '#1E1418', win: 'gold', sparks: ['#FFD23C', '#FF8A12', '#FF4A1C'] },
    { id: 'wk-orchid', name: 'Orchid', mural: 'orchid', hull: '#43107A', nose: '#FF6FA0', fin: '#8D6BFF', win: 'ink', sparks: ['#FFD3F4', '#E24BC4', '#FFD23C'] },
    { id: 'wk-lime', name: 'Aurora', mural: 'aurora', hull: '#14D98B', nose: '#7A2BE0', fin: '#07223C', win: 'gold', sparks: ['#A8FF3E', '#3EFFC0', '#B03CFF'] },
    { id: 'wk-royal', name: 'High tide', mural: 'tide', hull: '#1C6BE0', nose: '#F4EBD2', fin: '#081A4E', win: 'ink', sparks: ['#F2C14E', '#FFFFFF', '#39C0EE'] }
  ];
  PRIZES.forEach(function (p) { p.prize = true; p.how = 'Top 10 in its week.'; p.ok = wonPrize(p.id); });
  var SHOP = PAINTS.slice();
  PAINTS = PAINTS.concat(PRIZES);
  var BOOSTS = [
    { id: 'twin', name: 'Twin', len: 3.4, wid: 1.2, how: '', ok: function () { return true; } },
    { id: 'darts', name: 'Darts', len: 4.6, wid: 0.95, tip: 'point', how: 'Play on 3 days.', ok: function (s) { return s.played >= 3; } },
    { id: 'heavy', name: 'Heavy lifters', len: 4.1, wid: 1.7, band: 'fg', how: 'Finish all 8 on 2 days.', ok: function (s) { return s.cleared >= 2; } },
    { id: 'tanks', name: 'Gold tanks', len: 3.6, wid: 1.35, col: 'gold', band: 'ink', how: 'Finish all 8 in 24 tries or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 24; } },
    // four: two on each side
    { id: 'four', name: 'Four-pack', place: 1, four: true, len: 3.3, wid: 0.95 },
    { id: 'long', name: 'Long tanks', len: 6, wid: 1, col: 'fg', band: 'a', ok: function () { return false; } },
    { id: 'titans', name: 'Titans', place: 7, len: 5.6, wid: 1.8, col: '#B9BBC2', band: '#FF8A2B' },
    { id: 'white', name: 'Whitewalls', pack: true, len: 3.9, wid: 1.45, col: 'fg', band: 'a', how: 'Supporter set', ok: backer }
  ];
  BOOSTS.push({ id: 'none', name: 'None', none: true, len: 0, wid: 0, how: '', ok: function () { return true; } });
  var TRAILS = [
    { id: 'line', name: 'Line', how: '', ok: function () { return true; } },
    { id: 'crumbs', name: 'Breadcrumbs', how: 'Play on 2 days.', ok: function (s) { return s.played >= 2; } },
    { id: 'comet', name: 'Comet', how: 'Clear three days.', ok: function (s) { return s.cleared >= 3; } },
    { id: 'morse', name: 'Morse', how: 'Finish all 8, 2 days in a row.', ok: function (s) { return s.best >= 2; } },
    { id: 'beads', name: 'Beads', how: 'Fly on five different days.', ok: function (s) { return s.played >= 5; } },
    { id: 'ribbon', name: 'Ribbon', pack: true, how: 'Supporter set', ok: backer }
  ];
  // What a ring does when you link it, and how the rocket leaves a system.
  var RINGS = [
    { id: 'ripple', name: 'Ripple', how: '', ok: function () { return true; } },
    { id: 'burst', name: 'Starburst', how: 'Finish all 8 levels in a day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'confetti', name: 'Confetti', how: 'Clear four days.', ok: function (s) { return s.cleared >= 4; } },
    { id: 'pulsar', name: 'Pulsar', ok: function () { return false; } },
    { id: 'storm', name: 'Storm', place: 3 },
    { id: 'works', name: 'Fireworks', place: 9 }
  ];
  var EXITS = [
    { id: 'burn', name: 'Burn', how: '', ok: function () { return true; } },
    { id: 'stardust', name: 'Stardust', how: 'Play on 3 days.', ok: function (s) { return s.played >= 3; } },
    { id: 'hoops', name: 'Hoops', how: 'Finish all 8 in 22 tries or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 22; } },
    { id: 'dots', name: 'Blue dots', ok: function () { return false; } },
    { id: 'rainbow', name: 'Rainbow', place: 5 },
    { id: 'light', name: 'Light speed', place: 11 }
  ];
  function trailStyle(g, e, id) {
    if (id === 'crumbs') { g.lineWidth = 3.8; g.lineCap = 'round'; g.setLineDash([0.1, 7.5]); }
    if (id === 'morse') { g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([9, 8, 0.1, 8]); }
    if (id === 'beads') { g.strokeStyle = e.b; g.lineWidth = 6; g.lineCap = 'round'; g.setLineDash([0.1, 13]); }
    if (id === 'ribbon') { g.strokeStyle = e.a; g.lineWidth = 5.6; }
  }
  // A comet's tail along these points: a wide glow, the coloured tail and a pale core, all coming to a point at the far end.
  function cometTail(g, e, p, w) {
    if (p.length < 3) return;
    [[1.9, rgba(e.b, 0.2)], [1, rgba(e.b, 0.95)], [0.42, rgba(e.fg, 0.95)]].forEach(function (L) {
      var i, n = p.length, side = [], dx, dy, d, k;
      for (i = 0; i < n; i++) {
        dx = p[Math.min(n - 1, i + 1)][0] - p[Math.max(0, i - 1)][0]; dy = p[Math.min(n - 1, i + 1)][1] - p[Math.max(0, i - 1)][1]; d = Math.sqrt(dx * dx + dy * dy) || 1;
        k = w * L[0] * 0.5 * Math.pow(i / (n - 1), 0.8); side.push([-dy / d * k, dx / d * k]);
      }
      g.fillStyle = L[1]; g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (i = 1; i < n; i++) g.lineTo(p[i][0] + side[i][0], p[i][1] + side[i][1]);
      for (i = n - 1; i > 0; i--) g.lineTo(p[i][0] - side[i][0], p[i][1] - side[i][1]);
      g.fill();
    });
  }
  // A ring as it links: t runs 0 to 1.
  function ringFx(g, e, x, y, R, reach, t, style) {
    var k = 1 - Math.pow(1 - t, 3), j, a, r0;
    if (style === 'burst') {
      g.strokeStyle = rgba(e.b, 1 - t); g.lineWidth = 2.4; g.lineCap = 'round';
      for (j = 0; j < 10; j++) {
        a = j * Math.PI / 5 + 0.3; r0 = R + 3 + k * reach * 0.6;
        g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        g.lineTo(x + Math.cos(a) * (r0 + 4 + 12 * (1 - t)), y + Math.sin(a) * (r0 + 4 + 12 * (1 - t))); g.stroke();
      }
    } else if (style === 'confetti') {
      var cols = [e.b, e.fg, e.a];
      for (j = 0; j < 16; j++) {
        a = j * 2.399; r0 = R * 0.5 + k * (reach + 8) * (0.55 + 0.45 * ((j * 7) % 5) / 4);
        g.save(); g.translate(x + Math.cos(a) * r0, y + Math.sin(a) * r0 + t * t * 12); g.rotate(t * 5 + j);
        g.fillStyle = rgba(cols[j % 3], 1 - t * t); g.fillRect(-1.8, -1.2, 3.6, 2.4); g.restore();
      }
    } else if (style === 'pulsar') {
      // two beams sweep round like a lighthouse, as a pulsar's do
      var sweep = 0.5 + t * 7.5, far = R + reach * 1.5, beam = g.createRadialGradient(x, y, R, x, y, far), side;
      beam.addColorStop(0, rgba(e.b, 1 - t * t * t)); beam.addColorStop(0.5, rgba(e.fg, 0.7 * (1 - t * t))); beam.addColorStop(1, rgba(e.fg, 0));
      g.fillStyle = beam;
      for (side = 0; side < 2; side++) {
        a = sweep + side * Math.PI;
        g.beginPath(); g.arc(x, y, R, a - 0.1, a + 0.1); g.lineTo(x + Math.cos(a + 0.26) * far, y + Math.sin(a + 0.26) * far);
        g.arc(x, y, far, a + 0.26, a - 0.26, true); g.fill();
      }
      g.strokeStyle = rgba(e.b, 1 - t); g.lineWidth = 2.2; g.beginPath(); g.arc(x, y, R + 2.4, 0, Math.PI * 2); g.stroke();
    } else if (style === 'storm') {
      // three arms wind outwards, like a storm on Jupiter seen from above: each is one shape, thick at the ring and pointed at the end
      for (j = 0; j < 3; j++) {
        var arm = j * Math.PI * 2 / 3 + t * 5, s, a1, r1, w1, inner = [], n = 26;
        g.fillStyle = rgba([e.b, e.fg, e.a][j], 1 - t * t); g.beginPath();
        for (s = 0; s <= n; s++) {
          a1 = arm + s / n * 2.7; r1 = R + 1.5 + k * reach * 1.1 * s / n; w1 = (1.2 + 3.4 * (1 - t)) * Math.sin(Math.PI * Math.pow((s + 1) / (n + 1), 0.55));
          g.lineTo(x + Math.cos(a1) * (r1 + w1), y + Math.sin(a1) * (r1 + w1)); inner.push([x + Math.cos(a1) * (r1 - w1), y + Math.sin(a1) * (r1 - w1)]);
        }
        inner.reverse().forEach(function (q) { g.lineTo(q[0], q[1]); }); g.closePath(); g.fill();
      }
    } else if (style === 'works') {
      // five small fireworks around the ring, one after the other
      var hues = ['#FFD152', '#FF6F91', '#7FE3FF', '#B8F26B', '#FF9A4A'], q, u, cx, cy, ca, m;
      g.lineCap = 'round';
      for (j = 0; j < 5; j++) {
        u = (t - j * 0.1) / 0.56; if (u <= 0 || u >= 1) continue;
        a = j * 2.513 - 1.2; r0 = R + reach * 0.62; cx = x + Math.cos(a) * r0; cy = y + Math.sin(a) * r0; m = 1 - Math.pow(1 - u, 3);
        for (q = 0; q < 26; q++) {
          // long and short sparks by turns: a fading tail, a bright point at its end, falling a little
          ca = q * Math.PI / 13 + j; r1 = reach * (q % 2 ? 0.6 : 0.36) * m; var tx = cx + Math.cos(ca) * r1, ty = cy + Math.sin(ca) * r1 + u * u * reach * 0.16;
          g.strokeStyle = rgba(hues[j], 0.55 * (1 - u)); g.lineWidth = 1.1;
          g.beginPath(); g.moveTo(cx + Math.cos(ca) * r1 * 0.35, cy + Math.sin(ca) * r1 * 0.35); g.lineTo(tx, ty); g.stroke();
          g.fillStyle = rgba(q % 4 === 1 ? '#FFFFFF' : hues[j], 1 - u * u * u); g.beginPath(); g.arc(tx, ty, 1.5 * (1 - u * 0.6), 0, Math.PI * 2); g.fill();
        }
      }
    } else {
      g.strokeStyle = rgba(e.b, 1 - t); g.lineWidth = 3 * (1 - t) + 0.6;
      g.beginPath(); g.arc(x, y, R + k * reach, 0, Math.PI * 2); g.stroke();
    }
  }
  // The rocket leaving a system: draws what it leaves behind and says where it is now.
  function exitFx(g, e, f, t, style) {
    var dd = 30 * t + 900 * t * t, dx = f.x + f.ux * dd, dy = f.y + f.uy * dd, tail = Math.min(dd, 260), j, s, age, sx, sy;
    var tg = g.createLinearGradient(dx, dy, dx - f.ux * tail, dy - f.uy * tail);
    tg.addColorStop(0, rgba(e.fg, 0.85)); tg.addColorStop(1, rgba(e.fg, 0));
    if (style === 'rainbow') {
      // five bands behind the rocket, one next to the other
      ['#FF5A4F', '#FF9F3D', '#FFD94A', '#58D68A', '#4FA8FF'].forEach(function (c, n) {
        var o = (n - 2) * 2.5, bg = g.createLinearGradient(dx, dy, dx - f.ux * tail, dy - f.uy * tail);
        bg.addColorStop(0, rgba(c, 0.95)); bg.addColorStop(0.55, rgba(c, 0.8)); bg.addColorStop(1, rgba(c, 0));
        g.strokeStyle = bg; g.lineWidth = 2.7; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(dx - f.uy * o, dy + f.ux * o); g.lineTo(dx - f.ux * tail - f.uy * o, dy - f.uy * tail + f.ux * o); g.stroke();
      });
      return { x: dx, y: dy };
    }
    if (style === 'light') {
      // everything around the rocket is drawn out into lines, the nearer to it the longer
      for (j = 0; j < 22; j++) {
        var across = (j * 17 % 45) - 22, near = 1 - Math.abs(across) / 26, head = dd - 6 - (j * 29 % 50) * 0.5, len = Math.min(Math.max(0, head), (30 + 190 * near) * Math.min(1, dd / 160)), o2 = across * 0.62;
        if (len < 3) continue;
        sx = f.x + f.ux * head - f.uy * o2; sy = f.y + f.uy * head + f.ux * o2;
        var lg = g.createLinearGradient(sx, sy, sx - f.ux * len, sy - f.uy * len);
        lg.addColorStop(0, rgba(j % 3 ? '#FFFFFF' : '#8FD3FF', 0.95 * (0.35 + 0.65 * near))); lg.addColorStop(1, rgba('#8FD3FF', 0));
        g.strokeStyle = lg; g.lineWidth = 0.7 + 1.5 * near; g.lineCap = 'round';
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - f.ux * len, sy - f.uy * len); g.stroke();
      }
      return { x: dx, y: dy };
    }
    g.strokeStyle = tg; g.lineWidth = 3.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx - f.ux * tail, dy - f.uy * tail); g.stroke();
    if (style === 'dots') {
      // pale blue dots stay behind and drift apart
      for (j = 1; j < 34; j++) {
        s = j * 8; if (dd < s) break; age = Math.min(1, (dd - s) / 330);
        var out = ((j * 7) % 5 - 2) * (2.4 + 5 * age), rr = (1.5 + (j * 3) % 4 * 0.75) * (1 + 0.7 * age);
        sx = f.x + f.ux * s - f.uy * out; sy = f.y + f.uy * s + f.ux * out;
        g.fillStyle = rgba(j % 3 ? '#8CC4FF' : '#CFE6FF', 0.95 * (1 - age)); g.beginPath(); g.arc(sx, sy, rr, 0, Math.PI * 2); g.fill();
      }
      return { x: dx, y: dy };
    }
    if (style === 'stardust') {
      for (j = 1; j < 14; j++) {
        s = j * 24; if (dd < s) break; age = Math.min(1, (dd - s) / 320);
        sx = f.x + f.ux * s - f.uy * (j % 2 ? 7 : -7); sy = f.y + f.uy * s + f.ux * (j % 2 ? 7 : -7);
        g.strokeStyle = rgba(e.b, 1 - age); g.lineWidth = 1.4; r4(g, sx, sy, 2.2 + 3 * (1 - age));
      }
    } else if (style === 'hoops') {
      for (j = 0; j < 7; j++) {
        s = 34 + j * 44; if (dd < s) break; age = Math.min(1, (dd - s) / 300);
        g.strokeStyle = rgba(e.fg, 0.8 * (1 - age)); g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(f.x + f.ux * s, f.y + f.uy * s, (5 + 9 * age) * 0.38, 5 + 9 * age, Math.atan2(f.uy, f.ux), 0, Math.PI * 2); g.stroke();
      }
    }
    return { x: dx, y: dy };
  }
  function r4(g, x, y, r) { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke(); }
  // The rocket's body: each is its own painted picture, with the places where its nose, fins, porthole,
  // stripes and boosters sit (as shares of the picture's width), and where it is drawn around the probe.
  var BODIES = [
    { id: 'classic', name: 'Classic', art: 'rocket', nose: 0.8, noseAll: 0.845, fin: 0.37, bell: 0.105, glass: [0.5, 0.7],
      stripes: [[0.385, 0.41], [0.43, 0.455]], checks: [0.385, 0.469, 0.028], draw: [-8.4, 20.6], hw: 2.5, flame: [0, 1], how: '', ok: function () { return true; } },
    { id: 'needle', name: 'Needle', art: 'needle', nose: 0.78, noseAll: 0.82, fin: 0.25, bell: 0.05, glass: [0.52, 0.61],
      stripes: [[0.27, 0.288], [0.302, 0.32]], checks: [0.27, 0.33, 0.0145], draw: [-10.4, 24], hw: 1.15, flame: [-2.3, 0.8], how: 'Finish all 8 levels in a day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'capsule', name: 'Capsule', art: 'capsule', nose: 0.84, noseAll: 0.885, fin: 0.36, bell: 0.108, glass: [0.49, 0.67],
      stripes: [[0.4, 0.42], [0.44, 0.46]], checks: [0.395, 0.465, 0.0235], draw: [-7.4, 17.5], hw: 3.2, flame: [0.9, 1.25], how: '', ok: function () { return true; } },
    // Seven real ones, built to their real measurements as tin toys (flyby-looks/bodies/build.py, sources in SOURCES.md there).
    // No maker's names or logos. Six come with places on the trip. The Space Shuttle is the hardest thing to get in the game: it takes all 36 space facts.
    // gold: gold and orange parts keep their own colour. real: what Factory paint looks like on it, the colours it really had.
    // dy: how far the hull lies off the middle of the picture. photo: caption, credit, height over width of art/real-<id>.webp.
    { id: 'moonrocket', name: 'Saturn V', art: 'moonrocket', place: 0, nose: 0.8, noseAll: 2, fin: 0.3, bell: 0.042, glass: [2, 3],
      stripes: [[0.515, 0.525], [0.535, 0.545]], checks: [0.5, 0.55, 0.0125], draw: [-13, 27], hw: 1.5, flame: [-4.6, 0.85],
      real: { hull: '#FFFEFA', nose: '#FFFEFA', fin: '#FFFEFA', win: 'ink' },
      photo: ['A Saturn V before its first flight, November 1967', 'NASA', 1], line: 'The Saturn V took people to the Moon from 1968 to 1972. It was 111 metres tall and flew 13 times.' },
    { id: 'lander', name: 'Moon lander', art: 'lander', place: 8, gold: true, nose: 2, noseAll: 3, fin: 2, bell: 0.228, glass: [0.69, 0.9],
      stripes: [[0.532, 0.557], [0.582, 0.607]], checks: [0.526, 0.625, 0.02], draw: [-5.5, 9.27], hw: 3.2, flame: [3.78, 0.9],
      // at the station its legs are folded under it, as on the way to the Moon
      docked: { id: 'landerfold', art: 'landerfold', dockSize: 0.92, port: 0.66, draw: [-5.95, 9.72], hw: 2.9, bell: 0.263, glass: [0.71, 0.9], stripes: [[0.553, 0.577], [0.6, 0.624]], checks: [0.548, 0.642, 0.02] },
      real: { hull: '#CFCDC4', nose: '#C9A24A', fin: '#C9A24A', win: 'ink' },
      photo: ['The Apollo 9 lander over Earth, March 1969', 'NASA', 1], line: 'Six of these landed on the Moon between 1969 and 1972, each with two people on board.' },
    { id: 'redstone', name: 'Redstone', art: 'redstone', place: 2, nose: 0.67, noseAll: 2, fin: 0.3, bell: 0.05, glass: [0.72, 0.79],
      stripes: [[0.19, 0.2], [0.21, 0.22]], checks: [0.16, 0.22, 0.012], draw: [-12, 25], hw: 1.1, flame: [-3.6, 0.7],
      real: { hull: '#FFFEFA', nose: '#D8412C', fin: '#26272B', rim: '#D8412C', win: 'ink' },
      photo: ['The rocket with Freedom 7 lifts off, 5 May 1961', 'NASA', 1], line: 'On 5 May 1961 a Redstone took Alan Shepard into space, the first American up there. The flight lasted 15 minutes.' },
    { id: 'plane', name: 'X-15', art: 'plane', place: 10, port: 0.64, nose: 0.85, noseAll: 2, fin: 0.6, bell: 0.04, glass: [0.77, 0.87],
      stripes: [[0.55, 0.565], [0.58, 0.595]], checks: [0.55, 0.61, 0.02], draw: [-10.4, 22], hw: 1.9, flame: [-1.9, 0.9],
      real: { hull: '#55565E', nose: '#55565E', fin: '#4C4D55', win: '#8FA6B5' },
      photo: ['A NASA drawing of the X-15, 1961', 'NASA', 0.8], line: 'In 1967 the X-15 flew at 7,274 kilometres an hour. It was dropped from under the wing of a bomber and flew for about ten minutes.' },
    { id: 'apollo', name: 'Apollo capsule', art: 'apollo', place: 4, nose: 0.6, noseAll: 2, fin: 0.3, bell: 0.2, glass: [0.74, 0.84],
      stripes: [[0.4, 0.42], [0.44, 0.46]], checks: [0.37, 0.52, 0.025], draw: [-8, 17], dy: 0.78, hw: 2.9, flame: [0.4, 1.05],
      real: { hull: '#E4E7EC', nose: '#AEB3BA', fin: '#AEB3BA', win: 'ink' },
      photo: ['Apollo 17 over the Moon, December 1972', 'NASA', 1], line: 'Three people lived in the cone at the front on their way to the Moon. Only the cone came back to Earth.' },
    { id: 'sls', name: 'SLS', art: 'sls', place: 6, gold: true, nose: 0.45, noseAll: 2, fin: 0.3, bell: 0.036, glass: [2, 3],
      stripes: [[0.16, 0.17], [0.18, 0.19]], checks: [0.16, 0.22, 0.012], draw: [-12.6, 26], hw: 2.4, rounds: [[0, 1.27], [-1.86, 0.57], [1.86, 0.57]], flame: [-4.2, 1],
      real: { hull: '#FFFEFA', nose: '#FFFEFA', fin: '#FFFEFA', win: 'ink' },
      photo: ['On its way to the launch pad, March 2022', 'NASA/Brandon Hancock', 1], line: 'It flew for the first time in November 2022 and sent a capsule around the Moon and back, with nobody on board.' },
    { id: 'shuttle', name: 'Space Shuttle', art: 'shuttle', every: true, nose: 2, noseAll: 3, fin: 2, bell: 0.087, glass: [0.75, 0.875],
      stripes: [[0.3, 0.32], [0.34, 0.36]], checks: [0.6, 0.66, 0.02], draw: [-9.8, 20.4], hw: 1.9, flame: [-1.4, 1.25],
      real: { hull: '#FFFEFA', nose: '#FFFEFA', fin: '#FBF9F2', win: 'ink' },
      photo: ['Endeavour near the space station, February 2010', 'NASA', 0.656], line: 'The Space Shuttle took off like a rocket and came home like a plane. It flew 135 times between 1981 and 2011, four of them with the Swiss astronaut Claude Nicollier on board.' }
  ];
  // In the order in which they come, so the next one to get is never at the end.
  BODIES.sort(function (a, b) { var at = function (x) { return x.every ? 99 : x.place !== undefined ? 10 + x.place : x.id === 'classic' ? 0 : x.id === 'capsule' ? 1 : 2; }; return at(a) - at(b); });
  BODIES.forEach(function (b) { if (b.real) b.real.id = 'real-' + b.id; });
  function isKept(id) { return !!store.kept && store.kept.indexOf(id) >= 0; }
  function factsHave() { var k = 0; CHAPTERS.forEach(function (c) { k += chapterHave(c); }); return k; }
  var LOOKS = { paint: PAINTS, boost: BOOSTS, trail: TRAILS, ring: RINGS, exit: EXITS, body: BODIES };
  // Every place of the trip gives something: a real rocket at every second one, boosters or an effect at those in between (place: its number in PLACES).
  function placeWord(i) { return i === PLACES.length - 1 ? 'the edge' : PLACES[i].to; }
  Object.keys(LOOKS).forEach(function (kind) {
    LOOKS[kind].forEach(function (item) {
      item.kind = kind;
      if (item.place === undefined && !item.every) return;
      item.how = item.every ? 'Find all 36 space facts.' : 'Reach ' + placeWord(item.place);
      item.ok = function () { return isKept(item.id) || (item.every ? factsHave() === FACT_ORDER.length : store.trip.got.length > item.place); };
    });
  });
  function prizeAt(i) { for (var k in LOOKS) for (var j = 0; j < LOOKS[k].length; j++) if (LOOKS[k][j].place === i) return LOOKS[k][j]; return null; }
  // ---------- Space facts give the rocket its parts ----------
  // Every part you can win comes from one of the 36 facts in stories.js; the number is the fact's place there.
  var FACT_OF = { sunday: 22, racer: 1, pilot: 27, night: 4, candy: 34, flamingo: 19, bumble: 32,
    shadow: 5, shield: 8, solar: 9, farside: 14, mirror: 15, moondust: 18, neptune: 20, jupiter: 23, eclipse: 25, tail: 29, mercury: 30, deep: 31, polar: 33, halley: 35,
    darts: 2, heavy: 13, tanks: 11, crumbs: 28, comet: 12, morse: 7, beads: 10, burst: 17, confetti: 26, stardust: 16, hoops: 21, needle: 24, dots: 0, long: 3, pulsar: 6 };
  // A finished day gives one new thing and never two: what waits at the place reached that day, or else one fact with its part. On a themed day it is a fact about that day's thing while there is one left; otherwise the next of the others.
  var FACT_FEATURE = { 4: 'hole', 5: 'hole', 25: 'hole', 6: 'pulsar', 7: 'pulsar', 27: 'pulsar', 26: 'gates', 28: 'dust', 9: 'wind', 29: 'wind', 21: 'giant', 22: 'giant', 23: 'giant' };
  // Each chapter has a real photograph (art/ch-<id>.webp, 1080 by 810; sources in flyby-looks/real/SOURCES.md), with a line
  // saying what it shows. NASA asks to be named as the source, and the black hole picture must carry its credit next to it,
  // so the credit is shown wherever a photo is shown. He found drawn badges and a decorated card "AI vibey": the photo leads.
  var chapImg = {};
  function chapPhoto(id) {
    var im = chapImg[id];
    if (!im) {
      im = chapImg[id] = new Image();
      im.onload = function () { if (cardNow === id && !$('card-view').hidden) drawCard($('card-pic'), chapterById(id)); };
      im.src = 'art/ch-' + id + '.webp';
    }
    return im;
  }
  // Space facts is a book of six chapters, six facts each. A finished chapter gives a paint (ch-<id> in PAINTS) and a card to keep.
  var CHAPTERS = [
    { id: 'ships', cap: 'Voyager 1 lifts off, 5 September 1977', credit: 'NASA/JPL', name: 'Ships and probes', paint: 'ch-ships', facts: [0, 3, 8, 12, 14, 32] },
    { id: 'flybys', cap: 'Jupiter with its moons Io and Europa, seen by Voyager 1 in 1979', credit: 'NASA/JPL', name: 'Flybys', paint: 'ch-flybys', facts: [1, 2, 11, 13, 30, 33] },
    { id: 'planets', cap: 'Saturn, seen by Cassini in 2004', credit: 'NASA/JPL/Space Science Institute', name: 'Planets and moons', paint: 'ch-planets', facts: [18, 19, 20, 21, 22, 23] },
    { id: 'sun', cap: 'The Sun, seen by the Solar Dynamics Observatory in 2010', credit: 'NASA/GSFC/SDO', name: 'Around the Sun', paint: 'ch-sun', facts: [9, 15, 28, 29, 34, 35] },
    { id: 'strange', cap: 'The first picture of a black hole, in the galaxy M87, 2019', credit: 'EHT Collaboration', name: 'Strange things', paint: 'ch-strange', facts: [4, 5, 6, 7, 26, 27] },
    { id: 'far', cap: 'The Andromeda galaxy, 2.5 million light-years away', credit: 'NASA/JPL-Caltech', name: 'Gravity and distance', paint: 'ch-far', facts: [10, 16, 17, 24, 25, 31] }
  ];
  // What a finished chapter opens to read on: free pages from NASA, each checked on 31 Dec 2026 to answer. They are in English.
  var DEEPER = {
    ships: [['Voyager, the mission (NASA)', 'https://science.nasa.gov/mission/voyager/'], ['Apollo 13 (NASA)', 'https://www.nasa.gov/mission/apollo-13/']],
    flybys: [['A gravity assist primer (NASA)', 'https://science.nasa.gov/learn/basics-of-space-flight/primer/'], ['Basics of space flight: trajectories (NASA)', 'https://science.nasa.gov/learn/basics-of-space-flight/chapter4-1/'], ['Cassini, the mission (NASA)', 'https://science.nasa.gov/mission/cassini/']],
    planets: [['The planets (NASA)', 'https://science.nasa.gov/solar-system/planets/'], ['The Moon (NASA)', 'https://science.nasa.gov/moon/'], ['The solar system for children (NASA Space Place)', 'https://spaceplace.nasa.gov/menu/solar-system/']],
    sun: [['The Sun (NASA)', 'https://science.nasa.gov/sun/'], ['Comets (NASA)', 'https://science.nasa.gov/solar-system/comets/'], ['Comets for children (NASA Space Place)', 'https://spaceplace.nasa.gov/comets/en/']],
    strange: [['Black holes (NASA)', 'https://science.nasa.gov/universe/black-holes/'], ['Black holes for children (NASA Space Place)', 'https://spaceplace.nasa.gov/black-holes/en/'], ['Neutron stars and pulsars (NASA)', 'https://imagine.gsfc.nasa.gov/science/objects/neutron_stars1.html']],
    far: [['What is gravity? (NASA Space Place)', 'https://spaceplace.nasa.gov/what-is-gravity/en/'], ['What is a light-year? (NASA Space Place)', 'https://spaceplace.nasa.gov/light-year/en/'], ['Galaxies (NASA)', 'https://science.nasa.gov/universe/galaxies/']]
  };
  // Facts come chapter by chapter, so a chapter gets finished about once a week and not all six in the last days.
  var FACT_ORDER = [];
  CHAPTERS.forEach(function (c) { c.facts.forEach(function (n) { FACT_ORDER.push(n); }); });
  function chapterById(id) { for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].id === id) return CHAPTERS[i]; return null; }
  function chapterOf(n) { for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].facts.indexOf(n) >= 0) return CHAPTERS[i]; return null; }
  function chapterHave(c) { var k = 0; for (var i = 0; i < c.facts.length; i++) if (store.stories && store.stories[c.facts[i]]) k++; return k; }
  function chapterDone(id) { var c = chapterById(id); return !!c && chapterHave(c) === c.facts.length; }
  var KIND_WORD = { paint: 'paint', boost: 'boosters', trail: 'trail', ring: 'ring effect', exit: 'finish effect', body: 'body' };
  var PART_OF = [];
  function hasFact(n) { return !!(store.stories && store.stories[n]); }
  (function () {
    var first = !store.kept, kept = store.kept || [];
    Object.keys(LOOKS).forEach(function (kind) {
      LOOKS[kind].forEach(function (item) {
        var n = FACT_OF[item.id];
        if (n === undefined || item.pack || item.prize) return;
        // parts won under the old rules, before facts gave them, stay won
        if (first && item.ok && item.ok(store.stats)) kept.push(item.id);
        item.fact = n;
        item.ok = function () { return hasFact(n) || kept.indexOf(item.id) >= 0; };
        PART_OF[n] = { kind: kind, item: item };
      });
    });
    if (first) { store.kept = kept; saveStore(); }
    // In flyby-82 two rockets moved to places further out. Whoever had them keeps them.
    if (store.rules !== 2) {
      var been = isObj(store.trip) && Array.isArray(store.trip.got) ? store.trip.got.length : 0;
      [['lander', 1], ['plane', 3]].forEach(function (m) { if (been > m[1] && !isKept(m[0])) store.kept.push(m[0]); });
      store.rules = 2; saveStore();
    }
  }());
  // A present: a link with ?gift=<word> puts parts on this phone for good and flies them straight away. As with the badges,
  // only a fingerprint of the word is here.
  var GIFTS = [{ hash: '1a93svb', parts: { body: 'shuttle', trail: 'comet' } }];
  (function () {
    var m = /[?&]gift=([A-Za-z0-9-]{3,40})(&|$)/.exec(location.search); if (!m || STAND) return;
    GIFTS.forEach(function (gift) {
      if (gift.hash !== codeHash(m[1].toLowerCase())) return;
      Object.keys(gift.parts).forEach(function (kind) { if (!isKept(gift.parts[kind])) store.kept.push(gift.parts[kind]); store.look[kind] = gift.parts[kind]; });
      if (byId(LOOKS.body, store.look.body).real) { store.look.boostWas = store.look.boost || 'twin'; store.look.boost = 'none'; }
      saveStore();
    });
    try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]gift=[^&]*/, '').replace(/^&/, '?')); } catch (e) { /* stays in the address */ }
  }());
  function partShort(p) { var x = p && (p.item || p); return x ? x.name + ' ' + KIND_WORD[x.kind] : ''; }
  function nextDayFact() { for (var i = 0; i < FACT_ORDER.length; i++) if (PART_OF[FACT_ORDER[i]] && !hasFact(FACT_ORDER[i])) return FACT_ORDER[i]; return -1; }
  function nextFeatureFact(f) { for (var i = 0; i < STORIES.length; i++) if (FACT_FEATURE[i] === f && !hasFact(i)) return i; return -1; }
  function findFact(n) {
    store.stories = store.stories || {}; store.stories[n] = 1;
    game.rec.facts = (game.rec.facts || []).concat(n);
    // the last fact of a chapter finishes it: remembered with its day, for the result and the card
    var c = chapterOf(n);
    if (c && chapterDone(c.id)) {
      store.chapters = store.chapters || {};
      if (!store.chapters[c.id]) store.chapters[c.id] = game.key;
      game.rec.chapters = (game.rec.chapters || []).concat(c.id);
    }
  }
  function todaysFact() {
    var th = C.themeOf(game.key), n = th ? nextFeatureFact(th) : -1;
    return n < 0 ? nextDayFact() : n;
  }
  // Which of the coming days bring a fact, if every level is finished: true for each day from today on that does not reach a new place.
  function factDaysAhead(many) {
    var t = store.trip, n = t.got.length, fuel = t.fuel, rec = game.rec, out = [], i, at;
    for (i = 0; i < many; i++) {
      fuel += i || !rec ? STAGES : rec.done ? 0 : STAGES - rec.used.length;
      at = n < PLACES.length && fuel >= PLACES[n].at; if (at) n++;
      out.push(!at && !(i === 0 && rec && (rec.done || rec.prize !== undefined)));
    }
    return out;
  }
  // In how many finished days the k-th fact from now comes.
  function factDays(k) {
    var over = game.rec && game.rec.done ? 1 : 0, days = factDaysAhead(80), i;
    for (i = 0; i < days.length; i++) if (days[i] && !--k) return i + 1 - over;
    return days.length;
  }
  // What to do to find a fact you don't have yet.
  var DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function themeLine() { var th = C.themeOf(game.key); return th ? 'Today is a ' + FEATURE_LEVEL[th] + ' day.' : 'Today mixes everything.'; }
  var FEATURE_LEVEL = { hole: 'black hole', pulsar: 'pulsar', gates: 'warp gate', dust: 'dust cloud', wind: 'solar wind', giant: 'gas giant' };
  // When the next day of a theme is, in words: today, tomorrow, a weekday, or a count of days.
  function themeWhen(f) {
    var d = today(), i = game.rec && game.rec.done ? 1 : 0, facts = factDaysAhead(29);
    d.setDate(d.getDate() + i);
    for (; i < 29; i++, d.setDate(d.getDate() + 1)) if (facts[i] && C.themeOf(dayKey(d)) === f) return i === 0 ? 'today' : (i === 1 ? 'tomorrow' : (i < 7 ? DAY_NAME[d.getDay()] : 'in ' + i + ' days'));
    return 'soon';
  }
  function factHow(n) {
    var f = FACT_FEATURE[n];
    var open = !(game.rec && game.rec.done), next = factDays(1);
    if (todaysFact() === n && open && next === 1) return 'Finish all 8 levels';
    if (f && nextFeatureFact(f) === n) return 'Finish a ' + FEATURE_LEVEL[f] + ' day (' + themeWhen(f) + ')';
    // how many finished days it is away: the facts come in a fixed order, and a themed day can bring one of its own in between
    for (var i = 0, days = 0; i < FACT_ORDER.length; i++) { if (PART_OF[FACT_ORDER[i]] && !hasFact(FACT_ORDER[i])) days++; if (FACT_ORDER[i] === n) break; }
    days = factDays(days);
    return days < 2 ? 'Finish 1 more day' : 'In about ' + days + ' days';
  }


  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  // What is flying now: the saved choice, as long as it is still earned.
  function lookNow(kind) {
    var item = byId(LOOKS[kind], store.look[kind]);
    return item.ok(store.stats) ? item.id : LOOKS[kind][0].id;
  }
  function earned() {
    var out = [], all = PAINTS.concat(BOOSTS, TRAILS, RINGS, EXITS, BODIES);
    for (var i = 0; i < all.length; i++) if (all[i].ok(store.stats)) out.push(all[i]);
    return out;
  }
  function freshLooks() {
    var out = [], have = earned();
    for (var i = 0; i < have.length; i++) if (have[i].how !== '' && store.seen.indexOf(have[i].id) < 0) out.push(have[i]);
    return out;
  }
  function hangarBadge() { $('btn-hangar').classList.toggle('fresh', freshLooks().length > 0); }
  // The hardest rocket in the game gets a picture as wide as the page, so it is something to look forward to.
  // Repainting a rocket takes time, so the small pictures are drawn a few at a time between two frames: the page answers a tap at
  // once and the rest follows. A picture is kept as long as nothing it shows has changed.
  var tileJobs = [], tileRaf = 0, tileKept = {};
  function tilePump(ms) {
    var t = performance.now();
    tileRaf = 0;
    while (tileJobs.length && performance.now() - t < ms) { var j = tileJobs.shift(); if (document.contains(j.c)) j.draw(j.c.getContext('2d')); }
    if (tileJobs.length) tileRaf = requestAnimationFrame(function () { tilePump(12); });
  }
  function tileLater(w, h, draw) {
    var c = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 3), g = c.getContext('2d');
    c.width = w * d; c.height = h * d; g.scale(d, d); g.fillStyle = game.ed.bg; g.fillRect(0, 0, w, h);
    tileJobs.push({ c: c, draw: draw });
    return c;
  }
  function widePaint(g, item) {
    var i;
    if (ART.clouds) { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.5; g.drawImage(ART.clouds, 0, -60, 336, 260); g.restore(); }
    for (i = 0; i < 40; i++) { g.fillStyle = rgba(game.ed.fg, i % 3 ? 0.45 : 0.85); g.beginPath(); g.arc((i * 97.3) % 336, (i * 53.7) % 132, i % 7 ? 0.8 : 1.4, 0, Math.PI * 2); g.fill(); }
    drawProbe(g, game.ed, 166, 68, 0.985, -0.174, 4, false, 0, null, 7.4, item);
  }
  function tileCanvas(draw, big) {
    var c = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 3) * (big || 1), g;
    c.width = 88 * d; c.height = 68 * d;
    g = c.getContext('2d'); g.scale(d, d);
    g.fillStyle = game.ed.bg; g.fillRect(0, 0, 88, 68);
    draw(g);
    return c;
  }
  function trailSample(g, e, id) {
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = e.fg; g.lineWidth = 2.6;
    trailStyle(g, e, id);
    var arc = function () { g.beginPath(); g.moveTo(8, 58); g.quadraticCurveTo(44, 56, 60, 24); g.stroke(); };
    if (id === 'line') tin(g, arc, 5, lineTin()); else arc();
    if (id === 'ribbon') { g.strokeStyle = e.fg; g.lineWidth = 1.6; g.stroke(); }
    g.setLineDash([]);
    if (id === 'comet') {
      var cp = [], ct; for (ct = 0.15; ct <= 1.001; ct += 0.05) cp.push([8 * (1 - ct) * (1 - ct) + 88 * ct * (1 - ct) + 60 * ct * ct, 58 * (1 - ct) * (1 - ct) + 112 * ct * (1 - ct) + 24 * ct * ct]);
      cometTail(g, e, cp, 8);
    }
    g.restore();
    drawProbe(g, e, 63, 19, 0.45, -0.89, 0, false, 0, null, 1.7);
  }
  function partDraw(g, e, kind, item) {
    if (kind === 'body') drawProbe(g, e, 40, 37, 0.78, -0.62, 5, !item.real, 0, null, item.id === 'lander' ? 3.2 : item.real ? 2.9 : 2.5, item);
    else if (kind === 'paint') drawProbe(g, e, 42, 36, 0.78, -0.62, 5, true, 0, item, 3);
    else if (kind === 'boost') drawProbe(g, e, 42, 36, 0.78, -0.62, 5, item, 0, null, 3);
    else if (kind === 'trail') trailSample(g, e, item.id);
    else if (kind === 'ring') {
      tinRing(g, 44, 34, 9, 4, true);
      ringFx(g, e, 44, 34, 9, 20, 0.4, item.id);
    } else {
      var at = exitFx(g, e, { x: 6, y: 62, ux: 0.78, uy: -0.62 }, 0.26, item.id);
      drawProbe(g, e, at.x, at.y, 0.78, -0.62, 6, false, 0, null, 1.7);
    }
  }
  // A real rocket is put on without boosters, as it really flew; they come back with a toy one. Anyone can still add them.
  function putOn(kind, item) {
    var L = store.look; L[kind] = item.id;
    if (kind !== 'body') return;
    if (item.real) { if (lookNow('boost') !== 'none') { L.boostWas = lookNow('boost'); L.boost = 'none'; } }
    else if (L.boost === 'none' && L.boostWas) { L.boost = L.boostWas; delete L.boostWas; }
  }
  function fillTiles(root, list, kind) {
    root.textContent = '';
    var flying = lookNow(kind), ctx = game.ed.name + artVer + ['body', 'paint', 'boost', 'trail', 'ring', 'exit'].map(function (k) { return k === kind ? '' : lookNow(k); }).join('|');
    var kept = tileKept[root.id] && tileKept[root.id].ctx === ctx ? tileKept[root.id].pic : {};
    tileKept[root.id] = { ctx: ctx, pic: kept };
    list.forEach(function (item) {
      if (item.pack && !game.support && !backer()) return;
      var ok = item.ok(store.stats), on = flying === item.id, e = game.ed;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile' + (on ? ' on' : '') + (ok ? '' : ' locked');
      b.disabled = !ok && !item.real;
      if (ok) b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (item.every) b.classList.add('wide');
      if (!kept[item.id]) kept[item.id] = item.every ? tileLater(336, 132, function (g) { widePaint(g, item); }) : tileLater(88, 68, function (g) { if (kind !== 'body' || ART[item.art] || artAsked[item.art] === 2) partDraw(g, e, kind, item); });
      b.appendChild(kept[item.id]);
      var name = document.createElement('strong'); name.textContent = item.name;
      var how = document.createElement('span'); var fx = kind === 'ring' || kind === 'exit'; how.textContent = on ? (fx ? 'In use' : 'Flying now') : (ok ? (fx ? 'Tap to use it' : 'Tap to fly it') : (item.fact !== undefined ? factHow(item.fact) : item.every ? factsHave() + ' of ' + FACT_ORDER.length + ' space facts' : item.how));
      b.appendChild(name); b.appendChild(how);
      b.addEventListener('click', function () {
        if (!ok) { showReal(item.id); return; }       // not yours yet, but the real one can be looked at
        putOn(kind, item); saveStore();
        stagePop = performance.now();
        stageFx = !reduceMotion && (kind === 'ring' || kind === 'exit') ? { kind: kind, id: item.id, t0: stagePop } : null;
        paintHangar(); paintCountShip(); requestFrame(); stageKick();
      });
      root.appendChild(b);
    });
  }
  // The hangar is a station in orbit past the last system. The rocket docks there at the end of a tour.
  // The station, drawn around 0,0 and about 300 wide: a wheel, a hub with lit windows, solar wings,
  // and an arm with the player's own rocket on the end of it.
  // The painted station (art/station.webp). Until it has loaded, or if it is missing, the drawn one below is used.
  var stationArt = new Image(), stationOk = false, stationLost = false;
  stationArt.onload = function () { stationOk = true; bootDone('station'); if (homeOn) paintHome(); if (openSheet && openSheet.id === 'sheet-hangar') paintDock(); };
  // The drawn station is only a stand-in for a painting that cannot be loaded. While the painting is on its way nothing is drawn,
  // so a reload never shows the rough one first.
  stationArt.onerror = function () { stationLost = true; bootDone('station'); if (homeOn) paintHome(); };
  stationArt.src = 'art/station.webp';
  // The tin plate once more in the day's dark ink, for the main button on a page and for the tab that is picked.
  var plateImg = null, plateInk = '', plateUrl = '';
  function plateOn(ink) {
    if (ink) plateInk = ink;
    if (!plateImg) { plateImg = new Image(); plateImg.onload = function () { plateOn(); }; plateImg.src = 'art/plate.webp'; return; }
    if (!plateImg.naturalWidth || !plateInk) return;
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = plateImg.naturalWidth; c.height = plateImg.naturalHeight;
    g.drawImage(plateImg, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = plateInk; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.16; g.drawImage(plateImg, 0, 0);
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(plateImg, 0, 0);
    c.toBlob(function (b) {
      if (!b) return;
      var old = plateUrl; plateUrl = URL.createObjectURL(b);
      document.documentElement.style.setProperty('--plate-on', 'url(' + plateUrl + ')');
      if (old) setTimeout(function () { URL.revokeObjectURL(old); }, 2000);
    }, 'image/png');
  }
  var homeNoRocket = false, homeLineT0 = 0, homeLeave = null, homeShutT0 = 0;
  // Leaving the station, in milliseconds from the press: the tunnel has let go by LEAVE_A, the rocket has floated clear by LEAVE_B, gone by LEAVE_MS.
  var LEAVE_A = 380, LEAVE_B = 1250, LEAVE_MS = 2350;
  // Where the rocket waits, in the station's own units: upright beside the ring, nose up, so all of it can be seen. Nothing grips it:
  // like real spacecraft it is docked at a hatch. A short tunnel for the crew comes out of the side of the ring (the owner marked the
  // spot and made the picture: art/dock-tunnel.webp, cut by flyby-looks/stations/tunnel.py). x, y is the mouth of the tunnel, where the
  // side of the hull sits; ux, uy is where the nose points: along the station's own axis, which leans a little. Each body has its
  // place for the hatch in port, 0 at the tail to 1 at the nose.
  var DOCK = { x: 165.5, y: -16, ux: -0.0993, uy: -0.9951, k: 9.2 };
  var TUNNEL = new Image(); TUNNEL.onload = function () { TUNNEL.ok = true; bootDone('tunnel'); if (homeOn) paintHome(); }; TUNNEL.onerror = function () { TUNNEL.lost = true; bootDone('tunnel'); }; TUNNEL.src = 'art/dock-tunnel.webp';
  // How far the hull reaches from its middle line at a place along it, 0 at the tail to 1 at the nose: [up, down] in the body's own units.
  function hullEdge(e, Bd, f) {
    if (!ART[Bd.art]) return [2.6, 2.6];
    var spr = rocketSprite(e, byId(PAINTS, 'classic'), Bd), E = spr.edges || (spr.edges = {});
    if (E[f]) return E[f];
    var h = spr.height, px = spr.getContext('2d').getImageData(Math.round(f * (spr.width - 1)), 0, 1, h).data, k = Bd.draw[1] / spr.width, mid = Math.round(h / 2 - (Bd.dy || 0) / k), a = mid, b = mid;
    while (a > 0 && px[(a - 1) * 4 + 3] > 128) a--;
    while (b < h - 1 && px[(b + 1) * 4 + 3] > 128) b++;
    return E[f] = [(mid - a) * k, (b - mid) * k];
  }
  // The tunnel, behind the ring and the rocket. open: 0 is locked on to the hull, 1 has let go and pulled back into the ring.
  function drawTunnel(g, open) {
    if (!TUNNEL.ok) return;
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(TUNNEL, 105 - easeInOut(open) * 8, -39, 69.4, 40.2);
    g.restore();
  }
  function portOf(Bd) { return Bd.port || 0.66; }
  // Every body docks with its side, nose up. docked: what is different about a body while it is at the station (the Moon lander's legs).
  function dockWay() {
    var Bd = byId(BODIES, lookNow('body')); if (!ART[Bd.art]) Bd = BODIES[0];
    if (Bd.docked && ART[Bd.docked.art]) Bd = Object.assign({}, Bd, Bd.docked);
    var k = DOCK.k * (Bd.dockSize || 1), w = { Bd: Bd, k: k }, d;
    // the point on the middle line next to the tunnel is half a hull away from its mouth
    var f = portOf(Bd), up = (hullEdge(game.ed, Bd, f)[0] - (Bd.dy || 0)) * k, px = DOCK.x - DOCK.uy * up, py = DOCK.y + DOCK.ux * up, l = (f * Bd.draw[1] * VIEW.cos + Bd.hw * 0.3) * k + 2;
    w.ux = DOCK.ux; w.uy = DOCK.uy; d = (Bd.draw[0] + Bd.draw[1] * f) * k * VIEW.cos;
    w.x = px - w.ux * d; w.y = py - w.uy * d;
    w.line = { x: px - w.ux * l, y: py - w.uy * l };        // where the line from the label ends, at the tail
    return w;
  }
  // The docked rocket, and the same one leaving and arriving. W is its way of docking, size its size on the screen.
  function drawDocked(g, e, W, x, y, ux, uy, flame, now, size) { drawTurned(g, e, x, y, ux, uy, flame, now, size, W.Bd); }
  // bare leaves the rocket out; open is how far the tunnel has let go, 0 shut to 1 open.
  function drawStation(g, e, bare, open) {
    var i, halo = g.createRadialGradient(0, 0, 10, 0, 0, 190);
    halo.addColorStop(0, rgba(e.fg, 0.16)); halo.addColorStop(1, rgba(e.fg, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, 190, 0, Math.PI * 2); g.fill();
    if (stationOk) {
      drawTunnel(g, open || 0);
      g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.shadowColor = 'rgba(0,0,24,0.4)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
      g.drawImage(stationArt, -145.5, -97.6, 306, 214.6);
      g.restore();
      if (!bare) {                          // the rocket at the hatch, with a shadow under the hull
        var dk = dockWay();
        g.save(); g.shadowColor = 'rgba(0,0,24,0.45)'; g.shadowBlur = 5; g.shadowOffsetX = 1; g.shadowOffsetY = 3;
        drawDocked(g, e, dk, dk.x, dk.y, dk.ux, dk.uy, 0, 0, dk.k);
        g.restore();
      }
      return;
    }
    if (!stationLost) return;
    g.save(); g.rotate(-0.2); g.lineCap = 'round'; g.lineJoin = 'round';
    function ring(a0, a1, far) {
      g.strokeStyle = rgba(e.ink, 0.8); g.lineWidth = 17; g.beginPath(); g.ellipse(0, 0, 104, 39, 0, a0, a1); g.stroke();
      g.strokeStyle = e.fg; g.lineWidth = 12; g.beginPath(); g.ellipse(0, 0, 104, 39, 0, a0, a1); g.stroke();
      if (far) { g.strokeStyle = rgba(e.ink, 0.34); g.lineWidth = 12; g.beginPath(); g.ellipse(0, 0, 104, 39, 0, a0, a1); g.stroke(); return; }
      g.strokeStyle = e.a; g.lineWidth = 12; g.lineCap = 'butt'; g.setLineDash([12, 46]);
      g.beginPath(); g.ellipse(0, 0, 104, 39, 0, a0 + 0.16, a1); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 4, 104, 39, 0, a0 + 0.05, a1 - 0.05); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -3.6, 104, 39, 0, a0 + 0.05, a1 - 0.05); g.stroke();
      g.lineCap = 'round'; g.strokeStyle = rgba(e.ink, 0.8); g.lineWidth = 3; g.setLineDash([0.1, 11.5]);
      g.beginPath(); g.ellipse(0, 0.4, 104, 39, 0, a0 + 0.1, a1 - 0.1); g.stroke(); g.setLineDash([]);
    }
    ring(Math.PI, Math.PI * 2, true);
    g.strokeStyle = rgba(e.fg, 0.75); g.lineWidth = 3;
    [[-96, -15], [96, -15], [-60, 31], [60, 31]].forEach(function (p) { g.beginPath(); g.moveTo(0, 0); g.lineTo(p[0], p[1]); g.stroke(); });
    // solar wings on a truss under the wheel
    g.strokeStyle = rgba(e.ink, 0.9); g.lineWidth = 4; g.beginPath(); g.moveTo(-92, 70); g.lineTo(92, 70); g.stroke();
    [-1, 1].forEach(function (sd) {
      var x0 = sd < 0 ? -94 : 30, sun = g.createLinearGradient(x0, 56, x0 + 64, 84);
      sun.addColorStop(0, '#3D66E0'); sun.addColorStop(0.5, '#1B2F86'); sun.addColorStop(1, '#101B52');
      g.fillStyle = e.ink; g.fillRect(x0 - 2, 55, 68, 30);
      g.fillStyle = sun; g.fillRect(x0, 57, 64, 26);
      g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1;
      for (i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x0 + i * 64 / 6, 57); g.lineTo(x0 + i * 64 / 6, 83); g.stroke(); }
      g.beginPath(); g.moveTo(x0, 70); g.lineTo(x0 + 64, 70); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(x0, 57); g.lineTo(x0 + 26, 57); g.lineTo(x0 + 8, 83); g.lineTo(x0, 83); g.fill();
    });
    // the hub: a tin cylinder, lit from the left
    g.strokeStyle = e.ink; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -62); g.lineTo(0, -92); g.stroke();
    g.beginPath(); g.arc(0, -84, 7, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.fillStyle = e.a; g.shadowColor = e.a; g.shadowBlur = 10; g.beginPath(); g.arc(0, -94, 2.8, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.fillStyle = e.ink; g.beginPath(); g.roundRect(-21, -64, 42, 128, 9); g.fill();
    g.fillStyle = e.fg; g.beginPath(); g.roundRect(-18, -61, 36, 122, 7); g.fill();
    g.save(); g.beginPath(); g.roundRect(-18, -61, 36, 122, 7); g.clip();
    g.fillStyle = e.a; g.fillRect(-18, -61, 36, 15); g.fillRect(-18, 46, 36, 15);
    g.fillStyle = rgba(e.ink, 0.85); g.fillRect(-18, -44, 36, 1.6); g.fillRect(-18, 43, 36, 1.6); g.fillRect(-18, -1, 36, 1.2);
    var tin = g.createLinearGradient(-18, 0, 18, 0);
    tin.addColorStop(0, 'rgba(0,0,0,0.1)'); tin.addColorStop(0.22, 'rgba(255,255,255,0.5)'); tin.addColorStop(0.46, 'rgba(255,255,255,0)');
    tin.addColorStop(0.7, 'rgba(0,0,0,0.12)'); tin.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = tin; g.fillRect(-18, -61, 36, 122);
    g.restore();
    [-26, -12, 14, 28].forEach(function (y) {
      g.fillStyle = e.ink; g.beginPath(); g.arc(-3, y, 5.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = e.b; g.shadowColor = e.b; g.shadowBlur = 9; g.beginPath(); g.arc(-3, y, 3.6, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(-4.2, y - 1.2, 1.1, 0, Math.PI * 2); g.fill();
    });
    ring(0, Math.PI, false);
    // the arm, and the rocket nose-in on its clamp
    g.strokeStyle = e.ink; g.lineWidth = 9; g.beginPath(); g.moveTo(20, -52); g.lineTo(150, -52); g.stroke();
    g.strokeStyle = e.fg; g.lineWidth = 5; g.beginPath(); g.moveTo(20, -52); g.lineTo(150, -52); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(22, -50.4); g.lineTo(148, -50.4); g.stroke();
    g.strokeStyle = rgba(e.ink, 0.7); g.lineWidth = 1.4;
    for (i = 0; i < 6; i++) { g.beginPath(); g.moveTo(40 + i * 19, -54.5); g.lineTo(40 + i * 19, -49.5); g.stroke(); }
    g.fillStyle = e.ink; g.beginPath(); g.roundRect(146, -59, 9, 14, 2); g.fill();
    g.fillStyle = e.b; g.shadowColor = e.b; g.shadowBlur = 8; g.beginPath(); g.arc(150.5, -52, 2.2, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    drawProbe(g, e, 188, -52, -1, 0, 0, true, 0, null, 3);
    g.restore();
  }
  // The rocket at the top of its page: big, flying, and wearing whatever is picked below.
  var stageFx = null, stageRaf = 0, stagePop = 0, stageTab = 'body', stageCam = { z: 1, x: 0.57, b: 0, t: 0 };
  // Where the view sits for each tab: how close, where the rocket is across the picture, and how far back along the rocket it looks.
  var STAGE_VIEW = { body: [1, 0.57, 0], paint: [1, 0.57, 0], boost: [1.5, 0.5, 5], trail: [0.55, 0.76, 0], fx: [0.72, 0.57, 0] };
  function paintStage(now) {
    var c = $('hangar-dock'); if (!c) return;
    var d = Math.min(window.devicePixelRatio || 1, 3), w = c.clientWidth || 330, h = c.clientHeight || 190, g = c.getContext('2d'), e = game.ed, i;
    var tt = reduceMotion ? 0 : now / 1000;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = e.bg; g.fillRect(0, 0, w, h);
    var sh = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.5, h * 0.5, w * 0.8);
    sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(0,0,20,0.34)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    if (ART.clouds) { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.55; g.drawImage(ART.clouds, 0, -h * 0.7, w, h * 2.4); g.restore(); }
    // stars slide past, the near ones faster, so the rocket looks like it is going somewhere
    for (i = 0; i < 46; i++) {
      var sp = 5 + (i % 5) * 5, sx = (((i * 97.3 - tt * sp) % w) + w) % w, sy = (i * 53.7) % h, sr = i % 7 === 0 ? 1.4 : 0.8;
      g.fillStyle = rgba(e.fg, i % 3 ? 0.45 : 0.85); g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }
    var K = Math.min(w / 33, h / 15), pop = stagePop ? Math.max(0, 1 - (now - stagePop) / 280) : 0;
    // The view moves to the part being changed: close on the boosters, pulled back for the trail and the effects.
    var aim = STAGE_VIEW[stageTab] || STAGE_VIEW.body, dtc = Math.min(100, now - (stageCam.t || now)), mix = reduceMotion ? 1 : 1 - Math.exp(-dtc / 170);
    stageCam.t = now; stageCam.z += (aim[0] - stageCam.z) * mix; stageCam.x += (aim[1] - stageCam.x) * mix; stageCam.b += (aim[2] - stageCam.b) * mix;
    var ux = 0.966, uy = -0.259, zb = stageCam.z, rx = w * stageCam.x + ux * K * zb * stageCam.b, ry = h * 0.47 + uy * K * zb * stageCam.b + Math.sin(tt * 1.3) * 3;
    var px = rx, py = ry, z = zb, fu = -1, lv = 0;
    // Picking an effect pulls the view back, and the rocket itself shows it: it flies through a ring, or it leaves the level.
    if (stageFx) {
      fu = (now - stageFx.t0) / 2300;
      if (fu >= 1) { stageFx = null; fu = -1; }
      else {
        z = zb + (0.46 - zb) * (easeInOut(span(fu, 0, 0.16)) - easeInOut(span(fu, 0.86, 1)));
        if (stageFx.kind === 'exit') {
          lv = span(fu, 0.2, 0.66);
          if (lv >= 1) { var back = 1 - Math.pow(1 - span(fu, 0.7, 0.92), 3); px = rx - ux * (1 - back) * w; py = ry - uy * (1 - back) * w; }
        }
      }
    }
    var kk = K * z * (1 + 0.1 * Math.sin(pop * Math.PI)), leaving = lv > 0 && lv < 1;
    if (leaving) {
      if (!stageFx.rang) { stageFx.rang = true; sound('launch'); }
      var at = exitFx(g, e, { x: rx, y: ry, ux: ux, uy: uy }, lv * 0.5, stageFx.id); px = at.x; py = at.y;
    }
    // the trail it is flying with
    var id = lookNow('trail'), tx = px - ux * K * z * 7.4, ty = py - uy * K * z * 7.4, far = Math.max(w * 0.62, Math.min(tx, w) + 20);      // it comes in from outside the picture
    if (!leaving) {
      g.save(); g.lineCap = 'round'; g.strokeStyle = e.fg; g.lineWidth = 3.2;
      trailStyle(g, e, id); g.lineDashOffset = tt * 46;
      var way = function () { g.beginPath(); g.moveTo(tx - far, ty + h * 0.3); g.quadraticCurveTo(tx - K * z * 7, ty + h * 0.2 * z, tx, ty); g.stroke(); };
      if (id === 'line') tin(g, way, 9, lineTin()); else way();
      if (id === 'ribbon') { g.strokeStyle = e.fg; g.lineWidth = 1.8; g.stroke(); }
      g.setLineDash([]);
      if (id === 'comet') {
        var q0x = tx - far, q0y = ty + h * 0.3, q1x = tx - K * z * 7, q1y = ty + h * 0.2 * z, qs = [], qt;
        for (qt = 0.2; qt <= 1.001; qt += 0.04) qs.push([q0x * (1 - qt) * (1 - qt) + 2 * q1x * qt * (1 - qt) + tx * qt * qt, q0y * (1 - qt) * (1 - qt) + 2 * q1y * qt * (1 - qt) + ty * qt * qt]);
        cometTail(g, e, qs, 15);
      }
      g.restore();
    }
    if (stageFx && stageFx.kind === 'ring') {
      var s = (0.5 - span(fu, 0.16, 0.84)) * w * 1.5, qx = rx + ux * s, qy = ry + uy * s, R = K * z * 5.6;
      tinRing(g, qx, qy, R, 6, fu > 0.5);
      if (fu > 0.5) {
        if (!stageFx.rang) { stageFx.rang = true; sound('beacon', 3); }
        ringFx(g, e, qx, qy, R, R * 2.2, span(fu, 0.5, 0.84), stageFx.id);
      }
    }
    drawProbe(g, e, px, py, ux, uy, 6, true, now, null, kk);
  }
  function paintDock() { paintStage(performance.now()); }
  function stageLoop(now) {
    stageRaf = 0;
    if (!openSheet || openSheet.id !== 'sheet-hangar') return;
    paintStage(now);
    if (!reduceMotion || stageFx) stageRaf = requestAnimationFrame(stageLoop);
  }
  function stageKick() { if (!stageRaf) stageRaf = requestAnimationFrame(stageLoop); }
  function hangarTab(which) {
    var tabs = document.querySelectorAll('#hangar-tabs button'), panes = document.querySelectorAll('#sheet-hangar .hpane'), i;
    for (i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-pressed', tabs[i].getAttribute('data-tab') === which ? 'true' : 'false');
    for (i = 0; i < panes.length; i++) panes[i].hidden = panes[i].getAttribute('data-pane') !== which;
    $('hangar-panes').scrollTop = 0;
    fillPane(which);
    stageTab = which; stageKick(); hangarFrom();
    if (which === 'fx') { stageFx = { kind: 'ring', id: lookNow('ring'), t0: performance.now() }; stageKick(); }
  }
  (function () {
    var tabs = document.querySelectorAll('#hangar-tabs button');
    for (var i = 0; i < tabs.length; i++) tabs[i].addEventListener('click', function () { hangarTab(this.getAttribute('data-tab')); });
  }());
  // Under the tabs: where the part you are flying comes from, with a way to its story.
  function hangarFrom() {
    var box = $('hangar-from'), kinds = stageTab === 'fx' ? ['ring', 'exit'] : [stageTab || 'body'];
    box.textContent = '';
    kinds.forEach(function (kind) {
      var item = byId(LOOKS[kind], lookNow(kind)), line = document.createElement('span'), b = document.createElement('b');
      b.textContent = item.name; line.appendChild(b);
      if (item.ch) line.appendChild(document.createTextNode(': for finishing the chapter \u201C' + chapterById(item.ch).name + '\u201D.'));
      else if (item.fact !== undefined && !hasFact(item.fact)) line.appendChild(document.createTextNode(': its space fact is one you haven\u2019t found yet.'));
      else if (item.fact !== undefined && STORIES[item.fact]) {
        line.appendChild(document.createTextNode(': from the space fact \u201C' + STORIES[item.fact].t + '\u201D. '));
        var go = document.createElement('button'); go.type = 'button'; go.className = 'text'; go.textContent = 'Read it';
        go.addEventListener('click', function () { showStats(); showFact(item.fact); });
        line.appendChild(go);
      } else if (item.place !== undefined || item.every) line.appendChild(document.createTextNode(item.every ? (factsHave() === FACT_ORDER.length ? ': for finding all 36 space facts.' : ': a present.') : store.trip.got.length > item.place ? ': for reaching ' + placeWord(item.place) + '.' : ': yours from before.'));
      else if (item.none) line.appendChild(document.createTextNode(': the rocket on its own.'));
      else line.appendChild(document.createTextNode(item.end ? ': for finding Voyager 1.' : item.prize ? ': a weekly prize.' : (item.pack ? ': from the supporter set.' : ': the ' + KIND_WORD[kind] + ' you start with.')));
      if (item.real) {
        line.appendChild(document.createTextNode(' '));
        var see = document.createElement('button'); see.type = 'button'; see.className = 'text'; see.textContent = 'See the real one';
        see.addEventListener('click', function () { showReal(item.id); }); line.appendChild(see);
      }
      box.appendChild(line);
    });
  }
  // Only the page that is open is made; the others when somebody opens them.
  var paneOld = {};
  function fillPane(which) {
    if (!paneOld[which]) return;
    delete paneOld[which];
    if (which === 'body') fillTiles($('hangar-bodies'), BODIES, 'body');
    if (which === 'paint') { fillTiles($('hangar-paints'), SHOP, 'paint'); fillTiles($('hangar-prizes'), PRIZES, 'paint'); }
    if (which === 'boost') fillTiles($('hangar-boosts'), BOOSTS, 'boost');
    if (which === 'trail') fillTiles($('hangar-trails'), TRAILS, 'trail');
    if (which === 'fx') { fillTiles($('hangar-rings'), RINGS, 'ring'); fillTiles($('hangar-exits'), EXITS, 'exit'); }
    if (!tileRaf) tilePump(24);
  }
  function paintHangar() {
    paintDock(); hangarFrom();
    var flyingBody = byId(BODIES, lookNow('body'));
    $('hangar-now').textContent = flyingBody.name + (flyingBody.place === undefined && !flyingBody.every ? ' body' : '') + ' \u00B7 ' + byId(PAINTS, lookNow('paint')).name + ' paint' + (lookNow('boost') === 'none' ? '' : ' \u00B7 ' + byId(BOOSTS, lookNow('boost')).name);
    paneOld = { body: 1, paint: 1, boost: 1, trail: 1, fx: 1 };
    fillPane(stageTab || 'body');
    $('hangar-prizes').previousElementSibling.hidden = $('hangar-prizes').previousElementSibling.previousElementSibling.hidden = $('hangar-prizes').hidden = !BOARD;
    $('support').hidden = !game.support || backer();
    if (game.support) $('support-link').href = game.support;
  }
  function showHangar(back) {
    paintHangar();
    var have = earned();
    store.seen = [];
    for (var i = 0; i < have.length; i++) store.seen.push(have[i].id);
    saveStore();
    hangarBadge();
    showSheet('sheet-hangar', back === true);
    stageKick();
  }
  // The rocket beside the probe count wears whatever is flying.
  function paintCountShip() {
    var c = $('count-ship'), d = Math.min(window.devicePixelRatio || 1, 3);
    if (!game.ed) return;
    if (c.width !== 40 * d) { c.width = 40 * d; c.height = 40 * d; }
    var g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, 40, 40);
    var cb = byId(BODIES, lookNow('body')), cs = cb.real ? 36 / cb.draw[1] : 2, cm = cb.real ? (cb.draw[0] + cb.draw[1] / 2) * cs : 0;   // a real one is longer: made to fit, and put in the middle
    drawProbe(g, game.ed, 19 - 0.74 * cm, 21 + 0.67 * cm, 0.74, -0.67, cb.real ? 0 : 3.2, true, 0, null, cs);
  }

  // ---------- Mission charts ----------
  // The day drawn as a tour chart (orbit rings, a route out from home, a stop
  // for each system) and a drawn plate for each story. All of it is the
  // game's own drawing.
  function rd(v) { return Math.round(v * 10) / 10; }
  function routePoints() {
    var pts = [], i, u, r, th;
    for (i = 0; i <= 120; i++) {
      u = i / 120; r = 14 + 64 * u; th = (-50 - 300 * (1 - u)) * Math.PI / 180;
      pts.push([100 + r * Math.cos(th), 100 + r * Math.sin(th)]);
    }
    var a = pts[pts.length - 1];
    for (i = 1; i <= 60; i++) {
      u = i / 60;
      pts.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * (a[0] + 80) + u * u * 300, (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * (a[1] + 48) + u * u * 112]);
    }
    return pts;
  }
  // tally: probes at each system reached, or null for a plain route.
  function routeChart(n, tally, won, label) {
    var pts = routePoints(), len = [0], at = [], i, j;
    for (i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (i = 0; i < n; i++) { j = 1; while (len[j] < len[len.length - 1] * (0.1 + 0.78 * i / (n - 1))) j++; at.push(j); }
    function seg(from, to) {
      var s = 'M' + rd(pts[from][0]) + ' ' + rd(pts[from][1]);
      for (var k = from + 1; k <= to; k++) s += 'L' + rd(pts[k][0]) + ' ' + rd(pts[k][1]);
      return s;
    }
    var all = !tally || won, last = all ? pts.length - 1 : at[Math.max(0, tally.length - 1)];
    var s = '<svg viewBox="0 0 320 ' + (tally ? 190 : 150) + '" role="img" aria-label="' + label + '">';
    [26, 52, 80, 128, 176].forEach(function (r) { s += '<circle class="ring" cx="100" cy="100" r="' + r + '"/>'; });
    if (!all) s += '<path class="rest" d="' + seg(last, pts.length - 1) + '"/>';
    s += '<path class="done" pathLength="1" d="' + seg(0, last) + '"/>';
    s += '<path class="tip' + (all ? ' won' : '') + '" d="M304 113.4L292.1 114.1L295.1 105.5z"/>';
    s += '<circle class="home" cx="100" cy="100" r="4.5"/><circle class="ring2" cx="100" cy="100" r="8.5"/>';
    if (tally) s += '<text class="far" x="312" y="134" text-anchor="end">Voyager 1</text>';
    for (i = 0; i < n; i++) {
      var p = pts[at[i]], c = ' cx="' + rd(p[0]) + '" cy="' + rd(p[1]) + '"';
      if (!tally) s += '<circle class="stop"' + c + ' r="5"/>';
      else if (i < tally.length) {
        s += '<circle class="stop' + (!won && i === tally.length - 1 ? ' lost' : '') + '"' + c + ' r="10"/>';
        s += '<text class="num' + (!won && i === tally.length - 1 ? ' lost' : '') + '" x="' + rd(p[0]) + '" y="' + rd(p[1] + 4.2) + '" text-anchor="middle">' + tally[i] + '</text>';
      } else s += '<circle class="wait"' + c + ' r="5.5"/>';
    }
    return s + '</svg>';
  }
  var PLATES = ('probe route route moon hole hole star star star probe probe ringed comet giant moon probe star galaxy moon star star ringed ' +
    'star star probe hole hole star comet comet route galaxy giant route star comet').split(' ');
  // One plain line that ties a story to what the player has just done.
  var WHY = {
    A: 'You did this eight times today: fly close past a world and let its pull bend your path. Real spacecraft travel the same way.',
    B: 'The black holes on your chart pull far harder than they look. So do the real ones.',
    C: 'The pulsars that pushed your probe around are based on real stars.',
    D: 'Your probe is chasing Voyager 1 into very empty space. This gives a sense of the distances.',
    E: 'The solar wind and dust that knocked your probe about are real.',
    F: 'Everything on your chart moved because of gravity. This is the same pull, closer to home.'
  };
  var WHY_OF = 'DAAABBCCEDDAAAAFDDFFFFFFFBBCEEADAAFF';
  function storyPlate(kind) {
    var open = '<svg viewBox="0 0 320 150" aria-hidden="true">', s = '', i;
    if (kind === 'route') {
      s = '<circle class="ring" cx="176" cy="78" r="42"/><circle class="ring" cx="176" cy="78" r="62"/><path class="slow" d="M14 136C110 134 188 128 214 92"/>' +
        '<path class="done" pathLength="1" d="M214 92C240 56 262 34 300 19"/><path class="tip won" d="M306 16.6L296.7 25.2L293.3 16.8z"/>' +
        '<circle class="pg" cx="176" cy="78" r="24"/><path class="ps" style="stroke-width:5" d="M159 72h34M161 85h30"/><circle class="pf" cx="214" cy="92" r="4.5"/>' +
        '<text class="far" x="16" y="122">In, slower</text><text class="far" x="306" y="78" text-anchor="end">Out, faster</text>';
      return open + s + '</svg>';
    }
    if (kind === 'ringed') {
      s = '<g transform="rotate(-22 160 75)"><path class="rb" d="M86 75A74 17 0 0 1 234 75"/><circle class="pg" cx="160" cy="75" r="36"/>' +
        '<path class="ps" d="M127 62h66M125 76h70M130 90h60"/><path class="rb" d="M86 75A74 17 0 0 0 234 75"/></g>' +
        '<circle class="pf" cx="52" cy="96" r="3"/><circle class="pf" cx="34" cy="124" r="2.2"/><circle class="pf" cx="262" cy="34" r="2.2"/>';
    } else if (kind === 'giant') {
      s = '<clipPath id="plate-clip"><circle cx="204" cy="74" r="52"/></clipPath><circle class="pg" cx="204" cy="74" r="52"/>' +
        '<g clip-path="url(#plate-clip)"><path class="ps" d="M146 46h116M146 66h116M146 100h116"/><ellipse class="pa" cx="224" cy="86" rx="14" ry="7.5"/></g>' +
        '<circle class="pa" cx="60" cy="42" r="6"/><circle class="pf" cx="116" cy="96" r="10"/><circle class="pm" cx="78" cy="118" r="15"/><circle class="pf" cx="30" cy="88" r="4"/>';
    } else if (kind === 'probe') {
      s = '<path class="pl" stroke-width="2.6" d="M128 82L220 118M108 62L56 28"/><rect class="pm" x="212" y="110" width="24" height="11" rx="3" transform="rotate(21 224 115)"/>' +
        '<rect class="pm" x="102" y="78" width="36" height="20" rx="4"/><circle class="pf" cx="120" cy="70" r="26"/><circle class="pl" cx="120" cy="70" r="16" stroke-width="1.4" style="stroke:var(--ink);opacity:.25"/>' +
        '<circle class="pg" cx="120" cy="70" r="4"/><path class="pd" d="M162.9 34A56 56 0 0 1 175.1 79.7M181.3 18.6A80 80 0 0 1 198.8 83.9M199.7 3.2A104 104 0 0 1 222.4 88.1"/>' +
        '<circle class="home" cx="286" cy="50" r="4.5"/><circle class="ring2" cx="286" cy="50" r="8.5"/>';
    } else if (kind === 'star') {
      s = '<circle class="ring" cx="84" cy="75" r="110"/><circle class="ring" cx="84" cy="75" r="170"/><path class="pd" d="M132 75H240"/><circle class="pg" cx="84" cy="75" r="30"/>';
      for (i = 0; i < 12; i++) { var c = Math.cos(i * Math.PI / 6), n = Math.sin(i * Math.PI / 6); s += '<path class="ray" d="M' + rd(84 + c * 37) + ' ' + rd(75 + n * 37) + 'L' + rd(84 + c * (i % 2 ? 43 : 47)) + ' ' + rd(75 + n * (i % 2 ? 43 : 47)) + '"/>'; }
      s += '<circle class="pf" cx="254" cy="75" r="7"/>';
    } else if (kind === 'hole') {
      s = '<ellipse class="ring" cx="160" cy="78" rx="138" ry="44"/><ellipse class="ring" cx="160" cy="78" rx="100" ry="30"/><ellipse class="ring" cx="160" cy="78" rx="64" ry="17"/>' +
        '<circle class="hg" cx="160" cy="75" r="30"/><circle class="pi" cx="160" cy="75" r="23"/><path class="hf" d="M135 88a30 30 0 0 0 50 0"/>';
    } else if (kind === 'moon') {
      s = '<path class="pd" d="M144 72Q200 38 242 46"/><circle class="pf" cx="104" cy="80" r="40"/><circle class="pc" cx="90" cy="66" r="9"/><circle class="pc" cx="120" cy="96" r="12"/>' +
        '<circle class="pc" cx="114" cy="58" r="4"/><circle class="pc" cx="82" cy="98" r="5"/><circle class="pg" cx="258" cy="48" r="15"/><path class="ps" style="stroke-width:4" d="M249 43h18M251 54h13"/>';
    } else if (kind === 'comet') {
      s = '<circle class="pg" cx="14" cy="146" r="30"/><path class="ct" d="M120 92Q200 40 308 12L300 46Q200 62 120 92z"/><path class="pg" style="opacity:.85" d="M120 92Q214 84 300 104L288 122Q200 98 120 92z"/><circle class="pf" cx="120" cy="92" r="9"/>';
    } else {
      s = '<g transform="rotate(-18 160 75)"><ellipse class="ga" cx="160" cy="75" rx="116" ry="42" stroke-dasharray="150 60"/><ellipse class="ga" cx="160" cy="75" rx="76" ry="26" stroke-dasharray="90 44" stroke-dashoffset="50"/>' +
        '<ellipse class="pg" cx="160" cy="75" rx="24" ry="12"/></g><circle class="pf" cx="40" cy="30" r="1.6"/><circle class="pf" cx="282" cy="118" r="1.6"/><circle class="pf" cx="268" cy="26" r="1.2"/><circle class="pf" cx="58" cy="124" r="1.2"/>';
    }
    return open + s + '</svg>';
  }
  game.plate = storyPlate;

  function drawFx(g, e, now) {
    for (var i = game.fx.length - 1; i >= 0; i--) {
      var f = game.fx[i], t = (now - f.t0) / f.dur;
      if (t >= 1) { game.fx.splice(i, 1); continue; }
      if (t < 0) continue;
      var k = 1 - Math.pow(1 - t, 3);
      if (f.type === 'depart') {
        if (t < 0) continue;
        var at = exitFx(g, e, f, t, lookNow('exit'));
        drawProbe(g, e, at.x, at.y, f.ux, f.uy, 9 + 16 * Math.min(1, t * 3), false, now);
      } else if (f.type === 'ring') {
        ringFx(g, e, f.x, f.y, game.level.beaconR, f.reach, t, lookNow('ring'));
      } else if (f.type === 'puff') {
        g.strokeStyle = rgba(e.fg, (1 - t) * 0.9);
        g.lineWidth = 2.4 * (1 - t) + 0.5;
        g.beginPath(); g.arc(f.x, f.y, f.from + k * 24, 0, Math.PI * 2); g.stroke();
      } else if (f.type === 'smoke') {
        g.fillStyle = rgba(e.fg, 0.42 * (1 - t));
        g.beginPath(); g.arc(f.x, f.y, 1.6 + k * 4.2, 0, Math.PI * 2); g.fill();
      } else if (f.type === 'boost') {
        // Shed just after lift-off: they carry on a little, tumble and fade.
        var shed = byId(BOOSTS, lookNow('boost'));
        for (var sn = shed.four ? 4 : 2; sn > 0; sn--) {
          var side = sn % 2 ? 1 : -1, along = 12 + 18 * k, out = (3 + shed.wid * (sn > 2 ? 2.7 : 1)) * PROBE_K + (sn > 2 ? 24 : 16) * k;
          g.save();
          g.translate(f.x + f.ux * along - f.uy * out * side, f.y + f.uy * along + f.ux * out * side);
          g.rotate(Math.atan2(f.uy, f.ux) + side * t * 2.6);
          g.globalAlpha = 1 - t * t;
          g.scale(PROBE_K, PROBE_K);
          var shedCol = shed.col || byId(PAINTS, lookNow('paint')).fin; g.fillStyle = e[shedCol] || shedCol;
          boosterShape(g, 0, 0, shed);
          g.restore();
        }
      } else if (f.type === 'burst') {
        g.strokeStyle = rgba(e.fg, 1 - t);
        g.lineWidth = 2;
        g.beginPath();
        for (var s = 0; s < 9; s++) {
          var an = s * 0.698 + f.spin;
          var c0 = Math.cos(an), s0 = Math.sin(an);
          g.moveTo(f.x + c0 * (4 + k * 10), f.y + s0 * (4 + k * 10));
          g.lineTo(f.x + c0 * (7 + k * 20), f.y + s0 * (7 + k * 20));
        }
        g.stroke();
      }
    }
  }

  function render(now) {
    rafId = 0;
    var fl = game.flight;
    if (fl) advanceFlight(fl, now);
    // While the engine burns, the probe leaves puffs of smoke behind it.
    if (fl && game.flight && fl.step < 84 && !reduceMotion && now - (fl.puffAt || 0) > 42) {
      fl.puffAt = now;
      game.fx.push({ type: 'smoke', x: fl.sim.path[fl.step * 2], y: fl.sim.path[fl.step * 2 + 1], t0: now, dur: 620 });
    }

    var d = view.dpr, sx = 0, sy = 0;
    if (game.shake) {
      var st = (now - game.shake.t0) / 340;
      if (st >= 1) game.shake = null;
      else { sx = Math.sin(st * 38) * (1 - st) * 5 * d; sy = Math.cos(st * 31) * (1 - st) * 3 * d; }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var iris = game.iris, ik = 1, icx = 0, icy = 0, ir = 0;
    if (iris) {
      if (!iris.t0) iris.t0 = now;
      var it = (now - iris.t0) / iris.dur;
      if (it >= 1) { game.iris = iris = null; }
      else {
        ik = 1 - Math.pow(1 - it, 4);
        if (iris.fresh) { ctx.fillStyle = game.ed.bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        else ctx.drawImage(prevChart, 0, 0, canvas.width, canvas.height);
        var ic = seenAt(view, game.level.pad.x, game.level.pad.y); icx = ic[0] * d; icy = ic[1] * d;
        var rx = Math.max(icx, canvas.width - icx), ry = Math.max(icy, canvas.height - icy);
        ir = Math.sqrt(rx * rx + ry * ry) * ik;
        ctx.save();
        ctx.beginPath(); ctx.arc(icx, icy, ir, 0, Math.PI * 2); ctx.clip();
      }
    }
    ctx.drawImage(backdrop, sx, sy);
    inWorld(ctx, view, d, sx, sy);
    drawBodies(ctx, game.level, game.ed, reduceMotion ? 0 : now, d * view.s);
    // Everything the player marks on the sky is drawn like wax pencil on a photograph:
    // it goes to its own layer, which is then broken up by a waxy grain. The rocket is
    // a solid object, so it is held back and drawn on top afterwards.
    if (waxC.width !== canvas.width || waxC.height !== canvas.height) { waxC.width = canvas.width; waxC.height = canvas.height; }
    var wg = waxC.getContext('2d');
    wg.setTransform(1, 0, 0, 1, 0, 0);
    wg.clearRect(0, 0, waxC.width, waxC.height);
    inWorld(wg, view, d, sx, sy);
    heldProbes = []; heldTin = []; waxG = wg;
    drawPlay(wg, game.ed, { aim: game.state === 'aim', flight: game.flight, sling: drag && drag.sling ? drag : null, now: reduceMotion ? 0 : now, k: Math.min(1.5, 1 / Math.min(1, view.s)) });
    var held = heldProbes, strips = heldTin; heldProbes = heldTin = null; waxG = null;
    wg.setTransform(1, 0, 0, 1, 0, 0);
    wg.globalCompositeOperation = 'destination-in';
    wg.fillStyle = waxGrain(wg);
    wg.fillRect(0, 0, waxC.width, waxC.height);
    wg.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(waxC, 0, 0); ctx.restore();
    for (var ts = 0; ts < strips.length; ts++) { ctx.save(); strips[ts](ctx); ctx.restore(); }
    for (var hp = 0; hp < held.length; hp++) drawProbe.apply(null, [ctx].concat(held[hp]));
    if (coach && coach.step === 'aim' && game.state === 'aim' && !drag && !openSheet) drawCoach(ctx, game.ed, reduceMotion ? 0 : now);
    drawFx(ctx, game.ed, now);
    if (iris) {
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = rgba(game.ed.fg, 0.9 * (1 - ik));
      ctx.lineWidth = 2 * d;
      ctx.beginPath(); ctx.arc(icx, icy, ir, 0, Math.PI * 2); ctx.stroke();
    }

    var sweeping = (game.winAt && now - game.winAt < 950) || (game.revealAt && now - game.revealAt < 1700);
    if (game.flight || game.fx.length || game.iris || game.shake || sweeping || idling()) requestFrame();
  }
  // While the player is aiming, the chart keeps gently moving.
  function idling() {
    return !reduceMotion && !document.hidden && !openSheet && game.state === 'aim';
  }
  function requestFrame() {
    if (!rafId) rafId = requestAnimationFrame(render);
  }

  // ---------- Flying ----------

  function updatePreview() {
    game.preview = game.state === 'aim' ? C.simulate(game.level, game.aim.vx, game.aim.vy, true) : null;
  }

  function launch() {
    if (game.state !== 'aim') return;
    audioInit();
    var v = C.clampSpeed(game.aim.vx, game.aim.vy);
    game.aim = v;
    var sim = C.simulate(game.level, v.vx, v.vy, true);
    game.flight = { sim: sim, vx: v.vx, vy: v.vy, step: 0, clock: 0, last: 0, rate: hold > 0 ? 3.5 : 1, seen: 0, rung: 0, warped: 0 };
    game.state = 'fly';
    document.body.setAttribute('data-state', 'fly');
    game.preview = null;
    elLaunch.disabled = true;
    elLaunch.textContent = 'In flight';
    setMsg('Hold to speed up.');
    syncPower();
    game.pop = {};
    if (!reduceMotion) {
      game.fx.push({ type: 'puff', x: game.level.pad.x, y: game.level.pad.y, from: 9, t0: performance.now(), dur: 520 });
      // The two boosters fall away behind it, if it has any.
      var bs = speedOf(v);
      if (!byId(BOOSTS, lookNow('boost')).none) game.fx.push({ type: 'boost', x: game.level.pad.x, y: game.level.pad.y, ux: v.vx / bs, uy: v.vy / bs, t0: performance.now() + 150, dur: 1100 });
    }
    sound('launch');
    buzz(12);
    coachEnd();
    if (!usedSoFar() && !game.rec.shots.length) store.stats.played++;
    game.rec.shots.push([v.vx, v.vy]);
    // Every launch of the run, system by system: what the board flies again to check a score.
    if (game.rec.log) (game.rec.log[game.stage - 1] = game.rec.log[game.stage - 1] || []).push([v.vx, v.vy]);
    saveStore();
    updateHeader();
    requestFrame();
  }

  function advanceFlight(fl, now) {
    if (!fl.last) fl.last = now;
    var dt = Math.min(now - fl.last, 100);
    fl.last = now;
    fl.clock += dt * fl.rate / 1000;
    var step = Math.min(Math.floor(fl.clock / DT), fl.sim.endStep);
    if (step === fl.step && step < fl.sim.endStep) return;
    fl.step = step;
    var got = 0, i;
    for (i = 0; i < game.nq; i++) if (fl.sim.hits[i] >= 0 && fl.sim.hits[i] <= step) got++;
    if (got > fl.seen) {
      for (i = 0; i < game.nq; i++) {
        var h = fl.sim.hits[i];
        if (h >= 0 && h <= step && !(fl.rung & (1 << i))) {
          fl.rung |= 1 << i;
          var q = game.level.beacons[i];
          game.pop[i] = now;
          if (!reduceMotion) game.fx.push({ type: 'ring', x: q.x, y: q.y, t0: now, dur: 620, reach: 20 });
        }
      }
      fl.seen = got;
      sound('beacon', game.nq > 3 ? got : got + 3 - game.nq);
      buzz(18);
    }
    // Through a warp gate: a puff where it went in and where it came out.
    while (fl.warped < fl.sim.warps.length && fl.sim.warps[fl.warped] <= step) {
      var w = fl.sim.warps[fl.warped++], pth = fl.sim.path;
      if (!reduceMotion) {
        game.fx.push({ type: 'puff', x: pth[(w - 1) * 2], y: pth[(w - 1) * 2 + 1], from: C.GATE_R, t0: now, dur: 480 });
        game.fx.push({ type: 'puff', x: pth[w * 2], y: pth[w * 2 + 1], from: C.GATE_R, t0: now, dur: 480 });
      }
      sound('warp'); buzz(14);
    }
    if (step >= fl.sim.endStep) endFlight(fl, now);
  }

  // The app was closed while the last flight was still in the air. Its try is saved at the launch but its end was not,
  // so a winning flight was lost and the level had to be flown again. Now it lands when the game opens.
  function landLeft() {
    var n = game.shots.length, s = n ? game.shots[n - 1] : null;
    if (!s || game.rec.done || !(s.end === 'win' || probesLeft() <= 0)) return;
    game.shots.pop(); game.solved = false;
    endFlight({ sim: C.simulate(game.level, s.vx, s.vy, true), vx: s.vx, vy: s.vy }, performance.now());
  }
  function endFlight(fl, now) {
    calm();
    var sim = fl.sim;
    game.shots.push(shotFrom(fl.vx, fl.vy, sim));
    game.flight = null;
    var px = sim.path[sim.endStep * 2], py = sim.path[sim.endStep * 2 + 1];

    if (sim.end === 'win') {
      game.solved = true;
      game.winAt = reduceMotion ? 0 : now;
      if (!reduceMotion) {
        // Where it was heading when it took the last ring: it keeps going, faster, out of the system.
        var e0 = Math.max(0, sim.endStep - 3), ex = px - sim.path[e0 * 2], ey = py - sim.path[e0 * 2 + 1], el = Math.sqrt(ex * ex + ey * ey) || 1;
        game.fx.push({ type: 'depart', x: px, y: py, ux: ex / el, uy: ey / el, t0: now, dur: 1500 });
        for (var i = 0; i < game.nq; i++) {
          var q = game.level.beacons[i];
          game.fx.push({ type: 'ring', x: q.x, y: q.y, t0: now + i * 110, dur: 900, reach: 46 });
        }
      }
      var runWon = false, spent = false, rec = game.rec;
      rec.used.push(rec.shots.length);
      var firstTrip = !store.trip.lap, hops = tripCount();
      if (hops.length) {
        if (firstTrip) rec.prize = hops[hops.length - 1];                    // something waited there, so today brings no fact
        rec.hops = (rec.hops || []).concat(hops);
        new Image().src = 'art/at-' + PLACE_PIC[hops[hops.length - 1]][0] + '.webp';       // for the page that Next level opens
      }
      if (game.stage >= STAGES) { rec.done = 'won'; runWon = true; recordRun(); flownAsk(); }
      else {
        rec.stage = game.stage; rec.shots = [];
        if (hops.length) rec.arrive = hops[hops.length - 1];                // told by showArrive, before the next level
        // Cleared with the very last probe: nothing is left for the next system.
        if (usedSoFar() >= PROBES) {
          rec.done = 'lost'; spent = true; game.failed = true; flownAsk();
          if (!rec.counted) { rec.counted = true; store.stats.streak = 0; }
        }
      }
      saveStore();
      sound(runWon ? 'fanfare' : 'win'); buzz([20, 60, 20, 60, 40]);
      settle();
      if (spent) {
        setMsg('You made it, but that was your last try today.');
        setTimeout(function () { if (game.failed && !openSheet && !homeOn) endDay(true); }, reduceMotion ? 600 : 3000);
      }
      if (runWon) setTimeout(function () { if (game.rec.done === 'won' && !openSheet && !homeOn) endDay(true); }, reduceMotion ? 300 : 2300);
    } else {
      var what = sim.end === 'lost' ? 'Drifted off' : (sim.end === 'fuel' ? 'Out of fuel'
        : (game.level.bodies[sim.crashBody].hole ? 'Into the black hole' : (sim.ring ? 'Crashed in the giant\u2019s rings' : 'Crashed')));
      if (game.shots.length === HINT_AFTER) syncPower();
      if (sim.end === 'crash') {
        if (!reduceMotion) {
          game.fx.push({ type: 'burst', x: px, y: py, t0: now, dur: 520, spin: (px + py) % 1 });
          game.shake = { t0: now };
        }
        sound('crash'); buzz(40);
      } else {
        sound('lost');
      }
      var left = probesLeft();
      if (left <= 0) {
        game.rec.done = 'lost'; flownAsk();
        showLoss(now);
        settle();
        setMsg(what + '. No tries left today. The dotted line shows one way to do it.');
        setTimeout(function () { if (game.failed && !openSheet && !homeOn) endDay(true); }, reduceMotion ? 600 : 3000);
      } else {
        settle();
        var tail = left === 1 ? ' Last try today.' : (left <= 8 ? ' ' + left + ' tries left today.' : '');
        if (game.shots.length === HINT_AFTER) setMsg('The mark on the slider shows the right power.' + tail);
        // The first crash on the first day: say what to do about it, since "missed the ring" is no help yet.
        else if (sim.end === 'crash' && what === 'Crashed' && game.stage === 1 && firstDay()) setMsg('Crashed. Aim past the planet and let it bend your path.');
        else setMsg(what + '. ' + beaconTally(sim.got) + tail);
      }
    }
    requestFrame();
  }

  // Out of probes: the run is over. Show a flight that would have worked.
  function showLoss(now) {
    var sol = game.level.solution;
    game.failed = true;
    game.reveal = C.simulate(game.level, sol.vx, sol.vy, true);
    game.revealAt = now && !reduceMotion ? now + 450 : 0;
    if (!game.rec.counted) {
      game.rec.counted = true;
      store.stats.streak = 0;
      saveStore();
    }
  }

  function recordRun() {
    var st = store.stats, n = usedSoFar();
    if (game.rec.counted) return;
    game.rec.counted = true;
    st.cleared++;
    st.streak = st.last === yesterdayKey(game.date) ? st.streak + 1 : 1;
    if (st.streak > st.best) st.best = st.streak;
    if (!st.bestRun || n < st.bestRun) st.bestRun = n;
    st.last = game.key;
    var dayFact = game.rec.prize === undefined ? todaysFact() : -1;
    if (dayFact >= 0) findFact(dayFact);
  }

  // ---------- Input ----------

  var drag = null, hold = 0;
  // The slingshot, in chart units: how near the probe a touch has to land,
  // the ring inside which letting go cancels, and a full pull.
  var SLING_GRAB = 30, SLING_MIN = 18, SLING_MAX = 96;

  function setAim(vx, vy) {
    game.aim = C.clampSpeed(vx, vy);
    if (!(drag && drag.sling)) coachSee();
    syncPower();
    updatePreview();
    requestFrame();
  }

  // The power bar: where the knob sits, and the red mark once it is earned.
  function powerShare(speed) { return (speed - C.VMIN) / (C.VMAX - C.VMIN); }
  function syncPower() {
    var p = powerShare(speedOf(game.aim));
    elTrack.style.setProperty('--p', p.toFixed(4));
    elTrack.setAttribute('aria-valuenow', Math.round(p * 100));
    var aiming = game.state === 'aim';
    elPower.classList.toggle('off', !aiming);
    elTrack.tabIndex = aiming ? 0 : -1;
    var hint = aiming && hinted();
    elMark.hidden = !hint;
    if (hint) elTrack.style.setProperty('--m', powerShare(speedOf(game.level.solution)).toFixed(4));
  }
  function setPower(p) {
    if (game.state !== 'aim') return;
    // The red mark is easy to land on.
    if (hinted()) { var m = powerShare(speedOf(game.level.solution)); if (Math.abs(p - m) < 0.02) p = m; }
    p = p < 0 ? 0 : (p > 1 ? 1 : p);
    var sp = C.VMIN + p * (C.VMAX - C.VMIN), cur = speedOf(game.aim);
    setAim(game.aim.vx / cur * sp, game.aim.vy / cur * sp);
  }
  var powerDrag = -1;
  function powerFromEvent(ev) {
    var r = elTrack.getBoundingClientRect();
    setPower(r.height > r.width ? (r.bottom - ev.clientY - 11) / (r.height - 22) : (ev.clientX - r.left - 11) / (r.width - 22));
  }
  elTrack.addEventListener('pointerdown', function (ev) {
    if (game.state !== 'aim') return;
    audioInit();
    powerDrag = ev.pointerId;
    elTrack.setPointerCapture(ev.pointerId);
    powerFromEvent(ev);
  });
  elTrack.addEventListener('pointermove', function (ev) { if (ev.pointerId === powerDrag) powerFromEvent(ev); });
  elTrack.addEventListener('pointerup', function (ev) { if (ev.pointerId === powerDrag) powerDrag = -1; });
  elTrack.addEventListener('pointercancel', function (ev) { if (ev.pointerId === powerDrag) powerDrag = -1; });
  elTrack.addEventListener('keydown', function (ev) {
    var d = ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : (ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : 0);
    if (!d || game.state !== 'aim') return;
    var sp = speedOf(game.aim) + d * (ev.shiftKey ? 4 : 0.5);
    setAim(game.aim.vx / speedOf(game.aim) * sp, game.aim.vy / speedOf(game.aim) * sp);
    ev.preventDefault(); ev.stopPropagation();
  });

  // The probe follows the finger; the flight goes the opposite way, harder the further it is pulled.
  function slingPull(ev) {
    var box = canvas.getBoundingClientRect(), pad = game.level.pad;
    var dx = (ev.clientX - box.left - view.ox) / view.s - pad.x, dy = (ev.clientY - box.top - view.oy) / view.s - pad.y;
    var len = Math.sqrt(dx * dx + dy * dy), shown = Math.min(len, SLING_MAX), was = drag.armed;
    drag.px = pad.x + (len > 0.01 ? dx / len * shown : 0);
    drag.py = pad.y + (len > 0.01 ? dy / len * shown : 0);
    drag.len = shown;
    drag.armed = len >= SLING_MIN;
    if (drag.armed) {
      var sp = C.VMIN + (shown - SLING_MIN) / (SLING_MAX - SLING_MIN) * (C.VMAX - C.VMIN);
      setAim(-dx / len * sp, -dy / len * sp);
    } else setAim(drag.keep.vx, drag.keep.vy);
    if (drag.armed !== was) {
      setMsg(drag.armed ? 'Let go to launch.' : 'Let go here to cancel.');
      if (drag.armed) buzz(6);
    }
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (openSheet) return;
    audioInit();
    if (game.state === 'fly') {
      hold++;
      if (game.flight) game.flight.rate = 3.5;
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
    if (game.state !== 'aim' || drag) return;
    canvas.setPointerCapture(ev.pointerId);
    var box = canvas.getBoundingClientRect(), pd = game.level.pad;
    var gx = (ev.clientX - box.left - view.ox) / view.s - pd.x, gy = (ev.clientY - box.top - view.oy) / view.s - pd.y;
    drag = {
      id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp,
      tx: game.aim.vx * AIM_K, ty: game.aim.vy * AIM_K
    };
    document.body.setAttribute('data-steer', '');
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (!drag || ev.pointerId !== drag.id || game.state !== 'aim') return;
    if (drag.sling) { slingPull(ev); return; }
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    var dt = Math.max(ev.timeStamp - drag.t, 1);
    // Slow drags are fine adjustments, quick ones are sweeps.
    var speed = Math.sqrt(dx * dx + dy * dy) / dt;
    var gain = 0.3 + Math.min(1.25, speed * 1.1);
    drag.tx += (view.side ? dy : dx) / view.s * gain;
    drag.ty += (view.side ? -dx : dy) / view.s * gain;
    drag.x = ev.clientX; drag.y = ev.clientY; drag.t = ev.timeStamp;
    // The chart only turns the arrow; its length belongs to the power bar.
    var len = Math.sqrt(drag.tx * drag.tx + drag.ty * drag.ty);
    if (len < 2) return;
    var ring = speedOf(game.aim) * AIM_K / len;
    drag.tx *= ring; drag.ty *= ring;
    setAim(drag.tx / AIM_K, drag.ty / AIM_K);
  });

  function endPointer(ev) {
    if (drag && ev.pointerId === drag.id) {
      var was = drag;
      drag = null;
      document.body.removeAttribute('data-steer');
      if (was.sling && game.state === 'aim') {
        if (was.armed && ev.type === 'pointerup') {
          launch();
        } else { setAim(was.keep.vx, was.keep.vy); settle(); }
      }
      return;
    }
    if (hold > 0) {
      hold--;
      if (!hold && game.flight) game.flight.rate = 1;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // A double tap must never do two things: the second tap used to land on the next page, or to launch the level that had just opened.
  // Right after a page or a level has changed, taps are left out for a moment; so is a quick second tap that meets something else than the first.
  var calmTill = 0, tapAt = 0, tapOn = null, tapX = 0, tapY = 0;
  function calm() { calmTill = performance.now() + 450; }
  document.addEventListener('click', function (ev) {
    if (!ev.isTrusted) return;
    var t = performance.now(), twice = t - tapAt < 400 && ev.target !== tapOn && Math.abs(ev.clientX - tapX) < 24 && Math.abs(ev.clientY - tapY) < 24;
    if (t < calmTill || twice) { ev.preventDefault(); ev.stopPropagation(); return; }
    tapAt = t; tapOn = ev.target; tapX = ev.clientX; tapY = ev.clientY;
  }, true);

  // The phone's Back closes what is open, then leads home, and only leaves the game from there. For that the address gets one extra
  // step in the browser's history while something is open, and gives it back when the home screen is free again.
  var backOn = false, backBusy = false;
  try { backOn = !!(history.state && history.state.flyby); } catch (e) { backOn = false; }
  function backDeep() { return !!(openSheet || flown || film || !homeOn); }
  function backSync() {
    if (STAND || backBusy) return;
    var d = backDeep();
    try {
      if (d && !backOn) { history.pushState({ flyby: 1 }, ''); backOn = true; }
      else if (!d && backOn) { backOn = false; backBusy = true; history.back(); setTimeout(function () { backBusy = false; }, 1000); }
    } catch (e) { /* no history here: Back simply leaves */ }
  }
  window.addEventListener('popstate', function (ev) {
    backOn = !!(ev.state && ev.state.flyby);
    if (backBusy) { backBusy = false; backSync(); return; }
    if (!backOn && backDeep()) backOne();
    setTimeout(backSync, 0);
  });
  function backOne() {
    var sub = null;
    if (film) { endOpening(); return; }
    if (flown) { flownNext(); return; }
    if (openSheet) {
      if (openSheet.id === 'sheet-stats') ['card-back', 'fact-back', 'place-back', 'con-back'].forEach(function (id) { var b = $(id); if (b && b.getClientRects().length) sub = b; });
      if (sub) sub.click(); else closeSheet();
      return;
    }
    if (!homeOn) showHome();
  }

  // The one big key: launch, move on, or see how the day went.
  elLaunch.addEventListener('click', function () {
    if (game.state === 'aim') launch();
    else if (game.state === 'cleared') { if (!arriveDue()) nextSystem(); }
    else if (game.state === 'over') endDay(true);
  });

  document.addEventListener('keydown', function (ev) {
    if (flown) { if (ev.key === 'Escape') flownNext(); return; }
    if (ev.key === 'Escape' && openSheet) { closeSheet(); return; }
    if (openSheet || homeOn || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var big = ev.shiftKey ? 8 : 1;
    var vx = game.aim.vx, vy = game.aim.vy;
    var sp = Math.sqrt(vx * vx + vy * vy);
    // Two arrows turn the nose, the other two set the burn. On a wide screen the rocket points right, so up and down turn it there.
    var dir = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[ev.key], turn = view.side ? { u: -1, d: 1 }[dir] : { l: -1, r: 1 }[dir], push = view.side ? { l: -1, r: 1 }[dir] : { d: -1, u: 1 }[dir];
    if (turn) {
      if (game.state !== 'aim') return;
      var an = turn * 0.25 * big * Math.PI / 180;
      setAim(vx * Math.cos(an) - vy * Math.sin(an), vx * Math.sin(an) + vy * Math.cos(an));
      ev.preventDefault();
    } else if (push) {
      if (game.state !== 'aim') return;
      var ns = sp + push * 0.5 * big;
      setAim(vx / sp * ns, vy / sp * ns);
      ev.preventDefault();
    } else if ((ev.key === ' ' || ev.key === 'Enter') && document.activeElement === document.body) {
      elLaunch.click();
      ev.preventDefault();
    }
  });

  // ---------- Sheets ----------

  var openSheet = null, lastFocus = null;
  var scrim = $('scrim');

  // `back` is true for a page opened from the result: closing it shows the result again.
  var returnTo = false;
  function showSheet(id, back) {
    calm();
    var res = $('sheet-result'), stay = !!back && openSheet === res;
    if (stay) { openSheet = null; res.classList.add('behind'); res.inert = true; }        // the night sky stays where it is, under the page that opens
    if (openSheet) { returnTo = false; closeSheet(true); }
    returnTo = !!back;
    var el = $(id);
    if (el === res || !back) { res.classList.remove('behind'); res.inert = false; if (el !== res) { res.classList.remove('open'); res.hidden = true; } }
    lastFocus = document.activeElement;
    el.hidden = false; if (el !== res) scrim.hidden = false;
    void el.offsetHeight;               // let the closed position paint first
    el.classList.add('open'); if (el !== res) scrim.classList.add('open');
    openSheet = el;
    el.scrollTop = 0; backSync();
    el.focus({ preventScroll: true });   // not a button: Space must not trigger one by accident
  }
  function closeSheet(instant) {
    var el = openSheet, back = returnTo && !instant;
    if (!el) return;
    returnTo = false;
    openSheet = null; calm(); setTimeout(backSync, 0);
    el.classList.remove('open'); scrim.classList.remove('open');
    var done = function () { if (openSheet !== el) el.hidden = true; if (!openSheet || openSheet === $('sheet-result')) scrim.hidden = true; };      // the result brings its own night, nothing to darken
    if (instant) done(); else setTimeout(done, reduceMotion ? 10 : 480);
    requestFrame();
    if (el.id === 'sheet-arrive' && !back) arriveDone();
    if (el.id === 'sheet-result' && game.rec && game.rec.done && !homeOn) showHome();
    else if (homeOn) { fillHome(); paintHome(); }
    if (back && game.rec && game.rec.done) { showResult(); return; }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  scrim.addEventListener('click', function () { closeSheet(); });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-close]');
    if (t) closeSheet();
  });

  function figures(el, pairs) {
    el.textContent = '';
    for (var i = 0; i < pairs.length; i++) {
      var d = document.createElement('div');
      var dt = document.createElement('dt'); dt.textContent = pairs[i][0];
      var dd = document.createElement('dd'); dd.textContent = pairs[i][1];
      d.appendChild(dt); d.appendChild(dd); el.appendChild(d);
    }
  }

  // The day's story: a real place or moment, read once the run is cleared.
  function storyIndex() { var n = STORIES.length; return ((dayNumber(game.date) - 1) % n + n) % n; }
  function storiesRead() { return Object.keys(store.stories || {}).length; }

  // Launches spent at each of today's systems; the one the run ended on last.
  function runTally() {
    var rec = game.rec, out = rec.used.slice();
    if (rec.done === 'lost') out.push(rec.shots.length);
    return out;
  }

  // How the day went: shown once the run is won or lost.
  // ---------- Stand mode: the end of a visit, and the start of the next ----------
  var standTimer = 0, standLeft = 0;
  function standLang() { var l = ''; try { l = sessionStorage.getItem('flyby.stand.lang') || ''; } catch (e) { l = ''; } return l || (window.FlybyLang && window.FlybyLang.lang) || 'en'; }
  // A new game: the page loads again in the language the stand was set up in, and the load itself empties the save.
  function standReset() { location.replace(location.pathname + '?stand&lang=' + standLang()); }
  function showStandEnd() {
    var tick = function () { $('stand-count').textContent = 'A new game starts in ' + standLeft + ' s.'; };
    $('stand-title').textContent = game.rec.done === 'won' ? 'All 3 levels in ' + probesText(usedSoFar()) : 'No tries left';
    standLeft = STAND_END; tick();
    showSheet('sheet-stand');
    clearInterval(standTimer);
    standTimer = setInterval(function () {
      if (openSheet !== $('sheet-stand')) { clearInterval(standTimer); return; }
      standLeft--;
      if (standLeft <= 0) { clearInterval(standTimer); standReset(); } else tick();
    }, 1000);
  }
  function showResult() {
    if (STAND) { showStandEnd(); return; }
    var rec = game.rec;
    fillResult();
    if (canSend(rec) && store.name && rec.sent !== true) sendRun();
    else if (BOARD && rec.sent === true && !board) loadBoard();
    showSheet('sheet-result');
    skyResult();
    setTimeout(function () { if (!$('sheet-result').hidden) sendMake(); }, 1400);
  }
  // One headline, one line and a short list, each thing with its own small picture. He asked for those ("we're just missing like minor
  // icons for the results of the day"). Numbers and forms live where they belong: the days in the Logbook, the name in the Ranking.
  function fillResult() {
    var rec = game.rec, won = rec.done === 'won', sky = dayStars(), box = $('result-rows');
    $('result-title').textContent = sky ? (sky.full ? inTongue('Your flight lit ' + skyName(sky.c), skyName(sky.c) + ' leuchtet') : inTongue('Your flight lit part of ' + skyName(sky.c), skyName(sky.c) + ' leuchtet zum Teil')) : say(won ? 'Done for today' : 'No tries left');
    $('result-sub').textContent = won ? 'All 8 levels in ' + probesText(usedSoFar()) : 'No tries left at level ' + (rec.stage + 1);
    box.textContent = '';
    var row = function (pic, big, small, go) {
      var b = document.createElement('button'), i = document.createElement('span'), t = document.createElement('span'), s = document.createElement('strong'), m = document.createElement('small');
      b.type = 'button'; b.className = 'res-row'; i.className = 'res-pic'; i.setAttribute('aria-hidden', 'true'); t.className = 'res-t';
      if (typeof pic === 'string') i.innerHTML = pic; else if (pic) i.appendChild(partPic(pic));
      s.textContent = big; m.textContent = small; s.setAttribute('data-keep', ''); m.setAttribute('data-keep', '');
      t.appendChild(s); t.appendChild(m); b.appendChild(i); b.appendChild(t);
      b.addEventListener('click', function () { buzz(8); go(); }); box.appendChild(b); return b;
    };
    var hops = rec.hops || [], nb = badgesOf(rec), last = hops.length ? hops[hops.length - 1] : -1, w = tripNow(), album = function () { showAlbum(undefined, true); }, hangar = function () { showHangar(true); };
    var badges = inTongue(nb === 1 ? '1 badge' : nb + ' badges', nb + ' Abzeichen');
    var left = w.next ? inTongue(w.left + ' more to ' + w.next.to, 'Noch ' + w.left + ' bis ' + (w.next.name === 'The Moon' ? 'zum Mond' : w.next.name === 'The edge' ? 'zum Rand des Sonnenwinds' : say(w.next.name))) : '';
    if (last >= 0) row(placeBadge(last, store.trip.got[last]), say('You reached ' + PLACES[last].to + '!'), inTongue(badges + ' today', badges + ' heute'), function () { showArrive(last, true); });
    else if (w.next) row(placeBadge(w.n, 0).replace('"pb"', '"pb soon"'), nb ? badges : left, nb ? left : '', album);
    else row(placeBadge(PLACES.length - 1, store.trip.got[PLACES.length - 1]), badges, '', album);
    // what the day gave: the prize of the place, or a space fact with its part
    var prize = rec.prize !== undefined ? prizeAt(rec.prize) : null, chaps = rec.chapters || [], todays = (rec.facts || []).filter(function (n) { return PART_OF[n] && STORIES[n]; });
    if (prize) row(prize, say(prize.kind === 'body' ? prize.name : partShort(prize)), prize.kind === 'body' ? inTongue('Your new rocket', 'Deine neue Rakete') : inTongue('New for your rocket', 'Neu für deine Rakete'), hangar);
    if (todays.length > 1) row(PART_OF[todays[0]].item, inTongue(todays.length + ' new parts', todays.length + ' neue Teile'), inTongue('From today\u2019s space facts', 'Aus den Weltraum-Fakten von heute'), function () { showStats(true); logTab('facts'); });      // a day played before the slower start
    else todays.forEach(function (n) { row(PART_OF[n].item, say(partShort(PART_OF[n])), inTongue('Space fact: ', 'Weltraum-Fakt: ') + say(STORIES[n].t), function () { showStats(true); showFact(n); }); });
    chaps.forEach(function (id) { var ch = chapterById(id); if (ch) row(byId(PAINTS, ch.paint), say(partShort(byId(PAINTS, ch.paint))), inTongue('Chapter finished: ', 'Kapitel fertig: ') + say(ch.name), function () { showStats(true); showCard(id); }); });
    var news = freshLooks().filter(function (x) { return todays.indexOf(x.fact) < 0 && chaps.indexOf(x.ch) < 0 && x !== prize; });
    if (news.length) row(news[0], news.length === 1 ? say(news[0].kind === 'body' ? news[0].name : partShort(news[0])) : inTongue(news.length + ' new parts', news.length + ' neue Teile'), inTongue('New for your rocket', 'Neu für deine Rakete'), hangar);
    if (BOARD) {
      var r = row('<svg viewBox="0 0 34 30"><path d="M1 17h10v12H1z" fill="#F5EAD2"/><path d="M12 6h10v23H12z" fill="#DE4826"/><path d="M23 21h10v8H23z" fill="#9AA5A9"/></svg>', '', '', function () { showBoard(true); });
      r.id = 'result-rank'; r.querySelector('strong').removeAttribute('data-keep');
    }
    boardEdit = false;
    paintJoin();
  }
  // A part as a small picture without a background.
  function partPic(item) {
    var c = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 3), g = c.getContext('2d');
    c.width = 88 * d; c.height = 68 * d; g.scale(d, d); partDraw(g, game.ed, item.kind, item); return c;
  }

  // One fact, opened: the part it gave, the fact itself, and a button that puts the part on the rocket.
  function showFact(n) {
    var s = STORIES[n], p = PART_OF[n]; if (!s || !p) return;
    var pic = $('fact-pic'), use = $('fact-use');
    pic.textContent = ''; pic.appendChild(tileCanvas(function (g) { partDraw(g, game.ed, p.kind, p.item); }, 3));
    $('fact-title').textContent = s.t; $('fact-text').textContent = s.s;
    $('fact-more').hidden = !s.u; if (s.u) $('fact-more').href = s.u;
    $('fact-got').textContent = 'Your rocket got: ' + partShort(p) + '.';
    var on = lookNow(p.kind) === p.item.id;
    use.textContent = on ? '\u2713 On your rocket' : 'Put it on my rocket'; use.disabled = on; use.classList.toggle('on', on);
    use.onclick = function () {
      store.look[p.kind] = p.item.id;
      if (store.seen.indexOf(p.item.id) < 0) store.seen.push(p.item.id);
      saveStore(); paintCountShip(); hangarBadge(); requestFrame(); if (homeOn) paintHome();
      use.textContent = '\u2713 On your rocket'; use.disabled = true; use.classList.add('on');
    };
    $('stats-list').hidden = true; $('card-view').hidden = true; $('trip-view').hidden = true; $('sky-view').hidden = true; logDeep(''); skyNight(false); $('log-tabs').hidden = true; $('fact-view').hidden = false;
    $('sheet-stats').scrollTop = 0;
  }
  // ---------- The card for a finished chapter ----------
  // A picture the player can save, share or print: their rocket in the chapter's paint, the chapter, its six facts, the day.
  // Text on a canvas is not seen by the German layer, so every word goes through say().
  function say(t) { var L = window.FlybyLang; return L && L.t ? L.t(t) : t; }
  var cardNow = '';
  function fitText(g, text, weight, size, max) {
    for (; size > 18; size -= 2) { g.font = weight + ' ' + size + 'px ' + (weight > 600 ? FACE_BIG : FACE); if (g.measureText(text).width <= max) break; }
    return size;
  }
  // The card is a photo print: the real picture, what it shows and who took it, the chapter and its six facts. Nothing else.
  function drawCard(c, ch) {
    var g = c.getContext('2d'), ink = '#1C2230', soft = 'rgba(28, 34, 48, 0.7)', W = 1080, H = 1350, px = 60, pw = 960, i, im = chapPhoto(ch.id);
    c.width = W; c.height = H;
    g.fillStyle = '#FBF7EC'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0B0D16'; g.fillRect(0, 0, W, 810);
    if (im.complete && im.naturalWidth) { g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, 810); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    var cap = say(ch.cap);
    g.fillStyle = soft; fitText(g, cap, 500, 28, pw); g.fillText(cap, px, 862);
    g.font = '500 24px ' + FACE; g.fillText(say('Photo: ' + ch.credit), px, 898);
    g.fillStyle = ink; var title = say(ch.name);
    fitText(g, title, 700, 92, pw); g.fillText(title, px, 1010);
    var line = say('All six space facts of this chapter, found in Moonerang.');
    g.fillStyle = soft; fitText(g, line, 500, 32, pw); g.fillText(line, px, 1066);
    g.fillStyle = ink;
    for (i = 0; i < ch.facts.length; i++) {
      var name = say(STORIES[ch.facts[i]].t);
      fitText(g, name, 500, 32, 450); g.fillText(name, px + (i % 2) * 490, 1138 + Math.floor(i / 2) * 48);
    }
    g.fillStyle = 'rgba(28, 34, 48, 0.25)'; g.fillRect(px, 1268, pw, 2);
    var day = (store.chapters && store.chapters[ch.id]) || dayKey(today()), dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    var left = (store.name ? store.name + ' \u00B7 ' : '') + (dm ? dm[3] + '.' + dm[2] + '.' + dm[1] : '');
    g.fillStyle = ink; fitText(g, left, 600, 28, 520); g.fillText(left, px, 1314);
    g.textAlign = 'right'; g.font = '600 28px ' + FACE; g.fillText(playAt(), px + pw, 1314);
    g.textAlign = 'left';
  }
  function showCard(id) {
    var ch = chapterById(id), c = $('card-pic'); if (!ch || !chapterDone(id)) return;
    cardNow = id;
    drawCard(c, ch);
    c.setAttribute('aria-label', 'Card: ' + ch.name + '. ' + ch.cap + '.');
    // once more when the typeface is surely there
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('700 92px "Barlow Condensed"'), document.fonts.load('500 32px Barlow')]).then(function () { if (cardNow === id) drawCard(c, ch); }, function () { /* the fallback face will do */ });
    // the lessons this chapter opened, and ESA's children's pages in the player's language
    var links = $('card-links'), de = document.documentElement.lang === 'de';
    links.textContent = '';
    (DEEPER[id] || []).concat([[de ? 'ESA Kids (Deutsch)' : 'ESA Kids', de ? 'https://kids.esa.int/de/' : 'https://kids.esa.int/']]).forEach(function (L) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.className = 'text more'; a.target = '_blank'; a.rel = 'noopener'; a.href = L[1]; a.textContent = L[0];
      li.appendChild(a); links.appendChild(li);
    });
    $('stats-list').hidden = true; $('fact-view').hidden = true; $('trip-view').hidden = true; $('sky-view').hidden = true; logDeep(''); skyNight(false); $('log-tabs').hidden = true; $('card-view').hidden = false;
    $('sheet-stats').scrollTop = 0;
  }
  $('card-back').addEventListener('click', function () { logTab('facts'); });
  // Share where the phone can share a picture (that is also how it gets saved or printed there); otherwise a plain download.
  $('card-save').addEventListener('click', function () {
    var name = 'moonerang-' + cardNow + '.png';
    $('card-pic').toBlob(function (b) {
      if (!b) return;
      var file = null;
      try { file = new File([b], name, { type: 'image/png' }); } catch (err) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Moonerang' }).catch(function () { /* closed without sharing */ }); return; }
      var a = document.createElement('a'), u = URL.createObjectURL(b);
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    }, 'image/png');
  });
  $('fact-back').addEventListener('click', function () { logTab('facts'); });
  // The Logbook is one page with three tabs: My trip (the places reached, once its own page called Album), My sky (a real constellation for every day) and Space facts (the chapters).
  // He found the rewards "not merged well" when they lived on separate pages.
  // One thing opened (a constellation, a place): its picture takes the room the words leave, so nothing has to be scrolled.
  // On his phone an opened constellation was taller than the screen.
  var fitLog = null;
  function logOnly() { ['stats-list', 'fact-view', 'card-view', 'trip-view', 'sky-view', 'log-tabs'].forEach(function (v) { $(v).hidden = true; }); }
  function logDeep(id) {
    ['con-view', 'place-view'].forEach(function (v) { $(v).hidden = v !== id; });
    $('sheet-stats').classList.toggle('deep', !!id); if (!id) fitLog = null;
  }
  function fitPic(view, pic, tall) {
    langFlush();
    var sh = $('sheet-stats'), low = parseFloat(getComputedStyle(sh).paddingBottom) || 0;
    sh.scrollTop = 0; pic.style.height = '100px';
    if (wide()) {      // the picture fills the left half, the words stand beside it
      var fig = pic.parentNode, cell = fig.tagName === 'FIGURE' ? fig : pic; cell.style.alignSelf = 'start';      // measured from the top of its row, not from the middle
      var cap = fig.tagName === 'FIGURE' ? fig.getBoundingClientRect().bottom - pic.getBoundingClientRect().bottom : 0;
      var free = sh.clientHeight - (pic.getBoundingClientRect().top - sh.getBoundingClientRect().top) - low - cap;
      pic.style.height = Math.round(Math.max(110, Math.min(pic.clientWidth * tall, free))) + 'px'; cell.style.alignSelf = ''; return;
    }
    var rest = view.getBoundingClientRect().bottom - sh.getBoundingClientRect().top + low - 100;
    pic.style.height = Math.round(Math.max(120, Math.min(pic.clientWidth * tall, sh.clientHeight - rest))) + 'px';
  }
  // Turned from upright to sideways or back: the films are staged for the shape they started in, and My sky draws its stars for the columns it has.
  var wasWide = wide();
  window.addEventListener('resize', function () {
    if (fitLog && openSheet === $('sheet-stats')) fitLog();
    if (wide() === wasWide) return;
    wasWide = wide();
    if (film) endOpening();
    if (endFilm) { endFilm.w = window.innerWidth; endFilm.h = window.innerHeight; var c = $('ending-film'); c.width = Math.round(endFilm.w * endFilm.d); c.height = Math.round(endFilm.h * endFilm.d); endFilm.sky = filmSky(5, endFilm.w, endFilm.h, endFilm.d, []); }
    skyUrl = ''; if (openSheet === $('sheet-stats')) paintAlbum();
    if (openSheet === $('sheet-stats') && $('sheet-stats').classList.contains('night')) { skyNight(true); if (!$('sky-view').hidden) paintSky(); }
  });
  function logTab(which) {
    var bs = $('log-tabs').querySelectorAll('button'), i;
    for (i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-tab') === which ? 'true' : 'false');
    $('log-tabs').hidden = false; $('fact-view').hidden = true; $('card-view').hidden = true;
    $('trip-view').hidden = which !== 'trip'; $('stats-list').hidden = which !== 'facts'; $('sky-view').hidden = which !== 'sky'; logDeep('');
    skyNight(which === 'sky');
    if (which === 'trip') paintAlbum();
    if (which === 'sky') { paintSky(); flightsFill(); }
  }
  $('log-tabs').addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
    if (b.getAttribute('data-tab') === 'trip') albumPick = -1;
    logTab(b.getAttribute('data-tab')); $('sheet-stats').scrollTop = 0; buzz(8);
  });
  function showStats(back) {
    var st = store.stats;
    var pairs = [['Days played', st.played], ['Days in a row', st.streak], ['Most in a row', st.best], ['Fewest tries', st.bestRun || '\u2013']];
    var box = $('log-cards'), e = game.ed, have = storiesRead();
    box.textContent = '';
    $('log-title').textContent = 'You\u2019ve found ' + have + ' of ' + STORIES.length;
    // A chapter: its photograph with what it shows and who took it, its name and how far you are, then its six facts as a plain list.
    CHAPTERS.forEach(function (ch) {
      var got = chapterHave(ch), done = got === ch.facts.length, paint = byId(PAINTS, ch.paint);
      var mk = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
      var sec = mk('section', 'chapter' + (done ? ' done' : '')), fig = mk('figure', 'chfig'), img = mk('img', 'chph'), fc = mk('figcaption', 'chcap'), list = mk('ul', 'chfacts');
      img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.width = 1080; img.height = 810; img.src = 'art/ch-' + ch.id + '.webp';
      fc.appendChild(mk('span', '', ch.cap)); fc.appendChild(mk('span', 'chby', ch.credit));
      fig.appendChild(img); fig.appendChild(fc); sec.appendChild(fig);
      sec.appendChild(mk('h3', 'chname', ch.name));
      sec.appendChild(mk('p', 'chsub', done ? 'All ' + got + ' found. You got the ' + paint.name + ' paint, a card to keep and lessons to go deeper.'
        : got + ' of ' + ch.facts.length + ' found. Finish the chapter for the ' + paint.name + ' paint.'));
      if (done) {
        var open = mk('button', 'btn chopen', 'Card and lessons'); open.type = 'button';
        open.addEventListener('click', function () { showCard(ch.id); });
        sec.appendChild(open);
      }
      ch.facts.forEach(function (n) {
        var p = PART_OF[n], ok = hasFact(n), li = mk('li', ok ? '' : 'no'), row = mk(ok ? 'button' : 'div', 'chfact');
        if (!p) return;
        if (ok) { row.type = 'button'; row.addEventListener('click', function () { showFact(n); }); }
        row.appendChild(mk('strong', '', ok ? STORIES[n].t : factHow(n)));
        row.appendChild(mk('span', '', (ok ? '' : 'Gives the ') + partShort(p)));
        li.appendChild(row); list.appendChild(li);
      });
      sec.appendChild(list); box.appendChild(sec);
    });
    $('log-more').textContent = have >= STORIES.length ? 'You have them all.' : 'Tap a fact you\u2019ve found to read it.';
    logTab('facts');
    figures($('stats-figures'), pairs);
    var rec = store.days[dayKey(today())];
    var done = rec && rec.done, at = rec ? rec.stage + 1 : 1;
    $('stats-today').textContent = !rec ? 'Today: 8 levels, ' + PROBES + ' tries. Not started.'
      : (done === 'won' ? 'Today: all 8 levels done.'
        : (done === 'lost' ? 'Today: no tries left at level ' + at + '. New levels at midnight.'
          : 'Today: on level ' + at + ' of ' + STAGES + '.'));
    $('btn-install').hidden = !installEvent;
    $('btn-board-log').hidden = !BOARD;
    $('stats-actions').hidden = false;
    showSheet('sheet-stats', back);
  }

  $('btn-home').addEventListener('click', function () { showHome(); });
  $('btn-dock').addEventListener('click', function () { closeSheet(); });
  $('btn-hangar').addEventListener('click', showHangar);
  $('btn-hangar-log').addEventListener('click', showHangar);
  $('btn-help').addEventListener('click', function () { showHelp(); });

  // ---------- The shared board ----------
  // A finished run can go on the day's board under a name the player picks.
  // The phone sends its launches; the server flies them again and keeps its own count.

  var BOARD = (function () {
    var over = null;
    try { over = localStorage.getItem('flyby.board'); } catch (e) { over = null; }   // a tester's own server
    return (TRY || STAND) ? '' : (over || BOARD_URL);
  })();
  var board = null, boardErr = '', boardBusy = false, boardEdit = false, boardWhich = 'day';

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var a = new Uint8Array(16), s = '', i;
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    for (i = 0; i < 16; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16);
    return s;
  }
  // A run can be sent when it is over and every one of its launches is on record.
  function canSend(rec) {
    if (!BOARD || !rec || !rec.done || !rec.log) return false;
    var n = 0, i;
    for (i = 0; i < rec.log.length; i++) { if (!rec.log[i]) return false; n += rec.log[i].length; }
    return n === usedSoFar() + (rec.done === 'lost' ? rec.shots.length : 0);
  }
  function boardCall(path, body) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
    // Sent as plain text so the browser asks the server once, not twice.
    return fetch(BOARD + path, { method: 'POST', body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(timer);
        return r.json().then(function (j) {
          if (!r.ok) { var e = new Error(j.error || 'board'); e.refused = r.status === 400; throw e; }
          return j;
        });
      }, function (e) { clearTimeout(timer); throw e; });
  }
  function ordinal(n) {
    var t = n % 100, u = n % 10;
    return n + (t > 10 && t < 14 ? 'th' : (u === 1 ? 'st' : (u === 2 ? 'nd' : (u === 3 ? 'rd' : 'th'))));
  }

  // A send that fails for any reason but a refusal is tried twice more before the player is told.
  function sendRun(tries) {
    var rec = game.rec, key = game.key;
    tries = typeof tries === 'number' ? tries : 0;
    if (boardBusy || !canSend(rec) || !store.name || rec.sent === 'refused') return;
    if (!store.id) { store.id = newId(); saveStore(); }
    boardBusy = true; boardErr = '';
    paintJoin();
    boardCall('/runs', { id: store.id, day: key, name: store.name, runs: rec.log }).then(function (b) {
      boardBusy = false;
      rec.sent = true; saveStore();
      if (key === game.key) { board = b; if (b.day.you) store.name = b.day.you.name; }
      paintJoin(); paintBoard();
    }, function (e) {
      if (!e.refused && tries < 2) {
        setTimeout(function () { boardBusy = false; if (key === game.key) sendRun(tries + 1); }, 900);
        return;
      }
      boardBusy = false;
      if (e.refused) { rec.sent = 'refused'; saveStore(); }
      boardErr = e.refused ? 'The ranking did not accept this result.' : 'The ranking can\u2019t be reached right now.';
      paintJoin();
    });
  }
  function loadBoard() {
    var key = game.key;
    if (!BOARD || boardBusy) return;
    boardBusy = true; boardErr = '';
    paintBoard();
    boardCall('/board', { day: key, id: store.id || null }).then(function (b) {
      boardBusy = false;
      if (key === game.key) board = b;
      paintJoin(); paintBoard();
      if (homeOn) fillHome();
    }, function () {
      boardBusy = false;
      boardErr = 'The ranking can\u2019t be reached right now.';
      paintJoin(); paintBoard();
    });
  }

  // The part of the ranking page that puts the run on the board.
  // Names for the ranking are drawn by the game, never typed: nothing personal and nothing rude to read, and no keyboard.
  // Two words and two digits, at most 16 characters, because the server cuts longer ones.
  var NAME_A = ['Wobbly', 'Turbo', 'Sleepy', 'Rusty', 'Lucky', 'Dizzy', 'Cosmic', 'Speedy', 'Tiny', 'Brave', 'Fuzzy', 'Jolly',
    'Lunar', 'Solar', 'Sneaky', 'Mighty', 'Bouncy', 'Hungry', 'Silent', 'Golden', 'Crispy', 'Groovy', 'Nimble', 'Zippy'];
  var NAME_B = ['Comet', 'Rocket', 'Moon', 'Pulsar', 'Saturn', 'Meteor', 'Titan', 'Nova', 'Orbit', 'Quasar', 'Pluto', 'Otter',
    'Walrus', 'Gecko', 'Toast', 'Noodle', 'Pickle', 'Waffle', 'Robot', 'Badger', 'Bolt', 'Muffin', 'Panda', 'Puffin'];
  var namePick = '';   // the name on offer; it only becomes the player's name when they tap Join or Save
  function randomName() {
    var of = function (list) { return list[Math.floor(Math.random() * list.length)]; }, n;
    do { n = of(NAME_A) + of(NAME_B) + '-' + ('0' + Math.floor(Math.random() * 100)).slice(-2); } while (n === namePick || n === store.name);
    return n;
  }
  function paintJoin() {
    var rec = game.rec, sent = !!rec && rec.sent === true, able = canSend(rec) && rec.sent !== 'refused', go = $('result-rank');
    // on the result page it is one line in the list
    if (go) {
      var you = sent && board && board.day.you;
      go.querySelector('strong').textContent = boardBusy && able && !sent && store.name ? 'Sending your run\u2026' : you ? ordinal(you.rank) + ' of ' + board.day.count + ' today' : able && !sent ? 'Join the ranking' : 'Ranking';
    }
    // on the ranking page, the name: to join, or to change it
    var form = $('board-form'), showForm = able && (boardEdit || !sent);
    $('board-join').hidden = !showForm && !(boardErr && board);
    $('board-rank').textContent = boardErr && board ? boardErr : '';
    form.hidden = !showForm;
    $('board-rename').hidden = !sent || !able || showForm;
    var send = $('board-send');
    send.disabled = boardBusy;
    send.textContent = sent ? 'Save' : 'Join';
    if (showForm && !namePick) namePick = (!boardEdit && store.name) || randomName();
    // Change the text in place: a swapped-out text node would look like untranslated English to de.js.
    if (showForm) { var nm = $('board-name'); if (nm.firstChild) nm.firstChild.data = namePick; else nm.textContent = namePick; }
  }
  $('board-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    store.name = namePick || randomName(); namePick = ''; saveStore();
    boardEdit = false;
    sendRun();
  });
  $('board-rename').addEventListener('click', function () {
    boardEdit = true; namePick = '';
    paintJoin();
    $('board-roll').focus();
  });
  $('board-roll').addEventListener('click', function () { namePick = randomName(); paintJoin(); });

  function dayFromKey(k) { return new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)); }
  function boardRow(r, score, apart) {
    var li = document.createElement('li'), parts = [['rk', r.rank], ['nm', r.name], ['sc', score]], i;
    for (i = 0; i < 3; i++) {
      var s = document.createElement('span');
      s.className = parts[i][0]; s.textContent = parts[i][1];
      li.appendChild(s);
    }
    li.className = (r.you ? 'you' : '') + (apart ? ' apart' : '');
    return li;
  }
  function paintBoard() {
    var list = $('board-list'), note = $('board-note'), sub = $('board-sub'), week = boardWhich === 'week';
    $('seg-day').setAttribute('aria-pressed', String(!week));
    $('seg-week').setAttribute('aria-pressed', String(week));
    list.textContent = '';
    var pz = prizeFor(today()), line = $('board-prize'); line.hidden = !week;
    line.textContent = pz.ok() ? inTongue('You already have this week\u2019s paint.', 'Den Lack dieser Woche hast du schon.') : inTongue('The top 10 on Sunday win the ' + pz.name + ' paint.', 'Die Top 10 am Sonntag gewinnen: ' + say('the ' + pz.name + ' paint') + '.');
    $('board-actions').hidden = !(boardErr && !board);
    if (!board) {
      sub.textContent = dayLabel(game.date);
      note.textContent = boardErr || 'Loading the ranking\u2026';
      return;
    }
    var b = week ? board.week : board.day, i, r;
    var score = function (x) { return week ? x.points : (x.won ? x.probes : x.cleared + '/' + STAGES); };
    sub.textContent = (week ? dayLabel(dayFromKey(b.from)) + ' to ' + dayLabel(dayFromKey(b.to)) : dayLabel(game.date)) +
      (b.count ? ' \u00B7 ' + b.count + (b.count === 1 ? ' pilot' : ' pilots') : '');
    var seen = false;
    for (i = 0; i < b.top.length; i++) { r = b.top[i]; if (r.you) seen = true; list.appendChild(boardRow(r, score(r), false)); }
    if (b.you && !seen) list.appendChild(boardRow({ rank: b.you.rank, name: b.you.name, you: true }, score(b.you), true));
    list.setAttribute('aria-label', week ? 'This week, most points first' : 'Today, fewest tries first');
    note.textContent = !b.count ? (week ? 'Nobody has finished a run this week yet.' : 'Nobody has finished today\u2019s run yet.')
      : (week ? 'Each day you finish gives you ' + (PROBES + 1) + ' points, minus the tries you used. The week runs Monday to Sunday.'
        : 'Fewest tries first. Players who ran out of tries come after.');
  }
  // The album: one page with twelve hollows. A place you have reached has its tin badge in its hollow.
  // On a wide screen the page lies on its side: two rows of six instead of four rows of three.
  var ALBUM_X = [28.07, 53.86, 80.4], ALBUM_Y = [22.14, 42.98, 63.81, 84.65], albumPick = -1;
  var ALBUM_XW = [15.17, 29.94, 44.72, 59.5, 74.28, 89.06], ALBUM_YW = [37.56, 73.29];
  function paintAlbum() {
    var t = store.trip, w = tripNow(), page = $('album-page'), i, side = wide(), xs = side ? ALBUM_XW : ALBUM_X, ys = side ? ALBUM_YW : ALBUM_Y;
    $('album-next').textContent = tripLine();
    $('album-bar').style.width = (w.next ? Math.round(w.have / w.need * 100) : 100) + '%';
    page.textContent = '';
    for (i = 0; i < PLACES.length; i++) {
      var b = document.createElement('button'), got = i < t.got.length, next = i === w.n;
      b.type = 'button'; b.className = 'slot' + (got ? ' got' : '') + (next ? ' next' : '');
      b.style.left = xs[i % xs.length] + '%'; b.style.top = ys[Math.floor(i / xs.length)] + '%';
      b.setAttribute('data-place', i);
      b.innerHTML = (got ? placeBadge(i, t.got[i]) : '<span class="pb none"></span>') + '<strong></strong><small></small>';
      b.querySelector('strong').textContent = PLACES[i].name;
      b.querySelector('small').textContent = next ? w.left + ' more' : (got ? METAL_WORD[t.got[i]] : '');
      page.appendChild(b);
    }
    // under the page: where the trip ends. Locked it names the goal; found, it plays the ending film again.
    var far = $('album-far'), fc = $('album-far-pic'), fd = Math.min(window.devicePixelRatio || 1, 3), fg2 = fc.getContext('2d'), found = !!t.end;
    fc.width = 52 * fd; fc.height = 40 * fd; fg2.setTransform(fd, 0, 0, fd, 0, 0); fg2.fillStyle = game.ed.bg; fg2.fillRect(0, 0, 52, 40);
    drawVoyager(fg2, game.ed, 33, 19, 0.185, 0);
    far.classList.toggle('locked', !found); far.disabled = !found;
    $('album-far-t').textContent = found ? 'You found Voyager 1' : 'Past the edge: Voyager 1';
    $('album-lap').hidden = !w.lap;
    $('album-far-s').textContent = found ? 'Found on ' + dayLabel(dayFromKey(t.end)) + '. Tap to watch again.' : 'Reach all 12 places to find it.';
    // badges collected at a place sit on the page's top band, right of the red line's start
    var held = SPECIALS.filter(function (sp) { return store.special && store.special[sp.key]; });
    held.forEach(function (sp, n) {
      var b = document.createElement('button'), id = 100 + SPECIALS.indexOf(sp);
      b.type = 'button'; b.className = 'slot sp' + (albumPick === id ? ' on' : '');
      b.style.left = (side ? 94 - n * 7 : 89 - n * 12) + '%'; b.style.top = side ? '8%' : '4.6%';
      b.setAttribute('data-place', id); b.setAttribute('aria-label', sp.name);
      b.innerHTML = '<span class="pb gold" style="background:url(' + sp.art + ') center / 100% 100% no-repeat"><i></i></span>';
      page.appendChild(b);
    });
    var say = $('album-fact'), k = albumPick;
    if (k >= 100) {
      var sp = SPECIALS[k - 100];
      say.textContent = '';
      var h = document.createElement('strong'); h.textContent = sp.name; say.appendChild(h);
      [sp.line, 'Collected on ' + dayLabel(dayFromKey(store.special[sp.key])) + '.'].forEach(function (x) {
        var e = document.createElement('span'); e.textContent = x; say.appendChild(document.createTextNode(' ')); say.appendChild(e);
      });
      return;
    }
    say.textContent = 'Tap a place to see it up close.';
  }
  var METAL_WORD = ['', 'Bronze', 'Silver', 'Gold'];
  var RIM_LINE = ['', 'You got there with a bronze rim.', 'You got there with a silver rim.', 'You got there with a gold rim.'];
  // A place, opened: a real photograph, what is worth knowing, and how far away it is for you. Every place opens, reached or not.
  var PLACE_PIC = [
    ['moon', 'Seen by Galileo, 1992', 'NASA/JPL/USGS'], ['mars', 'Seen by Viking 1', 'NASA/JPL/USGS'], ['ceres', 'Seen by Dawn, 2015', 'NASA/JPL-Caltech/UCLA/MPS/DLR/IDA'],
    ['jupiter', 'Put together from pictures by Cassini, 2000', 'NASA/JPL/University of Arizona'], ['io', 'Seen by Galileo, 1999', 'NASA/JPL/University of Arizona'], ['europa', 'Seen by Galileo in the 1990s', 'NASA/JPL-Caltech/SETI Institute'],
    ['saturn', 'Seen by Cassini, 2008', 'NASA/JPL/Space Science Institute'], ['titan', 'Seen by Cassini', 'NASA/JPL-Caltech/Space Science Institute'], ['uranus', 'Seen by Voyager 2, 1986', 'NASA/JPL-Caltech'],
    ['neptune', 'Seen by Voyager 2, 1989. The blue is stronger than in reality.', 'NASA/JPL'], ['pluto', 'Seen by New Horizons, 2015', 'NASA/JHUAPL/SwRI'], ['edge', 'Voyager 1, drawn by an artist', 'NASA/JPL-Caltech']];
  var placeNow = 0;
  function showPlace(i) {
    var p = PLACES[i], ph = PLACE_PIC[i], t = store.trip, w = tripNow(), img = $('place-pic'); if (!p) return;
    placeNow = i; $('place-back').textContent = 'My trip';
    logOnly(); logDeep('place-view'); skyNight(false);
    img.hidden = false; img.alt = ''; img.classList.toggle('whole', ph[0] === 'saturn' || ph[0] === 'europa'); img.src = 'art/at-' + ph[0] + '.webp';
    $('place-cap').textContent = ph[1]; $('place-by').textContent = ph[2];
    $('place-title').textContent = p.name; $('place-fact').textContent = p.fact;
    $('place-state').textContent = i === w.n && w.next ? (w.left === 1 ? 'Your next stop. 1 more badge.' : 'Your next stop. ' + w.left + ' more badges.')
      : i < t.got.length ? RIM_LINE[t.got[i]] : 'It takes ' + p.at + ' badges in all. You have ' + t.fuel + '.';
    var b = prizeAt(i), had = i < t.got.length; $('place-prize').hidden = !b;
    if (b) $('place-prize').textContent = (b.kind !== 'body' ? (had ? inTongue('It gave you: ', 'Dort gab es: ') : inTongue('Waiting there: ', 'Dort wartet: ')) + say(partShort(b))
      : (had ? inTongue('It gave you a rocket: ', 'Dort gab es eine Rakete: ') : inTongue('A rocket waits there: ', 'Dort wartet eine Rakete: ')) + say(b.name)) + '.';
    fitLog = function () { fitPic($('place-view'), img, wide() ? 0.75 : 1); };
    fitLog();
  }
  // A place just reached. It used to be a message over the level, for a few seconds: nobody knew what it meant, and the made-up planet of
  // the level behind it was a different one. Now it is a page of its own between two levels: the real place, and the rocket it gave.
  // rec.arrive keeps it until it has been seen, also when the app is closed in between. back: opened from the day's result.
  function showArrive(i, back) {
    var p = PLACES[i], ph = PLACE_PIC[i], img = $('arrive-pic'), fly = $('arrive-fly'), b = store.trip.lap && !(game.rec && game.rec.prize === i) ? null : prizeAt(i), w = tripNow();
    $('arrive-title').textContent = 'You reached ' + p.to + '!';
    img.hidden = false; img.classList.toggle('whole', ph[0] === 'saturn' || ph[0] === 'europa'); img.src = 'art/at-' + ph[0] + '.webp';
    $('arrive-cap').textContent = ph[1]; $('arrive-by').textContent = ph[2];
    $('arrive-got').hidden = !b;
    if (b) {
      var ship = b.kind === 'body';
      $('arrive-name').textContent = ship ? inTongue('New rocket: ', 'Neue Rakete: ') : inTongue('New: ', 'Neu: ');
      var nm = document.createElement('span'); if (ship) nm.style.whiteSpace = 'nowrap'; nm.textContent = say(ship ? b.name : partShort(b)); $('arrive-name').appendChild(nm);    // X-15 stays on one line
      var box = $('arrive-ship'); box.textContent = ''; box.appendChild(tileCanvas(function (g) { partDraw(g, game.ed, b.kind, b); }, 2));
      var paint = function () { var on = lookNow(b.kind) === b.id; fly.textContent = ship ? (on ? '\u2713 Flying now' : 'Fly it now') : on ? '\u2713 In use' : 'Use it now'; fly.disabled = on; fly.classList.toggle('on', on); };
      fly.onclick = function () {
        buzz(8); putOn(b.kind, b); if (store.seen.indexOf(b.id) < 0) store.seen.push(b.id);
        saveStore(); paintCountShip(); hangarBadge(); requestFrame(); if (homeOn) paintHome(); paint();
      };
      paint();
    }
    $('arrive-next').textContent = w.next ? tripLine() : ''; $('arrive-next').hidden = !w.next;
    $('arrive-go').textContent = back ? 'Back' : 'Next level';
    showSheet('sheet-arrive', back);
  }
  function arriveDue() {
    var k = game.rec && !STAND ? game.rec.arrive : undefined;
    if (k === undefined || !PLACES[k]) return false;
    showArrive(k); return true;
  }
  function arriveDone() {
    if (!game.rec || game.rec.arrive === undefined) return;
    delete game.rec.arrive; saveStore();
    if (game.state === 'cleared') nextSystem();
  }
  $('arrive-go').addEventListener('click', function () { buzz(8); closeSheet(); });
  $('arrive-pic').addEventListener('error', function () { this.hidden = true; });
  // The real spacecraft behind a body: its photograph, one thing to know, and how to get it. Open to everybody from the start.
  function showReal(id) {
    var b = byId(BODIES, id), img = $('place-pic'); if (!b.real) return;
    showStats(); placeNow = -1; $('place-back').textContent = 'My rocket';
    logOnly(); logDeep('place-view'); skyNight(false);
    img.hidden = false; img.alt = ''; img.classList.remove('whole'); img.src = 'art/real-' + id + '.webp';
    $('place-cap').textContent = b.photo[0]; $('place-by').textContent = b.photo[1];
    $('place-title').textContent = b.name; $('place-fact').textContent = b.line; $('place-prize').hidden = true;
    $('place-state').textContent = b.ok() ? 'You have this rocket.' : b.every ? 'You get it for all 36 space facts. You have ' + factsHave() + '.' : 'You get it for reaching ' + placeWord(b.place) + '.';
    fitLog = function () { fitPic($('place-view'), img, b.photo[2]); };
    fitLog();
  }
  $('place-pic').addEventListener('error', function () { this.hidden = true; });      // no connection and not kept yet: the words still stand
  $('place-back').addEventListener('click', function () { if (placeNow < 0) { logTab('trip'); showHangar(); return; } logTab('trip'); var b = document.querySelector('#album-page [data-place="' + placeNow + '"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } });
  function showAlbum(pick, back) {
    albumPick = typeof pick === 'number' ? pick : -1;
    showStats(back);      // fills the Space facts tab too, so both tabs are ready
    logTab('trip');
  }
  $('album-page').addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.slot'); if (!b) return;
    var at = +b.getAttribute('data-place'); buzz(8);
    if (at < 100) { showPlace(at); return; }
    albumPick = at; paintAlbum();
  });
  $('home-trip').addEventListener('click', function () { showAlbum(); });
  $('album-far').addEventListener('click', function () { if (store.trip.end) playEnding(); });

  function showBoard(back) {
    boardEdit = false;
    showSheet('sheet-board', back === true);
    paintJoin(); paintBoard();
    loadBoard();
  }
  $('btn-board-log').addEventListener('click', function () { showBoard(); });
  $('board-retry').addEventListener('click', loadBoard);
  $('seg-day').addEventListener('click', function () { boardWhich = 'day'; paintBoard(); });
  $('seg-week').addEventListener('click', function () { boardWhich = 'week'; paintBoard(); });
  $('help-board').hidden = !BOARD;

  var toastTimer = 0;
  function toast(t, ms, pic, top) {
    if (STAND) return;   // facts and paints are for the full game; a stand visit has nowhere to keep them
    var el = $('toast');
    el.textContent = ''; el.style.top = top ? top + 'px' : '';
    el.classList.toggle('pic', !!pic);
    if (pic) { var p = document.createElement('span'); p.className = 'toast-pic'; p.innerHTML = pic; el.appendChild(p); }
    var w = document.createElement('span'); w.textContent = t; el.appendChild(w);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2200);
  }

  // ---------- Sound and touch ----------

  var audio = null;
  var elSound = $('btn-sound');

  function audioInit() {
    if (audio || !store.sound) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { audio = new AC(); } catch (e) { audio = null; }
    bandStart();
  }

  // ---------- The band ----------
  // A quiet swing loop under the game: walking bass, brushes, a few piano
  // stabs and a muted horn that only joins every other time round. The tune
  // is the game's own. It plays whenever sound is on.
  var BEAT = 0.625, BAR = BEAT * 4;
  var BASS = [[53, 57, 60, 62], [62, 60, 57, 56], [55, 58, 62, 61], [60, 58, 55, 52],
    [53, 55, 57, 60], [62, 60, 54, 57], [55, 58, 60, 64], [65, 62, 60, 52]];
  var COMP = [[57, 60, 62], [53, 57, 60], [53, 58, 62], [52, 58, 62], [57, 60, 62], [54, 60, 64], [53, 58, 62], [57, 60, 62]];
  var HORN = [
    [[1, 69, 0.6], [1.67, 72, 0.3], [2, 74, 1.4]],
    [[0.67, 77, 0.3], [1, 74, 0.6], [2, 69, 1.6]],
    [[1, 70, 0.6], [1.67, 74, 0.3], [2, 77, 1.4]],
    [[0.67, 76, 0.3], [1, 72, 0.6], [2, 70, 0.6], [2.67, 67, 1]],
    [[1, 69, 0.6], [1.67, 72, 0.3], [2, 74, 0.6], [2.67, 77, 1.2]],
    [[1, 78, 0.6], [2, 74, 0.6], [2.67, 72, 1]],
    [[0, 70, 0.6], [0.67, 74, 0.3], [1, 79, 1], [2.67, 76, 0.3]],
    [[0, 77, 2.2]]
  ];
  var band = { on: false, timer: 0, next: 0, bar: 0, out: null, hiss: null };
  game.band = band;
  function bandNote(type, midi, t, dur, vol, cut) {
    var o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (cut ? 0.05 : 0.014));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cut) {
      var f = audio.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 1.4;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(band.out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bandBrush(t, vol) {
    var src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = band.hiss;
    f.type = 'highpass'; f.frequency.value = 5200;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(f); f.connect(g); g.connect(band.out);
    src.start(t); src.stop(t + 0.1);
  }
  function bandBar(n, t) {
    var b = n % 8, i;
    for (i = 0; i < 4; i++) bandNote('triangle', BASS[b][i], t + i * BEAT, BEAT * 0.86, 0.034, 620);
    for (i = 0; i < 4; i++) bandBrush(t + i * BEAT, i % 2 ? 0.014 : 0.008);
    bandBrush(t + 1.67 * BEAT, 0.007); bandBrush(t + 3.67 * BEAT, 0.007);
    for (i = 0; i < 3; i++) bandNote('sine', COMP[b][i], t + 1.67 * BEAT, 0.3, 0.009);
    if (Math.floor(n / 8) % 2 === 1) {
      for (i = 0; i < HORN[b].length; i++) bandNote('sawtooth', HORN[b][i][1], t + HORN[b][i][0] * BEAT, HORN[b][i][2] * BEAT, 0.02, 950);
    }
  }
  function bandTick() {
    if (!audio || !band.on) return;
    if (audio.state === 'suspended') { try { audio.resume(); } catch (e) { /* later */ } }
    if (band.next < audio.currentTime) band.next = audio.currentTime + 0.08;
    while (band.next < audio.currentTime + 0.5) { bandBar(band.bar, band.next); band.next += BAR; band.bar++; }
  }
  var MUSIC = false;   // The loop was not good enough to ship. Sound effects stay; the music waits for a rewrite.
  function bandStart() {
    if (!MUSIC || !audio || band.on || !store.sound || document.hidden) return;
    try {
      if (!band.hiss) {
        band.hiss = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate);
        var d = band.hiss.getChannelData(0), r = C.mulberry32(7);
        for (var i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
      }
      band.out = audio.createGain();
      band.out.gain.setValueAtTime(0.0001, audio.currentTime);
      band.out.gain.linearRampToValueAtTime(1, audio.currentTime + 1.2);
      band.out.connect(audio.destination);
      band.on = true;
      band.next = audio.currentTime + 0.15;
      band.timer = setInterval(bandTick, 110);
      bandTick();
    } catch (e) { band.on = false; }
  }
  function bandStop() {
    if (!band.on) return;
    band.on = false;
    clearInterval(band.timer);
    try { band.out.gain.setTargetAtTime(0.0001, audio.currentTime, 0.12); } catch (e) { /* gone already */ }
  }
  function tone(freq, to, at, dur, type, vol) {
    var t = audio.currentTime + at;
    var o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function sound(name, n) {
    if (!store.sound || !audio) return;
    try {
      if (audio.state === 'suspended') audio.resume();
      var notes = [523.25, 659.25, 783.99, 1046.5];
      if (name === 'launch') tone(196, 392, 0, 0.16, 'triangle', 0.09);
      else if (name === 'beacon') tone(notes[n - 1] || 880, notes[n - 1] || 880, 0, 0.3, 'sine', 0.12);
      else if (name === 'warp') { tone(880, 220, 0, 0.14, 'sine', 0.08); tone(220, 880, 0.1, 0.16, 'sine', 0.08); }
      else if (name === 'crash') tone(130, 46, 0, 0.26, 'sawtooth', 0.07);
      else if (name === 'lost') tone(330, 165, 0, 0.42, 'sine', 0.06);
      else if (name === 'win') {
        tone(523.25, 523.25, 0.1, 0.2, 'triangle', 0.1);
        tone(783.99, 783.99, 0.22, 0.34, 'triangle', 0.1);
      } else if (name === 'fanfare') {
        tone(523.25, 523.25, 0.1, 0.22, 'triangle', 0.1);
        tone(659.25, 659.25, 0.22, 0.22, 'triangle', 0.1);
        tone(783.99, 783.99, 0.34, 0.22, 'triangle', 0.1);
        tone(1046.5, 1046.5, 0.46, 0.6, 'triangle', 0.1);
      }
    } catch (e) { /* sound is a nicety */ }
  }
  function buzz(p) {
    if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* no haptics */ } }
  }
  function syncSound() {
    elSound.setAttribute('aria-pressed', store.sound ? 'true' : 'false');
    elSound.setAttribute('aria-label', store.sound ? 'Sound on' : 'Sound off');
  }
  elSound.addEventListener('click', function () {
    store.sound = !store.sound;
    saveStore(); syncSound();
    if (store.sound) { audioInit(); bandStart(); sound('beacon', 2); }
    else bandStop();
  });

  // ---------- Installing ----------

  var installEvent = null;
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    installEvent = ev;
  });
  $('btn-install').addEventListener('click', function () {
    if (!installEvent) return;
    installEvent.prompt();
    installEvent = null;
    $('stats-actions').hidden = true;
  });

  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && !standalone) $('help-ios').hidden = false;
  if (matchMedia('(pointer: coarse)').matches) $('help-keys').hidden = true;

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (r) { swReg = r; swAt = Date.now(); }, function () { /* offline play is optional */ });
    });
    // A new version has been fetched whole and is ready. It shows the next time the game is opened, or when the player comes back to it
    // from another app, never while somebody is looking: a page that starts again by itself looks broken.
    var hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (!hadWorker) { hadWorker = true; return; } updateReady = true; if (document.hidden) freshen(); });
  }
  var swReg, swAt;
  function freshen() { if (updateReady && homeOn && !openSheet && !flown && !film && !homeLeave && cam.mode === 'idle') location.reload(); }
  // An installed game asks the phone to keep its save when room gets short. Chrome decides by itself and asks nobody.
  if (standalone && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* then not */ });
  // A day played without a connection goes to the ranking when the connection is back.
  window.addEventListener('online', function () { if (store.name && canSend(game.rec) && game.rec.sent !== true) sendRun(); });
  // The graphics chip can drop the planets while the game is in the background; paint them again when it is back.
  window.addEventListener('flyby-sky', function () { paintBackdrop(); requestFrame(); if (homeOn) paintHome(); });

  // ---------- Go ----------

  window.addEventListener('resize', layout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { bandStop(); return; }
    if (stale) { location.reload(); return; }
    bandStart();
    if (updateReady) freshen();
    else if (swReg && Date.now() - swAt > 3600000) { swAt = Date.now(); swReg.update().catch(function () { /* no connection */ }); }
    // Left open overnight: move on to the new day's run.
    if (game.state !== 'fly' && dayKey(today()) !== game.key) {
      if (openSheet) closeSheet(true);
      var mid = !homeOn && !game.rec.done && !STAND;
      startDaily();
      if (homeOn) { fillHome(); paintHome(); }
      if (mid) toast('A new day has begun. Here are 8 new levels.', 4600);
    }
    requestFrame();
  });

  // Somebody who came over from the first address (the script at the top of index.html) sees why the name is new.
  if (window.__flybyMoved) setTimeout(function () { toast('Flyby is now called Moonerang. Your progress came along.', 5600, '', homeOn ? Math.round($('home-title').getBoundingClientRect().bottom + 14) : 0); }, 2200);      // below the name, which it talks about

  if (/[?&]thanks=flyby(&|$)/.test(location.search)) {
    store.supporter = true; saveStore();
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* the address just keeps its tail */ }
    hangarBadge();
    setTimeout(function () { toast('Thank you. The supporter set is ready under My rocket.'); }, 1400);
  }
  $('btn-opening').addEventListener('click', function () { closeSheet(true); playOpening(); });

  // ---------- Home: the station. You start here, and you dock here when the tour is done. ----------
  // ---------- How to play: four small films, painted with the game's own rocket, planets and sky ----------
  var demoBack = {}, demoRaf = 0;
  var DEMO_WORLD = { 2: [96, 54, 13], 3: [84, 62, 12] };
  var DEMO_FLY = [30, 92, 36, 44, 92, 6, 176, 38], DEMO_MISS = [30, 92, 40, 50, 70, 20, 176, 6], DEMO_NEXT = [30, 92, 50, 48, 84, 30, 126, 40];
  function bez(p, u) {
    var a = 1 - u;
    var x = a * a * a * p[0] + 3 * a * a * u * p[2] + 3 * a * u * u * p[4] + u * u * u * p[6];
    var y = a * a * a * p[1] + 3 * a * a * u * p[3] + 3 * a * u * u * p[5] + u * u * u * p[7];
    var dx = 3 * a * a * (p[2] - p[0]) + 6 * a * u * (p[4] - p[2]) + 3 * u * u * (p[6] - p[4]);
    var dy = 3 * a * a * (p[3] - p[1]) + 6 * a * u * (p[5] - p[3]) + 3 * u * u * (p[7] - p[5]);
    var l = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x: x, y: y, ux: dx / l, uy: dy / l };
  }
  // The same with the player's trail: the tin strip if they fly with the plain line.
  function bezTrail(g, e, p, u0, u1, w) {
    var id = lookNow('trail');
    if (id === 'line') { tin(g, function () { bezLine(g, p, u0, u1); }, w, lineTin()); return; }
    trailStyle(g, e, id); bezLine(g, p, u0, u1); g.setLineDash([]);
  }
  function bezLine(g, p, u0, u1) {
    g.beginPath();
    for (var s = 0; s <= 28; s++) { var q = bez(p, u0 + (u1 - u0) * s / 28); if (s) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }
    g.stroke();
  }
  function span(u, a, b) { return Math.max(0, Math.min(1, (u - a) / (b - a))); }
  // The sky behind one film, with its planet, painted once and kept.
  function demoSky(i, w, h, d) {
    var e = game.ed, key = i + '|' + e.bg + '|' + w + '|' + d + '|' + (ART.clouds ? 1 : 0);
    if (demoBack[key]) return demoBack[key];
    var c = document.createElement('canvas'), g = c.getContext('2d'), k = w / 160, W = DEMO_WORLD[i], j;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    var worlds = W ? [{ x: W[0] * k, y: W[1] * k, r: W[2] * k, kind: 2, tint: i - 2 }] : [];
    var real = !!(SPACE && SPACE.ok && SPACE.paint(g, w, h, d, worlds, 20 + i, rgb01(e.bg).map(function (x) { return x * 0.74; })));
    g.setTransform(d, 0, 0, d, 0, 0);
    if (!real) {
      g.fillStyle = e.bg; g.fillRect(0, 0, w, h);
      for (j = 0; j < 22; j++) { g.fillStyle = rgba(e.fg, j % 3 ? 0.4 : 0.8); g.beginPath(); g.arc((j * 97.3) % w, (j * 53.7) % h, 0.8, 0, Math.PI * 2); g.fill(); }
      if (W) { g.fillStyle = e.b; g.beginPath(); g.arc(W[0] * k, W[1] * k, W[2] * k, 0, Math.PI * 2); g.fill(); }
    }
    if (ART.clouds) { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.5; if (i % 2) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(ART.clouds, 0, -h * 0.6, w, h * 2.2); g.restore(); }
    if (Object.keys(demoBack).length > 12) demoBack = {};
    return (demoBack[key] = c);
  }
  var demoHit = (function () { var best = 0, bd = 1e9, s, q, dd; for (s = 0; s <= 200; s++) { q = bez(DEMO_FLY, s / 200); dd = (q.x - 105.5) * (q.x - 105.5) + (q.y - 26.7) * (q.y - 26.7); if (dd < bd) { bd = dd; best = s / 200; } } return best; }());
  function demoPad(g, e, x, y) { drawPad(g, e, x, y, 7.5, 0.8); }
  function demoRing(g, e, x, y, lit) { tinRing(g, x, y, 9, 3.6, lit); }
  var demoDraw = {
    // 1: turn the rocket, set the burn, launch
    1: function (g, e, u, now) {
      var sx = 52, sy = 72, a = -1.25 + 0.5 * easeInOut(span(u, 0.06, 0.3)), ux = Math.cos(a), uy = Math.sin(a), p = easeInOut(span(u, 0.34, 0.56));
      g.lineCap = 'round'; drawPad(g, e, sx, sy, 14, 1);
      // the burn slider, as it sits on the play screen
      g.strokeStyle = rgba(e.fg, 0.35); g.lineWidth = 3; g.beginPath(); g.moveTo(96, 92); g.lineTo(148, 92); g.stroke();
      g.strokeStyle = e.fg; g.beginPath(); g.moveTo(96, 92); g.lineTo(96 + 52 * (0.25 + 0.6 * p), 92); g.stroke();
      g.fillStyle = e.fg; g.fillRect(96 + 52 * (0.25 + 0.6 * p) - 3, 85, 6, 14);
      if (u < 0.62) {
        var L = 20 + 52 * p;
        g.strokeStyle = e.fg; g.lineWidth = 1.8; g.setLineDash([0.1, 5]); g.beginPath(); g.moveTo(sx + ux * 15, sy + uy * 15); g.lineTo(sx + ux * (15 + L), sy + uy * (15 + L)); g.stroke(); g.setLineDash([]);
        drawProbe(g, e, sx, sy, ux, uy, 1.2 + 6 * p, false, now, null, 1.2);
        if (u < 0.32) { var fx = sx - 20 + 40 * easeInOut(span(u, 0.06, 0.3)), al = Math.min(1, u / 0.05, (0.32 - u) / 0.04);
          g.fillStyle = rgba(e.fg, 0.3 * al); g.beginPath(); g.arc(fx, 96, 7, 0, Math.PI * 2); g.fill();
          g.strokeStyle = rgba(e.fg, al); g.lineWidth = 1.6; g.beginPath(); g.arc(fx, 96, 7, 0, Math.PI * 2); g.stroke(); }
      } else {
        var f = span(u, 0.62, 0.92), dd = 170 * f * (0.35 + 0.65 * f);
        if (dd > 1) tin(g, function () { g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + ux * dd, sy + uy * dd); g.stroke(); }, 3, lineTin());
        drawProbe(g, e, sx + ux * dd, sy + uy * dd, ux, uy, f < 0.4 ? 7 : 0, false, now, null, 1.2);
      }
    },
    // 2: the planet bends the path, and the rocket goes through the ring
    2: function (g, e, u, now) {
      var f = span(u, 0.08, 0.78), lit = f > demoHit, q = bez(DEMO_FLY, f);
      demoPad(g, e, 30, 92);
      g.setLineDash([]); demoRing(g, e, 105.5, 26.7, lit);
      if (f > 0.02) tin(g, function () { bezLine(g, DEMO_FLY, 0, f); }, 3, lineTin());
      if (lit) { var tr = span(u, 0.08 + demoHit * 0.7, 0.08 + demoHit * 0.7 + 0.22); if (tr < 1) ringFx(g, e, 105.5, 26.7, 9, 20, tr, lookNow('ring')); }
      if (f < 1) drawProbe(g, e, q.x, q.y, q.ux, q.uy, 0, false, now, null, 1.2);
    },
    // 3: a miss stays as a faint line, and the dotted line ahead gets longer
    3: function (g, e, u, now) {
      var f = span(u, 0.06, 0.42), q = bez(DEMO_MISS, f), grow = 0.3 + 0.7 * easeInOut(span(u, 0.52, 0.86));
      demoPad(g, e, 30, 92); demoRing(g, e, 126, 40, false);
      g.setLineDash([]); g.strokeStyle = rgba(e.fg, f < 1 ? 0.85 : 0.38); g.lineWidth = 1.5; g.lineCap = 'round'; bezLine(g, DEMO_MISS, 0, f);
      if (f < 1) drawProbe(g, e, q.x, q.y, q.ux, q.uy, 0, false, now, null, 1.2);
      else {
        g.strokeStyle = e.fg; g.lineWidth = 1.9; g.setLineDash([0.1, 4.6]); bezLine(g, DEMO_NEXT, 0.06, grow); g.setLineDash([]);
        var s0 = bez(DEMO_NEXT, 0); drawProbe(g, e, 30, 92, s0.ux, s0.uy, 0, false, now, null, 1.2);
      }
    },
    // 4: after three misses a mark shows a power that works
    4: function (g, e, u) {
      var j, kx = 52 + 52 * easeInOut(span(u, 0.62, 0.86));
      g.setLineDash([]); g.lineCap = 'round'; g.strokeStyle = e.fg; g.lineWidth = 2.6;
      for (j = 0; j < 3; j++) if (u > 0.08 + j * 0.14) { var x = 50 + j * 30; g.beginPath(); g.moveTo(x - 4, 32); g.lineTo(x + 4, 40); g.moveTo(x + 4, 32); g.lineTo(x - 4, 40); g.stroke(); }
      g.strokeStyle = rgba(e.fg, 0.3); g.lineWidth = 5; g.beginPath(); g.moveTo(28, 76); g.lineTo(132, 76); g.stroke();
      g.strokeStyle = e.fg; g.beginPath(); g.moveTo(28, 76); g.lineTo(kx, 76); g.stroke();
      if (u > 0.5) { g.fillStyle = TIN.line.c; g.fillRect(100.3, 61.8, 7.4, 28.4); g.fillStyle = onTin().c; g.fillRect(101.8, 63.3, 4.4, 25.4); }
      g.fillStyle = e.fg; g.fillRect(kx - 5, 67, 10, 18);
    }
  };
  function paintDemos(now) {
    var list = document.querySelectorAll('#sheet-help canvas[data-demo]'), e = game.ed, n;
    var u = reduceMotion ? 0.5 : (now % 5200) / 5200;
    for (n = 0; n < list.length; n++) {
      var c = list[n], i = +c.getAttribute('data-demo'), d = Math.min(window.devicePixelRatio || 1, 3), w = c.clientWidth || 160, h = Math.round(w * 104 / 160), g = c.getContext('2d'), k = w / 160;
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.drawImage(demoSky(i, w, h, d), 0, 0);
      g.setTransform(d * k, 0, 0, d * k, 0, 0);
      g.save(); g.globalAlpha = reduceMotion ? 1 : Math.min(1, u / 0.05, (1 - u) / 0.06);
      demoDraw[i](g, e, u, now);
      g.restore();
    }
  }
  function demoLoop(now) {
    demoRaf = 0;
    if (!openSheet || openSheet.id !== 'sheet-help') return;
    paintDemos(now);
    if (!reduceMotion) demoRaf = requestAnimationFrame(demoLoop);
  }
  function showHelp() { showSheet('sheet-help'); if (!demoRaf) demoRaf = requestAnimationFrame(demoLoop); }

  var elHome = $('home'), homeOn = false, homeTimer = 0;
  function mondayOf(d) { var m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }
  function prizeFor(d) {
    var m = mondayOf(d), n = PRIZES.length, wk = Math.round((Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) - Date.UTC(2026, 11, 28)) / 6048e5);
    return PRIZES[((wk % n) + n) % n];
  }
  function untilMidnight() {
    var now = today(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
    var m = Math.max(1, Math.ceil((mid - now) / 60000)), hh = Math.floor(m / 60);
    return hh ? hh + ' h ' + (m % 60) + ' min' : m + ' min';
  }
  function tomorrowLine() { var d = today(), th; d.setDate(d.getDate() + 1); th = C.themeOf(dayKey(d)); return th ? 'Tomorrow is a ' + FEATURE_LEVEL[th] + ' day.' : 'Tomorrow mixes everything.'; }
  function fillHome() {
    var rec = game.rec, done = rec.done, st = store.stats, started = rec.stage > 0 || rec.shots.length > 0, now = today();
    var stale = dayKey(now) !== game.key;
    var nth = dayNumber(stale ? now : game.date);      // a phone with a wrong clock can be before day 1
    $('home-sub').textContent = (nth > 0 ? 'Day ' + nth + ' \u00B7 ' : '') + dayLabel(stale ? now : game.date) + (TRY ? ' \u00B7 test day' : '');
    var big, dim, key;
    if (stale) { big = '8 new levels are ready'; dim = 'Yesterday is over. Today is a new set.'; key = 'Play'; }
    else if (done) {
      big = done === 'won' ? 'Done for today!' : 'No tries left today';
      dim = 'New levels in ' + untilMidnight() + '. ' + tomorrowLine();      // the tries and what was found are on the result page
      key = 'See today\u2019s result';
    } else {
      big = started ? 'Level ' + game.stage + ' of ' + STAGES : '8 new levels today';
      dim = (firstDay() && !started ? 'Fly through every ring. Planets bend your path.' : themeLine()) + (st.streak > 1 ? ' You\u2019ve played ' + st.streak + ' days in a row.' : '') + (st.bestRun ? ' Your best: ' + probesText(st.bestRun) + '.' : '');
      key = started ? 'Keep playing' : 'Play';
    }
    if (STAND) {   // a visitor at a stand: what this is, the goal, and nothing to wander off into
      $('home-sub').textContent = 'A daily gravity puzzle';
      if (done) big = done === 'won' ? 'All 3 levels done!' : 'No tries left';
      else if (!started) big = '3 levels to try';
      dim = done ? 'The full game has 8 new levels every day.' : 'Fly through every ring. Planets bend your path.';
      $('home-trip').hidden = $('home-hangar').hidden = $('home-log').hidden = true;
      $('stand-new').hidden = !(started || done);
    }
    $('home-big').textContent = big; $('home-dim').textContent = dim; $('home-play').textContent = key;
    var w = tripNow(), shown = w.next ? w.n : PLACES.length - 1;
    $('home-trip-pic').innerHTML = placeBadge(shown, w.next ? (w.lap ? store.trip.got[shown] : 0) : store.trip.got[shown]);
    $('home-trip').classList.toggle('all', !w.next);
    $('home-trip-t').textContent = w.next ? 'Next stop: ' + w.next.name : 'All 12 places reached';
    $('home-trip-s').textContent = w.next ? (w.lap ? 'Trip ' + (w.lap + 1) + ' \u00B7 ' : '') + w.have + ' of ' + w.need + ' badges' : 'Open your logbook';
    $('home-trip-bar').style.width = (w.next ? Math.round(w.have / w.need * 100) : 100) + '%';
    var nf = freshLooks().length;
    $('home-hangar').classList.toggle('fresh', nf > 0);
    $('home-hangar-n').textContent = nf ? nf + ' new' : '';
    var you = board && board.week && board.week.you;
    var quiet = firstDay();   // nobody needs a ranking or a prize before the first flight
    $('home-board').hidden = !BOARD || quiet;
    $('home-board-n').textContent = you ? 'You\u2019re ' + ordinal(you.rank) : '';
    // One line; how to win it is said on the page it opens. Gone once the paint is yours.
    var p = prizeFor(now), strip = $('home-prize'); strip.hidden = !BOARD || quiet || p.ok();
    if (!strip.hidden) {
      $('home-prize-t').textContent = 'This week\u2019s prize:';
      $('home-prize-s').textContent = 'the ' + p.name + ' paint';
      var c = $('home-prize-ship'), d = Math.min(window.devicePixelRatio || 1, 3), g = c.getContext('2d');
      c.width = 52 * d; c.height = 36 * d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, 52, 36);
      drawProbe(g, game.ed, 24, 20, 0.94, -0.34, 4, true, 0, p, 1.9);
    }
    // New words can change the height of the strip above or the text below, and with it the room for the picture.
    // Then the picture is painted again for its new place; otherwise the labels would be put by the old measurements.
    langFlush();
    var was = homeGeo && homeGeo.box, is = was && homeOn ? $('home-scene').getBoundingClientRect() : null;
    if (is && (Math.abs(is.top - was.top) > 0.5 || Math.abs(is.height - was.height) > 0.5)) paintHome(); else placePins();
  }

  // The home picture. The sky is painted once and kept; the station, the stars and a small moon move on top of it.
  var homeGeo = null, homeSkyC = document.createElement('canvas'), homeRaf = 0, homePins = [];
  var cam = { mode: 'idle', t0: 0, t1: 0, x: 0, y: 0, k: 1, open: null };
  var homeStars = (function () {
    var out = [], s = 7, i;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (i = 0; i < 34; i++) out.push({ x: r(), y: r() * 0.8, ph: r() * 6.28, sp: 0.5 + r() * 1.6, r: 0.7 + r() * 1.3 });
    return out;
  }());
  // The planet on the home screen is the place the trip is heading for next, so the screen changes as the player travels.
  // One entry for each of the twelve places, in the order of PLACES: the kind and tint the 3D painter takes (space.js, face()),
  // and a 1 where the small moon that circles the planet is left out (the Moon and Ceres have none).
  // After the last place it is the ringed gold planet the game began with.
  var HOME_WORLD = [[3, 1, 1], [3, 0], [3, 1, 1], [2, 0], [2, 1], [0, 2], [1, 0], [2, 1], [0, 0], [0, 0], [3, 1], [1, 0]];
  function homeWorld() { var hw = HOME_WORLD[tripNow().n] || [1, 0]; return { kind: hw[0], tint: hw[1], bare: !!hw[2] }; }
  function paintHome() {
    if (!homeOn || !booted) return;
    langFlush();
    var c = $('home-sky'), w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2.5), e = game.ed;
    c.width = homeSkyC.width = Math.round(w * d); c.height = homeSkyC.height = Math.round(h * d);
    var box = $('home-scene').getBoundingClientRect(), sg = homeSkyC.getContext('2d');
    // 46 px above and 48 px below the picture are kept free, so a label never sits on the rocket or the planet
    var room = box.height - 94, S = Math.max(0.4, Math.min(wide() ? 3 : w >= 700 ? 1.7 : 1.3, box.width / 400, room / 322));
    var cx = box.left + box.width * 0.385, cy = box.top + 46 + room * 0.5 - 50 * S;   // the station on the left, the rocket standing at its right, the planet below
    var planet = { x: cx - 62 * S, y: cy + 170 * S, r: 30 * S };
    var hw = homeWorld(); if (hw.kind === 1) planet.r *= 0.74;      // the line has to pass outside the ring
    var worlds = [{ x: planet.x, y: planet.y, r: planet.r, kind: hw.kind, tint: hw.tint }];
    var real = !!(SPACE && SPACE.ok && SPACE.paint(sg, w, h, d, worlds, 41, rgb01(e.bg).map(function (x) { return x * 0.74; })));
    if (real) skyWash(sg, e, 5);
    else { sg.setTransform(1, 0, 0, 1, 0, 0); sg.fillStyle = e.bg; sg.fillRect(0, 0, c.width, c.height); }
    // the next stop throws its shadow on the sky; the Moon is a little bigger than the world under it
    var moon = tripNow().n === 0 && !!ART.moon;
    sg.setTransform(d, 0, 0, d, 0, 0); castShadows(sg, [{ x: planet.x, y: planet.y, r: planet.r * (moon ? 1.16 : 1) }]);
    homeGeo = { w: w, h: h, d: d, moon: moon, S: S, cx: cx, cy: cy, planet: planet, show: room > 70, box: box,
      rocket: { x: dockWay().x * S, y: dockWay().y * S }, belly: { x: dockWay().line.x * S, y: dockWay().line.y * S }, ring: { x: -98 * S, y: -38 * S } };
    homeGeo.line = homeWay(homeGeo);
    placePins();
    drawHome(performance.now());
    homeKick();
  }
  // The three labels sit on the picture, each joined by a line to the thing you tap: the rocket, the station, the planet.
  // In German the words are swapped in after the game writes them. Anything that measures text asks for the swap first.
  function langFlush() { var L = window.FlybyLang; if (L && L.flush) L.flush(); }
  function placePins() {
    var G = homeGeo; if (!G || !homeOn) return;
    langFlush();
    var S = G.S, top = $('home-sub').getBoundingClientRect().bottom + 8, low = G.box.bottom - 8;
    function put(id, x, y, ax, to, at) {
      var el = $(id);
      if (el.hidden || !G.show) { el.style.visibility = 'hidden'; return; }
      el.style.visibility = '';
      var pw = el.offsetWidth, ph = el.offsetHeight;
      var L = Math.round(Math.max(10, Math.min(G.w - pw - 10, x - pw * ax)));
      var T = Math.round(Math.max(top, Math.min(low - ph, y - (at === 'top' ? 0 : ph))));
      var pin = { el: el, L: L, T: T, w: pw, h: ph, at: at, to: to };
      set.push(pin); return pin;
    }
    var set = [];
    homePins = [];
    var A = put('home-hangar', G.cx + 150 * S, G.cy + 146 * S, 0.5, 'rocket', 'top');   // under the rocket
    put('home-board', G.cx - 150 * S, G.cy - 92 * S, 0, 'ring');
    var B = put('home-log', G.planet.x - 6 * S, G.planet.y + G.planet.r * 1.25 + 8, 0.5, 'planet', 'top');
    // Two labels must never lie on each other, however long their words are (German runs longer than English).
    // Side by side if the screen is wide enough for both, so neither covers the rocket; otherwise the planet's label goes lower, or the rocket's moves up.
    // The planet is on the left, the rocket on the right.
    if (A && B && B.L + B.w + 8 > A.L && A.w + B.w + 28 <= G.w) { A.L = Math.min(G.w - A.w - 10, Math.max(A.L, B.L + B.w + 8)); B.L = Math.min(B.L, A.L - B.w - 8); }
    if (A && B && A.L < B.L + B.w + 8 && B.L < A.L + A.w + 8 && A.T < B.T + B.h + 8 && B.T < A.T + A.h + 8) {
      B.T = Math.min(low - B.h, Math.max(B.T, A.T + A.h + 8));
      if (B.T < A.T + A.h + 8) A.T = Math.max(top, B.T - A.h - 8);
    }
    set.forEach(function (p) {
      p.el.style.transform = 'translate(' + p.L + 'px,' + p.T + 'px)';
      homePins.push({ x: p.L + p.w / 2, y: p.at === 'top' ? p.T : p.T + p.h, to: p.to });
    });
  }
  function easeInOut(m) { return m < 0.5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) / 2; }
  // The line of the name. It comes in from the right, flies round the next stop and ends at the rocket in the dock: [x, y, how much it rides with the rocket].
  function homeWay(G) {
    var P = G.planet, S = G.S, R = 47 * S, tx = G.cx + G.belly.x, ty = G.cy + G.belly.y - 9 * S, y0 = P.y - R, y1 = P.y + R, out = [], i, q, a;
    for (i = 0; i <= 26; i++) { q = bez([G.w + 30, y1 + 26 * S, G.w - 60 * S, y1 + 26 * S, P.x + 120 * S, y1, P.x, y1], i / 26); out.push([q.x, q.y, 0]); }
    for (i = 1; i < 30; i++) { a = Math.PI * (0.5 + i / 30); out.push([P.x + Math.cos(a) * R, P.y + Math.sin(a) * R, 0]); }
    for (i = 0; i <= 26; i++) { q = bez([P.x, y0, P.x + 90 * S, y0, tx, y0 + 12 * S, tx, ty], i / 26); out.push([q.x, q.y, i / 26]); }
    return out;
  }
  // from and to run 0 to 1 along it, bob is how far the rocket has moved up or down.
  function drawHomeLine(g, G, from, to, bob) {
    var L = G.line, a = from * (L.length - 1), b = to * (L.length - 1); if (b - a < 0.5) return;
    function at(u) { var i = Math.min(L.length - 2, Math.floor(u)), f = u - i, p = L[i], q = L[i + 1], k = p[2] + (q[2] - p[2]) * f; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f + bob * k * k]; }
    var pts = [at(a)], i; for (i = Math.ceil(a + 0.01); i < b; i++) pts.push(at(i)); pts.push(at(b));
    tin(g, function () { g.beginPath(); for (var n = 0; n < pts.length; n++) { if (n) g.lineTo(pts[n][0], pts[n][1]); else g.moveTo(pts[n][0], pts[n][1]); } g.stroke(); }, 12 * G.S, lineTin());
  }
  function drawHome(now) {
    var G = homeGeo; if (!G) return;
    var g = $('home-sky').getContext('2d'), e = game.ed, tt = reduceMotion ? 0 : now / 1000, d = G.d, S = G.S, i, m = 0;
    if (cam.mode === 'in') m = easeInOut(Math.min(1, (now - cam.t0) / 1500));
    else if (cam.mode === 'held') m = 1;
    else if (cam.mode === 'out') m = 1 - easeInOut(Math.min(1, (now - cam.t0) / 700));
    var k = 1 + (cam.k - 1) * m, fx = G.w / 2 + (cam.x - G.w / 2) * m, fy = G.h / 2 + (cam.y - G.h / 2) * m;
    g.setTransform(d * k, 0, 0, d * k, d * (G.w / 2 - fx * k), d * (G.h / 2 - fy * k));
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(homeSkyC, 0, 0, G.w, G.h);
    // stars that brighten and fade, each at its own pace
    g.fillStyle = e.fg;
    for (i = 0; i < homeStars.length; i++) {
      var st = homeStars[i], a = 0.5 + 0.5 * Math.sin(tt * st.sp + st.ph), sx = st.x * G.w, sy = st.y * G.h;
      g.globalAlpha = a * a * 0.9; g.beginPath(); g.arc(sx, sy, st.r, 0, Math.PI * 2); g.fill();
      if (st.r > 1.6) { g.globalAlpha = a * a * 0.5; g.fillRect(sx - st.r * 3.2, sy - 0.4, st.r * 6.4, 0.8); g.fillRect(sx - 0.4, sy - st.r * 3.2, 0.8, st.r * 6.4); }
    }
    // a shooting star now and then
    var su = (tt % 8.5) / 0.75;
    if (!reduceMotion && su < 1) {
      var n = Math.floor(tt / 8.5), x0 = G.w * (0.15 + ((n * 37) % 60) / 100), y0 = G.h * (0.1 + ((n * 23) % 28) / 100), hx = x0 + su * 170, hy = y0 + su * 78;
      var sg2 = g.createLinearGradient(hx - 62, hy - 28, hx, hy);
      sg2.addColorStop(0, rgba(e.fg, 0)); sg2.addColorStop(1, rgba(e.fg, 0.9 * Math.sin(su * Math.PI)));
      g.globalAlpha = 1; g.strokeStyle = sg2; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx - 62, hy - 28); g.lineTo(hx, hy); g.stroke();
    }
    g.globalAlpha = 1;
    // a small moon going round the planet in the plane of its rings, just outside them; it hides while it is behind
    var P = G.planet, ma = tt * 0.42 + 1, pf = SPACE && SPACE.face ? SPACE.face({ x: P.x, y: P.y, kind: homeWorld().kind, tint: homeWorld().tint }) : { tilt: 0.18, inc: 0.36 };
    var mct = Math.cos(pf.tilt), mst = Math.sin(pf.tilt), msi = Math.sin(pf.inc), mo = P.r * 2.45;
    var mx = P.x + mo * (Math.cos(ma) * mct + Math.sin(ma) * mst * msi), my = P.y - mo * (Math.cos(ma) * mst - Math.sin(ma) * mct * msi);
    if (G.show && !homeWorld().bare && !(Math.sin(ma) < 0 && (mx - P.x) * (mx - P.x) + (my - P.y) * (my - P.y) < P.r * P.r * 1.1)) {
      var mr = P.r * 0.15 * (1 + 0.15 * Math.sin(ma)), mg = g.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, 0, mx, my, mr);
      mg.addColorStop(0, e.fg); mg.addColorStop(1, rgba(e.ink, 0.95));
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
    }
    // the line, and the tin Moon while that is the next stop. When Play is pressed the rocket pulls the line in before it leaves.
    if (G.show && !film) {
      var inn = homeLeave && !reduceMotion ? easeInOut(span(now, homeLeave.t0, homeLeave.t0 + LEAVE_B)) : 0, grow = reduceMotion ? 1 : 1 - Math.pow(1 - span(now, homeLineT0, homeLineT0 + 1100), 3);
      if (inn < 1) drawHomeLine(g, G, inn, grow, Math.sin(tt * 0.9) * 5 * S);
    }
    if (G.show && G.moon) { var mo2 = G.planet.r * 1.16; g.drawImage(ART.moon, G.planet.x - mo2, G.planet.y - mo2, mo2 * 2, mo2 * 2); }
    // the station rides up and down a little, with the rocket parked on its ring
    var by = Math.sin(tt * 0.9) * 5 * S, br = Math.sin(tt * 0.55 + 1) * 0.012, ca = Math.cos(br), sa = Math.sin(br);
    // Play was pressed: the tunnel lets go, the rocket floats sideways off it, the engine lights and it leaves upwards.
    var lv = homeLeave ? now - homeLeave.t0 : -1, lopen = 0;
    if (film && film.dock) lopen = 1;                                       // open while the rocket comes in at the end of the opening film
    else if (lv >= 0) lopen = Math.min(1, lv / LEAVE_A);
    else if (homeShutT0) { lopen = 1 - Math.min(1, (now - homeShutT0) / 380); if (lopen <= 0) homeShutT0 = 0; }
    if (G.show) { g.save(); g.translate(G.cx, G.cy + by); g.rotate(br); g.scale(S, S); drawStation(g, e, homeNoRocket || lv >= LEAVE_A - 60, lopen); g.restore(); }
    if (G.show && film && film.dock) filmDock(g, now);
    if (G.show && lv >= LEAVE_A - 60) {
      var up = easeInOut(Math.min(1, (lv - LEAVE_A + 60) / (LEAVE_B - LEAVE_A + 60))), go = Math.max(0, (lv - LEAVE_B) / (LEAVE_MS - LEAVE_B));
      var far = G.cy + 420 * S, run = go * go * far, off = up * 13 * S, sway = Math.sin(lv / 260) * 1.2 * S * (1 - go), lean = go * go * go * 70 * S;
      var lx = G.cx + G.rocket.x - DOCK.uy * (off + lean) + DOCK.ux * run + sway, ly = G.cy + by + G.rocket.y + DOCK.ux * (off + lean) + DOCK.uy * run;
      var lvx = DOCK.ux * 2 * go * far + 3 * go * go * 70 * S, lvy = DOCK.uy * 2 * go * far, ll = Math.sqrt(lvx * lvx + lvy * lvy), hx = DOCK.ux, hy = DOCK.uy;
      var W = dockWay();
      if (go > 0.06 && ll > 1) { hx = lvx / ll; hy = lvy / ll; }
      drawDocked(g, e, W, lx, ly, hx, hy, go > 0 ? 0.5 + Math.min(1, go * 5) * 1.3 + go * 1.4 : 0, now, W.k * S);
    }
    // the lines from each label to its thing
    if (G.show && m < 1 && !film && !homeLeave) {
      g.strokeStyle = e.fg; g.fillStyle = e.fg; g.lineWidth = 1.5; g.lineCap = 'round'; g.globalAlpha = 0.85 * (1 - m) * Math.min(1, (now - homeLineT0) / 400);
      for (i = 0; i < homePins.length; i++) {
        var pin = homePins[i], ex, ey, q;
        if (pin.to === 'planet') { ex = P.x - 4 * S; ey = P.y + P.r + 5 * S; }
        else {
          q = pin.to === 'rocket' ? G.belly : G[pin.to];   // the line comes up from the label to the rocket's belly
          ex = G.cx + q.x * ca - q.y * sa; ey = G.cy + by + q.x * sa + q.y * ca;
        }
        g.beginPath(); g.moveTo(pin.x, pin.y); g.lineTo(ex, ey); g.stroke();
        g.beginPath(); g.arc(ex, ey, 2.6, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  function homeLoop(now) {
    homeRaf = 0;
    if (!homeOn) return;
    if (cam.mode === 'in' && now - cam.t0 >= 1500) { cam.mode = 'held'; cam.t1 = now; cam.open(); }
    else if (cam.mode === 'held' && !openSheet && now - cam.t1 > 250) { cam.mode = 'out'; cam.t0 = now; }
    else if (cam.mode === 'out' && now - cam.t0 >= 700) { var go = cam.next; cam.next = null; cam.mode = 'idle'; elHome.classList.remove('going'); if (go) homeGo(go[0], go[1], go[2]); }
    if (!openSheet || cam.mode === 'in' || cam.mode === 'out') drawHome(now);
    if (!reduceMotion || cam.mode !== 'idle') homeRaf = requestAnimationFrame(homeLoop);
  }
  function homeKick() { if (!homeRaf && homeOn) homeRaf = requestAnimationFrame(homeLoop); }
  // A tap on a label flies the view to that thing for a second and a half, and then its page opens.
  function homeGo(to, k, open) {
    if (cam.mode === 'out' || (cam.mode === 'held' && !openSheet)) { cam.next = [to, k, open]; return; }      // still coming back from the last page: this tap waits for it and is not lost
    if (cam.mode !== 'idle') return;
    var G = homeGeo;
    if (reduceMotion || !G || !G.show) { open(); return; }
    var p = to === 'planet' ? G.planet : (to === 'rocket' ? { x: G.cx + G.rocket.x, y: G.cy + G.rocket.y } : { x: G.cx - 10 * G.S, y: G.cy });
    cam = { mode: 'in', t0: performance.now(), t1: 0, x: p.x, y: p.y, k: k, open: open };
    elHome.classList.add('going'); homeKick();
  }
  var updateReady = false;
  function showHome() {
    homeOn = true; elHome.hidden = false;
    document.querySelector('.top').inert = document.querySelector('.bottom').inert = true;
    calm(); setTimeout(backSync, 0);
    fillHome(); paintHome();
    clearInterval(homeTimer); homeTimer = setInterval(fillHome, 20000);
    if (BOARD && store.id && !board) loadBoard();
  }
  function hideHome() {
    homeOn = false; elHome.hidden = true; clearInterval(homeTimer); calm(); backSync();
    cam.mode = 'idle'; cam.next = null; elHome.classList.remove('going');
    document.querySelector('.top').inert = document.querySelector('.bottom').inert = false;
    requestFrame();
    if (game.state === 'aim') arriveDue();                     // the app was closed between reaching a place and the next level
  }
  // Last week's place on the board, asked once a week: the top 10 take that week's paint.
  function checkPrize() {
    if (!BOARD || !store.id) return;
    var sun = mondayOf(today()); sun.setDate(sun.getDate() - 1);
    var k = dayKey(sun);
    if (store.prizeSeen === k) return;
    boardCall('/board', { day: k, id: store.id }).then(function (b) {
      var you = b && b.week && b.week.you, p = prizeFor(sun);
      store.prizeSeen = k;
      if (you && you.rank <= 10 && !p.ok()) {
        store.prizes = store.prizes || []; store.prizes.push(p.id);
        toast('You finished ' + ordinal(you.rank) + ' last week. The ' + p.name + ' paint is yours.');
      }
      saveStore(); hangarBadge(); if (homeOn) fillHome();
    }, function () { /* asked again next time */ });
  }
  $('home-play').addEventListener('click', function () {
    if (dayKey(today()) !== game.key) { location.reload(); return; }
    if (game.rec.done) { endDay(false); return; }
    if (homeLeave) { leaveDone(); return; }                    // a second press skips the rest
    if (reduceMotion || !homeGeo || !homeGeo.show || !stationOk || cam.mode !== 'idle') { hideHome(); return; }
    // The rocket leaves the station first, and then the level opens.
    homeLeave = { t0: performance.now() }; elHome.classList.add('leaving'); homeKick();
    homeLeave.fire = setTimeout(function () { sound('launch'); }, LEAVE_B);
    homeLeave.end = setTimeout(leaveDone, LEAVE_MS);
  });
  function leaveDone() {
    if (!homeLeave) return;
    clearTimeout(homeLeave.fire); clearTimeout(homeLeave.end);
    homeLeave = null; elHome.classList.remove('leaving'); hideHome();
  }
  $('home-hangar').addEventListener('click', function () { homeGo('rocket', 3.3, showHangar); });
  $('home-board').addEventListener('click', function () { homeGo('station', 2.1, showBoard); });
  $('home-log').addEventListener('click', function () { homeGo('planet', 4.2, showStats); });
  // The things in the picture open as well, not only their labels: the planet opens its own page, the rocket My rocket.
  elHome.addEventListener('click', function (ev) {
    var G = homeGeo; if (STAND || !G || !G.show || (ev.target.closest && ev.target.closest('button, a'))) return;
    var far = function (x, y) { return Math.sqrt((ev.clientX - x) * (ev.clientX - x) + (ev.clientY - y) * (ev.clientY - y)); };
    if (far(G.planet.x, G.planet.y) < Math.max(34, G.planet.r * 1.5)) { buzz(8); homeGo('planet', 4.2, function () { var n = tripNow(); showStats(); if (n.next) showPlace(n.n); else logTab('trip'); }); }
    else if (far(G.cx + G.rocket.x, G.cy + G.rocket.y) < 46 * G.S) { buzz(8); homeGo('rocket', 3.3, showHangar); }
  });
  $('home-help').addEventListener('click', function () { showHelp(); });
  $('home-prize').addEventListener('click', function () { homeGo('station', 2.1, function () { boardWhich = 'week'; showBoard(); }); });
  window.addEventListener('resize', function () { if (homeOn) paintHome(); });
  // The words under the picture can change height after it was measured: the German text is swapped in a moment later
  // and may take one more line, and the font can arrive late. So the picture is laid out again whenever its room changes.
  if (window.ResizeObserver) {
    new window.ResizeObserver(function () {
      var G = homeGeo; if (!homeOn || !G) return;
      var b = $('home-scene').getBoundingClientRect();
      if (Math.abs(b.height - G.box.height) > 0.5 || Math.abs(b.top - G.box.top) > 0.5 || Math.abs(b.width - G.box.width) > 0.5) paintHome();
    }).observe($('home-scene'));
  }

  // For testers: opening the game with ?reset in the address clears today's run, so it can be flown again.
  if (/[?&]reset(=|&|$)/.test(location.search)) {
    delete store.days[dayKey(today())]; saveStore();
    try { history.replaceState(null, '', location.pathname + (TRY ? '?try=' + TRY : '')); } catch (e) { /* the address just keeps its tail */ }
  }
  if (STAND) {
    document.body.classList.add('stand');
    // The language the stand was set up in. A visitor may switch; the next game goes back to this one.
    try { if (!sessionStorage.getItem('flyby.stand.lang')) sessionStorage.setItem('flyby.stand.lang', (window.FlybyLang && window.FlybyLang.lang) || 'en'); } catch (e) { /* then it stays in the language it is in */ }
    var standLast = Date.now(), standTouched = !!window.FlybyLang && window.FlybyLang.lang !== standLang();
    ['pointerdown', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, function () { standLast = Date.now(); standTouched = true; standLeft = STAND_END; }, true);
    });
    // Nobody has touched it for a while: the visitor has left, so the next one gets a fresh start.
    // An untouched start screen is left alone, except when the day has changed under it.
    setInterval(function () {
      if (openSheet === $('sheet-stand')) return;                       // the end screen counts down by itself
      if (game.state === 'fly') { standLast = Date.now(); return; }
      if (standTouched ? Date.now() - standLast > STAND_IDLE * 1000 : dayKey(today()) !== game.key) standReset();
    }, 5000);
    // Keep the stand's screen on. A page may ask for this while it is showing; the browser drops it when the page is hidden, so ask again then.
    var standWake = function () {
      try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(function () { /* the tablet's own settings decide then */ }); } catch (e) { /* no wake lock in this browser */ }
    };
    standWake(); document.addEventListener('visibilitychange', standWake);
    $('stand-new').addEventListener('click', standReset);
    $('stand-next').addEventListener('click', standReset);
  }
  syncSound();
  startDaily();
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  // ---------- The opening: one flight in four shots. Turn, burn and launch, a planet bends the path,
  // the rocket goes through a ring, and the station catches it. The last shot is the home screen itself. A tap skips it. ----------
  var elOpen = $('opening'), elSay = $('opening-say'), film = null;
  var FILM_A = 1300, FILM_B = 3600, FILM_C = 4800, FILM_D = 6300;
  function filmSky(i, w, h, d, worlds, ed) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), e = ed || game.ed;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    var real = !!(SPACE && SPACE.ok && SPACE.paint(g, w, h, d, worlds, 60 + i * 7, rgb01(e.bg).map(function (x) { return x * 0.74; })));
    if (real) skyWash(g, e, 2 + i);
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = e.bg; g.fillRect(0, 0, c.width, c.height); }
    return c;
  }
  function playOpening() {
    if (film || reduceMotion || !elOpen) return;
    if (!homeOn) showHome();
    var w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2), c = $('opening-film');
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    var planet = { x: w * 0.56, y: h * 0.5, r: Math.min(w * 0.14, h * 0.09) };
    film = { w: w, h: h, d: d, t0: 0, born: performance.now(), rang: {}, planet: planet, sky: [
      filmSky(0, w, h, d, []),
      filmSky(1, w, h, d, [{ x: planet.x, y: planet.y, r: planet.r, kind: homeWorld().kind, tint: homeWorld().tint }]),
      filmSky(2, w, h, d, [{ x: w * 0.17, y: h * 0.17, r: Math.min(w, h) * 0.06, kind: 2, tint: 1 }])
    ] };
    homeNoRocket = true; elHome.classList.add('going');
    elOpen.hidden = false; elOpen.classList.remove('late'); elSay.style.opacity = 0;
    requestAnimationFrame(filmLoop);
  }
  function endOpening() {
    if (!film) return;
    film = null; homeNoRocket = false; homeLineT0 = performance.now(); homeShutT0 = homeLineT0;
    if (cam.mode === 'idle') elHome.classList.remove('going');
    elOpen.hidden = true;
    if (homeOn) homeKick();
  }
  // The last shot, drawn into the home picture over the station: the rocket comes up from below and stops beside the ring, where the tunnel locks on.
  function filmDock(g, now) {
    var W = dockWay(), F = film, G = homeGeo, e = game.ed, S = G.S, w = F.w, h = F.h, K = Math.min(w, h) / 390, t = now - F.t0;
    var tt = now / 1000, bob = Math.sin(tt * 0.9) * 5 * S, br = Math.sin(tt * 0.55 + 1) * 0.012, ca = Math.cos(br), sa = Math.sin(br);
    var Tx = G.cx + G.rocket.x * ca - G.rocket.y * sa, Ty = G.cy + bob + G.rocket.x * sa + G.rocket.y * ca, dx = W.ux * ca - W.uy * sa, dy = W.ux * sa + W.uy * ca;
    var f4 = 1 - Math.pow(1 - span(t, FILM_C, FILM_D), 2.4);
    var P4 = [w * 0.3, h * 1.12, w * 0.55, h * 0.9, Tx - dx * 140 * K, Ty - dy * 140 * K, Tx, Ty], q = bez(P4, f4);
    g.save(); g.lineCap = 'round'; g.setLineDash([]);
    g.strokeStyle = rgba(e.fg, 0.8 * (1 - f4)); g.lineWidth = 2.6; if (f4 < 1) bezTrail(g, e, P4, Math.max(0, f4 - 0.45 * (1 - f4)), f4, 9 * K);
    g.restore();
    drawDocked(g, e, W, q.x, q.y, f4 > 0.985 ? dx : q.ux, f4 > 0.985 ? dy : q.uy, 0, now, (3.4 * K) + (W.k * S - 3.4 * K) * f4);
  }
  function filmSay(text, a) {
    if (elSay.textContent !== text) elSay.textContent = text;
    elSay.style.opacity = a.toFixed(3);
    elSay.style.transform = 'translateY(' + ((1 - a) * 10).toFixed(1) + 'px)';
  }
  function filmLoop(now) {
    if (!film) return;
    var F = film, g = $('opening-film').getContext('2d'), e = game.ed, w = F.w, h = F.h, d = F.d, K = Math.min(w, h) / 390, q, u;
    // the film waits for the painted rocket and station, but not for long
    if (!F.t0 && ((ART.rocket && stationOk && homeGeo) || now - F.born > 2500)) F.t0 = now;
    var t = F.t0 ? now - F.t0 : 0;
    g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.lineCap = 'round';
    if (t < FILM_A) {
      // 1: the rocket turns on its pad, the boosters build up, and it goes
      g.drawImage(F.sky[0], 0, 0, w, h);
      var sx = w * 0.3, sy = h * 0.74, a1 = -1.45 + 0.52 * easeInOut(span(t, 120, 620)), ux = Math.cos(a1), uy = Math.sin(a1);
      var pw = easeInOut(span(t, 520, 900)), go = span(t, 900, FILM_A), dd = go * go * h * 0.8;
      drawPad(g, e, sx, sy, 54 * K, 1.4);
      if (!go) {
        var L = (60 + 150 * pw) * K;
        g.strokeStyle = e.fg; g.lineWidth = 2.6; g.setLineDash([0.1, 9]); g.beginPath(); g.moveTo(sx + ux * 60 * K, sy + uy * 60 * K); g.lineTo(sx + ux * (60 * K + L), sy + uy * (60 * K + L)); g.stroke(); g.setLineDash([]);
        drawProbe(g, e, sx, sy, ux, uy, 1.2 + 7 * pw, true, now, null, 5 * K);
      } else {
        if (!F.rang.a) { F.rang.a = 1; sound('launch'); }
        g.strokeStyle = rgba(e.fg, 0.85); g.lineWidth = 2.6; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + ux * dd, sy + uy * dd); g.stroke();
        drawProbe(g, e, sx + ux * dd, sy + uy * dd, ux, uy, 8, true, now, null, 5 * K);
      }
      filmSay('', 0);
    } else if (t < FILM_B) {
      // 2: the planet bends the path. The engine is off, as it is in the game.
      g.drawImage(F.sky[1], 0, 0, w, h);
      var P = [-0.12 * w, 1.02 * h, 0.1 * w, 0.45 * h, 0.42 * w, 0.2 * h, 1.22 * w, 0.4 * h], f = span(t, FILM_A, FILM_B);
      u = 0.25 * easeInOut(f) + 0.75 * f; q = bez(P, u);
      g.strokeStyle = rgba(e.fg, 0.2); g.lineWidth = 1.2; g.beginPath(); g.arc(F.planet.x, F.planet.y, F.planet.r * 2.1, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = rgba(e.fg, 0.12); g.beginPath(); g.arc(F.planet.x, F.planet.y, F.planet.r * 3, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = e.fg; g.lineWidth = 2.8; bezTrail(g, e, P, 0, u, 10 * K);
      drawProbe(g, e, q.x, q.y, q.ux, q.uy, 0, true, now, null, 2.8 * K);
      filmSay('Planets bend your path.', Math.min(span(t, FILM_A + 250, FILM_A + 600), 1 - span(t, FILM_B - 380, FILM_B - 60)));
    } else if (t < FILM_C || !homeGeo || !homeGeo.show) {
      if (t >= FILM_C) { endOpening(); return; }
      // 3: through the ring
      g.drawImage(F.sky[2], 0, 0, w, h);
      var ax = -0.15 * w, ay = 0.8 * h, bx = 1.15 * w, by = 0.04 * h, hit = FILM_B + (FILM_C - FILM_B) * 0.5, f3 = span(t, FILM_B, FILM_C);
      var qx = (ax + bx) / 2, qy = (ay + by) / 2, R = Math.min(w * 0.13, h * 0.075), ll = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), vx = (bx - ax) / ll, vy = (by - ay) / ll;
      var rx3 = ax + (bx - ax) * f3, ry3 = ay + (by - ay) * f3, lit = t >= hit;
      g.strokeStyle = e.fg; g.lineWidth = 2.8; bezTrail(g, e, [ax, ay, ax + (rx3 - ax) / 3, ay + (ry3 - ay) / 3, ax + (rx3 - ax) * 2 / 3, ay + (ry3 - ay) * 2 / 3, rx3, ry3], 0, 1, 12 * K);
      tinRing(g, qx, qy, R, R * 0.3, lit);
      if (lit) {
        if (!F.rang.c) { F.rang.c = 1; sound('beacon', 3); }
        var tr = span(t, hit, hit + 620); if (tr < 1) ringFx(g, e, qx, qy, R, R * 2.4, tr, lookNow('ring'));
      }
      drawProbe(g, e, rx3, ry3, vx, vy, 0, true, now, null, 3.4 * K);
      filmSay('Fly through every ring.', Math.min(span(t, FILM_B + 120, FILM_B + 420), 1 - span(t, FILM_C - 330, FILM_C - 50)));
    } else if (t < FILM_D) {
      // 4: the picture underneath is the home screen. It draws the rocket flying in (see filmDock), behind the station.
      elOpen.classList.add('late'); filmSay('', 0);
      g.clearRect(0, 0, w, h);
      F.dock = true;
    } else {
      // caught: from here the home screen carries on by itself
      if (!F.rang.d) sound('beacon', 1);
      endOpening(); return;
    }
    requestAnimationFrame(filmLoop);
  }
  if (elOpen) elOpen.addEventListener('pointerdown', endOpening);

  // ---------- The ending: past the last place, the rocket catches up with Voyager 1 ----------
  // Why: the trip had twelve places and then simply stopped. A journey needs an arrival. Voyager 1 really is
  // out there, past the edge of the Sun's reach, still flying and still calling home, so that is what waits.
  // The film plays once, the first time the game is on a quiet screen after the last place was reached.
  // It gives the Golden record paint and can be watched again from the album.
  var elEnd = $('ending'), elEndSay = $('ending-say'), endFilm = null;
  var END_A = 3800, END_B = 7800, END_C = 12600;
  // Voyager 1 is the owner's painted tin model (art/voyager.webp, cut out of its black ground with tools/cut-black.cjs).
  // x, y is the middle of its body. Until the picture has loaded, or if it never does, a light line drawing stands in:
  // the big dish, the long boom, the power unit, the gold record.
  var voyArt = new Image(), voyOk = false;
  voyArt.onload = function () { voyOk = true; if (openSheet && openSheet.id === 'sheet-stats' && !$('trip-view').hidden) paintAlbum(); };
  voyArt.src = 'art/voyager.webp';
  function drawVoyager(g, e, x, y, k, tt) {
    var gold = '#E9BC4A', bob = Math.sin(tt * 0.5) * 0.03;
    g.save(); g.translate(x, y); g.rotate(voyOk ? bob : -0.22 + bob); g.scale(k, k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    var glow = g.createRadialGradient(0, 0, 4, 0, 0, 150);
    glow.addColorStop(0, 'rgba(255, 226, 150, 0.30)'); glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
    g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.fill();
    if (voyOk) {
      // 270 units wide; the body's middle lies 62% across and 48% down the picture
      var vw = 270, vh = vw * voyArt.naturalHeight / voyArt.naturalWidth;
      g.imageSmoothingQuality = 'high';
      g.drawImage(voyArt, -0.622 * vw, -0.48 * vh, vw, vh);
      g.restore(); return;
    }
    // the long boom: a light lattice, three times as long as the dish is wide
    g.strokeStyle = rgba(e.fg, 0.9); g.lineWidth = 1.3;
    var i, bx = -150, by = 58;
    g.beginPath(); g.moveTo(-14, 12); g.lineTo(bx, by); g.moveTo(-10, 20); g.lineTo(bx, by);
    for (i = 1; i < 9; i++) { var u = i / 9, v = (i + 0.5) / 9; g.moveTo(-14 + (bx + 14) * u, 12 + (by - 12) * u); g.lineTo(-10 + (bx + 10) * v, 20 + (by - 20) * v); }
    g.stroke();
    // the power unit on its arm, and the instruments opposite
    g.lineWidth = 3.2; g.beginPath(); g.moveTo(10, 18); g.lineTo(62, 52); g.stroke();
    g.fillStyle = rgba(e.fg, 0.95);
    for (i = 0; i < 3; i++) { g.save(); g.translate(40 + i * 15, 38 + i * 10); g.rotate(0.58); g.fillRect(-7, -5, 13, 10); g.restore(); }
    g.lineWidth = 2.4; g.beginPath(); g.moveTo(-6, 16); g.lineTo(-46, 46); g.stroke();
    g.fillRect(-58, 40, 16, 12);
    // two thin aerials
    g.lineWidth = 1; g.strokeStyle = rgba(e.fg, 0.7);
    g.beginPath(); g.moveTo(4, 22); g.lineTo(44, 104); g.moveTo(-2, 22); g.lineTo(-50, 96); g.stroke();
    // the body, with the gold record on its side
    g.fillStyle = e.ink; g.strokeStyle = e.fg; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-22, 8); g.lineTo(22, 8); g.lineTo(17, 26); g.lineTo(-17, 26); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = gold; g.beginPath(); g.arc(0, 17, 6.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(90, 60, 10, 0.7)'; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 17, 3.6, 0, Math.PI * 2); g.stroke();
    // the dish, seen a little from below
    g.fillStyle = e.fg; g.beginPath(); g.ellipse(0, -4, 52, 19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(20, 22, 60, 0.16)'; g.beginPath(); g.ellipse(0, -1, 44, 13, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = e.fg; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-18, -8); g.lineTo(0, -34); g.lineTo(18, -8); g.stroke();
    g.fillStyle = gold; g.beginPath(); g.arc(0, -35, 4, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function endSay(text, a) {
    if (elEndSay.textContent !== text) elEndSay.textContent = text;
    elEndSay.style.opacity = a.toFixed(3);
    elEndSay.style.transform = 'translateY(' + ((1 - a) * 10).toFixed(1) + 'px)';
  }
  function endCard() {
    var c = $('ending-prize-pic'), d = Math.min(window.devicePixelRatio || 1, 3), g = c.getContext('2d'), paint = byId(PAINTS, 'record');
    c.width = 88 * d; c.height = 68 * d; g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = game.ed.bg; g.fillRect(0, 0, 88, 68);
    drawProbe(g, game.ed, 40, 38, 0.94, -0.34, 4, true, 0, paint, 2.9);
    $('ending-next').textContent = 'Trip ' + ((store.trip.lap || 1) + 1) + ' has started. Fly to each place again for a better rim.';
    $('ending-card').hidden = false; elEnd.classList.add('late');
    setTimeout(function () { try { $('ending-go').focus({ preventScroll: true }); } catch (err) { /* no focus, no harm */ } }, 60);
  }
  function playEnding() {
    if (endFilm || !elEnd) return;
    var w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2), c = $('ending-film');
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    endFilm = { w: w, h: h, d: d, t0: performance.now(), rang: {}, sky: filmSky(5, w, h, d, []), card: false };
    if (!store.trip.end) { store.trip.end = dayKey(new Date()); tripCount(); saveStore(); hangarBadge(); }
    $('ending-card').hidden = true; elEnd.classList.remove('late'); elEnd.hidden = false; elEndSay.style.opacity = 0;
    if (reduceMotion) endFilm.t0 -= END_C + 2000;
    requestAnimationFrame(endLoop);
  }
  function closeEnding() {
    if (!endFilm) return;
    endFilm = null; elEnd.hidden = true;
    if (homeOn) { fillHome(); paintHome(); }
    if (openSheet && openSheet.id === 'sheet-stats' && !$('trip-view').hidden) paintAlbum();
  }
  function endLoop(now) {
    if (!endFilm) return;
    var F = endFilm, g = $('ending-film').getContext('2d'), e = game.ed, w = F.w, h = F.h, d = F.d, K = Math.min(w, h) / 390, t = now - F.t0, tt = now / 1000, i;
    g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.lineCap = 'round';
    // far out the sky is the same sky, only quieter: it is dimmed while the rocket is alone and warms up again at the end
    var warm = easeInOut(span(t, END_B, END_B + 1800));
    g.drawImage(F.sky, 0, 0, w, h);
    g.fillStyle = 'rgba(6, 6, 30, ' + (0.42 * (1 - warm)).toFixed(3) + ')'; g.fillRect(0, 0, w, h);
    // where the call comes from, then where Voyager is
    // the card at the end fills the lower part of the screen, so the whole film is staged in the room above it
    var side = wide(), ay = side ? h * 0.86 : Math.max(h * 0.42, h - 330);
    if (side) w = Math.max(w * 0.5, w - 500);      // from here on w is the room the film has
    var vx = w * 0.62, vy = ay * 0.5;
    if (t < END_B) {
      // 1: alone. The rocket drifts with its engine off, as it does in every level.
      var f1 = span(t, 0, END_B), rx = -0.1 * w + f1 * 0.52 * w, ry = ay * (1 - 0.12 * f1), ux = 0.98, uy = -0.19;
      g.strokeStyle = rgba(e.fg, 0.5); g.lineWidth = 2.4; trailStyle(g, e, lookNow('trail'));
      g.beginPath(); g.moveTo(rx - ux * 120 * K, ry - uy * 120 * K); g.lineTo(rx, ry); g.stroke(); g.setLineDash([]);
      drawProbe(g, e, rx, ry, ux, uy, 0, true, now, null, 2.6 * K);
      if (t < END_A) endSay('Past the edge, there is almost nothing.', Math.min(span(t, 500, 1100), 1 - span(t, END_A - 500, END_A - 80)));
      else {
        // 2: a call. Rings spread from a point far ahead, like the ring a level's goal sends out.
        if (!F.rang.a) { F.rang.a = 1; sound('beacon', 1); }
        if (!F.rang.b && t > END_A + 1500) { F.rang.b = 1; sound('beacon', 2); }
        for (i = 0; i < 3; i++) {
          var ph = ((t - END_A) / 1500 - i * 0.33) % 1; if (ph < 0) continue;
          g.strokeStyle = rgba('#FFE39A', 0.75 * (1 - ph)); g.lineWidth = 2; g.beginPath(); g.arc(vx, vy, (6 + ph * 70) * K, 0, Math.PI * 2); g.stroke();
        }
        g.fillStyle = '#FFE39A'; g.beginPath(); g.arc(vx, vy, 2.6 * K, 0, Math.PI * 2); g.fill();
        endSay('But something out here is still calling home.', Math.min(span(t, END_A + 300, END_A + 900), 1 - span(t, END_B - 500, END_B - 80)));
      }
    } else {
      // 3: Voyager grows out of the point of light, and the rocket comes up beside it
      if (!F.rang.c) { F.rang.c = 1; sound('beacon', 3); }
      var f3 = easeInOut(span(t, END_B, END_B + 2600)), grow = 0.12 + 0.88 * f3, vk = (side ? Math.min(1.25 * K, w / 330, ay / 260) : Math.min(1.25, w / 330, ay / 300) * K) * grow;
      drawVoyager(g, e, vx, vy + Math.sin(tt * 0.7) * 4 * K, vk, tt);
      var f4 = 1 - Math.pow(1 - span(t, END_B + 400, END_B + 3600), 2.2);
      var qx = (0.42 - 0.13 * f4) * w, qy = ay * (0.88 - 0.03 * f4) + Math.sin(f4 * Math.PI) * 0.03 * ay + Math.sin(tt * 0.8 + 1) * 4 * K * f4;
      drawProbe(g, e, qx, qy, 0.9, -0.44, 0, true, now, null, (2.6 + 1.2 * f4) * K);
      if (t < END_C) endSay('Voyager 1. Flying since 1977.', Math.min(span(t, END_B + 1300, END_B + 1900), 1 - span(t, END_C - 500, END_C - 80)));
      else { endSay('', 0); if (!F.card) { F.card = true; endCard(); } }
    }
    requestAnimationFrame(endLoop);
  }
  if (elEnd) {
    // a tap during the film goes straight to the last picture and its card; the card itself closes with its key
    elEnd.addEventListener('pointerdown', function (ev) {
      if (!endFilm || endFilm.card || (ev.target.closest && ev.target.closest('.ending-card'))) return;
      endFilm.t0 = performance.now() - END_C - 400;
    });
    $('ending-go').addEventListener('click', closeEnding);
  }
  // Plays the ending when it is due and nothing else is going on. Asked for after a result opens and on the home screen.
  function maybeEnding() {
    if (!endingDue() || endFilm || film || flown || game.state === 'fly' || cam.mode !== 'idle') return false;
    playEnding(); return true;
  }
  setInterval(function () { if (endingDue() && !document.hidden && (homeOn || (openSheet && openSheet.id === 'sheet-result')) && !(elOpen && !elOpen.hidden)) maybeEnding(); }, 1200);

  // ---------- The Logbook: My sky ----------
  // Every day played lights one real constellation (stars.js). The levels cleared light its stars, a first try turns them red, and on a
  // day that ran out of tries the rest stays dark. There are 88; after that they come round again and every star keeps its best result.
  // With each day goes its flight, one line, which can be flown again. The save only holds the last 45 days and an old launch means
  // nothing once the level maker has changed, so the finished line itself is kept, packed by the worker to about 1,300 letters a day.
  // It has a place of its own in the phone's storage: if that is ever full or damaged, the game and its save are not touched by it.
  var SKY = window.FlybySky || [], FLIGHTS_KEY = 'flyby.flights' + (TRY ? '.try' : ''), FLIGHTS_MOST = 1000, flights = {}, flightsBusy = '', flightsTried = {}, skyTurn = 0, skyNow = '', skyUrl = '';
  if (!STAND) try { var fl0 = JSON.parse(localStorage.getItem(FLIGHTS_KEY)); if (fl0 && fl0.d && typeof fl0.d === 'object' && !Array.isArray(fl0.d)) flights = fl0.d; } catch (e) { flights = {}; }
  function keyDate(k) { var m = k.split('-'); return new Date(+m[0], +m[1] - 1, +m[2]); }
  function flightDays() { return Object.keys(flights).filter(function (k) { var f = flights[k]; return /^\d{4}-\d\d-\d\d$/.test(k) && f && f.v === 1 && Array.isArray(f.t) && Array.isArray(f.s); }).sort().reverse(); }
  function flightSave() { try { localStorage.setItem(FLIGHTS_KEY, JSON.stringify({ v: 1, d: flights })); } catch (e) { /* no room left: it is there until the game closes */ } }
  function flightKeep(day, k) {
    if (flights[day] && flights[day].c) k.c = flights[day].c;
    flights[day] = k; skyGive();
    var all = flightDays(); while (all.length > FLIGHTS_MOST) delete flights[all.pop()];
    flightSave();
    if (openSheet === $('sheet-stats') && !$('sky-view').hidden) paintSky();
    if (openSheet === $('sheet-result') && day === game.key) { fillResult(); skyResult(); }      // the flight was still being joined when the page opened
  }
  // Days played before the Logbook kept flights, and a day whose picture was not ready when the game was closed:
  // one after the other, oldest first, and never while a level is on the screen.
  function flightsFill() {
    if (STAND || !builder || flightsBusy || !(homeOn || openSheet)) return;
    var now = dayKey(today()), days = Object.keys(store.days).sort(), good = flightDays(), i, rec, n;
    for (i = 0; i < days.length; i++) {
      rec = store.days[days[i]];
      if (good.indexOf(days[i]) >= 0 || flightsTried[days[i]] || !rec || rec.gen !== C.GEN || !Array.isArray(rec.used) || !(rec.done ? days[i] <= now : days[i] < now)) continue;
      flightsTried[days[i]] = true; n = rec.used.length;
      if (!flownLog(rec, n)) continue;
      flightsBusy = 'log:' + days[i];
      builder.postMessage({ flown: { id: flightsBusy, key: days[i], log: rec.log.slice(0, n), n: n, ratio: flownRatio(), tries: flownTries(rec) } });
      return;
    }
  }
  function flightInk(pic) { return edFor({ edition: pic.sky }); }
  function flightSky(day) { return 3 + Math.abs(dayNumber(keyDate(day))) % 6; }      // the clouds lie differently from day to day

  // The words here are made of names, so they are written in the player's language at once instead of going through the German file.
  function inTongue(en, de) { return document.documentElement.lang === 'de' ? de : en; }
  function skyById(id) { for (var i = 0; i < SKY.length; i++) if (SKY[i].id === id) return SKY[i]; return null; }
  function skyName(c) { return inTongue(c.la, c.de); }
  function skyAt(day) { var d = keyDate(day), n = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86400000 + 1; return (9 + 24 * (n - 80) / 365.25 + 48) % 24; }   // what stands in the south at nine in the evening, in hours
  function skyOff(a, b) { var h = Math.abs(a - b); return Math.min(h, 24 - h); }
  // The constellation a day gets: one you have least often, well known, and up in the evening sky of that season. The far southern ones come last.
  function skyPick(day) {
    var used = {}, k, i, c, cost, best = null, low = 1e9, at = skyAt(day);
    for (k in flights) if (k !== day && flights[k] && flights[k].c) used[flights[k].c] = (used[flights[k].c] || 0) + 1;
    for (i = 0; i < SKY.length; i++) {
      c = SKY[i]; cost = skyOff(c.ra, at) + c.rank * 3 + (c.dec < -38 ? 14 : c.dec < -25 ? 5 : 0) + (used[c.id] || 0) * 1000;
      if (used[c.id] && skyStars(c).every(function (x) { return x === 2; })) cost += 100;         // all red already: the others first
      if (cost < low) { low = cost; best = c; }
    }
    return best ? best.id : '';
  }
  // Every kept day has one. Given once and never changed.
  function skyGive() { var days = flightDays().reverse(), n = 0; days.forEach(function (d) { if (!skyById(flights[d].c)) { delete flights[d].c; flights[d].c = skyPick(d); n++; } }); return n; }
  function skyFig(c) {
    if (!c.S) { c.S = c.st.split(';').map(function (s) { return s.split(',').map(Number); }); c.L = c.li.split(',').map(function (l) { return l.split('-').map(Number); }); }
    return c;
  }
  // Which levels a star belongs to: eight levels shared out over the stars in the order they light up.
  function skyLevels(i, n) { var a = Math.floor(i * 8 / n), z = Math.max(a, Math.floor((i + 1) * 8 / n) - 1); return [a, Math.min(7, z)]; }
  // 0 dark, 1 lit, 2 gold, the best of all the days this constellation was played. day: that day alone.
  function skyStars(c, day) {
    var n = skyFig(c).S.length, out = [], i, j, k, f, q;
    for (i = 0; i < n; i++) out.push(0);
    for (k in flights) {
      f = flights[k]; if (!f || f.c !== c.id || (day && k !== day) || !f.s || !f.t) continue;
      for (i = 0; i < n; i++) { q = skyLevels(i, n); for (j = q[0]; j <= q[1] && j < f.s.length; j++) out[i] = Math.max(out[i], f.t[j] === 1 ? 2 : 1); }
    }
    return out;
  }
  function skyWhen(c) {
    var m = Math.round(((c.ra - 9) * 365.25 / 24 + 80 + 730.5) % 365.25), d = new Date(2027, 0, Math.max(1, m)), en = FULL_MONTHS[d.getMonth()], de = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][d.getMonth()];
    var s = inTongue('Best seen on ' + en + ' evenings.', 'Am besten zu sehen an Abenden im ' + de + '.');
    if (c.dec < -38) s += inTongue(' You have to be further south than Central Europe for it.', ' Dafür musst du weiter südlich sein als Mitteleuropa.');
    else if (c.dec < -25) s += inTongue(' From Central Europe it stays low in the south.', ' Von Mitteleuropa aus steht es tief im Süden.');
    else if (c.lo > 46) s += inTongue(' From Central Europe it never sets.', ' Von Mitteleuropa aus geht es nie unter.');
    else if (skyOff(c.ra, skyAt(dayKey(today()))) < 2.5) s += inTongue(' Now is a good time: go out around nine in the evening and look for it.', ' Jetzt passt es gut: Geh abends gegen neun raus und such es.');
    return s;
  }
  var FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // The night sky behind it all, by the game's own sky painter.
  function nightSky(w, h, d, seed) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(w * d); c.height = Math.round(h * d);
    if (!(SPACE && SPACE.ok && SPACE.paint(g, w, h, d, [], seed, [0.075, 0.12, 0.36]))) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1A2767'; g.fillRect(0, 0, c.width, c.height); return c; }
    if (ART.clouds) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.4; if (seed % 2) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(ART.clouds, 0, 0, c.width, c.height); g.restore(); }
    return c;
  }
  // Where its stars stand in the box B: x, y and how large. k: how large the stars are.
  function skyPlace(c, B, k) {
    var S = skyFig(c).S, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i;
    for (i = 0; i < S.length; i++) { x0 = Math.min(x0, S[i][0]); x1 = Math.max(x1, S[i][0]); y0 = Math.min(y0, S[i][1]); y1 = Math.max(y1, S[i][1]); }
    var z = Math.min(B.w / Math.max(20, x1 - x0), B.h / Math.max(20, y1 - y0)), ox = B.x + (B.w - (x1 - x0) * z) / 2 - x0 * z, oy = B.y + (B.h - (y1 - y0) * z) / 2 - y0 * z;
    return S.map(function (s) { return [ox + s[0] * z, oy + s[1] * z, Math.max(1, Math.min(3.9, 1.1 + (4.6 - s[2]) * 0.72)) * k]; });
  }
  // One constellation into the box B. on: the state of every star. up: which of them are lit by now, all of them without it. names: write the star names.
  function skyDraw(g, c, on, B, k, up, names, soon) {      // soon: still dark, and alone on the page, so its outline is drawn a little stronger
    var S = skyFig(c).S, P = skyPlace(c, B, k), CREAM = '#F5F0E1';
    var lit = function (n) { return on[n] && (!up || up[n]); };
    g.lineCap = 'round';
    c.L.forEach(function (l) {
      var a = P[l[0]], b = P[l[1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy), both = lit(l[0]) && lit(l[1]), ga = Math.min(a[2] + 3 * k, len * 0.3), gb = Math.min(b[2] + 3 * k, len * 0.3);
      if (len < 2) return; dx /= len; dy /= len;
      g.strokeStyle = rgba(CREAM, both ? 0.58 : soon ? 0.34 : 0.16); g.lineWidth = (both ? 1 : 0.8) * Math.sqrt(k);
      g.beginPath(); g.moveTo(a[0] + dx * ga, a[1] + dy * ga); g.lineTo(b[0] - dx * gb, b[1] - dy * gb); g.stroke();
    });
    P.forEach(function (p, n) {
      var r = p[2], ink = on[n] === 2 ? TIN.star : CREAM, x = p[0], y = p[1];
      if (!lit(n)) { g.strokeStyle = rgba(CREAM, soon ? 0.85 : 0.42); g.lineWidth = soon ? 1.5 : 0.9; g.beginPath(); g.arc(x, y, Math.max(1.5, r * 0.7), 0, Math.PI * 2); g.stroke(); return; }
      if (on[n] === 2) r = Math.max(r * 1.1, 2.3 * k);
      var q = g.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, rgba(ink, on[n] === 2 ? 0.85 : 0.5)); q.addColorStop(0.35, rgba(ink, on[n] === 2 ? 0.3 : 0.14)); q.addColorStop(1, rgba(ink, 0));
      g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 4, 0, Math.PI * 2); g.fill();
      if (S[n][2] < 2.4) { g.strokeStyle = rgba(ink, 0.7); g.lineWidth = 0.8; g.beginPath(); g.moveTo(x - r * 2.7, y); g.lineTo(x + r * 2.7, y); g.moveTo(x, y - r * 2.7); g.lineTo(x, y + r * 2.7); g.stroke(); }
      g.fillStyle = on[n] === 2 ? '#FF7E57' : '#FFFFFF'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    });
    if (names) {
      g.font = '500 14px ' + FACE; g.textBaseline = 'middle'; g.fillStyle = rgba(CREAM, 0.92);
      // each name goes where it covers the fewest lines and stars
      g.textAlign = 'left'; var put = [];
      c.nm.forEach(function (n) {
        var p = P[n[0]], tw = g.measureText(n[1]).width, best = null, low = 1e9, j, q;
        [[17, 0], [-17 - tw, 0], [11, -14], [11, 14], [-11 - tw, -14], [-11 - tw, 14], [-tw / 2, -19], [-tw / 2, 19]].forEach(function (o, no) {
          var x = p[0] + o[0], y = p[1] + o[1], bad = no * 0.1;
          var inside = function (a, b, m) { return a > x - m && a < x + tw + m && b > y - 8 - m && b < y + 8 + m; };
          if (x < B.x - 24 || x + tw > B.x + B.w + 24 || y < B.y - 18 || y > B.y + B.h + 22) bad += 50;
          for (j = 0; j < P.length; j++) if (j !== n[0] && inside(P[j][0], P[j][1], 4)) bad += 5;
          c.L.forEach(function (l) { var a = P[l[0]], b = P[l[1]]; for (q = 0; q <= 24; q++) if (inside(a[0] + (b[0] - a[0]) * q / 24, a[1] + (b[1] - a[1]) * q / 24, 1)) bad += 1; });
          put.forEach(function (r) { if (x < r[0] + r[2] + 6 && x + tw + 6 > r[0] && Math.abs(y - r[1]) < 17) bad += 20; });
          if (bad < low) { low = bad; best = [x, y, tw]; }
        });
        put.push(best); g.fillText(n[1], best[0], best[1]);
      });
    }
  }
  function skyCanvas(c, w, h) { var d = Math.min(window.devicePixelRatio || 1, 2), g = c.getContext('2d'); c.width = Math.round(w * d); c.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); return g; }
  function skyMk(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text) { el.textContent = text; el.setAttribute('data-keep', ''); } return el; }
  function flightTally(k) { var n = k.s.length, t = k.t.reduce(function (a, x) { return a + x; }, 0); return inTongue((n === 1 ? '1 level' : n + ' levels') + ', ' + (t === 1 ? '1 try' : t + ' tries'), n + ' Level, ' + t + (t === 1 ? ' Versuch' : ' Versuche')); }
  // One entry for each constellation you have, the newest day first.
  function skyMine() { var seen = {}, out = []; flightDays().forEach(function (d) { var c = flights[d].c; if (skyById(c) && !seen[c]) { seen[c] = 1; out.push({ c: skyById(c), day: d }); } }); return out; }
  // While My sky is open the whole page is the night sky: one picture that stays still while the constellations move over it.
  function skyNight(on) {
    var s = $('sheet-stats'); s.classList.toggle('night', on); if (!on) return;
    if (!skyUrl) { var w = wide() ? window.innerWidth : Math.min(window.innerWidth, 660), h = window.innerHeight, c = nightSky(w, h, Math.min(window.devicePixelRatio || 1, 2, Math.max(1, 2600 / w)), 91); skyUrl = 'url(' + c.toDataURL('image/jpeg', 0.9) + ')'; if (!ART.clouds) setTimeout(function () { skyUrl = ''; }, 0); }
    s.style.setProperty('--night', skyUrl || 'none');
  }
  function paintSky() {
    if (skyGive()) flightSave();
    var mine = skyMine(), box = $('sky-list'), turn = ++skyTurn, todo = [];
    box.textContent = '';
    $('sky-none').hidden = !!mine.length; $('sky-lede').hidden = !mine.length; $('sky-count').hidden = !mine.length;
    $('sky-lede').textContent = mine.length >= SKY.length ? 'You have all 88. From now on every day brings one of them back, so stars that aren’t red yet get another chance.' : 'Every day you play lights a real constellation. A first try turns its stars red.';
    $('sky-count').textContent = mine.length + ' of ' + SKY.length;
    mine.forEach(function (m, i) {
      var b = skyMk('button', 'con' + (i ? '' : ' big')), c = skyMk('canvas'), w = skyMk('span', 'con-w');
      b.type = 'button'; b.setAttribute('data-con', m.c.id); c.setAttribute('aria-hidden', 'true');
      w.appendChild(skyMk('strong', '', skyName(m.c)));
      var s = skyMk('span', '', dayLabel(keyDate(m.day))); s.removeAttribute('data-keep'); w.appendChild(s);
      b.appendChild(c); b.appendChild(w); box.appendChild(b); todo.push([c, m.c, !i]);
      b.addEventListener('click', function () { buzz(8); showSky(m.c.id, m.day); });
    });
    if (!mine.length) {      // nothing yet: the one that today's levels light up, still dark
      var first = skyById(skyPick(dayKey(today()))), d = skyMk('div', 'con big soon'), dc = skyMk('canvas'), dw = skyMk('span', 'con-w');
      if (first) { dc.setAttribute('aria-hidden', 'true'); dw.appendChild(skyMk('strong', '', skyName(first))); d.appendChild(dc); d.appendChild(dw); box.appendChild(d); todo.push([dc, first, true, true]); }
    }
    langFlush();
    var step = function () {
      if (turn !== skyTurn || $('sky-view').hidden) return;
      for (var i = 0; i < 6 && todo.length; i++) {
        var t = todo.shift(), w = t[0].clientWidth, h = t[0].clientHeight, p = t[2] ? 26 : 14;
        if (w && h) skyDraw(skyCanvas(t[0], w, h), t[1], skyStars(t[1]), { x: p, y: p, w: w - p * 2, h: h - p * 2 }, t[2] ? (h > 420 ? 1.7 : 1.25) : 0.8, null, null, t[3]);
      }
      if (todo.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // One constellation: its stars by name, what it is, when to look for it, and the day it came from.
  function showSky(id, day) {
    var c = skyById(id), k = flights[day]; if (!c || !k) return;
    skyNow = day;
    var on = skyStars(c), gold = on.filter(function (x) { return x === 2; }).length, lit = on.filter(Boolean).length, n = on.length;
    logOnly(); logDeep('con-view'); skyNight(true);
    var cv = $('con-pic');
    var draw = function () { var w = cv.clientWidth, h = cv.clientHeight; if (w && h) skyDraw(skyCanvas(cv, w, h), c, on, { x: 30, y: 22, w: w - 60, h: h - 50 }, h < 220 ? 1 : h > 420 && wide() ? 1.7 : 1.25, null, true); };
    $('con-title').textContent = skyName(c);
    var what = inTongue(c.en ? 'The ' + c.en + '.' : '', c.de === c.la ? '' : 'Lateinisch ' + c.la + '.');
    if (c.id === 'UMa') what += inTongue(' Its seven brightest stars are the Big Dipper.', ' Seine sieben hellsten Sterne sind der Grosse Wagen.');
    $('con-what').textContent = (what + ' ' + skyWhen(c)).trim();
    $('con-stars').textContent = (gold === n ? inTongue('All ' + n + ' stars are red.', 'Alle ' + n + ' Sterne sind rot.') : inTongue(gold + ' of ' + n + (gold === 1 ? ' stars is red.' : ' stars are red.'), gold + ' von ' + n + (gold === 1 ? ' Sternen ist rot.' : ' Sternen sind rot.')))
      + (lit < n ? inTongue(' ' + (n - lit) + ' still dark.', ' ' + (n - lit) + (n - lit === 1 ? ' ist' : ' sind') + ' noch dunkel.') : '');
    var t = flightTally(k); $('con-day').textContent = dayLabel(keyDate(day)); $('con-tally').textContent = t;
    fitLog = function () { fitPic($('con-view'), cv, 1.05); draw(); };
    fitLog();
    if (document.fonts && document.fonts.load) document.fonts.load('500 13px Barlow').then(function () { if (skyNow === day && !$('con-view').hidden) draw(); }, function () { /* the fallback face will do */ });
  }
  $('con-back').addEventListener('click', function () { logTab('sky'); var id = flights[skyNow] && flights[skyNow].c, b = id && document.querySelector('#sky-list [data-con="' + id + '"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } });
  $('con-fly').addEventListener('click', function () {
    var pic = FlybyFlown.unpack(flights[skyNow]);
    if (pic) { buzz(8); showFlown(true, skyNow, pic); }
    else { var c = flights[skyNow] && flights[skyNow].c; delete flights[skyNow]; if (c) flights[skyNow] = { c: c }; flightsTried[skyNow] = false; logTab('sky'); }      // damaged: made again if the day is still in the save
  });
  // Today's constellation, or null while there is none. full: every star is lit. mine: the stars lit today.
  function dayStars() {
    var k = flights[game.key], c; if (k && k.v === 1 && skyGive()) flightSave();
    k = flights[game.key]; c = k && k.v === 1 && Array.isArray(k.s) && skyById(k.c); if (!c) return null;
    var on = skyStars(c); return on.some(Boolean) ? { c: c, on: on, full: on.every(Boolean), mine: skyStars(c, game.key) } : null;
  }
  // The night behind the end of a day, the size of the screen. Kept: the film and the result page show the same one.
  // B: the room for the constellation. Under it the sky is darker and its small stars are faint, so that none of them stands in a word.
  var nightKept = null;
  function nightNow(B) {
    var w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2), low = Math.round(B.y + B.h + 32), key = [w, h, d, low, Math.round(B.x + B.w), game.key, !!ART.clouds].join();
    if (!nightKept || nightKept.key !== key) {
      var c = nightSky(w, h, d, 91 + Math.abs(dayNumber(game.date)) % 8), g = c.getContext('2d'), side = wide(), edge = Math.round(B.x + B.w), dim = side ? g.createLinearGradient(edge - 90, 0, edge + 150, 0) : g.createLinearGradient(0, low - 190, 0, low + 20);
      dim.addColorStop(0, 'rgba(24,34,98,0)'); dim.addColorStop(0.5, 'rgba(24,34,98,0.14)'); dim.addColorStop(1, 'rgba(24,34,98,0.62)');
      g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = dim;
      if (side) g.fillRect(edge - 90, 0, w - edge + 90, h); else g.fillRect(0, low - 190, w, h - low + 190);      // the words stand under the stars, on a wide screen beside them
      nightKept = { key: key, pic: c };
    }
    return nightKept.pic;
  }
  // The room for the stars above the words of the result page. It can be measured before anybody sees the page.
  function nightRoom() {
    var s = $('sheet-result'), was = s.hidden, r, w;
    langFlush(); s.style.visibility = 'hidden'; s.hidden = false; r = $('result-sky').getBoundingClientRect(); s.hidden = was; s.style.visibility = '';
    w = Math.min(r.width - 14, wide() ? 860 : window.innerWidth >= 700 ? 640 : 500);
    return { x: r.left + (r.width - w) / 2, y: r.top + 30, w: w, h: Math.max(40, r.height - 62) };
  }
  function nightK(B) { return wide() && B.h > 420 ? 1.9 : 1.25; }
  function skyResult() {
    var S = dayStars(), box = $('result-sky'), w = window.innerWidth, h = window.innerHeight, B = nightRoom(), g = skyCanvas($('result-night'), w, h);
    box.disabled = !S; if (S) box.setAttribute('aria-label', skyName(S.c)); else box.removeAttribute('aria-label');
    g.drawImage(nightNow(B), 0, 0, w, h);
    if (S) skyDraw(g, S.c, S.on, B, nightK(B), null, true);
  }
  // ---------- Send to a friend ----------
  // The old share button said "Share result" and he wondered what the point was. So this one says what it does, and the picture
  // has to make sense to somebody who has never seen the game: the flight, what it is called, how it went and where to play.
  var PLAY_URL = 'https://moonerang.seandunne.ch/', SEND_W = 540, SEND_H = 675;
  function playAt() { return PLAY_URL.replace(/^https:\/\/|\/$/g, ''); }
  function sendLine() { var r = game.rec; return r.done === 'won' ? inTongue('All 8 levels in ' + probesText(usedSoFar()), '8 Level in ' + usedSoFar() + (usedSoFar() === 1 ? ' Versuch' : ' Versuchen')) : inTongue('As far as level ' + (r.stage + 1) + ' of 8', 'Bis Level ' + (r.stage + 1) + ' von 8'); }
  // The flight as a picture, drawn at twice its size (1080 by 1350).
  function sendDraw() {
    var c = document.createElement('canvas'), g = c.getContext('2d'), w = SEND_W, h = SEND_H;
    c.width = w * 2; c.height = h * 2;
    var F = { pic: flownKept.pic, w: w, h: h, d: 2, ed: game.ed, sn: 3, t0: 0, rang: {}, still: true, mute: true, end: true };
    flownSet(F, { x: 44, y: 52, w: w - 88, h: 410 }, 2, 9); flownPaint(g, F, 0);
    g.setTransform(2, 0, 0, 2, 0, 0); g.globalAlpha = 1; g.setLineDash([]); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#FBF7EC';
    if (ART.name) g.drawImage(ART.name, 34, 492, 378, 378 * ART.name.height / ART.name.width);
    else { g.font = '700 62px ' + FACE_BIG; g.fillText('Moonerang', 42, 556); }
    g.font = '500 24px ' + FACE; g.fillText(sendLine(), 44, 592);
    g.font = '600 20px ' + FACE; g.fillText(inTongue('Play it free at ', 'Gratis spielen: ') + playAt(), 44, 640);
    return c;
  }
  // No name of the player in it, neither in the words nor in the picture.
  function sendText() {
    var r = game.rec, n = usedSoFar();
    if (r.done !== 'won') return inTongue('I got to level ' + (r.stage + 1) + ' of 8 in Moonerang today. Can you get further?', 'Ich bin heute in Moonerang bis Level ' + (r.stage + 1) + ' von 8 gekommen. Kommst du weiter?') + ' ' + PLAY_URL;
    return inTongue('I flew all 8 levels of Moonerang in ' + probesText(n) + ' today. ' + (n > 8 ? 'Can you do it in fewer?' : 'Can you do that too?'), 'Ich habe heute alle 8 Level von Moonerang in ' + n + ' Versuchen geschafft. ' + (n > 8 ? 'Schaffst du es mit weniger?' : 'Schaffst du das auch?')) + ' ' + PLAY_URL;
  }
  // The picture is made while the page is being read, so the phone's own menu opens at once. Made again when the rocket looks different.
  var sendKept = { id: '', file: null }, sendBusy = false;
  function sendMake(then) {
    var id = [flownId(), JSON.stringify(store.look), inTongue('en', 'de')].join(), ok = flownKept && flownKept.id === flownId() && flownKept.pic;
    if (sendKept.id === id) { if (then) then(sendKept.file); return; }
    if (!ok) { if (then) then(null); return; }
    try {
      sendDraw().toBlob(function (b) {
        var f = null; try { f = b && new File([b], 'moonerang.jpg', { type: 'image/jpeg' }); } catch (e) { f = null; }
        sendKept = { id: id, file: f }; if (then) then(f);
      }, 'image/jpeg', 0.9);
    } catch (e) { if (then) then(null); }
  }
  function sendCopy(text) {
    var no = function () { toast(playAt(), 6000); };
    if (!navigator.clipboard || !navigator.clipboard.writeText) { no(); return; }
    navigator.clipboard.writeText(text).then(function () { toast('Copied. Now paste it into a chat.', 3600); }, no);
  }
  $('btn-send').addEventListener('click', function () {
    if (sendBusy) return;
    buzz(8); sendBusy = true;
    var text = sendText(), free = function () { sendBusy = false; };
    sendMake(function (file) {
      var what = { text: text };
      if (!navigator.share) { free(); sendCopy(text); return; }
      if (file && navigator.canShare && navigator.canShare({ files: [file], text: text })) what.files = [file];
      navigator.share(what).then(free, function (err) { free(); if (!err || err.name !== 'AbortError') sendCopy(text); });      // closed without sending: nothing happens
    });
  });
  $('result-sky').addEventListener('click', function () { var k = flights[game.key]; if (!k || !k.c) return; buzz(8); showStats(true); logTab('sky'); showSky(k.c, game.key); });
  window.addEventListener('resize', function () { if (!$('sheet-result').hidden) skyResult(); });
  setTimeout(flightsFill, 6000);

  // ---------- The end of a day: your flights, joined into one ----------
  // His words: the end of the day was "not rewarding" and the badge did not match the effort. So the day ends with what the
  // player did: the rocket flies all the winning flights again as one line, with the tries before them faint beside it.
  // The worker joins the flights (flown.js) and packs them for the Logbook (see "My sky" above).
  var elFlown = $('flown'), flown = null, flownKept = null, flownWait = null;
  function flownCleared() { var r = game.rec; return r && r.done ? r.used.length : 0; }
  function flownId() { return game.key + ':' + flownCleared(); }
  function flownWidth() { var w = window.innerWidth; return wide() ? Math.min(w - 96, 1500) : Math.min(w - 52, w >= 700 ? 820 : 620); }
  function flownRatio() { return Math.max(0.55, Math.min(wide() ? 2.4 : 1.6, flownWidth() / Math.max(180, window.innerHeight - (wide() ? 210 : 300)))); }
  // Every launch of the first n levels is on record. A save from before launches were kept has none.
  function flownLog(rec, n) { for (var i = 0; i < n; i++) if (!rec.log || !rec.log[i] || !rec.log[i].length || rec.log[i].length !== rec.used[i]) return false; return n > 0; }
  // The tries of a day, level by level; on a lost day the level it was lost at comes last.
  function flownTries(rec) { var t = rec.used.slice(); if (rec.done === 'lost') t.push((rec.shots || []).length); return t; }
  // the room for the picture, between the words at the top and the words at the bottom
  function flownRoom() {
    var w = window.innerWidth, h = window.innerHeight, top = $('flown-head').getBoundingClientRect().bottom + 30, low = flown && !flown.old ? h - 78 : $('flown-foot').getBoundingClientRect().top - 22;
    var bw = flownWidth();
    return { x: (w - bw) / 2, y: top, w: bw, h: Math.max(120, low - top) };
  }
  // Asked for the moment a day is over, and when a finished day is opened again, so it is ready before anyone waits for it.
  function flownAsk() {
    var rec = game.rec, n = flownCleared();
    if (STAND || !elFlown || !n || (flownKept && flownKept.id === flownId())) return;
    // it is in the Logbook already: take it from there
    var k = flights[game.key], had = k && k.t && k.t.join() === flownTries(rec).join() ? FlybyFlown.unpack(k) : null;
    if (had) { flownKept = { id: flownId(), pic: had, late: true }; return; }
    if (!builder || !flownLog(rec, n)) return;
    flownKept = { id: flownId(), pic: null, late: false };
    builder.postMessage({ flown: { id: flownKept.id, key: game.key, log: rec.log.slice(0, n), n: n, ratio: flownRatio(), tries: flownTries(rec) } });
  }
  function flownIn(d) {
    if (d.keep) flightKeep(d.day, d.keep);
    if (d.id === flightsBusy) { flightsBusy = ''; flightsFill(); return; }
    if (!flownKept || flownKept.id !== d.id) return;
    flownKept.pic = d.flown; flownKept.late = true;
    if (flownWait) { var go = flownWait; flownWait = null; clearTimeout(go.t); go.f(); }
  }
  // The day is over. play: fly it once more and light the stars; otherwise, and when nothing should move, straight to the result.
  function endDay(play) {
    if (flown || flownWait) return;
    flownAsk();
    var open = function () { if (flown || openSheet) return; if (play && !reduceMotion && flownKept && flownKept.id === flownId() && flownKept.pic) showFlown(true); else showResult(); };
    if (STAND || !flownKept || flownKept.id !== flownId() || flownKept.late) { open(); return; }
    flownWait = { f: open, t: setTimeout(function () { flownWait = null; open(); }, 2500) };
  }
  function flownWords() {
    var old = flown && flown.old;
    $('flown-title').textContent = old ? 'You flew this on ' + dayLabel(keyDate(old)) : 'You flew this today';
    langFlush();
  }
  // Everything that holds still is worked out once: where each flight lies on this screen, and the sky with its worlds.
  function flownPlace(F) {
    F.w = window.innerWidth; F.h = window.innerHeight; F.d = Math.min(window.devicePixelRatio || 1, 2);
    var c = $('flown-film'); c.width = Math.round(F.w * F.d); c.height = Math.round(F.h * F.d);
    flownSet(F, flownRoom(), F.d * 1.5, 7);
  }
  // F: pic, w, h and ed (the colours). B: the room for the line. D: how fine the sky is painted. low: the smallest a world may be.
  function flownSet(F, B, D, low) {
    var w = F.w, h = F.h, L = F.pic.lay, bw = L.box[2] - L.box[0], bh = L.box[3] - L.box[1];
    var k = F.k = Math.min(B.w / bw, B.h / bh), ox = B.x + (B.w - bw * k) / 2 - L.box[0] * k, oy = B.y + (B.h - bh * k) / 2 - L.box[1] * k;
    F.legs = F.pic.segs.map(function (s, i) {
      var at = L.at[i], co = Math.cos(at[0]), si = Math.sin(at[0]), px = s.p[0], py = s.p[1];
      var put = function (p) { var o = new Float32Array(p.length); for (var j = 0; j < p.length; j += 2) { var u = p[j] - px, v = p[j + 1] - py; o[j] = ox + (at[1] + u * co - v * si) * k; o[j + 1] = oy + (at[2] + u * si + v * co) * k; } return o; };
      var b = s.body, body = null;
      if (b) { var q = put([b.x, b.y]); body = { x: q[0], y: q[1], r: Math.max(b.hole || b.pulsar ? low + 1 : low, b.r * k), kind: b.kind, tint: b.tint, hole: b.hole, pulsar: b.pulsar, giant: b.giant, tk: b.tk };
        if (b.giant) { body.tx = b.tx * co - b.ty * si; body.ty = b.tx * si + b.ty * co; } }
      return { p: put(s.p), n: s.p.length / 2, w: s.w, hits: s.hits, body: body, first: s.tries === 1, miss: s.miss.map(function (m) { return { p: put(m.p), w: m.w }; }) };
    });
    var all = F.legs.map(function (l) { return l.body; }).filter(function (b) { return b && !b.hole && !b.pulsar; }).sort(function (a, b) { return b.r - a.r; });
    // The painter takes six worlds at a time. More than six: paint the same sky once more and lift the others out of it.
    F.sky = filmSky(F.sn || 3, w, h, D, all.slice(0, SPACE ? SPACE.max : 6), F.ed);
    var g = F.sky.getContext('2d'), real = !!(SPACE && SPACE.ok), more = all.slice(SPACE ? SPACE.max : 6);
    if (real && more.length) {
      var two = filmSky(F.sn || 3, w, h, D, more, F.ed);
      more.forEach(function (b) { var R = b.r * (b.giant ? 2.7 : 2) + 4; g.save(); g.setTransform(D, 0, 0, D, 0, 0); g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.clip(); g.drawImage(two, 0, 0, w, h); g.restore(); });
    }
    F.extra = F.legs.map(function (l) { return l.body; }).filter(function (b) { return b && (b.hole || b.pulsar || !real); });
    flownTrack(F);
  }
  var PULL_MS = 1500;
  // When the rocket is where. His words on a phone: it "flung me somewhere random because of the dotted thing". Every level used to get
  // the same time, so long flights raced, and at a warp gate the rocket jumped across the dots in one step with the view rushing after it.
  // Now the whole line is flown at one pace, the dots included; near a world it is only a little quicker, as the flight was.
  function flownTrack(F) {
    var X = [], Y = [], LG = [], IX = [], T = [0], i, j, l, dist = [], jump = [], sum = 0, many = 0;
    for (i = 0; i < F.legs.length; i++) for (l = F.legs[i], j = 0; j < l.n; j++) {
      var x = l.p[j * 2], y = l.p[j * 2 + 1], n = X.length, d = n ? Math.sqrt((x - X[n - 1]) * (x - X[n - 1]) + (y - Y[n - 1]) * (y - Y[n - 1])) : 0, w = j > 0 && l.w.indexOf(j) >= 0;
      X.push(x); Y.push(y); LG.push(i); IX.push(j); dist.push(d); jump.push(w);
      if (!w && j) { sum += d; many++; }
    }
    var mean = sum / Math.max(1, many) || 1, cost = [0];
    for (i = 1; i < X.length; i++) { cost[i] = jump[i] ? dist[i] : dist[i] / Math.max(0.8, Math.min(1.35, Math.pow(dist[i] / mean || 1, 0.3))); T[i] = T[i - 1] + cost[i]; }
    var all = T[T.length - 1] || 1, ms = Math.max(1800, Math.min(13000, all / (wide() ? Math.min(F.w, 1500) * 0.72 : Math.min(F.w, 620)) * 2500));
    for (i = 0; i < T.length; i++) T[i] = T[i] / all * ms;
    F.T = ms; F.tr = { x: X, y: Y, leg: LG, j: IX, t: T, i: 0 };
    F.from = F.legs.map(function (q, n) { return T[LG.indexOf(n)]; });
    // the view follows the middle of the way just flown and the way ahead, so it glides however the line turns
    var cam = F.cam = [], GRID = F.grid = 40, WIN = 15, a, b, ws, q;
    var raw = []; for (a = 0; a * GRID <= ms + GRID; a++) raw.push(flownAt(F, Math.min(ms, a * GRID)));
    for (a = 0; a < raw.length; a++) { var sx = 0, sy = 0; ws = 0; for (b = -WIN; b <= WIN; b++) { q = raw[Math.max(0, Math.min(raw.length - 1, a + b))]; var wt = Math.exp(-b * b / 90); sx += q.x * wt; sy += q.y * wt; ws += wt; } cam.push([sx / ws, sy / ws]); }
  }
  function flownAt(F, t) {
    var R = F.tr, lo = 0, hi = R.t.length - 1, m;
    while (hi - lo > 1) { m = (lo + hi) >> 1; if (R.t[m] <= t) lo = m; else hi = m; }
    if (t >= R.t[hi]) lo = hi;
    var nx = Math.min(R.t.length - 1, lo + 1), u = nx > lo && R.t[nx] > R.t[lo] ? Math.min(1, Math.max(0, (t - R.t[lo]) / (R.t[nx] - R.t[lo]))) : 0;
    return { x: R.x[lo] + (R.x[nx] - R.x[lo]) * u, y: R.y[lo] + (R.y[nx] - R.y[lo]) * u, leg: R.leg[lo], j: R.j[lo] };
  }
  function flownLine(g, p, from, to, breaks, tip) {
    // the line jumps at a warp gate: the gap is left open here and joined with dots by flownJumps
    g.beginPath(); var up = true;
    for (var j = from; j <= to; j++) { if (breaks.indexOf(j) >= 0) up = true; if (up) g.moveTo(p[j * 2], p[j * 2 + 1]); else g.lineTo(p[j * 2], p[j * 2 + 1]); up = false; }
    if (tip) g.lineTo(tip.x, tip.y);
    g.stroke();
  }
  // Today's film goes on by itself: the whole flight stands still for a moment, then it gets dark and the levels rise to their stars.
  var HOLD_MS = 1300, NIGHT_MS = 3500;
  function flownDraw(now) {
    var F = flown; if (!F) return;
    var g = $('flown-film').getContext('2d'), u = F.old ? -1e9 : now - F.t0 - F.T - PULL_MS - HOLD_MS;
    if (F.end && !F.night && u > 400 - HOLD_MS) nightMake(F, now);       // while nothing moves nobody sees that this takes a moment
    if (u > 0 && F.night) nightDraw(g, F, u, now); else flownPaint(g, F, now);
  }
  // Worked out once: the finished flight as a picture, the night, and which ring of which level rises to which star.
  function nightMake(F, now) {
    var c = document.createElement('canvas'), N = F.night = { day: c, sky: null, S: null, sparks: [], land: [], rang: {} }, nth = {};
    c.width = Math.round(F.w * F.d); c.height = Math.round(F.h * F.d); flownPaint(c.getContext('2d'), F, now, true);
    fillResult(); N.B = nightRoom(); N.sky = nightNow(N.B);
    var S = N.S = dayStars(); if (!S) return;
    N.P = skyPlace(S.c, N.B, nightK(N.B));
    N.P.forEach(function (p, i) {
      N.land[i] = S.on[i] && !S.mine[i] ? 0 : 1e9;              // lit on an earlier day: there from the start
      for (var q = skyLevels(i, N.P.length), j = q[0]; j <= q[1] && j < F.legs.length; j++) {
        var l = F.legs[j], k = nth[j] = (nth[j] || 0) + 1, hit = l.hits.length ? l.hits[(k - 1) % l.hits.length] : l.n - 1, at = 200 + j * 170 + (k - 1) * 70;
        N.sparks.push({ x: l.p[hit * 2], y: l.p[hit * 2 + 1], to: p, lev: j, at: at, ink: l.first ? TIN.star : '#F5F0E1' });
        N.land[i] = Math.min(N.land[i], at + RISE_MS);
      }
    });
  }
  var RISE_MS = 1350;
  function nightDraw(g, F, u, now) {
    var N = F.night, S = N.S, w = F.w, h = F.h, e = F.ed, dark = easeInOut(span(u, 300, 2100)), off = span(u, 0, 1300);
    if (!F.dusk) { F.dusk = true; elFlown.classList.add('dusk'); }
    g.setTransform(F.d, 0, 0, F.d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.lineCap = 'round';
    g.drawImage(N.day, 0, 0, w, h);
    g.globalAlpha = dark; g.drawImage(N.sky, 0, 0, w, h);
    if (S) skyDraw(g, S.c, S.on, N.B, nightK(N.B), N.land.map(function (t) { return u >= t; }));
    g.globalAlpha = 1;
    // the rocket flies on, with the finish effect the player chose
    if (off < 1) { var H = flownAt(F, F.T), at = exitFx(g, e, { x: H.x, y: H.y, ux: F.ux, uy: F.uy }, off, lookNow('exit')); drawProbe(g, e, at.x, at.y, F.ux, F.uy, 9, false, now, null, 2.1); }
    N.sparks.forEach(function (s) {
      var v = (u - s.at) / RISE_MS, i, q, x, y, p = s.to, cx = s.x + (p[0] - s.x) * 0.12, cy = s.y + (p[1] - s.y) * 0.7, last = null;
      if (v <= 0) return;
      if (v < 1) {
        // up first, then across: the spark and the last stretch of its way
        for (i = 9; i >= 0; i--) {
          q = easeInOut(Math.max(0, v - i * 0.016)); x = (1 - q) * (1 - q) * s.x + 2 * q * (1 - q) * cx + q * q * p[0]; y = (1 - q) * (1 - q) * s.y + 2 * q * (1 - q) * cy + q * q * p[1];
          if (last) { g.strokeStyle = rgba(s.ink, 0.55 * (1 - i / 9)); g.lineWidth = 0.6 + 2.2 * (1 - i / 9); g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); }
          last = [x, y];
        }
        var gl = g.createRadialGradient(x, y, 0, x, y, 13); gl.addColorStop(0, rgba(s.ink, 0.9)); gl.addColorStop(0.3, rgba(s.ink, 0.4)); gl.addColorStop(1, rgba(s.ink, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
        return;
      }
      if (!N.rang[s.lev]) { N.rang[s.lev] = 1; sound('beacon', 1 + s.lev % 4); }
      v = (u - s.at - RISE_MS) / 600; if (v < 1) { g.strokeStyle = rgba(s.ink, 0.8 * (1 - v)); g.lineWidth = 2 * (1 - v) + 0.4; g.beginPath(); g.arc(p[0], p[1], p[2] + 18 * (1 - Math.pow(1 - v, 3)), 0, Math.PI * 2); g.stroke(); }
    });
  }
  // The flight itself. bare: without the rocket, for the picture that stays behind when it flies on.
  function flownPaint(g, F, now, bare) {
    var e = F.ed, w = F.w, h = F.h, n = F.legs.length, t = F.still ? 1e9 : now - F.t0, fly = F.T, tf = Math.max(0, Math.min(fly, t)), i, j, l, u;
    var H = flownAt(F, tf), leg = H.leg, x = H.x, y = H.y, A = flownAt(F, Math.max(0, tf - 90)), B = flownAt(F, Math.min(fly, Math.max(tf, 20) + 90));
    var ux = B.x - A.x, uy = B.y - A.y, ul = Math.sqrt(ux * ux + uy * uy); if (ul > 0.01) { F.ux = ux / ul; F.uy = uy / ul; }
    // Close to the rocket while it flies, then back until the whole day is in the picture.
    var pull = easeInOut(span(t, fly - 250, fly - 250 + PULL_MS)), z = 1 + 0.5 * (1 - pull) * easeInOut(span(t, -400, 900));
    var ci = tf / F.grid, c0 = F.cam[Math.floor(ci)], c1 = F.cam[Math.min(F.cam.length - 1, Math.floor(ci) + 1)], cf = ci - Math.floor(ci);
    F.cx = c0[0] + (c1[0] - c0[0]) * cf; F.cy = c0[1] + (c1[1] - c0[1]) * cf; F.z = z;
    var half = 0.5 / z, cx = Math.max(w * half, Math.min(w * (1 - half), F.cx)), cy = Math.max(h * half, Math.min(h * (1 - half), F.cy));
    g.setTransform(F.d, 0, 0, F.d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
    g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-cx, -cy);
    g.drawImage(F.sky, 0, 0, w, h);
    F.extra.forEach(function (b) { drawBody(g, b, e, now); });
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (i = 0; i <= leg; i++) {
      l = F.legs[i]; u = F.still ? 1 : span(tf, F.from[i], F.from[i] + 450);
      g.strokeStyle = rgba(e.fg, 0.46 * u); g.lineWidth = 1.2;
      for (j = 0; j < l.miss.length; j++) flownLine(g, l.miss[j].p, 0, l.miss[j].p.length / 2 - 1, l.miss[j].w);
    }
    // The line: one strip of tin through the whole day, red where a level took one try. All of a layer first, so no flight lies in the shadow of the next.
    for (var pass = 0; pass < 4; pass++) for (i = 0; i <= leg; i++) {
      l = F.legs[i]; var upTo = i < leg ? l.n - 1 : H.j; if (upTo <= 0) continue;
      var tip = i === leg && !(upTo + 1 < l.n && l.w.indexOf(upTo + 1) >= 0) ? H : null;      // the line ends at the rocket, not at the last saved step
      tinPass(g, flownLine.bind(null, g, l.p, 0, upTo, l.w, tip), l.first ? 3 : 4, l.first ? onTin() : lineTin(), pass);
    }
    for (i = 0; i < n; i++) {
      l = F.legs[i]; var to = i < leg ? l.n - 1 : (i === leg ? H.j : -1), ink = e.fg;
      if (to > 0) {
        for (j = 0; j < l.w.length; j++) if (l.w[j] <= to + 1 && l.w[j] > 0 && (i <= leg)) {
          var on2 = l.w[j] <= to, gx = on2 ? l.p[l.w[j] * 2] : H.x, gy = on2 ? l.p[l.w[j] * 2 + 1] : H.y;      // the dots grow under the rocket
          g.save(); g.setLineDash([0.1, 6]); g.lineWidth = 2; g.strokeStyle = rgba(ink, 0.75); g.beginPath();
          g.moveTo(l.p[l.w[j] * 2 - 2], l.p[l.w[j] * 2 - 1]); g.lineTo(gx, gy); g.stroke(); g.restore();
          if (!F.still && !F.mute && !F.rang['w' + i + j]) { F.rang['w' + i + j] = now; sound('warp'); }
        }
      }
      for (j = 0; j < l.hits.length; j++) {
        var hx = l.p[l.hits[j] * 2], hy = l.p[l.hits[j] * 2 + 1], on = to >= l.hits[j], key = i + ':' + j;
        tinRing(g, hx, hy, 5.2, 2.6, on);
        if (on && !F.still && !F.mute) {
          if (!F.rang[key]) { F.rang[key] = now; sound('beacon', l.hits.length > 3 ? j + 1 : j + 1 + 3 - l.hits.length); }
          u = (now - F.rang[key]) / 560; if (u < 1) ringFx(g, e, hx, hy, 5.5, 18, u, lookNow('ring'));
        }
      }
    }
    if (!bare) drawProbe(g, e, x, y, F.ux, F.uy, t < fly ? 1 : 0, false, now, null, 2.1 / Math.sqrt(z));
    if (t >= fly + PULL_MS - 500 && !F.end) flownEnd(!F.still);
  }
  function flownLoop(now) {
    if (!flown) return;
    if (!flown.old) {
      if (now - flown.t0 > flown.T + PULL_MS + HOLD_MS + NIGHT_MS) { flownDone(); return; }
      flownDraw(now); requestAnimationFrame(flownLoop); return;
    }
    flownDraw(now);
    if (!flown.still && now - flown.t0 < flown.T + PULL_MS + 400) requestAnimationFrame(flownLoop); else { flown.still = true; flownDraw(now); flown.idle = true; }
  }
  // The words and the keys come in once the whole picture is there.
  function flownEnd(ring) {
    flown.end = true; elFlown.classList.add('late');
    $('flown-head').inert = $('flown-foot').inert = false;
    if (ring) { sound('win'); buzz([20, 60, 20]); }
    // a second tap of a double tap must not press a key that has only just appeared
    var F = flown; setTimeout(function () { if (flown === F) { F.ready = true; try { $('flown-next').focus({ preventScroll: true }); } catch (err) { /* no focus, no harm */ } } }, 450);
  }
  // old: the day of a flight opened from the Logbook; otherwise it is today's.
  function showFlown(play, old, pic) {
    flown = game.film = { pic: old ? pic : flownKept.pic, old: old || '', ed: old ? flightInk(pic) : game.ed, sn: old ? flightSky(old) : 3, t0: performance.now() + 350, rang: {}, still: !play || reduceMotion, end: false };
    ['bg', 'fg', 'a', 'b', 'ink'].forEach(function (k) { elFlown.style.setProperty('--' + k, flown.ed[k]); });
    elFlown.classList.remove('late', 'under', 'dusk'); elFlown.classList.toggle('today', !old); elFlown.hidden = false;
    $('flown-head').inert = $('flown-foot').inert = true;
    flownWords();
    $('flown-film').setAttribute('aria-label', old ? 'Your winning flights of that day, joined into one line.' : 'Your winning flights today, joined into one line.');
    flownPlace(flown);
    elFlown.focus({ preventScroll: true }); calm(); backSync();
    requestAnimationFrame(flownLoop);
  }
  function flownNext() {
    if (!flown || !flown.old || !flown.ready) { flownSkip(); return; }
    flown = null; elFlown.hidden = true;
    $('con-fly').focus({ preventScroll: true });
  }
  // The result page comes up over the last picture of the film, which is the same picture.
  function flownDone() {
    flown = null; elFlown.classList.add('under');
    showResult();
    setTimeout(function () { if (!flown) elFlown.hidden = true; }, 700);
  }
  // A tap: first to the whole flight, then to the result. A double tap does only the first.
  function flownSkip() {
    var F = flown, now = performance.now(); if (!F) return;
    if (!F.old) {
      if (F.end) { if (!(now - F.skipped < 500)) flownDone(); return; }
      if (F.mute) return;
      F.mute = true; F.skipped = now; F.t0 = now - F.T - PULL_MS; return;
    }
    if (flown && !flown.still) { flown.still = true; if (flown.idle) requestAnimationFrame(flownLoop); }
  }
  if (elFlown) {
    elFlown.addEventListener('pointerdown', function (ev) { if (!(ev.target.closest && ev.target.closest('button'))) flownSkip(); });
    $('flown-next').addEventListener('click', flownNext);
    $('flown-again').addEventListener('click', function () { if (flown && flown.ready) showFlown(true, flown.old, flown.pic); });
    window.addEventListener('resize', function () { if (flown) { flown.night = null; flownPlace(flown); if (flown.still) requestAnimationFrame(flownDraw); } });
    setTimeout(function () { if (game.rec && game.rec.done) flownAsk(); }, 1200);
  }

  // ---------- The library: every space object, rocket part, button and colour set on one page ----------
  // Open the game with ?library in the address. Everything here is drawn by the game's own code,
  // so the page always shows what the game really shows. Change a drawing function and this page changes with it.
  function showLibrary() {
    var root = document.createElement('div'), raf = 0, anim = [];
    root.className = 'lib';
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
    function section(title, lede) { var s = el('section'); s.appendChild(el('h2', '', title)); if (lede) s.appendChild(el('p', 'note', lede)); root.appendChild(s); return s; }
    function grid(parent, cls) { var d = el('div', 'lib-grid' + (cls ? ' ' + cls : '')); parent.appendChild(d); return d; }
    function list(parent, lines) { var u = el('ul', 'rules'); lines.forEach(function (t) { u.appendChild(el('li', '', t)); }); parent.appendChild(u); }
    // a picture in chart units, redrawn every frame: draw(g, e, now)
    function fig(parent, w, h, name, note, draw) {
      var f = el('figure', 'lib-fig'), c = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 2) * 2, cap = el('figcaption');
      c.width = w * d; c.height = h * d; c.style.aspectRatio = w + ' / ' + h;
      cap.appendChild(el('strong', '', name)); if (note) cap.appendChild(el('span', '', note));
      f.appendChild(c); f.appendChild(cap); parent.appendChild(f);
      anim.push({ c: c, d: d, w: w, h: h, draw: draw });
    }
    function loop(now) {
      var e = game.ed;
      anim.forEach(function (a) {
        var g = a.c.getContext('2d');
        g.setTransform(a.d, 0, 0, a.d, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.lineDashOffset = 0;
        g.fillStyle = e.bg; g.fillRect(0, 0, a.w, a.h);
        g.save(); try { a.draw(g, e, now); } catch (err) { /* one broken picture must not stop the page */ } g.restore();
      });
      raf = requestAnimationFrame(loop);
    }
    function build() {
      var e = game.ed, s, gr, worlds, sky = null;
      anim = []; root.textContent = '';
      root.appendChild(el('h1', '', 'Moonerang library'));
      root.appendChild(el('p', 'note lede', 'Everything the game is made of, on one page, drawn by the game\u2019s own code. Tap a colour set to see all of it in that set.'));
      var back = el('a', 'text', 'Back to the game'); back.href = location.pathname; root.appendChild(back);

      s = section('What it should feel like');
      list(s, [
        'A painted tin toy rocket set, flown through a real-looking sky. What you touch looks like the toy. What is behind it looks like space.',
        'Joyful and light. Bright colour, never near-black, never one flat colour.',
        'Calm and wide. A lot of empty sky and few things on screen.',
        'Real physics, said in plain words. Short sentences, no lore, no jargon.',
        'Space missions and launch pads. Not passports, tickets or control panels.',
        'One family of letters and one kind of button.',
        'The view moves to what you are looking at. A change is shown on the rocket itself, never in a small demo beside it.'
      ]);

      s = section('Colour sets', 'Six sets, one per level in turn. Each has a sky colour, a cream, a warm accent, a light and a dark ink.');
      gr = grid(s, 'sets');
      EDITIONS.forEach(function (ed) {
        var b = el('button', 'lib-set' + (ed === e ? ' on' : '')); b.type = 'button';
        b.appendChild(el('strong', '', ed.name));
        [['bg', 'Sky'], ['fg', 'Cream'], ['a', 'Accent'], ['b', 'Light'], ['ink', 'Ink']].forEach(function (k) {
          var chip = el('i'); chip.style.background = ed[k[0]]; chip.title = k[1] + ' ' + ed[k[0]]; b.appendChild(chip);
        });
        b.appendChild(el('span', '', [ed.bg, ed.fg, ed.a, ed.b, ed.ink].join('  ')));
        b.addEventListener('click', function () { game.ed = ed; applyEdition(); build(); });
        gr.appendChild(b);
      });

      s = section('Lettering', 'Seven and nothing else. The narrow one is for names and everything you press, the wide one is for everything you read. The name of the game is a picture.');
      [['page', 'The title of a page'], ['head', 'One step further in, and the main key'], ['part', 'A part of a page, and a key'], ['name', 'A row, a tab, a small key'], ['lead', 'The first sentence of a page says what it is for.'], ['body', 'Planets pull on the rocket and bend its path. The closer it passes, the sharper the turn.'], ['note', 'Captions, dates and what a row adds: Day 2 \u00B7 Thu 31 Dec']].forEach(function (t) {
        var p = el('p', 'lib-type', t[1]); p.style.font = 'var(--f-' + t[0] + ')'; s.appendChild(p);
      });

      s = section('Buttons', 'Every button is the same tin plate. The main one on a page and the picked tab are the plate in dark ink.');
      gr = el('div', 'lib-keys'); s.appendChild(gr);
      [['launch', 'Play'], ['btn primary', 'Got it'], ['btn', 'My rocket'], ['pin', 'Logbook']].forEach(function (k) { var b = el('button', k[0], k[1]); b.type = 'button'; gr.appendChild(b); });
      var tabs = el('div', 'tabs'); ['Body', 'Paint', 'Trail'].forEach(function (t, i) { var b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', i === 1 ? 'true' : 'false'); tabs.appendChild(b); }); gr.appendChild(tabs);

      s = section('Space objects', 'What you meet in a level. Each one moves here as it does in the game. The name in brackets is the function in app.js that draws it.');
      gr = grid(s);
      worlds = [{ x: 28, y: 52, r: 15, kind: 0, tint: 0 }, { x: 80, y: 50, r: 15, kind: 1, tint: 0 }, { x: 132, y: 54, r: 15, kind: 2, tint: 1 }, { x: 176, y: 52, r: 13, kind: 3, tint: 2 }];
      fig(gr, 200, 104, 'Planets', 'Four kinds, lit from one side. They pull on the rocket and bend its path. (space.js)', function (g, e2) {
        if (!sky) sky = filmSky(40, 200, 104, 3, worlds);
        g.drawImage(sky, 0, 0, 200, 104);
        if (!(SPACE && SPACE.ok)) worlds.forEach(function (b) { drawBody(g, b, e2, 0); });
      });
      gr.lastChild.classList.add('wide');
      fig(gr, 150, 104, 'Black hole', INTRO.hole + ' (drawHole)', function (g, e2, now) { drawHole(g, { x: 75, y: 52, r: 13 }, e2, now); });
      fig(gr, 150, 104, 'Pulsar', INTRO.pulsar + ' (drawPulsar)', function (g, e2, now) { drawPulsar(g, { x: 75, y: 52, r: 12 }, e2, now); });
      fig(gr, 150, 104, 'Warp gates', INTRO.gates + ' (drawGate)', function (g, e2, now) {
        drawGate(g, { x: 44, y: 62, nx: 0.8, ny: -0.6 }, e2, now, 1, 1); drawGate(g, { x: 108, y: 44, nx: 0.6, ny: 0.8 }, e2, now, -1, 1);
      });
      fig(gr, 150, 104, 'Dust cloud', INTRO.dust + ' (drawDust)', function (g, e2) { drawDust(g, { x: 75, y: 52, r: 40 }, e2); });
      fig(gr, 150, 104, 'Solar wind', INTRO.wind + ' (drawWind)', function (g, e2, now) { drawWind(g, { x: 75, y: 52, r: 42, nx: 0.94, ny: -0.34 }, e2, now, 1); });
      fig(gr, 150, 104, 'Ring', 'Fly through every one. Unlit, then lit. (drawBeacon)', function (g, e2, now) {
        drawBeacon(g, { x: 46, y: 52 }, e2, false, now, 0); drawBeacon(g, { x: 106, y: 52 }, e2, true, now, 0);
      });
      RINGS.forEach(function (r) {
        fig(gr, 150, 104, 'Ring effect: ' + r.name, 'What a ring does when you fly through it. (ringFx)', function (g, e2, now) {
          var t = (now % 1700) / 1700;
          tinRing(g, 75, 52, 12, 5, true);
          if (t < 0.75) ringFx(g, e2, 75, 52, 12, 30, t / 0.75, r.id);
        });
      });
      EXITS.forEach(function (x) {
        fig(gr, 150, 104, 'Finish effect: ' + x.name, 'How the rocket leaves a finished level. (exitFx)', function (g, e2, now) {
          var t = (now % 2200) / 2200, at = exitFx(g, e2, { x: 14, y: 96, ux: 0.8, uy: -0.6 }, t * 0.4, x.id);
          drawProbe(g, e2, at.x, at.y, 0.8, -0.6, 6, false, now, null, 1.7);
        });
      });
      fig(gr, 150, 104, 'Launch pad and rocket', 'The rocket turns on the pad. The flame grows with the burn. (drawPad, drawProbe)', function (g, e2, now) {
        var a = -1.1 + Math.sin(now / 900) * 0.5, p = 0.5 + 0.5 * Math.sin(now / 1300);
        drawPad(g, e2, 75, 58, 30, 1); drawProbe(g, e2, 75, 58, Math.cos(a), Math.sin(a), 1.2 + 6 * p, true, now, null, 2.6);
      });

      s = section('Rocket parts', 'Every part, as it shows in My rocket, with where it comes from.');
      Object.keys(LOOKS).forEach(function (kind) {
        s.appendChild(el('h3', '', KIND_WORD[kind].charAt(0).toUpperCase() + KIND_WORD[kind].slice(1)));
        gr = grid(s, 'parts');
        LOOKS[kind].forEach(function (item) {
          var f = el('figure', 'lib-fig'), cap = el('figcaption');
          f.appendChild(tileCanvas(function (g) { partDraw(g, e, kind, item); }));
          cap.appendChild(el('strong', '', item.name));
          cap.appendChild(el('span', '', item.fact !== undefined && STORIES[item.fact] ? 'Fact: ' + STORIES[item.fact].t : (item.prize ? 'Weekly prize' : (item.pack ? 'Supporter set' : item.how || 'You start with it'))));
          f.appendChild(cap); gr.appendChild(f);
        });
      });

      s = section('Painted pictures', 'The files in art/. The rockets and the booster are repainted in code for every paint.');
      gr = grid(s, 'art');
      ['station', 'rocket', 'rocket-needle', 'rocket-capsule', 'rocket-moonrocket', 'rocket-lander', 'rocket-redstone', 'rocket-plane', 'rocket-apollo', 'rocket-sls', 'rocket-shuttle', 'mural-nebula', 'mural-ice', 'mural-ember', 'mural-orchid', 'mural-aurora', 'mural-tide', 'booster', 'pad', 'plate', 'clouds'].forEach(function (n) {
        var f = el('figure', 'lib-fig'), im = el('img'); im.src = 'art/' + n + '.webp'; im.alt = ''; im.loading = 'lazy';
        if (n === 'clouds') im.style.background = '#101425';
        f.appendChild(im); f.appendChild(el('figcaption', '', 'art/' + n + '.webp')); gr.appendChild(f);
      });

      s = section('Movement');
      list(s, [
        'Home: the view flies in to the rocket, the station or the planet in 1.5 seconds, and back in 0.7.',
        'My rocket: the view moves close for the boosters and pulls back for the trail and the effects. An effect plays for 2.3 seconds.',
        'Opening: four shots in about 6 seconds. A tap skips it.',
        'How to play: four small films, each a 5 second loop.',
        'When the phone asks for less motion, all of it stands still.'
      ]);
      s = section('Words');
      list(s, ['Levels, tries, burn, My rocket, Ranking, Logbook, Space facts, \u201CDone for today\u201D, \u201CBack home\u201D.', 'Not: systems, probes, launches, power, hangar, board, album, docked.']);
    }
    build();
    document.body.appendChild(root);
    raf = requestAnimationFrame(loop);
  }

  landLeft();
  showHome();
  if (/[?&]library\b/.test(location.search)) showLibrary();
  else if (!TRY && !(store.coached || store.stats.played)) bootThen = playOpening;
  bootStart();
  checkPrize();
  // A badge code in the address: once the home screen is up (after the opening film, for a new player), show the album with it.
  if (specialNow) {
    var spTimer = setInterval(function () {
      if (!homeOn || !$('opening').hidden || openSheet || cam.mode !== 'idle') return;
      clearInterval(spTimer);
      if (specialNow.i === null) { toast('This badge code is not known.', 4200); return; }
      showAlbum(100 + specialNow.i);
      toast(specialNow.fresh ? 'Special badge collected!' : 'You already have this badge.', 4200);
    }, 500);
  }
  window.__flybyUp = true;      // index.html looks for this: without it the start went wrong
})();
