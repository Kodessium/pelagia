// The water behind the menus, and one animal swimming in it: the same models, skins and light as in the game.
import * as THREE from 'three/webgpu';
import { Fn, uniform, vec2, vec3, vec4, float, screenUV, texture, mix, smoothstep, pow, sin, max, renderOutput, pass, length } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { U, WATER, tex, hulls, plights } from '../world/optics.js';
import { CreatureBatch, dropSkin, refine } from '../life/creatures.js';
import { SPECIES } from '../data/species.js';
import { People } from '../world/people.js';
import { Octopus } from '../player/octopus.js';
import { clamp, damp } from '../core/noise.js';
const { sin: S, cos: C, PI } = Math, D = PI / 180, v3 = (x, y, z) => new THREE.Vector3(x, y, z), Y0 = -4;
const T = uniform(0), LIT = uniform(1), ASP = uniform(1.6);
// Clear tropical water at mid-morning, a few metres down. The game's own values are put back after every picture.
const LOOK = { kd: v3(...WATER.I.kd), c: v3(...WATER.I.c), b: v3(...WATER.I.b), sunDir: v3(-.42, .80, .43).normalize(), sunDirW: v3(-.31, .89, .32).normalize(), sun: v3(5.4, 5.1, 4.5), sky: v3(.5, .7, .84), down: v3(4.3, 4.2, 4), bounce: v3(.32, .34, .3), caustic: .75, scoto: 0, sense: 0, echoK: 0, storm: 0 };
const IDLE = { fwd: 0, side: 0, rise: 0, yaw: 0, pitch: 0 };
export class Portrait {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, .01, 400); this.yaw = -.5; this.spin = .22; this.box = { x: .5, y: .5, w: .6, h: .6 }; this.ph = 0; this.fade = 0; this.zoom = 1;
    this.scene.backgroundNode = Fn(() => { const s = screenUV, p = s.sub(vec2(.60, -.12)).mul(vec2(ASP, 1)), up = smoothstep(1.35, .0, length(p)), a = p.x.div(max(p.y.add(.55), .1)); const n = texture(tex.noise, vec2(a.mul(.34).add(T.mul(.006)), T.mul(.004))).level(2).r.mul(texture(tex.noise, vec2(a.mul(.9).sub(T.mul(.009)), .37)).level(1).r); const ray = smoothstep(.17, .42, n).mul(smoothstep(1.15, .1, p.y)).mul(up); return vec4(mix(vec3(.0024, .0125, .0185), vec3(.012, .105, .135), pow(up, 1.7)).add(vec3(.03, .13, .15).mul(ray).mul(.55)).mul(LIT), 1); })(); void sin; void float;
    this.rp = new THREE.RenderPipeline(renderer); this.rp.outputColorTransform = false; this.rp.outputNode = fxaa(renderOutput(pass(this.scene, this.cam)));
  }
  /** Shows a species; null leaves only the water. hero uses the player's own close-up model. */
  set(key, { hero = false, size = 1 } = {}) {
    if (this.key === key && this.hero === hero) return; this.batch?.dispose(); if (this.sp && !this.hero) dropSkin(this.sp, true); this.batch = null; this.oct?.free(); this.oct = null; this.key = key; this.hero = hero; this.fade = 0; this.sp = null; if (this.man) { this.man = null; this.folk.begin(); this.folk.end(); } if (!key) return;
    if (SPECIES[key].play?.tank) { this.folk ??= new People(this.scene, 2, 99); this.man = { who: null }; this.L = size; this.dim = { w: .75, h: .72, l: 2.35, cy: 0, cz: -.2 }; this.up = false; this.el = 9; this.yaw = -.62; this.zoom = 1; return; }
    if (hero && SPECIES[key].play?.kind === 'octo') { const o = this.oct = new Octopus(this.scene, key), L = this.L = o.L = o.sp.L * size, y = Y0 - L * .12, n = { x: 0, y: 1, z: 0 }; o.pos.set(0, y + L * .1, 0); this.still = { wave: () => 1e3, exact: () => y, storm: 0, current: v3(0, 0, 0), touch: { hits: [], solve() {}, floor: () => ({ y, n, m: [.5, .3], hit: true, e: null }) } }; this.dim = { w: 1.02, h: .5, l: 1.02, cy: 0, cz: 0 }; this.up = false; this.el = 17; this.yaw = -.62; this.zoom = 1; return; }
    const sp = this.sp = { ...SPECIES[key] }; this.batch = new CreatureBatch(this.scene, sp, 1, { hero, quick: true, fine: true }); const mine = this.batch; if (mine.quick) setTimeout(() => refine(mine, () => this.batch === mine), 260); this.batch.near = 1e9; this.L = sp.L * size; const p = this.batch.lods[0].g.attributes.position.array, b = [9, -9, 9, -9, 9, -9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { b[k * 2] = Math.min(b[k * 2], p[i + k]); b[k * 2 + 1] = Math.max(b[k * 2 + 1], p[i + k]); }
    const [w, h, l] = [b[1] - b[0], b[3] - b[2], b[5] - b[4]]; this.dim = { w, h, l, cy: (b[2] + b[3]) / 2, cz: (b[4] + b[5]) / 2 }; this.up = sp.an.m === 'jelly'; this.el = this.up ? 4 : sp.an.m === 'crab' ? 26 : sp.b === 'flat' || /Ray$/.test(key) || (w > h * 2.1 && w > l * .55) ? 32 : 7; this.yaw = this.up ? 0 : -.62; this.zoom = 1;
  }
  drag(dx, dy = 0) { this.yaw += dx * .009; this.spin = 0; this.el = clamp(this.el + dy * .25, -35, 70); this.rest = 5; }
  render(dt) {
    dt = Math.min(dt, .05); T.value += dt; this.fade = damp(this.fade, 1, 5, dt); const w = innerWidth, h = innerHeight, c = this.cam, B = this.box; ASP.value = w / h; c.aspect = w / h; if ((this.rest = (this.rest ?? 0) - dt) < 0) this.spin = damp(this.spin, .22, 1, dt);
    if (this.man && this.folk.ready) { const a = this.yaw + this.spin * dt + PI / 2, F = this.folk, u = U.time.value; U.time.value = T.value; this.man.who ??= Object.assign(F.cast('diver'), { h: 1 }); F.begin(); F.add(this.man.who, S(a) * .2, Y0, C(a) * .2, 0, 0, 1, 0, dt, 0, null, 1, [S(a), .02, C(a)], { pose: 'fin', z: [S(a) * .02, -1, C(a) * .02], k: .5 }); F.end(); U.time.value = u; }
    if (this.oct) { const o = this.oct; o.hit = .5; o.update(dt, IDLE, this.still, false); o.pos.x = o.pos.z = 0; o.draw(); o.m.rotation.y = this.yaw + PI; }
    if (this.batch || this.man || this.oct) {
      const sp = this.sp ?? { an: {} }, d = this.dim, L = this.L, e = this.el * D; this.yaw += this.spin * dt; this.ph += dt * PI * 2 * (sp.an.m === 'crab' ? .35 : clamp(.62 / Math.pow(L, .42), .16, 1.7)) * (sp.an.m === 'jelly' ? .5 : 1); const y = this.yaw, fx = this.up ? S(y) * .06 : S(y + PI / 2), fy = this.up ? 1 : .0, fz = this.up ? C(y) * .06 : C(y + PI / 2), m = Math.hypot(fx, fy, fz);
      if (this.batch) { this.batch.begin(); this.batch.add(-fx / m * d.cz * L, Y0 - (this.up ? d.cz : d.cy) * L, -fz / m * d.cz * L, L, fx / m, fy / m, fz / m, 0, this.ph, sp.an.m === 'crab' ? .35 : .55, 0, .5, .35, 0, 1, 0); this.batch.end(); }
      // fit the animal's own outline into the free part of the screen
      const flat = Math.max(d.l, d.w), wide = this.up ? d.w : Math.max(flat * .97, d.h), tall = this.up ? d.l : d.h * C(e) + flat * Math.abs(S(e)), t = Math.tan(c.fov * D / 2), R = Math.max(wide * L / (2 * t * c.aspect * B.w), tall * L / (2 * t * B.h)) * 1.06 / this.zoom + flat * L * .32; c.position.set(0, Y0 + S(e) * R, C(e) * R); c.near = R * .05; c.far = R * 6; c.lookAt(0, Y0, 0);
    }
    c.setViewOffset(w, h, (.5 - B.x) * w, (.5 - B.y) * h, w, h); c.updateMatrixWorld(); LIT.value = 1;
    const keep = {}, hw = hulls.B.map(q => q.w), pw = plights.P.map(q => q.w); for (const k in LOOK) { const u = U[k]; keep[k] = u.value?.clone ? u.value.clone() : u.value; if (u.value?.copy) u.value.copy(LOOK[k]); else u.value = LOOK[k]; } const f = this.fade; U.sun.value.multiplyScalar(f); U.down.value.multiplyScalar(f); U.sky.value.multiplyScalar(f); hulls.B.forEach(q => { q.w = 0; }); plights.P.forEach(q => { q.w = 0; }); const ut = U.time.value; U.time.value = T.value;
    try { this.rp.render(); } finally { for (const k in keep) { const u = U[k]; if (u.value?.copy) u.value.copy(keep[k]); else u.value = keep[k]; } hulls.B.forEach((q, i) => { q.w = hw[i]; }); plights.P.forEach((q, i) => { q.w = pw[i]; }); U.time.value = ut; }
  }
}
