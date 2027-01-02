// What a bed was used for: per year the crops, what was weighed there and what the diary says about it.
import { CROP } from '../data/crops.js';

/** [{ year, crops: [{ crop, m2, kg }], notes: [diary entries, newest first], harvests }], newest year first; years without anything are left out. */
export function lookBack(project, bed, upTo = project.year) {
  const years = new Map(), at = (year) => years.get(year) ?? years.set(year, { year, crops: new Map(), notes: [] }).get(year);
  const row = (year, id) => { const { crops } = at(year); return crops.get(id) ?? crops.set(id, { crop: CROP.get(id), m2: 0, kg: 0 }).get(id); };
  for (const j of project.journal) {
    const year = Number(j.date.slice(0, 4));
    if (j.bed !== bed || year > upTo) continue;
    if (j.type === 'harvest' && j.crop) row(year, j.crop).kg += j.kg ?? 0;
    if (j.type !== 'harvest' || j.text || j.photos?.length) at(year).notes.push(j);
  }
  for (const p of project.plantings) {
    if (p.bed !== bed) continue;
    const lasts = CROP.get(p.crop).perennial, end = lasts ? Math.min(upTo - 1, p.until ?? Infinity) : p.year;
    for (let y = Math.max(p.year, lasts ? upTo - 10 : 0); y <= end && y < upTo; y++) row(y, p.crop).m2 += p.w * p.h; // this year is in the plan already
  }
  return [...years.values()].map((x) => ({ ...x, crops: [...x.crops.values()].sort((a, b) => b.m2 - a.m2), notes: x.notes.sort((a, b) => b.date.localeCompare(a.date)) })).sort((a, b) => b.year - a.year);
}
