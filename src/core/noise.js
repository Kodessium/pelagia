// Double-precision lattice noise. Evaluated on metre-scale sphere coordinates (up to 6.4e6), so it is
// continuous over the whole planet and identical in workers and on the main thread.
const { floor, imul, abs, sqrt } = Math;
export function hash3(x, y, z) { let h = imul(x, 374761393) ^ imul(y, 668265263) ^ imul(z, 1440662683); h = imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
/** Chance for everything that lives. A daily challenge deals from the day's own deck, so every player meets the same animals; deal(null) goes back to real chance. */
let deck = null; export const rnd = () => deck ? deck() : Math.random(), deal = s => { deck = s === null ? null : rng(s); };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = imul(a ^ (a >>> 15), 1 | a); t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const G = new Float64Array([1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1]);
const g = (h, x, y, z) => { const i = (h % 12) * 3; return G[i] * x + G[i + 1] * y + G[i + 2] * z; };
export function noise3(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = g(hash3(X, Y, Z), fx, fy, fz), b = g(hash3(X + 1, Y, Z), fx - 1, fy, fz), c = g(hash3(X, Y + 1, Z), fx, fy - 1, fz), d = g(hash3(X + 1, Y + 1, Z), fx - 1, fy - 1, fz);
  const e = g(hash3(X, Y, Z + 1), fx, fy, fz - 1), f = g(hash3(X + 1, Y, Z + 1), fx - 1, fy, fz - 1), h = g(hash3(X, Y + 1, Z + 1), fx, fy - 1, fz - 1), i = g(hash3(X + 1, Y + 1, Z + 1), fx - 1, fy - 1, fz - 1);
  const p = a + u * (b - a), q = c + u * (d - c), r = e + u * (f - e), s = h + u * (i - h), m = p + v * (q - p), n = r + v * (s - r);
  return m + w * (n - m);
}
// Octaves stop once their wavelength drops under two samples, which saves time and avoids aliasing on coarse LODs.
export function fbm(x, y, z, lambda, oct, spacing = 0, gain = .5) { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { if (lambda < spacing * 2) break; const f = 1 / lambda; s += a * noise3(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 4.7); n += a; a *= gain; lambda *= .5; } return n ? s / n * 1.5 : 0; }
export function ridged(x, y, z, lambda, oct, spacing = 0) { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { if (lambda < spacing * 2) break; const f = 1 / lambda, v = 1 - abs(noise3(x * f + i * 31.7, y * f + i * 11.9, z * f)) * 1.7; s += a * v * v; n += a; a *= .5; lambda *= .5; } return n ? s / n : 0; }
// Dome-shaped cellular bumps: boulders, coral heads, chimneys.
export function bumps(x, y, z, size, fill = .6, spacing = 0) {
  if (size < spacing * 1.5) return 0;
  x /= size; y /= size; z /= size; const X = floor(x), Y = floor(y), Z = floor(z); let m = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const h = hash3(X + i, Y + j, Z + k); if ((h & 255) / 255 > fill) continue;
    const dx = X + i + (h >>> 8 & 255) / 255 - x, dy = Y + j + (h >>> 16 & 255) / 255 - y, dz = Z + k + (h >>> 24) / 255 - z, r = .45 + (h & 63) / 63 * .4, q = 1 - (dx * dx + dy * dy + dz * dz) / (r * r);
    if (q > 0) { const v = sqrt(q) * r * 1.2; if (v > m) m = v; }
  }
  return m;
}
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
