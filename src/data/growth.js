// Growing up: how long a young animal is, what a level buys, and the marks a hard life leaves.
const lerp = (a, b, k) => a + (b - a) * k;
/** Length at birth as a part of the adult length. Real newborns are smaller still, but these can already hunt. A diver does not grow. */
export const BIRTH = { shark: .5, orca: .45, sperm: .42, octo: .4 };
export const ADULT = 10; // the level at which a character is full grown

/** Three ranks each; rank r costs r points. k: what one rank does to the numbers in NONE. */
export const UPS = {
  shark: [
    { id: 'muscle', n: 'Muscle', d: 'A stronger tail. 4% faster with each rank.', k: { speed: .04 } },
    { id: 'jaws', n: 'Jaws', d: 'Every bite does 12% more damage.', k: { bite: .12 } },
    { id: 'stamina', n: 'Endurance', d: 'Sprint 15% longer.', k: { stamina: .15 } },
    { id: 'hide', n: 'Thick skin', d: 'Bites, harpoons and propellers hurt 9% less.', k: { harm: -.09 } },
    { id: 'sense', n: 'Electric sense', d: 'Feel heartbeats 18% stronger.', k: { sense: .18 } },
    { id: 'gut', n: 'Slow burn', d: 'Get hungry 12% slower.', k: { hunger: -.12 } },
  ],
  orca: [
    { id: 'muscle', n: 'Muscle', d: 'A stronger tail. 4% faster with each rank.', k: { speed: .04 } },
    { id: 'lungs', n: 'Big lungs', d: 'Hold your breath 15% longer.', k: { breath: .15 } },
    { id: 'bond', n: 'Family bond', d: 'Your pod wears big prey down 15% faster.', k: { pod: .15 } },
    { id: 'echo', n: 'Louder clicks', d: 'Echolocation reaches 12% further.', k: { echo: .12 } },
    { id: 'jaws', n: 'Jaws', d: 'Every bite does 12% more damage.', k: { bite: .12 } },
    { id: 'hide', n: 'Blubber', d: 'Wounds hurt 6% less and hunger comes 8% slower.', k: { harm: -.06, hunger: -.08 } },
  ],
  sperm: [
    { id: 'lungs', n: 'Big lungs', d: 'Hold your breath 15% longer.', k: { breath: .15 } },
    { id: 'muscle', n: 'Muscle', d: 'Dive and rise 5% faster with each rank.', k: { speed: .05 } },
    { id: 'jaws', n: 'Long jaw', d: 'Bite squid, and anything else, 14% harder.', k: { bite: .14 } },
    { id: 'echo', n: 'Louder clicks', d: 'Echolocation reaches 10% further.', k: { echo: .1 } },
    { id: 'hide', n: 'Scarred head', d: 'Suckers, beaks and harpoons hurt 9% less.', k: { harm: -.09 } },
    { id: 'gut', n: 'Slow burn', d: 'Get hungry 12% slower.', k: { hunger: -.12 } },
  ],
  diver: [
    { id: 'calm', n: 'Calm breathing', d: 'Use 7% less air.', k: { air: -.07 } },
    { id: 'fins', n: 'Better fins', d: 'Swim 6% faster with each rank.', k: { speed: .06 } },
    { id: 'fit', n: 'Fitness', d: 'Hurry 15% longer before you tire.', k: { stamina: .15 } },
    { id: 'hands', n: 'Steady hands', d: 'Cutting nets, tagging and measuring take 12% less time.', k: { hands: -.12 } },
    { id: 'lamp', n: 'Brighter torch', d: 'The torch reaches 18% further.', k: { lamp: .18 } },
    { id: 'suit', n: 'Tough suit', d: 'Bites, stings and rocks hurt 9% less.', k: { harm: -.09 } },
  ],
  octo: [
    { id: 'skin', n: 'Quick skin', d: 'Change colour 20% faster.', k: { skin: .2 } },
    { id: 'ink', n: 'Ink sac', d: 'Ink is ready again 15% sooner.', k: { ink: -.15 } },
    { id: 'jet', n: 'Strong jet', d: 'Jet 6% faster and 10% longer.', k: { speed: .06, stamina: .1 } },
    { id: 'arms', n: 'Strong arms', d: 'Hold and open things 15% faster.', k: { hands: -.15, bite: .1 } },
    { id: 'heal', n: 'Healing', d: 'Wounds hurt 6% less and close 20% faster.', k: { harm: -.06, heal: .2 } },
    { id: 'taste', n: 'Tasting suckers', d: 'Feel what hides under rocks 18% further.', k: { sense: .18 } },
  ],
};
export const NONE = { speed: 1, bite: 1, stamina: 1, harm: 1, sense: 1, hunger: 1, breath: 1, pod: 1, echo: 1, air: 1, hands: 1, lamp: 1, skin: 1, ink: 1, heal: 1 };
export const RANKS = 3, cost = r => r;
const spent = p => UPS[p.kind].reduce((s, u) => { const r = p.up?.[u.id] ?? 0; return s + r * (r + 1) / 2; }, 0);
/** Points that can still be spent at level n. */
export const points = (p, n) => Math.max(0, n - 1 - spent(p));
/** What all bought ranks do together. */
export function boons(p) { const o = { ...NONE }; for (const u of UPS[p.kind]) { const r = p.up?.[u.id] ?? 0; if (r) for (const k in u.k) o[k] += u.k[k] * r; } return o; }
/** Part of the adult length that a character has reached; lv is what levelOf() returns. Characters from before growing up existed are adults. */
export function grow(p, lv) { if (!p.pup || !BIRTH[p.kind]) return 1; const k = Math.min(1, (lv.n - 1 + lv.k) / (ADULT - 1)); return lerp(BIRTH[p.kind], 1, 1 - (1 - k) ** 1.4); }

// ---------------- scars ----------------
export const SCARS = 8, MARKS = { bite: 'Bite', harpoon: 'Harpoon', prop: 'Propeller', suckers: 'Sucker rings', beak: 'Beak' };
/** A new mark: where on the body (z along it, y up, side), how large, how it lies. */
export function scar(k, by, power, region, rnd = Math.random) { return { k, by, at: Date.now(), region, z: +lerp(-.22, .24, rnd()).toFixed(3), y: +lerp(-.03, .05, rnd()).toFixed(3), side: rnd() < .5 ? -1 : 1, r: +(.026 + .034 * Math.min(1, power * 3) + rnd() * .008).toFixed(3), a: +(rnd() * 3.14).toFixed(2) }; }
/** Keeps the largest marks. Small ones fade within a week, the large ones stay. */
export function heal(list, now = Date.now()) { return list.filter(s => s.r > .044 || now - s.at < 6048e5).sort((a, b) => b.r - a.r).slice(0, SCARS).sort((a, b) => b.at - a.at); }
