// What counts as possible. The game runs on the player's own computer, so the server never takes its word for a score: it only accepts what someone could have done in the time that really passed.
export const COLS = ['xp', 'act', 'vic', 'mis', 'bad', 'spe'];
const MOST = { xp: 1e7, act: 1e8, vic: 1e8, mis: 1e5, bad: 120, spe: 600 };
// What a good player can reach: a head start that fills up over the first four minutes, and then so much per minute of active play.
// (A new character meets many species at once, and a bite into a swarm of krill takes over a hundred of them.)
const START = { xp: 6000, vic: 6000, mis: 8, bad: 30, spe: 40 }, RATE = { xp: 500, vic: 1500, mis: 2, bad: 1.5, spe: 12 }, SLACK = 8;
export const PAUSE = 15; // seconds between two reports of one player
/** Turns what the game sent for one character into clean numbers, or null when it makes no sense. */
export function report(c) {
  if (!c || typeof c !== 'object' || typeof c.cid !== 'string' || !/^[a-z0-9]{10}$/.test(c.cid) || !['shark', 'orca', 'sperm', 'diver', 'octo'].includes(c.kind)) return null; const o = { cid: c.cid, kind: c.kind, fresh: c.fresh === true };
  for (const k of COLS) { const v = c[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MOST[k]) return null; o[k] = Math.floor(v); } return o;
}
/**
 * What a report adds to a character's row. row: its row so far, or null when the server has not met it. wall: seconds this player can have played since the last report.
 * Progress made before joining never counts, so an unknown character starts from what it has, unless it was born after its player joined (fresh).
 * More play than time that passed: the whole report is worth nothing. Another number far beyond reach: that number is worth nothing. A little beyond: it is cut to what is possible.
 */
export function judge(row, r, wall) {
  if (row && row.kind !== r.kind) return { gain: null, why: 'kind' }; const last = k => row ? row['l' + k] : r.fresh ? 0 : r[k], gain = {}, seen = {}; let why = null;
  for (const k of COLS) { gain[k] = Math.max(0, r[k] - last(k)); seen[k] = Math.max(last(k), r[k]); /* an older save loaded again adds nothing until it is past where it was */ }
  if (gain.act > wall + SLACK) { for (const k of COLS) gain[k] = 0; return { gain, seen, why: 'time' }; }
  const min = ((row?.act ?? 0) + gain.act) / 60, early = Math.min(1, Math.max(.1, min / 4)); for (const k in RATE) { const room = Math.max(0, Math.floor(START[k] * early + RATE[k] * min - (row?.[k] ?? 0))); if (gain[k] <= room) continue; why ??= k; gain[k] = gain[k] > room * 2 + START[k] ? 0 : room; } return { gain, seen, why };
}
export const weekOf = t => Math.floor((Math.floor(t / 864e5) + 3) / 7);
