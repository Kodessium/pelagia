// Who is around on this dive. A region holds up to 60 species, more than one dive can show at once, so each dive draws a cast:
// the animals the place is known for always come, the rest are drawn by how common they are, with a better chance for species the player has not met.
import { SPECIES } from '../data/species.js';
import { fits } from './foes.js';
// Large sharks known from each place. They are not part of the everyday crowd: one of them comes when it attacks.
const RIVALS = { gbr: 'tigerShark greatHammerhead', rajaampat: 'tigerShark greatHammerhead', redsea: 'tigerShark oceanicWhitetip', maldives: 'tigerShark bullShark', bahamas: 'tigerShark greatHammerhead', belize: 'tigerShark greatHammerhead', flowergarden: 'tigerShark bullShark', hawaii: 'tigerShark whiteShark', galapagos: 'tigerShark galapagosShark', monterey: 'whiteShark shortfinMako sevengill', falsebay: 'whiteShark sevengill', sardinerun: 'tigerShark whiteShark', neptune: 'whiteShark shortfinMako', sharkbay: 'tigerShark greatHammerhead', poorknights: 'whiteShark shortfinMako', mediterranean: 'whiteShark shortfinMako', azores: 'shortfinMako whiteShark', sargasso: 'tigerShark shortfinMako', whitesharkcafe: 'whiteShark shortfinMako', sagami: 'sixgill goblinShark whiteShark', lofoten: 'porbeagle greenlandShark', hebrides: 'porbeagle blueShark greenlandShark', alaska: 'whiteShark salmonShark', baffin: 'greenlandShark', antarctic: '', valdes: 'whiteShark sevengill', mariana: 'tigerShark oceanicWhitetip', epr: 'sixgill' };
/** Up to two attackers for a shark of length L: the best match first. */
export function rivals(region, L) { const lat = region.lat ?? 0, l = (RIVALS[region.id] ?? (Math.abs(lat) < 32 ? 'tigerShark oceanicWhitetip' : Math.abs(lat) < 60 ? 'whiteShark shortfinMako' : 'greenlandShark')).split(' '); return l.filter(k => fits(k, L) === 'solo').slice(0, 2); }
const KEEP = new Set(['cleaner', 'host']);
export function cast(region, seen = {}, n = 24, foe = () => false, rnd = Math.random) {
  const all = region.fauna.filter(([k]) => SPECIES[k]); if (all.length <= n) return all;
  const out = all.filter(([k, a]) => a >= .8 || k === region.megaSchool || KEEP.has(SPECIES[k].b)).slice(0, Math.ceil(n * .5)), big = k => SPECIES[k].L >= 1.4, room = { big: Math.round(n * .42), small: Math.round(n * .7) }; for (const [k] of out) room[big(k) ? 'big' : 'small']--;
  /* weighted draw without replacement: the highest value of u^(1/weight) wins */
  const rest = all.filter(f => !out.includes(f)).map(f => [rnd() ** (1 / (f[1] ** .7 * (seen[f[0]] ? 1 : 1.9))), f]).sort((a, b) => b[0] - a[0]);
  for (const [, f] of rest) { const s = big(f[0]) ? 'big' : 'small'; if (out.length < n && room[s] > 0) { room[s]--; out.push(f); } }
  /* at least two that would take on the player */ for (const [, f] of rest) if (!out.includes(f) && foe(f[0]) && out.filter(q => foe(q[0])).length < 2) out.push(f); return out;
}
