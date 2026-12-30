// How many probes a system is likely to cost: node tools/difficulty.cjs [days] [startDate]
// A stand-in player: before each launch they pick, from everything the dotted
// forecast makes look right (it collects all it can within the forecast and
// does not crash there), one launch at random, and fly it with a slightly
// unsteady thumb. Each miss lengthens the forecast; after three, the gold mark
// gives away the power. The number printed is the expected launches.
const C = require('../core.js');
const days = parseInt(process.argv[2] || '10', 10);
const start = process.argv[3] ? new Date(process.argv[3]) : new Date(2026, 11, 31);
const pad2 = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const NA = 161, NS = 28;                       // aims 10..170 degrees, 28 powers

function expected(L) {
  const nq = L.beacons.length, sims = new Array(NA * NS);
  for (let a = 0; a < NA; a++) for (let s = 0; s < NS; s++) {
    const an = -(10 + a) * Math.PI / 180, sp = C.VMIN + (C.VMAX - C.VMIN) * s / (NS - 1);
    const r = C.simulate(L, Math.cos(an) * sp, Math.sin(an) * sp, false);
    sims[a * NS + s] = { win: r.end === 'win', bad: r.end === 'crash' || r.end === 'lost', end: r.endStep, hits: Array.from(r.hits) };
  }
  const steady = (a, s) => {                   // the thumb lands on a neighbour as often as on the spot
    let n = 0, w = 0;
    for (const [da, ds] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const x = a + da, y = s + ds;
      if (x < 0 || x >= NA || y < 0 || y >= NS) continue;
      n++; if (sims[x * NS + y].win) w++;
    }
    return w / n;
  };
  const sol = Math.hypot(L.solution.vx, L.solution.vy), sHint = Math.round((sol - C.VMIN) / (C.VMAX - C.VMIN) * (NS - 1));
  let alive = 1, E = 0;
  const ps = [];
  for (let k = 0; k < 14; k++) {
    const h = Math.min(L.fore0 + L.fore1 * k, C.MAX_T) / C.DT;
    let best = -1, cands = [];
    for (let a = 0; a < NA; a++) for (let s = 0; s < NS; s++) {
      if (k >= 3 && Math.abs(s - sHint) > 1) continue;
      const m = sims[a * NS + s];
      if (m.bad && m.end <= h) continue;       // the forecast shows it crash or leave
      let seen = 0;
      for (let j = 0; j < nq; j++) if (m.hits[j] >= 0 && m.hits[j] <= h) seen++;
      if (seen > best) { best = seen; cands = []; }
      if (seen === best) cands.push([a, s]);
    }
    let p = 0;
    for (const [a, s] of cands) p += steady(a, s);
    p = cands.length ? p / cands.length : 0;
    ps.push(p);
    E += alive; alive *= 1 - p;
  }
  return { E: E, p0: ps[0], p3: ps[3] };
}

const rows = Array.from({ length: C.STAGES }, () => []);
const fine = Array.from({ length: C.STAGES }, () => []);
const cover = Array.from({ length: C.STAGES }, () => []);
for (let i = 0; i < days; i++) {
  const d = new Date(start); d.setDate(d.getDate() + i);
  const line = [];
  for (let st = 1; st <= C.STAGES; st++) {
    const L = C.generate(key(d) + '/' + st, C.tierForStage(st, key(d)));
    const secs = C.simulate(L, L.solution.vx, L.solution.vy, false).endStep * C.DT;
    const e = expected(L);
    const c = C.estimate(L);
    rows[st - 1].push(c); cover[st - 1].push(L.fore0 / secs); fine[st - 1].push(e.E);
    line.push(c.toFixed(1) + '/' + e.E.toFixed(1) + (L.surveys > 9 ? '!' + L.surveys : ''));
  }
  console.log(key(d), line.join('  '));
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log('median    ', rows.map((r) => med(r).toFixed(1)).join('  '));
console.log('mean      ', rows.map((r) => avg(r).toFixed(1)).join('  '), ' total', rows.reduce((t, r) => t + avg(r), 0).toFixed(1));
console.log('worst     ', rows.map((r) => Math.max(...r).toFixed(1)).join('  '));
console.log('forecast% ', cover.map((r) => Math.round(med(r) * 100)).join('  '));
