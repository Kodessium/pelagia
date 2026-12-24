// Profiles, experience, milestones and checkpoints, kept in this browser's local storage.
// Everything read back (or imported from a file) passes through clean(), so a damaged save can never break the game.
import { SPECIES, SAME } from '../data/species.js';
import { REGIONS } from '../data/regions.js';
const KEY = 'pelagia.v2', OLD = 'pelagia.save.v1', SLOTS = 3, KEEP = 6, AUTO = 2; // up to six checkpoints that were earned or asked for, and the two latest automatic ones
const num = (v, d = 0, a = 0, b = 1e15) => { v = +v; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; }, str = (v, d, n = 24) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export const REGION = Object.fromEntries(REGIONS.map(r => [r.id, r]));

// ---------------- experience ----------------
export const XP = { species: 20, region: 50 };
const step = n => 150 + 75 * (n - 1);
export function levelOf(xp) { let n = 1, left = xp; while (left >= step(n) && n < 60) { left -= step(n); n++; } return { n, have: Math.floor(left), need: step(n), k: Math.min(1, left / step(n)), stage: n < 3 ? 'Pup' : n < 6 ? 'Juvenile' : n < 10 ? 'Subadult' : n < 15 ? 'Adult' : 'Apex' }; }

// ---------------- milestones ----------------
const count = o => Object.keys(o).length, best = p => Math.max(0, ...Object.values(p.size).map(z => z - 1));
export const MILESTONES = [
  { id: 'hunt1', t: 'First hunt', d: 'Catch your first meal', need: 1, xp: 50, v: p => p.stats.kills }, { id: 'hunt100', t: 'Hunter', d: 'Catch 100 animals', need: 100, xp: 200, v: p => p.stats.kills },
  { id: 'air', t: 'Out of the blue', d: 'Leap clear of the water for a full second', need: 1, unit: 's', xp: 100, v: p => p.stats.air },
  { id: 'deep200', t: 'Twilight', d: 'Swim below 200 m', need: 200, unit: 'm', xp: 75, v: p => p.stats.deep }, { id: 'deep1000', t: 'Midnight', d: 'Swim below 1,000 m', need: 1000, unit: 'm', xp: 200, v: p => p.stats.deep },
  { id: 'sp10', t: 'Good eye', d: 'Log 10 species', need: 10, xp: 75, v: p => count(p.seen) }, { id: 'sp50', t: 'Naturalist', d: 'Log 50 species', need: 50, xp: 250, v: p => count(p.seen) }, { id: 'sp120', t: 'Field guide', d: 'Log 120 species', need: 120, xp: 600, v: p => count(p.seen) },
  { id: 'reg5', t: 'Drifter', d: 'Dive in 5 regions', need: 5, xp: 100, v: p => count(p.stats.regions) }, { id: 'reg15', t: 'Ocean-going', d: 'Dive in 15 regions', need: 15, xp: 300, v: p => count(p.stats.regions) }, { id: 'reg28', t: 'Every sea', d: 'Dive in all 28 regions', need: REGIONS.length, xp: 800, v: p => count(p.stats.regions) },
  { id: 'mis5', t: 'Getting by', d: 'Complete 5 missions', need: 5, xp: 100, v: p => p.done }, { id: 'mis50', t: 'Veteran', d: 'Complete 50 missions', need: 50, xp: 500, v: p => p.done },
  { id: 'km25', t: 'Commuter', d: 'Swim 25 km', need: 25, unit: 'km', xp: 100, v: p => p.stats.dist / 1000 }, { id: 'km250', t: 'Migration', d: 'Swim 250 km', need: 250, unit: 'km', xp: 500, v: p => p.stats.dist / 1000 },
  { id: 'orca', t: 'Not on the menu', d: 'Escape a pod of orcas', need: 1, xp: 200, v: p => p.stats.missions.orca ?? 0 }, { id: 'storm', t: 'Heavy weather', d: 'Survive a storm', need: 1, xp: 100, v: p => p.stats.missions.storm ?? 0 },
  { id: 'kin', t: 'Many skins', d: 'Live as 8 different sharks', need: 8, xp: 250, v: p => count(p.stats.lived) }, { id: 'grown', t: 'Full grown', d: 'Grow one shark by 35 %', need: 35, unit: '%', xp: 400, v: p => best(p) * 100 },
];

// ---------------- shapes ----------------
const point = c => { c = obj(c); if (!SPECIES[c.shark]?.play || (c.region !== 'custom' && !REGION[c.region])) return null; return { id: num(c.id, Date.now()), at: num(c.at, Date.now()), why: str(c.why, 'Checkpoint', 40), auto: !!c.auto, dive: num(c.dive), region: c.region, name: str(c.name, REGION[c.region]?.name ?? 'Open sea', 60), lat: num(c.lat, 0, -90, 90), lon: num(c.lon, 0, -180, 180), lat0: num(c.lat0, num(c.lat, 0, -90, 90), -90, 90), lon0: num(c.lon0, num(c.lon, 0, -180, 180), -180, 180), y: num(c.y, -5, -11000, -.3), yaw: num(c.yaw, 0, -10, 10), hour: num(c.hour, 10, 0, 24), shark: c.shark, health: num(c.health, 1, 0, 1), hunger: num(c.hunger, .3, 0, 1), stamina: num(c.stamina, 1, 0, 1) }; };
const trim = () => { let a = 0, m = 0; return c => c.auto ? ++a <= AUTO : ++m <= KEEP; };
const flags = (o, ok) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => ok(k) && v).map(([k, v]) => [k, num(v, 1)]));
const fold = o => { for (const k in SAME) if (o[k]) { o[SAME[k]] ??= o[k]; delete o[k]; } return o; };
function clean(p) {
  p = obj(p); const s = obj(p.stats);
  return { name: str(p.name, 'Shark', 18), made: num(p.made, Date.now()), last: num(p.last, 0), played: num(p.played), xp: num(p.xp, 0, 0, 1e7), done: num(p.done), shark: SPECIES[p.shark]?.play ? p.shark : null, region: REGION[p.region] ? p.region : null, seen: fold(flags(p.seen, k => SPECIES[k])), got: flags(p.got, k => MILESTONES.some(m => m.id === k)),
    size: Object.fromEntries(Object.entries(obj(p.size)).filter(([k]) => SPECIES[k]?.play).map(([k, v]) => [k, num(v, 1, 1, 1.35)])),
    stats: { dist: num(s.dist), deep: num(s.deep, 0, 0, 11000), fast: num(s.fast, 0, 0, 60), air: num(s.air, 0, 0, 30), kills: num(s.kills), food: num(s.food), deaths: num(s.deaths), regions: flags(s.regions, k => REGION[k]), lived: flags(s.lived, k => SPECIES[k]?.play), missions: flags(s.missions, k => /^[a-z]{2,12}$/.test(k)) },
    points: (Array.isArray(p.points) ? p.points : []).map(point).filter(Boolean).sort((a, b) => b.at - a.at).filter(trim()) };
}

export class Save {
  constructor() { this.on = []; this.ok = true; let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { this.ok = this.#probe(); try { const t = localStorage.getItem(KEY); if (t) localStorage.setItem(KEY + '.damaged', t); /* never overwrite what might still be rescued */ } catch { /* storage blocked */ } } d = obj(d); this.cur = num(d.cur, 0, 0, SLOTS - 1) | 0; this.slots = Array.from({ length: SLOTS }, (_, i) => d.slots?.[i] ? clean(d.slots[i]) : null); if (!this.slots.some(Boolean)) this.#adopt(); if (!this.slots[this.cur]) this.cur = Math.max(0, this.slots.findIndex(Boolean)); }
  #probe() { try { localStorage.setItem('pelagia.t', '1'); localStorage.removeItem('pelagia.t'); return true; } catch { return false; } }
  // progress made before profiles existed becomes the first profile
  #adopt() { let o = null; try { o = JSON.parse(localStorage.getItem(OLD)); } catch { /* nothing to carry over */ } if (!o) return; const seen = obj(o.seen); this.slots[0] = clean({ name: 'Shark', size: o.size, seen, done: o.done, xp: num(o.rep) + Object.keys(seen).length * XP.species, last: Date.now() }); this.cur = 0; this.adopted = true; this.store(); }
  get p() { return this.slots[this.cur] ??= clean({}); }
  get fresh() { return !this.slots.some(Boolean); }
  store() { this.p.last = Date.now(); this.dirty = false; try { localStorage.setItem(KEY, JSON.stringify({ v: 2, cur: this.cur, slots: this.slots })); this.ok = true; } catch { this.ok = false; } return this.ok; }
  create(i, name) { this.slots[i] = clean({ name }); this.cur = i; this.store(); return this.p; }
  pick(i) { if (!this.slots[i]) return false; this.cur = i; this.store(); return true; }
  remove(i) { this.slots[i] = null; if (this.cur === i) this.cur = Math.max(0, this.slots.findIndex(Boolean)); try { localStorage.setItem(KEY, JSON.stringify({ v: 2, cur: this.cur, slots: this.slots })); localStorage.removeItem(OLD); } catch { this.ok = false; } }
  // One automatic checkpoint per dive keeps moving; the ones earned or asked for stay in the list.
  point(c) { const q = point({ ...c, id: Date.now(), at: Date.now() }); if (!q) return null; const L = this.p.points; if (q.auto) { const i = L.findIndex(o => o.auto && o.dive === q.dive); if (i >= 0) L.splice(i, 1); } L.unshift(q); this.p.points = L.filter(trim()); this.store(); return q; }
  drop(id) { this.p.points = this.p.points.filter(c => c.id !== id); this.store(); }
  /** Adds experience; returns the new level when it changed. */
  gain(xp) { const p = this.p, a = levelOf(p.xp).n; p.xp += Math.round(xp); const b = levelOf(p.xp); this.dirty = true; return b.n > a ? b : null; }
  /** Milestones reached since the last look. */
  check() { const p = this.p, out = []; for (const m of MILESTONES) if (!p.got[m.id] && m.v(p) >= m.need) { p.got[m.id] = Date.now(); out.push(m); } return out; }
  file() { return JSON.stringify({ game: 'pelagia', v: 2, profile: this.p }, null, 1); }
  load(text, i) { let d; try { d = JSON.parse(text); } catch { throw new Error('This file is not a Pelagia save.'); } if (d?.game !== 'pelagia' || !d.profile) throw new Error('This file is not a Pelagia save.'); this.slots[i] = clean(d.profile); this.cur = i; this.store(); return this.p; }
}
export { SLOTS };
