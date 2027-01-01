/* Flyby board, run on your own machine for testing. The rules are the same
 * file the hosted board uses; here the rows are kept in a local Deno KV.
 *
 *   deno run --unstable-kv --allow-net --allow-env --allow-read --allow-write server/main.js
 */
import '../core.js';
import { makeBoard } from '../supabase/functions/_shared/board.js';

const C = globalThis.FlybyCore;
const kv = await Deno.openKv(Deno.env.get('FLYBY_KV') || undefined);
const copy = (x) => JSON.parse(JSON.stringify(x));     // rows come back as a database would return them

const store = {
  async getRun(day, id) { return (await kv.get(['run', day, id])).value; },
  async putRun(day, id, run) { await kv.atomic().check({ key: ['run', day, id], versionstamp: null }).set(['run', day, id], copy(run)).commit(); },
  async renameRun(day, id, name) { const had = (await kv.get(['run', day, id])).value; if (had) await kv.set(['run', day, id], { ...had, name }); },
  async listRuns(from, to) {
    const out = [];
    for await (const e of kv.list({ start: ['run', from], end: ['run', to + '~'] })) out.push({ day: e.key[1], id: e.key[2], ...e.value });
    return out;
  },
  async getLevel(day, n) { return (await kv.get(['system', day, n])).value; },
  async putLevel(day, n, saved) { await kv.set(['system', day, n], copy(saved)); },
  async prune(before) {
    for (const kind of ['run', 'system']) for await (const e of kv.list({ start: [kind, ''], end: [kind, before] })) await kv.delete(e.key);
  }
};

const origins = (Deno.env.get('FLYBY_ORIGINS') || 'https://moonerang.seandunne.ch,https://dunneworks.github.io,http://localhost:8765').split(',');
export const handle = makeBoard(C, store, origins);
export { store };

if (import.meta.main) Deno.serve({ port: +(Deno.env.get('PORT') || 8787) }, (req) => handle(req));
