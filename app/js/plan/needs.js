// Self-sufficiency: how much a household eats in a year, and how many square metres that takes at this place.
import { GROUPS, INSTEAD, CHILD, KCAL_YEAR, PROTEIN_YEAR } from '../data/needs.js';
import { CROP } from '../data/crops.js';
import { suitability } from './timing.js';
import { yieldFactor } from './schedule.js';

export const LOSS = 1.2; // sorted out, eaten by mice, dried in: grow a fifth more

export const eaters = (settings) => settings.adults + settings.children * CHILD;
export const needOf = (settings) => { const e = eaters(settings); return { kcal: e * KCAL_YEAR, protein: e * PROTEIN_YEAR, groups: Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, e * g.kg])) }; };

export function groupOf(crop) {
  for (const [k, g] of Object.entries(GROUPS)) if (g.count?.includes(crop.id)) return k;
  for (const [k, g] of Object.entries(GROUPS)) if (g.kinds?.includes(crop.kind)) return k;
  return null;
}

/** The crop itself, or the first replacement that ripens here with what the garden has. */
export function fitting(id, climate, covered) {
  for (const c of [id, ...(INSTEAD[id] ?? [])]) {
    const s = suitability(CROP.get(c), climate).level;
    if (s === 'good' || s === 'tight' || s === 'cover' || (s === 'greenhouse' && covered)) return CROP.get(c);
  }
  return null;
}

/** Square metres per crop to feed the household for `share` percent, for the chosen groups. */
export function selfSufficiency(settings, climate, { share = settings.share, covered = false, groups = Object.keys(GROUPS) } = {}) {
  const need = needOf(settings), wishes = new Map(), without = [];
  for (const g of groups) for (const [id, part] of Object.entries(GROUPS[g].crops)) {
    const kg = need.groups[g] * part * (share / 100) * LOSS, crop = fitting(id, climate, covered);
    if (!crop) { without.push(id); continue; }
    const m2 = kg / (crop.yield * yieldFactor(crop, covered && crop.gh >= 2 ? 'greenhouse' : 'open'));
    const w = wishes.get(crop.id) ?? { crop: crop.id, area: 0, kg: 0, group: g };
    w.area += m2; w.kg += kg / LOSS; wishes.set(crop.id, w);
  }
  const list = [...wishes.values()].map((w) => ({ ...w, area: Math.max(0.5, Math.round(w.area * 2) / 2), kg: Math.round(w.kg) }));
  return { wishes: list, area: list.reduce((s, w) => s + w.area, 0), without };
}
