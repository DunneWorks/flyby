// Audit of the daily runs: node tools/test-core.cjs [days] [sheet.svg]
// For every day and each of its eight systems this generates the system the
// way a phone would, re-flies its solution to confirm it wins, and measures
// how wide the winning window is in aim and in power. It fails loudly if any
// system cannot be built, so no impossible day can ship unnoticed.
const fs = require('fs');
const C = require('../core.js');

const days = parseInt(process.argv[2] || '30', 10);
const sheet = process.argv[3];
const start = new Date(2026, 11, 30);
const pad2 = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function window_(L) {
  const s = L.solution, sp = Math.hypot(s.vx, s.vy), an = Math.atan2(s.vy, s.vx);
  const win = (da, k) => { const a = an + da * Math.PI / 180; return C.simulate(L, Math.cos(a) * sp * k, Math.sin(a) * sp * k, false).end === 'win'; };
  let aL = 0, aR = 0, sL = 0, sR = 0;
  while (aL < 40 && win(-(aL + 0.25), 1)) aL += 0.25;
  while (aR < 40 && win(aR + 0.25, 1)) aR += 0.25;
  while (sL < 0.5 && win(0, 1 - (sL + 0.005))) sL += 0.005;
  while (sR < 0.5 && win(0, 1 + (sR + 0.005))) sR += 0.005;
  return { aim: aL + aR, power: (sL + sR) * 100 };
}

const per = Array.from({ length: C.STAGES }, () => ({ ms: 0, worst: 0, aim: [], power: [], speed: [], secs: [], feats: {}, rounds: 0 }));
const svg = [];
let problems = 0;
for (let i = 0; i < days; i++) {
  const d = new Date(start); d.setDate(d.getDate() + i);
  for (let st = 1; st <= C.STAGES; st++) {
    const seed = key(d) + '/' + st;
    const t0 = process.hrtime.bigint();
    let L;
    try { L = C.generate(seed, C.tierForStage(st, key(d))); } catch (e) { console.error('CANNOT BUILD', seed); problems++; continue; }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const sol = C.simulate(L, L.solution.vx, L.solution.vy, true);
    if (sol.end !== 'win') { console.error('SOLUTION DOES NOT WIN', seed); problems++; continue; }
    const w = window_(L), p = per[st - 1];
    p.ms += ms; p.worst = Math.max(p.worst, ms); p.rounds = Math.max(p.rounds, L.rounds);
    p.aim.push(w.aim); p.power.push(w.power); p.speed.push(Math.hypot(L.solution.vx, L.solution.vy)); p.secs.push(sol.endStep * C.DT);
    for (const f of L.features) p.feats[f] = (p.feats[f] || 0) + 1;
    if (sheet && i < 3) {
      const ox = (st - 1) * 380 + 10, oy = i * 640 + 10;
      let g = `<g transform="translate(${ox},${oy})"><rect width="360" height="600" fill="#2340C4"/>`;
      for (const b of L.bodies) g += `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r.toFixed(1)}" fill="${b.hole ? '#000' : (b.pulsar ? '#7CFFB2' : '#F5F0E1')}" stroke="#F5F0E1"/>`;
      for (const z of L.zones) g += `<circle cx="${z.x.toFixed(1)}" cy="${z.y.toFixed(1)}" r="${z.r.toFixed(1)}" fill="${z.type === 'dust' ? '#ffffff33' : '#00000033'}" stroke="#fff" stroke-dasharray="1 4"/>` + (z.type === 'wind' ? `<line x1="${z.x.toFixed(1)}" y1="${z.y.toFixed(1)}" x2="${(z.x + z.nx * 30).toFixed(1)}" y2="${(z.y + z.ny * 30).toFixed(1)}" stroke="#fff" stroke-width="3"/>` : '');
      if (L.gates) for (const q of L.gates) g += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${C.GATE_R}" fill="none" stroke="#fff" stroke-dasharray="3 3"/><line x1="${q.x.toFixed(1)}" y1="${q.y.toFixed(1)}" x2="${(q.x + q.nx * 26).toFixed(1)}" y2="${(q.y + q.ny * 26).toFixed(1)}" stroke="#fff"/>`;
      let pts = '', wi = 0;
      for (let k = 0; k <= sol.endStep; k += 1) { if (sol.warps[wi] === k) { g += `<polyline points="${pts}" fill="none" stroke="#FF5B38" stroke-width="2"/>`; pts = ''; wi++; } if (k % 3 === 0 || k === sol.endStep) pts += `${sol.path[k * 2].toFixed(1)},${sol.path[k * 2 + 1].toFixed(1)} `; }
      g += `<polyline points="${pts}" fill="none" stroke="#FF5B38" stroke-width="2"/>`;
      for (const q of L.beacons) g += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${L.beaconR}" fill="none" stroke="#FFC83A" stroke-width="2.5"/>`;
      g += `<circle cx="${L.pad.x.toFixed(1)}" cy="${L.pad.y}" r="5" fill="#FFC83A"/><text x="8" y="20" fill="#fff" font-family="sans-serif" font-size="13">${seed} aim ${w.aim.toFixed(0)}° power ${w.power.toFixed(0)}%</text></g>`;
      svg.push(g);
    }
  }
}
if (sheet) fs.writeFileSync(sheet, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${8 * 380 + 10} ${3 * 640 + 10}" style="background:#111">${svg.join('')}</svg>`);
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))]; };
const table = {};
per.forEach((p, i) => {
  table['stage ' + (i + 1)] = {
    'aim window° (min/median)': `${q(p.aim, 0).toFixed(1)} / ${q(p.aim, 0.5).toFixed(1)}`,
    'power window% (min/median)': `${q(p.power, 0).toFixed(1)} / ${q(p.power, 0.5).toFixed(1)}`,
    'launch power (min-max)': `${q(p.speed, 0).toFixed(0)}-${q(p.speed, 1).toFixed(0)}`,
    'flight secs (median)': q(p.secs, 0.5).toFixed(1),
    'phenomena': Object.entries(p.feats).map(([k, v]) => k + ' ' + v).join(', '),
    'build ms (avg/worst)': `${(p.ms / days).toFixed(0)} / ${p.worst.toFixed(0)}`,
    'most rounds': p.rounds
  };
});
console.table(table);
console.log(problems ? `${problems} PROBLEM(S) in ${days} days` : `all ${days * C.STAGES} systems over ${days} days build and are solvable`);
process.exit(problems ? 1 : 0);
