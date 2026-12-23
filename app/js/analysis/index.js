// One call for everything the screens show. Runs without the DOM.
import { climateOf } from '../plan/climate.js';
import { schedule, inYear } from '../plan/schedule.js';
import { seasonSun } from './sun.js';
import { harvestPlan, fullYear, supply } from './harvest.js';
import { tasksOf } from './tasks.js';
import { shopping } from './shopping.js';
import { checks } from './checks.js';

/** A function bed → hours of sun, calculated once per bed. */
export function sunCache(project, climate) {
  const memo = new Map();
  return (bed) => { if (!memo.has(bed.id)) memo.set(bed.id, seasonSun(project, climate.lat, bed)); return memo.get(bed.id); };
}

export function analyse(project) {
  const climate = climateOf(project.location, project.settings.careful), sunOf = sunCache(project, climate);
  const plan = project.plantings.map((p) => ({ p, s: schedule(project, climate, p) })).filter(({ s }) => inYear(s, project.year));
  const harvest = harvestPlan(project, plan);
  return { climate, sunOf, plan, harvest, supply: supply(project, fullYear(project, plan)), tasks: tasksOf(project, climate, plan), shopping: shopping(project, plan), checks: checks(project, climate, plan, sunOf) };
}
