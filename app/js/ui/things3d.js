// What the user draws, in 3D: beds, greenhouses, houses, hedges, water and hens, each as a list of meshes round the middle of its place, with
// the long side along x where the shape asks for it (LONG). Metres, y up.
import * as THREE from 'three';
import { groundOf, chance } from '../output/scene.js';
import { OBJECTS } from '../core/model.js';
import { M, box, face, bar } from './surfaces3d.js';
import { shapeOf } from './plants3d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ball = (d = 0) => new THREE.IcosahedronGeometry(1, d);
/** A slab of soil, under snow in winter. */
const soil = (w, h, d, snow) => { const o = box(w, h, d, M.soil); if (!snow) return o; const g = new THREE.Group(); g.add(o, box(w * 0.995, 0.04, d * 0.995, M.snow, 0, h - 0.005)); return g; };
/** Walls and a pitched roof; the ridge along x, L long and W wide. */
function gabled(L, W, eaves, top, wall, roof, over = 0) {
  const l = L / 2, w = W / 2, drop = ((top - eaves) / w) * over;
  return [
    face([[-l, 0, -w], [l, 0, -w], [l, eaves, -w], [-l, eaves, -w]], wall), face([[-l, 0, w], [l, 0, w], [l, eaves, w], [-l, eaves, w]], wall),
    ...[-l, l].map((x) => face([[x, 0, -w], [x, 0, w], [x, eaves, w], [x, top, 0], [x, eaves, -w]], wall)),
    ...[-1, 1].map((s) => face([[-l - over, top + 0.02, 0], [l + over, top + 0.02, 0], [l + over, eaves - drop + 0.02, s * (w + over)], [-l - over, eaves - drop + 0.02, s * (w + over)]], roof)),
  ];
}
const roofOf = (o, W) => { const top = o.height ?? OBJECTS.building.height; return { top, e: Math.max(top * 0.35, top - W * 0.42) }; };
/** Where the smoke of a house comes out, from its middle (x along the ridge), or null for a low shed. */
export function chimneyOf(o) { const L = Math.max(o.w, o.h), { top, e } = roofOf(o, Math.min(o.w, o.h)); return e > 2 ? [L * 0.225, top + 0.65, 0] : null; }
export const LONG = new Set(['building', 'greenhouse', 'tunnel', 'coop', 'compost', 'frame']);

export const BUILD = {
  bed(o, L, W, snow) {
    const h = groundOf(o), t = o.raised ? 0.06 : 0.035, out = [soil(o.w - t, h, o.h - t, snow)];
    for (const s of [-1, 1]) out.push(box(o.w, h + 0.03, t, M.wood, 0, 0, s * (o.h - t) / 2), box(t, h + 0.03, o.h - 2 * t, M.wood, s * (o.w - t) / 2));
    if (o.raised) for (const a of [-1, 1]) for (const b of [-1, 1]) out.push(box(0.09, h + 0.07, 0.09, M.dark, a * (o.w / 2 - t - 0.03), 0, b * (o.h / 2 - t - 0.03)));
    return out;
  },
  field: (o, L, W, snow) => [soil(o.w, groundOf(o), o.h, snow)],
  path: (o) => [box(o.w, 0.03, o.h, M.path)],
  lawn: () => [],
  frame(o, L, W) {
    const t = 0.04, lo = 0.28, hi = 0.45, l = L / 2, w = W / 2;
    return [soil(L - t, groundOf(o), W - t), box(L, lo, t, M.wood, 0, 0, w), box(L, hi, t, M.wood, 0, 0, -w), ...[-l, l].map((x) => face([[x, 0, -w], [x, 0, w], [x, lo, w], [x, hi, -w]], M.wood)), face([[-l, hi + 0.01, -w], [l, hi + 0.01, -w], [l, lo + 0.01, w], [-l, lo + 0.01, w]], M.glass), bar([0, hi, -w], [0, lo, w], 0.02, M.frame)];
  },
  greenhouse(o, L, W) {
    const e = 1.7, top = e + Math.min(1.1, W * 0.28), l = L / 2, w = W / 2, out = gabled(L, W, e, top, M.glass, M.glass), k = Math.max(2, Math.round(L / 1));
    for (let i = 0; i <= k; i++) { const x = -l + (L * i) / k; for (const s of [-1, 1]) out.push(bar([x, 0, s * w], [x, e, s * w], 0.02, M.frame), bar([x, e, s * w], [x, top, 0], 0.02, M.frame)); }
    out.push(bar([-l, top, 0], [l, top, 0], 0.03, M.frame));
    for (const s of [-1, 1]) out.push(bar([-l, e, s * w], [l, e, s * w], 0.03, M.frame), box(L + 0.1, 0.16, 0.12, M.plinth, 0, 0, s * w), box(0.12, 0.16, W, M.plinth, s * l));
    for (const z of [-0.45, 0.45]) out.push(bar([l + 0.01, 0, z], [l + 0.01, 1.9, z], 0.028, M.frame)); // the door
    out.push(bar([l + 0.01, 1.9, -0.45], [l + 0.01, 1.9, 0.45], 0.028, M.frame), bar([l + 0.01, 0.95, -0.45], [l + 0.01, 0.95, 0.45], 0.02, M.frame), box(0.03, 0.12, 0.03, M.dark, l + 0.04, 0.95, 0.36));
    for (const z of [-w, w]) out.push(bar([-l, 0.9, z], [l, 0.9, z], 0.012, M.frame));
    return out;
  },
  tunnel(o, L, W) {
    const high = Math.min(2.6, W * 0.55), l = L / 2, n = 12, arc = Array.from({ length: n + 1 }, (_, i) => [Math.cos((Math.PI * i) / n) * W / 2, Math.sin((Math.PI * i) / n) ** 0.8 * high]), out = [];
    for (let i = 0; i < n; i++) out.push(face([[-l, arc[i][1], arc[i][0]], [l, arc[i][1], arc[i][0]], [l, arc[i + 1][1], arc[i + 1][0]], [-l, arc[i + 1][1], arc[i + 1][0]]], M.foil));
    for (const x of [-l, l]) out.push(face(arc.map(([z, y]) => [x, y, z]), M.foil));
    const k = Math.max(2, Math.round(L / 2));
    for (let j = 0; j <= k; j++) for (let i = 0; i < n; i++) { const x = -l + (L * j) / k; out.push(bar([x, arc[i][1], arc[i][0]], [x, arc[i + 1][1], arc[i + 1][0]], 0.02, M.frame)); }
    return out;
  },
  building(o, L, W, snow, country) {
    const { top, e } = roofOf(o, W), over = Math.min(0.35, W * 0.1), wood = country === 'se', out = gabled(L, W, e, top, wood ? M.falu : M.brick, snow ? M.snow : M.roof, over), w = W / 2, l = L / 2;
    const door = Math.min(2, e * 0.85), window = (x, y, z, s) => { out.push(box(1.1, 1.1, 0.06, M.trim, x, y, z), box(0.94, 0.94, 0.09, M.window, x, y + 0.08, z), box(0.05, 0.94, 0.11, M.trim, x, y + 0.08, z), box(0.94, 0.05, 0.11, M.trim, x, y + 0.6, z), box(1.24, 0.05, 0.14, M.trim, x, y - 0.05, z + s * 0.05)); };
    out.push(box(L + 0.06, 0.28, W + 0.06, M.plinth), box(1.1, door + 0.08, 0.07, M.trim, 0, 0, w), box(0.92, door, 0.1, M.door, 0, 0, w), box(0.03, 0.12, 0.08, M.trim, 0.35, door * 0.5, w + 0.06), box(1.3, 0.14, 0.7, M.plinth, 0, 0, w + 0.38));
    for (const s of [-1, 1]) for (let x = 1.9; x < l - 0.7; x += 2) for (const z of [-w, w]) if (e > 1.6) window(s * x, e * 0.42, z, Math.sign(z));
    for (const x of [-l, l]) for (const z of [-w, w]) if (wood) out.push(box(0.16, e, 0.16, M.trim, x, 0, z));
    const drop = ((top - e) / w) * over; // the boards along the gables and the gutters
    for (const x of [-l - over, l + over]) for (const z of [-1, 1]) out.push(face([[x, top + 0.03, 0], [x, e - drop + 0.03, z * (w + over)], [x, e - drop - 0.15, z * (w + over)], [x, top - 0.17, 0]], M.trim));
    for (const z of [-1, 1]) out.push(bar([-l - over, e - drop, z * (w + over + 0.05)], [l + over, e - drop, z * (w + over + 0.05)], 0.055, M.frame));
    if (e > 2) out.push(box(0.55, 0.9, 0.55, wood ? M.plinth : M.brick, l * 0.45, top - 0.35, 0), box(0.68, 0.09, 0.68, M.plinth, l * 0.45, top + 0.55, 0));
    return out;
  },
  hedge(o) {
    const h = o.height ?? OBJECTS.hedge.height, x = o.w >= o.h, L = Math.max(o.w, o.h), W = Math.min(o.w, o.h);
    if (W < 0.25) { // a fence
      const k = Math.max(1, Math.round(L / 2)), out = [];
      for (let i = 0; i <= k; i++) { const a = -L / 2 + (L * i) / k; out.push(box(0.09, h, 0.09, M.dark, x ? a : 0, 0, x ? 0 : a)); }
      out.push(box(x ? L : 0.03, h * 0.9, x ? 0.03 : L, M.wood, 0, h * 0.05));
      return out;
    }
    const n = Math.min(120, Math.max(3, Math.round(L / Math.max(0.35, W * 0.5)))), g = new THREE.InstancedMesh(shapeOf('clump', n > 40).leaf, M.hedge, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = -L / 2 + (L * (i + 0.5)) / n; m.compose(V(x ? a : 0, h * 0.5, x ? 0 : a), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i * Math.PI), V(x ? (L / n) * 0.95 : W * 0.55, h * (0.5 + 0.05 * chance(i)), x ? W * 0.55 : (L / n) * 0.95)); g.setMatrixAt(i, m); }
    g.userData.shared = true;
    return [g];
  },
  compost(o, L, W) {
    const h = 0.9, out = [];
    for (let y = 0.05; y < h; y += 0.2) { for (const s of [-1, 1]) out.push(box(L, 0.13, 0.04, M.wood, 0, y, s * W / 2)); for (const x of [-L / 2, L / 2]) out.push(box(0.04, 0.13, W, M.wood, x, y)); }
    const heap = new THREE.Mesh(ball(2), M.compost); heap.scale.set(L * 0.48, 0.75, W * 0.46); return [...out, heap];
  },
  water(o) {
    const pond = Math.max(o.w, o.h) > 1.5, h = pond ? 0.05 : 0.95, make = (r, y, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y, 36), m); c.position.y = y / 2; c.scale.set(o.w, 1, o.h); return c; }, rim = [];
    if (pond) { const n = Math.min(60, Math.round((o.w + o.h) * 3.2)); for (let i = 0; i < n; i++) { const a = (Math.PI * 2 * i) / n, s = 0.13 + 0.12 * chance(i, 2), b = new THREE.Mesh(ball(), M.stone); b.position.set(Math.cos(a) * o.w * 0.485, 0.05, Math.sin(a) * o.h * 0.485); b.scale.set(s, s * 0.6, s * 0.9); b.rotation.y = i; rim.push(b); } } else for (const y of [0.2, 0.7]) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.503, 0.012, 5, 30), M.frame); c.rotation.x = Math.PI / 2; c.position.y = y; c.scale.set(o.w, o.h, 1); rim.push(c); }
    return [...rim, make(0.5, h, pond ? M.path : M.dark), make(pond ? 0.46 : 0.45, h + 0.012, M.water)];
  },
  coop(o, L, W, snow) {
    const top = o.height ?? OBJECTS.coop.height, l = Math.min(L * 0.5, 2.4), house = new THREE.Group(), out = [house];
    house.add(...gabled(l, W * 0.8, top * 0.62, top, M.falu, snow ? M.snow : M.roof, 0.12), box(0.35, 0.45, 0.06, M.dark, 0, 0.05, W * 0.4)); house.position.x = -L / 2 + l / 2;
    const x0 = -L / 2 + l + 0.05, x1 = L / 2, high = Math.min(1.1, top * 0.7); // the run: posts, rails and wire
    if (x1 - x0 > 0.8) for (const z of [-W / 2, W / 2]) { out.push(bar([x0, high, z], [x1, high, z], 0.025, M.dark), face([[x0, 0, z], [x1, 0, z], [x1, high, z], [x0, high, z]], M.wire)); const k = Math.max(1, Math.round((x1 - x0) / 1.5)); for (let i = 0; i <= k; i++) out.push(box(0.07, high, 0.07, M.dark, x0 + ((x1 - x0) * i) / k, 0, z)); }
    if (x1 - x0 > 0.8) out.push(bar([x1, high, -W / 2], [x1, high, W / 2], 0.025, M.dark), face([[x1, 0, -W / 2], [x1, 0, W / 2], [x1, high, W / 2], [x1, high, -W / 2]], M.wire));
    for (let i = 0; i < 3; i++) {
      const plume = i === 1 ? M.henBrown : M.hen, hen = new THREE.Group(), add = (g, m, x, y, s) => { const b = new THREE.Mesh(g, m); b.position.set(x, y, 0); b.scale.set(...s); hen.add(b); };
      add(ball(1), plume, 0, 0.22, [0.17, 0.13, 0.12]); add(ball(1), plume, 0.15, 0.38, [0.07, 0.08, 0.06]); add(ball(), M.comb, 0.16, 0.47, [0.04, 0.035, 0.015]); add(ball(), plume, -0.17, 0.32, [0.07, 0.11, 0.04]); add(new THREE.ConeGeometry(1, 1, 4), M.wood, 0.24, 0.37, [0.02, 0.05, 0.02]);
      hen.position.set(L * (0.08 + 0.17 * i), 0, W * (chance(i, 3) - 0.5) * 0.7); hen.rotation.y = hen.userData.turn = chance(i, 9) * 6; hen.userData.keep = true; out.push(hen);
    }
    return out;
  },
};
