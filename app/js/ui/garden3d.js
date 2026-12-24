// The garden in 3D (three.js, app/vendor/three): loaded only when somebody opens it. output/scene.js says what stands
// where on a day; here it becomes triangles. Plants are drawn as instances, one mesh per shape and part, and the picture is
// only drawn again when something changes. To look at and to select: drawing and moving is done on the plan.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sceneOf, sunOn, groundOf, chance, mix } from '../output/scene.js';
import { OBJECTS } from '../core/model.js';
import { contains } from '../core/geom.js';
import { M, mat, tile } from './surfaces3d.js';
import { shapeOf } from './plants3d.js';
import { BUILD, LONG } from './things3d.js';

const MANY = 700; // so many plants of one shape get the light version
const dummy = new THREE.Object3D(), color = new THREE.Color();

/** The sky as a picture round the garden: from horizon to zenith, the glow of the sun, and clouds by day. */
class Sky {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = 1024; this.canvas.height = 512; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({ map: this.map, side: THREE.BackSide, fog: false, depthWrite: false })); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.dome.raycast = () => {};
  }
  /** @param low the colour at the horizon @param high in the zenith @param sun where it stands (x, y, z up) and its alt */
  paint(low, high, sun) {
    const key = `${low}${high}${sun.x.toFixed(2)}${sun.y.toFixed(2)}${sun.z.toFixed(2)}`;
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d'), { width: W, height: H } = this.canvas, f = g.createLinearGradient(0, 0, 0, H);
    f.addColorStop(0, high); f.addColorStop(0.32, mix(high, low, 0.45)); f.addColorStop(0.49, low); f.addColorStop(1, low); g.fillStyle = f; g.fillRect(0, 0, W, H);
    const day = Math.max(0, Math.min(1, (sun.alt + 4) / 14));
    if (sun.alt > -4) {
      const l = Math.hypot(sun.x, sun.y, sun.z) || 1, sx = (((Math.atan2(sun.y, -sun.x) / (2 * Math.PI)) + 1) % 1) * W, sy = (Math.acos(sun.z / l) / Math.PI) * H, warm = sun.alt < 12 ? '255 196 130' : '255 250 225';
      for (const x of [sx - W, sx, sx + W]) { const r = 150, h = g.createRadialGradient(x, sy, 2, x, sy, r); h.addColorStop(0, `rgb(${warm} / 1)`); h.addColorStop(0.045, `rgb(${warm} / .95)`); h.addColorStop(0.08, `rgb(${warm} / .42)`); h.addColorStop(1, `rgb(${warm} / 0)`); g.fillStyle = h; g.fillRect(x - r, sy - r, 2 * r, 2 * r); }
    }
    for (let i = 0; i < 26; i++) { // clouds: heaps of soft circles, flat below
      const x = chance(i, 1) * W, y = H * (0.3 + 0.165 * chance(i, 2)), s = 9 + 22 * chance(i, 3) * (1 - (y / H - 0.28) * 2.4);
      for (let k = 0; k < 9; k++) for (const o of [0, -W, W]) { const cx = x + (k - 4) * s * 0.95 + o, r = s * (0.8 + 0.9 * Math.sin(((k + 0.7) / 9) * Math.PI) * (0.7 + 0.5 * chance(i * 9 + k, 4))), cy = y - r * 0.3, c = g.createRadialGradient(cx, cy, 0, cx, cy, r); c.addColorStop(0, `rgb(255 253 249 / ${0.34 * day})`); c.addColorStop(1, 'rgb(255 253 249 / 0)'); g.fillStyle = c; g.fillRect(cx - r, cy - r, 2 * r, 1.45 * r); }
    }
    this.map.needsUpdate = true;
  }
}

export class Garden3d {
  constructor() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.dom = r.domElement; this.dom.id = 'canvas3d'; this.dom.tabIndex = 0;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);
    this.sky = new THREE.HemisphereLight('#dcecff', '#8a8468', 1.4); this.sun = new THREE.DirectionalLight('#fff4dc', 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    this.things = new THREE.Group(); this.plants = new THREE.Group(); this.marks = new THREE.Group(); this.labels = new THREE.Group();
    this.heaven = new Sky(); this.scene.add(this.heaven.dome, this.sky, this.sun, this.sun.target, this.things, this.plants, this.marks, this.labels);
    this.controls = new OrbitControls(this.camera, this.dom);
    Object.assign(this.controls, { maxPolarAngle: Math.PI * 0.49, minDistance: 1, zoomToCursor: true });
    this.controls.addEventListener('change', () => this.redraw());
    this.dom.addEventListener('keydown', (e) => this.press(e));
    let from = null;
    this.dom.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
    this.dom.addEventListener('pointerup', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) this.onPick?.(this.at(e)); from = null; });
    this.watch = new ResizeObserver(() => this.resize());
    this.leafMat = mat('#ffffff', { vertexColors: true });
    this.leafMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; // both sides of a leaf get the same light
    this.woodMat = mat('#7a5b3c', { vertexColors: true });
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
    const s = sceneOf(project, o.climate, o.plan, o.day), key = JSON.stringify([project.id, project.objects, project.garden, s.season, project.location.station.slice(0, 2), project.background?.src?.length, project.background?.w, project.background?.x, project.background?.y]);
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
    const { w, h } = project.garden, r = Math.hypot(w, h), grass = season.snow ? '#eef3f7' : mix('#a3a56c', '#7fae58', season.green), flat = (W, H, m, x, y, z) => { const p = new THREE.Mesh(tile(new THREE.PlaneGeometry(W, H), W, H, m), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; this.things.add(p); return p; };
    const G = season.snow ? null : 'grass';
    this.lawnMat = mat(grass, {}, G); this.around = mat(season.snow ? '#e3eaf0' : mix(grass, '#6f8f55', 0.45), {}, G);
    const ground = new THREE.Mesh(tile(new THREE.CircleGeometry(r * 8, 48), r * 16, r * 16, this.around), this.around); ground.rotation.x = -Math.PI / 2; ground.position.set(w / 2, -0.03, h / 2); ground.receiveShadow = true; this.things.add(ground);
    flat(w, h, this.lawnMat, w / 2, 0, h / 2);
    if (!season.snow) this.turf(project, grass);
    // trees far off, so that the garden lies in a landscape
    const n = 46, far = [['wood', this.woodMat], ...(season.leaves === 'bare' ? [] : [['leaf', this.leafMat]])].map(([part, m]) => new THREE.InstancedMesh(shapeOf('tree', true)[part], m, n));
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
      if (o.type === 'lawn') { const m = flat(o.w, o.h, mat(season.snow ? '#f3f7fa' : mix(grass, '#5fae4c', 0.55 * season.green), {}, G), 0, 0.008, 0); this.things.remove(m); g.add(m); } else g.add(...BUILD[o.type](o, L, W, season.snow, project.location.station.slice(0, 2)));
      g.position.set(o.x, 0, o.y); g.rotation.y = -((o.rot || 0) * Math.PI) / 180 + (along ? Math.PI / 2 : 0);
      g.traverse((x) => { if (x.isMesh) { x.userData.id = o.id; x.receiveShadow = true; x.castShadow = !x.material.transparent && o.type !== 'path' && o.type !== 'lawn' && o.type !== 'field'; } });
      this.things.add(g);
      if (o.code && OBJECTS[o.type].plant) this.label(o);
    }
  }
  /** Blades of grass where nothing lies, so that the ground is not a carpet. */
  turf(project, grass) {
    const { w, h } = project.garden, n = Math.min(6000, Math.round(w * h * 30)), size = Math.min(1.5, Math.max(0.8, Math.sqrt(w * h) / 22)), m = new THREE.InstancedMesh(shapeOf('grass').leaf, this.leafMat, n), full = project.objects.filter((o) => o.type !== 'tree' && o.type !== 'lawn').map((o) => ({ ...o, w: o.w + 0.16, h: o.h + 0.16 }));
    let k = 0;
    for (let i = 0; i < n; i++) {
      const p = { x: chance(i, 11) * w, y: chance(i, 12) * h };
      if (full.some((o) => contains(o, p))) continue;
      dummy.position.set(p.x, 0, p.y); dummy.rotation.set(0, i, 0); const s = size * (0.05 + 0.09 * chance(i, 13)); dummy.scale.set(s * 1.3, s, s * 1.3); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); m.setColorAt(k++, color.set(mix(grass, chance(i, 14) < 0.5 ? '#5d8f3c' : '#b5cc78', 0.45 * chance(i, 15))));
    }
    m.count = k; m.userData.shared = true; m.receiveShadow = true; m.frustumCulled = false; this.things.add(m);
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
      const parts = shapeOf(shape, list.length > MANY);
      for (const part of ['wood', 'leaf', 'fruit']) {
        const some = parts[part] && list.filter((p) => (part === 'wood' ? shape !== 'sunflower' || p.fruit : p[part]));
        if (!some?.length) continue;
        const m = new THREE.InstancedMesh(parts[part], part === 'wood' ? this.woodMat : this.leafMat, some.length);
        some.forEach((p, i) => {
          dummy.position.set(p.x, p.z, p.y); dummy.rotation.set(0, p.turn, 0); dummy.scale.set(p.width, p.height, p.width); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
          if (part !== 'wood') { color.set(p[part]); const v = 0.88 + 0.24 * chance(p.x * 7, p.y * 7); color.multiplyScalar(v); if (part === 'leaf') color.r *= 0.92 + 0.2 * chance(p.y * 3, p.x * 5); m.setColorAt(i, color); }
        });
        m.castShadow = list.length <= 3 * MANY; m.receiveShadow = part !== 'fruit'; m.userData = { shared: true, ids: some.map((p) => p.id) }; m.frustumCulled = false;
        this.plants.add(m);
      }
    }
    for (const p of patches) {
      const y = p.z + (p.fleece ? 0.22 : season.snow ? 0.034 : 0.006), m = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.99, p.fleece ? 0.44 : 0.012, p.h * 0.99), p.fleece ? M.fleece : season.snow ? M.snow : M.soil);
      if (!p.fleece) tile(m.geometry, p.w, p.h, M.soil);
      m.position.set(p.x, y, p.y); m.rotation.y = (-p.rot * Math.PI) / 180; m.userData.id = p.id; m.receiveShadow = true; this.plants.add(m);
    }
  }

  light(sun, season) {
    const { w, h } = this.project.garden, r = Math.hypot(w, h) * 0.62 + 4, up = Math.max(0, Math.min(1, (sun.alt + 5) / 20)), c = this.sun.shadow.camera;
    this.sun.position.set(w / 2 + sun.x * r * 2, Math.max(0.03, sun.z) * r * 2, h / 2 + sun.y * r * 2); this.sun.target.position.set(w / 2, 0, h / 2); this.sun.target.updateMatrixWorld();
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4.5 }); c.updateProjectionMatrix();
    this.sun.intensity = sun.alt <= 0 ? 0 : 0.7 + 2.1 * up; this.sun.color.set(mix('#ff9a55', '#fff3dd', up * 1.4)); this.sky.intensity = 0.85 + (season.snow ? 2.2 : 0.95) * up;
    const sky = mix(mix('#26314a', '#f0c9a4', (sun.alt + 8) / 10), season.snow ? '#dbe6ee' : '#bfe0f2', (sun.alt - 2) / 16);
    this.heaven.paint(sky, mix('#141c33', season.snow ? '#a9c3d8' : '#5b9bd0', (sun.alt + 6) / 18), sun); this.heaven.dome.scale.setScalar(r * 14); this.heaven.dome.position.set(w / 2, 0, h / 2);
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
