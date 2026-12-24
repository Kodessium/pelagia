// Animals that turn on the player: bigger sharks, packs of smaller ones, crocodiles, leopard seals, dolphins that ram, a swordfish with its bill first.
// One raid at a time. An attacker closes in, circles, charges, swings away and comes again, until it has had enough, is beaten, is stared down or is lost.
import { SPECIES } from '../data/species.js';
import { K } from '../world/fx.js';
import { clamp, damp, smooth } from '../core/noise.js';
const { sin, cos, hypot, max, min, abs, random: rnd } = Math, rr = (a, b) => a + (b - a) * rnd();
// temper: how readily it attacks; max: a very large one, in metres; d: health taken by one hit of an equal; hits: how many it wants
const T = (temper, max, d = .15, hits = 3, o) => ({ temper, max, d, hits, way: 'bite', ...o }), pack = { pack: 1 };
export const TEMPER = {
  whiteShark: T(3, 6, .19), tigerShark: T(3, 5.5, .18), bullShark: T(3.4, 3.5, .17, 4), oceanicWhitetip: T(3, 3.9, .15, 4), greatHammerhead: T(2.2, 5.5, .17), shortfinMako: T(2.4, 4, .17), sixgill: T(1.8, 4.9, .17), greenlandShark: T(1.2, 6, .2, 2), southernSleeper: T(1.2, 5, .2, 2),
  galapagosShark: T(2.2, 3.5, .14, 3, pack), duskyShark: T(1.8, 4, .15, 3, pack), silkyShark: T(1.8, 3.3, .13, 3, pack), bronzeWhaler: T(1.7, 3.3, .14, 3, pack), greyReef: T(2.2, 2.5, .13, 3, pack), caribbeanReef: T(1.5, 3, .13, 3, pack), silvertip: T(2, 3, .14, 3, pack), blacktipShark: T(1, 2.6, .12, 2, pack), spinnerShark: T(.7, 2.8, .12, 2, pack), sandbarShark: T(.7, 2.4, .12, 2, pack),
  lemonShark: T(1.6, 3.4, .14), sicklefinLemon: T(1.7, 3.6, .14), blueShark: T(1.7, 3.8, .14, 4), sevengill: T(1.9, 3, .15), salmonShark: T(1.2, 3, .14), porbeagle: T(1.2, 3.5, .14), sandTiger: T(.7, 3.2, .13, 2), goblinShark: T(1, 4.5, .14, 2), thresher: T(.5, 5, .12, 2), blacktipReef: T(1, 1.8, .10, 2, pack),
  saltCroc: T(3.4, 5.6, .24, 2, { way: 'croc', near: 24 }), leopardSeal: T(2.2, 3.5, .13, 3, { way: 'croc', near: 60, only: 3.2 }), goliathGrouper: T(2.4, 2.4, .2, 2, { way: 'gulp', only: 2 }), giantGrouper: T(2.4, 2.5, .2, 2, { way: 'gulp', only: 2 }), swordfish: T(1.3, 3.8, .24, 1, { way: 'stab' }), giantSquid: T(1.6, 11, .09, 3, { way: 'squid' }),
  bottlenose: T(1.2, 3.5, .05, 6, { way: 'mob' }), indoBottlenose: T(1.2, 2.7, .045, 6, { way: 'mob' }), falseKiller: T(1.6, 5.8, .09, 5, { way: 'mob' }), shortfinPilot: T(.8, 6, .07, 4, { way: 'mob' }), longfinPilot: T(.8, 6, .07, 4, { way: 'mob' }), spermWhale: T(.5, 15, .2, 2, { way: 'ram' }),
};
/* Few animals trouble a whale: other whales that defend their own, in a group. Most sharks have no interest in a diver either. */
const BOLD = { orca: /^(longfinPilot|shortfinPilot|falseKiller|spermWhale)$/, sperm: /^(shortfinPilot|falseKiller)$/, diver: /^(whiteShark|tigerShark|bullShark|oceanicWhitetip|greatHammerhead|shortfinMako|galapagosShark|silkyShark|sevengill|leopardSeal|saltCroc|giantSquid)$/ };
/** Whether this animal would take on a player of length L, alone or as a group. */
export function fits(key, L, kind) { const t = TEMPER[key]; if (BOLD[kind] && !BOLD[kind].test(key)) return null; if (!t || L > (t.only ?? 99)) return null; if (t.way === 'mob' || t.way === 'ram') return t.way; if (t.way !== 'bite') return 'solo'; return t.max >= L * .82 ? 'solo' : t.pack && t.max >= L * .5 ? 'pack' : null; }
const SAY = { bite: 'It is circling you. Face it, bite back, or burst away.', pack: 'They are closing in together. Beat one and the rest lose their nerve.', croc: 'It hunts near the surface. Fight it or go deep.', gulp: 'It swallows small sharks whole. Get clear of its reef.', stab: 'Its bill is aimed at you. Turn hard when it charges.', squid: 'It is reaching for you. Get out of the dark.', mob: 'The pod is ramming you. Dive or leave the area.', ram: 'It is protecting its family. Keep away.' };
const DIVER = { bite: 'Turn to face it and keep looking at it. The flash of your camera can put it off.', pack: 'Keep your back to the reef and face the nearest one. Your flash can put them off.', croc: 'Get to the bottom and lie still, or back to the boat.' };
export class Foes {
  constructor(eco) { this.eco = eco; this.reset(); }
  reset() { this.raid = null; this.wait = rr(45, 80); }
  /** Divers are left alone for much longer. */
  get rest() { return this.eco.W.player?.kind === 'diver' ? 3.2 : 1; }
  get on() { return !!this.raid; }
  /** The attacker closest to the player, for the interface. */
  lead() { const l = this.raid?.told ? this.raid.list.filter(m => m.a.foe && m.a.foe.st !== 'leave') : []; return l.length ? l.reduce((a, b) => a.a.dp < b.a.dp ? a : b) : null; }
  options(W) {
    const P = W.player, o = []; for (const key of this.eco.batches.keys()) { const sp = SPECIES[key], t = TEMPER[key], how = t && fits(key, P.L, P.kind); if (!how) continue; const deep = -P.y; if (deep > min(sp.dz[1] * 1.15 + 12, t.near ?? 1e9) || deep < sp.dz[0] * .6 - 10) continue;
      const g = this.eco.groups.filter(g => g.sp.key === key && g.list?.length && !g.temp && !(g.sleep > 0) && hypot(g.c.x - P.x, g.c.y - P.y, g.c.z - P.z) < 100).sort((a, b) => b.list.length - a.list.length)[0]; if ((how === 'mob' && !(g?.list.length > 2)) || (how === 'ram' && !(g?.list.length > 1))) continue; o.push({ key, t, how, g, w: t.temper * (g ? 1.6 : 1) }); }
    return o;
  }
  /** Starts a raid, by the given species or by one drawn from what lives here. */
  begin(W, key, who) {
    const P = W.player, l = this.options(W).filter(o => !key || o.key === key); if (!l.length) return false; let w = l.reduce((s, o) => s + o.w, 0) * rnd(), o = l[0]; for (const q of l) if ((w -= q.w) <= 0) { o = q; break; }
    const { t, how, g } = o, sp = SPECIES[o.key], list = []; if (who) list.push(who); else if (how === 'mob') for (const a of g.list.slice(0, 4)) list.push({ a, g }); else if (how === 'ram') list.push({ a: g.list[0], g });
    else if (how === 'pack' && g?.list.length > 2) for (const a of [...g.list].sort((a, b) => a.dp - b.dp).slice(0, 3)) list.push({ a, g });
    else { const near = how === 'solo' && rnd() < .6 ? g?.list.filter(a => a.L > P.L * .78 && !a.fly && a.hp >= 1 && a.st !== 'intruder')[0] : null; if (near) list.push({ a: near, g }); else for (let i = 0; i < (how === 'pack' ? 3 : 1); i++) { const m = this.eco.bring(o.key, t.way !== 'bite' ? rr(sp.L, t.max) : how === 'pack' ? min(t.max, max(sp.L, P.L * rr(.5, .62))) : clamp(P.L * rr(.86, 1.18), sp.L * .95, t.max), t.way === 'gulp' ? 22 : clamp(W.vis * .85, 30, 62), i * .5); if (m) list.push(m); } }
    if (!list.length) return false; const deep = P.y - W.ground(P.x, P.z) > 16 && P.y > -30 && t.way === 'bite' && how === 'solo'; this.raid = { sp, t, how, list, told: false, age: 0, out: {}, n: list.length };
    list.forEach(({ a }, i) => { a.foe = { st: 'come', t: 14, k: 1, hits: 0, bluffs: 0, lost: 0, i, hp: a.hp, under: deep && !who && rnd() < .45 }; a.st = 'go'; a.leap = false; a.rollT = 0; a.run = 0; if (who) { a.foe.st = 'break'; a.foe.t = 1.4; } }); return true;
  }
  /** The player bit something that may answer. */
  provoke(r, W) { const { a, g, sp } = r; if (!W.danger || !a || r.kill) return; if (a.foe) return; const how = fits(sp.key, W.player.L, W.player.kind); if (this.raid || !how) return; if (how === 'mob' ? g.list.length > 2 && rnd() < .8 : how !== 'pack' && a.L > W.player.L * .7 && rnd() < .8) this.begin(W, sp.key, how === 'mob' ? null : { a, g }); }
  /** Calls it off without a result: the player died, or danger was switched off. */
  drop() { for (const { a } of this.raid?.list ?? []) if (a.foe) { a.foe.st = 'leave'; a.foe.t = 8; a.foe.mute = 1; } this.raid = null; this.wait = rr(60, 110); }
  #gone(a, why) { const f = a.foe, R = this.raid; if (!f || f.st === 'leave') return; f.st = 'leave'; f.t = rr(9, 13); f.why = why; if (!R) return; R.out[why] = (R.out[why] ?? 0) + 1; if (R.how === 'pack' && (why === 'beaten' || why === 'killed')) for (const m of R.list) if (m.a !== a && m.a.foe && rnd() < .6) this.#gone(m.a, 'scared'); if (R.how === 'mob' && (R.hits >= R.t.hits || why === 'beaten' || why === 'killed')) for (const m of R.list) if (m.a.foe) this.#gone(m.a, why === 'fed' ? 'fed' : 'scared'); }
  update(dt, W) {
    const R = this.raid, P = W.player; if (!R) { if (W.danger && !W.busy && (this.wait -= dt / this.rest) < 0) this.wait = this.begin(W) ? 0 : 9; return; } if (!W.danger) { this.drop(); return; } R.age += dt;
    for (const m of R.list) if (m.a.foe && m.a.foe.st !== 'leave' && !m.g.list.includes(m.a)) { m.a.foe.st = 'leave'; R.out.killed = (R.out.killed ?? 0) + 1; if (R.how !== 'solo') for (const q of R.list) if (q !== m && q.a.foe && rnd() < .7) this.#gone(q.a, 'scared'); }
    if (!R.told && R.list.some(m => m.a.foe && m.a.dp < min(26 + m.a.L * 2, W.vis * .95))) { R.told = true; W.emit('foe', { sp: R.sp, how: R.how, n: R.n, text: (P.kind === 'diver' && DIVER[R.how === 'pack' ? 'pack' : R.t.way]) || SAY[R.how === 'pack' ? 'pack' : R.t.way] }); }
    if (R.list.every(m => !m.a.foe || m.a.foe.st === 'leave')) { const o = R.out, why = o.killed ? 'killed' : o.beaten ? 'beaten' : o.bluffed ? 'bluffed' : o.lost ? 'lost' : o.fed ? 'fed' : 'time', big = max(...R.list.map(m => m.a.L)); this.raid = null; this.wait = rr(55, 110) * (why === 'killed' || why === 'beaten' ? 1.4 : 1); if (R.told) W.emit('foeEnd', { sp: R.sp, why, how: R.how, L: big, n: R.n }); }
  }
  think(a, g, dt, W) {
    const f = a.foe, P = W.player, R = this.raid, t = TEMPER[g.sp.key], way = t.way, sz = a.L / P.L, d = a.dp || .1, pm = P.kind === 'diver' ? 6.5 : P.max, bu = clamp(g.bu, pm * .7, pm * (way === 'stab' ? 1.25 : .95)), E = this.eco; a.leap = false; a.rollT = 0; a.run = 0; a.afloat = false; f.t -= dt; if (way === 'croc' || way === 'mob' || way === 'ram') a.air = max(a.air, 6);
    if (f.st === 'leave') { a.from = P; a.jaw = damp(a.jaw, 0, 2, dt); g.flee(a, dt, .8, a.y > -a.L ? -.4 : 0); if (f.t < 0) { a.foe = null; a.st = 'go'; a.t = rr(30, 60); if (g.temp && d > min(W.vis, 60)) g.dead = true; else if (g.temp) a.foe = { ...f, t: 3 }; } return; }
    /* reasons to stop */
    if (a.hp < f.hp - .001) { f.hp = a.hp; f.st = 'break'; f.t = rr(1.6, 2.6); } if (a.hp < (sz > 1.25 ? .4 : .52)) return this.#gone(a, 'beaten'); if (f.hits >= (R?.how === 'pack' ? 2 : t.hits)) return this.#gone(a, 'fed'); if (f.bluffs > 2) return this.#gone(a, 'bluffed'); const age = f.age = (f.age ?? 0) + dt; if (age > 95) return this.#gone(a, 'time');
    const low = P.y < -min(g.sp.dz[1] * 1.25 + 18, t.near ? t.near + 8 : 1e9) || (way === 'gulp' && f.st !== 'come' && d > 30), hid = P.v < 1.2 && P.y - W.ground(P.x, P.z) < P.L * .4 + .8; f.lost = d > 52 || low || hid ? f.lost + dt * (hid && d < 12 ? .35 : 1) : max(0, f.lost - dt); if (f.lost > (f.st === 'come' && !R?.told ? 14 : 5)) return this.#gone(a, R?.told ? 'lost' : 'time');
    E.menace = max(E.menace, (f.st === 'charge' ? 1 : .62) * smooth(75, 10, d)); const face = -(P.fx * (P.x - a.x) + P.fy * (P.y - a.y) + P.fz * (P.z - a.z)) / d;
    if (f.st === 'come') { const back = f.under ? 1 : 5 + a.L, dn = f.under ? 14 : 2; g.seek(a, P.x - P.fx * back, max(P.y - dn, W.ground(P.x, P.z) + a.L * .3 + .4), P.z - P.fz * back); g.steer(a, ...a.w, clamp(a.dq * .5 + P.v * .6, g.cr * 1.5, bu), g.turn * 2 + .6, dt); a.jaw = damp(a.jaw, .04, 2, dt); if (f.under ? a.dq < 5 : d < 10 + a.L * 2) { f.st = f.under || way === 'stab' || way === 'gulp' ? 'charge' : 'circle'; f.t = f.st === 'charge' ? 6 : rr(3.5, 7) + f.i * 1.8; } else if (f.t < -25) f.t = 0; }
    else if (f.st === 'circle') { const an = W.t * (way === 'mob' ? .75 : .42) * (a.tint > .5 ? 1 : -1) + a.tint * 9 + f.i * 2.1, r = (way === 'mob' ? 6 : 4.5) + a.L * 1.5; g.seek(a, P.x + sin(an) * r, clamp(P.y + sin(an * .7 + f.i) * 2.4 - .8, W.ground(P.x, P.z) + a.L * .25 + .3, -a.L * .2), P.z + cos(an) * r); g.steer(a, ...a.w, clamp(a.dq * .7 + P.v * .7, g.cr * 1.2, bu), g.turn * 2 + .8, dt); a.jaw = damp(a.jaw, way === 'mob' ? 0 : .12 + .1 * sin(W.t * 1.7), 2, dt); if (f.t < 0 && d < 30 && P.live !== false && P.y < 1 && !W.busy) { if (R && R.list.some(m => m.a !== a && m.a.foe?.st === 'charge')) f.t = rr(.6, 1.6); else { f.st = 'charge'; f.t = way === 'squid' ? 9 : 6; W.sound?.(way === 'mob' ? 'whistle' : 'rush', a.x, a.y, a.z, .7, a.L); } } }
    else if (f.st === 'charge') {
      const T1 = min(.5, d / max(4, bu)); g.seek(a, P.x + (P.vx ?? 0) * T1, P.y + P.fy * P.v * T1, P.z + (P.vz ?? 0) * T1); g.steer(a, ...a.w, way === 'squid' ? bu * .7 : bu, clamp(3.4 / Math.pow(a.L, .35), 1.2, 3), dt); a.jaw = way === 'mob' || way === 'ram' || way === 'stab' ? 0 : smooth(9, 2.5, d - a.L * .5);
      if (rnd() < dt * 12) W.fx.burst(K.bubble, a.x, a.y, a.z, 1, { spread: a.L * .08, jit: .1, size: .012, life: 1.5 });
      const k = way === 'squid' ? -.42 : .45, hx = a.x + a.fx * a.L * k, hy = a.y + a.fy * a.L * k, hz = a.z + a.fz * a.L * k, q = clamp((hx - P.x) * P.fx + (hy - P.y) * P.fy + (hz - P.z) * P.fz, -P.L * .42, P.L * .42), gap = hypot(hx - P.x - P.fx * q, hy - P.y - P.fy * q, hz - P.z - P.fz * q);
      if (gap < P.L * .1 + a.L * .05 + .3) { f.hits++; if (R) R.hits = (R.hits ?? 0) + 1; W.emit('hurt', { d: clamp(t.d * clamp(way === 'bite' ? sz : 1, .55, 1.35), .03, .3), by: g.sp.key, x: hx, y: hy, z: hz, push: [a.fx, a.fy, a.fz], way }); if (way !== 'mob' && way !== 'ram') W.fx.burst(K.blood, hx, hy, hz, 18, { spread: .3, jit: .5, size: .26, life: 7 }); W.fx.burst(K.bubble, hx, hy, hz, 26, { spread: .4, jit: .8, size: .02, life: 2 }); f.st = 'break'; f.t = rr(3, 5.5); if (R?.how === 'mob' && R.hits >= t.hits) this.#gone(a, 'fed'); return; }
      if (way === 'bite' && !f.under && face > .84 && d < 7 + a.L && (P.kind === 'diver' ? rnd() < dt * 3.4 : sz < 1.3 && rnd() < dt * 3.2 * (1.45 - sz))) { f.bluffs++; f.st = 'break'; f.t = rr(2.5, 4); W.emit('foeBluff', { sp: g.sp, n: f.bluffs }); return; } if (f.t < 0) { f.st = 'break'; f.t = rr(2, 3.4); } }
    else { a.jaw = damp(a.jaw, 0, 3, dt); const y = clamp(a.y + a.fy * 4, max(W.ground(a.x, a.z) + a.L * .3 + .5, P.y - 9), min(-a.L * .25, P.y + 6)); g.steer(a, a.fx + (a.x - P.x) / d * .5, (y - a.y) * .12, a.fz + (a.z - P.z) / d * .5, bu * .72, g.turn * 1.5, dt); if (f.t < 0) { f.under = false; if (way === 'stab') return this.#gone(a, f.hits ? 'fed' : 'lost'); f.st = 'circle'; f.t = rr(2.5, 6) + (R?.how === 'pack' ? f.i : 0); } }
  }
}
