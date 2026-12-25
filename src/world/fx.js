// Particles: marine snow and rain that wrap around the camera on the GPU, and a ring buffer of short-lived sprites
// (bubbles, spray, silt, blood, scales, vent smoke, whale blows, wake foam, ink).
import * as THREE from 'three/webgpu';
import { Fn, attribute, uniform, texture, uv, float, vec2, vec3, vec4, sin, cos, abs, max, min, mix, pow, exp, dot, normalize, smoothstep, fract, floor, length, select, positionGeometry, positionWorld, cameraPosition, varyingProperty, step, clamp, mod } from 'three/tsl';
import { U, tex, plights, coneOf, envRadiance, applyFog } from './optics.js';
import { P } from '../core/stage.js';
export const K = { bubble: 0, spray: 1, silt: 2, blood: 3, scale: 4, smoke: 5, blow: 6, foam: 7, ink: 8, sheet: 9 };
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g; };
export class FX {
  constructor(scene, { snow = 5200, cap = 3600, disp = null } = {}) {
    this.cap = cap; this.i = 0; this.uSnow = uniform(1); this.uGlow = uniform(0); this.uRain = uniform(0); this.uFall = uniform(new THREE.Vector3()); this.hi = 0; this.#snow(scene, snow); this.#rain(scene); this.#sprites(scene, disp);
  }
  #snow(scene, n) {
    const g = quad(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('iS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.blending = THREE.AdditiveBlending; m.fog = false; m.name = 'snow'; const S = attribute('iS', 'vec4'), vA = varyingProperty('vec4', 'sA'), B = 26;
    m.positionNode = Fn(() => {
      const o = S.xyz.mul(B).add(vec3(sin(U.time.mul(.21).add(S.w.mul(40))), U.time.mul(-.045), cos(U.time.mul(.17).add(S.w.mul(70)))).mul(vec3(.35, 1, .35))).add(this.uFall), c = cameraPosition, w = fract(o.sub(c).div(B)).sub(.5).mul(B).toVar(), d = length(w).toVar(), p = c.add(w).toVar();
      const big = step(.965, S.w), sz = mix(S.w.mul(.0032).add(.0016), float(.011), big), px = max(sz, d.mul(P.tan.y).mul(.0009)), E = envRadiance(vec3(0, 1, 0), max(p.y.negate(), .01));
      const lamp = vec3(0).toVar(); for (let i = 0; i < 3; i++) { const q = plights.pos.element(i), r = length(q.xyz.sub(p)); lamp.addAssign(plights.col.element(i).rgb.mul(coneOf(plights.col.element(i).w, q.xyz.sub(p).div(max(r, .01)))).mul(smoothstep(q.w, 0, r)).div(r.mul(r).mul(.08).add(1)).mul(step(.01, q.w))); }
      const bio = this.uGlow.mul(step(.93, fract(S.x.mul(37.7)))).mul(pow(max(sin(U.time.mul(S.y.mul(1.3).add(.4)).add(S.z.mul(90))), 0), 14));
      vA.assign(vec4(E.mul(.42).add(lamp.mul(.9)).mul(exp(U.c.mul(d).negate())).mul(smoothstep(B * .5, B * .28, d)).mul(smoothstep(.12, .7, d)).mul(sz.mul(sz).div(px.mul(px)).mul(.75).add(.25)).mul(this.uSnow).mul(step(p.y, U.lens.x)).add(vec3(.1, .75, 1).mul(bio).mul(smoothstep(B * .5, 2, d))), big));
      return p.add(P.right.mul(positionGeometry.x).add(P.up.mul(positionGeometry.y)).mul(px));
    })();
    m.colorNode = Fn(() => { const r = length(uv().sub(.5)).mul(2), n = texture(tex.noise, uv().mul(.31).add(vA.xy)).r; return vec4(vA.rgb.mul(smoothstep(1, mix(float(.1), float(.45), vA.w), r.add(vA.w.mul(n.sub(.5)).mul(.9)))), 1); })();
    const M = this.snow = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 20; scene.add(M);
  }
  #rain(scene) {
    const n = 2600, g = quad(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('iS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.fog = false; m.side = THREE.DoubleSide; m.name = 'rain'; const S = attribute('iS', 'vec4'), vA = varyingProperty('float', 'rA'), B = 30;
    m.positionNode = Fn(() => { const v = vec3(U.wind.x.mul(.5), -9.5, U.wind.y.mul(.5)), c = cameraPosition, w = fract(S.xyz.mul(B).add(v.mul(U.time.mul(S.w.mul(.3).add(.85)))).sub(c).div(B)).sub(.5).mul(B).toVar(), p = c.add(w).toVar(), d = length(w); vA.assign(smoothstep(15, 5, d).mul(smoothstep(.4, 1.5, d)).mul(step(U.lens.x, p.y)).mul(step(S.w, this.uRain))); return p.add(P.right.mul(positionGeometry.x.mul(.0045))).add(normalize(v).mul(positionGeometry.y.mul(.30))); })();
    m.colorNode = Fn(() => vec4(U.sky.mul(.9).add(.05), vA.mul(.32).mul(sin(uv().x.mul(3.14)))))(); const M = this.rain = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 21; M.visible = false; scene.add(M);
  }
  #sprites(scene, disp) {
    const g = quad(), at = this.at = ['pO', 'pV', 'pK'].map(k => { const t = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }); at[0].array.fill(-1e6); g.instanceCount = 0; this.g = g;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.side = THREE.DoubleSide; m.fog = false; m.name = 'sprites'; const O = attribute('pO', 'vec4'), V = attribute('pV', 'vec4'), Q = attribute('pK', 'vec4'), vK = varyingProperty('vec4', 'pvK');
    m.positionNode = Fn(() => {
      const t = max(U.time.sub(O.w), 0).toVar(), l = t.div(max(V.w, .01)).toVar(), k = Q.x, is = n => step(abs(k.sub(n)), .5), sz = Q.y.toVar(), p = O.xyz.toVar(), drag = float(1).sub(exp(t.mul(-2.2))).div(2.2);
      const air = is(K.spray).add(is(K.sheet)), bub = is(K.bubble), foam = is(K.foam), smoke = is(K.smoke);
      p.addAssign(mix(V.xyz.mul(drag), V.xyz.mul(t), air)); p.y.subAssign(air.mul(t.mul(t).mul(4.9)));
      p.y.addAssign(bub.mul(t.mul(sqrtApprox(sz).mul(1.5).add(.16)))); p.x.addAssign(bub.mul(sin(t.mul(6).add(Q.z.mul(50))).mul(.05).mul(min(t, 1)))); p.z.addAssign(bub.mul(cos(t.mul(5).add(Q.z.mul(80))).mul(.05).mul(min(t, 1))));
      p.y.addAssign(smoke.mul(t.mul(.85))); p.xz.addAssign(U.current.xz.mul(t).mul(float(1).sub(air).sub(foam).max(0)).mul(.6)); p.y.subAssign(is(K.scale).mul(t).mul(.12)); p.y.addAssign(is(K.blow).mul(t.mul(.5).sub(t.mul(t).mul(.28))));
      const grow = select(k.lessThan(1.5), float(1), select(abs(k.sub(K.scale)).lessThan(.5), float(1), mix(float(1), select(smoke.greaterThan(.5), float(7), float(3.6)), pow(min(l, 1), .6)))); sz.mulAssign(grow);
      const a0 = smoothstep(1, .55, l).mul(smoothstep(0, .05, l)), alive = step(l, 1).mul(step(0, t.sub(1e-4))); const d = length(cameraPosition.sub(p));
      const surf = U.lens.x.add(p.x.sub(cameraPosition.x).mul(U.lens.y)).add(p.z.sub(cameraPosition.z).mul(U.lens.z)); const wet = select(bub.greaterThan(.5), step(p.y, max(surf, -.02)), select(air.greaterThan(.5), step(-.25, p.y), float(1)));
      vK.assign(vec4(k, a0.mul(alive).mul(wet).mul(smoothstep(sz.mul(.5).add(.06), sz.mul(3.2).add(.45), d)), Q.z, l));
      const drop = is(K.spray), vn = V.xyz.sub(vec3(0, t.mul(9.81), 0)), vs = vec2(dot(vn, P.right), dot(vn, P.up)), sp = length(vs).add(1e-3), rot = Q.z.mul(6.28).add(foam.add(smoke).add(is(K.sheet).mul(9)).mul(t.mul(.05))), cr = mix(cos(rot), vs.x.div(sp), drop), sr = mix(sin(rot), vs.y.div(sp), drop), gx = positionGeometry.x.mul(float(1).add(drop.mul(min(sp.mul(.42), 3.2)))), q = vec2(gx.mul(cr).sub(positionGeometry.y.mul(sr)), gx.mul(sr).add(positionGeometry.y.mul(cr))).mul(sz).mul(alive); /* drops draw out along their flight */
      const bill = p.add(P.right.mul(q.x)).add(P.up.mul(q.y)), flat = vec3(p.x.add(q.x), p.y, p.z.add(q.y)).toVar(); if (disp) flat.y.assign(disp(flat.xz).y.add(.03)); return select(foam.greaterThan(.5), flat, bill);
    })();
    m.colorNode = Fn(() => {
      const k = vK.x, is = n => step(abs(k.sub(n)), .5), q = uv().sub(.5).mul(2), r = length(q).toVar(), n = texture(tex.noise, uv().mul(.42).add(vK.z.mul(7))).r, n2 = texture(tex.noise, uv().mul(1.3).add(vK.z.mul(3))).g, Pw = positionWorld, dep = Pw.y.negate(), E = envRadiance(vec3(0, 1, 0), dep).toVar(), S = U.sun.mul(exp(U.kd.mul(max(dep, 0)).negate())).mul(max(U.sunDir.y, 0));
      const cloud = smoothstep(1, .15, r.add(n.sub(.5).mul(1.1))).mul(n2.mul(.7).add(.5)).mul(smoothstep(1, .7, r)), ring = smoothstep(1, .92, r).mul(smoothstep(.45, .98, r).mul(.85).add(.07)).add(smoothstep(.24, 0, length(q.sub(vec2(-.35, .42)))).mul(.95));
      const c = E.mul(.9).add(S.mul(.25)).toVar(), a = float(0).toVar(); // bubble by default
      a.assign(is(K.bubble).mul(ring)); c.assign(mix(c, E.mul(1.0).add(S.mul(.55)), is(K.spray).add(is(K.blow)).add(is(K.foam)).add(is(K.sheet)))); { const w = texture(tex.noise, uv().mul(.55).add(vec2(vK.z.mul(9), vK.z.mul(23)))), rag = w.b.mul(.6).add(w.g.mul(.4)), th = vK.w.mul(.42).add(.26).add(r.mul(.20)); a.addAssign(is(K.sheet).mul(smoothstep(th, th.add(.13), rag)).mul(smoothstep(1, .55, r)).mul(.82)); c.mulAssign(mix(float(1), rag.mul(1.1).add(.45), is(K.sheet))); } a.addAssign(is(K.spray).mul(smoothstep(1, .2, r)).mul(.55)); a.addAssign(is(K.blow).mul(cloud).mul(.42)); const web = texture(tex.noise, Pw.xz.mul(.083).add(n.mul(.05))).b.mul(.62).add(texture(tex.noise, Pw.xz.mul(.29)).b.mul(.38)); a.addAssign(is(K.foam).mul(smoothstep(1, .35, r.add(n.sub(.5).mul(.9)))).mul(smoothstep(float(.18).add(vK.w.mul(.42)), float(.62).add(vK.w.mul(.30)), web)).mul(.72));
      c.assign(mix(c, vec3(.62, .54, .42).mul(E.add(S.mul(.4))), is(K.silt))); a.addAssign(is(K.silt).mul(cloud).mul(.34)); c.assign(mix(c, vec3(.42, .02, .015).mul(E.mul(1.5).add(S.mul(.6))), is(K.blood))); a.addAssign(is(K.blood).mul(cloud).mul(.6));
      const gl = pow(abs(sin(U.time.mul(9).add(vK.z.mul(100)))), 6); c.assign(mix(c, E.add(S).mul(gl.mul(2.4).add(.35)), is(K.scale))); a.addAssign(is(K.scale).mul(smoothstep(1, .6, max(abs(q.x), abs(q.y).mul(1.7)))));
      const lamp = vec3(0).toVar(); for (let i = 0; i < 3; i++) { const p = plights.pos.element(i), d = length(p.xyz.sub(Pw)); lamp.addAssign(plights.col.element(i).rgb.mul(coneOf(plights.col.element(i).w, p.xyz.sub(Pw).div(max(d, .01)))).mul(smoothstep(p.w, 0, d)).div(d.mul(d).mul(.06).add(1)).mul(step(.01, p.w))); }
      c.assign(mix(c, vec3(.035, .032, .03).mul(E.add(.02)).add(lamp.mul(.035)).add(vec3(.026, .030, .034).mul(U.scoto).mul(n2.mul(.9).add(.15))), is(K.smoke))); a.addAssign(is(K.smoke).mul(cloud).mul(.75)); c.assign(mix(c, vec3(.012, .01, .012).mul(E), is(K.ink))); a.addAssign(is(K.ink).mul(cloud).mul(.85));
      return vec4(applyFog(c, Pw), a.mul(vK.y).clamp(0, 1));
    })();
    const M = this.spr = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 12; scene.add(M);
  }
  // n sprites with random spread (m), base velocity, velocity jitter, size and life (s)
  burst(kind, x, y, z, n, { spread = .2, vx = 0, vy = 0, vz = 0, jit = .5, size = .05, sj = .6, life = 2, delay = 0 } = {}) {
    const [A, B, C] = this.at.map(a => a.array), T = U.time.value, r = () => Math.random() - .5;
    for (let j = 0; j < n; j++) { const i = this.i, k = i * 4; this.i = (i + 1) % this.cap; this.hi = Math.max(this.hi, i + 1); A[k] = x + r() * spread * 2; A[k + 1] = y + r() * spread * (kind === K.foam ? 0 : 2); A[k + 2] = z + r() * spread * 2; A[k + 3] = T + Math.random() * delay; const u = r(), v = r(), w = r(); B[k] = vx + u * jit * 2; B[k + 1] = vy + v * jit * 2; B[k + 2] = vz + w * jit * 2; B[k + 3] = life * (.6 + Math.random() * .7); C[k] = kind; C[k + 1] = size * (1 - sj * .5 + Math.random() * sj); C[k + 2] = Math.random(); (this.dirty ??= new Set()).add(i >> 6); }
  }
  // A crown of water thrown outwards, a column in the middle, torn sheets between them. mist: how much fine haze hangs over it
  splash(x, y, z, v, L, mist = 1) {
    const e = Math.min(1.4, v * L / 22), n = Math.round(40 + e * 260), N = Math.round(5 + e * 7), q = Math.random() * 6; for (let i = 0; i < N; i++) { const a = q + i / N * 6.283 + (Math.random() - .5) * .4, c = Math.cos(a), d = Math.sin(a), k = .7 + Math.random() * .6, X = x + c * L * .15, Z = z + d * L * .15, o = v * .27 * k, u = v * .42 * k; this.burst(K.spray, X, y + .05, Z, Math.round(n * .7 / N), { spread: L * .05, vx: c * o, vz: d * o, vy: u, jit: v * .15, size: .008 + e * .009, life: 1.7 }); this.burst(K.sheet, X, y + .05, Z, e > .5 ? 2 : 1, { spread: L * .05, vx: c * o * .8, vz: d * o * .8, vy: u * .8, jit: v * .09, size: .05 + e * .11, sj: 1, life: .8 + e * .35 }); }
    this.burst(K.spray, x, y + .05, z, Math.round(n * .4), { spread: L * .10, vy: v * .56, jit: v * .20, size: .008 + e * .009, life: 1.9 }); this.burst(K.sheet, x, y + .05, z, Math.round(1 + e * 4), { spread: L * .08, vy: v * .46, jit: v * .14, size: .05 + e * .10, sj: 1, life: .8 + e * .4 });
    if (mist) this.burst(K.blow, x, y + .15, z, Math.round((1 + e * 3) * mist), { spread: L * .40, vy: v * .13, jit: v * .08, size: .16 + e * .34, life: 1.0 + e * .6, delay: .25 }); this.burst(K.foam, x, y, z, Math.round(4 + e * 12), { spread: L * .4, size: .5 + e * 1.2, life: 7 }); this.burst(K.bubble, x, y - L * .1, z, Math.round(30 + e * 130), { spread: L * .22, vy: -v * .35, jit: v * .2, size: .02 + e * .015, sj: 1, life: 2.6 });
  }
  shift(dx, dz) { const a = this.at[0].array; for (let i = 0; i < this.cap; i++) { a[i * 4] += dx; a[i * 4 + 2] += dz; } this.at[0].clearUpdateRanges(); this.at[0].needsUpdate = true; this.uFall.value.x -= dx; this.uFall.value.z -= dz; }
  update(dt, camY) {
    const c = U.current.value, f = this.uFall.value; f.x += c.x * dt * .8; f.z += c.z * dt * .8; this.g.instanceCount = this.hi; this.snow.visible = camY < 1; this.rain.visible = this.uRain.value > .01 && camY > -3;
    if (this.dirty) { for (const a of this.at) { a.clearUpdateRanges(); for (const b of this.dirty) a.addUpdateRange(b * 256, Math.min(256, this.cap * 4 - b * 256)); a.needsUpdate = true; } this.dirty = null; }
  }
}
function sqrtApprox(x) { return pow(max(x, 1e-4), .5); }
