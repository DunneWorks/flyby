/* The hosted board flies runs with its own copy of core.js, because a Supabase
 * function can only use files in its own folder. This keeps that copy the same
 * as the game's.   node tools/sync-board.cjs          copy it across
 *                  node tools/sync-board.cjs --check  fail if they differ */
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', 'core.js'), to = path.join(__dirname, '..', 'supabase', 'functions', '_shared', 'core.js');
const a = fs.readFileSync(from, 'utf8'), b = fs.existsSync(to) ? fs.readFileSync(to, 'utf8') : null;
if (process.argv.includes('--check')) {
  if (a !== b) { console.error('The board\u2019s core.js is out of date. Run: node tools/sync-board.cjs'); process.exit(1); }
  console.log('The board\u2019s core.js matches the game\u2019s.');
} else { fs.writeFileSync(to, a); console.log(a === b ? 'Already the same.' : 'Copied core.js to the board.'); }
