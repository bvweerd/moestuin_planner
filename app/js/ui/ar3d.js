// The garden in augmented reality. Android (Chrome with ARCore) draws it live over the camera with WebXR: in true size, laid out from
// two points along the bottom edge of the plan, or as a model on the table. An iPhone has no WebXR: it gets a still model of one day
// (USDZ) for its own viewer. The picture of the camera stays in the device: the page never gets to see it.
import * as THREE from 'three';
import { alongEdge, onTable } from '../output/align.js';
import { t } from './i18n.js';
import { esc } from './dom.js';
import { T } from '../core/text.js';

/** 'live', 'model' or null: what this device can do. */
export async function arKind() {
  try { if (await navigator.xr?.isSessionSupported('immersive-ar')) return 'live'; } catch { /* not allowed here */ }
  return document.createElement('a').relList?.supports?.('ar') ? 'model' : null;
}
const HINT = {
  look: T('Point the camera at the ground and move it slowly.'), first: T('Aim at the bottom left corner of the plan and tap.'),
  second: T('Now aim along the bottom edge of the plan, as far away as you can, and tap.'), table: T('Aim at a table or the floor and tap to put the garden there.'), placed: T('Walk around it. The bigger the plot, the more it may shift.'),
};

export class Ar {
  /** view: the Garden3d · days: { doy, onDay } for the slider */
  constructor(view, { doy, onDay, onEnd }) { Object.assign(this, { view, onEnd, onDay, mode: 'real', whole: false, first: null, placed: false, over: null, hint: '' }); this.panel(doy); }
  panel(doy) {
    const el = this.el = document.createElement('div'), b = (act, text, on) => `<button type="button" class="btn" data-ar="${act}"${on == null ? '' : ` aria-pressed="${on}"`}>${esc(t(text))}</button>`; el.id = 'ar';
    el.innerHTML = `<p role="status"></p><div class="arbar"><div class="row">${b('real', T('True size'), true)}${b('table', T('On the table'), false)}${b('again', T('Place again'))}${b('stop', T('Stop'))}</div>
      <label><input type="checkbox" data-ar="whole"> ${esc(t('Also buildings, trees and hedges'))}</label><label class="arday">${esc(t('Day of the year'))} <input type="range" min="1" max="365" value="${doy}"></label></div>`;
    // a tap on a button is not a tap on the ground
    el.querySelector('.arbar').addEventListener('beforexrselect', (e) => e.preventDefault());
    el.addEventListener('click', (e) => { const act = e.target.closest('button')?.dataset.ar; if (act === 'stop') this.session?.end(); else if (act === 'again') this.again(); else if (act) { this.mode = act; for (const x of el.querySelectorAll('[aria-pressed]')) x.setAttribute('aria-pressed', x.dataset.ar === act); this.again(); } });
    el.querySelector('[type=checkbox]').addEventListener('change', (e) => { this.whole = e.target.checked; this.onDay(null); });
    el.querySelector('[type=range]').addEventListener('input', (e) => this.onDay(+e.target.value));
    document.body.append(el);
  }
  say(k) { if (this.hint !== k) { this.hint = k; this.el.querySelector('p').textContent = t(HINT[k]); } }
  again() { this.first = null; this.placed = false; this.view.world.visible = false; this.view.dress(); }
  /** Which objects to leave out: in true size the real house stands there already. */
  hides(type) { return this.mode === 'real' && !this.whole && ['building', 'tree', 'hedge'].includes(type); }

  async start() {
    const { renderer: r, scene } = this.view;
    try {
      const s = this.session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: this.el } });
      r.setAnimationLoop((now, frame) => { if (frame && this.source) this.frame(now, frame); }); // before the session: three.js then stops the loop of the page itself
      r.xr.enabled = true; r.xr.setReferenceSpaceType('local'); await r.xr.setSession(s);
      s.addEventListener('end', () => this.end()); // after three.js, which gives the canvas back first
     
      this.ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, toneMapped: false })); this.ring.visible = false; this.ring.renderOrder = 9;
      this.start_ = this.ring.clone(); this.start_.material = new THREE.MeshBasicMaterial({ color: '#ff5a1f', depthTest: false, toneMapped: false }); scene.add(this.ring, this.start_);
      s.addEventListener('select', () => this.tap());
      this.again(); this.say('look');
      this.source = await s.requestHitTestSource({ space: await s.requestReferenceSpace('viewer') });
    } catch (e) { if (this.session) await this.session.end().catch(() => {}); this.end(); throw e; }
  }
  end() {
    if (this.over) return;
    this.over = true; const { renderer: r, scene } = this.view;
    r.setAnimationLoop(null); r.xr.enabled = false; this.source?.cancel?.();
    for (const x of [this.ring, this.start_]) if (x) { scene.remove(x); x.material.dispose(); } this.ring?.geometry.dispose();
    this.el.remove(); this.onEnd();
  }
  frame(now, frame) {
    const { view } = this, { renderer: r, project } = view, hit = !this.placed ? frame.getHitTestResults(this.source)[0]?.getPose(r.xr.getReferenceSpace()) : null, m = hit?.transform.matrix;
    this.spot = m && m[5] > 0.8 ? hit.transform.position : null; // only level ground, not a wall
    this.ring.visible = !!this.spot; this.start_.visible = !!this.first && !this.placed; if (this.first) this.start_.position.copy(this.first);
    if (this.spot) {
      this.ring.position.copy(this.spot); const at = [this.spot.x, this.spot.z], eye = r.xr.getCamera().position;
      this.lie(this.mode === 'table' ? onTable(project.garden, at, [eye.x, eye.z]) : this.first && alongEdge(project.garden, [this.first.x, this.first.z], at), this.first?.y ?? this.spot.y);
    }
    this.say(this.placed ? 'placed' : !this.spot ? (this.hint === 'second' ? 'second' : 'look') : this.mode === 'table' ? 'table' : this.first ? 'second' : 'first');
    view.breathe(now); r.render(view.scene, view.camera);
  }
  /** Lay the garden down; before the last tap it follows where you aim. */
  lie(p, y) {
    const w = this.view.world; w.visible = !!p; if (!p) return;
    w.position.set(p.x, y, p.z); w.rotation.y = p.turn; if (w.scale.x !== p.scale) { w.scale.setScalar(p.scale); this.view.shade(p.scale); }
  }
  tap() {
    if (this.placed || !this.spot) return;
    if (this.mode === 'real' && !this.first) { this.first = new THREE.Vector3().copy(this.spot); return; }
    if (this.view.world.visible) { this.placed = true; this.view.stale = true; this.view.renderer.shadowMap.needsUpdate = true; }
  }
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
  const scale = size ? size / Math.max(w, h) : 1; root.scale.setScalar(scale); root.position.set((-w / 2) * scale, 0, (-h / 2) * scale);
  const out = new THREE.Group().add(root); out.updateMatrixWorld(true); // the exporter reads the matrices, and does not make them
  return out;
}
export async function usdz(scene) {
  try { const { USDZExporter } = await import('../../vendor/three/exporters/USDZExporter.js'); return new Blob([await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 256 })], { type: 'model/vnd.usdz+zip' }); } finally { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
