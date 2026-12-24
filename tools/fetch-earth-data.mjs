// Downloads public-domain / CC0 source data and packs it for the browser.
//   Relief    NOAA NCEI DEM mosaic (ETOPO/GEBCO/coastal DEMs)   -> relief.bin.gz + patches.bin.gz
//   SST       NOAA PSL OISST v2 1991-2020 monthly climatology    -> sst.bin.gz
//   Currents  NOAA PSL GODAS 1991-2020 monthly climatology       -> currents.bin.gz
//   Textures  Poly Haven (CC0) seabed/rock/snow PBR sets         -> public/tex
// Re-runnable: anything already present is skipped. Use --force to refetch.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { REGIONS } from '../src/data/regions.js';
const FORCE = process.argv.includes('--force');
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const D = new URL('../public/data/', import.meta.url), T = new URL('../public/tex/', import.meta.url);
await mkdir(D, { recursive: true }); await mkdir(T, { recursive: true });
const have = async u => !FORCE && access(u).then(() => true, () => false);
async function get(url, ms = 55000, tries = 3) {
  for (let i = 1; ; i++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error(r.status + ' ' + url);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) { if (i >= tries) throw e; await new Promise(s => setTimeout(s, 800 * i)); }
}
async function pool(items, n, fn) { const q = [...items.entries()], out = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const [i, x] = q.shift(); out[i] = await fn(x, i); } })); return out; }

// Minimal reader for the uncompressed strip/tile S16 or F32 GeoTIFFs the service returns.
function tiff(b) {
  const le = b[0] === 0x49, u16 = o => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = o => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
  const ifd = u32(4), n = u16(ifd), t = {};
  for (let i = 0; i < n; i++) { const o = ifd + 2 + i * 12, tag = u16(o), ty = u16(o + 2), c = u32(o + 4), sz = { 1: 1, 2: 1, 3: 2, 4: 4 }[ty] ?? 8, p = c * sz <= 4 ? o + 8 : u32(o + 8); if (ty === 3 || ty === 4) t[tag] = Array.from({ length: c }, (_, k) => ty === 3 ? u16(p + k * 2) : u32(p + k * 4)); }
  const W = t[256][0], H = t[257][0], bps = t[258][0], fmt = t[339]?.[0] ?? 1, out = new Float32Array(W * H);
  if ((t[259]?.[0] ?? 1) !== 1) throw new Error('compressed tiff');
  const rd = bps === 32 ? (fmt === 3 ? o => le ? b.readFloatLE(o) : b.readFloatBE(o) : o => le ? b.readInt32LE(o) : b.readInt32BE(o)) : o => le ? b.readInt16LE(o) : b.readInt16BE(o), S = bps / 8;
  if (t[324]) { const tw = t[322][0], th = t[323][0], nx = Math.ceil(W / tw); t[324].forEach((off, k) => { const tx = k % nx * tw, ty = (k / nx | 0) * th; for (let y = 0; y < th && ty + y < H; y++) for (let x = 0; x < tw && tx + x < W; x++) out[(ty + y) * W + tx + x] = rd(off + (y * tw + x) * S); }); }
  else { const rps = t[278]?.[0] ?? H; t[273].forEach((off, k) => { const y0 = k * rps, rows = Math.min(rps, H - y0); for (let i = 0; i < rows * W; i++) out[y0 * W + i] = rd(off + i * S); }); }
  return { W, H, data: out };
}
const dem = (w, s, e, n, W, H, svc = 'DEM_all') => get(`https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/${svc}/ImageServer/exportImage?bbox=${w},${s},${e},${n}&bboxSR=4326&imageSR=4326&size=${W},${H}&format=tiff&pixelType=S16&interpolation=RSP_BilinearInterpolation&f=image`).then(tiff);
// World relief comes from the single uniform ETOPO1 ice-surface grid; the mixed mosaic leaves blank strips at this scale.
// The service sometimes answers with blank tiles: detect zeros, retry, then split the tile in four.
async function demSafe(w, s, e, n, W, H, lvl = 0) {
  for (let k = 0; k < 2; k++) { try { const t = await dem(w, s, e, n, W, H, 'ETOPO1_ice_surface'); let z = 0; for (const v of t.data) if (v === 0) z++; if (z < t.data.length * .12) return t; } catch { /* retried below */ } }
  if (lvl > 2) return dem(w, s, e, n, W, H, 'ETOPO1_ice_surface'); const mw = (w + e) / 2, mh = (s + n) / 2, a = W >> 1, b = H >> 1, data = new Float32Array(W * H), put = (t, x, y, tw) => { for (let j = 0; j * tw < t.data.length; j++) for (let i = 0; i < tw; i++) data[(y + j) * W + x + i] = t.data[j * tw + i]; };
  put(await demSafe(w, mh, mw, n, a, b, lvl + 1), 0, 0, a); put(await demSafe(mw, mh, e, n, W - a, b, lvl + 1), a, 0, W - a); put(await demSafe(w, s, mw, mh, a, H - b, lvl + 1), 0, b, a); put(await demSafe(mw, s, e, mh, W - a, H - b, lvl + 1), a, b, W - a); return { data };
}
// int16 -> horizontal delta -> split hi/lo byte planes -> gzip
function pack16(a, W) { const n = a.length, o = Buffer.alloc(n * 2); let p = 0; for (let i = 0; i < n; i++) { if (i % W === 0) p = 0; const d = (a[i] - p) & 0xffff; p = a[i]; o[i] = d & 255; o[n + i] = d >> 8; } return gzipSync(o, { level: 9 }); }
const dods = b => { const m = Buffer.from('\nData:\n'); return b.subarray(b.indexOf(m) + m.length); };

const jobs = {
  async relief() {
    if (await have(new URL('relief.bin.gz', D))) return 'cached';
    const W = 4320, H = 2160, nx = 8, ny = 4, tw = W / nx, th = H / ny, out = new Int16Array(W * H), tiles = [];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) tiles.push([x, y]);
    let done = 0; await pool(tiles, 6, async ([x, y]) => { const w = -180 + x * 360 / nx, n = 90 - y * 180 / ny, t = await demSafe(w, n - 180 / ny, w + 360 / nx, n, tw, th); for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) out[(y * th + j) * W + x * tw + i] = Math.round(t.data[j * tw + i]); process.stdout.write(`\r     relief tile ${++done}/${tiles.length}`); });
    const z = pack16(out, W); await writeFile(new URL('relief.bin.gz', D), z);
    return `${W}x${H} ${(z.length / 1e6).toFixed(1)}MB  Challenger ${Math.min(...Array.from({ length: 200 }, (_, i) => out[((90 - 11.37) * 12 | 0) * W + ((142.6 + 180) * 12 | 0) - 100 + i]))} m`;
  },
  async patches() {
    if (await have(new URL('patches.bin.gz', D))) return 'cached';
    const N = 320, KM = 44, all = new Int16Array(N * N * REGIONS.length), meta = [];
    await pool(REGIONS, 10, async (r, k) => {
      const dLat = KM / 2 / 111.195, dLon = dLat / Math.cos(r.lat * Math.PI / 180), t = await dem(r.lon - dLon, r.lat - dLat, r.lon + dLon, r.lat + dLat, N, N);
      const a = Int16Array.from(t.data, v => Math.round(v)); all.set(a, k * N * N);
      // Nearest place to the named location whose real seabed is closest to the wanted depth.
      let best = [1e9]; const g = KM * 1000 / N;
      for (let j = 24; j < N - 24; j++) for (let i = 24; i < N - 24; i++) { const h = a[j * N + i]; if (h > -3) continue; const d = Math.hypot(i - N / 2, j - N / 2) * g / 1000, e = Math.abs(Math.log(-h / r.site.depth)); const s = e * 6 + d * .35; if (s < best[0]) best = [s, i, j, h]; }
      const [, i, j, h] = best;
      meta[k] = { id: r.id, dLat, dLon, siteLat: r.lat + dLat * (1 - 2 * (j + .5) / N), siteLon: r.lon + dLon * (2 * (i + .5) / N - 1), siteDepth: h, min: a.reduce((m, v) => Math.min(m, v), 1e9), max: a.reduce((m, v) => Math.max(m, v), -1e9) };
    });
    const z = pack16(all, N); await writeFile(new URL('patches.bin.gz', D), z); await writeFile(new URL('patches.json', D), JSON.stringify({ N, km: KM, regions: meta }));
    return `${REGIONS.length} patches ${(z.length / 1e6).toFixed(1)}MB\n` + meta.map(m => `   ${m.id.padEnd(15)} site ${String(m.siteDepth).padStart(6)} m   range ${m.min}..${m.max}`).join('\n');
  },
  async sst() {
    if (await have(new URL('sst.bin.gz', D))) return 'cached';
    const b = dods(await get('https://psl.noaa.gov/thredds/dodsC/Datasets/noaa.oisst.v2/sst.ltm.1991-2020.nc.dods?sst.sst')), n = 12 * 180 * 360, o = Buffer.alloc(n);
    let lo = 99, hi = -99; // stored as (T+4)*7; rows run north to south, lon 0..360
    for (let i = 0; i < n; i++) { const v = b.readFloatBE(8 + i * 4), t = v > -5 && v < 45 ? v : -4; if (t > -4) { lo = Math.min(lo, t); hi = Math.max(hi, t); } o[i] = Math.max(0, Math.min(255, Math.round((t + 4) * 7))); }
    await writeFile(new URL('sst.bin.gz', D), gzipSync(o, { level: 9 })); return `12x180x360  ${lo.toFixed(1)}..${hi.toFixed(1)} C`;
  },
  async currents() {
    if (await have(new URL('currents.bin.gz', D))) return 'cached';
    const base = 'https://psl.noaa.gov/thredds/dodsC/Datasets/godas/Derived/';
    const dds = (await get(base + 'ucur.mon.ltm.1991-2020.nc.dds')).toString(), dim = k => +dds.match(new RegExp(`${k} = (\\d+)`))[1], nlat = dim('lat'), nlon = dim('lon');
    const q = v => pool([1, 7], 2, async m => dods(await get(`${base}${v}.mon.ltm.1991-2020.nc.dods?${v}.${v}[${m}][0][0:1:${nlat - 1}][0:1:${nlon - 1}]`)));
    const at = await get(base + 'ucur.mon.ltm.1991-2020.nc.das').then(String), ty = dds.match(/(Int16|Float32) ucur\[/)[1];
    const sc = +(at.match(/ucur \{[\s\S]*?scale_factor ([-\d.e]+)/)?.[1] ?? 1), of = +(at.match(/ucur \{[\s\S]*?add_offset ([-\d.e]+)/)?.[1] ?? 0);
    const lat = dods(await get(base + `ucur.mon.ltm.1991-2020.nc.dods?lat[0:1:${nlat - 1}]`)), lat0 = lat.readFloatBE(8), lat1 = lat.readFloatBE(8 + (nlat - 1) * 4);
    const [u, v] = await Promise.all([q('ucur'), q('vcur')]);
    const rd = (b, i) => { const x = ty === 'Int16' ? b.readInt32BE(8 + i * 4) * sc + of : b.readFloatBE(8 + i * 4); return Math.abs(x) < 6 ? x : 0; };
    const H = 180, W = 360, o = Buffer.alloc(H * W * 2, 128); let mx = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const la = 89.5 - j, k = Math.round((la - lat0) / (lat1 - lat0) * (nlat - 1)); if (k < 0 || k >= nlat) continue; const p = k * nlon + (i * nlon / W | 0), uu = (rd(u[0], p) + rd(u[1], p)) / 2, vv = (rd(v[0], p) + rd(v[1], p)) / 2; mx = Math.max(mx, Math.hypot(uu, vv)); o[(j * W + i) * 2] = 128 + Math.max(-127, Math.min(127, Math.round(uu * 80))); o[(j * W + i) * 2 + 1] = 128 + Math.max(-127, Math.min(127, Math.round(vv * 80))); }
    await writeFile(new URL('currents.bin.gz', D), gzipSync(o, { level: 9 })); return `${W}x${H} from GODAS ${nlon}x${nlat}, peak ${mx.toFixed(2)} m/s`;
  },
  async textures() {
    const sets = { sand: 'coast_sand_05', coralsand: 'coral_gravel', rock: 'seaside_rock', reef: 'coral_ground_02', algae: 'mossy_rock', basalt: 'dark_rock_02', mud: 'brown_mud_02', snow: 'snow_02' };
    const list = Object.entries(sets).flatMap(([n, id]) => [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough'], ['Displacement', 'disp']].map(m => [n, id, ...m]));
    const files = {}; let bytes = 0, miss = [];
    await pool(list, 10, async ([n, id, key, sfx]) => { const f = new URL(`${n}_${sfx}.jpg`, T); if (await have(f)) return; const j = await (files[id] ??= get(`https://api.polyhaven.com/files/${id}`).then(b => JSON.parse(b))); const u = j[key]?.['1k']?.jpg?.url; if (!u) { miss.push(id + ':' + key); return; } const b = await get(u); bytes += b.length; await writeFile(f, b); });
    return `${Object.keys(sets).length} sets, ${(bytes / 1e6).toFixed(1)}MB${miss.length ? '  missing ' + miss : ''}`;
  },
};
const t0 = Date.now(), names = Object.keys(jobs).filter(k => !only || only.split(',').includes(k));
const res = await Promise.allSettled(names.map(k => jobs[k]().then(m => console.log(`ok   ${k} (${((Date.now() - t0) / 1000).toFixed(1)}s): ${m}`), e => { console.log(`FAIL ${k}: ${e.message}`); throw e; })));
process.exitCode = res.some(r => r.status === 'rejected') ? 1 : 0;
