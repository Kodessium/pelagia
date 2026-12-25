// Quadtree terrain streaming from worker threads, plus the seabed material.
import * as THREE from 'three/webgpu';
import { Fn, uniform, texture, attribute, float, int, vec2, vec3, vec4, dot, max, min, mix, normalize, pow, smoothstep, abs, clamp, length, sin, cos, exp, positionWorld, positionLocal, normalLocal, cameraPosition, varying, step, cross } from 'three/tsl';
import { U, tex, lit } from './optics.js';
import { createTerrain, terrainConfig } from './terrainGen.js';
const LAYERS = ['sand', 'coralsand', 'rock', 'reef', 'algae', 'basalt', 'mud', 'snow'], IX = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
const LOOK = { // sediment, hard ground, encrusting life, tints
  reef: ['coralsand', 'reef', 'algae', [1.3, 1.24, 1.1], [1.15, .98, .86], [1.05, .74, .8]], wall: ['coralsand', 'reef', 'algae', [1.2, 1.14, 1], [.85, .78, .76], [.95, .6, .7]],
  kelp: ['sand', 'rock', 'algae', [.82, .78, .68], [.62, .6, .56], [.72, .5, .38]], volcanic: ['sand', 'basalt', 'algae', [.62, .58, .52], [.7, .68, .68], [.75, .7, .5]],
  bank: ['coralsand', 'reef', 'algae', [1.62, 1.58, 1.46], [1, .95, .85], [.8, .8, .5]], meadow: ['sand', 'rock', 'algae', [1.2, 1.12, .95], [.8, .78, .7], [.6, .68, .4]],
  shelf: ['sand', 'rock', 'algae', [.9, .84, .7], [.66, .62, .55], [.66, .52, .4]], polar: ['mud', 'rock', 'algae', [.9, .92, .92], [.55, .56, .6], [.6, .45, .42]],
  slope: ['mud', 'rock', 'algae', [.85, .82, .76], [.55, .54, .52], [.6, .5, .45]], seamount: ['sand', 'basalt', 'algae', [.8, .76, .68], [.65, .63, .6], [.7, .5, .45]],
  open: ['mud', 'basalt', 'mud', [1.05, .92, .78], [.6, .58, .55], [.7, .65, .6]], trench: ['mud', 'basalt', 'mud', [1, .9, .76], [.62, .6, .58], [.75, .7, .62]], vents: ['mud', 'basalt', 'mud', [.55, .52, .48], [.55, .53, .55], [.85, .6, .35]],
};
async function bitmap(url, S) { const r = await fetch(url), b = await createImageBitmap(await r.blob(), { resizeWidth: S, resizeHeight: S, resizeQuality: 'high' }), c = new OffscreenCanvas(S, S), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); return x.getImageData(0, 0, S, S).data; }
export async function loadSeabedTextures(S = 1024) {
  const A = new Uint8Array(S * S * 4 * LAYERS.length), B = new Uint8Array(A.length), base = import.meta.env.BASE_URL + 'tex/';
  await Promise.all(LAYERS.map(async (n, l) => { const [d, r, o, h] = await Promise.all(['diff', 'nor', 'rough', 'disp'].map(s => bitmap(`${base}${n}_${s}.jpg`, S))); for (let i = 0, k = l * S * S * 4; i < S * S * 4; i += 4, k += 4) { A[k] = d[i]; A[k + 1] = d[i + 1]; A[k + 2] = d[i + 2]; A[k + 3] = h[i]; B[k] = r[i]; B[k + 1] = r[i + 1]; B[k + 2] = o[i]; B[k + 3] = 255; } }));
  const mk = (d, cs) => { const t = new THREE.DataArrayTexture(d, S, S, LAYERS.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  tex.seaA = mk(A, THREE.SRGBColorSpace); tex.seaB = mk(B, THREE.NoColorSpace);
}
const UT = { sed: uniform(0, 'int'), hard: uniform(2, 'int'), bio: uniform(4, 'int'), tS: uniform(new THREE.Vector3(1, 1, 1)), tH: uniform(new THREE.Vector3(1, 1, 1)), tB: uniform(new THREE.Vector3(1, 1, 1)), land: uniform(new THREE.Vector3(.2, .26, .12)), snow: uniform(9e3), ripple: uniform(1), pale: uniform(0) };
/** The colour of the seabed at a point, without its light: an octopus wears it. hard: 0 sand to 1 rock, bio: how overgrown. */
export function seabedTone(P, N0, hard, bio) {
  const A = (uv, l) => texture(tex.seaA, uv).depth(l), n1 = texture(tex.noise, P.xz.div(61)).r, n2 = texture(tex.noise, P.xz.div(11.7)).g, us = P.xz.div(2.1), sA = mix(A(us, UT.sed), A(us.mul(.23).add(.4), UT.sed), .12), cS = mix(sA.rgb.mul(UT.tS), vec3(.80, .765, .69).mul(dot(sA.rgb, vec3(.3, .5, .2)).mul(.55).add(.76)), UT.pale).mul(n1.mul(.4).add(.8));
  const w = pow(abs(N0), vec3(5)), W = w.div(w.x.add(w.y).add(w.z)), k = 1 / 3.4, X = P.zy.mul(k), Y = P.xz.mul(k), Z = P.xy.mul(k), hA = A(X, UT.hard).mul(W.x).add(A(Y, UT.hard).mul(W.y)).add(A(Z, UT.hard).mul(W.z)), bA = A(Y.mul(1.7), UT.bio), spl = texture(tex.noise, P.xz.add(P.yy.mul(.6)).div(5.3)), crust = mix(UT.tB, mix(vec3(.85, .35, .42), vec3(.8, .62, .25), smoothstep(.4, .6, spl.g)), smoothstep(.55, .7, spl.r).mul(.6)), bm = clamp(bio.mul(1.25).mul(smoothstep(.28, .62, n1.mul(.5).add(n2.mul(.5)))), 0, 1);
  const cH = mix(hA.rgb.mul(UT.tH).mul(A(Y.mul(.17), UT.hard).a.mul(.8).add(.55)), mix(vec3(dot(bA.rgb, vec3(.3, .55, .15))), bA.rgb, .3).mul(crust).mul(2.1), bm), hb = smoothstep(-.12, .12, hard.sub(.5).add(hA.a.sub(sA.a).mul(.35)).add(n2.sub(.5).mul(.3))); return vec4(mix(cS, cH, hb), mix(sA.a, hA.a, hb));
}
function seabedMaterial(low) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'seabed'; const mat = varying(attribute('aMat', 'vec4')), gn = varying(attribute('normal', 'vec3'));
  m.positionNode = Fn(() => { const p = positionLocal, w = p.xz.add(positionWorldXZ()).sub(cameraPosition.xz); return vec3(p.x, p.y.sub(dot(w, w).div(2 * 6371000)), p.z); })();
  const A = (uv, l) => texture(tex.seaA, uv).depth(l), B = (uv, l) => texture(tex.seaB, uv).depth(l);
  m.colorNode = Fn(() => {
    const P = positionWorld.add(vec3(U.origin.x, 0, U.origin.y)).toVar(), N0 = normalize(gn).toVar(), d = length(cameraPosition.sub(positionWorld)).toVar(), w = pow(abs(N0), vec3(5)).toVar(); w.divAssign(w.x.add(w.y).add(w.z));
    const n1 = texture(tex.noise, P.xz.div(61)).r, n2 = texture(tex.noise, P.xz.div(11.7)).g, far = smoothstep(8, 45, d);
    // Sediment: planar, with current-aligned ripples.
    const us = P.xz.div(2.1), sA = mix(A(us, UT.sed), A(us.mul(.23).add(.4), UT.sed), far.mul(.7).add(.12)).toVar(), sB = B(us, UT.sed).toVar();
    const rd = normalize(U.current.xz.add(vec2(.01, .02))), rp = dot(P.xz, rd).mul(6.6).add(n1.mul(26)).add(n2.mul(3.5)), rA = smoothstep(.35, .62, texture(tex.noise, P.xz.div(43)).g).mul(UT.ripple).mul(exp(d.mul(-.045))).mul(float(1).sub(mat.z.mul(.8))), rs = cos(rp).add(cos(rp.mul(2)).mul(.35)).mul(.26).mul(rA);
    const nS = normalize(vec3(sB.x.mul(2).sub(1).mul(.8).sub(rd.x.mul(rs)), 1, sB.y.mul(2).sub(1).mul(-.8).sub(rd.y.mul(rs)))), cS = mix(sA.rgb.mul(UT.tS), vec3(.80, .765, .69).mul(dot(sA.rgb, vec3(.3, .5, .2)).mul(.55).add(.76)), UT.pale).mul(n1.mul(.4).add(.8)).mul(sin(rp).mul(rA).mul(.10).add(1));
    // Hard ground: triplanar so walls and overhangs hold detail.
    const k = 1 / 3.4, X = P.zy.mul(k), Y = P.xz.mul(k), Z = P.xy.mul(k), hA = A(X, UT.hard).mul(w.x).add(A(Y, UT.hard).mul(w.y)).add(A(Z, UT.hard).mul(w.z)).toVar();
    const t = (uv, l) => B(uv, l).xy.mul(2).sub(1), hx = t(X, UT.hard), hy = t(Y, UT.hard), hz = t(Z, UT.hard); const nH = normalize(vec3(0, hx.y, hx.x).mul(w.x).add(vec3(hy.x, 0, hy.y.negate()).mul(w.y)).add(vec3(hz.x, hz.y, 0).mul(w.z)).mul(1.15).add(N0));
    const mac = A(Y.mul(.17), UT.hard).a, bm = clamp(mat.y.mul(1.25).mul(smoothstep(-.15, .55, N0.y.add(n2.sub(.5)))).mul(smoothstep(.28, .62, n1.mul(.5).add(n2.mul(.5)))), 0, 1);
    const bA = A(Y.mul(1.7), UT.bio), spl = texture(tex.noise, P.xz.add(P.yy.mul(.6)).div(5.3)), crust = mix(UT.tB, mix(vec3(.85, .35, .42), vec3(.8, .62, .25), smoothstep(.4, .6, spl.g)), smoothstep(.55, .7, spl.r).mul(.6));
    const cH = mix(hA.rgb.mul(UT.tH).mul(mac.mul(.8).add(.55)), mix(vec3(dot(bA.rgb, vec3(.3, .55, .15))), bA.rgb, .3).mul(crust).mul(2.1), bm);
    const hb = smoothstep(-.12, .12, mat.x.sub(.5).add(hA.a.sub(sA.a).mul(.35)).add(n2.sub(.5).mul(.3)).add(float(1).sub(N0.y).mul(.7)).sub(smoothstep(.9, 1, N0.y).mul(.06))).toVar();
    const col = mix(cS, cH, hb).toVar(), rough = mix(float(.92), float(.72), hb), nS2 = normalize(vec3(nS.x.add(N0.x), nS.y.mul(N0.y), nS.z.add(N0.z))), N = normalize(mix(nS2, nH, hb)).toVar();
    // Dry land: beach, then vegetation or snow.
    const h = P.y, wet = smoothstep(1.6, .1, h), g = smoothstep(2.5, 9, h.add(n2.mul(5))).mul(smoothstep(.55, .8, N0.y)), sn = smoothstep(UT.snow, UT.snow.add(20), h.add(n1.mul(30))).mul(smoothstep(.45, .75, N0.y));
    const land = mix(mix(col, UT.land.mul(n2.mul(.9).add(.55)), g), vec3(.86, .9, .95), sn); col.assign(mix(col, land, step(0, h))); col.mulAssign(mix(float(1), float(.62), wet.mul(step(0, h))));
    return vec4(lit({ albedo: col, N, rough: rough.sub(wet.mul(step(0, h)).mul(.35)), spec: float(.035), ao: mat.w.mul(hA.a.mul(.4).add(.72)).clamp(.25, 1.1), wrap: float(.05) }), 1);
  })();
  return m;
}
const objXZ = uniform(new THREE.Vector2()).onObjectUpdate(({ object }, self) => self.value.set(object.position.x, object.position.z)); const positionWorldXZ = () => objXZ;

// Nearest point of a triangle, kept in best when it beats what is there.
const best = { d: 0, x: 0, y: 0, z: 0, n: false };
function near(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v = 0, w = 0;
  if (!(d1 <= 0 && d2 <= 0)) { const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) v = 1; else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3); else { const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) w = 1; else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6); else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const q = 1 / (va + vb + vc); v = vb * q; w = vc * q; } } } } } }
  const x = ax + abx * v + acx * w, y = ay + aby * v + acy * w, z = az + abz * v + acz * w, d = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2; if (d < best.d) { best.d = d; best.x = x; best.y = y; best.z = z; best.n = true; }
}
export class Terrain {
  constructor(scene, { workers = Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1)), maxLevel = 9, detail = 1.25 } = {}) {
    this.group = new THREE.Group(); scene.add(this.group); this.mat = seabedMaterial(); this.n = 65; this.min = 32; this.maxLevel = maxLevel; this.detail = detail; this.live = new Map(); this.pend = null; this.epoch = 0; this.id = 0; this.cb = new Map(); this.q = [];
    this.w = Array.from({ length: workers }, () => { const w = new Worker(new URL('./terrainWorker.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = ({ data }) => { w.busy--; const c = this.cb.get(data.id); this.cb.delete(data.id); if (c) c(data); this.#pump(); }; w.onerror = e => console.error('terrain worker', e.message); return w; });
    const n = this.n, ix = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    const s = n * n; for (let i = 0; i < n - 1; i++) { const q = [[i, i + 1, s + i, s + i + 1, 0], [(n - 1) * n + i, (n - 1) * n + i + 1, s + n + i, s + n + i + 1, 1], [i * n, (i + 1) * n, s + 2 * n + i, s + 2 * n + i + 1, 1], [i * n + n - 1, (i + 1) * n + n - 1, s + 3 * n + i, s + 3 * n + i + 1, 0]]; for (const [a, b, c, d, f] of q) f ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
    this.index = new THREE.BufferAttribute(new Uint16Array(ix), 1); this.grid = null; this.last = new THREE.Vector3(1e9, 0, 0);
  }
  request(msg, cb, pri = 1) { msg.id = ++this.id; msg.epoch = this.epoch; this.cb.set(msg.id, cb); pri ? this.q.push(msg) : this.q.unshift(msg); this.#pump(); }
  #pump() { for (;;) { if (!this.q.length) return; const w = this.w.reduce((a, b) => b.busy < a.busy ? b : a); if (w.busy > 1) return; w.busy++; w.postMessage(this.q.shift()); } }
  // Point the world at a new place on Earth. keep: metres to shift existing chunks by (re-anchoring while swimming).
  setWorld(earth, lat, lon, region, site, keep) {
    const cfg = terrainConfig(earth, lat, lon, region.site.kind, site); this.cfg = cfg; this.gen = createTerrain(cfg); this.epoch++; for (const m of this.q) this.cb.delete(m.id); this.q.length = 0; this.pend = null; this.w.forEach(w => w.postMessage({ type: 'cfg', cfg, epoch: this.epoch }));
    if (keep) { for (const c of this.live.values()) { c.mesh.position.x += keep[0]; c.mesh.position.z += keep[1]; } this.old = [...this.live.values()]; this.live = new Map(); } else { for (const c of this.live.values()) this.#free(c); this.live.clear(); }
    this.grid = null; this.last.set(1e9, 0, 0); const L = LOOK[region.site.kind] ?? LOOK.shelf; UT.sed.value = IX[L[0]]; UT.hard.value = IX[L[1]]; UT.bio.value = IX[L[2]]; UT.tS.value.set(...L[3]); UT.tH.value.set(...L[4]); UT.tB.value.set(...L[5]); U.bounce.value.set(...L[3]).multiplyScalar(region.site.depth < 60 ? .42 : .08);
    const a = Math.abs(lat); UT.snow.value = a > 60 ? 6 : a > 45 ? 700 : 3500; UT.land.value.set(...(region.id === 'redsea' ? [.42, .32, .2] : a > 60 ? [.2, .2, .18] : a > 34 ? [.16, .2, .09] : [.09, .19, .05])); UT.ripple.value = region.site.depth < 400 ? 1 : .35; UT.pale.value = { bank: .72, reef: .4, wall: .4, meadow: .3 }[region.site.kind] ?? 0; /* white carbonate sand */
  }
  height(x, z) { return this.gen.height(x, z); }
  // ---- the seabed exactly as it is drawn: what bodies and cameras lean on
  #at(x, z) { const has = c => { const m = c.mesh.position; return x >= m.x && z >= m.z && x < m.x + c.size && z < m.z + c.size; }; if (this.hot && !this.hot.gone && has(this.hot)) return this.hot; for (const c of this.live.values()) if (has(c)) return this.hot = c; for (const c of this.old ?? []) if (has(c)) return this.hot = c; return this.hot = null; }
  surface(x, z) {
    const c = this.#at(x, z); if (!c) return this.gen.height(x, z); const n = this.n, s = c.size / (n - 1), m = c.mesh.position, P = c.mesh.geometry.attributes.position.array, u = (x - m.x) / s, v = (z - m.z) / s, i = Math.min(u | 0, n - 2), j = Math.min(v | 0, n - 2), a = u - i, b = v - j, k = (j * n + i) * 3 + 1, A = P[k], B = P[k + 3], C = P[k + n * 3], D = P[k + n * 3 + 3];
    if (i + j & 1) return a + b <= 1 ? A + a * (B - A) + b * (C - A) : D + (1 - a) * (C - D) + (1 - b) * (B - D); return b >= a ? A + b * (C - A) + a * (D - C) : A + a * (B - A) + b * (D - B);
  }
  /** What the ground is made of: 0 sand to 1 rock, and how overgrown it is. */
  stuff(x, z) { const c = this.#at(x, z); if (!c) return [.5, .3]; const n = this.n, s = c.size / (n - 1), m = c.mesh.position, i = Math.round((x - m.x) / s), j = Math.round((z - m.z) / s), a = c.mesh.geometry.attributes.aMat, k = Math.min(n - 1, j) * n + Math.min(n - 1, i); return [a.getX(k), a.getY(k)]; }
  /** How deep a ball sits in the seabed (0: clear of it). N is the way out: from the nearest triangle, so ledges and walls push sideways. */
  press(x, y, z, r, N) {
    const h = this.surface(x, z), c = this.hot; if (y - h > r * 5 + .6) return 0; if (y < h || !c) { const e = Math.max(.3, r * .6), nx = this.surface(x - e, z) - this.surface(x + e, z), nz = this.surface(x, z - e) - this.surface(x, z + e), l = Math.hypot(nx, 2 * e, nz); N.x = nx / l; N.y = 2 * e / l; N.z = nz / l; return Math.max(0, r - (y - h) * N.y); }
    const n = this.n, s = c.size / (n - 1), m = c.mesh.position, P = c.mesh.geometry.attributes.position.array, ox = m.x, oz = m.z, H = (i, j) => i >= 0 && j >= 0 && i < n && j < n ? P[(j * n + i) * 3 + 1] : this.surface(ox + i * s, oz + j * s), i0 = Math.floor((x - r - ox) / s), i1 = Math.floor((x + r - ox) / s), j0 = Math.floor((z - r - oz) / s), j1 = Math.floor((z + r - oz) / s); best.d = r * r; best.n = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const A = H(i, j), B = H(i + 1, j), C = H(i, j + 1), D = H(i + 1, j + 1); if (A < y - r && B < y - r && C < y - r && D < y - r) continue; const X = ox + i * s, Z = oz + j * s; if (i + j & 1) { near(x, y, z, X, A, Z, X, C, Z + s, X + s, B, Z); near(x, y, z, X + s, B, Z, X, C, Z + s, X + s, D, Z + s); } else { near(x, y, z, X, A, Z, X, C, Z + s, X + s, D, Z + s); near(x, y, z, X, A, Z, X + s, D, Z + s, X + s, B, Z); } }
    if (!best.n) return 0; const d = Math.sqrt(best.d) || 1e-6; N.x = (x - best.x) / d; N.y = (y - best.y) / d; N.z = (z - best.z) / d; return r - d;
  }
  // Cheap bilinear ground lookup for crowds; falls back to the exact function.
  ground(x, z) { const g = this.grid; if (g) { const u = (x - g.x0) / g.step, v = (z - g.z0) / g.step, i = u | 0, j = v | 0, n = g.n; if (u >= 0 && v >= 0 && i < n - 1 && j < n - 1) { const a = u - i, b = v - j, k = j * n + i, h = g.h; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b; } } return this.gen.height(x, z); }
  #free(c) { c.gone = true; this.group.remove(c.mesh); c.mesh.geometry.dispose(); }
  #want(cam) {
    const out = [], S = this.min * 2 ** this.maxLevel, rec = (x, z, s) => { const dx = Math.max(x - cam.x, 0, cam.x - x - s), dz = Math.max(z - cam.z, 0, cam.z - z - s), d = Math.hypot(dx, dz, Math.max(0, cam.y - 30) * .5); if (s > this.min && d < s * this.detail) { const h = s / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); } else out.push([x, z, s, d]); };
    const X = Math.floor(cam.x / S - .5) * S, Z = Math.floor(cam.z / S - .5) * S; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) rec(X + i * S, Z + j * S, S); return out.sort((a, b) => a[3] - b[3]);
  }
  update(cam, viewDist) {
    if (!this.gridBusy && (!this.grid || Math.hypot(cam.x - this.grid.cx, cam.z - this.grid.cz) > 24)) { const n = 96, step = 3, x0 = Math.floor(cam.x / step - n / 2) * step, z0 = Math.floor(cam.z / step - n / 2) * step, cx = cam.x, cz = cam.z, ep = this.epoch; this.gridBusy = true; this.request({ type: 'grid', x0, z0, n, step }, r => { this.gridBusy = false; if (r.h && ep === this.epoch) this.grid = { x0, z0, n, step, h: r.h, cx, cz }; }, 0); }
    if (!this.pend && this.last.distanceTo(cam) > 6) {
      this.last.copy(cam); const want = this.#want(cam), keys = new Set(want.map(w => w.slice(0, 3).join())); const miss = want.filter(w => !this.live.has(w.slice(0, 3).join()));
      if (miss.length) { const P = this.pend = { keys, left: miss.length, add: [], ep: this.epoch }; for (const [x0, z0, size] of miss) this.request({ type: 'chunk', x0, z0, size, n: this.n }, r => { if (P !== this.pend || r.stale) return; P.add.push([x0, z0, size, r]); if (!--P.left) { this.#swap(P); } }); }
    }
    const under = cam.y < -1.5; for (const c of this.live.values()) { const b = c.box, dx = Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), dy = Math.max(b.min.y - cam.y, 0, cam.y - b.max.y), dz = Math.max(b.min.z - cam.z, 0, cam.z - b.max.z); c.mesh.visible = !under || Math.hypot(dx, dy, dz) < viewDist; }
  }
  #swap(P) {
    for (const [x0, z0, size, r] of P.add) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(r.mat, 4, true)); g.setIndex(this.index); g.boundingBox = new THREE.Box3(new THREE.Vector3(0, r.lo - 4, 0), new THREE.Vector3(size, r.hi, size)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, this.mat); m.position.set(x0, 0, z0); m.receiveShadow = true; m.castShadow = size <= 64; this.group.add(m); this.live.set([x0, z0, size].join(), { mesh: m, size, box: new THREE.Box3(new THREE.Vector3(x0, r.lo, z0), new THREE.Vector3(x0 + size, r.hi, z0 + size)) }); }
    for (const [k, c] of this.live) if (!P.keys.has(k)) { this.#free(c); this.live.delete(k); } if (this.old) { this.old.forEach(c => this.#free(c)); this.old = null; } this.pend = null; this.ready = true;
  }
}
