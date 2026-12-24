// Hours of direct sun on a spot, with the shade of buildings, trees and hedges. Low northern sun gives long shadows.
import { OBJECTS } from '../core/model.js';
import { CROP } from '../data/crops.js';
import { toWorld, toLocal } from '../core/geom.js';

const RAD = Math.PI / 180;

/** Height and direction (degrees, 0 = north, clockwise) of the sun at an hour angle. */
export function sunAt(lat, doy, hour) {
  const decl = -23.44 * Math.cos((2 * Math.PI * (doy + 10)) / 365.25) * RAD, h = (hour - 12) * 15 * RAD, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(decl) + Math.cos(f) * Math.cos(decl) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(decl) * Math.cos(f));
  return { alt: alt / RAD, az: (az / RAD + 180) % 360 };
}
/** Half a metre a year, up to 4 m; a walnut 8 m. */
export const treeHeight = (p, year) => Math.min(p.crop === 'walnut' ? 8 : 4, 1 + (year - p.year) / 2);
/** Fruit trees that were planted: they grow, and shade like a row of leaves. */
const planted = (project) => project.plantings.filter((p) => CROP.get(p.crop).kind === 'tree' && project.year > p.year && !(p.until < project.year)).map((p) => {
  const bed = project.objects.find((o) => o.id === p.bed);
  return bed && { type: 'hedge', id: bed.id, ...toWorld(bed, { x: p.x + p.w / 2 - bed.w / 2, y: p.y + p.h / 2 - bed.h / 2 }), w: p.w, h: p.h, rot: bed.rot, height: treeHeight(p, project.year) };
}).filter(Boolean);
export const blockers = (project) => [...project.objects.filter((o) => (o.height ?? OBJECTS[o.type].height ?? 0) > 0), ...planted(project)];

/** Distance along the direction (ux, uy) at which the ray from p enters the object; null when it misses. */
function enter(o, p, ux, uy) {
  const a = toLocal(o, p), q = toLocal(o, { x: p.x + ux, y: p.y + uy }), dx = q.x - a.x, dy = q.y - a.y, W = o.w / 2, H = o.h / 2;
  if (OBJECTS[o.type].round) {
    const A = (dx / W) ** 2 + (dy / H) ** 2, B = 2 * ((a.x * dx) / W ** 2 + (a.y * dy) / H ** 2), C = (a.x / W) ** 2 + (a.y / H) ** 2 - 1, D = B * B - 4 * A * C;
    if (D < 0) return null;
    const r = Math.sqrt(D), far = (-B + r) / (2 * A);
    return far < 0 ? null : Math.max(0, (-B - r) / (2 * A));
  }
  let t0 = 0, t1 = Infinity;
  for (const [s, d, R] of [[a.x, dx, W], [a.y, dy, H]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(s) > R) return null; continue; }
    const u = (-R - s) / d, v = (R - s) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : null;
}

export function sunHours(project, lat, point, doy, objects = blockers(project)) {
  const step = 1 / 3, north = project.garden.north || 0;
  let hours = 0;
  for (let t = step / 2; t < 24; t += step) {
    const { alt, az } = sunAt(lat, doy, t);
    if (alt < 3) continue;
    const a = (az + north) * RAD, ux = Math.sin(a), uy = -Math.cos(a), rise = Math.tan(alt * RAD);
    if (!objects.some((o) => { const d = enter(o, point, ux, uy); return d != null && (o.height ?? OBJECTS[o.type].height) > d * rise; })) hours += step;
  }
  return hours;
}
/** Mean over five spots of the bed. */
export function bedSun(project, lat, bed, doy) {
  const objects = blockers(project).filter((o) => o.id !== bed.id);
  const pts = [[0, 0], [-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]].map(([i, j]) => toWorld(bed, { x: i * bed.w, y: j * bed.h }));
  return pts.reduce((s, p) => s + sunHours(project, lat, p, doy, objects), 0) / pts.length;
}
/** Growing season: the mean of mid-May, midsummer and mid-August. */
export const seasonSun = (project, lat, bed) => [135, 172, 227].reduce((s, d) => s + bedSun(project, lat, bed, d), 0) / 3;
