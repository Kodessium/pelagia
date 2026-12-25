// Contact. The shark is a chain of balls measured from its own body; every ball leans on the seabed as drawn, on hard
// corals, hulls, ice and large animals. Pushes near the snout or the tail turn the body, pushes at the middle move it.
import * as THREE from 'three/webgpu';
import { chain } from '../world/solid.js';
import { clamp } from '../core/noise.js';
const { hypot, max, min, exp, sin, cos, asin, atan2 } = Math, N = { x: 0, y: 0, z: 0 }, F = new THREE.Vector3(), R = new THREE.Vector3(), Up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), TUBE = [.05, .16, .3, .45, .6, .76], chains = new Map();
const SOFT = /^(jelly|weed|drifter|crawl|bottomSwarm|octo|den|cleaner|flying|plunger|host|hover)$/, BUSY = /^(ram|snap)$/; // drifters and dwellers give way; an animal in the middle of an attack has to reach its mark
export class Touch {
  constructor(game) { this.g = game; this.mine = []; this.cams = []; this.hits = []; this.cool = 0; this.sea = new THREE.Vector3(); }
  /** Everything solid within r of a point, except the seabed. */
  #gather(p, r, L, animals) {
    const g = this.g; L.length = 0; g.flora.solids(p, r, L); g.vessels?.solids(p, r, L); g.props?.solids(p, r, L); g.reef?.dens.solids(p, r, L); if (animals && g.shark.over && L.length) { if (g.shark.air) { const v = g.shark.over, i = L.findIndex(e => e.v === v); if (i >= 0) L.splice(i, 1); } else g.shark.over = null; } /* a leap that clears a boat */ g.ice?.solids(p, r, L);
    if (animals) { const P = g.shark; for (const q of g.fauna.groups) { if (!q.list || q.sleep > 0 || q.sp.L < max(.4, P.L * .14) || q.sp.trans || SOFT.test(q.sp.b)) continue; for (const a of q.list) { if (a.fly || BUSY.test(a.st) || hypot(a.x - p.x, a.y - p.y, a.z - p.z) > a.L * .55 + r) continue; let c = chains.get(q.sp.key); if (!c) { const m = q.batch?.lods.at(-1).g; if (!m) continue; chains.set(q.sp.key, c = chain(m, TUBE)); } const w = a.L ** 3 / (a.L ** 3 + P.L ** 3); L.push({ by: 'animal', a, c, w, reach: a.L * .6, x: a.x, y: a.y, z: a.z }); } } }
    return L;
  }
  /** Distance from a point to one solid; N points out of it. */
  #test(e, x, y, z, wall) {
    if (e.by !== 'animal') return e.test(x, y, z, N, wall); const a = e.a, L = a.L; let b = 1e9; for (const q of e.c) { const cx = a.x + a.fx * q.z * L + a.fz * q.x * L, cy = a.y + a.fy * q.z * L + q.y * L, cz = a.z + a.fz * q.z * L - a.fx * q.x * L, d = hypot(x - cx, y - cy, z - cz), s = d - q.r * L; if (s < b) { b = s; const m = d || 1; N.x = (x - cx) / m; N.y = (y - cy) / m; N.z = (z - cz) / m; } } return b;
  }
  /** Water too thin to carry the body: no way further up the beach, and whatever lands on it slides back to the sea. */
  #shore(s, dt) {
    const T = this.g.terrain, W = this.g.W, L = s.L, p = s.pos, v = s.vel, f = s.f, need = s.trunk * L * 1.15, l = hypot(f.x, f.z) || 1, hx = p.x + f.x / l * L * .25, hz = p.z + f.z / l * L * .25, wv = W.wave(p.x, p.z), here = wv - T.surface(p.x, p.z), lack = need - min(here, wv - T.surface(hx, hz));
    if (lack <= 0) { this.sea.copy(p); return; } if (s.air && p.y - s.trunk * L * 1.4 > wv - here) return; /* still flying over it */
    let nx, nz; if (here > 0) { const e = 1.2; nx = T.surface(hx - e, hz) - T.surface(hx + e, hz); nz = T.surface(hx, hz - e) - T.surface(hx, hz + e); } else { nx = this.sea.x - p.x; nz = this.sea.z - p.z; } const m = hypot(nx, nz); if (m > 1e-3) { nx /= m; nz /= m; } else { nx = -f.x / l; nz = -f.z / l; }
    const k = min(1, lack / need), vn = v.x * nx + v.z * nz, up = vn < 0 ? -vn * (1 - exp(-dt * 20 * k)) : 0, a = vn < 3.5 ? k * 16 * dt : 0; v.x += nx * (up + a); v.z += nz * (up + a); if (v.y > 0 && here < need) v.y *= exp(-dt * 6); s.speed *= exp(-dt * 2.5 * k);
  }
  /** Moves the shark out of whatever it touches. free: no limit on how far, for placing it in the world. */
  solve(s, dt, free = false) {
    if (!free) this.#shore(s, dt); const T = this.g.terrain, L = s.L, p = s.pos, B = s.chain, near = this.#gather(p, L * .62 + .5, this.mine, true), hits = this.hits, k0 = free ? 1 : 1 - exp(-dt * 22), lim = free ? 1e9 : (s.vel.length() + 8) * dt; hits.length = 0; s.forward(F); const an = s.sp.an;
    for (let it = 0; it < (free ? 30 : 3); it++) {
      let any = false; R.crossVectors(Y, F).normalize(); Up.crossVectors(F, R); if (s.roll) { const c = cos(s.roll), q = sin(s.roll), x = R.x * c + Up.x * q, y = R.y * c + Up.y * q, z = R.z * c + Up.z * q; Up.set(Up.x * c - R.x * q, Up.y * c - R.y * q, Up.z * c - R.z * q); R.set(x, y, z); }
      for (const b of B) {
        const t = .5 - b.z, q = max(t - .2, 0), bx = b.x + s.bend * .8 * q * q + sin(s.phase - t * an.k) * t * t * .058 * s.amp * an.amp, r = max(b.r * L, b.m ?? 0), w = 1 + 12 * b.z * b.z; let x = p.x + (R.x * bx + Up.x * b.y + F.x * b.z) * L, y = p.y + (R.y * bx + Up.y * b.y + F.y * b.z) * L, z = p.z + (R.z * bx + Up.z * b.y + F.z * b.z) * L;
        for (let i = -1; i < near.length; i++) {
          const e = i < 0 ? null : near[i]; if (e && hypot(x - e.x, y - e.y, z - e.z) > e.reach + r) continue; const d = e ? r - this.#test(e, x, y, z, s.air && !(b.z > .16 && s.grip)) : T.press(x, y, z, r, N); if (d < .002) continue; any = true;
          let c = min(lim, max(d - r * .12, d * k0)) * b.k; if (e?.a) { const m = c * (1 - e.w); e.a.x -= N.x * m; e.a.y -= N.y * m; e.a.z -= N.z * m; c *= e.w; } p.x += N.x * c / w; p.y += N.y * c / w; p.z += N.z * c / w; x += N.x * c; y += N.y * c; z += N.z * c;
          const f = N.x * F.x + N.y * F.y + N.z * F.z, a = 12 * b.z * c / (w * L); F.x += (N.x - F.x * f) * a; F.y += (N.y - F.y * f) * a; F.z += (N.z - F.z * f) * a; F.normalize(); if (!it) hits.push({ x: N.x, y: N.y, z: N.z, px: x - N.x * r, py: y - N.y * r, pz: z - N.z * r, b, e, by: e?.by ?? 'rock' });
        }
      }
      if (!any) break;
    }
    this.cool -= dt; if (!hits.length) return; const c = hypot(F.x, F.z), yw = atan2(-F.x, -F.z); s.pitch = clamp(asin(clamp(F.y, -1, 1)), -1.45, 1.45); if (c > .15) s.yaw += atan2(sin(yw - s.yaw), cos(yw - s.yaw)); s.forward(s.f);
    // What is left of the speed: none of it into the surface, and a blunt hit with the snout stops the shark.
    const v = s.vel; let stop = 0, hard = 0, who = null; for (const h of hits) { if (h.b.k < 1) continue; const give = h.e?.a ? h.e.w : 1, vn = v.x * h.x + v.y * h.y + v.z * h.z; if (vn < 0) { if (-vn * give > hard) { hard = -vn * give; who = h; } v.x -= h.x * vn * give; v.y -= h.y * vn * give; v.z -= h.z * vn * give; } if (h.b.z > .1) stop = max(stop, -(s.f.x * h.x + s.f.y * h.y + s.f.z * h.z) * give); }
    if (free) return; const dk = s.air && p.y > s.wave + .1 && hits.find(h => h.e?.v)?.e.v; if (dk) { /* against a boat: it slides off, away from the hull */ const c = cos(dk.yaw), q = sin(dk.yaw), k = (p.x - dk.x) * c - (p.z - dk.z) * q < 0 ? -1 : 1, o = (v.x * c - v.z * q) * k; if (o < 5) { const a = 22 * dt * k; v.x += a * c; v.z -= a * q; } } s.speed *= 1 - min(1, max(0, stop) ** 2 * dt * 7); if (hard > 2.6 && this.cool <= 0 && who) { this.cool = .6; s.bump = { v: hard, by: who.by, e: who.e, x: who.px, y: who.py, z: who.pz }; }
  }
  /** Settles a shark that was just placed, before anyone sees it. */
  settle(s) { this.solve(s, 1 / 60, true); s.vel.set(0, 0, 0); this.sea.copy(s.pos); }
  /** Pushes a loose point (a diver, a crate) off the shark. Returns how deep it was. */
  off(o, r) { const s = this.g.shark, L = s.L, f = s.f; if (!s.chain || hypot(o.x - s.pos.x, o.y - s.pos.y, o.z - s.pos.z) > L * .6 + r) return 0; let m = 0; for (const b of s.chain) { if (b.k < 1) continue; const x = o.x - s.pos.x - f.x * b.z * L, y = o.y - s.pos.y - f.y * b.z * L, z = o.z - s.pos.z - f.z * b.z * L, d = hypot(x, y, z) || 1e-3, e = b.r * L + r - d; if (e > 0) { m = max(m, e); o.x += x / d * e; o.y += y / d * e; o.z += z / d * e; } } return m; }
  // ---- cameras
  /** Keeps a camera out of rock, coral, hulls and ice. */
  clear(p, r) { const T = this.g.terrain, L = this.#gather(p, r + .3, this.cams); for (let k = 0; k < 3; k++) { let any = false; for (let i = -1; i < L.length; i++) { const d = i < 0 ? T.press(p.x, p.y, p.z, r, N) : r - L[i].test(p.x, p.y, p.z, N); if (d > .001) { any = true; p.x += N.x * d; p.y += N.y * d; p.z += N.z * d; } } if (!any) return; } }
  /** The first solid thing straight below a point: how high it is, which way it faces, what it is made of. down: how far to look. */
  floor(x, y, z, down) {
    const T = this.g.terrain, h = T.surface(x, z), o = { y: h, n: { x: 0, y: 1, z: 0 }, m: [.5, .3], hit: y - h < down, e: null }; for (const e of this.#gather({ x, y: y - down / 2, z }, down / 2 + .3, this.under ??= [])) { if (hypot(x - e.x, z - e.z) > e.reach + .1) continue; let q = y, d = 1; for (let i = 0; i < 14 && y - q < down && q > o.y; i++) { d = e.test(x, q, z, N); if (d < .012) break; q -= max(d * .85, .012); } if (d < .02 && q > o.y) { o.y = q; o.n = { x: N.x, y: N.y, z: N.z }; o.m = [1, .75]; o.hit = true; o.e = e; } }
    if (!o.e) { const e = .35, nx = T.surface(x - e, z) - T.surface(x + e, z), nz = T.surface(x, z - e) - T.surface(x, z + e), l = hypot(nx, 2 * e, nz); o.n = { x: nx / l, y: 2 * e / l, z: nz / l }; o.m = T.stuff(x, z); } return o;
  }
  /** How much of the way from a to b is open water, 0 to 1. */
  reach(a, b, r) { const T = this.g.terrain, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = hypot(dx, dy, dz), n = Math.ceil(l / .45), L = this.#gather({ x: a.x + dx / 2, y: a.y + dy / 2, z: a.z + dz / 2 }, l / 2 + r, this.cams); for (let i = 1; i <= n; i++) { const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t; if (T.press(x, y, z, r, N) > .02) return (i - 1) / n; for (const e of L) if (hypot(x - e.x, y - e.y, z - e.z) < e.reach + r && e.test(x, y, z, N) < r) return (i - 1) / n; } return 1; }
}
