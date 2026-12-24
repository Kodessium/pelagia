// Skin painter: small composable pattern layers baked to an atlas (body in the top 75%, four fin tiles below).
import * as THREE from 'three/webgpu';
import { clamp, lerp, smooth, hash3 } from '../core/noise.js';
export const rgb = h => typeof h === 'number' ? [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255] : h;
const mix = (c, k, t) => { c[0] += (k[0] - c[0]) * t; c[1] += (k[1] - c[1]) * t; c[2] += (k[2] - c[2]) * t; };
function vn(x, y, s = 0) { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (i, j) => (hash3(X + i, Y + j, s) & 1023) / 1023; return lerp(lerp(h(0, 0), h(1, 0), a), lerp(h(0, 1), h(1, 1), a), b); }
export const nz = (u, v, f, s = 0) => vn(u * f, v * f * .5, s) * .6 + vn(u * f * 2.1, v * f * 1.05, s + 9) * .4;
// back / flank / belly countershading with an organic edge. a,b: where flank starts and belly starts (0 back .. 1 belly)
export const cs = (back, side, belly, a = .32, b = .7, soft = .12, rag = .06, silver = .3) => { back = rgb(back); side = rgb(side); belly = rgb(belly); return (u, v) => { const n = (nz(u, v, 22, 3) - .5) * rag * 2, w = v + n, c = [...back]; mix(c, side, smooth(a - soft, a + soft, w)); mix(c, belly, smooth(b - soft, b + soft, w)); c.push(silver * smooth(a - soft, a + soft, w)); return c; }; };
export const bars = (list, k, v0 = -1, v1 = 2, soft = .012, wob = .02) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; const w = u + (nz(v, u, 7, 5) - .5) * wob; for (const [a, h] of list) mix(c, k, 1 - smooth(h / 2 - soft, h / 2 + soft, Math.abs(w - a))); }; };
export const rep = (n, a, b, h, k, v0, v1, soft, wob) => bars(Array.from({ length: n }, (_, i) => [a + (b - a) * i / (n - 1), h]), k, v0, v1, soft, wob);
export const line = (v0, h, k, u0 = 0, u1 = 1, soft = .02, bend = 0) => { k = rgb(k); return (c, u, v) => { if (u < u0 || u > u1) return; const w = v0 + bend * Math.sin(u * Math.PI); mix(c, k, (1 - smooth(h / 2 - soft, h / 2 + soft, Math.abs(v - w))) * smooth(u0, u0 + .04, u)); }; };
export const lines = (n, a, b, h, k, u0, u1, soft = .012) => { const L = Array.from({ length: n }, (_, i) => line(a + (b - a) * i / (n - 1), h, k, u0, u1, soft)); return (c, u, v) => L.forEach(f => f(c, u, v)); };
export const spots = (f, r, k, v0 = 0, v1 = 1, soft = .1, fill = .8, asp = .45, u0 = 0, u1 = 1) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1 || u < u0 || u > u1) return; const x = u * f, y = v * f * asp, X = Math.floor(x), Y = Math.floor(y); let m = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = hash3(X + i, Y + j, 77); if ((h & 255) / 255 > fill) continue; const d = Math.hypot(X + i + .25 + (h >> 8 & 255) / 510 - x, Y + j + .25 + (h >> 16 & 255) / 510 - y) / (.7 + (h >>> 24) / 425); if (d < m) m = d; } mix(c, k, 1 - smooth(r - soft, r + soft, m)); }; };
export const patch = (u0, v0, ru, rv, k, soft = .25, rag = .2) => { k = rgb(k); return (c, u, v) => mix(c, k, 1 - smooth(1 - soft, 1 + soft, Math.hypot((u - u0) / ru, (v - v0) / rv) + (nz(u, v, 14, 6) - .5) * rag)); };
export const mottle = (k, f = 16, amt = .5, t = .5, v0 = 0, v1 = 1) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; mix(c, k, smooth(t - .12, t + .12, nz(u, v, f, 21)) * amt); }; };
export const fade = (u0, u1, k, v0 = -1, v1 = 2) => { k = rgb(k); return (c, u, v) => { if (v > v0 && v < v1) mix(c, k, smooth(u0, u1, u)); }; };
export const net = (f, k, w = .1, v0 = 0, v1 = 1, asp = .5) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; const y = v * f * asp, x = u * f + (Math.floor(y) & 1) * .5, a = Math.abs(x - Math.floor(x) - .5), b = Math.abs(y - Math.floor(y) - .5); mix(c, k, smooth(.5 - w, .5, Math.max(a, b)) * .8); }; };
export const gill = (u0 = .24, k = 0x101418, amt = .4) => { k = rgb(k); return (c, u, v) => { if (v < .22 || v > .92) return; const x = u - u0 + Math.pow((v - .55) * 1.6, 2) * .07; mix(c, k, (1 - smooth(.002, .012, Math.abs(x))) * amt); }; };
export const mouth = (u1 = .06, v0 = .55, k = 0x1a1010) => { k = rgb(k); return (c, u, v) => { if (u < u1) mix(c, k, (1 - smooth(.006, .03, Math.abs(v - v0 - u * .8))) * .7); }; };
export const slits = (g0, g1, n, v0, v1, k = 0x14161a) => { k = rgb(k); return (c, u, v) => { if (v < v0 || v > v1) return; for (let i = 0; i < n; i++) { const x = g0 + (g1 - g0) * (i + .5) / n; mix(c, k, (1 - smooth(.0008, .0045, Math.abs(u - x))) * .85 * smooth(v0, v0 + .05, v) * (1 - smooth(v1 - .05, v1, v))); } }; };
// Bake a species: base(u,v)->rgba, layers mutate rgba, fins {D,C,P,V}: [root, tip?, opacity?, pattern?]
export function bake(sp, W = 512) {
  const H = W / 2, d = new Uint8Array(W * H * 4), B = Math.floor(H * .755), def = sp.f ?? {}, any = def.all ?? [0x777777, 0x999999, .8], F = ['D', 'C', 'P', 'V'].map(k => def[k] ?? any).map(f => ({ a: rgb(f[0]), b: rgb(f[1] ?? f[0]), o: f[2] ?? .85, fn: f[3] }));
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    let c; if (y < B) { const u = x / W, v = Math.min(1, y / (H * .75)); c = sp.p[0](u, v); for (let i = 1; i < sp.p.length; i++) sp.p[i](c, u, v); const g = .94 + nz(u, v, 60, 2) * .12; c[0] *= g; c[1] *= g; c[2] *= g; }
    else { const t = x / W * 4, i = Math.min(3, t | 0), cc = clamp((t - i - .04) / .92), s = clamp((y / H - .78) / .2), f = F[i]; c = [...f.a]; mix(c, f.b, smooth(.25, .95, s)); const ray = .5 + .5 * Math.sin(cc * 74 + s * 5); const q = 1 - (1 - ray) * .16 * (1 - f.o * .5); c[0] *= q; c[1] *= q; c[2] *= q; c.push(f.o); f.fn?.(c, cc, s); }
    d[k] = clamp(c[0]) * 255; d[k + 1] = clamp(c[1]) * 255; d[k + 2] = clamp(c[2]) * 255; d[k + 3] = clamp(c[3]) * 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
