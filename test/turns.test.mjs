import test from 'node:test';
import assert from 'node:assert/strict';
import { garden, planting, at, YEAR } from './helpers.mjs';
import { turns, inTurns } from '../app/js/plan/turns.js';
import { schedule } from '../app/js/plan/schedule.js';
import { analyse } from '../app/js/analysis/index.js';
import { watering } from '../app/js/analysis/water.js';
import { tick, spent } from '../app/js/analysis/shopping.js';
import { sanitize } from '../app/js/core/sanitize.js';
import { CROP, CROPS } from '../app/js/data/crops.js';
import { FAMILIES } from '../app/js/data/families.js';
import { beds } from '../app/js/core/model.js';
import { overlaps } from '../app/js/core/geom.js';
import { fromIso, toIso } from '../app/js/core/dates.js';

const c = at('nl-de-bilt'), reasons = (r) => r.skipped.map((x) => x.why);
/** Nothing sticks out of its bed, and nothing stands on top of something else. */
function sound(p, climate = c) {
  const all = p.plantings.map((q) => ({ q, s: schedule(p, climate, q) }));
  for (const { q } of all) { const b = beds(p).find((o) => o.id === q.bed); assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= b.w + 1e-6 && q.y + q.h <= b.h + 1e-6, JSON.stringify(q)); assert.ok(q.w > 0 && q.h > 0); }
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (a.q.bed === b.q.bed && a.s.from <= b.s.to && b.s.from <= a.s.to) assert.ok(!overlaps(a.q, b.q, 1e-6), `${JSON.stringify(a.q)} on ${JSON.stringify(b.q)}`);
}

test('turns: lettuce every three weeks, the same size and beside each other', () => {
  const p = garden(); p.plantings.push(planting('p1', 'lettuce', { start: `${YEAR}-04-20`, variety: 'Attractie', method: 'indoor', cover: 'fleece' }));
  const before = JSON.stringify(p), r = turns(p, c, p.plantings[0], { every: 21, times: 3 });
  assert.equal(JSON.stringify(p), before); assert.deepEqual(r.skipped, []);
  assert.deepEqual(r.add.map((q) => q.start), [`${YEAR}-05-11`, `${YEAR}-06-01`]);
  for (const q of r.add) assert.deepEqual([q.crop, q.variety, q.method, q.cover, q.pinned, q.bed, q.year, q.w, q.h], ['lettuce', 'Attractie', 'indoor', 'fleece', true, 'b1', YEAR, 1.2, 1]);
  assert.deepEqual(r.add.map((q) => q.y), [1, 2]);
  p.plantings.push(...r.add); sound(p);
  assert.deepEqual(reasons(turns(p, c, p.plantings[0], { every: 21, times: 3 })), ['there', 'there']); // a second press adds nothing
  p.plantings.length = 1; assert.deepEqual(reasons(turns(p, c, p.plantings[0], { every: 21, times: 3, from: fromIso(`${YEAR}-05-20`) })), ['past', 'past']); // the second is sown indoors in April
});
test('turns: only for crops that are sown once a year in rows', () => {
  for (const [id, ok] of [['lettuce', true], ['bean', true], ['garlic', false], ['strawberry', false], ['clover', false], ['winter-wheat', false]]) if (CROP.has(id)) assert.equal(inTurns(CROP.get(id)), ok, id);
  const p = garden(); p.plantings.push(planting('p1', 'garlic')); assert.deepEqual(turns(p, c, p.plantings[0], { every: 21, times: 3 }), { add: [], skipped: [] });
});
test('turns: too late, running to seed, no room and rotation are left out with the reason', () => {
  const p = garden({}, [[2, 3, 1.2, 8]]), run = (q, o) => { p.plantings = [q]; return turns(p, c, q, o); };
  const late = run(planting('p1', 'lettuce', { start: `${YEAR}-07-20` }), { every: 30, times: 5 }); assert.equal(late.skipped.at(-1).why, 'late'); assert.ok(late.add.length >= 1);
  assert.ok(late.add.every((q) => schedule(p, c, q).ripens));
  const bolt = run(planting('p1', 'spinach', { start: `${YEAR}-04-10`, method: 'direct' }), { every: 40, times: 3 }); assert.ok(reasons(bolt).includes('bolt'), JSON.stringify(bolt));
  // full of something else
  const q = planting('p1', 'lettuce', { start: `${YEAR}-04-20` }); p.plantings = [q, planting('p2', 'parsnip', { y: 1, h: 7, start: `${YEAR}-04-01` })];
  assert.deepEqual(reasons(turns(p, c, q, { every: 14, times: 2 })), ['space']);
  // radish twice in one year on the same ground: not with four years of rest, though it is empty by then
  const r = planting('p1', 'radish', { start: `${YEAR}-04-01`, h: 8, method: 'direct' }); p.plantings = [r];
  assert.deepEqual(reasons(turns(p, c, r, { every: 80, times: 2 })), ['rotation']);
  // lettuce may
  const l = planting('p1', 'lettuce', { start: `${YEAR}-04-10`, h: 8 }); p.plantings = [l]; const same = turns(p, c, l, { every: 100, times: 2 }); assert.equal(same.add.length, 1); assert.deepEqual([same.add[0].y, same.add[0].h], [0, 8]);
});
test('turns: the ground of a relative of last year stays free, unless rotation is switched off', () => {
  const p = garden(); p.plantings.push(planting('p1', 'radish', { start: `${YEAR}-04-10`, method: 'direct' }), planting('old', 'kale', { year: YEAR - 1, y: 1, h: 2 }));
  const go = () => turns(p, c, p.plantings[0], { every: 14, times: 3 }), r = go();
  assert.equal(r.add.length, 1); assert.equal(r.add[0].y, 3); assert.deepEqual(reasons(r), ['rotation']);
  p.settings.rest = false; assert.deepEqual(go().add.map((q) => q.y), [1, 2]);
});
test('turns: less room gives a smaller sowing, down to 0.3 m, and the next is full size again where it can', () => {
  const p = garden({}, [[2, 3, 1.2, 4]]), q = planting('p1', 'lettuce', { start: `${YEAR}-04-20` }); p.plantings.push(q, planting('p2', 'parsnip', { y: 1.5, h: 2.5, start: `${YEAR}-04-01` }));
  const r = turns(p, c, q, { every: 14, times: 2 }); assert.deepEqual([r.add[0].y, r.add[0].h], [1, 0.5]);
  p.plantings[1].y = 1.2; p.plantings[1].h = 2.8; assert.deepEqual(reasons(turns(p, c, q, { every: 14, times: 2 })), ['space']);
  // a strip of half the bed: the other half is free ground too
  Object.assign(q, { w: 0.6, h: 4 }); p.plantings = [q]; const half = turns(p, c, q, { every: 14, times: 2 }); assert.deepEqual([half.add[0].x, half.add[0].w, half.add[0].h], [0.6, 0.6, 4]);
});
test('turns: whatever is asked, wherever: inside the bed, nothing on top of something else, no family twice', () => {
  for (const station of ['nl-de-bilt', 'se-umea']) for (const [w, h] of [[1.2, 4], [6.37, 0.93]]) for (const crop of CROPS.filter(inTurns)) for (const every of [7, 21, 45]) {
    const climate = at(station), p = garden({ location: { station } }, [[5, 5, w, h]]), size = w > h ? { w: 1.13, h } : { w, h: 1.13 };
    p.plantings.push({ ...planting('p1', crop.id), ...size }, { ...planting('p2', 'onion'), ...size, ...(w > h ? { x: 2.41 } : { y: 1.77 }) });
    const r = turns(p, climate, p.plantings[0], { every, times: 8 }); assert.equal(r.add.length + r.skipped.length, 7);
    p.plantings.push(...r.add); sound(p, climate);
    for (const q of r.add) { const s = schedule(p, climate, q); assert.ok(s.ripens, crop.id); for (const o of p.plantings) if (o !== q && FAMILIES[crop.fam].rest > 2 && CROP.get(o.crop).fam === crop.fam) assert.ok(!overlaps(o, q), crop.id); }
  }
});

test('water: what the diary says was given in the last 7 days is taken off', () => {
  const p = garden({}, [[2, 3, 1.2, 4], [5, 3, 1.2, 4]]), day = fromIso(`${YEAR}-07-16`); p.plantings.push(planting('p1', 'tomato', { h: 1 }), planting('p2', 'tomato', { h: 3, bed: 'b2' }));
  const { plan } = analyse(p), give = (...list) => { p.journal = list.map(([ago, bed, litres], i) => ({ id: `j${i}`, type: 'water', date: toIso(day - ago), ...(bed ? { bed } : {}), ...(litres ? { litres } : {}) })); return watering(p, c, plan, day, 0); };
  const dry = give(), [a, b] = dry.beds; assert.ok(a.litres > 15 && Math.abs(b.need - 3 * a.need) <= 2); assert.deepEqual([a.given, a.watered, dry.given], [0, null, 0]);
  let w = give([0, 'b1', 10], [6, 'b1', 5], [7, 'b1', 5], [-1, 'b1', 5]); assert.deepEqual([w.beds[0].given, w.beds[0].litres, w.beds[1].litres], [15, a.litres - 15, b.litres]);
  w = give([1, 'b1', 1000]); assert.equal(w.beds[0].litres, 0); assert.equal(w.beds[1].litres, b.litres); assert.equal(w.total, b.litres); // too much here is no use there
  w = give([1, null, 20]); assert.equal(w.beds[0].given, 5); assert.equal(w.beds[1].given, 15);
  w = give([3, 'b1'], [2, 'b1']); assert.deepEqual([w.beds[0].litres, w.beds[0].watered, w.beds[1].watered], [a.litres, day - 2, null]); // an unknown amount
  w = give([0, 'b1', a.litres], [0, 'b2', b.litres]); assert.equal(w.total, 0); assert.equal(w.beds.length, 2);
  const [q] = p.plantings; q.crop = 'courgette'; const mixed = analyse(p).plan; p.journal = [{ id: 'j', type: 'water', crop: 'tomato', date: toIso(day), litres: 20 }]; w = watering(p, c, mixed, day, 0); assert.deepEqual(w.beds.map((b) => b.given), [0, 20], 'only where that crop stands'); q.crop = 'tomato';
  delete p.journal; assert.equal(watering(p, c, plan, day, 0).total, dry.total);
});
test('what was paid stays when the plan grows, over the years too', () => {
  const p = garden({}, [[5, 5, 5, 5]]); p.plantings.push(planting('p1', 'carrot', { w: 5 })); const shop = () => analyse(p).shopping, seed = () => shop().seeds[0], net = () => shop().materials.find((m) => m.text.startsWith('Insect net'));
  assert.equal(seed().mine, null); tick(p, seed(), true); assert.equal(seed().mine.paid, undefined); assert.deepEqual(spent(p, shop()), { total: 0, known: 0, bought: 1, gone: 0 });
  p.bought[0].paid = 2.95; p.plantings[0].h = 2; assert.ok(seed().more > 0); tick(p, seed(), true); assert.equal(p.bought.length, 1); assert.ok(seed().bought); assert.equal(seed().mine.paid, 2.95);
  tick(p, net(), true); p.bought[1].paid = 30; assert.equal(spent(p, shop()).total, 32.95);
  assert.deepEqual(sanitize(p).bought, p.bought); assert.equal('paid' in sanitize({ ...p, bought: [{ ...p.bought[0], paid: '<b>' }] }).bought[0], false);
  p.done['p1.sow'] = `${YEAR}-04-01`; assert.deepEqual(spent(p, shop()), { total: 32.95, known: 2, bought: 2, gone: 2.95 }); p.done = {};
  // next year the net is bigger: what it cost this year stays with this year, also without the tick
  p.year = YEAR + 1; p.plantings.push(planting('p2', 'carrot', { w: 5, h: 4, year: YEAR + 1 })); assert.ok(net().more > 0); assert.equal(net().mine, null);
  tick(p, net(), true); assert.ok(net().bought); assert.equal(spent(p, shop()).total, 0); tick(p, net(), false); assert.equal(net().bought, false); assert.equal(net().since, null); assert.deepEqual(sanitize(p).bought, p.bought);
  p.year = YEAR; assert.equal(spent(p, shop()).total, 32.95); assert.ok(net().bought, 'it was there that year');
});
test('litres in the diary come back from a file', () => {
  const p = garden(); p.journal.push({ id: 'j1', date: `${YEAR}-06-01`, type: 'water', bed: 'b1', litres: 12.5 }); assert.deepEqual(sanitize(p).journal, p.journal);
});
test('turns: not before the frost is over, and not where a later year has the same family', () => {
  const p = garden(); p.plantings.push(planting('p1', 'courgette', { start: `${YEAR}-02-01` })); assert.deepEqual(reasons(turns(p, c, p.plantings[0], { every: 21, times: 3 })), ['early', 'early']);
  p.plantings = [planting('p1', 'carrot', { start: `${YEAR}-04-20`, method: 'direct' }), planting('n', 'carrot', { year: YEAR + 1, y: 1, h: 3 })];
  assert.deepEqual(reasons(turns(p, c, p.plantings[0], { every: 21, times: 2 })), ['rotation']);
});
