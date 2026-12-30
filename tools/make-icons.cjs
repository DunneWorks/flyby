// Draws the app icons with no dependencies: node tools/make-icons.cjs
// A cream world, a probe's path bending round it, and the beacon it reaches.
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const BG = [0x23, 0x40, 0xC4], PAPER = [0xF5, 0xF0, 0xE1], YELLOW = [0xFF, 0xC8, 0x3A], INK = [0x0B, 0x14, 0x45];
const P = { x: 200, y: 300, r: 78 };          // the world, in a 512 design space
const ARC_R = 150, A0 = 120, A1 = 340;         // flight: an arc round the world, in degrees
const rad = (d) => d * Math.PI / 180;
const END = { x: P.x + ARC_R * Math.cos(rad(A1)), y: P.y + ARC_R * Math.sin(rad(A1)) };
const START = { x: P.x + ARC_R * Math.cos(rad(A0)), y: P.y + ARC_R * Math.sin(rad(A0)) };

function sample(x, y) {
  let c = BG.slice();
  const over = (col, a) => { c = c.map((v, i) => v + (col[i] - v) * a); };
  const d = Math.hypot(x - P.x, y - P.y);
  for (const rr of [118, 150, 196, 262]) if (Math.abs(d - rr) < 1.6 && rr !== 150) over(PAPER, 0.2);
  // the flight path
  let ang = Math.atan2(y - P.y, x - P.x) * 180 / Math.PI; if (ang < 0) ang += 360;
  const onArc = ang >= A0 && ang <= A1 && Math.abs(d - ARC_R) < 8;
  if (onArc || Math.hypot(x - START.x, y - START.y) < 8) over(PAPER, 1);
  // the beacon
  const de = Math.hypot(x - END.x, y - END.y);
  if (de < 50) c = BG.slice();
  if (de < 44 && de > 28) over(YELLOW, 1);
  if (de < 9) over(YELLOW, 1);
  // the world, with its off-register second ink
  if (d < P.r) {
    over(PAPER, 1);
    if (Math.hypot(x - P.x - 27, y - P.y - 24) < P.r) over(INK, 0.17);
  }
  return c;
}

function png(size, scale) {
  const SS = 4, raw = Buffer.alloc((size * 3 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        // map the pixel into design space, shrinking about the centre for maskable icons
        const ux = ((px + (sx + 0.5) / SS) / size * 512 - 256) / scale + 256;
        const uy = ((py + (sy + 0.5) / SS) / size * 512 - 256) / scale + 256;
        const c = sample(ux + 12, uy + 18);   // nudge the drawing to sit optically centred
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      raw[o] = Math.round(acc[0] / 16); raw[o + 1] = Math.round(acc[1] / 16); raw[o + 2] = Math.round(acc[2] / 16);
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))
  ]);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon-192.png'), png(192, 1));
fs.writeFileSync(path.join(dir, 'icon-512.png'), png(512, 1));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), png(512, 0.78));
fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), png(180, 0.92));

const f = (n) => n.toFixed(1);
fs.writeFileSync(path.join(dir, 'icon.svg'),
`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#2340C4"/>
<g transform="translate(-12 -18)">
<g fill="none" stroke="#F5F0E1" stroke-opacity=".2" stroke-width="3.2"><circle cx="200" cy="300" r="118"/><circle cx="200" cy="300" r="196"/><circle cx="200" cy="300" r="262"/></g>
<path d="M${f(START.x)} ${f(START.y)}A150 150 0 1 1 ${f(END.x)} ${f(END.y)}" fill="none" stroke="#F5F0E1" stroke-width="16" stroke-linecap="round"/>
<circle cx="${f(END.x)}" cy="${f(END.y)}" r="50" fill="#2340C4"/>
<circle cx="${f(END.x)}" cy="${f(END.y)}" r="36" fill="none" stroke="#FFC83A" stroke-width="16"/>
<circle cx="${f(END.x)}" cy="${f(END.y)}" r="9" fill="#FFC83A"/>
<clipPath id="w"><circle cx="200" cy="300" r="78"/></clipPath>
<circle cx="200" cy="300" r="78" fill="#F5F0E1"/>
<circle cx="227" cy="324" r="78" fill="#0B1445" fill-opacity=".17" clip-path="url(#w)"/>
</g>
</svg>
`);
console.log('icons written to', dir);
