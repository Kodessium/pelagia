// The leaps that filmed themselves, on the Profile: a wall of pictures, and a player with buttons to save, share or remove a clip.
import { SPECIES } from '../data/species.js';
import { h, esc, meters, ago } from './art.js';
import { leapsOf, dropLeap } from '../game/reel.js';
let urls = [], list = [], box = null;
const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const file = (l, clip) => { const b = clip ? l.clip : l.img, x = clip ? (/mp4/.test(b.type) ? 'mp4' : 'webm') : 'jpg'; return new File([b], `pelagia-${SPECIES[l.k].n.toLowerCase().replace(/[^a-z]+/g, '-')}-${l.h.toFixed(1)}m.${x}`, { type: b.type }); };
const save = f => { const a = h('<a></a>'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); };
const can = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
export const leapsHTML = () => `<section class="album reels"><h2>Best leaps <small class="num"></small></h2><div class="wall"></div></section>`;
/** Fills the wall for the character that is being played. */
export async function hang(menu) {
  const el = menu.$('.page.profile .reels'), p = menu.g.save.p; if (!el) return; const l = await leapsOf(p.cid); if (!el.isConnected || menu.g.save.p !== p) return; for (const u of urls) URL.revokeObjectURL(u); urls = []; list = l;
  el.querySelector('small').textContent = l.length ? `${l.length} of 12` : ''; el.querySelector('.wall').innerHTML = l.length ? `<div class="prints">${l.map((q, i) => `<button type="button" data-a="reel" data-i="${i}"><span class="pic ${q.clip ? 'clip' : ''}"><img src="${url(q.img)}" alt=""></span><b>${meters(q.h)}</b><span>${SPECIES[q.k].n}</span><small>${esc(q.r)}, ${ago(q.t)}</small></button>`).join('')}</div>` : `<p class="none">${menu.g.set.film === false ? 'Filming is off. Turn on "Film my best leaps" in Settings.' : 'Race for the surface and jump. The highest leaps are filmed for you and hang here.'}</p>`;
}
/** Opens one leap. */
export function show(menu, i) {
  const l = list[i]; if (!l) return; const clip = l.clip && file(l, true), pic = file(l, false), first = clip || pic; box?.remove(); box = h(`<dialog class="reel" aria-label="Leap"><div class="screen">${clip ? '<video controls autoplay loop playsinline></video>' : '<img alt="">'}</div><div class="bar"><div><b>${meters(l.h)}</b><span>${SPECIES[l.k].n} of ${meters(l.L)}</span><small>${esc(l.r)}, ${ago(l.t)}</small></div><div class="deeds">${can(first) ? '<button type="button" class="small" data-r="share">Share</button>' : ''}${clip ? '<button type="button" class="small" data-r="clip">Save the clip</button>' : ''}<button type="button" class="small" data-r="pic">Save the picture</button><button type="button" class="small quiet" data-r="drop">Delete</button><button type="button" class="small quiet" data-r="close">Close</button></div></div></dialog>`);
  menu.el.append(box); const u = URL.createObjectURL(clip || pic), v = box.querySelector('video, img'); if (clip) v.poster = url(pic); v.src = u; const shut = () => { v.removeAttribute('src'); v.load?.(); URL.revokeObjectURL(u); box?.remove(); box = null; };
  box.addEventListener('close', shut); box.addEventListener('keydown', e => e.stopPropagation()); box.addEventListener('click', async e => {
    e.stopPropagation(); if (e.target === box) { box.close(); return; } const b = e.target.closest('button'), a = b?.dataset.r; if (!a) return; menu.g.audio?.chime('tap'); if (a === 'close') box.close(); if (a === 'clip') save(clip); if (a === 'pic') save(pic);
    if (a === 'share') { try { await navigator.share({ files: [first], title: 'Pelagia', text: `${meters(l.h)} above the water as a ${SPECIES[l.k].n.toLowerCase()}, in Pelagia` }); } catch { /* the player closed the sheet */ } }
    if (a === 'drop') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete for good?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); return; } await dropLeap(l.id); box?.close(); hang(menu); }
  }); box.showModal();
}
