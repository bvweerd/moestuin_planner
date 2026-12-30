// Build a project from a template, adapted to the place: crops that do not ripen there are replaced or left out.
import { TEMPLATES } from '../data/templates.js';
import { CROP } from '../data/crops.js';
import { newProject, newObject, number, clone, beds, area } from '../core/model.js';
import { climateOf } from './climate.js';
import { schedule, expectedKg } from './schedule.js';
import { suggest, nextYear } from './suggest.js';
import { selfSufficiency, fitting, needOf, energy, LOSS } from './needs.js';

// When the plot is too small: first less reserve for a bad year, then a smaller part of all food, so that no crop
// falls out and the rotation leaves enough ground in the years after.
const LESS = [[1, 1], [2 / 3, 1], [1 / 3, 1], [0, 1], [0, 0.85], [0, 0.7], [0, 0.6], [0, 0.5], [0, 0.45], [0, 0.35], [0, 0.2]];

/** The part of the energy for a year that this plan brings, after losses, once the fruit bears. */
function feeds(p, climate) {
  const kcal = p.plantings.reduce((sum, q) => {
    const c = CROP.get(q.crop);
    if (!c.yield || (q.year !== p.year && !c.perennial)) return sum;
    const s = schedule(p, climate, q);
    return sum + (c.perennial ? (s.ripens ? c.yield * q.w * q.h : 0) : expectedKg(q, s)) * energy(c);
  }, 0);
  return kcal / LOSS / needOf(p.settings).kcal;
}
/** Rotation bites after the first year: the part of the energy in the weakest of the two years after. */
function weakest(p, climate, sun) {
  const later = clone(p);
  let least = Infinity;
  for (let i = 0; i < 2; i++) { nextYear(later); suggest(later, climate, { sunOf: sun }); least = Math.min(least, feeds(later, climate)); }
  return least;
}

/** less: { share, reserve } the plot had room for, when that is not what the settings ask. */
export function fromTemplate(key, over = {}, sunOf, from) {
  const t = TEMPLATES[key], p = newProject({ ...over, garden: { ...t.garden, north: over.garden?.north ?? 0 }, settings: { ...(t.share ? { share: t.share } : {}), ...(t.fill ? { fill: true } : {}), ...over.settings } });
  p.objects = t.objects.map(([type, x, y, w, h, extra = {}]) => newObject(type, x + w / 2, y + h / 2, { w, h, ...extra }));
  number(p);
  const climate = climateOf(p.location, p.settings.careful), covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
  const self = t.wishes === 'self';
  let staple = new Set(); // what the food needs, without the extras: only that can make the plan smaller
  const wishFor = (settings) => {
    p.wishes = self ? selfSufficiency(settings, climate, { covered }).wishes.map(({ crop, area }) => ({ crop, area })) : [];
    staple = new Set(p.wishes.map((w) => w.crop));
    for (const [id, area] of self ? t.extra : t.wishes) {
      const c = fitting(id, climate, covered, p.settings.avoid);
      const same = c && p.wishes.find((w) => w.crop === c.id);
      if (same) same.area += area; else if (c) p.wishes.push({ crop: c.id, area });
    }
  };
  const sun = sunOf?.(p, climate), { share, reserve } = p.settings;
  /** The plan at one step of LESS; fits: every staple found room and the years after bring enough too. */
  const attempt = (i) => {
    const now = { share: Math.round(share * LESS[i][1]), reserve: Math.round(reserve * LESS[i][0]) };
    wishFor({ ...p.settings, ...now }); p.plantings = [];
    const { missing } = suggest(p, climate, { sunOf: sun, from }), { wishes, plantings } = p;
    const room = !missing.some((m) => staple.has(m.crop) && (m.why === 'space' || m.why === 'rotation')), least = self && room ? weakest(p, climate, sun) : 0;
    const fits = !self || (room && least >= 0.95 * (now.share / 100));
    return { fits, least, wishes, plantings, missing, less: i ? now : undefined };
  };
  // a step that asks for far more ground than there is needs no try-out. Two crops a year fit on a bed: the most that ever fitted was 1.22 times the ground
  const ground = beds(p).reduce((sum, b) => sum + area(b), 0), asks = (i) => { wishFor({ ...p.settings, share: share * LESS[i][1], reserve: reserve * LESS[i][0] }); return p.wishes.reduce((sum, w) => sum + w.area, 0); };
  let best, most = null; // most: the best weakest year of the steps that did not quite fit
  for (let i = 0; i < LESS.length; i++) {
    if (self && i < LESS.length - 1 && asks(i) > 1.4 * ground) continue;
    best = attempt(i);
    if (best.fits) break;
    if (best.least > (most?.least ?? 0)) most = best;
  }
  // a smaller plan that fits is no gain when a bigger one still brings more in its weakest year: then say what that year brings
  if (most && most.least > best.least) best = { ...most, less: { share: Math.min(share, Math.floor(100 * most.least)), reserve: 0 } };
  p.wishes = best.wishes; p.plantings = best.plantings;
  return { project: p, missing: best.missing, ...(best.less ? { less: best.less } : {}) };
}
