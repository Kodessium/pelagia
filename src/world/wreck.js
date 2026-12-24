// Storm debris: crates, planks and drums, instanced.
import * as THREE from 'three/webgpu';
import { Fn, texture, vec3, vec4, float, normalWorld, positionLocal, normalize, instanceIndex } from 'three/tsl';
import { tex, lit } from './optics.js';
export class Wreck {
  constructor(scene) { const G = [new THREE.BoxGeometry(1, .8, 1.1), new THREE.BoxGeometry(.22, .06, 2.6), new THREE.CylinderGeometry(.32, .32, 1, 18)], col = [[.36, .25, .14], [.42, .31, .19], [.08, .2, .36]]; this.m = G.map((g, i) => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => { const n = texture(tex.noise, positionLocal.xz.add(positionLocal.yy).mul(.5)); return vec4(lit({ albedo: vec3(...col[i]).mul(n.g.mul(.9).add(.5)), N: normalize(normalWorld), rough: float(.8) }), 1); })(); const q = new THREE.InstancedMesh(g, m, 12); q.count = 0; q.frustumCulled = false; q.castShadow = true; scene.add(q); return q; }); this.o = new THREE.Object3D(); void instanceIndex; }
  draw(L, t) { for (const m of this.m) m.count = 0; for (const d of L) { const m = this.m[d.k]; if (m.count >= 12) continue; this.o.position.set(d.x, d.y, d.z); this.o.rotation.set(d.rx * t * .8, d.rz * 3, d.rz * t * .6); this.o.scale.setScalar(d.s); this.o.updateMatrix(); m.setMatrixAt(m.count++, this.o.matrix); } for (const m of this.m) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } }
}
