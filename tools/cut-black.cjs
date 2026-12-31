// Cuts a picture on pure black out of its background: black that touches the edge of the picture, or any
// sizeable black patch (the gaps inside the ring and the struts), becomes clear. Small dark spots stay.
// Use: node tools/cut-black.cjs in.rgba out.rgba [width height]  (raw RGBA in and out; 1024 x 1024 unless told otherwise)
const fs = require('fs'), W = +process.argv[4] || 1024, H = +process.argv[5] || 1024, b = fs.readFileSync(process.argv[2]);
const mx = i => Math.max(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]);
const dark = new Uint8Array(W * H), comp = new Int32Array(W * H).fill(-1), clear = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) dark[i] = mx(i) < 7 ? 1 : 0;
let n = 0; const stack = [];
for (let s = 0; s < W * H; s++) {
  if (!dark[s] || comp[s] >= 0) continue;
  const mine = []; let edge = false; stack.push(s); comp[s] = n;
  while (stack.length) {
    const i = stack.pop(), x = i % W, y = (i - x) / W; mine.push(i);
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && dark[j] && comp[j] < 0) { comp[j] = n; stack.push(j); }
  }
  if (edge || mine.length >= 30) for (const i of mine) clear[i] = 1;
  n++;
}
// soft edge: a pixel next to the clear part that is still darkish was mixed with black, so undo the mix
const out = Buffer.from(b); let x0 = W, y0 = H, x1 = 0, y1 = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; let a = 255;
  if (clear[i]) a = 0;
  else {
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && clear[yy * W + xx]) { near = true; break; } }
    const m = mx(i);
    if (near && m < 70) { a = Math.round(255 * m / 70); const k = 70 / Math.max(m, 1); for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, Math.round(b[i * 4 + c] * k)); }
  }
  out[i * 4 + 3] = a;
  if (a > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
}
fs.writeFileSync(process.argv[3], out);
console.log(JSON.stringify({ x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }));
