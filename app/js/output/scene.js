// What the garden looks like on a day, without drawing it: which plants stand where, how big, in which colours; the season
// and the sun. ui/garden3d.js turns it into triangles. Metres; x to the right, y down as on the plan, z up.
import { LOOKS } from '../data/looks.js';
import { modelOf } from '../data/crops.js';
import { grid, isActive } from '../plan/schedule.js';
import { monthly } from '../plan/climate.js';
import { sunAt, treeHeight } from '../analysis/sun.js';
import { toWorld, clamp } from '../core/geom.js';
import { doyOf, yearOf } from '../core/dates.js';

const MANY = 13000; // plants drawn at most in the whole garden; a field is then drawn thinner
const smooth = (v) => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };
/** A number from 0 to 1 that is always the same for the same plant. */
export function chance(a, b = 0) { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
export function mix(a, b, f) {
  const c = (s, i) => parseInt(s.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * clamp(f, 0, 1)).toString(16).padStart(2, '0')).join('')}`;
}

/** bare, bud, blossom, leaf or autumn, whether snow lies and whether the stove burns (cold). A rough picture: later in spring and earlier in autumn to the north. */
export function season(climate, day) {
  const d = doyOf(day), out = 112 + (climate.lat - 52) * 2.5, fall = 312 - (climate.lat - 52) * 2.5;
  const leaves = d < out - 12 || d > fall ? 'bare' : d < out ? 'bud' : d < out + 14 ? 'blossom' : d > fall - 24 ? 'autumn' : 'leaf';
  return { leaves, snow: monthly(climate.temp, d) < -1, cold: monthly(climate.temp, d) < 9, green: smooth((monthly(climate.temp, d) - 1) / 9) };
}

/** Direction to the sun and its height in degrees; hour is sun time (12 = the sun in the south). */
export function sunOn(project, climate, day, hour) {
  const { alt, az } = sunAt(climate.lat, doyOf(day), hour), a = ((az + (project.garden.north || 0)) * Math.PI) / 180, f = Math.cos((alt * Math.PI) / 180);
  return { alt, x: Math.sin(a) * f, y: -Math.cos(a) * f, z: Math.sin((alt * Math.PI) / 180) };
}

/** size: 0–1 of full-grown; ripe: is there something to pick (or gold in the field); flower: in bloom. */
export function growth({ p, s }, day, when, climate) {
  const c = s.crop, h = s.harvest;
  if (c.perennial) {
    const d = doyOf(day), age = yearOf(day) - p.year, leafy = when.leaves !== 'bare', ripe = h != null && day >= h - 12 && day <= s.end;
    if (c.kind === 'tree') return { size: 1, ripe, flower: when.leaves === 'blossom', leafy };
    if (LOOKS[modelOf(c)][0] === 'berry' || LOOKS[modelOf(c)][0] === 'vine') return { size: clamp(0.45 + age * 0.25, 0, 1), ripe, flower: when.leaves === 'blossom', leafy };
    const up = 80 + (climate.lat - 52) * 3; // dies back to the ground in winter
    return { size: Math.max(0.12, smooth((d - up) / 60) * (1 - smooth((d - 285) / 25)) * clamp(0.5 + age * 0.3, 0, 1)), ripe, flower: false, leafy: true };
  }
  const end = h ?? s.to;
  if (c.autumn && end - s.from > 150) { // stands small through the winter
    const f = (day - (end - 115)) / 75;
    return { size: 0.12 + 0.88 * smooth(f), ripe: day >= end - 25, flower: day > end - 85 && day < end - 50, leafy: true };
  }
  const start = s.sow == null && s.method !== 'bought' ? 0.08 : 0.22, len = Math.max(20, end - s.from);
  return { size: start + (1 - start) * smooth(((day - s.from) / len) * 1.15), ripe: h != null && day >= h - Math.min(12, len * 0.15), flower: day > s.from + len * 0.5, leafy: true };
}

/** Where the plants stand in the planting, in metres from its corner; at most `max`, then spread wider. */
function places(p, crop, max) {
  const x = p.w >= p.h, L = Math.max(p.w, p.h), W = Math.min(p.w, p.h);
  let rows, per;
  if (crop.rate) { const cell = Math.max(0.2, Math.sqrt((L * W) / max)); rows = Math.max(1, Math.round(W / cell)); per = Math.max(1, Math.round(L / cell)); }
  else { const g = grid(p, crop); rows = g.rows; per = Math.max(1, Math.min(g.perRow, Math.floor(max / rows))); }
  if (rows * per > max) { rows = Math.max(1, Math.floor(Math.sqrt((max * W) / L))); per = Math.max(1, Math.floor(max / rows)); }
  const out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < per; j++) { const a = (L * (j + 0.5)) / per, b = (W * (i + 0.5)) / rows; out.push(x ? [a, b] : [b, a]); }
  return { list: out, a: L / per, b: W / rows };
}

/**
 * The whole picture: { season, patches, plants }. patches: the ground of each planting (with fleece or not); plants:
 * { shape, x, y, z, turn, width, height, leaf, fruit, id }, fruit null when there is nothing to see. most: how many plants at most.
 */
export function sceneOf(project, climate, plan, day, most = MANY) {
  const when = season(climate, day), beds = new Map(project.objects.map((o) => [o.id, o]));
  const here = plan.filter(({ p, s }) => isActive(s, day) && beds.has(p.bed));
  const want = here.map(({ p, s }) => Math.min(s.crop.rate ? 1500 : 800, s.crop.rate ? (p.w * p.h) / 0.04 : grid(p, s.crop).count)), sum = want.reduce((a, b) => a + b, 0), thin = Math.min(1, most / (sum || 1));
  const plants = [], patches = [];
  here.forEach((it, k) => {
    const { p, s } = it, bed = beds.get(p.bed), crop = s.crop, [shape, tall, leaf, fruit] = LOOKS[modelOf(crop)], g = growth(it, day, when, climate), z = groundOf(bed);
    const world = (x, y) => toWorld(bed, { x: p.x + x - bed.w / 2, y: p.y + y - bed.h / 2 }), mid = world(p.w / 2, p.h / 2);
    patches.push({ id: p.id, x: mid.x, y: mid.y, z, w: p.w, h: p.h, rot: bed.rot || 0, fleece: s.env === 'fleece' && g.size < 0.75 });
    const { list, a, b } = places(p, crop, Math.max(1, Math.floor(want[k] * thin))), seed = [...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
    const full = crop.kind === 'tree' ? treeHeight(p, yearOf(day)) : tall, room = crop.rate ? Math.max(a, b) * 1.25 : Math.min(Math.max(a, 0.04), Math.max(b, 0.04)) * (shape === 'sprawl' || shape === 'gourd' ? 1.25 : 1.05);
    const widest = { tree: full * 0.95, vine: 0.55, hanging: 0.55, blades: 0.22, corn: 0.7, sunflower: 0.6, berry: 1.4, feather: 0.4 }[shape] ?? 1.6;
    let green = leaf, extra = null;
    if (shape === 'grain') { green = mix(leaf, fruit, g.ripe ? 0.9 : smooth((g.size - 0.8) * 5) * 0.35); extra = g.size > 0.75 ? mix(leaf, fruit, g.ripe ? 1 : 0.4) : null; }
    else if (shape === 'flower') { extra = g.flower && !(crop.kind === 'oil' && g.ripe) ? fruit : null; if (g.ripe && crop.kind !== 'green') green = mix(leaf, '#b79a5a', 0.75); }
    else if (shape === 'sunflower') { extra = g.size > 0.7 ? fruit : null; if (g.ripe) green = mix(leaf, '#9a8648', 0.5); }
    else if (shape === 'head') extra = g.size > 0.45 ? fruit : null;
    else if (g.ripe) extra = fruit;
    if (crop.perennial && crop.kind !== 'herb') {
      if (when.leaves === 'autumn') green = mix(leaf, crop.kind === 'tree' ? '#d98a2b' : '#c9963a', 0.75);
      if (g.flower && !g.ripe) extra = ['apple', 'quince'].includes(crop.id) ? '#f9dfe6' : '#fbfaf5';
    }
    list.forEach(([x, y], i) => {
      const r = chance(seed + i, 1), q = chance(seed + i, 2), at = world(x + (r - 0.5) * (p.w >= p.h ? a : b) * 0.18, y + (q - 0.5) * (p.w >= p.h ? b : a) * 0.18), size = g.size * (0.88 + 0.24 * r);
      plants.push({ id: p.id, shape, x: at.x, y: at.y, z, turn: q * Math.PI * 2, height: Math.max(0.03, full * size), width: Math.max(0.03, Math.min(room, widest) * (0.35 + 0.65 * size)), leaf: g.leafy ? mix(green, r > 0.5 ? '#ffffff' : '#000000', Math.abs(r - 0.5) * 0.22) : null, fruit: extra });
    });
  });
  return { season: when, patches, plants };
}
/** Height of the soil of a bed above the ground. */
export const groundOf = (o) => (o.raised ? 0.32 : o.type === 'frame' ? 0.14 : o.type === 'field' ? 0.04 : 0.1);
