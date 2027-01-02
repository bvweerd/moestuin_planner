// Sowing in turns: the later sowings of a planting the user put down, in the ground of the same bed that is free then.
import { T } from '../core/text.js';
import { CROP } from '../data/crops.js';
import { FAMILIES } from '../data/families.js';
import { COVERED, envOf, newId } from '../core/model.js';
import { toIso } from '../core/dates.js';
import { round } from '../core/geom.js';
import { schedule } from './schedule.js';
import { conflict } from './rotation.js';
import { gaps, MIN } from './suggest.js';

export const DAYS = 21, TIMES = 3, MOST = 8; // unless the crop or the user says otherwise; times: the first one included
/** Why a sowing is left out. */
export const WHY_NOT = { ripen: T('does not ripen'), early: T('too early: frost or cold soil'), late: T('too late to ripen'), bolt: T('would run to seed'), rotation: T('no ground free after the rotation'), space: T('no room in this bed'), there: T('is in the bed already'), past: T('that day has passed') };
/** Only what is sown for one harvest, in rows: no perennials, no autumn sowing, no grain or green manure. */
export const inTurns = (crop) => !crop.perennial && !crop.autumn && !crop.rate;

/**
 * The sowings that follow on `first`, `every` so many days, `times` in all, none before the day `from`. Nothing is changed in the project.
 * { add: [plantings], skipped: [{ day, why }] }
 */
export function turns(project, climate, first, { every, times, from = -Infinity }) {
  const crop = CROP.get(first.crop), bed = project.objects.find((o) => o.id === first.bed), out = { add: [], skipped: [] };
  if (!bed || !inTurns(crop)) return out;
  const same = { crop: crop.id, bed: bed.id, year: first.year, ...(first.variety ? { variety: first.variety } : {}), ...(first.cover ? { cover: first.cover } : {}) }, s0 = schedule(project, climate, first), inside = COVERED.has(envOf(project, bed));
  const taken = project.plantings.filter((p) => p.bed === bed.id).map((p) => ({ p, s: schedule(project, climate, p) }));
  const rest = FAMILIES[crop.fam].rest, always = { from: -Infinity, to: Infinity };
  /** The same family here too soon before, or twice in one year on the same ground: as if it never leaves. */
  const again = ({ p }, hard) => (rest > 2 && p.year === first.year && CROP.get(p.crop).fam === crop.fam)
    || (hard && project.settings.rest && !CROP.get(p.crop).perennial && CROP.get(p.crop).fam === crop.fam && p.year > first.year && p.year - first.year < rest) // or it spoils the plan of a later year
    || (hard && project.settings.rest && conflict({ plantings: [p] }, { ...p, id: '', crop: crop.id, year: first.year }) != null);
  const place = (s, like) => {
    // a greenhouse has little choice: there the ground of earlier years is the second best
    for (const hard of inside ? [true, false] : [true]) {
      const rect = free(bed, taken.map((t) => (again(t, hard) ? { ...t, s: always } : t)), s, like, crop);
      if (rect) return { rect };
    }
    return { why: free(bed, taken, s, like, crop) ? 'rotation' : 'space' };
  };
  let at = { x: first.x, y: first.y };
  for (let i = 1; i < Math.min(MOST, times); i++) {
    const day = s0.from + i * every, skip = (why) => out.skipped.push({ day, why });
    if (taken.some((t) => t.p.crop === crop.id && (t.p.variety ?? '') === (first.variety ?? '') && t.p.year === first.year && t.s.from === day)) { skip('there'); continue; }
    const p = { ...same, id: newId('p'), method: s0.method, start: toIso(day), pinned: true }, s = schedule(project, climate, p), w = s.window, doy = day - s.base;
    if ((s.sow ?? s.from) < from) { skip('past'); continue; } // also when only the sowing indoors is over
    if (w.last == null) { skip('ripen'); continue; }
    if (w.start != null && doy < w.start - 4) { skip('early'); continue; } // as in the checks
    if (doy > w.last) { skip('late'); continue; }
    if (!s.ripens) { skip('ripen'); continue; }
    if (crop.bolt && w.bolt && doy >= w.bolt[0] && doy <= w.bolt[1]) { skip('bolt'); continue; }
    const { rect, why } = place(s, { ...at, w: first.w, h: first.h });
    if (!rect) { skip(why); continue; }
    const q = { ...p, ...rect }; at = rect; out.add.push(q); taken.push({ p: q, s });
  }
  return out;
}

/** The place as large as `like` that is nearest to it, else the largest free stretch; null when nothing is free. */
function free(bed, taken, { from, to }, like, crop) {
  const flat = bed.w >= bed.h, [x, y, w, h] = flat ? ['x', 'y', 'w', 'h'] : ['y', 'x', 'h', 'w'];
  const wide = Math.min(like[h], bed[h]), y0 = Math.max(0, Math.min(like[y], bed[h] - wide)), least = Math.max(MIN, Math.min(...crop.space) / 100);
  // strips beside each other: first the strip it stands in, then the others as wide
  const lanes = [y0];
  for (let k = 1; k * wide < bed[h]; k++) for (const v of [round(y0 + k * wide), round(y0 - k * wide)]) if (v >= 0 && v + wide <= bed[h] + 1e-6) lanes.push(v);
  let best = null;
  for (const lane of lanes) {
    const near = taken.filter(({ p }) => p[y] + 0.005 < lane + wide && lane + 0.005 < p[y] + p[h]);
    for (const gap of gaps(bed, near, from, to)) {
      const a = Math.ceil(gap[0] * 100 - 1e-6) / 100, b = Math.floor(gap[1] * 100 + 1e-6) / 100, len = Math.min(like[w], b - a); // whole centimetres, inwards
      if (len < like[w] - 1e-6 && len < least - 1e-6) continue;
      const at = a >= like[x] ? a : Math.max(a, Math.min(like[x], b - len)), far = Math.abs(at - like[x]) + (lane === y0 ? 0 : bed[w]);
      if (!best || len > best.len + 1e-6 || (len > best.len - 1e-6 && far < best.far)) best = { len, far, rect: { [x]: round(at, 4), [y]: lane, [w]: round(len, 4), [h]: wide } };
    }
  }
  return best?.rect ?? null;
}
