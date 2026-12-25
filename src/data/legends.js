// Sea legends: single animals that people tell stories about. The names and stories are made up; the species, seas and sizes are possible.
// hour: when it shows itself (from, to; may run past midnight). deep: only below this depth. wild: it does not want company.
export const LEGENDS = [
  { id: 'oldiron', n: 'Old Iron', key: 'whiteShark', L: 6.1, region: 'neptune', hour: [5, 11], wild: 1, rumour: 'Abalone divers will not go in at dawn. They say a white shark with a bent fin waits there, longer than their boat.' },
  { id: 'taxman', n: 'The Tax Collector', key: 'tigerShark', L: 5.4, region: 'bahamas', hour: [15, 21], wild: 1, rumour: 'Late in the day something takes one fish in three from every line on the bank. The fishermen gave it a name.' },
  { id: 'crossbar', n: 'Crossbar', key: 'greatHammerhead', L: 5.3, region: 'flowergarden', wild: 1, rumour: 'Oil workers saw a hammerhead pass under the platform. Its head was as wide as a door.' },
  { id: 'saltking', n: 'The Salt King', key: 'saltCroc', L: 5.9, region: 'rajaampat', hour: [4, 10], wild: 1, rumour: 'A crocodile that crossed open sea to get here. It hunts the channel in the first light.' },
  { id: 'lantern', n: 'Lantern', key: 'whaleShark', L: 13, region: 'maldives', hour: [17, 6], rumour: 'On quiet nights a whale shark comes to the boat lights to feed. One spot on its side is shaped like a lamp.' },
  { id: 'slowbell', n: 'Slow Bell', key: 'humpback', L: 15.5, region: 'hawaii', rumour: 'You feel this whale in your chest before you hear it. Every winter the same song comes back, a little lower.' },
  { id: 'clock', n: 'The Clock', key: 'greenlandShark', L: 5.8, region: 'baffin', rumour: 'A Greenland shark that was already old when the first whaling ships came. It has never been seen to hurry.' },
  { id: 'kelpking', n: 'The Landlord', key: 'giantPacificOctopus', L: 4.4, region: 'monterey', rumour: 'Every den on the reef has belonged to this octopus once. The heap of shells outside is taller than a seal.' },
  { id: 'candle', n: 'Candle', key: 'giantSquid', L: 12.5, region: 'azores', deep: 350, only: ['sperm'], wild: 1, rumour: 'The old whales here carry sucker marks as wide as plates. Something large lives under 350 m.' },
];
export const LEGEND = Object.fromEntries(LEGENDS.map(l => [l.id, l]));
const inside = (h, [a, b]) => a < b ? h >= a && h < b : h >= a || h < b;
/** The legend of a sea that this character has not met yet. */
export const rumourOf = (region, kind, met) => LEGENDS.find(l => l.region === region && !met?.[l.id] && (!l.only || l.only.includes(kind))) ?? null;
export const awake = (l, hour) => !l.hour || inside(hour, l.hour);
const clock = h => `${String(h).padStart(2, '0')}:00`;
export const when = l => l.hour ? `Between ${clock(l.hour[0])} and ${clock(l.hour[1])}` : l.deep ? `Below ${l.deep} m` : 'At any hour';
/** What this kind of character has to do to earn the meeting. */
export function task(l, kind) {
  if (kind === 'diver') return { t: `Photograph ${l.n}`, d: 'Three stars or better. Let it come to you.', need: 1 };
  if (kind === 'octo') return l.wild ? { t: `Watch ${l.n}`, d: 'Stay within 14 m of it for 15 seconds without being seen. Take the colour of the ground and hold still.', need: 15, unit: 's' } : { t: `Meet ${l.n}`, d: 'Stay beside it for 20 seconds.', need: 20, unit: 's' };
  if (l.wild) return kind === 'shark' ? { t: `Face ${l.n}`, d: 'Beat it, stare it down, or stay alive for 90 seconds.', need: 1 } : { t: `Drive off ${l.n}`, d: 'Bite it until it has had enough.', need: 1 };
  return { t: `Swim with ${l.n}`, d: 'Stay beside it for 30 seconds, and keep your teeth to yourself.', need: 30, unit: 's' };
}
