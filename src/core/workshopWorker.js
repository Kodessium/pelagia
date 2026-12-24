import { SPECIES } from '../data/species.js';
import { painting, shaping } from '../life/skin.js';
import { buildBoat } from '../world/boats.js';
const pack = g => ({ at: Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize]), ix: g.index.array });
const work = {
  skin: ({ key, W, hd, y0, y1 }) => painting(SPECIES[key], W, hd, y0, y1),
  relief: ({ key, W }) => shaping(SPECIES[key], W),
  boat: ({ type, det }) => { const b = buildBoat(type, det); return { g: pack(b.g), name: pack(b.name), spots: b.spots, props: b.props }; },
};
self.onmessage = ({ data: m }) => { try { const r = work[m.k](m), t = r.buffer ? [r.buffer] : [r.g, r.name].flatMap(g => [...g.at.map(a => a[1].buffer), g.ix.buffer]); self.postMessage({ r }, [...new Set(t)]); } catch (e) { self.postMessage({ err: e.message }); } };
