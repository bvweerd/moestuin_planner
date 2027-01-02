// Feed from the own land: which crops the animals need for a year, and how many square metres that takes at this place.
import { ANIMALS, POULTRY_MIX, GRAIN_FOR } from '../data/animals.js';
import { CROP } from '../data/crops.js';
import { fitting, badYear, LOSS } from './needs.js';
import { yieldFactor } from './schedule.js';

/** kg a year of { grain, peas, seed }. Poultry gets a mixture; for the others only the grain is counted. */
export function feedNeed(animals) {
  const need = { grain: 0, peas: 0, seed: 0 };
  for (const { kind, count } of animals) {
    const { grain, poultry } = ANIMALS[kind], kg = count * grain;
    if (!poultry) need.grain += kg; else for (const [k, part] of Object.entries(POULTRY_MIX)) need[k] += kg * part;
  }
  return need;
}

/** The first crop of the list that ripens here and is not left out. */
const first = (ids, climate, avoid) => ids.map((id) => CROP.get(id)).find((c) => !avoid.includes(c.id) && fitting(c.id, climate, false, avoid)?.id === c.id) ?? null;

/**
 * crops: [{ crop, kg, area }] to grow; without: parts of the poultry mixture that do not grow here (peas) and must be bought.
 * The areas have the reserve for a bad year. Seed that does not ripen is replaced by grain. protein: % of the poultry mixture, null without poultry.
 */
export function feedPlan(project, climate, learned = new Map()) {
  const { avoid } = project.settings, kg = new Map(), without = [], birds = project.animals.filter((x) => ANIMALS[x.kind].poultry), others = project.animals.filter((x) => !ANIMALS[x.kind].poultry);
  const add = (crop, n) => { if (n > 0) kg.set(crop.id, (kg.get(crop.id) ?? 0) + n); };
  const grain = (list, n) => { for (const [ids, part] of list) { const c = first(ids, climate, avoid); if (c) add(c, n * part); else if (n > 0 && !without.includes('grain')) without.push('grain'); } };
  const need = feedNeed(birds), peas = first(['dry-pea'], climate, avoid), seed = first(['sunflower'], climate, avoid);
  if (peas) add(peas, need.peas); else if (need.peas) without.push('peas');
  if (seed) add(seed, need.seed); else need.grain += need.seed;
  grain(GRAIN_FOR.poultry, need.grain);
  const total = [...kg.values()].reduce((s, x) => s + x, 0), protein = need.peas && !without.length ? [...kg].reduce((s, [id, n]) => s + n * CROP.get(id).prot, 0) / total : null;
  const mix = [...kg].map(([crop, n]) => ({ crop, part: n / total })).sort((a, b) => b.part - a.part);
  grain(GRAIN_FOR.others, feedNeed(others).grain);
  const crops = [...kg].map(([id, n]) => { const c = CROP.get(id); return { crop: id, kg: n, area: Math.max(0.5, Math.round(((n * LOSS) / (c.yield * yieldFactor(c, 'open') * (learned.get(id) ?? 1) * badYear(project.settings))) * 2) / 2) }; }).sort((a, b) => b.kg - a.kg);
  return { crops, area: crops.reduce((s, x) => s + x.area, 0), mix, without, protein };
}

/** Two lists of { crop, area } in one: the same crop is added up. */
export function together(...lists) {
  const sum = new Map();
  for (const x of lists.flat()) { const y = sum.get(x.crop); sum.set(x.crop, y ? { ...y, kg: Math.round(y.kg + x.kg), area: y.area + x.area } : { ...x, kg: Math.round(x.kg) }); }
  return [...sum.values()];
}
