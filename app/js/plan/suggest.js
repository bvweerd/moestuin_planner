// Fill the beds from the wish list. The user's own plantings (pinned) and everything already sown stay where they are.
import { CROP } from '../data/crops.js';
import { beds, envOf, newId, COVERED, area } from '../core/model.js';
import { dayOf, toIso } from '../core/dates.js';
import { round, overlaps, shared } from '../core/geom.js';
import { FAMILIES } from '../data/families.js';
import { schedule } from './schedule.js';
import { suitability, methodsOf, sortOf } from './timing.js';
import { conflict } from './rotation.js';

export const MIN = 0.3; // m, the shortest strip worth planting
const FIELD = new Set(['grain', 'oil', 'green', 'tree']);

/** Which plantings a new run may replace. */
export const replaceable = (project, p) => !p.pinned && p.year === project.year && !CROP.get(p.crop).perennial && !Object.keys(project.done).some((k) => k.startsWith(`${p.id}.`));

/** Free stretches along the long side of the bed during [from, to]. */
export function gaps(bed, taken, from, to, free) {
  const L = Math.max(bed.w, bed.h), horizontal = bed.w >= bed.h;
  const busy = taken.filter((t) => t.s.from <= to && t.s.to >= from && t.p.id !== free).map(({ p }) => (horizontal ? [p.x, p.x + p.w] : [p.y, p.y + p.h])).sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [a, b] of busy) { if (a - at >= MIN) out.push([at, a]); at = Math.max(at, b); }
  if (L - at >= MIN) out.push([at, L]);
  return out;
}

/** Quick crops: up to three sowings instead of one, outside the weeks in which they run to seed. */
function batches(w) {
  const { crop, fit, left } = w, win = fit.window;
  if (!crop.repeat || !win?.last || left < 0.6) return [w];
  const ok = (d) => d <= win.last - 5 && !(crop.bolt && win.bolt && d >= win.bolt[0] && d <= win.bolt[1]);
  const days = [0, 1, 2].map((i) => win.best + i * crop.repeat).filter(ok);
  if (days.length < 3 && win.last - 14 > (days.at(-1) ?? 0) + crop.repeat && ok(win.last - 14)) days.push(win.last - 14);
  return days.length < 2 ? [w] : days.map((d) => ({ ...w, left: left / days.length, day: d }));
}

/**
 * from: today. No jobs are planned before it (someone who starts in May has missed the sowing indoors: buy plants
 * instead), and what should be sown or planted by now stays: it is probably in the ground without a tick.
 */
export function suggest(project, climate, options = {}) {
  const before = project.plantings, first = attempt(project, climate, options, false), lack = (r) => r.missing.reduce((n, m) => n + (m.why === 'climate' ? 0 : m.area / (project.wishes.find((w) => w.crop === m.crop)?.area || m.area)), 0);
  if (!lack(first)) return first;
  // Something found no room: try again with the small areas first, so that one big field gives way and not all vegetables.
  const big = project.plantings;
  project.plantings = before;
  const second = attempt(project, climate, options, true);
  if (lack(second) < lack(first)) return second;
  project.plantings = big;
  return first;
}
function attempt(project, climate, { sunOf = /** @type {(bed: any) => any} */ (() => null), from = 0 }, small) {
  const year = project.year;
  const started = (p) => { const s = schedule(project, climate, p, year); return (s.sow ?? s.from) < from; };
  project.plantings = project.plantings.filter((p) => !replaceable(project, p) || started(p));
  const list = beds(project), covered = project.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
  const taken = new Map(list.map((b) => [b.id, project.plantings.filter((p) => p.bed === b.id).map((p) => ({ p, s: schedule(project, climate, p, year) }))]));
  const have = (id) => project.plantings.filter((p) => p.crop === id && (p.year === year || CROP.get(id).perennial)).reduce((s, p) => s + p.w * p.h, 0);
  const missing = [];
  const prepared = project.wishes.map((w) => ({ crop: CROP.get(w.crop), variety: w.variety, left: w.area - have(w.crop) })).filter((w) => w.left > 0.05)
    .map((w) => ({ ...w, fit: suitability(sortOf(project, w.crop, w.variety), climate) })).flatMap((w) => batches(w));
  // hardest to place first: perennials, greenhouse crops, then the big areas
  const rank = (w) => (w.crop.perennial ? 0 : w.crop.gh === 3 ? 1 : 2);
  prepared.sort((a, b) => rank(a) - rank(b) || (small ? a.left - b.left : b.left - a.left));

  if (project.settings.strips) inStrips(prepared);

  /** Plant w.left m² of one crop on the best spots of these beds; returns why something is left. */
  const place = (w, where) => {
    const { crop, fit } = w;
    let reason = 'space';
    for (let turn = 0; turn < 60 && w.left > 0.05; turn++) {
      let best = null;
      for (const bed of where) {
        const env = envOf(project, bed), inside = COVERED.has(env);
        const allowed = inside || env === 'frame' ? crop.gh > 0 : fit.level !== 'greenhouse' && fit.level !== 'heated';
        if (!allowed) { if (!inside && !covered) reason = 'greenhouse'; continue; }
        const big = bed.type === 'field';
        if (crop.kind === 'tree' && !big) continue;
        const horizontal = bed.w >= bed.h, cross = Math.min(bed.w, bed.h);
        if (env === 'frame' && (crop.space[0] > 35 || crop.kind === 'fruit-veg')) continue;
        const cover = fit.level === 'cover' && env !== 'fleece' && !inside ? 'fleece' : undefined;
        const ley = crop.rate && crop.feed >= 2 ? project.plantings.filter((q) => q.crop === 'clover' && q.year === year - 1 && q.bed === bed.id) : [], edges = ley.map((q) => (horizontal ? q.x : q.y));
        for (const method of methodsOf(crop)) {
          const probe = { id: newId('p'), crop: crop.id, bed: bed.id, year, x: 0, y: 0, w: bed.w, h: bed.h, method, ...(w.variety ? { variety: w.variety } : {}), ...(cover ? { cover } : {}), ...(w.day ? { start: toIso(dayOf(year, w.day)) } : {}) };
          const s0 = schedule(project, climate, probe, year);
          if (!s0.ripens || s0.window.last == null) continue;
          const base = dayOf(year, 1) - 1, lastDay = base + s0.window.last - 5, lead = s0.sow == null ? 0 : s0.from - s0.sow;
          const missed = (s0.sow ?? s0.from) < from; // too late for the usual day
          // plants are only bought when the time to raise them has passed
          if (method === 'bought' && crop.indoor && dayOf(year, w.day ?? s0.window.best) - crop.indoor * 7 >= from) continue;
          if (missed && from + lead > lastDay) { reason = 'late'; continue; }
          // the usual day (or today), or right after something else leaves the bed
          const starts = [missed ? from + lead : null, ...(crop.perennial || crop.autumn ? [] : taken.get(bed.id).map((t) => t.s.to + 1).filter((d) => d > Math.max(s0.from, from + lead) && d <= lastDay))];
          for (const start of starts) {
            const p = { ...probe, ...(start ? { start: toIso(start) } : {}) };
            const s = start ? schedule(project, climate, p, year) : s0;
            if (!s.ripens) continue;
            for (const [a, b] of gaps(bed, taken.get(bed.id), s.from, s.to).flatMap(([a, b]) => [[a, b], ...edges.filter((e) => e - a >= MIN && b - e >= MIN).map((e) => [e, b])])) {
              const step = Math.min(crop.space[0], crop.space[1]) / 100;
              const wanted = Math.max(w.left / cross, step, MIN);
              // do not leave a useless crumb
              let len = Math.min(b - a, wanted);
              if (b - a - len < MIN) len = b - a;
              len = round(len);
              const rect = horizontal ? { x: a, y: 0, w: len, h: cross } : { x: 0, y: a, w: cross, h: len };
              // the same family again too soon, or twice in one year on the same spot; a greenhouse has little choice
              const again = project.settings.rest && conflict(project, { ...p, ...rect });
              if (again && !inside) { reason = 'rotation'; continue; }
              if (FAMILIES[crop.fam].rest > 2 && taken.get(bed.id).some((t) => t.p.year === year && CROP.get(t.p.crop).fam === crop.fam && overlaps(t.p, rect))) { reason = 'rotation'; continue; }
              const near = taken.get(bed.id).map((t) => t.p.crop);
              let score = 10 + Math.min(1, len / wanted) * 6 - (start && !missed ? 1.5 : 0) - (method === 'bought' && crop.indoor ? 1 : 0) - (missed ? (s.from - s0.from) / 10 : 0) - (again ? 6 : 0);
              score += FIELD.has(crop.kind) || w.left > 40 ? (big ? 5 : -12) : big ? -3 : 2;
              score += 3 * ley.reduce((n, q) => n + shared(q, rect), 0) / (rect.w * rect.h); // clover of last year saves manure
              if (crop.gh === 3 && inside) score += 4;
              if (crop.gh === 2 && inside) score += crop.frost === 'tender' ? 2.5 : -2;
              if (crop.gh === 1 && inside) score -= 5;
              if (method === (fit.method ?? method)) score += 0.5;
              if (w.near) for (const t of taken.get(bed.id)) if (t.p.year === year && overlaps(t.p, rect, -0.05)) score += t.p.crop === w.near ? 4 : t.p.crop === crop.id ? -2 : 0;
              const sun = sunOf(bed);
              if (sun != null) score -= Math.max(0, crop.sun * 2 - sun) * 1.2;
              for (const n of near) {
                if (crop.bad.includes(n) || CROP.get(n).bad.includes(crop.id)) score -= 4;
                if (crop.good.includes(n) || CROP.get(n).good.includes(crop.id)) score += 1;
                if (!crop.perennial && CROP.get(n).fam === crop.fam && n !== crop.id) score += 0.5; // families together make rotation easy
                if (Boolean(CROP.get(n).perennial) !== Boolean(crop.perennial)) score -= 3;
              }
              if (bed.ph && (bed.ph < crop.ph[0] - 0.3 || bed.ph > crop.ph[1] + 0.3)) score -= 3;
              if (!best || score > best.score + 1e-6) best = { score, bed, p: { ...p, ...Object.fromEntries(Object.entries(rect).map(([k, v]) => [k, round(v)])) } };
            }
          }
        }
      }
      if (!best || best.score < -8) break;
      project.plantings.push(best.p);
      taken.get(best.bed.id).push({ p: best.p, s: schedule(project, climate, best.p, year) });
      w.left -= area(best.p); if (w.pool) w.pool.left -= area(best.p);
    }
    return reason;
  };
  for (const w of prepared) {
    const { crop, fit } = w;
    if (w.pool) w.left = Math.max(0, Math.min(w.left, w.pool.left)); // a strip across a field is soon larger than its part
    if (fit.level === 'no') { missing.push({ crop: crop.id, area: w.left, why: 'climate' }); continue; }
    const reason = place(w, list);
    if (w.left > Math.max(0.3, 0.1 * (have(crop.id) + w.left))) {
      const m = missing.find((x) => x.crop === crop.id);
      if (m) m.area = round(m.area + w.left, 1); else missing.push({ crop: crop.id, area: round(w.left, 1), why: reason });
    }
  }
  if (project.settings.fill) fillUp(project, climate, list, have, place, taken);
  return { missing };
}

/** Carrots and onions (or else shallots or leek) in turns: both are cut into strips that look for each other.
 * The strips of one crop share a pool, so that together they do not grow past the wish. */
function inStrips(prepared) {
  const only = (id) => { const l = prepared.filter((w) => w.crop.id === id); return l.length === 1 ? l[0] : null; };
  const carrot = only('carrot'), other = only('onion') ?? only('shallot') ?? only('leek');
  const n = carrot && other ? Math.min(10, Math.floor(Math.min(carrot.left, other.left) / 0.6)) : 0;
  if (n < 2) return;
  const at = Math.min(prepared.indexOf(carrot), prepared.indexOf(other)), pools = new Map([carrot, other].map((w) => [w, { left: w.left }]));
  const part = (w, near) => ({ ...w, left: w.left / n, near: near.crop.id, pool: pools.get(w) });
  const strips = Array.from({ length: n }, () => [part(carrot, other), part(other, carrot)]).flat();
  for (const w of [carrot, other]) prepared.splice(prepared.indexOf(w), 1);
  prepared.splice(at, 0, ...strips);
}

const MOST = 3; // times the wished area: more of one crop than that nobody eats or preserves
/**
 * settings.fill: use what the wishes leave empty. Beds under cover get more of the wished greenhouse crops, the summer
 * crops first; one field gets clover for the grain of next year; the rest of the fields gets phacelia, which is related to no food crop and so stands in the way of no rotation.
 */
function fillUp(project, climate, list, have, place, taken) {
  const wish = (id) => ({ crop: CROP.get(id), fit: suitability(sortOf(project, CROP.get(id)), climate) });
  const under = project.wishes.map((w) => ({ ...wish(w.crop), variety: w.variety, wished: w.area })).filter(({ crop, fit, wished }) => wished > 0 && fit.level !== 'no' && crop.gh >= 2 && !crop.perennial && crop.kind !== 'herb' && !project.settings.avoid.includes(crop.id));
  for (const summer of [true, false]) for (const bed of list.filter((b) => COVERED.has(envOf(project, b)))) {
    const some = under.filter(({ crop }) => (crop.frost === 'tender') === summer).map((w) => ({ ...w, had: have(w.crop.id) / w.wished })).sort((a, b) => a.had - b.had);
    for (const w of some) { const left = Math.min(area(bed), w.wished * MOST - have(w.crop.id)); if (left >= 0.5) place({ ...w, left }, [bed]); }
  }
  clover(project, list, { ...wish('clover') }, place, taken);
  const green = wish('phacelia');
  if (green.fit.level !== 'no') for (const bed of list) if (bed.type === 'field') place({ ...green, left: area(bed) }, [bed]);
}

/**
 * Clover on one field a year, where grain may follow next year. Clover, peas and beans are one family with four years of
 * rest: together they get no more than a quarter of the fields, or there would soon be no ground left for peas and beans.
 */
function clover(project, list, w, place, taken) {
  const fields = list.filter((b) => b.type === 'field'), year = project.year, mine = project.plantings.filter((p) => p.year === year);
  if (w.fit.level === 'no' || mine.some((p) => p.crop === 'clover')) return;
  const ids = new Set(fields.map((b) => b.id)), legumes = mine.filter((p) => ids.has(p.bed) && CROP.get(p.crop).fam === 'legume').reduce((s, p) => s + area(p), 0);
  const room = fields.reduce((s, b) => s + area(b), 0) / 4 - legumes;
  if (room < 20) return;
  let best = null;
  for (const bed of fields) { // try each field and take it back, then keep the best
    if (project.plantings.some((p) => p.bed === bed.id && CROP.get(p.crop).kind === 'tree')) continue;
    const n = project.plantings.length, t = taken.get(bed.id), m = t.length;
    place({ ...w, left: Math.min(room, area(bed)) }, [bed]);
    const got = project.plantings.splice(n), rows = t.splice(m);
    const good = got.filter((p) => !conflict(project, { ...p, id: '', crop: 'winter-wheat', year: year + 1 })).reduce((s, p) => s + area(p), 0);
    if (good >= 20 && good > (best?.good ?? 0)) best = { good, got, rows, t };
  }
  if (best) { project.plantings.push(...best.got); best.t.push(...best.rows); }
}

/** Next year: the wishes move on; perennials stay. Without a wish list the crops of this year become the wishes. */
export function nextYear(project) {
  if (!project.wishes.length) {
    const sum = new Map();
    for (const p of project.plantings) if (p.year === project.year && !CROP.get(p.crop).perennial && !(project.settings.fill && ['phacelia', 'clover'].includes(p.crop))) sum.set(p.crop, (sum.get(p.crop) ?? 0) + p.w * p.h);
    project.wishes = [...sum].map(([crop, a]) => ({ crop, area: round(a, 1) }));
  }
  project.year += 1;
}
