// Things a diver finds or uses under water: a lost fishing net round an animal, a shark cage, a sunken boat.
import * as THREE from 'three/webgpu';
import { Fn, Discard, attribute, texture, float, vec2, vec3, vec4, max, min, normalize, normalWorld, positionWorld, positionGeometry, step, abs, fract, fwidth, select, dot, cameraPosition, smoothstep, mix } from 'three/tsl';
import { tex, lit } from './optics.js';
import { Build } from './build.js';
import { T as BOATS, hullShape } from './boats.js';
import { Hull } from './solid.js';
import { boatMaterial } from './boatMat.js';
import { K } from './fx.js';
import { clamp, damp, lerp, smooth } from '../core/noise.js';
const { sin, cos, hypot, PI, abs: A, random: rnd } = Math, rr = (a, b) => a + (b - a) * rnd(), NET = 11, WRECK = 'fishingBoat';
/** Rubber, steel and netting for the diver's own things. Net cells are read from aUV.xy, in metres. */
function gear() {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'diver props'; m.side = THREE.DoubleSide; m.colorNode = Fn(() => {
    const c = attribute('aCol', 'vec4'), id = c.w, is = n => step(abs(id.sub(n)), .5), net = is(NET), met = is(5), q = attribute('aUV', 'vec4').xy.mul(17), f = abs(fract(q).sub(.5)), w = fwidth(q), t = min(max(vec2(.044), w.mul(.6)), vec2(.28)); Discard(net.greaterThan(.5).and(max(f.x.add(t.x), f.y.add(t.y)).lessThan(.5)));
    const p = positionGeometry, V = normalize(cameraPosition.sub(positionWorld)), n0 = normalize(normalWorld), n = select(dot(n0, V).lessThan(0), n0.negate(), n0), a = texture(tex.noise, vec2(p.x.add(p.y), p.z).mul(2.3)), b = texture(tex.noise, vec2(p.x.sub(p.y), p.z).mul(.61)), alb = c.rgb.mul(a.g.mul(.5).add(.72)).mul(b.r.mul(.5).add(.75)), rust = smoothstep(.62, .8, a.r.mul(.5).add(b.g.mul(.5))).mul(met).mul(.6);
    return vec4(lit({ albedo: mix(alb, vec3(.20, .085, .03), rust), N: n, rough: float(.8).sub(met.mul(.35)), spec: float(.03).add(met.mul(.05)), wrap: float(.25).add(net.mul(.35)), ao: attribute('aAO', 'float').mul(.8).add(.2) }), 1);
  })(); return m;
}
const GREEN = [.10, .34, .27], FLOAT = [.72, .26, .05], LEAD = [.12, .12, .13], BAR = [.40, .42, .43], YEL = [.72, .52, .05];
/** A net gathered round a body one metre long that looks along +z, with a loose tail that hangs down, two floats and leads. */
function netGeo() {
  const b = new Build(5, 1), R = (u, z) => .16 + .10 * Math.sqrt(Math.max(0, 1 - (z / .5) ** 2)) + .022 * sin(u * 9 + z * 14) + .016 * sin(u * 5 - z * 23 + 1);
  b.grid(44, 26, (u, v) => { const a = u * 2 * PI, z = -.36 + v * .72 + .02 * sin(a * 3), r = R(a, z) * (v < .06 || v > .94 ? .8 : 1); return [cos(a) * r * .95, sin(a) * r * .8 + .01, z]; }, GREEN, NET, { close: true, uv: (u, v) => [u * 1.5, v * .8] });
  b.grid(16, 26, (u, v) => { const x = (u - .5) * (.42 + v * .25), z = -.30 - .16 * v + .05 * sin(v * 7 + u * 5); return [x + .05 * sin(v * 9 + u * 3), -.06 - v * .95 + .03 * sin(u * 11), z + .06 * cos(u * 8 + v * 4)]; }, GREEN, NET, { uv: (u, v) => [u * .6, v * 1.1] });
  for (const [x, y, z] of [[.20, .24, .12], [-.17, .27, -.14], [.05, .29, -.30]]) { b.put(() => b.lathe([[0, -.034], [.022, -.032], [.036, -.012], [.036, .012], [.022, .032], [0, .034]], FLOAT, 6, 12), { x, y, z, rz: PI / 2, ry: x * 5 }); b.tube([[x, y - .03, z], [x * .7, .13, z * .9]], .004, GREEN, 7, 4); } for (let i = 0; i < 7; i++) b.put(() => b.lathe([[0, -.02], [.012, -.018], [.012, .018], [0, .02]], LEAD, 5, 8), { x: (i / 6 - .5) * .62, y: -1.02 + .02 * sin(i * 3), z: -.46 + .05 * cos(i * 2), rz: PI / 2 });
  b.tube([[-.18, .02, .30], [0, .22, .26], [.18, .02, .30], [0, -.18, .32], [-.18, .02, .30]], .006, GREEN, 7, 5); b.ao(.1, .3, 8); return b.done();
}
/** 2.4 wide, 2 deep (x), 2.3 high, open at the top, with a gap to look and photograph through. */
export const CAGE = { x: 1.0, y: 1.15, z: 1.2 };
function cageGeo() {
  const b = new Build(6, 1), X = CAGE.x, Y = CAGE.y, Z = CAGE.z, t = (p, q, r = .016, c = BAR) => b.tube([p, q], r, c, 5, 8); for (const y of [-Y, Y]) { t([-X, y, -Z], [X, y, -Z], .028); t([-X, y, Z], [X, y, Z], .028); t([-X, y, -Z], [-X, y, Z], .028); t([X, y, -Z], [X, y, Z], .028); } for (const x of [-X, X]) for (const z of [-Z, Z]) t([x, -Y, z], [x, Y, z], .028);
  const S = [-1, -.78, -.56, -.34, .30, .52, .76]; for (const s of S) { const y = s * Y; t([-X, y, -Z], [X, y, -Z]); t([-X, y, Z], [X, y, Z]); t([-X, y, -Z], [-X, y, Z]); t([X, y, -Z], [X, y, Z]); } for (let i = 1; i < 8; i++) { const z = -Z + i / 8 * 2 * Z; t([-X, -Y, z], [X, -Y, z]); for (const x of [-X, X]) { t([x, -Y, z], [x, -.34 * Y, z], .010); t([x, .30 * Y, z], [x, Y, z], .010); } } for (let i = 1; i < 7; i++) { const x = -X + i / 7 * 2 * X; for (const z of [-Z, Z]) { t([x, -Y, z], [x, -.34 * Y, z], .010); t([x, .30 * Y, z], [x, Y, z], .010); } }
  for (const x of [-X, X]) b.put(() => b.lathe([[0, -Z * .92], [.13, -Z * .92], [.16, -Z * .86], [.16, Z * .86], [.13, Z * .92], [0, Z * .92]], YEL, 6, 16), { x: x * 1.02, y: Y + .16, rx: PI / 2 }); t([0, Y, Z], [0, Y + 1.6, Z + .7], .010, [.5, .48, .4]); t([0, Y, -Z], [0, Y + 1.6, -Z - .7], .010, [.5, .48, .4]); b.ao(.1, .3, 8); return b.done();
}
export class Props {
  constructor(game) { this.g = game; this.net = null; this.cage = null; this.hulk = null; this.loose = []; }
  #mesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; m.visible = false; this.g.st.scene.add(m); return m; }
  get mat() { return this.gearM ??= gear(); }
  clear() { this.free(); for (const l of this.loose) this.g.st.scene.remove(l.m); this.loose = []; this.unhang(); this.hulk = null; if (this.wm) this.wm.visible = false; }
  // ---- a lost net
  /** Wraps an animal: { a, g } from the fauna. */
  tie(e) { this.nm ??= this.#mesh(netGeo(), this.mat); this.net = { ...e, k: 1, t: rnd() * 9, x: e.a.x, y: e.a.y, z: e.a.z, h: Math.atan2(e.a.fx, e.a.fz), jerk: 0, cut: 0 }; e.a.held = 1; e.a.leap = false; e.a.run = 0; this.nm.visible = true; this.nm.scale.setScalar(e.a.L * 1.08); }
  /** One strand less; with the last one the net falls off. */
  snip(left) { const n = this.net; if (!n) return; n.cut++; n.jerk = 1; n.k = 1 + n.cut * .07; const g = this.g; g.sound('cut', n.a.x, n.a.y, n.a.z, 1); g.fx.burst(K.bubble, n.a.x, n.a.y, n.a.z, 24, { spread: n.a.L * .2, jit: .3, size: .012, life: 2.5 }); if (left > 0) return; const m = this.nm.clone(); g.st.scene.add(m); this.loose.push({ m, v: 0, t: 0 }); const a = n.a, P = g.shark.pos, h = Math.atan2(a.x - P.x, a.z - P.z) + rr(-.5, .5); a.held = 0; a.st = 'go'; a.t = 20; a.h = h; a.v = n.g.bu * .7; a.alarm = 3; a.from = g.W.player; this.net = null; this.nm.visible = false; }
  /** Lets go without a word: another dive, another mission. */
  free() { if (this.net) { this.net.a.held = 0; this.net = null; } if (this.nm) this.nm.visible = false; }
  // ---- a cage beside the boat
  hang(v) { this.cm ??= this.#mesh(cageGeo(), this.mat); this.cage = { v, x: v.x, y: -1.2, z: v.z, yaw: v.yaw, sway: 0, in: false }; this.cm.visible = true; this.#cage(0); return this.cage; }
  unhang() { this.cage = null; if (this.cm) this.cm.visible = false; }
  #cage(dt) {
    const c = this.cage, v = c.v, g = this.g, s = g.shark, L = CAGE; c.sway = damp(c.sway, 0, 1.1, dt); const m = v.o.matrixWorld.elements, k = v.beam * .5 + L.x + .7; c.x = m[0] * k + m[12]; c.z = m[2] * k + m[14]; c.y = g.W.wave(c.x, c.z) - L.y - .22; c.yaw = v.yaw; const o = this.cm, r = c.sway * sin(g.time * 5) * .13; o.position.set(c.x, c.y, c.z); o.rotation.set(r, c.yaw, r * .7);
    const dx = s.pos.x - c.x, dz = s.pos.z - c.z, C = cos(c.yaw), S = sin(c.yaw); let x = dx * C - dz * S, z = dx * S + dz * C, y = s.pos.y - c.y; const was = c.in && hypot(x, z) < 5; c.in = A(x) < L.x && A(z) < L.z && A(y) < L.y; if (was && !c.in && y < L.y) { x = clamp(x, -L.x + .28, L.x - .28); z = clamp(z, -L.z + .28, L.z - .28); y = Math.max(y, -L.y + .3); c.in = true; } else if (c.in && was) { x = clamp(x, -L.x + .28, L.x - .28); z = clamp(z, -L.z + .28, L.z - .28); y = Math.max(y, -L.y + .3); } else if (!was && c.in && y < L.y - .35) { /* the bars keep out as well as in */ const px = L.x - A(x), pz = L.z - A(z); if (px < pz) x = Math.sign(x || 1) * (L.x + .3); else z = Math.sign(z || 1) * (L.z + .3); c.in = false; }
    if (was || c.in || A(x) < L.x + .31 && A(z) < L.z + .31 && A(y) < L.y) { s.pos.x = c.x + x * C + z * S; s.pos.z = c.z - x * S + z * C; s.pos.y = c.y + y; }
  }
  // ---- a wreck
  /** Lays a fishing boat on the seabed around (x, z). Null when its model has not arrived yet. */
  sink(x, z) {
    const g = this.g, c = g.vessels.cache[WRECK]; if (!c) { g.vessels.ready(WRECK); return null; } const t = BOATS[WRECK]; this.wm ??= this.#mesh(c.g, boatMaterial({ ...t, rust: 1, wreck: 1 })); const T = g.terrain, yaw = g._wy = rnd() * 6.28, sx = sin(yaw), cz = cos(yaw), h = q => T.ground(x + sx * t.L * q, z + cz * t.L * q), a = h(-.36), b = h(.36), m = this.wm, list = rnd() < .5 ? -.42 : .42; m.rotation.set(-Math.atan2(b - a, t.L * .72), yaw, list, 'YXZ'); m.position.set(x, 0, z); m.updateMatrixWorld(); let low = 1e9; const e = m.matrixWorld.elements, S = this.shape ??= hullShape(t); for (const q of [.15, .3, .5, .7, .85]) for (const s of [-1, 1]) for (const y of [-t.D, -t.D * .5, 0]) { const w = S.at(q, y)[0] * s, l = (q - .5) * t.L, X = e[0] * w + e[4] * y + e[8] * l, Y = e[1] * w + e[5] * y + e[9] * l, Z = e[2] * w + e[6] * y + e[10] * l; low = Math.min(low, Y - T.ground(x + X, z + Z)); } m.position.y = -low - .55; m.updateMatrixWorld(); m.visible = true; this.solid ??= new Hull(S, t);
    const at = (X, Y, Z, L, n) => { const E = m.matrixWorld.elements; return { x: E[0] * X + E[4] * Y + E[8] * Z + E[12], y: E[1] * X + E[5] * Y + E[9] * Z + E[13], z: E[2] * X + E[6] * Y + E[10] * Z + E[14], L, n, done: false }; }; this.hulk = { x, z, y: m.position.y, parts: [at(0, t.F + .4, t.L * .46, 4.5, 'The bow'), at(0, -t.D * .62, -t.L * .46, 3.6, 'The propeller'), at(0, t.F + 2.4, t.L * .2, 4.5, 'The wheelhouse'), at(0, t.F + 1.2, -t.L * .2, 5, 'The aft deck')] };
    for (let i = 0; i < 4; i++) g.fx.burst(K.silt, x + rr(-8, 8), T.ground(x, z) + .4, z + rr(-8, 8), 6, { spread: 1.5, jit: .2, size: .6, life: 9 }); return this.hulk;
  }
  solids(p, r, L) {
    const w = this.hulk; if (!w || hypot(w.x - p.x, w.z - p.z) > 13 + r || p.y - r > w.y + 6) return; const m = this.wm; L.push(this.we ??= { by: 'hulk', get x() { return m.position.x; }, get y() { return m.position.y; }, get z() { return m.position.z; }, reach: 13, test: (x, y, z, N) => { const e = m.matrixWorld.elements, X = x - e[12], Y = y - e[13], Z = z - e[14], d = this.solid.test(e[0] * X + e[1] * Y + e[2] * Z, e[4] * X + e[5] * Y + e[6] * Z, e[8] * X + e[9] * Y + e[10] * Z, N), a = N.x, b = N.y, c = N.z; N.x = e[0] * a + e[4] * b + e[8] * c; N.y = e[1] * a + e[5] * b + e[9] * c; N.z = e[2] * a + e[6] * b + e[10] * c; return d; } });
  }
  update(dt) {
    const g = this.g, n = this.net; if (n) {
      const a = n.a, W = g.W; if (!n.g.list.includes(a)) { this.free(); } else { n.t += dt; n.jerk = damp(n.jerk, 0, 1.3, dt); const f = .35 + .65 * smooth(.2, .9, sin(n.t * .43)) + n.jerk * 1.6; a.ph += dt * (2.2 + 7 * f); a.amp = damp(a.amp, .4 + .8 * f, 4, dt); a.bend = sin(n.t * 2.3) * .28 * f; a.roll = sin(n.t * 1.1) * .16 * (.5 + f); const h = n.h + sin(n.t * .7) * .3 + sin(n.t * 2.9) * .05 * f; a.fx = sin(h); a.fz = cos(h); a.fy = .06 + sin(n.t * .9) * .10; a.x = n.x + sin(n.t * 1.7) * .05 * f; a.y = n.y + sin(n.t * 1.3) * .06 * f; a.z = n.z + cos(n.t * 1.9) * .05 * f; a.v = .2; a.dp = hypot(a.x - W.player.x, a.y - W.player.y, a.z - W.player.z); a.alarm = 0;
        const m = this.nm; m.position.set(a.x, a.y, a.z); m.rotation.set(-Math.asin(a.fy) * .6, h, a.roll * .5, 'YXZ'); m.scale.set(a.L * 1.08 * n.k, a.L * 1.08 * n.k, a.L * 1.08); if (rnd() < dt * 1.5 * f) g.fx.burst(K.bubble, a.x, a.y + a.L * .1, a.z, 3, { spread: a.L * .15, jit: .1, size: .010, life: 2.5 }); }
    }
    for (let i = this.loose.length - 1; i >= 0; i--) { const l = this.loose[i], m = l.m; l.t += dt; l.v = damp(l.v, .55, 1.4, dt); const y = g.terrain.ground(m.position.x, m.position.z) + .25; if (m.position.y > y) { m.position.y = Math.max(y, m.position.y - l.v * dt); m.rotation.z += dt * .12; m.scale.y = damp(m.scale.y, m.scale.x * .45, .4, dt); } if (l.t > 240 || hypot(m.position.x - g.shark.pos.x, m.position.z - g.shark.pos.z) > 160) { g.st.scene.remove(m); this.loose.splice(i, 1); } }
    if (this.cage) { const c = this.cage; if (!g.vessels.list.includes(c.v) || c.end && !c.in && hypot(c.x - g.shark.pos.x, c.y - g.shark.pos.y, c.z - g.shark.pos.z) > 14) this.unhang(); else this.#cage(dt); } if (this.hulk) this.wm.visible = hypot(this.hulk.x - g.cam.x, this.hulk.z - g.cam.z) < 260;
  }
  rebase(dx, dz) { if (this.net) { this.net.x += dx; this.net.z += dz; } for (const l of this.loose) { l.m.position.x += dx; l.m.position.z += dz; } if (this.hulk) { this.hulk.x += dx; this.hulk.z += dz; this.wm.position.x += dx; this.wm.position.z += dz; this.wm.updateMatrixWorld(); for (const p of this.hulk.parts) { p.x += dx; p.z += dz; } } }
}
void lerp;
