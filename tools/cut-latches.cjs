// Lifts the two red front lips of the cradle's latches out of the cut-out station as separate pictures, and fills
// the places they covered from the tin beside them, so the lips can swing open in the game.
// Run it in a folder that holds the 1024 x 1024 picture as raw pixels, before and after tools/cut-black.cjs:
//   ffmpeg -i station.png -f rawvideo -pix_fmt rgba src2.rgba ; node cut-black.cjs src2.rgba cut2.rgba ; node cut-latches.cjs
// It writes base2.rgba (the station without the lips) and lip-l.rgba, lip-r.rgba, and prints where each lip sits.
// The boxes in LIPS were read off this one painting; a new painting needs new boxes.
const fs = require('fs'), W = 1024, H = 1024;
const src = fs.readFileSync('src2.rgba'), cut = Buffer.from(fs.readFileSync('cut2.rgba'));
const red = (x, y, b) => { const i = (y * W + x) * 4, r = (b || src)[i], g = (b || src)[i + 1], bl = (b || src)[i + 2]; return r > 110 && g < r * 0.62 && bl < r * 0.6; };
const LIPS = [{ name: 'l', x0: 405, x1: 422, y0: 606, y1: 637, offL: 5, offR: 12, gapR: true }, { name: 'r', x0: 574, x1: 595, y0: 593, y1: 623, offL: 6, offR: 6 }];
for (const L of LIPS) {
  const m = new Uint8Array(W * H);
  for (let y = L.y0; y <= L.y1; y++) for (let x = L.x0; x <= L.x1; x++) if (red(x, y)) m[y * W + x] = 1;
  // one pixel wider all round, for the soft edge of the paint (but never into the back strip to the right or above)
  const d = new Uint8Array(m);
  for (let y = L.y0 - 1; y <= L.y1 + 1; y++) for (let x = L.x0 - 1; x <= L.x1 + 1; x++) {
    if (m[y * W + x]) continue;
    if ((m[y * W + x - 1] || m[y * W + x + 1] || m[(y - 1) * W + x] || m[(y + 1) * W + x]) && !(x > L.x1 || y < L.y0)) d[y * W + x] = 1;
  }
  // the lip as its own picture
  const bx = L.x0 - 2, by = L.y0 - 2, bw = L.x1 - L.x0 + 5, bh = L.y1 - L.y0 + 5, out = Buffer.alloc(bw * bh * 4);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const sx = bx + x, sy = by + y, i = (sy * W + sx) * 4, o = (y * bw + x) * 4;
    if (d[sy * W + sx]) { out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = m[sy * W + sx] ? 255 : 150; }
  }
  fs.writeFileSync('lip-' + L.name + '.rgba', out);
  console.log(JSON.stringify({ lip: L.name, x: bx, y: by, w: bw, h: bh }));
  // fill what it covered and a rim of two pixels round it, row by row, from clean tin a little way to each side
  // (averaged over three rows so no streaks), leaving out a side that is red or empty
  const base = Buffer.from(cut);
  const sample = (x, y) => { const c = [0, 0, 0]; let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = ((y + dy) * W + x + dx) * 4; if (base[i + 3] > 200 && !red(x + dx, y + dy, base)) { c[0] += base[i]; c[1] += base[i + 1]; c[2] += base[i + 2]; n++; } } return n ? c.map(v => v / n) : null; };
  for (let y = L.y0 - 3; y <= L.y1 + 3; y++) {
    let a = -1, b = -1;
    for (let x = L.x0 - 1; x <= L.x1 + 1; x++) for (let dy = -2; dy <= 2; dy++) if (d[(y + dy) * W + x]) { if (a < 0) a = x; b = x; }
    if (a < 0) continue;
    a -= 2; b += L.gapR ? 0 : 2;
    const lc = sample(a - L.offL, y), rc = sample(b + L.offR, y);
    if (!lc && !rc) continue;
    for (let x = a; x <= b; x++) {
      const t = !rc ? 0 : (!lc ? 1 : (x - a + 1) / (b - a + 2)), i = (y * W + x) * 4, A = lc || rc, B = rc || lc;
      for (let c = 0; c < 3; c++) cut[i + c] = Math.round(A[c] * (1 - t) + B[c] * t);
      cut[i + 3] = 255;
    }
  }
}
fs.writeFileSync('base2.rgba', cut);
