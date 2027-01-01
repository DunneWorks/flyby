/* The picture at the end of a day: the winning flights of all levels joined into one line.
 * Runs in the background worker (build.js), never on the page itself. It gets the day, the saved
 * launches and the room there is, flies every level again with core.js and looks for a way to lay
 * the flights end to end so that the line stays clear of the worlds. Each flight is only turned
 * and moved, never bent, so every curve in the picture is the one the player flew.
 * The same day and launches always give the same picture.
 * pack() turns a picture into a short text for the Logbook, unpack() turns it back. The page uses unpack() only.
 * A kept flight does not need the levels any more: it still opens when the level maker has changed. */
(function (root) {
  'use strict';
  var STEP = 2;                       // every second step of a flight is kept
  function levels(C, day, cache) {
    return function (n) {
      var k = day + '/' + n;
      return cache[k] || (cache[k] = C.generate(k, C.tierForStage(n, day)));
    };
  }
  // One level: its winning flight, the tries before it, the rings it took and the world that did most of the steering.
  function segment(C, L, tries) {
    var v = tries[tries.length - 1], win = C.simulate(L, v[0], v[1], true), i, j;
    if (win.end !== 'win') return null;
    function cut(sim, most) {
      var out = [], end = Math.min(sim.endStep, most);
      for (var k = 0; k <= end; k += STEP) out.push(sim.path[k * 2], sim.path[k * 2 + 1]);
      if (end % STEP) out.push(sim.path[end * 2], sim.path[end * 2 + 1]);
      return out;
    }
    var at = function (w) { return Math.ceil(w / STEP); };
    var p = cut(win, 1e9), best = null, most = 0;
    for (j = 0; j < L.bodies.length; j++) {
      var b = L.bodies[j], near = 1e9;
      for (i = 0; i < p.length; i += 2) near = Math.min(near, (p[i] - b.x) * (p[i] - b.x) + (p[i + 1] - b.y) * (p[i + 1] - b.y));
      if (Math.abs(b.mu) / near > most) { most = Math.abs(b.mu) / near; best = b; }
    }
    var miss = [];
    for (i = Math.max(0, tries.length - 9); i < tries.length - 1; i++) {
      var m = C.simulate(L, tries[i][0], tries[i][1], true);
      miss.push({ p: cut(m, Math.round(win.endStep * 0.6)), w: m.warps.map(at) });
    }
    return { p: p, hits: win.hits.map(function (h) { return Math.min(at(h), p.length / 2 - 1); }), w: win.warps.map(at), miss: miss, body: best, tries: tries.length };
  }
  function heading(p, a, b) { return Math.atan2(p[b * 2 + 1] - p[a * 2 + 1], p[b * 2] - p[a * 2]); }
  function layout(C, segs, seed, ratio) {
    var rnd = C.mulberry32(C.hashString('flown' + seed)), n = segs.length, i;
    var small = segs.map(function (s) {
      var c = s.p.length / 2, every = Math.max(1, Math.floor(c / 13)), q = [];
      for (var k = 0; k < c; k += every) q.push(s.p[k * 2], s.p[k * 2 + 1]);
      q.push(s.p[c * 2 - 2], s.p[c * 2 - 1]);
      return { q: q, x: s.p[0], y: s.p[1], a: heading(s.p, 0, Math.min(6, c - 1)), z: heading(s.p, Math.max(0, c - 7), c - 1), b: s.body };
    });
    function chain(ang) {
      var x = 0, y = 0, dir = 0, out = [];
      for (var i = 0; i < n; i++) {
        var s = small[i], th = dir + ang[i] - s.a, c = Math.cos(th), d = Math.sin(th), q = new Array(s.q.length);
        for (var k = 0; k < q.length; k += 2) { var u = s.q[k] - s.x, v = s.q[k + 1] - s.y; q[k] = x + u * c - v * d; q[k + 1] = y + u * d + v * c; }
        var o = { th: th, x: x, y: y, q: q, b: null };
        if (s.b) { var bu = s.b.x - s.x, bv = s.b.y - s.y; o.b = [x + bu * c - bv * d, y + bu * d + bv * c, Math.max(s.b.r, 11) * (s.b.giant ? 2 : 1)]; }
        out.push(o); x = q[q.length - 2]; y = q[q.length - 1]; dir = s.z + th;
      }
      return out;
    }
    function score(ang) {
      var ch = chain(ang), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, bad = 0, i, j, k, m, dx, dy, b;
      for (i = 0; i < n; i++) {
        var q = ch[i].q; b = ch[i].b;
        for (k = 0; k < q.length; k += 2) { if (q[k] < x0) x0 = q[k]; if (q[k] > x1) x1 = q[k]; if (q[k + 1] < y0) y0 = q[k + 1]; if (q[k + 1] > y1) y1 = q[k + 1]; }
        if (b) { x0 = Math.min(x0, b[0] - b[2]); x1 = Math.max(x1, b[0] + b[2]); y0 = Math.min(y0, b[1] - b[2]); y1 = Math.max(y1, b[1] + b[2]); }
        if (i) bad += Math.max(0, Math.abs(ang[i]) - 0.25) * 60;            // a soft joint, not a corner
      }
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        if (i === j) continue;
        b = ch[i].b; var r = ch[j].q;
        if (b) {
          var near = b[2] * 1.15 + 9; near *= near;
          for (k = 0; k < r.length; k += 2) { dx = r[k] - b[0]; dy = r[k + 1] - b[1]; if (dx * dx + dy * dy < near) bad += 40; }
          if (j > i && ch[j].b) { dx = ch[j].b[0] - b[0]; dy = ch[j].b[1] - b[1]; m = (ch[j].b[2] + b[2]) * 1.15; if (dx * dx + dy * dy < m * m) bad += 40; }
        }
        if (j > i + 1) { var a = ch[i].q; for (k = 0; k < a.length; k += 2) for (m = 0; m < r.length; m += 2) { dx = a[k] - r[m]; dy = a[k + 1] - r[m + 1]; if (dx * dx + dy * dy < 1100) bad += 0.6; } }
      }
      var size = Math.min(ratio / (x1 - x0), 1 / (y1 - y0)) * 420;           // how large it can be drawn
      return { v: size * 1000 - bad * 2.2, ch: ch, box: [x0, y0, x1, y1] };
    }
    var top = null;
    for (var round = 0; round < 60; round++) {
      var ang = [], cur; for (i = 0; i < n; i++) ang.push(i ? (rnd() - 0.5) * 1.8 : rnd() * 6.283);
      cur = score(ang);
      for (var t = 0; t < 420; t++) {
        var tryIt = ang.slice(); tryIt[Math.floor(rnd() * n)] += (rnd() - 0.5) * (t < 200 ? 1.6 : 0.5);
        var s = score(tryIt); if (s.v > cur.v) { cur = s; ang = tryIt; }
      }
      if (!top || cur.v > top.v) top = cur;
    }
    return { box: top.box, at: top.ch.map(function (c) { return [c.th, c.x, c.y]; }) };
  }
  // job: { key: the day, log: launches per level, n: how many levels were cleared, ratio: width / height of the room }
  function make(C, job, cache) {
    var get = levels(C, job.key, cache || {}), segs = [];
    for (var i = 0; i < job.n; i++) {
      var tries = job.log[i]; if (!tries || !tries.length) return null;
      var s = segment(C, get(i + 1), tries); if (!s) return null;
      segs.push(s);
    }
    return segs.length ? { segs: segs, lay: layout(C, segs, job.key, job.ratio), sky: get(job.n).edition } : null;
  }

  // ---------- A flight for the Logbook ----------
  // Two letters hold a number from 0 to 4095. The picture takes the middle half of that range, so misses that fly out of it fit too.
  var AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', TOP = 4095;
  function two(v) { v = Math.max(0, Math.min(TOP, Math.round(v))); return AB.charAt(v >> 6) + AB.charAt(v & 63); }
  function num(s, i) { return AB.indexOf(s.charAt(i)) * 64 + AB.indexOf(s.charAt(i + 1)); }
  // A smooth curve through a few points, read at m even steps. The few points are even in time, so the rocket keeps its pace.
  function curve(q, m) {
    var n = q.length / 2, out = new Array(m * 2);
    for (var i = 0; i < m; i++) {
      var u = m > 1 ? i / (m - 1) * (n - 1) : 0, k = Math.min(Math.max(0, n - 2), Math.floor(u)), t = u - k;
      for (var c = 0; c < 2; c++) {
        var b = q[k * 2 + c], d = n > 1 ? q[k * 2 + 2 + c] : b, a = k > 0 ? q[k * 2 - 2 + c] : 2 * b - d, e = k < n - 2 ? q[k * 2 + 4 + c] : 2 * d - b;
        out[i * 2 + c] = b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
      }
    }
    return out;
  }
  // One unbroken piece of a path as text: how many steps it had, how many points are kept, the points. As few points as will do.
  function piece(p, slack) {
    var m = p.length / 2, n, q, i, sizes = [2, 3, 4, 6, 8, 11, 15, 20, 26, 34, 44, 60];
    for (var z = 0; z < sizes.length; z++) {
      n = Math.min(m, sizes[z]); q = [];
      for (i = 0; i < n; i++) {                       // the point at an even step, between two saved ones if need be
        var u = n > 1 ? i / (n - 1) * (m - 1) : 0, k = Math.min(Math.max(0, m - 2), Math.floor(u)), f = u - k, j = Math.min(m - 1, k + 1);
        q.push(p[k * 2] + (p[j * 2] - p[k * 2]) * f, p[k * 2 + 1] + (p[j * 2 + 1] - p[k * 2 + 1]) * f);
      }
      var c = curve(q, m), worst = 0;
      for (i = 0; i < m; i++) worst = Math.max(worst, Math.abs(c[i * 2] - p[i * 2]), Math.abs(c[i * 2 + 1] - p[i * 2 + 1]));
      if (worst <= slack || n === m) break;
    }
    var s = two(m) + AB.charAt(n);
    for (i = 0; i < q.length; i++) s += two(q[i]);
    return s;
  }
  function pieces(p, breaks, slack) {
    var at = [0].concat(breaks.filter(function (b) { return b > 0 && b < p.length / 2; }), [p.length / 2]), out = '';
    for (var i = 0; i < at.length - 1; i++) if (at[i + 1] > at[i]) out += piece(p.slice(at[i] * 2, at[i + 1] * 2), slack);
    return out;
  }
  // pic: what make() gave. tries: the tries of every level, with the one the day was lost at as the last. sky: the number of the day's colours.
  function pack(pic, tries, sky) {
    var B = pic.lay.box, big = Math.max(B[2] - B[0], B[3] - B[1]), K = TOP / 2 / big, mx = (B[0] + B[2]) / 2, my = (B[1] + B[3]) / 2, H = TOP / 2;
    var segs = pic.segs.map(function (s, i) {
      var at = pic.lay.at[i], co = Math.cos(at[0]), si = Math.sin(at[0]), px = s.p[0], py = s.p[1];
      function put(p) { var o = []; for (var j = 0; j < p.length; j += 2) { var u = p[j] - px, v = p[j + 1] - py; o.push(H + (at[1] + u * co - v * si - mx) * K, H + (at[2] + u * si + v * co - my) * K); } return o; }
      // a miss that leaves the range ends there
      function inside(p) { for (var j = 0; j < p.length; j++) if (p[j] < 0 || p[j] > TOP) return p.slice(0, j - j % 2); return p; }
      var b = s.body, w = null;
      if (b) {
        var q = put([b.x, b.y]); w = [Math.round(q[0]), Math.round(q[1]), Math.round(b.r * K), b.kind | 0, b.tint | 0, b.hole ? 1 : b.pulsar ? 2 : b.giant ? 3 : 0];
        if (b.giant) w.push(+(b.tx * co - b.ty * si).toFixed(2), +(b.tx * si + b.ty * co).toFixed(2), +(+b.tk).toFixed(2));
      }
      return [pieces(put(s.p), s.w, 5), s.hits, w, s.miss.map(function (m) { var p = inside(put(m.p)); return p.length > 3 ? pieces(p, m.w, 14) : ''; }).filter(Boolean)];
    });
    return { v: 1, e: sky | 0, t: tries, b: [(B[2] - B[0]) * K, (B[3] - B[1]) * K].map(Math.round), s: segs };
  }
  function open(s) {
    var p = [], w = [], i = 0;
    while (i < s.length) {
      var m = num(s, i), n = AB.indexOf(s.charAt(i + 2)), q = []; i += 3;
      if (!(m > 0 && n > 0)) throw new Error('flight');
      for (var k = 0; k < n * 2; k++, i += 2) q.push(num(s, i));
      if (p.length) w.push(p.length / 2);
      p = p.concat(curve(q, m));
    }
    return { p: p, w: w };
  }
  // The same shape make() gives, already laid out: every flight stands where it is. null if the text is damaged.
  function unpack(k) {
    try {
      if (!k || k.v !== 1 || !k.s.length || !Array.isArray(k.t)) return null;
      var H = TOP / 2, segs = k.s.map(function (s, i) {
        var l = open(s[0]), w = s[2], n = l.p.length / 2, f = w && w[5];
        if (!(n > 1) || l.p.some(isNaN)) throw new Error('flight');
        return { p: l.p, w: l.w, hits: s[1].map(function (h) { return Math.max(0, Math.min(n - 1, h | 0)); }), tries: k.t[i], miss: s[3].map(open),
          body: w ? { x: w[0], y: w[1], r: w[2], kind: w[3], tint: w[4], hole: f === 1, pulsar: f === 2, giant: f === 3, tx: w[6], ty: w[7], tk: w[8] } : null };
      });
      return { segs: segs, sky: k.e | 0, tries: k.t, lay: { box: [H - k.b[0] / 2, H - k.b[1] / 2, H + k.b[0] / 2, H + k.b[1] / 2], at: segs.map(function (s) { return [0, s.p[0], s.p[1]]; }) } };
    } catch (err) { return null; }
  }
  var api = { make: make, pack: pack, unpack: unpack };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FlybyFlown = api;
})(typeof self !== 'undefined' ? self : this);
