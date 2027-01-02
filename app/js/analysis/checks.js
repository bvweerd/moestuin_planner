// The checks on the plan. A check warns and explains; it never changes the plan.
import { T } from '../core/text.js';
import { CROP } from '../data/crops.js';
import { FAMILIES } from '../data/families.js';
import { beds, envOf, COVERED, area, OBJECTS } from '../core/model.js';
import { overlaps, collide } from '../core/geom.js';
import { plantCount } from '../plan/schedule.js';
import { conflict } from '../plan/rotation.js';
import { suitability } from '../plan/timing.js';
import { lastFrost, dayLength } from '../plan/climate.js';
import { doyOf } from '../core/dates.js';
import { seedState } from './shopping.js';

export const NOT_CHECKED = T('Not checked: the exact variety, your soil life, wind, drainage, slopes, local rules for sheds and wells, and the weather of this year.');

export function checks(project, climate, plan, sunOf = /** @type {(bed: any) => any} */ (() => null)) {
  const out = [];
  const msg = (level, code, text, params, ref) => out.push({ level, code, text, params, ref });
  const names = new Map(project.objects.map((o) => [o.id, o]));
  const current = plan.filter(({ p, s }) => p.year === project.year || s.crop.perennial);

  for (const { p, s } of current) {
    const c = s.crop, bed = names.get(p.bed), ref = p.id, crop = c.id, env = s.env, w = s.window, start = s.from - s.base;
    if (p.year === project.year) {
      const fit = suitability(s.sort, climate);
      if (fit.level === 'no') msg('error', 'climate', fit.why === 'zone' ? T('{crop} is not hardy enough here (growing zone {zone}).') : T('{crop} does not ripen at this place, not even with protection.'), { crop, zone: climate.zone }, ref);
      else if (!s.ripens && w.start != null) msg('error', 'ripen', T('{crop} does not ripen in time: start earlier, use fleece or a greenhouse.'), { crop }, ref);
      else if (!s.ripens) msg('error', 'ripen-never', T('{crop} is too cold here: it needs a greenhouse.'), { crop }, ref);
      else if (c.perennial && fit.level === 'tight') msg('warn', 'variety', T('{crop}: choose an early, hardy variety for growing zone {zone}.'), { crop, zone: climate.zone }, ref);
      else if (!c.perennial && !c.autumn && w.last != null && w.last - start < 10 && w.last >= start) msg('warn', 'tight', T('{crop}: only just enough summer. In a cool year it does not ripen.'), { crop }, ref);
      if (!c.perennial && !c.autumn && w.start != null && start < w.start - 4) msg('warn', 'early', T('{crop} goes outside too early: frost or cold soil is likely before {date}.'), { crop, day: s.base + w.start }, ref);
      if (w.bolt && c.bolt && start >= w.bolt[0] && start <= w.bolt[1] && !p.crop.startsWith('rocket')) msg('info', 'bolt', T('{crop} sown around midsummer runs to seed; better after {date}.'), { crop, day: s.base + w.bolt[1] + 1 }, ref);
      if (s.sow != null && dayLength(climate.lat, Math.min(365, Math.max(1, doyOf(s.sow + c.germ)))) < 11) msg('info', 'light', T('{crop} is raised in short days: use a grow light, or the seedlings get leggy.'), { crop }, ref);
      if (c.gh === 0 && COVERED.has(env)) msg('info', 'outside', T('{crop} does not belong in a greenhouse.'), { crop }, ref);
      const before = conflict(project, p);
      if (before && project.settings.rest) msg('warn', 'rotation', T('{crop}: {family} grew here in {year}. Wait {rest} years.'), { crop, fam: c.fam, year: before.year, rest: FAMILIES[c.fam].rest }, ref);
      const sun = bed && sunOf(bed);
      if (sun != null && sun < [0, 2.5, 4, 5.5][c.sun]) msg('warn', 'shade', T('{crop} wants more sun: this bed gets about {hours} hours a day.'), { crop, hours: Math.round(sun) }, ref);
      if (bed?.ph && (bed.ph < c.ph[0] - 0.2 || bed.ph > c.ph[1] + 0.2)) msg('warn', 'ph', T('{crop} wants a pH of {min}–{max}; this bed has {ph}.'), { crop, min: c.ph[0], max: c.ph[1], ph: bed.ph }, ref);
    }
    if (bed && (p.x < -0.02 || p.y < -0.02 || p.x + p.w > bed.w + 0.02 || p.y + p.h > bed.h + 0.02)) msg('warn', 'outside-bed', T('{crop} sticks out of its bed.'), { crop }, ref);
    const need = Math.max(c.space[0], 1) / 100;
    if (!c.rate && Math.max(p.w, p.h) + 0.01 < need * 0.8) msg('warn', 'small', T('{crop} needs {cm} cm per plant; this spot is too small.'), { crop, cm: c.space[0] }, ref);
  }
  // pairs in the same bed at the same time
  for (let i = 0; i < plan.length; i++) for (let j = i + 1; j < plan.length; j++) {
    const a = plan[i], b = plan[j];
    if (a.p.bed !== b.p.bed || a.s.from > b.s.to || b.s.from > a.s.to) continue;
    if (overlaps(a.p, b.p, 0.05)) msg('error', 'overlap', T('{crop} and {other} need the same spot at the same time.'), { crop: a.p.crop, other: b.p.crop }, a.p.id);
    else if (a.p.crop !== b.p.crop && area(names.get(a.p.bed)) < 60 && (a.s.crop.bad.includes(b.p.crop) || b.s.crop.bad.includes(a.p.crop))) msg('info', 'neighbours', T('{crop} and {other} are not good neighbours.'), { crop: a.p.crop, other: b.p.crop }, a.p.id);
  }
  const crops = new Set(plan.map(({ p }) => p.crop));
  if ((crops.has('potato') || crops.has('potato-early')) && plan.some(({ p, s }) => p.crop.startsWith('tomato') && !COVERED.has(s.env))) msg('info', 'blight', T('Potatoes and outdoor tomatoes share late blight: keep them as far apart as you can.'), {}, null);
  if (crops.has('blueberry') && !beds(project).some((b) => b.ph && b.ph <= 5.5)) msg('info', 'acid', T('Blueberries need acid soil (pH 4–5): give them a bed of their own and enter its pH.'), {}, null);

  for (const id of new Set(current.map(({ p }) => p.crop))) if (project.settings.avoid.includes(id)) msg('info', 'avoid', T('{crop} is in the plan, but on the list of what you do not eat.'), { crop: id }, current.find(({ p }) => p.crop === id).p.id);

  // apples, pears and others set fruit with the pollen of another variety
  for (const id of crops) {
    if (!CROP.get(id).pollen) continue;
    const all = plan.filter(({ p }) => p.crop === id), sorts = new Set(all.map(({ p }) => p.variety?.toLowerCase()));
    if (all.reduce((s, { p, s: x }) => s + plantCount(p, x.crop), 0) < 2 || (all.length > 1 && sorts.size === 1 && !sorts.has(undefined))) msg('info', 'pollen', T('{crop} bears little without another variety nearby; one at the neighbours counts too.'), { crop: id }, all[0].p.id);
  }

  // the drawing
  for (const o of project.objects) {
    if ((o.type === 'bed' || o.type === 'frame') && Math.min(o.w, o.h) > 1.4) msg('info', 'reach', T('A bed wider than 1.4 m is hard to reach from the path.'), {}, o.id);
    if (Math.abs(o.x) > 0 && (o.x - o.w / 2 < -0.5 || o.y - o.h / 2 < -0.5 || o.x + o.w / 2 > project.garden.w + 0.5 || o.y + o.h / 2 > project.garden.h + 0.5) && !o.rot) msg('info', 'plot', T('An object lies partly outside the plot.'), {}, o.id);
  }
  const solid = project.objects.filter((o) => OBJECTS[o.type].plant || o.type === 'building');
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) if (collide(solid[i], solid[j])) msg('warn', 'collide', T('Two objects lie on top of each other.'), {}, solid[i].id);
  for (const o of project.objects) if (OBJECTS[o.type].container && !beds(project).some((b) => COVERED.has(envOf(project, b)) && Math.abs(b.x - o.x) < o.w && Math.abs(b.y - o.y) < o.h)) msg('info', 'empty-house', T('There is no bed in this greenhouse yet: draw one inside it.'), {}, o.id);
  for (const x of project.seeds) if (crops.has(x.crop) && seedState(x, project.year) === 'old') msg('info', 'old-seed', T('The {crop} seed from {year} is too old: buy new seed.'), { crop: x.crop, year: x.year }, null);
  if (climate.careful === false && lastFrost(climate, 0) < 90) msg('info', 'mild', T('Mild place: late frost is still possible in some years.'), {}, null);
  const order = { error: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
export const cropName = (id) => CROP.get(id)?.name;
