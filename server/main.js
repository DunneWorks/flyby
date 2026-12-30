/* Flyby board: a small server for the shared daily and weekly boards.
 *
 * It trusts nothing a phone tells it. A phone sends the launches it made; the
 * server builds the same systems from the date (core.js is the same file the
 * game runs) and flies every launch again. The score it stores is the one it
 * counted itself.
 *
 * It keeps a nickname, a random id made on the phone, and the score. No
 * account, no email, no address, no log of who called.
 *
 * Run locally:  deno run --unstable-kv --allow-net --allow-env --allow-read --allow-write server/main.js
 */
import '../core.js';

const C = globalThis.FlybyCore;
const ORIGINS = (Deno.env.get('FLYBY_ORIGINS') || 'https://dunneworks.github.io,http://localhost:8765').split(',');
const DAY_MS = 86400000;
const kv = await Deno.openKv(Deno.env.get('FLYBY_KV') || undefined);

class Bad extends Error {}

// ---------- The day's systems, built once and kept ----------

const built = new Map();
function system(day, n) {
  const key = day + '/' + n;
  if (!built.has(key)) {
    if (built.size > 40) built.clear();
    built.set(key, C.generate(key, C.tierForStage(n, day)));
  }
  return built.get(key);
}

function dayTime(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Bad('day');
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  if (Number.isNaN(t)) throw new Bad('day');
  return t;
}
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const dayOf = (t) => { const d = new Date(t); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); };

// A phone's "today" can be a day either side of the server's.
function playable(day, now) {
  const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  return Math.abs(dayTime(day) - today) <= DAY_MS;
}

// ---------- Flying a submitted run again ----------

function judge(day, runs) {
  if (!Array.isArray(runs) || runs.length < 1 || runs.length > C.STAGES) throw new Bad('runs');
  const used = [];
  let total = 0, cleared = 0;
  for (let n = 0; n < runs.length; n++) {
    const shots = runs[n];
    if (!Array.isArray(shots) || shots.length < 1 || shots.length > C.PROBES) throw new Bad('shots');
    const level = system(day, n + 1);
    let won = false;
    for (const shot of shots) {
      if (won) throw new Bad('launch after a win');
      if (!Array.isArray(shot) || shot.length !== 2 || !Number.isFinite(shot[0]) || !Number.isFinite(shot[1])) throw new Bad('shot');
      const speed = Math.sqrt(shot[0] * shot[0] + shot[1] * shot[1]);
      if (speed < C.VMIN - 0.001 || speed > C.VMAX + 0.001) throw new Bad('speed');
      if (++total > C.PROBES) throw new Bad('too many probes');
      won = C.simulate(level, shot[0], shot[1], false).end === 'win';
    }
    used.push(shots.length);
    if (won) cleared++;
    else if (n !== runs.length - 1) throw new Bad('moved on without clearing');
  }
  const won = cleared === C.STAGES;
  if (!won && total !== C.PROBES) throw new Bad('run not finished');
  return { probes: total, cleared, won, used };
}

function cleanName(name) {
  const s = String(name == null ? '' : name).normalize('NFKC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || 'Pilot';
}
function cleanId(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{16,40}$/.test(id)) throw new Bad('id');
  return id;
}

// ---------- Boards ----------

async function runsOf(day) {
  const out = [];
  for await (const e of kv.list({ prefix: ['run', day] })) out.push({ id: e.key[2], ...e.value });
  return out;
}
// Cleared runs first, fewest probes first; then the ones that fell short, furthest first. Ties: earliest.
const byScore = (a, b) => (b.won - a.won) || (a.won ? a.probes - b.probes : b.cleared - a.cleared) || (a.at - b.at);

async function dayBoard(day, id) {
  const all = (await runsOf(day)).sort(byScore);
  const at = id ? all.findIndex((r) => r.id === id) : -1;
  return {
    day, count: all.length,
    top: all.slice(0, 20).map((r, i) => ({ rank: i + 1, name: r.name, probes: r.probes, cleared: r.cleared, won: r.won, you: r.id === id })),
    you: at < 0 ? null : { rank: at + 1, name: all[at].name, probes: all[at].probes, cleared: all[at].cleared, won: all[at].won }
  };
}

// The week runs Monday to Sunday. A cleared day scores the probes you had left, plus one.
async function weekBoard(day, id) {
  const t = dayTime(day), monday = t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS;
  const sums = new Map();
  for (let i = 0; i < 7; i++) {
    for (const r of await runsOf(dayOf(monday + i * DAY_MS))) {
      const s = sums.get(r.id) || { id: r.id, name: r.name, points: 0, days: 0, probes: 0, at: 0 };
      s.name = r.name; s.days++; s.at = Math.max(s.at, r.at);
      if (r.won) { s.points += C.PROBES + 1 - r.probes; s.probes += r.probes; }
      sums.set(r.id, s);
    }
  }
  const all = [...sums.values()].sort((a, b) => (b.points - a.points) || (a.probes - b.probes) || (a.at - b.at));
  const at = id ? all.findIndex((r) => r.id === id) : -1;
  return {
    from: dayOf(monday), to: dayOf(monday + 6 * DAY_MS), count: all.length,
    top: all.slice(0, 20).map((r, i) => ({ rank: i + 1, name: r.name, points: r.points, days: r.days, you: r.id === id })),
    you: at < 0 ? null : { rank: at + 1, name: all[at].name, points: all[at].points, days: all[at].days }
  };
}

// ---------- HTTP ----------

function reply(req, status, body) {
  const origin = req.headers.get('origin');
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'vary': 'Origin' };
  if (origin && ORIGINS.includes(origin)) {
    h['access-control-allow-origin'] = origin;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
    h['access-control-max-age'] = '86400';
  }
  return new Response(body == null ? null : JSON.stringify(body), { status, headers: h });
}

export async function handle(req, now = Date.now()) {
  const url = new URL(req.url);
  try {
    if (req.method === 'OPTIONS') return reply(req, 204, null);

    if (req.method === 'POST' && url.pathname === '/runs') {
      const text = await req.text();
      if (text.length > 20000) throw new Bad('too large');
      let body;
      try { body = JSON.parse(text); } catch (_e) { throw new Bad('json'); }
      const id = cleanId(body.id), day = body.day;
      if (!playable(day, now)) throw new Bad('that day is closed');
      const key = ['run', day, id], had = (await kv.get(key)).value;
      if (had) {
        // One run a day. A later call may only change the name shown.
        const name = cleanName(body.name);
        if (name !== had.name) await kv.set(key, { ...had, name });
      } else {
        const score = judge(day, body.runs);
        await kv.set(key, { name: cleanName(body.name), ...score, at: now });
      }
      return reply(req, 200, { day: await dayBoard(day, id), week: await weekBoard(day, id) });
    }

    // The board for a day. The phone's id travels in the body, never in the address.
    if (req.method === 'POST' && url.pathname === '/board') {
      const text = await req.text();
      if (text.length > 400) throw new Bad('too large');
      let body;
      try { body = JSON.parse(text); } catch (_e) { throw new Bad('json'); }
      dayTime(body.day);
      const id = body.id ? cleanId(body.id) : null;
      return reply(req, 200, { day: await dayBoard(body.day, id), week: await weekBoard(body.day, id) });
    }

    if (req.method === 'GET' && url.pathname === '/') return reply(req, 200, { ok: true, game: 'flyby', gen: C.GEN });
    return reply(req, 404, { error: 'not found' });
  } catch (e) {
    if (e instanceof Bad) return reply(req, 400, { error: e.message });
    console.error(e);
    return reply(req, 500, { error: 'server' });
  }
}

if (import.meta.main) Deno.serve({ port: +(Deno.env.get('PORT') || 8787) }, (req) => handle(req));
