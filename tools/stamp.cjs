/* Writes the sum of every file in the service worker's list into sw.js. Run it after the last change before a publish:
 *   node tools/stamp.cjs          writes them
 *   node tools/stamp.cjs --check  only says whether they are right (exit code 1 if not)
 * Why: phones only take a new version when every file matches its sum. With an old sum in the list nobody would ever get the update. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = process.env.ROOT || path.join(__dirname, '..'), file = path.join(root, 'sw.js'), text = fs.readFileSync(file, 'utf8');
const shell = eval(/var SHELL = (\[[\s\S]*?\]);/.exec(text)[1]), sums = {};
for (const n of shell) sums[n] = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, n === './' ? 'index.html' : n))).digest('hex').slice(0, 16);
const next = text.replace(/var SUMS = \{[^}]*\};/, () => 'var SUMS = ' + JSON.stringify(sums).replace(/,/g, ', ') + ';');
if (process.argv[2] === '--check') { if (next !== text) { console.log('sw.js: the sums are out of date, run node tools/stamp.cjs'); process.exit(1); } console.log('sw.js: all ' + shell.length + ' sums are right, ' + /VERSION = '([^']+)'/.exec(text)[1]); }
else { fs.writeFileSync(file, next); console.log('stamped ' + shell.length + ' files'); }
