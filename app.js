/* Flyby app: drawing, input, the daily run. Physics lives in core.js.
 *
 * The game: each day brings a run of eight star systems, the same for
 * everyone, each harder than the last. One pool of probes has to last the
 * whole run. Clear all eight and your score is the launches you used.
 */
(function () {
  'use strict';

  var C = window.FlybyCore;
  var W = C.W, DT = C.DT, STAGES = C.STAGES;

  // The six two-ink editions a chart can be printed in.
  // bg ground, fg paper (type, trails), a and b spot colours, ink type on paper.
  var EDITIONS = [
    { name: 'Cobalt',    bg: '#2340C4', fg: '#F5F0E1', a: '#FF5B38', b: '#FFC83A', ink: '#0B1445' },
    { name: 'Pine',      bg: '#0F6B5E', fg: '#F4EBD2', a: '#FF7B3A', b: '#F7C948', ink: '#062B26' },
    { name: 'Vermilion', bg: '#C23A22', fg: '#FBF1DE', a: '#17225C', b: '#FFD45E', ink: '#3A0E06' },
    { name: 'Plum',      bg: '#5A2A82', fg: '#F6EEDD', a: '#FF8C5A', b: '#F8D75E', ink: '#230C38' },
    { name: 'Rose',      bg: '#B0256E', fg: '#FBEFE3', a: '#1C1F6B', b: '#FFD152', ink: '#3B0A24' },
    { name: 'Azure',     bg: '#17699C', fg: '#F4F0E2', a: '#FF6B3D', b: '#FFD152', ink: '#06283E' }
  ];

  var AIM_K = 0.9;                 // world units of arrow per unit of launch speed
  var START_SPEED = 64;            // where the arrow starts: the middle of the power range
  var PROBES = C.PROBES;           // probes for the whole daily run
  var HINT_AFTER = 3;              // misses at one system before a working power is marked
  var FIRST_DAY = Date.UTC(2026, 11, 30);
  var STORE_KEY = 'flyby.v3';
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
  var REAL = { name: 'Night', bg: '#05060A', fg: '#EEF0F2', a: '#D8412C', b: '#F0C27B', ink: '#161B2B', ghost: '#7F97BD' };
  var PROBE_K = 1.9;                          // how large the rocket is drawn on the chart
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Saved state ----------

  var store = loadStore();

  function blankStats() {
    return { played: 0, cleared: 0, streak: 0, best: 0, last: null, bestRun: 0 };
  }
  function loadStore() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
    if (!s || s.v !== 3) s = { v: 3, sound: true, days: {}, stats: blankStats() };
    if (!s.days) s.days = {};
    if (!s.stats) s.stats = blankStats();
    if (!s.look) s.look = { paint: 'classic', trail: 'line' };
    if (!s.look.boost) s.look.boost = 'twin';
    if (!s.seen) s.seen = ['classic', 'line', 'twin'];
    return s;
  }
  function saveStore() {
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
    winAt: 0,             // when the winning flight landed, for the gold sweep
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
    var now = new Date();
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
    game.stage = game.rec.stage + 1;
    loadSystem(game.key + '/' + game.stage, C.tierForStage(game.stage, game.key));
    buildAhead();
    settle();
  }

  // The next system is built in the background while this one is played.
  var builder = null, ahead = null;
  try {
    builder = new Worker('build.js');
    builder.onmessage = function (e) { if (e.data && e.data.level && e.data.gen === C.GEN) ahead = e.data; };
    builder.onerror = function () { builder = null; };
  } catch (err) { builder = null; }
  function buildAhead() {
    if (!builder || game.stage >= STAGES) return;
    var seed = game.key + '/' + (game.stage + 1);
    if (ahead && ahead.seed === seed) return;
    builder.postMessage({ seed: seed, stage: game.stage + 1, day: game.key });
  }

  function loadSystem(seed, tier) {
    // Building a system takes a moment on a phone, so keep the last one.
    var kept = store.cache && store.cache.seed === seed && store.cache.gen === C.GEN ? store.cache.level : null;
    if (!kept && ahead && ahead.seed === seed && ahead.gen === C.GEN) kept = ahead.level;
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

  var NAMES = { hole: 'a black hole', gates: 'warp gates', pulsar: 'a pulsar', dust: 'a dust cloud', wind: 'a solar wind' };
  var INTRO = {
    hole: 'Black hole. It pulls hard.',
    gates: 'Warp gates. In one, out the other.',
    pulsar: 'Pulsar. It pushes you away.',
    dust: 'Dust. It slows you down.',
    wind: 'Solar wind. It blows you along the streaks.'
  };
  // What is new on this chart, in a line.
  function introText() {
    var f = game.level.features || [];
    if (!f.length) return goalText();
    if (f.length === 1) return INTRO[f[0]];
    var both = NAMES[f[0]] + ' and ' + NAMES[f[1]] + '.';
    return both.charAt(0).toUpperCase() + both.slice(1) + (game.stage === STAGES ? ' Last system.' : '');
  }
  function hinted() { return !game.solved && !game.failed && game.shots.length >= HINT_AFTER; }

  // ---------- First run: three steps, each waits until you have done it ----------
  var coach = null;
  var COACH = {
    aim: 'Pull back from the rocket and let go.',
    power: 'Slide to set the power.',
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
  // The first step shows the gesture: a fingertip takes the probe, pulls it back and lets go.
  function drawCoach(g, e, now) {
    var pad = game.level.pad, sp = speedOf(game.aim), ux = game.aim.vx / sp, uy = game.aim.vy / sp;
    var t = now ? (now % 2600) / 2600 : 0.5, pull, alpha;
    if (t < 0.15) { pull = 0; alpha = t / 0.15; }
    else if (t < 0.7) { pull = 1 - Math.pow(1 - (t - 0.15) / 0.55, 3); alpha = 1; }
    else if (t < 0.85) { pull = 1; alpha = 1 - (t - 0.7) / 0.15; }
    else return;
    var x = pad.x - ux * pull * 64, y = pad.y - uy * pull * 64;
    g.strokeStyle = rgba(e.fg, 0.45 * alpha); g.lineWidth = 1.4; g.setLineDash([2, 5]);
    g.beginPath(); g.moveTo(pad.x, pad.y); g.lineTo(x, y); g.stroke();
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
      setMsg('Out of launches. The dotted line shows a way through.');
    } else if (game.solved) {
      var lastOne = game.rec.done === 'won';
      game.state = lastOne ? 'over' : 'cleared';
      elLaunch.textContent = lastOne ? 'Mission report' : 'Next system';
      setMsg(lastOne ? 'All eight linked. Docked at the hangar until tomorrow.' : (n === 1 ? 'Linked first try.' : 'Linked on attempt ' + n + '.'));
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
    elEdition.textContent = game.rec && game.rec.done === 'won' ? 'Tour complete' : 'System ' + game.stage + ' of ' + STAGES;
    // Which attempt this is at this system. The day's pool of launches is only spoken of when it runs low.
    var tries = game.state === 'aim' && !game.solved && !game.failed ? game.rec.shots.length + 1 : Math.max(1, game.flight ? game.rec.shots.length : game.shots.length);
    elProbesN.textContent = tries;
    elProbesWord.textContent = 'Attempt';
    // The run so far: one slot per system, holding the probes it cost. Gold is
    // the system in hand, counting as it goes.
    while (elRun.children.length < STAGES) elRun.appendChild(document.createElement('li'));
    var used = game.rec.used || [], said = [];
    for (i = 0; i < STAGES; i++) {
      var slot = elRun.children[i], here = i === game.stage - 1, n = here ? game.shots.length : (i < game.stage - 1 ? used[i] : 0);
      slot.className = here ? (game.failed ? 'lost' : (game.solved ? 'done' : 'now')) : (i < game.stage - 1 ? 'done' : '');
      slot.textContent = '';
      if (n) said.push('system ' + (i + 1) + ': ' + n);
    }
    elRun.setAttribute('aria-label', said.length ? 'Launches spent. ' + said.join(', ') + '.' : 'No launches spent yet.');
    paintCountShip();
    hangarBadge();
  }

  function shotFrom(vx, vy, sim) {
    return { vx: vx, vy: vy, got: sim.got, end: sim.end, endStep: sim.endStep, path: sim.path, crashBody: sim.crashBody, warps: sim.warps };
  }
  function probesText(n) { return n === 1 ? '1 launch' : n + ' launches'; }
  function speedOf(v) { return Math.sqrt(v.vx * v.vx + v.vy * v.vy); }
  function misses() { return game.solved ? game.shots.length - 1 : game.shots.length; }
  function forecastSeconds() {
    return Math.min(game.level.fore0 + game.level.fore1 * misses(), C.MAX_T);
  }
  function goalText() {
    return game.nq === 1 ? 'Fly through the ring.' : (game.nq === 2 ? 'Fly through both rings in one go.' : 'Fly through all three rings in one go.');
  }
  function beaconTally(got) { return game.nq === 1 ? 'Missed the ring.' : got + ' of ' + game.nq + ' rings.'; }

  function setMsg(t) { elMsg.textContent = t; }

  function applyEdition() {
    var e = game.ed, st = document.documentElement.style;
    st.setProperty('--bg', e.bg); st.setProperty('--fg', e.fg);
    st.setProperty('--a', e.a); st.setProperty('--b', e.b); st.setProperty('--ink', e.ink);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', e.bg);
  }

  // ---------- Layout ----------

  function layout() {
    var cw = window.innerWidth, ch = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var top = document.querySelector('.top').getBoundingClientRect().bottom + 6;
    var bottom = document.querySelector('.bottom').getBoundingClientRect().top - 6;
    if (bottom - top < 120) { top = 0; bottom = ch; }
    var s = Math.min(cw / W, (bottom - top) / C.H);
    view.s = s; view.dpr = dpr; view.w = cw; view.h = ch;
    view.ox = (cw - W * s) / 2;
    view.oy = top + ((bottom - top) - C.H * s) / 2;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    paintBackdrop();
    requestFrame();
  }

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
  function handRing(g, x, y, R, seed) {
    var rnd = C.mulberry32(seed), n = 30, a0 = rnd() * 6.28, i, a, rr;
    g.beginPath();
    for (i = 0; i <= n + 2; i++) {
      a = a0 + i / n * Math.PI * 2; rr = R * (1 + (rnd() - 0.5) * 0.045 + i * 0.0018);
      if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  }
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
    for (i = 0; i < level.bodies.length; i++) { b = level.bodies[i]; if (!b.hole && !b.pulsar) worlds.push(b); }
    var lit = PLANETS && PLANETS.ok && worlds.length <= PLANETS.max && PLANETS.paint(g, worlds, e, now / 1000, px);
    for (i = 0; i < level.bodies.length; i++) {
      b = level.bodies[i];
      if (b.hole || b.pulsar || !lit) drawBody(g, b, e, now);
    }
  }

  function drawBody(g, b, e, now) {
    if (b.hole) { drawHole(g, b, e, now); return; }
    if (b.pulsar) { drawPulsar(g, b, e, now); return; }
    var col = [e.fg, e.a, e.b][b.tint % 3];
    var r = b.r;
    g.save();
    g.translate(b.x, b.y);
    if (b.kind === 1) {                      // ringed: the far half of the ring first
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
    if (b.kind === 1) {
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
      if (!wb.hole && !wb.pulsar) worlds.push({ x: v.ox + wb.x * v.s, y: v.oy + wb.y * v.s, r: wb.r * v.s, kind: wb.kind, tint: wb.tint });
    }
    var real = !!(SPACE && SPACE.ok && worlds.length <= SPACE.max && SPACE.paint(g, v.w, v.h, g.canvas.width / v.w, worlds, C.hashString('sky' + level.seed), rgb01(e.bg).map(function (x) { return x * 0.74; })));
    if (real) skyWash(g, e, level.seed);
    if (v === view) game.sky = real;
    g.translate(v.ox, v.oy);
    g.scale(v.s, v.s);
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

  function drawBeacon(g, q, e, lit, now, popAt) {
    var R = game.level.beaconR, t = now ? now * 0.001 : 0, i, an;
    if (lit) {
      var pt = now && popAt ? (now - popAt) / 380 : 1;
      var sc = pt < 1 && pt >= 0 ? 1 + 0.32 * Math.pow(1 - pt, 3) : 1;
      // Awake: the ring holds, a lamp burns at its centre, and its signal
      // goes out in rings, one after another. A relay, not a sun.
      for (i = 0; i < 2; i++) {
        var ph = (t * 0.42 + i * 0.5 + q.x * 0.013) % 1;
        g.strokeStyle = rgba(e.b, (1 - ph) * 0.75); g.lineWidth = 1.7;
        g.beginPath(); g.arc(q.x, q.y, R + 1.5 + ph * 11, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = rgba(e.b, 0.16);
      g.beginPath(); g.arc(q.x, q.y, (R - 1.4) * sc, 0, Math.PI * 2); g.fill();
      g.strokeStyle = e.b; g.lineWidth = 3.2;
      handRing(g, q.x, q.y, (R - 1.4) * sc, Math.round(q.x * 7 + q.y * 13)); g.stroke();
      g.fillStyle = rgba(e.b, 0.45);
      g.beginPath(); g.arc(q.x, q.y, 7.5 * sc, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFF6D8';
      g.beginPath(); g.arc(q.x, q.y, 3.4 * sc, 0, Math.PI * 2); g.fill();
    } else {
      // Asleep: a ring breathing slowly, a dial inside it barely turning.
      var breath = now ? Math.sin(now * 0.0026 + q.x) * 0.9 : 0;
      g.strokeStyle = rgba(e.fg, 0.92); g.lineWidth = 2.3;
      handRing(g, q.x, q.y, R - 1.4 + breath * 0.6, Math.round(q.x * 7 + q.y * 13)); g.stroke();
      // the relay itself: a small glint that slowly brightens and dims
      var gl = 4.2 + (now ? Math.sin(now * 0.0031 + q.y) * 0.8 : 0);
      g.fillStyle = e.fg;
      g.beginPath();
      g.moveTo(q.x, q.y - gl); g.quadraticCurveTo(q.x + 0.5, q.y - 0.5, q.x + gl, q.y); g.quadraticCurveTo(q.x + 0.5, q.y + 0.5, q.x, q.y + gl);
      g.quadraticCurveTo(q.x - 0.5, q.y + 0.5, q.x - gl, q.y); g.quadraticCurveTo(q.x - 0.5, q.y - 0.5, q.x, q.y - gl);
      g.fill();
    }
  }

  // A warp gate: a turning dashed ring, and an arrow for the way it throws.
  function drawGate(g, q, e, now, spin, k) {
    var R = C.GATE_R;
    g.strokeStyle = e.fg; g.lineWidth = 2.3 * k;
    g.setLineDash([4.2, 3.2]);
    g.lineDashOffset = now ? now * 0.012 * spin : 0;
    g.beginPath(); g.arc(q.x, q.y, R, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    var tx = q.x + q.nx * (R + 13), ty = q.y + q.ny * (R + 13);
    g.lineWidth = 2.3 * k;
    g.beginPath(); g.moveTo(q.x + q.nx * 3, q.y + q.ny * 3); g.lineTo(tx - q.nx * 5, ty - q.ny * 5); g.stroke();
    g.fillStyle = e.fg;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(tx - q.nx * 8 - q.ny * 5, ty - q.ny * 8 + q.nx * 5);
    g.lineTo(tx - q.nx * 8 + q.ny * 5, ty - q.ny * 8 - q.nx * 5);
    g.closePath(); g.fill();
    g.beginPath(); g.arc(q.x, q.y, 2.4, 0, Math.PI * 2); g.fill();
  }

  // The moving parts, in world coordinates. Shared by the screen and the poster.
  function drawPlay(g, e, opts) {
    var level = game.level, i, now = opts.now || 0, k = opts.k || 1;
    g.lineCap = 'round'; g.lineJoin = 'round';
    var zones = level.zones || [];
    for (i = 0; i < zones.length; i++) if (zones[i].type === 'wind') drawWind(g, zones[i], e, now, k);
    // After a win the gold line sweeps along the flight and the misses recede.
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

    // After a loss: a flight that works, as a dotted gold line.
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
      drawGate(g, level.gates[0], e, now, 1, k);
      drawGate(g, level.gates[1], e, now, -1, k);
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
    g.strokeStyle = rgba(e.fg, 0.55); g.lineWidth = 1.6 * k;
    g.beginPath(); g.arc(pad.x, pad.y, 16, 0, Math.PI * 2); g.stroke();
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
      var burn = sl && sl.armed ? 4 + 18 * (sl.len - SLING_MIN) / (SLING_MAX - SLING_MIN) : (now ? 1.8 : 0);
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
      var trail = lookNow('trail');
      if (!won || wk < 1) {
        g.save();
        g.strokeStyle = e.fg; g.lineWidth = 2.6;
        trailStyle(g, e, trail);
        tracePath(g, live.sim.path, 0, live.step, 2, live.sim.warps);
        g.stroke();
        if (trail === 'ribbon') { g.strokeStyle = e.fg; g.lineWidth = 1.6; g.stroke(); }
        g.restore();
      }
      if (won) {
        g.strokeStyle = e.b; g.lineWidth = 3.4;
        tracePath(g, live.sim.path, 0, Math.max(2, Math.floor(live.step * wk)), 2, live.sim.warps);
        g.stroke();
      } else if (fl && live.step > 4) {
        // A heavier stroke just behind the probe: the wet end of the line.
        if (trail === 'comet') {
          g.strokeStyle = rgba(e.b, 0.95); g.lineWidth = 5.4;
          tracePath(g, live.sim.path, Math.max(0, live.step - 80), live.step, 2, live.sim.warps);
          g.stroke();
        }
        g.strokeStyle = rgba(e.fg, trail === 'comet' ? 0.9 : 0.55); g.lineWidth = trail === 'comet' ? 2.6 : 4.4;
        tracePath(g, live.sim.path, Math.max(0, live.step - 30), live.step, 2, live.sim.warps);
        g.stroke();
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
  var ART = {}, artTint = {}, artCount = 0;
  function loadArt(name, src, wide) {
    var im = new Image();
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = wide; c.height = Math.round(wide * im.height / im.width);
      var cg = c.getContext('2d', { willReadFrequently: true }); cg.drawImage(im, 0, 0, c.width, c.height);
      ART[name] = name === 'clouds' ? c : { w: c.width, h: c.height, px: cg.getImageData(0, 0, c.width, c.height) };
      artTint = {}; artCount = 0;
      paintBackdrop(); paintCountShip();
      if (homeOn) { fillHome(); paintHome(); }
      if (openSheet && openSheet.id === 'sheet-hangar') paintHangar();
      requestFrame();
    };
    im.src = src;
  }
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
  function rocketSprite(e, P, Bd) {
    var key = 'r|' + Bd.id + '|' + P.id + '|' + e.fg + e.a + e.b + e.ink, asp = ART[Bd.art].w / ART[Bd.art].h;
    if (artTint[key]) return artTint[key];
    var hull = paintRgb(e, P.hull), nose = paintRgb(e, P.nose), fin = paintRgb(e, P.fin), rim = P.hull === 'fg' ? fin : paintRgb(e, 'fg');
    var stripe = P.stripes ? paintRgb(e, P.stripes) : null, check = P.checks ? paintRgb(e, P.checks) : null, glass = P.win === 'ink' ? null : paintRgb(e, P.win);
    return tintArt(Bd.art, key, function (r, g, b, fx, fy, d, o) {
      var lum = 0.3 * r + 0.59 * g + 0.11 * b, red = isRed(r, g, b), T;
      if (fx > Bd.noseAll || red) {
        T = fx > Bd.nose ? nose : (fx < Bd.fin ? fin : rim);
        tinPx(d, o, T, Math.max(r, lum) / 205, shine(r, g, b), Math.min(255, lum * 1.2));
      } else if (b > r + 12 && b >= g && fx > Bd.glass[0] && fx < Bd.glass[1]) {
        if (glass) tinPx(d, o, glass, 0.5 + lum / 150, 0, lum); else { d[o] = r; d[o + 1] = g; d[o + 2] = b; }
      } else if (fx < Bd.bell) {
        d[o] = r; d[o + 1] = g; d[o + 2] = b;                       // the engine bell stays bare metal
      } else {
        T = hull;
        if (stripe && ((fx > Bd.stripes[0][0] && fx < Bd.stripes[0][1]) || (fx > Bd.stripes[1][0] && fx < Bd.stripes[1][1]))) T = stripe;
        if (check && fx > Bd.checks[0] && fx < Bd.checks[1] && (Math.floor((fx - Bd.checks[0]) / Bd.checks[2]) + Math.floor(fy / (Bd.checks[2] * asp))) % 2 === 0) T = check;
        tinPx(d, o, T, lum / 226, 0, lum);
      }
    });
  }
  function boosterSprite(e, B, P) {
    var colKey = B.col || P.fin, key = 'b|' + colKey + '|' + (B.band || '') + '|' + e.fg + e.a + e.b + e.ink;
    if (artTint[key]) return artTint[key];
    var col = paintRgb(e, colKey), band = B.band ? paintRgb(e, B.band) : null;
    return tintArt('booster', key, function (r, g, b, fx, fy, d, o) {
      var lum = 0.3 * r + 0.59 * g + 0.11 * b;
      if (fx < 0.115 && !isRed(r, g, b)) { d[o] = r; d[o + 1] = g; d[o + 2] = b; return; }
      tinPx(d, o, band && fx > 0.2 && fx < 0.3 ? band : col, Math.max(r, lum) / 205, shine(r, g, b), Math.min(255, lum * 1.2));
    });
  }
  loadArt('rocket', 'art/rocket.webp', 440);
  loadArt('needle', 'art/rocket-needle.webp', 500);
  loadArt('capsule', 'art/rocket-capsule.webp', 400);
  loadArt('booster', 'art/booster.webp', 200);
  loadArt('clouds', 'art/clouds.webp', 256);

  function drawProbe(g, e, x, y, ux, uy, flame, boosters, now, paint, size, body) {
    if (heldProbes && g === waxG) { heldProbes.push([e, x, y, ux, uy, flame, boosters, now, paint, size, body]); return; }
    var P = paint || byId(PAINTS, lookNow('paint')), i, j;
    var Bd = body || byId(BODIES, lookNow('body'));
    if (!ART[Bd.art]) Bd = BODIES[0];
    var painted = !!ART[Bd.art];
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(uy, ux));
    g.scale(size || PROBE_K, size || PROBE_K);
    if (flame > 0.2) {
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
    }
    if (painted) {
      // The painted rocket, with its boosters over the fins.
      var spr = rocketSprite(e, P, Bd), sh = Bd.draw[1] * spr.height / spr.width;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(spr, Bd.draw[0], -sh / 2, Bd.draw[1], sh);
      if (boosters && ART.booster) {
        var Bp = boosters === true ? byId(BOOSTS, lookNow('boost')) : boosters, offp = Bd.hw + Bp.wid, bs = boosterSprite(e, Bp, P), sd;
        for (sd = -1; sd <= 1; sd += 2) g.drawImage(bs, -4.3 - Bp.len, sd * offp - Bp.wid * 1.05, (Bp.len + 1.6) * 1.15, Bp.wid * 2.1);
      }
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
    { id: 'sunday', name: 'Sunday best', hull: 'fg', nose: 'b', fin: 'b', win: 'ink', how: 'Link all eight systems in one day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'racer', name: 'Racer', hull: 'fg', nose: 'a', fin: 'a', win: 'ink', stripes: 'a', how: 'Clear three days in a row.', ok: function (s) { return s.best >= 3; } },
    { id: 'pilot', name: 'Test pilot', hull: 'fg', nose: 'ink', fin: 'ink', win: 'ink', checks: 'ink', how: 'Clear five days.', ok: function (s) { return s.cleared >= 5; } },
    { id: 'night', name: 'Night flight', hull: 'ink', nose: 'b', fin: 'fg', win: 'b', edge: 'fg', how: 'Link all eight with 20 launches or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 20; } },
    { id: 'candy', name: 'Candy', hull: 'a', nose: 'fg', fin: 'b', win: 'ink', stripes: 'fg', how: 'Clear seven days in a row.', ok: function (s) { return s.best >= 7; } },
    { id: 'bluebird', name: 'Bluebird', hull: '#F5F0E1', nose: '#2B6FD6', fin: '#2B6FD6', win: 'ink', stripes: '#2B6FD6', how: 'Fly on two different days.', ok: function (s) { return s.played >= 2; } },
    { id: 'mint', name: 'Mint', hull: '#DFF5E6', nose: '#1E9E7A', fin: '#1E9E7A', win: 'ink', how: 'Fly on four different days.', ok: function (s) { return s.played >= 4; } },
    { id: 'flamingo', name: 'Flamingo', hull: '#FF9DBB', nose: '#FBEFE3', fin: '#C22C74', win: 'ink', how: 'Clear two days in a row.', ok: function (s) { return s.best >= 2; } },
    { id: 'bumble', name: 'Bumblebee', hull: '#F6C453', nose: '#1C2230', fin: '#1C2230', win: 'ink', stripes: '#1C2230', how: 'Clear ten days.', ok: function (s) { return s.cleared >= 10; } },
    { id: 'brass', name: 'Brass band', pack: true, hull: 'b', nose: 'ink', fin: 'ink', win: 'ink', stripes: 'ink', how: 'Supporter set', ok: backer },
    { id: 'hotrod', name: 'Hot rod', pack: true, hull: 'a', nose: 'ink', fin: 'ink', win: 'ink', checks: 'fg', how: 'Supporter set', ok: backer }
  ];
  // One of these is the prize each week, in turn, for finishing that week in the top 10.
  function wonPrize(id) { return function () { return !!store.prizes && store.prizes.indexOf(id) >= 0; }; }
  var PRIZES = [
    { id: 'wk-pennant', name: 'Pennant', hull: '#F5F0E1', nose: '#FFC83A', fin: '#FFC83A', win: 'ink', stripes: '#D8412C' },
    { id: 'wk-ice', name: 'Ice comet', hull: '#DDF3FF', nose: '#17699C', fin: '#5AC8F0', win: 'ink', stripes: '#17699C' },
    { id: 'wk-ember', name: 'Ember', hull: '#1C2230', nose: '#FF5B38', fin: '#FF5B38', win: 'b', edge: '#FF5B38' },
    { id: 'wk-orchid', name: 'Orchid', hull: '#E9D5FF', nose: '#5A2A82', fin: '#5A2A82', win: 'ink', checks: '#5A2A82' },
    { id: 'wk-lime', name: 'Lime racer', hull: '#D9F26B', nose: '#0F6B5E', fin: '#0F6B5E', win: 'ink', stripes: '#0F6B5E' },
    { id: 'wk-royal', name: 'Royal', hull: '#2340C4', nose: '#FFC83A', fin: '#FFC83A', win: 'b', stripes: '#FFC83A' }
  ];
  PRIZES.forEach(function (p) { p.prize = true; p.how = 'Top 10 in its week.'; p.ok = wonPrize(p.id); });
  var SHOP = PAINTS.slice();
  PAINTS = PAINTS.concat(PRIZES);
  var BOOSTS = [
    { id: 'twin', name: 'Twin', len: 3.4, wid: 1.2, how: '', ok: function () { return true; } },
    { id: 'darts', name: 'Darts', len: 4.6, wid: 0.95, tip: 'point', how: 'Fly on three different days.', ok: function (s) { return s.played >= 3; } },
    { id: 'heavy', name: 'Heavy lifters', len: 4.1, wid: 1.7, band: 'fg', how: 'Clear two days.', ok: function (s) { return s.cleared >= 2; } },
    { id: 'tanks', name: 'Gold tanks', len: 3.6, wid: 1.35, col: 'b', band: 'ink', how: 'Link all eight with 24 launches or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 24; } },
    { id: 'white', name: 'Whitewalls', pack: true, len: 3.9, wid: 1.45, col: 'fg', band: 'a', how: 'Supporter set', ok: backer }
  ];
  var TRAILS = [
    { id: 'line', name: 'Line', how: '', ok: function () { return true; } },
    { id: 'crumbs', name: 'Breadcrumbs', how: 'Fly on two different days.', ok: function (s) { return s.played >= 2; } },
    { id: 'comet', name: 'Comet', how: 'Clear three days.', ok: function (s) { return s.cleared >= 3; } },
    { id: 'morse', name: 'Morse', how: 'Clear two days in a row.', ok: function (s) { return s.best >= 2; } },
    { id: 'beads', name: 'Beads', how: 'Fly on five different days.', ok: function (s) { return s.played >= 5; } },
    { id: 'ribbon', name: 'Ribbon', pack: true, how: 'Supporter set', ok: backer }
  ];
  // What a ring does when you link it, and how the rocket leaves a system.
  var RINGS = [
    { id: 'ripple', name: 'Ripple', how: '', ok: function () { return true; } },
    { id: 'burst', name: 'Starburst', how: 'Link all eight systems in one day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'confetti', name: 'Confetti', how: 'Clear four days.', ok: function (s) { return s.cleared >= 4; } }
  ];
  var EXITS = [
    { id: 'burn', name: 'Burn', how: '', ok: function () { return true; } },
    { id: 'stardust', name: 'Stardust', how: 'Fly on three different days.', ok: function (s) { return s.played >= 3; } },
    { id: 'hoops', name: 'Hoops', how: 'Link all eight with 22 launches or fewer.', ok: function (s) { return s.bestRun > 0 && s.bestRun <= 22; } }
  ];
  function trailStyle(g, e, id) {
    if (id === 'crumbs') { g.lineWidth = 3.8; g.lineCap = 'round'; g.setLineDash([0.1, 7.5]); }
    if (id === 'morse') { g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([9, 8, 0.1, 8]); }
    if (id === 'beads') { g.strokeStyle = e.b; g.lineWidth = 6; g.lineCap = 'round'; g.setLineDash([0.1, 13]); }
    if (id === 'ribbon') { g.strokeStyle = e.a; g.lineWidth = 5.6; }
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
    g.strokeStyle = tg; g.lineWidth = 3.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx - f.ux * tail, dy - f.uy * tail); g.stroke();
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
      stripes: [[0.27, 0.288], [0.302, 0.32]], checks: [0.27, 0.33, 0.0145], draw: [-10.4, 24], hw: 1.15, flame: [-2.3, 0.8], how: 'Link all eight systems in one day.', ok: function (s) { return s.cleared >= 1; } },
    { id: 'capsule', name: 'Capsule', art: 'capsule', nose: 0.84, noseAll: 0.885, fin: 0.36, bell: 0.108, glass: [0.49, 0.67],
      stripes: [[0.4, 0.42], [0.44, 0.46]], checks: [0.395, 0.465, 0.0235], draw: [-7.4, 17.5], hw: 3.2, flame: [0.9, 1.25], how: 'Fly on three different days.', ok: function (s) { return s.played >= 3; } }
  ];
  var LOOKS = { paint: PAINTS, boost: BOOSTS, trail: TRAILS, ring: RINGS, exit: EXITS, body: BODIES };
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
    for (var i = 0; i < have.length; i++) if (store.seen.indexOf(have[i].id) < 0) out.push(have[i]);
    return out;
  }
  function hangarBadge() { $('btn-hangar').classList.toggle('fresh', freshLooks().length > 0); }
  function tileCanvas(draw) {
    var c = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 3), g;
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
    g.beginPath(); g.moveTo(8, 58); g.quadraticCurveTo(44, 56, 60, 24); g.stroke();
    if (id === 'ribbon') { g.strokeStyle = e.fg; g.lineWidth = 1.6; g.stroke(); }
    g.setLineDash([]);
    if (id === 'comet') {
      g.strokeStyle = e.b; g.lineWidth = 5.4;
      g.beginPath(); g.moveTo(34, 52); g.quadraticCurveTo(52, 44, 60, 24); g.stroke();
    }
    g.restore();
    drawProbe(g, e, 63, 19, 0.45, -0.89, 0, false, 0, null, 1.7);
  }
  function fillTiles(root, list, kind) {
    root.textContent = '';
    var flying = lookNow(kind);
    list.forEach(function (item) {
      if (item.pack && !game.support && !backer()) return;
      var ok = item.ok(store.stats), on = flying === item.id, e = game.ed;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile' + (on ? ' on' : '') + (ok ? '' : ' locked');
      b.disabled = !ok;
      if (ok) b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.appendChild(tileCanvas(function (g) {
        if (kind === 'body') drawProbe(g, e, 40, 37, 0.78, -0.62, 5, true, 0, null, 2.5, item);
        else if (kind === 'paint') drawProbe(g, e, 42, 36, 0.78, -0.62, 5, true, 0, item, 3);
        else if (kind === 'boost') drawProbe(g, e, 42, 36, 0.78, -0.62, 5, item, 0, null, 3);
        else if (kind === 'trail') trailSample(g, e, item.id);
        else if (kind === 'ring') {
          g.strokeStyle = e.b; g.lineWidth = 2.2; g.beginPath(); g.arc(44, 34, 9, 0, Math.PI * 2); g.stroke();
          ringFx(g, e, 44, 34, 9, 20, 0.4, item.id);
        } else {
          var at = exitFx(g, e, { x: 6, y: 62, ux: 0.78, uy: -0.62 }, 0.26, item.id);
          drawProbe(g, e, at.x, at.y, 0.78, -0.62, 6, false, 0, null, 1.7);
        }
      }));
      var name = document.createElement('strong'); name.textContent = item.name;
      var how = document.createElement('span'); var fx = kind === 'ring' || kind === 'exit'; how.textContent = on ? (fx ? 'In use' : 'Flying now') : (ok ? (fx ? 'Tap to use it' : 'Tap to fly it') : item.how);
      b.appendChild(name); b.appendChild(how);
      b.addEventListener('click', function () {
        store.look[kind] = item.id; saveStore();
        paintHangar(); paintCountShip(); requestFrame();
      });
      root.appendChild(b);
    });
  }
  // The hangar is a station in orbit past the last system. The rocket docks there at the end of a tour.
  // The station, drawn around 0,0 and about 300 wide: a wheel, a hub with lit windows, solar wings,
  // and an arm with the player's own rocket on the end of it.
  // The painted station (art/station.webp). Until it has loaded, or if it is missing, the drawn one below is used.
  var stationArt = new Image(), stationOk = false;
  stationArt.onload = function () { stationOk = true; if (homeOn) paintHome(); if (openSheet && openSheet.id === 'sheet-hangar') paintDock(); };
  stationArt.src = 'art/station.webp';
  function drawStation(g, e) {
    var i, halo = g.createRadialGradient(0, 0, 10, 0, 0, 190);
    halo.addColorStop(0, rgba(e.fg, 0.16)); halo.addColorStop(1, rgba(e.fg, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, 190, 0, Math.PI * 2); g.fill();
    if (stationOk) {
      // the rocket first, so the claw at the end of the arm closes over its tail
      drawProbe(g, e, 139, -116, 0.87, -0.5, 0, true, 0, null, 3);
      g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.shadowColor = 'rgba(0,0,24,0.4)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
      g.drawImage(stationArt, -150, -125, 300, 250);
      g.restore();
      return;
    }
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
  function paintDock() {
    var c = $('hangar-dock'); if (!c) return;
    var d = Math.min(window.devicePixelRatio || 1, 3), w = c.clientWidth || 330, h = 132, g = c.getContext('2d'), e = game.ed, i;
    c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = e.bg; g.fillRect(0, 0, w, h);
    var sh = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.5, h * 0.5, w * 0.8);
    sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(1, 'rgba(0,0,20,0.30)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    for (i = 0; i < 46; i++) {
      var sx = (i * 97.3) % w, sy = (i * 53.7) % h, sr = i % 7 === 0 ? 1.3 : 0.7;
      g.fillStyle = rgba(e.fg, i % 3 ? 0.45 : 0.85); g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }
    var cx = w * 0.4, cy = h * 0.55;
    g.save(); g.translate(cx, cy); g.scale(0.5, 0.5); drawStation(g, e); g.restore();
  }
  function paintHangar() {
    paintDock();
    fillTiles($('hangar-bodies'), BODIES, 'body');
    fillTiles($('hangar-paints'), SHOP, 'paint');
    fillTiles($('hangar-prizes'), PRIZES, 'paint');
    $('hangar-prizes').previousElementSibling.hidden = $('hangar-prizes').previousElementSibling.previousElementSibling.hidden = $('hangar-prizes').hidden = !BOARD;
    fillTiles($('hangar-boosts'), BOOSTS, 'boost');
    fillTiles($('hangar-trails'), TRAILS, 'trail');
    fillTiles($('hangar-rings'), RINGS, 'ring');
    fillTiles($('hangar-exits'), EXITS, 'exit');
    $('support').hidden = !game.support || backer();
    if (game.support) $('support-link').href = game.support;
  }
  function showHangar() {
    paintHangar();
    var have = earned();
    store.seen = [];
    for (var i = 0; i < have.length; i++) store.seen.push(have[i].id);
    saveStore();
    hangarBadge();
    showSheet('sheet-hangar');
  }
  // The rocket beside the probe count wears whatever is flying.
  function paintCountShip() {
    var c = $('count-ship'), d = Math.min(window.devicePixelRatio || 1, 3);
    if (!game.ed) return;
    if (c.width !== 40 * d) { c.width = 40 * d; c.height = 40 * d; }
    var g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, 40, 40);
    drawProbe(g, game.ed, 19, 21, 0.74, -0.67, 3.2, true, 0, null, 2);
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
  // A sewn mission patch for each system of the run. Gold thread for a first try, blue for
  // two or three probes, red for more. A system that was lost or never reached stays unsewn.
  var PATCH_INKS = { gold: ['#D8412C', '#F6C453', '#FFF1CF'], blue: ['#17616B', '#F5F0E1', '#F6C453'], red: ['#1C2230', '#E9DFC6', '#E8705C'] };
  var PATCH_SHAPES = ['M50 3a47 47 0 1 0 .01 0z', 'M50 4C70 10 86 10 94 8v44c0 24-22 38-44 46C28 90 6 76 6 52V8c8 2 24 2 44-4z', 'M50 3a47 47 0 1 0 .01 0z', 'M50 3l41 23.5v47L50 97 9 73.5v-47z'];
  var PATCH_TURN = [-4, 3, -2, 5, 2, -5, 4, -3];
  function patchSet(n, tally, won) {
    var out = '', i;
    for (i = 0; i < n; i++) {
      var linked = i < tally.length && (won || i < tally.length - 1), shots = tally[i], shape = PATCH_SHAPES[i % 4], o = '';
      var got = linked && shots <= 3;
      if (got) {
        var c = PATCH_INKS[shots === 1 ? 'gold' : (shots <= 3 ? 'blue' : 'red')];
        o += '<g filter="url(#sew)">';
        o += '<path d="' + shape + '" fill="' + c[1] + '"/><path d="' + shape + '" fill="url(#thread2)"/>';
        o += '<g transform="translate(50 50) scale(.86) translate(-50 -50)"><path d="' + shape + '" fill="' + c[0] + '"/><path d="' + shape + '" fill="url(#thread)"/></g>';
        o += '<ellipse cx="50" cy="55" rx="30" ry="8" transform="rotate(-18 50 55)" fill="none" stroke="' + c[2] + '" stroke-width="2.2" opacity=".85"/>';
        o += '<path id="pt' + i + '" d="' + (i % 4 === 3 ? 'M21 52a29 29 0 0 1 58 0' : 'M17 50a33 33 0 0 1 66 0') + '" fill="none"/>';
        o += '<text class="pt" font-size="9.5" letter-spacing="1.8" fill="' + c[1] + '"><textPath href="#pt' + i + '" startOffset="50%" text-anchor="middle">SYSTEM ' + (i + 1) + '</textPath></text>';
        o += '<text class="pt" x="50" y="67" text-anchor="middle" font-size="38" fill="' + c[1] + '" stroke="' + c[0] + '" stroke-width="5" paint-order="stroke">' + shots + '</text>';
        o += '<text class="pt" x="50" y="79" text-anchor="middle" font-size="7.6" letter-spacing="1" fill="' + c[2] + '">' + (shots === 1 ? 'FIRST TRY' : 'LAUNCHES') + '</text>';
        o += '</g>';
      } else {
        var lost = i < tally.length && !linked;
        o += '<path class="unsewn" d="' + shape + '"/>';
        if (linked) {
          o += '<text class="pt un" x="50" y="40" text-anchor="middle" font-size="9.5" letter-spacing="1.8">SYSTEM ' + (i + 1) + '</text>';
          o += '<text class="pt un big" x="50" y="68" text-anchor="middle" font-size="30">' + shots + '</text>';
          o += '<text class="pt un" x="50" y="80" text-anchor="middle" font-size="7.6" letter-spacing="1">LAUNCHES</text>';
        } else
        o += '<text class="pt un" x="50" y="' + (lost ? 50 : 60) + '" text-anchor="middle" font-size="' + (lost ? 11.5 : 30) + '" letter-spacing="' + (lost ? 2 : 0) + '">' + (lost ? 'SYSTEM ' + (i + 1) : (i + 1)) + '</text>';
        if (lost) o += '<text class="pt un" x="50" y="66" text-anchor="middle" font-size="11.5" letter-spacing="2">LINK LOST</text>';
      }
      out += '<svg viewBox="0 0 100 100"' + (got ? ' class="sewn"' : '') + ' style="transform:rotate(' + PATCH_TURN[i % 8] + 'deg)" aria-hidden="true">' + o + '</svg>';
    }
    return out;
  }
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
        for (var side = -1; side <= 1; side += 2) {
          var shed = byId(BOOSTS, lookNow('boost')), along = 12 + 18 * k, out = (3 + shed.wid) * PROBE_K + 16 * k;
          g.save();
          g.translate(f.x + f.ux * along - f.uy * out * side, f.y + f.uy * along + f.ux * out * side);
          g.rotate(Math.atan2(f.uy, f.ux) + side * t * 2.6);
          g.globalAlpha = 1 - t * t;
          g.scale(PROBE_K, PROBE_K);
          g.fillStyle = e[shed.col || byId(PAINTS, lookNow('paint')).fin];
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
        icx = (view.ox + game.level.pad.x * view.s) * d;
        icy = (view.oy + game.level.pad.y * view.s) * d;
        var rx = Math.max(icx, canvas.width - icx), ry = Math.max(icy, canvas.height - icy);
        ir = Math.sqrt(rx * rx + ry * ry) * ik;
        ctx.save();
        ctx.beginPath(); ctx.arc(icx, icy, ir, 0, Math.PI * 2); ctx.clip();
      }
    }
    ctx.drawImage(backdrop, sx, sy);
    ctx.setTransform(d * view.s, 0, 0, d * view.s, d * view.ox + sx, d * view.oy + sy);
    drawBodies(ctx, game.level, game.ed, reduceMotion ? 0 : now, d * view.s);
    // Everything the player marks on the sky is drawn like wax pencil on a photograph:
    // it goes to its own layer, which is then broken up by a waxy grain. The rocket is
    // a solid object, so it is held back and drawn on top afterwards.
    if (waxC.width !== canvas.width || waxC.height !== canvas.height) { waxC.width = canvas.width; waxC.height = canvas.height; }
    var wg = waxC.getContext('2d');
    wg.setTransform(1, 0, 0, 1, 0, 0);
    wg.clearRect(0, 0, waxC.width, waxC.height);
    wg.setTransform(d * view.s, 0, 0, d * view.s, d * view.ox + sx, d * view.oy + sy);
    heldProbes = []; waxG = wg;
    drawPlay(wg, game.ed, { aim: game.state === 'aim', flight: game.flight, sling: drag && drag.sling ? drag : null, now: reduceMotion ? 0 : now, k: Math.min(1.5, 1 / Math.min(1, view.s)) });
    var held = heldProbes; heldProbes = null; waxG = null;
    wg.setTransform(1, 0, 0, 1, 0, 0);
    wg.globalCompositeOperation = 'destination-in';
    wg.fillStyle = waxGrain(wg);
    wg.fillRect(0, 0, waxC.width, waxC.height);
    wg.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(waxC, 0, 0); ctx.restore();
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
      // The two boosters fall away behind it.
      var bs = speedOf(v);
      game.fx.push({ type: 'boost', x: game.level.pad.x, y: game.level.pad.y, ux: v.vx / bs, uy: v.vy / bs, t0: performance.now() + 150, dur: 1100 });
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
      sound('beacon', got + 3 - game.nq);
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

  function endFlight(fl, now) {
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
      if (game.stage >= STAGES) { rec.done = 'won'; runWon = true; recordRun(); }
      else {
        rec.stage = game.stage; rec.shots = [];
        // Cleared with the very last probe: nothing is left for the next system.
        if (usedSoFar() >= PROBES) {
          rec.done = 'lost'; spent = true; game.failed = true;
          if (!rec.counted) { rec.counted = true; store.stats.streak = 0; }
        }
      }
      saveStore();
      sound(runWon ? 'fanfare' : 'win'); buzz([20, 60, 20, 60, 40]);
      settle();
      if (spent) {
        setMsg('Linked with your last launch. That ends the run.');
        setTimeout(function () { if (game.failed && !openSheet) showResult(); }, reduceMotion ? 600 : 3000);
      }
      if (runWon) setTimeout(function () { if (game.rec.done === 'won' && !openSheet) showResult(); }, reduceMotion ? 300 : 2300);
    } else {
      var what = sim.end === 'lost' ? 'Drifted off' : (sim.end === 'fuel' ? 'Out of fuel'
        : (game.level.bodies[sim.crashBody].hole ? 'Into the black hole' : 'Crashed'));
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
        game.rec.done = 'lost';
        showLoss(now);
        settle();
        setMsg(what + '. Out of launches. The dotted line shows a way through.');
        setTimeout(function () { if (game.failed && !openSheet) showResult(); }, reduceMotion ? 600 : 3000);
      } else {
        settle();
        var tail = left === 1 ? ' Last launch today.' : (left <= 8 ? ' ' + left + ' launches left today.' : '');
        if (game.shots.length === HINT_AFTER) setMsg('The mark on the slider shows the right power.' + tail);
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
    if (STORIES.length) { store.stories = store.stories || {}; store.stories[storyIndex()] = 1; }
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

  // The power bar: where the knob sits, and the gold mark once it is earned.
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
    // The gold mark is easy to land on.
    if (hinted()) { var m = powerShare(speedOf(game.level.solution)); if (Math.abs(p - m) < 0.02) p = m; }
    p = p < 0 ? 0 : (p > 1 ? 1 : p);
    var sp = C.VMIN + p * (C.VMAX - C.VMIN), cur = speedOf(game.aim);
    setAim(game.aim.vx / cur * sp, game.aim.vy / cur * sp);
  }
  var powerDrag = -1;
  function powerFromEvent(ev) {
    var r = elTrack.getBoundingClientRect();
    setPower((ev.clientX - r.left - 11) / (r.width - 22));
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
    if (gx * gx + gy * gy <= SLING_GRAB * SLING_GRAB) {      // took hold of the probe
      drag = { id: ev.pointerId, sling: true, keep: { vx: game.aim.vx, vy: game.aim.vy }, armed: null, px: pd.x, py: pd.y, len: 0 };
      slingPull(ev);
      return;
    }
    drag = {
      id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp,
      tx: game.aim.vx * AIM_K, ty: game.aim.vy * AIM_K
    };
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (!drag || ev.pointerId !== drag.id || game.state !== 'aim') return;
    if (drag.sling) { slingPull(ev); return; }
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    var dt = Math.max(ev.timeStamp - drag.t, 1);
    // Slow drags are fine adjustments, quick ones are sweeps.
    var speed = Math.sqrt(dx * dx + dy * dy) / dt;
    var gain = 0.3 + Math.min(1.25, speed * 1.1);
    drag.tx += dx / view.s * gain;
    drag.ty += dy / view.s * gain;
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

  // The one big key: launch, move on, or see how the day went.
  elLaunch.addEventListener('click', function () {
    if (game.state === 'aim') launch();
    else if (game.state === 'cleared') nextSystem();
    else if (game.state === 'over') showResult();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && openSheet) { closeSheet(); return; }
    if (openSheet || homeOn || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var big = ev.shiftKey ? 8 : 1;
    var vx = game.aim.vx, vy = game.aim.vy;
    var sp = Math.sqrt(vx * vx + vy * vy);
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      if (game.state !== 'aim') return;
      var an = (ev.key === 'ArrowLeft' ? -1 : 1) * 0.25 * big * Math.PI / 180;
      setAim(vx * Math.cos(an) - vy * Math.sin(an), vx * Math.sin(an) + vy * Math.cos(an));
      ev.preventDefault();
    } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      if (game.state !== 'aim') return;
      var ns = sp + (ev.key === 'ArrowUp' ? 0.5 : -0.5) * big;
      setAim(vx / sp * ns, vy / sp * ns);
      ev.preventDefault();
    } else if ((ev.key === ' ' || ev.key === 'Enter') && document.activeElement === document.body) {
      elLaunch.click();
      ev.preventDefault();
    }
  });

  // ---------- Sheets ----------

  var openSheet = null, lastFocus = null, countdownTimer = 0;
  var scrim = $('scrim');

  function showSheet(id) {
    if (openSheet) closeSheet(true);
    var el = $(id);
    lastFocus = document.activeElement;
    el.hidden = false; scrim.hidden = false;
    void el.offsetHeight;               // let the closed position paint first
    el.classList.add('open'); scrim.classList.add('open');
    openSheet = el;
    el.scrollTop = 0;
    el.focus({ preventScroll: true });   // not a button: Space must not trigger one by accident
  }
  function closeSheet(instant) {
    var el = openSheet;
    if (!el) return;
    openSheet = null;
    clearInterval(countdownTimer);
    el.classList.remove('open'); scrim.classList.remove('open');
    var done = function () { if (openSheet !== el) el.hidden = true; if (!openSheet) scrim.hidden = true; };
    if (instant) done(); else setTimeout(done, reduceMotion ? 10 : 480);
    requestFrame();
    if (el.id === 'sheet-result' && game.rec && game.rec.done && !homeOn) showHome();
    else if (homeOn) { fillHome(); paintHome(); }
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
  function storyIndex() { return (dayNumber(game.date) - 1) % STORIES.length; }
  function storiesRead() { return Object.keys(store.stories || {}).length; }

  // Launches spent at each of today's systems; the one the run ended on last.
  function runTally() {
    var rec = game.rec, out = rec.used.slice();
    if (rec.done === 'lost') out.push(rec.shots.length);
    return out;
  }

  // How the day went: shown once the run is won or lost.
  function showResult() {
    var rec = game.rec, won = rec.done === 'won', tally = runTally();
    $('result-title').textContent = won ? 'All eight linked with ' + probesText(usedSoFar())
      : 'Out of launches at system ' + (rec.stage + 1);
    $('result-sub').textContent = 'Grand Tour No. ' + dayNumber(game.date) + ' \u00B7 ' + dayLabel(game.date);

    // One bar per system: its height is the probes it cost.
    var bars = $('result-bars'), max = 1, i;
    for (i = 0; i < tally.length; i++) max = Math.max(max, tally[i]);
    bars.textContent = '';
    bars.setAttribute('aria-label', 'Launches used at each system: ' + tally.join(', ') + (won ? '' : ' (out of launches at the last one)'));
    for (i = 0; i < STAGES; i++) {
      var b = document.createElement('i');
      if (i < tally.length) {
        b.style.height = Math.max(14, tally[i] / max * 100) + '%';
        b.textContent = tally[i];
        b.className = !won && i === tally.length - 1 ? 'lost' : 'win';
      } else {
        b.className = 'none';
      }
      b.style.animationDelay = (i * 45) + 'ms';
      bars.appendChild(b);
    }
    $('result-tour').innerHTML = patchSet(STAGES, tally, won);
    $('result-tour').setAttribute('role', 'img');
    $('result-tour').setAttribute('aria-label', 'Mission patches. Launches spent at each system: ' + tally.join(', ') + '.');
    $('tour-note').textContent = won
      ? 'A patch for each system linked in three launches or fewer. Gold means first try.'
      : 'A patch for each system linked in three launches or fewer. The run ended at system ' + tally.length + '.';
    $('result-stamp').innerHTML = '<svg viewBox="0 0 112 60" aria-hidden="true"><g filter="url(#inkstamp)" opacity=".86"><rect x="2" y="2" width="108" height="56" rx="4" fill="none" stroke-width="3"/>' +
      '<text class="pt" x="56" y="25" text-anchor="middle" font-size="13" letter-spacing="2">' + (won ? 'MISSION' : 'OUT OF') + '</text><text class="pt" x="56" y="45" text-anchor="middle" font-size="15.5" letter-spacing="1.6">' + (won ? 'COMPLETE' : 'PROBES') + '</text></g></svg>';
    $('result-stamp').className = 'stamp' + (won ? '' : ' lost');
    var st = store.stats;
    figures($('result-figures'), [['Streak', st.streak], ['Best streak', st.best], ['Fewest launches', st.bestRun || '\u2013']]);
    var story = STORIES.length ? STORIES[storyIndex()] : null;
    $('result-story').hidden = !(story && won);
    $('result-story').textContent = story && won ? 'New in the logbook: ' + story.t + '.' : '';
    var fresh = freshLooks(), names = [];
    for (var f = 0; f < fresh.length; f++) names.push(fresh[f].name);
    $('result-new').hidden = $('btn-hangar-result').hidden = !names.length;
    $('result-new').textContent = names.length ? 'New in the hangar: ' + names.join(', ') + '.' : '';
    boardEdit = false;
    paintJoin();
    if (canSend(rec) && store.name && rec.sent !== true) sendRun();
    else if (BOARD && rec.sent === true && !board) loadBoard();
    clearInterval(countdownTimer);
    var next = $('result-next');
    var tick = function () {
      var now = new Date();
      if (dayKey(now) !== game.key) { next.textContent = 'A new run is waiting.'; return; }
      var mid = new Date(now); mid.setHours(24, 0, 0, 0);
      var s = Math.max(0, Math.floor((mid - now) / 1000));
      next.textContent = 'Next run in ' + pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60);
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
    showSheet('sheet-result');
  }

  function showStats() {
    var st = store.stats;
    var pairs = [['Runs', st.played], ['Cleared', st.cleared], ['Streak', st.streak], ['Fewest launches', st.bestRun || '\u2013']];
    var box = $('log-cards'), got = Object.keys(store.stories || {}).map(Number).sort(function (a, b) { return a - b; });
    box.textContent = '';
    $('log-title').textContent = 'Stories from home: ' + got.length + ' of ' + STORIES.length;
    got.forEach(function (ix) {
      var s = STORIES[ix]; if (!s) return;
      var card = document.createElement('article'), pic = document.createElement('div'), name = document.createElement('h4'), text = document.createElement('p');
      card.className = 'card'; pic.className = 'plate'; text.className = 'note';
      pic.innerHTML = storyPlate(PLATES[ix % PLATES.length]);
      name.textContent = s.t; text.textContent = s.s;
      card.appendChild(pic); card.appendChild(name); card.appendChild(text);
      if (s.u) { var more = document.createElement('a'); more.className = 'text more'; more.target = '_blank'; more.rel = 'noopener'; more.href = s.u; more.textContent = 'More on Wikipedia'; card.appendChild(more); }
      box.appendChild(card);
    });
    $('log-more').textContent = got.length >= STORIES.length ? 'You have them all.'
      : (got.length ? (STORIES.length - got.length) + ' more to bring home. Link all eight systems in a day to get the next one.'
        : 'Link all eight systems in a day and you bring a story home.');
    figures($('stats-figures'), pairs);
    var rec = store.days[dayKey(new Date())];
    var done = rec && rec.done, at = rec ? rec.stage + 1 : 1;
    $('stats-today').textContent = !rec ? 'Today: eight systems, ' + PROBES + ' launches. Not started.'
      : (done === 'won' ? 'Today: all eight linked.'
        : (done === 'lost' ? 'Today: out of launches at system ' + at + '. A new run starts at midnight.'
          : 'Today: on system ' + at + ' of ' + STAGES + '.'));
    $('btn-install').hidden = !installEvent;
    $('btn-board-log').hidden = !BOARD;
    $('stats-actions').hidden = false;
    showSheet('sheet-stats');
  }

  $('btn-home').addEventListener('click', function () { showHome(); });
  $('btn-dock').addEventListener('click', function () { closeSheet(); });
  $('btn-hangar').addEventListener('click', showHangar);
  $('btn-hangar-log').addEventListener('click', showHangar);
  $('btn-hangar-result').addEventListener('click', showHangar);
  $('btn-help').addEventListener('click', function () { showSheet('sheet-help'); });

  // ---------- The shared board ----------
  // A finished run can go on the day's board under a name the player picks.
  // The phone sends its launches; the server flies them again and keeps its own count.

  var BOARD = (function () {
    var over = null;
    try { over = localStorage.getItem('flyby.board'); } catch (e) { over = null; }   // a tester's own server
    return over || BOARD_URL;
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
      boardErr = e.refused ? 'The board did not accept this run.' : 'The board can\u2019t be reached right now.';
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
      boardErr = 'The board can\u2019t be reached right now.';
      paintJoin(); paintBoard();
    });
  }

  // The part of the result sheet that puts the run on the board.
  function paintJoin() {
    var rec = game.rec, box = $('board-join'), sent = rec && rec.sent === true;
    var able = canSend(rec) && rec.sent !== 'refused';
    box.hidden = !able && !(canSend(rec) && boardErr);
    $('btn-board').hidden = !BOARD || !sent;
    if (box.hidden) return;
    var you = board && board.day.you, week = board && board.week.you, rank = '';
    if (boardBusy && !sent) rank = 'Sending your run\u2026';
    else if (boardErr) rank = boardErr;
    else if (sent && you) {
      rank = ordinal(you.rank) + ' of ' + board.day.count + ' today';
      if (week && board.week.count > 1) rank += ', ' + ordinal(week.rank) + ' this week';
    }
    $('board-rank').textContent = rank;
    var form = $('board-form'), showForm = able && (!store.name || boardEdit || (!sent && !boardBusy));
    form.hidden = !showForm;
    $('board-rename').hidden = !sent || showForm;
    var send = $('board-send'), input = $('board-name');
    send.disabled = boardBusy;
    send.textContent = sent ? 'Save' : (boardErr ? 'Try again' : 'Join');
    if (showForm && document.activeElement !== input) input.value = store.name || '';
  }
  $('board-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('board-name'), name = input.value.replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!name) { input.focus(); return; }
    store.name = name; saveStore();
    boardEdit = false;
    input.blur();
    sendRun();
  });
  $('board-rename').addEventListener('click', function () {
    boardEdit = true;
    paintJoin();
    $('board-name').focus();
  });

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
    $('board-actions').hidden = !(boardErr && !board);
    if (!board) {
      sub.textContent = dayLabel(game.date);
      note.textContent = boardErr || 'Fetching the board\u2026';
      return;
    }
    var b = week ? board.week : board.day, i, r;
    var score = function (x) { return week ? x.points : (x.won ? x.probes : x.cleared + '/' + STAGES); };
    sub.textContent = (week ? dayLabel(dayFromKey(b.from)) + ' to ' + dayLabel(dayFromKey(b.to)) : dayLabel(game.date)) +
      (b.count ? ' \u00B7 ' + b.count + (b.count === 1 ? ' pilot' : ' pilots') : '');
    var seen = false;
    for (i = 0; i < b.top.length; i++) { r = b.top[i]; if (r.you) seen = true; list.appendChild(boardRow(r, score(r), false)); }
    if (b.you && !seen) list.appendChild(boardRow({ rank: b.you.rank, name: b.you.name, you: true }, score(b.you), true));
    list.setAttribute('aria-label', week ? 'This week, most points first' : 'Today, fewest launches first');
    note.textContent = !b.count ? (week ? 'Nobody has finished a run this week yet.' : 'Nobody has finished today\u2019s run yet.')
      : (week ? 'Each day you clear scores ' + (PROBES + 1) + ' minus the launches you used. The week runs Monday to Sunday.'
        : 'Fewest launches first. Runs that fell short follow, furthest first.');
  }
  function showBoard() {
    showSheet('sheet-board');
    paintBoard();
    loadBoard();
  }
  $('btn-board').addEventListener('click', showBoard);
  $('btn-board-log').addEventListener('click', showBoard);
  $('board-retry').addEventListener('click', loadBoard);
  $('seg-day').addEventListener('click', function () { boardWhich = 'day'; paintBoard(); });
  $('seg-week').addEventListener('click', function () { boardWhich = 'week'; paintBoard(); });
  $('help-board').hidden = !BOARD;

  var toastTimer = 0;
  function toast(t) {
    var el = $('toast');
    el.textContent = t;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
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
      var notes = [523.25, 659.25, 783.99];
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
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline play is optional */ });
    });
  }

  // ---------- Go ----------

  window.addEventListener('resize', layout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { bandStop(); return; }
    bandStart();
    // Left open overnight: move on to the new day's run.
    if (game.state !== 'fly' && dayKey(new Date()) !== game.key) {
      if (openSheet) closeSheet(true);
      startDaily();
    }
    requestFrame();
  });

  // The opening: a box, and what comes out of it. A tap skips it.
  var elCard = $('title-card'), cardMarkup = elCard ? elCard.outerHTML : '', cardTimer = 0;
  function dropCard() {
    clearTimeout(cardTimer);
    if (elCard) { elCard.remove(); elCard = null; }
  }
  // quick: the name and straight in, for anyone who has flown before.
  function runCard(quick) {
    if (!elCard) return;
    if (quick) elCard.classList.add('quick');
    $('title-day').textContent = 'Grand Tour No. ' + dayNumber(new Date()) + ' \u00B7 ' + dayLabel(new Date());
    elCard.addEventListener('pointerdown', dropCard);
    cardTimer = setTimeout(dropCard, quick ? 1000 : (reduceMotion ? 1000 : 9300));
  }
  runCard(!!(store.coached || store.stats.played));
  if (/[?&]thanks=flyby(&|$)/.test(location.search)) {
    store.supporter = true; saveStore();
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* the address just keeps its tail */ }
    hangarBadge();
    setTimeout(function () { toast('Thank you. The supporter set is in your hangar.'); }, 1400);
  }
  $('btn-opening').addEventListener('click', function () {
    closeSheet(true);
    dropCard();
    var holder = document.createElement('div');
    holder.innerHTML = cardMarkup;
    elCard = holder.firstChild;
    document.body.appendChild(elCard);
    runCard(false);
  });
  if (document.fonts && document.fonts.load) document.fonts.load('600 78px Jost');

  // ---------- Home: the station. You start here, and you dock here when the tour is done. ----------
  var elHome = $('home'), homeOn = false, homeTimer = 0;
  function mondayOf(d) { var m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }
  function prizeFor(d) {
    var m = mondayOf(d), n = PRIZES.length, wk = Math.round((Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) - Date.UTC(2026, 11, 28)) / 6048e5);
    return PRIZES[((wk % n) + n) % n];
  }
  function untilMidnight() {
    var now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
    var m = Math.max(1, Math.ceil((mid - now) / 60000)), hh = Math.floor(m / 60);
    return hh ? hh + ' h ' + (m % 60) + ' min' : m + ' min';
  }
  function fillHome() {
    var rec = game.rec, done = rec.done, st = store.stats, started = rec.stage > 0 || rec.shots.length > 0, now = new Date();
    var stale = dayKey(now) !== game.key;
    $('home-title').textContent = done && !stale ? 'Docked' : 'Flyby';
    $('home-sub').textContent = 'Grand Tour No. ' + dayNumber(stale ? now : game.date) + ' \u00B7 ' + dayLabel(stale ? now : game.date);
    var big, dim, key, got = [];
    if (stale) { big = 'A new tour is ready.'; dim = 'Eight new systems.'; key = 'Fly today\u2019s tour'; }
    else if (done) {
      big = 'Next tour in ' + untilMidnight();
      dim = done === 'won' ? 'All eight linked with ' + probesText(usedSoFar()) + '.' : 'Out of launches at system ' + (rec.stage + 1) + '.';
      key = 'Today\u2019s report';
      var tally = runTally(), sewn = 0, gold = 0, i;
      for (i = 0; i < tally.length; i++) if ((done === 'won' || i < tally.length - 1) && tally[i] <= 3) { sewn++; if (tally[i] === 1) gold++; }
      if (sewn) got.push(sewn + (sewn === 1 ? ' patch' : ' patches') + (gold ? ', ' + gold + ' gold' : ''));
      var fresh = freshLooks(), names = [];
      for (i = 0; i < fresh.length; i++) names.push(fresh[i].name);
      if (names.length) got.push('New in the hangar: ' + names.slice(0, 2).join(', ') + (names.length > 2 ? ' and ' + (names.length - 2) + ' more' : ''));
      if (done === 'won' && STORIES.length) got.push('New in the logbook: ' + STORIES[storyIndex()].t);
    } else {
      big = started ? 'System ' + game.stage + ' of ' + STAGES + '.' : 'Eight systems today.';
      dim = (st.streak > 1 ? st.streak + ' days in a row' : 'A new tour every day') + (st.bestRun ? ' \u00B7 best ' + st.bestRun + ' launches' : '');
      key = started ? 'Carry on' : 'Fly today\u2019s tour';
    }
    $('home-big').textContent = big; $('home-dim').textContent = dim; $('home-play').textContent = key;
    var list = $('home-got'); list.textContent = ''; list.hidden = !got.length;
    got.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; list.appendChild(li); });
    var nf = freshLooks().length;
    $('home-hangar').classList.toggle('fresh', nf > 0);
    $('home-hangar-n').textContent = nf ? nf + ' new' : earned().length + ' parts';
    var you = board && board.week && board.week.you;
    $('home-board').hidden = !BOARD;
    $('home-board-n').textContent = you ? ordinal(you.rank) + ' this week' : 'This week';
    $('home-log-n').textContent = storiesRead() + ' of ' + STORIES.length + ' stories';
    var strip = $('home-prize'); strip.hidden = !BOARD;
    if (BOARD) {
      var p = prizeFor(now), left = 6 - ((now.getDay() + 6) % 7), when = left ? left + (left === 1 ? ' day left.' : ' days left.') : 'It ends tonight.';
      $('home-prize-t').textContent = you ? 'You\u2019re ' + ordinal(you.rank) + ' this week' : 'This week\u2019s prize';
      $('home-prize-s').textContent = p.ok() ? 'You already own the ' + p.name + ' paint.'
        : (you && you.rank <= 10 ? 'Stay in the top 10 to win the ' + p.name + ' paint. ' + when
          : 'Top 10 on Sunday win the ' + p.name + ' paint. ' + when);
      var c = $('home-prize-ship'), d = Math.min(window.devicePixelRatio || 1, 3), g = c.getContext('2d');
      c.width = 64 * d; c.height = 44 * d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, 64, 44);
      drawProbe(g, game.ed, 30, 24, 0.94, -0.34, 4, true, 0, p, 2.3);
    }
  }
  function paintHome() {
    if (!homeOn) return;
    var c = $('home-sky'), w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2.5), g = c.getContext('2d'), e = game.ed;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    var box = $('home-scene').getBoundingClientRect();
    var S = Math.max(0.45, Math.min(1.3, box.width / 400, box.height / 300));
    var cx = box.left + box.width * 0.42, cy = box.top + box.height * 0.5;
    var worlds = [{ x: cx + 168 * S, y: cy + 118 * S, r: 28 * S, kind: 1, tint: 0 }, { x: box.left + box.width * 0.86, y: box.top + 34, r: 10 * S, kind: 3, tint: 1 }];
    var real = !!(SPACE && SPACE.ok && SPACE.paint(g, w, h, d, worlds, 41, rgb01(e.bg).map(function (x) { return x * 0.74; })));
    if (real) skyWash(g, e, 5);
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = e.bg; g.fillRect(0, 0, c.width, c.height); }
    g.setTransform(d, 0, 0, d, 0, 0);
    if (box.height > 96) { g.save(); g.translate(cx, cy); g.scale(S, S); drawStation(g, e); g.restore(); }
  }
  function showHome() {
    homeOn = true; elHome.hidden = false;
    document.querySelector('.top').inert = document.querySelector('.bottom').inert = true;
    fillHome(); paintHome();
    clearInterval(homeTimer); homeTimer = setInterval(fillHome, 20000);
    if (BOARD && store.id && !board) loadBoard();
  }
  function hideHome() {
    homeOn = false; elHome.hidden = true; clearInterval(homeTimer);
    document.querySelector('.top').inert = document.querySelector('.bottom').inert = false;
    requestFrame();
  }
  // Last week's place on the board, asked once a week: the top 10 take that week's paint.
  function checkPrize() {
    if (!BOARD || !store.id) return;
    var sun = mondayOf(new Date()); sun.setDate(sun.getDate() - 1);
    var k = dayKey(sun);
    if (store.prizeSeen === k) return;
    boardCall('/board', { day: k, id: store.id }).then(function (b) {
      var you = b && b.week && b.week.you, p = prizeFor(sun);
      store.prizeSeen = k;
      if (you && you.rank <= 10 && !p.ok()) {
        store.prizes = store.prizes || []; store.prizes.push(p.id);
        toast('You finished ' + ordinal(you.rank) + ' last week. The ' + p.name + ' paint is in your hangar.');
      }
      saveStore(); hangarBadge(); if (homeOn) fillHome();
    }, function () { /* asked again next time */ });
  }
  $('home-play').addEventListener('click', function () {
    if (dayKey(new Date()) !== game.key) { location.reload(); return; }
    if (game.rec.done) showResult(); else hideHome();
  });
  $('home-hangar').addEventListener('click', showHangar);
  $('home-board').addEventListener('click', showBoard);
  $('home-log').addEventListener('click', showStats);
  $('home-help').addEventListener('click', function () { showSheet('sheet-help'); });
  $('home-prize').addEventListener('click', function () { boardWhich = 'week'; showBoard(); });
  window.addEventListener('resize', function () { if (homeOn) paintHome(); });

  // For testers: opening the game with ?reset in the address clears today's run, so it can be flown again.
  if (/[?&]reset(=|&|$)/.test(location.search)) {
    delete store.days[dayKey(new Date())]; saveStore();
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* the address just keeps its tail */ }
  }
  syncSound();
  startDaily();
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  showHome();
  checkPrize();
})();
