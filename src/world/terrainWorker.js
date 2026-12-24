import { createTerrain } from './terrainGen.js';
import { FLORA } from '../data/flora.js';
import { hash3, noise3, clamp, smooth } from '../core/noise.js';
let T = null, epoch = 0;
self.onmessage = ({ data: m }) => {
  if (m.type === 'cfg') { T = createTerrain(m.cfg); epoch = m.epoch; return; }
  if (m.epoch !== epoch) { self.postMessage({ id: m.id, stale: true }); return; }
  if (m.type === 'chunk') chunk(m); else if (m.type === 'grid') { const { x0, z0, n, step } = m, a = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a[j * n + i] = T.sample(x0 + i * step, z0 + j * step, step * .6).h; self.postMessage({ id: m.id, h: a }, [a.buffer]); } else flora(m);
};
function chunk({ id, x0, z0, size, n }) {
  const s = size / (n - 1), N = n + 2, H = new Float32Array(N * N), M = new Uint8Array(N * N * 4);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const o = T.sample(x0 + (i - 1) * s, z0 + (j - 1) * s, s); H[k] = o.h; M[k * 4] = o.hard * 255; M[k * 4 + 1] = clamp(o.bio) * 255; M[k * 4 + 2] = clamp(o.mud) * 255; }
  const V = n * n + n * 4, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), mat = new Uint8Array(V * 4); let lo = 1e9, hi = -1e9;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const q = (j + 1) * N + i + 1, h = H[q], l = H[q - 1], r = H[q + 1], u = H[q - N], d = H[q + N], nx = l - r, nz = u - d, ny = 2 * s, m = Math.hypot(nx, ny, nz); if (h < lo) lo = h; if (h > hi) hi = h;
    pos[k * 3] = i * s; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * s; nor[k * 3] = nx / m; nor[k * 3 + 1] = ny / m; nor[k * 3 + 2] = nz / m;
    mat[k * 4] = M[q * 4]; mat[k * 4 + 1] = M[q * 4 + 1]; mat[k * 4 + 2] = M[q * 4 + 2]; mat[k * 4 + 3] = clamp(.72 - ((l + r + u + d) / 4 - h) / Math.max(s, .5) * .9) * 255;
  }
  const skirt = Math.max(1.2, size * .03); let k = n * n; const edge = (i, j) => { const a = j * n + i; for (let c = 0; c < 3; c++) { pos[k * 3 + c] = pos[a * 3 + c]; nor[k * 3 + c] = nor[a * 3 + c]; } for (let c = 0; c < 4; c++) mat[k * 4 + c] = mat[a * 4 + c]; pos[k * 3 + 1] -= skirt; k++; };
  for (let i = 0; i < n; i++) edge(i, 0); for (let i = 0; i < n; i++) edge(i, n - 1); for (let j = 0; j < n; j++) edge(0, j); for (let j = 0; j < n; j++) edge(n - 1, j);
  self.postMessage({ id, pos, nor, mat, lo, hi }, [pos.buffer, nor.buffer, mat.buffer]);
}
// Deterministic plant and coral placement for one square cell. Each instance: x y z scale | yaw tiltX tiltZ tint
function flora({ id, cx, cz, ox = 0, oz = 0, size, list }) {
  const res = [], X0 = cx + ox, Z0 = cz + oz, sx = ox * size, sz = oz * size;
  list.forEach(([key, dens], ti) => {
    const f = FLORA[key]; if (!f) return; const want = f.den * dens * size * size / 100, n = Math.floor(want + (hash3(X0, Z0, ti + 900) % 1000) / 1000), a = [];
    for (let i = 0; i < n; i++) {
      const h = hash3(X0 * 7919 + i, Z0 * 104729 - i, ti * 31 + 7), h2 = hash3(h | 0, i, ti), x = (cx + (h & 0xffff) / 65536) * size, z = (cz + (h >>> 16) / 65536) * size, r = (h2 & 1023) / 1023, r2 = (h2 >>> 10 & 1023) / 1023, r3 = (h2 >>> 20 & 1023) / 1023;
      if (f.float) { const c = noise3((x + sx) / 38, ti, (z + sz) / 38); if (c < .12) continue; a.push(x, 0, z, f.size[0] + (f.size[1] - f.size[0]) * r * r, r2 * 6.283, 0, 0, r3); continue; }
      const c = f.clump ? noise3((x + sx) / f.clump, ti * 9.7, (z + sz) / f.clump) + .5 + dens * .25 - .55 : 1; if (c < r3 * .6) continue;
      const o = T.sample(x, z, .8), hh = o.h; if (hh > -f.d[0] || hh < -f.d[1]) continue; if (f.sub === 'hard' ? o.hard < .5 : f.sub === 'soft' ? o.hard > .45 : false) continue;
      const e = .7, gx = (T.sample(x + e, z, .8).h - T.sample(x - e, z, .8).h) / (2 * e), gz = (T.sample(x, z + e, .8).h - T.sample(x, z - e, .8).h) / (2 * e), sl = Math.hypot(gx, gz); if (sl > (f.slope ?? 1.4) || sl < (f.slopeMin ?? 0)) continue;
      const k = (f.lean ?? .6) * Math.min(1, 1.2 / Math.max(sl, .01)), edge = smooth(f.d[1], f.d[1] * .75, -hh); a.push(x, hh - (f.sink ?? .05), z, (f.size[0] + (f.size[1] - f.size[0]) * r * r) * (.55 + .45 * edge), r2 * 6.283, gx * k, gz * k, r3);
    }
    if (a.length) res.push([ti, new Float32Array(a)]);
  });
  self.postMessage({ id, flora: res }, res.map(r => r[1].buffer));
}
