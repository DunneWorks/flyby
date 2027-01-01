// Flyby board on Supabase: the rules live in ../_shared/board.js; this file only
// says where the rows are kept. The two tables are private: nothing but this
// function can read or write them.
import '../_shared/core.js';
import { makeBoard } from '../_shared/board.js';
import { createClient } from 'npm:@supabase/supabase-js@2';

const C = (globalThis as any).FlybyCore;
if (!C) throw new Error('core.js did not load');

function secret(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (keys && keys.default) return keys.default;
  } catch (_e) { /* older projects have only the key below */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret(), { auth: { persistSession: false, autoRefreshToken: false } });
const ok = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw r.error; return r.data; };

const store = {
  async getRun(day: string, id: string) {
    return ok(await db.from('runs').select('name,probes,cleared,won,at').eq('day', day).eq('id', id).maybeSingle());
  },
  async putRun(day: string, id: string, run: Record<string, unknown>) {
    ok(await db.from('runs').upsert({ day, id, ...run }, { onConflict: 'day,id', ignoreDuplicates: true }));
  },
  async renameRun(day: string, id: string, name: string) {
    ok(await db.from('runs').update({ name }).eq('day', day).eq('id', id));
  },
  async listRuns(from: string, to: string) {
    const out: unknown[] = [];
    for (let at = 0; ; at += 1000) {
      const rows = ok(await db.from('runs').select('day,id,name,probes,cleared,won,at')
        .gte('day', from).lte('day', to).order('at').order('id').range(at, at + 999)) as unknown[];
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  },
  async getLevel(day: string, n: number) {
    return ok(await db.from('systems').select('gen,level').eq('day', day).eq('n', n).maybeSingle());
  },
  async putLevel(day: string, n: number, saved: { gen: number; level: unknown }) {
    ok(await db.from('systems').upsert({ day, n, gen: saved.gen, level: saved.level }, { onConflict: 'day,n' }));
  },
  async prune(before: string) {
    ok(await db.from('runs').delete().lt('day', before));
    ok(await db.from('systems').delete().lt('day', before));
  }
};

const origins = (Deno.env.get('FLYBY_ORIGINS') || 'https://moonerang.seandunne.ch,https://dunneworks.github.io').split(',');
const handle = makeBoard(C, store, origins);
Deno.serve((req) => handle(req));
