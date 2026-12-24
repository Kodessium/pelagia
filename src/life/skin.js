// Skin painter: small composable pattern layers baked to an atlas (body in the top 75%, four fin tiles below).
import * as THREE from 'three/webgpu';
import { clamp, lerp, smooth, hash3 } from '../core/noise.js';
export const rgb = h => typeof h === 'number' ? [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255] : h;
const mix = (c, k, t) => { c[0] += (k[0] - c[0]) * t; c[1] += (k[1] - c[1]) * t; c[2] += (k[2] - c[2]) * t; };
function vn(x, y, s = 0) { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (i, j) => (hash3(X + i, Y + j, s) & 1023) / 1023; return lerp(lerp(h(0, 0), h(1, 0), a), lerp(h(0, 1), h(1, 1), a), b); }
let VS = 1; // rays and flatfish: their atlas is squeezed sideways, patterns are drawn that much finer across
let HD = false, OCT = false; // OCT: extra octaves for skins of 1024 px and more. HD: the player's own skin and other close-up animals get two more octaves
export const nz = (u, v, f, s = 0) => (v *= VS, OCT) ? vn(u * f, v * f * .5, s) * .5 + vn(u * f * 2.1, v * f * 1.05, s + 9) * .27 + vn(u * f * 4.7, v * f * 2.3, s + 4) * .14 + vn(u * f * 10.3, v * f * 5.1, s + 6) * .09 : vn(u * f, v * f * .5, s) * .6 + vn(u * f * 2.1, v * f * 1.05, s + 9) * .4;
const slitAt = (g0, g1, n, i, v) => g0 + (g1 - g0) * (i + .5) / n + .070 * (v - .50) * (v - .50) - .010 * (v - .5);
// back / flank / belly countershading with an organic edge. a,b: where flank starts and belly starts (0 back .. 1 belly)
export const cs = (back, side, belly, a = .32, b = .7, soft = .12, rag = .06, silver = .3) => { back = rgb(back); side = rgb(side); belly = rgb(belly); return (u, v) => { const n = (nz(u, v, 22, 3) - .5) * rag * 2, w = v + n, c = [...back]; mix(c, side, smooth(a - soft, a + soft, w)); mix(c, belly, smooth(b - soft, b + soft, w)); c.push(silver * smooth(a - soft, a + soft, w)); return c; }; };
export const bars = (list, k, v0 = -1, v1 = 2, soft = .012, wob = .02) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; const w = u + (nz(v, u, 7, 5) - .5) * wob; for (const [a, h] of list) mix(c, k, 1 - smooth(h / 2 - soft, h / 2 + soft, Math.abs(w - a))); }; };
export const rep = (n, a, b, h, k, v0, v1, soft, wob) => bars(Array.from({ length: n }, (_, i) => [a + (b - a) * i / (n - 1), h]), k, v0, v1, soft, wob);
export const line = (v0, h, k, u0 = 0, u1 = 1, soft = .02, bend = 0) => { k = rgb(k); return (c, u, v) => { if (u < u0 || u > u1) return; const w = v0 + bend * Math.sin(u * Math.PI); mix(c, k, (1 - smooth(h / 2 - soft, h / 2 + soft, Math.abs(v - w))) * smooth(u0, u0 + .04, u)); }; };
export const lines = (n, a, b, h, k, u0, u1, soft = .012) => { const L = Array.from({ length: n }, (_, i) => line(a + (b - a) * i / (n - 1), h, k, u0, u1, soft)); return (c, u, v) => L.forEach(f => f(c, u, v)); };
export const spots = (f, r, k, v0 = 0, v1 = 1, soft = .1, fill = .8, asp = .45, u0 = 0, u1 = 1) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1 || u < u0 || u > u1) return; const x = u * f, y = v * f * asp * VS, X = Math.floor(x), Y = Math.floor(y); let m = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = hash3(X + i, Y + j, 77); if ((h & 255) / 255 > fill) continue; const d = Math.hypot(X + i + .25 + (h >> 8 & 255) / 510 - x, Y + j + .25 + (h >> 16 & 255) / 510 - y) / (.7 + (h >>> 24) / 425); if (d < m) m = d; } mix(c, k, 1 - smooth(r - soft, r + soft, m)); }; };
export const patch = (u0, v0, ru, rv, k, soft = .25, rag = .2) => { k = rgb(k); return (c, u, v) => mix(c, k, 1 - smooth(1 - soft, 1 + soft, Math.hypot((u - u0) / ru, (v - v0) / rv) + (nz(u, v, 14, 6) - .5) * rag)); };
export const mottle = (k, f = 16, amt = .5, t = .5, v0 = 0, v1 = 1) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; mix(c, k, smooth(t - .12, t + .12, nz(u, v, f, 21)) * amt); }; };
export const fade = (u0, u1, k, v0 = -1, v1 = 2) => { k = rgb(k); return (c, u, v) => { if (v > v0 && v < v1) mix(c, k, smooth(u0, u1, u)); }; };
// Overlapping scales: each lies over the one behind it, every second row shifted by half. Returns the distance to the free edge of the scale at (x, y), 0 to 1, and how far the point is behind the edges that cover it.
function scaleAt(x, y) { const j = Math.floor(y); let e = 0, c = 1e9, s = 1; for (const k of [0, 1]) { const d = y - j - k, o = ((j + k) & 1) * .5, w = .62 * Math.sqrt(Math.max(0, 1 - d * d)), i = Math.ceil(x - o - w), q = i + o + w - x; s = Math.min(s, 1 - q); if (i + o < c) { c = i + o; e = q; } } return [e, s]; }
export const net = (f, k, w = .1, v0 = 0, v1 = 1, asp = .5) => { k = rgb(k); return Object.assign((c, u, v) => { if (v < v0 || v > v1) return; const [e, s] = scaleAt(u * f, v * f * asp); mix(c, k, Math.max(1 - smooth(w * .9, w * 1.9, e), (1 - smooth(0, w * .8, s)) * .5) * .8); }, { net: [f, f * asp] }); };
export const gill = (u0 = .24, k = 0x101418, amt = .16) => { k = rgb(k); return (c, u, v) => { if (v < .22 || v > .92) return; const x = u - u0 + Math.pow((v - .55) * 1.6, 2) * .07; mix(c, k, (1 - smooth(.002, .012, Math.abs(x))) * amt); }; };
export const mouth = (u1 = .06, v0 = .55, k = 0x1a1010) => { k = rgb(k); return (c, u, v) => { if (u < u1) mix(c, k, (1 - smooth(.006, .03, Math.abs(v - v0 - u * .8))) * .7); }; };
export const slits = (g0, g1, n, v0, v1, k = 0x14161a) => { k = rgb(k); return (c, u, v) => { if (HD || v < v0 || v > v1) return; for (let i = 0; i < n; i++) { const x = slitAt(g0, g1, n, i, v); mix(c, k, (1 - smooth(.0008, .0045, Math.abs(u - x))) * .85 * smooth(v0, v0 + .05, v) * (1 - smooth(v1 - .05, v1, v))); } }; };
// Bake a species: base(u,v)->rgba, layers mutate rgba, fins {D,C,P,V}: [root, tip?, opacity?, pattern?]
// Both painters return plain bytes, so they can run on any processor core (see core/workshop.js). y0 to y1: only these rows.
export function painting(sp, W = 512, hd = false, y0 = 0, y1 = W / 2) {
  HD = hd; OCT = hd || W >= 1024; VS = sp.vs ?? 1; const fishy = !!sp.g.body?.fishy;
  const H = W / 2, d = new Uint8Array(W * (y1 - y0) * 4), B = Math.floor(H * .755), def = sp.f ?? {}, any = def.all ?? [0x777777, 0x999999, .8], F = ['D', 'C', 'P', 'V'].map(k => def[k] ?? any).map(f => ({ a: rgb(f[0]), b: rgb(f[1] ?? f[0]), o: f[2] ?? .85, fn: f[3] }));
  if (!def.P && !hd && sp.L < 2.4 && sp.an.m === 'lat') { const q = sp.p[0](.36, .44); F[2].a = [...F[2].a]; F[2].b = [...F[2].b]; mix(F[2].a, q, .72); mix(F[2].b, q, .5); } /* side fins are thin: the flank shows through */
  for (let y = y0, k = 0; y < y1; y++) { for (let x = 0; x < W; x++, k += 4) {
    let c; if (y < B) { const u = x / W, v = Math.min(1, y / (H * .75)); c = sp.p[0](u, v); for (let i = 1; i < sp.p.length; i++) sp.p[i](c, u, v); const g = .94 + nz(u, v, 60, 2) * .12; c[0] *= g; c[1] *= g; c[2] *= g; }
    else { const t = x / W * 4, i = Math.min(3, t | 0), cc = clamp((t - i - .04) / .92), s = clamp((y / H - .78) / .2), f = F[i]; c = [...f.a]; mix(c, f.b, smooth(.25, .95, s)); const ray = .5 + .5 * Math.sin(cc * 74 + s * 5); const q = fishy ? 1 : 1 - (1 - ray) * (hd ? .025 : .16 * (1 - f.o * .5)); c[0] *= q; c[1] *= q; c[2] *= q; c.push(f.o); f.fn?.(c, cc, s); }
    d[k] = clamp(c[0]) * 255; d[k + 1] = clamp(c[1]) * 255; d[k + 2] = clamp(c[2]) * 255; d[k + 3] = clamp(c[3]) * 255;
  } }
  HD = OCT = false; VS = 1; return d;
}
/** Colour (srgb) or relief bytes as a texture. */
export const skinMap = (d, W, colour, fine = true) => { const t = new THREE.DataTexture(d, W, W / 2, THREE.RGBAFormat, THREE.UnsignedByteType); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = fine ? 8 : 4; t.needsUpdate = true; return t; };
// Relief that belongs to the anatomy: gill flaps, nostrils, electroreceptor pores, lateral line, lips, fin roots, old scars.
// RG slope along and across the body, B cavity, A scar tissue.
export function shaping(sp, W = 2048) {
  if (sp.g.body?.fishy) return shapingFish(sp, W); if (!sp.g.plan) return shapingBeast(sp, W);
  const d = sp.g.plan, H = W / 2, B = Math.floor(H * .755), h = new Float32Array(W * B), cav = new Float32Array(W * B).fill(1), scar = new Float32Array(W * B), J = d.jaw, [g0, g1, gn, v0, v1] = d.gills, E = Math.exp, gs = (x, s) => E(-x * x / (s * s)), vOf = y => y / (H * .75), px = 1 / W, py = 1 / (H * .75);
  const area = (u0, u1, a, b, f) => { for (let y = Math.max(0, Math.floor(a / py)); y < Math.min(B, Math.ceil(b / py)); y++) for (let x = Math.max(0, Math.floor(u0 * W)); x < Math.min(W, Math.ceil(u1 * W)); x++) f(x * px, vOf(y), y * W + x); };
  area(g0 - .03, g1 + .03, v0 - .03, v1 + .03, (u, v, k) => { let H1 = 0, c = 1; for (let i = 0; i < gn; i++) { const z = i / gn, e = smooth(v0 - .02 + z * .05, v0 + .07 + z * .05, v) * (1 - smooth(v1 - .09 - z * .06, v1 + .02 - z * .06, v)), x = u - slitAt(g0, g1, gn, i, v); if (x < 0) H1 += .0017 * e * E(x / .0060); H1 -= .0010 * e * gs(x - .0004, .0009); c *= 1 - .90 * e * gs(x - .0004, .0007 + .0005 * e); if (x > 0) c *= 1 - .30 * e * E(-x / .0030); } h[k] += H1; cav[k] *= clamp(c, .05, 1); });
  if (!d.hammer) { const un = J.a * .70, vn2 = .73; area(un - .02, un + .02, vn2 - .14, vn2 + .14, (u, v, k) => { const q = v - vn2, x = u - un - 1.2 * q * q, m = gs(x, .0032) * gs(q, .055); h[k] -= .0036 * m; cav[k] *= 1 - .9 * Math.min(1, m * 1.3); h[k] += .0010 * gs(x + .006, .004) * gs(q, .06); }); }
  { const cu = .0042, cv = .026; area(.004, .085, .20, 1, (u, v, k) => { const X = Math.floor(u / cu), Y = Math.floor(v / cv); let m = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = hash3(X + i, Y + j, 41); if ((q & 255) > 105) continue; const a = (X + i + .2 + (q >> 8 & 255) / 425) * cu - u, b = ((Y + j + .2 + (q >> 16 & 255) / 425) * cv - v) * .32; m = Math.max(m, gs(Math.hypot(a, b), .00062)); } const f = (1 - smooth(.045, .085, u)) * smooth(.2, .34, v); h[k] -= .0003 * m * f; cav[k] *= 1 - .34 * m * f; }); }
  area(.29, .97, .3, .46, (u, v, k) => { const m = gs(v - .375 - .012 * Math.sin(u * 9), .006); h[k] -= .00012 * m; cav[k] *= 1 - .06 * m; });
  { const vm = t => t <= J.a ? 1 : t >= J.b ? J.c : 1 - (1 - J.c) * Math.pow((t - J.a) / (J.b - J.a), .5); area(J.a, J.b + .03, J.c - .14, 1, (u, v, k) => { if (u <= J.b) { const q = v - vm(u); cav[k] *= 1 - (q < 0 ? .42 * gs(q, .016) : .5 * gs(q, .03)); } const a = (u - J.b) / .020, m = a > -.15 && a < 1 ? gs(v - (J.c - .010 - .085 * Math.max(a, 0)), .010) * (1 - Math.max(a, 0)) : 0; h[k] -= .0012 * m; cav[k] *= 1 - .6 * m; }); }
  if (d.eye) { const ve = Math.acos(clamp(d.eye.y ?? .3)) / Math.PI, te = d.eye.t, r = d.eye.r / (d.bl ?? .8); area(te - r * 3, te + r * 3, ve - r * 12, ve + r * 12, (u, v, k) => { const q = Math.hypot(u - te, (v - ve) * .26) / r; cav[k] *= 1 - .5 * gs(q - .9, .5); h[k] -= .0006 * gs(q - 1.35, .3); }); }
  for (const f of d.fins) if (f.h > .03 && (f.k === 'P' || f.k === 'D')) { const c = (f.a + f.b) / 2, w = (f.b - f.a) / 2, v = f.k === 'D' ? 0 : f.v; area(c - w * 2.2, c + w * 2.2, v - .2, v + .2, (u, q, k) => { const m = Math.hypot(Math.max(0, Math.abs(u - c) - w) / .018, (q - v) / .055); cav[k] *= 1 - (f.k === 'P' ? .20 : .34) * gs(m, 1); }); }
  area(.93, .98, 0, 1, (u, v, k) => { const m = gs(u - .952, .006) * (gs(v, .16) + gs(v - 1, .16)); h[k] -= .0026 * m; cav[k] *= 1 - .3 * m; });
  let r = hash3(sp.key.length, sp.key.charCodeAt(0), 5); const R = () => ((r = Math.imul(r ^ r >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 8) / 16777216; for (let i = 0; i < (sp.L > 2 ? 15 : 7); i++) { const u0 = .10 + R() * .72, a0 = .06 + R() * .6, l = .012 + R() * R() * .07, an = (R() - .5) * 2.2, n = 1 + (R() * 3.4 | 0), bend = (R() - .5) * 6; for (let q = 0; q < n; q++) { const uo = u0 + q * .004 * Math.sin(an), vo = a0 + q * .016 * Math.cos(an); for (let s = 0; s < l; s += px * .5) { const w = Math.sin(s / l * Math.PI), u = uo + Math.cos(an) * s, v = vo + Math.sin(an) * s * 3.4 + bend * s * s; const X = Math.round(u * W), Y = Math.round(v / py); for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const xx = X + x, yy = Y + y; if (xx < 0 || xx >= W || yy < 0 || yy >= B) continue; const m = gs(Math.hypot(x, y), 1.15 * w + .2), k = yy * W + xx; if (m > scar[k]) scar[k] = m * .9; } } } }
  const o = new Uint8Array(W * H * 4), bl = d.bl ?? .8, su = W / 2 / bl, sv = H * .75 / 2 / .27, c8 = v => clamp(v * .5 + .5) * 255; for (let y = 0, k = 0; y < H; y++) { for (let x = 0; x < W; x++, k += 4) { if (y < B) { const i = y * W + x, a = h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)], b = h[Math.min(B - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]; o[k] = c8(a * su); o[k + 1] = c8(b * sv); o[k + 2] = cav[i] * 255; o[k + 3] = scar[i] * 255; } else { const cc = x / W * 4 % 1; o[k] = c8(.016 * Math.sin(cc * 190 + y * .02) * smooth(.4, 1, cc)); o[k + 1] = 128; o[k + 2] = 255; o[k + 3] = 0; } } }
  return o;
}

/** How many scales a bony fish has along and around one side, [0, 0] if its skin is bare. Follows the painted net of a species when it has one. */
export function scaleCount(sp) {
  const d = sp.g.body; if (!d?.fishy || (d.bare && !sp.sc) || sp.sc === 0) return [0, 0]; const n = sp.p.find(q => q.net)?.net; if (n && !sp.sc) return n; const N = (sp.sc ?? (d.spiny ? 48 : 85)) / .76; let a = 0, b = 0; for (const [, T, B, w] of d.prof) { a = Math.max(a, (T + B) / 2); b = Math.max(b, w); } return [N, Math.PI * Math.sqrt((a * a + b * b) / 2) * N / ((d.bl ?? .8) * .98)];
}
// Relief of a bony fish: lips and jaw, nostrils, eye socket, cheek and gill cover, lateral line. RG slope along and across, B cavity, A where scales grow.
export function shapingFish(sp, W = 512) {
  const d = sp.g.body, H = W / 2, B = Math.floor(H * .755), h = new Float32Array(W * B), cav = new Float32Array(W * B).fill(1), E = Math.exp, gs = (x, s) => E(-x * x / (s * s)), go = d.go ?? .24, ge = v => go - Math.pow((v - .55) * 1.6, 2) * .07, e = d.eye ?? { t: -1, r: .01, y: .3 }, ve = Math.acos(clamp(e.y ?? .3)) / Math.PI, um = d.mo ?? .062, dp = Math.max(...d.prof.map(q => q[1] + q[2])), er = e.r / (d.bl ?? .8), kv = dp * 1.25 / (d.bl ?? .8), bare = !scaleCount(sp)[0], o = new Uint8Array(W * H * 4), bl = d.bl ?? .8, su = W / 2 / bl, sv = H * .75 / 2 / (dp * 1.25), c8 = v => clamp(v * .5 + .5) * 255, M = new Float32Array(W * B);
  for (let y = 0; y < B; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = Math.min(1, y / (H * .75)), k = y * W + x, a = smooth(.14, .26, v) * (1 - smooth(.84, .97, v)), g = u - ge(v); let q = 0, c = 1;
    q += g < 0 ? .0052 * E(g / .030) * a : 0; q -= .0014 * gs(g - .004, .005) * a; c *= 1 - .46 * gs(g - .004, .0036) * a; if (g > 0) c *= 1 - .22 * E(-g / .014) * a; /* gill cover and the shadow behind it */
    const p = g + .068 - .03 * Math.abs(v - .6); if (!d.bare) { q += p < 0 ? .0020 * E(p / .014) * a : 0; c *= 1 - .20 * gs(p - .003, .004) * a; } /* cheek bone */
    if (u < um * 1.5) { const z = v - .5 - .045 * Math.pow(u / um, 1.6), f = 1 - smooth(um * .82, um * 1.08, u); q -= .0045 * gs(z, .016) * f; q += .0022 * (gs(z - .055, .030) + gs(z + .055, .030)) * f; c *= 1 - .86 * gs(z, .0125) * f; const w = u - um; c *= 1 - .34 * gs(w - .006, .006) * gs(z - .02, .07); }
    for (const i of [0, 1]) { const X = (u - e.t * (.50 + i * .13)) / .0052, Y = (v - ve - .01 + i * .012) * kv / .0052; const m = E(-(X * X + Y * Y)); q -= .0012 * m; c *= 1 - .72 * m; } /* nostrils */
    { const r = Math.hypot(u - e.t, (v - ve) * kv) / er; q -= .0022 * gs(r - 1.22, .22); q += .0012 * gs(r - 1.7, .3); c *= 1 - .55 * gs(r - 1.06, .16); }
    { const l = v - (.355 + .05 * smooth(.25, .75, u) - .03 * Math.sin((u - .25) * 4.2) * (u > .25)), f = smooth(go, go + .03, u) * (1 - smooth(.95, 1, u)); q -= .0004 * gs(l, .010) * f; c *= 1 - .20 * gs(l, .0075) * f; }
    for (const n of d.fins) if (n.k === 'D' || n.k === 'A' || n.k === 'P') { const m = (n.a + n.b) / 2, w = (n.b - n.a) / 2, z = n.k === 'D' ? 0 : n.k === 'A' ? 1 : n.v ?? .56, j = Math.hypot(Math.max(0, Math.abs(u - m) - w) / .02, (v - z) / (n.k === 'P' ? .05 : .035)); c *= 1 - .30 * gs(j, 1); }
    q += .0016 * (nz(u, v, 9, 31) - .5) + (d.bare ? .0014 * (nz(u, v, 60, 12) - .5) : 0); h[k] = q; cav[k] = clamp(c, .04, 1); M[k] = bare ? 0 : (smooth(-.012, .006, g) + (1 - smooth(-.012, .006, g)) * .42 * smooth(e.t * 1.25, e.t * 1.7, u)) * (1 - .7 * smooth(.975, 1, u));
  }
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { if (y < B) { const i = y * W + x, a = h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)], b = h[Math.min(B - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]; o[k] = c8(a * su); o[k + 1] = c8(b * sv); o[k + 2] = cav[i] * 255; o[k + 3] = M[i] * 255; } else { o[k] = o[k + 1] = 128; o[k + 2] = 255; o[k + 3] = 0; } }
  return o;
}

// ---- turtles ----
/** The horn plate of a turtle's shell at b (0 neck .. 1 tail) and s (0 spine .. 1 rim): distance to its border, number, and the place seen from its growth centre. */
export function scuteAt(b, s) {
  const m = b * 5 - Math.floor(b * 5), s0 = .19 + .10 * (1 - Math.abs(m - .5) * 2), s1 = .84; let d, id, cb, cs; const e = x => .5 - Math.abs(x - Math.floor(x) - .5);
  if (s < s0) { d = Math.min(e(b * 5) / 5 * 1.5, (s0 - s) * .9); id = Math.floor(b * 5); cb = (id + .75) / 5; cs = 0; } else if (s < s1) { d = Math.min(e(b * 5 - .5) / 5 * 1.5, (s - s0) * .9, s1 - s); id = 10 + Math.floor(b * 5 - .5); cb = (id - 10 + 1.3) / 5; cs = .36; } else { d = Math.min(e(b * 13) / 13 * 1.5, (s - s1) * .9, (1.02 - s) * 2); id = 30 + Math.floor(b * 13); cb = (id - 30 + .8) / 13; cs = .9; }
  return [d, id, (b - cb) * 1.6, s - cs];
}
const shellAt = (u, v) => [(u - .12) / .6, v * 2];
/** Horn plates: rays of the second colour from each growth centre, seams of the third. */
export const scutes = (ray, seam, amt = .8, fine = 9) => { ray = rgb(ray); seam = rgb(seam); return (c, u, v) => { if (u > .735 || v > .5) return; const [b, s] = shellAt(u, v), [d, id, x, y] = scuteAt(b, s), a = Math.atan2(y, x), r = Math.hypot(x, y), n = nz(a * .9 + id * 3.7, .3 + r * .5, fine, 8) * .7 + nz(u, v, 30, 4) * .3; mix(c, ray, smooth(.46, .60, n) * amt * smooth(.0, .03, r)); mix(c, seam, (1 - smooth(.004, .011, d)) * .85); }; };
/** Small plates or skin scales of any shape with lines between them. */
export const cells = (f, k, w = .12, u0 = 0, u1 = 1, v0 = 0, v1 = 1, asp = .5, amt = .85) => { k = rgb(k); return (c, u, v) => { if (u < u0 || u > u1 || v < v0 || v > v1) return; const g = cellEdge(u * f, v * f * asp * VS); mix(c, k, (1 - smooth(w * .5, w, g)) * amt); }; };
function cellEdge(x, y) { const X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = hash3(X + i, Y + j, 55), d = Math.hypot(X + i + .15 + (h & 255) / 364 - x, Y + j + .15 + (h >> 8 & 255) / 364 - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
/** What the skin of an animal that is neither shark nor bony fish is made of. */
export const coat = sp => sp.coat ?? (/seal|raft/i.test(sp.b) ? 'fur' : /penguin|plunger/.test(sp.b) ? 'feather' : sp.b === 'turtle' ? 'shell' : sp.an.m === 'squid' ? 'soft' : sp.an.m === 'crab' || /Amphipod|krill/.test(sp.key) ? 'crust' : sp.b === 'grazer' ? 'lizard' : /dolphin|whale|orca|dugong/i.test(sp.b) ? 'sleek' : 'rough');
/** Small skin plates on a flipper: for the fin tiles. */
export const plates = (k, fx, fy, w = .14, amt = .85) => { k = rgb(k); return (c, x, s) => mix(c, k, (1 - smooth(w * .5, w, cellEdge(x * fx, s * fy))) * amt); };
// Relief of everything else: mouths, blowholes, throat pleats, shell plates, toes in a flipper. Same channels as for the fish; A marks fur, feathers or scales.
export function shapingBeast(sp, W = 512) {
  const d = sp.g.body ?? {}, H = W / 2, B = Math.floor(H * .755), h = new Float32Array(W * H), cav = new Float32Array(W * H).fill(1), M = new Float32Array(W * H).fill(1), E = Math.exp, gs = (x, s) => E(-x * x / (s * s)), K = coat(sp), bl = d.bl ?? (K === 'shell' ? 1.1 : .5), dp = d.prof ? Math.max(...d.prof.map(q => q[1] + q[2])) : .3, su = W / 2 / bl, sv = H * .75 / 2 / Math.max(.08, dp * 1.25), c8 = v => clamp(v * .5 + .5) * 255, o = new Uint8Array(W * H * 4), e = d.eye, ve = e ? Math.acos(clamp(e.y ?? .3, -1, 1)) / Math.PI : 0, kv = dp * 1.25 / bl, er = e ? e.r / bl : 1, mo = d.mouth, pl = d.pleats; VS = sp.vs ?? 1; OCT = W >= 1024;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, u = x / W; let q = 0, c = 1, m = 1;
    if (y >= B) { const i = Math.min(3, u * 4 | 0), cc = (u * 4 - i - .04) / .92, s = (y / H - .78) / .2; if (K === 'fur') q = .0022 * Math.abs(Math.sin(cc * 15.7)) * smooth(0, .3, s); if (K === 'shell') { const g = cellEdge(cc * 9, s * 13); q = .0035 * smooth(0, .3, g); c = .55 + .45 * smooth(.03, .22, g); } h[k] = q; cav[k] = c; M[k] = 1 - .4 * smooth(.6, 1, s); continue; }
    const v = Math.min(1, y / (H * .75));
    if (mo) { const [um, v0, v1, arch = 0] = mo, a = Math.min(1, u / um), z = v - (v0 + (v1 - v0) * Math.pow(a, 1.5) - arch * Math.sin(a * Math.PI)), f1 = 1 - smooth(um * .94, um * 1.05, u); q -= .0050 * gs(z, .012) * f1; q += .0016 * (gs(z - .05, .03) + gs(z + .05, .03)) * f1; c *= 1 - .82 * gs(z, .0085) * f1; }
    if (d.blow) { const X = (u - d.blow) / .007, Y = v * kv / .010, r = Math.hypot(X, Y); q += .0022 * gs(r - 1.7, .7); c *= 1 - .85 * gs(X - .8 * Y * Y * .4, .45) * gs(Y, 1.3); }
    if (pl) { const [n, u0, u1, v0] = pl, z = (v - v0) / (1 - v0) * (n - 1), f1 = smooth(u0, u0 + .02, u) * (1 - smooth(u1 - .10, u1, u)) * smooth(v0 - .02, v0 + .01, v); if (f1 > 0) { const w = Math.abs(z - Math.round(z)); q -= .0038 * gs(w, .16) * f1; c *= 1 - .62 * gs(w, .11) * f1; } }
    if (d.prune) q += d.prune * (nz(u * .35, v, 46, 14) - .5) * smooth(.30, .42, u);
    if (e) { const r = Math.hypot(u - e.t, (v - ve) * kv) / er; q -= .0020 * gs(r - 1.25, .25); q += .0022 * gs(r - 1.8, .4); c *= 1 - .6 * gs(r - 1.1, .22); }
    if (K === 'fur') { if (u < .05) { const X = u / .0042, Y = (v - .36) / .07; c *= 1 - .9 * gs(Math.hypot(X - .8, Y), .8); } const w = smooth(.012, .02, u) * (1 - smooth(.034, .046, u)) * smooth(.40, .46, v) * (1 - smooth(.60, .66, v)); if (w > 0) { const X = u * 420, Y = v * 46, g = Math.hypot(X - Math.floor(X) - .5, Y - Math.floor(Y) - .5); c *= 1 - .6 * w * gs(g, .24); } }
    if (K === 'shell') { if (u < .735) { m = 0; if (v < .5) { const [b, s] = shellAt(u, v), [z] = scuteAt(b, s); if (!sp.leather) { q += .0085 * smooth(0, .022, z) + .0007 * Math.sin(z * 520) * smooth(.01, .03, z); c *= .42 + .58 * smooth(.002, .014, z); } else { const r = Math.abs((v / .5 * 3.5) % 1 - .5) * 2; q += .010 * gs(1 - r, .16); } } else { const z = Math.min(Math.abs((u - .12) / .6 * 6 % 1 - .5), 1); c *= 1 - .3 * gs(z - .5, .03); } } else { const g = cellEdge(u * 74, v * 17); q += .0040 * smooth(0, .3, g); c *= .55 + .45 * smooth(.03, .22, g); } }
    if (K === 'rough') { const n = u > .3 && u < .9 ? gs(v - .05, .012) * smooth(.62, .8, nz(u * 9, .1, 40, 3) * 1.3) : 0; q += .0025 * n; }
    q += .0018 * (nz(u, v, 8, 31) - .5) * (K === 'sleek' ? 1.6 : 1); h[k] = q; cav[k] = clamp(c, .05, 1); M[k] = m;
  }
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) { const i = y * W + x, a = h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)], b = y === B || y === B - 1 ? 0 : h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]; o[k] = c8(a * su); o[k + 1] = c8(b * sv); o[k + 2] = cav[i] * 255; o[k + 3] = M[i] * 255; }
  VS = 1; OCT = false; return o;
}
