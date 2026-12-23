// Days are whole numbers since 1 January 1970 (UTC), so that no time zone or summer time can shift a sowing date.
const DAY = 864e5;
export const dayOf = (year, doy) => Math.round(Date.UTC(year, 0, 1) / DAY) + Math.round(doy) - 1;
export const yearOf = (day) => new Date(day * DAY).getUTCFullYear();
export const monthOf = (day) => new Date(day * DAY).getUTCMonth();
export const doyOf = (day) => day - dayOf(yearOf(day), 1) + 1;
export const toIso = (day) => new Date(day * DAY).toISOString().slice(0, 10);
export function fromIso(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s ?? '')) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) ? Math.round(t / DAY) : null;
}
/** Today on the clock of the user. */
export const today = (d = new Date()) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
/** ISO week number. */
export function weekOf(day) {
  const thursday = day - ((day + 3) % 7) + 3; // day 0 was a Thursday
  return 1 + Math.floor((thursday - dayOf(yearOf(thursday), 1)) / 7);
}
export const MONTH_START = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
