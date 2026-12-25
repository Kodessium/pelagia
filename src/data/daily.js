// The daily challenge: one per day and kind of character, the same for every player on Earth. The day changes at 00:00 UTC.
// The game and the score server both read this file, so it must not import anything.
export const DAY = 864e5, dayOf = t => Math.floor(t / DAY), RINGS = 8;
const n0 = v => Math.round(v).toLocaleString('en-US'), n1 = v => (Math.round(v) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const minutes = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// sec: how long a run lasts. cap: the most a run could ever give, for the server. A score is always a whole number and more is better.
export const TYPES = {
  race: { sec: 200, t: 'Ring race', d: `Swim through ${RINGS} rings of bubbles as fast as you can.`, cap: () => RINGS * 1e4 + 1650, tell: v => { const t = 2000 - v % 1e4; return v >= RINGS * 1e4 ? `${minutes(t / 10)}.${t % 10}` : `${Math.floor(v / 1e4)} of ${RINGS} rings`; } },
  feast: { sec: 240, t: 'Feast', d: 'Eat as much as you can before the time is up. Weight counts, not numbers.', cap: k => ({ shark: 4e4, orca: 1e5, octo: 6e3 })[k] ?? 0, tell: v => `${n1(v)} kg` },
  census: { sec: 240, t: 'Census', d: 'Find as many kinds of animal as you can. Look at each one until it is counted.', cap: () => 40, tell: v => `${n0(v)} kind${v === 1 ? '' : 's'}` },
  leaps: { sec: 180, t: 'Air time', d: 'Leap as often and as high as you can. Every moment out of the water counts.', cap: () => 6e3, tell: v => `${(v / 100).toFixed(2)} s` },
  wash: { sec: 300, t: 'Clear the ice', d: 'Wash as many seals off the ice as you can.', cap: () => 40, tell: v => `${n0(v)} seal${v === 1 ? '' : 's'}` },
  echo: { sec: 240, t: 'Roll call', d: 'Find as many animals as you can by echo. Each animal or school counts once.', cap: () => 600, tell: v => `${n0(v)} found` },
  photo: { sec: 240, t: 'Photo contest', d: 'Photograph as many kinds of animal as you can. Your best picture of each kind counts, up to five stars.', cap: () => 200, tell: v => `${n0(v)} star${v === 1 ? '' : 's'}` },
  sneak: { sec: 240, t: 'Unseen', d: 'Crawl as far as you can. A shark is on patrol: hold still when it comes close, or it sees you and you lose 20 m.', cap: () => 6e3, tell: v => `${n1(v)} m` },
  deep: { sec: 300, t: 'There and back', d: 'Dive as deep as you can and be back at the surface in time. A dive counts once you breathe again.', cap: () => 1700, tell: v => `${n0(v)} m` },
};
// Where each of them is worth playing, and as whom.
const L = s => s.split(' ').map(x => x.split(':')), PLACES = {
  shark: {
    race: L('gbr:tigerShark redsea:oceanicWhitetip rajaampat:blacktipReef belize:greatHammerhead hawaii:tigerShark galapagos:scallopedHammerhead neptune:whiteShark poorknights:shortfinMako mediterranean:blueShark lofoten:porbeagle maldives:tigerShark'),
    feast: L('sardinerun:bronzeWhaler gbr:tigerShark monterey:whiteShark azores:blueShark alaska:salmonShark valdes:sevengill rajaampat:blacktipReef hebrides:porbeagle sharkbay:tigerShark'),
    census: L('rajaampat:blacktipReef maldives:tigerShark bahamas:tigerShark belize:greatHammerhead redsea:oceanicWhitetip hawaii:tigerShark flowergarden:shortfinMako mediterranean:blueShark gbr:tigerShark lofoten:porbeagle'),
    leaps: L('falsebay:whiteShark poorknights:shortfinMako alaska:salmonShark sardinerun:bronzeWhaler hebrides:porbeagle flowergarden:shortfinMako monterey:whiteShark neptune:whiteShark'),
  },
  orca: {
    wash: L('antarctic:orca baffin:orca'), race: L('monterey:orca neptune:orca lofoten:orca alaska:orca'), feast: L('valdes:orca lofoten:orca hebrides:orca alaska:orca'),
    leaps: L('monterey:orca poorknights:orca alaska:orca'), echo: L('lofoten:orca monterey:orca hebrides:orca'), deep: L('whitesharkcafe:orca sargasso:orca'), census: L('monterey:orca azores:orca lofoten:orca'),
  },
  sperm: {
    deep: L('azores:spermWhale hawaii:spermWhale whitesharkcafe:spermWhale galapagos:spermWhale'), echo: L('azores:spermWhale mediterranean:spermWhale sargasso:spermWhale'),
    race: L('hawaii:spermWhale azores:spermWhale galapagos:spermWhale'), leaps: L('sargasso:spermWhale azores:spermWhale mediterranean:spermWhale'),
  },
  octo: {
    sneak: L('mediterranean:commonOctopus alaska:giantPacificOctopus valdes:patagonianOctopus gbr:commonOctopus monterey:giantPacificOctopus'), feast: L('monterey:giantPacificOctopus falsebay:commonOctopus alaska:giantPacificOctopus mediterranean:commonOctopus valdes:patagonianOctopus'),
    race: L('mediterranean:commonOctopus monterey:giantPacificOctopus redsea:commonOctopus belize:commonOctopus'), census: L('rajaampat:commonOctopus mediterranean:commonOctopus gbr:commonOctopus monterey:giantPacificOctopus'),
  },
  diver: {
    photo: L('rajaampat:diver redsea:diver maldives:diver belize:diver gbr:diver monterey:diver galapagos:diver poorknights:diver'), race: L('redsea:diver bahamas:diver hawaii:diver mediterranean:diver poorknights:diver'), census: L('rajaampat:diver gbr:diver falsebay:diver lofoten:diver hawaii:diver'),
  },
};
const HOURS = [8, 10, 11, 13, 15, 17];
/** A number that looks random and is the same everywhere. */
export const seed = (...a) => { let h = 2166136261; for (const c of a.join('/')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0; };
export const KINDS3 = Object.keys(PLACES);
/** The challenge of one day for one kind of character. Types take turns, so two days in a row are never alike. */
export function dailyOf(day, kind) { const P = PLACES[kind], T = Object.keys(P), type = T[(day + { shark: 0, orca: 2, sperm: 1, diver: 0, octo: 0 }[kind]) % T.length], l = P[type], [region, shark] = l[(Math.floor(day / T.length) + seed(kind, type)) % l.length], Y = TYPES[type]; return { day, kind, type, region, shark, hour: HOURS[seed(day, kind, 'h') % HOURS.length], sec: Y.sec, t: Y.t, d: Y.d }; }
/** Whether a run could have given this score in this many seconds. A run may end early, so less time allows less. */
export function possible(type, kind, score, sec) {
  const T = TYPES[type]; if (!T || !Number.isInteger(score) || score < 0 || score > T.cap(kind)) return false; if (type !== 'race') return score <= T.cap(kind) * (sec / T.sec + .05);
  const n = Math.floor(score / 1e4), left = score % 1e4 / 10; return n < RINGS ? !left && sec >= n * 4 : sec >= T.sec - left - 4;
}
