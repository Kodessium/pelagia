// The player as an octopus: crawls over whatever is solid, jets through open water, and wears the colour of the ground it sits on.
// The body is computed here every frame: a breathing mantle, a skirt of skin and eight arms that each look for their own foothold.
import * as THREE from 'three/webgpu';
import { Fn, uniform, texture, attribute, varying, float, vec2, vec3, vec4, abs, mix, pow, dot, normalize, smoothstep, step, length, fract, select, positionWorld, positionGeometry, modelWorldMatrix, normalGeometry, cameraPosition, cross } from 'three/tsl';
import { SPECIES } from '../data/species.js';
import { U, tex, lit } from '../world/optics.js';
import { seabedTone } from '../world/terrain.js';
import { clamp, damp, lerp, smooth } from '../core/noise.js';
const { sin: S, cos: C, exp, hypot, atan2, min: mn, max: mx, PI, random: rnd } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const ARMS = 8, R = 25, Q = 10, WR = 9, WC = 6, MR = 26, MQ = 28, ER = 9, EQ = 14; // rings and corners of the arms, the web, the mantle and the eyes
const hex = c => new THREE.Color(c);

// ---------------- skin ----------------
/** The mantle seen from its tip: skin patterns laid out so that they do not run together there. */
const polar = q => { const r = q.x.oneMinus(), a = q.y.mul(PI); return vec2(r.mul(a.cos()), r.mul(a.sin())).add(.3); };
function skin(o) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'octopus'; m.side = THREE.DoubleSide; const a = varying(attribute('aU', 'vec4')), nr = varying(modelWorldMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz);
  // the skin raises itself into warts and flaps when it copies rock or weed
  m.positionNode = Fn(() => { const q = attribute('aU', 'vec4'), p = positionGeometry, k = select(q.z.lessThan(.5), q.xy.mul(vec2(5, 1.1)).add(q.w.mul(.37)), select(q.z.lessThan(1.5), q.xy.mul(vec2(2.4, 1.1)), polar(q.xy).mul(1.7))), b = smoothstep(.44, .72, texture(tex.noise, k, 3.5).r).mul(texture(tex.noise, k.mul(2.7), 4.5).g.mul(.8).add(.25)), sm = select(q.z.greaterThan(2.5), 0, select(q.z.lessThan(.5), float(1).sub(q.x.mul(.8)).max(.12).mul(.36), 1)); /* soft lumps: smaller on the arms, and less towards their tips */ return p.add(normalGeometry.mul(b.mul(o.wart).mul(o.size).mul(.034).mul(sm))); })();
  m.colorNode = Fn(() => {
    const P = positionWorld.add(vec3(U.origin.x, 0, U.origin.y)).toVar(), N0 = normalize(nr).toVar(), Vw = normalize(cameraPosition.sub(positionWorld)); N0.assign(select(dot(N0, Vw).lessThan(-.15), N0.negate(), N0));
    const part = a.z, arm = part.lessThan(.5), eye = step(2.5, part), uvk = select(arm, vec2(a.x.mul(3.1).add(a.w.mul(.37)), a.y.mul(.32)), select(part.lessThan(1.5), vec2(a.x.mul(3.1), a.y.mul(1.4)), polar(a.xy).mul(.85))), n1 = texture(tex.noise, uvk).toVar(), n2 = texture(tex.noise, uvk.mul(3.7).add(.31)).toVar(), n3 = texture(tex.noise, uvk.mul(11).add(.7)).toVar();
    // chromatophores: small bags of colour that open and close; the change runs over the body in patches
    const cell = smoothstep(.36, .62, n3.r.mul(.65).add(n2.g.mul(.35))), rest = mix(o.a, o.b, smoothstep(.34, .66, n1.r.mul(.6).add(n2.r.mul(.4)))).mul(cell.mul(.5).add(.62)).toVar(), spots = smoothstep(.60, .68, n2.b).mul(.55); rest.assign(mix(rest, o.c, spots));
    const g = seabedTone(P, N0, o.hard, o.bio), k = smoothstep(0, 1, o.camo.mul(1.55).sub(n1.g.mul(.55))).toVar(), own = mix(g.rgb, g.rgb.mul(cell.mul(.5).add(.72)), .6), alb = mix(rest, own, k).toVar();
    alb.assign(mix(alb, mix(vec3(.46, .40, .35).mul(cell.mul(.35).add(.75)), o.b.mul(.42), smoothstep(.40, .66, n1.r.mul(.7).add(n2.r.mul(.3)))), o.fright.mul(.8))); // fright: pale with dark blotches
    // suckers: two rows along the underside, smaller towards the tip
    const v = a.y, row = abs(v.sub(.5)), under = smoothstep(.20, .12, row).mul(select(arm, 1, 0)), su = a.x.mul(46).sub(a.x.mul(a.x).mul(-20)), sq = vec2(fract(su.add(select(v.greaterThan(.5), .5, 0))).sub(.5), row.sub(.062).mul(15)), sd = length(sq), cup = smoothstep(.46, .36, sd).mul(under), hole = smoothstep(.22, .12, sd).mul(under);
    alb.assign(mix(alb, mix(vec3(.60, .47, .42), alb, k.mul(.45)), under.mul(.75))); alb.assign(mix(alb, vec3(.80, .70, .64), cup.mul(.8))); alb.assign(mix(alb, vec3(.24, .13, .11), hole.mul(.8)));
    const tilt = n2.rg.sub(.5).mul(.55).add(n3.rg.sub(.5).mul(.7)).mul(float(1).sub(eye)), T1 = normalize(cross(N0, vec3(.31, .94, .13))), T2 = cross(N0, T1), N = normalize(N0.add(T1.mul(tilt.x)).add(T2.mul(tilt.y)));
    // the eye: gold, with a pupil that is always level
    const e = a.xy, ring = length(e), slit = smoothstep(.30, .22, abs(e.y).add(pow(abs(e.x), 2).mul(.24))).mul(smoothstep(.82, .74, abs(e.x))), iris = mix(vec3(.62, .44, .14), vec3(.30, .20, .08), smoothstep(.3, .95, ring)), lid = smoothstep(.84, .97, ring), ec = mix(mix(iris, vec3(.004), slit), alb, lid); alb.assign(mix(alb, ec, eye));
    const edge = float(1).sub(abs(dot(N0, Vw))), thin = select(part.greaterThan(.5).and(part.lessThan(1.5)), .55, .16);
    const rough = mix(mix(float(.44), float(.72), k), float(.10), eye.mul(float(1).sub(lid))); return vec4(lit({ albedo: alb, N, rough, spec: mix(float(.045), float(.03), k), trans: float(thin).mul(float(1).sub(eye)), wrap: float(.28), ao: mix(float(.72), float(1), smoothstep(-.7, .4, N.y)).mul(n2.b.mul(.3).add(.8)).add(edge.mul(.05)) }), 1);
  })(); return m;
}

export class Octopus {
  constructor(scene, key) { this.scene = scene; this.pos = V(); this.vel = V(); this.f = V(0, 0, -1); this.head = V(); this.n = V(0, 1, 0); this.h = V(0, 0, -1); this.side = V(1, 0, 0); this.ax = V(); this.o = { a: uniform(hex(0)), b: uniform(hex(0)), c: uniform(hex(0)), hard: uniform(.5), bio: uniform(.3), camo: uniform(0), fright: uniform(0), wart: uniform(0), size: uniform(1) }; this.#mesh(); this.set(key); }
  set(key) {
    this.key = key; this.sp = { ...SPECIES[key] }; const p = this.play = this.sp.play; this.kind = 'octo'; this.ride = 0; this.eye = [.03, .16]; this.snout = .12; this.L = this.sp.L; this.max = p.speed; this.power = p.bite; this.endur = p.stamina; this.senseK = p.sense ?? 1; this.trunk = .07; this.chain = [{ x: 0, y: 0, z: 0, r: .085, k: 1 }];
    const [a, b, c] = p.skin.map(hex); this.o.a.value.copy(a); this.o.b.value.copy(b); this.o.c.value.copy(c); this.reset();
  }
  free() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); }
  reset() { this.yaw = this.pitch = this.roll = this.yv = this.pv = this.ly = this.lp = this.bend = this.speed = this.phase = this.grip = this.twist = this.lift = this.jaw = this.biteT = this.airT = this.lunge = this.shake = this.auto = this.jet = this.puff = this.cam = this.hit = this.pulse = this.br = this.still = this.zoom = 0; this.nose = this.over = this.den = this.catch = null; this.air = false; this.stamina = this.beat = 1; this.amp = .5; this.head0 = 0; this.fresh = true; this.vel.set(0, 0, 0); this.n.set(0, 1, 0); this.squash = 1; this.gone = 0; }
  forward(o = V()) { const c = C(this.pitch); return o.set(-S(this.yaw) * c, S(this.pitch), -C(this.yaw) * c); }
  startBite() { if (this.biteT > 0 || this.den) return false; this.biteT = .7; this.lunge = 1; this.hit = 1.6; return true; }
  /** How well it is hidden, 0 to 1. */
  get hidden() { return this.den ? 1 : this.cam; }

  update(dt, inp, w, steer = true) {
    const p = this.pos, v = this.vel, L = this.L, q = 1 - exp(-dt * 22); if (steer) { this.ly += inp.yaw; this.lp += inp.pitch; } const dy = this.ly * q, dp = this.lp * q; this.ly -= dy; this.lp -= dp; this.yaw -= dy; this.pitch = clamp(this.pitch - dp, -1.45, 1.3); this.yv = damp(this.yv, dy / mx(dt, .004), 8, dt); this.forward(this.f);
    if (this.stamina <= .03) this.spent = true; if (this.stamina > .25) this.spent = false; const fwd = this.auto || (steer ? clamp(inp.fwd, -1, 1) : 0), side = steer ? clamp(inp.side, -1, 1) : 0, rise = steer ? clamp(inp.rise, -1, 1) : 0, sneak = steer && inp.aim, go = Math.abs(fwd) + Math.abs(side) + Math.abs(rise) > .1; this.auto = 0;
    if (this.den) { v.set(0, 0, 0); p.lerp(this.den.p, 1 - exp(-dt * 5)); this.speed = 0; if (go && (this.den.t = (this.den.t ?? 0) + dt) > .35) { this.den = null; v.copy(this.f).multiplyScalar(1.4); v.y = mx(v.y, .8); } this.#after(dt, w, 0, true); return; }
    let wave = w.wave(p.x, p.z); const jetting = this.jetting = steer && inp.sprint && !this.spent && !sneak && (fwd > 0 || rise > 0), floor = w.touch.floor(p.x, p.y + L * .1, p.z, L * 1.3 + .8), h = p.y - floor.y, rest = L * (.085 + .03 * (1 - this.cam)) * this.squash, on = this.on = h < L * .42 + .12 && !jetting && rise <= 0 && this.puff <= 0, f = this.f, fl = hypot(f.x, f.z) || 1, hx = f.x / fl, hz = f.z / fl;
    const crawl = (.75 + .42 * L) * (this.max / this.play.speed) * (sneak ? .42 : 1), cy = C(this.yaw), sy = S(this.yaw); let tx, ty, tz, rate = 7;
    if (on) {
      const l = hypot(fwd, side) || 1, k = crawl * mn(1, hypot(fwd, side)) * (fwd < 0 ? .7 : 1) / l; tx = (hx * fwd + cy * side) * k; tz = (hz * fwd - sy * side) * k; ty = clamp((rest - h) * 7, -2.2, 2.2);
      const wn = this.wall; if (wn && tx * wn.x + tz * wn.z < -.02) { const into = -(tx * wn.x + tz * wn.z); ty = into * 1.15 + .12; tx += wn.x * into * .55; tz += wn.z * into * .55; } // arms walk straight up a wall
    } else {
      const sp = jetting ? 0 : this.max * .2; tx = (f.x * fwd + cy * side * .8) * sp; ty = f.y * fwd * sp + rise * this.max * .22 - (go ? 0 : mn(.45, h * .5)); tz = (f.z * fwd - sy * side * .8) * sp; rate = jetting ? .9 : 1.6;
      if (jetting && (this.pulse -= dt) <= 0) { this.pulse = .62; this.squeeze = 1; const a = this.max * 1.12, kx = rise > 0 && fwd <= 0 ? 0 : 1; v.x += (f.x * a * kx - v.x) * .8; v.y += ((kx ? f.y : 0) * a + rise * a * .55 - v.y) * .8; v.z += (f.z * a * kx - v.z) * .8; this.jetT = 1; }
    }
    if (!jetting) this.pulse = mx(0, this.pulse - dt); this.puff = mx(0, this.puff - dt); const e = 1 - exp(-dt * rate); v.x += (tx - v.x) * e; v.y += (ty - v.y) * (on ? 1 - exp(-dt * 11) : e); v.z += (tz - v.z) * e;
    const orb = exp(-mx(0, wave - p.y) * .2) * w.storm * 1.5 * (on ? .15 : 1); v.x += S(this.phase * .31 + p.z * .05) * orb * dt * 3; v.z += C(this.phase * .27 + p.x * .05) * orb * dt * 3;
    p.addScaledVector(v, dt); if (!on) p.addScaledVector(w.current, dt * .8); w.touch.solve(this, dt); let wn = null; for (const t of w.touch.hits) if (Math.abs(t.y) < .72 && (!wn || Math.abs(t.y) < Math.abs(wn.y))) wn = t; if (wn) { (this.wall ??= V()).set(wn.x, wn.y, wn.z); this.wallT = .22; } else if ((this.wallT = (this.wallT ?? 0) - dt) < 0) this.wall = null;
    if (p.y > (wave = w.wave(p.x, p.z)) - L * .1) { p.y = wave - L * .1; v.y = mn(v.y, 0); }
    if (on && h < rest * .8) p.y += (rest - h) * (1 - exp(-dt * 9)); this.sprinting = jetting; this.stamina = clamp(this.stamina + dt * (jetting ? -.13 / this.endur : .075 * this.endur)); this.floor = floor;
    // the surface it holds on to: the wall in front of it, or the ground below
    const N = this.wall && on ? this.wall : floor.n, a = 1 - exp(-dt * 5); this.n.x += (N.x - this.n.x) * a; this.n.y += (N.y - this.n.y) * a; this.n.z += (N.z - this.n.z) * a; if (!on) { this.n.x *= 1 - a * .8; this.n.z *= 1 - a * .8; this.n.y += (1 - this.n.y) * a; } this.n.normalize();
    this.#after(dt, w, go ? 1 : 0, on, sneak);
  }
  #after(dt, w, go, on, sneak = false) {
    const p = this.pos, v = this.vel, L = this.L, sk = w.boon?.skin ?? 1; this.speed = v.length(); this.hit = mx(0, this.hit - dt); this.still = this.speed < .25 ? this.still + dt : 0;
    // camouflage: quick on a surface and at rest, slow while creeping, gone in open water
    const want = this.hit > 0 ? 0 : !on ? .12 : this.speed < .22 ? 1 : sneak ? .86 : .3, up = want > this.cam; this.cam = up ? mn(want, this.cam + dt * .42 * sk) : mx(want, this.cam - dt * (on ? .8 : 1.6));
    const o = this.o, m = this.floor?.m; if (m) { o.hard.value = damp(o.hard.value, m[0], 3, dt); o.bio.value = damp(o.bio.value, m[1], 3, dt); } o.camo.value = this.den ? damp(o.camo.value, 1, 2, dt) : this.cam; o.fright.value = damp(o.fright.value, this.hit > .9 && !this.lunge ? 1 : this.shake > .3 ? 1 : 0, 6, dt); o.size.value = L; o.wart.value = damp(o.wart.value, this.cam * (.35 + .65 * o.hard.value), 2.5, dt);
    this.jet = damp(this.jet, !on && this.speed > this.max * .22 ? 1 : on ? 0 : .45, on ? 5 : 4, dt); this.squeeze = damp(this.squeeze ?? 0, 0, 4.5, dt); this.jetT = mx(0, (this.jetT ?? 0) - dt * 1.7); this.squash = damp(this.squash, this.den ? .55 : on && this.cam > .7 ? .72 : 1, 3, dt);
    this.br += dt * (this.den ? .28 : .42 + .5 * mn(1, this.speed / this.max) + (this.hit > 0 ? .5 : 0)); this.phase += dt * (1 + this.speed); this.beat = 1; const l = hypot(v.x, v.z); if (l > .15) { this.h.x += (v.x / l - this.h.x) * (1 - exp(-dt * 5)); this.h.z += (v.z / l - this.h.z) * (1 - exp(-dt * 5)); } if (hypot(this.h.x, this.h.z) < .05) this.h.x += .1; this.h.y = 0; this.h.normalize();
    if (this.biteT > 0) this.biteT -= dt; this.lunge = mx(0, this.lunge - dt * 2.4); this.shake = mx(0, this.shake - dt * 1.8); const wave = this.wave = w.wave(p.x, p.z); this.depth = mx(0, wave - p.y); this.skim = 0; this.roll = 0; this.head.copy(p).addScaledVector(this.f, L * this.snout); void go; this.dt = dt; this.w = w;
  }

  // ---------------- body ----------------
  #mesh() {
    const nA = ARMS * R * (Q + 1), nW = ARMS * WR * WC, nM = MR * (MQ + 1), nE = 2 * ER * (EQ + 1), n = nA + nW + nM + nE, g = this.geo = new THREE.BufferGeometry(), u = new Float32Array(n * 4), I = []; this.P = new Float32Array(n * 3); this.NN = new Float32Array(n * 3); let k = 0; const grid = (b, r, c, wrap) => { for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const a = b + j * c + i; I.push(a, a + 1, a + c, a + 1, a + c + 1, a + c); } void wrap; };
    for (let a = 0; a < ARMS; a++) { grid(k, R, Q + 1); for (let j = 0; j < R; j++) for (let i = 0; i <= Q; i++) u.set([j / (R - 1), i / Q, 0, a], k++ * 4); }
    this.kW = k; for (let a = 0; a < ARMS; a++) { grid(k, WR, WC); for (let j = 0; j < WR; j++) for (let i = 0; i < WC; i++) u.set([j / (WR - 1) * .3, (a + i / (WC - 1)) / 8 * 2.4, 1, a], k++ * 4); }
    this.kM = k; grid(k, MR, MQ + 1); for (let j = 0; j < MR; j++) for (let i = 0; i <= MQ; i++) u.set([j / (MR - 1), Math.abs(i / MQ * 2 - 1), 2, 0], k++ * 4);
    this.kE = k; for (let s = 0; s < 2; s++) { grid(k, ER, EQ + 1); for (let j = 0; j < ER; j++) for (let i = 0; i <= EQ; i++) { const r = j / (ER - 1), t = i / EQ * 2 * PI; u.set([r * C(t), r * S(t), 3, s], k++ * 4); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.NN, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aU', new THREE.BufferAttribute(u, 4)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(V(), 1e6);
    this.m = new THREE.Mesh(g, skin(this.o)); this.m.frustumCulled = false; this.m.castShadow = true; this.scene.add(this.m); this.arms = Array.from({ length: ARMS }, (_, i) => ({ i, th: (i + .5) / ARMS * 2 * PI, n: Array.from({ length: R }, () => V()), foot: V(), from: V(), to: V(), s: 1, b: V(), curl: rnd() * 6 }));
  }
  /** Where an arm would like to stand. */
  #hold(a, reach, out) { const c = C(a.th), s = S(a.th), p = this.pos, v = this.vel, x = p.x + (this.h.x * c + this.side.x * s) * reach + v.x * .16, z = p.z + (this.h.z * c + this.side.z * s) * reach + v.z * .16, y = p.y + (this.h.y * c + this.side.y * s) * reach, L = this.L; if (this.den) { out.set(p.x + (x - p.x) * .8, this.w.exact(x, z), p.z + (z - p.z) * .8); return true; } const q = this.w.touch.floor(x, y + L * .3, z, L * .9 + .4); out.set(x, q.hit ? q.y : y - L * .16, z); return q.hit; }
  draw(show) {
    this.m.visible = show !== 'none'; if (!this.w) return; const dt = this.dt ?? 1 / 60, L = this.L, p = this.pos, n = this.n, h = this.h, side = this.side, T = this.time = (this.time ?? 0) + dt, j = this.jet; this.dt = 1e-4;
    // h along the surface, side across it
    h.addScaledVector(n, -h.dot(n)); if (h.lengthSq() < .01) h.set(-S(this.yaw), 0, -C(this.yaw)); h.normalize(); side.crossVectors(h, n).normalize();
    const vl = this.speed, dir = this.dir ??= V(0, 1, 0), fast = smooth(.7, 2.2, vl); dir.lerp(V().copy(this.vel).multiplyScalar(fast / (vl || 1)).addScaledVector(UP, 1 - fast), 1 - exp(-dt * 5)); /* adrift it hangs upright, arms down */ const ax = this.ax, jd = V().copy(dir).normalize(); if (jd.lengthSq() < .5) jd.copy(UP);
    // the mantle leans back while crawling and leads the way in a jet
    const lean = .52 + .2 * this.cam + .12 * S(T * .5), up = V().copy(h).multiplyScalar(-C(lean)).addScaledVector(n, S(lean)); ax.copy(up); if (j > .01) { const half = V().copy(n).addScaledVector(h, .3).normalize(); ax.lerp(half, smooth(0, .5, j)); if (j > .4) ax.lerp(jd, smooth(.4, .95, j)); ax.normalize(); }
    const org = this.m.position.copy(p), P = this.P, NN = this.NN, len = L * .64, rel = clamp(this.cam * .75 + (this.den ? .5 : 0), 0, 1), reach = L * lerp(.40, .27, rel) * (this.den ? .7 : 1), cr = V(), t1 = V(), t2 = V(), K = V(), F = V(), tan = V(), X = V(), Y = V(), D = V(), B = V(), prey = this.catch;
    for (const a of this.arms) {
      const c = C(a.th), s = S(a.th); D.copy(h).multiplyScalar(c).addScaledVector(side, s); if (j > .05) { t1.copy(jd).multiplyScalar(-1); D.lerp(t1, j * .9).normalize(); } B.copy(p).addScaledVector(h, c * L * .034).addScaledVector(side, s * L * .034).addScaledVector(ax, L * .010); if (j > .5) { t2.crossVectors(ax, UP); if (t2.lengthSq() < .01) t2.set(1, 0, 0); t2.normalize(); t1.crossVectors(t2, ax); B.copy(p).addScaledVector(t2, s * L * .031).addScaledVector(t1, c * L * .031).addScaledVector(ax, L * .016); }
      // footholds: a new step when the old one is too far behind
      if (j < .5) { const far = a.foot.distanceTo(p); if (this.fresh || far > L * 1.2) { this.#hold(a, reach, a.foot); a.s = 1; } else if (a.s >= 1) { this.#hold(a, reach, F); const busy = this.arms[(a.i + 1) % 8].s < .55 || this.arms[(a.i + 7) % 8].s < .55; if (F.distanceTo(a.foot) > L * (busy ? .26 : .15) + .015) { a.from.copy(a.foot); a.to.copy(F); a.s = 0; } } if (a.s < 1) { a.s = mn(1, a.s + dt * (2.6 + vl * 2.2 / mx(.5, L))); const k = smooth(0, 1, a.s); a.foot.lerpVectors(a.from, a.to, k).addScaledVector(n, S(k * PI) * L * .07); } } else { a.s = 1; a.foot.copy(p).addScaledVector(D, reach); }
      const grab = prey && (a.i === 0 || a.i === 7 || a.i === 1) ? smooth(0, .22, .7 - this.biteT) * smooth(0, .25, this.biteT) : 0; F.copy(a.foot); if (grab) F.lerp(prey, grab);
      K.copy(B).lerp(F, .5).addScaledVector(n, L * (.075 + .05 * S(a.s * PI) - .035 * rel) * (1 - grab * .6)); const curl = (a.i & 1 ? 1 : -1) * (.10 + .13 * rel + .05 * S(T * .7 + a.i * 2.1)), seg = len / (R - 1), wig = S(T * 1.1 + a.i * 1.7) * .02 * L;
      let kx = 0; X.copy(B); for (let r = 0; r < R; r++) {
        const t = r / (R - 1); if (t <= .7) { const u = t / .7, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u; Y.set(B.x * w0 + K.x * w1 + F.x * w2, B.y * w0 + K.y * w1 + F.y * w2, B.z * w0 + K.z * w1 + F.z * w2).addScaledVector(side, wig * u * (1 - u) * 3 * c).addScaledVector(h, wig * u * (1 - u) * 3 * s); if (u > .9) tan.copy(Y).sub(X); X.copy(Y); }
        else { if (!kx) { tan.addScaledVector(n, -tan.dot(n) * .9).normalize(); kx = 1; } const w = curl * (1 + (t - .7) * 7); t1.crossVectors(n, tan); tan.multiplyScalar(C(w)).addScaledVector(t1, S(w)).normalize(); Y.copy(X).addScaledVector(tan, seg * .82); X.copy(Y); }
        if (j > .01) { t1.copy(jd).multiplyScalar(-1); t2.copy(D).addScaledVector(t1, -D.dot(t1)); const rad = L * (.03 + .10 * S(PI * mn(1, t * 1.15)) * (1 - .75 * this.jetT) + .012 * t); if (t2.lengthSq() < 1e-4) t2.copy(side); cr.crossVectors(ax, UP); if (cr.lengthSq() < .01) cr.set(1, 0, 0); cr.normalize(); t2.crossVectors(cr, ax).multiplyScalar(c).addScaledVector(cr, s); const wv = S(t * 5.5 - T * 6 + a.i * .8) * L * .022 * t; t1.multiplyScalar(len * t * (1 + .12 * this.jetT)).add(B).addScaledVector(t2, rad + wv); Y.lerp(t1, smooth(0, .9, j)); }
        // the tips lag behind, and nothing sinks into the ground
        const nd = a.n[r], rate = this.fresh || dt < 1e-3 ? 1e3 : lerp(34, 11, t) * (1 + vl * .35), kk = 1 - exp(-dt * rate); if (dt > 1e-3 || this.fresh) nd.lerp(Y, kk); if (r && dt > 1e-3 && (r & 1 || r > R - 8)) { const gy = this.w.exact(nd.x, nd.z) + this.#thick(t) * .8; if (nd.y < gy) nd.y = gy; }
      }
    }
    // arms as tubes; v = .5 is the underside
    let k = 0; const suck = V(); for (const a of this.arms) for (let r = 0; r < R; r++) {
      const q = a.n[r], q0 = a.n[mx(0, r - 1)], q1 = a.n[mn(R - 1, r + 1)], t = r / (R - 1), w = this.#thick(t); tan.copy(q1).sub(q0).normalize(); suck.copy(n).multiplyScalar(j - 1); if (j > .01) { t1.copy(p).addScaledVector(jd, -len * t).sub(q); suck.addScaledVector(t1.normalize(), j); } t1.copy(suck).addScaledVector(tan, -suck.dot(tan)); if (t1.lengthSq() < 1e-5) t1.set(0, -1, 0); t1.normalize(); t2.crossVectors(tan, t1);
      for (let i = 0; i <= Q; i++) { const b = (i / Q - .5) * 2 * PI, cb = C(b), sb = S(b), o = k * 3, fx = t1.x * cb + t2.x * sb, fy = t1.y * cb + t2.y * sb, fz = t1.z * cb + t2.z * sb, ww = w * (cb > .5 ? .86 : 1); P[o] = q.x - org.x + fx * ww; P[o + 1] = q.y - org.y + fy * ww; P[o + 2] = q.z - org.z + fz * ww; NN[o] = fx; NN[o + 1] = fy; NN[o + 2] = fz; k++; }
    }
    // the web between them
    for (let a = 0; a < ARMS; a++) { const A = this.arms[a].n, Bn = this.arms[(a + 1) % ARMS].n, k0 = k; for (let r = 0; r < WR; r++) for (let i = 0; i < WC; i++) { const u = i / (WC - 1), e = 4 * u * (1 - u), t = r / (WR - 1), idx = t * 10.5 * (1 - .46 * e), i0 = idx | 0, fr = idx - i0, ax0 = A[i0], ax1 = A[i0 + 1], b0 = Bn[i0], b1 = Bn[i0 + 1], o = k++ * 3; const x = lerp(lerp(ax0.x, ax1.x, fr), lerp(b0.x, b1.x, fr), u), y = lerp(lerp(ax0.y, ax1.y, fr), lerp(b0.y, b1.y, fr), u), z = lerp(lerp(ax0.z, ax1.z, fr), lerp(b0.z, b1.z, fr), u), lift = L * .016 * e * t * (1 - j); P[o] = x - org.x + n.x * lift; P[o + 1] = y - org.y + n.y * lift; P[o + 2] = z - org.z + n.z * lift; }
      for (let r = 0; r < WR; r++) for (let i = 0; i < WC; i++) { const at = (rr, ii) => (k0 + clamp(rr, 0, WR - 1) * WC + clamp(ii, 0, WC - 1)) * 3, l = at(r, i - 1), m = at(r, i + 1), d = at(r - 1, i), e = at(r + 1, i), x1 = P[m] - P[l], y1 = P[m + 1] - P[l + 1], z1 = P[m + 2] - P[l + 2], x2 = P[e] - P[d], y2 = P[e + 1] - P[d + 1], z2 = P[e + 2] - P[d + 2]; let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const q = hypot(nx, ny, nz) || 1, sg = nx * ax.x + ny * ax.y + nz * ax.z < 0 ? -1 / q : 1 / q, o = at(r, i); NN[o] = nx * sg; NN[o + 1] = ny * sg; NN[o + 2] = nz * sg; } }
    // head and mantle
    t2.crossVectors(ax, UP); if (t2.lengthSq() < .02) t2.copy(side); t2.normalize(); if (t2.dot(side) < 0) t2.negate(); this.ey ??= V().copy(t2); this.ey.lerp(t2, 1 - exp(-dt * 8)).addScaledVector(ax, -this.ey.dot(ax)).normalize(); const E1 = this.ey, E2 = V().crossVectors(E1, ax).normalize(); if (E2.dot(n) < 0) E2.negate(); const bre = S(this.br * 2 * PI), sq = this.squeeze ?? 0, W = this.play.mantle ?? 1, hide = show === false ? .001 : 1, H = this.sag ??= { v: 0 }; H.v = damp(H.v, on01(this), 4, dt);
    const mlen = L * .335 * (1 + .1 * j - .05 * sq) * (this.den ? .8 : 1), prof = t => { const hd = lerp(.066, .056, smooth(0, .34, t)) + .006 * smooth(.03, .12, t) * smooth(.28, .16, t), man = .086 * W * (1 + .055 * bre - .2 * sq), k = smooth(.24, .58, t); return lerp(hd, man, k) * Math.sqrt(mx(0, 1 - ((mx(.60, t) - .60) / .40) ** 2.2)) * L; };
    const cen = t => { const s = smooth(.28, 1, t); return -s * s * .085 * L * H.v; };
    k = this.kM; for (let r = 0; r < MR; r++) { const t = (r / (MR - 1)) ** .92, w = r === MR - 1 ? 0 : prof(t) * hide, dw = (prof(mn(1, t + .02)) - prof(mx(0, t - .02))) / (mlen * .04), cy = cen(t); for (let i = 0; i <= MQ; i++) { const b = i / MQ * 2 * PI, cb = C(b), sb = S(b), flat = 1 - .16 * H.v * smooth(.3, .6, t), o = k++ * 3, x = E1.x * cb + E2.x * sb * flat, y = E1.y * cb + E2.y * sb * flat, z = E1.z * cb + E2.z * sb * flat, m = mlen * t - L * .024 * smooth(.14, 0, t); P[o] = ax.x * m + x * w + n.x * cy; P[o + 1] = ax.y * m + y * w + n.y * cy; P[o + 2] = ax.z * m + z * w + n.z * cy; const nx = x - ax.x * dw, ny = y - ax.y * dw, nz = z - ax.z * dw, q = hypot(nx, ny, nz) || 1; NN[o] = nx / q; NN[o + 1] = ny / q; NN[o + 2] = nz / q; } }
    k = this.kE; const re = L * .0235 * hide; for (let s = 0; s < 2; s++) { const sg = s ? -1 : 1, out = V().copy(E1).multiplyScalar(sg * .84).addScaledVector(E2, .46).addScaledVector(ax, .05).normalize(), ce = V().copy(ax).multiplyScalar(mlen * .15).addScaledVector(E1, sg * L * .047).addScaledVector(E2, L * .043), lv = V().copy(UP).addScaledVector(out, -out.y).normalize(), hz = V().crossVectors(lv, out); for (let r = 0; r < ER; r++) for (let i = 0; i <= EQ; i++) { const a = r / (ER - 1), b = i / EQ * 2 * PI, ph = a * 1.75, sn = S(ph), cs = C(ph), x = C(b) * sn, y = S(b) * sn, o = k++ * 3; NN[o] = hz.x * x + lv.x * y + out.x * cs; NN[o + 1] = hz.y * x + lv.y * y + out.y * cs; NN[o + 2] = hz.z * x + lv.z * y + out.z * cs; P[o] = ce.x + NN[o] * re; P[o + 1] = ce.y + NN[o + 1] * re; P[o + 2] = ce.z + NN[o + 2] * re; } }
    this.fresh = false; this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
  #thick(t) { return this.L * (t < .02 ? .12 : t < .06 ? .9 : 1) * (.0325 * (1 - t) ** .95 + .0016) * (1 + .2 * smooth(.12, 0, t)); }
}
const on01 = o => (o.jet < .5 ? 1 - o.jet * 2 : 0);
