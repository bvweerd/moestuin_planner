// The shopping list: seed and plants for the plan minus the seed box, and materials from the areas.
import { T } from '../core/text.js';
import { CROP, modelOf } from '../data/crops.js';
import { area, beds, envOf, COVERED } from '../core/model.js';
import { MANURE } from './balance.js';
import { seedNeed } from '../plan/schedule.js';

/** Is the seed still good in the year of the plan? */
export const seedState = (seed, year) => { const age = year - (seed.year ?? year), life = CROP.get(seed.crop).life; return age <= life - 1 ? 'good' : age <= life + 1 ? 'test' : 'old'; };

/** balanceOf(need) says how much of the compost and manure comes from the own garden; only the rest is bought. */
export function shopping(project, plan, balanceOf = null) {
  const out = needed(project, plan, balanceOf), { year } = project;
  // seed and compost are bought anew every year; a net or a pot of an earlier year is still there
  const ticks = (r) => project.bought.filter((x) => x.item === r.item && (r.lasts ? x.year <= year : x.year === year));
  // a tick remembers how much was needed then: when the plan grows, the difference comes back on the list
  for (const r of [...out.seeds, ...out.materials]) { r.mine = project.bought.find((x) => x.item === r.item && x.year === year) ?? null; const list = ticks(r), had = Math.max(0, ...list.map((x) => x.amount)); r.since = list.some((x) => x.year === year) ? null : Math.max(...list.map((x) => x.year), 0) || null; r.bought = had > 0 && had >= r.amount * 0.98; r.more = had > 0 && !r.bought ? r.amount - had : 0; }
  return out;
}
/**
 * Tick something off or take the tick away. What was paid before stays with it when the plan grew and it is ticked again.
 * Without a tick a thing that lasts is no longer there; what it cost in an earlier year was still paid then.
 */
export function tick(project, r, on) {
  const { year } = project, old = project.bought.find((x) => x.item === r.item && x.year === year);
  project.bought = project.bought.filter((x) => x.item !== r.item || (x.year === year ? false : on || !r.lasts || x.year > year || x.paid != null));
  if (on) project.bought.push({ item: r.item, year, amount: r.amount, ...(old?.paid != null ? { paid: old.paid } : {}) });
  else if (r.lasts) for (const x of project.bought) if (x.item === r.item && x.year < year) x.amount = 0;
}
/** What was paid this year: { total, known: how many have an amount, bought: of how many, gone: paid for what is no longer on the list }. */
export function spent(project, { seeds, materials }) {
  const list = project.bought.filter((x) => x.year === project.year), on = new Set([...seeds, ...materials].map((r) => r.item)), paid = list.filter((x) => x.paid != null), sum = (l) => l.reduce((s, x) => s + x.paid, 0);
  return { total: sum(paid), known: paid.length, bought: list.length, gone: sum(paid.filter((x) => !on.has(x.item))) };
}
function needed(project, plan, balanceOf) {
  const year = project.year, seeds = new Map(), out = { seeds: [], materials: [] };
  for (const { p, s } of plan) {
    if (p.year !== year || project.done[`${p.id}.plant`] || project.done[`${p.id}.sow`]) continue;
    const n = seedNeed(p, s.crop, s.method), key = `${p.crop}|${p.variety ?? ''}|${Object.keys(n)[0]}`;
    const r = seeds.get(key) ?? { item: `seed|${key}`, crop: s.crop, variety: p.variety, seeds: 0, plants: 0, grams: 0, m2: 0 };
    for (const [k, v] of Object.entries(n)) r[k] += v;
    r.m2 += p.w * p.h; seeds.set(key, r);
  }
  for (const r of seeds.values()) {
    const box = project.seeds.filter((x) => x.crop === r.crop.id && (!r.variety || !x.variety || x.variety.toLowerCase() === r.variety.toLowerCase()));
    r.stock = r.plants ? null : box.some((x) => seedState(x, year) === 'good') ? 'good' : box.some((x) => seedState(x, year) === 'test') ? 'test' : null;
    r.amount = r.plants || r.grams || r.seeds;
    out.seeds.push(r);
  }
  out.seeds.sort((a, b) => (a.stock === 'good') - (b.stock === 'good') || a.crop.id.localeCompare(b.crop.id));

  const mat = (text, amount, unit, why, lasts = false) => { if (amount > 0) out.materials.push({ item: `material|${text}`, text, amount, unit, why, lasts }); };
  const small = beds(project).filter((b) => b.type !== 'field'), planted = plan.filter(({ p }) => p.year === year);
  const sum = (f) => planted.filter(f).reduce((s, { p }) => s + p.w * p.h, 0);
  const need = { compost: small.reduce((s, b) => s + area(b), 0) * 20, pellets: sum(({ s }) => s.crop.feed >= 3 && !s.crop.rate) * 0.1, manure: sum(({ s }) => s.crop.rate && s.crop.feed >= 2) * MANURE };
  out.balance = balanceOf?.(need) ?? null;
  const own = out.balance?.now ?? { compost: 0, pellets: 0, manure: 0 };
  mat(T('Ripe compost'), Math.round(need.compost - own.compost), 'l', own.compost ? T('2 cm on every bed, each spring; your own compost is taken off') : T('2 cm on every bed, each spring'));
  mat(T('Organic fertiliser (pellets)'), +(need.pellets - own.pellets).toFixed(1), 'kg', T('100 g/m² for the heavy feeders'));
  mat(T('Stable manure for the fields'), Math.round(need.manure - own.manure), 'kg', T('2.5 kg/m² in spring, or a clover ley the year before'));
  const pots = planted.filter(({ s }) => s.method === 'indoor').reduce((s, { p, a }) => s + (seedNeed(p, CROP.get(p.crop), 'indoor').seeds ?? 0), 0);
  mat(T('Pots and module trays'), pots, 'pcs', T('for raising plants indoors'), true);
  mat(T('Seed and potting compost'), Math.ceil(pots * 0.3), 'l', T('0.3 l per plant'));
  const under = (f) => planted.filter(({ s }) => f(s.crop)).reduce((n, { p }) => n + p.w * p.h, 0), kin = (...ids) => (c) => ids.includes(modelOf(c));
  const coarse = under(kin('carrot', 'onion', 'shallot', 'garlic')), fine = under((c) => (c.fam === 'brassica' && c.kind !== 'oil' && c.kind !== 'green') || modelOf(c) === 'leek');
  mat(T('Insect net, mesh about 1.3 mm'), Math.ceil(coarse * 1.6), 'm²', T('over carrots, onions and garlic, against carrot fly and onion fly'), true);
  mat(T('Fine insect net, mesh 0.8 mm or less'), Math.ceil(fine * 1.6), 'm²', T('over cabbages, radish and leeks, also against flea beetles and leek moth'), true);
  mat(T('Hoops for the nets'), Math.ceil((coarse + fine) / 1.2), 'pcs', T('one per metre of bed; dig the edges of the net in'), true);
  mat(T('Yellow sticky cards'), Math.ceil(small.filter((b) => COVERED.has(envOf(project, b)) && planted.some(({ p, s }) => p.bed === b.id && ['solanum', 'cucurbit'].includes(s.crop.fam))).reduce((n, b) => n + area(b), 0) / 5), 'pcs', T('in the greenhouse, to see whitefly in time'));
  mat(T('Fleece (17 g/m²)'), Math.ceil(planted.filter(({ p }) => p.cover === 'fleece').reduce((s, { p }) => s + p.w * p.h * 1.5, 0)), 'm²', T('over the early or tender crops'), true);
  const stakes = planted.filter(({ p }) => ['tomato', 'tomato-cherry', 'cucumber', 'runner-bean', 'pea', 'sugar-pea'].includes(modelOf(CROP.get(p.crop)))).reduce((s, { p, s: q }) => s + Math.ceil((seedNeed(p, q.crop, 'bought').plants ?? 0) / (modelOf(q.crop).includes('pea') ? 12 : 1)), 0);
  mat(T('Stakes or strings (2 m)'), stakes, 'pcs', T('for climbers and tomatoes'), true);
  mat(T('Drip hose for the greenhouse'), Math.ceil(small.filter((b) => COVERED.has(envOf(project, b))).reduce((s, b) => s + area(b) * 2.5, 0)), 'm', T('2.5 m per m² of bed'), true);
  return out;
}
