/* Flyby core: physics and system generation.
 *
 * Everything here must give bit-identical results on every device, because
 * each system is generated on the phone from a seed alone (the date and the
 * stage number). So this file uses only + - * / and Math.sqrt (exact under
 * IEEE 754) and integer hashing. No Math.sin / cos / atan2 / pow / exp:
 * browsers may round those differently.
 */
(function (root) {
  'use strict';

  var W = 360, H = 600;            // world size, in world units
  var DT = 1 / 120;                // fixed physics step, seconds
  var MAX_T = 10;                  // seconds of flight before the probe runs dry
  var MAX_STEPS = Math.round(MAX_T / DT);
  var MARGIN = 70;                 // how far off the chart a probe may stray
  var BEACON_R = 19;               // default beacon radius; each system sets its own
  var GATE_R = 14;                 // warp gate radius
  var HOLE_R = 7;                  // a black hole's event horizon
  var PULSAR_R = 8;                // a pulsar: it pushes instead of pulling
  var DUST_K = 1 - 0.7 * DT;       // speed kept per step inside a dust cloud
  var WIND_A = 85;                 // a solar wind's push, units per second squared
  var RING_IN = 1.24, RING_OUT = 2.275;   // a gas giant's rings, in the giant's own radii: a band the probe crashes in
  var PROBE_R = 3;
  var VMIN = 40, VMAX = 95;        // launch speed range: the band where flights bend usefully
  var PAD_Y = 545;
  var STAGES = 8;                  // systems in a daily run
  var PROBES = 32;                 // probes for the whole run: four a system
  var GEN = 10;                    // bump when generation changes, so saved systems are rebuilt

  // One degree of rotation, as literals (see the note at the top).
  var COS1 = 0.9998476951563913, SIN1 = 0.01745240643728351;

  function hashString(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Fly one probe. Returns where it went and how it ended.
   * end: 'win' (every beacon in one flight), 'crash', 'lost', 'fuel'.
   * warps lists the steps at which the probe jumped through a warp gate.
   * A pulsar is a body with negative mu, so it repels. Zones are discs that
   * act on a probe inside them: dust slows it, wind pushes it one way.
   * A gas giant is a body with rings the probe crashes in: ring is then true. */
  // Where a point sits in a giant's rings, squared and in the giant's radii.
  // The rings are a circle seen at an angle, so on the chart they are an oval:
  // (tx, ty) is the way its long side runs and tk how flat it is. No
  // trigonometry, so every device gets the same answer.
  function ringRho2(b, x, y) {
    var dx = x - b.x, dy = y - b.y, u = dx * b.tx + dy * b.ty, v = (dy * b.tx - dx * b.ty) / b.tk;
    return (u * u + v * v) / (b.r * b.r);
  }
  // Is a disc of radius m at (x, y) wholly clear of a giant's rings? Checked at
  // its middle and at eight points round its edge.
  var ROUND = [1, 0, 0.7071, 0.7071, 0, 1, -0.7071, 0.7071, -1, 0, -0.7071, -0.7071, 0, -1, 0.7071, -0.7071];
  function clearOfRings(b, x, y, m) {
    var lo = RING_IN * RING_IN, hi = RING_OUT * RING_OUT, q = ringRho2(b, x, y), i;
    if (q > lo && q < hi) return false;
    for (i = 0; i < 16; i += 2) { q = ringRho2(b, x + ROUND[i] * m, y + ROUND[i + 1] * m); if (q > lo && q < hi) return false; }
    return true;
  }
  function simulate(level, vx, vy, record, limit) {
    var bodies = level.bodies, beacons = level.beacons || [], gates = level.gates, zones = level.zones;
    var nb = bodies.length, nq = beacons.length, nz = zones ? zones.length : 0;
    var x = level.pad.x, y = level.pad.y;
    var path = record ? new Float32Array((MAX_STEPS + 1) * 2) : null;
    var hits = [], warps = [], got = 0, i, j;
    for (j = 0; j < nq; j++) hits.push(-1);
    if (path) { path[0] = x; path[1] = y; }
    var steps = limit && limit < MAX_STEPS ? limit : MAX_STEPS;
    var end = 'fuel', endStep = steps, crashBody = -1, ring = false;
    var rIn2 = RING_IN * RING_IN, rOut2 = RING_OUT * RING_OUT;
    var br = level.beaconR || BEACON_R, br2 = br * br, gr2 = GATE_R * GATE_R;
    var inGate = false;

    for (i = 1; i <= steps; i++) {
      var ax = 0, ay = 0, hit = -1;
      for (j = 0; j < nb; j++) {
        var b = bodies[j];
        var dx = b.x - x, dy = b.y - y;
        var d2 = dx * dx + dy * dy;
        var d = Math.sqrt(d2);
        if (d < b.r + PROBE_R) { hit = j; break; }
        if (b.giant) { var rr = ringRho2(b, x, y); if (rr > rIn2 && rr < rOut2) { hit = j; ring = true; break; } }
        var k = b.mu / (d2 * d);
        ax += dx * k; ay += dy * k;
      }
      if (hit >= 0) { end = 'crash'; endStep = i - 1; crashBody = hit; break; }
      vx += ax * DT; vy += ay * DT;
      for (j = 0; j < nz; j++) {
        var z = zones[j], zx = z.x - x, zy = z.y - y;
        if (zx * zx + zy * zy <= z.r * z.r) {
          if (z.type === 'dust') { vx *= DUST_K; vy *= DUST_K; }
          else { vx += z.nx * WIND_A * DT; vy += z.ny * WIND_A * DT; }
        }
      }
      x += vx * DT; y += vy * DT;

      // Warp gates: fly into one and the other throws the probe out the way
      // it points, at the speed it came in with.
      if (gates) {
        var at = -1;
        for (j = 0; j < 2; j++) {
          var wx = gates[j].x - x, wy = gates[j].y - y;
          if (wx * wx + wy * wy <= gr2) at = j;
        }
        if (at < 0) inGate = false;
        else if (!inGate) {
          var out = gates[1 - at], sp = Math.sqrt(vx * vx + vy * vy);
          x = out.x; y = out.y;
          vx = out.nx * sp; vy = out.ny * sp;
          inGate = true;
          warps.push(i);
        }
      }

      if (path) { path[i * 2] = x; path[i * 2 + 1] = y; }
      for (j = 0; j < nq; j++) {
        if (hits[j] < 0) {
          var ex = beacons[j].x - x, ey = beacons[j].y - y;
          if (ex * ex + ey * ey <= br2) { hits[j] = i; got++; }
        }
      }
      if (nq > 0 && got === nq) { end = 'win'; endStep = i; break; }
      if (x < -MARGIN || x > W + MARGIN || y < -MARGIN || y > H + MARGIN) {
        end = 'lost'; endStep = i; break;
      }
    }
    return { path: path, hits: hits, got: got, end: end, endStep: endStep, crashBody: crashBody, ring: ring, warps: warps };
  }

  function clampSpeed(vx, vy) {
    var s = Math.sqrt(vx * vx + vy * vy);
    if (s < 1e-9) return { vx: 0, vy: -VMIN };
    var t = s < VMIN ? VMIN : (s > VMAX ? VMAX : s);
    return { vx: vx / s * t, vy: vy / s * t };
  }

  /* How demanding each of the day's eight systems is. r is the beacon radius:
   * big rings are easy to thread, small ones are not. deg and pct are the
   * wobble a solution must survive (degrees of aim, share of speed), and they
   * stay generous all the way up: later systems are harder because more is
   * going on, not because the answer is a hair wide. turn is the least bending
   * a solution must have, in radians. show and more size the dotted forecast
   * as shares of the answer's own flight: how much of it the forecast gives
   * away before the first launch, and how much more after every miss. That is
   * the main dial of the day's climb: each system shows less than the one
   * before. features lists the phenomena in the system, and the solution has
   * to make use of each. */
  var FEATURES = ['hole', 'gates', 'pulsar', 'dust', 'wind', 'giant'];

  // Each day has a theme: one phenomenon that the day is about. A week, Monday
  // to Sunday, is a fresh shuffle of the six phenomena and one mixed day, so
  // no two weeks run in the same order and no weekday belongs to one thing.
  function dayIndex(day) {             // days since 1 January 1970, which was a Thursday
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || '');
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : -1;
  }
  function weekOrder(w) {
    var rng = mulberry32(hashString('week' + GEN + ':' + w));
    var f = FEATURES.concat([null]), i, j, t;
    for (i = f.length - 1; i > 0; i--) { j = Math.floor(rng() * (i + 1)); t = f[i]; f[i] = f[j]; f[j] = t; }
    return f;
  }
  function themeOf(day) {
    var d = dayIndex(day);
    if (d < 0) return null;
    var w = Math.floor((d + 3) / 7), f = weekOrder(w), last = weekOrder(w - 1)[6], i;
    // Monday is never the same as the Sunday before it. Only the first six days
    // are ever swapped, so a week's Sunday is always the one its shuffle gave.
    for (i = 1; f[0] === last && i < 6; i++) if (f[i] !== last) { f[0] = f[i]; f[i] = last; }
    return f[(d + 3) % 7];
  }
  // A themed day: levels 4 to 6 have the theme alone and the last two pair it
  // with a guest, a different one each. On about half of those days a visitor
  // takes level 5 or 6, another phenomenon on its own, so a day is never just
  // five of the same. A mixed day has all six between levels 4 and 8.
  function planDay(day) {
    var rng = mulberry32(hashString('plan' + GEN + ':' + day));
    var f = FEATURES.slice(), i, j, t, theme = themeOf(day);
    for (i = f.length - 1; i > 0; i--) { j = Math.floor(rng() * (i + 1)); t = f[i]; f[i] = f[j]; f[j] = t; }
    if (theme) {
      f.splice(f.indexOf(theme), 1);
      var plan = { 4: [theme], 5: [theme], 6: [theme], 7: [theme, f[0]], 8: [theme, f[1]] }, v = rng();
      if (v < 0.5) plan[v < 0.25 ? 5 : 6] = [f[2]];
      return plan;
    }
    return { 4: [f[0]], 5: [f[1]], 6: [f[2]], 7: [f[3], f[4]], 8: [f[5], f[Math.floor(rng() * 5)]] };
  }

  // Three rings are the normal level. On Wednesday, Friday and Sunday the last level has a fourth one, so the week starts easy and the
  // hard ones are spread out. Only from this day on: earlier days stay exactly as they were played, because the Logbook builds them
  // again. That level is kinder in return: bigger rings, and no more tries than level 7 by the estimate, which does not feel a fourth
  // ring as much as a person does (the owner found four rings hard; five and six are out).
  var FOUR_FROM = '2027-01-04';
  function fourRings(day) { var w = (dayIndex(day) + 3) % 7; return day >= FOUR_FROM && w > 0 && w % 2 === 0; }   // Monday is 0
  function tierForStage(n, day) {
    var t;
    if (n <= 1) t = { beacons: 1, r: 28, turn: 1.1, minBodies: 1, maxBodies: 1, minT: 1.6, show: 1.0, more: 0.3 };
    else if (n === 2) t = { beacons: 2, r: 25, turn: 1.7, minBodies: 2, maxBodies: 2, minT: 2.1, show: 0.92, showMin: 0.3, more: 0.2, aim: 2.4 };
    else if (n === 3) t = { beacons: 3, r: 23, turn: 2.0, minBodies: 2, maxBodies: 2, minT: 2.4, show: 0.88, showMin: 0.3, more: 0.18, aim: 2.55 };
    else if (n === 4) t = { beacons: 3, r: 22, turn: 1.6, minBodies: 1, maxBodies: 2, minT: 2.4, show: 0.84, showMin: 0.3, more: 0.16, aim: 2.7 };
    else if (n === 5) t = { beacons: 3, r: 22, turn: 1.6, minBodies: 2, maxBodies: 2, minT: 2.4, show: 0.84, showMin: 0.3, more: 0.15, aim: 2.85 };
    else if (n === 6) t = { beacons: 3, r: 21, turn: 1.6, minBodies: 2, maxBodies: 2, minT: 2.5, show: 0.8, showMin: 0.3, more: 0.14, aim: 3.0 };
    else if (n === 7) t = { beacons: 3, r: 21, turn: 1.5, minBodies: 1, maxBodies: 2, minT: 2.5, show: 0.8, showMin: 0.3, more: 0.14, aim: 3.15 };
    else t = { beacons: 3, r: 20, turn: 1.5, minBodies: 2, maxBodies: 2, minT: 2.6, show: 0.8, showMin: 0.3, more: 0.14, aim: 3.3 };
    if (n >= 8 && fourRings(day)) { t.beacons = 4; t.r = 22; t.gap = 16; t.aim = 3.15; }
    t.deg = 2; t.pct = 0.04;
    t.features = n >= 4 ? planDay(day || '')[n > 8 ? 8 : n] : [];
    if (t.features.indexOf('gates') >= 0) t.turn = 1.2;   // a warp does the turning
    return t;
  }

  function far(x, y, o, min) {
    var dx = x - o.x, dy = y - o.y;
    return Math.sqrt(dx * dx + dy * dy) >= min;
  }

  // How much room a body takes on the chart: a gas giant's rings count.
  function reach(b) { return b.giant ? b.r * RING_OUT : b.r; }

  function placeBodies(rng, pad, tier, hole, pulsar, giant) {
    var n = tier.minBodies + Math.floor(rng() * (tier.maxBodies - tier.minBodies + 1));
    var bodies = [], tries, j, ok;
    if (giant) {
      // A gas giant: wider than any other world, a pull to match, and rings
      // the probe crashes in. It takes up the room of a world or two.
      var gr = 33 + rng() * 5, gx = 95 + rng() * 170, gy = 170 + rng() * 190;
      var gtx = 0.72 + rng() * 0.28, gty = Math.sqrt(1 - gtx * gtx) * (rng() < 0.5 ? -1 : 1);
      var gk = 0.3 + rng() * 0.12, gmu = 1500 * gr * gr * (1.25 + 0.35 * rng());
      if (!far(gx, gy, pad, gr * RING_OUT + 80)) return null;
      bodies.push({ x: gx, y: gy, r: gr, mu: gmu, kind: 1, tint: Math.floor(rng() * 3), giant: true, tx: gtx, ty: gty, tk: gk });
      n = hole || pulsar ? 1 : (n > 1 ? 2 : n + 1);
    }
    for (tries = 0; bodies.length < n && tries < 200; tries++) {
      var r = 13 + rng() * 17;
      var x = 45 + rng() * 270;
      var y = 85 + rng() * 345;
      var mu = 1500 * r * r * (0.8 + 0.4 * rng());
      var kind = Math.floor(rng() * 4);
      var tint = Math.floor(rng() * 3);
      ok = far(x, y, pad, r + 125);
      for (j = 0; ok && j < bodies.length; j++) ok = far(x, y, bodies[j], r + reach(bodies[j]) + (bodies[j].giant ? 34 : 72));
      if (ok) bodies.push({ x: x, y: y, r: r, mu: mu, kind: kind === 1 ? 2 : kind, tint: tint });   // only a gas giant has rings, so rings always mean the same thing
    }
    if (bodies.length !== n) return null;
    if (hole) {
      // Tiny to look at, heavier than the largest world.
      ok = false;
      for (tries = 0; !ok && tries < 80; tries++) {
        var hx = 60 + rng() * 240, hy = 110 + rng() * 290;
        var hmu = 1500 * 33 * 33 * (0.9 + 0.25 * rng());
        ok = far(hx, hy, pad, 170);
        for (j = 0; ok && j < bodies.length; j++) ok = far(hx, hy, bodies[j], reach(bodies[j]) + (bodies[j].giant ? 50 : 100));
        if (ok) bodies.push({ x: hx, y: hy, r: HOLE_R, mu: hmu, kind: 0, tint: 0, hole: true });
      }
      if (!ok) return null;
    }
    if (pulsar) {
      // Pushes about as hard as a middling world pulls.
      ok = false;
      for (tries = 0; !ok && tries < 80; tries++) {
        var px = 60 + rng() * 240, py = 110 + rng() * 300;
        var pmu = -1500 * 24 * 24 * (0.85 + 0.3 * rng());
        ok = far(px, py, pad, 150);
        for (j = 0; ok && j < bodies.length; j++) ok = far(px, py, bodies[j], reach(bodies[j]) + (bodies[j].giant ? 44 : 78));
        if (ok) bodies.push({ x: px, y: py, r: PULSAR_R, mu: pmu, kind: 0, tint: 0, pulsar: true });
      }
      if (!ok) return null;
    }
    return bodies;
  }

  // Dust clouds and solar winds: discs that act on a probe inside them.
  function placeZones(rng, pad, bodies, types) {
    var zones = [];
    for (var t = 0; t < types.length; t++) {
      var ok = false;
      for (var tries = 0; !ok && tries < 80; tries++) {
        var r = 40 + rng() * 12;
        var x = 55 + rng() * 250, y = 120 + rng() * 300;
        var nx, ny, m2;
        do { nx = rng() * 2 - 1; ny = rng() * 2 - 1; m2 = nx * nx + ny * ny; } while (m2 > 1 || m2 < 0.05);
        var m = Math.sqrt(m2), j;
        ok = far(x, y, pad, r + 75);
        for (j = 0; ok && j < bodies.length; j++) ok = far(x, y, bodies[j], r + reach(bodies[j]) + 10);
        for (j = 0; ok && j < zones.length; j++) ok = far(x, y, zones[j], r + zones[j].r + 12);
        if (ok) zones.push({ type: types[t], x: x, y: y, r: r, nx: nx / m, ny: ny / m });
      }
      if (!ok) return null;
    }
    return zones;
  }

  function placeGates(rng, pad, bodies, zones) {
    var gates = [];
    for (var tries = 0; gates.length < 2 && tries < 120; tries++) {
      var x = 48 + rng() * 264, y = 95 + rng() * 370;
      // Which way the gate throws the probe: a random unit vector.
      var nx, ny, m2;
      do { nx = rng() * 2 - 1; ny = rng() * 2 - 1; m2 = nx * nx + ny * ny; } while (m2 > 1 || m2 < 0.05);
      var m = Math.sqrt(m2);
      var ok = far(x, y, pad, 100);
      var j;
      for (j = 0; ok && j < bodies.length; j++) ok = far(x, y, bodies[j], (bodies[j].hole || bodies[j].pulsar ? 40 : reach(bodies[j]) + 26) + GATE_R);
      for (j = 0; ok && j < zones.length; j++) ok = far(x, y, zones[j], zones[j].r + GATE_R + 8);
      if (ok && gates.length) ok = far(x, y, gates[0], 135);
      if (ok) gates.push({ x: x, y: y, nx: nx / m, ny: ny / m });
    }
    return gates.length === 2 ? gates : null;
  }

  // Four rings or more sit evenly along the flight, each nudged a little.
  function spread(rng, nq) {
    var f = [], i, a = 0.17, g = (1 - a) / (nq - 1);
    for (i = 0; i < nq - 1; i++) f.push(a + g * i + (rng() - 0.5) * g * 0.36);
    f.push(1);
    return f;
  }
  // Try to turn one candidate flight into a set of beacons. Returns null if
  // the flight is dull or cramped.
  function beaconsFromFlight(rng, level, vx, vy, tier) {
    var sim = simulate(level, vx, vy, true);
    var p = sim.path, bodies = level.bodies, pad = level.pad, gates = level.gates, zones = level.zones;
    var last = sim.end === 'crash' ? sim.endStep - 40 : sim.endStep;
    var iEnd = -1, i, j;
    // The solution has to stay on the visible chart up to its last beacon.
    for (i = 1; i <= last; i++) {
      var x = p[i * 2], y = p[i * 2 + 1];
      if (x < 30 || x > W - 30 || y < 68 || y > H - 34) break;
      iEnd = i;
    }
    var minSteps = Math.round(tier.minT / DT), maxSteps = Math.round(7 / DT);
    if (iEnd < minSteps) return null;
    if (iEnd > maxSteps) iEnd = minSteps + Math.floor(rng() * (maxSteps - minSteps));
    iEnd -= Math.floor(rng() * 30);

    // A gated system has to need its gates: the flight must warp, with room
    // on both sides of the jump for a beacon.
    var warpAt = sim.warps.length ? sim.warps[0] : -1;
    if (gates && (warpAt < 60 || warpAt > iEnd - 90)) return null;

    // Likewise a dust cloud or a solar wind: the flight has to spend a good
    // third of a second inside it. And it has to come close enough to a pulsar
    // to be pushed about.
    for (j = 0; j < zones.length; j++) {
      var inside = 0, zr2 = zones[j].r * zones[j].r;
      for (i = 1; i <= iEnd; i++) {
        var zdx = p[i * 2] - zones[j].x, zdy = p[i * 2 + 1] - zones[j].y;
        if (zdx * zdx + zdy * zdy <= zr2) inside++;
      }
      if (inside < 42) return null;
    }
    for (j = 0; j < bodies.length; j++) {
      if (!bodies[j].pulsar) continue;
      var near = 1e9;
      for (i = 1; i <= iEnd; i += 2) {
        var qdx = p[i * 2] - bodies[j].x, qdy = p[i * 2 + 1] - bodies[j].y, qd = qdx * qdx + qdy * qdy;
        if (qd < near) near = qd;
      }
      if (near > 72 * 72) return null;
    }
    // And a gas giant: the flight has to go over or under it, or round the tip
    // of its rings. So it has to cross the line the rings lie along, out past
    // the giant itself and no further than a little way beyond the rings.
    for (j = 0; j < bodies.length; j++) {
      if (!bodies[j].giant) continue;
      var gb = bodies[j], used = false, side = 0;
      for (i = 1; i <= iEnd && !used; i += 2) {
        var gdx = p[i * 2] - gb.x, gdy = p[i * 2 + 1] - gb.y, gv = gdy * gb.tx - gdx * gb.ty, gu = gdx * gb.tx + gdy * gb.ty;
        var sgn = gv > 0 ? 1 : -1;
        if (side && sgn !== side && (gu < 0 ? -gu : gu) < gb.r * (RING_OUT + 0.9)) used = true;
        side = sgn;
      }
      if (!used) return null;
    }

    // Arc length and total turning along the flight, without trigonometry:
    // for tiny steps the turn angle equals its sine, the normalised cross
    // product. A warp is a jump, not a distance flown, so it adds nothing.
    var S = new Float64Array(iEnd + 1), turn = 0, w = 0;
    var pdx = p[2] - p[0], pdy = p[3] - p[1];
    var pl = Math.sqrt(pdx * pdx + pdy * pdy);
    S[1] = pl;
    for (i = 2; i <= iEnd; i++) {
      if (w < sim.warps.length && sim.warps[w] === i) { w++; S[i] = S[i - 1]; pl = 0; continue; }
      var dx = p[i * 2] - p[i * 2 - 2], dy = p[i * 2 + 1] - p[i * 2 - 1];
      var l = Math.sqrt(dx * dx + dy * dy);
      S[i] = S[i - 1] + l;
      if (l > 1e-9 && pl > 1e-9) {
        var c = (pdx * dy - pdy * dx) / (pl * l);
        turn += c < 0 ? -c : c;
      }
      pdx = dx; pdy = dy; pl = l;
    }
    if (turn < tier.turn) return null;    // not enough bending: dull

    var nq = tier.beacons;
    for (var attempt = 0; attempt < 6; attempt++) {
      // Where along the flight each beacon sits; the last is always the far end.
      var fr = nq === 3 ? [0.2 + rng() * 0.16, 0.54 + rng() * 0.16, 1]
        : (nq === 2 ? [0.4 + rng() * 0.18, 1] : (nq === 1 ? [1] : spread(rng, nq)));
      var bs = [], ok = true;
      for (var q = 0; q < nq && ok; q++) {
        var at = iEnd;
        if (fr[q] < 1) {
          var target = S[iEnd] * fr[q];
          at = 1;
          while (at < iEnd && S[at] < target) at++;
        }
        var bx = p[at * 2], by = p[at * 2 + 1];
        ok = far(bx, by, pad, 110);
        for (j = 0; ok && j < bodies.length; j++) ok = far(bx, by, bodies[j], bodies[j].r + tier.r + (bodies[j].pulsar ? 16 : 8));
        for (j = 0; ok && j < bodies.length; j++) if (bodies[j].giant) ok = clearOfRings(bodies[j], bx, by, tier.r + 4);
        for (j = 0; ok && gates && j < 2; j++) ok = far(bx, by, gates[j], tier.r + GATE_R + 8);
        for (j = 0; ok && j < bs.length; j++) ok = far(bx, by, bs[j], tier.r * 2 + (tier.gap || 44));
        if (ok) bs.push({ x: bx, y: by });
      }
      if (ok) return { beacons: bs, turn: turn, steps: iEnd };
    }
    return null;
  }

  // A fair solution survives a wobbly thumb: every whole degree out to deg
  // either way, at full speed and tier.pct faster and slower, must still
  // collect everything.
  function isForgiving(level, vx, vy, tier, steps, deg) {
    var sp = [1, 1 - tier.pct, 1 + tier.pct];
    var limit = steps + 180;               // a wobbled flight may run a little late, not forever
    var aims = [], side, a, s;
    for (side = -1; side <= 1; side += 2) {
      var rx = vx, ry = vy;
      for (a = 1; a <= deg; a++) {
        var nx = rx * COS1 - side * ry * SIN1;
        ry = side * rx * SIN1 + ry * COS1;
        rx = nx;
        aims.push(rx, ry);
      }
    }
    // The far corners fail most often, so try them first and give up early.
    for (a = aims.length - 2; a >= 0; a -= 2) {
      for (s = 2; s >= 0; s--) {
        if (simulate(level, aims[a] * sp[s], aims[a + 1] * sp[s], false, limit).end !== 'win') return false;
      }
    }
    for (s = 1; s < 3; s++) {
      if (simulate(level, vx * sp[s], vy * sp[s], false, limit).end !== 'win') return false;
    }
    return true;
  }

  /* How many launches a system is likely to cost. A stand-in player: before
   * each launch they choose, from everything the dotted forecast makes look
   * right (it wakes all it can inside the forecast and does not crash or leave
   * there), one launch at random, and fly it with a slightly unsteady thumb.
   * Each miss lengthens the forecast; after three the gold mark gives the
   * power away. Returns the expected number of launches. No trigonometry, so
   * every device gets the same number. */
  var TOL = 0.07;                            // how far from its target a system's cost may sit
  var EST_A = 81, EST_S = 19;                // aims every two degrees, nineteen powers
  function survey(level) {
    var nq = level.beacons.length, n = EST_A * EST_S;
    var win = new Uint8Array(n), gone = new Uint8Array(n), endAt = new Int32Array(n), hit = new Int32Array(n * nq);
    var ux = 1, uy = 0, a, s, k, j, t, i = 0;
    for (a = 0; a < 10; a++) { t = ux * COS1 + uy * SIN1; uy = uy * COS1 - ux * SIN1; ux = t; }
    for (a = 0; a < EST_A; a++) {
      for (s = 0; s < EST_S; s++, i++) {
        var sp = VMIN + (VMAX - VMIN) * s / (EST_S - 1);
        var r = simulate(level, ux * sp, uy * sp, false);
        win[i] = r.end === 'win' ? 1 : 0;
        gone[i] = r.end === 'crash' || r.end === 'lost' ? 1 : 0;
        endAt[i] = r.endStep;
        for (j = 0; j < nq; j++) hit[i * nq + j] = r.hits[j];
      }
      for (k = 0; k < 2; k++) { t = ux * COS1 + uy * SIN1; uy = uy * COS1 - ux * SIN1; ux = t; }
    }
    var sol = Math.sqrt(level.solution.vx * level.solution.vx + level.solution.vy * level.solution.vy);
    var mark = Math.round((sol - VMIN) / (VMAX - VMIN) * (EST_S - 1));
    return { nq: nq, win: win, gone: gone, endAt: endAt, hit: hit, mark: mark };
  }
  function costOf(sv, fore0, fore1) {
    var nq = sv.nq, win = sv.win, gone = sv.gone, endAt = sv.endAt, hit = sv.hit, mark = sv.mark;
    var alive = 1, cost = 0, a, s, k, j, i;
    for (k = 0; k < 14 && alive > 0.002; k++) {
      var h = (fore0 + fore1 * k) / DT, best = -1, count = 0, sum = 0;
      for (a = 0; a < EST_A; a++) {
        for (s = 0; s < EST_S; s++) {
          if (k >= 3 && (s < mark - 1 || s > mark + 1)) continue;
          i = a * EST_S + s;
          if (gone[i] && endAt[i] <= h) continue;
          var seen = 0;
          for (j = 0; j < nq; j++) if (hit[i * nq + j] >= 0 && hit[i * nq + j] <= h) seen++;
          if (seen < best) continue;
          if (seen > best) { best = seen; count = 0; sum = 0; }
          // The thumb lands on a neighbour as often as on the spot.
          var w = win[i], m = 1;
          if (a > 0) { w += win[i - EST_S]; m++; }
          if (a < EST_A - 1) { w += win[i + EST_S]; m++; }
          if (s > 0) { w += win[i - 1]; m++; }
          if (s < EST_S - 1) { w += win[i + 1]; m++; }
          sum += w / m; count++;
        }
      }
      cost += alive;
      alive *= 1 - (count ? sum / count : 0);
    }
    return cost;
  }
  function estimate(level) { return costOf(survey(level), level.fore0, level.fore1); }

  /* Build the star system for a seed. The trick: fly a probe first, then put
   * the beacons where it went. Every system is therefore solvable by design,
   * and none is shown until its solution has passed the fairness check. */
  function generate(seed, tier) {
    var rng = mulberry32(hashString('flyby' + GEN + ':' + seed));
    // What this system is made of.
    var feats = tier.features || [];
    var hole = feats.indexOf('hole') >= 0, gated = feats.indexOf('gates') >= 0, pulsar = feats.indexOf('pulsar') >= 0, giant = feats.indexOf('giant') >= 0;
    var zoneTypes = [];
    if (feats.indexOf('dust') >= 0) zoneTypes.push('dust');
    if (feats.indexOf('wind') >= 0) zoneTypes.push('wind');
    // Each system wants its own kind of launch: gentle, medium or hard. Without
    // this every answer would sit at low power, where flights bend most easily.
    var band = Math.floor(rng() * 3);
    var lo = VMIN + 6, span = (VMAX - 8 - lo) / 3;

    var surveys = 0;
    for (var round = 0; round < 8000; round++) {
      // If a fair system is slow to turn up, ask for a little less rather than
      // keep the player waiting. Counted in rounds, never in milliseconds, so
      // every device still lands on the same system.
      var deg = tier.deg - Math.floor(round / 250);
      // Four rings in a cramped chart can take forever: then it gets three.
      if (round && round % 5000 === 0 && tier.beacons > 3) { var fewer = {}; for (var tk in tier) fewer[tk] = tier[tk]; fewer.beacons--; tier = fewer; }
      if (deg < 1) deg = 1;                  // never less than a degree either way
      var anyBand = round >= 120;

      var pad = { x: 70 + rng() * 220, y: PAD_Y };
      var bodies = placeBodies(rng, pad, tier, hole, pulsar, giant);
      if (!bodies) continue;
      var zones = placeZones(rng, pad, bodies, zoneTypes);
      if (!zones) continue;
      var gates = gated ? placeGates(rng, pad, bodies, zones) : null;
      if (gated && !gates) continue;
      var level = { seed: seed, beaconR: tier.r, features: feats, pad: pad, bodies: bodies, zones: zones, gates: gates, beacons: [] };
      for (var k = 0; k < 40; k++) {
        // A launch direction in the upper half-disc, by rejection sampling.
        var ux, uy, m2;
        do {
          ux = rng() * 2 - 1; uy = -rng();
          m2 = ux * ux + uy * uy;
        } while (m2 > 1 || m2 < 0.05 || uy * uy < 0.08 * m2);
        var m = Math.sqrt(m2);
        var speed = anyBand ? lo + rng() * span * 3 : lo + (band + rng()) * span;
        var vx = ux / m * speed, vy = uy / m * speed;
        var found = beaconsFromFlight(rng, level, vx, vy, tier);
        if (!found) continue;
        level.beacons = found.beacons;
        if (!isForgiving(level, vx, vy, tier, found.steps, deg)) { level.beacons = []; continue; }
        level.solution = { vx: vx, vy: vy };
        // The forecast, in seconds of this system's own answer. From the second
        // system on, its length and its growth per miss are set to whatever
        // makes this system cost what its place in the day asks for; a system
        // that cannot be brought within TOL of that is thrown back. The day's
        // targets sit further apart than twice TOL, so a day always climbs.
        var secs = found.steps * DT, show = tier.show, more = tier.more, cost = 0;
        if (tier.aim) {
          var sv = survey(level), gap = 1e9;
          surveys++;
          for (var grow = 0; grow < 3; grow++) {
            var mo = tier.more * (1 - 0.28 * grow);
            for (var q = 0; tier.showMin + q * 0.04 <= tier.show + 1e-9; q++) {
              var sh = tier.showMin + q * 0.04, c = costOf(sv, sh * secs, mo * secs);
              var g = c > tier.aim ? c - tier.aim : tier.aim - c;
              if (g < gap - 1e-9) { gap = g; show = sh; more = mo; cost = c; }
            }
          }
          // Only a search that has run very long may settle for less.
          if (gap > TOL + (round > 2400 ? 0.1 * Math.floor((round - 2200) / 200) : 0)) { level.beacons = []; level.solution = null; continue; }
        }
        level.cost = cost;
        level.surveys = surveys;
        level.turn = found.turn;
        level.rounds = round;
        level.fore0 = show * secs;
        level.fore1 = more * secs;
        level.edition = Math.floor(mulberry32(hashString('edition:' + seed))() * 6);
        return level;
      }
    }
    throw new Error('Flyby: no system found for seed ' + seed);
  }

  /* Gravitational potential, for drawing the chart's contour lines. */
  function potential(bodies, x, y) {
    var p = 0;
    for (var j = 0; j < bodies.length; j++) {
      var dx = bodies[j].x - x, dy = bodies[j].y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      p += bodies[j].mu / (d < 1 ? 1 : d);
    }
    return p;
  }

  var api = {
    W: W, H: H, DT: DT, MAX_T: MAX_T, MAX_STEPS: MAX_STEPS, MARGIN: MARGIN,
    BEACON_R: BEACON_R, GATE_R: GATE_R, RING_IN: RING_IN, RING_OUT: RING_OUT, ringRho2: ringRho2, HOLE_R: HOLE_R, PULSAR_R: PULSAR_R, PROBE_R: PROBE_R, VMIN: VMIN, VMAX: VMAX,
    STAGES: STAGES, PROBES: PROBES, GEN: GEN, FEATURES: FEATURES, themeOf: themeOf, planDay: planDay, tierForStage: tierForStage,
    hashString: hashString, mulberry32: mulberry32,
    simulate: simulate, clampSpeed: clampSpeed, generate: generate, estimate: estimate, potential: potential
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlybyCore = api;
})(typeof self !== 'undefined' ? self : this);
