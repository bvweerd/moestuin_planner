import { corners } from '../core/geom.js';

// The points of the garden that it is laid down by in augmented reality; the laying down itself is ui/common/align.js.
/** The point of the plan that comes where one aims: the near side of the first bed. Not the edge of the plot: from there the beds may be out of sight. */
export function nearBed({ garden, objects }, isBed) {
  const near = objects.filter(isBed).map((o) => { const c = corners(o), y = Math.max(...c.map((p) => p.y)); return { x: o.x, y }; });
  if (!near.length) return [garden.w / 2, garden.h];
  const x = near.reduce((s, p) => s + p.x, 0) / near.length, y = Math.max(...near.map((p) => p.y)), way = (p) => Math.hypot(p.x - x, p.y - y), best = near.reduce((a, b) => (way(b) < way(a) - 1e-6 ? b : a));
  return [best.x, best.y];
}
/** Two corners of an object that are easy to find outside: the ends of its long side, the one nearest to the bottom of the plan. */
export function longSide({ x, y, w, h, rot = 0 }) {
  const a = (rot * Math.PI) / 180, at = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)], [u, v] = [w / 2, h / 2];
  const sides = w >= h ? [[at(-u, v), at(u, v)], [at(-u, -v), at(u, -v)]] : [[at(-u, -v), at(-u, v)], [at(u, -v), at(u, v)]], low = (l) => l[0][1] + l[1][1];
  const best = low(sides[1]) > low(sides[0]) + 1e-6 ? sides[1] : sides[0];
  return best[0][0] < best[1][0] - 1e-6 || (Math.abs(best[0][0] - best[1][0]) <= 1e-6 && best[0][1] > best[1][1]) ? best : [best[1], best[0]]; // from left to right, or from the bottom up
}
