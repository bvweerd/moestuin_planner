// Where the garden comes to lie in the room (augmented reality). The garden runs from (0, 0) to (w, h) on the plan, x to the right and
// y down; the room has x and z level and y up, in metres. The answer { x, z, turn, scale } puts a point p of the plan at
// (x, z) + scale · turned(p), with turn in radians round the vertical as three.js counts it.
const put = (turn, scale, at, p) => { const c = Math.cos(turn), s = Math.sin(turn); return { x: at[0] - scale * (p[0] * c + p[1] * s), z: at[1] - scale * (-p[0] * s + p[1] * c), turn, scale }; };

/** True size: a is the bottom left corner of the plan, b any other point along its bottom edge. Null when they are too close to tell a direction. */
export function alongEdge(garden, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  return Math.hypot(dx, dz) < 0.3 ? null : put(Math.atan2(-dz, dx), 1, a, [0, garden.h]);
}
/** A model of at most `size` metres with its middle at a point, the bottom edge of the plan towards who looks at it. */
export function onTable(garden, at, eye, size = 0.8) {
  return put(Math.atan2(eye[0] - at[0], eye[1] - at[1]), size / Math.max(garden.w, garden.h), at, [garden.w / 2, garden.h / 2]);
}
/** A point of the plan in the room, as [x, z]. */
export function inRoom({ x, z, turn, scale }, [px, py]) { const c = Math.cos(turn), s = Math.sin(turn); return [x + scale * (px * c + py * s), z + scale * (-px * s + py * c)]; }
