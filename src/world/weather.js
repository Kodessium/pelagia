// Weather fronts, wind sea, lightning and the day clock. Values ease toward the active front.
import { U } from './optics.js';
import { S } from './sky.js';
import { clamp, damp, lerp } from '../core/noise.js';
const FRONT = { clear: { cover: .12, storm: 0, wind: 4, hs: .5, rain: 0 }, fair: { cover: .38, storm: 0, wind: 7, hs: 1, rain: 0 }, cloudy: { cover: .78, storm: .08, wind: 9, hs: 1.5, rain: 0 }, rain: { cover: .95, storm: .35, wind: 12, hs: 2.2, rain: .5 }, storm: { cover: 1, storm: 1, wind: 21, hs: 5.2, rain: 1 } };
const NAMES = { clear: 'Clear', fair: 'Fair', cloudy: 'Overcast', rain: 'Rain squall', storm: 'Storm' };
export class Weather {
  constructor() { this.v = { ...FRONT.fair }; this.front = 'fair'; this.t = 120; this.hour = 10; this.rate = 1 / 75; this.windA = .6; this.flash = 0; this.nextBolt = 5; }
  start(region, hour) { this.rough = Math.abs(region.lat) > 40 ? 1.35 : Math.abs(region.lat) < 12 ? .75 : 1; this.shelter = { reef: .55, wall: .6, meadow: .4, bank: .5, kelp: .85 }[region.site.kind] ?? 1; this.set(Math.random() < .6 ? 'fair' : 'clear'); this.v = { ...FRONT[this.front] }; this.hour = hour; this.lock = 0; }
  set(f, hold = 0) { this.front = f; this.t = hold || 90 + Math.random() * 150; this.lock = hold; }
  get name() { return NAMES[this.front]; }
  update(dt, W) {
    this.hour = (this.hour + dt * this.rate) % 24; if ((this.t -= dt) < 0) { const next = { clear: ['fair', 'fair', 'cloudy'], fair: ['clear', 'cloudy', 'clear'], cloudy: ['fair', 'rain', 'fair'], rain: ['cloudy', 'storm', 'cloudy'], storm: ['rain'] }[this.front]; this.set(next[Math.random() * next.length | 0]); if (this.front === 'storm') W.emit('storm', true); }
    const F = FRONT[this.front], v = this.v; for (const k in v) v[k] = damp(v[k], F[k], this.front === 'storm' ? .11 : .05, dt); this.windA += dt * .002; const w = v.wind; W.wx = Math.cos(this.windA) * w; W.wz = Math.sin(this.windA) * w; U.wind.value.set(Math.cos(this.windA) * w * .12, Math.sin(this.windA) * w * .12); this.hs = v.hs * this.rough * this.shelter; W.stormK = v.storm;
    this.flash = Math.max(0, this.flash - dt * 5); if (v.storm > .65 && (this.nextBolt -= dt) < 0) { this.nextBolt = 3 + Math.random() * 11; this.flash = 1 + Math.random(); this.re = .12; const d = 300 + Math.random() * 2600; W.sound?.('thunder', 0, 0, 0, clamp(1 - d / 3600, .2, 1), d / 340); } if (this.re > 0 && (this.re -= dt) <= 0 && Math.random() < .7) this.flash = 1.4; S.flash.value = this.flash;
  }
}
