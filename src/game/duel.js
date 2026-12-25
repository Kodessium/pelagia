// Sperm whale against giant squid. The squid wraps its arms round the head of the whale and hangs on: every bite, hard turn and metre
// upward loosens it, and every few seconds its suckers cost skin and breath.
import * as THREE from 'three/webgpu';
import { K } from '../world/fx.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { sin, cos, hypot, max, min, random: rnd, abs, exp } = Math, rr = (a, b) => a + (b - a) * rnd(), V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), R = V(), U = V(), H = V(), D = V();
const LONG = 30; // seconds a squid can hold on
export class Duel {
  constructor(g) { this.g = g; this.on = false; }
  clear() { if (this.a) this.a.held = 0; this.on = false; this.a = null; }
  get peril() { const a = this.a; return this.on ? { x: a.x, y: a.y, z: a.z, d: 0, n: 'Giant squid', L: a.L, hp: a.hp, foe: true, tag: 'holding on to your head' } : null; }
  begin(a, q) { if (this.on || this.cool > this.g.time || !q.list.includes(a)) return false; this.a = a; this.q = q; this.on = true; this.t = 0; this.grip = 1; this.sq = 2; this.y0 = this.g.shark.pos.y; this.yaw = this.g.shark.yaw; a.held = 1; a.hp = max(a.hp, .55); a.run = 0; this.hits = 0; this.g.emit('duel', { a }); this.g.sound('squid', a.x, a.y, a.z, 1); return true; }
  /** The jaws close on an arm. */
  bite() {
    const g = this.g, s = g.shark, a = this.a, m = s.head; a.hp -= .13 * clamp(s.power, .7, 1.4) * rr(.85, 1.2) / (a.tough ?? 1); this.grip -= .13; this.hits++; s.shake = 1; this.kick = 1; g.sound('crunch', m.x, m.y, m.z, 1); g.fx.burst(K.ink, m.x, m.y, m.z, 7, { spread: .5, jit: .5, size: .35, life: 5 }); g.fx.burst(K.blood, m.x, m.y, m.z, 8, { spread: .4, jit: .4, size: .2, life: 5 }); g.fed(3); if (a.hp <= 0) this.#win();
  }
  #win() { const g = this.g, a = this.a, T = g.save.p.stats; this.on = false; this.cool = g.time + 4; a.held = 0; g.fauna.slay(a, this.q, g.W); T.squid++; T.kills++; T.hits++; T.prey.giantSquid = (T.prey.giantSquid ?? 0) + 1; if (a.L > (T.big?.L ?? 0)) T.big = { key: 'giantSquid', L: a.L }; g.surv.kills++; g.gain(180, 'Giant squid'); g.fx.burst(K.ink, a.x, a.y, a.z, 16, { spread: 1.4, jit: .8, size: .42, life: 4 }); g.audio?.chime('done'); g.emit('duelEnd', { why: 'won', L: a.L }); g.emit('bite', { hit: true, kill: true, n: 1, sp: this.q.sp, a, g: this.q, size: a.L, x: a.x, y: a.y, z: a.z, food: 0 }); this.a = null; }
  #loose(why) { const g = this.g, a = this.a, s = g.shark; this.on = false; this.cool = g.time + 3.5; a.held = 0; a.v = 5; a.run = 5; a.alarm = 6; a.from = g.W.player; a.fx = -s.f.x; a.fy = -.5; a.fz = -s.f.z; const m = hypot(a.fx, a.fy, a.fz); a.fx /= m; a.fy /= m; a.fz /= m; a.tired = .55; g.fx.burst(K.ink, a.x, a.y, a.z, 24, { spread: 1, jit: 1, size: .5, life: 5 }); g.sound('rush', a.x, a.y, a.z, .8, a.L); g.emit('duelEnd', { why, L: a.L }); this.a = null; }
  update(dt) {
    if (!this.on || !dt) return; const g = this.g, s = g.shark, a = this.a, W = g.W; if (g.dead || !this.q.list.includes(a)) { this.clear(); return; } this.t += dt; const turn = abs(Math.atan2(sin(s.yaw - this.yaw), cos(s.yaw - this.yaw))) / dt; this.yaw = s.yaw; this.kick = damp(this.kick ?? 0, 0, 5, dt);
    this.grip -= dt * (.016 + min(1.4, turn) * .075 + smooth(4, 11, s.vel.length()) * .03 + max(0, s.vel.y) * .010); if (this.t > LONG) this.grip = 0;
    /* its arms end on the head, the rest trails back over the whale and waves about */
    R.crossVectors(s.f, UP).normalize(); U.crossVectors(R, s.f); H.copy(s.pos).addScaledVector(s.f, s.L * .40).addScaledVector(U, s.L * .075); const w = sin(this.t * 1.3), k = smooth(0, .8, this.t); D.copy(s.f).multiplyScalar(-.78).addScaledVector(U, .52 + .12 * cos(this.t * .9)).addScaledVector(R, w * (.38 + .3 * (1 - this.grip)) + this.kick * .5).normalize(); const r = 1 - exp(-dt * 7);
    a.fx += (D.x - a.fx) * r; a.fy += (D.y - a.fy) * r; a.fz += (D.z - a.fz) * r; const m = hypot(a.fx, a.fy, a.fz) || 1; a.fx /= m; a.fy /= m; a.fz /= m; const x = H.x + a.fx * a.L * .40, y = H.y + a.fy * a.L * .40, z = H.z + a.fz * a.L * .40, q = k < 1 ? 1 - exp(-dt * 9) : 1; a.x += (x - a.x) * q; a.y += (y - a.y) * q; a.z += (z - a.z) * q; a.v = s.vel.length(); a.ph += dt * (4 + 5 * this.kick); a.amp = 1.1; a.bend = w * .5; a.roll = sin(this.t * .7) * .4; a.jaw = .2; a.dp = 1;
    if ((this.sq -= dt) < 0) { this.sq = rr(2.6, 4); const v = g.surv; v.breath = max(0, v.breath - .022); s.shake = max(s.shake, .5); g.fx.burst(K.ink, H.x, H.y, H.z, 10, { spread: .8, jit: .5, size: .5, life: 6 }); g.fx.burst(K.bubble, H.x, H.y, H.z, 22, { spread: .6, jit: .6, size: .03, life: 3 }); g.sound('squid', H.x, H.y, H.z, .7); if (g.W.danger || window.TEST) g.hurt(.045, 'giantSquid', null, true); if (!this.on) return; }
    void W; if (this.grip <= 0) this.#loose(this.t > LONG ? 'time' : 'shaken');
  }
}
