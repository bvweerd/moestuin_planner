// What moves in the 3D garden: snow, falling leaves and blossom, butterflies, birds, fireflies, smoke and hens. All of it is for
// the eye: none of it is a forecast. Points move in the shader, the few animals on the processor.
import * as THREE from 'three';
import { chance } from '../output/scene.js';
import { wind } from './land3d.js';

const HALF = 14; // metres round the eye in which something falls
/** Points that fall round the camera and come in again at the other side. */
function falling() {
  const n = 1500, a = new Float32Array(n * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < n * 3; i++) a[i] = chance(i, 51);
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const u = { time: wind.time, eye: { value: new THREE.Vector3() }, speed: { value: 1 }, big: { value: 0.03 }, tint: { value: new THREE.Color() }, flat_: { value: 0 }, high: { value: 600 }, light: { value: 1 } };
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, speed, big, high; uniform vec3 eye; varying float r, shown;
      void main() {
        r = fract(position.x * 91.7 + position.z * 37.1); vec3 size = vec3(${2 * HALF}., 12., ${2 * HALF}.);
        vec3 q = position * size; q.y -= time * speed * (.7 + .6 * r); q.x += time * speed * .35 + sin(time * (.8 + r) + r * 40.) * .35; q.z += cos(time * (.7 + r) + r * 60.) * .3;
        q = mod(q - eye, size) - size * .5 + eye; shown = step(0.02, q.y);
        vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(big * high * (.6 + .8 * r) / -v.z, 1., 18.);
      }`,
    fragmentShader: `uniform vec3 tint; uniform float flat_, time, light; varying float r, shown;
      void main() {
        if (shown < .5) discard; vec2 p = gl_PointCoord - .5; float a = time * (1. + 2. * r) + r * 30.; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; p.y *= 1. + flat_ * (1.2 + sin(a * 1.7));
        float d = length(p); if (d > .5) discard; gl_FragColor = vec4(tint * light * (.75 + .5 * r * flat_), mix(1. - smoothstep(.1, .5, d), 1., flat_));
        #include <colorspace_fragment>
      }`,
  }));
  p.frustumCulled = false; p.userData.u = u; p.userData.shared = true; return p;
}
/** Smoke that rises from a chimney. */
function plume() {
  const n = 26, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([i / n, chance(i, 61), chance(i, 62)], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const u = { time: wind.time, high: { value: 600 }, light: { value: 1 } }, p = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, high; varying float t; void main() { t = fract(position.x + time * .07); vec4 v = modelViewMatrix * vec4(t * t * 2.4 + (position.y - .5) * t, t * 3.4, (position.z - .5) * t, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.22 + 1.1 * t) * high / -v.z, 1., 160.); }`,
    fragmentShader: 'uniform float light; varying float t; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.9, .91, .93) * light, .3 * (1. - t) * smoothstep(0., .08, t) * (1. - smoothstep(.08, .5, d))); }',
  }));
  p.frustumCulled = false; p.userData.u = u; return p;
}
function fireflies() {
  const n = 46, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = chance(i, 71);
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const u = { time: wind.time, high: { value: 600 }, plot: { value: new THREE.Vector2() } }, p = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float time, high; uniform vec2 plot; varying float on; void main() { float r = fract(position.x * 53.); vec3 q = vec3(position.x * plot.x, .25 + position.y * 1.5, position.z * plot.y) + vec3(sin(time * .5 + r * 40.), .3 * sin(time * .8 + r * 70.), cos(time * .4 + r * 50.)) * .8;
      on = pow(.5 + .5 * sin(time * 1.7 + r * 90.), 3.); vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(.16 * high / -v.z, 3., 26.); }`,
    fragmentShader: 'varying float on; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.85, 1., .35) * on * (pow(max(0., 1. - d * 2.), 3.) + smoothstep(.14, .06, d)), 1.); }',
  }));
  p.frustumCulled = false; p.userData.u = u; return p;
}
/** Two wings that hinge along x; the shape is a list of points of one wing. */
function winged(points, color) {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, z]) => [x, 0, z * s]), 3)); w.setIndex(Array.from({ length: points.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat()); w.computeVertexNormals(); g.add(new THREE.Mesh(w, m)); }
  g.userData.flap = (a) => { g.children[0].rotation.x = a; g.children[1].rotation.x = -a; };
  return g;
}
const BUTTERFLY = [[0, 0], [0.9, 0.55], [0.75, 1], [0.1, 0.75], [-0.5, 0.95], [-0.75, 0.5]], BIRD = [[0.25, 0], [0.22, 0.45], [-0.12, 1.15], [-0.05, 0.45], [-0.3, 0]];

export class Life {
  constructor() {
    this.group = new THREE.Group(); this.fall = falling(); this.smoke = plume(); this.fire = fireflies();
    this.butterflies = ['#f2efe2', '#e98a2c', '#f0d24a', '#7fa3df', '#c4472f', '#f5f1e6'].map((c, i) => { const b = winged(BUTTERFLY, c); b.scale.setScalar(0.045 + 0.012 * (i % 3)); return b; });
    this.birds = Array.from({ length: 7 }, () => winged(BIRD, '#39404a'));
    this.group.add(this.fall, this.smoke, this.fire, ...this.butterflies, ...this.birds); this.hens = [];
  }
  /** What there is on this day and hour. o: { season, alt, R, garden, plants, chimney, light } */
  set({ season, alt, R, garden, plants, chimney, light }) {
    const kind = season.snow ? 'snow' : season.leaves === 'autumn' ? 'leaf' : season.leaves === 'blossom' ? 'petal' : null, u = this.fall.userData.u;
    this.fall.visible = !!kind; this.fall.userData.low = kind === 'leaf' || kind === 'petal';
    if (kind) {
      const [n, speed, big, tint, flat] = { snow: [1500, 0.85, 0.045, '#ffffff', 0], leaf: [70, 0.55, 0.11, '#d08a30', 1], petal: [60, 0.35, 0.05, '#fbeef2', 1] }[kind];
      this.fall.geometry.setDrawRange(0, n); u.speed.value = speed; u.big.value = big; u.tint.value.set(tint); u.flat_.value = flat; u.light.value = light;
    }
    this.smoke.visible = !!chimney && season.cold; if (chimney) this.smoke.position.set(...chimney); this.smoke.userData.u.light.value = light;
    this.fire.visible = !season.snow && season.leaves === 'leaf' && !season.cold && alt < 0; this.fire.userData.u.plot.value.set(garden.w, garden.h);
    const mild = alt > 8 && ['leaf', 'blossom'].includes(season.leaves) && !season.cold, good = plants.filter((p) => p.height > 0.15 && p.height < 1.6);
    this.butterflies.forEach((b, i) => { b.visible = mild; const p = good.length ? good[Math.floor(chance(i, 81) * good.length)] : null; b.userData.home = p ? [p.x, p.z + p.height + 0.25, p.y] : [garden.w * chance(i, 82), 0.7, garden.h * chance(i, 83)]; });
    for (const b of this.birds) b.visible = alt > 0; this.R = R; this.mid = [garden.w / 2, garden.h / 2];
  }
  /** Everything one step on. eye: the camera, high: the picture's height in pixels per metre at one metre. */
  move(camera, high) {
    const t = wind.time.value; this.fall.userData.u.eye.value.copy(camera.position); for (const p of [this.fall, this.smoke, this.fire]) p.userData.u.high.value = high;
    if (this.fall.userData.low) this.fall.visible = camera.position.y < 13; // leaves do not fly over the roof
    this.butterflies.forEach((b, i) => {
      if (!b.visible) return;
      const [x, y, z] = b.userData.home, s = t * (0.35 + 0.05 * i) + i * 9; b.position.set(x + Math.sin(s) * 0.9 + 0.3 * Math.sin(s * 3.1), y + 0.22 * Math.sin(s * 2.3) + 0.05 * Math.sin(t * 9 + i), z + Math.cos(s * 0.8) * 0.9);
      b.rotation.y = s * 1.3; b.userData.flap(0.25 + 0.95 * Math.abs(Math.sin(t * 7 + i * 2)));
    });
    this.birds.forEach((b, i) => {
      if (!b.visible) return;
      const a = t * 0.05 + 2.2 - i * 0.05, r = this.R * 1.5 + (i % 2 ? 1 : -1) * i * 0.8; b.position.set(this.mid[0] + Math.cos(a) * r, 15 + this.R * 0.14 + Math.sin(t * 0.6 + i) * 0.5, this.mid[1] + Math.sin(a) * r);
      b.rotation.y = -a - Math.PI / 2; b.userData.flap(-0.1 + 0.45 * Math.sin(t * 5.5 + i * 1.7) * Math.max(0.15, Math.sin(t * 0.5 + i * 0.2)));
    });
    this.hens.forEach((h, i) => { const s = Math.sin(t * 0.5 + i * 2.1); h.rotation.y = h.userData.turn + 0.7 * Math.sin(t * 0.21 + i * 4); h.rotation.z = s > 0.25 ? -0.32 * (0.6 + 0.4 * Math.sin(t * 9 + i)) : 0; });
  }
}
