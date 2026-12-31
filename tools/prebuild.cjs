// Builds the daily systems ahead of time, as SQL for the board's "systems" table.
//
// Why: the board's server has a small compute allowance for each request, and
// building a day's eight systems can go over it, so the first player of the day
// would be told the board can't be reached. The systems only depend on the date,
// so they are built here, where time is free, and stored. The server then only
// has to fly the launches again.
//
// Run it again whenever core.js changes how systems are built (GEN goes up):
//   node tools/prebuild.cjs 2027-01-01 400 /some/empty/folder
//   then, for each file it wrote:
//   supabase db query --remote=<project ref> --yes -f <file>
const fs = require('fs'), path = require('path');
const C = require('../core.js');
const start = process.argv[2], days = +process.argv[3] || 30, out = process.argv[4];
if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '') || !out) { console.error('usage: node tools/prebuild.cjs YYYY-MM-DD <days> <folder>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const t0 = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
const PER_FILE = 20;
let rows = [], file = 0, made = 0;
function flush() {
  if (!rows.length) return;
  const sql = 'insert into public.systems (day, n, gen, level) values\n' + rows.join(',\n') +
    '\non conflict (day, n) do update set gen = excluded.gen, level = excluded.level;\n';
  fs.writeFileSync(path.join(out, 'systems-' + String(++file).padStart(3, '0') + '.sql'), sql);
  rows = [];
}
for (let d = 0; d < days; d++) {
  const day = new Date(t0 + d * 86400000).toISOString().slice(0, 10);
  for (let n = 1; n <= C.STAGES; n++) {
    const level = C.generate(day + '/' + n, C.tierForStage(n, day)), json = JSON.stringify(level);
    // What the server reads back must fly exactly like what was built.
    const back = JSON.parse(json);
    if (C.simulate(back, level.solution.vx, level.solution.vy, false).end !== 'win') { console.error('not solvable after storing: ' + day + '/' + n); process.exit(1); }
    if (json.indexOf('$flyby$') >= 0) { console.error('quote clash in ' + day + '/' + n); process.exit(1); }
    rows.push("('" + day + "', " + n + ', ' + C.GEN + ', $flyby$' + json + '$flyby$::jsonb)');
    made++;
  }
  if ((d + 1) % PER_FILE === 0) flush();
}
flush();
console.log(made + ' systems for ' + days + ' days from ' + start + ', build ' + C.GEN + ', in ' + file + ' files');
