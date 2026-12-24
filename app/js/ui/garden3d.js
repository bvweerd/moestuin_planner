// The garden in 3D (three.js, app/vendor/three): loaded only when somebody opens it. output/scene.js says what stands
// where on a day; here it becomes triangles. Plants are drawn as instances, one mesh per shape and part, and the picture is
// only drawn again when something changes. To look at and to select: drawing and moving is done on the plan.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sceneOf, sunOn, groundOf, chance, mix } from '../output/scene.js';
import { OBJECTS } from '../core/model.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// --- shapes of plants: 1 high and about 1 wide, foot in the origin, y up -------------------------------------------------
/** Several geometries as one, each with its own place. */
function merge(parts) {
  const pos = [], nor = [];
  for (const [geo, ...how] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const f of how) f(g);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const move = (x, y, z) => (g) => g.translate(x, y, z), size = (x, y = x, z = x) => (g) => g.scale(x, y, z), turn = (a) => (g) => g.rotateY(a), tip = (a) => (g) => g.rotateZ(a);
/** A leaf that rises from the foot and bends outward: r far, h high at the bend, end at height e. */
function leaf(r, h, e, w) {
  const P = [[0, 0, 0], [r * 0.45, h * 0.75, w / 2], [r * 0.45, h * 0.75, -w / 2], [r * 0.8, h, w * 0.4], [r * 0.8, h, -w * 0.4], [r, e, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4].flatMap((i) => P[i]), 3)); g.computeVertexNormals();
  return g;
}
const ball = (d = 0) => new THREE.IcosahedronGeometry(1, d);
const ring = (n, f, off = 0) => Array.from({ length: n }, (_, i) => f((Math.PI * 2 * (i + off)) / n, i));
const around = (a, r, y) => move(Math.cos(a) * r, y, Math.sin(a) * r);
const leaves = (n, r, h, e, w, off) => ring(n, (a, i) => [leaf(r * (0.85 + 0.15 * (i % 2)), h * (0.85 + 0.15 * ((i + 1) % 2)), e, w), turn(a)], off);
const stem = (r, h) => [new THREE.CylinderGeometry(r * 0.7, r, h, 5), move(0, h / 2, 0)];
const blob = (a, r, y, s, t = s) => [ball(1), size(s, t, s), around(a, r, y)];

/** shape → { leaf, fruit, wood }, made at first use. */
const SHAPES = {
  rosette: () => ({ leaf: [...leaves(7, 0.5, 0.75, 0.45, 0.3), ...leaves(5, 0.28, 1, 0.9, 0.22, 0.4)], fruit: [...ring(6, (a) => [new THREE.CylinderGeometry(0.02, 0.03, 0.5, 4), move(0, 0.25, 0), tip(-0.45), turn(a)]), [ball(), size(0.12, 0.1, 0.12), move(0, 0.04, 0)]] }),
  head: () => ({ leaf: [...leaves(8, 0.5, 0.6, 0.5, 0.36), ...leaves(6, 0.36, 0.85, 0.8, 0.32, 0.5)], fruit: [[ball(1), size(0.27, 0.36, 0.27), move(0, 0.5, 0)]] }),
  blades: () => ({ leaf: [...ring(4, (a) => [new THREE.ConeGeometry(0.07, 0.95, 4), move(0, 0.47, 0), tip(-0.28), turn(a)]), [new THREE.ConeGeometry(0.08, 1, 4), move(0, 0.5, 0)]], fruit: [[ball(), size(0.2, 0.09, 0.2), move(0, 0.03, 0)]] }),
  feather: () => ({ leaf: [...leaves(6, 0.5, 0.85, 0.7, 0.13), ...leaves(5, 0.3, 1, 0.95, 0.12, 0.5), blob(0, 0, 0.6, 0.2, 0.25)], fruit: [[new THREE.ConeGeometry(0.12, 0.2, 5), move(0, 0.05, 0)], ...ring(5, (a) => [ball(), size(0.09, 0.03, 0.09), around(a, 0.2, 0.98)])] }),
  bush: () => ({ leaf: [...ring(5, (a, i) => blob(a, 0.25, 0.42 + 0.08 * (i % 2), 0.27, 0.32)), blob(0, 0, 0.7, 0.28, 0.3)], fruit: ring(7, (a, i) => [ball(), size(0.055, 0.075, 0.055), around(a, 0.42, 0.35 + 0.35 * ((i * 0.37) % 1))]) }),
  berry: () => ({ wood: ring(6, (a) => [new THREE.CylinderGeometry(0.012, 0.02, 0.85, 4), move(0, 0.42, 0), tip(-0.32), turn(a)]), leaf: [...ring(6, (a, i) => blob(a, 0.27, 0.5 + 0.14 * (i % 2), 0.22, 0.2)), ...ring(3, (a) => blob(a, 0.13, 0.82, 0.2, 0.18))], fruit: ring(16, (a, i) => [ball(), size(0.03), around(a * 3, 0.3 + 0.17 * ((i * 0.61) % 1), 0.35 + 0.5 * ((i * 0.37) % 1))]) }),
  vine: () => ({ wood: [[new THREE.CylinderGeometry(0.025, 0.025, 1.05, 4), move(0, 0.52, 0)]], leaf: ring(9, (a, i) => [ball(1), size(0.3, 0.085, 0.3), around(a * 2, 0.17, 0.12 + i * 0.105)]), fruit: ring(10, (a, i) => [ball(1), size(0.09, 0.028, 0.09), around(a * 3, 0.4, 0.18 + i * 0.07)]) }),
  sprawl: () => ({ leaf: [...ring(8, (a, i) => [new THREE.CircleGeometry(0.2, 6), (g) => g.rotateX(-Math.PI / 2 + 0.25), move(0.34, 0.7 + 0.25 * (i % 2), 0), turn(a)]), ...leaves(8, 0.36, 0.72, 0.8, 0.05), ...ring(4, (a) => [new THREE.CircleGeometry(0.19, 6), (g) => g.rotateX(-Math.PI / 2), around(a, 0.12, 1)], 0.5)], fruit: ring(3, (a) => [ball(1), size(0.12, 0.25, 0.12), around(a, 0.36, 0.22)], 0.3) }),
  corn: () => ({ leaf: [stem(0.05, 0.95), ...ring(8, (a, i) => [leaf(0.5, 0.2, 0.06, 0.09), move(0, 0.12 + i * 0.09, 0), turn(a * 3)]), ...ring(3, (a) => [new THREE.ConeGeometry(0.02, 0.16, 3), move(0, 0.98, 0), tip(-0.12), turn(a)])], fruit: ring(2, (a) => [ball(), size(0.055, 0.09, 0.055), around(a, 0.09, 0.5 + a * 0.02)]) }),
  sunflower: () => ({ leaf: [stem(0.035, 0.95), ...ring(7, (a, i) => [leaf(0.42, 0.08, 0.02, 0.2), move(0, 0.2 + i * 0.09, 0), turn(a * 3)])], fruit: [[new THREE.CylinderGeometry(0.3, 0.26, 0.03, 12), (g) => g.rotateX(1.15), move(0, 0.94, 0.05)]], wood: [[new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10), (g) => g.rotateX(1.15), move(0, 0.945, 0.062)]] }),
  grain: () => ({ leaf: [...ring(7, (a, i) => [new THREE.ConeGeometry(0.035, 0.9, 3), move(0, 0.45, 0), tip(-0.1 - 0.05 * (i % 3)), move(0.16 * (i % 3), 0, 0), turn(a)])], fruit: ring(7, (a, i) => [new THREE.ConeGeometry(0.06, 0.24, 4), move(0, 0.9, 0), tip(-0.1 - 0.05 * (i % 3)), move(0.16 * (i % 3), 0, 0), turn(a)]) }),
  flower: () => ({ leaf: [...ring(5, (a, i) => [new THREE.ConeGeometry(0.16, 0.85, 4), move(0, 0.42, 0), tip(-0.18), move(0.1 * (i % 2), 0, 0), turn(a)])], fruit: [...ring(6, (a, i) => [ball(), size(0.13, 0.1, 0.13), around(a, 0.26, 0.82 + 0.1 * (i % 2))]), [ball(), size(0.14, 0.12, 0.14), move(0, 0.97, 0)]] }),
  tree: () => ({ wood: [[new THREE.CylinderGeometry(0.035, 0.055, 0.5, 7), move(0, 0.25, 0)], ...ring(5, (a) => [new THREE.CylinderGeometry(0.01, 0.025, 0.5, 5), move(0, 0.25, 0), tip(-0.75), move(0, 0.35, 0), turn(a)]), ...ring(4, (a) => [new THREE.CylinderGeometry(0.008, 0.02, 0.5, 5), move(0, 0.25, 0), tip(-0.35), move(0, 0.45, 0), turn(a)], 0.5)],
    leaf: [...ring(6, (a, i) => blob(a, 0.27, 0.56 + 0.07 * (i % 2), 0.22, 0.18)), ...ring(4, (a) => blob(a, 0.15, 0.78, 0.22, 0.17), 0.5), blob(0, 0, 0.87, 0.18, 0.13)],
    fruit: ring(26, (a, i) => [ball(), size(0.022), around(a * 5, 0.34 + 0.13 * ((i * 0.61) % 1), 0.45 + 0.4 * ((i * 0.37) % 1))]) }),
};
const made = new Map();
function shapeOf(name) {
  if (!made.has(name)) made.set(name, Object.fromEntries(Object.entries(SHAPES[name]()).map(([k, parts]) => [k, merge(parts)])));
  return made.get(name);
}

/** Fine grain for grass and soil, so that a large surface is not one flat colour. */
function speckle(strength, lines = 0) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgb(0 0 0 / ${strength * chance(i, 5)})`; const r = 1 + 3 * chance(i, 6); x.fillRect(chance(i, 7) * 128, chance(i, 8) * 128, r, r + 2 * chance(i, 4)); }
  for (let i = 0; i < lines; i++) { x.fillStyle = 'rgb(0 0 0 / 0.16)'; x.fillRect(0, (i * 128) / lines, 128, 128 / lines / 2.4); }
  const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4;
  return m;
}
/** Let the grain repeat every `cell` metres on a surface of w × h. */
function tile(geo, w, h, cell) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / cell, (u.getY(i) * h) / cell); return geo; }

// --- the garden itself ----------------------------------------------------------------------------------------------------
const mat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...o });
const M = {
  soil: mat('#8f6845', { map: speckle(0.2, 5) }), wood: mat('#a57c4f'), dark: mat('#6b4c2f'), wall: mat('#efe6d6'), brick: mat('#b3705a'), roof: mat('#7d4a3d'), snow: mat('#f6f9fc'), path: mat('#cbbfa9'), glass: mat('#cfe8f1', { transparent: true, opacity: 0.22, depthWrite: false }),
  foil: mat('#eef5f4', { transparent: true, opacity: 0.34, depthWrite: false }), frame: mat('#e9eef0'), window: mat('#7fa3b8'), water: mat('#4f93bf'), hedge: mat('#3f7338', { flatShading: true }), compost: mat('#4e3a26', { flatShading: true }), fleece: mat('#ffffff', { transparent: true, opacity: 0.55, depthWrite: false }),
  hen: mat('#f4efe4', { flatShading: true }), comb: mat('#d5402f'), trunk: mat('#6f5339'),
};
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); return o; };
/** A slab of soil, under snow in winter. */
const soil = (w, h, d, snow) => { const o = box(w, h, d, M.soil); tile(o.geometry, w, d, 1.6); if (!snow) return o; const g = new THREE.Group(); g.add(o, box(w * 0.995, 0.04, d * 0.995, M.snow, 0, h - 0.005)); return g; };
/** A flat shape from corner points. */
function face(points, m) {
  const g = new THREE.BufferGeometry(), idx = [];
  for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}
function bar(a, b, r, m) {
  const A = V(...a), B = V(...b), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 5), m);
  o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), B.sub(A).normalize());
  return o;
}
/** Walls and a pitched roof; the ridge along x, L long and W wide. */
function gabled(L, W, eaves, top, wall, roof, over = 0) {
  const l = L / 2, w = W / 2, drop = ((top - eaves) / w) * over;
  return [
    face([[-l, 0, -w], [l, 0, -w], [l, eaves, -w], [-l, eaves, -w]], wall), face([[-l, 0, w], [l, 0, w], [l, eaves, w], [-l, eaves, w]], wall),
    ...[-l, l].map((x) => face([[x, 0, -w], [x, 0, w], [x, eaves, w], [x, top, 0], [x, eaves, -w]], wall)),
    ...[-1, 1].map((s) => face([[-l - over, top + 0.02, 0], [l + over, top + 0.02, 0], [l + over, eaves - drop + 0.02, s * (w + over)], [-l - over, eaves - drop + 0.02, s * (w + over)]], roof)),
  ];
}
const LONG = new Set(['building', 'greenhouse', 'tunnel', 'coop', 'compost', 'frame']);

const BUILD = {
  bed(o, L, W, snow) {
    const h = groundOf(o), t = o.raised ? 0.06 : 0.035, out = [soil(o.w - t, h, o.h - t, snow)];
    for (const s of [-1, 1]) out.push(box(o.w, h + 0.03, t, M.wood, 0, 0, s * (o.h - t) / 2), box(t, h + 0.03, o.h, M.wood, s * (o.w - t) / 2));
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
    for (const s of [-1, 1]) out.push(bar([-l, e, s * w], [l, e, s * w], 0.03, M.frame), box(L, 0.12, 0.05, M.frame, 0, 0, s * w));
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
  building(o, L, W, snow) {
    const top = o.height ?? OBJECTS.building.height, e = Math.max(top * 0.35, top - W * 0.42), out = gabled(L, W, e, top, M.wall, snow ? M.snow : M.roof, Math.min(0.35, W * 0.1)), w = W / 2;
    const door = Math.min(2, e * 0.85);
    out.push(box(0.95, door, 0.06, M.dark, 0, 0, w));
    for (const s of [-1, 1]) for (let x = 1.9; x < L / 2 - 0.7; x += 2) for (const z of [-w, w]) if (e > 1.6) out.push(box(1.06, 1.06, 0.05, M.frame, s * x, e * 0.45, z), box(0.9, 0.9, 0.08, M.window, s * x, e * 0.45 + 0.08, z));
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
    const n = Math.min(80, Math.max(2, Math.round(L / Math.max(0.5, W * 0.8)))), g = new THREE.InstancedMesh(ball(1), M.hedge, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = -L / 2 + (L * (i + 0.5)) / n; m.compose(V(x ? a : 0, h * 0.5, x ? 0 : a), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 2.1), V(x ? (L / n) * 0.75 : W * 0.55, h * (0.52 + 0.05 * chance(i)), x ? W * 0.55 : (L / n) * 0.75)); g.setMatrixAt(i, m); }
    return [g];
  },
  compost(o, L, W) {
    const h = 0.9, out = [];
    for (let y = 0.05; y < h; y += 0.2) { for (const s of [-1, 1]) out.push(box(L, 0.13, 0.04, M.wood, 0, y, s * W / 2)); for (const x of [-L / 2, L / 2]) out.push(box(0.04, 0.13, W, M.wood, x, y)); }
    const heap = new THREE.Mesh(ball(2), M.compost); heap.scale.set(L * 0.48, 0.75, W * 0.46); return [...out, heap];
  },
  water(o) {
    const pond = Math.max(o.w, o.h) > 1.5, h = pond ? 0.05 : 0.95, make = (r, y, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y, 28), m); c.position.y = y / 2; c.scale.set(o.w, 1, o.h); return c; };
    return [make(0.5, h, pond ? M.path : M.dark), make(pond ? 0.46 : 0.45, h + 0.012, M.water)];
  },
  coop(o, L, W, snow) {
    const top = o.height ?? OBJECTS.coop.height, l = Math.min(L * 0.5, 2.4), house = new THREE.Group(), out = [house];
    house.add(...gabled(l, W * 0.8, top * 0.62, top, M.brick, snow ? M.snow : M.dark, 0.12), box(0.35, 0.45, 0.06, M.dark, 0, 0.05, W * 0.4)); house.position.x = -L / 2 + l / 2;
    for (let i = 0; i < 3; i++) {
      const hen = new THREE.Group(), add = (g, m, x, y, s) => { const b = new THREE.Mesh(g, m); b.position.set(x, y, 0); b.scale.set(...s); hen.add(b); };
      add(ball(1), M.hen, 0, 0.22, [0.17, 0.13, 0.12]); add(ball(1), M.hen, 0.15, 0.38, [0.07, 0.08, 0.06]); add(ball(), M.comb, 0.16, 0.47, [0.04, 0.035, 0.015]); add(ball(), M.hen, -0.17, 0.32, [0.07, 0.11, 0.04]); add(new THREE.ConeGeometry(1, 1, 4), M.wood, 0.24, 0.37, [0.02, 0.05, 0.02]);
      hen.position.set(L * (0.08 + 0.17 * i), 0, W * (chance(i, 3) - 0.5) * 0.7); hen.rotation.y = chance(i, 9) * 6; out.push(hen);
    }
    return out;
  },
};

const dummy = new THREE.Object3D(), color = new THREE.Color();
export class Garden3d {
  constructor() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.dom = r.domElement; this.dom.id = 'canvas3d'; this.dom.tabIndex = 0;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);
    this.sky = new THREE.HemisphereLight('#dcecff', '#8a8468', 1.4); this.sun = new THREE.DirectionalLight('#fff4dc', 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    this.things = new THREE.Group(); this.plants = new THREE.Group(); this.marks = new THREE.Group(); this.labels = new THREE.Group();
    this.scene.add(this.sky, this.sun, this.sun.target, this.things, this.plants, this.marks, this.labels);
    this.controls = new OrbitControls(this.camera, this.dom);
    Object.assign(this.controls, { maxPolarAngle: Math.PI * 0.49, minDistance: 1, zoomToCursor: true });
    this.controls.addEventListener('change', () => this.redraw());
    this.dom.addEventListener('keydown', (e) => this.press(e));
    let from = null;
    this.dom.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
    this.dom.addEventListener('pointerup', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) this.onPick?.(this.at(e)); from = null; });
    this.watch = new ResizeObserver(() => this.resize());
    this.grain = speckle(0.075); this.leafMat = mat('#ffffff', { flatShading: true }); this.woodMat = mat('#7a5b3c');
  }
  /** Put the picture in this element (the screen is built anew after every change). */
  attach(el) { if (this.el !== el) { this.watch.disconnect(); this.el = el; el.prepend(this.dom); this.watch.observe(el); } this.resize(); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.redraw();
  }
  redraw() {
    this.frame ??= requestAnimationFrame(() => {
      this.frame = null;
      if (!this.dom.isConnected || !this.project) return;
      this.renderer.render(this.scene, this.camera); this.onView?.(Math.atan2(this.camera.position.x - this.controls.target.x, this.camera.position.z - this.controls.target.z)); this.after?.();
    });
  }
  fit() {
    const { w, h } = this.project.garden, r = Math.hypot(w, h), far = (r * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360) / Math.min(1, this.camera.aspect * 0.95);
    this.controls.target.set(w / 2, 0, h * 0.54); this.controls.maxDistance = r * 5;
    this.camera.position.set(w / 2 - far * 0.3, far * 0.31, h / 2 + far * 0.8); this.camera.near = r / 400; this.camera.far = r * 30; this.camera.updateProjectionMatrix();
    this.controls.update(); this.redraw();
  }
  zoom(f) { const t = this.controls.target; this.camera.position.sub(t).multiplyScalar(1 / f).add(t); this.controls.update(); this.redraw(); }
  press(e) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === '+' || e.key === '=') this.zoom(1.2); else if (e.key === '-') this.zoom(1 / 1.2); else if (e.key === '0') this.fit(); else if (!step) return;
    e.preventDefault();
    if (!step) return;
    const o = this.camera.position.clone().sub(this.controls.target), s = new THREE.Spherical().setFromVector3(o);
    s.theta += step[0] * 0.12; s.phi = Math.min(Math.PI * 0.49, Math.max(0.05, s.phi + step[1] * 0.08));
    this.camera.position.setFromSpherical(s).add(this.controls.target); this.controls.update(); this.redraw();
  }

  /** o: { climate, plan, day, hour, selected, numbers } */
  show(project, o) {
    const other = this.project?.id !== project.id;
    this.project = project;
    const s = sceneOf(project, o.climate, o.plan, o.day), key = JSON.stringify([project.id, project.objects, project.garden, s.season, project.background?.src?.length, project.background?.w, project.background?.x, project.background?.y]);
    if (key !== this.key) { this.key = key; this.build(project, s.season); }
    this.grow(s); this.light(sunOn(project, o.climate, o.day, o.hour), s.season); this.mark(project, s, o.selected);
    this.labels.visible = o.numbers;
    this.dom.dataset.plants = String(s.plants.length);
    if (other) this.fit(); else this.redraw();
  }
  clear(group) { group.traverse((x) => { if (x.isSprite) { x.material.map.dispose(); x.material.dispose(); } else if (x.geometry && !x.userData.shared) x.geometry.dispose(); x.dispose?.(); }); group.clear(); }

  build(project, season) {
    this.clear(this.things); this.clear(this.labels);
    this.lawnMat?.dispose(); this.around?.dispose();
    const { w, h } = project.garden, r = Math.hypot(w, h), grass = season.snow ? '#eef3f7' : mix('#a3a56c', '#7fae58', season.green), flat = (W, H, m, x, y, z) => { const p = new THREE.Mesh(tile(new THREE.PlaneGeometry(W, H), W, H, 2.5), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; this.things.add(p); return p; };
    const G = season.snow ? {} : { map: this.grain };
    this.lawnMat = mat(grass, G); this.around = mat(season.snow ? '#e3eaf0' : mix(grass, '#6f8f55', 0.45));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(r * 8, 48), this.around); ground.rotation.x = -Math.PI / 2; ground.position.set(w / 2, -0.03, h / 2); ground.receiveShadow = true; this.things.add(ground);
    flat(w, h, this.lawnMat, w / 2, 0, h / 2);
    // trees far off, so that the garden lies in a landscape
    const n = 46, far = [['wood', this.woodMat], ...(season.leaves === 'bare' ? [] : [['leaf', this.leafMat]])].map(([part, m]) => new THREE.InstancedMesh(shapeOf('tree')[part], m, n));
    for (let i = 0; i < n; i++) {
      const a = (i + chance(i, 1)) * ((Math.PI * 2) / n), d = r * (2 + 1.5 * chance(i, 2)), tall = Math.max(6, r * 0.16) * (0.7 + 0.7 * chance(i, 3));
      dummy.position.set(w / 2 + Math.cos(a) * d, -0.05, h / 2 + Math.sin(a) * d); dummy.rotation.set(0, i, 0); dummy.scale.set(tall * 0.95, tall, tall * 0.95); dummy.updateMatrix();
      for (const m of far) { m.setMatrixAt(i, dummy.matrix); if (m.material === this.leafMat) m.setColorAt(i, color.set(mix(season.leaves === 'autumn' ? '#c98636' : season.leaves === 'bud' ? '#a3bb68' : '#5b8f4a', '#3f6b3a', chance(i, 4) * 0.5))); }
    }
    for (const m of far) { m.frustumCulled = false; m.userData.shared = true; this.things.add(m); }
    const b = project.background;
    if (b && !season.snow) {
      const map = new THREE.TextureLoader().load(b.src, () => this.redraw()); map.colorSpace = THREE.SRGBColorSpace;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), new THREE.MeshLambertMaterial({ map, transparent: true, opacity: 0.85 })); p.rotation.x = -Math.PI / 2; p.position.set(b.x + b.w / 2, 0.004, b.y + b.h / 2); p.receiveShadow = true; this.things.add(p);
    }
    for (const o of project.objects) {
      if (o.type === 'tree') continue; // drawn with the plants
      const g = new THREE.Group(), L = Math.max(o.w, o.h), W = Math.min(o.w, o.h), along = LONG.has(o.type) && o.h > o.w;
      if (o.type === 'lawn') { const m = flat(o.w, o.h, mat(season.snow ? '#f3f7fa' : mix(grass, '#5fae4c', 0.55 * season.green), G), 0, 0.008, 0); this.things.remove(m); g.add(m); } else g.add(...BUILD[o.type](o, L, W, season.snow));
      g.position.set(o.x, 0, o.y); g.rotation.y = -((o.rot || 0) * Math.PI) / 180 + (along ? Math.PI / 2 : 0);
      g.traverse((x) => { if (x.isMesh) { x.userData.id = o.id; x.receiveShadow = true; x.castShadow = !x.material.transparent && o.type !== 'path' && o.type !== 'lawn' && o.type !== 'field'; } });
      this.things.add(g);
      if (o.code && OBJECTS[o.type].plant) this.label(o);
    }
  }
  label(o) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), W = 34 + o.code.length * 30; c.width = W; c.height = 64;
    x.fillStyle = 'rgb(28 36 28 / 0.86)'; x.beginPath(); x.roundRect(0, 4, W, 56, 14); x.fill(); x.fillStyle = '#fff'; x.font = '700 42px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.code, W / 2, 34, W - 12);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })), a = ((o.rot || 0) * Math.PI) / 180, up = o.h / 2, high = Math.min(Math.hypot(this.project.garden.w, this.project.garden.h) * 0.021, Math.max(0.32, Math.min(o.w, o.h) * 0.42), Math.min(o.w, o.h) * 0.9 * (64 / W) + 0.12);
    s.scale.set((high * W) / 64, high, 1); s.position.set(o.x - Math.sin(a) * up, groundOf(o) + high * 0.6, o.y + Math.cos(a) * up); s.renderOrder = 5;
    this.labels.add(s);
  }

  /** The plants, and the soil and fleece of each planting. */
  grow({ plants, patches, season }) {
    this.clear(this.plants);
    const all = [...plants];
    for (const o of this.project.objects) if (o.type === 'tree') { // an ordinary tree of the plan
      const c = season.leaves === 'bare' ? null : season.leaves === 'autumn' ? '#cf8a35' : season.leaves === 'bud' ? '#a9c26a' : '#548c42';
      all.push({ id: o.id, shape: 'tree', x: o.x, y: o.y, z: 0, turn: chance(o.x, o.y) * 6, height: o.height ?? OBJECTS.tree.height, width: (o.w + o.h) / 2, leaf: c, fruit: null });
    }
    const groups = new Map();
    for (const p of all) { if (!groups.has(p.shape)) groups.set(p.shape, []); groups.get(p.shape).push(p); }
    for (const [shape, list] of groups) {
      const parts = shapeOf(shape);
      for (const part of ['wood', 'leaf', 'fruit']) {
        const some = parts[part] && list.filter((p) => (part === 'wood' ? shape !== 'sunflower' || p.fruit : p[part]));
        if (!some?.length) continue;
        const m = new THREE.InstancedMesh(parts[part], part === 'wood' ? this.woodMat : this.leafMat, some.length);
        some.forEach((p, i) => {
          dummy.position.set(p.x, p.z, p.y); dummy.rotation.set(0, p.turn, 0); dummy.scale.set(p.width, p.height, p.width); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
          if (part !== 'wood') m.setColorAt(i, color.set(p[part]));
        });
        m.castShadow = true; m.receiveShadow = part !== 'fruit'; m.userData = { shared: true, ids: some.map((p) => p.id) }; m.frustumCulled = false;
        this.plants.add(m);
      }
    }
    for (const p of patches) {
      const y = p.z + (p.fleece ? 0.22 : season.snow ? 0.034 : 0.006), m = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.99, p.fleece ? 0.44 : 0.012, p.h * 0.99), p.fleece ? M.fleece : season.snow ? M.snow : M.soil);
      if (!p.fleece) tile(m.geometry, p.w, p.h, 1.6);
      m.position.set(p.x, y, p.y); m.rotation.y = (-p.rot * Math.PI) / 180; m.userData.id = p.id; m.receiveShadow = true; this.plants.add(m);
    }
  }

  light(sun, season) {
    const { w, h } = this.project.garden, r = Math.hypot(w, h) * 0.62 + 4, up = Math.max(0, Math.min(1, (sun.alt + 5) / 20)), c = this.sun.shadow.camera;
    this.sun.position.set(w / 2 + sun.x * r * 2, Math.max(0.03, sun.z) * r * 2, h / 2 + sun.y * r * 2); this.sun.target.position.set(w / 2, 0, h / 2); this.sun.target.updateMatrixWorld();
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4.5 }); c.updateProjectionMatrix();
    this.sun.intensity = sun.alt <= 0 ? 0 : 0.7 + 2.1 * up; this.sun.color.set(mix('#ff9a55', '#fff3dd', up * 1.4)); this.sky.intensity = 0.55 + (season.snow ? 2.3 : 1.15) * up;
    const sky = mix(mix('#26314a', '#f0c9a4', (sun.alt + 8) / 10), season.snow ? '#dbe6ee' : '#bfe0f2', (sun.alt - 2) / 16);
    this.scene.background = new THREE.Color(sky); this.scene.fog = new THREE.Fog(sky, r * 5, r * 13);
  }
  mark(project, { patches }, id) {
    this.clear(this.marks);
    const o = id && (project.objects.find((x) => x.id === id) ?? patches.find((x) => x.id === id));
    if (!o) return;
    const h = o.type ? { building: o.height ?? 4, tree: o.height ?? 6, hedge: o.height ?? 1.8, greenhouse: 2.6, tunnel: 2.6, coop: 1.9, compost: 1 }[o.type] ?? groundOf(o) + 0.1 : 0.5, b = new THREE.BoxGeometry(o.w + 0.06, h, o.h + 0.06);
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(b), new THREE.LineBasicMaterial({ color: '#ff5a1f', depthTest: false })); b.dispose();
    line.position.set(o.x, (o.type ? 0 : o.z) + h / 2, o.y); line.rotation.y = (-(o.rot || 0) * Math.PI) / 180; line.renderOrder = 4; this.marks.add(line);
  }
  /** The planting or object under the pointer. Glass and foil let the click through. */
  at(e) {
    const r = this.dom.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    let glass = null;
    for (const hit of ray.intersectObjects([this.things, this.plants], true)) {
      const id = hit.object.userData.ids?.[hit.instanceId] ?? hit.object.userData.id;
      if (!id) return glass;
      if (hit.object.material === M.glass || hit.object.material === M.foil || hit.object.material === M.frame) { glass ??= id; continue; }
      return id;
    }
    return glass;
  }
}
