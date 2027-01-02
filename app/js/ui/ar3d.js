// The garden in augmented reality: what common/ar.js lays down and lines up is the garden here, with its beds as lines while aiming, and the
// still model of one day for an iPhone.
import * as THREE from 'three';
import { Ar } from './common/ar.js';
import { nearBed, longSide } from '../output/align.js';
import { t } from './i18n.js';
import { esc, bedName, toast } from './dom.js';
import { OBJECTS } from '../core/model.js';
export { arKind, noAr, usdz } from './common/ar.js';

const HINT = {
  real: () => t('The lines show where the garden comes. Tap to put it down; you can still move it after that.'), table: () => t('Aim at a table or the floor and tap to put the garden there.'),
  placed: () => t('Drag to move the garden, turn it with two fingers.'), sized: () => t('Drag to move the garden; with two fingers you turn it and change its size.'),
  guess: () => t('The ground is not found yet, so the height is a guess. Tap to put the garden down; it corrects itself when the ground is found.'),
  edge: () => t('Now aim along the bottom edge of the plan, as far away as you can, and tap.'),
};
const shows = (o) => OBJECTS[o.type].plant || o.type === 'building';

/** view: the Garden3d · o: { doy, onDay, onReady, onEnd }, the day for the slider */
export class GardenAr extends Ar {
  get size() { return this.view.project.garden; }
  get hints() { return HINT; }
  get light() { return this.view.lamp.visible; }
  tell(text) { toast(text); }
  near() { return nearBed(this.view.project, (o) => OBJECTS[o.type].plant); }
  outlines() { return this.view.project.objects.filter(shows); }
  targets() { const { project } = this.view; return [...project.objects.filter((o) => shows(o) && Math.max(o.w, o.h) >= 0.5).map((o) => ({ id: o.id, name: bedName(project, o.id) })), { id: '', name: t('Bottom edge of the plan') }]; } // smaller gives no direction
  side(id) { const { garden, objects } = this.view.project, o = objects.find((x) => x.id === id), [p, q] = o ? longSide(o) : [[0, garden.h], [garden.w, garden.h]]; return { p, q, edge: !o }; }
  drawing(id) {
    const { garden, objects } = this.view.project, o = objects.find((x) => x.id === id), box = (x, cls) => `<rect class="${cls}" x="${x.x - x.w / 2}" y="${x.y - x.h / 2}" width="${x.w}" height="${x.h}" transform="rotate(${x.rot || 0} ${x.x} ${x.y})"/>`;
    return `<rect class="plot" width="${garden.w}" height="${garden.h}"/>${objects.filter((x) => x !== o && x.type !== 'lawn' && x.type !== 'path').map((x) => box(x, '')).join('')}${o ? box(o, 'on') : ''}`;
  }
  more() { return `<label><input type="checkbox"> ${esc(t('Also buildings, trees and hedges'))}</label><label class="arday">${esc(t('Day of the year'))} <input type="range" min="1" max="365" value="${this.o.doy}"></label>`; }
  wire(el) {
    el.querySelector('[type=checkbox]').addEventListener('change', (e) => { this.whole = e.target.checked; this.o.onDay(null); });
    el.querySelector('[type=range]').addEventListener('input', (e) => this.o.onDay(+e.target.value));
  }
  /** Which objects to leave out: in true size the real house stands there already. */
  hides(type) { return this.mode === 'real' && !this.whole && ['building', 'tree', 'hedge'].includes(type); }
}

// --- the still model for an iPhone -------------------------------------------------------------------------------------------
const MOST = 40_000; // triangles: the file is text, and the phone has to read it
const plain = (m, color = m.color) => { const x = new THREE.MeshStandardMaterial({ color, map: m.map ?? null, roughness: 1, metalness: 0, transparent: m.transparent, opacity: m.opacity }); return x; };
/** Triangles of a geometry on their place, added to a pile; `both`: also seen from behind, which the viewer does not do by itself. */
function pile(p, geo, matrix, both) {
  const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes, v = new THREE.Vector3(), N = new THREE.Matrix3().getNormalMatrix(matrix), n = a.position.count;
  const add = (i, s) => { v.fromBufferAttribute(a.position, i).applyMatrix4(matrix); p.pos.push(v.x, Math.max(-0.01, v.y), v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize().multiplyScalar(s); p.nor.push(v.x, v.y, v.z); if (p.m.map) p.uv.push(a.uv?.getX(i) ?? 0, a.uv?.getY(i) ?? 0); };
  for (let i = 0; i < n; i++) add(i, 1);
  if (both) for (let i = 0; i < n; i += 3) for (const k of [i, i + 2, i + 1]) add(k, -1);
  if (g !== geo) g.dispose();
}
/** The garden of this day as one group of plain meshes with its middle in the origin. size: metres, or null for true size. */
export function still(view, size = null) {
  const { w, h } = view.project.garden, root = new THREE.Group(), piles = new Map(), M4 = new THREE.Matrix4(), color = new THREE.Color();
  const to = (key, make) => { if (!piles.has(key)) piles.set(key, { m: make(), pos: [], nor: [], uv: [] }); return piles.get(key); };
  view.scene.updateMatrixWorld(true); const back = view.world.matrixWorld.clone().invert(), list = [];
  for (const group of [view.things, view.plants]) group.traverse((o) => { let x = o; while (x && x !== group && (!x.userData.scenery || (size && x.userData.lawn))) x = x.parent; // on the table with the lawn as a base
    if (o.isMesh && x === group) list.push(o); });
  const all = list.filter((o) => o.userData.ids).reduce((s, o) => s + o.count * (o.geometry.index ?? o.geometry.attributes.position).count / 3, 0), thin = Math.max(1, Math.ceil(all / MOST));
  for (const o of list) {
    const at = back.clone().multiply(o.matrixWorld);
    if (!o.isInstancedMesh) { pile(to(o.material.uuid, () => plain(o.material)), o.geometry, at, true); continue; }
    const ids = new Map(); // of every planting each so many-th plant, and at least one; all parts of a plant or none
    for (let i = 0; i < o.count; i++) {
      const id = o.userData.ids?.[i]; if (id) { const k = ids.get(id) ?? 0; ids.set(id, k + 1); if (k % thin) continue; } // a hedge stays whole
      o.getMatrixAt(i, M4); if (o.instanceColor) o.getColorAt(i, color); else color.set('#ffffff');
      const c = color.clone().multiply(o.material.color); for (const ch of ['r', 'g', 'b']) c[ch] = Math.round(Math.min(1, c[ch]) * 12) / 12; // few materials
      pile(to(c.getHexString(), () => plain(o.material, c)), o.geometry, at.clone().multiply(M4), o.userData.leafy);
    }
  }
  for (const { m, pos, nor, uv } of piles.values()) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) if (a.length) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); root.add(new THREE.Mesh(g, m)); }
  const scale = size ? size / Math.max(w, h) : 1; root.scale.setScalar(scale); root.position.set((-w / 2) * scale, 0, (size ? -h / 2 : -h) * scale); // in true size it lies in front of you, not round you
  const out = new THREE.Group().add(root); out.updateMatrixWorld(true); // the exporter reads the matrices, and does not make them
  return out;
}
