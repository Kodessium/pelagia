// What an octopus does with the reef: dens to squeeze into, ink, the things its arms can open and carry, and a shark on patrol to hide from.
import * as THREE from 'three/webgpu';
import { K } from '../world/fx.js';
import { Dens } from '../world/dens.js';
import { SPECIES } from '../data/species.js';
import { fits } from '../life/foes.js';
import { potGeo, crabGeo, shellGeo, ropeGeo, buoyGeo } from '../world/traps.js';
import { clamp } from '../core/noise.js';
const { hypot, max, min, sin, cos, atan2, random: rnd } = Math, rr = (a, b) => a + (b - a) * rnd(), dist = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
export class Reef {
  constructor(game) { this.g = game; this.on = false; this.inked = this.ready = this.prog = 0; this.offer = this.near = this.pot = this.w = null; this.shells = []; this.dens = new Dens(game); }
  start() { const g = this.g; this.on = g.shark.kind === 'octo'; this.inked = this.ready = this.prog = 0; this.offer = this.near = this.w = null; this.dens.clear(); this.drop(); this.unlay(); if (!this.on) return; g.input.aims = true; this.ground(40); }
  /** Puts it down on whatever is below. */
  ground(far = 14) { const g = this.g, s = g.shark; if (!this.on) return; const f = g.touch.floor(s.pos.x, s.pos.y + .3, s.pos.z, far); if (f.hit) { s.pos.y = f.y + s.L * .1; s.vel.set(0, 0, 0); s.fresh = true; } }
  rebase(dx, dz) { this.dens.rebase(dx, dz); const s = this.g.shark; if (s?.den) { s.den.p.x += dx; s.den.p.z += dz; } s?.shift?.(dx, dz); if (this.cloud) { this.cloud.x += dx; this.cloud.z += dz; } if (this.pot) { const p = this.pot; p.x += dx; p.z += dz; for (const m of p.m) { m.position.x += dx; m.position.z += dz; } } for (const h of this.shells) { h.x += dx; h.z += dz; } if (this.w?.at) { this.w.at.x += dx; this.w.at.z += dz; } }
  #mesh(geo) { const m = new THREE.Mesh(geo, this.g.props.mat); m.castShadow = true; this.g.st.scene.add(m); return m; }
  // ---- a crab trap on the ground, with its rope and buoy
  lay(at) {
    this.unlay(); const G = this.G ??= { pot: potGeo(), crab: crabGeo(), rope: ropeGeo(), buoy: buoyGeo() }, T = this.g.terrain, [a, c, r, b] = [G.pot, G.crab, G.rope, G.buoy].map(q => this.#mesh(q)), ry = rnd() * 6.28, e = .4, n = new THREE.Vector3(T.surface(at.x - e, at.z) - T.surface(at.x + e, at.z), 2 * e, T.surface(at.x, at.z - e) - T.surface(at.x, at.z + e)).normalize(); a.position.set(at.x, at.y, at.z); a.quaternion.setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, ry)); c.position.copy(a.position).addScaledVector(n, .035); c.quaternion.copy(a.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(Y, rnd() * 6)); r.frustumCulled = false; this.pot = { x: at.x, y: at.y, z: at.z, m: [a, c, r, b], full: 1, dx: rr(-2, 2), dz: rr(-2, 2) };
  }
  unlay() { for (const m of this.pot?.m ?? []) m.removeFromParent(); this.pot = null; }
  /** The crab changes hands. */
  rob() { const p = this.pot, g = this.g; if (!p?.full) return; p.full = 0; p.m[1].visible = false; g.fed(5 + g.shark.L * 6); g.sound('crunch', p.x, p.y + .2, p.z, .8); for (let i = 0; i < 3; i++) g.fx.burst(K.silt, p.x + rr(-.4, .4), p.y + .1, p.z + rr(-.4, .4), 5, { spread: .3, jit: .2, size: .3, life: 6 }); }
  // ---- shells
  scatter(d, n) { this.drop(); const T = this.g.terrain; for (let i = 0, t = 0; i < n && t < 60; t++) { const a = rnd() * 6.283, r = rr(7, 24), x = d.x + sin(a) * r, z = d.z + cos(a) * r, y = T.surface(x, z); if (y > -2.5 || this.shells.some(h => hypot(h.x - x, h.z - z) < 4)) continue; this.shells.push({ x, y, z, st: 'lie', m: this.#mesh(this.SG ??= shellGeo()), h: rnd() * 6, k: rr(.7, 1) }); i++; } return this.shells.length; }
  next() { let b = null, m = 1e9; for (const h of this.shells) if (h.st === 'lie') { const d = dist(h, this.g.shark.pos); if (d < m) { m = d; b = h; } } return b; }
  furnish(d) { const l = this.shells; l.forEach((h, i) => { const a = d.m.rotation.y + (i - (l.length - 1) / 2) * .42; h.st = 'set'; h.x = d.hole.x + sin(a) * d.sz * 1.25; h.z = d.hole.z + cos(a) * d.sz * 1.25; h.y = this.g.terrain.surface(h.x, h.z); d.m.userData.shells = 1; h.m.userData.den = d; h.k *= 1.15; }); this.kept = [...this.kept ?? [], ...l]; this.shells = []; for (const h of l) this.#put(h); d.fine = 1; }
  drop() { for (const h of [...this.shells, ...this.on ? [] : this.kept ?? []]) h.m.removeFromParent(); this.shells = []; if (!this.on) this.kept = []; }
  #put(h) { h.m.position.set(h.x, h.y + .01, h.z); h.m.rotation.set(0, h.h, 0); h.m.scale.setScalar(h.k); }
  // ---- a shark on patrol
  /** Swims its rounds, and now and then comes past low to look. What it sees it reports with 'noticed'. */
  watch(on) {
    const g = this.g, F = g.fauna; if (!on) { const w = this.w; this.w = null; if (w) { w.a.held = 0; w.a.st = 'go'; w.a.t = 30; w.a.jaw = 0; } return null; } const L = max(g.shark.L, .8), l = [...F.batches.keys()].filter(k => SPECIES[k].b === 'shark' && SPECIES[k].L > 1.2 && SPECIES[k].L < 5 && fits(k, L, 'octo')), k = l[rnd() * l.length | 0] ?? (g.W.temp < 13 ? 'sevengill' : 'lemonShark'), e = F.bring(k, clamp(SPECIES[k].L, 1.8, 3.6), 24, rnd() * 6); if (!e) return null; e.a.held = 1; e.a.leap = false; return this.w = { ...e, st: 'round', t: rr(5, 9), see: 0, th: atan2(e.a.x - g.shark.pos.x, e.a.z - g.shark.pos.z), dir: rnd() < .5 ? 1 : -1, at: null };
  }
  /** A line for the player about where it is. */
  get warn() { const w = this.w; if (!w) return null; return w.see > .15 ? 'It is looking at you. Freeze.' : w.st === 'pass' && w.a.dp < 17 && !w.over ? 'It is coming this way. Hold still.' : null; }
  #guard(dt) {
    const g = this.g, s = g.shark, P = s.pos, w = this.w, a = w.a, G = w.g; if (!G.list.includes(a)) { this.w = null; return; } const d = a.dp = dist(a, P), bot = g.terrain.surface(a.x, a.z); a.held = 1; a.alarm = 0; w.t -= dt; const cr = max(1.5, G.cr * 1.25);
    if (w.st === 'round') { const r = 17 + 3 * sin(g.time * .3); w.th += dt * cr / r * w.dir; const x = P.x + sin(w.th) * r, z = P.z + cos(w.th) * r; G.steer(a, x - a.x, max(P.y + 2.6, g.terrain.surface(x, z) + 1.6) - a.y, z - a.z, cr * clamp(.7 + hypot(x - a.x, z - a.z) * .08, .8, 1.7), G.turn * 1.6 + .4, dt); a.jaw = max(0, a.jaw - dt); if (w.t < 0) { const q = atan2(P.x - a.x, P.z - a.z); w.st = 'pass'; w.over = 0; w.t = 22; w.at = { x: P.x + rr(-2.5, 2.5), z: P.z + rr(-2.5, 2.5) }; w.h = q; } }
    else { const l = hypot(w.at.x - a.x, w.at.z - a.z); if (!w.over && l < 2.5) { w.over = 1; w.h = atan2(a.fx, a.fz); } const x = w.over ? a.x + sin(w.h) * 6 : w.at.x, z = w.over ? a.z + cos(w.h) * 6 : w.at.z; G.steer(a, x - a.x, max(P.y + (w.over ? 2.4 : .9 + a.L * .2), bot + a.L * .22 + .5) - a.y, z - a.z, cr * 1.25, G.turn * 1.8 + .6, dt); if (w.over && d > 13 || w.t < 0) { w.st = 'round'; w.t = rr(6, 13); w.th = atan2(a.x - P.x, a.z - P.z); w.dir = -w.dir; } }
    const ahead = ((P.x - a.x) * a.fx + (P.y - a.y) * a.fy + (P.z - a.z) * a.fz) / (d || 1), sees = d < 10 + s.L * 1.6 && ahead > .3 && s.hidden < .58 && this.inked <= 0; w.see = clamp(w.see + dt * (sees ? (d < 5 ? 2.2 : 1.15) : -.7)); if (w.see >= 1) { w.see = 0; w.st = 'pass'; w.over = 1; w.h = atan2(a.fx, a.fz); w.t = 9; g.sound('snap', a.x, a.y, a.z, .7); g.emit('noticed', w); }
  }
  // ---- arms, ink and dens
  /** The nearest thing within reach of the arms, a little ahead of the head. */
  bite(s) { const g = this.g, m = s.pos.clone().addScaledVector(s.f, s.L * .22); m.y -= s.L * .02; const r = g.fauna.bite(m, s.L * 1.9 + .5, s.power); s.catch = r.hit ? s.pos.clone().set(r.x ?? r.a?.x ?? m.x, r.y ?? r.a?.y ?? m.y, r.z ?? r.a?.z ?? m.z) : m.addScaledVector(s.f, s.L * .3); s.biteT = .62; return r; }
  ink() {
    const g = this.g, s = g.shark, p = s.pos; if (g.dead) return; if (this.ready > 0) { g.emit('toast', `Ink ready in ${Math.ceil(this.ready)} s`); return; } s.den = null; this.ready = 16 * (g.boon?.ink ?? 1); this.inked = 5; this.cloud = { x: p.x, y: p.y, z: p.z }; const L = max(.7, s.L);
    for (let i = 0; i < 5; i++) g.fx.burst(K.ink, p.x + rr(-.3, .3) * L, p.y + rr(-.1, .4) * L, p.z + rr(-.3, .3) * L, 14, { spread: .5 * L, jit: .8, size: .5 * L, life: 7 }); g.sound('whoosh', p.x, p.y, p.z, .5); const f = s.f; s.puff = .7; s.stamina = max(s.stamina, .35); s.vel.set(f.x * s.max, max(f.y * s.max, 1.6), f.z * s.max); s.jetT = s.squeeze = 1; s.hit = 0; g.save.p.stats.inks++; g.emit('ink');
  }
  update(dt) {
    if (!this.on) return; const g = this.g, s = g.shark, I = g.input, act = !g.dead && g.mode === 'play' && g.rig.mode !== 'free', T = g.save.p.stats; this.ready = max(0, this.ready - dt); if (this.inked > 0) { this.inked -= dt; if (this.cloud && dist(this.cloud, s.pos) > 9 + s.L * 3) this.inked = min(this.inked, .4); }
    if (act && I.pressed('KeyQ', 'Ink')) this.ink(); this.dens.update(dt); if (this.w) this.#guard(dt); if (!g.dead && !g.trial.c && (s.hidden > .75 || s.den)) T.hid += dt;
    if (this.pot) { const p = this.pot, [, , r, b] = p.m, x = p.x + p.dx, z = p.z + p.dz, y = g.W.wave(x, z); b.position.set(x, y, z); b.rotation.set(sin(g.time * 1.1) * .16, 0, cos(g.time * .9) * .16); r.position.set(p.x, p.y + .36, p.z); v.set(x - p.x, y - .18 - p.y - .36, z - p.z); r.scale.set(1, v.length(), 1); r.quaternion.setFromUnitVectors(Y, v.normalize()); if (hypot(p.x - s.pos.x, p.z - s.pos.z) > 170) this.unlay(); }
    for (const h of this.shells) { if (h.st === 'held') { const a = h.i * 1.57 + .8; h.x = s.pos.x + sin(a) * s.L * .10; h.z = s.pos.z + cos(a) * s.L * .10; h.y = s.pos.y - s.L * .05; } this.#put(h); }
    const d = act && !s.den && this.dens.closest(s.pos, 1.1 + s.L * .7); if (d && (!this.offer || dist(this.offer.a, s.pos) >= this.offer.r)) this.offer = { t: 'Squeeze into the den', a: d.hole, r: 1.3 + s.L * .8, sec: .45, do: () => { s.den = { p: s.pos.clone().set(d.hole.x, g.terrain.surface(d.hole.x, d.hole.z) + s.L * .1, d.hole.z), d }; if (!d.been) { d.been = 1; T.dens++; } g.emit('den', d); } }; this.#work(dt, act);
  }
  #work(dt, act) { const g = this.g, o = this.offer, p = g.shark.pos; this.offer = null; const ok = act && o && !g.shark.den && dist(o.a, p) < o.r; this.near = ok ? o : null; if (ok && g.input.down('KeyE', 'Use')) { this.use = o; this.prog += dt / (o.sec * (g.boon?.hands ?? 1)); if (this.prog >= 1) { this.prog = 0; o.do(); } } else { this.use = null; this.prog = max(0, this.prog - dt * 1.5); } }
}
