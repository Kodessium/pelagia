// Growing up, on the profile page: how long the animal is now, what its levels can buy, and the scars it carries.
import { meters, ago, gill } from './art.js';
import { UPS, RANKS, MARKS, BIRTH, ADULT, points, cost } from '../data/growth.js';
import { CAST } from '../data/characters.js';
import { SPECIES, low } from '../data/species.js';
import { levelOf, REGION } from '../game/save.js';
const pips = r => `<span class="pips" role="img" aria-label="Rank ${r} of ${RANKS}">${Array.from({ length: RANKS }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')}</span>`;
const who = s => s.by === 'harpoon' ? 'from a harpoon' : s.by === 'prop' ? 'from a propeller' : SPECIES[s.by] ? `from ${/^[aeiou]/i.test(SPECIES[s.by].n) ? 'an' : 'a'} ${low(SPECIES[s.by].n)}` : '';
/** The whole section. key: the species the character lives as. */
export function growthHTML(g, key) {
  const S = g.save, p = S.p, l = levelOf(p.xp, p.kind), free = points(p, l.n), sp = SPECIES[key], now = g.missions.size(key) * sp.L, full = (p.size[key] ?? 1) * sp.L, young = p.pup && now < full - .005, man = p.kind === 'diver';
  const left = man ? '' : `<div class="tall"><h2>Growing up</h2><p class="len"><b class="num">${meters(now)}</b><span>${young ? `${CAST[p.kind].stages[0] === l.stage ? 'Still small. ' : ''}Full grown at ${meters(full)}, on level ${ADULT}.` : 'Full grown.'}</span></p>${young ? gill((now / full - BIRTH[p.kind]) / (1 - BIRTH[p.kind]), 'xp big') : ''}
    <h3>${p.kind === 'octo' ? 'Skin' : 'Scars'}</h3>${p.kind === 'octo' ? '<p class="fine">An octopus heals without a mark, and a lost arm grows back.</p>' : p.scars.length ? `<ul class="scars">${p.scars.map(s => `<li><b>${MARKS[s.k]}</b><span>${who(s)}</span><small>${REGION[s.region]?.name ?? 'Open sea'}, ${ago(s.at)}</small></li>`).join('')}</ul>` : '<p class="fine">No marks on your skin. Hard hits leave one, and the deepest never fade.</p>'}</div>`;
  return `<section class="growth ${man ? 'single' : ''}">${left}<div class="ups"><h2>Upgrades <small class="num ${free ? 'on' : ''}">${free ? `${free} ${free === 1 ? 'point' : 'points'} to spend` : 'one point with every level'}</small></h2><ul>${UPS[p.kind].map(u => { const r = p.up[u.id] ?? 0, c = cost(r + 1), max = r >= RANKS; return `<li><div><b>${u.n}</b>${pips(r)}<small>${u.d}</small></div>${max ? '<em>Complete</em>' : `<button type="button" class="${free >= c ? 'go' : 'small'}" data-a="up" data-k="${u.id}" ${free >= c ? '' : 'disabled'} aria-label="Improve ${u.n} for ${c} ${c === 1 ? 'point' : 'points'}">${c} ${c === 1 ? 'point' : 'points'}</button>`}</li>`; }).join('')}</ul></div></section>`;
}
/** Buys a rank and redraws the section in place. */
export function buy(menu, id) { const g = menu.g; if (!g.save.upgrade(id)) return; g.tune?.(); g.audio?.chime('level'); const el = menu.$('.page.profile .growth'), t = document.createElement('template'); t.innerHTML = growthHTML(g, g.save.p.shark ?? menu.shk.value); el.replaceWith(t.content); (menu.$(`.growth [data-k="${id}"]:not(:disabled)`) ?? menu.$('.growth button:not(:disabled)'))?.focus({ preventScroll: true }); menu.chip(); }
