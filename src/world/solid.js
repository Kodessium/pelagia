// Simple solids measured from the drawn meshes, so what stops a body is what the eye sees.
const { atan2, cos, sin, hypot, max, min, abs, PI, floor } = Math, TAU = PI * 2;
/** An outline around a vertical axis: how far the mesh reaches for each direction and height. */
export class Shape {
  // q: which share of the surface counts as solid. Loose bushes of branches use less than all of it.
  constructor(g, { q = .97, na = 12, ny = 12, low = -1e9 } = {}) {
    const P = g.attributes.position.array, ix = g.index?.array, n = ix ? ix.length : P.length / 3, V = i => (ix ? ix[i] : i) * 3; let y0 = 1e9, y1 = -1e9; for (let i = 1; i < P.length; i += 3) { y0 = min(y0, P[i]); y1 = max(y1, P[i]); } y0 = max(y0, low); const H = y1 - y0, bins = Array.from({ length: na * ny }, () => []);
    const put = (x, y, z) => { if (y < y0) return; const a = floor((atan2(z, x) / TAU + 1) * na + .5) % na; bins[a * ny + min(ny - 1, floor((y - y0) / H * ny))].push(hypot(x, z)); };
    for (let i = 0; i < n; i += 3) { const a = V(i), b = V(i + 1), c = V(i + 2); for (const [u, v] of [[1, 0], [0, 1], [0, 0], [.5, .5], [0, .5], [.5, 0], [.34, .33]]) { const w = 1 - u - v; put(P[a] * u + P[b] * v + P[c] * w, P[a + 1] * u + P[b + 1] * v + P[c + 1] * w, P[a + 2] * u + P[b + 2] * v + P[c + 2] * w); } }
    const R = this.R = new Float32Array(na * ny).fill(-1); bins.forEach((b, i) => { if (b.length) { b.sort((s, t) => s - t); R[i] = b[min(b.length - 1, floor(b.length * q))]; } });
    for (let a = 0; a < na; a++) for (let j = 0; j < ny; j++) if (R[a * ny + j] < 0) { let v = 0; for (let k = 1; k < ny && !v; k++) v = max(R[a * ny + max(0, j - k)], R[a * ny + min(ny - 1, j + k)], 0); R[a * ny + j] = v; }
    this.na = na; this.ny = ny; this.y0 = y0; this.y1 = y1; this.rad = max(...R); this.far = hypot(this.rad, max(abs(y0), abs(y1)));
  }
  /** Signed distance from a point (metres, in the solid's own axes, stretched by sx sy sz) to the surface; N is the way out. */
  test(x, y, z, sx, sy, sz, N) {
    const { R, na, ny, y0, y1 } = this, a = atan2(z / sz, x / sx), ca = cos(a), sa = sin(a), k = hypot(ca * sx, sa * sz), u = (a / TAU + 1) * na, i = floor(u), f = u - i, A = i % na * ny, B = (i + 1) % na * ny, p = hypot(x, z), h = (y1 - y0) / ny * sy, Y0 = y0 * sy, Y1 = y1 * sy;
    let r0 = 0, h0 = Y0, best = 1e18, br = 0, by = 0, ins = false; for (let j = 0; j <= ny; j++) { const r1 = j < ny ? (R[A + j] * (1 - f) + R[B + j] * f) * k : 0, h1 = j < ny ? Y0 + (j + .5) * h : Y1, dr = r1 - r0, dh = h1 - h0, t = max(0, min(1, ((p - r0) * dr + (y - h0) * dh) / (dr * dr + dh * dh + 1e-12))), qr = r0 + dr * t, qy = h0 + dh * t, e = (p - qr) * (p - qr) + (y - qy) * (y - qy); if (e < best) { best = e; br = qr; by = qy; } if (y >= h0 && y < h1 && p < r0 + dr * (y - h0) / (dh || 1)) ins = true; r0 = r1; h0 = h1; }
    const d = Math.sqrt(best) * (ins ? -1 : 1), m = d || 1e-6, nr = (p - br) / m, ux = p > 1e-4 ? x / p : ca, uz = p > 1e-4 ? z / p : sa; N.x = nr * ux; N.y = (y - by) / m; N.z = nr * uz; if (abs(d) < 1e-5) { N.x = ux; N.y = 0; N.z = uz; } return d;
  }
}
/** A hull in the boat's frame (x side, y up, z bow). Open at the top: a leaping shark slides off over the side. */
export class Hull {
  constructor(H, t) { const nq = this.nq = 28, ny = this.ny = 9; this.L = t.L; this.rk = t.rk; this.H = H; this.B = new Float32Array((nq + 1) * (ny + 1)); this.Y = new Float32Array(this.B.length); for (let i = 0; i <= nq; i++) { const q = i / nq, b = H.bot(q), h = H.top(q); for (let j = 0; j <= ny; j++) { const y = b + (h - b) * (j / ny) ** 1.7, k = i * (ny + 1) + j; this.Y[k] = y; this.B[k] = j ? max(0, H.at(q, y)[0]) : 0; } } this.top = H.top(1); this.low = -t.D; this.half = t.B / 2; }
  // wall: the outline goes on upward, so nothing passes over the deck
  test(x, y, z, N, wall = false) {
    const { L, nq, ny, B, Y, H } = this; if (wall) y = min(y, H.top(max(0, min(1, z / L + .5))) - .03); let q = z / L + .5; for (let k = 0; k < 2; k++) { const s = max(0, min(1, q)), e = max(0, min(1, (s - .45) / .55)); q = (z + L / 2 + e * e * (3 - 2 * e) * this.rk * L * max(0, min(1, (H.top(s) - y) / (H.top(s) - this.low)))) / L; } const u = max(0, min(nq - 1e-4, q * nq)), i = floor(u), f = u - i, w = ny + 1, ax = abs(x), sg = x < 0 ? -1 : 1, G = (T, j) => T[i * w + j] * (1 - f) + T[(i + 1) * w + j] * f;
    let r0 = 0, h0 = G(Y, 0), best = 1e18, br = 0, by = 0, ins = false; const h9 = G(Y, ny); if (y > h9 + .5) return 1e3; for (let j = 1; j <= ny; j++) { const r1 = G(B, j), h1 = G(Y, j), dr = r1 - r0, dh = h1 - h0, t = max(0, min(1, ((ax - r0) * dr + (y - h0) * dh) / (dr * dr + dh * dh + 1e-12))), qr = r0 + dr * t, qy = h0 + dh * t, e = (ax - qr) ** 2 + (y - qy) ** 2; if (e < best) { best = e; br = qr; by = qy; } if (y >= h0 && y < h1 && ax < r0 + dr * (y - h0) / (dh || 1)) ins = true; r0 = r1; h0 = h1; }
    let d = Math.sqrt(best) * (ins ? -1 : 1); const m = d || 1e-6, nr = (ax - br) / m, sl = (B[(i + 1) * w + 5] - B[i * w + 5]) / (L / nq); N.x = nr * sg; N.y = (y - by) / m; N.z = -abs(nr) * sl; if (abs(d) < 1e-5) { N.x = sg; N.y = 0; N.z = -sl; } const l = hypot(N.x, N.y, N.z) || 1; N.x /= l; N.y /= l; N.z /= l; if (d > 0) d /= hypot(1, abs(nr) * sl);
    const st = -L / 2 - z, bw = q > 1 ? (q - 1) * L : 0; if (st > 0 || bw > 0) { const e = max(st, bw), o = max(0, d), s = hypot(o, e); N.x *= o / s; N.y *= o / s; N.z = (st > 0 ? -1 : 1) * e / s; return s; } if (ins && -st < -d) { N.x = 0; N.y = 0; N.z = -1; return st; } return d;
  }
}
/** Balls along a body, in body lengths: x side, y back, z nose; r radius, k how firmly it holds (fins give way). */
export function chain(g, at = [.05, .16, .3, .45, .6, .76], fins = false) {
  const P = g.attributes.position.array, F = g.attributes.aFx.array, n = P.length / 3, o = [];
  for (const t of at) { let W = 0, T = -1, B = 1; for (let e = .02; T < B && e < .2; e *= 1.6) for (let i = 0; i < n; i++) if (F[i * 4 + 1] === 0 && abs(.5 - P[i * 3 + 2] - t) < e) { W = max(W, abs(P[i * 3])); T = max(T, P[i * 3 + 1]); B = min(B, P[i * 3 + 1]); } if (T < B) continue; const h = (T - B) / 2, y = (T + B) / 2, z = .5 - t; if (W > h * 2) { const r = h * 1.15; o.push({ x: 0, y, z, r, k: 1 }); for (const s of [.5, .92]) o.push({ x: W * s - r * .5, y, z, r: r * .8, k: .7 }, { x: r * .5 - W * s, y, z, r: r * .8, k: .7 }); } else o.push({ x: 0, y, z, r: (W + h) / 2, k: 1 }); }
  if (fins) { let p = null, d = null, a = null, b = null; for (let i = 0; i < n; i++) { if (F[i * 4 + 1] !== 1) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (!p || x > p[0]) p = [x, y, z]; if (z > -.2 && (!d || y > d[1])) d = [x, y, z]; if (z < -.3) { if (!a || y > a[1]) a = [x, y, z]; if (!b || y < b[1]) b = [x, y, z]; } } const r = .014; if (p) for (const s of [1, -1]) { o.push({ x: s * (p[0] - r), y: p[1], z: p[2], r, k: .5 }, { x: s * p[0] * .62, y: p[1] * .8, z: p[2] + .035, r: r * 1.3, k: .5 }); } for (const q of [d, a, b]) if (q) o.push({ x: 0, y: q[1] * .94, z: q[2], r, k: .5 }); }
  return o;
}
