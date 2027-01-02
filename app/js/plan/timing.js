// When can a crop be sown, planted and harvested at a place, and does it ripen there at all?
//
// Growth runs on heat and light. rate() is the share of full speed on a day. The catalogue gives days to harvest at
// De Bilt; the sum of the rates over those days is what the crop needs, everywhere. In a cooler place the same sum takes
// longer, and when autumn comes first the crop does not ripen. This is an estimate: ± 2 weeks is normal between years.
import { clamp } from '../core/geom.js';
import { climateOf, dayLength, meanAt, lastFrost, firstFrost } from './climate.js';
import { CROP } from '../data/crops.js';
import { earliness } from '../data/varieties.js';

export const LIMIT = { tender: 0, half: -3, hardy: -8, very: -99 };
const SPAN = 730;
const EARLY = 0.72; // heat an early variety of a fruit needs, compared with the usual one
export const REFERENCE = climateOf({ station: 'nl-de-bilt' }, true);
const memo = new WeakMap();

/** Cumulative growth per day of the year (index = day, two years) for a crop under a cover. */
function growth(crop, climate, env) {
  let m = memo.get(climate);
  if (!m) memo.set(climate, m = new Map());
  const key = `${crop.base}/${crop.opt}/${env}`;
  let sum = m.get(key);
  if (sum) return sum;
  sum = new Float64Array(SPAN + 2);
  for (let d = 1; d <= SPAN; d++) {
    const heat = clamp((meanAt(climate, env, d) - crop.base) / (crop.opt - crop.base), 0, 1);
    const light = dayLength(climate.lat, ((d - 1) % 365) + 1);
    // below 8 hours of light growth stops; the long northern days give up to 15 % extra
    sum[d + 1] = sum[d] + heat * clamp((light - 8) / 5, 0, 1) * (1 + clamp((light - 16) / 4, 0, 1) * 0.15);
  }
  m.set(key, sum);
  return sum;
}
/** First day on which the crop has had what it needs, or null. */
function ready(sum, from, need) {
  if (from < 1 || from > SPAN) return null;
  const goal = sum[from] + need - 1e-9;
  if (sum[SPAN + 1] < goal) return null;
  let lo = from, hi = SPAN + 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sum[mid] >= goal) hi = mid; else lo = mid + 1; }
  return lo;
}

/** Days a variety is earlier (−) or later than usual: what the user entered, else from the catalogue of varieties, else 0. */
export function shiftOf(project, crop, variety) {
  const name = variety?.trim().toLowerCase();
  if (!name) return 0;
  const own = project.varieties?.find((v) => v.crop === crop.id && v.name.toLowerCase() === name);
  if (own) return own.shift;
  const share = crop.perennial ? null : earliness(crop.id, name);
  return share == null ? 0 : Math.round((Math.max(EARLY, share) - 1) * (crop.tdays ?? crop.days));
}
const sorts = new WeakMap();
/** The crop with the ripening time of one variety: `shift` days earlier (−) or later than usual. */
export function sortOf(project, crop, variety) {
  const shift = shiftOf(project, crop, variety);
  if (!shift) return crop;
  if (!sorts.has(crop)) sorts.set(crop, new Map());
  const known = sorts.get(crop);
  if (!known.has(shift)) {
    const more = (d) => (d == null ? d : Math.max(15, d + shift));
    known.set(shift, { ...crop, days: more(crop.days), tdays: more(crop.tdays), ...(crop.perennial ? { perennial: { ...crop.perennial, ripe: clamp(crop.perennial.ripe + shift, 100, 330) } } : {}) });
  }
  return known.get(shift);
}

export const methodsOf = (crop) => [...(crop.indoor ? ['indoor'] : []), ...(crop.direct ? ['direct'] : []), ...(crop.indoor || crop.sets ? ['bought'] : [])];
export const defaultMethod = (crop) => (crop.indoor ? 'indoor' : crop.direct ? 'direct' : 'bought');
export const daysOf = (crop, method) => (method === 'direct' || crop.tdays == null ? crop.days : crop.tdays);

/** First day the crop may stand outside: warm enough, and past the frost it cannot stand. */
function firstDay(crop, climate, env, method) {
  if (crop.autumn) { // from the first day after midsummer that is cool enough
    for (let d = 200; d <= 350; d++) if (meanAt(climate, env, d) <= crop.start) return d;
    return null;
  }
  let warm = null;
  for (let d = 15; d <= 220; d++) if (meanAt(climate, env, d) >= crop.start && dayLength(climate.lat, d) >= 9) { warm = d; break; }
  if (warm == null) return null;
  const limit = LIMIT[crop.frost];
  if (crop.frost !== 'tender' && crop.frost !== 'half') return warm;
  // seed in the ground is safe until it comes up
  const under = method === 'direct' ? crop.germ : 0;
  return Math.max(warm, lastFrost(climate, limit, env) + 1 - under);
}

const needMemo = new Map();
export function needOf(crop, method) {
  const key = [crop.id, daysOf(crop, method), crop.base, crop.opt, crop.start, crop.frost, crop.gh, method === 'direct' ? crop.germ : ''].join('/');
  if (!needMemo.has(key)) {
    const env = crop.gh === 3 ? 'greenhouse' : 'open';
    const from = firstDay(crop, REFERENCE, env, method) ?? 135, sum = growth(crop, REFERENCE, env);
    needMemo.set(key, sum[from + daysOf(crop, method)] - sum[from]);
  }
  return needMemo.get(key);
}

export function harvestDay(crop, climate, env, method, from) {
  return ready(growth(crop, climate, env), from, needOf(crop, method));
}

/** Day of the first harvest of a perennial, from the heat since 1 January. */
export function ripeDay(crop, climate, env = 'open', share = 1) {
  const need = growth(crop, REFERENCE, 'open')[crop.perennial.ripe] * share;
  const d = ready(growth(crop, climate, env), 1, need);
  return d != null && d <= 330 ? d : null;
}

/** The sowing days that run to seed: the plant sees more than 16 hours of light within 3 weeks. In the north that light
 *  starts in April; practice there still sows spinach until early May and again from mid-July, hence the limits. */
export function boltRange(climate) {
  const long = [];
  for (let d = 130; d <= 190; d++) if (dayLength(climate.lat, d + 20) > 16) long.push(d);
  return long.length ? [long[0], long.at(-1)] : null;
}

/**
 * The window for going outside (sown in place or planted out), as days of the year:
 *   start  first possible day      last   last day that still gives a harvest (null: there is none)
 *   best   day the app suggests    kill   frost that ends the crop (Infinity: none)
 *   harvest  first harvest when started on `best`
 */
export function windowOf(crop, climate, env = 'open', method = defaultMethod(crop)) {
  if (crop.perennial) {
    const start = firstDay({ ...crop, frost: 'very', autumn: false }, climate, env, method) ?? 135;
    return { start, last: 290, best: start, kill: Infinity, harvest: ripeDay(crop, climate, env) ?? ripeDay(crop, climate, env, EARLY), perennial: true };
  }
  const start = firstDay(crop, climate, env, method);
  if (start == null) return { start: null, last: null, best: null, kill: null, harvest: null };
  const at = (d) => harvestDay(crop, climate, env, method, d);
  if (crop.autumn) return { start, last: start + 35, best: start + 10, kill: Infinity, harvest: at(start + 10) };
  const kill = firstFrost(climate, LIMIT[crop.frost], env);
  const limit = Math.min(kill, 365), enough = Math.min(7, crop.pick / 2);
  const works = (d) => { const h = at(d); return h != null && h + enough <= limit; };
  let last = null;
  if (works(start)) { last = start; while (last < 330 && works(last + 1)) last++; }
  let best = start;
  if (crop.late && last != null) best = Math.max(start, last - 14);
  if (crop.aim && last != null) { // for the autumn and the cellar: not ripe already in July
    const wanted = climate.first[0][0] + crop.aim;
    while (best < last - 14 && at(best) < wanted) best++;
  }
  const bolt = crop.bolt ? boltRange(climate) : null;
  if (bolt && last != null && start >= bolt[0] - 5 && start <= bolt[1] && last > bolt[1]) best = bolt[1] + 1;
  return { start, last, best, kill, harvest: at(best), bolt };
}

/**
 * Does the crop suit the place? level: good · tight (only in a good summer) · cover (with fleece) ·
 * greenhouse · heated · no. margin: days between the first and the last possible start.
 */
export function suitability(crop, climate) {
  const zone = crop.perennial?.zone ?? crop.zoneMax;
  if (zone) {
    if (crop.perennial && ripeDay(crop, climate) == null) { // summer apples and other early varieties need a quarter less
      const early = ['berry', 'tree'].includes(crop.kind) && climate.zone <= zone && ripeDay(crop, climate, 'open', EARLY) != null;
      return { level: early ? 'tight' : 'no', why: early ? 'early' : 'season', env: 'open' };
    }
    if (climate.zone > zone + 1) return { level: 'no', why: 'zone', env: 'open' };
    if (crop.autumn) { const w = windowOf(crop, climate); if (w.harvest == null || w.harvest > 365 + 290) return { level: 'no', why: 'season', env: 'open' }; }
    return { level: climate.zone > zone ? 'tight' : 'good', why: climate.zone > zone ? 'zone' : null, env: 'open' };
  }
  if (crop.autumn) {
    const w = windowOf(crop, climate);
    return { level: w.start != null && w.harvest != null && w.harvest <= 365 + 270 ? 'good' : 'tight', env: 'open', window: w };
  }
  const tries = crop.gh === 3 ? ['greenhouse', 'heated'] : crop.gh === 0 || crop.field ? ['open', 'fleece'] : crop.gh === 2 && crop.frost === 'tender' ? ['open', 'greenhouse', 'heated'] : ['open', 'fleece', 'greenhouse', 'heated'];
  // a greenhouse crop that only just manages outside depends on the summer
  const safe = crop.gh === 2 && crop.frost === 'tender' ? 21 : 12;
  for (const env of tries) {
    let best = null;
    for (const m of methodsOf(crop).filter((x) => x !== 'bought' || !crop.indoor)) {
      const w = windowOf(crop, climate, env, m);
      if (w.last != null && (!best || w.last - w.start > best.margin)) best = { env, window: w, margin: w.last - w.start, method: m };
    }
    if (!best || (env === 'greenhouse' && best.margin < 7)) continue;
    if (env === 'open') return { ...best, level: best.margin >= safe ? 'good' : 'tight', why: best.margin >= safe ? null : 'season' };
    return { ...best, level: env === 'fleece' ? 'cover' : env, why: 'season' };
  }
  return { level: 'no', why: 'season', env: 'open' };
}
const fits = new WeakMap();
/** How one variety suits the place: { level, known }. known: its earliness is known, from the user or the catalogue. */
export function varietyFit(project, crop, variety, climate) {
  const sort = sortOf(project, crop, variety);
  if (!fits.has(climate)) fits.set(climate, new WeakMap());
  const m = fits.get(climate);
  if (!m.has(sort)) m.set(sort, suitability(sort, climate).level);
  const name = variety.trim().toLowerCase();
  return { level: m.get(sort), known: !crop.perennial && (project.varieties.some((v) => v.crop === crop.id && v.name.toLowerCase() === name) || earliness(crop.id, name) != null) };
}
export const LEVELS = ['good', 'tight', 'cover', 'greenhouse', 'heated', 'no'];
export const cropOf = (id) => CROP.get(id);
