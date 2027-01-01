/* Puts together the folder that goes online at moonerang.seandunne.ch: node tools/site.cjs
 * Why: the project folder also holds notes, tools and the ranking server. Only what a player's browser asks for may go online,
 * so this copies a fixed list into .site/ and nothing else. Run it after node tools/stamp.cjs; wrangler.toml points at .site/. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2] || path.join(root, '.site');
const shell = eval(/var SHELL = (\[[\s\S]*?\]);/.exec(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'))[1]).filter(n => n !== './');
const all = d => fs.readdirSync(path.join(root, d)).filter(n => /\.(webp|png|jpg|svg|woff2|txt)$/.test(n)).map(n => d + '/' + n);
const files = [...new Set([...shell, 'sw.js', ...all('art'), ...all('fonts'), ...all('icons')])];
fs.rmSync(out, { recursive: true, force: true });
for (const f of files) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(out, f)); }
// The old address asks for this file before it sends anybody here (the script at the top of index.html).
fs.writeFileSync(path.join(out, 'here.txt'), 'moonerang\n');
// Names the Android app that belongs to this address, or the app shows a browser bar over the game.
fs.mkdirSync(path.join(out, '.well-known'), { recursive: true }); fs.copyFileSync(path.join(root, '.well-known/assetlinks.json'), path.join(out, '.well-known/assetlinks.json'));
fs.writeFileSync(path.join(out, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/here.txt
  Access-Control-Allow-Origin: https://dunneworks.github.io
  Cache-Control: no-store
/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/
  Cache-Control: no-cache
`);
// With html_handling off every file keeps its own address (the offline copy needs that), so the front page is named here.
fs.writeFileSync(path.join(out, '_redirects'), '/ /index.html 200\n');
console.log(files.length + ' files in ' + path.relative(process.cwd(), out) + ', ' + Math.round(files.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0) / 1048576 * 10) / 10 + ' MB');
