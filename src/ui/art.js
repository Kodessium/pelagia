// Drawn from the game's own animals: every silhouette in the menus is the real model seen from the side (or from above when it is flat).
import { SPECIES } from '../data/species.js';
export const h = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const fmt = v => Math.round(v).toLocaleString('en-US'), clock = v => `${String(v | 0).padStart(2, '0')}:${String((v % 1) * 60 | 0).padStart(2, '0')}`;
export const meters = L => L < 1 ? `${Math.round(L * 100)} cm` : `${L.toFixed(1)} m`;
export const ago = t => { const s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
export const span = s => s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
/** A row of gill slits that fills up: the one progress bar used everywhere. */
export const gill = (k = 0, c = '') => `<i class="gill ${c}"><s></s><u style="width:${(Math.min(1, Math.max(0, k)) * 100).toFixed(1)}%"></u></i>`;
const cache = new Map();
function trace(key, top) { // 2D triangles in the unit square, head to the left; top looks from above
  const id = top ? key + '^' : key; if (cache.has(id)) return cache.get(id); const sp = SPECIES[key], g = sp.g(sp.g.plan ? .8 : .55), p = g.attributes.position.array, ix = g.index?.array, n = p.length / 3; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 3]); x1 = Math.max(x1, p[i * 3]); y0 = Math.min(y0, p[i * 3 + 1]); y1 = Math.max(y1, p[i * 3 + 1]); }
  const bell = sp.an.m === 'jelly', flat = !bell && !/shark/i.test(sp.b) && !sp.play && x1 - x0 > (y1 - y0) * 1.5, r = flat ? 1.25 : .32, c = Math.cos(r), s = Math.sin(r), P = new Float32Array(n * 2); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < n; i++) { let x = -p[i * 3 + 2], y = -(p[i * 3 + 1] * c - Math.abs(p[i * 3]) * (flat ? 0 : s) * .8 + (flat ? p[i * 3] * s : 0)); if (bell) { x = p[i * 3]; y = -p[i * 3 + 2]; } if (top) y = p[i * 3]; P[i * 2] = x; P[i * 2 + 1] = y; a = Math.min(a, x); b = Math.max(b, x); d = Math.min(d, y); e = Math.max(e, y); }
  const o = { P, ix: ix ?? Uint32Array.from({ length: n }, (_, i) => i), a, b, d, e }; g.dispose?.(); cache.set(id, o); return o;
}
/** The same silhouette as one path, for engraving. */
export function outline(key, top) { const t = trace(key, top); if (!t.path) { const c = t.path = new Path2D(), P = t.P; for (let i = 0; i < t.ix.length; i += 3) { let [A, B, C] = [t.ix[i], t.ix[i + 1], t.ix[i + 2]]; const s = (P[B * 2] - P[A * 2]) * (P[C * 2 + 1] - P[A * 2 + 1]) - (P[B * 2 + 1] - P[A * 2 + 1]) * (P[C * 2] - P[A * 2]); if (abs(s) < 1e-9) continue; if (s < 0) [B, C] = [C, B]; c.moveTo(P[A * 2], P[A * 2 + 1]); c.lineTo(P[B * 2], P[B * 2 + 1]); c.lineTo(P[C * 2], P[C * 2 + 1]); c.closePath(); } } return t; }
const abs = Math.abs;
/** Paints a species onto a canvas. tone: [back, belly] colours. */
export function draw(cv, key, tone = ['#9dbac0', '#eef4ef'], pad = .04, raw = 0) {
  const dpr = Math.min(2, devicePixelRatio || 1) * (globalThis.uiZ ?? 1), W = raw ? cv.width : cv.width = Math.max(1, cv.clientWidth * dpr | 0), H = raw ? cv.height : cv.height = Math.max(1, cv.clientHeight * dpr | 0), c = cv.getContext('2d'), t = trace(key), w = t.b - t.a, q = t.e - t.d, k = Math.min(W * (1 - pad * 2) / w, H * (1 - pad * 2) / q), ox = (W - w * k) / 2 - t.a * k, oy = (H - q * k) / 2 - t.d * k; c.beginPath();
  for (let i = 0; i < t.ix.length; i += 3) { const [A, B, C] = [t.ix[i], t.ix[i + 1], t.ix[i + 2]]; let ax = t.P[A * 2] * k + ox, ay = t.P[A * 2 + 1] * k + oy, bx = t.P[B * 2] * k + ox, by = t.P[B * 2 + 1] * k + oy, cx = t.P[C * 2] * k + ox, cy = t.P[C * 2 + 1] * k + oy; if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) [bx, by, cx, cy] = [cx, cy, bx, by]; c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx, cy); c.closePath(); }
  const top = oy + t.d * k, g = c.createLinearGradient(0, top, 0, top + q * k); g.addColorStop(.25, tone[0]); g.addColorStop(.8, tone[1]); c.fillStyle = c.strokeStyle = g; c.lineWidth = .7 * dpr; c.lineJoin = 'round'; c.fill(); c.stroke();
}
/** The animal at its size in the game, beside a diver, or over a scale bar when it is small. Returns the caption. */
export function plate(cv, key) {
  cv.dataset.plate = key; const L = SPECIES[key].L, t = trace(key), aw = (t.b - t.a) * L, ah = (t.e - t.d) * L, big = Math.max(aw, ah) >= .45, dpr = Math.min(2, devicePixelRatio || 1) * (globalThis.uiZ ?? 1), W = cv.width = cv.clientWidth * dpr | 0, H = cv.height = cv.clientHeight * dpr | 0, c = cv.getContext('2d'), g = 8 * dpr;
  const bar = [.01, .02, .05, .1].filter(b => b < aw * .75).pop() ?? .01, bw = big ? 2.25 : bar, bh = big ? .5 : 0, side = ah > aw * 1.2, k = side ? Math.min((W - g * 2) / (aw + bw), H / Math.max(ah, bh)) : Math.min(W / Math.max(aw, bw), (H - g * 2 - (big ? 0 : g)) / (ah + bh)), low = getComputedStyle(cv).color, hide = document.createElement('canvas');
  const sw = Math.max(1, aw * k), sh = Math.max(1, ah * k); hide.width = Math.ceil(sw); hide.height = Math.ceil(sh); draw(hide, key, ['#9dbac0', '#eef4ef'], 0, 1); c.drawImage(hide, 0, side ? (H - sh) / 2 : 0); c.strokeStyle = c.fillStyle = low; c.lineCap = c.lineJoin = 'round';
  if (big) { const ox = side ? sw + g * 2 : 0, oy = side ? H - bh * k - g / 2 : sh + g * 1.5; c.translate(ox, oy); c.scale(k, k); const line = (w, ...p) => { c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }, tri = (...p) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill(); }; c.beginPath(); c.arc(.52, .2, .11, 0, 7); c.fill(); line(.24, [.8, .25], [1.18, .27]); line(.12, [.82, .06], [1.18, .09]); line(.075, [.78, .3], [.5, .44], [.24, .42]); line(.13, [1.2, .26], [1.56, .22], [1.86, .27]); line(.12, [1.2, .29], [1.52, .37], [1.8, .42]); tri([1.84, .23], [2.25, .14], [2.24, .3]); tri([1.78, .39], [2.18, .42], [2.14, .5]); c.setTransform(1, 0, 0, 1, 0, 0); return 'At its size in the game, beside a diver.'; }
  const y = sh + g * 1.6; c.lineWidth = 1.5 * dpr; c.lineCap = 'butt'; c.beginPath(); c.moveTo(1, y - g * .4); c.lineTo(1, y + g * .4); c.moveTo(1, y); c.lineTo(bar * k, y); c.moveTo(bar * k, y - g * .4); c.lineTo(bar * k, y + g * .4); c.stroke(); return `At its size in the game. The bar is ${Math.round(bar * 100)} cm.`;
}
// Silhouettes are painted only once they scroll into view, a few at a time, so long lists open at once.
const todo = []; let busy = false; const work = () => { const t = performance.now(); while (todo.length && performance.now() - t < 7) { const e = todo.shift(); if (e.isConnected && e.clientWidth) draw(e, e.dataset.sp, e.dataset.tone?.split(',')); } if (todo.length) setTimeout(work, 12); else busy = false; };
const eye = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { eye.unobserve(e.target); todo.push(e.target); } if (todo.length && !busy) { busy = true; setTimeout(work, 0); } }, { rootMargin: '160px' });
/** Queues every canvas[data-sp] under el. */
addEventListener('resize', () => { clearTimeout(eye.t); eye.t = setTimeout(() => { paint(document); for (const c of document.querySelectorAll('canvas[data-plate]')) if (c.clientWidth) plate(c, c.dataset.plate); }, 200); });
export const paint = el => { for (const c of el.querySelectorAll('canvas[data-sp]')) { eye.unobserve(c); eye.observe(c); } };
export const shape = (key, tone = '') => `<canvas data-sp="${key}"${tone ? ` data-tone="${tone}"` : ''} aria-hidden="true"></canvas>`;
