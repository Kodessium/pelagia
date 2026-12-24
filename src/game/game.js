// Runs the world: owns every system, the shark's survival state and the frame order.
import * as THREE from 'three/webgpu';
import { texture, vec3 } from 'three/tsl';
import { Stage, P } from '../core/stage.js';
import { Input } from '../core/input.js';
import { U, tex, makeNoiseTexture, setWater, easeWater, plights, target } from '../world/optics.js';
import { Sky, S as SkyU } from '../world/sky.js';
import { Ocean } from '../world/ocean.js';
import { Terrain, loadSeabedTextures } from '../world/terrain.js';
import { Flora, setFloatSampler } from '../world/flora.js';
import { FX, K } from '../world/fx.js';
import { Weather } from '../world/weather.js';
import { Vessels } from '../world/vessels.js';
import { HERO } from '../life/creatures.js';
import { Ice } from '../world/ice.js';
import { Wreck } from '../world/wreck.js';
import { Missions } from './missions.js';
import { Fauna } from '../life/fauna.js';
import { Shark } from '../player/shark.js';
import { Rig, NAMES } from '../player/cameras.js';
import { earth, REGIONS } from '../data/earth.js';
import { SPECIES } from '../data/species.js';
import { clamp, damp, lerp, smooth } from '../core/noise.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SHIFT = 2400;
export class Game {
  constructor() { this.listeners = {}; this.mode = 'boot'; this.camPos = V(); this.time = 0; this.set = { sens: 1, invert: false, danger: true, hud: true, volume: .8 }; }
  on(t, f) { (this.listeners[t] ??= []).push(f); return this; }
  emit(t, d) { for (const f of this.listeners[t] ?? []) f(d); }
  async boot(canvas, { webgl, tier, progress = () => {} } = {}) {
    const st = this.st = await new Stage().init(canvas, { webgl, tier }); tex.noise = makeNoiseTexture(); HERO.size = st.tier === 'ultra' || st.tier === 'high' ? 2048 : 1024; let a = 0, b = 0; const up = () => progress(a * .7 + b * .3); await Promise.all([earth.load(v => { a = v; up(); }), loadSeabedTextures(st.T.tex).then(() => { b = 1; up(); })]);
    this.sky = new Sky(st.renderer); const oc = this.ocean = new Ocean(st.renderer, st.T); this.terrain = new Terrain(st.scene); const disp = p => { const [a, b] = oc.casc, [s, t] = oc.uShift; return vec3(0).add(texture(a.disp, p.add(s).div(a.L)).level(0).xyz).add(texture(b.disp, p.add(t).div(b.L)).level(0).xyz); }; setFloatSampler(disp);
    this.flora = new Flora(st.scene, this.terrain, st.T.flora); this.fx = new FX(st.scene, { snow: st.tier === 'low' ? 2000 : st.tier === 'medium' ? 3600 : 5600, disp }); st.scene.add(this.sky.mesh, oc.mesh); st.build(); this.input = new Input(canvas); this.rig = new Rig(st.camera); this.weather = new Weather();
    const g = this, T = this.terrain; this.W = { t: 0, player: { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, v: 0, vx: 0, vz: 0, L: 4, max: 10, live: true, calm: false }, cur: { x: .1, z: 0 }, wx: 3, wz: 1, vis: 60, glow: 0, danger: true, temp: 25, waveC: 0, stormK: 0, fx: this.fx, flora: this.flora, ground: (x, z) => T.ground(x, z), exact: (x, z) => T.height(x, z), wave: (x, z) => oc.height(x, z), splash: (x, y, z, v, L) => { g.fx.splash(x, y, z, v, L); g.sound('splash', x, y, z, clamp(v * L / 30, .08, 1)); }, sound: (...a) => g.sound(...a), emit: (t, d) => g.emit(t, d), vessels: null };
    this.fauna = new Fauna(st.scene, this.W, st.T.fish); this.vessels = this.W.vessels = new Vessels(st.scene, st.tier); this.ice = this.W.ice = new Ice(st.scene); this.wreck = new Wreck(st.scene); this.missions = new Missions(this); this.on('hurt', h => this.hurt(h.d, h.by)); this.last = performance.now(); return this;
  }
  sound(n, x, y, z, v, a) { this.audio?.play(n, x, y, z, v, a); }
  get region() { return this._r; }
  // Open the dive on a view worth having: near the densest corals or kelp, facing them, never nose-first into rock.
  vista(region, depth) {
    const s = this.shark, T = this.terrain, F = this.flora, g0 = T.height(s.pos.x, s.pos.z); if (s.pos.y - g0 > 40) return; const bins = new Map(), B = 6; for (const c of F.cells.values()) for (const [ti, a] of c.a ?? []) { const f = F.types[ti]?.f; if (!f || f.geo === 'grass') continue; for (let i = 0; i < a.length; i += 8) { const x = Math.floor(a[i] / B), z = Math.floor(a[i + 2] / B), k = x * 4096 + z, w = f.toSurface ? 7 : Math.min(4, a[i + 3] * a[i + 3] * 3 + .15); let b = bins.get(k); if (!b) bins.set(k, b = { x: (x + .5) * B, z: (z + .5) * B, w: 0 }); b.w = Math.min(26, b.w + w); } }
    const L = s.L, need = L * .9 + 2.5; let best = null; for (let i = 0; i < 40; i++) { const r = Math.sqrt(i) * 9, a = i * 2.39996, x = s.pos.x + Math.cos(a) * r, z = s.pos.z + Math.sin(a) * r, g = T.height(x, z); if (i && (g > -need || g < g0 - 14)) continue; const y = region.startDepth ? s.pos.y : lerp(-L * .3 - .6, g + L * .35 + 1, depth), q = new Float32Array(16); if (y < g + 1) continue; for (const b of bins.values()) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d < 6 || d > 44) continue; q[Math.round((Math.atan2(-dx, -dz) + 6.2832) / .3927) & 15] += b.w * (d > 9 && d < 26 ? 1 : .4); }
      for (let k = 0; k < 16; k++) { const w = k * .3927, fx = -Math.sin(w), fz = -Math.cos(w); let v = q[k] * 1.4 + q[k + 1 & 15] + q[k + 15 & 15], hit = 0; for (const d of [4, 8, 12, 18, 26]) { const h = T.height(x + fx * d, z + fz * d); if (d < 13 && h > y - 1.2) hit++; else v += Math.max(0, 6 + h - y) * 1.5; } v -= hit * 90 + r * .5; if (!best || v > best.v) best = { v, x, y, z, w }; } }
    if (best) { s.pos.set(best.x, best.y, best.z); s.yaw = best.w > Math.PI ? best.w - 6.2832 : best.w; s.pitch = -.04; this.syncPlayer(); this.st.camera.position.copy(s.pos); this.rig.blend = 1; }
  }
  // opts: { region, shark, depth 0..1, hour }
  async dive({ region, shark, depth = .4, hour = 10, lat, lon }) {
    this.mode = 'loading'; this.st.busy = true; this._r = region; const site = region.id === 'custom' ? null : earth.siteOf(region), la = this.lat0 = site ? site.siteLat : lat ?? region.lat, lo = this.lon0 = site ? site.siteLon : lon ?? region.lon, month = site?.month ?? 7; this.month = month; this.doy = (month - .5) * 30.4;
    this.ll = [la, lo]; this.sst = earth.surfaceTemp(la, lo, month); const [cu, cv] = earth.current(la, lo), cs = Math.hypot(cu, cv), ck = cs < .12 ? .12 / Math.max(cs, .01) : 1; this.W.cur.x = cu * ck; this.W.cur.z = -cv * ck; U.current.value.set(this.W.cur.x, 0, this.W.cur.z); U.origin.value.set(0, 0); this.site = { x: 0, z: 0, depth: region.site.depth };
    setWater(region.water); easeWater(1); this.W.vis = clamp(4.3 / Math.min(target.c.x, target.c.y, target.c.z), 24, 125); this.W.temp = this.sst; const T = this.terrain; T.ready = false; T.setWorld(earth, la, lo, region, this.site); this.flora.set(region);
    // Find open water for the shark: deep enough, close to the site.
    const sp = SPECIES[shark], L = sp.L, D = region.site.depth, need = L * .9 + 2.5; let best = [0, 0, -1e9]; for (let i = 0; i < 220; i++) { const a = i * 2.39996, r = Math.sqrt(i) * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, h = T.height(x, z), s = -Math.abs(-h - Math.max(D, need * 1.4)) - r * .04 - (h > -need ? 500 + h * 10 : 0); if (s > best[2]) best = [x, z, s]; }
    const [x, z] = best, g = T.height(x, z), top = -L * .3 - .6, bot = Math.max(g + L * .35 + 1, -(sp.dz[1] + 900)); if (this.shark) { if (this.shark.key !== shark) this.shark.set(shark); else this.shark.reset(); } else this.shark = new Shark(this.st.scene, shark); const s = this.shark; const grown = this.missions.size(shark); s.L = L * grown;
    s.pos.set(x, region.startDepth && region.id !== 'custom' ? (region.startDepth > D * .85 ? g + L * .5 + 3 : Math.max(bot, -region.startDepth)) : lerp(top, Math.max(bot, -160), depth), z); const dn = T.gen.down; s.yaw = Math.atan2(dn[0], dn[1]) + .35; if (region.startDepth) s.yaw = 0; this.surv = { hunger: .3, health: 1, threat: 0, stamina: 1, kills: 0, eaten: 0, time: 0 }; this.dead = 0; this.syncPlayer(); this.weather.start(region, hour); this.W.danger = false; this.grace = 45; this.fauna.set(region, shark); this.vessels?.set(region, this); this.ice?.set(region, this); this.missions?.start(region, this);
    this.rig.mode = 'pov'; this.rig.blend = 1; P.fade.value = 1; this.mode = 'play'; this.fresh = 1; this.emit('dive', region); const c = this.st.camera; c.position.copy(s.pos); const t0 = performance.now(); while (!(T.ready && this.flora.cells.size) && performance.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50)); for (let k = 0; k < 40 && [...this.flora.cells.values()].some(c => !c.a); k++) await new Promise(r => setTimeout(r, 50)); this.vista(region, depth); for (let k = 0, ok = 0; k < 160 && ok < 14; k++) { const n = this.frames ?? 0, a = performance.now(); while ((this.frames ?? 0) < n + 1 && performance.now() - a < 3000) await new Promise(r => setTimeout(r, 8)); ok = performance.now() - a < 45 ? ok + 1 : 0; } this.fadeIn = 1; this.st.busy = false; this.emit('ready');
  }
  syncPlayer() { const p = this.W.player, s = this.shark, f = s.f; p.x = s.pos.x; p.y = s.pos.y; p.z = s.pos.z; p.fx = f.x; p.fy = f.y; p.fz = f.z; p.v = s.vel.length(); p.vx = s.vel.x; p.vz = s.vel.z; p.L = s.L; p.max = s.max; p.key = s.key; }
  hurt(d, by) { if (this.dead || this.mode !== 'play') return; if (!this.W.danger && by !== 'prop') return; const s = this.surv; s.health -= d; s.threat = 1; this.shark.shake = 1; P.hurt.value = Math.min(1, P.hurt.value + d * 2.6); this.sound('hit', this.shark.pos.x, this.shark.pos.y, this.shark.pos.z, 1); this.emit('damage', { d, by }); if (s.health <= 0) this.die(by); }
  die(by) { this.dead = 1; this.emit('death', by); setTimeout(() => { if (this.mode !== 'play') return; const s = this.shark, a = Math.random() * 6.28; for (let r = 60; r < 260; r += 20) { const x = s.pos.x + Math.cos(a) * r, z = s.pos.z + Math.sin(a) * r, g = this.terrain.height(x, z); if (g < -s.L - 3) { s.pos.set(x, Math.max(g + s.L * .5 + 1, Math.min(-3, s.pos.y)), z); break; } } Object.assign(this.surv, { health: 1, hunger: .45, stamina: 1, threat: 0 }); s.stamina = 1; s.vel.set(0, 0, 0); this.dead = 0; this.grace = 40; this.emit('revive'); }, 3600); }
  bite() {
    const s = this.shark; if (!s.startBite()) return; setTimeout(() => { if (this.mode !== 'play') return; const m = s.head, r = this.fauna.bite(m, s.L, s.power); this.sound(r.hit ? 'crunch' : 'snapmiss', m.x, m.y, m.z, r.hit ? 1 : .4);
      if (!r.hit) { if (!this.vessels?.nudge(m, s)) this.fx.burst(K.bubble, m.x, m.y, m.z, 10, { spread: .15, jit: .4, size: .01, life: 1.2 }); return; } if (r.hazard) { this.hurt(r.hazard === 'venom' ? .16 : .1, r.sp.key); } if (r.food) { const g = r.food / (14 + s.L * 13); this.surv.hunger = Math.max(0, this.surv.hunger - g); this.surv.eaten += r.food; this.surv.health = Math.min(1, this.surv.health + g * .35); s.stamina = Math.min(1, s.stamina + .12); } if (r.kill) this.surv.kills += r.n; s.shake = r.wound ? 1 : .4; P.blood.value = r.food > 3 ? .5 : .15; this.emit('bite', r); }, 190);
  }
  rebase() { const s = this.shark, dx = -Math.round(s.pos.x / 24) * 24, dz = -Math.round(s.pos.z / 24) * 24, [la, lo] = this.terrain.gen.frame.toLL(-dx, -dz); this.site.x += dx; this.site.z += dz; this.terrain.setWorld(earth, la, lo, this._r, { ...this.site }, [dx, dz]); this.ocean.rebase(-dx, -dz); U.origin.value.x -= dx; U.origin.value.y -= dz; this.flora.rebase(dx, dz); this.fx.shift(dx, dz); this.fauna.rebase(dx, dz); this.vessels?.rebase(dx, dz); this.ice?.rebase(dx, dz); this.missions?.rebase(dx, dz); s.pos.x += dx; s.pos.z += dz; for (const v of [this.rig.p, this.rig.fromP, this.rig.free.p, this.rig.anchor, this.st.camera.position]) if (v) { v.x += dx; v.z += dz; } this.camPos.copy(this.st.camera.position); this.emit('rebase', [dx, dz]); }
  frame() {
    const n = performance.now(); let dt = Math.min(.1, (n - this.last) / 1000); this.last = n; const st = this.st, c = st.camera, W = this.W, paused = this.mode === 'pause'; if (this.mode === 'menu' || this.mode === 'boot') { this.menu?.render(dt); return; } if (this.mode === 'loading') return; const sim = paused ? 0 : dt; this.time += sim; W.t = this.time;
    const inp = this.input.read(), s = this.shark, play = this.mode === 'play' && !this.dead; if (this.set.invert) inp.pitch *= -1; if (this.auto) this.auto(inp, sim);
    if (play) { if (this.input.pressed('KeyV', 'Tab')) { this.rig.next(s); this.emit('camera', NAMES[this.rig.mode]); } for (const [k, m] of [['Digit1', 'pov'], ['Digit2', 'follow'], ['Digit3', 'cinematic'], ['Digit4', 'free']]) if (this.input.pressed(k)) { this.rig.set(m, s); this.emit('camera', NAMES[m]); } if (this.input.pressed('KeyH')) this.emit('hud'); if (inp.bite && this.rig.mode !== 'free') this.bite(); }
    this.input.end();
    if (sim) {
      this.weather.update(dt, W); this.ocean.setSea(this.weather.hs, this.weather.v.wind); this.fx.uRain.value = this.weather.v.rain; this.ocean.uRain.value = this.weather.v.rain;
      const steer = play && this.rig.mode !== 'free', cur = this.curV ??= V(); cur.set(W.cur.x, 0, W.cur.z).multiplyScalar(smooth(0, 6, s.pos.y - this.terrain.ground(s.pos.x, s.pos.z)) * .6 + .1); const weak = this.surv.hunger > .92 ? .7 : 1, base = SPECIES[s.key].play.speed; s.max = base * weak; const idle = { yaw: 0, pitch: 0, fwd: 0, side: 0, rise: 0 };
      s.update(dt, steer ? inp : idle, { ground: W.ground, exact: W.exact, wave: W.wave, current: cur, storm: W.stormK }, steer); if (this.rig.mode === 'cinematic' && !inp.yaw && !inp.pitch) this.#cruise(s, dt);
      if (s.leap) { this.sound('breach', s.pos.x, s.pos.y, s.pos.z, clamp(s.leap.v / 9, .2, 1)); this.fx.splash(s.pos.x, 0, s.pos.z, s.leap.v * .6, s.L); this.emit('leap', s.leap); s.leap = null; P.wet.value = 0; } if (s.splash) { W.splash(s.splash.p.x, W.wave(s.splash.p.x, s.splash.p.z), s.splash.p.z, s.splash.v, s.L); this.emit('land', { air: this.airMax ?? 0 }); this.airMax = 0; s.splash = null; } if (s.air) this.airMax = Math.max(this.airMax ?? 0, s.airT); if (s.bump) { if (s.bump > 6) this.hurt(.03, 'rock'); this.fx.burst(K.silt, s.pos.x, s.pos.y - s.L * .1, s.pos.z, 8, { spread: s.L * .15, jit: .4, size: .3, life: 5 }); this.sound('thud', s.pos.x, s.pos.y, s.pos.z, .5); s.bump = 0; }
      if (s.sprinting && Math.random() < dt * 14) this.fx.burst(K.bubble, s.pos.x - s.f.x * s.L * .1, s.pos.y + s.L * .1, s.pos.z - s.f.z * s.L * .1, 1, { spread: s.L * .12, jit: .1, size: .007, life: 1.4 });
      if (Math.hypot(s.pos.x, s.pos.z) > SHIFT) this.rebase(); this.syncPlayer(); this.#survive(dt, inp);
      U.sense.value = damp(U.sense.value, play && inp.sense ? 1.15 * s.senseK : 0, 4, dt); s.head.copy(s.pos).addScaledVector(s.f, s.L * .43);
    }
    if (!paused) this.rig.update(dt, s, this.rig.mode === 'free' || this.rig.mode === 'follow' ? inp : { ...inp, wheel: 0 }, W); const p = c.position; this.camPos.copy(p);
    const far = p.y < 0 ? 700 : 45000; c.far = far; c.near = p.y < 0 ? .05 : .1; c.updateProjectionMatrix(); this.sky.mesh.scale.setScalar(far * .96); this.sky.mesh.position.copy(p); const h = W.waveC = this.ocean.height(p.x, p.z), sl = this.ocean.slope(p.x, p.z); U.lens.value.set(h, sl[0], sl[1], .3);
    const under = p.y < h; if (this.wasUnder !== undefined && under !== this.wasUnder) { if (!under) P.wet.value = 1; this.sound(under ? 'dip' : 'surface', p.x, p.y, p.z, .5); } this.wasUnder = under; P.wet.value = under ? 0 : damp(P.wet.value, 0, .45, sim); P.hurt.value = damp(P.hurt.value, this.surv.health < .3 ? .32 + .1 * Math.sin(this.time * 5) : 0, 1.6, sim); P.blood.value = damp(P.blood.value, 0, .7, sim); P.vign.value = lerp(.16, .52, smooth(0, 260, -p.y)); P.rayK.value = 1; if (this.fadeIn) P.fade.value = Math.max(0, P.fade.value - dt * .6); if (this.dead) P.fade.value = Math.min(1, P.fade.value + dt * .45); easeWater(1 - Math.exp(-dt * .4));
    this.ll = this.terrain.gen.frame.toLL(s.pos.x, s.pos.z); this.sky.update(sim, this.weather.hour, this.doy, this.ll[0], this.weather.v, [W.wx, W.wz]); this.ocean.update(sim);
    const D = U.down.value, Kd = U.kd.value, z = Math.max(0, -p.y); this.light = D.y * Math.exp(-Kd.y * z) + D.z * Math.exp(-Kd.z * z) * .6; W.glow = clamp(1 - this.light / .10); this.fx.uGlow.value = clamp(1 - this.light / .03) * .55; this.fx.uSnow.value = lerp(.55, 1.15, smooth(0, 300, z)) * (1 + U.kd.value.z * 4); W.pov = this.rig.mode === 'pov' && this.rig.blend > .8;
    this.terrain.update(p, under ? Math.min(320, W.vis * 2.6) : 1e9); this.flora.update(p, dt); const e = c.matrixWorld.elements; c.updateMatrixWorld(); const cam = this.cam ??= {}; cam.x = p.x; cam.y = p.y; cam.z = p.z; cam.fx = -e[8]; cam.fy = -e[9]; cam.fz = -e[10];
    if (sim) { this.fauna.update(dt, cam); this.vessels?.update(dt, W, cam); this.ice?.update(dt, W); this.missions?.update(dt, this); this.#lamps(dt); } const near = p.distanceTo(s.pos) < s.L * .52 && this.rig.mode === 'pov'; s.draw(!near); this.fx.update(sim, p.y); this.ui?.update(dt, this); this.audio?.update(dt, this);
    st.adapt(dt, h - p.y); st.frame(dt); this.frames = (this.frames ?? 0) + 1; this.cpu = (this.cpu ?? 5) * .96 + (performance.now() - n) * .04; if (this.fresh) { this.fresh++; }
  }
  #cruise(s, dt) { // the shark swims itself while the documentary camera works
    const g = this.terrain.ground(s.pos.x + s.f.x * 16, s.pos.z + s.f.z * 16), t = this.time; s.yaw += Math.sin(t * .13) * .12 * dt + (g > -s.L - 2 || g > s.pos.y - 1 ? .5 * dt : 0); const want = clamp(((Math.max(g + s.L * .9 + 1.5, Math.min(-s.L * .5 - 1, this.cineY ?? s.pos.y))) - s.pos.y) * .06, -.3, .3); s.pitch = damp(s.pitch, want, .8, dt); }
  #survive(dt, inp) {
    const s = this.surv, k = this.shark; s.time += dt; if (this.dead) return; if (this.grace > 0) this.grace -= dt; this.W.danger = this.set.danger && this.grace <= 0; s.hunger = clamp(s.hunger + dt * (.00115 + (k.sprinting ? .0022 : 0)) * (this.missions ? 1 : .5)); s.stamina = k.stamina; if (s.hunger >= 1) { s.health -= dt * .006; if (s.health <= 0) this.die('hunger'); } else if (s.hunger < .6 && s.health < 1) s.health = Math.min(1, s.health + dt * .006);
    const F = this.fauna; if (F.cleaning > .8 && s.health < 1) s.health = Math.min(1, s.health + dt * .05); if (F.cleaning > .8 && !this.cleaned) { this.cleaned = 1; this.emit('cleaned'); } if (F.cleaning <= 0) this.cleaned = 0; const surf = this.W.stormK * smooth(-14, -2, k.pos.y), m = Math.max(F.menace, this.vessels?.menace ?? 0, surf * .7, s.health < .35 ? .6 : 0, s.hunger > .95 ? .5 : 0); s.threat = damp(s.threat, m, m > s.threat ? 2.4 : .4, dt); this.W.player.calm = false; void inp;
  }
  #lamps(dt) { // nearest vents, living lights and vessel lamps share six light slots
    const L = [], p = this.camPos; for (const v of this.flora.vents.slice(0, 2)) L.push([v.x, v.y + .5, v.z, 17, .12, .04, .013]); if (this.W.glow > .3) for (const g of this.fauna.groups) if (g.list && g.sp.glow && g.sp.L > .15) for (const a of g.list) { const d = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z); if (d < 26) L.push([a.x, a.y, a.z, 5 + a.L * 1.5, ...g.sp.glow.map(c => c * .16 * this.W.glow), d]); } this.vessels?.lamps(L, this); L.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y, a[2] - p.z) / a[3] - Math.hypot(b[0] - p.x, b[1] - p.y, b[2] - p.z) / b[3]); for (let i = 0; i < plights.N; i++) { const l = L[i], q = plights.P[i], c = plights.C[i]; if (l) { q.set(l[0], l[1], l[2], l[3]); c.set(l[4], l[5], l[6], 0); } else q.w = 0; }
    if (this.flora.vents.length && Math.random() < dt * 34) { const v = this.flora.vents[Math.random() * Math.min(5, this.flora.vents.length) | 0]; this.fx.burst(K.smoke, v.x, v.y, v.z, 1, { spread: .07, vy: 1.5, jit: .14, size: .24, life: 7 }); }
  }
}
export { REGIONS, SPECIES, SkyU };
