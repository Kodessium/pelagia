// Renderer, post pipeline, adaptive exposure and dynamic resolution.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, uniform, texture, pass, rtt, renderOutput, screenUV, screenCoordinate, float, vec2, vec3, vec4, dot, max, min, mix, normalize, pow, smoothstep, exp, clamp, length, sin, cos, abs, fract, floor, step, textureSize, select, luminance } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { U, tex, hullShade, setShadows, sunLight, waterFog } from '../world/optics.js';

export const P = { camPos: uniform(new THREE.Vector3()), right: uniform(new THREE.Vector3()), up: uniform(new THREE.Vector3()), fwd: uniform(new THREE.Vector3()), tan: uniform(new THREE.Vector2(1, 1)), wet: uniform(0), hurt: uniform(0), speed: uniform(0), vign: uniform(.3), cine: uniform(0), rayK: uniform(1), fade: uniform(0), blood: uniform(0), mask: uniform(0) };
export const TIERS = {
  ultra: { shadow: 2048, rays: 26, rings: 230, segs: 320, scaleMax: 1.5, tex: 1024, flora: 1.15, fish: 1.2 },
  high:  { shadow: 2048, rays: 18, rings: 210, segs: 256, scaleMax: 1, tex: 1024, flora: 1, fish: 1 },
  medium:{ shadow: 1024, rays: 12, rings: 180, segs: 192, scaleMax: .85, tex: 512, flora: .65, fish: .7 },
  low:   { shadow: 0, rays: 0, rings: 150, segs: 128, scaleMax: .7, tex: 512, flora: .4, fish: .45 },
};
export class Stage {
  async init(canvas, { webgl = false, tier } = {}) {
    const R = this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: webgl, powerPreference: 'high-performance', reversedDepthBuffer: !webgl });
    await R.init(); this.webgpu = !!R.backend.isWebGPUBackend; this.#parallel(R.backend);
    if (!tier) tier = await this.#guess(); this.tier = tier; this.T = TIERS[tier];
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = this.T.shadow > 0; R.shadowMap.type = THREE.PCFSoftShadowMap; setShadows(this.T.shadow > 0); if (this.T.shadow) sunLight.shadow.mapSize.set(this.T.shadow, this.T.shadow); R.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene(); this.scene.fogNode = waterFog; this.camera = new THREE.PerspectiveCamera(72, 1, .06, 700); this.scene.add(sunLight, sunLight.target); this.scale = Math.min(1, this.T.scaleMax); this.exposure = 1; this.ms = 16; this.hold = 3; this.size();
    addEventListener('resize', () => this.size()); return this;
  }
  // Shaders are built side by side in the background. Three.js skips an object until its shader is ready, so nothing waits in line:
  // a new animal shows up a moment later instead of freezing the picture. Full-screen passes wait while the game is on screen.
  #parallel(B) {
    this.jobs = 0; const due = new Map(), make = B.createRenderPipeline.bind(B), drop = B.destroyPipeline.bind(B); B.destroyPipeline = l => { const q = due.get(l); if (q) q.finally(() => drop(l)); else drop(l); }; /* WebGL2 waits for ever for a shader that was dropped half way */ B.createRenderPipeline = (o, promises) => { if (promises || !this.busy && (!this.live || o.object.isQuadMesh)) return make(o, promises); const p = []; make(o, p); for (const q of p) { const l = o.pipeline; this.jobs++; due.set(l, q); q.finally(() => { this.jobs--; due.delete(l); }); } };
  }
  async #guess() { if (!this.webgpu) return 'medium'; const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), i = a?.info ?? {}, s = `${i.vendor} ${i.architecture} ${i.description}`.toLowerCase(); if (/nvidia|rdna|apple|xe-hpg|bmg/.test(s)) return /blackwell|lovelace|ampere|rdna-[345]|apple/.test(s) ? 'ultra' : 'high'; return /intel|amd|qualcomm|arm|gen-/.test(s) ? 'medium' : 'high'; }
  size() { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 3840 / w, 2160 / h * 1.2); this.renderer.setPixelRatio(Math.max(.5, r)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  build() {
    // distance to the edge of a mask's window, in heights of the picture: positive inside the glass
    const maskEdge = (uv0, asp) => { const p = uv0.sub(.5).mul(2).mul(vec2(asp, 1)).toVar(), h = vec2(asp.mul(1.015), 1.03), r = min(.62, asp.mul(.86)), q = abs(p).sub(h).add(r), box = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(r).negate(), n = p.sub(vec2(0, 1.26)).div(vec2(.27, .46)), nose = length(n).sub(1).mul(.32); return min(box, nose).mul(.5); };
    const sp = this.pass = pass(this.scene, this.camera); sp.setResolutionScale(this.scale); const col = sp.getTextureNode('output'), vz = sp.getViewZNode();
    const rayDir = Fn(([s]) => { const n = s.mul(2).sub(1); return P.fwd.add(P.right.mul(n.x.mul(P.tan.x))).add(P.up.mul(n.y.negate().mul(P.tan.y))); });
    const N = this.T.rays; let rays = null;
    if (N) rays = rtt(Fn(() => { // volumetric sun shafts: march the view ray, look up where each point's sunlight crossed the surface
      const r = rayDir(screenUV).toVar(), l = length(r).toVar(), d = r.div(l).toVar(), far = min(vz.negate().mul(l), 58).toVar(), acc = vec3(0).toVar(), dt = far.div(N), q4 = floor(screenCoordinate.xy).mod(4).toVar(), lo = q4.mod(2).toVar(), hi = floor(q4.div(2)).toVar(), m2 = v => abs(v.x.sub(v.y)).mul(2).add(v.y), j = m2(lo).mul(4).add(m2(hi)).add(.5).div(16); // 4x4 ordered offsets, cancelled exactly by the box blur below
      const mu = max(dot(d, U.sunDirW), 0), ph = pow(mu, 3).mul(1.6).add(.22), K = U.sunDirW.xz.div(max(U.sunDirW.y, .3));
      Loop(N, ({ i }) => { const t = float(i).add(j).mul(dt), p = P.camPos.add(d.mul(t)), z = p.y.negate(); const q = p.xz.add(K.mul(z)).add(U.causticShift), a = texture(tex.caustic, q.div(U.causticTile.mul(3.1))).level(1.6).g, b = texture(tex.caustic, vec2(q.y, q.x).div(U.causticTile.mul(7.3))).level(1).g; const s = max(a.mul(b).sub(.35), 0).mul(hullShade(p, max(z, 0))); acc.addAssign(exp(U.kd.mul(z).add(U.c.mul(t)).negate()).mul(s).mul(step(0, z))); });
      const s = acc.mul(dt).mul(U.sun).mul(U.b).mul(ph).mul(U.caustic).mul(P.rayK).toVar(); return vec4(s.div(max(s.x, max(s.y, s.z)).mul(1.5).add(1)), 1); // soft shoulder: shafts never read as searchlights
    })(), null, null, { resolutionScale: .5, depthBuffer: false });
    if (rays) { const src = rays; rays = rtt(Fn(() => { const px = vec2(1).div(vec2(textureSize(src))), s = screenUV; return src.sample(s.add(px.mul(vec2(-.5, -.5)))).add(src.sample(s.add(px.mul(vec2(1.5, -.5))))).add(src.sample(s.add(px.mul(vec2(-.5, 1.5))))).add(src.sample(s.add(px.mul(vec2(1.5, 1.5))))).mul(.25); })(), null, null, { resolutionScale: .5, depthBuffer: false }); }
    const comp = Fn(() => {
      const s0 = screenUV, asp = P.tan.x.div(P.tan.y), r = rayDir(s0).toVar(), d = normalize(r), lp = d.mul(U.lens.w), dy = P.camPos.y.add(lp.y).sub(U.lens.x.add(lp.x.mul(U.lens.y)).add(lp.z.mul(U.lens.z))).toVar();
      const men = smoothstep(.030, 0, abs(dy)).mul(step(abs(P.camPos.y), 3)), under = step(dy, 0); // meniscus at the split view
      const off = vec2(0).toVar(); off.addAssign(vec2(0, dy.mul(-9)).mul(men).mul(.12));
      off.addAssign(vec2(sin(s0.y.mul(13).add(U.time.mul(1.1))), cos(s0.x.mul(11).add(U.time.mul(.9)))).mul(.0011).mul(under));
      If(P.wet.greaterThan(.01), () => { // drops running down the eye after a breach
        const g = s0.mul(vec2(asp, 1)).mul(vec2(17, 10)), run = U.time.mul(.22), c = floor(g.add(vec2(0, run.negate()))), h = texture(tex.noise, c.add(.5).div(64)).level(0), f = fract(g.add(vec2(0, run.negate()))).sub(vec2(h.r.mul(.5).add(.25), h.g.mul(.5).add(.25))), l = length(f.mul(vec2(1, .75))), rad = h.b.mul(.16).add(.03), m = smoothstep(rad, rad.mul(.35), l).mul(step(h.w, .45)).mul(smoothstep(0, .35, P.wet)); off.addAssign(f.mul(m).mul(-.11)); off.addAssign(texture(tex.noise, s0.mul(vec2(1.3, .5)).add(vec2(0, U.time.mul(-.08)))).level(1).rg.sub(.5).mul(.018).mul(P.wet)); });
      off.addAssign(s0.sub(.5).mul(smoothstep(.10, -.02, maskEdge(s0, asp))).mul(P.mask).mul(-.045)); // the rim of the glass bends the light
      const s = clamp(s0.add(off), .001, .999), e = s0.sub(.5), ca = e.mul(dot(e, e)).mul(P.speed.mul(.012).add(.0028)), c = vec3(col.sample(s.add(ca)).r, col.sample(s).g, col.sample(s.sub(ca)).b).toVar();
      if (rays) c.addAssign(rays.sample(s).rgb);
      c.assign(mix(c, c.mul(.55).add(U.down.mul(vec3(.01, .05, .06))), men));
      return vec4(c, 1);
    })();
    const hdr = rtt(comp, null, null, { depthBuffer: false }), bl = bloom(hdr, .26, .55, 1.25), E = this.uExp = uniform(1), WB = this.uWB = uniform(new THREE.Vector3(1, 1, 1));
    const grade = Fn(() => {
      const e = screenUV.sub(.5), v = dot(e, e), c = hdr.rgb.add(bl.rgb).mul(E).mul(WB).toVar(), asp = P.tan.x.div(P.tan.y);
      c.mulAssign(float(1).sub(smoothstep(.08, .62, v.mul(1.25)).mul(P.vign))); c.assign(mix(c, vec3(luminance(c)).mul(vec3(1.15, .22, .18)), smoothstep(.06, .42, v).mul(P.hurt)));
      c.assign(mix(c, c.mul(vec3(1.1, .5, .45)), P.blood.mul(.5)));
      const ex = max(c.b.sub(c.g), 0).toVar(); c.addAssign(vec3(.035, .17, -.10).mul(ex)); const eg = max(c.g.sub(max(c.r, c.b)), 0).toVar(); c.addAssign(vec3(.20, -.16, .16).mul(eg)); // cone overlap: pure deep-water blue never looks like a blue LED
      { /* a diving mask: black silicone round the glass and over the nose, with a little of the water's own light shining through it */
        const d = maskEdge(screenUV, asp).toVar(), skirt = smoothstep(.012, -.012, d).toVar(), inner = smoothstep(.0, -.05, d).mul(.6).add(.4), lit0 = U.down.mul(exp(U.kd.mul(max(P.camPos.y.negate(), 0)).negate())).mul(E).mul(WB), sheen = smoothstep(.022, .0, abs(d.sub(.012))).mul(smoothstep(.1, -.45, e.y)).mul(.10);
        const rub = lit0.mul(vec3(.010, .014, .015)).mul(smoothstep(-.30, .0, d).mul(.75).add(.25)).mul(inner).add(vec3(.0015)); c.assign(mix(c.mul(mix(float(1), smoothstep(-.02, .16, d).mul(.42).add(.58), P.mask)).add(lit0.mul(sheen).mul(.35).mul(P.mask)), rub, skirt.mul(P.mask))); }
      const g = fract(sin(dot(screenCoordinate.xy.add(fract(U.time).mul(311)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5); c.addAssign(g.mul(.014).mul(c.add(.02)));
      const bar = step(abs(e.y).mul(2), float(1).sub(max(float(1).sub(asp.div(2.39)), 0).mul(P.cine))); c.mulAssign(bar); return vec4(max(c, 0).mul(float(1).sub(P.fade)), 1);
    })();
    const RP = this.rp = new THREE.RenderPipeline(this.renderer); RP.outputColorTransform = false; RP.outputNode = this.tier === 'low' ? renderOutput(grade) : fxaa(renderOutput(grade));
  }
  // Eye adaptation from the analytic light level where the shark is.
  adapt(dt, depth) { const D = U.down.value, K = U.kd.value, z = Math.max(0, depth), L = (D.x * Math.exp(-K.x * z) * .25 + D.y * Math.exp(-K.y * z) * .5 + D.z * Math.exp(-K.z * z) * .35) * (z > 0 ? .6 : 1) + (this.lampL ?? 0) /* a torch keeps the eye from getting used to the dark */, want = Math.min(26, (z > 0 ? .86 : .62) / Math.pow(Math.max(L, 1e-5) / 1.9, .74)); this.exposure += (want - this.exposure) * (1 - Math.exp(-dt * (z === 0 && want < this.exposure ? 9 : want < this.exposure ? 2.6 : 1.1))); if (this.snap) { this.snap = 0; this.exposure = want; } /* moved by the game, not by swimming */ this.uExp.value = this.exposure;
    // Colour constancy: the eye partly discounts the blue-green cast of the light around it, as a diver's eye does.
    const r = D.x * Math.exp(-K.x * z), g = D.y * Math.exp(-K.y * z), b = D.z * Math.exp(-K.z * z), m = Math.max((r * .3 + g * .5 + b * .2), 1e-6), p = z > 0 ? .30 : 0, w = this.uWB.value, k = 1 - Math.exp(-dt * 1.5), f = v => Math.min(1.9, Math.max(.72, Math.pow(Math.max(v / m, 1e-3), -p))); w.x += (f(r) - w.x) * k; w.y += (f(g) - w.y) * k; w.z += (f(b) - w.z) * k; U.scoto.value = (this.scotoK ?? 1) * Math.min(.085, .0016 / Math.max(L, .0022) * .12) * Math.min(1, z / 30 + (D.y < .1 ? 1 : 0)); }
  /** Lets the same turn draw another picture: the passes run once for every count. False when the renderer does not offer it. */
  again() { const f = this.renderer._nodes?.nodeFrame; f?.update?.(0); return !!f; }
  frame(dt) { this.draw(); this.#drs(dt); }
  draw() {
    const c = this.camera; c.updateMatrixWorld(); const e = c.matrixWorld.elements; P.camPos.value.set(e[12], e[13], e[14]); P.right.value.set(e[0], e[1], e[2]); P.up.value.set(e[4], e[5], e[6]); P.fwd.value.set(-e[8], -e[9], -e[10]); const t = Math.tan(c.fov * Math.PI / 360); P.tan.value.set(t * c.aspect, t);
    const s = U.sunDir.value, w = c.position.y < 0 ? U.sunDirW.value : s, a = 92 / this.T.shadow || 1, x = Math.round((c.position.x + P.fwd.value.x * 22) / a) * a, z = Math.round((c.position.z + P.fwd.value.z * 22) / a) * a; sunLight.target.position.set(x, c.position.y - 6, z); sunLight.position.copy(sunLight.target.position).addScaledVector(w, 130); sunLight.target.updateMatrixWorld();
    this.rp.render();
  }
  #drs(dt) { const ms = dt * 1000; if (this.busy) { this.ms = 14; this.hold = 2; return; } if (ms > 200) return; this.ms += (Math.min(ms, 45) - this.ms) * .04; if ((this.hold -= dt) > 0) return; const S = this.scale, hi = Math.min(this.T.scaleMax, Math.max(1, 3840 / this.renderer.domElement.width)); /* never render above 4K */ let n = S; if (this.ms > 21) n = Math.max(.45, S * .88); else if (this.ms < 17.2 && S < hi && (this.tryAt ?? 0) < performance.now()) { n = Math.min(hi, S * 1.1); this.tryAt = performance.now() + 9000; } if (n !== S) { if (n < S) this.tryAt = performance.now() + 25000; this.scale = n; this.pass.setResolutionScale(n); this.hold = 2.5; } else this.hold = .5; }
}
