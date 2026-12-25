// Small things an octopus gets its arms into: a crab trap with its rope and buoy, and shells for the front of a den.
import { Build } from './build.js';
const { sin, cos, PI, abs } = Math, NET = 11, FRAME = [.16, .15, .14], TWINE = [.09, .20, .17], ROPE = [.46, .40, .26], CRAB = [.34, .11, .05], PALE = [.62, .44, .30], RED = [.74, .16, .05];
export const POT = { x: .46, y: .37, z: .27 };
export function potGeo() {
  const b = new Build(5, 1), { x: X, y: Y, z: Z } = POT, arch = (x, k = 1) => Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI; return [x, sin(a) ** .8 * Y * k + .02, -cos(a) * Z * k]; }); for (const x of [-X, -X / 3, X / 3, X]) b.tube(arch(x), .011, FRAME, 5, 7);
  for (const z of [-Z, 0, Z]) b.tube([[-X, .02, z], [X, .02, z]], z ? .016 : .010, FRAME, 5, 7); for (const x of [-X, X]) b.tube([[x, .02, -Z], [x, .02, Z]], .014, FRAME, 5, 7); b.tube([[-X, Y + .02, 0], [X, Y + .02, 0]], .010, FRAME, 5, 7);
  b.grid(14, 16, (u, v) => { const a = v * PI; return [(u * 2 - 1) * X, sin(a) ** .8 * Y + .02, -cos(a) * Z]; }, TWINE, NET, { uv: (u, v) => [u * X * 1.5, v * .62] }); for (const s of [-1, 1]) b.grid(14, 6, (u, v) => { const a = u * PI, r = .32 + .68 * v; return [s * (X - (1 - v) * .15), .02 + Y * .42 * (1 - v) * .9 + sin(a) ** .8 * Y * r * (.62 + .38 * v), -cos(a) * Z * r]; }, TWINE, NET, { uv: (u, v) => [u * .6, v * .2] }); // a funnel at each end: easy in, hard out
  for (const s of [-1, 1]) b.put(() => b.ring(.085, .007, FRAME, 5, 18, 6), { x: s * (X - .15), y: .19, ry: PI / 2 }); for (const x of [-.2, .2]) b.put(() => b.lathe([[0, -.13], [.03, -.13], [.03, .13], [0, .13]], [.13, .13, .14], 5, 10), { x, y: .03, z: .12, rx: PI / 2 }); b.ao(.1, .25, 8); return b.done();
}
/** An edible crab, 24 cm across, looking along +z. */
export function crabGeo() {
  const b = new Build(5, 1), W = .12, top = (u, v) => { const a = u * 2 * PI, r = sin(v * PI / 2) ** .8, w = 1 + .05 * abs(sin(a * 9)) * r; return [cos(a) * W * r * w, .055 + .042 * cos(v * PI / 2), (sin(a) * .078 + (sin(a) > 0 ? .012 : 0)) * r * w]; }; b.grid(36, 8, top, CRAB, 0, { close: true }); b.grid(36, 4, (u, v) => { const p = top(u, 1 - v * .7); return [p[0], .055 - .035 * sin(v * PI / 2), p[2]]; }, PALE, 0, { close: true, flip: true });
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { const a = -.75 + i * .42; b.tube([[s * .09, .05, -.045 + i * .026], [s * .165, .085, sin(a) * .10], [s * .20, .035, sin(a) * .15], [s * .215, .004, sin(a) * .175]], .0095 - i * .0008, CRAB, 0, 7); } b.tube([[s * .085, .05, .055], [s * .15, .065, .095], [s * .125, .055, .145]], .016, CRAB, 0, 8); b.put(() => b.lathe([[0, -.045], [.022, -.035], [.031, -.005], [.022, .025], [.008, .055], [0, .06]], CRAB, 0, 12), { x: s * .10, y: .055, z: .172, rx: PI / 2, ry: -s * .5 }); b.tube([[s * .03, .07, .085], [s * .034, .092, .10]], .005, [.03, .02, .02], 0, 6); } b.ao(.05, .15, 8); return b.done();
}
/** A scallop shell of about 15 cm, lying face down. */
export function shellGeo() {
  const b = new Build(5, 1), f = (u, v, k) => { const a = (u - .5) * 2.5, rib = .5 + .5 * cos((u - .5) * 2 * PI * 9), r = v * (.15 + .006 * rib * v), d = (.034 * (1 - (v * 1.02 - .45) ** 2 * 2.2) + .0065 * rib * v) * k; return [sin(a) * r, .004 + d * v ** .35, cos(a) * r - .07]; }; b.grid(72, 10, (u, v) => f(u, v, 1), [.50, .19, .09], 0, { flip: true }); b.grid(54, 9, (u, v) => { const p = f(u, v, 1); return [p[0], p[1] - .004, p[2]]; }, [.70, .58, .50], 0); for (const s of [-1, 1]) b.grid(4, 3, (u, v) => [s * (.004 + u * .042), .010 - .004 * u, -.076 + v * .026 * (1 - u * .35)], [.46, .20, .11], 0, { flip: s > 0 }); b.ao(.02, .06, 6); return b.done();
}
/** One metre of rope along +y, and the buoy that floats at its end. */
export function ropeGeo() { const b = new Build(5, 1); b.tube([[0, 0, 0], [0, 1, 0]], .008, ROPE, 0, 7); return b.done(); }
export function buoyGeo() { const b = new Build(5, 1); b.lathe([[0, -.20], [.06, -.19], [.15, -.10], [.17, .02], [.14, .12], [.05, .19], [.012, .20], [.012, .62], [0, .62]], RED, 0, 18); b.put(() => b.lathe([[0, 0], [.045, .01], [.045, .10], [0, .11]], [.75, .72, .65], 0, 10), { y: .60 }); b.ao(.1, .3, 6); return b.done(); }
