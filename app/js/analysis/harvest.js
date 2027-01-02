// The harvest: expected and weighed, what is eaten fresh, what to preserve and how, and what that means for the year.
import { CROP, modelOf } from '../data/crops.js';
import { METHODS } from '../data/preserve.js';
import { GROUPS } from '../data/needs.js';
import { eaters, edible, energy, groupOf, needOf, LOSS } from '../plan/needs.js';
import { expectedKg } from '../plan/schedule.js';
import { feedNeed } from '../plan/feed.js';
import { fromIso, toIso, yearOf } from '../core/dates.js';

// kg one adult eats fresh per week of one crop while it is in season (a rule of thumb)
const FRESH = { 'fruit-veg': 0.45, legume: 0.3, cabbage: 0.35, onion: 0.15, root: 0.3, leaf: 0.25, herb: 0.02, flower: 0, berry: 0.4, tree: 0.6, grain: 0, oil: 0, green: 0 };

/** Per crop for the project year: kg expected and weighed, eaten fresh, to preserve, and the best way to do that. */
export function harvestPlan(project, plan) {
  const rows = new Map(), e = eaters(project.settings), year = project.year;
  for (const { p, s } of plan) {
    if (s.harvest == null || s.crop.yield === 0 || yearOf(s.harvest) !== year) continue;
    const r = rows.get(p.crop) ?? { crop: s.crop, expected: 0, from: Infinity, to: 0, weighed: 0, spots: [] };
    r.expected += expectedKg(p, s, year); r.from = Math.min(r.from, s.harvest); r.to = Math.max(r.to, s.end);
    r.spots.push({ id: p.id, bed: p.bed, from: s.harvest, to: s.end });
    rows.set(p.crop, r);
  }
  for (const j of project.journal) {
    if (j.type !== 'harvest' || !j.crop || !j.date.startsWith(String(year))) continue;
    const day = fromIso(j.date), r = rows.get(j.crop) ?? { crop: CROP.get(j.crop), expected: 0, from: day, to: day, weighed: 0, spots: [] };
    r.weighed += j.kg ?? 0; rows.set(j.crop, r);
  }
  return [...rows.values()].map((r) => {
    const c = r.crop, dry = c.kcal > 300, perWeek = dry ? 0 : (modelOf(c).startsWith('potato') ? 1.5 : FRESH[c.kind]) * e;
    const weeks = (r.to - r.from) / 7, fresh = Math.min(r.expected, perWeek * weeks), surplus = r.expected - fresh;
    const keep = surplus >= Math.max(0.5, r.expected * 0.1) && c.keep.length ? c.keep : [];
    return { ...r, fresh, surplus, keep, stored: keepsFor(c, r.to), litres: keep.length ? surplus * METHODS[keep[0]].space : 0 };
  }).sort((a, b) => a.from - b.from);
}
/** Where a crop of the harvest plan is ripe on a day: the plantings, with their bed. */
export const ripeSpots = (row, day) => row.spots.filter((x) => x.from <= day && x.to >= day);
const keepsFor = (crop, day) => (crop.keep.length ? day + Math.round(METHODS[crop.keep[0]].months * 30.4) : null);
export const bestBefore = (method, day) => toIso(day + Math.round(METHODS[method].months * 30.4));

/** What this plan yields in a full year: also the grain that is sown now and cut next summer, and fruit once it bears. */
export function fullYear(project, plan) {
  const kg = new Map();
  for (const { p, s } of plan) {
    if (p.year !== project.year && !s.crop.perennial) continue;
    const y = s.crop.perennial ? (s.ripens ? s.crop.yield * p.w * p.h * (s.learned ?? 1) : 0) : expectedKg(p, s);
    if (y) kg.set(p.crop, (kg.get(p.crop) ?? 0) + y);
  }
  return [...kg].map(([id, expected]) => ({ crop: CROP.get(id), expected, weighed: 0 }));
}

/** Energy, protein and kg per food group against what the household eats in a year. After losses, and of oil
 *  seeds only the oil. part: how much of the usual harvest comes in, for a bad year. animals: what they give comes on top; fed from the own field, that feed is not on the table. */
export function supply(project, rows, animals = null, part = 1) {
  const need = needOf(project.settings), got = { kcal: 0, protein: 0, groups: Object.fromEntries(Object.keys(GROUPS).map((k) => [k, 0])) };
  const feed = { grain: { kg: 0, eat: 0, kcal: 0, protein: 0 }, peas: { kg: 0, eat: 0, kcal: 0, protein: 0 }, seed: { kg: 0, eat: 0, kcal: 0, protein: 0 } }; // what animals can eat
  for (const r of rows) {
    const kg = (Math.max(r.expected, r.weighed) * part) / LOSS, oil = r.crop.kind === 'oil';
    const eat = kg * edible(r.crop), kcal = kg * energy(r.crop), protein = oil ? 0 : (eat * r.crop.prot) / 100;
    got.kcal += kcal; got.protein += protein;
    const g = groupOf(r.crop);
    if (g) got.groups[g] += eat;
    const f = feed[g === 'grain' ? 'grain' : { 'dry-pea': 'peas', sunflower: 'seed' }[modelOf(r.crop)]];
    if (f) { f.kg += kg; f.eat += eat; f.kcal += kcal; f.protein += protein; }
  }
  if (animals?.list.length) {
    got.kcal += animals.kcal; got.protein += animals.protein; got.fed = 0;
    if (project.settings.feedOwn) for (const [k, kg] of Object.entries(feedNeed(animals.list))) {
      const f = feed[k], share = f.kg ? Math.min(1, kg / f.kg) : 0;
      got.fed += share * f.kg; got.kcal -= share * f.kcal; got.protein -= share * f.protein; got.groups[{ grain: 'grain', peas: 'pulses', seed: 'oil' }[k]] -= share * f.eat;
    }
  }
  return { need, got };
}

/** The pantry on a day: what is left, eaten first what goes off first. */
export function pantryState(project, day) {
  return project.pantry.map((x) => {
    const left = Math.max(0, x.kg - (x.used ?? 0)), until = fromIso(x.until) ?? fromIso(x.date) + Math.round(METHODS[x.method].months * 30.4);
    return { ...x, crop: CROP.get(x.crop), left, until, days: until - day };
  }).sort((a, b) => (a.left > 0 ? 0 : 1) - (b.left > 0 ? 0 : 1) || a.until - b.until);
}
/** Which preserved or fresh food is there in each month of the winter after this season: [{ month, fresh, stored }]. */
export function winterMenu(rows, year) {
  return Array.from({ length: 12 }, (_, i) => {
    const first = (m) => Date.UTC(year, m, 1) / 864e5, a = first(i + 6), b = first(i + 7) - 1;
    const ripe = rows.filter((r) => r.from <= b && r.to >= a);
    return { day: a, fresh: ripe.map((r) => r.crop), spots: new Map(ripe.map((r) => [r.crop, r.spots.filter((x) => x.from <= b && x.to >= a)])), stored: rows.filter((r) => r.keep.length && r.to < b && r.stored >= a && !(r.to >= a)).map((r) => r.crop) };
  });
}
