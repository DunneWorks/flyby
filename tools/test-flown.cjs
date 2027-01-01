// Checks the picture at the end of a day for the next days: it must exist, keep the line off the worlds, and be the same every time.
//   node tools/test-flown.cjs [days]
const C = require('../core.js'), F = require('../flown.js'), days = +process.argv[2] || 12; let bad = 0, slow = 0, over = 0, least = 9, size = 0, big = 0, off = 0;
for (let d = 0; d < days; d++) {
  const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10), rnd = C.mulberry32(C.hashString('t' + day)), cache = {}, log = [];
  for (let n = 1; n <= 8; n++) {
    const L = cache[day + '/' + n] = C.generate(day + '/' + n, C.tierForStage(n, day)), s = L.solution, t = [];
    for (let k = Math.floor(rnd() * 6); k > 0; k--) { const a = (rnd() - 0.5) * 2, v = C.clampSpeed(s.vx * Math.cos(a) - s.vy * Math.sin(a), s.vx * Math.sin(a) + s.vy * Math.cos(a)); t.push([v.vx, v.vy]); }
    t.push([s.vx, s.vy]); log.push(t);
  }
  const t0 = performance.now(), job = { key: day, log, n: 8, ratio: 0.77 }, r = F.make(C, job, cache), ms = performance.now() - t0; slow = Math.max(slow, ms);
  if (!r || r.segs.length !== 8) { bad++; console.log(day, 'no picture'); continue; }
  if (JSON.stringify(F.make(C, job, cache).lay) !== JSON.stringify(r.lay)) { bad++; console.log(day, 'not the same twice'); }
  const X = (i, x, y) => { const [th, ox, oy] = r.lay.at[i], p = r.segs[i].p, u = x - p[0], v = y - p[1]; return [ox + u * Math.cos(th) - v * Math.sin(th), oy + u * Math.sin(th) + v * Math.cos(th)]; };
  let on = 0;
  r.segs.forEach((s, i) => { if (!s.body) return; const b = X(i, s.body.x, s.body.y); let hit = 0; r.segs.forEach((q, j) => { for (let k = 0; k < q.p.length; k += 2) { const p = X(j, q.p[k], q.p[k + 1]); if (Math.hypot(p[0] - b[0], p[1] - b[1]) < s.body.r) hit++; } }); if (hit) on++; });
  r.segs.forEach((s, i) => { if (!i) return; const q = r.segs[i - 1].p, e = X(i - 1, q[q.length - 2], q[q.length - 1]), a = X(i, s.p[0], s.p[1]); if (Math.hypot(e[0] - a[0], e[1] - a[1]) > 0.01) { bad++; console.log(day, 'the line breaks before level', i + 1); } });
  const k = Math.min(0.77 / (r.lay.box[2] - r.lay.box[0]), 1 / (r.lay.box[3] - r.lay.box[1])) * 420; least = Math.min(least, k); over += on ? 1 : 0;
  // the same picture, packed for the Logbook and opened again: how long the text is and how far the line has moved
  const text = JSON.stringify(F.pack(r, log.map(t => t.length), r.sky)), u = F.unpack(JSON.parse(text)), B = r.lay.box, K = 4095 / 2 / Math.max(B[2] - B[0], B[3] - B[1]);
  size += text.length; big = Math.max(big, text.length);
  if (!u || u.segs.length !== 8) { bad++; console.log(day, 'does not open again'); continue; }
  u.segs.forEach((s, i) => { const o = r.segs[i]; if (s.p.length !== o.p.length || s.w.join() !== o.w.filter(w => w > 0 && w < o.p.length / 2).join()) { bad++; console.log(day, 'level', i + 1, 'has another length or gate', s.p.length, o.p.length, s.w, o.w); return; }
    for (let k = 0; k < o.p.length; k += 2) { const a = X(i, o.p[k], o.p[k + 1]); off = Math.max(off, Math.hypot((a[0] - (B[0] + B[2]) / 2) * K + 2047.5 - s.p[k], (a[1] - (B[1] + B[3]) / 2) * K + 2047.5 - s.p[k + 1])); } });
}
console.log(days + ' days, ' + bad + ' broken, line over a world on ' + over + ', slowest ' + Math.round(slow) + ' ms, smallest scale ' + least.toFixed(2));
if (F.unpack({ v: 1, e: 0, t: [1], b: [1, 1], s: [['!!', [], null, []]] }) || F.unpack(null) || F.unpack({ v: 1 })) { bad++; console.log('a damaged flight was not refused'); }
console.log('Logbook: ' + Math.round(size / days) + ' letters a day, ' + big + ' at most, line off by ' + (off / 2047 * 600).toFixed(1) + ' px at most on a 600 px picture'); process.exit(bad ? 1 : 0);
