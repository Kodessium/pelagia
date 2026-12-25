// Dens: a few stones leaning on each other with a dark hole between them. They stand on real ground near an octopus and are solid.
import * as THREE from 'three/webgpu';
import { Fn, attribute, texture, float, vec3, uniform, varying, normalize, mix, smoothstep, positionWorld, vec4 } from 'three/tsl';
import { U, tex, lit } from './optics.js';
import { seabedTone } from './terrain.js';
import { noise3 } from '../core/noise.js';
const { hypot, sin, cos, PI, max, min, random: rnd } = Math, rr = (a, b) => a + (b - a) * rnd();
// stones of one den, for an opening of about half a metre: x, y, z, size, and how flat
const STONES = [[-.62, .20, .05, .46, .92], [.64, .17, .0, .44, .95], [.02, .60, -.12, .72, .42], [-.05, .22, -.66, .55, .9], [-1.02, .02, .42, .26, .8], [.98, .0, .46, .22, .85], [.34, .92, -.3, .30, .7], [-.95, .1, -.45, .34, .9]];
function rocks() {
  const P = [], N = [], A = [], I = []; for (const [k, [x, y, z, r, f]] of STONES.entries()) { const nu = 22, nv = 14, b = P.length / 3, at = (i, j) => { const a = i / nu * 2 * PI, e = j / nv * PI, d = [sin(e) * cos(a), cos(e), sin(e) * sin(a)], n = 1 + .22 * noise3(d[0] * 1.3 + k * 7, d[1] * 1.3, d[2] * 1.3) + .09 * noise3(d[0] * 3.4 + k * 3, d[1] * 3.4, d[2] * 3.4) + .03 * noise3(d[0] * 9, d[1] * 9 + k, d[2] * 9); return [x + d[0] * r * n, y + d[1] * r * f * n, z + d[2] * r * n]; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i, j), e = .02, q = at(i + e, j), s = at(i, min(nv, j + e) - (j === nv ? e : 0)), u = q.map((v, c) => v - p[c]), w = s.map((v, c) => v - p[c]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const o = [p[0] - x, p[1] - y, p[2] - z], l = hypot(...n); if (l < 1e-9) n = o; const m = (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? -1 : 1) / (hypot(...n) || 1); P.push(...p); N.push(n[0] * m, n[1] * m, n[2] * m); const deep = hypot(p[0], (p[1] - .2) * 1.2, p[2] - .05); A.push(min(1, max(.04, (deep - .28) * 1.7)) * min(1, .55 + p[1])); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; I.push(a, a + 1, c, a + 1, c + 1, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aAO', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return g;
}
function stone(bio) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'den'; m.side = THREE.DoubleSide;
  m.colorNode = Fn(() => { const P = positionWorld.add(vec3(U.origin.x, 0, U.origin.y)), N0 = normalize(varying(attribute('normal', 'vec3'))), t = seabedTone(P, N0, float(1), bio.mul(smoothstep(-.1, .6, N0.y))), q = texture(tex.noise, P.xz.add(P.y).mul(.9)); const N = normalize(N0.add(vec3(q.r.sub(.5), q.g.sub(.5), q.b.sub(.5)).mul(.5))), ao = attribute('aAO', 'float'); return vec4x(lit({ albedo: mix(t.rgb.mul(.55), t.rgb, smoothstep(.0, .5, ao)), N, rough: float(.82), spec: float(.035), ao: ao.mul(t.a.mul(.4).add(.72)), wrap: float(.08) })); })(); return m;
}

const vec4x = c => vec4(c, 1);
export class Dens {
  constructor(game) { this.g = game; this.list = []; this.bio = uniform(.6); }
  clear() { for (const d of this.list) d.m.removeFromParent(); this.list.length = 0; this.t = 0; }
  rebase(dx, dz) { for (const d of this.list) { d.x += dx; d.z += dz; d.hole.x += dx; d.hole.z += dz; d.m.position.x += dx; d.m.position.z += dz; for (const q of d.S) { q.x += dx; q.z += dz; } } }
  closest(p, r) { let b = null, m = r; for (const d of this.list) { const l = hypot(d.hole.x - p.x, d.hole.y - p.y, d.hole.z - p.z); if (l < m) { m = l; b = d; } } return b; }
  /** Builds one on level ground at this distance from the player. */
  add(r0 = 14, r1 = 46) {
    const g = this.g, s = g.shark, T = g.terrain, sz = .55 + s.L * .62; let best = null; for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = rr(r0, r1), x = s.pos.x + cos(a) * r, z = s.pos.z + sin(a) * r, y = T.surface(x, z); if (y > -2.5 - sz || y < -160 || this.list.some(d => hypot(d.x - x, d.z - z) < 16)) continue; const e = sz * .9, k = max(...[[e, 0], [-e, 0], [0, e], [0, -e]].map(([u, v]) => Math.abs(T.surface(x + u, z + v) - y))) / sz; if (!best || k < best.k) best = { x, y, z, k }; if (k < .12) break; }
    if (!best || best.k > .55) return null; this.geo ??= rocks(); this.mat ??= stone(this.bio); const m = new THREE.Mesh(this.geo, this.mat), ry = Math.atan2(s.pos.x - best.x, s.pos.z - best.z) + rr(-.7, .7), c = cos(ry), q = sin(ry); m.position.set(best.x, best.y - sz * .04, best.z); m.rotation.y = ry; m.scale.setScalar(sz); m.castShadow = true; g.st.scene.add(m); this.bio.value = T.stuff(best.x, best.z)[1] * .8 + .15;
    const w = (x, y, z) => ({ x: best.x + (x * c + z * q) * sz, y: best.y + (y - .04) * sz, z: best.z + (z * c - x * q) * sz }), d = { x: best.x, y: best.y, z: best.z, sz, m, hole: w(0, .16, .02), front: w(0, .15, 1.3), S: STONES.map(([x, y, z, r, f]) => ({ ...w(x, y, z), r: r * sz * (.5 + .5 * f) })), by: 'den', reach: sz * 1.6 };
    d.test = (x, y, z, N) => { let b = 1e9; for (const o of d.S) { const dx = x - o.x, dy = y - o.y, dz = z - o.z, l = hypot(dx, dy, dz) || 1e-3, e = l - o.r; if (e < b) { b = e; N.x = dx / l; N.y = dy / l; N.z = dz / l; } } return b; }; this.list.push(d); return d;
  }
  solids(p, r, L) { for (const d of this.list) if (hypot(d.x - p.x, d.y - p.y, d.z - p.z) < d.reach + r) L.push(d); }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 1.2; const P = this.g.shark.pos; for (let i = this.list.length - 1; i >= 0; i--) { const d = this.list[i]; if (!d.home && hypot(d.x - P.x, d.z - P.z) > 110) { d.m.removeFromParent(); this.list.splice(i, 1); } }
    if (this.list.filter(d => hypot(d.x - P.x, d.z - P.z) < 60).length < 3) this.add(this.list.length ? 18 : 9, this.list.length ? 55 : 22);
  }
}
