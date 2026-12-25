// Taking people: off the edge of a deck in a leap, or out of the water. A leap that connects is filmed from outside in slow motion.
import * as THREE from 'three/webgpu';
import { K } from '../world/fx.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { sin, cos, acos, hypot, sqrt, abs, max, min, sign, atan2, exp, random: rnd } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), R = V(), U = V(), J = V(), T = V(), C = V(), RAY = new THREE.Raycaster(), HIT = [], SOLID = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); let H = null;
export class Grab {
  constructor(g) { this.g = g; this.hold = null; this.film = null; this.want = 0; this.slow = 1; }
  clear() { if (this.hold) this.hold.p.lean = null; this.hold = null; this.#cut(); this.slow = 1; const s = this.g.shark; if (s) { s.grip = s.twist = s.lift = 0; s.nose = s.over = null; } }
  /** Where the jaws close. */
  #jaw(s, o) { R.crossVectors(s.f, UP).normalize(); U.crossVectors(R, s.f); return o.copy(s.pos).addScaledVector(s.f, s.L * .455).addScaledVector(U, -s.L * .035); }
  /** The player bit under water: anyone within reach? Small sharks wound, large ones hold on. */
  bite(m) {
    const g = this.g, s = g.shark, t = g.vessels.folk(m, .16 * s.L + .55); if (!t || t.kind === 'deck' || (t.x - s.pos.x) * s.f.x + (t.y - s.pos.y) * s.f.y + (t.z - s.pos.z) * s.f.z < 0) return false;
    if (s.L >= 2) { this.#aim(t, .3, false); return true; }
    if (!t.p.bit) { t.p.bit = 1; g.emit('person', { v: t.v, kind: t.kind, wound: true }); } g.vessels.scare(t.v); g.sound('crunch', t.x, t.y, t.z, .7); g.fx.burst(K.blood, t.x, t.y, t.z, 6, { spread: .15, jit: .3, size: .12, life: 5 }); s.shake = .5; return true;
  }
  /** Before the shark moves: does the leap bring the open mouth to somebody? Nobody comes to the shark; a leap that falls short misses. */
  seek(real) {
    const g = this.g, s = g.shark; this.want -= real; if (this.hold || g.dead || s.L < 2 || s.kind === 'sperm' || s.kind === 'octo') return; const v = s.vel, V0 = v.length(), L = s.L, eager = this.want > 0; this.#jaw(s, J); if (!s.air && !(eager && v.y > 2.6 && V0 > 5 && J.y > s.wave - .25)) return; /* a leap begins when the snout breaks the surface */
    const near = g.vessels.within(J, 11); let b = null;
    if (!s.air || s.airT < .3) for (const c of near) { // across the boat: the body has to be up level with the person when the mouth gets there, and carry on over the far side
      const dx = c.x - s.pos.x, dz = c.z - s.pos.z, l = hypot(dx, dz) || 1, d = { x: dx / l, z: dz / l }, o = []; if (d.x * s.f.x + d.z * s.f.z < .45 * hypot(s.f.x, s.f.z)) continue; this.#seat(c, d, L, T); for (let a = .28; a < 1.15; a += .04) { const x = (T.x - s.pos.x) / a, y = (T.y - s.pos.y) / a + 4.905 * a, z = (T.z - s.pos.z) / a, n = hypot(x, y, z), k = (x * v.x + y * v.y + z * v.z) / (n * V0); if (eager ? n < V0 * 1.15 + .5 && k > .70 : abs(n - V0) < V0 * .08 && k > .985) o.push({ a, x, y: y - 9.81 * a, z, q: 1 - k + abs(n / V0 - 1) * .4 }); }
      o.sort((p, q) => p.q - q.q); for (const p of o.slice(0, 4)) { if (b && p.q > b.q) break; const over = this.#plan(c.v, T, d, p, s); if (over) { b = { c, a: p.a, over, d, q: p.q }; break; } }
    }
    if (!b && s.air) for (const c of near) { // up to the rail and back
      const e = c.e, slack = eager ? .6 + L * .18 : .25 + L * .05; if (e.inset > .12 + L * .24 || (s.pos.x - c.v.x) * e.nx + (s.pos.z - c.v.z) * e.nz < e.half + L * .04) continue; T.set(c.x - J.x, c.y - J.y, c.z - J.z); const far = T.length(); if (T.dot(s.f) < far * .5) continue;
      for (let a = .06; a < .95; a += .04) { const q = hypot(T.x - v.x * a, max(0, abs(T.y - (v.y * a - 4.905 * a * a)) - c.up), T.z - v.z * a); if (q < slack && q / a < 5.5 && (!b || q + a < b.q)) b = { c, a, q: q + a }; }
    }
    if (b) this.#aim(b.c, b.a, true, b.over, b.d); else if (s.air && s.airT < .05) this.#free(s);
  }
  // Where the middle of the body has to be when the mouth closes, coming in almost level.
  #seat(P, d, L, o) { return o.set(P.x - d.x * L * .445, P.y + .12 - L * .06, P.z - d.z * L * .445); }
  // Which way the leap goes on after the catch: straight ahead if it can, else turned, faster or higher, as little as possible. Null if the boat is too high or too wide. p: middle of the body, vel: its speed at the catch.
  #plan(v, p, d, vel, s) {
    const V1 = hypot(vel.x, vel.z), r = s.trunk * s.L * .75; for (const up of [0, .8, 1.6, 2.4, 3.2]) for (const k of [1, 1.2, 1.5]) for (const w of [0, .3, -.3, .6, -.6]) { const c = cos(w), q = sin(w), x = d.x * c + d.z * q, z = d.z * c - d.x * q, h = clamp(V1 * k, 3.6, 8.5), y = max(vel.y, up); U.set(x * h, y, z * h); if (this.g.vessels.clears(v, p, U, s.L, r) === 1) return { x: x * h, y, z: z * h }; } return null;
  }
  // A leap at a boat with nobody in its way: it either clears the boat or meets its side, but never ends on the deck.
  #free(s) { const b = this.g.vessels.near(s.pos.x, s.pos.z, 40); if (!b || b.t.big) return; for (const up of [0, .8, 1.6]) for (const k of [1, 1.12]) { C.set(s.vel.x * k, s.vel.y + up, s.vel.z * k); const c = this.g.vessels.clears(b, s.pos, C, s.L, s.trunk * s.L * .8); if (!c && !up) return; if (c === 1) { s.vel.copy(C); s.over = b; return; } } }
  #aim(t, T0, leap, over = null, d = null) {
    const g = this.g, s = g.shark; this.hold = { v: t.v, e: t.e, t: 0, on: 0, leap, kind: t.kind, p: t.p, P: V(t.x, t.y, t.z), off: V(), who: null, reach: T0, over, d, up: t.up ?? 0, yaw: 0, Y: V(0, 1, 0), Z: V(), k: 1, tw: rnd() < .5 ? -1 : 1 }; s.grip = 1; s.biteT = 0;
    if (leap) { s.lift = 1; s.over = over ? t.v : null; g.vessels.scare(t.v); this.film = { n: -1, t: 0, slow: .16, p: V(), look: V(t.x, t.y, t.z), fov: 40, side: rnd() < .5 ? -1 : 1 }; this.#next(s, this.hold); }
  }
  #miss(s) { this.hold.p.lean = null; this.hold = null; s.grip = s.twist = s.lift = 0; s.nose = null; s.startBite(); this.#cut(); }
  // Outward from the boat's middle, across the edge the person stands at.
  #out(h, o) { return (o.x - h.v.x) * h.e.nx + (o.z - h.v.z) * h.e.nz; }
  // The mouth stays open and the whole shark steers for the person, who only flinches. Its body stays beside the boat; just the head comes over the rail.
  #reach(s, h, dt) {
    const left = h.reach - h.t; if (h.kind === 'deck') { this.g.vessels.stand(h.v, h.p, h.P); h.e = this.g.vessels.brink(h.v, h.p) ?? h.e; T.set(h.P.x - s.pos.x, 0, h.P.z - s.pos.z).normalize(); const k = clamp(h.t * 5) * .24; h.p.lean = [T.x * k, T.z * k]; } else h.P.set(h.p.x, h.p.y, h.p.z);
    T.copy(h.P); T.y += clamp(J.y - h.P.y, -h.up, h.up); T.sub(J); const d = T.length(); if (d < .16 + s.L * .045) { if (h.over) h.over = this.#plan(h.v, s.pos, h.d, s.vel, s) ?? h.over; this.#close(h, s); return; }
    C.copy(h.P).sub(s.pos); const y = atan2(-C.x, -C.z) - s.yaw; let p = atan2(C.y, hypot(C.x, C.z)); s.yaw += atan2(sin(y), cos(y)) * min(1, dt * 6);
    if (h.leap) { if (left < -.12 || !s.air) { this.#miss(s); return; } s.nose = h.over ? p : min(p, acos(clamp((h.e.inset + s.L * .13) / (s.L * .455), .2, .97))); const l = max(.05, left); if (h.over) this.#seat(h.P, h.d, s.L, T).sub(s.pos); T.multiplyScalar(1 / l); T.y += 4.905 * l; s.vel.lerp(T, 1 - exp(-dt * 12)); }
    else { if (left < -.25) { this.#miss(s); return; } s.pitch += (p - s.pitch) * min(1, dt * 6); s.pos.addScaledVector(T, min(1, (5 + s.L) * dt / d)); }
    s.forward(s.f);
  }
  // The leap ends at the rail: the shark hangs there for a moment, then drops back into the water beside the boat.
  #land(s, h) {
    if (h.over) { h.fly = true; return; }
    const e = h.e, n = s.vel.x * e.nx + s.vel.z * e.nz, g = this.g; if (n < .4) { s.vel.x += e.nx * (.4 - n); s.vel.z += e.nz * (.4 - n); } s.vel.y = clamp(s.vel.y, 1.3, 3); s.nose = s.pitch; h.out = e.half + s.L * .42 + .9; h.v.rol += e.side * min(.09, .5 * s.L / h.v.len * .3); g.sound('hull', J.x, h.v.y + .5, J.z, .55);
  }
  #guide(s, h, dt) {
    if (h.fly) { /* on across the boat in one arc; the planned speed comes in over the first moments */ const o = h.over, k = 1 - exp(-dt * 14); if (h.on < .22) { s.vel.x += (o.x - s.vel.x) * k; s.vel.z += (o.z - s.vel.z) * k; s.vel.y += (max(s.vel.y, o.y - 9.81 * h.on) - s.vel.y) * k; } const y = atan2(-s.vel.x, -s.vel.z) - s.yaw; s.yaw += atan2(sin(y), cos(y)) * min(1, dt * 5); s.twist = damp(s.twist, h.tw * .45, 2, dt); return; }
    const e = h.e, n = this.#out(h, s.pos), y = max(.05, s.pos.y - s.wave), left = max(.12, (s.vel.y + sqrt(max(0, s.vel.y ** 2 + 19.6 * y))) / 9.81), want = clamp((h.out - n) / left, -1, 9), vt = clamp(-s.vel.x * e.nz + s.vel.z * e.nx, -1.5, 1.5), k = 1 - exp(-dt * (3 + 9 * smooth(.05, .4, h.on)));
    s.vel.x += (want * e.nx - vt * e.nz - s.vel.x) * k; s.vel.z += (want * e.nz + vt * e.nx - s.vel.z) * k; s.twist = damp(s.twist, h.tw * 1.15 * smooth(.2, .6, h.on), 2, dt); if (s.nose !== null && this.#out(h, J) > e.half + .4) s.nose = null; /* head up until the jaws are clear of the rail */
  }
  /** The jaws have reached the person: from here on the person moves with the shark. */
  #close(h, s) {
    const g = this.g, p = h.p; h.on = 1e-3; p.lean = null; s.nose = null; h.yaw = h.kind === 'deck' ? p.yd ?? h.v.yaw + p.yaw : p.yaw ?? 0; h.Z.set(sin(h.yaw), 0, cos(h.yaw)); h.who = g.vessels.take(h); h.off.copy(h.P).sub(J); if (h.leap) this.#land(s, h); s.grip = .34; s.shake = h.leap ? .25 : .7; g.sound('crunch', J.x, J.y, J.z, .8); g.sound(h.kind === 'diver' ? 'exhale' : 'cry', J.x, J.y, J.z, 1); g.fx.burst(h.leap ? K.spray : K.bubble, J.x, J.y, J.z, 26, { spread: .3, jit: 1.6, size: h.leap ? .012 : .02, life: h.leap ? .8 : 2 });
    if (!h.leap) g.fx.burst(K.blood, J.x, J.y, J.z, 7, { spread: .25, jit: .3, size: .16, life: 6 }); g.emit('person', { v: h.v, kind: h.kind, leap: h.leap, role: p.s?.[4] ?? h.kind });
  }
  /** After the shark moved. */
  update(dt, real) {
    const g = this.g, s = g.shark, h = this.hold; if (h && dt) {
      h.t += dt; this.#jaw(s, J); if (!h.on) this.#reach(s, h, dt);
      if (h.on) {
        h.on += dt; this.#jaw(s, J); const k = smooth(0, .55, h.on); R.crossVectors(s.f, UP).normalize(); U.crossVectors(R, s.f); const c = cos(s.roll), q = sin(s.roll); T.copy(R).multiplyScalar(c).addScaledVector(U, q); C.copy(U).multiplyScalar(c).addScaledVector(R, -q); /* swept round until they lie across the jaws, limbs trailing */
        h.across ??= T.x * sin(h.yaw) + T.z * cos(h.yaw) > 0 ? -1 : 1; h.Y.set(0, 1, 0).lerp(T.multiplyScalar(h.across).addScaledVector(C, -.18).addScaledVector(s.f, -.22), k).normalize(); h.Z.lerp(C.multiplyScalar(-.55).add(s.f), min(1, dt * 5) * k).addScaledVector(h.Y, -h.Z.dot(h.Y)).normalize(); if (h.off.length() > .2) h.off.multiplyScalar(exp(-dt * 3)); h.P.copy(J).add(h.off); h.w = smooth(0, .3, h.on); h.k = damp(h.k, h.on > 2 ? .15 : 1, 1.2, dt);
        if (s.lift && s.vel.y < -.5) s.lift = 0; if (h.leap && s.air) this.#guide(s, h, dt); else if (s.twist) { s.twist = 0; s.nose = null; s.over = null; } if (!s.air && !s.lift && !h.wet) { h.wet = h.on; if (h.leap) g.fx.burst(K.blood, J.x, J.y - .4, J.z, 6, { spread: .3, jit: .3, size: .18, life: 6 }); }
        if (h.wet && rnd() < dt * 22) g.fx.burst(K.bubble, J.x, J.y, J.z, 3, { spread: .25, jit: .3, size: .018, life: 2.4 }); if (h.wet && h.on - h.wet > 2.8) this.#gone(s, h);
      }
    }
    this.#shoot(s, real); this.slow = damp(this.slow, this.film?.slow ?? 1, this.film ? 16 : 5, real);
    if (s.air && this.hold?.leap && rnd() < dt * 60) { const k = (rnd() - .5) * .8; g.fx.burst(K.spray, s.pos.x + s.f.x * k * s.L, s.pos.y + s.f.y * k * s.L - s.L * .05, s.pos.z + s.f.z * k * s.L, 2, { spread: s.L * .06, vy: -.6, jit: .7, size: .010, life: .9 }); }
  }
  #gone(s, h) { const g = this.g; g.fx.burst(K.blood, J.x, J.y, J.z, 14, { spread: .35, jit: .35, size: .3, life: 7 }); g.fx.burst(K.bubble, J.x, J.y, J.z, 60, { spread: .4, jit: .6, size: .025, life: 3 }); g.fauna.scent = { x: J.x, y: J.y, z: J.z, t: g.W.t }; g.sound('crunch', J.x, J.y, J.z, .6); s.grip = s.lift = 0; s.nose = s.over = null; s.shake = .6; g.fed(16); this.hold = null; }
  /** Draws whoever is in the jaws; called while the boats draw their crews. */
  draw(crowd, dt, cam) { const h = this.hold; if (!h?.on || !h.who || !crowd.ready) return; const d = hypot(h.P.x - cam.x, h.P.y - cam.y, h.P.z - cam.z); crowd.add(h.who, h.P.x, h.P.y, h.P.z, 0, 0, 1, 0, dt, 0, null, d, [h.Y.x, h.Y.y, h.Y.z], { pose: 'held', z: [h.Z.x, h.Z.y, h.Z.z], k: h.k, w: h.w }); }
  rebase(dx, dz) { for (const v of [this.hold?.P, this.film?.p, this.film?.look]) if (v) { v.x += dx; v.z += dz; } }

  // ---- the film: along the rail as the mouth arrives, the fall from the water, then the plunge from below
  #cut() { if (this.film) { this.film = null; this.g.rig.release(); } }
  // Finds a camera position over the water beside the boat from which nothing of the boat hides what matters. z0: where along the edge.
  #place(F, h, z0, L, marks, y, off) {
    const W = this.g.W, v = h.v, e = h.e, geo = (H ??= new THREE.Mesh()); geo.geometry = v.c.far; geo.material = SOLID; geo.matrixWorld.copy(v.o.matrixWorld); let best = -1e9, bx = 0, by = 0, bz = 0;
    for (const sd of [1, -1]) for (const [out, along] of [[1.3 + L * .1, .95], [2.4 + L * .2, .8], [3.2 + L * .35, .55], [4 + L * .5, .2]]) { const x = e.half + out, z = z0 + sd * (L * along + 2.2 * along + .3), px = v.x + x * e.nx - z * e.nz, pz = v.z + x * e.nz + z * e.nx, py = max(y < 2 ? W.wave(px, pz) + 1 : y, W.wave(px, pz) + .7); let k = -out * .12 - (sd === sign(off) ? abs(off) * 1.2 : 0) + (sd === F.side ? .2 : 0); for (const m of marks) { RAY.set(C.set(px, py, pz), U.copy(m).sub(C).normalize()); RAY.far = C.distanceTo(m) - .5; HIT.length = 0; geo.raycast(RAY, HIT); if (HIT.length) k -= 3; } if (k > best) { best = k; bx = px; by = py; bz = pz; F.side = sd; } }
    F.p.set(bx, by, bz);
  }
  // Across the boat: beside the path, where the whole arc fits, with nothing of the boat in front of it.
  #beside(F, h, L, dir, marks) {
    const W = this.g.W, v = h.v, c = cos(v.yaw), q = sin(v.yaw), geo = (H ??= new THREE.Mesh()); geo.geometry = v.c.far; geo.material = SOLID; geo.matrixWorld.copy(v.o.matrixWorld); let best = -1e9, bx = 0, by = 0, bz = 0;
    for (const sd of [1, -1]) for (const out of [L * .8 + 2, L * 1.05 + 3, L * 1.3 + 4.5]) for (const f of [-1.2, .4, 2, 3.6]) { const px = h.P.x + dir.z * sd * out + dir.x * f, pz = h.P.z - dir.x * sd * out + dir.z * f, dx = px - v.x, dz = pz - v.z; if (abs(dx * c - dz * q) < v.t.B * .5 + .7 && abs(dx * q + dz * c) < v.t.L * .5 + .7) continue; const py = max(h.P.y + .15, W.wave(px, pz) + .8); let k = -abs(out - L * .9 - 3) * .10 - abs(f - .6) * .12 + (sd === F.side ? .2 : 0); for (const p of v.people) { if (p === h.p) continue; this.g.vessels.stand(v, p, U); const ax = h.P.x - px, az = h.P.z - pz, l = hypot(ax, az), t = ((U.x - px) * ax + (U.z - pz) * az) / (l * l); if (t > 0 && t < .95 && abs((U.x - px) * az - (U.z - pz) * ax) / l < .7) k -= 1.4; } /* nobody else in front */ for (const m of marks) { RAY.set(C.set(px, py, pz), U.copy(m).sub(C).normalize()); RAY.far = C.distanceTo(m) - .5; HIT.length = 0; geo.raycast(RAY, HIT); if (HIT.length) k -= 3; } if (k > best) { best = k; bx = px; by = py; bz = pz; F.side = sd; } }
    F.p.set(bx, by, bz);
  }
  #next(s, h) {
    const F = this.film, L = s.L, v = h.v, e = h.e, W = this.g.W, along = o => (o.z - v.z) * e.nx - (o.x - v.x) * e.nz; F.n++; F.t = 0; F.cut = 1;
    if (h.over) { const l = hypot(h.over.x, h.over.z), d = { x: h.over.x / l, z: h.over.z / l }; if (F.n === 0) { F.fov = 46; F.slow = .16; this.#beside(F, h, L, d, [h.P, T.copy(h.P).lerp(s.pos, .6), R.set(h.P.x + d.x * 1.6, h.P.y + .3, h.P.z + d.z * 1.6)]); return; } if (F.n === 1) { const f = v.t.B * .5 + L * 1.55 + 1.5, o = -F.side * (L * .42 + 1.2); /* from the water ahead, as it comes over */ F.p.set(h.P.x + d.x * f + d.z * o, 0, h.P.z + d.z * f - d.x * o); F.p.y = W.wave(F.p.x, F.p.z) + .8; F.fov = 48; F.slow = .30; return; } }
    if (F.n === 0) { const pz = along(h.P), sz = along(s.pos); F.fov = 44; F.slow = .16; this.#place(F, h, pz, L, [h.P, T.copy(h.P).lerp(s.pos, .55)], h.P.y - .1, sign(sz - pz) * min(1, abs(sz - pz) / 2)); }
    else if (F.n === 1) { F.fov = 42; F.slow = .30; this.#place(F, h, along(s.pos), L, [J, s.pos], 1, 0); }
    else { const k = F.side * L * 1.15; F.p.set(s.pos.x - e.nz * k + e.nx * L * .5, 0, s.pos.z + e.nx * k + e.nz * L * .5); F.p.y = max(W.wave(F.p.x, F.p.z) - 1.5 - L * .32, W.ground(F.p.x, F.p.z) + .6); F.fov = 62; F.slow = .5; }
  }
  #shoot(s, real) {
    const F = this.film, h = this.hold; if (!F) return; F.t += real; if (!h) { this.#cut(); return; } const g = this.g; if (F.n === 0) F.slow = !h.on && h.reach - h.t > .24 ? .45 : .17; if (F.n === 0 && h.on > (h.over ? .24 : .15)) this.#next(s, h); else if (F.n === 1 && h.wet && F.t > .5) this.#next(s, h); else if (F.n === 2 && F.t > 2) { this.#cut(); return; } if (g.input.pressed('Bite', 'KeyE', 'Space') && F.n > 0 && F.t > .3 && h.on) F.skip = 1; if (F.skip && (h.wet || F.n === 1)) { F.slow = 1; if (h.wet) { this.#cut(); return; } }
    this.#jaw(s, J); T.copy(J).lerp(s.pos, F.n === 2 ? .35 : .22); if (!h.on) T.lerp(h.P, .55); if (F.cut) F.look.copy(T); else F.look.lerp(T, 1 - exp(-real * 9)); F.p.y += real * (F.n === 0 ? .10 : F.n === 1 ? .06 : .12); if (F.n < 2) F.p.y = max(F.p.y, g.W.wave(F.p.x, F.p.z) + .35); F.cut = 0; g.rig.shoot(F.p, F.look, F.fov - F.t * 2.2);
  }
}
