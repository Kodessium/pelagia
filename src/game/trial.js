// One run of the daily challenge: a clock, a score and rules of its own. The rest of the game stands back: no missions, no growth, no hunters.
import { TYPES, RINGS, seed } from '../data/daily.js';
import { SPECIES } from '../data/species.js';
import { rng, clamp, lerp } from '../core/noise.js';
import { K } from '../world/fx.js';
const { sin: S, cos: C, hypot, max, min, floor, PI } = Math, DEPTH = { race: .4, feast: .4, census: .4, leaps: .25, wash: .15, echo: .2, deep: 0, photo: .4, sneak: 0 };
export class Trial {
  constructor(game) {
    this.g = game; this.c = null; this.on = false; const is = t => this.on && !this.lead && this.c.type === t;
    game.on('washed', () => is('wash') && this.#hit(1)).on('fed', f => is('feast') && this.#hit(f * 10)).on('look', k => { if (is('census') && !this.met.has(k)) { this.met.add(k); this.#hit(1, SPECIES[k].n); } }).on('ping', e => { if (!is('echo')) return; let n = 0; for (const f of e.found) if (!this.met.has(f.o)) { this.met.add(f.o); n++; } this.#hit(n, n ? `${n} new` : 'Nothing new here. Swim on.'); }).on('photo', p => { if (!is('photo') || !p.key || !p.stars) return; const was = this.pics.get(p.key) ?? 0; if (p.stars > was) { this.pics.set(p.key, p.stars); this.#hit(p.stars - was); } else this.g.ui?.toast('You have a picture as good as this one.'); }).on('noticed', () => { if (!is('sneak')) return; this.n = max(0, this.n - 200); this.g.ui?.toast('It saw you. 20 m lost.'); }).on('rebase', ([x, z]) => { for (const p of this.rings ?? []) { p.x += x; p.z += z; } });
  }
  /** Where and how a run starts, as arguments for a dive. */
  static dive(c, region) { return { region, shark: c.shark, hour: c.hour, depth: DEPTH[c.type], trial: c }; }
  #hit(n, word) { this.n = min(this.n + n, TYPES[this.c.type].cap(this.c.kind)); if (word) this.g.ui?.toast(word); if (n) this.g.audio?.chime('tap'); }
  /** Everything is loaded: the clock starts after a moment to look around. */
  begin() { const c = this.c, g = this.g; this.on = true; this.lead = 5; /* the first of them behind the lifting veil */ this.left = c.sec; this.n = 0; this.met = new Set(); this.pics = new Map(); this.dived = 0; this.rings = null; this.next = 0; this.beep = 5; g.weather.set('fair', 1e9); g.weather.v = { cover: .3, storm: 0, wind: 7, hs: 1, rain: 0 }; g.weather.windA = c.day % 63 / 10; g.shark.pos.copy(this.from); g.shark.vel.set(0, 0, 0); /* it drifted while the water loaded; everyone starts from the same place */ if (c.type === 'sneak') g.reef.watch(true); if (c.type === 'race') { this.rings = this.lay(); this.R = this.rings[0]?.R ?? 5; g.shark.yaw = (this.rings[0]?.h ?? 0) - PI; /* a yaw of 0 looks towards -z */ g.shark.pitch = 0; } }
  get score() { const c = this.c, T = TYPES[c.type]; return clamp(floor(c.type === 'race' ? this.next * 1e4 + (this.next === RINGS ? floor(this.left * 10) : 0) : this.n), 0, T.cap(c.kind)); }
  tell(v = this.score) { return TYPES[this.c.type].tell(v); }
  /** Rings hang in open water, one after the other, and the way from each to the next is free. The same day gives the same course: whole courses are drawn until one fits this sea bed, the last ones with smaller rings. */
  lay(day = this.c.day) {
    const s = this.g.shark, T = this.g.terrain, tank = !!s.play.tank, [step, drop, floor0] = tank ? [36, 15, -36] : s.kind === 'octo' ? [24, 9, -70] : [80, 34, -70], r = rng(seed(day, this.c.kind, 'rings')), clear = s.L * .3 + 1.4; let best = []; for (let t = 0; t < 90 && best.length < RINGS; t++) {
      const R = (tank ? 2.6 : s.kind === 'octo' ? 1.9 + s.L * .3 : 3.2 + s.L * .45) * (t < 50 ? 1 : .72), out = []; let { x, y, z } = this.from ?? s.pos, a = r() * 2 * PI; if (s.kind === 'octo') y += clear; /* it starts on the ground and jets up */ for (let i = 0; i < RINGS; i++) { let b = null; for (let k = 0; k < 14 && !b; k++) {
        const h = a + (i ? (r() - .5) * (1.5 + k * .14) : 0), X = x + S(h) * step, Z = z + C(h) * step, low = max(T.height(X, Z) + R + 1.2, floor0), top = -R - 1, Y = clamp(y + (r() - .5) * drop, low, top); if (low > top) continue; let free = true; for (let q = .1; q < 1 && free; q += .1) free = lerp(y, Y, q) - T.height(lerp(x, X, q), lerp(z, Z, q)) > (i || s.kind !== 'octo' ? clear : clear * min(1, q)); if (free) b = { x: X, y: Y, z: Z, h, R };
      } if (!b) break; out.push(b); ({ x, y, z, h: a } = b); } if (out.length > best.length) best = out; }
    return best;
  }
  tick(dt) {
    if (!this.on) return; const g = this.g, c = this.c, s = g.shark; if (this.lead) { const a = Math.ceil(this.lead); this.lead = max(0, this.lead - dt); if (this.lead && Math.ceil(this.lead) < a && this.lead < 3) g.audio?.chime('tap'); if (!this.lead) { g.ui?.toast('Go'); g.audio?.chime('mission'); } if (this.rings) this.#blow(dt); return; }
    this.left -= dt; if (this.left < this.beep) { this.beep--; g.audio?.chime('tap'); }
    if (c.type === 'sneak' && s.on && s.speed > .1) this.n = min(this.n + min(s.speed, 2.6) * dt * 10, TYPES.sneak.cap()); if (c.type === 'leaps' && s.air) this.n = min(this.n + dt * 100, TYPES.leaps.cap()); if (c.type === 'deep') { const v = g.surv; if (v.under > 0) this.dived = max(this.dived, v.low ?? 0); else if (this.dived) { if (this.dived > this.n) { this.n = min(this.dived, TYPES.deep.cap()); if (this.dived > 20) g.ui?.toast(`${floor(this.n)} m counted`); } this.dived = 0; } }
    if (this.rings) { const p = this.rings[this.next]; if (!p) return this.end('done'); if (hypot(p.x - s.head.x, p.y - s.head.y, p.z - s.head.z) < this.R || hypot(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z) < this.R) { g.fx.burst(K.bubble, p.x, p.y, p.z, s.play.tank || s.kind === 'octo' ? 40 : 70, { spread: this.R * .5, jit: 1.2, size: s.play.tank || s.kind === 'octo' ? .014 : .05, life: 1.6 }); g.audio?.chime('save'); if (++this.next >= this.rings.length) return this.end('done'); g.ui?.toast(`${this.next} of ${RINGS}`); } this.#blow(dt); }
    if (this.left <= 0) { this.left = 0; this.end('time'); }
  }
  /** Rings of bubbles, the next one thick and the one after it thin. */
  #blow(dt) { for (const [i, rate] of [[this.next, 420], [this.next + 1, 130]]) { const p = this.rings[i], s = this.g.shark; if (!p) continue; /* a diver's eyes pass close by, so the bubbles shrink as they come near */ const k = s.play.tank || s.kind === 'octo' ? Math.min(1, Math.max(.2, hypot(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z) / 34)) : 1; for (let n = dt * rate + Math.random(); n >= 1; n--) { const a = Math.random() * 2 * PI, u = C(a) * this.R; this.g.fx.burst(K.bubble, p.x + C(p.h) * u, p.y + S(a) * this.R, p.z - S(p.h) * u, 1, { spread: .1 * k, jit: .06, vy: .05, size: (i === this.next ? .26 : .15) * k, sj: .9, life: 1.5 }); } } }
  mark() { if (!this.c) return null; if (this.rings) return this.rings[this.next] ?? null; if (this.c.type === 'wash') { const e = this.g.haul.nearest(320); return e ? { x: e.f.x, y: e.f.y + .8, z: e.f.z } : null; } return null; }
  get note() { const c = this.c, v = this.g.surv; if (c.type === 'sneak') return this.g.reef.warn ?? ''; if (c.type === 'deep' && this.dived > 5) return `${floor(this.dived)} m so far. Breathe to count it.`; if (c.type === 'wash' && !this.g.haul.nearest(320)) return 'No seal on the ice nearby. Look further along the pack.'; if (this.g.shark.play.air && v.breath < .25) return 'You need air.'; return ''; }
  /** why: done, time, dead or quit. */
  end(why) {
    if (!this.on) return; this.on = false; const c = this.c, score = this.score, g = this.g, p = g.save.p, D = p.daily, again = D.day === c.day, was = again ? D.best : 0, best = max(was, score); let xp = 0;
    if (score > 0) { if (D.last !== c.day) { D.run = D.last === c.day - 1 ? D.run + 1 : 1; D.last = c.day; D.n++; xp = 150; } D.day = c.day; D.best = best; D.tries = (again ? D.tries : 0) + 1; if (xp) g.gain(xp, 'Daily challenge'); for (const m of g.save.check()) { g.emit('milestone', m); g.gain(m.xp, m.t); } g.save.store(); }
    const out = this.out = { c, why, score, was, best, xp, run: D.run, sent: null }; if (score > 0 && this.ticket) out.sent = this.ticket.then(t => t && g.board?.finish({ ...t, score })); g.audio?.chime(score > was ? 'done' : 'back'); g.emit('trialEnd', out);
  }
  /** Back to ordinary life, in the same water. */
  leave() { if (!this.c) return; const g = this.g, s = g.shark; this.on = false; g.reef.watch(false); this.c = this.rings = this.out = this.ticket = null; if (s) { s.L = SPECIES[s.key].L * g.missions.size(s.key); g.tune(false); }; if (s?.play.tank) g.scuba.fresh(); g.weather.lock = 0; g.weather.t = 60; g.grace = 45; g.missions.start(g.region); }
}
