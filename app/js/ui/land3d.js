// Around the garden in 3D: the sky (sun, clouds, stars, moon) and the landscape. Low meadows with poplars and a windmill in the
// Netherlands, hills with spruces and a red barn in Sweden. A backdrop, not the real surroundings of the garden.
import * as THREE from 'three';
import { chance, mix } from '../output/scene.js';
import { M, mat, face, box, bar, tile, fuse } from './surfaces3d.js';
import { shapeOf } from './plants3d.js';

/** One clock for everything that moves: seconds, and how hard the wind blows (0: nothing moves). */
export const wind = { time: { value: 0 }, force: { value: 1 } };
const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return v; }`;
const rgb = (hex) => new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)); // as on the screen: the sky is not lit

export class Sky {
  constructor() {
    this.u = { low: { value: rgb('#bfe0f2') }, high: { value: rgb('#5b9bd0') }, sun: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 }, warm: { value: 0 }, time: wind.time };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 low, high, sun, moon; uniform float day, warm, time; varying vec3 d; ${NOISE}
        void main() {
          vec3 n = normalize(d); float up = max(n.y, 0.), s = max(dot(n, sun), 0.);
          vec3 c = mix(low, high, pow(smoothstep(0., .75, up), .6));
          c += vec3(1., .42, .12) * warm * (.5 * pow(s, 5.) + .25 * pow(s, 1.5)) * (1. - smoothstep(0., .55, up)); // the glow of a low sun
          c += vec3(1., .93, .78) * day * (.22 * pow(s, 40.) + .12 * pow(s, 8.));
          c = mix(c, vec3(1., .97, .88), smoothstep(.9993, .9996, s) * smoothstep(-.02, .01, n.y));
          float night = 1. - day;
          if (night > .01 && n.y > 0.) {
            vec2 q = vec2(atan(n.z, n.x) * 60., n.y * 75.), at = floor(q); float r = hash(at);
            float star = step(.965, r) * (1. - smoothstep(.02, .22, length(fract(q) - .5))) * (.6 + .4 * sin(time * 2. + r * 900.));
            float m = dot(n, moon);
            c += night * (vec3(star) * smoothstep(.02, .3, n.y) + vec3(.55, .62, .8) * .25 * pow(max(m, 0.), 60.));
            c = mix(c, vec3(.96, .95, .88) * (.86 + .14 * noise(n.xz * 60.)), night * smoothstep(.9991, .9994, m));
          }
          if (n.y > .01) { // clouds: a flat layer high above, thin at the horizon
            vec2 p = n.xz / (n.y + .13) * 1.15 + vec2(time * .006, time * .002);
            float k = fbm(p), v = smoothstep(.47, .78, k) * smoothstep(.01, .16, n.y), lit = clamp((k - fbm(p + sun.xz * .22)) * 2.2 + .62, 0., 1.);
            vec3 cloud = mix(mix(low, vec3(.62, .67, .74), .5), mix(vec3(1.), vec3(1., .74, .55), warm), lit) * mix(.16, 1., day);
            c = mix(c, cloud, v * mix(.55, .86, day));
          }
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.dome.raycast = () => {};
  }
  /** @param low the colour at the horizon @param high in the zenith @param sun where it stands (x, y, z up) and its alt */
  paint(low, high, sun) {
    const u = this.u, f = (v) => Math.max(0, Math.min(1, v));
    u.low.value = rgb(low); u.high.value = rgb(high); u.sun.value.set(sun.x, sun.z, sun.y).normalize(); u.moon.value.copy(moonOf(sun));
    u.day.value = f((sun.alt + 7) / 11); u.warm.value = f((sun.alt + 7) / 6) * f((17 - sun.alt) / 14);
  }
}
/** The moon stands opposite the sun, but always high enough to be seen: a picture, not an almanac. */
export const moonOf = (sun) => new THREE.Vector3(-sun.x, Math.max(0.42, -sun.z), -sun.y).normalize();

/** Ground with large patches of lighter and darker green; `parcels`: outside the garden also fields, seen from metres `from` on. */
export function groundMat(color, grain, parcels = null) {
  const m = mat(color, {}, grain), u = { from: { value: parcels?.from ?? 1e9 }, mid: { value: parcels?.mid ?? new THREE.Vector2() }, ditch: { value: parcels?.ditch ?? 0 }, vary: { value: grain ? 1 : 0.3 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLand; uniform float from, ditch, vary; uniform vec2 mid; ${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= 1. + vary * (.34 * (fbm(vLand * .22) - .47) + .22 * (noise(vLand * 1.7) - .5));
      float away = smoothstep(from, from * 1.25, distance(vLand, mid));
      if (away > 0.) {
        vec2 q = mat2(.96, -.28, .28, .96) * vLand / vec2(62., 27.); q.x += floor(q.y) * .37; vec2 cell = floor(q), f = fract(q); float r = hash(cell);
        vec3 crop = r < .3 ? vec3(1.32, 1.16, .62) : r < .5 ? vec3(.78, .94, .72) : r < .62 ? vec3(1.18, .92, .72) : vec3(1.02, 1.08, .92);
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.), crop, vary), away);
        float side = min(min(f.y, 1. - f.y) * 27., min(f.x, 1. - f.x) * 62.);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.13, .2, .1), vec3(.2, .34, .42), ditch), away * vary * (1. - smoothstep(.7, 1.3, side)));
      }`);
  };
  return m;
}

/** Height of the land at a distance from the garden; flat round the garden itself. */
function heightAt(x, z, R, hills) {
  const d = Math.hypot(x, z) / R, f = Math.max(0, Math.min(1, (d - 1.7) / 4)), a = Math.atan2(z, x);
  return hills * R * f * f * (0.62 + 0.38 * Math.sin(a * 3 + 1) + 0.25 * Math.sin(a * 7 + d * 1.6));
}
const dummy = new THREE.Object3D(), color = new THREE.Color();

/** The landscape as a group with its middle in the origin; R: its measure in metres. userData.sails turns. */
export function landscape(R, season, country, leafMat, woodMat, grass) {
  const g = new THREE.Group(), se = country === 'se', hills = se ? 0.42 : 0.012, snow = season.snow, bare = season.leaves === 'bare';
  const ground = groundMat(snow ? '#f1f6fb' : mix(grass, se ? '#4c7440' : '#6b9246', 0.4), snow ? null : 'grass', { from: R * 1.45, mid: g.userData.mid = new THREE.Vector2(), ditch: se ? 0 : 1 });
  const rings = 30, geo = new THREE.RingGeometry(0.001, 1, 96, rings), at = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), d = Math.hypot(x, y) || 1, k = (d ** 2 * R * 9) / d, X = x * k, Z = y * k; // the rings are denser near the garden
    at.setXYZ(i, X, heightAt(X, Z, R, hills) - 0.03, Z); uv.setXY(i, X / 2.5, Z / 2.5);
  }
  const idx = geo.index; for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); }
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, ground); land.receiveShadow = true; g.add(land); g.userData.ground = ground;

  const round = [], spruce = [], big = Math.max(1, R / 60);
  for (let i = 0; i < (se ? 1100 : 150); i++) { // Sweden: woods with clearings; the Netherlands: here and there a tree
    const a = chance(i, 41) * Math.PI * 2, d = R * (se ? 2.7 + 3.6 * chance(i, 42) ** 1.4 : 1.9 + 4 * chance(i, 42));
    if (se && Math.sin(a * 5 + 0.6) + 0.5 * Math.sin(a * 2) < -0.72 && d < R * 4) continue;
    (se && chance(i, 43) < 0.8 ? spruce : round).push([a, d, (se ? 9 : 7) * big * (0.7 + 0.7 * chance(i, 44)), 0.85]);
  }
  if (!se) for (let row = 0; row < 5; row++) { // rows of poplars along the roads
    const a = 0.7 + row * 1.27, far = R * (2.7 + 0.8 * chance(row, 45)), n = 16;
    for (let i = 0; i < n; i++) { const t = (i - n / 2) * 8, x = Math.cos(a) * far - Math.sin(a) * t, z = Math.sin(a) * far + Math.cos(a) * t; round.push([Math.atan2(z, x), Math.hypot(x, z), (13 + 3 * chance(i, row)) * big, 0.34]); }
  }
  const autumn = season.leaves === 'autumn', bud = season.leaves === 'bud', plant = (shape, list, part, m, tint) => {
    if (!list.length || (part === 'leaf' && !tint)) return;
    const mesh = new THREE.InstancedMesh(shapeOf(shape)[part], m, list.length);
    list.forEach(([a, d, tall, wide], i) => {
      const x = Math.cos(a) * d, z = Math.sin(a) * d; dummy.position.set(x, heightAt(x, z, R, hills) - 0.1, z); dummy.rotation.set(0, i, 0); dummy.scale.set(tall * wide, tall, tall * wide); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      if (part === 'leaf') mesh.setColorAt(i, color.set(tint(i)));
    });
    mesh.frustumCulled = false; mesh.userData.shared = true; g.add(mesh);
  };
  const leafy = bare ? null : (i) => mix(autumn ? ['#d08a34', '#b9622b', '#d9b13f'][i % 3] : bud ? '#a3bb68' : '#5f9348', '#3f6b3a', chance(i, 4) * (autumn ? 0.3 : 0.6));
  plant('fartree', round, 'leaf', leafMat, leafy); plant('fartree', round, 'wood', woodMat);
  plant('spruce', spruce, 'leaf', leafMat, (i) => mix(mix('#2f5a3a', '#42704a', chance(i, 6)), '#f4f8fb', snow ? 0.55 : 0));

  if (se) { // a red barn at the edge of the wood
    const barn = new THREE.Group(), l = 7, w = 4, e = 3.4, top = 6.2;
    barn.add(...[-1, 1].map((s) => face([[-l, 0, s * w], [l, 0, s * w], [l, e, s * w], [-l, e, s * w]], M.falu)), ...[-l, l].map((x) => face([[x, 0, -w], [x, 0, w], [x, e, w], [x, top, 0], [x, e, -w]], M.falu)), ...[-1, 1].map((s) => face([[-l - 0.4, top, 0], [l + 0.4, top, 0], [l + 0.4, e - 0.3, s * (w + 0.4)], [-l - 0.4, e - 0.3, s * (w + 0.4)]], snow ? M.snow : M.roof)), box(3, 2.8, 0.1, M.trim, 0, 0, w), box(2.7, 2.65, 0.14, M.dark, 0, 0, w));
    for (const x of [-l, l]) for (const z of [-w, w]) barn.add(box(0.25, e, 0.25, M.trim, x, 0, z));
    const x = R * 1.25, z = -R * 2.15; barn.position.set(x, heightAt(x, z, R, hills) - 0.2, z); barn.rotation.y = -0.45; barn.scale.setScalar(Math.max(1, R / 45)); fuse(barn); g.add(barn);
  } else {
    const mill = new THREE.Group(), sails = new THREE.Group(), cone = (a, b, h, y, m) => { const c = new THREE.Mesh(tile(new THREE.CylinderGeometry(a, b, h, 8), 12, h, m), m); c.position.y = y + h / 2; return c; };
    mill.add(cone(3.1, 3.5, 4.5, 0, M.brick), cone(1.7, 3, 8.5, 4.5, M.thatch), cone(4.3, 4.3, 0.18, 4.4, M.wood), cone(1.1, 1.9, 1.9, 13, M.thatch));
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; mill.add(bar([Math.cos(a) * 4.2, 4.5, Math.sin(a) * 4.2], [Math.cos(a) * 4.2, 5.5, Math.sin(a) * 4.2], 0.05, M.trim)); }
    for (let k = 0; k < 4; k++) {
      const arm = new THREE.Group(); arm.add(box(0.24, 9.2, 0.2, M.dark));
      for (let y = 1.8; y < 9.1; y += 0.7) arm.add(box(1.7, 0.09, 0.07, M.trim, 0.85, y, 0));
      arm.add(box(0.08, 7.4, 0.07, M.trim, 1.7, 1.8, 0), face([[0.1, 1.9, 0.06], [1.6, 1.9, 0.06], [1.6, 9, 0.06], [0.1, 9, 0.06]], M.sail));
      arm.rotation.z = (k * Math.PI) / 2 + 0.4; sails.add(arm);
    }
    fuse(sails); fuse(mill); sails.position.set(0, 13.8, 2.5); mill.add(sails, bar([0, 13.8, 0], [0, 13.8, 2.6], 0.22, M.dark));
    const x = R * 0.95, z = -R * 2.05; mill.position.set(x, heightAt(x, z, R, hills) - 0.1, z); mill.rotation.y = -0.35; mill.scale.setScalar(Math.max(1, R / 50)); g.userData.sails = sails; g.add(mill);
  }
  return g;
}
