// The climate at a place: daily mean temperature, day length and frost dates, for the open garden and under cover.
import { STATIONS } from '../data/climate.js';
import { clamp } from '../core/geom.js';
import { MONTH_START } from '../core/dates.js';
import { T } from '../core/text.js';

export { STATIONS };

// mean: degrees warmer over the day · night: degrees warmer on a cold night (moves the frost dates)
// Rules of practice: an unheated greenhouse gains 4–6 °C over the day and 1–3 °C on a clear night.
export const ENVS = {
  open: { label: T('Open ground'), mean: 0, night: 0 },
  raised: { label: T('Raised bed'), mean: 0.7, night: 0 },
  fleece: { label: T('Under fleece'), mean: 1.5, night: 1.5 },
  frame: { label: T('Cold frame'), mean: 3.5, night: 1.5 },
  tunnel: { label: T('Polytunnel'), mean: 4, night: 1.5 },
  greenhouse: { label: T('Greenhouse'), mean: 5, night: 2 },
  heated: { label: T('Heated greenhouse (frost-free)'), mean: 6, night: 40, floor: 7 },
};

const RAD = Math.PI / 180;
/** Hours between sunrise and sunset. */
export function dayLength(lat, doy) {
  const decl = -23.44 * Math.cos((2 * Math.PI * (doy + 10)) / 365.25) * RAD;
  const x = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) / (Math.cos(lat * RAD) * Math.cos(decl));
  return x >= 1 ? 0 : x <= -1 ? 24 : (2 * Math.acos(x)) / RAD / 15;
}

const MID = MONTH_START.map((d, i) => (d + (MONTH_START[i + 1] ?? 366)) / 2);
/** Value of a day of the year (may run past 365) from twelve monthly means. */
export function monthly(values, doy) {
  const d = ((doy - 1) % 365 + 365) % 365 + 1;
  let i = 11;
  for (let m = 0; m < 12; m++) if (d >= MID[m]) i = m;
  if (d < MID[0]) i = 11;
  const j = (i + 1) % 12, a = MID[i], b = MID[j] + (j ? 0 : 365), x = d < a ? d + 365 : d;
  return values[i] + ((values[j] - values[i]) * (x - a)) / (b - a);
}

export function stationOf(location) { return STATIONS.find((s) => s.id === location?.station) ?? STATIONS.find((s) => s.id === 'nl-de-bilt'); }
export function nearest(lat, lon) {
  const d = (s) => (s.lat - lat) ** 2 + ((s.lon - lon) * Math.cos(lat * RAD)) ** 2;
  return [...STATIONS].sort((a, b) => d(a) - d(b))[0];
}

/**
 * Climate of the user's place: the station, corrected by what they know themselves.
 * offset: degrees warmer (+) or colder (−) than the station; lastFrost, firstFrost: own dates (day of the year).
 */
export function climateOf(location, careful = true) {
  const s = stationOf(location), off = location?.offset ?? 0;
  const perDegree = clamp((s.last[0][0] - s.last[-3][0]) / 3, 2, 12); // days the last frost moves per degree
  const shiftL = location?.lastFrost != null ? location.lastFrost - s.last[0][careful ? 1 : 0] : -off * perDegree;
  const perDegreeA = clamp(((s.first[-3][0] ?? 365) - s.first[0][0]) / 3, 2, 12);
  const shiftF = location?.firstFrost != null ? location.firstFrost - s.first[0][0] : off * perDegreeA;
  const move = (pair, by) => pair.map((v) => (v == null ? null : v + by));
  return {
    station: s, lat: s.lat, lon: s.lon, careful, rain: s.rain, zone: location?.zone ?? s.zone,
    temp: s.temp.map((v) => v + off),
    last: { 0: move(s.last[0], shiftL), '-3': move(s.last[-3], shiftL) },
    first: { 0: move(s.first[0], shiftF), '-3': move(s.first[-3], shiftF), '-8': move(s.first[-8], shiftF) },
  };
}

export function meanAt(climate, env, doy) {
  const e = ENVS[env], t = monthly(climate.temp, doy);
  // under glass the gain needs light: little in December
  const gain = env === 'open' || env === 'raised' ? e.mean : e.mean * clamp((dayLength(climate.lat, ((doy - 1) % 365) + 1) - 6) / 6, 0.2, 1);
  return Math.max(t + gain, e.floor ?? -99);
}

/** Last day in spring with a minimum below `limit` °C under this cover; careful: only 1 year in 10 is later. */
export function lastFrost(climate, limit, env = 'open') {
  const i = climate.careful ? 1 : 0, at = limit - ENVS[env].night;
  if (at < -15) return 0;
  const a = climate.last[0][i], b = climate.last[-3][i];
  return Math.max(0, Math.round(a + ((b - a) * at) / -3));
}
/** First day in autumn with a minimum below `limit` °C (median year); Infinity when it does not come. */
export function firstFrost(climate, limit, env = 'open') {
  const at = limit - ENVS[env].night;
  if (at < -15) return Infinity;
  const v = [climate.first[0][0], climate.first[-3][0], climate.first[-8][0]].map((x) => x ?? Infinity);
  if (at >= -3) return v[1] === Infinity ? (at === 0 ? v[0] : Infinity) : Math.round(v[0] + ((v[1] - v[0]) * at) / -3);
  if (at <= -8) return v[2];
  return v[2] === Infinity ? Infinity : Math.round(v[1] + ((v[2] - v[1]) * (at + 3)) / -5);
}
