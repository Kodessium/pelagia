// Shark anatomy: a body that really has a mouth (two lips, gums, palate, rows of teeth on a hinged jaw), lidded eyes,
// aerofoil fins faired into the trunk and a one-piece tail. Model space as in bodies.js: +z head, +y back, length 1.
// aFx = (flap, part, aux, jaw weight). part 0 skin (aux: side) 1 fin (aux: +1 upper, -1 lower face) 2 eye 3 tooth 5 mouth lining (aux: depth)
import { Mesh, curve, finUV } from './bodies.js';
import { clamp, lerp, smooth } from '../core/noise.js';
const { sin, cos, PI, abs, sign, pow, hypot, max, min, sqrt, exp, round } = Math, gs = (x, s) => exp(-x * x / (s * s));

export function plan(d) {
  const C0 = curve(d.prof), bl = d.bl ?? .8, ex = d.ex ?? 1, Z = t => .5 - t * bl, e0 = d.tipR ?? .03, K = C0(e0), J = d.jaw, H = d.prof.reduce((m, k) => max(m, k[1] + k[2]), 0), E = d.eye, ve = E ? Math.acos(clamp(E.y ?? .3)) / PI : .4, te = E?.t ?? -1;
  // Rounded snout tip; the tail stock flattens to a vertical blade that the tail fin grows out of.
  const C = t => { t = clamp(t); if (t < e0) { const k = pow(t / e0, .56); return K.map(v => v * k); } const q = C0(t); if (t > .955) q[2] *= sqrt(max(0, 1 - pow((t - .955) / .045, 2))) * .96 + .04; return q; };
  const vm = t => t <= J.a ? 1 : t >= J.b ? J.c : 1 - (1 - J.c) * pow((t - J.a) / (J.b - J.a), .5), chin = J.chin ?? .05 * H;
  const S = (t, v, sd, low = 0) => {
    const [T, B, W] = C(t), th = clamp(v) * PI, s = sin(th), c = cos(th); let x = W * pow(max(s, 0), ex), y = (c > 0 ? T : B) * sign(c) * pow(abs(c), ex), k = H / .19;
    if (te > 0) { x += k * (.0030 * gs(t - te + .004, .020) * gs(v - ve + .085, .055) - .0026 * gs(t - te, E.r * 1.5 / bl) * gs(v - ve, E.r * 9)); }
    if (d.keel) x += .015 * gs(v - .47, .055) * smooth(.80, .90, t) * (1 - smooth(.965, 1, t));
    const [g0, g1] = d.gills ?? [2, 3]; x += k * .0022 * gs((t - (g0 + g1) / 2) / (g1 - g0), .55) * gs(v - .55, .2); // muscle over the gill arches
    if (low > 0) { const e = smooth(J.a, lerp(J.a, J.b, .30), t) * (1 - smooth(J.b, J.b + .10, t)), w = low; y -= chin * e * pow(sin(PI / 2 * min(1, w / .42)), .75) * (1 - .35 * smooth(.42, 1, w)); x += chin * .25 * e * sin(PI * min(1, w * 1.6)); } // the lower jaw has a depth of its own
    else if (t > J.a - .012 && t < J.b + .02) { const q = vm(t) - v; const u = gs(q - .02, .035) * smooth(J.a - .012, J.a, t) * (1 - smooth(J.b, J.b + .02, t)); x += u * .0016 * k; y -= u * .0014 * k; } // full upper lip
    return [sd * x, y, Z(t)];
  };
  return { C, S, Z, vm, bl, H, k: H / .19, ve, te };
}
// The jaw turns about the corners of the mouth, so the lips always meet there.
export const hinge = d => { const p = plan(d).S(d.jaw.b, d.jaw.c, 1); return { z: p[2] - .002, y: p[1], open: d.jaw.open ?? .62, up: d.jaw.up ?? 1 }; };

export function sharkBody(d, lod = 1) {
  const M = new Mesh(), hero = lod > 1.5, mid = lod > .8, P = plan(d), { C, S, Z, vm, bl, H, k: scale } = P, J = d.jaw, [g0, g1] = d.gills ?? [.2, .27];
  // Rows gather at the snout, along the mouth and over the gills.
  const NS = hero ? 176 : mid ? 58 : 24, rho = t => 1 + (hero ? 7 : 4) * gs(t, .014) + (mid ? 5 : 1.5) * smooth(J.a - .012, J.a, t) * (1 - smooth(J.b, J.b + .02, t)) + (hero ? 1.6 : .6) * smooth(g0 - .02, g0, t) * (1 - smooth(g1, g1 + .02, t)) + .8 * gs(t - 1, .05);
  const R = [0]; { const n = 900, acc = [0]; for (let i = 0; i < n; i++) acc.push(acc[i] + rho((i + .5) / n)); let j = 0; for (let i = 1; i < NS; i++) { const w = i / NS * acc[n]; while (acc[j + 1] < w) j++; R.push((j + (w - acc[j]) / (acc[j + 1] - acc[j])) / n); } R.push(1); }
  const near = v => R.reduce((b, t, i) => abs(t - v) < abs(R[b] - v) ? i : b, 0), ra = near(J.a), rb = max(ra + 2, near(J.b)); R[ra] = J.a; R[rb] = J.b;
  const NU = hero ? 38 : mid ? 14 : 7, NL = hero ? 16 : mid ? 6 : 3, lowW = (t, w) => { if (t < J.a) return 0; const c = smooth(0, .45, w); return t <= J.b ? lerp(c, 1, 1 - smooth(.72, 1, (t - J.a) / (J.b - J.a))) : c * (1 - smooth(J.b, J.b + .075, t)); };
  for (const sd of [1, -1]) {
    M.grid(NU, NS, (a, b) => { const t = R[round(b * NS)], v = a * vm(t), p = S(t, v, sd); return [p[0], p[1], p[2], t, v * .75, 0, 0, sd, 0]; }, sd < 0);
    M.grid(NL, NS - ra, (a, b) => { const t = R[ra + round(b * (NS - ra))], v = lerp(vm(t), 1, a), p = S(t, v, sd, a); if (a === 1) p[0] = 0; return [p[0], p[1], p[2], t, v * .75, 0, 0, sd, lowW(t, a)]; }, sd < 0);
  }
  if (mid) mouth(M, d, P, R, ra, rb, hero, lowW);
  if (d.eye) for (const sd of [1, -1]) eye(M, P, d.eye, sd, hero ? 20 : mid ? 9 : 5, mid);
  const top = t => C(t)[0], bot = t => -C(t)[1], wid = t => C(t)[2], nc = hero ? 18 : mid ? 7 : 3, ns = hero ? 26 : mid ? 10 : 4;
  for (const o of d.fins ?? []) if (o.h > .004) fin(M, d, P, o, nc, ns, scale);
  if (d.hammer) hammer(M, d.hammer, hero, mid);
  d.extra?.(M, { C, Z, top, bot, wid, lod, cy: () => 0 }); return M.done();
}
// ---- mouth: gums curl in from both lips to a throat; the lower half and its teeth ride the jaw
function mouth(M, d, P, R, ra, rb, hero, lowW) {
  const { S, Z, vm, k } = P, J = d.jaw, L = []; for (let i = rb; i >= ra; i--) L.push(S(R[i], vm(R[i]), -1)); for (let i = ra + 1; i <= rb; i++) L.push(S(R[i], vm(R[i]), 1)); L[rb - ra][0] = 0;
  const m = L.length - 1, yc = L[0][1], zb = Z(J.b), nr = hero ? 12 : 5, mw = abs(L[0][0]), core = p => [p[0] * .30, yc + .10 * mw, zb - .10 * mw - .35 * abs(p[0])];
  const inner = (p, r, low) => { const c = core(p), q = pow(r, .85), hump = sin(PI * min(1, r * 1.05)); return [lerp(p[0], c[0], q), lerp(p[1], c[1], q) + (low ? -.16 : .26) * mw * hump, lerp(p[2], c[2], q)]; };
  const wt = (i, r) => lowW(R[ra + abs(i - (rb - ra))], 0) * (1 - pow(r, 1.6)); /* rides with the lip, meets the palate at the throat and the corners */
  M.grid(m, nr, (a, b) => { const i = round(a * m), p = inner(L[i], b, 0); return [...p, .5, .5, 0, 5, b, -sin(PI * min(1, b * 1.6)) * (1 - smooth(.8, 1, abs(a * 2 - 1)))]; }, true);
  M.grid(m, nr, (a, b) => { const i = round(a * m), p = inner(L[i], b, 1); return [...p, .5, .5, 0, 5, b, wt(i, b)]; }, false);
  { const z0 = lerp(Z(J.a), zb, .62), w = mw * .46, y = lerp(yc, S(J.a, 1, 1)[1], .3) - .05 * mw; M.grid(hero ? 16 : 8, hero ? 8 : 4, (a, b) => { const t = b * PI, q = a * 2 * PI; return [w * sin(t) * cos(q), y + mw * .10 * cos(t), z0 + (Z(J.a) - zb) * .42 * sin(t) * sin(q), .5, .5, 0, 5, .12, 1]; }, false); } // the short, stiff tongue
  if (!J.size) return;
  // Tooth rows spaced evenly along the lip.
  const len = [0]; for (let i = 1; i <= m; i++) len.push(len[i - 1] + hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2])); const at = s => { const w = clamp(s) * len[m]; let i = 0; while (i < m - 1 && len[i + 1] < w) i++; const q = (w - len[i]) / (len[i + 1] - len[i] || 1); return L[i].map((v, c) => lerp(v, L[i + 1][c], q)); };
  const n = J.n ?? (hero ? 26 : 14), [wu, wl] = J.tw ?? [.62, .42], pitch = len[m] / n;
  for (const low of [0, 1]) for (let row = 0; row < (hero ? 2 : 1); row++) for (let i = 0; i < n; i++) {
    const s = (i + .5 + row * .5) / n; if (s > .985) continue; const jw = low ? lowW(lerp(J.a, J.b, Math.pow(abs(s * 2 - 1), 2)), 0) : -(1 - smooth(.8, 1, abs(s * 2 - 1))); const q = s * 2 - 1, p = at(s), a = at(s - .012), b = at(s + .012), g = inner(p, .075 + row * .05, low), h = J.size * (low ? .86 : 1) * (row ? .7 : 1) * (.42 + .58 * sqrt(max(0, 1 - pow(abs(q), 2.4)))) * (.9 + .2 * ((i * 7 + low * 3) % 5) / 5), w = min(pitch * .90, h * (low ? wl : wu));
    const tx = b[0] - a[0], tz = b[2] - a[2], tl = hypot(tx, tz) || 1, T = [tx / tl, 0, tz / tl], O = [-T[2] * -1, 0, -T[0]], sg = O[0] * p[0] + O[2] * (p[2] - zb) < 0 ? -1 : 1, ox = O[0] * sg, oz = O[2] * sg, dy = low ? 1 : -1, lean = row ? -.55 : low ? .10 : -.06, sk = (J.skew ?? .22) * sign(q) * smooth(.1, .5, abs(q)), base = [g[0], (low ? p[1] - h * .06 : p[1] + h * .26) + (low ? -.01 : .04) * mw, g[2]];
    const pt = (u, f, o) => [base[0] + T[0] * (u * w * .5 + sk * f * h * T[2] * -sign(q)) + ox * (o + lean * f * h), base[1] + dy * f * h, base[2] + T[2] * (u * w * .5) + oz * (o + lean * f * h)], b0 = M.p.length / 3, th = w * .26;
    const rings = hero ? [[0, 1, 1], [.3, .82, .85], [.62, .50, .6], [.86, .2, .3]] : [[0, 1, 1], [.55, .55, .6]]; for (const [f, u, o] of rings) for (const [x, y] of [[-1, 0], [0, 1], [1, 0], [0, -.7]]) { const v = pt(x * u, f, y * o * th); M.v(...v, .5, .5, 0, 3, f, jw); } const tip = pt(0, 1, 0); M.v(...tip, .5, .5, 0, 3, 1, jw);
    const nn = rings.length; for (let r = 0; r < nn; r++) for (let c = 0; c < 4; c++) { const A = b0 + r * 4 + c, B = b0 + r * 4 + (c + 1) % 4; if (r < nn - 1) M.i.push(A, B, A + 4, B, B + 4, A + 4); else M.i.push(A, B, b0 + nn * 4); }
  }
}
// ---- eye: a ball set into the skin with a raised lid ring
function eye(M, P, e, sd, n, lid) {
  const { S, te, ve } = P, p = S(te, ve, sd), a = S(te - .004, ve, sd), b = S(te + .004, ve, sd), c = S(te, ve - .012, sd), q = S(te, ve + .012, sd), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w = [c[0] - q[0], c[1] - q[1], c[2] - q[2]]; let N = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; const l = hypot(...N) * (N[0] * sd < 0 ? -1 : 1); N = N.map(v => v / l);
  const T1 = (() => { const k = N[1], t = [-N[0] * k, 1 - N[1] * k, -N[2] * k], m = hypot(...t); return t.map(v => v / m); })(), T2 = [N[1] * T1[2] - N[2] * T1[1], N[2] * T1[0] - N[0] * T1[2], N[0] * T1[1] - N[1] * T1[0]], r = e.r, sit = .52, O = p.map((v, i) => v - N[i] * r * sit), slit = e.slit ? .5 : 1;
  M.grid(n * 2, n, (x, y) => { const f = x * 2 * PI, t = y * 1.75, s = sin(t), h = cos(t), A = cos(f) * s, B = sin(f) * s; return [...O.map((v, i) => v + r * (N[i] * h + T1[i] * A + T2[i] * B)), .5, .3, 0, 2, hypot(A * slit, B), 0]; }, true);
  if (lid) M.grid(n * 2, 7, (x, y) => { const f = x * 2 * PI, a2 = y * 2 * PI, ru = .150 * (1 + .30 * max(0, cos(f))), R = r * (.875 - .05 * abs(cos(f))) + r * ru * cos(a2), h = r * (sit + .02) + r * ru * .9 * sin(a2); return [...O.map((v, i) => v + N[i] * h + (T1[i] * cos(f) + T2[i] * sin(f)) * R), te, ve * .75, 0, 0, sd, 0]; }, false);
}
// ---- fins
const naca = c => 5 * (.2969 * sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1036 * c ** 4);
function foil(M, nc, ns, kind, out, place, flip) { M.grid(nc * 2, ns, (a, b) => { const c = (1 + cos(a * 2 * PI)) / 2, side = a < .5 ? 1 : -1; const s = out.span(b); let [L, T, th] = out.at(s); return place(lerp(L, T, c), s, c, side * naca(clamp(c)) * th, side, finUV(kind, c, abs(s))); }, flip); }
function outline(o, ch) { // leading and trailing edge with a rounded tip and the free rear lobe sharks have
  const lc = o.lc ?? .3, tc = o.tc ?? .25, tip = o.tip ?? ch * .15, sw = o.sw ?? 0, rt = (o.rt ?? (o.k === 'P' ? .05 : .20)) * ch, s1 = o.round ?? .84; return s => { let L = -sw * ((1 - lc) * s + lc * s * s), T = lerp(-ch, -sw - tip, s) + tc * 4 * s * (1 - s) * ch * (.6 + .4 * (1 - s)) - rt * gs(s - .11, .085) + (o.k === 'P' || o.k === 'V' ? .40 : .14) * ch * gs(s, .075); if (s > s1) { const q = (s - s1) / (1 - s1), f = sqrt(max(0, 1 - q * q)), m = lerp(L, T, .55); L = m + (L - m) * f; T = m + (T - m) * f; } return [L, T]; };
}
function fin(M, d, P, o, nc, ns, k) {
  const { C, Z, bl } = P, span = b => 1 - pow(1 - b, 1.55), tf = (o.tf ?? .085), fil = (s, q = .010) => .0052 * k * exp(-s * o.h / q);
  if (o.k === 'D' || o.k === 'A') { const up = o.k === 'D' ? 1 : -1, ch = (o.b - o.a) * bl, za = Z(o.a), E = outline(o, ch), body = z => { const q = C(clamp((.5 - z) / bl)); return up > 0 ? q[0] : q[1]; }, ym = body(za - ch * .4);
    foil(M, nc, ns, up > 0 ? 'D' : 'V', { span, at: s => { const [L, T] = E(s); return [L, T, (L - T) * tf * .5 + fil(s)]; } }, (z, s, c, h, side, uv) => [h, up * (lerp(body(za + z) - .005, ym - .005, smooth(0, .5, s)) + o.h * s), za + z, ...uv, 0, 1, 0, 0], up > 0); }
  if (o.k === 'P' || o.k === 'V') for (const sd of [1, -1]) { const ch = (o.b - o.a) * bl, za = Z(o.a), E = outline(o, ch), an = (o.v ?? .62) * PI, phi = o.dn ?? .45, cp = cos(phi), sp = sin(phi), pec = o.k === 'P', droop = (o.droop ?? (pec ? .10 : .02)) * o.h;
    foil(M, nc, ns, o.k, { span, at: s => { const [L, T] = E(s); return [L, T, (L - T) * tf * (pec ? .46 : .5) + fil(s, .013) * 1.25]; } }, (z, s, c, h, side, uv) => { const [T, B, W] = C(clamp(lerp((.5 - za - z) / bl, lerp(o.a, o.b, .45), smooth(0, .6, s)))), rx = W * sin(an) * .90, ry = cos(an) * (cos(an) > 0 ? T : B) * .90, q = o.h * s; return [sd * (rx + q * cp + h * sp), ry - q * sp - droop * s * s + h * cp + (c - .4) * ch * .05 * s, za + z, ...uv, sd * s * (pec ? 1 : .3), 1, side, 0]; }, sd < 0); }
  if (o.k === 'C') { const lo = { ...o, notch: 0, ...(o.lo ?? {}) }, lead = .040, ze = Z(1), pick = s => s >= 0 ? o : lo; // one sheet from the lower tip through the stock to the upper tip
    const at = s => { const L0 = pick(s), q = abs(s), lc = L0.lc ?? .35, f = lerp(lo.fork ?? .05, o.fork ?? .05, smooth(-.15, .15, s)), tip = L0.tip ?? .012; let L = lead - (L0.sw + lead) * ((1 - lc) * pow(q, .92) + lc * q * q), T = lerp(-f, -L0.sw - tip, pow(q, L0.tp ?? o.tp ?? 1.5)); if (L0.notch) T += L0.notch * .9 * smooth(.73, .79, q) * (1 - smooth(.83, .92, q)) - L0.notch * .25 * smooth(.86, .95, q); const s1 = .90; if (q > s1) { const e = (q - s1) / (1 - s1), g = sqrt(max(0, 1 - e * e)), m = lerp(L, T, .6); L = m + (L - m) * g; T = m + (T - m) * g; } return [L, min(T, L), max(L - T, 0) * .030 + .0050 * k * exp(-pow(q * L0.h / .024, 2))]; };
    foil(M, nc, ns * 2, 'C', { span: b => { const q = b * 2 - 1; return sign(q) * (1 - pow(1 - abs(q), 1.45)); }, at }, (z, s, c, h, side, uv) => [h, s * pick(s).h, ze + z, ...uv, 0, 1, 0, 0], true); }
}
function hammer(M, h, hero, mid) {
  const r = [hero ? 72 : mid ? 26 : 12, hero ? 22 : 8], f = s => { const q = abs(s), sw = -h.sweep * s * s + (h.scallop ?? 0) * (cos(s * PI * 3) * .45 + .3 * gs(q - .93, .05)), ch = h.c * (1 - .30 * pow(q, 5)) * sqrt(max(0, 1 - pow(q, 18))), tk = h.t * (1 - .42 * pow(q, 3)) * sqrt(max(0, 1 - pow(q, 24))) + .006 * gs(s, .28); return [sw, ch, tk]; };
  M.grid(r[0], r[1], (a, b) => { const s = sin((a - .5) * PI) * .35 + (a * 2 - 1) * .65, q = b * 2 * PI, [sw, ch, tk] = f(s), c = cos(q); return [h.w * s, (h.y ?? 0) + sin(q) * tk * (c > 0 ? pow(max(0, 1 - c), .28) * .55 + .45 : 1), .5 - h.c * .9 + sw + c * ch, .05 + .06 * (1 - c), (sin(q) > 0 ? lerp(.30, .06, sin(q)) : lerp(.62, .94, -sin(q))) * .75, 0, 0, s, 0]; }, false);
  for (const sd of [1, -1]) M.ball(sd * h.w * .985, h.y ?? 0, .5 - h.c * .62 - h.sweep, .0042, .0062, .0066, hero ? 16 : 5, 2, [.5, .3], (dx, dy, dz) => dx * sd > -.2 ? hypot(dy * .55, dz) : 2);
}
