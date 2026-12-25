// Loads the packed real-world datasets and answers planet-wide queries (depth, temperature, currents).
import { REGIONS, REGION_BY_ID } from './regions.js';
import { SPECIES } from './species.js';
import { CAST } from './characters.js';
import { gcKm } from '../core/geo.js';
const url = f => `${import.meta.env.BASE_URL}data/${f}`;
async function gunzip(f) { const r = await fetch(url(f)); if (!r.ok) throw new Error(`Missing data file ${f}. Run "npm run data".`); if (/html/.test(r.headers.get('content-type') ?? '')) throw new Error(`Data file ${f} is missing. Run "npm run data" and restart the server`); const b = new Uint8Array(await r.arrayBuffer()); if (b[0] !== 0x1f || b[1] !== 0x8b) return b; return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
function unpack16(b, W) { const n = b.length / 2, o = new Int16Array(n); let p = 0; for (let i = 0; i < n; i++) { if (i % W === 0) p = 0; p = (p + (b[i] | b[n + i] << 8)) << 16 >> 16; o[i] = p; } return o; }
// Month the region is shown in: the season its signature wildlife is there.
const MONTH = { gbr:9, rajaampat:11, redsea:6, maldives:8, bahamas:1, belize:4, flowergarden:2, hawaii:2, galapagos:8, monterey:9, falsebay:7, sardinerun:7, neptune:6, sharkbay:10, poorknights:3, mediterranean:7, azores:8, sargasso:5, whitesharkcafe:5, sagami:4, lofoten:11, hebrides:6, alaska:7, baffin:6, antarctic:1, valdes:10, mariana:4, epr:4 };
export const earth = {
  W: 4320, H: 2160, relief: null, sst: null, cur: null, patches: null, patchMeta: null,
  async load(onProgress = () => {}) {
    let n = 0; const tick = p => p.then(v => (onProgress(++n / 5), v));
    const [a, b, c, d, m] = await Promise.all([tick(gunzip('relief.bin.gz')), tick(gunzip('patches.bin.gz')), tick(gunzip('sst.bin.gz')), tick(gunzip('currents.bin.gz')), tick(fetch(url('patches.json')).then(r => r.json()))]);
    this.relief = unpack16(a, 4320); this.patches = unpack16(b, m.N); this.sst = c; this.cur = d; this.patchMeta = m; return this;
  },
  // Bilinear real elevation (m), negative below sea level.
  elevation(lat, lon) {
    const x = (lon + 180) * 12 - .5, y = (90 - lat) * 12 - .5, X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, W = this.W;
    const g = (i, j) => this.relief[Math.max(0, Math.min(this.H - 1, j)) * W + ((i % W) + W) % W];
    return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - v) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * v;
  },
  surfaceTemp(lat, lon, month = 7) {
    const read = m => { const base = ((m + 11) % 12) * 64800, j = Math.max(0, Math.min(179, Math.floor(90 - lat))), i = Math.floor(((lon % 360) + 360) % 360); for (let r = 0; r < 14; r++) { let s = 0, n = 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue; const v = this.sst[base + Math.max(0, Math.min(179, j + y)) * 360 + (i + x + 360) % 360]; if (v) { s += v / 7 - 4; n++; } } if (n) return s / n; } return 15; };
    return read(month);
  },
  current(lat, lon) { const j = Math.max(0, Math.min(179, Math.floor(90 - lat))), i = Math.floor(((lon % 360) + 360) % 360); for (let r = 0; r < 4; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const k = (Math.max(0, Math.min(179, j + y)) * 360 + (i + x + 360) % 360) * 2, u = (this.cur[k] - 128) / 80, v = (this.cur[k + 1] - 128) / 80; if (u || v) return [u, v]; } return [.05, 0]; },
  // Water column temperature. Enclosed seas keep anomalously warm deep water.
  tempAt(depth, surface, region) { const deep = region?.id === 'redsea' ? 21.7 : region?.id === 'mediterranean' ? 13.2 : Math.min(surface, 1.6), mix = region?.thermocline ?? 50; if (depth < mix * .5) return surface - depth / mix * .6; const d = depth - mix * .5; return deep + (surface - .3 - deep) * (.55 * Math.exp(-d / (mix * 1.1)) + .45 * Math.exp(-d / 620)); },
  siteOf(region) { const k = REGIONS.indexOf(region), m = this.patchMeta.regions[k]; return { k, ...m, month: MONTH[region.id] ?? 7 }; },
  patchNear(lat, lon) { let best = null, bd = 1e9; REGIONS.forEach((r, k) => { const d = gcKm(lat, lon, r.lat, r.lon); if (d < bd) { bd = d; best = k; } }); return bd < 26 ? best : -1; },
  /** A region as this player meets it. Nobody who breathes air starts in the dark, and a sperm whale starts over deep water, off the coast. */
  waters(r, play) {
    if (play?.tank || play?.kind === 'octo') return this.inshore(r, play.tank ? 45 : 75, !play.tank); if (!play?.air || r.wet) return r; const id = play.kind, deep = CAST[id].offshore ?? 0, c = r.wet0 ??= {}; if (c[id]) return c[id]; if (!deep && !r.startDepth) return r;
    const at = r.id === 'custom' ? [r.lat, r.lon, r.site.depth, 0] : deep ? this.offshore(r, deep) : [r.lat, r.lon, r.site.depth, 0]; const [lat, lon, depth, km] = at, t = this.surfaceTemp(lat, lon, 7), fauna = localFauna(r.fauna, lat, lon, t, depth); if (deep) for (const f of ABYSS) if (!fauna.some(o => o[0] === f[0])) fauna.push(f);
    return c[id] = { ...r, wet: r, off: [lat, lon], km, startDepth: undefined, site: { kind: r.id !== 'custom' && !km ? r.site.kind : depth > 1200 ? 'open' : r.site.kind, depth: Math.round(depth) }, fauna, megaSchool: undefined };
  },
  /** Where a diver meets a region: over a bottom that can be reached, close to the nearest shore if need be, else in the blue water above the deep. */
  inshore(r, most = 45, crawls = false) {
    if (r.wet || r.site.depth <= most && !r.startDepth) return r; const c = r.wet0 ??= {}, who = crawls ? 'octo' : 'diver'; if (c[who]) return c[who]; let at = null, home = r.fauna; if (r.id !== 'custom') for (let d = 6; d < 330 && !at; d += 6) for (let k = 0, n = Math.max(8, Math.round(d / 4)); k < n && !at; k++) { const a = k / n * 2 * Math.PI, la = r.lat + Math.cos(a) * d / 111, lo = r.lon + Math.sin(a) * d / 111 / Math.cos(r.lat * Math.PI / 180), e = -this.elevation(la, lo); if (e > 9 && e < 38 && [[.06, 0], [-.06, 0], [0, .08], [0, -.08]].filter(([u, v]) => { const h = -this.elevation(la + u, lo + v); return h > 6 && h < 220; }).length > 2) at = [la, lo, e, d]; }
    if (!at && crawls) { /* it cannot live without ground: on to the nearest coast or atoll, however far */ for (let d = 12; d < 4000 && !at; d += 12) for (let k = 0, n = Math.max(8, Math.round(d / 7)); k < n && !at; k++) { const a = k / n * 2 * Math.PI, la = r.lat + Math.cos(a) * d / 111, lo = ((r.lon + Math.sin(a) * d / 111 / Math.cos(r.lat * Math.PI / 180) + 540) % 360) - 180, e = -this.elevation(la, lo); if (Math.abs(la) < 80 && e > 9 && e < 55 && [[.04, 0], [-.04, 0], [0, .05], [0, -.05]].filter(([u, v]) => { const h = -this.elevation(la + u, lo + v); return h > 4 && h < 400; }).length > 1) at = [la, lo, e, d]; } if (at) home = this.regionFor(at[0], at[1]).region.fauna; }
    const [lat, lon, depth, km] = at ?? [r.lat, r.lon, r.site.depth, 0], t = this.surfaceTemp(lat, lon, 7), kind = !at ? r.site.kind : Math.abs(lat) > 62 || t < 1.5 ? 'polar' : t > 23.5 ? 'reef' : 'kelp'; return c[who] = { ...r, wet: r, off: [lat, lon], km, startDepth: undefined, site: { kind, depth: Math.round(depth) }, fauna: localFauna(home, lat, lon, t, depth, 26), megaSchool: undefined };
  },
  /** The nearest water at least that deep, with room around it: [lat, lon, depth, km from the region]. */
  offshore(r, min) {
    for (let d = 0; d < 900; d += 8) for (let k = 0, n = Math.max(1, Math.round(d / 5)); k < n; k++) { const a = k / n * 2 * Math.PI, la = r.lat + Math.cos(a) * d / 111, lo = r.lon + Math.sin(a) * d / 111 / Math.cos(r.lat * Math.PI / 180), e = -this.elevation(la, lo); if (e >= min && [[.07, 0], [-.07, 0], [0, .1], [0, -.1]].every(([u, v]) => -this.elevation(la + u, lo + v) > min * .85)) return [la, lo, e, d]; } return [r.lat, r.lon, r.site.depth, 0];
  },
  // Any point in any sea: pick the closest region by distance, climate and basin, then adapt it to the real local depth.
  regionFor(lat, lon) {
    const near = this.patchNear(lat, lon); if (near >= 0) return { region: REGIONS[near], custom: false };
    const depth = -this.elevation(lat, lon), t = this.surfaceTemp(lat, lon, 7), polar = Math.abs(lat) > 62 || t < 1.5;
    let best, bs = 1e9;
    for (const r of REGIONS) {
      const rt = this.surfaceTemp(r.lat, r.lon, 7), deepR = r.site.depth > 1500, deep = depth > 1200;
      const s = gcKm(lat, lon, r.lat, r.lon) / 2600 + Math.abs(t - rt) * .45 + (deep !== deepR ? 5 : 0) + (polar !== (r.site.kind === 'polar') ? 6 : 0) + (r.id === 'epr' || r.id === 'mariana' ? 4 : 0) + (Math.sign(lat) !== Math.sign(r.lat) && Math.abs(lat) > 30 ? 4 : 0) + (basin(lat, lon) !== basin(r.lat, r.lon) ? 4 : 0);
      if (s < bs) { bs = s; best = r; }
    }
    const kind = polar ? 'polar' : depth > 6500 ? 'trench' : depth > 1200 ? 'open' : depth > 220 ? 'slope' : t > 23.5 ? (depth < 70 ? 'reef' : 'shelf') : depth < 45 ? 'kelp' : 'shelf';
    return { custom: true, region: { ...best, id: 'custom', base: best.id, name: seaName(lat, lon, best), place: 'Chosen waters', lat, lon, site: { kind, depth: Math.round(Math.max(5, depth)) }, startDepth: undefined, fauna: localFauna(best.fauna, lat, lon, t, depth), blurb: `Wild water in the ${best.name} province. Seabed near ${Math.round(Math.max(5, depth)).toLocaleString()} m.`, ice: polar ? .5 : 0 } };
  },
};
// Ocean basin of a point: A Atlantic, M Mediterranean, E eastern Pacific, I Indo-west and central Pacific, N Arctic, S Southern Ocean.
export function basin(lat, lon) {
  if (lat < -55) return 'S'; if (lat > 68 && !(lon > -5 && lon < 35 && lat < 73)) return 'N'; if (lat > 30 && lat < 46 && lon > -5.6 && lon < 42) return 'M'; if (lat > 12 && lat < 30 && lon > 32 && lon < 44) return 'R';
  const coast = lat < 9 ? -74 : lat < 18 ? -80 - (lat - 9) * 1.9 : -100; if (lon > coast && lon < 20) return 'A'; return lon <= coast && lon > -128 ? 'E' : 'I';
}
// Species found right around the world in suitable water. All others stay in their own basin, near where they really live.
const WIDE = new Set('shortfinPilot longfinPilot falseKiller cuviersBeaked albacore bigeyeTuna oarfish yellowfinTuna skipjack sunfish spermWhale blueMarlin wahoo mahi swordfish blueShark shortfinMako commonDolphin humpback orca finWhale blueWhale leatherback loggerhead greenTurtle hawksbill bottlenose spinnerDolphin stripedDolphin rissosDolphin whaleShark oceanicManta scallopedHammerhead oceanicWhitetip silkyShark flyingFish lanternfish moonJelly manOWar almacoJack duskyShark sandbarShark brydesWhale minke hatchetfish anglerfish viperfish gulperEel vampireSquid dumboOctopus siphonophore giantSquid grenadier deepJelly combJelly goblinShark frilledShark bigfinSquid'.split(' '));
// Regional animals that do range far offshore; over deep water nothing else from a coast or reef appears.
const OFFSHORE = new Set('bluefinTuna bluefinTunaS blackfinTuna sockeye pacificHerring atlanticHerring atlanticMackerel atlanticSalmon dallsPorpoise southernRight krill antMinke emperorPenguin gentooPenguin humboldtSquid mauveStinger chileanDevilRay blueJackMackerel jackMackerel southernSardine mackerelScad cobia baskingShark bowhead narwhal beluga ringedSeal crabeaterSeal weddellSeal leopardSeal greenlandShark arcticCod capeGannet spottedDolphin duskyDolphin grayTrigger puffin longnoseFurSeal lionsMane'.split(' '));
/* what a sperm whale goes down for, and what lives beside it */ const ABYSS = [['giantSquid', .85], ['spermWhale', .8], ['lanternfish', .8], ['hatchetfish', .5], ['vampireSquid', .4], ['anglerfish', .4], ['viperfish', .4], ['siphonophore', .5], ['deepJelly', .4], ['grenadier', .5], ['sixgill', .3]];
const DEEP = new Set('spermWhale lanternfish hatchetfish anglerfish viperfish gulperEel vampireSquid dumboOctopus siphonophore giantSquid grenadier deepJelly goblinShark frilledShark bigfinSquid humboldtSquid giantIsopod'.split(' '));
const BLACK_SEA = 'commonDolphin bottlenose harborPorpoise moonJelly spinyDogfish mullet'.split(' ');
const OPEN = { warm: ['yellowfinTuna', 'skipjack', 'mahi', 'flyingFish', 'spinnerDolphin', 'silkyShark', 'lanternfish', 'wahoo', 'loggerhead'], mild: ['commonDolphin', 'blueShark', 'sunfish', 'finWhale', 'lanternfish', 'shortfinMako', 'moonJelly'], cold: ['finWhale', 'minke', 'orca', 'humpback', 'moonJelly', 'lanternfish', 'combJelly'] };
/** reach: only animals that also live this shallow, for a diver; the blue water gets its own visitors then. */
function localFauna(list, lat, lon, t, depth, reach = 0) {
  const b = basin(lat, lon), at = k => REGIONS.filter(r => r.fauna.some(f => f[0] === k)), fits = k => reach && !(SPECIES[k]?.dz[0] < reach) ? false : depth > 500 ? WIDE.has(k) || OFFSHORE.has(k) : depth > 180 || !DEEP.has(k), ok = k => fits(k) && (WIDE.has(k) || at(k).some(r => basin(r.lat, r.lon) === b && gcKm(lat, lon, r.lat, r.lon) < 5200)), out = list.filter(f => ok(f[0])); if (b === 'M' && lat > 40.8 && lon > 27.4) return BLACK_SEA.map(k => at(k)[0].fauna.find(f => f[0] === k));
  // Top up with neighbours from the same basin and climate, then with ocean wanderers.
  const add = f => { if (out.length < 13 && !out.some(o => o[0] === f[0])) out.push(f); }; for (const r of REGIONS.filter(r => basin(r.lat, r.lon) === b && Math.abs(earth.surfaceTemp(r.lat, r.lon, 7) - t) < 4 && r.site.depth < 1500 && gcKm(lat, lon, r.lat, r.lon) < 5200)) if (list.length - out.length > 2) r.fauna.filter(f => ok(f[0])).forEach(add);
  for (const k of [...OPEN[t > 21 ? 'warm' : t > 9 ? 'mild' : 'cold'], ...(reach ? BLUE : [])]) { const f = fits(k) && at(k)[0]?.fauna.find(f => f[0] === k); if (f) add(f); } return out;
}
const BLUE = ['oceanicWhitetip', 'whaleShark', 'oceanicManta', 'greenTurtle', 'manOWar', 'moonJelly', 'scallopedHammerhead', 'sunfish', 'leatherback'];
function seaName(lat, lon, r) {
  const boxes = [[30, 46, -6, 36, 'Mediterranean Sea'], [12, 30, 32, 44, 'Red Sea'], [23, 30, 47, 57, 'Persian Gulf'], [8, 25, 50, 75, 'Arabian Sea'], [5, 23, 80, 98, 'Bay of Bengal'], [0, 23, 105, 121, 'South China Sea'], [5, 25, 122, 140, 'Philippine Sea'], [35, 52, 128, 142, 'Sea of Japan'], [44, 60, 142, 160, 'Sea of Okhotsk'], [52, 66, 162, 180, 'Bering Sea'], [52, 66, -180, -158, 'Bering Sea'], [18, 31, -98, -81, 'Gulf of Mexico'], [9, 22, -88, -60, 'Caribbean Sea'], [51, 62, -4, 9, 'North Sea'], [54, 66, 10, 30, 'Baltic Sea'], [58, 72, -30, 14, 'Norwegian Sea'], [51, 66, -95, -78, 'Hudson Bay'], [55, 72, -65, -45, 'Labrador Sea'], [68, 82, 16, 60, 'Barents Sea'], [-48, -28, 148, 174, 'Tasman Sea'], [-26, -9, 145, 165, 'Coral Sea'], [-79, -60, -62, -20, 'Weddell Sea'], [-79, -68, 160, 180, 'Ross Sea'], [40, 47, 27, 42, 'Black Sea']];
  for (const [a, b, c, d, n] of boxes) if (lat > a && lat < b && lon > c && lon < d) return n;
  if (lat > 72) return 'Arctic Ocean'; if (lat < -58) return 'Southern Ocean';
  const ns = lat >= 0 ? 'North' : 'South';
  if (lon > 22 && lon < 118 && lat < 25) return 'Indian Ocean';
  if (lon > -70 && lon < 22 || (lon > -98 && lon <= -70 && lat > 8)) return ns + ' Atlantic Ocean';
  return ns + ' Pacific Ocean';
}
earth.regionList = REGIONS;
export { REGIONS, REGION_BY_ID };
