import './ui/style.css';
import { Game, REGIONS } from './game/game.js';
import { Menu } from './ui/menu.js';
import { Hud } from './ui/hud.js';
import { Audio } from './audio/audio.js';
import { Board } from './net/board.js';
import { gill } from './ui/art.js';
import { kindOf } from './data/characters.js';
const q = new URLSearchParams(location.search), root = document.getElementById('ui'), G = new Game();
const fit = () => { const z = globalThis.uiZ = Math.round(Math.min(2.4, Math.max(1, Math.min(innerWidth / 1600, innerHeight / 940))) * 20) / 20; root.style.setProperty('--z', z); }; fit(); addEventListener('resize', fit);
const veil = document.createElement('div'); veil.className = 'veil'; veil.innerHTML = '<div><h1>Pelagia</h1><p>Loading the ocean floor, the currents and the water itself.</p>' + gill(0, 'xp big') + '</div>'; root.append(veil);
let set = {}; try { set = JSON.parse(localStorage.getItem('pelagia.set') ?? '{}'); } catch { /* storage blocked */ }
try {
  await G.boot(document.getElementById('view'), { webgl: q.has('webgl'), tier: q.get('tier') || set.tier || undefined, progress: v => { veil.querySelector('u').style.width = v * 100 + '%'; } });
  G.audio = new Audio(); G.audio.vol = set.volume ?? .8; G.audio.levels({ amb: set.ambience ?? 1, fx: set.effects ?? 1 }); for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, () => G.audio.unlock(), { once: true }); G.board = new Board(G); G.menu = new Menu(root, G); G.ui = new Hud(root, G); root.append(veil);
  if (q.has('debug')) (await import('./debug.js')).install(G);
  G.st.renderer.setAnimationLoop(() => G.frame());
  const r = REGIONS.find(r => r.id === q.get('r')); if (r) { const s = q.get('s') ?? r.shark; if (G.save.fresh) { G.save.create(0, kindOf(s) ?? 'shark'); G.menu.open('dive'); } G.menu.el.hidden = true; await G.dive({ region: r, shark: q.get('s') ?? r.shark, depth: +(q.get('d') ?? .45), hour: +(q.get('h') ?? 10) }); G.input.enabled = true; } else G.menu.show();
  veil.classList.add('out'); setTimeout(() => veil.remove(), 900); window.LOG?.push('ready ' + Math.round(performance.now()));
} catch (e) { console.error(e); window.LOG?.push('REJ ' + e.stack); veil.querySelector('p').textContent = `The game could not start: ${e.message}. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.`; }
