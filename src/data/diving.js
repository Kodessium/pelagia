// What a diver's body and tank do under pressure: a Bühlmann model of how nitrogen builds up, the certificates and the kit that comes with them.
const { pow, log, min, max, ceil } = Math;
export const RATE = 6; // one second of play is six seconds of the dive
/** Each certificate opens deeper water and brings a bigger tank. lv: the level it takes to try for it. */
export const CERT = [
  { id: 'open', n: 'Open Water', d: 18, l: 12, lv: 1, kit: 'One 12 litre tank' },
  { id: 'advanced', n: 'Advanced', d: 30, l: 12, lv: 3, kit: 'One 12 litre tank' },
  { id: 'deep', n: 'Deep', d: 40, l: 15, lv: 6, kit: 'One 15 litre tank' },
  { id: 'tec', n: 'Technical', d: 60, l: 24, lv: 10, kit: 'Twin 12 litre tanks' },
  { id: 'trimix', n: 'Trimix', d: 100, l: 36, lv: 15, n2: .45, kit: 'Twin 18 litre tanks with helium in the mix' },
];
// half times in minutes and the limits of eleven tissues (ZH-L16C), used at 85 percent
const T = [5, 8, 12.5, 18.5, 27, 38.3, 54.3, 77, 109, 146, 187], A = [1.1696, 1, .8618, .7562, .62, .5043, .441, .4, .375, .35, .3295], B = [.5578, .6514, .7222, .7825, .8126, .8434, .8693, .891, .9092, .9222, .9319], G = .85, K = B.map(b => G / b - G + 1);
const bar = d => 1 + max(0, d) / 10, inspired = (d, n2) => (bar(d) - .0627) * n2;
export class Tissues {
  constructor(p) { this.p = p ? p.slice() : T.map(() => inspired(0, .79)); }
  load(d, minutes, n2 = .79) { const i = inspired(d, n2); for (let k = 0; k < T.length; k++) this.p[k] += (i - this.p[k]) * (1 - pow(2, -minutes / T[k])); }
  /** How deep the body has to stay for now, in metres. */
  get ceiling() { let c = 0; for (let k = 0; k < T.length; k++) c = max(c, (this.p[k] - A[k] * G) / K[k]); return max(0, (c - 1) * 10); }
  /** Minutes left at this depth before a direct way up is no longer safe. */
  noStop(d, n2 = .79) { const i = inspired(d, n2); let m = 99; for (let k = 0; k < T.length; k++) { const top = K[k] + A[k] * G; if (this.p[k] >= top) return 0; if (i > top) m = min(m, -T[k] * log((i - top) / (i - this.p[k])) / Math.LN2); } return m; }
  /** The next stop on the way up: [depth, minutes], or null. */
  stop(n2 = .79) { const c = this.ceiling; if (c < .05) return null; const d = ceil(c / 3) * 3, q = new Tissues(this.p); let m = 0; while (q.ceiling > d - 3 + 1e-3 && m < 60) { q.load(d, .5, n2); m += .5; } return [d, max(1, ceil(m))]; }
}
/** Litres of surface air breathed in dt seconds of play. effort 0..1. */
export const breathed = (d, effort, dt) => 20 * bar(d) * (.7 + 1.5 * effort) * RATE * dt / 60;
