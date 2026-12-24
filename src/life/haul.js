// Seals resting on the pack ice. An orca that charges a floe pushes a wave ahead of it; the floe tips, water runs over it, and whoever lies there slides off.
import { SPECIES } from '../data/species.js';
import { K } from '../world/fx.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { sin, cos, hypot, max, min, random: rnd, PI } = Math, rr = (a, b) => a + (b - a) * rnd();
const FIT = [2.1, 4.8], MANY = 14; // half-widths of floes a seal picks, in metres; how many lie around the player
export class Haul {
  constructor(game) { this.g = game; this.list = []; this.wait = 0; }
  /** The seals of a region that haul out on ice. */
  keys(region) { return region.ice ? region.fauna.map(f => f[0]).filter(k => SPECIES[k]?.b === 'seal' && SPECIES[k].L < 3.8 && k !== 'antFurSeal') : []; }
  set(region) { this.list = []; this.wait = 0; this.kinds = this.keys(region); if (this.kinds.length) for (let i = 0; i < MANY; i++) this.#settle(22); }
  get n() { return this.list.reduce((n, e) => n + (e.st === 'lie' ? 1 : 0), 0); }
  /** Where the nearest one lies. */
  nearest(r = 1e9) { const P = this.g.W.player; let b = null, m = r; for (const e of this.list) if (e.st === 'lie') { const d = hypot(e.f.x - P.x, e.f.z - P.z); if (d < m) { m = d; b = e; } } return b; }
  #settle(from) {
    const P = this.g.W.player, F = this.g.ice?.fl ?? []; for (let t = 0; t < 40; t++) { const f = F[rnd() * F.length | 0]; if (!f || f.s < FIT[0] || f.s > FIT[1] || this.list.some(e => e.f === f)) continue; const d = hypot(f.x - P.x, f.z - P.z); if (d < from || d > 195 || !this.#deep(f)) continue; const key = this.kinds[rnd() * this.kinds.length | 0], L = min(SPECIES[key].L * rr(.86, 1.06), f.s * 1.25); this.list.push({ f, key, L, x: rr(-.2, .2) * f.s, z: rr(-.2, .2) * f.s, yaw: rnd() * 6.28, st: 'lie', hold: 1, v: 0, up: 0, ph: rnd() * 9, tint: rnd(), wet: 0 }); return; }
  }
  /** Is there room to charge this floe from most sides? */
  #deep(f) { const T = this.g.terrain; if (T.ground(f.x, f.z) > -7 || this.g.ice.near(f.x, f.z, 32)) return false; let n = 0; for (let a = 0; a < 6; a++) if (T.ground(f.x + sin(a * 1.047) * 26, f.z + cos(a * 1.047) * 26) < -7) n++; return n > 3; }
  /** The top of the ice under a point of the floe, x and z measured from its middle. */
  #top(f, x, z) { return f.y + f.h * .15 - (f.ux * x + f.uz * z); }
  update(dt, W) {
    if (!this.kinds?.length || !dt) return; const g = this.g, s = g.shark, P = W.player, ice = g.ice, L = P.L, fl = hypot(P.fx, P.fz) || 1, dx = P.fx / fl, dz = P.fz / fl; if (this.list.length < MANY && (this.wait -= dt) < 0) { this.wait = 14; this.#settle(110); }
    /* the wave in front of a big animal in a hurry, just under the surface */
    const near = !s.air && P.y > -L * 1.15 && P.v > 5.5 && L > 3; for (const e of this.list) {
      const f = e.f, ox = f.x - P.x, oz = f.z - P.z, d = hypot(ox, oz); e.t = (e.t ?? 0) + dt; f.hit = max(0, (f.hit ?? 0) - dt);
      if (near && !f.hit && d < f.s + 3.5 + L * .5 && ox * dx + oz * dz > -f.s && Math.abs(ox * dz - oz * dx) < f.s + 2.2) {
        const M = g.fauna.mates, pals = M ? M.list.filter(a => hypot(a.x - P.x, a.z - P.z) < 22 && a.y > -L * 1.6).length : 0, k = smooth(5, 13, P.v) * clamp(L / 5.5, .4, 1.15) * (s.kind === 'orca' ? 1 : .5) * (1 + pals * .22) * (2.9 / f.s) ** .7; f.hit = 2.6; ice.tip(f, dx * k * 1.75, dz * k * 1.75); e.hold -= k * rr(.42, .62); e.by = W.t;
        const w = W.wave(f.x, f.z), bx = f.x - dx * f.s, bz = f.z - dz * f.s; W.splash(bx, w, bz, 5 + k * 8, L * .8); for (let i = -2; i < 3; i++) { const u = i * f.s * .4; g.fx.burst(K.sheet, bx + dz * u, w + .25, bz - dx * u, 7, { spread: .5, vx: dx * 4.2 * k, vy: 1.7 + k, vz: dz * 4.2 * k, jit: .8, size: .16, life: 1.3 }); g.fx.burst(K.foam, f.x + dz * u, w + .2, f.z - dx * u, 4, { spread: f.s * .5, vx: dx * 1.6, vz: dz * 1.6, size: 1, life: 5 }); } g.sound('ice', f.x, w, f.z, .7); g.sound('rush', bx, w, bz, 1, L); e.wet = 1; g.emit('wave', { e, k, off: e.hold <= 0 });
      }
      const tilt = hypot(f.ux, f.uz); e.wet = max(0, e.wet - dt * .3); e.up = damp(e.up, e.st === 'lie' && d < 45 ? smooth(45, 14, d) : 0, 2, dt); e.ph += dt * (e.st === 'lie' ? .7 : 6);
      if (e.st === 'lie') { if (e.hold <= 0 && tilt > .10) { e.st = 'slide'; e.sx = f.ux / tilt; e.sz = f.uz / tilt; e.v = .4; } else if (d > 215 || (d > 60 && (e.look = (e.look ?? 3) - dt) < 0 && !(e.look = 6, this.#deep(f)))) e.out = 1; else if (e.hold < 1) e.hold = min(1, e.hold + dt * .008); }
      else { /* down the slope and over the edge, clawing at the ice */ e.v = min(5.5, e.v + dt * (2.2 + tilt * 9)); e.x += e.sx * e.v * dt; e.z += e.sz * e.v * dt; e.yaw += Math.sin(Math.atan2(-e.sx, -e.sz) - e.yaw) * dt * 2.5; if (rnd() < dt * 20) g.fx.burst(K.spray, f.x + e.x, this.#top(f, e.x, e.z) + .1, f.z + e.z, 5, { spread: .3, vy: .8, jit: .6, size: .012, life: .7 }); if (hypot(e.x, e.z) > f.s * 1.02 + e.L * .25) this.#off(e, W); }
    }
    this.list = this.list.filter(e => !e.out);
  }
  #off(e, W) {
    e.out = 1; const g = this.g, x = e.f.x + e.x + e.sx * .5, z = e.f.z + e.z + e.sz * .5, w = W.wave(x, z); W.splash(x, w, z, 5, e.L); g.sound('plunge', x, w, z, .9); const m = g.fauna.drop(e.key, e.L, x, w - e.L * .35, z, e.sx, e.sz); if (!m) return; m.a.washed = 1; if (e.by > W.t - 14) g.emit('washed', { sp: SPECIES[e.key], ...m });
  }
  draw(cam, batches) {
    for (const e of this.list) { const f = e.f, b = batches.get(e.key); if (!b) continue; const x = f.x + e.x, z = f.z + e.z, X = x - cam.x, Z = z - cam.z, d = hypot(X, cam.y - f.y, Z); if (d > 200 || X * cam.fx + Z * cam.fz < -d * .3 - 6) continue; const fx = sin(e.yaw), fz = cos(e.yaw), up = e.st === 'lie' ? .03 + e.up * .13 : .05, fy = -(f.ux * fx + f.uz * fz) + up, m = hypot(fx, fy, fz), side = -(f.ux * fz - f.uz * fx); b.add(x, this.#top(f, e.x, e.z) + e.L * .105 + up * e.L * .22, z, e.L, fx / m, fy / m, fz / m, side * .9, e.ph, e.st === 'lie' ? .07 : .9, sin(e.ph * .3) * .15 * (1 - e.up), e.tint, 0, e.up > .8 ? .12 : 0, 0, d); } void PI;
  }
  rebase() { /* they are stored on their floes */ }
}
