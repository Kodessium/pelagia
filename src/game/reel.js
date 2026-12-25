// Good leaps film themselves. Filming starts when the animal races for the surface and is thrown away when no jump comes of it; a picture is taken at the highest point.
// Clips and pictures stay in this browser until the player saves or shares them. Nothing here runs, and nothing is allocated, while no leap is on its way.
import { SPECIES } from '../data/species.js';
import { meters } from '../ui/art.js';
import { U } from '../world/optics.js';
import { clamp } from '../core/noise.js';
const { min, max, round, floor, sin, cos, hypot, atan, PI } = Math, DB = 'pelagia-leaps', KEEP = 12, KINDS = /^(shark|orca|sperm)$/;
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const typeOf = () => { try { return TYPES.find(t => MediaRecorder.isTypeSupported(t)) ?? null; } catch { return null; } };
let db = null;
const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('leaps', { keyPath: 'id' }).createIndex('cid', 'cid'); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; });
const store = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('leaps', mode), r = f(t.objectStore('leaps')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
/** The filmed leaps of one character, the highest first. */
export const leapsOf = async cid => { try { return (await store('readonly', s => s.index('cid').getAll(cid))).filter(l => SPECIES[l.k] && l.h > 0).sort((a, b) => b.h - a.h); } catch { return []; } };
export const dropLeap = id => store('readwrite', s => s.delete(id)).catch(() => {});
export const dropLeaps = async cid => { for (const l of await leapsOf(cid)) await dropLeap(l.id); };
/** Keeps the highest ones. Returns the place it took, or 0. */
async function keep(leap) {
  const l = await leapsOf(leap.cid); if (l.length >= KEEP && l[KEEP - 1].h >= leap.h) return 0;
  for (let n = 0; n < 4; n++) { try { await store('readwrite', s => s.put(leap)); break; } catch { const w = l.pop(); if (!w || w.h > leap.h) return 0; await dropLeap(w.id); } }
  for (const w of l.slice(KEEP - 1)) await dropLeap(w.id); return 1 + l.filter(q => q.h > leap.h).length;
}
export class Reel {
  constructor(g) { this.g = g; this.st = null; this.wait = 0; g.on('leap', () => { if (this.st === 'run') { this.st = 'air'; this.t0 = this.t; this.#stand(); } }).on('land', () => { if (this.st === 'air') { this.st = 'tail'; this.tail = .95; } }); }
  get able() { const g = this.g; return g.set.film !== false && KINDS.test(g.shark.kind) && g.mode === 'play' && !g.dead; }
  /** Racing for the surface: fast, steep and nearly there. */
  #rising(s) { return s.vel.y > 2.3 && s.speed > s.max * .5 && s.pos.y < 0 && s.pos.y > -9 - s.L * .6 && !s.lift; }
  update(dt) {
    const g = this.g, s = g.shark; this.wait = max(0, this.wait - dt); if (this.ready !== s && this.able && s.pos.y < 0 && (this.since = this.since0 === s ? this.since + dt : (this.since0 = s, 0)) > 1.2) { this.ready = s; this.first = true; } if (!this.st) { if (!this.wait && this.able && !s.air && this.#rising(s)) this.#roll(); return; } if (!this.able) return this.cut(false); this.t += dt;
    if (this.st === 'run') { this.idle = this.#rising(s) ? 0 : this.idle + dt; if (this.idle > .8 || this.t > 8) this.cut(false); return; }
    if (s.lift) return this.cut(false); if (this.st === 'air') { const w = g.W.wave(s.pos.x, s.pos.z), h = max(s.pos.y, s.head.y) - w; this.h = max(this.h, h); this.mid = max(this.mid, s.pos.y - w); if (!this.img && s.vel.y <= .2) this.snap = true; if (this.t - this.t0 > 9) this.cut(false); } else if ((this.tail -= dt) < 0) this.cut(true);
  }
  #roll() {
    const g = this.g, V = g.st.renderer.domElement, tall = V.height > V.width * 1.1, low = g.st.tier === 'low', w = low ? 640 : 960, h = low ? 360 : 540, cv = this.cv ??= document.createElement('canvas'); if (cv.width !== (tall ? h : w) || cv.height !== (tall ? w : h)) { cv.width = tall ? h : w; cv.height = tall ? w : h; }
    this.c = cv.getContext('2d', { alpha: false }); Object.assign(this, { st: 'run', t: 0, idle: 0, h: 0, mid: 0, img: null, snap: false, last: 0, bits: [], rec: null }); this.type ??= typeOf() ?? '';
    if (!this.type || g.st.ms > 45) return; /* a machine that struggles takes the picture only */ this.#shoot();
    try { const st = cv.captureStream(30), a = g.audio?.tap?.(); if (a) st.addTrack(a); const r = new MediaRecorder(st, { mimeType: this.type, videoBitsPerSecond: low ? 2e6 : 4.5e6 }), bits = this.bits; r.ondataavailable = e => { if (e.data.size) bits.push(e.data); }; r.start(); this.rec = r; } catch { this.rec = null; }
  }
  /** Finds a place beside the leap to film it from: on the sunny side, over water, clear of boats. */
  #stand() {
    const g = this.g, s = g.shark, L = s.L, fx = -sin(s.yaw), fz = -cos(s.yaw), asp = g.st.camera.aspect, d = clamp(L * 1.45 + 3.2, 5, 23) * (asp < 1 ? 1.4 : 1), sun = U.sunDir.value, H = max(1, s.vel.y ** 2 / 19.6) + L * .5; let best = -99; const e = this.eye ??= { p: s.pos.clone(), at: s.pos.clone(), o: { x: 0, z: 0 } };
    for (const side of [1, -1]) for (const a of [.35, 0, .8, -.4]) { const X = side * -fz * cos(a) + fx * sin(a), Z = side * fx * cos(a) + fz * sin(a), x = s.pos.x + fx * L * .5 + X * d, z = s.pos.z + fz * L * .5 + Z * d, q = (X * sun.x + Z * sun.z) / (hypot(sun.x, sun.z) || 1) - (a === .35 ? 0 : .12) - (g.terrain.surface(x, z) > -.8 ? 9 : 0) - (g.vessels?.room({ x, y: 1.5, z }) ? 5 : 0); if (q > best) { best = q; e.p.set(x, 0, z); } }
    e.p.y = max(0, g.W.wave(e.p.x, e.p.z)) + .8 + L * .14; e.o = { x: s.pos.x, z: s.pos.z }; e.H = H; this.out = g.st.ms < (g.rig.mode === 'pov' ? 32 : 20); /* the view from outside is drawn beside the player's own */ e.fov = clamp(2 * atan(max((H + L * .7) * .60, L * .95 / asp) / d) * 180 / PI, 34, 84);
  }
  /** Points that camera at the animal, with the water still in the picture. */
  #aim() { const g = this.g, e = this.eye, s = g.shark; const k = g.st.camera.aspect < 1 ? .95 : .8; e.at.set(s.pos.x * k + e.o.x * (1 - k), max(e.H * .30, s.pos.y * .62 + e.H * .08), s.pos.z * k + e.o.z * (1 - k)); e.p.y = max(e.p.y, this.g.W.wave(e.p.x, e.p.z) + .5); return e; }
  /** One look from outside early in the dive: the animal is drawn for the first time there and has to be ready when it jumps. */
  warm() { const g = this.g, s = g.shark, p = s.pos.clone().addScaledVector(s.f, -s.L * .3); p.x += s.f.z * s.L * 1.4; p.z -= s.f.x * s.L * 1.4; this.first = false; g.aside(p, s.pos, 60, () => {}); }
  /** Seen through the animal's own eyes a leap is all sky, so the picture, and in that view the clip too, is taken from outside. */
  before() {
    const g = this.g, n = performance.now(); if (!this.eye || this.st === 'run') return; const film = this.rec && this.out && n - this.last > 30; if (!this.snap && !film) return; const e = this.#aim(); g.st.hold = max(g.st.hold, .6);
    g.aside(e.p, e.at, e.fov, () => { if (this.snap) { this.snap = false; this.#still(); } if (film) { this.last = n; this.#shoot(); } });
  }
  /** The frame has just been drawn: copy it while it is still there. */
  after() { const n = performance.now(); if (this.eye && this.st !== 'run' && this.out) return; if (this.rec && n - this.last > 30) { this.last = n; this.#shoot(); } }
  #shoot(cv = this.cv, c = this.c) { const V = this.g.st.renderer.domElement, k = max(cv.width / V.width, cv.height / V.height), w = cv.width / k, h = cv.height / k; try { c.drawImage(V, (V.width - w) / 2, (V.height - h) / 2, w, h, 0, 0, cv.width, cv.height); } catch { /* the frame is gone */ } if (this.img || cv !== this.cv) this.#sign(c, cv.width, cv.height); }
  /** Name, height and place along the lower edge. */
  #sign(c, W, H) {
    const g = this.g, u = min(W, H) / 540, x = 26 * u, y = H - 28 * u, G = c.createLinearGradient(0, H - 150 * u, 0, H); G.addColorStop(0, 'rgba(3,18,25,0)'); G.addColorStop(1, 'rgba(3,18,25,.78)'); c.fillStyle = G; c.fillRect(0, H - 150 * u, W, 150 * u); c.textBaseline = 'alphabetic'; const F = (w, s) => { c.font = `${w} ${round(s * u)}px 'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif`; };
    c.textAlign = 'left'; c.fillStyle = '#f5c451'; F(800, 58); const t = meters(max(this.h, .1)); c.fillText(t, x, y); const k = x + c.measureText(t).width + 16 * u; c.fillStyle = '#e8f1ec'; F(800, 28); c.fillText(SPECIES[g.shark.key].n, k, y - 22 * u); c.fillStyle = '#c6d6d5'; F(600, 21); c.fillText(g._r?.name ?? '', k, y + 1 * u); c.textAlign = 'right'; c.fillStyle = 'rgba(232,241,236,.9)'; F(800, 26); c.fillText('Pelagia', W - x, y);
  }
  #still() { const V = this.g.st.renderer.domElement, tall = V.height > V.width * 1.1, cv = document.createElement('canvas'), k = min(1, 1600 / max(V.width, V.height)); cv.width = tall ? floor(V.width * k) : floor(min(V.width, V.height * 16 / 9) * k); cv.height = tall ? floor(min(V.height, V.width * 16 / 9) * k) : floor(V.height * k); this.img = new Promise(ok => { this.#shoot(cv, cv.getContext('2d', { alpha: false })); cv.toBlob(b => ok(b), 'image/jpeg', .88); }); }
  /** Stops filming. Without keep everything is thrown away. */
  cut(good) {
    const g = this.g, s = g.shark, { rec, bits, img, h } = this; if (!this.st) return; this.st = null; this.rec = null; this.bits = []; this.wait = good ? 1.2 : 1; good = good && !!img && h >= max(.9, s.L * .4) && this.mid > s.L * .12;
    const leap = good && { id: `${g.save.p.cid}.${Date.now()}`, cid: g.save.p.cid, k: s.key, L: s.L, h: round(h * 100) / 100, r: g._r?.name ?? '', hour: g.weather.hour, t: Date.now(), type: rec?.mimeType ?? '' };
    const end = async () => { g.audio?.untap?.(); if (!leap) return; try { leap.img = await img; if (!leap.img) return; leap.clip = bits.length ? new Blob(bits, { type: leap.type.split(';')[0] }) : null; if (window.NOALBUM) { window.LEAP = leap; g.emit('filmed', { ...leap, place: 1 }); return; } const place = await keep(leap); if (place) g.emit('filmed', { ...leap, place }); } catch { /* storage blocked or full */ } };
    this.img = null; if (rec && rec.state !== 'inactive') { rec.onstop = () => { for (const t of rec.stream.getTracks()) t.stop(); end(); }; try { rec.stop(); } catch { end(); } } else end();
  }
}
