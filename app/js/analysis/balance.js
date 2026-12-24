// Animals, manure and compost: what they give, what they eat, and how much of what the beds need the garden makes itself.
import { ANIMALS } from '../data/animals.js';
import { area, beds } from '../core/model.js';
import { eaters } from '../plan/needs.js';

// kg of fresh material per year, rules of practice; about half of the weight is left after composting
const FRESH = { bed: 2, lawn: 2, leaves: 1.5, kitchen: 60 }, LITRES = 0.6; // litres of ripe compost per kg fresh
const PELLETS = 3; // kg of fresh poultry manure do the work of 1 kg of pellets

/** All animals together per year: [{ kind, count, … }] and the sums. */
export function herd(project) {
  const list = project.animals.filter((x) => x.count > 0).map((x) => ({ ...x, ...ANIMALS[x.kind] })), sum = (f) => list.reduce((s, x) => s + x.count * f(x), 0);
  return { list, kcal: sum((x) => x.kg * 10 * x.kcal), protein: sum((x) => (x.kg * x.prot) / 100), grain: sum((x) => x.grain), hay: sum((x) => x.hay), manure: sum((x) => x.manure), poultry: sum((x) => (x.poultry ? x.manure : 0)), eggs: sum((x) => x.pieces ?? 0) };
}

/** need: { compost l, pellets kg, manure kg }. Poultry manure replaces pellets, the rest goes to the fields, what is left to the heap. */
export function balance(project, need) {
  const h = herd(project), heap = project.objects.some((o) => o.type === 'compost'), sum = (types) => project.objects.filter((o) => types.includes(o.type)).reduce((s, o) => s + area(o), 0);
  const pellets = Math.min(need.pellets, h.poultry / PELLETS), left = h.manure - pellets * PELLETS, manure = Math.min(need.manure, left), rest = left - manure;
  const fresh = { garden: beds(project).filter((b) => b.type !== 'field').reduce((s, b) => s + area(b), 0) * FRESH.bed, lawn: sum(['lawn']) * FRESH.lawn, leaves: sum(['tree', 'hedge']) * FRESH.leaves, kitchen: eaters(project.settings) * FRESH.kitchen, manure: rest };
  const made = heap ? Object.values(fresh).reduce((s, x) => s + x, 0) * LITRES : 0;
  return { heap, fresh, made, need, own: { compost: Math.min(made, need.compost), pellets, manure }, herd: h };
}
