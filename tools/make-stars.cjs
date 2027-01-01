// Makes stars.js: the 88 constellations, every star where the catalogue has it.
//   node tools/make-stars.cjs <folder with constellations.json, constellations.lines.json, stars.6.json, starnames.json, LICENSE>
// The four files are from github.com/ofrohn/d3-celestial (BSD). Checks every star of every drawing against the star list.
const fs = require('fs'), path = require('path'), dir = process.argv[2], J = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), R = Math.PI / 180;
const S = J('stars.6.json').features.map(f => [(f.geometry.coordinates[0] + 360) % 360, f.geometry.coordinates[1], f.properties.mag, f.id]), N = J('starnames.json');
const P = {}; J('constellations.json').features.forEach(f => { P[f.id] = P[f.id] || f.properties; });
const sep = (a, b) => { const x = Math.sin(a[1] * R) * Math.sin(b[1] * R) + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.cos((a[0] - b[0]) * R); return Math.acos(Math.max(-1, Math.min(1, x))) / R; };
// Names the source translates badly or not at all. [English, German]
const FIX = { UMa: ['Great Bear', 'Großer Bär'], UMi: ['Little Bear', 'Kleiner Bär'], Cap: ['Sea Goat', 'Steinbock'], Cru: ['Southern Cross', 'Kreuz des Südens'], Pic: ['Painter’s Easel', 'Maler'], Pup: ['Stern of the Ship', 'Heck des Schiffs'], Car: ['Keel of the Ship', 'Kiel des Schiffs'],
  Vel: ['Sails of the Ship', 'Segel des Schiffs'], Scl: ['Sculptor', 'Bildhauer'], Nor: ['Set Square', 'Winkelmaß'], Pyx: ['Ship’s Compass', 'Schiffskompass'], Cir: ['Pair of Compasses', 'Zirkel'], Hyi: ['Little Water Snake', 'Kleine Wasserschlange'], Hya: ['Water Snake', 'Wasserschlange'], Dor: ['Swordfish', 'Schwertfisch'],
  Men: ['Table Mountain', 'Tafelberg'], Ind: ['', 'Indus'], Vir: ['Maiden', 'Jungfrau'], Lib: ['Scales', 'Waage'], Crv: ['Raven', 'Rabe'], Equ: ['Little Horse', 'Füllen'], Oph: ['Serpent Bearer', 'Schlangenträger'], Eri: ['River', 'Eridanus'], Cae: ['Chisel', 'Grabstichel'], Aqr: ['Water Bearer', 'Wassermann'], For: ['Furnace', 'Chemischer Ofen'], Ser: ['Serpent', 'Schlange'], Cet: ['Whale', 'Walfisch'] };
const FAMOUS = ['Ori', 'UMa', 'Cas', 'Leo', 'Cyg', 'Sco', 'Tau', 'Gem', 'CMa', 'Lyr', 'Cru'];      // these come first
const ODD = /^(Navi|Regor|Labr|Choo|Persian|Kursi al Jabbar|Men|KeKouan|Saik|Rutilicus|Brachium)$/;   // nicknames nobody would look up
const con = {}, bad = []; let count = 0;
J('constellations.lines.json').features.forEach(f => {
  const c = con[f.id] = con[f.id] || { st: [], li: [] };
  f.geometry.coordinates.forEach(seg => { let last = -1; seg.forEach(p => {
    const q = [(p[0] + 360) % 360, p[1]]; let best = null, d = 9;
    for (const s of S) { if (Math.abs(s[1] - q[1]) > 0.1) continue; const e = sep(q, s); if (e < d) { d = e; best = s; } }
    if (d > 0.05) { if (f.id === 'Cet' && Math.abs(q[0] - 34.84) < 0.1) best = [q[0], q[1], 3.5, 10826]; else { bad.push(f.id + ' ' + q); return; } }   // Mira fades in and out, so it is not in the list
    let i = c.st.findIndex(s => s[3] === best[3]); if (i < 0) { i = c.st.length; c.st.push(best); }
    if (last >= 0 && last !== i && !c.li.some(l => (l[0] === last && l[1] === i) || (l[1] === last && l[0] === i))) c.li.push([last, i]);
    last = i;
  }); });
});
if (bad.length) { console.log('not in the catalogue:', bad); process.exit(1); }
const out = Object.keys(con).sort().map(id => {
  const c = con[id], p = P[id], n = c.st.length;
  // the order the stars light up in: from the brightest one along the lines
  const order = [], seen = {}; while (order.length < n) { let s = -1; for (let i = 0; i < n; i++) if (!seen[i] && (s < 0 || c.st[i][2] < c.st[s][2])) s = i; const q = [s]; seen[s] = 1; while (q.length) { const a = q.shift(); order.push(a); c.li.forEach(l => { const b = l[0] === a ? l[1] : l[1] === a ? l[0] : -1; if (b >= 0 && !seen[b]) { seen[b] = 1; q.push(b); } }); } }
  const at = []; order.forEach((o, i) => { at[o] = i; });
  // laid flat round the middle of the figure, north up and east on the left, as it is seen from the ground
  let x = 0, y = 0, z = 0; c.st.forEach(s => { x += Math.cos(s[1] * R) * Math.cos(s[0] * R); y += Math.cos(s[1] * R) * Math.sin(s[0] * R); z += Math.sin(s[1] * R); });
  const ra = (Math.atan2(y, x) / R + 360) % 360, de = Math.atan2(z, Math.hypot(x, y)) / R;
  const flat = s => { const a = (s[0] - ra) * R, k = 2 / (1 + Math.sin(de * R) * Math.sin(s[1] * R) + Math.cos(de * R) * Math.cos(s[1] * R) * Math.cos(a)) / R * 10; return [Math.round(-k * Math.cos(s[1] * R) * Math.sin(a)), Math.round(-k * (Math.cos(de * R) * Math.sin(s[1] * R) - Math.sin(de * R) * Math.cos(s[1] * R) * Math.cos(a))), +s[2].toFixed(1)]; };
  const st = order.map(o => flat(c.st[o])), ds = c.st.map(s => s[1]); count += n;
  const names = order.map((o, i) => [i, c.st[o][3] === 10826 ? 'Mira' : (N[c.st[o][3]] || {}).name || '', c.st[o][2]]).filter(q => q[1] && !ODD.test(q[1]) && q[2] < 3.6).sort((a, b) => a[2] - b[2]).slice(0, 3).map(q => [q[0], q[1]]);
  const la = id === 'Ser' ? 'Serpens' : p.name, fx = FIX[id] || [p.en, p.de];
  return { id, la, en: fx[0] === la ? '' : fx[0], de: fx[1], rank: FAMOUS.includes(id) ? 0 : +p.rank, ra: +(ra / 15).toFixed(1), dec: Math.round(de), lo: Math.round(Math.min(...ds)), st: st.map(s => s.join()).join(';'), li: c.li.map(l => at[l[0]] + '-' + at[l[1]]).join(), nm: names };
});
const lic = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8').trim().replace(/\*\//g, '* /');
fs.writeFileSync(path.join(__dirname, '..', 'stars.js'), '/* The 88 constellations, made by tools/make-stars.cjs. Star places and brightness from the Hipparcos catalogue and the lines\n * of the figures as gathered in d3-celestial (github.com/ofrohn/d3-celestial). st: x,y,brightness of each star in the order\n * they light up (a tenth of a degree each, north up). li: which stars are joined. ra in hours, dec in degrees.\n *\n' + lic.split('\n').map(l => ' * ' + l).join('\n').replace(/ +\n/g, '\n') + '\n */\nwindow.FlybySky = [\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n];\n');
console.log(out.length + ' constellations, ' + count + ' stars, smallest ' + Math.min(...out.map(o => o.st.split(';').length)) + ', largest ' + Math.max(...out.map(o => o.st.split(';').length)));
