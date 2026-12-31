// The plants of the 3D view as shapes: 1 high and about 1 wide, the foot in the origin, y up; garden3d.js gives each its size,
// place and colour. A part (leaf, fruit, wood) is one geometry, drawn as instances.
import * as THREE from 'three';
import { chance } from '../output/scene.js';

/** Several geometries as one, each with its own place. The colour of a point is its shade: darker low down and inside. */
function merge(parts, shade = 0.42) {
  const pos = [], nor = [], col = [];
  for (const [geo, ...how] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const f of how) f(g);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
  }
  for (let i = 0; i < pos.length; i += 3) { const v = 1 - shade * (1 - Math.min(1, Math.max(0, pos[i + 1])) * 0.7 - Math.min(0.3, Math.hypot(pos[i], pos[i + 2]) * 0.6)); col.push(v, v, v); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const move = (x, y, z) => (g) => g.translate(x, y, z), size = (x, y = x, z = x) => (g) => g.scale(x, y, z), turn = (a) => (g) => g.rotateY(a), tip = (a) => (g) => g.rotateZ(a);
let light = false; // while a shape for a large field is made: fewer triangles
/** A leaf that rises from the foot and bends outward, with a fold along its middle: r far, h high at the bend, end at height e. */
function leaf(r, h, e, w) {
  const f = w * 0.16, P = [[0, 0, 0], [r * 0.45, h * 0.75, w / 2], [r * 0.45, h * 0.75 - f, 0], [r * 0.45, h * 0.75, -w / 2], [r * 0.8, h, w * 0.4], [r * 0.8, h - f, 0], [r * 0.8, h, -w * 0.4], [r, e, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute((light ? [0, 4, 6, 4, 7, 6] : [0, 1, 2, 0, 2, 3, 1, 4, 2, 4, 5, 2, 2, 5, 3, 5, 6, 3, 4, 7, 5, 5, 7, 6]).flatMap((i) => P[i]), 3)); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); // light falls through a leaf
  return g;
}
/** Small leaves on the outside of a ball of foliage; their light is that of the ball, so that it looks full and not splintered. */
function foliage(count, s, seed = 1) {
  const n = Math.round(count);
  const pos = [], nor = [], N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + seed; N.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const k = 0.9 + 0.22 * chance(i, seed), turned = chance(i, seed + 3) * 6.28;
    A.set(-N.z, 0.15, N.x).normalize(); B.crossVectors(N, A).normalize(); A.crossVectors(B, N);
    const u = A.clone().multiplyScalar(Math.cos(turned)).addScaledVector(B, Math.sin(turned)).addScaledVector(N, 0.45 * (chance(i, seed + 5) - 0.2)), v = N.clone().cross(u).normalize(), at = (p, q) => N.clone().multiplyScalar(k).addScaledVector(u, p * s).addScaledVector(v, q * s);
    for (const q of [at(-1, 0), at(0, -0.55), at(1, 0), at(-1, 0), at(1, 0), at(0, 0.55)]) { pos.push(q.x, q.y, q.z); nor.push(N.x, Math.max(-0.2, N.y), N.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const ball = (d = 0) => (light && !d ? new THREE.OctahedronGeometry(1) : new THREE.IcosahedronGeometry(1, light ? 0 : d));
const ring = (n, f, off = 0) => Array.from({ length: n }, (_, i) => f((Math.PI * 2 * (i + off)) / n, i));
const around = (a, r, y) => move(Math.cos(a) * r, y, Math.sin(a) * r);
const leaves = (n, r, h, e, w, off) => ring(n, (a, i) => [leaf(r * (0.85 + 0.15 * (i % 2)), h * (0.85 + 0.15 * ((i + 1) % 2)), e, w), turn(a)], off);
const stem = (r, h) => [new THREE.CylinderGeometry(r * 0.7, r, h, 5), move(0, h / 2, 0)];
const blob = (a, r, y, s, t = s) => [ball(1), size(s, t, s), around(a, r, y)];
/** A ball of foliage: a core with n leaves of size l on it. */
const tuft = (n, l, a, r, y, s, t = s) => [[ball(1), size(s * 0.8, t * 0.8, s * 0.8), around(a, r, y)], [foliage(n, l, a + y), size(s, t, s), around(a, r, y)]];

/** shape → { leaf, fruit, wood }, made at first use; d: the share of the leaves, less in a large field. */
const SHAPES = {
  rosette: () => ({ leaf: [...leaves(7, 0.5, 0.75, 0.45, 0.3), ...leaves(5, 0.28, 1, 0.9, 0.22, 0.4)], fruit: [...ring(6, (a) => [new THREE.CylinderGeometry(0.02, 0.03, 0.5, 4), move(0, 0.25, 0), tip(-0.45), turn(a)]), [ball(), size(0.12, 0.1, 0.12), move(0, 0.04, 0)]] }),
  head: () => ({ leaf: [...leaves(8, 0.5, 0.6, 0.5, 0.36), ...leaves(6, 0.36, 0.85, 0.8, 0.32, 0.5)], fruit: [[ball(1), size(0.27, 0.36, 0.27), move(0, 0.5, 0)]] }),
  blades: () => ({ leaf: [...ring(4, (a) => [new THREE.ConeGeometry(0.07, 0.95, 4), move(0, 0.47, 0), tip(-0.28), turn(a)]), [new THREE.ConeGeometry(0.08, 1, 4), move(0, 0.5, 0)]], fruit: [[ball(), size(0.2, 0.09, 0.2), move(0, 0.03, 0)]] }),
  feather: () => ({ leaf: [...leaves(6, 0.5, 0.85, 0.7, 0.13), ...leaves(5, 0.3, 1, 0.95, 0.12, 0.5), blob(0, 0, 0.6, 0.2, 0.25)], fruit: [[new THREE.ConeGeometry(0.12, 0.2, 5), move(0, 0.05, 0)], ...ring(5, (a) => [ball(), size(0.09, 0.03, 0.09), around(a, 0.2, 0.98)])] }),
  bush: (d) => ({ leaf: [...ring(5, (a, i) => tuft(26 * d, 0.3, a, 0.25, 0.42 + 0.08 * (i % 2), 0.27, 0.32)).flat(), ...tuft(30 * d, 0.3, 0, 0, 0.7, 0.28, 0.3)], fruit: ring(7, (a, i) => [ball(), size(0.055, 0.075, 0.055), around(a, 0.42, 0.35 + 0.35 * ((i * 0.37) % 1))]) }),
  berry: (d) => ({ wood: ring(6, (a) => [new THREE.CylinderGeometry(0.012, 0.02, 0.85, 4), move(0, 0.42, 0), tip(-0.32), turn(a)]), leaf: [...ring(6, (a, i) => tuft(26 * d, 0.32, a, 0.27, 0.5 + 0.14 * (i % 2), 0.22, 0.2)).flat(), ...ring(3, (a) => tuft(24 * d, 0.32, a, 0.13, 0.82, 0.2, 0.18)).flat()], fruit: ring(16, (a, i) => [ball(), size(0.03), around(a * 3, 0.3 + 0.17 * ((i * 0.61) % 1), 0.35 + 0.5 * ((i * 0.37) % 1))]) }),
  vine: (d) => ({ wood: [[new THREE.CylinderGeometry(0.025, 0.025, 1.05, 4), move(0, 0.52, 0)]], leaf: ring(13, (a, i) => tuft(22 * d, 0.5, a * 5, 0.13, 0.1 + i * 0.07, 0.25 - 0.006 * i, 0.075)).flat(), fruit: ring(10, (a, i) => [ball(1), size(0.08, 0.019, 0.08), around(a * 3, 0.36, 0.14 + i * 0.07)]) }),
  sprawl: () => ({ leaf: [...ring(8, (a, i) => [lobed(0.21), tip(-0.25), move(0.34, 0.62 + 0.25 * (i % 2), 0), turn(a)]), ...leaves(8, 0.36, 0.72, 0.8, 0.05), ...ring(4, (a) => [lobed(0.19), turn(a), around(a, 0.12, 0.9)], 0.5)], fruit: ring(3, (a) => [ball(1), size(0.12, 0.25, 0.12), around(a, 0.36, 0.22)], 0.3) }),
  corn: () => ({ leaf: [stem(0.05, 0.95), ...ring(8, (a, i) => [leaf(0.5, 0.2, 0.06, 0.09), move(0, 0.12 + i * 0.09, 0), turn(a * 3)]), ...ring(3, (a) => [new THREE.ConeGeometry(0.02, 0.16, 3), move(0, 0.98, 0), tip(-0.12), turn(a)])], fruit: ring(2, (a) => [ball(), size(0.055, 0.09, 0.055), around(a, 0.09, 0.5 + a * 0.02)]) }),
  sunflower: () => ({ leaf: [stem(0.035, 0.95), ...ring(7, (a, i) => [leaf(0.42, 0.08, 0.02, 0.2), move(0, 0.2 + i * 0.09, 0), turn(a * 3)])], fruit: [[new THREE.CylinderGeometry(0.3, 0.26, 0.03, 12), (g) => g.rotateX(1.15), move(0, 0.94, 0.05)]], wood: [[new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10), (g) => g.rotateX(1.15), move(0, 0.945, 0.062)]] }),
  grain: () => ({ leaf: [...ring(7, (a, i) => [new THREE.ConeGeometry(0.035, 0.9, 3), move(0, 0.45, 0), tip(-0.1 - 0.05 * (i % 3)), move(0.16 * (i % 3), 0, 0), turn(a)])], fruit: ring(7, (a, i) => [new THREE.ConeGeometry(0.06, 0.24, 4), move(0, 0.9, 0), tip(-0.1 - 0.05 * (i % 3)), move(0.16 * (i % 3), 0, 0), turn(a)]) }),
  flower: () => ({ leaf: [...ring(5, (a, i) => [new THREE.ConeGeometry(0.16, 0.85, 4), move(0, 0.42, 0), tip(-0.18), move(0.1 * (i % 2), 0, 0), turn(a)])], fruit: [...ring(6, (a, i) => [ball(), size(0.13, 0.1, 0.13), around(a, 0.26, 0.82 + 0.1 * (i % 2))]), [ball(), size(0.14, 0.12, 0.14), move(0, 0.97, 0)]] }),
  tree: (d) => ({ wood: [[new THREE.CylinderGeometry(0.035, 0.055, 0.5, 7), move(0, 0.25, 0)], ...ring(5, (a) => [new THREE.CylinderGeometry(0.01, 0.025, 0.5, 5), move(0, 0.25, 0), tip(-0.75), move(0, 0.35, 0), turn(a)]), ...ring(4, (a) => [new THREE.CylinderGeometry(0.008, 0.02, 0.5, 5), move(0, 0.25, 0), tip(-0.35), move(0, 0.45, 0), turn(a)], 0.5)],
    leaf: [...ring(7, (a, i) => tuft(100 * d, 0.24 / Math.sqrt(d), a, 0.26, 0.55 + 0.08 * (i % 2), 0.2, 0.16)).flat(), ...ring(5, (a, i) => tuft(90 * d, 0.24 / Math.sqrt(d), a, 0.16, 0.74 + 0.05 * (i % 2), 0.2, 0.15), 0.5).flat(), ...tuft(90 * d, 0.24 / Math.sqrt(d), 0, 0, 0.87, 0.18, 0.12)],
    fruit: ring(26, (a, i) => [ball(), size(0.022), around(a * 5, 0.34 + 0.13 * ((i * 0.61) % 1), 0.45 + 0.4 * ((i * 0.37) % 1))]) }),
};
// pumpkins and melons: the leaves of a sprawling plant, with ribbed fruit on the ground
SHAPES.gourd = () => ({ leaf: SHAPES.sprawl().leaf, fruit: ring(2, (a) => [ribbed(), size(0.2, 0.42, 0.2), around(a, 0.4, 0.38)], 0.3) });
// cucumbers and pods hang long
SHAPES.hanging = (d) => ({ ...SHAPES.vine(d), fruit: ring(12, (a, i) => [ball(1), size(0.05, 0.045, 0.05), around(a * 3, 0.36, 0.14 + i * 0.062)]) });
/** A leaf as a hand with five lobes, a little hollow, lying at the top of its stalk. */
function lobed(r) {
  const n = light ? 7 : 15, pos = [], P = (i) => { const a = (i / n) * Math.PI * 2, k = r * (0.8 + 0.2 * Math.cos(a * 5)) * (Math.abs(a - Math.PI) < 0.3 ? 0.55 : 1); return [Math.cos(a) * k, 0.05 * Math.cos(a * 5) + 0.06, Math.sin(a) * k]; };
  for (let i = 0; i < n; i++) pos.push(0, 0, 0, ...P(i + 1), ...P(i));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function ribbed() { const g = new THREE.SphereGeometry(1, light ? 8 : 20, light ? 5 : 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 - 0.09 * Math.abs(Math.cos(Math.atan2(z, x) * 5)); p.setXYZ(i, x * k, p.getY(i), z * k); } g.computeVertexNormals(); return g; }
// trees far off: a few balls of foliage, or a spruce of cones; there are hundreds
const crown = (x, y, z, s, t = s) => [ball(1), (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.86 + 0.28 * chance(Math.round(p.getX(i) * 9) + Math.round(p.getZ(i) * 9) * 7, Math.round(p.getY(i) * 9)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } }, size(s, t, s), move(x, y, z)];
const far = (x, y, z, s, t = s) => [crown(x, y, z, s * 0.88, t * 0.88), [foliage(34, 0.42, x * 9 + y), size(s, t, s), move(x, y, z)]];
SHAPES.fartree = () => ({ wood: [[new THREE.CylinderGeometry(0.03, 0.05, 0.6, 5), move(0, 0.3, 0)], ...ring(4, (a) => [new THREE.CylinderGeometry(0.006, 0.02, 0.5, 4), move(0, 0.25, 0), tip(-0.5), move(0, 0.4, 0), turn(a)])], leaf: [far(0, 0.6, 0, 0.36, 0.3), far(0.2, 0.52, 0.1, 0.25, 0.2), far(-0.2, 0.55, 0.12, 0.25, 0.21), far(0.02, 0.5, -0.22, 0.25, 0.2), far(0.04, 0.82, 0, 0.23, 0.18)].flat() });
SHAPES.spruce = () => ({ leaf: [0, 1, 2, 3, 4].map((i) => [new THREE.ConeGeometry(0.24 - i * 0.041, 0.36 - i * 0.02, 8, 1), move(0, 0.24 + i * 0.165, 0), turn(i)]) });
SHAPES.clump = (d) => ({ leaf: tuft(150 * d, 0.16, 0, 0, 0, 1) });                                                             // a stretch of hedge
SHAPES.grass = () => ({ leaf: ring(5, (a, i) => [new THREE.ConeGeometry(0.07, 0.7 + 0.3 * (i % 2), 3, 1, true), move(0, 0.4, 0), tip(-0.25 - 0.1 * (i % 3)), turn(a), (g) => { const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, 0); }]) });
const made = new Map();
/** The geometries of a shape; `many`: with fewer leaves, for a field with thousands of them. */
export function shapeOf(name, many = false) {
  const key = `${name}${many ? ' many' : ''}`; light = many;
  if (!made.has(key)) made.set(key, Object.fromEntries(Object.entries(SHAPES[name](many ? 0.4 : 1)).map(([k, parts]) => [k, merge(parts, name === 'grass' ? 0.25 : k === 'leaf' ? 0.5 : 0.15)])));
  return made.get(key);
}
