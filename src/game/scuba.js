// Everything a diver carries and has to keep an eye on: air, nitrogen, the way up, the torch, the boat above and the dive computer that shows it all.
import * as THREE from 'three/webgpu';
import { P } from '../core/stage.js';
import { K } from '../world/fx.js';
import { Build } from '../world/build.js';
import { Hands } from '../player/hands.js';
import { Camera } from './photo.js';
import { CERT, RATE, Tissues, breathed } from '../data/diving.js';
import { clamp, damp, lerp, smooth } from '../core/noise.js';
const { sin, cos, hypot, min, max, atan2, abs, floor, ceil, PI, random: rnd } = Math, FULL = 200, HOLD = 34, SAFETY = 180, BOAT = 'diveBoat', TANK = 5.2, DIM = 512;
const C = { bg: '#03141c', rim: '#0a2732', foam: '#e8f1ec', mist: '#a3bfc2', reef: '#6d8d93', sun: '#f5c451', coral: '#ff7a59', cyan: '#6fd0e0' }, HEAD = "'Sofia Sans Extra Condensed'", two = n => String(floor(n)).padStart(2, '0');
export class Scuba {
  constructor(game) { this.g = game; this.on = false; this.lamp = false; this.camera = new Camera(game); this.reset(); }
  get cert() { return CERT[this.g.save.p.stats.cert ?? 0] ?? CERT[0]; }
  /** What is on the diver's back. A course is dived with the kit of the next certificate. */
  get kit() { return this.course ? CERT[min(CERT.length - 1, CERT.indexOf(this.cert) + 1)] : this.cert; }
  reset() { this.camera.reset(); this.course = 0; this.offer = this.near = null; this.prog = 0; this.bare = false; this.bar = FULL; this.t = new Tissues(); this.dive = this.deco = null; this.nx = 0; this.ndl = 99; this.rate = 0; this.strain = 0; this.flash = 0; this.low = 0; this.gap = 0; this.rest = 0; this.told = {}; this.alarm = null; this.last = null; this.look = 0; this.use = null; this.line && (this.line.visible = false); this.home = null; this.hush = 0; }
  /** Called when a dive has loaded and the diver is in place. */
  start(at) {
    const g = this.g, s = g.shark; this.on = s.kind === 'diver'; g.input.aims = this.on; P.mask.value = 0; if (!this.on) { this.stop(); return; } if (this.home) g.vessels.fire(this.home); /* one boat for one diver */ this.reset(); if (!this.hands) this.#kit(); this.max = this.cert.d; s.limit = this.max + 1.5; if (at?.bar) this.bar = max(60, at.bar); const v = g.vessels.hire(BOAT, 11); if (v) { this.home = v; v.safe = 1; v.mind = { x: v.x, z: v.z, go: 0, turn: .35 }; v.speed = 0; } this.lamp = g.light < .09; this.warm = 1.2;
  }
  /** After a daily challenge the body starts from nothing again. */
  fresh() { this.t = new Tissues(); this.dive = this.deco = null; this.strain = this.nx = 0; this.ndl = 99; }
  stop() { this.on = false; this.g.input.aims = false; this.hands?.hide(); if (this.line) this.line.visible = false; P.mask.value = 0; this.g.st.lampL = 0; this.home = null; }
  /** Made once, when somebody first plays a diver. */
  #kit() {
    const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = DIM; this.x = cv.getContext('2d'); const t = this.tex = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; this.hands = new Hands(this.g.st.scene, t);
    const b = new Build(.2, 1), Y = [.80, .62, .05], D = [.02, .021, .023], S = [.45, .47, .49]; b.tube([[0, .6, 0], [0, -TANK - 1.4, 0]], .012, [.62, .58, .46], 7, 7); b.put(() => b.lathe([[0, 0], [.09, .01], [.09, .16], [0, .17]], [.16, .17, .18], 5, 14), { y: -TANK - 1.55 }); b.put(() => { b.lathe([[0, 0], [.075, .01], [.088, .05], [.088, .52], [.075, .57], [.04, .60], [.022, .61], [.022, .66], [0, .66]], Y, 5, 16); b.lathe([[.0885, .30], [.092, .30], [.092, .35], [.0885, .35]], D, 6, 16); b.box(0, .64, 0, .06, .05, .06, S, 5); b.tube([[.03, .66, 0], [.14, .70, .02], [.20, .58, .06], [.17, .42, .10]], .010, D, 6, 6); b.put(() => b.lathe([[0, -.03], [.03, -.028], [.036, 0], [.03, .026], [0, .03]], Y, 6, 12), { x: .17, y: .40, z: .10, rx: PI / 2 }); }, { x: .11, y: -TANK - .3 }); for (const y of [-3, -5]) b.put(() => b.ring(.022, .008, Y, 6, 10, 6), { y, rx: PI / 2 }); const m = this.line = new THREE.Mesh(b.done(), this.hands.mat); m.frustumCulled = false; m.castShadow = true; m.visible = false; this.g.st.scene.add(m);
  }
  /** Pressure and mistakes hurt whether or not animals are allowed to. */
  harm(d, by) { const g = this.g; if (g.dead || g.mode !== 'play') return; g.surv.health -= d; g.shark.shake = 1; P.hurt.value = min(1, P.hurt.value + .25 + d * 2); g.save.p.stats.wounds++; g.sound('hit', g.shark.pos.x, g.shark.pos.y, g.shark.pos.z, .7); if (g.surv.health <= 0) g.die(by); }
  tell(k, t, d, a = 0) { if (this.told[k]) return; this.told[k] = 1; this.g.emit('say', { t, d, a }); }
  update(dt, inp) {
    if (!this.on) return; const g = this.g, s = g.shark, v = g.surv, d = s.depth, W = g.W, I = g.input, act = !g.dead && g.mode === 'play' && g.rig.mode !== 'free'; this.max = g.trial.c ? 40 : this.kit.d; s.limit = this.max + 1.5; this.camera.update(dt, inp, act); this.#work(dt, act);
    if (act && I.pressed('KeyF')) { this.lamp = !this.lamp; g.sound('click2', s.pos.x, s.pos.y, s.pos.z, .5); } this.look = damp(this.look, act && I.down('KeyR') ? 1 : 0, 9, dt); this.flash = max(0, this.flash - dt); this.#boat(dt);
    const top = s.top || d < .7, n2 = this.kit.n2 ?? .79, min0 = dt * RATE / 60; const up = this.last === null ? 0 : (this.last - d) / max(dt, .004); this.last = d; this.rate = damp(this.rate, abs(up) > 12 ? 0 : up, 3.4, dt);
    // nitrogen: in with depth and time, out again above, and much faster while resting at the boat
    this.t.load(top ? 0 : d, min0 * (top ? 14 : 1), n2);
    if (!top) {
      const D = this.dive ??= { t: 0, max: 0, safe: 0, hurt: 0, photos: 0, told: 0 }; D.t += dt * RATE; if (d > D.max) D.max = d; this.gap = 0;
      if (g.dead); else if (this.bar > 0) { this.bar = max(0, this.bar - breathed(d, s.effort, dt) * (g.boon?.air ?? 1) / this.kit.l * (g.trial.c ? 0 : 1)); v.breath = min(1, v.breath + dt / 3); v.under = 0; } else { v.breath = max(0, v.breath - dt / HOLD); if (!v.breath) { v.health -= dt * .06; P.hurt.value = max(P.hurt.value, .5); if (v.health <= 0) { g.die('noair'); return; } } }
      // the way up: no faster than ten metres a minute
      if (this.rate > 1.12 && d > .8) this.strain += (this.rate - 1) * dt / 6.5 * (1 + 10 / (10 + d)); else this.strain = max(0, this.strain - dt * .05); if (this.strain > .3) this.tell('fast', 'Too fast', 'Let go of Shift and rise slowly. The air in your lungs grows on the way up.', 1); if (this.strain > 1) { this.strain -= .6; D.hurt++; this.harm(.16, 'ascent'); this.g.emit('toast', 'You are coming up too fast'); }
      if (this.deco && d < this.deco[0] - 1.2 && !g.trial.c) { this.miss = (this.miss ?? 0) + dt; if (this.miss > 2.5) { this.miss = 0; D.hurt++; this.harm(.12, 'bends'); } } else this.miss = 0;
      if (D.max > 10 && d > 2.7 && d < 6.6 && !this.deco && D.safe < SAFETY) { D.safe += dt * RATE; if (D.safe >= SAFETY) { D.safe = SAFETY; g.audio?.chime('save'); g.emit('toast', 'Safety stop done'); } }
    } else {
      v.breath = min(1, v.breath + dt / 2); const D = this.dive; if (D) { if (!this.gap) this.#up(D); this.gap += dt; if (this.gap > 2.5) { this.#log(D); this.dive = null; } }
    }
    this.nx = (this.nx ?? 0) - dt; if (this.nx < 0) { this.nx = .25; this.deco = g.trial.c ? null : this.t.stop(n2); this.ndl = this.t.noStop(max(d, top ? 0 : 3), n2); }
    this.#refill(dt, d, top); this.#alarms(d, top); this.#breathe(s, top, dt);
  }
  /** E: whatever a mission offers to do with the hands, held for as long as it takes. */
  #work(dt, act) { const g = this.g, o = this.offer, h = g.shark.head; this.offer = null; const ok = act && o && !this.camera.held && hypot(o.a.x - h.x, o.a.y - h.y, o.a.z - h.z) < o.r; this.near = ok ? o : null; if (ok && g.input.down('KeyE', 'Use')) { this.use = o; this.prog += dt / (o.sec * (g.boon?.hands ?? 1)); if (this.prog >= 1) { this.prog = 0; o.do(); } } else { this.use = null; this.prog = max(0, this.prog - dt * 1.5); } }
  /** Out of the water: what the body thinks of how it got there. */
  #up(D) { const g = this.g; if (g.trial.c) return; const c = this.t.ceiling; if (c > .4 && this.deco) { D.hurt += 2; g.emit('say', { t: 'The bends', d: 'You left out a stop you needed. Nitrogen is bubbling in your blood.', a: 1 }); this.harm(min(.6, .22 + c * .05), 'bends'); } else if (D.max > 10.5 && D.safe < SAFETY) { D.hurt++; g.emit('say', { t: 'No safety stop', d: `After a dive below 10 m, wait at 5 m until the computer has counted 3 minutes.`, a: 1 }); this.harm(.12 * (1 - D.safe / SAFETY), 'bends'); } }
  #log(D) { const g = this.g, T = g.save.p.stats; if (D.t < 110 || D.max < 3.5 || g.trial.c) return; T.dives++; const o = g.weather.hour; if (o < 5.7 || o > 19.3) T.night++; if (D.max > 10.5 && !D.hurt) { T.clean++; g.gain(45 + min(60, D.max), 'Clean dive'); } g.emit('logged', D); g.checkpoint('Back at the surface', true); }
  /** Air is changed at the boat, and a spare tank hangs on the line below it. */
  #refill(dt, d, top) {
    const g = this.g, p = g.shark.pos, v = this.home; let on = null; if (v) { const near = hypot(p.x - v.x, p.z - v.z); if (top && near < v.len * .5 + 6) on = 'boat'; else if (this.line.visible && hypot(p.x - this.line.position.x, p.y + TANK, p.z - this.line.position.z) < 2.4 && this.bar < 120) on = 'line'; } const to = on === 'boat' ? FULL : 120; this.fill = on && this.bar < to - .5 ? on : null; if (!this.fill) { this.hush = 0; return; }
    if (!this.hush) { this.hush = 1; g.sound('hiss', p.x, p.y, p.z, .6); if (on === 'boat') g.emit('toast', 'The crew is changing your tank'); else g.emit('toast', 'Breathing from the spare tank'); } this.bar = min(to, this.bar + dt * (on === 'boat' ? 34 : 12)); if (this.bar >= to) { g.audio?.chime('tap'); this.told.low = this.told.out = 0; this.low = 0; if (on === 'boat') { g.emit('toast', 'Fresh tank'); g.emit('tank'); } } if (on === 'boat') g.surv.health = min(1, g.surv.health + dt * .03);
  }
  #alarms(d, top) {
    const g = this.g, D = this.dive, b = this.bar; let a = null; if (!top) {
      if (b <= 0) a = ['NO AIR', 'GO UP', 2]; else if (this.deco && d < this.deco[0] - .6) a = ['GO DOWN', `TO ${this.deco[0]} m`, 2]; else if (this.rate > 1.12 && d > 1) a = ['TOO FAST', 'SLOW DOWN', 2]; else if (d > this.max + .2) a = ['TOO DEEP', `LIMIT ${this.max} m`, 2]; else if (b < 30) a = ['LOW AIR', 'GO UP', 2]; else if (b < 60) a = ['AIR', 'TURN BACK', 1]; else if (!this.deco && this.ndl < 3 && d > 9) a = ['NO STOP', 'GO SHALLOWER', 1]; }
    if (a && (!this.alarm || this.alarm[0] !== a[0])) this.beep = 0; this.alarm = a; if (a && a[2] > 1 && (this.beep = (this.beep ?? 0) - g.dt) < 0) { this.beep = 1.1; g.sound('beep', g.shark.pos.x, g.shark.pos.y, g.shark.pos.z, .5); }
    if (g.trial.c) return; if (b < 60 && b > 0) this.tell('low', 'A quarter of your air is left', 'Start your way up, and keep enough for the stop at 5 m.', 1); if (b <= 0) this.tell('out', 'Your tank is empty', `You can hold your breath for ${HOLD} seconds. The spare tank hangs 5 m below the boat.`, 1); if (this.deco && !top) this.tell('deco', 'You have to stop on the way up', `Wait at ${this.deco[0]} m until the computer lets you go on.`, 1); if (d > this.max - .4 && !top) this.tell('deep', `${this.max} m is your limit`, this.cert.id === 'trimix' ? 'Nobody dives deeper than this on a tank.' : 'The next certificate takes you deeper.'); if (D && D.max > 12 && d < 9 && this.rate > .2 && D.safe < SAFETY) this.tell('safe', 'Safety stop', 'Stay between 3 and 6 m until the computer has counted 3 minutes.');
  }
  #breathe(s, top, dt) {
    const g = this.g, p = s.pos, r = s.puff; s.puff = ''; if (!r || g.dead) return; if (top || this.bar <= 0) return; if (r === 'in') g.sound('inhale', p.x, p.y, p.z, .34 + .3 * s.effort); else { g.sound('exhale', p.x, p.y, p.z, .42 + .25 * s.effort); const f = s.f, rx = cos(s.yaw), rz = -sin(s.yaw), n = 16 + 14 * s.effort | 0; for (const k of [1, -1]) g.fx.burst(K.bubble, p.x + rx * k * .11 + f.x * .06, p.y - .10 + f.y * .06, p.z + rz * k * .11 + f.z * .06, n, { spread: .035, vx: rx * k * .35, vz: rz * k * .35, vy: .15, jit: .22, size: .020, sj: 1.2, life: 6, delay: 1.0 }); } void dt;
  }
  /** The boat waits, and follows the bubbles when they move away. */
  #boat(dt) {
    const g = this.g, p = g.shark.pos, v = this.home; if (!v) { if ((this.again = (this.again ?? 0) - dt) < 0) { this.again = 6; const n = g.vessels.hire(BOAT, 34); if (n) { this.home = n; n.safe = 1; n.mind = { x: n.x, z: n.z, go: 0, turn: .35 }; } } return; }
    if (!g.vessels.list.includes(v)) { this.home = null; return; } const d = hypot(v.x - p.x, v.z - p.z), M = v.mind; if (d > 58 || M.go && d > 26) { const need = -v.t.D * 1.6 - 1.2, a = atan2(v.x - p.x, v.z - p.z), x = p.x + sin(a) * 20, z = p.z + cos(a) * 20; if (g.terrain.height(x, z) < need) { M.x = x; M.z = z; M.go = clamp((d - 16) * .12, 1, 4.2); } else M.go = 0; } else M.go = 0; if (d > 420) { g.vessels.fire(v); this.home = null; this.again = 0; return; }
    const m = v.o.matrixWorld.elements, k = -v.beam * .5 - .55, z0 = -v.len * .30, L = this.line; L.visible = v.speed < .8; L.position.set(m[0] * k + m[8] * z0 + m[12], .9, m[2] * k + m[10] * z0 + m[14]); L.rotation.set(sin(g.time * .5) * .02 + g.W.cur.z * .05, 0, cos(g.time * .43) * .02 - g.W.cur.x * .05);
  }
  /** Torch and camera flash, as lights for the world. */
  lamps(L) { if (!this.on) return; const c = this.g.cam, s = this.g.shark, pov = this.g.W.pov, f = s.f; if (this.flash > 0) { /* like a real one, the flash gives less light to what is close */ const k = clamp(((this.camera.best?.d ?? 3.5) / 5.5) ** 1.8, .07, 1); L.push([s.pos.x + f.x * .4, s.pos.y + .15, s.pos.z + f.z * .4, 20, 6 * k, 6 * k, 5.6 * k, 0, 0, 1]); } if (!this.lamp) return; const rx = cos(s.yaw), rz = -sin(s.yaw), a = pov ? .20 : .28, q = pov ? .45 : .75; void c; L.push([s.pos.x + rx * a + f.x * q, s.pos.y - .16 + f.y * q, s.pos.z + rz * a + f.z * q, 34, .92, .85, .74, 0, .80, 2]); }
  /** After the camera has moved: hands, mask and torch direction. */
  view(dt) {
    if (!this.on) return; this.bare = this.camera.taking; const g = this.g, st = g.st, c = st.camera, s = g.shark, pov = g.W.pov && !this.bare; this.warm = max(0, (this.warm ?? 0) - dt); this.mk = damp(this.mk ?? 0, g.W.pov ? 1 - s.zoom : 0, 7, dt); P.mask.value = this.bare ? 0 : this.mk; st.lampL = this.lamp ? .055 * (g.boon?.lamp ?? 1) ** 2 : 0; const dir = g.lampDir; if (dir) dir.set(s.f.x, s.f.y - .02, s.f.z).normalize();
    if (pov && !g.dead && s.zoom < .5) this.hands.update(dt, c, s, { read: this.look, shoot: this.camera.up ? 1 : 0, work: this.use ? 1 : 0, away: 0, lamp: this.lamp }, st); else this.hands.hide(); if ((this.ft = (this.ft ?? 0) - dt) < 0) { this.ft = .066; this.#face(); this.tex.needsUpdate = true; }
  }
  /** The frame has just been drawn. */
  after() { if (this.bare) { this.bare = false; this.camera.develop(); } }
  /** What the gauge in the corner shows: the tank, or the breath that is left once it is empty. */
  get gauge() { return this.bar > 0 ? this.bar / FULL : this.g.surv.breath; }
  // ---- the dive computer: one round screen, on the wrist and in the corner
  #face() {
    const c = this.x, g = this.g, s = g.shark, D = this.dive, d = max(0, s.depth), R = DIM / 2, a = this.alarm, blink = a && a[2] > 1 && g.time * 2.2 % 1 < .62, T = (t, x, y, z, col, w = 800, al = 'center') => { c.font = `${w} ${z}px ${HEAD}, sans-serif`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(t, x, y); }; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, DIM, DIM); c.save(); c.beginPath(); c.arc(R, R, R, 0, PI * 2); c.fillStyle = C.bg; c.fill(); c.clip();
    // compass: a strip that turns with the head, with the boat and the task on it
    const hd = -s.yaw, W = 2.1, at = b => { const e = atan2(sin(b - hd), cos(b - hd)); return abs(e) < W / 2 + .2 ? R + e / W * 400 : null; }; c.fillStyle = C.rim; c.fillRect(0, 0, DIM, 104); for (let i = 0; i < 24; i++) { const x = at(i * PI / 12); if (x === null) continue; const m = i % 6 === 0, h = i % 3 === 0; if (m) T('NESW'[i / 6], x, 74, 42, i ? C.foam : C.coral); else { c.fillStyle = h ? C.mist : C.reef; c.fillRect(x - 1.5, h ? 48 : 58, 3, h ? 26 : 14); } } const pin = (o, col, k) => { const b = atan2(o.x - s.pos.x, -(o.z - s.pos.z)); let e = atan2(sin(b - hd), cos(b - hd)); const out = abs(e) > W / 2 - .28; e = clamp(e, -W / 2 + .28, W / 2 - .28); const x = R + e / W * 400; c.fillStyle = col; c.beginPath(); if (k) { c.moveTo(x - 17, 84); c.lineTo(x + 17, 84); c.lineTo(x + 11, 99); c.lineTo(x - 11, 99); c.moveTo(x - 6, 82); c.lineTo(x + 6, 82); c.lineTo(x + 6, 74); c.lineTo(x - 2, 74); } else { c.moveTo(x, 76); c.lineTo(x + 12, 88); c.lineTo(x, 100); c.lineTo(x - 12, 88); } c.globalAlpha = out ? .55 : 1; c.fill(); c.globalAlpha = 1; }; if (this.home) pin(this.home, C.foam, 1); const m = g.trial.c ? g.trial.mark() : g.missions.cur?.mark?.(); if (m) pin(m, C.sun, 0); c.fillStyle = C.sun; c.beginPath(); c.moveTo(R - 9, 24); c.lineTo(R + 9, 24); c.lineTo(R, 38); c.fill();
    // depth
    const deep = d > this.max; if (blink) { c.fillStyle = C.coral; c.fillRect(0, 108, DIM, 138); } T(d < 100 ? d.toFixed(1) : d.toFixed(0), R + 6, 226, 142, blink ? C.bg : deep ? C.coral : C.foam); T('m', R + (d < 10 ? 86 : 122), 226, 42, blink ? C.bg : C.mist, 600, 'left');
    // how fast it is going up: ten bars for ten metres a minute, the rest is too much
    const r = this.rate; for (let i = 0; i < 7; i++) { const on = r > .16 + i * .2, y = 232 - i * 17; c.fillStyle = on ? i > 4 ? C.coral : i > 3 ? C.sun : C.cyan : blink ? 'rgba(3,20,28,.25)' : 'rgba(109,141,147,.28)'; c.fillRect(52 + (6 - i) * 0, y - 11, 34, 12); }
    // the line in the middle: an alarm, a stop, or the time that is left down here
    const y = 306, st = this.deco, safe = D && D.max > 10 && D.safe < SAFETY && d < 9.5 && !st; if (a) T(`${a[0]}. ${a[1]}`, R, y, 54, a[2] > 1 ? C.coral : C.sun); else if (st) T(`STOP ${st[0]} m, ${st[1]} min`, R, y, 54, C.sun); else if (safe) { const n = SAFETY - D.safe, on = d > 2.7 && d < 6.6; T(on ? `STOP ${floor(n / 60)}:${two(n % 60)}` : 'STOP AT 5 m', R, y, 58, C.sun); } else if (!D) T(this.fill ? 'NEW TANK' : 'SURFACE', R, y, 50, C.mist, 600); else { T('NO STOP', R - 8, y, 34, C.mist, 600, 'right'); T(`${this.ndl > 98 ? 99 : floor(this.ndl)} min`, R + 8, y, 54, this.ndl < 6 ? C.sun : C.cyan, 800, 'left'); }
    c.fillStyle = 'rgba(163,191,194,.22)'; c.fillRect(60, 326, 392, 2); T('DIVE TIME', 156, 362, 26, C.mist, 600); const t = D ? D.t : 0; T(`${floor(t / 60)}:${two(t % 60)}`, 156, 412, 54, C.foam); T('DEEPEST', 356, 362, 26, C.mist, 600); T(`${(D?.max ?? 0).toFixed(1)}`, 356, 412, 54, C.foam);
    // air round the bottom of the screen
    const q = this.bar / FULL, A0 = PI * .82, A1 = PI * .18, col = this.bar < 30 ? C.coral : this.bar < 60 ? C.sun : C.cyan; c.lineWidth = 22; c.strokeStyle = 'rgba(109,141,147,.28)'; c.beginPath(); c.arc(R, R, R - 20, A0, A1, true); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(R, R, R - 20, A0, lerp(A0, A1, q), true); c.stroke(); T(`${ceil(this.bar)} bar`, R, 462, 44, col); c.restore(); c.lineWidth = 6; c.strokeStyle = 'rgba(232,241,236,.28)'; c.beginPath(); c.arc(R, R, R - 3, 0, PI * 2); c.stroke();
  }
  rebase(dx, dz) { const M = this.home?.mind; if (M) { M.x += dx; M.z += dz; } if (this.line) { this.line.position.x += dx; this.line.position.z += dz; } }
}
void smooth; void rnd;
