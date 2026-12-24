import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, RECIPE_KINDS, RECIPE } from '../app/js/data/recipes.js';
import { CROPS, CROP } from '../app/js/data/crops.js';
import { METHODS } from '../app/js/data/preserve.js';
import { onHand, cookable, takeFromStore, usable } from '../app/js/analysis/recipes.js';
import { fromTemplate } from '../app/js/plan/start.js';
import { sunCache } from '../app/js/analysis/index.js';
import { normalise } from '../app/js/core/model.js';
import { dayOf } from '../app/js/core/dates.js';
import { at, garden, planting, YEAR } from './helpers.mjs';

const NL = at('nl-de-bilt');
const ids = (list) => list.map((r) => r.recipe.id);

test('recipes: every field in three languages, known crops and methods, and every edible crop has a recipe', () => {
  assert.equal(RECIPE.size, RECIPES.length);
  const used = new Set();
  for (const r of RECIPES) {
    assert.ok(RECIPE_KINDS.includes(r.kind) && ['vegan', 'vegetarian', 'all'].includes(r.diet) && r.minutes > 0, r.id);
    for (const f of ['name', 'extra', 'how']) assert.ok(r[f].length === 3 && r[f].every((x) => x.trim()), `${r.id} ${f}`);
    // the same amounts and temperatures in each language
    for (const f of ['extra', 'how']) { const n = r[f].map((x) => (x.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(\.\d+)?/g) ?? []).sort().join()); assert.ok(n[0] === n[1] && n[0] === n[2], `${r.id} ${f}: ${n.join(' | ')}`); }
    assert.ok(!r.garden[0].optional, `${r.id}: the main ingredient cannot be left out`);
    for (const g of r.garden) for (const id of g.any) { assert.ok(CROP.has(id), `${r.id}: ${id}`); used.add(id); }
    if (r.kind === 'keep') assert.ok(r.method in METHODS, r.id);
  }
  assert.deepEqual(CROPS.filter((c) => c.yield > 0 && !['oil', 'green'].includes(c.kind) && !used.has(c.id)).map((c) => c.id), []);
});
test('recipes say what makes beans, squash and oil safe', () => {
  for (const r of RECIPES) {
    const crops = r.garden.flatMap((g) => g.any), how = r.how[0];
    if (crops.includes('dry-bean')) assert.match(how, /10 minutes/, r.id);
    if (r.garden[0].any.includes('winter-rye')) assert.match(how, /ergot/, r.id);
    if (r.kind === 'keep' && /oil/.test(r.extra[0])) assert.equal(r.method, 'freeze', r.id);
  }
});
test('what is on hand follows the season, the diary and the store', () => {
  const p = garden({}, [[4, 5, 6, 8]]); p.plantings.push(planting('p1', 'courgette', { h: 2 }), planting('p2', 'potato', { y: 2, w: 6, h: 4 }));
  assert.equal(onHand(p, NL, dayOf(YEAR, 100)).has('courgette'), false);
  assert.equal(onHand(p, NL, dayOf(YEAR, 215)).get('courgette')[0].source, 'garden');
  assert.deepEqual(onHand(p, NL, dayOf(YEAR, 215)).get('courgette')[0].spots.map((x) => [x.id, x.bed]), [['p1', p.plantings[0].bed]], 'with the bed it stands in');
  assert.deepEqual([onHand(p, NL, dayOf(YEAR, 350)).get('potato')[0]].map((x) => [x.source, x.method]), [['plan', 'cellar']]);
  assert.ok(onHand(p, NL, dayOf(YEAR + 1, 20)).has('potato'), 'last year’s potatoes in January');
  p.journal.push({ id: 'j', date: `${YEAR}-04-08`, type: 'harvest', crop: 'spinach', kg: 1, bed: p.objects[0].id });
  assert.equal(onHand(p, NL, dayOf(YEAR, 100)).get('spinach')[0].source, 'garden');
  assert.equal(onHand(p, NL, dayOf(YEAR, 100)).get('spinach')[0].spots[0].bed, p.objects[0].id);
  assert.equal(onHand(p, NL, dayOf(YEAR, 120)).has('spinach'), false);
});
test('frozen does not go into a salad, fresh cabbage is no sauerkraut', () => {
  const salad = RECIPE.get('tomato-cucumber-salad').garden[0], mash = RECIPE.get('sauerkraut-mash').garden[0];
  assert.equal(usable(salad, CROP.get('tomato'), 'freeze'), false);
  assert.equal(usable(salad, CROP.get('tomato'), 'fresh'), true);
  assert.equal(usable(mash, CROP.get('cabbage'), 'fresh'), false);
  assert.equal(usable(mash, CROP.get('cabbage'), 'ferment'), true);
});
test('what goes off first comes first; past its date it is not used; cooking takes it out of the store', () => {
  const p = garden(), day = dayOf(YEAR, 40), item = (id, crop, method, until, kg = 2) => ({ id, crop, method, date: `${YEAR - 1}-10-01`, kg, until });
  p.pantry.push(item('a', 'pumpkin', 'dry_store', `${YEAR}-02-20`), item('b', 'tomato', 'can', `${YEAR}-10-01`), item('c', 'onion', 'dry_store', `${YEAR}-05-01`), item('d', 'leek', 'freeze', `${YEAR}-01-01`));
  const hand = onHand(p, NL, day), list = cookable(p, hand);
  assert.equal(hand.has('leek'), false);
  assert.ok(list[0].soon.some((c) => c.id === 'pumpkin'), ids(list).join());
  const soup = list.find((r) => r.recipe.id === 'pumpkin-soup');
  assert.equal(soup.items[0].grams, 600); // two adults
  assert.deepEqual(takeFromStore(p, soup.items, day).map((x) => [x.id, +x.kg.toFixed(2)]), [['a', 0.6], ['c', 0.1]]);
  p.pantry[0].kg = 0.2;
  assert.equal(takeFromStore(p, soup.items, day)[0].kg, 0.2);
});
test('diet, and recipes from the first July until spring on a homestead', () => {
  const { project: p } = fromTemplate('homestead', { year: YEAR, location: { station: 'nl-de-bilt' } }, sunCache, dayOf(YEAR, 1));
  for (let m = 6; m < 15; m++) assert.ok(cookable(p, onHand(p, NL, dayOf(YEAR, 15) + Math.round(m * 30.4))).length >= 5, `month ${m + 1}`);
  const hand = onHand(p, NL, dayOf(YEAR, 250));
  assert.ok(cookable(p, hand, { diet: 'vegan' }).every((r) => r.recipe.diet === 'vegan'));
  assert.ok(cookable(p, hand).length > cookable(p, hand, { diet: 'vegan' }).length);
  assert.equal(normalise({ ...p, settings: { ...p.settings, diet: 'vegan' } }).settings.diet, 'vegan');
  assert.equal(normalise({ ...p, settings: { ...p.settings, diet: '<b>' } }).settings.diet, 'all');
});
test('no recipe that needs something the household does not eat', () => {
  const { project: p } = fromTemplate('homestead', { year: YEAR }, sunCache), hand = onHand(p, NL, dayOf(YEAR, 250));
  assert.ok(cookable(p, hand).some((r) => r.items.some((x) => x.have?.crop.id === 'onion')));
  p.settings.avoid = ['onion', 'tomato', 'potato'];
  const list = cookable(p, hand);
  assert.ok(list.length > 3 && !list.some((r) => r.items.some((x) => p.settings.avoid.includes(x.have?.crop.id))));
  assert.ok(!list.some((r) => r.recipe.garden.some((g) => !g.optional && g.any.every((id) => p.settings.avoid.includes(id)))));
});
