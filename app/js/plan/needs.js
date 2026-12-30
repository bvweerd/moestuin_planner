// Self-sufficiency: how much a household eats in a year, and how many square metres that takes at this place.
import { GROUPS, INSTEAD, CHILD, KCAL_YEAR, PROTEIN_YEAR, OIL_KCAL } from '../data/needs.js';
import { CROP, CROPS, modelOf } from '../data/crops.js';
import { suitability } from './timing.js';
import { yieldFactor } from './schedule.js';

export const LOSS = 1.2; // sorted out, eaten by mice, dried in: grow a fifth more

/** settings.reserve: how many percent less a bad year may bring. So much more land gives enough also then. */
export const badYear = (settings) => 1 - (settings.reserve ?? 0) / 100;

export const eaters = (settings) => settings.adults + settings.children * CHILD;
export const needOf = (settings) => { const e = eaters(settings); return { kcal: e * KCAL_YEAR, protein: e * PROTEIN_YEAR, groups: Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, e * g.kg])) }; };

export function groupOf(crop) {
  for (const [k, g] of Object.entries(GROUPS)) if (g.count?.includes(modelOf(crop))) return k;
  for (const [k, g] of Object.entries(GROUPS)) if (g.kinds?.includes(crop.kind)) return k;
  return null;
}

const LEVEL = { good: 0, tight: 1, cover: 1 };
const fits = (crop, climate, covered) => { const s = suitability(crop, climate).level; return s in LEVEL || (s === 'greenhouse' && covered); };

/** The crop itself, or the first replacement that ripens here with what the garden has and that the household eats. */
export function fitting(id, climate, covered, avoid = []) {
  for (const c of [id, ...(INSTEAD[id] ?? [])]) if (!avoid.includes(c) && fits(CROP.get(c), climate, covered)) return CROP.get(c);
  return null;
}

/** For a crop that is not eaten: its replacement, else another crop from the same food group. */
function instead(id, group, climate, covered, avoid) {
  const c = fitting(id, climate, covered, avoid);
  if (c || !avoid.length || !group) return c;
  const same = Object.keys(GROUPS[group].crops).filter((x) => !avoid.includes(x) && fits(CROP.get(x), climate, covered)).sort((a, b) => GROUPS[group].crops[b] - GROUPS[group].crops[a])[0];
  if (same) return CROP.get(same);
  return CROPS.filter((x) => groupOf(x) === group && !avoid.includes(x.id) && x.yield > 0 && fits(x, climate, covered))
    .sort((a, b) => LEVEL[suitability(a, climate).level] - LEVEL[suitability(b, climate).level] || b.yield - a.yield)[0] ?? null;
}
export const edible = (crop) => 1 - (crop.hull ?? 0); // kg of food per kg that is threshed
export const energy = (crop) => (crop.kind === 'oil' ? OIL_KCAL : crop.kcal * edible(crop)) * 10; // kcal per kg of harvest

/**
 * Square metres per crop to feed the household for `share` percent, for the chosen groups. What is not eaten
 * (settings.avoid) is replaced within its food group; when nothing of a group is left, more potatoes, grain and pulses
 * bring the same energy. With all groups chosen they also bring what the list lacks for `share` percent of the energy;
 * what animals give is not counted on. All areas have the reserve for a bad year. swaps: [{ from, to }]; without: not possible here; gone: groups of which nothing is eaten.
 * learned: crop id → factor on the usual yield, from the diary.
 */
export function selfSufficiency(settings, climate, { share = settings.share, covered = false, groups = Object.keys(GROUPS), learned = new Map() } = {}) {
  const need = needOf(settings), avoid = settings.avoid ?? [], wishes = new Map(), without = [], swaps = [], gone = [];
  let lost = 0;
  const add = (crop, kg, g) => { const w = wishes.get(crop.id) ?? { crop: crop.id, kg: 0, group: g }; w.kg += kg / edible(crop); wishes.set(crop.id, w); };
  for (const g of groups) {
    let left = 0, out = 0;
    for (const [id, part] of Object.entries(GROUPS[g].crops)) {
      const kg = need.groups[g] * part * (share / 100), plain = fitting(id, climate, covered), crop = instead(id, g, climate, covered, avoid);
      if (crop) { add(crop, kg, g); left++; if (plain && avoid.includes(plain.id)) swaps.push({ from: plain.id, to: crop.id }); }
      else if (plain) { lost += kg * energy(plain); out++; swaps.push({ from: plain.id, to: null }); }
      else without.push(id);
    }
    if (out && !left) gone.push(g);
  }
  // the energy of a group that is not eaten comes from the staples
  const staples = [...wishes.values()].filter((w) => ['starch', 'grain', 'pulses'].includes(w.group)), sum = staples.reduce((s, w) => s + w.kg * energy(CROP.get(w.crop)), 0);
  const all = [...wishes.values()].reduce((s, w) => s + w.kg * energy(CROP.get(w.crop)), 0);
  const gap = Object.keys(GROUPS).every((g) => groups.includes(g)) ? (need.kcal * share) / 100 - all - lost : 0;
  const more = lost + Math.min(Math.max(0, gap), sum); // at most twice the usual: where no grain grows, potatoes alone are no diet
  if (sum) for (const w of staples) w.kg *= 1 + more / sum;
  const list = [...wishes.values()].map((w) => {
    const crop = CROP.get(w.crop), m2 = (w.kg * LOSS) / (crop.yield * yieldFactor(crop, covered && crop.gh >= 2 ? 'greenhouse' : 'open') * (learned.get(crop.id) ?? 1) * badYear(settings));
    return { ...w, area: Math.max(0.5, Math.round(m2 * 2) / 2), kg: Math.round(w.kg) };
  });
  return { wishes: list, area: list.reduce((s, w) => s + w.area, 0), without, swaps, gone, short: Boolean(lost && !sum) };
}

/** Take what is not eaten off the wish list; a replacement from the same food group gets the space for the same kilograms. */
export function replaceWishes(project, climate, covered) {
  const { avoid } = project.settings, old = project.wishes.filter((w) => avoid.includes(w.crop));
  project.wishes = project.wishes.filter((w) => !avoid.includes(w.crop));
  for (const { crop: id, area } of old) {
    const from = CROP.get(id), g = groupOf(from), to = g && instead(id, g, climate, covered, avoid);
    if (!to || !area) continue;
    const m2 = Math.max(0.5, Math.round(((area * from.yield) / to.yield) * 2) / 2), w = project.wishes.find((x) => x.crop === to.id);
    if (w) w.area = Math.round((w.area + m2) * 10) / 10; else project.wishes.push({ crop: to.id, area: m2 });
  }
}
