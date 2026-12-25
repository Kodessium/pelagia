// The meeting with a sea legend, as a mission. It comes at most once per dive, and only until this character has met it.
import { rumourOf, awake, task } from '../data/legends.js';
const { hypot, min, max } = Math;
const dist = (a, p) => hypot(a.x - p.x, a.y - p.y, a.z - p.z);
export const LEGEND_MISSION = {
  legend: {
    w: 9, can(m, g) { const l = rumourOf(g.region.id, g.shark.kind, m.save.legends); return !!l && !m.told && g.surv.time > 40 && awake(l, g.weather.hour) && (!l.deep || g.shark.depth > l.deep); },
    make(m, g) {
      m.told = true; const l = rumourOf(g.region.id, g.shark.kind, m.save.legends), e = g.fauna.bring(l.key, l.L, l.wild ? min(60, max(32, g.W.vis * .85)) : min(70, g.W.vis * 1.6 + 12), 0), k = task(l, g.shark.kind);
      if (e) { e.a.legend = l.n; e.a.tough = l.wild ? 1.8 : 3; e.g.legend = 1; } return { ...k, d: `${l.rumour} ${k.d}`, n: e ? 0 : -1, r: 4, l, a: e?.a, g0: e?.g, T0: 0, mark: () => null };
    },
    start(q) { q.mark = () => q.a; },
    tick(q, dt, m, g) {
      const a = q.a, kind = g.shark.kind, d = a.dp = dist(a, g.shark.pos), wild = q.l.wild; if (a.hp <= 0) { q.n = wild && kind !== 'diver' && kind !== 'octo' ? q.need : -1; return; } if (d > 260 || !g.fauna.groups.includes(q.g0)) { q.n = -1; m.say('It is gone', `${q.l.n} went back into the blue. Another day.`); return; } if (!q.seen && d < g.W.vis) { q.seen = 1; m.say(q.l.n, 'There it is.'); }
      if (kind === 'diver') return; if (kind === 'octo' && wild) { const hid = (g.W.player.hidden ?? 0) > .55; if (d < 14 && hid) q.n = min(q.need, q.n + dt); q.note = d > 14 ? 'Come closer.' : hid ? null : 'It can see you. Hold still and match the ground.'; return; }
      if (!wild) { const near = d < 7 + a.L * .7; if (near) q.n = min(q.need, q.n + dt); q.note = near || !q.seen ? null : 'Come closer.'; return; }
      if (kind !== 'shark') { if (a.hp < .4) q.n = 1; q.note = a.hp < 1 ? 'It is weakening.' : null; return; }
      if (q.on === 1 && !g.fauna.foes.raid) q.on = 0; if (!q.on && (q.rest = (q.rest ?? 0) - dt) < 0 && d < 90 && (g.W.danger || !g.set.danger)) { q.rest = 9; q.on = g.fauna.foes.begin(g.W, q.l.key, { a, g: q.g0 }) ? 1 : 2; if (a.foe) { a.foe.st = 'come'; a.foe.t = 16; } } if (q.on) { if (d < 70) q.T0 += dt; if (q.on === 2 && a.hp < .4 || q.T0 > 90) q.n = 1; q.note = q.T0 < 88 ? `${Math.ceil(90 - q.T0)} s left` : null; }
    },
    ev(q, t, d) { const kind = q.g.shark.kind; if (t === 'foeEnd' && q.on === 1 && kind === 'shark') { if (/killed|beaten|bluffed/.test(d.why)) q.n = 1; else q.on = 0; } if (t === 'photo' && kind === 'diver' && d.b?.a === q.a) { if (d.stars >= 3) q.n = 1; else q.note = 'Not good enough yet. Wait until it turns its side to you.'; } },
    bite(q, r) { if (!q.l.wild && r.a === q.a) { q.n = -1; q.g.missions.say('That was a mistake', `${q.l.n} will not come back today.`); } },
    end(q, m, g) { if (q.a) { q.a.legend = null; q.g0.legend = 0; } if (q.n >= q.need) { m.save.legends[q.l.id] = Date.now(); g.emit('legend', q.l); } },
  },
};
