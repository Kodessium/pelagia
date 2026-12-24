// The diver's camera: what is in the picture, how good the picture is, and the album. Pictures never leave this browser.
import { SPECIES, SAME } from '../data/species.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { min, max, hypot, abs, tan, pow, floor, PI } = Math, ALBUM = 'pelagia.album.', KEEP = 36, W = 480, H = 320;
export const albumOf = cid => { try { const l = JSON.parse(localStorage.getItem(ALBUM + cid)); return Array.isArray(l) ? l.filter(p => p && SPECIES[p.k] && typeof p.img === 'string' && /^data:image\/(jpeg|png);base64,[\w+/=]+$/.test(p.img)) : []; } catch { return []; } };
export const forget = cid => { try { localStorage.removeItem(ALBUM + cid); } catch { /* storage blocked */ } };
/** The best picture of every kind stays; when it gets full, the weakest and oldest goes first. */
function keep(cid, p) {
  let l = albumOf(cid); const i = l.findIndex(q => q.k === p.k); if (i >= 0) { if (l[i].s > p.s) return false; l.splice(i, 1); } l.unshift(p); while (l.length > KEEP) { let w = l.length - 1; for (let k = l.length - 1; k > 0; k--) if (l[k].s < l[w].s) w = k; l.splice(w, 1); }
  for (let n = 0; n < 5; n++) { try { localStorage.setItem(ALBUM + cid, JSON.stringify(l)); return true; } catch { if (l.length < 3) return false; l = l.slice(0, floor(l.length * .7)); } } return false;
}
export class Camera {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.raise = 0; this.quick = 0; this.wait = 0; this.shot = null; this.best = null; this.tick = 0; this.last = null; this.busy = 0; }
  get up() { return this.quick > 0 || this.held; }
  update(dt, inp, act) {
    const g = this.g, s = g.shark; this.held = act && !!inp.aim; s.zoom = damp(s.zoom, this.held ? 1 : 0, 9, dt); if (s.zoom < .004) s.zoom = 0; this.quick = max(0, this.quick - dt); this.wait = max(0, this.wait - dt); if (act && inp.bite && !this.shot && !this.wait) { this.shot = { t: this.held ? .02 : .34 }; if (!this.held) this.quick = .95; this.wait = .85; }
    if ((this.tick -= dt) < 0) { this.tick = this.held || this.shot ? .06 : .3; this.best = this.held || this.shot ? this.judge() : null; } if (this.shot && !this.shot.take && (this.shot.t -= dt) <= 0) { this.shot.take = 1; g.scuba.flash = .16; }
  }
  /** Everything that could be the subject: animals, and the parts of a wreck a mission asks for. */
  #subjects(f) { const g = this.g; for (const q of g.fauna.groups) { if (!q.n || q.sleep > 0) continue; const r = min(g.W.vis, 12 + q.sp.L * 34), c = q.c; if (hypot(c.x - g.cam.x, c.y - g.cam.y, c.z - g.cam.z) > r + (q.rad ?? 30)) continue; if (q.isSchool) q.each((x, y, z, L) => f(x, y, z, L, q.sp, null, q)); else for (const a of q.list) f(a.x, a.y, a.z, a.L, q.sp, a, q); } for (const e of g.missions.cur?.parts ?? []) if (!e.done) f(e.x, e.y, e.z, e.L, null, null, null, e); }
  /** The best subject in front of the lens and how good a picture of it would be, 0 to 1. */
  judge() {
    const g = this.g, c = g.cam, cam = g.st.camera, s = g.shark, m = cam.matrixWorld.elements, asp = 1.5, th = tan(cam.fov * PI / 360) * min(1, cam.aspect / asp), vis = g.W.vis * .85, light = smooth(.004, .06, g.light ?? 1), calm = smooth(1.6, .25, hypot(s.yv, s.pv)); let b = null;
    this.#subjects((x, y, z, L, sp, a, q, part) => {
      const dx = x - c.x, dy = y - c.y, dz = z - c.z, w = dx * c.fx + dy * c.fy + dz * c.fz; if (w < .25) return; const u = (dx * m[0] + dy * m[1] + dz * m[2]) / w / th / asp, v = (dx * m[4] + dy * m[5] + dz * m[6]) / w / th, e = max(abs(u), abs(v)); if (e > .95) return;
      const d = hypot(dx, dy, dz); let ang = .85, long = L; if (a) { const k = (a.fx * dx + a.fy * dy + a.fz * dz) / d; ang = k > 0 ? .55 + .45 * Math.sqrt(1 - k * k) : max(.55 + .45 * Math.sqrt(1 - k * k), smooth(.6, .95, -k)); long = L * (.35 + .65 * Math.sqrt(1 - k * k)); }
      const share = long / (2 * w * th * asp), size = smooth(.045, .42, share) * smooth(2.4, 1.25, share), clear = smooth(vis, vis * .12, d), lit = max(light, d < 9 ? .95 - d * .03 : 0), k = pow(size, .62) * pow(smooth(1, .22, e), .5) * pow(clear, .6) * ang * pow(lit, .6) * (.45 + .55 * calm); if (!(k > (b?.k ?? .02) * (b && !part && b.part ? 1.6 : 1))) return; b = { k, sp, a, g: q, part, d, share, x, y, z, u, v, L };
    });
    if (b && this.#hidden(b)) b = null; if (b) b.stars = clamp(1 + floor(b.k * 5.4), 1, 5); return b;
  }
  #hidden(b) { const g = this.g, p = g.cam, l = b.d - b.L * .3; if (l < 1) return false; const t = l / b.d * .97, e = { x: p.x + (b.x - p.x) * t, y: p.y + (b.y - p.y) * t, z: p.z + (b.z - p.z) * t }; return !b.part && g.touch.reach(p, e, .04) < .97; }
  /** True while the frame being drawn is the picture itself: no hands, no mask, no labels. */
  get taking() { return !!this.shot?.take; }
  /** Right after that frame was drawn. */
  develop() {
    const g = this.g, T = g.save.p.stats, b = this.judge(), cv = this.cv ??= Object.assign(document.createElement('canvas'), { width: W, height: H }), V = g.st.renderer.domElement, p = g.shark.pos; this.shot = null; let img = null; try { const k = max(W / V.width, H / V.height), w = W / k, h = H / k; cv.getContext('2d').drawImage(V, (V.width - w) / 2, (V.height - h) / 2, w, h, 0, 0, W, H); img = cv.toDataURL('image/jpeg', .74); } catch { /* a picture that cannot be read back still counts */ }
    g.sound('shutter', p.x, p.y, p.z, .9); T.photos++; this.#startle(); const out = { b, stars: b?.stars ?? 0, sp: b?.sp ?? null, part: b?.part ?? null, img, up: 0, fresh: false }; if (b?.sp) { const id = SAME[b.sp.key] ?? b.sp.key, was = T.shots[id] ?? 0; out.key = id; out.fresh = !was && !g.trial.c; if (b.stars > was && !g.trial.c) { T.shots[id] = b.stars; T.stars += b.stars - was; out.up = b.stars - was; g.gain(12 * out.up + (b.stars === 5 ? 20 : 0), was ? 'Better picture' : 'New picture'); if (img && !window.NOALBUM) keep(g.save.p.cid, { k: id, s: b.stars, t: Date.now(), r: g._r?.name ?? '', d: Math.round(g.shark.depth), img }); } } this.last = out; if (g.dive) g.scuba.dive && g.scuba.dive.photos++; g.emit('photo', out);
  }
  /** The flash stops an animal that is coming for the diver. */
  #startle() { const g = this.g, c = g.cam; for (const m of g.fauna.foes.raid?.list ?? []) { const a = m.a, d = hypot(a.x - c.x, a.y - c.y, a.z - c.z); if (a.foe && a.foe.st !== 'leave' && d < 11 && ((a.x - c.x) * c.fx + (a.y - c.y) * c.fy + (a.z - c.z) * c.fz) / d > .75) { a.foe.bluffs++; a.foe.st = 'break'; a.foe.t = 3.4; g.emit('foeBluff', { sp: m.g.sp, n: a.foe.bluffs }); } } }
}
