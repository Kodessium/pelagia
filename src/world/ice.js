// Pack ice and bergs for polar regions. Floes drift on the swell, shade the water and glow blue from below.
import * as THREE from 'three/webgpu';
import { Fn, attribute, texture, float, vec3, vec4, mix, smoothstep, normalize, cross, dot, select, positionGeometry, normalLocal, positionWorld, cameraPosition, varyingProperty, clamp, max, exp, sin, cos } from 'three/tsl';
import { U, tex, lit } from './optics.js';
import { Shape } from './solid.js';
import { rng, noise3, clamp as cl, lerp, smooth } from '../core/noise.js';
const { sin: S, cos: C, PI, abs: A, pow, sqrt, hypot, max: mx } = Math;
// Unit shapes: a cracked slab (floe) and an eroded block (berg) about 90% submerged.
function slab(seed, berg) {
  const r = rng(seed), n = berg ? 46 : 26, m = berg ? 30 : 10, p = [], ix = [], prof = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; prof.push(1 + noise3(C(a) * 1.7, S(a) * 1.7, seed) * .5 + noise3(C(a) * 5, S(a) * 5, seed + 3) * .16); } void r;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, v = j / m, R = prof[i % n]; let x, y, z; if (berg) { const u = v * 2 - 1, yy = u > .5 ? .13 * pow((u - .5) / .5, .55) * (1 + noise3(C(a) * 2, 7, S(a) * 2 + seed) * .8) : lerp(-1, 0, pow((u + 1) / 1.5, .8)), w = (u > .5 ? pow(1 - (u - .5) / .5, .42) * .8 : pow(S((u + 1) / 1.5 * PI * .62), .5) * .95) * R; x = C(a) * w; z = S(a) * w; y = yy; const d = noise3(x * 3, y * 4, z * 3 + seed) * .14 + noise3(x * 8, y * 9, z * 8) * .05; x += C(a) * d; z += S(a) * d; y += d * .12; } else { const k = v < .3 ? v / .3 : v > .72 ? (1 - v) / .28 : 1, w = R * (v < .3 || v > .72 ? pow(k, .35) * .97 : 1 - S((v - .3) / .42 * PI) * -.03); x = C(a) * w; z = S(a) * w; y = v < .3 ? -.88 + (1 - k) * .1 + noise3(x * 3, 1, z * 3 + seed) * .16 * k : v > .72 ? .12 + noise3(x * 2.5, 5, z * 2.5 + seed) * .06 + pow(A(noise3(x * 2, 9, z * 2)), 3) * 1.2 : lerp(-.86, .1, (v - .3) / .42); } p.push(x, y, z); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export class Ice {
  constructor(scene) { this.scene = scene; this.sets = []; this.bergs = []; }
  #make(seed, berg, cap) {
    const s = slab(seed, berg), g = new THREE.InstancedBufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); const at = ['jP', 'jU', 'jS'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const m = new THREE.MeshBasicNodeMaterial(); m.name = 'ice'; m.side = THREE.DoubleSide; const jP = attribute('jP', 'vec4'), jU = attribute('jU', 'vec4'), jS = attribute('jS', 'vec4'), vN = varyingProperty('vec3', 'jn'), vL = varyingProperty('vec4', 'jl'), nrm = attribute('normal', 'vec3');
    m.positionNode = Fn(() => { const u = normalize(jU.xyz), f = vec3(sin(jP.w), 0, cos(jP.w)), r = normalize(cross(u, f)), q = cross(r, u), p = positionGeometry.mul(jS.xyz), n = normalize(nrm.div(jS.xyz)); vN.assign(normalize(r.mul(n.x).add(u.mul(n.y)).add(q.mul(n.z)))); vL.assign(vec4(p, jS.w)); normalLocal.assign(vN); return jP.xyz.add(r.mul(p.x)).add(u.mul(p.y)).add(q.mul(p.z)); })();
    m.colorNode = Fn(() => { const N = normalize(vN).toVar(), V = normalize(cameraPosition.sub(positionWorld)); N.assign(select(dot(N, V).lessThan(0), N.negate(), N)); const P = vL.xyz, a = texture(tex.noise, P.xz.mul(.07).add(vL.w)), b = texture(tex.noise, P.xz.mul(.6).add(P.yy.mul(.3))), under = smoothstep(.05, -.25, P.y), snow = vec3(.60, .63, .67), blue = vec3(.42, .66, .78), alg = vec3(.34, .3, .12); const n2 = normalize(N.add(b.xyz.sub(.5).mul(.35))); const al = mix(mix(snow, blue, clamp(under.add(a.g.sub(.5)), 0, 1)), alg, smoothstep(.55, .85, a.r).mul(under).mul(berg ? .1 : .5)).mul(b.r.mul(.25).add(.8)); const thru = U.sun.mul(.2).add(U.sky.mul(.5)).mul(vec3(.16, .5, .66)).mul(exp(max(P.y.negate(), 0).mul(berg ? -.12 : -.35))).mul(under).mul(berg ? .25 : .42); return vec4(lit({ albedo: al, N: n2, rough: mix(float(.85), float(.35), under), spec: float(.035), wrap: float(.35), trans: float(.25), emissive: thru }), 1); })();
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = true; this.scene.add(mesh); return { g, m, mesh, at, n: 0, cap, berg, shape: new Shape(s, { q: .9, na: 24, ny: berg ? 16 : 8 }) };
  }
  clear() { for (const s of this.sets) { this.scene.remove(s.mesh); s.g.dispose(); s.m.dispose(); } this.sets = []; this.fl = []; this.bergs = []; }
  set(region, game) {
    this.clear(); this.game = game; this.k = region.ice ?? 0; if (!this.k) return; const q = game.st.T.fish, r = rng(77), N = Math.round(620 * this.k * Math.min(1, q)), R = this.R = 210; for (let i = 0; i < 4; i++) this.sets.push(this.#make(100 + i * 31, false, N)); for (let i = 0; i < 2; i++) this.sets.push(this.#make(500 + i * 17, true, 5)); const P = game.W.player;
    for (let i = 0; i < N * 1.6; i++) { const x = P.x + (r() * 2 - 1) * R, z = P.z + (r() * 2 - 1) * R, d = hypot(x - P.x, z - P.z), lead = noise3(x / 62, 3, z / 62) * .5 + .5; if (lead > this.k * 1.05 || d < 9) continue; const s = lerp(1.1, 6.5, pow(r(), 2.4)); if (this.fl.some(f => hypot(f.x - x, f.z - z) < (f.s + s) * .82)) continue; this.fl.push({ x, z, s, h: lerp(.5, 1.7, r()) * (s > 3 ? 1.25 : .8), y: 0, yaw: r() * 6.3, w: (r() - .5) * .02, set: r() * 4 | 0, ph: r(), ux: 0, uz: 0 }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + r(), d = lerp(80, 300, r()), x = P.x + C(a) * d, z = P.z + S(a) * d, deep = -game.terrain.height(x, z); if (deep < 25) continue; const h = Math.min(deep * .75, lerp(24, 70, r())), s = h * lerp(.55, .95, r()); this.bergs.push({ x, z, s, h, y: 0, yaw: r() * 6.3, w: (r() - .5) * .003, set: 4 + (r() * 2 | 0), ph: r(), ux: 0, uz: 0 }); this.fl = this.fl.filter(f => hypot(f.x - x, f.z - z) > s * 1.15 + f.s); }
  }
  /** Floes and bergs near a point, for contact. */
  solids(p, r, L) {
    for (const [l, b] of [[this.fl ?? [], false], [this.bergs, true]]) for (const f of l) { const e = f.s * 1.7 + r; if (A(f.x - p.x) > e || A(f.z - p.z) > e || p.y - r > f.h * .5 || p.y + r < -f.h * 1.2) continue;
      const o = f.solid ??= { by: 'ice', f, big: b, x: 0, y: 0, z: 0, reach: 0, test: (x, y, z, N) => { const [rx, ry, rz, ux, uy, uz, qx, qy, qz] = o.m; x -= f.x; y -= f.y; z -= f.z; const d = o.sh.test(x * rx + y * ry + z * rz, x * ux + y * uy + z * uz, x * qx + y * qy + z * qz, f.s, f.h, o.w, N), i = N.x, j = N.y, k = N.z; N.x = rx * i + ux * j + qx * k; N.y = ry * i + uy * j + qy * k; N.z = rz * i + uz * j + qz * k; return d; } };
      o.x = f.x; o.y = f.y; o.z = f.z; o.sh = this.sets[f.set].shape; o.w = f.s * (.8 + f.ph * .3); o.reach = hypot(o.sh.rad * mx(f.s, o.w), f.h * 1.1); const l0 = hypot(f.ux, 1, f.uz), ux = f.ux / l0, uy = 1 / l0, uz = f.uz / l0, fx = S(f.yaw), fz = C(f.yaw); let rx = uy * fz, ry = uz * fx - ux * fz, rz = -uy * fx; const n = hypot(rx, ry, rz); rx /= n; ry /= n; rz /= n; o.m = [rx, ry, rz, ux, uy, uz, ry * uz - rz * uy, rz * ux - rx * uz, rx * uy - ry * ux]; L.push(o); }
  }
  /** The shark ran into ice: thin floes give way, the rest does not. */
  knock(e, speed) { const f = e.f, P = this.game.shark; if (!e.big && f.s < 3 && speed > 3) { const dx = f.x - P.pos.x, dz = f.z - P.pos.z, d = hypot(dx, dz) || 1; this.tip(f, dx / d * .8, dz / d * .8); f.x += dx / d * .6; f.z += dz / d * .6; } }
  /** A push that tips a floe toward (x,z). */
  tip(f, x, z) { const r = f.rock ??= { x: 0, z: 0, vx: 0, vz: 0, t: 0 }; r.t = 0; r.vx += x; r.vz += z; }
  // Is there a roof of ice over this point?
  over(x, z, r = 0) { for (const f of this.fl ?? []) if (hypot(f.x - x, f.z - z) < f.s * .92 + r) return f; return null; }
  near(x, z, r) { let b = null, m = r; for (const f of this.bergs) { const d = hypot(f.x - x, f.z - z) - f.s * .7; if (d < m) { m = d; b = f; } } return b; }
  update(dt, W) {
    if (!this.k) return; for (const s of this.sets) s.n = 0; const P = W.player, oc = this.game.ocean, R = this.R, wx = W.cur.x * .5 + W.wx * .006, wz = W.cur.z * .5 + W.wz * .006;
    for (const L of [this.fl, this.bergs]) for (const f of L) {
      const b = L === this.bergs; f.x += wx * dt * (b ? .4 : 1); f.z += wz * dt * (b ? .4 : 1); f.yaw += f.w * dt; const RR = b ? 340 : R; let dx = f.x - P.x, dz = f.z - P.z; if (dx > RR) f.x -= 2 * RR; else if (dx < -RR) f.x += 2 * RR; if (dz > RR) f.z -= 2 * RR; else if (dz < -RR) f.z += 2 * RR; dx = f.x - P.x; dz = f.z - P.z; const d = hypot(dx, dz), S1 = this.sets[f.set]; if (S1.n >= S1.cap) continue;
      if (!b && d < 90) { const e = f.s * .6, h0 = oc.height(f.x, f.z, 1), hx = oc.height(f.x + e, f.z, 1), hz = oc.height(f.x, f.z + e, 1), k = 1 - Math.exp(-dt * 2.4); f.y += (h0 * .85 - f.y) * k; f.sx = (f.sx ?? 0) + (-(hx - h0) / e * .7 - (f.sx ?? 0)) * k; f.sz = (f.sz ?? 0) + (-(hz - h0) / e * .7 - (f.sz ?? 0)) * k; f.ux = f.sx; f.uz = f.sz; if (f.rock) { const r = f.rock, w = 26 / (2 + f.s); /* it swings back and settles */ r.t += dt; r.vx += (-r.x * w - r.vx * .95) * dt; r.vz += (-r.z * w - r.vz * .95) * dt; r.x += r.vx * dt; r.z += r.vz * dt; f.ux += r.x; f.uz += r.z; if (r.t > 9) f.rock = null; } }
      const i = S1.n++ * 4, [a, u, s] = S1.at.map(q => q.array); a[i] = f.x; a[i + 1] = f.y; a[i + 2] = f.z; a[i + 3] = f.yaw; u[i] = f.ux; u[i + 1] = 1; u[i + 2] = f.uz; u[i + 3] = 0; s[i] = f.s; s[i + 1] = f.h; s[i + 2] = f.s * (.8 + f.ph * .3); s[i + 3] = f.ph * 7;
    }
    for (const s of this.sets) { s.g.instanceCount = s.n; s.mesh.visible = s.n > 0; for (const a of s.at) { a.clearUpdateRanges(); a.addUpdateRange(0, s.n * 4); a.needsUpdate = true; } }
  }
  rebase(dx, dz) { for (const L of [this.fl ?? [], this.bergs]) for (const f of L) { f.x += dx; f.z += dz; } }
}
