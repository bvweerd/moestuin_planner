// Learning from the diary: what earlier years really gave, against the catalogue. Cautious: the catalogue counts as one
// year too, so that one good or bad summer does not turn the plan upside down.
import { schedule, inYear } from '../plan/schedule.js';
import { harvestPlan } from './harvest.js';
import { yearOf, fromIso } from '../core/dates.js';
import { clamp } from '../core/geom.js';

/** crop id → { factor, years: [{ year, expected, weighed }] }, from the years before the plan year with a weighed harvest. */
export function learn(project, climate) {
  const out = new Map(), years = [...new Set(project.journal.filter((j) => j.type === 'harvest' && j.crop && j.kg > 0).map((j) => yearOf(fromIso(j.date))))].filter((y) => y < project.year).sort();
  for (const year of years) {
    const plan = project.plantings.map((p) => ({ p, s: schedule(project, climate, p, year) })).filter(({ s }) => inYear(s, year));
    for (const r of harvestPlan({ ...project, year }, plan)) {
      if (!(r.expected > 0 && r.weighed > 0)) continue;
      const x = out.get(r.crop.id) ?? { crop: r.crop, factor: 1, years: [] };
      x.years.push({ year, expected: r.expected, weighed: r.weighed }); out.set(r.crop.id, x);
    }
  }
  for (const x of out.values()) x.factor = clamp((1 + x.years.reduce((s, y) => s + clamp(y.weighed / y.expected, 0.1, 3), 0)) / (1 + x.years.length), 0.4, 1.8);
  return out;
}
