// The shared underwater light model. Everything drawn in the world uses lit() and waterFog(), so
// absorption, in-scatter, caustics and the waterline agree on every surface and in every camera.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, uniform, uniformArray, texture, float, vec2, vec3, vec4, cameraPosition, positionWorld, output, exp, dot, max, min, mix, normalize, pow, smoothstep, select, reflect, abs, clamp, length, step, sqrt, sin, fract, floor, shadow as shadowNodeOf } from 'three/tsl';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Jerlov-style water types: diffuse attenuation Kd and beam attenuation c per metre (R 640, G 545, B 460 nm).
// Green and blue follow the measured types; red is eased (as underwater film is graded) so reef colour survives past 10 m.
export const WATER = {
  I:  { kd: [.112, .044, .0185], c: [.132, .056, .030], b: [.0060, .0130, .0170] },
  IA: { kd: [.116, .048, .0235], c: [.137, .061, .036], b: [.0064, .0150, .0193] },
  IB: { kd: [.120, .052, .0300], c: [.143, .068, .043], b: [.0072, .0172, .0220] },
  II: { kd: [.132, .062, .0460], c: [.160, .083, .064], b: [.0088, .0250, .0290] },
  III:{ kd: [.152, .080, .0800], c: [.190, .110, .110], b: [.0120, .0385, .0400] },
  C1: { kd: [.172, .096, .1180], c: [.220, .134, .156], b: [.0155, .0490, .0420] },
  C3: { kd: [.215, .135, .2050], c: [.285, .195, .270], b: [.0215, .0740, .0530] },
};
export const U = {
  time: uniform(0), kd: uniform(v3(.2, .05, .03)), c: uniform(v3(.25, .08, .05)), b: uniform(v3(.03, .03, .03)),
  sunDir: uniform(v3(0, 1, 0)), sunDirW: uniform(v3(0, 1, 0)), sun: uniform(v3(3, 2.9, 2.7)), sky: uniform(v3(.3, .45, .6)), down: uniform(v3(3, 3, 3)),
  lens: uniform(new THREE.Vector4(0, 0, 0, .3)),       // local water height, slope x, slope z, virtual lens-port distance
  bounce: uniform(v3(.3, .3, .25)), caustic: uniform(1), causticTile: uniform(9.7),
  scoto: uniform(0), sense: uniform(0), echo: uniform(new THREE.Vector4(0, -1e5, 0, 0)), echoK: uniform(0), echoD: uniform(0), /* where a whale's click started, how far it has come, how strong it still is */ storm: uniform(0), haze: uniform(v3(.6, .7, .8)), hazeK: uniform(1 / 26000),
  bodyA: uniform(new THREE.Vector4(0, 1e5, 0, 1)), bodyB: uniform(new THREE.Vector4(0, 1e5, 1, 0)), // the player's snout and tail root, with the radius it clears: soft plants bend around it
  current: uniform(v3(.2, 0, 0)), origin: uniform(new THREE.Vector2()), /* metres re-anchored so far: keeps ground patterns in place */ wind: uniform(new THREE.Vector2(1, 0)), causticShift: uniform(new THREE.Vector2()),
};
const PLN = 6; // lamps, vents and boat lights
const plPos = Array.from({ length: PLN }, () => new THREE.Vector4(0, -1e5, 0, 0)), plCol = Array.from({ length: PLN }, () => new THREE.Vector4());
export const plights = { dir: uniform(new THREE.Vector3(0, 0, -1)) /* where a torch points: lamps with col.w above 0 shine only into a cone of that cosine */, pos: uniformArray(plPos, 'vec4'), col: uniformArray(plCol, 'vec4'), P: plPos, C: plCol, N: PLN };
/** A lamp's share of light in one direction. w: 0 all round, else the cosine of the cone's edge; l: unit vector from the lit point to the lamp. */
export const coneOf = (w, l) => { const a = dot(l.negate(), plights.dir); return select(w.greaterThan(0), smoothstep(w, w.add(.11), a).mul(smoothstep(w.add(.04), 1, a).pow(1.6).mul(.82).add(.18)), float(1)); };
const hullA = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 0)), hullB = Array.from({ length: 4 }, () => new THREE.Vector4(1, 1, 0, 0));
const hullC = Array.from({ length: 4 }, () => new THREE.Vector4(1, 1, 1, 1)), hullD = Array.from({ length: 4 }, () => new THREE.Vector4(0, .5, .5, 1));
export const hulls = { a: uniformArray(hullA, 'vec4'), b: uniformArray(hullB, 'vec4'), c: uniformArray(hullC, 'vec4'), d: uniformArray(hullD, 'vec4'), A: hullA, B: hullB, C: hullC, D: hullD }; // a: x,z,cos,sin  b: halfBeam,halfLen,draft,on  c: hull colour,deck height  d: house centre,halfLen,half width,height

export const tex = { caustic: null, noise: null, sky: null };
export const sunLight = new THREE.DirectionalLight(0xffffff, 1);
sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
Object.assign(sunLight.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 }); sunLight.shadow.bias = -.0006; sunLight.shadow.normalBias = .06; sunLight.shadow.radius = 3;
let shadowOn = true, shadowTerm = null; export const setShadows = v => { shadowOn = v; sunLight.castShadow = v; };
const sunShadow = () => shadowOn ? (shadowTerm ??= shadowNodeOf(sunLight)) : float(1);

/** The water of a region. A long animal is filmed from further away: `see` is the least distance it must be visible from, and murky water is thinned to that. */
export function setWater(type, see = 0) { const w = WATER[type] ?? WATER.IB, k = Math.min(1, 4.3 / (see || 1e-9) / Math.min(...w.c)); target.kd.set(...w.kd); target.c.set(...w.c).multiplyScalar(k); target.b.set(...w.b).multiplyScalar(k); }
export const target = { kd: v3(...WATER.IB.kd), c: v3(...WATER.IB.c), b: v3(...WATER.IB.b) };
export const easeWater = k => { U.kd.value.lerp(target.kd, k); U.c.value.lerp(target.c, k); U.b.value.lerp(target.b, k); };

// Tiling-free animated caustics: three samples of the real refracted-wave pattern, projected along the refracted sun ray.
export const causticAt = Fn(([p, depth]) => {
  const q = p.xz.add(U.sunDirW.xz.div(max(U.sunDirW.y, .3)).mul(depth)).add(U.causticShift).toVar();
  const lod = clamp(depth.mul(.055), 0, 4);
  const a = texture(tex.caustic, q.div(U.causticTile)).level(lod).rgb;
  const b = texture(tex.caustic, vec2(q.x.mul(.8).sub(q.y.mul(.6)), q.x.mul(.6).add(q.y.mul(.8))).div(U.causticTile.mul(2.63))).level(lod.add(.6)).rgb;
  const s = smoothstep(0, 1.4, depth).mul(exp(depth.mul(-.034))).mul(U.caustic);
  const h = q.div(U.causticTile), f = texture(tex.caustic, vec2(h.x.mul(.53).add(h.y.mul(.85)), h.y.mul(.53).sub(h.x.mul(.85))).mul(2.7)).level(lod.add(.9)).rgb; /* fine net near the surface; the cells widen with depth */
  const w = smoothstep(26, 5, depth).mul(.44).toVar(), c = a.mul(float(.62).sub(w.mul(.62))).add(b.mul(float(.42).sub(w.mul(.42)))).add(f.mul(w)).toVar(); c.assign(c.mul(1.17).div(c.mul(.17).add(1))); /* bright lines glow, they do not bleach */
  return mix(vec3(1), c, s);
});
const hullShade = Fn(([p, depth]) => { // soft shadow of vessels drifting overhead, also cut into the light shafts
  const q = p.xz.add(U.sunDirW.xz.div(max(U.sunDirW.y, .3)).mul(depth)), s = float(1).toVar();
  Loop(4, ({ i }) => { const a = hulls.a.element(i), b = hulls.b.element(i), d = q.sub(a.xy), l = vec2(d.x.mul(a.z).add(d.y.mul(a.w)), d.y.mul(a.z).sub(d.x.mul(a.w))).div(b.xy); s.mulAssign(float(1).sub(smoothstep(1.35, .7, length(l)).mul(b.w).mul(.85))); });
  return s;
});
export { hullShade };
// Boats mirrored in the sea: the reflected ray is tested against a hull box and a deckhouse box per vessel.
export const hullMirror = Fn(([P, R]) => {
  const out = vec4(0).toVar(), box = (o, d, lo, hi) => { const i = vec3(1).div(select(abs(d).lessThan(1e-4), vec3(1e-4), d)), a = lo.sub(o).mul(i), b = hi.sub(o).mul(i), n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), n.z), min(min(f.x, f.y), f.z)); };
  Loop(4, ({ i }) => { const b = hulls.b.element(i); If(b.w.greaterThan(.5), () => {
    const a = hulls.a.element(i), c = hulls.c.element(i), e = hulls.d.element(i), q = P.xz.sub(a.xy), o = vec3(q.x.mul(a.z).sub(q.y.mul(a.w)), P.y, q.x.mul(a.w).add(q.y.mul(a.z))), d = vec3(R.x.mul(a.z).sub(R.z.mul(a.w)), R.y, R.x.mul(a.w).add(R.z.mul(a.z)));
    const h = box(o, d, vec3(b.x.negate(), -1, b.y.negate()), vec3(b.x, c.w, b.y)), k = box(o, d, vec3(e.z.negate(), 0, e.x.sub(e.y)), vec3(e.z, e.w, e.x.add(e.y))), hz = o.z.add(d.z.mul(h.x)).div(b.y), hx = abs(o.x.add(d.x.mul(h.x))).div(b.x);
    const inH = step(max(h.x, 0), h.y).mul(smoothstep(1.12, .92, hx.add(smoothstep(.45, 1, hz)))), inK = step(max(k.x, 0), k.y); out.assign(mix(out, vec4(vec3(.62), 1), inK)); out.assign(mix(out, vec4(c.rgb, 1), inH));
  }); }); return out;
});

// Radiance the water itself sends along dir, integrated over len metres from depth z0 (closed form).
export const inscatter = Fn(([dir, z0, len]) => {
  const k = max(U.c.sub(U.kd.mul(dir.y)), vec3(.006));
  const E = U.down.mul(exp(U.kd.mul(z0).negate()));
  const mu = max(dot(dir, U.sunDirW), 0), fwd = pow(mu, 5).mul(.55).add(pow(mu, 48).mul(1.1)).mul(exp(z0.mul(-.03)));
  const ph = float(.17).add(smoothstep(-1, 1, dir.y).mul(.17)).add(fwd.mul(.62).mul(smoothstep(0, .25, U.sunDir.y)));
  const glim = vec3(.07, .30, .62).mul(U.scoto).mul(smoothstep(-.6, 1, dir.y).pow(1.8)).mul(exp(z0.mul(-.0026))).mul(.26).mul(smoothstep(2, 40, len)); // the last blue glimmer from above in the twilight zone
  return E.mul(U.b).mul(ph).mul(vec3(1).sub(exp(k.mul(len).negate()))).div(k).add(glim);
});
// Ambient radiance field: bright from Snell's window overhead, dim and bluer from below.
export const envRadiance = Fn(([dir, depth]) => {
  const E = U.down.mul(exp(U.kd.mul(depth).negate())), up = smoothstep(-.25, .95, dir.y);
  const low = E.mul(exp(U.kd.mul(-7))).mul(.085).add(E.mul(U.bounce).mul(.10).mul(smoothstep(.2, -1, dir.y)));
  const under = mix(low, E.mul(.62), up.mul(up));
  const above = mix(U.haze.mul(.40), U.sky.mul(1.15), smoothstep(-.1, .5, dir.y));
  return select(depth.greaterThan(0), under, above);
});
const ggx = Fn(([nh, a]) => { const a2 = a.mul(a), d = nh.mul(nh).mul(a2.sub(1)).add(1); return a2.div(d.mul(d).mul(3.1416)); });

/** Shade a surface. o: { albedo, N, rough, spec, trans, ao, emissive, wrap, glow } (all nodes, N in world space) */
export const lit = o => {
  const f = Fn(() => {
    const P = positionWorld, N = o.N.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), alb = o.albedo.toVar();
    const rough = o.rough ?? float(.6), spec = vec3(o.spec ?? float(.04)), ao = o.ao ?? float(1), trans = o.trans ?? float(0), wrap = o.wrap ?? float(.12);
    const depth = P.y.negate().toVar(), under = step(0, depth).toVar(), z = max(depth, 0);
    const L = normalize(mix(U.sunDir, U.sunDirW, under)).toVar();
    // Direct beam loses coherence with depth and joins the diffuse field.
    const beam = exp(z.mul(U.b.y).mul(-1.5)).toVar(), att = exp(U.kd.mul(z).negate()).toVar();
    const sh = float(1).toVar();
    if (o.shadow !== false && shadowOn) sh.assign(mix(sunShadow(), 1, smoothstep(24, 60, z)));
    const sunE = U.sun.mul(att).mul(mix(float(1), beam.mul(.94), under)).mul(sh).mul(smoothstep(-.02, .06, U.sunDir.y)).toVar();
    If(under.greaterThan(.5), () => { sunE.mulAssign(causticAt(P, z)); sunE.mulAssign(hullShade(P, z)); });
    const nl = dot(N, L), dif = clamp(nl.add(wrap).div(wrap.add(1)), 0, 1), back = clamp(nl.negate().add(.3).div(1.3), 0, 1).mul(trans);
    // Ambient: two-lobe irradiance from the radiance field plus light bounced off the seabed.
    const up = envRadiance(vec3(0, 1, 0), depth), dn = envRadiance(vec3(0, -1, 0), depth), hz = envRadiance(vec3(1, .05, 0), depth);
    const w = N.y.mul(.5).add(.5), amb = mix(mix(dn, hz, smoothstep(0, .5, w)), up, smoothstep(.35, 1, w)).mul(ao).mul(mix(float(1), float(1).sub(beam.mul(.25)), under)).toVar();
    if (o.fill) amb.addAssign(up.mul(o.fill).mul(smoothstep(.85, 0, w)).mul(ao).mul(under)); /* light scattered back up onto pale bellies */
    const col = alb.mul(sunE.mul(.66).mul(dif.add(back)).add(amb)).toVar();
    col.addAssign(alb.mul(trans).mul(up).mul(.35).mul(ao));
    // Specular: sun lobe + reflected radiance field with roughness-aware Fresnel.
    const H = normalize(L.add(V)), nh = clamp(dot(N, H), 0, 1), nv = clamp(dot(N, V), .02, 1), a = max(rough.mul(rough), .012);
    const Fr = spec.add(max(vec3(float(1).sub(rough)), spec).sub(spec).mul(pow(float(1).sub(nv), 5)));
    col.addAssign(sunE.mul(ggx(nh, a)).mul(Fr).mul(clamp(nl, 0, 1)).mul(.55).min(vec3(14)));
    const Rv = reflect(V.negate(), N), refl = mix(envRadiance(Rv, depth), amb, rough.mul(rough));
    col.addAssign(refl.mul(Fr).mul(ao));
    // Local lamps with their own water path.
    Loop(PLN, ({ i }) => {
      const p = plights.pos.element(i), c = plights.col.element(i);
      If(p.w.greaterThan(0), () => { const d = p.xyz.sub(P), r = length(d), l = d.div(max(r, .01)), fo = smoothstep(p.w, 0, r).mul(coneOf(c.w, l)); col.addAssign(alb.mul(c.rgb).mul(clamp(dot(N, l).add(.25).div(1.25), 0, 1)).mul(fo).mul(exp(U.c.mul(r).mul(under).negate())).div(r.mul(r).mul(.06).add(1))); });
    });
    // Low-light shark vision: a faint colourless self-gain near the eye when ambient light has run out.
    const dc = length(cameraPosition.sub(P)); col.addAssign(dot(alb, vec3(.3, .5, .2)).mul(.75).add(.055).mul(mix(vec3(.5, .78, 1), alb.div(max(dot(alb, vec3(.3, .5, .2)), .02)), .3)).mul(U.scoto).mul(exp(dc.mul(-.052))).mul(nv.mul(.85).add(.15)).mul(ao));
    if (o.emissive) col.addAssign(o.emissive);
    if (o.bio) { const ring = fract(dc.mul(.03).sub(U.time.mul(.9))); col.addAssign(vec3(.15, .75, 1).mul(U.sense).mul(pow(float(1).sub(nv), 2).mul(1.4).add(pow(ring, 6).mul(.5)).add(.08)).mul(o.bio)); } // electroreception
    If(U.echoK.greaterThan(.004), () => { const q = U.echo.w.sub(length(P.sub(U.echo.xyz))).toVar(); If(q.greaterThan(0).and(under.greaterThan(.5)), () => { /* echolocation: the wave draws edges as it passes and they fade behind it. It is sound, so the water does not swallow it: the fog that follows is undone */
      const edge = pow(float(1).sub(nv), 2), tail = exp(q.mul(-.0075)), front = exp(q.mul(-.18)), rock = vec3(.10, .46, .62).mul(tail.mul(edge.mul(.26).add(.040)).add(front.mul(.20))); let e = rock; if (o.bio) e = mix(rock.mul(0), vec3(1, .66, .26).mul(tail.mul(edge.mul(1.1).add(.34)).add(front.mul(.8))).mul(mix(float(1), smoothstep(10, 55, dc), U.echoD)), o.bio); /* by day what is close can be seen anyway */ col.addAssign(e.mul(U.echoK).mul(exp(min(U.c.mul(dc), vec3(38))))); }); });
    return col;
  });
  return f();
};

// Per-pixel fog that knows how much of the view ray is under water, including the split view at the waterline.
export const pixelUnder = Fn(([dir]) => { const q = dir.mul(U.lens.w); return step(cameraPosition.y.add(q.y), U.lens.x.add(q.x.mul(U.lens.y)).add(q.z.mul(U.lens.z))); });
export const fogTerms = Fn(([P]) => { // returns vec4(startDepth, waterLength, airLength, under)
  const d = P.sub(cameraPosition), len = max(length(d), .001), dir = d.div(len), cu = pixelUnder(dir), fu = step(P.y, .02);
  const cy = cameraPosition.y, yc = min(cy, -.001), up = clamp(yc.negate().div(max(dir.y, 1e-4)), 0, len);
  const both = select(cu.greaterThan(.5), select(fu.greaterThan(.5), len, min(up, len)), select(fu.greaterThan(.5), len.mul(clamp(P.y.negate().div(max(cy.sub(P.y), .001)), 0, 1)), float(0)));
  return vec4(select(cu.greaterThan(.5), max(cy.negate(), 0), float(0)), both, len.sub(both), cu);
});
export const applyFog = Fn(([col, P]) => {
  const t = fogTerms(P).toVar(), dir = normalize(P.sub(cameraPosition)), c = col.toVar();
  If(t.y.greaterThan(.001), () => { c.assign(c.mul(exp(U.c.mul(t.y).negate())).add(inscatter(dir, t.x, t.y))); });
  const hz = float(1).sub(exp(t.z.mul(U.hazeK).negate())); c.assign(mix(c, U.haze, hz.mul(float(1).sub(t.w))));
  return c;
});
export const waterFog = Fn(() => vec4(applyFog(output.rgb, positionWorld), output.a))();

// Small tileable multi-purpose noise: R soft fbm, G fine fbm, B cellular, A white.
export function makeNoiseTexture(S = 256) {
  const d = new Uint8Array(S * S * 4), per = (seed, f) => { const g = new Float32Array(f * f); let a = seed; for (let i = 0; i < f * f; i++) { a = Math.imul(a ^ a >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; g[i] = ((a ^ a >>> 12) >>> 0) / 4294967296; } return (x, y) => { x *= f; y *= f; const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), h = (i, j) => g[(j % f) * f + i % f]; return (h(X, Y) * (1 - s) + h(X + 1, Y) * s) * (1 - t) + (h(X, Y + 1) * (1 - s) + h(X + 1, Y + 1) * s) * t; }; };
  const fb = (seed, f, o) => { const n = Array.from({ length: o }, (_, i) => per(seed + i * 77, f << i)); return (x, y) => { let s = 0, a = .5, w = 0; for (const q of n) { s += a * q(x, y); w += a; a *= .55; } return s / w; }; };
  const A = fb(11, 4, 6), B = fb(91, 16, 4), C = 9, pts = []; let r = 5; const R = () => (r = Math.imul(r ^ r >>> 15, 0x85ebca6b) + 0x3c6ef372 | 0, ((r ^ r >>> 13) >>> 0) / 4294967296);
  for (let i = 0; i < C * C; i++) pts.push(R(), R());
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    const u = x / S, v = y / S, cx = Math.floor(u * C), cy = Math.floor(v * C); let m = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = (((cy + j + C) % C) * C + (cx + i + C) % C) * 2, dx = cx + i + pts[q] - u * C, dy = cy + j + pts[q + 1] - v * C; m = Math.min(m, dx * dx + dy * dy); }
    d[k] = Math.min(255, Math.max(0, (A(u, v) - .5) * 1.9 * 255 + 128)); d[k + 1] = Math.min(255, Math.max(0, (B(u, v) - .5) * 1.9 * 255 + 128)); d[k + 2] = Math.min(255, Math.sqrt(m) * 230); d[k + 3] = R() * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
