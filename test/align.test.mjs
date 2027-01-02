import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { still } from '../app/js/ui/ar3d.js';
import { onPoints, inFront, onTable, moved, dragged, inRoom } from '../app/js/ui/common/align.js';
import { longSide, nearBed } from '../app/js/output/align.js';

const G = { w: 10, h: 6 }, near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} is not ${b}`));

test('augmented reality: two corners lay the plan down in true size, not mirrored', () => {
  for (const angle of [0, 0.7, 2, -2.5]) {
    const a = [3, -4], along = [Math.cos(angle), Math.sin(angle)], p = onPoints([0, 6], [10, 6], a, [a[0] + 9 * along[0], a[1] + 9 * along[1]], true); // only the direction of the edge
    near(inRoom(p, [0, 6]), a); near(inRoom(p, [10, 6]), [a[0] + 10 * along[0], a[1] + 10 * along[1]]);
    near(inRoom(p, [0, 0]), [a[0] + 6 * along[1], a[1] - 6 * along[0]]); // the top edge lies to the left of who looks along the bottom edge
  }
  const p = onPoints([2, 5], [2, 1], [0, 0], [4.2, 0]); near(inRoom(p, [2, 5]), [0.1, 0]); near(inRoom(p, [2, 1]), [4.1, 0]); // both corners: the error is shared
  assert.equal(onPoints([0, 6], [10, 6], [0, 0], [0.1, 0.1]), null);
});
test('augmented reality: it starts in front of you, and goes along with one finger or two', () => {
  const p = inFront([5, 6], [0, -2], [0, 0]); near(inRoom(p, [5, 6]), [0, -2]); near(inRoom(p, [5, 0]), [0, -8]); near(inRoom(p, [0, 6]), [-5, -2]);
  near(inRoom(dragged(p, [[1, 1]], [[3, 0]]), [5, 6]), [2, -3]);
  const from = [[-1, -4], [1, -4]], to = [[0, -5], [0, -3]], held = from.map((x) => { const v = new THREE.Object3D(); v.position.set(p.x, 0, p.z); v.rotation.y = p.turn; v.updateMatrixWorld(); const q = v.worldToLocal(new THREE.Vector3(x[0], 0, x[1])); return [q.x, q.z]; });
  const q = dragged(p, from, to); held.forEach((x, i) => near(inRoom(q, x), to[i])); assert.equal(q.scale, 1); // what is under a finger stays under it
  assert.equal(dragged(p, from, [[-2, -4], [2, -4]]).scale, 1); const small = onTable(G, [0, 0], [0, 1]); near([dragged(small, from, [[-2, -4], [2, -4]], [0.02, 0.3]).scale], [small.scale * 2]); near([dragged(small, from, [[-99, -4], [99, -4]], [0.02, 0.3]).scale], [0.3]);
  near(inRoom(moved(p, [0, -5], [0, -5], 0.4), [5, 3]), [0, -5]);
});
test('augmented reality: the two corners of a thing that is really there', () => {
  assert.deepEqual(longSide({ x: 5, y: 3, w: 4, h: 1 }), [[3, 3.5], [7, 3.5]]); assert.deepEqual(longSide({ x: 5, y: 3, w: 1, h: 4 }), [[4.5, 5], [4.5, 1]]);
  const [p, q] = longSide({ x: 5, y: 3, w: 4, h: 1, rot: 180 }); near(p, [3, 3.5]); near(q, [7, 3.5]);
});
test('augmented reality: on the table the middle is where you aim, with the bottom edge towards you', () => {
  const p = onTable(G, [1, 1], [1, 5]);
  near(inRoom(p, [5, 3]), [1, 1]); assert.ok(inRoom(p, [5, 6])[1] > 1); near([p.scale * 10], [0.8]);
  const q = onTable(G, [0, 0], [3, 0]); assert.ok(inRoom(q, [5, 6])[0] > 0.2);
});
test('augmented reality: the same turn as three.js', () => {
  const p = onPoints([0, 6], [10, 6], [3, -4], [5, -1]), o = new THREE.Object3D(); o.position.set(p.x, 0, p.z); o.rotation.y = p.turn; o.scale.setScalar(p.scale); o.updateMatrixWorld();
  const v = new THREE.Vector3(7, 0, 2).applyMatrix4(o.matrixWorld); near(inRoom(p, [7, 2]), [v.x, v.z]);
});
test('the model for an iPhone: fewer plants of each planting, but a hedge stays whole, in the size asked', () => {
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1), m = new THREE.Matrix4(), row = (n, z, data) => { const x = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial(), n); for (let i = 0; i < n; i++) x.setMatrixAt(i, m.makeTranslation((10 * (i + 0.5)) / n, 0.05, z)); x.userData = data; return x; };
  const view = { project: { garden: { w: 10, h: 6 } }, scene: new THREE.Scene(), world: new THREE.Group(), things: new THREE.Group(), plants: new THREE.Group() }; view.scene.add(view.world.add(view.things, view.plants));
  view.things.add(row(40, 1, {})); view.plants.add(row(20000, 3, { ids: Array.from({ length: 20000 }, (_, i) => (i < 5 ? 'few' : 'many')) }));
  const out = still(view, 0.8), count = (z) => { let n = 0; out.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (Math.abs(a.getZ(i) - z) < 0.2) n++; }); return n; };
  assert.equal(count(1) / 36, 40); assert.ok(count(3) / 36 > 2000 && count(3) / 36 < 4000, `${count(3) / 36}`);
  const size = new THREE.Box3().setFromObject(out).getSize(new THREE.Vector3()); assert.ok(size.x > 0.75 && size.x < 0.82, `${size.x}`);
});
test('augmented reality: a bed comes where you aim, however far it is from the edge of the plot', () => {
  const bed = (o) => o.type === 'bed', garden = { w: 30, h: 40 };
  assert.deepEqual(nearBed({ garden, objects: [] }, bed), [15, 40]);
  const objects = [{ type: 'building', x: 5, y: 38, w: 4, h: 3 }, { type: 'bed', x: 20, y: 5, w: 1, h: 4 }, { type: 'bed', x: 22, y: 5, w: 1, h: 4 }, { type: 'bed', x: 21, y: 9, w: 4, h: 1 }];
  assert.deepEqual(nearBed({ garden, objects }, bed), [21, 9.5]); near(inRoom(inFront(nearBed({ garden, objects }, bed), [0, -3], [0, 0]), [21, 9.5]), [0, -3]);
});
