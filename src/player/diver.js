// The player as a scuba diver: hovers, fins, breathes and looks around freely. Tank, computer, camera and boat live in game/scuba.js.
import * as THREE from 'three/webgpu';
import { SPECIES } from '../data/species.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { sin, cos, exp, hypot, atan2, min, max, PI } = Math;
export class Diver {
  constructor(scene, key = 'diver') { this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.f = new THREE.Vector3(0, 0, -1); this.head = new THREE.Vector3(); this.set(key); }
  /** One ball in the middle: a diver who touches the reef is pushed off it, and the view stays where it was. */
  set(key) { this.key = key; this.sp = { ...SPECIES[key] }; const p = this.play = this.sp.play; this.kind = p.kind; this.ride = 0; this.eye = [0, 0]; this.snout = .08; this.L = this.sp.L; this.max = p.speed; this.power = 0; this.endur = p.stamina; this.senseK = 0; this.trunk = .16; this.chain = [{ x: 0, y: 0, z: 0, r: .25, k: 1 }]; this.reset(); }
  free() {}
  reset() { this.yaw = this.pitch = this.roll = this.yv = this.pv = this.ly = this.lp = this.bend = this.speed = this.phase = this.grip = this.twist = this.lift = this.jaw = this.biteT = this.airT = this.lunge = this.shake = this.zoom = this.auto = this.effort = this.br = 0; this.nose = this.over = null; this.air = this.top = false; this.stamina = this.beat = 1; this.amp = .3; this.lie = 1.4; this.limit = 1e9; this.vel.set(0, 0, 0); this.puff = ''; this.lungs = true; }
  forward(o = new THREE.Vector3()) { const c = cos(this.pitch); return o.set(-sin(this.yaw) * c, sin(this.pitch), -cos(this.yaw) * c); }
  startBite() { return false; }
  update(dt, inp, w, steer = true) {
    const p = this.pos, v = this.vel, q = 1 - exp(-dt * 26), z = 1 - .74 * this.zoom; if (steer) { this.ly += inp.yaw * z; this.lp += inp.pitch * z; } const dy = this.ly * q, dp = this.lp * q; this.ly -= dy; this.lp -= dp; this.yaw -= dy; this.pitch = clamp(this.pitch - dp, -1.5, 1.5); this.yv = damp(this.yv, dy / max(dt, .004), 8, dt); this.pv = damp(this.pv, dp / max(dt, .004), 8, dt);
    if (this.stamina <= .03) this.spent = true; if (this.stamina > .3) this.spent = false; const fwd = this.auto || (steer ? clamp(inp.fwd, -1, 1) : 0), side = steer ? clamp(inp.side, -1, 1) : 0, rise = steer ? clamp(inp.rise, -1, 1) : 0, fast = steer && inp.sprint && !this.spent && (fwd > 0 || rise > 0); this.auto = 0; this.forward(this.f);
    let wave = w.wave(p.x, p.z), depth = wave - p.y; const down = rise < 0 || (fwd > 0 && this.pitch < -.3), top = this.top = depth < .5 && !down, sp = fast ? this.max : this.max * .58, f = this.f, l = hypot(f.x, f.z) || 1, a = fwd * sp * (fwd < 0 ? .5 : 1), b = side * sp * .62, n = Math.abs(fwd) + Math.abs(side) > 1 ? .78 : 1; let tx = (top ? f.x / l : f.x) * a * n + cos(this.yaw) * b * n, ty = top ? 0 : f.y * a * n + rise * (fast ? 1.7 : .85), tz = (top ? f.z / l : f.z) * a * n - sin(this.yaw) * b * n;
    if (ty > .97 && !fast) ty = .97; /* only a hurry is dangerous on the way up */
    // floating at the surface with the eyes just out of the water, or hovering on the breath below it
    if (top) ty = clamp((depth + .15) * 2.6, -1.2, 1.2); else { ty += cos(this.br * 2 * PI) * .035; const over = p.y + this.limit; if (over < 1.4) { ty = max(ty, ty * smooth(-.4, 1.4, over)); if (over < -.4) ty += .45; } }
    const k = 1 - exp(-dt * (top ? 3.4 : fwd || side || rise ? 2.3 : 1.15)); v.x += (tx - v.x) * k; v.y += (ty - v.y) * k; v.z += (tz - v.z) * k; const orb = exp(-max(0, depth) * .22) * w.storm * 1.3; v.x += sin(this.phase * .31 + p.z * .05) * orb * dt * 3; v.y += cos(this.phase * .27 + p.x * .05) * orb * dt * 3 * (top ? 0 : 1);
    p.addScaledVector(v, dt).addScaledVector(w.current, dt * .45); w.touch.solve(this, dt); wave = w.wave(p.x, p.z); if (p.y > wave + .22) { p.y = wave + .22; v.y = min(v.y, 0); }
    this.speed = v.length(); this.sprinting = fast && this.speed > this.max * .55; this.stamina = clamp(this.stamina + dt * (this.sprinting ? -.085 / this.endur : .05 * this.endur)); this.effort = damp(this.effort, this.sprinting ? 1 : this.speed > .5 ? .42 : .08, 1.2, dt);
    // a breath in, a breath out; faster with effort
    const was = this.br; this.br += dt / (5.2 - 2.7 * this.effort); if (this.br >= 1) { this.br -= 1; this.puff = 'in'; } else if (was < .42 && this.br >= .42) this.puff = 'out';
    this.phase += dt * (1.3 + this.speed * 1.9); this.amp = damp(this.amp, .12 + .42 * min(1, this.speed / this.max), 3, dt); this.roll = damp(this.roll, clamp(-side * .06 - this.yv * .035, -.11, .11), 3.6, dt); this.shake = max(0, this.shake - dt * 1.8); this.depth = max(0, wave - p.y); this.wave = wave; this.skim = top ? .5 : 0; this.head.copy(p).addScaledVector(this.f, this.L * this.snout);
    this.lie = damp(this.lie, top ? .22 : clamp(PI / 2 - atan2(v.y, hypot(v.x, v.z) + .9), .75, 2.3), 2.2, dt); this.course = this.course === undefined ? this.yaw : this.course + atan2(sin(this.yaw - this.course), cos(this.yaw - this.course)) * (1 - exp(-dt * 3));
  }
  /** Nothing to do here: the body is one of the people, see body(). */
  draw() {}
  /** Lies in the water the way it swims, or hangs upright at the surface. */
  body(crowd, dt, d) { if (!crowd.ready) return; this.who ??= Object.assign(crowd.cast('diver'), { h: 1 }); const a = this.lie, hx = -sin(this.course ?? this.yaw), hz = -cos(this.course ?? this.yaw), s = sin(a), c = cos(a), p = this.pos; crowd.add(this.who, p.x - hx * s * .7, p.y - c * .7, p.z - hz * s * .7, 0, 0, 1, 0, dt, 0, null, d, [hx * s, c, hz * s], { pose: a > .7 ? 'fin' : 'tread', z: [hx * c, -s, hz * c], k: .5 }); }
}
