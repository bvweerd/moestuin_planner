// What the user adds: varieties, own crops, jobs and recipes, animals, compost, and learning from the diary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalise, forLink } from '../app/js/core/model.js';
import { CROP, CROPS, useOwnCrops } from '../app/js/data/crops.js';
import { analyse, sunCache } from '../app/js/analysis/index.js';
import { onHand, cookable } from '../app/js/analysis/recipes.js';
import { grouped, jobDays } from '../app/js/analysis/tasks.js';
import { suggest } from '../app/js/plan/suggest.js';
import { fromTemplate } from '../app/js/plan/start.js';
import { selfSufficiency } from '../app/js/plan/needs.js';
import { feedPlan, feedNeed } from '../app/js/plan/feed.js';
import { suitability, sortOf } from '../app/js/plan/timing.js';
import { sceneOf } from '../app/js/output/scene.js';
import { dayOf, toIso } from '../app/js/core/dates.js';
import { at, garden, planting, YEAR } from './helpers.mjs';

const again = (p) => normalise(JSON.parse(JSON.stringify(p))), byId = (a, id) => a.plan.find((x) => x.p.id === id).s;
test.afterEach(() => useOwnCrops([]));

test('a variety ripens earlier or later, by the name that was typed', () => {
  const p = garden({}, [[2, 3, 1.2, 8]]);
  p.varieties.push({ id: 'v1', crop: 'tomato', name: 'Early Bird', shift: -15 }, { id: 'v2', crop: 'tomato', name: 'Slow', shift: 15 }, { id: 'v3', crop: 'apple', name: 'Discovery', shift: -30 });
  p.plantings.push(planting('n', 'tomato'), planting('e', 'tomato', { y: 1, variety: ' early bird' }), planting('l', 'tomato', { y: 2, variety: 'Slow' }), planting('a', 'apple', { y: 3, year: YEAR - 9 }), planting('b', 'apple', { y: 4, year: YEAR - 9, variety: 'Discovery' }));
  const a = analyse(again(p));
  assert.equal(byId(a, 'e').from, byId(a, 'n').from);
  const gain = byId(a, 'n').harvest - byId(a, 'e').harvest;
  assert.ok(gain >= 12 && gain <= 22, String(gain)); assert.ok(byId(a, 'l').harvest > byId(a, 'n').harvest);
  assert.ok(byId(a, 'a').harvest - byId(a, 'b').harvest > 20);
  assert.equal(byId(a, 'e').crop, CROP.get('tomato'), 'still the same crop for rotation, harvest and store');
});
test('an early variety makes a crop possible in the north; the wish list passes it on', () => {
  const north = at('se-umea'), corn = CROP.get('sweetcorn'), order = ['good', 'tight', 'cover', 'greenhouse', 'heated', 'no'], p = garden();
  p.varieties.push({ id: 'v', crop: 'sweetcorn', name: 'Quick', shift: -30 });
  assert.ok(order.indexOf(suitability(sortOf(p, corn, 'Quick'), north).level) < order.indexOf(suitability(corn, north).level));
  const q = garden(); q.varieties.push({ id: 'v', crop: 'carrot', name: 'Nantes', shift: -10 }); q.wishes.push({ crop: 'carrot', area: 2, variety: 'Nantes' });
  suggest(q, at('nl-de-bilt'));
  assert.ok(q.plantings.length && q.plantings.every((x) => x.variety === 'Nantes'));
});
test('an own crop follows its model, and goes when another garden opens', () => {
  const p = garden(); p.crops.push({ id: 'x1', name: 'Grandma’s bean', like: 'bean', days: 80, inRow: 12, yield: 2 }); p.plantings.push(planting('q', 'x1'), planting('z', 'bean', { y: 1 })); p.wishes.push({ crop: 'x1', area: 2 });
  const q = again(p); assert.equal(q.plantings.length, 2);
  const a = analyse(q), c = CROP.get('x1');
  assert.deepEqual([c.fam, c.days, c.space[0], c.space[1], c.yield, c.name[1]], ['legume', 80, 12, CROP.get('bean').space[1], 2, 'Grandma’s bean']);
  assert.ok(byId(a, 'q').harvest > byId(a, 'z').harvest);
  assert.ok(sceneOf(q, a.climate, a.plan, dayOf(YEAR, 200)).plants.some((x) => x.id === 'q'));
  const n = CROPS.length; analyse(garden()); assert.equal(CROPS.length, n - 1); assert.equal(CROP.has('x1'), false);
});
test('files from outside: own things only in the right form', () => {
  const q = normalise({ garden: { w: 5, h: 5 }, objects: [], crops: [{ id: 'tomato', name: 'fake', like: 'bean' }, { id: 'x2', name: 'no model', like: 'x2' }, { id: '"><b>', name: 'x', like: 'bean' }, { id: 'x3', name: ' ok ', like: 'bean', days: 1e9 }],
    wishes: [{ crop: 'x2', area: 1 }, { crop: 'x3', area: 1 }], varieties: [{ id: 'v', crop: 'x3', name: 'A', shift: -999 }], jobs: [{ id: 'j', title: 'x', date: 'soon' }, { id: 'k', title: 'x', date: '2027-01-01', every: 'second' }],
    recipes: [{ id: 'r', name: 'R', kind: 'main', garden: [{ any: ['nothing'], g: 1 }] }, { id: 's', name: 'S', kind: 'keep', garden: [{ any: ['bean'], g: 1 }] }, { id: 't', name: 'T', kind: 'main', garden: [{ any: ['x3', 4], g: '100' }, null] }],
    animals: [{ id: 'a', kind: 'constructor', count: 1 }, { id: 'b', kind: 'hen', count: 3 }], journal: [{ id: 'l', date: '2027-01-01', type: 'eggs', n: 4, photos: ['f1', '<img>', 3] }] });
  assert.deepEqual(q.crops, [{ id: 'x3', name: 'ok', like: 'bean', days: 400 }]); assert.deepEqual(q.wishes.map((w) => w.crop), ['x3']); assert.equal(q.varieties[0].shift, -120);
  assert.deepEqual(q.jobs, [{ id: 'k', title: 'x', date: '2027-01-01' }]); assert.deepEqual(q.recipes.map((r) => [r.id, r.garden]), [['t', [{ any: ['x3'], g: 100 }]]]);
  assert.deepEqual(q.animals.map((x) => x.kind), ['hen']); assert.deepEqual(q.journal[0].photos, ['f1']); assert.deepEqual(again(q), q);
  assert.deepEqual([forLink(q).jobs, forLink(q).journal, forLink(q).crops.length], [[], [], 1]);
});
test('own jobs: days, and of a weekly job only the last turn is late', () => {
  const iso = (j, y = YEAR) => jobDays(j, y).map(toIso);
  assert.deepEqual(iso({ date: '2027-03-05' }), ['2027-03-05']); assert.deepEqual(iso({ date: '2027-03-05' }, 2028), []);
  assert.deepEqual(iso({ date: '2026-10-31', every: 'month' }).slice(0, 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(iso({ date: '2024-02-29', every: 'year' }), ['2027-02-28']); assert.equal(iso({ date: '2026-12-30', every: 'week' })[0], '2027-01-06');
  const p = garden(); p.jobs.push({ id: 't1', title: 'Turn the heap', date: '2027-01-04', every: 'week', note: 'Fork' }); p.done['t1.2027-01-04'] = '2027-01-05';
  const { tasks } = analyse(again(p)), g = grouped(tasks, dayOf(YEAR, 100)), own = (l) => l.filter((x) => x.own).length;
  assert.equal(own(tasks), 52); assert.equal(own(g.done), 1); assert.ok(own(g.late) + own(g.now) <= 3); assert.equal(tasks.find((x) => x.own).chore.title[1], 'Turn the heap');
});
test('own recipes stand between the others', () => {
  const p = garden({}, [[4, 5, 6, 8]]); p.plantings.push(planting('p1', 'courgette', { h: 2 }));
  p.recipes.push({ id: 'r1', name: 'My fritters', kind: 'main', garden: [{ any: ['courgette'], g: 200 }], extra: 'flour\n\negg', how: 'Fry.' });
  const q = again(p), a = analyse(q), hit = (diet) => cookable(q, onHand(q, a.climate, dayOf(YEAR, 215)), { diet }).find((r) => r.recipe.id === 'r1');
  assert.deepEqual([hit('all').recipe.extra[2], hit('all').items[0].grams], ['flour; egg', 400]);
  assert.equal(hit('vegan'), undefined, 'without a diet it counts as with meat');
});
test('the diary teaches the yield: cautiously, only from earlier years, and it can be turned off', () => {
  const p = garden({}, [[4, 5, 6, 8]]);
  p.plantings.push(planting('o', 'carrot', { year: YEAR - 1 }), planting('n', 'carrot', { y: 3 }), planting('b', 'beetroot', { y: 4 }));
  const usual = analyse(again(p)).harvest.find((r) => r.crop.id === 'carrot').expected;
  p.journal.push({ id: 'j1', date: `${YEAR - 1}-09-01`, type: 'harvest', crop: 'carrot', kg: usual / 2 }, { id: 'j2', date: `${YEAR}-09-01`, type: 'harvest', crop: 'beetroot', kg: 0.1 });
  const a = analyse(again(p)), now = a.harvest.find((r) => r.crop.id === 'carrot').expected;
  assert.ok(Math.abs(now / usual - 0.75) < 0.01, String(now / usual)); assert.deepEqual([...a.lessons.keys()], ['carrot']);
  const m2 = (learned) => selfSufficiency(p.settings, a.climate, { learned }).wishes.find((w) => w.crop === 'carrot').area;
  assert.ok(m2(a.learned) > m2(new Map()) * 1.3, 'less per m² takes more land');
  p.settings.learn = false; assert.equal(analyse(again(p)).harvest.find((r) => r.crop.id === 'carrot').expected, usual);
});
test('animals: food on top, own grain comes off, manure and compost count for the shopping list', () => {
  const p = garden({}, [[4, 5, 1.2, 8], [9, 5, 5, 20, 'field']]); p.plantings.push(planting('w', 'barley', { bed: 'b2', w: 5, h: 20 }), planting('c', 'cabbage', { h: 3 }));
  const before = analyse(again(p)), want = (a, s) => a.shopping.materials.find((m) => m.text.startsWith(s))?.amount ?? 0;
  p.animals.push({ id: 'a1', kind: 'hen', count: 4 }); const a = analyse(again(p));
  assert.ok(Math.abs(a.supply.got.protein - before.supply.got.protein - 4 * 10.5 * 0.125) < 1e-6); assert.equal(a.supply.got.groups.grain, before.supply.got.groups.grain);
  assert.equal(want(a, 'Ripe compost'), want(before, 'Ripe compost'), 'no heap, no compost'); assert.ok(want(a, 'Stable manure') < want(before, 'Stable manure'));
  p.settings.feedOwn = true; const fed = analyse(again(p));
  assert.ok(fed.supply.got.kcal < a.supply.got.kcal && fed.supply.got.groups.grain >= 0 && fed.supply.got.fed <= 4 * 45 + 1e-9);
  p.objects.push({ id: 'h', type: 'compost', x: 1, y: 1, w: 1, h: 1 });
  assert.ok(want(analyse(again(p)), 'Ripe compost') < want(before, 'Ripe compost'));
});

test('feed for the animals: a mixture for poultry with crops that ripen here, on land that is counted', () => {
  const p = garden({ settings: { reserve: 0 } }); p.animals.push({ id: 'a1', kind: 'hen', count: 6 }); const { climate } = analyse(again(p)), f = feedPlan(p, climate), kg = f.crops.reduce((s, x) => s + x.kg, 0);
  assert.ok(Math.abs(kg - 6 * 45) < 1e-6); assert.deepEqual(f.without, []); assert.ok(f.area > 700 && f.area < 1100, `${f.area} m²`);
  assert.ok(f.mix.find((x) => x.crop === 'dry-pea').part <= 0.3 && !f.crops.some((x) => /bean|rye/.test(x.crop)) && f.protein > 13 && f.protein < 16);
  // what is left out is replaced or bought; other animals get grain only
  p.settings.avoid = ['dry-pea', 'sunflower']; const g = feedPlan(p, climate); assert.deepEqual(g.without, ['peas']); assert.ok(!g.crops.some((x) => p.settings.avoid.includes(x.crop)) && g.protein === null);
  assert.equal(feedNeed([{ kind: 'goat', count: 1 }]).peas, 0); assert.deepEqual(feedPlan({ ...p, animals: [] }, climate).crops, []);
  // Kiruna gives an answer too: only what ripens there
  const north = feedPlan({ ...p, settings: { ...p.settings, avoid: [] } }, at('se-kiruna')); assert.ok(!north.crops.some((x) => ['sunflower', 'winter-wheat'].includes(x.crop)));
});
test('own peas and sunflower seed that go to the hens are no longer on the table', () => {
  const p = garden({}, [[9, 5, 5, 20, 'field']]); p.plantings.push(planting('w', 'dry-pea', { bed: 'b1', w: 5, h: 20 })); p.animals.push({ id: 'a1', kind: 'hen', count: 4 });
  const a = analyse(again(p)).supply.got; p.settings.feedOwn = true; const b = analyse(again(p)).supply.got;
  assert.ok(a.groups.pulses - b.groups.pulses > 0 && Math.abs(a.groups.pulses - b.groups.pulses - b.fed) < 1e-6 && b.fed <= 45 + 1e-6 && b.kcal < a.kcal);
});
test('a reserve for a bad year takes more land, for the hens too, and the feed then still suffices', () => {
  const p = garden({}, [[20, 20, 38, 38, 'field']]); p.animals.push({ id: 'a1', kind: 'hen', count: 6 }); p.settings.feedOwn = true;
  const { climate } = analyse(again(p)); p.settings.reserve = 0; const plain = feedPlan(p, climate); p.settings.reserve = 30; const safe = feedPlan(p, climate);
  assert.ok(Math.abs(safe.area * 0.7 / plain.area - 1) < 0.02); assert.deepEqual(safe.crops.map((x) => x.kg), plain.crops.map((x) => x.kg));
  let y = 0; for (const x of safe.crops) { p.plantings.push(planting(x.crop, x.crop, { bed: 'b1', w: 38, h: x.area / 38, y })); y += x.area / 38; }
  const a = analyse(again(p)); assert.ok(Math.abs(a.bad.got.fed - 6 * 45) < 2, `${a.bad.got.fed}`); assert.ok(a.bad.got.kcal < a.supply.got.kcal);
  assert.equal(again({ ...p, settings: { ...p.settings, reserve: 99 } }).settings.reserve, 60);
});
test('feed on a plot that is too small does not push the vegetables and potatoes out', () => {
  const { project: p } = fromTemplate('homestead', { year: YEAR, location: { station: 'nl-de-bilt' } }, sunCache), { climate } = analyse(p);
  p.animals.push({ id: 'a1', kind: 'hen', count: 6 });
  for (const { crop, area } of feedPlan(p, climate).crops) { const w = p.wishes.find((x) => x.crop === crop); if (w) w.area += area; else p.wishes.push({ crop, area }); }
  const { missing } = suggest(p, climate);
  assert.ok(missing.length && !missing.some((m) => ['potato', 'cabbage', 'leek', 'kale', 'pumpkin'].includes(m.crop)), JSON.stringify(missing));
});
test('straw and green manure are compost a year later, and clover saves the manure of the next crop', () => {
  const p = garden({}, [[9, 10, 10, 20, 'field'], [2, 4, 1.2, 100]]), want = (a, s) => a.shopping.materials.find((m) => m.text.startsWith(s))?.amount ?? 0;
  p.objects.push({ id: 'h', type: 'compost', x: 1, y: 1, w: 1, h: 1 });
  const bare = analyse(again(p));
  p.plantings.push(planting('g', 'winter-wheat', { w: 10, h: 10 }), planting('f', 'phacelia', { w: 10, h: 10, y: 10 }));
  const a = analyse(again(p)); assert.ok(Math.abs(a.balance.fresh.straw - 20.25) < 1e-9); assert.equal(a.balance.fresh.green, 100);
  assert.ok(a.balance.own.compost > a.balance.now.compost); assert.equal(want(a, 'Ripe compost'), want(bare, 'Ripe compost'), 'nothing of it is ripe this year');
  p.plantings.push(planting('g0', 'winter-wheat', { w: 10, h: 10, year: YEAR - 2 }), planting('g1', 'winter-wheat', { w: 10, h: 10, year: YEAR - 1 }));
  assert.ok(Math.abs(want(bare, 'Ripe compost') - want(analyse(again(p)), 'Ripe compost') - 12) <= 1, 'only the straw cut last summer');
  assert.equal(want(a, 'Stable manure'), 250);
  p.plantings.push(planting('k', 'clover', { w: 4, h: 20, year: YEAR - 1 })); const c = analyse(again(p));
  assert.equal(c.balance.clover, 40); assert.equal(want(c, 'Stable manure'), 170); assert.equal(c.balance.own.manure, 80);
});
