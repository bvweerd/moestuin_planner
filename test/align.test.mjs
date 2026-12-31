import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { alongEdge, onTable, inRoom } from '../app/js/output/align.js';

const G = { w: 10, h: 6 }, near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} is not ${b}`));

test('augmented reality: two points along the bottom edge lay the plan down in true size, not mirrored', () => {
  for (const angle of [0, 0.7, 2, -2.5]) {
    const a = [3, -4], along = [Math.cos(angle), Math.sin(angle)], p = alongEdge(G, a, [a[0] + 4 * along[0], a[1] + 4 * along[1]]);
    near(inRoom(p, [0, 6]), a); near(inRoom(p, [10, 6]), [a[0] + 10 * along[0], a[1] + 10 * along[1]]);
    near(inRoom(p, [0, 0]), [a[0] + 6 * along[1], a[1] - 6 * along[0]]); // the top edge lies to the left of who looks along the bottom edge
  }
  assert.equal(alongEdge(G, [0, 0], [0.1, 0.1]), null);
});
test('augmented reality: on the table the middle is where you aim, with the bottom edge towards you', () => {
  const p = onTable(G, [1, 1], [1, 5]);
  near(inRoom(p, [5, 3]), [1, 1]); assert.ok(inRoom(p, [5, 6])[1] > 1); near([p.scale * 10], [0.8]);
  const q = onTable(G, [0, 0], [3, 0]); assert.ok(inRoom(q, [5, 6])[0] > 0.2);
});
test('augmented reality: the same turn as three.js', () => {
  const p = alongEdge(G, [3, -4], [5, -1]), o = new THREE.Object3D(); o.position.set(p.x, 0, p.z); o.rotation.y = p.turn; o.scale.setScalar(p.scale); o.updateMatrixWorld();
  const v = new THREE.Vector3(7, 0, 2).applyMatrix4(o.matrixWorld); near(inRoom(p, [7, 2]), [v.x, v.z]);
});
