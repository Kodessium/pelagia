// Wave field: three periodic spectral cascades rendered to textures every frame (works on WebGPU and WebGL 2),
// the same waves on the CPU for buoyancy, real refraction caustics, and the two-sided water surface.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, uniform, uniformArray, texture, uv, float, int, vec2, vec3, vec4, sin, cos, exp, dot, max, min, mix, normalize, pow, smoothstep, select, reflect, abs, clamp, length, sqrt, positionGeometry, positionLocal, positionWorld, cameraPosition, cameraFar, cameraNear, frontFacing, varying, varyingProperty, screenUV, viewportSharedTexture, viewportDepthTexture, perspectiveDepthToViewZ, dFdx, dFdy, fract, floor, attribute, step } from 'three/tsl';
import { U, tex, inscatter, waterFog, hullShade, hullMirror } from './optics.js';
import { rng } from '../core/noise.js';
import { skyLookup } from './sky.js';

const G = 9.81, SPEC = [{ L: 397, n: 20, lo: 1, hi: 9, p: 2.2 }, { L: 53, n: 22, lo: 1, hi: 7.5, p: 2.4 }, { L: 9.7, n: 30, lo: 1, hi: 13.5, p: 1.7 }];
export class Ocean {
  constructor(renderer, { size = 256, rings = 230, segs = 320, causticSize = 512 } = {}) {
    this.renderer = renderer; this.gain = [0, 0, 0]; this.uGain = uniform(new THREE.Vector3()); this.uRain = uniform(0); this.shift = [0, 0]; this.uShift = SPEC.map(() => uniform(new THREE.Vector2()));
    this.t = 0; this.windDir = .6; this.casc = SPEC.map((s, k) => this.#cascade(s, k, size)); this.#caustics(causticSize); this.#surface(rings, segs);
  }
  #cascade(s, k, size) {
    const r = rng(77 + k * 13), W = [], P = []; let v = 0, sl = 0;
    for (let i = 0; i < s.n;) {
      const m = s.lo * Math.pow(s.hi / s.lo, (i + r()) / s.n), a = this.windDir + (r() + r() + r() - 1.5) * (k === 2 ? 2.6 : 1.35), x = Math.round(m * Math.cos(a)), z = Math.round(m * Math.sin(a)); if (!x && !z) { if (r() < .9) continue; }
      const kx = x * 2 * Math.PI / s.L, kz = z * 2 * Math.PI / s.L, K = Math.hypot(kx, kz) || 1, A = Math.pow(K, -s.p / 2 - .5) * (.6 + .8 * r()); W.push(new THREE.Vector4(kx, kz, A, Math.sqrt(G * K))); P.push(new THREE.Vector4(r() * 6.283, K, 0, 0)); v += A * A / 2; sl += A * A * K * K / 2; i++;
    }
    const nrm = k === 2 ? 1 / Math.sqrt(sl) : 1 / Math.sqrt(v); W.forEach(w => w.z *= nrm); // cascades 0,1: unit height variance; 2: unit slope variance
    const wv = uniformArray(W, 'vec4'), ph = uniformArray(P, 'vec4'), gain = [this.uGain.x, this.uGain.y, this.uGain.z][k], chop = [1.15, 1.05, .7][k], L = s.L;
    const make = grad => Fn(() => {
      const p = uv().mul(L).toVar(), a = vec4(0).toVar(), j = vec3(0).toVar();
      Loop(s.n, ({ i }) => {
        const w = wv.element(i), q = ph.element(i), th = dot(w.xy, p).sub(w.w.mul(U.time)).add(q.x), S = sin(th), C = cos(th), A = w.z.mul(gain), d = w.xy.div(q.y);
        if (!grad) { a.addAssign(vec4(d.x.mul(S).mul(A).mul(-chop), C.mul(A), d.y.mul(S).mul(A).mul(-chop), 0)); j.addAssign(vec3(d.x.mul(w.x), d.y.mul(w.y), d.x.mul(w.y)).mul(C).mul(A).mul(-chop)); }
        else a.addAssign(vec4(w.x.mul(S).mul(A).negate(), w.y.mul(S).mul(A).negate(), d.x.mul(w.x).mul(C).mul(A).mul(-chop), d.y.mul(w.y).mul(C).mul(A).mul(-chop)));
      });
      if (!grad) a.w.assign(j.x.add(1).mul(j.y.add(1)).sub(j.z.mul(j.z)));
      return a;
    })();
    const rt = [0, 1].map(() => { const t = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8 }); return t; });
    const quads = rt.map((t, i) => { const m = new THREE.NodeMaterial(); m.fragmentNode = make(i === 1); m.depthTest = m.depthWrite = false; m.name = `wave${k}${i}`; return new THREE.QuadMesh(m); });
    return { L, W, P, rt, quads, chop, disp: rt[0].texture, grad: rt[1].texture };
  }
  // Refract a ripple grid through the surface and splat it additively: focused light really piles up where rays cross.
  #caustics(size) {
    const c = this.casc[2], N = 220, g = new THREE.PlaneGeometry(1.24, 1.24, N, N); const rt = this.causticRT = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false });
    Object.assign(rt.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 });
    const m = new THREE.NodeMaterial(); m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide; this.uFocus = uniform(3.2);
    const o = varyingProperty('vec2', 'vOld'), n = varyingProperty('vec2', 'vNew');
    m.vertexNode = Fn(() => { const p = positionGeometry.xy.add(.5), s = texture(c.grad, p).level(1.2).xy; o.assign(p.mul(c.L)); const q = p.mul(c.L).sub(s.mul(this.uFocus)).toVar(); n.assign(q); const u = q.div(c.L); return vec4(u.x.mul(2).sub(1), float(1).sub(u.y.mul(2)), 0, 1); })();
    m.fragmentNode = Fn(() => { const a = dFdx(o), b = dFdy(o), e = abs(a.x.mul(b.y).sub(a.y.mul(b.x))), px = float(c.L / size), I = min(e.div(px.mul(px)), 9); return vec4(vec3(I), 1); })();
    this.causticScene = new THREE.Scene(); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.causticScene.add(mesh); this.causticCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); tex.caustic = rt.texture; U.causticTile.value = c.L;
  }
  #surface(rings, segs) {
    const pos = [], idx = []; pos.push(0, 0, 0); let r = 0;
    for (let i = 1; i <= rings; i++) { r = i < 60 ? i * .22 : r * (1 + Math.min(.075, .017 + (i - 60) * .0007)) + .1; const R = i === rings ? 60000 : r; for (let j = 0; j < segs; j++) { const a = (j + (i & 1) * .5) / segs * Math.PI * 2; pos.push(R * Math.cos(a), 0, R * Math.sin(a)); } }
    for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + (j + 1) % segs, c = a + segs, d = b + segs; if (i & 1) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const [A, B, C] = this.casc, m = new THREE.MeshBasicNodeMaterial(); m.side = THREE.DoubleSide; m.transparent = true; m.depthWrite = true; m.name = 'waterSurface';
    const flat = varyingProperty('vec2', 'vFlat'), jac = varyingProperty('float', 'vJac'), hgt = varyingProperty('float', 'vH'), [sA, sB, sC] = this.uShift;
    m.positionNode = Fn(() => {
      const p = positionGeometry.xz.add(cameraPosition.xz).toVar(), d = length(positionGeometry.xz), fA = smoothstep(9000, 2500, d), fB = smoothstep(900, 260, d), fC = smoothstep(60, 18, d); flat.assign(p);
      const a = texture(A.disp, p.add(sA).div(A.L)).level(clamp(d.mul(.0016), 0, 5)), b = texture(B.disp, p.add(sB).div(B.L)).level(clamp(d.mul(.012), 0, 6)), c = texture(C.disp, p.add(sC).div(C.L)).level(clamp(d.mul(.05), 0, 6));
      const q = a.xyz.mul(fA).add(b.xyz.mul(fB)).add(c.xyz.mul(fC)); jac.assign(min(a.w, 1).mul(min(b.w, 1))); hgt.assign(q.y);
      return vec3(p.x, float(0), p.y).add(q).sub(vec3(0, d.mul(d).div(2 * 6371000), 0));
    })();
    const N3 = tex.noise, sceneTex = viewportSharedTexture(), sceneDepth = viewportDepthTexture(); if (this.renderer.reversedDepthBuffer) sceneDepth.value.type = THREE.FloatType;
    const ripple = Fn(([p]) => { // expanding raindrop rings
      const s = vec2(0).toVar(); for (let k = 0; k < 2; k++) { const q = p.mul(2.3 + k * 1.7).add(k * 13.7), c = floor(q), h = texture(N3, c.add(.5).div(256)).level(0), t = fract(U.time.mul(1.3).add(h.w.mul(7))), o = fract(q).sub(vec2(h.r, h.g).mul(.5).add(.25)), r = length(o), w = sin(r.mul(46).sub(t.mul(22))).mul(smoothstep(t.mul(.5), t.mul(.5).sub(.12), r)).mul(smoothstep(t.mul(.5).sub(.2), t.mul(.5), r)).mul(float(1).sub(t)); s.addAssign(o.div(max(r, .02)).mul(w)); } return s; });
    m.colorNode = Fn(() => {
      const P = positionWorld, D = P.sub(cameraPosition), d = length(D).toVar(), I = D.div(d).toVar(), p = flat;
      const ga = texture(A.grad, p.add(sA).div(A.L)), gb = texture(B.grad, p.add(sB).div(B.L)), gc = texture(C.grad, p.add(sC).div(C.L)), gm = texture(C.grad, p.add(sC).div(C.L).mul(3.37).add(.31));
      const near = exp(d.mul(-.03)), s = ga.xy.div(max(ga.zw.add(1), .35)).add(gb.xy.div(max(gb.zw.add(1), .4))).add(gc.xy).add(gm.xy.mul(near.mul(.45))).toVar();
      If(this.uRain.greaterThan(.01), () => { s.addAssign(ripple(p).mul(this.uRain).mul(exp(d.mul(-.05))).mul(.55)); });
      const lost = smoothstep(4, 260, d), N = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(), out = vec3(0).toVar();
      const fn = texture(N3, p.div(7.3).add(U.wind.mul(U.time.mul(.012)))).r.mul(.55).add(texture(N3, p.div(1.9)).g.mul(.45)), crest = smoothstep(.62, .12, jac.add(fn.mul(.5).sub(.25)));
      const foam = clamp(crest.mul(smoothstep(.25, .7, fn.add(crest.mul(.35)))).add(smoothstep(.72, .95, fn).mul(U.storm).mul(.3)), 0, 1).toVar();
      If(frontFacing, () => { // seen from the air
        const Nv = normalize(mix(N, vec3(0, 1, 0), lost.mul(.45))), nv = clamp(dot(Nv, I.negate()), .015, 1), F = float(.02).add(pow(float(1).sub(nv), 5).mul(.98)).mul(mix(1, .72, lost)).toVar();
        const R = reflect(I, Nv).toVar(); R.y.assign(abs(R.y).add(.015)); const refl = skyLookup(normalize(R), lost.mul(3.5).add(.6)).toVar(), hm = hullMirror(P, normalize(R)).toVar(); refl.assign(mix(refl, hm.rgb.mul(U.sun.mul(max(U.sunDir.y, 0)).mul(.24).add(U.sky.mul(.62))), hm.w.mul(.92)));
        const H = normalize(U.sunDir.sub(I)), nh = clamp(dot(Nv, H), 0, 1), a = mix(float(.055), float(.24), lost), a2 = a.mul(a), q = nh.mul(nh).mul(a2.sub(1)).add(1), gl = a2.div(q.mul(q).mul(3.14));
        const off = N.xz.mul(vec2(1, 1)).mul(.11).div(d.mul(.06).add(1)), su = clamp(screenUV.add(off), .002, .998), refr = sceneTex.sample(su).level(0).rgb;
        const sss = U.down.mul(U.b).mul(vec3(1.2, 3.6, 3.2)).mul(clamp(hgt.mul(.32).add(.22), 0, 1.4)).mul(pow(clamp(dot(I, U.sunDir.mul(vec3(1, 0, 1))), 0, 1), 3).mul(2.4).add(.35));
        out.assign(mix(refr.add(sss.mul(.9)), refl, F).add(U.sun.mul(min(gl, 60)).mul(F.mul(.9).add(.012)).mul(smoothstep(-.02, .05, U.sunDir.y))));
        out.assign(mix(out, U.sun.mul(max(U.sunDir.y, 0)).mul(.34).add(U.sky.mul(.8)), foam.mul(.88)));
      }).Else(() => { // seen from below: Snell's window, total internal reflection, refracted sky and hulls
        const Nd = normalize(vec3(s.x.mul(-.9), 1, s.y.mul(-.9))), ci = clamp(dot(I, Nd), .001, 1), eta = 1.333, k = float(1).sub(float(eta * eta).mul(float(1).sub(ci.mul(ci)))).toVar();
        const Rr = reflect(I, Nd.negate()).toVar(); Rr.y.assign(abs(Rr.y).negate().sub(.02)); const tir = inscatter(normalize(Rr), float(.6), float(60)).mul(1.12);
        const T = normalize(I.mul(eta).add(Nd.mul(sqrt(max(k, 0)).sub(ci.mul(eta))))), ct = clamp(dot(T, Nd), 0, 1), F = float(.02).add(pow(float(1).sub(ct), 5).mul(.98));
        const sky = skyLookup(normalize(vec3(T.x, max(T.y, .01), T.z)), float(1.1)).toVar(), sd = max(dot(T, U.sunDir), 0); sky.addAssign(U.sun.mul(pow(sd, 700).mul(26).add(pow(sd, 60).mul(.7)).mul(smoothstep(-.02, .05, U.sunDir.y))));
        const su = clamp(screenUV.add(Nd.xz.mul(.07)), .002, .998), vz = perspectiveDepthToViewZ(sceneDepth.sample(su).r, cameraNear, cameraFar).negate(), obj = step(vz, cameraFar.mul(.9)).mul(step(d.mul(.8), vz)); sky.assign(mix(sky, sceneTex.sample(su).level(0).rgb, obj));
        const win = smoothstep(-.015, .05, k); out.assign(mix(tir, mix(sky.mul(.96), tir, F), win));
        out.assign(mix(out, U.down.mul(.26), foam.mul(.55)));
        out.mulAssign(mix(float(1), hullShade(P, float(0)), .6));
      });
      return vec4(out, 1);
    })();
    const mesh = this.mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = 'water';
  }
  // wind m/s, Hs significant wave height m
  setSea(hs, wind) { this.target = [hs / 4 * .92, hs / 4 * .34 + .012, Math.sqrt(.004 + .0036 * Math.min(wind, 22))]; if (!this.gain[2]) this.gain = [...this.target]; }
  rebase(dx, dz) { this.shift[0] += dx; this.shift[1] += dz; this.casc.forEach((c, i) => this.uShift[i].value.set(((this.shift[0] % c.L) + c.L) % c.L, ((this.shift[1] % c.L) + c.L) % c.L)); U.causticShift.value.copy(this.uShift[2].value); }
  update(dt) {
    this.t += dt; U.time.value = this.t; if (this.target) for (let i = 0; i < 3; i++) this.gain[i] += (this.target[i] - this.gain[i]) * (1 - Math.exp(-dt * .25)); this.uGain.value.set(...this.gain);
    const R = this.renderer, old = R.getRenderTarget(), ac = R.autoClear; R.autoClear = true;
    for (const c of this.casc) for (let i = 0; i < 2; i++) { R.setRenderTarget(c.rt[i]); c.quads[i].render(R); }
    this.uFocus.value = 2.6 / (this.gain[2] / .16 + .35); R.setRenderTarget(this.causticRT); R.render(this.causticScene, this.causticCam); R.setRenderTarget(old); R.autoClear = ac;
  }
  // CPU copy of the two large cascades. Iterates because crests lean sideways.
  height(x, z, it = 2) {
    let px = x, pz = z, h = 0;
    for (let n = 0; n <= it; n++) { let dx = 0, dz = 0; h = 0; for (let k = 0; k < 2; k++) { const c = this.casc[k], g = this.gain[k], ox = px + this.shift[0], oz = pz + this.shift[1]; for (let i = 0; i < c.W.length; i++) { const w = c.W[i], th = w.x * ox + w.y * oz - w.w * this.t + c.P[i].x, A = w.z * g, S = Math.sin(th) * A * c.chop, K = c.P[i].y; h += Math.cos(th) * A; dx -= w.x / K * S; dz -= w.y / K * S; } } if (n < it) { px = x - dx; pz = z - dz; } }
    return h;
  }
  slope(x, z, e = .6) { return [(this.height(x + e, z, 1) - this.height(x - e, z, 1)) / (2 * e), (this.height(x, z + e, 1) - this.height(x, z - e, 1)) / (2 * e)]; }
}
