// Analytic sky with sun, moon, stars and lit cloud layers. Also rendered to a small map that the water reflects and refracts.
import * as THREE from 'three/webgpu';
import { Fn, If, uniform, texture, uv, float, vec2, vec3, vec4, dot, max, mix, normalize, pow, smoothstep, exp, clamp, length, sin, cos, acos, atan, fract, floor, select, cameraPosition, positionLocal, positionWorld, positionGeometry, cameraProjectionMatrix, modelViewMatrix, abs, step } from 'three/tsl';
import { U, tex, inscatter, pixelUnder } from './optics.js';
import { clamp as cl, smooth, lerp } from '../core/noise.js';
const V = (x, y, z) => uniform(new THREE.Vector3(x, y, z));
export const S = { zen: V(.1, .27, .62), hor: V(.55, .72, .9), glow: V(1, .5, .2), body: V(1, 1, 1), moonDir: V(0, 1, 0), night: uniform(0), cover: uniform(.35), dark: uniform(0), off: uniform(new THREE.Vector2()), flash: uniform(0), aurora: uniform(0), starRot: uniform(0) };
const cloudD = (p, lod) => texture(tex.noise, p).level(lod).r.mul(.62).add(texture(tex.noise, p.mul(3.1).add(.37)).level(lod).r.mul(.27)).add(texture(tex.noise, p.mul(11.3)).level(lod).g.mul(.11));
export const skyColor = Fn(([d0, detail]) => {
  const d = normalize(vec3(d0.x, max(d0.y, .0), d0.z)).toVar(), h = d.y, mu = dot(d, U.sunDir).toVar();
  const c = mix(S.hor, S.zen, pow(clamp(h.mul(1.15), 0, 1), .48)).toVar(), low = pow(float(1).sub(h), 5);
  c.addAssign(S.glow.mul(pow(clamp(mu.mul(.5).add(.5), 0, 1), 5)).mul(low.mul(.85).add(.08)));
  c.addAssign(U.sun.mul(pow(max(mu, 0), 220).mul(.35).add(pow(max(mu, 0), 18).mul(.035))).mul(float(1).sub(S.dark.mul(.9))));
  If(S.night.greaterThan(.01), () => {
    const cr = cos(S.starRot), sr = sin(S.starRot), q = vec3(d.x, d.y.mul(cr).sub(d.z.mul(sr)), d.y.mul(sr).add(d.z.mul(cr))), g = q.mul(92), id = floor(g), f = fract(g).sub(.5);
    const n = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)), m = fract(n.mul(917.3)); const star = step(.985, n).mul(smoothstep(.16, .0, length(f))).mul(m.mul(m).mul(1.6).add(.12)).mul(smoothstep(0, .25, h));
    const mw = exp(pow(dot(q, normalize(vec3(.4, .5, .77))).mul(3.4), 2).negate()).mul(texture(tex.noise, vec2(q.x, q.z).mul(.8)).level(1).r).mul(.02);
    const md = dot(d, S.moonDir); c.addAssign(vec3(.9, .95, 1).mul(star.mul(.5).add(mw)).add(vec3(.9, .93, 1).mul(smoothstep(.99985, .9999, md).mul(3).add(pow(max(md, 0), 300).mul(.12)))).mul(S.night));
    const au = texture(tex.noise, vec2(d.x.div(h.add(.25)).mul(.35).add(U.time.mul(.004)), .5)).level(0).r, band = smoothstep(.45, .8, au).mul(smoothstep(.08, .3, h)).mul(smoothstep(.95, .4, h)).mul(step(d.z, .3)); c.addAssign(mix(vec3(.1, .9, .4), vec3(.5, .2, .8), smoothstep(.3, .8, h)).mul(band).mul(S.aurora).mul(S.night).mul(.10));
  });
  If(detail.greaterThan(-.5), () => { // cloud deck lit by marching once toward the sun
    const p = d.xz.div(h.add(.11)).mul(.085).add(S.off), lo = detail.mul(.5), n = cloudD(p, lo), t = mix(float(.78), float(.30), S.cover), a = smoothstep(t, t.add(.24), n).mul(smoothstep(.0, .13, h)).toVar();
    const n2 = cloudD(p.add(U.sunDir.xz.mul(.022)), lo.add(1)), sh = exp(max(n2.sub(t), 0).mul(-5.5)), rim = pow(max(mu, 0), 10).mul(1.5).add(1);
    const cc = mix(S.zen.mul(.55).add(S.hor.mul(.35)), S.body.mul(rim), sh.mul(float(1).sub(S.dark.mul(.72)))).add(vec3(.8, .85, 1).mul(S.flash).mul(n.mul(2)));
    c.assign(mix(c, cc, a.mul(.95)));
  });
  return c;
});
export const skyLookup = Fn(([d, lod]) => { const u = atan(d.z, d.x).div(6.28318).add(.5), v = acos(clamp(d.y, -1, 1)).div(3.14159); return texture(tex.sky, vec2(u, v)).level(lod).rgb; });

export class Sky {
  constructor(renderer) {
    this.renderer = renderer; const rt = this.rt = new THREE.RenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false }); Object.assign(rt.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); tex.sky = rt.texture;
    const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = Fn(() => { const a = uv().x.sub(.5).mul(6.28318), t = uv().y.mul(3.14159), s = sin(t); return vec4(skyColor(vec3(cos(a).mul(s), cos(t), sin(a).mul(s)), float(1)), 1); })(); this.quad = new THREE.QuadMesh(m); this.n = 0;
    const dm = new THREE.MeshBasicNodeMaterial(); dm.side = THREE.BackSide; dm.depthWrite = false; dm.fog = false; dm.name = 'sky';
    dm.vertexNode = Fn(() => { const p = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionGeometry, 1)); return p; })();
    dm.colorNode = Fn(() => { // below the horizon the "sky" is simply endless water
      const d = normalize(positionWorld.sub(cameraPosition)).toVar(), under = pixelUnder(d), c = vec3(0).toVar();
      If(under.greaterThan(.5), () => { c.assign(inscatter(d, max(cameraPosition.y.negate(), 0), float(900))); }).ElseIf(d.y.lessThan(0), () => { c.assign(mix(inscatter(d, float(0), float(900)), U.haze, smoothstep(-.02, 0, d.y))); }).Else(() => { c.assign(mix(U.haze, skyColor(d, float(0)), smoothstep(0, .06, d.y))); const sd = dot(d, U.sunDir); c.addAssign(U.sun.mul(smoothstep(.99989, .99995, sd).mul(30)).mul(float(1).sub(S.dark))); });
      return vec4(c, 1);
    })();
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), dm); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.sun = new THREE.Vector3(0, 1, 0);
  }
  // hour: local solar time 0..24, dayOfYear, latitude in degrees, weather {cover, storm}
  update(dt, hour, doy, lat, wx, wind) {
    const D = Math.PI / 180, dec = -23.44 * D * Math.cos(2 * Math.PI * (doy + 10) / 365), H = (hour - 12) * 15 * D, la = lat * D, sy = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H), sx = -Math.cos(dec) * Math.sin(H), sz = -(Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(H));
    this.sun.set(sx, sy, sz).normalize(); this.elev = Math.asin(cl(sy, -1, 1)) / D; const e = this.elev, day = smooth(-7, 14, e), tw = smooth(-14, -1, e) * (1 - smooth(4, 20, e)), night = 1 - smooth(-14, -3, e), g = wx.storm, cov = wx.cover;
    const moonOn = e < -3, md = S.moonDir.value.set(-sx * .8 + .2, Math.max(.35, -sy * .8 + .2), -sz * .7 + .25).normalize(), L = moonOn ? md : this.sun;
    U.sunDir.value.copy(L).setY(Math.max(L.y, .015)).normalize(); const s = U.sunDir.value; U.sunDirW.value.set(s.x / 1.333, Math.sqrt(1 - (1 - s.y * s.y) / 1.777), s.z / 1.333);
    const k = moonOn ? .028 * smooth(-3, -10, e) : smooth(-1.5, 24, e) * 3.3, red = 1 - smooth(0, 22, e), clear = (1 - .62 * cov) * (1 - .55 * g);
    if (moonOn) U.sun.value.set(.62, .78, 1).multiplyScalar(k * clear); else U.sun.value.set(1, lerp(.95, .52, red), lerp(.86, .22, red)).multiplyScalar(k * clear);
    const mixv = (n, a, b, c) => n.value.set(...[0, 1, 2].map(i => lerp(a[i], b[i], day) + c[i] * tw));
    mixv(S.zen, [.0009, .0016, .0042], [.055, .225, .70], [.02, .035, .09]); mixv(S.hor, [.0022, .0036, .0075], [.44, .68, .98], [.22, .13, .10]); S.glow.value.set(1.5, .52, .14).multiplyScalar(tw * (1 - .8 * g)); S.body.value.set(1, .98, .95).multiplyScalar(.9 * day + .012 * night).add(new THREE.Vector3(.75, .33, .17).multiplyScalar(tw));
    const gr = lerp(1, .42, g * .8 + cov * .1), G = (n, t) => { const v = n.value, m = (v.x + v.y + v.z) / 3; v.set(lerp(v.x, m, t), lerp(v.y, m, t), lerp(v.z, m, t)).multiplyScalar(gr); }; G(S.zen, .75 * g + .3 * cov); G(S.hor, .7 * g + .25 * cov);
    U.sky.value.copy(S.zen.value).multiplyScalar(.75).addScaledVector(S.hor.value, .45).addScaledVector(S.body.value, .22 * cov); U.haze.value.copy(S.hor.value).multiplyScalar(.98).addScaledVector(S.glow.value, .12); U.hazeK.value = lerp(1 / 26000, 1 / 1500, g);
    U.down.value.copy(U.sun.value).multiplyScalar(Math.max(s.y, 0) * .93).add(U.sky.value); U.caustic.value = smooth(.0, .35, s.y) * (1 - .82 * cov * cov) * (1 - g * .9);
    S.night.value = night * (1 - cov * .8); S.cover.value = cl(.18 + cov * .8 + g * .3, 0, 1.1); S.dark.value = g; S.off.value.x += dt * wind[0] * .00009; S.off.value.y += dt * wind[1] * .00009; S.starRot.value = H; S.aurora.value = Math.abs(lat) > 58 ? 1 : 0; U.storm.value = g;
    if (this.n++ % 6 === 0 || this.force) { const R = this.renderer, o = R.getRenderTarget(); R.setRenderTarget(this.rt); this.quad.render(R); R.setRenderTarget(o); this.force = false; }
  }
}
