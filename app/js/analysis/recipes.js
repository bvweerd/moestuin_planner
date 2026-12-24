// What can be cooked on a day: the recipes against what is ripe in the beds, weighed in the diary and kept in the store.
import { CROP } from '../data/crops.js';
import { METHODS } from '../data/preserve.js';
import { RECIPES } from '../data/recipes.js';
import { schedule, inYear } from '../plan/schedule.js';
import { eaters } from '../plan/needs.js';
import { harvestPlan, ripeSpots, pantryState } from './harvest.js';
import { fromIso, yearOf } from '../core/dates.js';

const RAW = new Set(['cellar', 'clamp', 'ground', 'dry_store']);
const SOON = 30; // days before the best-before date from which something should be eaten first
const DRIED = 0.12; // kg dried from one kg fresh
const isDry = (crop) => crop.kcal > 300;

/** May this way of keeping stand in for the ingredient? */
export function usable(ingredient, crop, method) {
  if (ingredient.fermented) return method === 'ferment';
  if (method === 'fresh' || RAW.has(method)) return true;
  if (ingredient.raw) return false;
  return method === 'freeze' || method === 'can' || method === 'grain' || (method === 'dry' && (isDry(crop) || ['herb', 'onion'].includes(crop.kind) || crop.id === 'chilli'));
}

/**
 * crop id → the forms in which it is there on a day: { method, source, until, days, kg, id, spots }, best first.
 * spots: from the garden, the plantings that are ripe that day, with their bed.
 * source: garden (ripe after the plan, or weighed in the last ten days) · store (in the winter store) ·
 * plan (not written down, but there when the surplus was kept as advised)
 */
export function onHand(project, climate, day) {
  const out = new Map(), add = (id, x) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const x of pantryState(project, day)) if (x.left > 0 && fromIso(x.date) <= day && x.days >= 0) add(x.crop.id, { method: x.method, source: 'store', until: x.until, days: x.days, kg: x.left, id: x.id });
  for (const year of [yearOf(day), yearOf(day) - 1]) {
    const plan = project.plantings.map((p) => ({ p, s: schedule(project, climate, p, year) })).filter(({ s }) => inYear(s, year));
    for (const r of harvestPlan({ ...project, year }, plan)) {
      if (!r.expected) continue; // only weighed: see below
      const has = out.get(r.crop.id) ?? [];
      if (r.from <= day && r.to >= day) { if (!has.some((x) => x.source === 'garden')) add(r.crop.id, { method: 'fresh', source: 'garden', until: r.to, days: r.to - day, spots: ripeSpots(r, day) }); }
      else if (r.keep.length && r.to < day && r.stored >= day && !has.length) add(r.crop.id, { method: r.keep[0], source: 'plan', until: r.stored, days: r.stored - day });
    }
  }
  for (const j of project.journal) {
    const d = fromIso(j.date);
    if (j.type === 'harvest' && j.crop && d <= day && d > day - 10 && !out.get(j.crop)?.some((x) => x.source === 'garden')) add(j.crop, { method: 'fresh', source: 'garden', until: d + 10, days: d + 10 - day, spots: j.bed ? [{ id: j.bed, bed: j.bed }] : [] });
  }
  return out;
}

/** The form to use: first what goes off soon, then fresh, then the store, then what the plan promises. */
function pick(ingredient, hand) {
  const rank = (x) => (x.source === 'store' && x.days <= SOON ? 0 : x.source === 'garden' ? 1 : x.source === 'store' ? 2 : 3);
  let best = null;
  ingredient.any.forEach((id, i) => {
    for (const x of hand.get(id) ?? []) {
      if (!usable(ingredient, CROP.get(id), x.method)) continue;
      const r = rank(x) * 100 + i;
      if (!best || r < best.r) best = { ...x, crop: CROP.get(id), r };
    }
  });
  return best;
}

/** The recipes of the user in the form of the built-in ones. A line of `extra` is one ingredient. */
export const ownRecipes = (project) => project.recipes.map((r) => ({ minutes: 30, diet: 'all', ...r, own: true, name: [r.name, r.name, r.name], extra: Array(3).fill((r.extra ?? '').split('\n').map((x) => x.trim()).filter(Boolean).join('; ')), how: Array(3).fill(r.how ?? '') }));

const allowed = { all: () => true, vegetarian: (d) => d !== 'all', vegan: (d) => d === 'vegan' };
/**
 * The recipes that fit, best first: [{ recipe, items, missing, complete, soon, score }]. items: per ingredient what to
 * use (have, or null) and how many grams for the household. The main ingredient must be there, and at least half of the rest.
 */
export function cookable(project, hand, { diet = 'all' } = {}) {
  const n = Math.max(1, eaters(project.settings)), out = [], eats = (id) => !project.settings.avoid.includes(id);
  for (const recipe of [...RECIPES, ...ownRecipes(project)]) {
    if (!allowed[diet](recipe.diet)) continue;
    if (recipe.garden.some((g) => !g.optional && !g.any.some(eats))) continue; // needs something that is not eaten
    const keep = recipe.kind === 'keep', items = recipe.garden.map((g) => ({ ...g, any: g.any.filter(eats) })).filter((g) => g.any.length).map((g) => ({ ...g, grams: g.g * (keep ? 1 : n), have: pick(g, hand) }));
    const main = items[0].have, must = items.filter((x) => !x.optional), missing = must.filter((x) => !x.have);
    if (!main || (keep && main.source !== 'garden') || missing.length > must.length / 2) continue;
    const used = items.filter((x) => x.have), soon = used.filter((x) => x.have.source === 'store' && x.have.days <= SOON).map((x) => x.have.crop);
    const score = -missing.length * 5 + soon.length * 4 + (main.source === 'garden' ? 3 : main.source === 'store' ? 2 : 0) + used.length / items.length
      + (main.source === 'garden' && main.days <= 14 ? 1 : 0); // the last weeks of a crop
    out.push({ recipe, items, missing, complete: !missing.length, soon, score });
  }
  return out.sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id));
}

/** What cooking takes out of the store: [{ id, kg }], the oldest jar first. Nothing for what comes from the garden. */
export function takeFromStore(project, items, day) {
  const out = [], stock = pantryState(project, day);
  for (const { have, grams } of items) {
    if (have?.source !== 'store') continue;
    let need = (grams / 1000) * (have.method === 'dry' && !isDry(have.crop) ? DRIED : 1);
    for (const x of stock.filter((s) => s.crop === have.crop && s.method === have.method && s.left > 0 && s.days >= 0)) {
      const kg = Math.min(need, x.left);
      if (kg > 0) out.push({ id: x.id, kg });
      need -= kg;
      if (need <= 1e-6) break;
    }
  }
  return out;
}
export const methodOf = (have) => (have.method === 'fresh' ? null : METHODS[have.method]);
