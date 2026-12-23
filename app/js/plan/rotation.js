// Crop rotation: the same family should not come back to the same piece of soil too soon.
import { CROP } from '../data/crops.js';
import { FAMILIES } from '../data/families.js';
import { overlaps } from '../core/geom.js';

/** The latest earlier planting of the same family on this piece of ground within its rest years, or null. */
export function conflict(project, { id, bed, crop, year, ...rect }) {
  const c = CROP.get(crop), rest = FAMILIES[c.fam].rest;
  if (!rest || c.perennial) return null;
  return project.plantings.filter((p) => {
    if (p.id === id || p.bed !== bed || p.year >= year || year - p.year >= rest) return false;
    const o = CROP.get(p.crop);
    return o.fam === c.fam && !o.perennial && overlaps(p, rect);
  }).sort((a, b) => b.year - a.year)[0] ?? null;
}
/** What was in the bed per earlier year, newest first: [{ year, fams }]. */
export function history(project, bed, before) {
  const years = new Map();
  for (const p of project.plantings) if (p.bed === bed && p.year < before) years.set(p.year, new Set([...(years.get(p.year) ?? []), CROP.get(p.crop).fam]));
  return [...years].sort((a, b) => b[0] - a[0]).map(([year, fams]) => ({ year, fams: [...fams] }));
}
