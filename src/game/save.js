// The player, their two characters, experience, badges and checkpoints, kept in this browser's local storage.
// Everything read back (or imported from a file) passes through clean(), so a damaged save can never break the game.
import { SPECIES, SAME } from '../data/species.js';
import { REGIONS } from '../data/regions.js';
import { CAST, kindOf, stageOf } from '../data/characters.js';
import { STEPS, stepsOf } from '../data/badges.js';
import { LEGEND } from '../data/legends.js';
import { BIRTH, UPS, RANKS, MARKS, SCARS, points } from '../data/growth.js';
const KEY = 'pelagia.v3', V2 = 'pelagia.v2', OLD = 'pelagia.save.v1', SLOTS = 2, KEEP = 6, AUTO = 2; // up to six checkpoints that were earned or asked for, and the two latest automatic ones
const num = (v, d = 0, a = 0, b = 1e15) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }, str = (v, d, n = 24) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export const REGION = Object.fromEntries(REGIONS.map(r => [r.id, r]));

// ---------------- experience ----------------
export const XP = { species: 20, region: 50 };
const step = n => 150 + 75 * (n - 1);
export function levelOf(xp, kind = 'shark') { let n = 1, left = xp; while (left >= step(n) && n < 60) { left -= step(n); n++; } return { n, have: Math.floor(left), need: step(n), k: Math.min(1, left / step(n)), stage: stageOf(kind, n) }; }

// ---------------- shapes ----------------
const point = (c, kind) => { c = obj(c); const k = kindOf(c.shark); if (!k || (kind && k !== kind) || (c.region !== 'custom' && !REGION[c.region])) return null; return { id: num(c.id, Date.now()), at: num(c.at, Date.now()), why: str(c.why, 'Checkpoint', 40), auto: !!c.auto, dive: num(c.dive), region: c.region, name: str(c.name, REGION[c.region]?.name ?? 'Open sea', 60), lat: num(c.lat, 0, -90, 90), lon: num(c.lon, 0, -180, 180), lat0: num(c.lat0, num(c.lat, 0, -90, 90), -90, 90), lon0: num(c.lon0, num(c.lon, 0, -180, 180), -180, 180), y: num(c.y, -5, -11000, -.3), yaw: num(c.yaw, 0, -10, 10), hour: num(c.hour, 10, 0, 24), shark: c.shark, health: num(c.health, 1, 0, 1), hunger: num(c.hunger, .3, 0, 1), stamina: num(c.stamina, 1, 0, 1), breath: num(c.breath, 1, 0, 1), bar: num(c.bar, 200, 0, 200) }; };
const mark = s => { s = obj(s); return MARKS[s.k] ? { k: s.k, by: str(s.by, '', 24), at: num(s.at, Date.now()), region: str(s.region, 'custom', 24), z: num(s.z, 0, -.4, .4), y: num(s.y, 0, -.1, .1), side: s.side < 0 ? -1 : 1, r: num(s.r, .03, .01, .08), a: num(s.a, 0, 0, 7) } : null; };
const trim = () => { let a = 0, m = 0; return c => c.auto ? ++a <= AUTO : ++m <= KEEP; };
const flags = (o, ok) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => ok(k) && v).map(([k, v]) => [k, num(v, 1)]));
const fold = o => { for (const k in SAME) if (o[k]) { o[SAME[k]] ??= o[k]; delete o[k]; } return o; };
/** One character. nick: the name it had while profiles still had names of their own. */
function clean(p) {
  p = obj(p); const s = obj(p.stats), t = obj(p.daily), kind = CAST[p.kind] ? p.kind : kindOf(p.shark) ?? 'shark', mine = k => kindOf(k) === kind;
  return { kind, cid: /^[a-z0-9]{10}$/.test(p.cid) ? p.cid : newId() /* what the leaderboard knows it by */, born: !!p.born, pup: !!p.pup && !!BIRTH[kind], up: Object.fromEntries(UPS[kind].map(u => [u.id, num(obj(p.up)[u.id], 0, 0, RANKS) | 0]).filter(u => u[1])), legends: flags(p.legends, k => LEGEND[k]), scars: (Array.isArray(p.scars) ? p.scars : []).map(mark).filter(Boolean).slice(0, SCARS), nick: str(p.nick ?? p.name, '', 18), made: num(p.made, Date.now()), last: num(p.last, 0), played: num(p.played), act: num(p.act), daily: { n: num(t.n), run: num(t.run), last: num(t.last), day: num(t.day), best: num(t.best), tries: num(t.tries) }, xp: num(p.xp, 0, 0, 1e7), done: num(p.done), shark: mine(p.shark) ? p.shark : kind === 'shark' ? null : CAST[kind].face, region: REGION[p.region] ? p.region : null, seen: fold(flags(p.seen, k => SPECIES[k])), got: flags(p.got, k => STEPS.some(m => m.id === k)),
    size: Object.fromEntries(Object.entries(obj(p.size)).filter(([k]) => mine(k)).map(([k, v]) => [k, num(v, 1, 1, 1.35)])),
    stats: { dist: num(s.dist), deep: num(s.deep, 0, 0, 11000), fast: num(s.fast, 0, 0, 60), air: num(s.air, 0, 0, 30), kills: num(s.kills), food: num(s.food), deaths: num(s.deaths), hits: num(s.hits, num(s.kills)), wounds: num(s.wounds), people: num(s.people), divers: num(s.divers), snatched: num(s.snatched), boats: num(s.boats), leaps: num(s.leaps), foes: num(s.foes), shaken: num(s.shaken), hunters: num(s.hunters), wrecked: num(s.wrecked), pod: num(s.pod), washed: num(s.washed), squid: num(s.squid), sound: num(s.sound), echo: num(s.echo), breath: num(s.breath, 0, 0, 3600), cert: num(s.cert, 0, 0, 4) | 0, dives: num(s.dives), clean: num(s.clean), photos: num(s.photos), stars: num(s.stars), freed: num(s.freed), tagged: num(s.tagged), caged: num(s.caged), wrecks: num(s.wrecks), pots: num(s.pots), homes: num(s.homes), crossed: num(s.crossed), inks: num(s.inks), dens: num(s.dens), hid: num(s.hid), night: num(s.night), shots: Object.fromEntries(Object.entries(obj(s.shots)).filter(([k]) => SPECIES[k]).map(([k, v]) => [k, num(v, 1, 1, 5) | 0])) /* the best picture of each species, in stars */, prey: fold(flags(s.prey, k => SPECIES[k])), by: flags(s.by, k => /^[a-zA-Z]{2,24}$/.test(k)), big: SPECIES[s.big?.key] ? { key: s.big.key, L: num(s.big.L, 0, 0, 40) } : null, life: num(s.life), alive: num(s.alive), days: num(s.days), day: str(s.day, '', 10), sea: flags(s.sea, k => REGION[k]), time: flags(s.time, mine), regions: flags(s.regions, k => REGION[k]), lived: flags(s.lived, mine), missions: flags(s.missions, k => /^[a-z]{2,12}$/.test(k)) },
    points: (Array.isArray(p.points) ? p.points : []).map(c => point(c, kind)).filter(Boolean).sort((a, b) => b.at - a.at).filter(trim()) };
}
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x & 31]).join('');
const weight = p => num(p?.xp) + num(p?.played) / 60;

export class Save {
  constructor() {
    this.ok = true; let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { this.ok = this.#probe(); try { const t = localStorage.getItem(KEY); if (t) localStorage.setItem(KEY + '.damaged', t); /* never overwrite what might still be rescued */ } catch { /* storage blocked */ } }
    this.name = 'Player'; this.named = false; this.chars = [null, null]; this.kept = []; this.cur = 0; d = obj(d); if (Array.isArray(d.chars)) { this.name = str(d.name, 'Player', 18); this.named = !!d.named; this.cur = num(d.cur, 0, 0, SLOTS - 1) | 0; this.chars = Array.from({ length: SLOTS }, (_, i) => d.chars[i] ? clean(d.chars[i]) : null); this.kept = (Array.isArray(d.kept) ? d.kept : []).filter(k => k && typeof k === 'object').slice(0, 6).map(clean); } else if (!this.#adopt2()) this.#adopt1(); this.#settle();
  }
  #settle() { if (!this.chars[this.cur]) this.cur = Math.max(0, this.chars.findIndex(Boolean)); }
  #probe() { try { localStorage.setItem('pelagia.t', '1'); localStorage.removeItem('pelagia.t'); return true; } catch { return false; } }
  // Three named profiles become one player with two characters. The one in use and the one with the most progress go on; a third is kept aside, whole. The old record stays in storage, untouched.
  #adopt2() {
    let d = null; try { d = obj(JSON.parse(localStorage.getItem(V2))); } catch { return false; } const l = (Array.isArray(d.slots) ? d.slots : []).map(p => p ? clean(p) : null), on = l[num(d.cur, 0, 0, 2) | 0] ?? l.find(Boolean); if (!on) return false;
    const rest = l.filter(p => p && p !== on).sort((a, b) => weight(b) - weight(a)); const own = p => p.nick && !/^Shark( \d)?$/.test(p.nick); this.named = !!own(on); this.name = this.named ? on.nick : 'Player'; this.chars = [on, rest[0] ?? null]; this.kept = rest.slice(1); this.cur = 0; for (const c of this.chars) if (c && (!own(c) || c.nick === this.name)) c.nick = ''; this.adopted = true; this.store(); return true;
  }
  // progress made before profiles existed becomes the first character
  #adopt1() { let o = null; try { o = JSON.parse(localStorage.getItem(OLD)); } catch { /* nothing to carry over */ } if (!o) return; const seen = obj(o.seen); this.chars[0] = clean({ size: o.size, seen, done: o.done, xp: num(o.rep) + Object.keys(seen).length * XP.species, last: Date.now() }); this.cur = 0; this.adopted = true; this.store(); }
  /** The character being played. Before the first choice it is an empty shark that is never written down. */
  get p() { return this.chars[this.cur] ?? (this.blank ??= clean({})); }
  get kind() { return this.p.kind; }
  get fresh() { return !this.chars.some(Boolean); }
  #write() { try { localStorage.setItem(KEY, JSON.stringify({ v: 3, name: this.name, named: this.named, cur: this.cur, chars: this.chars, kept: this.kept })); this.ok = true; } catch { this.ok = false; } return this.ok; }
  store() { this.dirty = false; if (this.fresh) return this.ok; this.p.last = Date.now(); return this.#write(); }
  /** Writes everything down without counting it as play. */
  keep() { return this.fresh ? this.ok : this.#write(); }
  rename(name) { this.name = str(name, 'Player', 18); this.named = true; this.#write(); return this.name; }
  create(i, kind) { this.chars[i] = clean({ kind, born: true, pup: true }); this.cur = i; this.store(); return this.p; }
  pick(i) { if (!this.chars[i]) return false; this.cur = i; this.store(); return true; }
  remove(i) { this.chars[i] = null; this.#settle(); this.#write(); }
  /** An older profile that found no place goes into an empty slot. */
  recall(k, i) { const p = this.kept[k]; if (!p || this.chars[i]) return false; this.kept.splice(k, 1); this.chars[i] = p; this.cur = i; this.store(); return true; }
  forget(k) { this.kept.splice(k, 1); this.#write(); }
  // One automatic checkpoint per dive keeps moving; the ones earned or asked for stay in the list.
  point(c) { const q = point({ ...c, id: Date.now(), at: Date.now() }, this.kind); if (!q) return null; const L = this.p.points; if (q.auto) { const i = L.findIndex(o => o.auto && o.dive === q.dive); if (i >= 0) L.splice(i, 1); } L.unshift(q); this.p.points = L.filter(trim()); this.store(); return q; }
  drop(id) { this.p.points = this.p.points.filter(c => c.id !== id); this.store(); }
  /** Adds experience; returns the new level when it changed. */
  gain(xp) { const p = this.p, a = levelOf(p.xp).n; p.xp += Math.round(xp); const b = levelOf(p.xp, p.kind); this.dirty = true; return b.n > a ? b : null; }
  /** Upgrade points not spent yet. */
  get free() { return points(this.p, levelOf(this.p.xp).n); }
  /** Buys the next rank of an upgrade. */
  upgrade(id) { const p = this.p, r = (p.up[id] ?? 0) + 1; if (!UPS[p.kind].some(u => u.id === id) || r > RANKS || this.free < r) return false; p.up[id] = r; this.store(); return true; }
  /** Badge steps reached since the last look. */
  check() { const p = this.p, out = []; for (const m of stepsOf(p.kind)) if (!p.got[m.id] && m.v(p) >= m.need) { p.got[m.id] = Date.now(); out.push(m); } return out; }
  file(p = this.p) { return JSON.stringify({ game: 'pelagia', v: 3, player: p.nick || this.name, profile: p }, null, 1); }
  load(text, i) { let d; try { d = JSON.parse(text); } catch { throw new Error('This file is not a Pelagia save.'); } if (d?.game !== 'pelagia' || !d.profile) throw new Error('This file is not a Pelagia save.'); const p = clean(d.profile), from = str(d.player ?? d.profile.name, '', 18); if (this.fresh && from && !this.named) { this.name = from; this.named = true; } p.nick = from && from !== this.name ? from : ''; p.cid = newId(); p.born = false; /* a copy: on the leaderboard it starts from here */ this.chars[i] = p; this.cur = i; this.store(); return p; }
}
export { SLOTS };
