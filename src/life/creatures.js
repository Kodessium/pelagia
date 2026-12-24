// Instanced creature rendering. One draw per species and LOD; all body motion happens in the vertex shader.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, uniform, texture, uv, float, vec2, vec3, vec4, sin, cos, abs, sign, max, min, mix, pow, dot, cross, normalize, smoothstep, step, fract, floor, length, select, clamp, positionGeometry, normalGeometry, normalLocal, positionWorld, cameraPosition, varyingProperty, exp } from 'three/tsl';
import { U, tex, lit } from '../world/optics.js';
import { painting, shaping, skinMap, rgb } from './skin.js';
import { job } from '../core/workshop.js';
const skins = new Map(), held = new Map(), idle = []; // baked once per species; close-up skins nobody uses are let go after a few others
const relieved = (sp, hero) => !!(sp.g.plan && (hero || sp.L > 1)), make = (sp, W, sk) => [skinMap(painting(sp, W, sk), W, true, sk), sk ? skinMap(shaping(sp, W), W, false) : null], due = new Map(), free = id => { for (const t of skins.get(id) ?? []) t?.dispose(); skins.delete(id); };
const sizeOf = (sp, hero) => hero ? HERO.size : sp.g.plan && sp.L > 1 ? 1024 : sp.L > 2 ? 512 : 256;
/** Frees a skin that only a menu picture used. */
export function dropSkin(sp) { const id = sp.key + sizeOf(sp, false); if (!(held.get(id) > 0)) free(id); }
/** Paints the skin of a species on the other cores. Once it resolves, new batches of that species start at once. */
export function warm(sp, hero = false) {
  const W = sizeOf(sp, hero), id = sp.key + W; if (skins.has(id)) return Promise.resolve(); if (due.has(id)) return due.get(id); const sk = relieved(sp, hero), n = W >= 2048 ? 6 : W >= 1024 ? 3 : 1, H = W / 2, row = i => Math.round(H * i / n);
  const p = Promise.all([sk ? job({ k: 'relief', key: sp.key, W }) : null, ...Array.from({ length: n }, (_, i) => job({ k: 'skin', key: sp.key, W, hd: sk, y0: row(i), y1: row(i + 1) }))]).then(([r, ...q]) => { due.delete(id); if (skins.has(id)) return; let d = q[0]; if (n > 1) { d = new Uint8Array(W * H * 4); q.forEach((b, i) => d.set(b, row(i) * W * 4)); } skins.set(id, [skinMap(d, W, true, sk), r && skinMap(r, W, false)]); if (hero && !(held.get(id) > 0)) rest(id); }, () => { due.delete(id); });
  due.set(id, p); return p;
}
const rest = id => { idle.push(id); if (idle.length > 3) free(idle.shift()); };
/** Swaps the full skin into a batch that began with a quick one, if live() still says yes when it is ready. */
export async function refine(batch, live) {
  await warm(batch.sp, batch.hero); const s = skins.get(batch.id); if (!live()) { if (!batch.hero) dropSkin(batch.sp); return; } if (!s) return; batch.mat.userData.swap(s); batch.quick.forEach(x => x?.dispose()); batch.quick = null;
}
const lin = h => { const c = new THREE.Color().setRGB(...rgb(h), THREE.SRGBColorSpace); return vec3(c.r, c.g, c.b); };
export const HERO = { size: 2048 };
export function creatureMaterial(sp, hero = false, quick = null) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'life:' + sp.key; m.side = THREE.DoubleSide; const an = sp.an, sk = relieved(sp, hero), W = sizeOf(sp, hero), id = sp.key + W; if (!quick && !skins.has(id)) skins.set(id, make(sp, W, sk)); let [map, rel] = quick ?? skins.get(id);
  const used = [], tm = q => { const t = texture(map, q); used.push([t, 0]); return t; }, tr = q => { const t = texture(rel, q); used.push([t, 1]); return t; }; m.userData.swap = s => { [map, rel] = s; for (const [t, i] of used) t.value = s[i]; };
  const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4'), fx = attribute('aFx', 'vec4');
  const vN = varyingProperty('vec3', 'vN'), vF = varyingProperty('vec3', 'vF'), vX = varyingProperty('vec4', 'vX'), vD = varyingProperty('vec4', 'vD'), vT = varyingProperty('float', 'vT');
  m.positionNode = Fn(() => {
    const p = positionGeometry.toVar(), n = normalGeometry.toVar(), t = float(.5).sub(p.z).toVar(), ph = iC.x, amp = iC.y.mul(an.amp), sd = sign(fx.x), a = abs(fx.x), K = float(an.k);
    if (sp.jaw) { const w = max(fx.w, 0).mul(iD.y).toVar(), pro = max(fx.w.negate(), 0).mul(iD.y), zh = float(sp.jaw.z), ang = w.mul(sp.jaw.open ?? .62), dz = p.z.sub(zh), dy = p.y.sub(sp.jaw.y); p.z.assign(zh.add(dz.mul(cos(ang))).add(dy.mul(sin(ang)))); p.y.assign(float(sp.jaw.y).add(dy.mul(cos(ang))).sub(dz.mul(sin(ang)))); const up = float(1).sub(max(fx.w, 0)).mul(iD.y).mul(smoothstep(.15, 0, t)); p.y.addAssign(up.mul(.015)); p.z.addAssign(up.mul(.004)); p.y.subAssign(pro.mul(.007)); p.z.addAssign(pro.mul(.007)); /* gums and upper teeth swing out of the lip */ }
    const spine = (vertical) => { const th = ph.sub(t.mul(K)), env = t.mul(t).mul(.115).add(float(1).sub(t).pow(2).mul(.012)).mul(amp), de = t.mul(.23).sub(float(1).sub(t).mul(.024)).mul(amp), S = sin(th), off = env.mul(S), dz = de.mul(S).sub(env.mul(K).mul(cos(th))).negate(); if (vertical) { p.y.addAssign(off); n.z.subAssign(dz.mul(n.y)); } else { p.x.addAssign(off); n.z.subAssign(dz.mul(n.x)); } };
    if (an.m === 'lat') { spine(false); p.x.addAssign(iC.z.mul(pow(max(t.sub(.2), 0), 2)).mul(.8)); p.y.addAssign(a.mul(sin(ph.mul(.5)).mul(.012))); }
    if (an.m === 'vert') { spine(true); p.x.addAssign(iC.z.mul(pow(max(t.sub(.2), 0), 2)).mul(.5)); p.y.addAssign(a.mul(sin(ph.mul(.5).add(1)).mul(.03))); }
    if (an.m === 'eel') { const w = sin(ph.sub(t.mul(K))).mul(.05); p.x.addAssign(w); p.y.addAssign(cos(ph.mul(.7).sub(t.mul(K).mul(.8))).mul(.04)); }
    if (an.m === 'ray') { const r = abs(p.x), th = ph.sub(t.mul(K)).sub(r.mul(2.1)), s = sin(th).mul(amp).mul(.36); p.y.addAssign(s.mul(pow(r, 1.25))); p.x.mulAssign(float(1).sub(abs(s).mul(r).mul(.28))); n.x.subAssign(s.mul(1.25).mul(sign(p.x)).mul(n.y)); }
    if (an.m === 'flap') { const S = sin(ph), C = cos(ph); p.y.addAssign(S.mul(a).mul(amp).mul(.24)); p.z.addAssign(C.mul(a).mul(amp).mul(.075)); p.x.subAssign(sd.mul(abs(S)).mul(a).mul(a).mul(.05)); n.x.subAssign(sd.mul(S).mul(a).mul(.8).mul(n.y)); p.y.addAssign(sin(ph.add(1.2)).mul(.012).mul(amp)); p.x.addAssign(iC.z.mul(pow(max(t.sub(.3), 0), 2)).mul(.5)); }
    if (an.m === 'mola') { const s = sin(ph).mul(.5).mul(smoothstep(-.02, -.3, p.z)); p.x.addAssign(s.mul(pow(abs(p.y), 1.4))); }
    if (an.m === 'jelly') { const b = min(a, 1), s = sin(ph), r = float(1).sub(s.mul(.17).mul(amp).mul(b).mul(b)), q = max(a.sub(1), 0); p.xy.mulAssign(r); p.z.addAssign(s.mul(.03).mul(amp).mul(float(1).sub(b))); p.x.addAssign(sin(ph.mul(.6).sub(q.mul(5)).add(p.y.mul(9))).mul(q).mul(.06)); p.y.addAssign(cos(ph.mul(.5).sub(q.mul(4)).add(p.x.mul(8))).mul(q).mul(.06)); }
    if (an.m === 'squid') { const s = sin(ph), g = smoothstep(.0, .3, p.z), tl = max(t.sub(.45), 0); p.xy.mulAssign(float(1).add(s.mul(.07).mul(amp).mul(g))); p.xy.mulAssign(float(1).add(s.negate().mul(.35).mul(amp).mul(tl))); p.x.addAssign(sin(ph.mul(.7).sub(t.mul(7))).mul(tl).mul(.12).mul(amp)); p.y.addAssign(sin(ph.mul(2).sub(p.z.mul(22))).mul(a).mul(.035).add(cos(ph.mul(.6).sub(t.mul(6))).mul(tl).mul(.08))); }
    if (an.m === 'crab') { p.z.addAssign(sin(ph.add(sd.mul(1.6))).mul(a).mul(.05).mul(amp)); p.y.addAssign(max(cos(ph.add(sd.mul(1.6))), 0).mul(a).mul(.03).mul(amp)); }
    const f = normalize(iB.xyz).toVar(), r0 = normalize(cross(vec3(0, 1, 0), f).add(vec3(1e-4, 0, 0))), u0 = cross(f, r0), cr = cos(iB.w), sr = sin(iB.w), r = r0.mul(cr).add(u0.mul(sr)), u = u0.mul(cr).sub(r0.mul(sr));
    vN.assign(normalize(r.mul(n.x).add(u.mul(n.y)).add(f.mul(n.z)))); vF.assign(f); vX.assign(fx); vD.assign(iD); vT.assign(iC.w); normalLocal.assign(vN);
    return r.mul(p.x).add(u.mul(p.y)).add(f.mul(p.z)).mul(iA.w).add(iA.xyz);
  })();
  const isTrans = !!sp.trans, sc = sp.L > .8 ? 120 : sp.L > .3 ? 90 : 64, slit = !!sp.g.plan?.eye?.slit, eyeC = lin(sp.eyeC ?? (slit ? 0x74765c : null) ?? (/shark/i.test(sp.b) || sp.play || sp.air || /dolphin|whale|orca|seal/.test(sp.b) ? 0x0a0908 : 0xa88c48)), gl = sp.glow;
  m.colorNode = Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = normalize(vN).toVar(), T = uv(), c = tm(T).toVar(), part = vX.y; const nv0 = dot(N, V); N.assign(select(part.greaterThan(.5).and(part.lessThan(1.5)).or(part.greaterThan(4.5)).and(nv0.lessThan(0)), N.negate(), normalize(N.add(V.mul(max(nv0.negate(), 0).mul(1.02))))));
    const is = k => step(abs(part.sub(k)), .5), eye = is(2), fin = is(1), tooth = is(3), lamp = is(4), lining = is(5), cavity = float(1).toVar(), body = float(1).sub(min(part, 1)), d = length(cameraPosition.sub(P)).toVar();
    c.rgb.mulAssign(vT.mul(.18).add(.70));
    if (!hero && !sp.air && sp.L < 2.4 && /school|reef|hunter|grouper|tornado|host|solo|weed|bottom/i.test(sp.b) && !/shark/i.test(sp.b)) { // scale / denticle relief, fading with distance
      const q = T.mul(vec2(sc, sc * .62)), row = floor(q.y), oy = fract(q.y).sub(.5).toVar(), o = vec2(fract(q.x.add(row.mul(.5)).sub(oy.mul(oy).mul(1.6))).sub(.5), oy.mul(smoothstep(.5, .22, abs(oy)))), k = body.mul(smoothstep(sp.L * 5 + .6, sp.L * 1.2, d)).mul(.26); N.assign(normalize(N.add(vF.mul(o.x.negate().mul(k))).add(cross(vF, N).mul(o.y.mul(k))))); }
    if (rel) { // shark skin: anatomy from the relief map, then folds, pores and denticle grain that sharpen as the eye comes closer
      const R = tr(T).toVar(), tipK = mix(float(1), smoothstep(.004, .05, T.x), body), side = select(vX.z.lessThan(0), float(-1), float(1)), q = T.add(vec2(0, side.mul(.37).mul(body))), tu = vF.negate(), tv = normalize(cross(tu, N)).mul(side), skin = min(body.add(fin), 1), L = float(1 / sp.L), nearK = smoothstep(sp.L * 1.6 + .8, sp.L * .25, d).mul(tipK), a = texture(tex.noise, q.mul(vec2(7, 3.1))), b = texture(tex.noise, q.mul(vec2(31, 13))), e = texture(tex.noise, q.mul(vec2(150, 66))), fold = texture(tex.noise, q.mul(vec2(34, 2.1)));
      const su = R.r.sub(.502).mul(2).add(fold.g.sub(.5).mul(.13).add(b.r.sub(.5).mul(.10)).mul(tipK)).add(e.r.sub(.5).mul(.30).mul(nearK)), sv = R.g.sub(.502).mul(2).add(b.g.sub(.5).mul(.10).mul(tipK)).add(e.g.sub(.5).mul(.30).mul(nearK)); void L; N.assign(normalize(N.sub(tu.mul(su).add(tv.mul(sv)).mul(skin))));
      const under = fin.mul(step(.5, T.x)).mul(smoothstep(.12, -.12, vX.z)), sp1 = T.y.sub(.78).div(.2); c.rgb.assign(mix(c.rgb, tm(vec2(.44, .715)).rgb.mul(.93), under.mul(smoothstep(.96, .70, sp1)))); /* pale undersides with dusky tips */ c.rgb.assign(mix(c.rgb, tm(vec2(.31, .81)).rgb, body.mul(smoothstep(.925, .985, T.x)).mul(.9))); /* the stock takes on the tail's colour */
      cavity.assign(mix(float(1), R.b, body)); c.rgb.mulAssign(mix(float(1), a.r.mul(.34).add(b.g.mul(.20)).add(e.b.mul(.10).mul(nearK)).add(.70), skin)); c.rgb.assign(mix(c.rgb, c.rgb.mul(1.35).add(vec3(.07, .065, .06)), R.a.mul(body).mul(.62))); c.rgb.mulAssign(cavity.mul(.72).add(.28)); }
    else if (hero || sp.L > 2) { const g = texture(tex.noise, T.mul(vec2(9, 5))), g2 = texture(tex.noise, T.mul(vec2(43, 21))); N.assign(normalize(N.add(vF.mul(g2.g.sub(.5).mul(.045))).add(cross(vF, N).mul(g2.r.sub(.5).mul(.045))))); c.rgb.mulAssign(g.r.mul(.22).add(g2.g.mul(.16)).add(.80)); const scar = smoothstep(.012, 0, abs(texture(tex.noise, T.mul(vec2(2.3, 5)).add(.21)).r.sub(.5))).mul(smoothstep(.62, .7, g.g)); c.rgb.assign(mix(c.rgb, c.rgb.mul(1.5).add(.05), scar.mul(.4).mul(body))); }
    const sv = c.a.mul(body), alb = c.rgb.mul(mix(float(1), float(.62), sv)).toVar(), pup = sp.pupil ?? (slit ? .20 : .5), pr = smoothstep(pup, pup + .05, vX.z);
    alb.assign(mix(alb, mix(vec3(.004), eyeC, pr).mul(smoothstep(1.02, .9, vX.z).mul(.7).add(.3)), eye)); alb.assign(mix(alb, mix(vec3(.55, .12, .12), vec3(.9, .87, .78), smoothstep(.0, .35, vX.z)), tooth));
    if (sp.jaw) { alb.assign(mix(alb, mix(mix(vec3(.50, .20, .18), vec3(.20, .035, .035), smoothstep(.06, .45, vX.z)), vec3(.02, .003, .004), smoothstep(.45, .95, vX.z)), lining)); cavity.mulAssign(mix(float(1), mix(float(.8), float(.10), smoothstep(.05, .8, vX.z)), lining)); alb.assign(mix(alb, mix(vec3(.46, .17, .15), vec3(.84, .81, .72), smoothstep(.10, .26, vX.z)), tooth)); }
    const rough = mix(mix(float(sp.L > 1.2 ? .46 : .5), float(.24), sv), float(.10), eye).sub(lining.mul(.16)).sub(tooth.mul(.22)).toVar(), spec = mix(mix(vec3(.045), c.rgb.mul(.85), sv.mul(.8)), vec3(.03), eye).mul(cavity), trans = fin.mul(float(1.05).sub(c.a)).mul(.8).add(isTrans ? .8 : 0);
    const em = vec3(0).toVar(); if (gl) { const G = vec3(...gl), pu = sin(U.time.mul(1.7).add(vT.mul(40))).mul(.3).add(.7); em.addAssign(G.mul(lamp).mul(vD.x).mul(pu).mul(2.4)); if (sp.photo) { const q = vec2(fract(T.x.mul(24)).sub(.5), T.y.sub(.52).mul(30)), q2 = vec2(fract(T.x.mul(24).add(.5)).sub(.5), T.y.sub(.64).mul(30)); em.addAssign(G.mul(smoothstep(.26, .05, length(q)).add(smoothstep(.26, .05, length(q2)))).mul(body).mul(vD.x).mul(1.6)); } if (isTrans || sp.key === 'krill') em.addAssign(G.mul(vD.x).mul(isTrans ? .32 : .5).mul(c.rgb.add(.1))); }
    if (sp.comb) em.addAssign(sin(vec3(0, 2.1, 4.2).add(T.x.mul(34)).sub(U.time.mul(4))).mul(.5).add(.5).mul(lamp).mul(U.sky.add(.02)).mul(.9));
    if (rel) { const wet = step(.02, P.y); rough.assign(mix(rough, float(.20), wet.mul(.8))); alb.mulAssign(float(1).sub(wet.mul(.18))); }
    const col = lit({ albedo: alb, N, rough, spec, trans, emissive: em, fill: rel ? .20 : .10, bio: float(1).sub(vD.w), ao: rel ? cavity.mul(mix(float(.70), float(1), smoothstep(-.8, .3, N.y))) : mix(float(.8), float(1), smoothstep(-.6, .5, N.y)) }).toVar();
    if (isTrans) { const nv = abs(dot(N, V)), o = clamp(pow(float(1).sub(nv), 1.6).mul(.7).add(c.a.mul(.1)).add(sp.key === 'moonJelly' || sp.comb ? .14 : .42), 0, .95); return vec4(col, o.mul(select(part.greaterThan(.5), .8, 1))); }
    return vec4(col, 1);
  })();
  if (isTrans) { m.transparent = true; m.depthWrite = false; } return m;
}
const _s = new THREE.Sphere(new THREE.Vector3(), 1e6);
export class CreatureBatch {
  constructor(scene, sp, cap, { hero = false, split = 1, quick = false, fine = false } = {}) {
    this.id = sp.key + sizeOf(sp, hero); this.hero = hero; held.set(this.id, (held.get(this.id) ?? 0) + 1); if (idle.includes(this.id)) idle.splice(idle.indexOf(this.id), 1); this.quick = quick && !skins.has(this.id) && sizeOf(sp, hero) > 512 ? make(sp, hero ? 512 : 256, relieved(sp, hero)) : null;
    this.sp = sp; this.cap = cap; if (sp.g.hinge) sp.jaw = sp.g.hinge(); else if (sp.play || hero) this.#jaw(sp); this.mat = creatureMaterial(sp, hero, this.quick); this.lods = (hero ? [2] : fine ? [1.49] : sp.L > 1.5 ? [1.15, .6] : [1, .42]).map(l => { const s = sp.g(l), g = new THREE.InstancedBufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); const at = ['iA', 'iB', 'iC', 'iD'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0; g.boundingSphere = _s; const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.castShadow = !sp.trans; m.renderOrder = sp.trans ? 5 : 0; m.visible = false; scene.add(m); return { m, g, at, n: 0 }; });
    this.near = hero ? 1e9 : Math.max(9, sp.L * 9) * split; this.scene = scene;
  }
  #jaw(sp) { sp.jaw ??= { z: .5 - .17 * .8, y: -.03 }; }
  begin() { for (const l of this.lods) l.n = 0; }
  // position, scale, forward, roll, phase, amplitude, bend, tint, glow, jaw, sense-suppress
  add(x, y, z, s, fx, fy, fz, roll, ph, amp, bend, tint, glow, jaw, hide, dist) { const l = this.lods[dist > this.near ? this.lods.length - 1 : 0]; if (l.n >= this.cap) return; const i = l.n++ * 4, [A, B, C, D] = l.at; let a = A.array; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; a = B.array; a[i] = fx; a[i + 1] = fy; a[i + 2] = fz; a[i + 3] = roll; a = C.array; a[i] = ph; a[i + 1] = amp; a[i + 2] = bend; a[i + 3] = tint; a = D.array; a[i] = glow; a[i + 1] = jaw; a[i + 2] = 0; a[i + 3] = hide; }
  end() { for (const l of this.lods) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; if (l.n) for (const a of l.at) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; } } }
  dispose() { held.set(this.id, held.get(this.id) - 1); for (const l of this.lods) { this.scene.remove(l.m); l.g.dispose(); } this.mat.dispose(); this.quick?.forEach(t => t?.dispose()); if (this.hero && !(held.get(this.id) > 0) && skins.has(this.id)) rest(this.id); }
}
