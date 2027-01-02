// The garden in 3D (three.js, app/vendor/three): loaded only when somebody opens it. output/scene.js says what stands
// where on a day; here it becomes triangles. Plants are drawn as instances, one mesh per shape and part, and the picture is
// drawn again when something changes, or some 30 times a second while things move (`moving`): then the wind blows. On a device that
// cannot keep up the picture gets coarser, and if that is not enough it stands still. To look at and to select: drawing is done on the plan.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sceneOf, sunOn, groundOf, chance, mix } from '../output/scene.js';
import { OBJECTS } from '../core/model.js';
import { contains } from '../core/geom.js';
import { M, mat, tile, fuse } from './surfaces3d.js';
import { shapeOf } from './plants3d.js';
import { BUILD, LONG, chimneyOf } from './things3d.js';
import { Sky, landscape, groundMat, moonOf, wind } from './land3d.js';
import { Life } from './life3d.js';
import { Walk } from './walk3d.js';
import { GardenAr, still, usdz } from './ar3d.js';

const MANY = 700, AR_MOST = 2500; // so many plants of one shape get the light version; plants at most over the camera
const FRAME = 1000 / 31, SLOW = 95; // ms: the time between two pictures, and when a device is too slow
const spot = new THREE.Vector3(), dummy = new THREE.Object3D(), color = new THREE.Color();

export class Garden3d {
  constructor() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; // the wind does not move the shadows
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18;
    this.dom = r.domElement; this.dom.id = 'canvas3d'; this.dom.tabIndex = 0;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);
    this.sky = new THREE.HemisphereLight('#dcecff', '#8a8468', 1.4); this.sun = new THREE.DirectionalLight('#fff4dc', 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004;
    this.things = new THREE.Group(); this.plants = new THREE.Group(); this.marks = new THREE.Group(); this.labels = new THREE.Group(); this.life = new Life(); this.lamp = new THREE.PointLight('#ffb765', 0, 14, 1.6);
    this.world = new THREE.Group(); this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 })); this.ground.receiveShadow = true; this.ground.visible = false;
    const hide = new THREE.Mesh(this.ground.geometry, new THREE.MeshBasicMaterial({ colorWrite: false })); hide.position.y = -0.006; hide.renderOrder = -1; this.ground.add(hide); // over the camera: only the shadows on the real grass, and nothing shows through from under it
    this.heaven = new Sky(); this.scene.add(this.world); this.world.add(this.ground, this.heaven.dome, this.sky, this.sun, this.sun.target, this.things, this.plants, this.marks, this.labels, this.life.group, this.lamp);
    this.controls = new OrbitControls(this.camera, this.dom);
    Object.assign(this.controls, { maxPolarAngle: Math.PI * 0.49, minDistance: 1, zoomToCursor: true });
    this.controls.addEventListener('change', () => { if (!this.walk) this.redraw(); });
    this.dom.addEventListener('keydown', (e) => this.press(e));
    let from = null, last = null;
    this.dom.addEventListener('pointerdown', (e) => { from = last = [e.clientX, e.clientY]; if (this.walk) this.dom.setPointerCapture(e.pointerId); });
    this.dom.addEventListener('pointermove', (e) => { if (!this.walk || !last) return; this.walk.look(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; this.redraw(); });
    this.dom.addEventListener('pointerup', (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) this.tap(e); from = last = null; });
    this.dom.addEventListener('pointercancel', () => { from = last = null; });
    this.dom.addEventListener('wheel', (e) => { if (this.walk) { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 0.8); } }, { passive: false });
    this.dom.addEventListener('keyup', (e) => this.walk?.key(e.key, false)); this.dom.addEventListener('blur', () => this.walk?.keys.clear());
    this.dom.addEventListener('webglcontextrestored', () => { this.stale = true; this.redraw(); });
    document.addEventListener('visibilitychange', () => { this.last = null; this.redraw(); });
    this.watch = new ResizeObserver(() => this.resize());
    this.leafMat = mat('#ffffff', { vertexColors: true });
    for (const m of [this.leafMat, this.woodMat = mat('#7a5b3c', { vertexColors: true })]) m.onBeforeCompile = (s) => {
      s.uniforms.time = wind.time; s.uniforms.force = wind.force;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, force;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float bend = position.y * position.y * force, at = instanceMatrix[3].x * .8 + instanceMatrix[3].z * .55;
          transformed.x += bend * (.035 * sin(time * 1.3 + at) + .02 * sin(time * 3.1 + at * 2.3)); transformed.z += bend * .025 * sin(time * 1.7 + at * 1.4);
        #endif`);
      if (m === this.leafMat) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; // both sides of a leaf get the same light
  }
  /** Put the picture in this element (the screen is built anew after every change). */
  attach(el) { if (this.el !== el) { this.watch.disconnect(); this.el = el; el.prepend(this.dom); this.watch.observe(el); } this.resize(); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h || this.ar) return;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.redraw();
  }
  /** Does the picture have to go on by itself? */
  get alive() { return (this.moving && !this.slow) || !!this.walk?.busy || !!this.flight || !!this.turning; }
  redraw() { this.frame ??= requestAnimationFrame((now) => this.step(now)); }
  step(now) {
    this.frame = null;
    if (!this.dom.isConnected || !this.project || document.hidden || this.ar) { this.last = null; return; }
    if (this.last != null && this.alive && now - this.last < FRAME - 4) { this.redraw(); return; } // not faster than needed: that saves the battery
    const gone = this.last == null ? 0 : now - this.last, dt = Math.min(0.1, gone / 1000); this.last = this.alive ? now : null;
    if (this.moving && !this.slow) wind.time.value += dt;
    wind.force.value = this.moving && !this.slow ? 1 : 0.35;
    // Building a new day takes time, but says nothing about drawing. Nor does one long gap: the page was away. Two in a row are a slow device.
    const long = gone >= 2000; if (gone && !this.fresh && (!long || this.long)) this.pace(gone); this.long = long && !this.fresh; this.fresh = false;
    if (this.flight) this.fly(dt); else if (this.walk) { this.walk.move(this.project, dt); this.walk.place(this.camera); } else if (this.turning) this.turn(dt * 0.12);
    this.draw();
    if (this.alive) this.redraw();
  }
  /** Too slow for a while: first fewer pixels, then no movement by itself. */
  pace(ms) {
    this.mean = (this.mean ?? 40) * 0.9 + ms * 0.1; if (this.mean < SLOW) return;
    this.mean = 40;
    if (this.renderer.getPixelRatio() > 1) this.renderer.setPixelRatio(1); else this.slow = true;
  }
  /** Try again with everything: somebody switched the movement on. */
  revive() { this.slow = false; this.mean = 40; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); this.w = null; if (this.el) this.resize(); }
  /** The numbers keep a readable size. eye: where one looks from, in the scene. */
  signs(eye) { const f = this.world.scale.x; for (const l of this.labels.children) { const k = Math.min(1, (eye.distanceTo(l.getWorldPosition(spot)) * 0.05) / (l.userData.high * f)); l.scale.set(l.userData.wide * k, l.userData.high * k, 1); } }
  draw() {
    const { camera, controls, renderer } = this, eye = camera.position, near = this.walk ? 0.05 : Math.max(0.05, eye.distanceTo(controls.target) * 0.02);
    if (Math.abs(camera.near - near) > near * 0.2) { camera.near = near; camera.updateProjectionMatrix(); }
    if (this.stale) { renderer.shadowMap.needsUpdate = true; this.stale = false; }
    this.signs(eye);
    const sails = this.land?.userData.sails; if (sails) sails.rotation.z = -wind.time.value * 0.55;
    this.life.move(camera, renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)));
    renderer.render(this.scene, camera); this.onView?.(this.walk ? this.walk.yaw : Math.atan2(eye.x - controls.target.x, eye.z - controls.target.z)); this.after?.();
  }
  /** The picture of this moment as a PNG. */
  photo() { this.draw(); return new Promise((ok) => this.dom.toBlob(ok, 'image/png')); }
  turn(a) { const t = this.controls.target, o = this.camera.position.clone().sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); this.camera.position.copy(t).add(o); this.controls.update(); }

  /** Walk through the garden at eye height, or back to the view from above. */
  stroll(on) {
    if (on === !!this.walk) return;
    const { camera, controls } = this, from = [camera.position.clone(), camera.quaternion.clone()];
    if (on) { this.before = [(this.flight ? this.flight.to[0] : camera.position).clone(), controls.target.clone()]; this.walk = new Walk(this.project); controls.enabled = false; this.walk.place(camera); }
    else { this.walk = null; controls.enabled = true; camera.position.copy(this.before[0]); controls.target.copy(this.before[1]); controls.update(); }
    camera.fov = on ? 58 : 42; camera.updateProjectionMatrix();
    if (this.moving) { this.flight = { t: 0, from, to: [camera.position.clone(), camera.quaternion.clone()] }; camera.position.copy(from[0]); camera.quaternion.copy(from[1]); }
    this.redraw();
  }
  fly(dt) {
    const f = this.flight; f.t = Math.min(1, f.t + Math.max(dt, 0.01) / 1.4); const k = f.t * f.t * (3 - 2 * f.t);
    this.camera.position.lerpVectors(f.from[0], f.to[0], k); this.camera.quaternion.slerpQuaternions(f.from[1], f.to[1], k); if (f.t === 1) this.flight = null;
  }
  tap(e) {
    const { id, ground } = this.at(e);
    if (this.walk && ground) { this.walk.goal = ground; this.redraw(); } else this.onPick?.(id);
  }
  fit() {
    if (this.walk) { this.walk.start(this.project); this.redraw(); return; }
    const { w, h } = this.project.garden, r = Math.hypot(w, h), far = (r * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360) / Math.min(1, this.camera.aspect * 0.95);
    this.controls.target.set(w / 2, r * 0.07, h * 0.5); this.controls.maxDistance = Math.max(this.R * 2.4, far);
    this.camera.position.set(w / 2 - far * 0.3, far * 0.27, h / 2 + far * 0.8); this.camera.far = this.R * 25; this.camera.updateProjectionMatrix();
    this.controls.update(); this.redraw();
  }
  zoom(f) { if (this.walk) { this.walk.go(this.project, f > 1 ? 0.8 : -0.8); this.redraw(); return; } const t = this.controls.target; this.camera.position.sub(t).multiplyScalar(1 / f).add(t); this.controls.update(); this.redraw(); }
  press(e) {
    if (this.walk && !e.ctrlKey && !e.metaKey && !e.altKey) { if (this.walk.key(e.key, true)) { e.preventDefault(); this.redraw(); return; } if (e.key === 'Escape') { this.onLeave?.(); return; } if (!['+', '=', '-', '0'].includes(e.key)) return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === '+' || e.key === '=') this.zoom(1.2); else if (e.key === '-') this.zoom(1 / 1.2); else if (e.key === '0') this.fit(); else if (!step) return;
    e.preventDefault();
    if (!step) return;
    const o = this.camera.position.clone().sub(this.controls.target), s = new THREE.Spherical().setFromVector3(o);
    s.theta += step[0] * 0.12; s.phi = Math.min(Math.PI * 0.49, Math.max(0.05, s.phi + step[1] * 0.08));
    this.camera.position.setFromSpherical(s).add(this.controls.target); this.controls.update(); this.redraw();
  }

  /** o: { climate, plan, day, hour, selected, numbers, moving } */
  show(project, o) {
    const other = this.project?.id !== project.id;
    this.project = project; this.R = Math.max(28, Math.hypot(project.garden.w, project.garden.h)); this.moving = o.moving; this.stale = this.fresh = true; this.shown = o;
    if (other && this.walk) { this.walk = null; this.flight = null; this.controls.enabled = true; this.camera.fov = 42; }
    const s = sceneOf(project, o.climate, o.plan, o.day, this.ar || this.small || this.modest ? AR_MOST : undefined), key = JSON.stringify([project.id, project.objects, project.garden, { ...s.season, green: Math.round(s.season.green * 12) }, project.location.station.slice(0, 2), project.background?.src?.length, project.background?.w, project.background?.x, project.background?.y]);
    if (key !== this.key) { this.key = key; this.build(project, s.season); }
    const sun = sunOn(project, o.climate, o.day, o.hour); this.grow(s); this.light(sun, s.season);
    this.life.set({ season: s.season, alt: sun.alt, R: this.R, garden: project.garden, plants: s.plants, chimney: this.chimney, light: Math.max(0.22, Math.min(1, (sun.alt + 6) / 14)) }); this.mark(project, s, o.selected);
    this.labels.visible = o.numbers;
    this.dom.dataset.plants = String(s.plants.length);
    this.dress();
    if (other) this.fit(); else this.redraw();
  }
  /** Augmented reality: only the garden itself, without sky and landscape, over the picture of the camera. */
  dress() {
    const ar = this.ar; this.heaven.dome.visible = this.life.group.visible = !ar; this.ground.visible = !!ar; if (ar) this.scene.fog = this.scene.background = null;
    for (const x of this.things.children) x.visible = !(ar && ((x.userData.scenery && !(x.userData.lawn && ar.mode === 'table')) || ar.hides(x.userData.type)));
    for (const x of this.plants.children) x.visible = !(ar && x.userData.tree && ar.hides('tree'));
    const bare = !!ar?.bare; this.things.visible = this.plants.visible = this.marks.visible = !bare; this.labels.visible = !bare && this.shown.numbers; if (bare) this.ground.visible = false; if (ar?.edge) ar.edge.visible = bare || !this.project.objects.some((o) => !ar.hides(o.type)); // then there are only the lines of ar.fence()
    if (ar) { const { w, h } = this.project.garden; this.ground.scale.set(w + 2, 1, h + 2); this.ground.position.set(w / 2, 0.002, h / 2); this.shade(this.world.scale.x); this.renderer.shadowMap.needsUpdate = true; }
  }
  /** The light looks over a garden of this scale. */
  shade(scale) {
    const c = this.sun.shadow.camera, r = (Math.hypot(this.project.garden.w, this.project.garden.h) * 0.62 + 4) * scale; Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1 * scale, far: r * 4.5 }); c.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.05 * scale; this.lamp.visible = scale === 1; this.renderer.shadowMap.needsUpdate = true;
  }
  /** The wind of one picture; now in ms. */
  breathe(now) { if (this.moving) wind.time.value += Math.min(0.1, (now - (this.before_ ?? now)) / 1000); this.before_ = now; this.signs(this.renderer.xr.getCamera().position); }
  /** Put the garden over the picture of the camera; o: { doy, onDay }. Throws when the device refuses. */
  async augment({ doy, onDay, refresh }) {
    const { camera, controls } = this;
    this.stroll(false); if (this.flight) { camera.position.copy(this.flight.to[0]); camera.quaternion.copy(this.flight.to[1]); this.flight = null; }
    const was = [camera.position.clone(), camera.quaternion.clone(), camera.fov, camera.near, camera.far], sharp = this.renderer.getPixelRatio();
    if (this.frame) { cancelAnimationFrame(this.frame); this.frame = null; }
    const back = () => {
      this.ar = null; this.before_ = null; this.world.position.set(0, 0, 0); this.world.rotation.y = 0; this.world.scale.setScalar(1); this.world.visible = true; this.shade(1);
      camera.position.copy(was[0]); camera.quaternion.copy(was[1]); camera.scale.setScalar(1); [camera.fov, camera.near, camera.far] = was.slice(2); camera.matrixAutoUpdate = true; if (!this.walk) controls.update();
      setTimeout(() => { if (!this.ar) this.renderer.setPixelRatio(sharp); this.w = null; this.resize(); refresh(); }, 300); // first the camera has to be given back
    };
    const light = () => { // afterwards too: a phone that just gave back the camera cannot build thousands more plants
      if (!this.ar || this.ar.stopping) return;
      this.modest = true; const { shadow } = this.sun; shadow.mapSize.set(1024, 1024); shadow.map?.dispose(); shadow.map = null; refresh();
    };
    this.ar = new GardenAr(this, { doy, onDay: (d) => (d == null ? this.dress() : onDay(d)), onReady: light, onEnd: back });
    camera.near = 0.03; camera.far = 500; camera.updateProjectionMatrix(); // the phone comes close; three.js hands these on to the session
    await this.ar.start();
  }
  /** A file with the garden of this day for the viewer of an iPhone. size: metres on the table, or null for true size. */
  model(size) {
    const again = (small) => { this.small = small; this.show(this.project, this.shown); };
    let scene; try { again(true); scene = still(this, size); } finally { again(false); }
    return import('../../vendor/three/exporters/USDZExporter.js').then((m) => usdz(scene, m.USDZExporter));
  }
  clear(group) { group.traverse((x) => { if (x.isSprite) { x.material.map.dispose(); x.material.dispose(); } else if (x.geometry && !x.userData.shared) x.geometry.dispose(); x.dispose?.(); }); group.clear(); }

  build(project, season) {
    this.clear(this.things); this.clear(this.labels);
    this.lawnMat?.dispose(); this.land?.userData.ground.dispose(); this.life.hens = []; this.chimney = null;
    const { w, h } = project.garden, country = project.location.station.slice(0, 2), grass = season.snow ? '#f1f6fb' : mix('#8f8f5a', '#5f9440', season.green), flat = (W, H, m, x, y, z) => { const p = new THREE.Mesh(tile(new THREE.PlaneGeometry(W, H), W, H, m), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; this.things.add(p); return p; };
    const G = season.snow ? null : 'grass';
    this.lawnMat = groundMat(grass, G);
    this.land = landscape(this.R, season, country, this.leafMat, this.woodMat, grass); this.land.position.set(w / 2, 0, h / 2); this.land.userData.mid.set(w / 2, h / 2); this.things.add(this.land);
    this.land.userData.scenery = true; Object.assign(flat(w, h, this.lawnMat, w / 2, 0, h / 2).userData, { scenery: true, lawn: true });
    if (!season.snow) { this.turf(project, grass); this.meadow(project, season); }
    const b = project.background;
    if (b && !season.snow) {
      const map = new THREE.TextureLoader().load(b.src, () => this.redraw()); map.colorSpace = THREE.SRGBColorSpace;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), new THREE.MeshLambertMaterial({ map, transparent: true, opacity: 0.85 })); p.rotation.x = -Math.PI / 2; p.position.set(b.x + b.w / 2, 0.004, b.y + b.h / 2); p.receiveShadow = true; p.userData.scenery = true; this.things.add(p);
    }
    for (const o of project.objects) {
      if (o.type === 'tree') continue; // drawn with the plants
      const g = new THREE.Group(), L = Math.max(o.w, o.h), W = Math.min(o.w, o.h), along = LONG.has(o.type) && o.h > o.w;
      if (o.type === 'lawn') { const m = flat(o.w, o.h, mat(season.snow ? '#f3f7fa' : mix(grass, '#5fae4c', 0.55 * season.green), {}, G), 0, 0.008, 0); this.things.remove(m); g.add(m); } else g.add(...BUILD[o.type](o, L, W, season.snow, country));
      g.position.set(o.x, 0, o.y); g.rotation.y = -((o.rot || 0) * Math.PI) / 180 + (along ? Math.PI / 2 : 0);
      this.life.hens.push(...g.children.filter((x) => x.userData.keep)); fuse(g);
      const out = o.type === 'building' && !this.chimney && chimneyOf(o); if (out) { g.updateMatrixWorld(); this.chimney = new THREE.Vector3(...out).applyMatrix4(g.matrixWorld).toArray(); }
      g.traverse((x) => { if (x.isMesh) { x.userData.id = o.id; x.receiveShadow = true; x.castShadow = !x.material.transparent && o.type !== 'path' && o.type !== 'lawn' && o.type !== 'field'; } });
      g.userData.type = o.type; this.things.add(g);
      if (o.code && OBJECTS[o.type].plant) this.label(o);
    }
  }
  /** Blades of grass where nothing lies, so that the ground is not a carpet. */
  turf(project, grass) {
    const { w, h } = project.garden, n = Math.min(9000, Math.round(w * h * 30)), size = Math.min(1.5, Math.max(0.8, Math.sqrt(w * h) / 22)), m = new THREE.InstancedMesh(shapeOf('grass').leaf, this.leafMat, n), full = project.objects.filter((o) => o.type !== 'tree' && o.type !== 'lawn').map((o) => ({ ...o, w: o.w + 0.16, h: o.h + 0.16 }));
    let k = 0;
    for (let i = 0; i < n; i++) {
      const p = { x: chance(i, 11) * w, y: chance(i, 12) * h };
      if (full.some((o) => contains(o, p))) continue;
      dummy.position.set(p.x, 0, p.y); dummy.rotation.set(0, i, 0); const s = size * (0.05 + 0.09 * chance(i, 13)); dummy.scale.set(s * 1.3, s, s * 1.3); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); m.setColorAt(k++, color.set(mix(grass, chance(i, 14) < 0.5 ? '#457a2c' : '#9dbb5c', 0.45 * chance(i, 15))));
    }
    m.count = k; m.userData = { shared: true, scenery: true }; m.receiveShadow = true; m.frustumCulled = false; this.things.add(m);
  }
  /** Wild flowers in the grass round the garden, from spring to autumn. */
  meadow(project, season) {
    if (!['blossom', 'leaf'].includes(season.leaves)) return;
    const { w, h } = project.garden, n = 700, { leaf, fruit } = shapeOf('flower', true), a = new THREE.InstancedMesh(leaf, this.leafMat, n), b = new THREE.InstancedMesh(fruit, this.leafMat, n), wide = Math.min(9, 4 + this.R * 0.05);
    for (let i = 0; i < n; i++) {
      const along = chance(i, 21), out = 0.35 + wide * chance(i, 22) ** 2, side = Math.floor(chance(i, 23) * 4), tall = 0.1 + 0.2 * chance(i, 24);
      dummy.position.set(side < 2 ? along * w : side === 2 ? -out : w + out, -0.02, side > 1 ? along * h : side ? -out : h + out); dummy.rotation.set(0, i, 0); dummy.scale.set(tall * 0.42, tall, tall * 0.42); dummy.updateMatrix(); a.setMatrixAt(i, dummy.matrix); b.setMatrixAt(i, dummy.matrix);
      a.setColorAt(i, color.set('#6f9c4a')); b.setColorAt(i, color.set(['#f7f5ee', '#e2492f', '#f0cf3f', '#6d83dc', '#d79ac8'][Math.floor(chance(i, 25) * 5)]));
    }
    for (const m of [a, b]) { m.userData = { shared: true, scenery: true }; m.frustumCulled = false; m.receiveShadow = true; this.things.add(m); }
  }
  label(o) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), W = 34 + o.code.length * 30; c.width = W; c.height = 64;
    x.fillStyle = 'rgb(28 36 28 / 0.86)'; x.beginPath(); x.roundRect(0, 4, W, 56, 14); x.fill(); x.fillStyle = '#fff'; x.font = '700 42px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.code, W / 2, 34, W - 12);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })), a = ((o.rot || 0) * Math.PI) / 180, up = o.h / 2, high = Math.min(Math.hypot(this.project.garden.w, this.project.garden.h) * 0.021, Math.max(0.32, Math.min(o.w, o.h) * 0.42), Math.min(o.w, o.h) * 0.9 * (64 / W) + 0.12);
    s.userData = { wide: (high * W) / 64, high }; s.position.set(o.x - Math.sin(a) * up, groundOf(o) + high * 0.6, o.y + Math.cos(a) * up); s.renderOrder = 5;
    this.labels.add(s);
  }

  /** The plants, and the soil and fleece of each planting. */
  grow({ plants, patches, season }) {
    this.clear(this.plants);
    const all = [...plants];
    for (const o of this.project.objects) if (o.type === 'tree') { // an ordinary tree of the plan
      const c = season.leaves === 'bare' ? null : season.leaves === 'autumn' ? '#cf8a35' : season.leaves === 'bud' ? '#a9c26a' : '#548c42';
      all.push({ id: o.id, drawn: true, shape: 'tree', x: o.x, y: o.y, z: 0, turn: chance(o.x, o.y) * 6, height: o.height ?? OBJECTS.tree.height, width: (o.w + o.h) / 2, leaf: c, fruit: null });
    }
    const groups = new Map();
    for (const p of all) { const k = p.drawn ? 'drawn' : p.shape; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); } // a tree of the plan apart from the fruit trees
    for (const list of groups.values()) {
      const { shape } = list[0];
      const parts = shapeOf(shape, list.length > MANY || !!this.ar || this.small || this.modest);
      for (const part of ['wood', 'leaf', 'fruit']) {
        const some = parts[part] && list.filter((p) => (part === 'wood' ? shape !== 'sunflower' || p.fruit : p[part]));
        if (!some?.length) continue;
        const m = new THREE.InstancedMesh(parts[part], part === 'wood' ? this.woodMat : this.leafMat, some.length);
        some.forEach((p, i) => {
          dummy.position.set(p.x, p.z, p.y); dummy.rotation.set(0, p.turn, 0); dummy.scale.set(p.width, p.height, p.width); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
          if (part !== 'wood') { color.set(p[part]); const v = 0.88 + 0.24 * chance(p.x * 7, p.y * 7); color.multiplyScalar(v); if (part === 'leaf') color.r *= 0.92 + 0.2 * chance(p.y * 3, p.x * 5); m.setColorAt(i, color); }
        });
        m.castShadow = list.length <= 3 * MANY; m.receiveShadow = part !== 'fruit'; m.userData = { shared: true, ids: some.map((p) => p.id), leafy: part === 'leaf', tree: some.every((p) => p.drawn) }; m.frustumCulled = false;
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
    const { w, h } = this.project.garden, R = this.R, r = Math.hypot(w, h) * 0.62 + 4, up = Math.max(0, Math.min(1, (sun.alt + 3) / 22)), night = Math.max(0, Math.min(1, (-1 - sun.alt) / 6)), c = this.sun.shadow.camera;
    const at = sun.alt > -1 ? new THREE.Vector3(sun.x, Math.max(0.05, sun.z), sun.y) : moonOf(sun); // at night the moon lights the garden
    this.sun.position.set(w / 2, 0, h / 2).addScaledVector(at, r * 2); this.sun.target.position.set(w / 2, 0, h / 2); this.sun.target.updateMatrixWorld();
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4.5 }); c.updateProjectionMatrix();
    this.sun.intensity = sun.alt > -1 ? 0.6 + 2.9 * Math.sqrt(up) : 1.1 * night; this.renderer.toneMappingExposure = season.snow ? 1.5 : 1.12; this.sun.color.set(sun.alt > -1 ? mix('#ff8a3c', '#fff1d8', up * 1.35) : '#9db8ea');
    const dusk = Math.max(0, Math.min(1, (sun.alt + 7) / 9)); this.sky.intensity = 0.85 + 0.6 * dusk + (season.snow ? 0.7 : 0.25) * up; this.sky.color.set(mix('#5d74a8', season.snow ? '#dfeafa' : '#d3e6fb', dusk)); this.sky.groundColor.set(season.snow ? '#c9d2dc' : '#8a8468');
    const sky = mix(mix('#1b2540', '#f0bf94', (sun.alt + 9) / 10), season.snow ? '#dbe6ee' : '#c6e2f0', (sun.alt - 1) / 16);
    this.heaven.paint(sky, mix('#0b1228', season.snow ? '#8fb2d0' : '#4387c9', (sun.alt + 8) / 18), sun); this.heaven.dome.scale.setScalar(R * 12); this.heaven.dome.position.set(w / 2, 0, h / 2);
    this.scene.fog = new THREE.Fog(sky, R * 2.4, R * 8.5);
    // when it gets dark a lamp goes on in the house
    const dark = Math.max(0, Math.min(1, (3 - sun.alt) / 6)), house = this.project.objects.find((o) => o.type === 'building');
    M.window.emissive.set('#ffb45c'); M.window.emissiveIntensity = dark * 1.5; this.lamp.intensity = house ? dark * 16 : 0;
    if (house) { const along = house.h > house.w, a = -((house.rot || 0) * Math.PI) / 180 + (along ? Math.PI / 2 : 0), d = Math.min(house.w, house.h) / 2 + 1.1; this.lamp.position.set(house.x + Math.sin(a) * d, 2.1, house.y + Math.cos(a) * d); }
  }
  mark(project, { patches }, id) {
    this.clear(this.marks);
    const o = id && (project.objects.find((x) => x.id === id) ?? patches.find((x) => x.id === id));
    if (!o) return;
    const h = o.type ? { building: o.height ?? 4, tree: o.height ?? 6, hedge: o.height ?? 1.8, greenhouse: 2.6, tunnel: 2.6, coop: 1.9, compost: 1 }[o.type] ?? groundOf(o) + 0.1 : 0.5, b = new THREE.BoxGeometry(o.w + 0.06, h, o.h + 0.06);
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(b), new THREE.LineBasicMaterial({ color: '#ff5a1f', depthTest: false })); b.dispose();
    line.position.set(o.x, (o.type ? 0 : o.z) + h / 2, o.y); line.rotation.y = (-(o.rot || 0) * Math.PI) / 180; line.renderOrder = 4; this.marks.add(line);
  }
  /** What is under the pointer: { id } of a planting or object, and { ground: [x, y] } where somebody can walk to. Glass and foil let the click through. */
  at(e) {
    const r = this.dom.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    let glass = null;
    for (const hit of ray.intersectObjects([this.things, this.plants], true)) {
      const id = hit.object.userData.ids?.[hit.instanceId] ?? hit.object.userData.id, on = [hit.point.x, hit.point.z];
      if (!id) return { id: glass, ground: on };
      if (hit.object.material === M.glass || hit.object.material === M.foil || hit.object.material === M.frame) { glass ??= id; continue; }
      return { id, ground: ['path', 'lawn'].includes(this.project.objects.find((o) => o.id === id)?.type) ? on : null };
    }
    return { id: glass, ground: null };
  }
}
