// Cuts NASA's Blue Marble Next Generation (public domain) into the tile pyramid the globe streams while you zoom.
//   public/globe/0.webp            whole planet, 4096 x 2048
//   public/globe/{1,2,3}/x_y.webp  1024 px tiles of a 8192, 16384 and 32768 px wide map
//   public/globe/lights.webp       city lights, Black Marble 2016
//   public/globe/clouds.webp       the clouds of 23 and 24 September 2022, from the VIIRS camera on Suomi NPP (NASA GIBS)
// Needs the image library once: npm i --no-save sharp      Usage: node tools/build-globe.mjs <folder for the 400 MB of source images>
import { mkdir, writeFile, access, rename } from 'node:fs/promises';
import { createRequire } from 'node:module';
const cache = process.argv[2]; if (!cache) throw new Error('Give a folder for the source images.');
const need = createRequire(process.argv[3] ?? import.meta.url), sharp = need('sharp'); sharp.cache(false);
const B = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images', O = new URL('../public/globe/', import.meta.url), T = 1024, Q = { quality: 80, effort: 5, smartSubsample: true };
const have = f => access(f).then(() => true, () => false);
async function source(name, path) { const f = `${cache}/${name}`; if (!await have(f)) { const r = await fetch(`${B}/${path}`); if (!r.ok) throw new Error(`${r.status} ${path}`); await writeFile(f + '.part', Buffer.from(await r.arrayBuffer())); await rename(f + '.part', f); } return f; }
for (const z of [1, 2, 3]) await mkdir(new URL(`${z}/`, O), { recursive: true });
let bytes = 0; const whole = [];
if (!await have(new URL('0.webp', O))) for (const [k, id] of ['A1', 'B1', 'C1', 'D1', 'A2', 'B2', 'C2', 'D2'].entries()) {
  const X = k % 4, Y = k >> 2, src = await source(`bathy_${id}.jpg`, `bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x21600.${id}.jpg`); let { data, info } = await sharp(src, { limitInputPixels: false }).resize(8192, 8192, { kernel: 'lanczos3' }).sharpen({ sigma: .7, m1: .4, m2: .8 }).raw().toBuffer({ resolveWithObject: true });
  for (const z of [3, 2, 1, 0]) { const S = 1024 << z, raw = { width: S, height: S, channels: info.channels }; if (z < 3) data = await sharp(data, { raw: { width: S * 2, height: S * 2, channels: info.channels }, limitInputPixels: false }).resize(S, S, { kernel: 'lanczos3' }).raw().toBuffer(); if (!z) { whole.push({ input: await sharp(data, { raw }).png().toBuffer(), left: X * T, top: Y * T }); break; }
    const n = 1 << z, jobs = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) jobs.push([x, y]); await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) { const [x, y] = jobs.pop(), b = await sharp(data, { raw, limitInputPixels: false }).extract({ left: x * T, top: y * T, width: T, height: T }).webp(Q).toBuffer(); bytes += b.length; await writeFile(new URL(`${z}/${X * n + x}_${Y * n + y}.webp`, O), b); } })); }
  console.log(id, (bytes / 1e6).toFixed(1) + ' MB');
}
if (whole.length) await sharp({ create: { width: 4096, height: 2048, channels: 3, background: '#000' } }).composite(whole).webp({ ...Q, quality: 84 }).toFile(new URL('0.webp', O).pathname.replace(/^\/(\w:)/, '$1'));
await sharp(await source('lights.jpg', 'imagerecords/144000/144898/BlackMarble_2016_3km.jpg')).resize(4096, 2048).greyscale().linear(1.5, -38).webp({ quality: 62, effort: 5 }).toFile(new URL('lights.webp', O).pathname.replace(/^\/(\w:)/, '$1'));
{ // clouds: how much whiter the day's picture is than the cloudless one
  const W = 4096, H = 2048, path = u => new URL(u, O).pathname.replace(/^\/(\w:)/, '$1'), sm = (p, q, x) => { const t = Math.max(0, Math.min(1, (x - p) / (q - p))); return t * t * (3 - 2 * t); };
  const day = async d => { const f = `${cache}/viirs_${d}.jpg`; if (!await have(f)) await writeFile(f, Buffer.from(await (await fetch(`https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_SNPP_CorrectedReflectance_TrueColor&CRS=EPSG:4326&TIME=${d}&BBOX=-90,-180,90,180&WIDTH=${W}&HEIGHT=${H}&FORMAT=image/jpeg`)).arrayBuffer())); return sharp(f).removeAlpha().raw().toBuffer(); };
  const a = await day('2022-09-23'), z = await day('2022-09-24'), b = await sharp(path('0.webp')).blur(1.5).removeAlpha().raw().toBuffer(), o = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) { const lat = 90 - y / H * 180, k = (1 - sm(58, 74, lat)) * sm(-66, -56, lat); for (let x = 0; x < W; x++) { const i = (y * W + x) * 3, g = 62 + .85 * Math.min(b[i], b[i + 1], b[i + 2]), c = q => Math.max(0, Math.min(1, (Math.min(q[i], q[i + 1], q[i + 2]) - g) / (246 - g))), w = sm(W * .90, W * .985, x), v = c(a) * (1 - w) + c(z) * w; /* the day changes at the date line: the far east is the next day, so that both sides meet */ o[y * W + x] = 255 * k * v; } }
  { // the sun's reflection leaves smooth pale stripes: take off what is evenly faint over a wide patch
    const N = 9, m = Buffer.alloc(W * H), n = Buffer.alloc(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 255; for (let i = -N; i <= N; i += 3) q = Math.min(q, o[y * W + (x + i + W) % W]); m[y * W + x] = q; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 255; for (let i = -N; i <= N; i += 3) q = Math.min(q, m[Math.max(0, Math.min(H - 1, y + i)) * W + x]); n[y * W + x] = q; }
    const s = await sharp(n, { raw: { width: W, height: H, channels: 1 } }).blur(7).extractChannel(0).raw().toBuffer(); for (let i = 0; i < o.length; i++) { const g = Math.min(255, s[i] * 1.5), k = 1 - sm(105, 190, g); o[i] = Math.max(0, o[i] - g * k) * 255 / Math.max(80, 255 - g * k); }
  }
  await sharp(o, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 66, effort: 5 }).toFile(path('clouds.webp'));
}
console.log('done');
