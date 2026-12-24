// Height field: real bathymetry + planet-continuous procedural detail + per-habitat sculpting. Runs in workers and on the main thread.
import { R, D2R, Frame } from '../core/geo.js';
import { fbm, ridged, bumps, noise3, clamp, lerp, smooth } from '../core/noise.js';
const KIND = {
  reef:     { roll: 3,   bias: .22,  hard: (p, s) => 1.6 + 4.6 * p.rid * p.rid + 3 * p.b(9, .62) + .8 * p.b(2.6, .6), lam: 120, ceil: -2.0, near: [-15, 9] },
  wall:     { roll: 2.5, bias: .35,  hard: p => 1.2 + 3.6 * p.rid * p.rid + 3 * p.b(8, .55) + .8 * p.b(2.6, .6), lam: 110, ceil: -2.0 },
  kelp:     { roll: 4,   bias: .2,   hard: p => 1 + 6 * p.rid * p.rid + 4 * p.b(13, .5) + 1.3 * p.b(4, .55), lam: 130, ceil: -2.6, near: [-15, 8] },
  volcanic: { roll: 6,   bias: .42,  hard: p => 1 + 13 * p.rid * p.rid * p.rid + 7 * p.b(19, .4) + 1.6 * p.b(5, .5), lam: 170, ceil: -1.8, near: [-19, 13] },
  bank:     { roll: 1.3, bias: -.34, hard: p => .4 + 2.2 * p.b(8, .55) + .6 * p.b(2.5, .5), lam: 90, ceil: -2.4, near: [-8.5, 3] },
  meadow:   { roll: 1.8, bias: -.26, hard: p => .3 + 1.8 * p.b(9, .5) + .5 * p.b(3, .5), lam: 100, ceil: -1.8, near: [-9, 5] },
  shelf:    { roll: 2.6, bias: -.12, hard: p => .5 + 3 * p.rid * p.rid + 2.4 * p.b(10, .45) + .7 * p.b(3, .5), lam: 150, ceil: -4 },
  polar:    { roll: 7,   bias: -.05, hard: p => .5 + 4 * p.rid * p.rid + 2.8 * p.b(11, .4) + .8 * p.b(3.4, .5), lam: 210, ceil: -9 },
  slope:    { roll: 7,   bias: .1,   hard: p => 1 + 9 * p.rid * p.rid + 3 * p.b(12, .45) + .9 * p.b(3.4, .5), lam: 190, ceil: -8 },
  seamount: { roll: 5,   bias: .4,   hard: p => 1 + 9 * p.rid * p.rid + 4 * p.b(13, .5) + 1.1 * p.b(4, .5), lam: 150, ceil: -17 },
  open:     { roll: 16,  bias: -.4,  hard: p => 2 + 10 * p.rid * p.rid, lam: 500, ceil: -400 },
  trench:   { roll: 30,  bias: .12,  hard: p => 3 + 36 * p.rid * p.rid + 5 * p.b(18, .4) + 1 * p.b(4, .4), lam: 380, ceil: -400 },
  vents:    { roll: 7,   bias: .5,   hard: p => 1 + 7 * p.rid * p.rid + 5 * p.b(12, .5) + 1.6 * p.b(3.6, .6), lam: 130, ceil: -400 },
};
export function createTerrain(cfg) {
  const F = new Frame(cfg.lat, cfg.lon), K = KIND[cfg.kind] ?? KIND.shelf, { relief: g, patch: q, site } = cfg;
  const cub = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const grid = (D, w, h, x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, r = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) { const o = clamp(Y + j - 1, 0, h - 1) * w, i = k => D[o + clamp(X + k - 1, 0, w - 1)]; r[j] = cub(i(0), i(1), i(2), i(3), u); } return cub(r[0], r[1], r[2], r[3], v); };
  const st = { x: 0, y: 0, z: 0, sp: 0, rid: 0, b: (s, f) => bumps(st.x, st.y, st.z, s, f, st.sp) };
  function real(lat, lon) {
    let dl = lon - g.lon0; dl = ((dl + 540) % 360) - 180;
    let h = grid(g.data, g.w, g.h, dl * 12 - .5 + g.ox, (g.lat0 - lat) * 12 - .5), w = 0;
    if (q) { const u = (lon - q.lon) / q.dLon, v = (q.lat - lat) / q.dLat, e = Math.max(Math.abs(u), Math.abs(v)); if (e < 1) { w = 1 - smooth(.78, .98, e); h = lerp(h, grid(q.data, q.N, q.N, (u + 1) * .5 * q.N - .5, (v + 1) * .5 * q.N - .5), w); } }
    return [h, w];
  }
  // Downhill direction of the real slope at the site: orients reef walls the way the actual one faces.
  let dx = 1, dz = 0;
  if (site) { const s = (x, z) => real(...F.toLL(site.x + x, site.z + z))[0]; let gx = 0, gz = 0; for (const r of [400, 1200, 3000]) { gx += (s(-r, 0) - s(r, 0)) / r; gz += (s(0, -r) - s(0, r)) / r; } const l = Math.hypot(gx, gz) || 1; dx = gx / l; dz = gz / l; }
  const out = { h: 0, hard: 0, bio: 0, mud: 0 };
  function sample(x, z, sp = 0) {
    const [lat, lon] = F.toLL(x, z), a = lat * D2R, o = lon * D2R, c = Math.cos(a), X = R * c * Math.cos(o), Y = R * Math.sin(a), Z = R * c * Math.sin(o);
    st.x = X; st.y = Y; st.z = Z; st.sp = sp;
    let [b, pw] = real(lat, lon); const deep = Math.abs(b), coast = smooth(2, 60, deep);
    /* long waves where only the coarse map exists, short ones on the fine map; between the two both are mixed, since a wavelength that changes along the way turns into spikes */
    let h = b + coast * ((pw < 1 ? (1 - pw) * fbm(X, Y, Z, 5200, 6, sp) * (14 + deep * .045) : 0) + (pw > 0 ? pw * fbm(X, Y, Z, 420, 6, sp) * (3 + deep * .012) : 0));
    let w = 0, s = 0;
    if (site) {
      const ex = x - site.x, ez = z - site.z, d = Math.hypot(ex, ez);
      if (cfg.kind === 'wall') {
        w = 1 - smooth(900, 2200, d);
        if (w > 0) { s = ex * dx + ez * dz + 34 * noise3(X / 150, Y / 150, Z / 150) + 9 * noise3(X / 34, Y / 34, Z / 34); const t = s < 0 ? lerp(-11, -5.5, smooth(0, 190, -s)) : -11 - 74 * smooth(0, 34, s) - 120 * smooth(75, 150, s) - .55 * s; h = lerp(h, t, w); }
      } else if (cfg.kind === 'seamount') { const top = -(site.depth > 60 ? 38 : site.depth) + 2, cone = top - 330 * Math.pow(d / 1500, 1.7), k = 30, m = clamp(.5 + .5 * (cone - h) / k); h = lerp(h, cone, m) + k * m * (1 - m); w = m; }
      else if (K.near) { w = 1 - smooth(650, 1700, d); if (w > 0) h = lerp(h, clamp(K.near[0] + K.near[1] * fbm(X + 9e3, Y, Z, 420, 3, sp) * 1.3, -60, K.ceil - 1), w * smooth(44, 12, b)); /* fades out up the shore: a hard limit here would leave a cliff */ }
    }
    // Hard ground vs sediment, then habitat relief on the hard ground.
    const under = smooth(3, -3, h), m = fbm(X - 5e3, Y, Z + 3e3, K.lam, 3, sp), steep = cfg.kind === 'wall' && w > 0 ? smooth(-14, 6, s) * w : 0;
    let hard = clamp(smooth(-.16, .16, m + K.bias) + steep);
    if (cfg.kind === 'reef' && h < -70) hard *= .55;
    st.rid = ridged(X, Y, Z, K.lam * .36, 3, sp);
    const lift = K.roll * m * coast + hard * K.hard(st) * under * (steep ? 1 - .55 * steep : 1);
    h += lift;
    if (K.ceil && b < -3) { const top = K.ceil < -100 ? Math.max(K.ceil, Math.min(-2, b * .6)) : K.ceil, e = h - top + 3; if (e > 0) h = top - 3 + 3 * (1 - Math.exp(-e / 3)); } // keep reefs submerged; from the open sea the bottom still rises to the coast
    if (h > 0) h += fbm(X, Y, Z, 160, 5, sp) * Math.min(14, h * .3) * (h > 0 ? 1 : 0);
    out.h = h; out.hard = h > .5 ? smooth(3, 14, h) : hard; out.bio = hard * smooth(-75, -35, h) * under; out.mud = smooth(-60, -320, h) * (1 - hard * .7);
    return out;
  }
  return { sample, height: (x, z) => sample(x, z).h, frame: F, down: [dx, dz], real: (x, z) => real(...F.toLL(x, z))[0] };
}
// Cut out the pieces of planet data a worker needs.
export function terrainConfig(earth, lat, lon, kind, site, seed = 1) {
  const W = 4320, H = 2160, r = 40, wx = Math.min(W, Math.ceil(r * 2 / Math.max(.08, Math.cos(lat * D2R)))), i0 = Math.floor((lon + 180) * 12 - wx / 2), j0 = clamp(Math.floor((90 - lat) * 12) - r, 0, H - 2 * r), data = new Int16Array(wx * r * 2);
  for (let j = 0; j < r * 2; j++) for (let i = 0; i < wx; i++) data[j * wx + i] = earth.relief[(j0 + j) * W + (((i0 + i) % W) + W) % W];
  const relief = { data, w: wx, h: r * 2, lon0: lon, ox: (lon + 180) * 12 - i0, lat0: 90 - j0 / 12 };
  const k = earth.patchNear(lat, lon); let patch = null;
  if (k >= 0) { const N = earth.patchMeta.N, m = earth.patchMeta.regions[k], R0 = earth.regionList[k]; patch = { data: earth.patches.slice(k * N * N, (k + 1) * N * N), N, lat: R0.lat, lon: R0.lon, dLat: m.dLat, dLon: m.dLon }; }
  return { lat, lon, kind, site, relief, patch, seed };
}
