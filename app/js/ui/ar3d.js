// The garden in augmented reality. Android (Chrome with ARCore) draws it live over the camera with WebXR: in true size or as a
// model on the table. Its beds show as lines where you aim, one tap puts it down, and then it goes along with your fingers; two corners of a real bed
// or house line it up exactly. An iPhone has no WebXR: it gets a still model of one day
// (USDZ) for its own viewer. The picture of the camera stays in the device: the page never gets to see it.
import * as THREE from 'three';
import { inFront, nearBed, onPoints, onTable, inRoom, moved, dragged, longSide } from '../output/align.js';
import { t } from './i18n.js';
import { esc, bedName, toast } from './dom.js';
import { OBJECTS } from '../core/model.js';
import { T } from '../core/text.js';

/** 'live', 'model' or null: what this device can do. */
export async function arKind() {
  try { if (await navigator.xr?.isSessionSupported('immersive-ar')) return 'live'; } catch { /* not allowed here */ }
  return document.createElement('a').relList?.supports?.('ar') ? 'model' : null;
}
const HINT = {
  look: T('Point the camera at the ground and move it slowly.'), real: T('The lines show where the garden comes. Tap to put it down; you can still move it after that.'),
  table: T('Aim at a table or the floor and tap to put the garden there.'), placed: T('Drag to move the garden, turn it with two fingers.'), sized: T('Drag to move the garden; with two fingers you turn it and change its size.'),
  guess: T('The ground is not found yet, so the height is a guess. Tap to put the garden down; it corrects itself when the ground is found.'),
  lost: T('The phone does not know yet where it is. Move it slowly and point at something with a pattern.'),
  one: T('Aim at corner 1 of the drawing and tap.'), two: T('Now aim at corner 2 and tap.'), edge: T('Now aim along the bottom edge of the plan, as far away as you can, and tap.'), pick: T('Choose something that is really there. You then point at two of its corners.'),
};
const STIR = Math.cos((1.2 * Math.PI) / 180); // a finger that only rests on the screen moves nothing
const WAIT = 3000, HOLD = 1.4; // ms before guessing where the ground is; metres a phone is held above it
const FAR = 40; // metres: where a finger points at the horizon the ground is nowhere

export class Ar {
  /** view: the Garden3d · days: { doy, onDay } for the slider */
  constructor(view, { doy, onDay, onReady, onEnd }) { Object.assign(this, { view, onReady, onEnd, onDay, mode: 'real', whole: false, first: null, points: null, place: null, y: 0, placed: false, over: null, hint: '', hand: null, grip: null, old: null, warmed: new Map() }); this.panel(doy); }
  panel(doy) {
    const el = this.el = document.createElement('div'), b = (act, text, on) => `<button type="button" class="btn" data-ar="${act}"${on == null ? '' : ` aria-pressed="${on}"`}>${esc(t(text))}</button>`, fine = (act, sign, text) => `<button type="button" class="btn" data-by="${act}" title="${esc(t(text))}" aria-label="${esc(t(text))}">${sign}</button>`; el.id = 'ar';
    // no <select>: the list of the browser does not open over the camera
    const { project } = this.view, there = project.objects.filter((o) => (OBJECTS[o.type].plant || o.type === 'building') && Math.max(o.w, o.h) >= 0.5); // smaller gives no direction
    el.innerHTML = `<div class="arhint"><p role="status"></p><svg hidden></svg></div><div class="arbar">
      <div class="row arfine" hidden>${fine('left', '⟲', T('Turn left'))}${fine('right', '⟳', T('Turn right'))}${fine('up', '↑', T('Higher'))}${fine('down', '↓', T('Lower'))}${fine('small', '−', T('Smaller'))}${fine('big', '+', T('Larger'))}${b('line', T('Line up exactly'))}</div>
      <div class="row arback" hidden>${b('again', T('Place again'))}${b('undo', 'Undo')}</div>
      <div class="row arpick" hidden>${there.map((o) => `<button type="button" class="btn" data-on="${esc(o.id)}">${esc(bedName(project, o.id))}</button>`).join('')}<button type="button" class="btn" data-on="">${esc(t('Bottom edge of the plan'))}</button></div>
      <div class="row">${b('real', T('True size'), true)}${b('table', T('On the table'), false)}${b('stop', T('Stop'))}</div>
      <details><summary>${esc(t('More'))}</summary><label><input type="checkbox"> ${esc(t('Also buildings, trees and hedges'))}</label><label class="arday">${esc(t('Day of the year'))} <input type="range" min="1" max="365" value="${doy}"></label></details></div>`;
    // a touch on the panel is not a touch on the ground
    el.querySelector('.arbar').addEventListener('beforexrselect', (e) => e.preventDefault());
    for (const [k, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) el.querySelector('.arbar').addEventListener(k, () => { this.onPanel = on; }); // a second finger there reports itself as one on the ground
    el.addEventListener('click', (e) => {
      const { ar: act, on } = e.target.closest('button')?.dataset ?? {};
      if (act === 'stop') this.stop(); else if (act === 'again') this.again(); else if (act === 'undo') this.undo(); else if (act === 'line') this.choose(); else if (on != null) this.lineUp(on);
      else if (act) { this.mode = act; this.floor = null; for (const x of el.querySelectorAll('[aria-pressed]')) x.setAttribute('aria-pressed', x.dataset.ar === act); this.again(); }
    });
    // a little at a time, for as long as the finger stays
    const stop = () => { clearInterval(this.turning); };
    for (const x of el.querySelectorAll('[data-by]')) { x.addEventListener('pointerdown', () => { stop(); this.keep(); this.nudge(x.dataset.by); this.turning = setInterval(() => this.nudge(x.dataset.by), 60); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) x.addEventListener(k, stop); }
    el.querySelector('[type=checkbox]').addEventListener('change', (e) => { this.whole = e.target.checked; this.onDay(null); });
    el.querySelector('[type=range]').addEventListener('input', (e) => this.onDay(+e.target.value));
    document.body.append(el);
  }
  $(s) { return this.el.querySelector(s); }
  say(k) { if (this.hint !== k) { this.hint = k; this.$('p').textContent = t(HINT[k]); } }
  /** Show what goes with this moment: the fine tuning once it stands, the drawing while pointing at corners. */
  tools(pick = false) { this.picking = pick; this.$('.arfine').hidden = !this.placed || pick; this.$('.arpick').hidden = !pick; this.$('[data-ar=line]').hidden = this.mode === 'table'; for (const k of ['small', 'big']) this.$(`[data-by=${k}]`).hidden = this.mode !== 'table'; this.$('.arback').hidden = pick || !(this.placed || this.points); this.$('[data-ar=undo]').hidden = !this.old; this.$('svg').toggleAttribute('hidden', !this.points); }
  /** Remember how it stood, for Undo. */
  keep() { this.old = this.placed ? { place: this.place, y: this.y, guessed: this.guessed } : null; this.tools(); }
  undo() { const o = this.old; if (!o) return; this.first = this.points = this.hand = this.old = null; this.placed = true; this.guessed = o.guessed; this.view.dress(); this.lie(o.place, o.y); this.tools(); }
  again() { this.first = this.points = this.place = this.hand = this.old = null; this.placed = false; this.view.world.visible = false; this.view.dress(); this.tools(); }
  choose() { this.hand = null; this.tools(true); }
  /** Point at two corners of something that is there: an object of the plan, or '' for the bottom edge. */
  lineUp(id) {
    const { garden, objects } = this.view.project, o = objects.find((x) => x.id === id), [p, q] = o ? longSide(o) : [[0, garden.h], [garden.w, garden.h]];
    this.keep(); const { old } = this; this.again(); this.old = old; this.points = { p, q, edge: !o };
    const k = Math.max(garden.w, garden.h), m = k * 0.09, box = (x, cls) => `<rect class="${cls}" x="${x.x - x.w / 2}" y="${x.y - x.h / 2}" width="${x.w}" height="${x.h}" transform="rotate(${x.rot || 0} ${x.x} ${x.y})"/>`, dot = ([x, y], n) => `<circle cx="${x}" cy="${y}" r="${m * 0.75}"/><text x="${x}" y="${y}" font-size="${m * 1.1}" dy=".35em" text-anchor="middle">${n}</text>`, svg = this.$('svg');
    svg.setAttribute('viewBox', `${-m} ${-m} ${garden.w + 2 * m} ${garden.h + 2 * m}`);
    svg.innerHTML = `<rect class="plot" width="${garden.w}" height="${garden.h}"/>${objects.filter((x) => x !== o && x.type !== 'lawn' && x.type !== 'path').map((x) => box(x, '')).join('')}${o ? box(o, 'on') : ''}${dot(p, 1)}${dot(q, 2)}`;
    this.tools();
  }
  /** Which objects to leave out: in true size the real house stands there already. */
  hides(type) { return this.mode === 'real' && !this.whole && ['building', 'tree', 'hedge'].includes(type); }

  async start() {
    const { renderer: r, scene } = this.view;
    try {
      const s = this.session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: this.el } });
      if (this.stopping) { await s.end().catch(() => {}); this.end(); return; } // Stop was pressed while the phone still asked for the camera
      r.setAnimationLoop((now, frame) => {
        if (frame && this.ready) try { this.frame(now, frame); } catch (e) { if (this.hint !== e) { console.warn(e); this.hint = e; this.$('p').textContent = t('Something goes wrong here: {what}', { what: e.message }); } } // else there is only the camera, and nobody knows why
      }); // before the session: three.js then stops the loop of the page itself
      r.xr.setFramebufferScaleFactor(0.8); r.xr.enabled = true; r.xr.setReferenceSpaceType('local'); await r.xr.setSession(s);
      s.addEventListener('end', () => this.end()); // after three.js, which gives the canvas back first
      this.lost = () => { toast(t('The phone has too little memory for this garden in augmented reality.')); this.stop(); }; this.view.dom.addEventListener('webglcontextlost', this.lost);
      const ring = (color) => { const x = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, depthTest: false, toneMapped: false })); x.visible = false; x.renderOrder = 9; scene.add(x); return x; };
      this.fence();
      this.ring = ring('#ffffff'); this.corner = ring('#ff5a1f');
      s.addEventListener('select', () => this.tap());
      s.addEventListener('selectstart', (e) => { if (this.placed && !this.picking) { this.hand = e.inputSource; this.grip = this.rest = null; } }); // only for the first finger: Chrome tells of the others in inputSources
      s.addEventListener('selectend', (e) => { if (this.hand === e.inputSource) this.hand = null; });
      this.again(); this.say('look'); this.since = null; this.onReady(); this.ready = true; // the light garden first: the search for the ground may take long to come
      this.eyes = await s.requestReferenceSpace('viewer'); const source = await s.requestHitTestSource({ space: this.eyes }); if (this.stopping || this.over) try { source.cancel(); } catch { /* gone already */ } else this.source = source;
    } catch (e) { if (this.over || (this.stopping && this.lost)) return; if (this.session) await this.session.end().catch(() => {}); this.end(); if (!this.stopping) throw e; } // stopped while starting: the event 'end' does the rest
  }
  /** The search for the ground goes first: on a session that is over Chrome may refuse to cancel it. */
  stop() { if (this.stopping) return; this.stopping = true; const { source } = this; this.source = null; try { source?.cancel(); } catch { /* gone already */ } this.session?.end().catch((e) => console.warn(e)); } // the event 'end' cleans up: three.js draws in the session until then
  end() {
    if (this.over) return;
    this.over = true; clearInterval(this.turning); const { renderer: r, scene } = this.view;
    r.setAnimationLoop(null); r.xr.enabled = false; this.source = null; if (this.lost) this.view.dom.removeEventListener('webglcontextlost', this.lost);
    for (const x of [this.ring, this.corner]) if (x) { scene.remove(x); x.material.dispose(); x.geometry.dispose(); }
    if (this.edge) { this.view.world.remove(this.edge); this.edge.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); }
    this.el.remove(); this.onEnd();
  }
  /** The edge of the plot and the beds as lines on the ground. While aiming there is only this: a whole garden is too much for the first pictures of a phone. */
  fence() {
    const { w, h } = this.view.project.garden, m = new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false }), bar = (W, H, x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, H), m); b.position.set(x, 0.015, z); return b; }, t_ = Math.max(0.04, Math.max(w, h) * 0.003);
    const box = (W, H) => [bar(W, t_, 0, -H / 2), bar(W, t_, 0, H / 2), bar(t_, H, -W / 2, 0), bar(t_, H, W / 2, 0)], plot = new THREE.Group().add(...box(w, h)); plot.position.set(w / 2, 0, h / 2); this.edge = new THREE.Group().add(plot);
    for (const o of this.view.project.objects) if (OBJECTS[o.type].plant || o.type === 'building') { const g = new THREE.Group().add(...box(o.w, o.h)); g.position.set(o.x, 0, o.y); g.rotation.y = (-(o.rot || 0) * Math.PI) / 180; this.edge.add(g); }
    this.view.world.add(this.edge);
  }
  /** Level ground where one aims, as { x, y, z }; the nearest of what the phone found, so not a wall. */
  ground(frame, space) { if (!this.source) return null; for (const r of frame.getHitTestResults(this.source)) { const x = r.getPose(space)?.transform; if (x && x.matrix[5] > 0.8) return x.position; } return null; }
  /** Grass, shade or dusk: the phone may take long to find the ground. Then about where it must be, ahead of who looks. */
  guess(frame, space) {
    const m = frame.getViewerPose(space)?.transform.matrix; if (!m) return null;
    const table = this.mode === 'table', y = this.floor ?? (table ? m[13] - 0.5 : -HOLD), l = Math.hypot(m[8], m[10]) || 1, down = m[9], far = Math.min(table ? 1.5 : 5, Math.max(table ? 0.6 : 1.5, down > 0.05 ? ((m[13] - y) / down) * l : Infinity));
    return { x: m[12] - (m[8] / l) * far, y, z: m[14] - (m[10] / l) * far };
  }
  frame(now, frame) {
    const { view, points, first } = this, { renderer: r, project } = view, space = r.xr.getReferenceSpace(), found = !this.placed || this.guessed ? this.ground(frame, space) : null;
    if (found && !this.placed) this.floor = found.y; // where it was found last is a better guess
    if (found || this.placed) this.since = now; else this.since ??= now;
    if (this.placed && found && this.guessed) { if (!this.hand) { const under = frame.getViewerPose(space)?.transform.position.y - found.y, [least, most] = this.mode === 'real' ? [0.7, 2.3] : [0.15, 2.3]; if (under > least && under < most) { this.guessed = false; this.floor = found.y; if (this.old?.guessed) Object.assign(this.old, { y: found.y, guessed: false }); this.lie(this.place, found.y); } } }
    this.spot = this.placed ? null : found ?? (!points && now - this.since > WAIT ? this.guess(frame, space) : null); if (!this.placed) this.guessed = !found;
    this.ring.visible = !!this.spot; this.corner.visible = !!first && !this.placed; if (first) this.corner.position.copy(first);
    if (this.spot) {
      this.ring.position.copy(this.spot); const at = [this.spot.x, this.spot.z], e = r.xr.getCamera().position, eye = [e.x, e.z];
      this.lie(points ? first && onPoints(points.p, points.q, [first.x, first.z], at, points.edge) : this.mode === 'table' ? onTable(project.garden, at, eye) : inFront(nearBed(project, (o) => OBJECTS[o.type].plant), at, eye), first?.y ?? this.spot.y);
    } else if (this.placed && this.hand) this.drag(frame, space);
    this.say(this.picking ? 'pick' : this.placed ? (this.mode === 'table' ? 'sized' : 'placed') : points && first ? (points.edge ? 'edge' : 'two') : !this.spot ? (now - this.since > WAIT + 1500 && !frame.getViewerPose(space) ? 'lost' : 'look') : points ? 'one' : this.guessed ? 'guess' : this.mode);
    if (this.spot && view.world.visible) this.warm();
    view.breathe(now); r.render(view.scene, view.camera);
  }
  /** Have the phone prepare the real garden while aiming; else the picture stands still at the tap. The model on the table has other light, so that once more. */
  warm() {
    const { view } = this, kind = view.lamp.visible; if (this.warmed.has(kind)) return;
    const ready = () => { if (this.warmed.get(kind) === true || this.over) return; this.warmed.set(kind, true); view.dress(); };
    this.warmed.set(kind, false); setTimeout(ready, 6000); view.renderer.compileAsync(view.scene, view.camera).then(ready, ready);
  }
  /** Only lines: while aiming, and until the garden is prepared. */
  get bare() { return !this.placed || this.warmed.get(this.view.lamp.visible) === false; }
  /** The garden goes along with the fingers: where each points at the ground, against where it did when it came down. */
  drag(frame, space) {
    const others = this.onPanel ? [] : [...this.session.inputSources].filter((x) => x !== this.hand && x.targetRayMode === 'screen'), hands = [this.hand, ...others.slice(0, 1)], now = [];
    if (hands.length === 1 && !this.grip) { // on the screen, so that walking with a thumb on it is no movement
      const m = frame.getPose(this.hand.targetRaySpace, this.eyes)?.transform.matrix; if (!m) return;
      const way = [m[8], m[9], m[10]]; this.rest ??= way; if (way.reduce((n, v, i) => n + v * this.rest[i], 0) > STIR) return;
    }
    for (const source of hands) {
      const m = frame.getPose(source.targetRaySpace, space)?.transform.matrix; if (!m) return;
      const far = -(m[13] - this.y) / -m[9]; // the ray goes along -z of the finger, down to the height of the garden
      if (!(m[9] > 0.02) || !(far > 0) || far > FAR) return;
      now.push([m[12] - m[8] * far, m[14] - m[10] * far]);
    }
    if (!this.grip) this.keep();
    if (!this.grip || this.grip.hands.length !== hands.length || hands.some((x, i) => x !== this.grip.hands[i])) { this.grip = { hands, at: now, place: this.place }; return; }
    this.lie(dragged(this.grip.place, this.grip.at, now, this.mode === 'table' ? this.limits : null), this.y);
  }
  /** The model is 0.2 to 3 m. */
  get limits() { const { w, h } = this.view.project.garden; return [0.2, 3].map((v) => v / Math.max(w, h)); }
  nudge(k) {
    if (!this.placed) return;
    const { w, h } = this.view.project.garden, mid = inRoom(this.place, [w / 2, h / 2]), by = (0.4 * Math.PI) / 180;
    if (k === 'up' || k === 'down') this.guessed = false; // by hand is not a guess
    if (k === 'up' || k === 'down') this.lie(this.place, this.y + (k === 'up' ? 0.01 : -0.01));
    else if (k === 'small' || k === 'big') { const [least, most] = this.limits, s = this.place.scale; this.lie(moved(this.place, mid, mid, 0, Math.min(most, Math.max(least, s * (k === 'big' ? 1.02 : 0.98))) / s), this.y); } else this.lie(moved(this.place, mid, mid, k === 'left' ? by : -by), this.y);
  }
  /** Lay the garden down; before the tap it follows where you aim. */
  lie(p, y) {
    const w = this.view.world; w.visible = !!p; if (!p) return;
    this.place = p; this.y = y; w.position.set(p.x, y, p.z); w.rotation.y = p.turn; if (Math.abs(w.scale.x / p.scale - 1) > 1e-6) { w.scale.setScalar(p.scale); this.view.shade(p.scale); }
    if (this.placed) this.view.renderer.shadowMap.needsUpdate = true;
  }
  tap() {
    if (this.picking) { this.tools(); return; } // rather not
    if (this.placed || !this.spot) return;
    if (this.points && !this.first) { this.first = new THREE.Vector3().copy(this.spot); return; }
    if (this.view.world.visible) { this.placed = true; this.first = this.points = this.old = null; this.view.dress(); this.tools(); }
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
  const scale = size ? size / Math.max(w, h) : 1; root.scale.setScalar(scale); root.position.set((-w / 2) * scale, 0, (size ? -h / 2 : -h) * scale); // in true size it lies in front of you, not round you
  const out = new THREE.Group().add(root); out.updateMatrixWorld(true); // the exporter reads the matrices, and does not make them
  return out;
}
export async function usdz(scene) {
  try { const { USDZExporter } = await import('../../vendor/three/exporters/USDZExporter.js'); return new Blob([await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 256 })], { type: 'model/vnd.usdz+zip' }); } finally { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
