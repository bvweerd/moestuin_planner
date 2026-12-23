// How much to water: evaporation (Thornthwaite) minus the usual rain, per week. With a forecast the real rain counts.
import { dayLength, monthly } from '../plan/climate.js';
import { COVERED, beds, envOf } from '../core/model.js';
import { yearOf, doyOf } from '../core/dates.js';

/** Reference evaporation in mm per week. */
export function evaporation(climate, doy) {
  const I = climate.temp.reduce((s, t) => s + (t > 0 ? (t / 5) ** 1.514 : 0), 0), t = Math.max(0, monthly(climate.temp, doy));
  if (!I || !t) return 0;
  const a = 6.75e-7 * I ** 3 - 7.71e-5 * I ** 2 + 0.01792 * I + 0.49239;
  return (16 * (dayLength(climate.lat, doy) / 12) * ((10 * t) / I) ** a * 7) / 30;
}
const NEED = [0, 0.6, 0.85, 1.1];

/** Per bed with plants on this day: litres for this week. rain: mm in the last 7 days when known. */
export function watering(project, climate, plan, day, rain = null) {
  const doy = Math.min(365, doyOf(day)), et = evaporation(climate, doy), fell = rain ?? (monthly(climate.rain, doy) * 7) / 30.4;
  const out = [];
  for (const bed of beds(project)) {
    const covered = COVERED.has(envOf(project, bed)) || bed.type === 'frame';
    let litres = 0, m2 = 0;
    for (const { p, s } of plan) {
      if (p.bed !== bed.id || s.from > day || s.to < day || (s.crop.field && s.crop.rate)) continue;
      const mm = Math.max(0, et * NEED[s.crop.water] * (covered ? 1.15 : 1) - (covered ? 0 : fell * 0.8));
      litres += mm * p.w * p.h; m2 += p.w * p.h;
    }
    if (litres >= 1) out.push({ bed, litres: Math.round(litres), mm: Math.round(litres / m2), covered });
  }
  return { year: yearOf(day), et, rain: fell, beds: out, total: out.reduce((s, b) => s + b.litres, 0) };
}
