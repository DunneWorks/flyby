/* Flyby board: the rules of the shared daily and weekly boards.
 *
 * It trusts nothing a phone tells it. A phone sends the launches it made; the
 * board builds the same systems from the date (with the game's own core.js)
 * and flies every launch again. The score it stores is the one it counted.
 *
 * It keeps a nickname, a random id made on the phone, and the score. No
 * account, no email, no address, no log of who called. Runs are deleted
 * after KEEP_DAYS.
 *
 * Where the rows live is the caller's business: pass a store with
 *   getRun(day, id), putRun(day, id, run), renameRun(day, id, name),
 *   listRuns(fromDay, toDay), getLevel(day, n), putLevel(day, n, saved),
 *   prune(beforeDay)
 */
const DAY_MS = 86400000;
const KEEP_DAYS = 60;

class Bad extends Error {}

// ---------- Names ----------
// A name is shown to everyone who opens the ranking, children included, so the crudest words do not get through.
// This is a short list, not a full filter: it stops the obvious, in English and German. A name that is caught
// becomes the default name; the score still counts.
// ANYWHERE: caught wherever it stands in the name, also spelled out with dots, spaces or look-alike digits.
// WORD: caught only as a whole word, because it also sits inside harmless words (cockpit, grape, Essex).
const ANYWHERE = ['fuck', 'fick', 'shit', 'scheiss', 'bitch', 'cunt', 'fotze', 'pussy', 'asshole', 'arschloch', 'wichser', 'schlampe',
  'hurensohn', 'nutte', 'whore', 'nigger', 'nigga', 'faggot', 'schwuchtel', 'missgeburt', 'hitler', 'nazi', 'porn', 'penis', 'vagina'];
const WORD = ['dick', 'cock', 'fag', 'rape', 'sex', 'slut', 'hure', 'arsch', 'ass', 'neger', 'spast', 'heil', 'kkk'];
function fold(s) {
  return s.toLowerCase().replace(/\u00df/g, 'ss').normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't');
}
export function rudeName(name) {
  const f = fold(name), joined = f.replace(/[^a-z]/g, ''), words = f.split(/[^a-z]+/);
  const squeezed = joined.replace(/(.)\1+/g, '$1');   // "fuuuck": stretched letters, checked against the words that have no double letter
  return ANYWHERE.some((w) => joined.includes(w) || (!/(.)\1/.test(w) && squeezed.includes(w)))
    || WORD.some((w) => words.includes(w) || joined === w);
}
export function cleanName(name) {
  const s = String(name == null ? '' : name).normalize('NFKC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return !s || rudeName(s) ? 'Pilot' : s;
}

export function makeBoard(C, store, origins) {
  // ---------- The day's systems: built once, then kept ----------
  const built = new Map();
  async function system(day, n) {
    const key = day + '/' + n;
    if (built.has(key)) return built.get(key);
    let saved = await store.getLevel(day, n);
    if (!saved || saved.gen !== C.GEN) {
      saved = { gen: C.GEN, level: C.generate(key, C.tierForStage(n, day)) };
      await store.putLevel(day, n, saved);
    }
    if (built.size > 40) built.clear();
    built.set(key, saved.level);
    return saved.level;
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
    const d = new Date(now), today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.abs(dayTime(day) - today) <= DAY_MS;
  }

  // ---------- Flying a submitted run again ----------
  async function judge(day, runs) {
    if (!Array.isArray(runs) || runs.length < 1 || runs.length > C.STAGES) throw new Bad('runs');
    // Check the shape of everything before spending time on flying.
    let count = 0;
    for (const shots of runs) {
      if (!Array.isArray(shots) || shots.length < 1 || shots.length > C.PROBES) throw new Bad('shots');
      for (const shot of shots) {
        if (!Array.isArray(shot) || shot.length !== 2 || !Number.isFinite(shot[0]) || !Number.isFinite(shot[1])) throw new Bad('shot');
        const speed = Math.sqrt(shot[0] * shot[0] + shot[1] * shot[1]);
        if (speed < C.VMIN - 0.001 || speed > C.VMAX + 0.001) throw new Bad('speed');
        if (++count > C.PROBES) throw new Bad('too many probes');
      }
    }
    const used = [];
    let total = 0, cleared = 0;
    for (let n = 0; n < runs.length; n++) {
      const shots = runs[n], level = await system(day, n + 1);
      let won = false;
      for (const shot of shots) {
        if (won) throw new Bad('launch after a win');
        total++;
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

  function cleanId(id) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9-]{16,40}$/.test(id)) throw new Bad('id');
    return id;
  }

  // ---------- Boards ----------
  // Cleared runs first, fewest probes first; then the ones that fell short, furthest first. Ties: earliest.
  const byScore = (a, b) => (b.won - a.won) || (a.won ? a.probes - b.probes : b.cleared - a.cleared) || (a.at - b.at);

  async function dayBoard(day, id) {
    const all = (await store.listRuns(day, day)).sort(byScore);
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
    const from = dayOf(monday), to = dayOf(monday + 6 * DAY_MS), sums = new Map();
    for (const r of await store.listRuns(from, to)) {
      const s = sums.get(r.id) || { id: r.id, name: r.name, points: 0, days: 0, probes: 0, at: 0, named: 0 };
      if (r.at >= s.named) { s.name = r.name; s.named = r.at; }
      s.days++; s.at = Math.max(s.at, r.at);
      if (r.won) { s.points += C.PROBES + 1 - r.probes; s.probes += r.probes; }
      sums.set(r.id, s);
    }
    const all = [...sums.values()].sort((a, b) => (b.points - a.points) || (a.probes - b.probes) || (a.at - b.at));
    const at = id ? all.findIndex((r) => r.id === id) : -1;
    return {
      from, to, count: all.length,
      top: all.slice(0, 20).map((r, i) => ({ rank: i + 1, name: r.name, points: r.points, days: r.days, you: r.id === id })),
      you: at < 0 ? null : { rank: at + 1, name: all[at].name, points: all[at].points, days: all[at].days }
    };
  }

  // ---------- HTTP ----------
  function reply(req, status, body) {
    const origin = req.headers.get('origin');
    const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'vary': 'Origin' };
    if (origin && origins.includes(origin)) {
      h['access-control-allow-origin'] = origin;
      h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
      h['access-control-allow-headers'] = 'content-type';
      h['access-control-max-age'] = '86400';
    }
    return new Response(body == null ? null : JSON.stringify(body), { status, headers: h });
  }
  async function readBody(req, max) {
    const text = await req.text();
    if (text.length > max) throw new Bad('too large');
    try { const b = JSON.parse(text); if (b && typeof b === 'object') return b; } catch (_e) { /* falls through */ }
    throw new Bad('json');
  }

  // The last word of the address says what is wanted: .../runs or .../board.
  return async function handle(req, now = Date.now()) {
    const path = new URL(req.url).pathname.replace(/\/+$/, ''), last = path.slice(path.lastIndexOf('/') + 1);
    try {
      if (req.method === 'OPTIONS') return reply(req, 204, null);

      if (req.method === 'POST' && last === 'runs') {
        const body = await readBody(req, 20000), id = cleanId(body.id), day = body.day;
        if (!playable(day, now)) throw new Bad('that day is closed');
        const had = await store.getRun(day, id);
        if (had) {
          // One run a day. A later call may only change the name shown.
          const name = cleanName(body.name);
          if (name !== had.name) await store.renameRun(day, id, name);
        } else {
          const score = await judge(day, body.runs);
          await store.putRun(day, id, { name: cleanName(body.name), ...score, at: now });
          if (Math.random() < 0.03) await store.prune(dayOf(now - KEEP_DAYS * DAY_MS)).catch(() => {});
        }
        return reply(req, 200, { day: await dayBoard(day, id), week: await weekBoard(day, id) });
      }

      // The board for a day. The phone's id travels in the body, never in the address.
      if (req.method === 'POST') {
        const body = await readBody(req, 400);
        dayTime(body.day);
        const id = body.id ? cleanId(body.id) : null;
        return reply(req, 200, { day: await dayBoard(body.day, id), week: await weekBoard(body.day, id) });
      }

      if (req.method === 'GET') return reply(req, 200, { ok: true, game: 'flyby', gen: C.GEN });
      return reply(req, 404, { error: 'not found' });
    } catch (e) {
      if (e instanceof Bad) return reply(req, 400, { error: e.message });
      console.error(e);
      return reply(req, 500, { error: 'server' });
    }
  };
}
