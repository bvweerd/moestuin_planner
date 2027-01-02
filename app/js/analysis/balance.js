// Animals, manure and compost: what they give, what they eat, and how much of what the beds need the garden makes itself.
import { ANIMALS } from '../data/animals.js';
import { CROP } from '../data/crops.js';
import { shared } from '../core/geom.js';
import { area, beds } from '../core/model.js';
import { eaters } from '../plan/needs.js';

// kg of fresh material per year, per m² and per adult; under half of the weight is left after composting. Sources: docs/sources.md
const FRESH = { bed: 2, lawn: 2, leaves: 1.5, kitchen: 30 }, LITRES = 0.6; // litres of ripe compost per kg fresh
const STRAW = 0.45; // kg of straw that can be taken off per kg of grain
const GREEN = 1; // kg per m² of green manure for the heap; about as much again stays on the field to feed the soil
const CLOVER = 0.8; // part of the manure that clover of last year replaces: its nitrogen, not the potash and phosphate
export const MANURE = 2.5; // kg per m² of field with a hungry crop
const PELLETS = 3; // kg of fresh poultry manure do the work of 1 kg of pellets

/** All animals together per year: [{ kind, count, … }] and the sums. */
export function herd(project) {
  const list = project.animals.filter((x) => x.count > 0).map((x) => ({ ...x, ...ANIMALS[x.kind] })), sum = (f) => list.reduce((s, x) => s + x.count * f(x), 0);
  return { list, kcal: sum((x) => x.kg * 10 * x.kcal), protein: sum((x) => (x.kg * x.prot) / 100), grain: sum((x) => x.grain), hay: sum((x) => x.hay), manure: sum((x) => x.manure), poultry: sum((x) => (x.poultry ? x.manure : 0)), eggs: sum((x) => x.pieces ?? 0) };
}

/** kg of straw and mown green manure of the plants of a year; cut: of what was cut in it, so winter grain sown the year before. */
function offFields(project, year, cut = false) {
  const sum = (kind, kgOf) => project.plantings.filter((p) => { const c = CROP.get(p.crop); return c.kind === kind && c.id !== 'clover' && p.year === year - (cut && c.autumn ? 1 : 0); }).reduce((s, p) => s + area(p) * kgOf(CROP.get(p.crop)), 0);
  return { straw: sum('grain', (c) => c.yield * STRAW), green: sum('green', () => GREEN) };
}
/** m² of the hungry field crops of this year that stand where clover grew last year. */
export function afterClover(project) {
  const ley = project.plantings.filter((p) => p.crop === 'clover' && p.year === project.year - 1);
  return project.plantings.filter((p) => p.year === project.year && CROP.get(p.crop).rate && CROP.get(p.crop).feed >= 2)
    .reduce((s, p) => s + Math.min(area(p), ley.filter((l) => l.bed === p.bed).reduce((n, l) => n + shared(p, l), 0)), 0);
}

/** need: { compost l, pellets kg, manure kg }. Poultry manure replaces pellets, the rest goes to the fields, what is left to the heap;
 *  clover of last year saves manure. own: with what this plan gives in a year; now: with what the fields gave last year, which is ripe this spring. */
export function balance(project, need) {
  const h = herd(project), heap = project.objects.some((o) => o.type === 'compost'), sum = (types) => project.objects.filter((o) => types.includes(o.type)).reduce((s, o) => s + area(o), 0);
  const pellets = Math.min(need.pellets, h.poultry / PELLETS), left = h.manure - pellets * PELLETS, clover = afterClover(project), saved = Math.min(need.manure, clover * MANURE * CLOVER), spread = Math.min(need.manure - saved, left), manure = saved + spread, rest = left - spread;
  const others = { garden: beds(project).filter((b) => b.type !== 'field').reduce((s, b) => s + area(b), 0) * FRESH.bed, lawn: sum(['lawn']) * FRESH.lawn, leaves: sum(['tree', 'hedge']) * FRESH.leaves, kitchen: eaters(project.settings) * FRESH.kitchen, manure: rest };
  const litres = (x) => (heap ? Object.values(x).reduce((s, n) => s + n, 0) * LITRES : 0);
  const fresh = { ...others, ...offFields(project, project.year) }, made = litres(fresh), own = { compost: Math.min(made, need.compost), pellets, manure };
  return { heap, fresh, made, need, clover, own, now: { ...own, compost: Math.min(litres({ ...others, ...offFields(project, project.year - 1, true) }), need.compost) }, herd: h };
}
