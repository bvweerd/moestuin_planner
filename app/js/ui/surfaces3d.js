// What things in the 3D view are made of: small pictures for grain (drawn here, no files), the materials, and flat faces and boxes on
// which the grain has its real size.
import * as THREE from 'three';
import { chance } from '../output/scene.js';

const DRAW = {
  soil(g, n) { // furrows and clods
    for (let i = 0; i < 5; i++) { const y = (i * n) / 5, f = g.createLinearGradient(0, y, 0, y + n / 5); f.addColorStop(0, 'rgb(0 0 0 / .3)'); f.addColorStop(0.35, 'rgb(0 0 0 / .06)'); f.addColorStop(0.7, 'rgb(0 0 0 / 0)'); f.addColorStop(1, 'rgb(0 0 0 / .26)'); g.fillStyle = f; g.fillRect(0, y, n, n / 5); }
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgb(${chance(i, 3) < 0.7 ? '20 8 0' : '255 235 205'} / ${0.22 * chance(i, 5)})`; const r = 1 + 4 * chance(i, 6) ** 3; g.beginPath(); g.ellipse(chance(i, 7) * n, chance(i, 8) * n, r, r * 0.7, 0, 0, 7); g.fill(); }
  },
  grass(g, n) { for (let i = 0; i < 7000; i++) { g.fillStyle = `rgb(${chance(i, 3) < 0.55 ? '15 40 0' : '250 255 190'} / ${0.17 * chance(i, 5)})`; g.fillRect(chance(i, 7) * n, chance(i, 8) * n, 1 + 1.6 * chance(i, 6), 2 + 6 * chance(i, 4)); } },
  wood(g, n) { // two planks
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgb(70 35 5 / ${0.05 + 0.13 * chance(i, 1)})`; g.lineWidth = 0.6 + 2 * chance(i, 2); const y = chance(i, 3) * n, a = 4 * chance(i, 4); g.beginPath(); for (let x = 0; x <= n; x += 16) g.lineTo(x, y + a * Math.sin((x / n) * Math.PI * 2)); g.stroke(); }
    g.fillStyle = 'rgb(30 12 0 / .55)'; g.fillRect(0, 0, n, 5); g.fillRect(0, n / 2, n, 5);
  },
  boards(g, n) { for (let k = 0; k < 8; k++) { const x = (k * n) / 8; g.fillStyle = `rgb(0 0 0 / ${0.1 * chance(k, 2)})`; g.fillRect(x, 0, n / 8, n); g.fillStyle = 'rgb(0 0 0 / .32)'; g.fillRect(x, 0, 5, n); g.fillStyle = 'rgb(255 255 255 / .12)'; g.fillRect(x + 5, 0, 4, n); } },
  brick(g, n) {
    g.fillStyle = 'rgb(255 250 240 / .55)'; g.fillRect(0, 0, n, n);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) for (const o of [0, -n]) { g.fillStyle = '#fff'; const x = (k + (r % 2) / 2) * (n / 4) + o; g.fillRect(x + 2, (r * n) / 8 + 2, n / 4 - 4, n / 8 - 4); g.fillStyle = `rgb(60 10 0 / ${0.1 + 0.3 * chance(r * 4 + k, 4)})`; g.fillRect(x + 2, (r * n) / 8 + 2, n / 4 - 4, n / 8 - 4); }
  },
  tiles(g, n) {
    const w = n / 4;
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
      const x = k * w, y = r * w, f = g.createLinearGradient(x, 0, x + w, 0); for (const [at, c] of [[0, '0 0 0 / .4'], [0.15, '0 0 0 / .05'], [0.35, '255 255 255 / .25'], [0.6, '0 0 0 / .1'], [0.8, '0 0 0 / .28'], [1, '0 0 0 / .35']]) f.addColorStop(at, `rgb(${c})`);
      g.fillStyle = `rgb(0 0 0 / ${0.14 * chance(r, k)})`; g.fillRect(x, y, w, w); g.fillStyle = f; g.fillRect(x, y, w, w); g.fillStyle = 'rgb(0 0 0 / .4)'; g.fillRect(x, y, w, 6);
    }
  },
  gravel(g, n) { for (let i = 0; i < 1500; i++) { const r = 2 + 5 * chance(i, 6); g.fillStyle = `rgb(${chance(i, 3) < 0.6 ? '50 35 20' : '255 255 255'} / ${0.08 + 0.26 * chance(i, 5)})`; g.beginPath(); g.ellipse(chance(i, 7) * n, chance(i, 8) * n, r, r * 0.75, chance(i, 9) * 3, 0, 7); g.fill(); } },
  ripple(g, n) { for (let i = 0; i < 160; i++) { g.strokeStyle = `rgb(${i % 2 ? '255 255 255' : '0 30 60'} / ${0.12 * chance(i, 5)})`; g.lineWidth = 1 + 2 * chance(i, 6); const x = chance(i, 7) * n, y = chance(i, 8) * n; g.beginPath(); g.ellipse(x, y, 10 + 24 * chance(i, 9), 2 + 3 * chance(i, 4), 0, 0, 5); g.stroke(); } },
};
/** Metres one picture covers, along and across. */
const CELL = { soil: [1.6, 1.6], grass: [2.5, 2.5], wood: [1.6, 0.3], boards: [1.1, 1.6], brick: [0.9, 0.52], tiles: [1.2, 1.4], gravel: [1.2, 1.2], ripple: [1.5, 1.5] };
const pictures = new Map();
export function picture(name) {
  if (!pictures.has(name)) {
    const c = document.createElement('canvas'), n = 256; c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); DRAW[name](g, n);
    const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; pictures.set(name, m);
  }
  return pictures.get(name);
}

/** A material, with the grain of a surface. */
export const mat = (color, o = {}, grain = null) => { const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...(grain ? { map: picture(grain) } : {}), ...o }); m.userData.cell = CELL[grain] ?? [1, 1]; return m; };
export const M = {
  soil: mat('#8a6445', {}, 'soil'), wood: mat('#b58c60', {}, 'wood'), dark: mat('#6b4c2f', {}, 'wood'), roof: mat('#9a5745', {}, 'tiles'), snow: mat('#f6f9fc'), path: mat('#cfc4b0', {}, 'gravel'), plinth: mat('#a9a59c', {}, 'gravel'),
  falu: mat('#9c3b2a', {}, 'boards'), brick: mat('#b8705a', {}, 'brick'), trim: mat('#f4f1e8'), door: mat('#3f5a4c', {}, 'boards'), glass: mat('#cfe8f1', { transparent: true, opacity: 0.2, depthWrite: false }),
  foil: mat('#eef5f4', { transparent: true, opacity: 0.34, depthWrite: false }), frame: mat('#e9eef0'), window: new THREE.MeshPhongMaterial({ color: '#54707f', specular: '#dfeefb', shininess: 60 }), water: new THREE.MeshPhongMaterial({ color: '#4c8cab', specular: '#ffffff', shininess: 90, map: picture('ripple') }),
  thatch: mat('#6f6250', {}, 'boards'), sail: mat('#efe6d2', { transparent: true, opacity: 0.75 }),
  hedge: mat('#4a8240', { vertexColors: true }), compost: mat('#4e3a26', { flatShading: true }), fleece: mat('#ffffff', { transparent: true, opacity: 0.55, depthWrite: false }), hen: mat('#f4efe4'), henBrown: mat('#a5673b'), comb: mat('#d5402f'), stone: mat('#a5a39b', { flatShading: true }), wire: mat('#8d948f', { transparent: true, opacity: 0.35, depthWrite: false }),
};

/** Let the grain have its real size on a surface of w × h. */
export function tile(geo, w, h, m) { const [a, b] = m.userData.cell ?? [1, 1], u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / a, (u.getY(i) * h) / b); return geo; }
/** A box on height y; the grain runs along its longest side. */
export function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (m.map) {
    const [a, b] = m.userData.cell, u = g.attributes.uv, sides = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], plank = m === M.wood || m === M.dark;
    for (let i = 0; i < u.count; i++) { const [p, q] = sides[Math.floor(i / 4)], s = u.getX(i) * p, t = u.getY(i) * q; if (plank && q > p) u.setXY(i, t / a, s / b); else u.setXY(i, s / a, t / b); }
  }
  const o = new THREE.Mesh(g, m); o.position.set(x, y + h / 2, z); return o;
}
/** A flat shape from corner points; the grain starts along the first side. */
export function face(points, m) {
  const g = new THREE.BufferGeometry(), idx = [], P = points.map((p) => new THREE.Vector3(...p)), [a, b] = m.userData.cell ?? [1, 1];
  const u = P[1].clone().sub(P[0]).normalize(), n = new THREE.Vector3(); for (let i = 1; i < P.length - 1 && n.lengthSq() < 1e-9; i++) n.crossVectors(P[i].clone().sub(P[0]), P[i + 1].clone().sub(P[0]));
  const v = n.normalize().cross(u);
  for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((p) => { const q = p.clone().sub(P[0]); return [q.dot(u) / a, q.dot(v) / b]; }), 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}
/** Put the meshes of a group that are of one material together in one: far fewer calls to the graphics card. What moves (`keep`) stays apart. */
export function fuse(group) {
  const by = new Map();
  for (const o of [...group.children]) if (o.isMesh && !o.isInstancedMesh && !o.userData.keep) by.set(o.material, [...(by.get(o.material) ?? []), o]); else if (o.isGroup && !o.userData.keep) { // a group of its own (a house in a run) joins in
    o.updateMatrix(); for (const c of [...o.children]) if (c.isMesh) { c.applyMatrix4(o.matrix); by.set(c.material, [...(by.get(c.material) ?? []), c]); }
    group.remove(o);
  }
  for (const [m, list] of by) {
    const pos = [], nor = [], uv = [], v = new THREE.Vector3(), N = new THREE.Matrix3();
    for (const o of list) {
      o.updateMatrix(); N.getNormalMatrix(o.matrix); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = g.attributes;
      for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrix); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); uv.push(a.uv?.getX(i) ?? 0, a.uv?.getY(i) ?? 0); }
      if (g !== o.geometry) g.dispose(); o.geometry.dispose(); o.removeFromParent();
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    group.add(new THREE.Mesh(g, m));
  }
  return group;
}
export function bar(a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), m);
  o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return o;
}
