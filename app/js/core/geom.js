// Objects are rectangles around a centre (x, y in metres, y down), w × h, turned rot degrees clockwise.
const RAD = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const snap = (v, step) => (step ? Math.round(v / step) * step : v);
export const round = (v, n = 2) => +v.toFixed(n);

export function toWorld(o, p) {
  const a = (o.rot || 0) * RAD, c = Math.cos(a), s = Math.sin(a);
  return { x: o.x + p.x * c - p.y * s, y: o.y + p.x * s + p.y * c };
}
/** World → coordinates around the centre of the object. */
export function toLocal(o, p) {
  const a = (o.rot || 0) * RAD, c = Math.cos(a), s = Math.sin(a), dx = p.x - o.x, dy = p.y - o.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}
export const corners = (o) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld(o, { x: i * o.w / 2, y: j * o.h / 2 }));
export function contains(o, p) { const q = toLocal(o, p); return Math.abs(q.x) <= o.w / 2 && Math.abs(q.y) <= o.h / 2; }
export function bounds(list) {
  const p = list.flatMap(corners);
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
/** Do two rectangles { x, y, w, h } (corner, not centre) overlap by more than a hair? */
export const overlaps = (a, b, e = 0.01) => a.x + e < b.x + b.w && b.x + e < a.x + a.w && a.y + e < b.y + b.h && b.y + e < a.y + a.h;

/** Do two turned rectangles overlap? (separating axes) */
export function collide(a, b) {
  const A = corners(a), B = corners(b);
  for (const o of [a, b]) for (const t of [0, 90]) {
    const r = ((o.rot || 0) + t) * RAD, ax = Math.cos(r), ay = Math.sin(r);
    const pa = A.map((p) => p.x * ax + p.y * ay), pb = B.map((p) => p.x * ax + p.y * ay);
    if (Math.max(...pa) <= Math.min(...pb) + 0.01 || Math.max(...pb) <= Math.min(...pa) + 0.01) return false;
  }
  return true;
}
/** The area that two rectangles in one bed (corner, width, height) have in common. */
export const shared = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
