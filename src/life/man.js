// The outline of a scuba diver, swimming with the head forwards: only for icons, plates and badges. The one in the water is drawn by world/people.js.
import * as THREE from 'three/webgpu';
const { hypot, atan2, cos, sin, PI } = Math;
// z forward, y up, r radius, all in body lengths; every part is the hull around two circles
const PARTS = [
  [.415, .035, .052, .400, .020, .048], [.448, .040, .026, .462, .036, .022], /* head and mask */ [.345, .010, .046, .300, .000, .060], [.310, .000, .064, .110, -.008, .066], [.110, -.008, .066, .010, -.008, .056],
  [.290, .092, .036, .060, .086, .038], [.320, .094, .018, .338, .096, .014], [.338, .096, .010, .400, .080, .008], [.400, .080, .008, .452, .008, .012], /* tank, valve and hose */
  [.010, -.010, .050, -.170, -.045, .036], [-.170, -.045, .034, -.330, .012, .023], [-.330, .012, .024, -.372, .022, .024], [-.372, .022, .020, -.545, .075, .011],
  [.010, -.006, .048, -.170, -.012, .036], [-.170, -.012, .034, -.320, -.070, .023], [-.320, -.070, .024, -.360, -.084, .024], [-.360, -.084, .020, -.520, -.158, .011],
  [.290, -.030, .030, .205, -.125, .025], [.205, -.125, .024, .345, -.150, .019], [.345, -.150, .021, .375, -.150, .021], [.380, -.146, .019, .452, -.138, .024],
];
export function man() {
  const P = [], I = []; for (const [z0, y0, r0, z1, y1, r1] of PARTS) { const a = atan2(y1 - y0, z1 - z0), l = hypot(y1 - y0, z1 - z0) || 1e-4, b = PI / 2 + Math.asin(Math.max(-1, Math.min(1, (r1 - r0) / l))), n = 7, at = P.length / 3; for (let i = 0; i <= n; i++) { const t = a + b + (2 * PI - 2 * b) * i / n; P.push(0, y0 + sin(t) * r0, z0 + cos(t) * r0); } for (let i = 0; i <= n; i++) { const t = a - b + 2 * b * i / n; P.push(0, y1 + sin(t) * r1, z1 + cos(t) * r1); } for (let i = 1; i < n * 2 + 1; i++) I.push(at, at + i, at + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
