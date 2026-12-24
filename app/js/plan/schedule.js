// The dates, numbers and expected harvest of one planting. What the gardener ticked off (project.done) counts more
// than the plan: a late sowing moves the planting out and the harvest.
import { CROP } from '../data/crops.js';
import { envOf, COVERED } from '../core/model.js';
import { dayOf, fromIso, doyOf, yearOf } from '../core/dates.js';
import { windowOf, harvestDay, defaultMethod, sortOf } from './timing.js';

const FOREVER = dayOf(2300, 1);

export function plantingEnv(project, planting, bed = project.objects.find((o) => o.id === planting.bed)) {
  const env = bed ? envOf(project, bed) : 'open';
  return planting.cover === 'fleece' && (env === 'open' || env === 'raised') ? 'fleece' : env;
}

/**
 * All days are absolute (core/dates.js). sow: indoors (null when not) · from: in the bed · harvest: first (null when it
 * does not ripen) · sort: the crop with the days of its variety · learned: the factor from the diary (analysis/index.js) · end: last harvest · to: the bed is free again. viewYear matters only for perennials.
 */
export function schedule(project, climate, planting, viewYear = project.year) {
  const crop = CROP.get(planting.crop), env = plantingEnv(project, planting), method = planting.method ?? defaultMethod(crop), sort = sortOf(project, crop, planting.variety);
  const w = windowOf(sort, climate, env, method), base = dayOf(planting.year, 1) - 1;
  const done = (k) => fromIso(project.done[`${planting.id}.${k}`]);
  const own = fromIso(planting.start);
  const weeks = method === 'indoor' ? crop.indoor * 7 : 0;
  let from = own ?? base + (w.best ?? w.start ?? 135);
  const sown = weeks ? done('sow') : null;
  if (sown != null && sown + weeks > from) from = sown + weeks;
  from = done('plant') ?? from;
  const sow = weeks ? sown ?? from - weeks : null;
  const out = { crop, sort, env, method, window: w, sow, from, base, kill: null };
  if (crop.perennial) {
    const bears = viewYear >= planting.year + crop.perennial.first;
    const h = bears && w.harvest != null ? done(`harvest-${viewYear}`) ?? dayOf(viewYear, w.harvest) : null;
    return { ...out, harvest: h, end: h == null ? null : h + crop.pick, to: planting.until ? dayOf(planting.until + 1, 1) - 1 : FOREVER, ripens: w.harvest != null };
  }
  const h = harvestDay(sort, climate, env, method, from - base);
  const kill = crop.autumn || w.kill == null || w.kill === Infinity ? null : base + w.kill;
  const ripens = h != null && (kill == null || base + h <= kill) && (crop.autumn || h <= 365);
  const harvest = done('harvest') ?? (ripens ? base + h : null);
  let end = harvest == null ? null : harvest + crop.pick;
  if (end != null && kill != null && kill > harvest) end = Math.min(end, kill);
  const to = done('clear') ?? end ?? kill ?? dayOf(planting.year + 1, 1) - 1;
  return { ...out, kill, harvest, end, to: Math.max(to, from), ripens };
}

export const isActive = (s, day) => s.from <= day && s.to >= day;
/** Does the planting use its bed at some time in this year? */
export const inYear = (s, year) => s.from <= dayOf(year + 1, 1) - 1 && s.to >= dayOf(year, 1);

/** Rows run along the longer side; how many fit. Field crops are counted in grams of seed instead. */
export function grid(planting, crop) {
  const [a, b] = [crop.space[0] / 100, crop.space[1] / 100];
  const long = Math.max(planting.w, planting.h), short = Math.min(planting.w, planting.h);
  const perRow = Math.max(1, Math.floor(long / a + 0.001)), rows = Math.max(1, Math.floor(short / b + 0.25));
  return { perRow, rows, count: perRow * rows, along: planting.w >= planting.h ? 'x' : 'y' };
}
export const plantCount = (planting, crop) => (crop.rate ? null : grid(planting, crop).count);
/** Seeds to sow, with a margin for what does not come up or is thinned out. */
export function seedNeed(planting, crop, method) {
  const m2 = planting.w * planting.h;
  if (crop.rate) return { grams: Math.ceil(crop.rate * m2) };
  const n = grid(planting, crop).count;
  if (method === 'bought' || crop.sets || crop.perennial?.first > 1) return { plants: n };
  return { seeds: Math.ceil(n * (method === 'indoor' ? 1.3 : crop.thin ? 3 : 1.6)) };
}

/** Share of the catalogue yield to expect under these conditions. */
export function yieldFactor(crop, env) {
  if (crop.gh < 2 || crop.frost !== 'tender') return 1;
  return COVERED.has(env) ? 1.15 : 0.7;
}
export function expectedKg(planting, s, viewYear = planting.year) {
  if (s.harvest == null) return 0;
  let f = yieldFactor(s.crop, s.env) * (s.learned ?? 1);
  const p = s.crop.perennial;
  if (p && viewYear === planting.year + p.first) f *= 0.4; // the first year it bears
  return s.crop.yield * planting.w * planting.h * f;
}
/** Year in which the harvest falls. */
export const harvestYear = (s) => (s.harvest == null ? null : yearOf(s.harvest));
export { doyOf };
