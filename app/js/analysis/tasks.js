// The to-do list: every planting brings its jobs, the garden its chores. A task is { key, day, kind, crop, p, text }.
// key is stable, so that a tick (project.done[key] = date) stays with its task when the plan moves.
import { T } from '../core/text.js';
import { CHORES } from './chores.js';
import { METHODS } from '../data/preserve.js';
import { CROP } from '../data/crops.js';
import { dayOf, fromIso, toIso, yearOf } from '../core/dates.js';
import { lastFrost } from '../plan/climate.js';
import { COVERED } from '../core/model.js';
import { PESTS } from '../data/families.js';
import { modelOf } from '../data/crops.js';
import { REFERENCE } from '../plan/timing.js';
import { schedule, inYear } from '../plan/schedule.js';

/** Days after which a job that was not done is no longer mentioned in the mail. */
export const LATE = 45;

export const KINDS = {
  sow: T('Sow indoors'), prick: T('Prick out into bigger pots'), harden: T('Harden off'), plant: T('Plant out'), direct: T('Sow outside'),
  thin: T('Thin out'), feed: T('Feed'), care: T('Look after'), protect: T('Protect from frost'), chit: T('Chit the seed potatoes'),
  own: T('Own job'), harvest: T('Start harvesting'), clear: T('Clear the bed'), chore: T('Garden job'), renew: T('Renew the plants'), pest: T('Watch out for'),
};

/** The filters of the to-do screen. Pests are something to look at, not a job to finish: they stand apart and do not count. */
export const GROUPS = { sow: T('Sow and plant'), harvest: T('Harvest'), care: T('Care'), pest: T('Pests') };
const IN = { sow: 'sow', prick: 'sow', harden: 'sow', plant: 'sow', direct: 'sow', chit: 'sow', harvest: 'harvest', pest: 'pest' };
export const groupOf = (task) => IN[task.kind] ?? 'care';
/** The same jobs per bed: a round through the garden. [[bed id or null for the garden as a whole, tasks]] */
export function perBed(project, tasks) {
  const m = new Map(), code = (id) => project.objects.find((o) => o.id === id)?.code ?? '~';
  for (const x of tasks) { const at = x.p?.bed ?? x.own?.bed, id = project.objects.some((o) => o.id === at) ? at : null; m.set(id, [...(m.get(id) ?? []), x]); }
  return [...m].sort(([a], [b]) => Number(a === null) - Number(b === null) || code(a).localeCompare(code(b), undefined, { numeric: true }));
}

/** The days on which an own job falls in a year. The 31st becomes the last day of a shorter month. */
export function jobDays({ date, every }, year) {
  const first = fromIso(date), end = dayOf(year + 1, 1);
  if (!every) return yearOf(first) === year ? [first] : [];
  const step = { week: 7, fortnight: 14 }[every], out = [];
  if (step) { for (let d = first + Math.max(0, Math.ceil((dayOf(year, 1) - first) / step)) * step; d < end; d += step) out.push(d); return out; }
  const [, month, day] = date.split('-').map(Number);
  for (const m of every === 'year' ? [month] : Array.from({ length: 12 }, (_, i) => i + 1)) {
    const d = Math.floor(Date.UTC(year, m - 1, Math.min(day, new Date(Date.UTC(year, m, 0)).getUTCDate())) / 864e5);
    if (d >= first) out.push(d);
  }
  return out;
}

/**
 * One reminder per pest: when its season begins, or when the first crop it likes goes into the ground after that. The months
 * in the data are those of De Bilt; elsewhere they move along with the last frost, at most six weeks.
 */
function pestTasks(climate, plan, year) {
  const shift = Math.max(-14, Math.min(42, lastFrost(climate, 0) - lastFrost(REFERENCE, 0))), month = (m) => dayOf(year, 1) + Math.round((m - 1) * 30.4), out = [];
  for (const x of PESTS) {
    const from = month(x.months[0]) + shift, to = month(x.months[1] + 1);
    const hit = plan.filter(({ p, s }) => x.fam.includes(s.crop.fam) && !['green', 'oil'].includes(s.crop.kind) && (!x.crops || x.crops.includes(modelOf(s.crop))) && (!x.greenhouse || COVERED.has(s.env)) && s.from < to && s.to > from && p.year <= year);
    if (!hit.length) continue;
    const day = Math.max(from, Math.min(...hit.map(({ s }) => s.from)));
    out.push({ key: `pest-${x.id}.${year}`, day, kind: 'pest', chore: { id: x.id, title: x.name, text: x.do }, crops: [...new Set(hit.map(({ s }) => s.crop))], text: KINDS.pest });
  }
  return out;
}

/**
 * The jobs for a calendar or a mail: not those of the year on the screen, but of every year from now on that has something in
 * it, so that looking ahead takes nothing away. From last year only while its late jobs still count.
 */
export function tasksAhead(project, climate, now) {
  const first = yearOf(now - LATE), years = new Set([first, yearOf(now), project.year, ...project.plantings.map((p) => p.year)]), out = new Map();
  for (const year of [...years].filter((y) => y >= first).sort((a, b) => a - b)) {
    const plan = project.plantings.map((p) => ({ p, s: schedule(project, climate, p, year) })).filter(({ s }) => inYear(s, year));
    if (year !== project.year && !plan.length && !project.jobs.some((j) => jobDays(j, year).length)) continue;
    for (const t of tasksOf(project, climate, plan, year)) if (!out.has(t.key)) out.set(t.key, t);
  }
  return [...out.values()].sort((a, b) => a.day - b.day || a.key.localeCompare(b.key));
}

export function tasksOf(project, climate, plan, year = project.year) {
  const out = [];
  const add = (p, kind, day, key, text) => out.push({ key: `${p.id}.${key}`, day, kind, crop: CROP.get(p.crop), p, text: text ?? KINDS[kind] });
  for (const { p, s } of plan) {
    const c = s.crop, new_ = p.year === year;
    if (c.perennial) {
      if (new_) add(p, 'plant', s.from, 'plant');
      else add(p, 'feed', dayOf(year, Math.max(75, lastFrost(climate, -3) - 15)), `feed-${year}`);
      if (s.harvest != null) add(p, 'harvest', s.harvest, `harvest-${year}`);
      if (c.perennial.years && year >= p.year + c.perennial.years) add(p, 'renew', dayOf(year, 220), 'renew');
      continue;
    }
    if (s.sow != null) {
      add(p, 'sow', s.sow, 'sow');
      if (c.indoor >= 6) add(p, 'prick', s.sow + c.germ + 14, 'prick');
      add(p, 'harden', s.from - 8, 'harden');
    }
    if (c.chit) add(p, 'chit', s.from - 35, 'chit');
    add(p, s.method === 'direct' && !c.sets ? 'direct' : 'plant', s.from, 'plant');
    if (c.thin && s.method === 'direct') add(p, 'thin', s.from + c.germ + 18, 'thin');
    if (c.feed >= 3 && !c.rate) for (const [i, d] of [35, 65].entries()) if (s.harvest == null || d < s.end - s.from - 20) add(p, 'feed', s.from + d, `feed${i}`);
    c.care.forEach(([d, text], i) => { if (d < s.to - s.from) add(p, 'care', s.from + d, `care${i}`, text); });
    // tender plants set out before the frost risk is really over
    if (c.frost === 'tender' && ['open', 'raised'].includes(s.env) && s.from - s.base < climate.last[0][1] + 5 && s.from - s.base > 60) add(p, 'protect', s.from, 'protect');
    if (s.harvest != null && c.yield > 0) add(p, 'harvest', s.harvest, 'harvest');
    if (s.to < dayOf(2290, 1)) add(p, 'clear', s.to, 'clear');
  }
  const has = {
    greenhouse: project.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel'),
    pome: plan.some(({ p }) => p.crop === 'apple' || p.crop === 'pear'), stone: plan.some(({ p }) => p.crop === 'plum' || p.crop === 'cherry'),
    berry: plan.some(({ s }) => s.crop.kind === 'berry' && s.crop.space[0] >= 120),
    cellar: project.pantry.some((x) => ['cellar', 'clamp', 'dry_store'].includes(x.method)) || plan.some(({ s }) => ['cellar', 'dry_store'].includes(s.crop.keep[0])),
  };
  for (const c of CHORES) {
    if (c.if && !has[c.if]) continue;
    // in spring there is only something to check when something was put in store
    const months = c.monthly?.filter((m) => m > 6 || project.pantry.length);
    const days = months ? months.map((m) => [dayOf(year, 1) + Math.round((m - 1) * 30.4) + 14, `-${m}`]) : [[dayOf(year, Math.round(c.when(climate))), '']];
    for (const [day, tail] of days) out.push({ key: `${c.id}.${year}${tail}`, day, kind: 'chore', chore: c, text: KINDS.chore });
  }
  out.push(...pestTasks(climate, plan, year));
  for (const j of project.jobs) {
    const chore = { id: j.id, title: [j.title, j.title, j.title], text: [j.note ?? '', j.note ?? '', j.note ?? ''] };
    for (const day of jobDays(j, year)) out.push({ key: `${j.id}.${toIso(day)}`, day, kind: 'own', chore, own: j, text: KINDS.own });
  }
  for (const t of out) t.done = fromIso(project.done[t.key]);
  return out.filter((t) => yearOf(t.day) === year || yearOf(t.day) === year - 1 && t.p?.year === year || t.done != null).sort((a, b) => a.day - b.day || a.key.localeCompare(b.key));
}

/** late: should have been done · missed: a chore of more than six weeks ago, no use any more · now: this week and next · later · done. */
export function grouped(tasks, today) {
  const g = { late: [], now: [], soon: [], later: [], done: [], missed: [] }, latest = new Map();
  for (const t of tasks) if (t.own && t.day <= today) latest.set(t.own.id, t.day); // of a weekly job only the last turn can be late
  for (const t of tasks) (t.done != null ? g.done : t.day < today - 7 ? ((t.own ? t.day < latest.get(t.own.id) : t.chore && t.day < today - 45) ? g.missed : g.late) : t.day <= today + 7 ? g.now : t.day <= today + 35 ? g.soon : g.later).push(t);
  return g;
}
export const keepHint = (crop) => crop.keep.map((k) => METHODS[k]);
/** The same job for the same crop on the same day in several places is one line: [{ ...task, keys, spots }] */
export function merged(items) {
  const m = new Map();
  for (const x of items) {
    const k = x.p ? [x.kind, x.crop.id, x.p.variety ?? '', x.day, x.text, x.done ?? ''].join('|') : x.key, y = m.get(k);
    if (y) { y.keys.push(x.key); y.spots.push(x.p); } else m.set(k, { ...x, keys: [x.key], spots: x.p ? [x.p] : [] });
  }
  return [...m.values()];
}
