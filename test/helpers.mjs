import { newProject, newObject, number } from '../app/js/core/model.js';
import { climateOf } from '../app/js/plan/climate.js';
import { dayOf } from '../app/js/core/dates.js';

export const YEAR = 2027;
export const at = (station, over = {}) => climateOf({ station, ...over }, over.careful ?? true);
/** 'mm-dd' of a day of the year (may run past 365). */
export const md = (doy) => (doy == null || !Number.isFinite(doy) ? String(doy) : new Date(dayOf(YEAR, doy) * 864e5).toISOString().slice(5, 10));
export const doy = (s) => dayOf(YEAR, 1) && Math.round((Date.UTC(YEAR, +s.slice(0, 2) - 1, +s.slice(3)) - Date.UTC(YEAR, 0, 1)) / 864e5) + 1;
export function garden(over = {}, beds = [[2, 3, 1.2, 4]]) {
  const p = newProject({ id: 'g1', year: YEAR, garden: { w: 12, h: 10 }, ...over });
  beds.forEach(([x, y, w, h, type = 'bed', extra = {}], i) => p.objects.push(newObject(type, x, y, { id: `b${i + 1}`, w, h, ...extra })));
  number(p);
  return p;
}
export const planting = (id, crop, over = {}) => ({ id, crop, bed: 'b1', year: YEAR, x: 0, y: 0, w: 1.2, h: 1, ...over });
