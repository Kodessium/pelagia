// The player: swimming dynamics, breach ballistics, bite, and the high-detail body.
import * as THREE from 'three/webgpu';
import { SPECIES } from '../data/species.js';
import { CreatureBatch } from '../life/creatures.js';
import { clamp, damp, lerp, smooth } from '../core/noise.js';
export class Shark {
  constructor(scene, key) { this.scene = scene; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.f = new THREE.Vector3(0, 0, -1); this.head = new THREE.Vector3(); this.set(key); }
  set(key) { this.batch?.dispose(); this.key = key; this.sp = { ...SPECIES[key] }; const p = this.sp.play; this.L = this.sp.L; this.max = p.speed; this.power = p.bite; this.endur = p.stamina; this.senseK = p.sense ?? 1; this.batch = new CreatureBatch(this.scene, this.sp, 1, { hero: true }); this.reset(); }
  reset() { this.yaw = 0; this.pitch = 0; this.roll = 0; this.yv = 0; this.pv = 0; this.bend = 0; this.speed = 2; this.phase = 0; this.jaw = 0; this.biteT = 0; this.air = false; this.airT = 0; this.stamina = 1; this.lunge = 0; this.vel.set(0, 0, 0); this.shake = 0; this.beat = 1; }
  forward(o = new THREE.Vector3()) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  startBite() { if (this.biteT > 0) return false; this.biteT = .62; this.lunge = 1; return true; }
  // w: { ground(x,z), exact(x,z), wave(x,z), current: Vector3, storm }
  update(dt, inp, w, steer = true) {
    const small = clamp(2.6 / this.L, .55, 1.6), cruise = this.max * .34, wantSprint = inp.sprint && this.stamina > .03 && !this.spent; if (this.stamina <= .03) this.spent = true; if (this.stamina > .22) this.spent = false;
    let th = steer ? (inp.fwd > 0 ? 1 : inp.fwd < 0 ? -.4 : .42) : .42, target = cruise * (inp.fwd < 0 ? .32 : th > .9 ? 1.15 : .72); if (wantSprint && steer) target = this.max; if (this.lunge > 0) target = Math.max(target, this.speed + 5) * 1.05;
    // Steering inertia: the body has to come round, so input goes to angular velocity.
    const sy = steer ? inp.yaw / Math.max(dt, .004) : 0, sp = steer ? inp.pitch / Math.max(dt, .004) : 0, lim = 2.7 * small, side = steer ? inp.side : 0;
    this.yv = damp(this.yv, clamp(sy, -lim * 1.6, lim * 1.6) + side * lim * .55, 9, dt); this.pv = damp(this.pv, clamp(sp, -lim * 1.2, lim * 1.2), 9, dt);
    const p = this.pos, wave = w.wave(p.x, p.z), wasAir = this.air, over = p.y - wave; // Only a real jump leaves the water: a fast shark at the surface rides through the crests instead of skipping over each one.
    this.air = wasAir ? over > this.L * .02 : over > this.L * .06 && this.vel.y > 2.4; if (!this.air && over > this.L * .06) { p.y += (wave + this.L * .06 - p.y) * (1 - Math.exp(-dt * 9)); this.vel.y = Math.min(this.vel.y, .6); if (this.pitch > .1 && !(inp.rise > 0 && wantSprint)) this.pitch = damp(this.pitch, .1, 3, dt); } const depth = wave - p.y;
    if (!this.air) {
      this.yaw -= this.yv * dt; this.pitch = clamp(this.pitch - this.pv * dt + (steer ? inp.rise : 0) * dt * 1.1, -1.45, 1.45);
      if (!inp.pitch && !inp.rise && Math.abs(this.pv) < .05) this.pitch = damp(this.pitch, clamp(this.pitch, -1.2, 1.2) * .96, .5, dt);
      this.speed = damp(this.speed, target, target > this.speed ? 1.5 : .75, dt); this.forward(this.f); const v = this.vel, k = 1 - Math.exp(-dt * 4.2); v.x += (this.f.x * this.speed - v.x) * k; v.y += (this.f.y * this.speed - v.y) * k; v.z += (this.f.z * this.speed - v.z) * k;
      if (depth < this.L * .16 && this.speed < cruise * 1.35 && this.pitch > -.1) { this.pitch = damp(this.pitch, Math.min(this.pitch, .05), 3, dt); v.y = damp(v.y, (depth - this.L * .07) * 1.6, 5, dt); } // surface tension of a cruising shark: ride just under
      const orb = Math.exp(-Math.max(0, depth) * .16) * w.storm * 2.2; v.x += Math.sin(this.phase * .31 + p.z * .05) * orb * dt * 3; v.y += Math.cos(this.phase * .27 + p.x * .05) * orb * dt * 3;
      if (wasAir) { if (this.airT > .2) this.splash = { p: p.clone(), v: v.length(), t: this.airT }; this.speed = Math.min(this.speed, v.length()); this.airT = 0; }
    } else { this.vel.y -= 9.81 * dt; this.airT += dt; const v = this.vel, s = v.length(); const ty = Math.atan2(-v.x, -v.z), tp = Math.asin(clamp(v.y / Math.max(s, .1), -1, 1)); this.pitch = damp(this.pitch, tp, 1.7, dt); this.yaw -= this.yv * dt * .35; if (!wasAir) this.leap = { p: p.clone(), v: s }; void ty; this.forward(this.f); }
    p.addScaledVector(this.vel, dt).addScaledVector(w.current, this.air ? 0 : dt);
    // Seabed: slide along the slope, clearing it by the belly.
    const g = w.exact(p.x, p.z), clr = this.L * .13 + .15; if (p.y < g + clr) { const e = .8, nx = w.exact(p.x - e, p.z) - w.exact(p.x + e, p.z), nz = w.exact(p.x, p.z - e) - w.exact(p.x, p.z + e), l = Math.hypot(nx, 2 * e, nz), n = [nx / l, 2 * e / l, nz / l], vn = this.vel.x * n[0] + this.vel.y * n[1] + this.vel.z * n[2]; p.y = g + clr; if (vn < 0) { this.vel.x -= vn * n[0]; this.vel.y -= vn * n[1]; this.vel.z -= vn * n[2]; if (vn < -3) this.bump = -vn; } if (n[1] < .75) { p.x += n[0] * .06; p.z += n[2] * .06; } if (this.pitch < 0) this.pitch = damp(this.pitch, .06, 5, dt); }
    const sprinting = wantSprint && this.speed > cruise * 1.3; this.sprinting = sprinting; this.stamina = clamp(this.stamina + dt * (sprinting ? -.105 / this.endur : this.air ? 0 : .052 * this.endur * (this.speed < cruise ? 1.25 : 1)));
    this.beat = .55 + this.speed / this.max * (3.1 / Math.pow(this.L / 2.6, .45)) + (this.air ? 1.4 : 0); this.phase += dt * this.beat * 5.2; const amp = clamp(.42 + this.speed / this.max * .6 + this.lunge * .5, .3, 1.35);
    this.roll = damp(this.roll, clamp(-this.yv * .34 * (.5 + this.speed / this.max), -.95, .95), 3.6, dt); this.bend = damp(this.bend, clamp(this.yv * .42, -.9, .9), 5, dt);
    if (this.biteT > 0) this.biteT -= dt; this.lunge = Math.max(0, this.lunge - dt * 3.4); const q = 1 - this.biteT / .62; this.jaw = this.biteT > 0 ? (q < .38 ? smooth(0, .3, q) : 1 - smooth(.42, .72, q)) : damp(this.jaw, .055 + .025 * Math.sin(this.phase * .23), 8, dt); this.shake = Math.max(0, this.shake - dt * 1.8);
    this.depth = Math.max(0, wave - p.y); this.wave = wave; this.skim = this.air ? 0 : smooth(this.L * .42, this.L * .10, this.depth); this.amp = amp; this.head.copy(p).addScaledVector(this.f, this.L * .43);
  }
  draw(show) { const b = this.batch, p = this.pos, f = this.f; b.begin(); if (show) b.add(p.x, p.y, p.z, this.L, f.x, f.y, f.z, this.roll, this.phase, this.amp, this.bend, .5, 1, this.jaw + this.shake * .3, 1, 0); b.end(); }
}
