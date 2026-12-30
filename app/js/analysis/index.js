// One call for everything the screens show. Runs without the DOM.
import { climateOf } from '../plan/climate.js';
import { badYear } from '../plan/needs.js';
import { schedule, inYear } from '../plan/schedule.js';
import { seasonSun } from './sun.js';
import { harvestPlan, fullYear, supply } from './harvest.js';
import { tasksOf } from './tasks.js';
import { shopping } from './shopping.js';
import { learn } from './learn.js';
import { herd, balance } from './balance.js';
import { useOwnCrops } from '../data/crops.js';
import { checks } from './checks.js';

/** A function bed → hours of sun, calculated once per bed. */
export function sunCache(project, climate) {
  const memo = new Map();
  return (bed) => { if (!memo.has(bed.id)) memo.set(bed.id, seasonSun(project, climate.lat, bed)); return memo.get(bed.id); };
}

export function analyse(project) {
  useOwnCrops(project.crops);
  const climate = climateOf(project.location, project.settings.careful), sunOf = sunCache(project, climate);
  const plan = project.plantings.map((p) => ({ p, s: schedule(project, climate, p) })).filter(({ s }) => inYear(s, project.year));
  // what the diary taught, and the part of it that counts: crop id → factor
  const lessons = learn(project, climate), learned = new Map(project.settings.learn ? [...lessons].map(([id, x]) => [id, x.factor]) : []);
  for (const { p, s } of plan) if (learned.has(p.crop)) s.learned = learned.get(p.crop);
  const animals = herd(project), shop = shopping(project, plan, (need) => balance(project, need));
  const harvest = harvestPlan(project, plan), year = fullYear(project, plan);
  return { climate, sunOf, plan, harvest, lessons, learned, animals, balance: shop.balance, supply: supply(project, year, animals), bad: supply(project, year, animals, badYear(project.settings)), tasks: tasksOf(project, climate, plan), shopping: shop, checks: checks(project, climate, plan, sunOf) };
}
