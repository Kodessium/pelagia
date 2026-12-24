// The Pelagia score server: a Cloudflare Worker with a D1 database. It stores names, countries and scores of players who asked to be listed, and nothing else.
import { KINDS3, dailyOf, dayOf, possible } from '../../src/data/daily.js';
import { COLS, PAUSE, report, judge, weekOf } from './rules.js';
import { fold, rude } from './words.js';
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]{1,17}$/u, enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
class No extends Error { constructor(why, status = 400) { super(why); this.status = status; } }
const country = req => { const c = req.cf?.country; return typeof c === 'string' && /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null; };
const okName = s => { const n = typeof s === 'string' ? s.normalize('NFC').replace(/\s+/g, ' ').trim() : ''; if (!NAME.test(n) || fold(n).length < 2) throw new No('name'); if (rude(n)) throw new No('rude'); return n; };
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return !d; };
const reports = L => { if (!Array.isArray(L) || L.length > 2) throw new No('bad'); const R = L.map(report); if (R.includes(null) || new Set(R.map(r => r.cid)).size < R.length) throw new No('bad'); return R; };
const put = (db, pid, r, gain, seen, now) => db.prepare(`INSERT INTO chars (pid, cid, kind, ${COLS}, ${COLS.map(k => 'l' + k)}, at) VALUES (?, ?, ?, ${COLS.map(() => '?')}, ${COLS.map(() => '?')}, ?) ON CONFLICT DO UPDATE SET ${COLS.map(k => `${k} = ${k} + excluded.${k}, l${k} = excluded.l${k}`)}, at = excluded.at`).bind(pid, r.cid, r.kind, ...COLS.map(k => gain[k]), ...COLS.map(k => seen[k]), now);
const taken = e => /UNIQUE/.test(String(e?.message ?? e));
let signer = null; // the signing key, once per running copy
async function sign(db, text) { signer ??= db.prepare("SELECT v FROM meta WHERE k = 'sign'").first('v').then(v => crypto.subtle.importKey('raw', enc.encode(v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])).catch(e => { signer = null; throw e; }); return hex(await crypto.subtle.sign('HMAC', await signer, enc.encode(text))); }
/** The player a request belongs to. */
async function who(db, b) { if (typeof b.id !== 'string' || typeof b.key !== 'string' || b.id.length > 20 || b.key.length > 80) throw new No('who', 401); const p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(b.id).first(); if (!p || !same(p.hash, await sha(b.key))) throw new No('who', 401); return p; }

const POST = {
  /** A new player: gets an id and a secret key. Only a fingerprint of the key is stored. What the characters have done so far is noted as the starting line. */
  async join(env, b, req) {
    if (env.JOINS && !(await env.JOINS.limit({ key: req.headers.get('cf-connecting-ip') ?? 'x' })).success) throw new No('many', 429);
    const name = okName(b.name), R = reports(b.chars ?? []), none = Object.fromEntries(COLS.map(k => [k, 0])), id = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x & 31]).join(''), key = hex(crypto.getRandomValues(new Uint8Array(24))), now = Date.now(), cc = country(req);
    try { await env.DB.batch([env.DB.prepare('INSERT INTO players (id, hash, name, fold, cc, made, seen) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, await sha(key), name, fold(name), cc, now, now), ...R.map(r => put(env.DB, id, r, none, r, now))]); } catch (e) { throw taken(e) ? new No('taken', 409) : e; } return { id, key, name, cc };
  },
  /** Progress of the player's characters. Only what is new since the last time is added, and only when it was possible. */
  async sync(env, b, req) {
    const db = env.DB, p = await who(db, b), now = Date.now(), wall = (now - p.seen) / 1000, cc = country(req) ?? p.cc, R = reports(b.chars);
    let name = p.name, note = null; if (b.name !== undefined && b.name !== p.name) try { const n = okName(b.name); await db.prepare('UPDATE players SET name = ?, fold = ? WHERE id = ?').bind(n, fold(n), p.id).run(); name = n; } catch (e) { note = taken(e) ? 'taken' : e instanceof No ? e.message : null; if (!note) throw e; }
    const mine = wall < PAUSE ? 0 : (await db.prepare('UPDATE players SET seen = ?, cc = ? WHERE id = ? AND seen = ?').bind(now, cc, p.id, p.seen).run()).meta.changes; if (!mine) return { name, cc, note, busy: true }; /* too soon, or two reports at once: only one of them counts */
    try {
      const rows = (await db.prepare('SELECT * FROM chars WHERE pid = ?').bind(p.id).all()).results, week = weekOf(now), work = [], refused = []; let left = Math.min(wall, Math.max(0, (now - p.made) / 1000 - rows.reduce((s, q) => s + q.act, 0))); /* nobody can have played longer than they have been here */
      for (const r of R) {
        const row = rows.find(q => q.cid === r.cid) ?? null, { gain, seen, why } = judge(row, r, left); if (why) refused.push(why); if (!gain) continue; left -= gain.act; if (row && !COLS.some(k => gain[k] || seen[k] !== row['l' + k])) continue;
        work.push(put(db, p.id, r, gain, seen, now));
        if (COLS.some(k => gain[k])) work.push(db.prepare(`INSERT INTO weeks (week, pid, cid, kind, ${COLS}) VALUES (?, ?, ?, ?, ${COLS.map(() => '?')}) ON CONFLICT DO UPDATE SET ${COLS.map(k => `${k} = ${k} + excluded.${k}`)}`).bind(week, p.id, r.cid, r.kind, ...COLS.map(k => gain[k])));
      }
      for (const q of rows) if (!R.some(r => r.cid === q.cid)) work.push(db.prepare('DELETE FROM chars WHERE pid = ? AND cid = ?').bind(p.id, q.cid), db.prepare('DELETE FROM weeks WHERE pid = ? AND cid = ?').bind(p.id, q.cid)); /* a deleted character leaves the board too */
      if (refused.length) work.push(db.prepare('UPDATE players SET refused = refused + 1 WHERE id = ?').bind(p.id)); if (work.length) await db.batch(work); return { name, cc, note, refused };
    } catch (e) { await db.prepare('UPDATE players SET seen = ? WHERE id = ? AND seen = ?').bind(p.seen, p.id, now).run().catch(() => {}); throw e; }
  },
  /** The clock of a daily run starts on the server, so a run cannot be shorter than it says. */
  async start(env, b) { const p = await who(env.DB, b), now = Date.now(), day = dayOf(now); if (!KINDS3.includes(b.kind)) throw new No('bad'); return { day, at: now, sig: await sign(env.DB, `${p.id}/${day}/${b.kind}/${now}`) }; },
  async finish(env, b) {
    const db = env.DB, p = await who(db, b), now = Date.now(), { day, kind, at, sig, score } = b; if (!KINDS3.includes(kind) || !Number.isInteger(day) || !Number.isInteger(at) || typeof sig !== 'string' || !same(sig, await sign(db, `${p.id}/${day}/${kind}/${at}`))) throw new No('bad'); const c = dailyOf(day, kind), sec = (now - at) / 1000;
    if (sec > 3600) throw new No('late', 422); if (!possible(c.type, kind, score, sec)) { await db.prepare('UPDATE players SET refused = refused + 1 WHERE id = ?').bind(p.id).run(); throw new No('score', 422); }
    if (score > 0) { await db.prepare('INSERT INTO daily (day, kind, pid, score, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET tries = tries + 1, at = CASE WHEN excluded.score > score THEN excluded.at ELSE at END, score = max(score, excluded.score)').bind(day, kind, p.id, score, now).run(); for (const k of old.keys()) if (k.startsWith(`d/${day}/${kind}/`)) old.delete(k); } return { best: null, ...await place(db, day, kind, p.id) };
  },
  /** Leaves the board and takes every trace along. */
  async leave(env, b) { const p = await who(env.DB, b); await env.DB.batch(['chars', 'weeks', 'daily'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE pid = ?`).bind(p.id)).concat(env.DB.prepare('DELETE FROM players WHERE id = ?').bind(p.id))); old.clear(); return { gone: true }; },
};
async function place(db, day, kind, pid) { const [m, n] = await db.batch([db.prepare('SELECT score, at FROM daily WHERE day = ? AND kind = ? AND pid = ?').bind(day, kind, pid), db.prepare('SELECT COUNT(*) n FROM daily WHERE day = ? AND kind = ?').bind(day, kind)]), me = m.results[0]; if (!me) return { of: n.results[0].n }; const up = await db.prepare('SELECT COUNT(*) n FROM daily WHERE day = ? AND kind = ? AND (score > ? OR (score = ? AND at < ?))').bind(day, kind, me.score, me.score, me.at).first('n'); return { best: me.score, rank: up + 1, of: n.results[0].n }; }

// Boards are read far more often than they change, so each running copy keeps the last ones for a moment.
const old = new Map(), KEEP = 30e3, TOP = 100;
async function keep(key, make) { const o = old.get(key); if (o && Date.now() - o.t < KEEP) return o.v; const v = await make(); if (old.size > 400) old.clear(); old.set(key, { t: Date.now(), v }); return v; }
const GET = {
  async board(env, q) {
    const by = q.get('by') ?? 'xp', week = q.get('span') === 'week', kind = q.get('kind') || null, cc = q.get('cc') || null, me = q.get('me') || null; if (!COLS.includes(by) || (kind && !KINDS3.includes(kind)) || (cc && !/^[A-Z]{2}$/.test(cc)) || (me && !/^[a-z0-9]{10}$/.test(me))) throw new No('bad');
    const w = weekOf(Date.now()), db = env.DB, from = `FROM ${week ? 'weeks' : 'chars'} c JOIN players p ON p.id = c.pid WHERE c.${by} > 0${week ? ' AND c.week = ?' : ''}${kind ? ' AND c.kind = ?' : ''}${cc ? ' AND p.cc = ?' : ''}`, args = [...(week ? [w] : []), ...(kind ? [kind] : []), ...(cc ? [cc] : [])];
    const L = await keep(`b/${by}/${week ? w : ''}/${kind}/${cc}`, async () => { const [a, n] = await db.batch([db.prepare(`SELECT c.pid id, c.kind, c.${by} v, c.xp, p.name, p.cc ${from} ORDER BY v DESC, p.made LIMIT ${TOP}`).bind(...args), db.prepare(`SELECT COUNT(*) n ${from}`).bind(...args)]); return { rows: a.results, of: n.results[0].n }; });
    let mine = null; if (me && !L.rows.some(r => r.id === me) && L.of > L.rows.length) { const m = await db.prepare(`SELECT c.pid id, c.kind, c.${by} v, c.xp, p.name, p.cc ${from} AND c.pid = ? ORDER BY v DESC LIMIT 1`).bind(...args, me).first(); if (m) mine = { ...m, rank: 1 + await db.prepare(`SELECT COUNT(*) n ${from} AND c.${by} > ?`).bind(...args, m.v).first('n') }; } return { ...L, mine };
  },
  /** Countries by the experience of all their players together. */
  async countries(env, q) { const week = q.get('span') === 'week', w = weekOf(Date.now()); return keep(`c/${week ? w : ''}`, async () => ({ rows: (await env.DB.prepare(`SELECT p.cc, SUM(c.xp) v, COUNT(DISTINCT p.id) n FROM ${week ? 'weeks' : 'chars'} c JOIN players p ON p.id = c.pid WHERE p.cc IS NOT NULL AND c.xp > 0${week ? ' AND c.week = ?' : ''} GROUP BY p.cc ORDER BY v DESC LIMIT 250`).bind(...(week ? [w] : [])).all()).results })); },
  async daily(env, q) {
    const day = q.has('day') ? +q.get('day') : dayOf(Date.now()), kind = q.get('kind'), cc = q.get('cc') || null, me = q.get('me') || null; if (!Number.isInteger(day) || !KINDS3.includes(kind) || (cc && !/^[A-Z]{2}$/.test(cc)) || (me && !/^[a-z0-9]{10}$/.test(me))) throw new No('bad');
    const L = await keep(`d/${day}/${kind}/${cc}`, async () => { const f = `FROM daily d JOIN players p ON p.id = d.pid WHERE d.day = ? AND d.kind = ?${cc ? ' AND p.cc = ?' : ''}`, a = cc ? [day, kind, cc] : [day, kind], [l, n] = await env.DB.batch([env.DB.prepare(`SELECT d.pid id, d.kind, d.score v, d.tries, p.name, p.cc ${f} ORDER BY d.score DESC, d.at LIMIT ${TOP}`).bind(...a), env.DB.prepare(`SELECT COUNT(*) n ${f}`).bind(...a)]); return { rows: l.results, of: n.results[0].n }; });
    let mine = null; if (me && !cc && !L.rows.some(r => r.id === me) && L.of > L.rows.length) { const m = await place(env.DB, day, kind, me); if (m.rank) mine = { id: me, kind, v: m.best, rank: m.rank }; } return { ...L, mine, day };
  },
};
export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin'), fine = (env.ORIGINS ?? '').split(' ').includes(origin), head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin', ...(fine ? { 'access-control-allow-origin': origin } : {}) }, say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: head }), way = url.pathname.slice(1);
    try {
      if (env.CALLS && !(await env.CALLS.limit({ key: req.headers.get('cf-connecting-ip') ?? 'x' })).success) throw new No('many', 429);
      if (req.method === 'GET') { if (way === '') return say({ game: 'https://kodessium.github.io/pelagia/' }); if (!Object.hasOwn(GET, way)) throw new No('nothing here', 404); return say(await GET[way](env, url.searchParams)); }
      if (req.method !== 'POST' || !Object.hasOwn(POST, way)) throw new No('nothing here', 404); if (!fine) throw new No('origin', 403); if (+(req.headers.get('content-length') ?? 0) > 4096) throw new No('bad', 413); const t = await req.text(); if (t.length > 4096) throw new No('bad', 413); let b; try { b = JSON.parse(t); } catch { throw new No('bad'); } if (!b || typeof b !== 'object' || Array.isArray(b)) throw new No('bad'); return say(await POST[way](env, b, req));
    } catch (e) { if (e instanceof No) return say({ why: e.message }, e.status); console.error(e); return say({ why: 'server' }, 500); }
  },
  /** Once a night: weeks and days nobody can look at any more. */
  async scheduled(_, env) { const now = Date.now(); await env.DB.batch([env.DB.prepare('DELETE FROM weeks WHERE week < ?').bind(weekOf(now) - 4), env.DB.prepare('DELETE FROM daily WHERE day < ?').bind(dayOf(now) - 30)]); },
};
