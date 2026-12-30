// The planning against what gardeners do: the ranges come from Dutch and Swedish sowing calendars, not from the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CROP, CROPS } from '../app/js/data/crops.js';
import { PRESSURE } from '../app/js/data/preserve.js';
import { dayLength, monthly, nearest, lastFrost, firstFrost } from '../app/js/plan/climate.js';
import { windowOf, suitability } from '../app/js/plan/timing.js';
import { schedule, seedNeed } from '../app/js/plan/schedule.js';
import { suggest, nextYear, replaceable } from '../app/js/plan/suggest.js';
import { supply } from '../app/js/analysis/harvest.js';
import { conflict } from '../app/js/plan/rotation.js';
import { selfSufficiency } from '../app/js/plan/needs.js';
import { fromTemplate } from '../app/js/plan/start.js';
import { toIso, dayOf } from '../app/js/core/dates.js';
import { beds, envOf, COVERED } from '../app/js/core/model.js';
import { overlaps } from '../app/js/core/geom.js';
import { analyse, sunCache } from '../app/js/analysis/index.js';
import { at, md, garden, planting, YEAR } from './helpers.mjs';

const NL = 'nl-de-bilt', STO = 'se-stockholm', UME = 'se-umea', KIR = 'se-kiruna';
const between = (day, a, b, what) => { const s = md(day); assert.ok(s >= a && s <= b, `${what}: ${s}, expected ${a} to ${b}`); };

test('day length', () => { // almanac: Utrecht 16 h 45 and 7 h 40, Stockholm 18 h 37, Kiruna midnight sun and polar night
  assert.ok(Math.abs(dayLength(52.1, 172) - 16.75) < 0.1);
  assert.ok(Math.abs(dayLength(52.1, 355) - 7.7) < 0.1);
  assert.ok(Math.abs(dayLength(59.3, 172) - 18.6) < 0.15);
  assert.equal(dayLength(67.8, 172), 24);
  assert.equal(dayLength(67.8, 355), 0);
});
test('monthly values run on smoothly over New Year', () => {
  const v = [2, 3, 6, 10, 14, 16, 18, 18, 15, 11, 7, 4];
  assert.ok(Math.abs(monthly(v, 365) - monthly(v, 366)) < 0.1);
  assert.equal(monthly(v, 400), monthly(v, 35));
});
test('frost: careful is later, a cover is earlier, the north is shorter', () => {
  const c = at(NL), loose = at(NL, { careful: false });
  assert.ok(lastFrost(c, 0) > lastFrost(loose, 0));
  assert.ok(lastFrost(c, 0, 'greenhouse') < lastFrost(c, 0, 'fleece') && lastFrost(c, 0, 'fleece') < lastFrost(c, 0));
  assert.ok(firstFrost(c, 0, 'greenhouse') > firstFrost(c, 0));
  const season = (s) => firstFrost(at(s), 0) - lastFrost(at(s), 0);
  assert.ok(season(NL) > season(STO) && season(STO) > season(UME) && season(UME) > season(KIR));
});
test('the frost dates of the user replace those of the station', () => {
  const c = at(NL, { lastFrost: 100, firstFrost: 330 });
  assert.equal(c.last[0][1], 100);
  assert.equal(firstFrost(c, 0), 330);
});
test('nearest place', () => { assert.equal(nearest(59.33, 18.06).id, STO); assert.equal(nearest(52.09, 5.12).id, NL); });

test('going outside, against sowing calendars', () => {
  const best = (place, crop, env, m) => windowOf(CROP.get(crop), at(place), env, m).best;
  for (const [place, crop, a, b] of [
    [NL, 'tomato', '05-05', '05-31'], [NL, 'courgette', '05-05', '05-31'], [NL, 'potato', '04-01', '05-10'], [NL, 'carrot', '03-15', '04-30'], [NL, 'pea', '03-01', '04-20'], [NL, 'broad-bean', '02-15', '04-10'],
    [NL, 'garlic', '10-01', '11-30'], [NL, 'winter-wheat', '10-01', '11-15'], [NL, 'bean', '05-01', '06-05'],
    [STO, 'potato', '05-01', '05-31'], [STO, 'carrot', '04-10', '05-20'], [STO, 'bean', '05-15', '06-15'], [STO, 'winter-wheat', '09-01', '10-05'], [STO, 'garlic', '09-10', '10-31'],
    [UME, 'potato', '05-15', '06-20'], [UME, 'carrot', '05-01', '06-10'], [UME, 'barley', '05-05', '06-10']]) between(best(place, crop), a, b, `${crop} at ${place}`);
});
test('first harvest, against sowing calendars', () => {
  const h = (place, crop, env) => windowOf(CROP.get(crop), at(place), env).harvest;
  for (const [place, crop, a, b, env] of [
    [NL, 'tomato', '07-10', '08-31'], [NL, 'potato-early', '06-10', '07-20'], [NL, 'strawberry', '05-20', '06-25'], [NL, 'pea', '06-01', '07-15'], [NL, 'tomato', '06-10', '07-20', 'greenhouse'],
    [STO, 'potato-early', '06-20', '08-05'], [STO, 'strawberry', '06-10', '07-10'], [UME, 'carrot', '07-20', '09-15'], [UME, 'barley', '08-05', '09-20']]) between(h(place, crop, env), a, b, `${crop} at ${place}`);
  for (const [place, a, b] of [[NL, '07-15', '08-20'], [STO, '08-01', '09-05']]) between(h(place, 'winter-wheat') - 365, a, b, `winter wheat at ${place}`);
});
test('crops that suit the place', () => {
  const level = (crop, place) => suitability(CROP.get(crop), at(place)).level;
  assert.equal(level('tomato', NL), 'good');
  for (const c of ['potato', 'carrot', 'kale', 'rhubarb', 'pea']) for (const p of [NL, STO, UME]) assert.ok(['good', 'tight', 'cover'].includes(level(c, p)), `${c} at ${p}`);
  assert.ok(['greenhouse', 'heated'].includes(level('tomato', UME)));
  assert.ok(['greenhouse', 'heated', 'no'].includes(level('pepper', UME)));
  for (const c of ['winter-rape', 'sunflower', 'pumpkin', 'peach', 'grape', 'winter-wheat'].filter((x) => CROP.has(x))) assert.notEqual(level(c, KIR), 'good', `${c} in Kiruna`);
  assert.notEqual(level('rhubarb', KIR), 'no');
  // colder never makes it better
  const order = ['good', 'tight', 'cover', 'greenhouse', 'heated', 'no'];
  for (const c of CROP.values()) if (!c.autumn && c.frost === 'tender') assert.ok(order.indexOf(level(c.id, KIR)) >= order.indexOf(level(c.id, NL)), c.id);
});

test('ticking off moves what comes after', () => {
  const p = garden(), q = planting('p1', 'tomato'), c = at(NL);
  p.plantings.push(q);
  const s = schedule(p, c, q);
  assert.equal(s.from - s.sow, CROP.get('tomato').indoor * 7);
  p.done['p1.sow'] = toIso(s.sow + 14);
  const late = schedule(p, c, q);
  assert.equal(late.from, s.from + 14);
  assert.ok(late.harvest > s.harvest);
  p.done['p1.plant'] = toIso(s.from + 20);
  assert.equal(schedule(p, c, q).from, s.from + 20);
  delete p.done['p1.plant']; delete p.done['p1.sow'];
  q.start = `${YEAR}-06-01`;
  assert.equal(toIso(schedule(p, c, q).from), `${YEAR}-06-01`);
  q.start = `${YEAR}-09-01`;
  assert.equal(schedule(p, c, q).ripens, false);
});
test('a perennial bears after some years and stays', () => {
  const p = garden(), q = planting('p1', 'apple', { w: 4, h: 4 }), c = at(NL), first = CROP.get('apple').perennial.first;
  assert.equal(schedule(p, c, q, YEAR).harvest, null);
  assert.ok(schedule(p, c, q, YEAR + first).harvest);
  assert.ok(schedule(p, c, q, YEAR + 9).to > dayOf(YEAR + 50, 1));
});
test('seed: grams per area for broadcast crops, plants for sets, spare seeds for the rest', () => {
  assert.deepEqual(seedNeed({ w: 10, h: 10 }, CROP.get('winter-wheat'), 'direct'), { grams: Math.ceil(CROP.get('winter-wheat').rate * 100) });
  assert.ok(seedNeed({ w: 1, h: 1 }, CROP.get('potato'), 'direct').plants > 0);
  assert.ok(seedNeed({ w: 1.2, h: 1 }, CROP.get('carrot'), 'direct').seeds > 50);
});

test('suggest: nothing overlaps, everything stays in its bed, only greenhouse crops go inside', () => {
  for (const place of [NL, UME]) {
    const { project: p } = fromTemplate('greenhouse', { year: YEAR, location: { station: place } }, sunCache), a = analyse(p);
    assert.ok(a.plan.length > 15);
    assert.deepEqual(a.checks.filter((c) => c.level === 'error'), []);
    for (const x of a.plan) for (const y of a.plan) if (x !== y && x.p.bed === y.p.bed && x.s.from <= y.s.to && y.s.from <= x.s.to) assert.ok(!overlaps(x.p, y.p), `${x.p.crop} over ${y.p.crop}`);
    for (const { p: q, s } of a.plan) if (COVERED.has(envOf(p, beds(p).find((b) => b.id === q.bed)))) assert.ok(s.crop.gh > 0, q.crop);
  }
});
test('suggest leaves alone what the user changed and what is sown already', () => {
  const p = garden({ wishes: [{ crop: 'carrot', area: 1 }, { crop: 'beetroot', area: 1 }] }, [[2, 3, 1.2, 4], [4, 3, 1.2, 4]]), c = at(NL);
  p.plantings.push(planting('mine', 'lettuce', { pinned: true, y: 1.3 }), planting('sown', 'radish', { y: 2.4, h: 0.4 }), planting('free', 'spinach', { y: 3 }));
  p.done['sown.plant'] = `${YEAR}-04-01`;
  assert.deepEqual(p.plantings.map((q) => replaceable(p, q)), [false, false, true]);
  suggest(p, c);
  assert.deepEqual(p.plantings.find((q) => q.id === 'mine'), planting('mine', 'lettuce', { pinned: true, y: 1.3 }));
  assert.ok(p.plantings.some((q) => q.id === 'sown') && !p.plantings.some((q) => q.id === 'free'));
  assert.ok(p.plantings.some((q) => q.crop === 'carrot') && p.plantings.some((q) => q.crop === 'beetroot'));
});
test('what does not fit is said, with the reason', () => {
  const p = garden({ wishes: [{ crop: 'carrot', area: 100 }], location: { station: KIR } }, [[2, 3, 1.2, 1]]);
  p.wishes.push({ crop: 'sunflower', area: 5 });
  const { missing } = suggest(p, at(KIR));
  assert.equal(missing.find((m) => m.crop === 'carrot').why, 'space');
  assert.ok(['climate', 'space'].includes(missing.find((m) => m.crop === 'sunflower').why));
});
test('rotation: four years later on, no family returns too soon', () => {
  const { project: p } = fromTemplate('homestead', { year: YEAR, location: { station: STO } }, sunCache);
  for (let i = 0; i < 4; i++) {
    nextYear(p); suggest(p, at(STO));
    for (const q of p.plantings.filter((x) => x.year === p.year)) { const bed = beds(p).find((b) => b.id === q.bed); if (!COVERED.has(envOf(p, bed))) assert.equal(conflict(p, q), null, `${q.crop} in ${p.year}`); }
  }
});
test('rotation: a later planting on another part of the bed is no conflict', () => {
  const p = garden(); p.plantings.push(planting('a', 'potato', { year: YEAR - 1 }));
  assert.equal(conflict(p, planting('b', 'tomato')).id, 'a');
  assert.equal(conflict(p, planting('b', 'tomato', { y: 2 })), null);
  assert.equal(conflict(p, planting('b', 'carrot')), null);
});

test('self-sufficiency: more eaters and a colder place take more land', () => {
  const area = (place, over = {}) => selfSufficiency({ adults: 2, children: 0, share: 100, ...over }, at(place), { covered: true }).area;
  assert.ok(Math.abs(area(NL, { adults: 4 }) / area(NL) - 2) < 0.02);
  // practice: 500–1200 m² per person for plant food including grain and oil
  assert.ok(area(NL) / 2 > 500 && area(NL) / 2 < 1200, `${area(NL) / 2} m² per person`);
  const none = selfSufficiency({ adults: 2, children: 0, share: 100 }, at(KIR), { covered: false });
  assert.ok(!none.wishes.some((w) => w.crop === 'winter-rape'));
});
test('starting in the middle of the year: nothing is planned in the past, plants are bought when sowing is too late', () => {
  const from = dayOf(YEAR, 132);
  const { project: p, missing } = fromTemplate('greenhouse', { year: YEAR, location: { station: NL } }, sunCache, from), a = analyse(p);
  for (const { s } of a.plan) assert.ok((s.sow ?? s.from) >= from, `${s.crop.id} on ${toIso(s.sow ?? s.from)}`);
  assert.ok(a.plan.some(({ p: q }) => q.crop === 'tomato' && q.method === 'bought'));
  assert.ok(a.plan.length > 12);
  assert.deepEqual(a.checks.filter((c) => c.level === 'error'), []);
  const autumn = fromTemplate('kitchen', { year: YEAR, location: { station: NL } }, sunCache, dayOf(YEAR, 270));
  assert.equal(autumn.missing.find((m) => m.crop === 'potato-early').why, 'late');
  assert.ok(missing.every((m) => m.why));
});
test('filling the beds again in June keeps what should be in the ground, also without a tick', () => {
  const { project: p } = fromTemplate('greenhouse', { year: YEAR, location: { station: NL } }, sunCache, dayOf(YEAR, 5)), a = analyse(p), june = dayOf(YEAR, 166);
  const due = a.plan.filter(({ s }) => (s.sow ?? s.from) < june).map(({ p: q }) => q.id);
  suggest(p, a.climate, { from: june });
  assert.ok(due.length > 10);
  assert.deepEqual(due.filter((id) => !p.plantings.some((q) => q.id === id)), []);
});
test('a fruit tree that stands there already bears now, and throws shade on the bed behind it', () => {
  const p = garden({}, [[6, 6, 4, 4, 'field'], [6, 3, 1.2, 1.2]]); p.plantings.push(planting('t', 'apple', { w: 4, h: 4 }));
  const young = analyse(p), before = p.objects.map((o) => young.sunOf(o)); assert.equal(young.plan[0].s.harvest, null);
  assert.ok(young.checks.some((c) => c.code === 'pollen'));
  p.plantings[0].year = YEAR - 12;
  const old = analyse(p);
  assert.ok(old.plan[0].s.harvest > 0 && old.harvest[0].expected > 5);
  assert.ok(old.sunOf(p.objects[1]) < before[1] - 0.3);
  assert.equal(old.sunOf(p.objects[0]), before[0], 'not on its own ground');
});
test('what a plan delivers is counted after losses, and of oil seeds only the oil', async () => {
  const { supply } = await import('../app/js/analysis/harvest.js'), { CROP } = await import('../app/js/data/crops.js');
  const of = (id, kg) => supply(garden(), [{ crop: CROP.get(id), expected: kg, weighed: 0 }]).got;
  assert.ok(Math.abs(of('winter-rape', 120).kcal - 270000) < 1); assert.equal(of('winter-rape', 120).protein, 0);
  assert.ok(Math.abs(of('winter-wheat', 120).kcal - 1000 * CROP.get('winter-wheat').kcal) < 1);
});
test('what is not eaten is replaced in its food group; without the whole group the staples bring the energy', async () => {
  const { CROP } = await import('../app/js/data/crops.js'), { TOGETHER, OIL_KCAL } = await import('../app/js/data/needs.js'), { replaceWishes } = await import('../app/js/plan/needs.js');
  for (const g of Object.values(TOGETHER)) assert.ok(g.crops.every((id) => CROP.has(id)));
  const s = (avoid, place = NL) => selfSufficiency({ adults: 2, children: 0, share: 100, avoid }, at(place), { covered: true });
  const kcal = (r) => r.wishes.reduce((n, w) => n + w.kg * 10 * (w.group === 'oil' ? OIL_KCAL : CROP.get(w.crop).kcal), 0), of = (r, id) => r.wishes.find((w) => w.crop === id);
  const all = s([]);
  for (const place of [NL, 'se-karlstad', KIR]) for (const { crops } of Object.values(TOGETHER)) assert.ok(!s(crops, place).wishes.some((w) => crops.includes(w.crop)), place);
  const peas = s(TOGETHER.beans.crops);
  assert.ok(Math.abs(of(peas, 'dry-pea').kg / (of(all, 'dry-pea').kg + of(all, 'dry-bean').kg) - 1) < 0.03);
  assert.ok(peas.swaps.some((x) => x.from === 'dry-bean' && x.to === 'dry-pea')); assert.deepEqual(peas.gone, []);
  const none = s(TOGETHER.pulses.crops);
  assert.deepEqual(none.gone, ['pulses']); assert.ok(Math.abs(kcal(none) / kcal(all) - 1) < 0.02, `${kcal(none) / kcal(all)}`);
  assert.ok(of(none, 'potato').area > of(all, 'potato').area);

  const p = garden({ settings: { avoid: ['dry-bean', 'basil'] } }); p.wishes = [{ crop: 'dry-bean', area: 90 }, { crop: 'basil', area: 1 }, { crop: 'dry-pea', area: 10 }];
  replaceWishes(p, at(NL), false);
  assert.deepEqual(p.wishes, [{ crop: 'dry-pea', area: 10 + Math.round((90 * CROP.get('dry-bean').yield / CROP.get('dry-pea').yield) * 2) / 2 }]);
  const { project: h } = fromTemplate('homestead', { year: YEAR, location: { station: 'se-karlstad' }, settings: { avoid: TOGETHER.beans.crops } }, sunCache);
  assert.ok(!h.plantings.some((q) => TOGETHER.beans.crops.includes(q.crop)));
  h.plantings.push(planting('zz', 'dry-bean', { bed: h.plantings[0].bed, pinned: true }));
  assert.ok(analyse(h).checks.some((c) => c.code === 'avoid'));
});
test('the homestead leaves no field or tunnel bare, brings the energy asked, and has a reserve for a bad year', () => {
  const pct = (x) => (100 * x.got.kcal) / x.need.kcal, make = (settings, station = NL) => fromTemplate('homestead', { year: YEAR, location: { station }, settings }, sunCache);
  for (const station of [NL, 'se-karlstad']) {
    const { project: p, missing, less } = make({}, station), a = analyse(p);
    assert.deepEqual(missing, []); assert.ok(!less || (station === NL ? less.share === 90 && less.reserve >= 15 : less.share >= 80), JSON.stringify(less)); // Karlstad has no room for the reserve
    assert.ok(pct(a.bad) >= (station === NL ? 78 : 70) && pct(a.supply) > pct(a.bad), `${station}: ${pct(a.bad)} %`);
    for (const b of beds(p).filter((x) => x.type === 'field' || COVERED.has(envOf(p, x)))) {
      const mine = p.plantings.filter((q) => q.bed === b.id); let bare = 0, all = 0;
      for (let x = 0.1; x < b.w; x += 0.2) for (let y = 0.1; y < b.h; y += 0.2) { all++; if (!mine.some((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h)) bare++; }
      assert.ok(bare / all < 0.05, `${station} ${b.code}: ${bare} of ${all}`);
    }
    assert.deepEqual(a.checks.filter((c) => c.level === 'error'), []);
    for (let i = 0; i < 2; i++) { nextYear(p); suggest(p, a.climate); assert.ok(pct(analyse(p).supply) >= 0.94 * (less?.share ?? 90), `${station}: what is promised also comes in ${p.year}`); }
  }
  // a plot that is too small: every food group gets its part, and it is said
  const big = make({ adults: 6 }), got = analyse(big.project).supply;
  assert.ok((make({}, KIR).less?.share ?? 90) > 50, 'garlic that finds no room does not make the whole plan smaller');
  assert.ok(big.less.share < 90 && big.less.reserve === 0); assert.equal(big.project.settings.share, 90);
  for (const k of ['starch', 'grain', 'pulses', 'vegetables']) assert.ok(got.got.groups[k] / got.need.groups[k] > big.less.share / 100, k);
});
test('the homestead also feeds the household in the years after, with potatoes and cabbages', () => {
  for (const adults of [2, 3]) {
    const { project: p, less } = fromTemplate('homestead', { year: YEAR, location: { station: NL }, settings: { adults } }, sunCache);
    for (let i = 0; i < 2; i++) {
      nextYear(p); suggest(p, at(NL)); const { got, need } = analyse(p).supply;
      assert.ok(got.kcal / need.kcal > 0.93 * ((less?.share ?? 90) / 100), `${adults} adults in ${p.year}`);
      for (const c of ['potato', 'cabbage']) assert.ok(p.plantings.some((q) => q.crop === c && q.year === p.year), `${c} in ${p.year}`);
    }
  }
});
test('clover: one field a year, with peas and beans no more than a quarter of the fields, and not after them', () => {
  const p = garden({ wishes: [{ crop: 'dry-pea', area: 30 }] }, [[10, 10, 10, 20, 'field'], [30, 10, 10, 20, 'field']]); p.settings.fill = true;
  suggest(p, at(NL)); const mine = p.plantings.filter((q) => q.crop === 'clover'), size = mine.reduce((s, q) => s + q.w * q.h, 0);
  assert.equal(new Set(mine.map((q) => q.bed)).size, 1); assert.ok(size >= 20 && size <= 75, `${size} m²`);
  p.wishes.push({ crop: 'winter-wheat', area: 60 }); nextYear(p); suggest(p, at(NL));
  assert.ok(analyse(p).balance.clover > 50, 'the grain goes where the clover was');
  for (const q of p.plantings.filter((x) => x.year === p.year)) assert.equal(conflict(p, q), null, q.crop);
});
test('carrots and onions in turns: strips that touch, not more than asked, and only when wanted', () => {
  const make = (strips, fields = [[10, 10, 1.2, 10]]) => { const p = garden({ wishes: [{ crop: 'carrot', area: 4 }, { crop: 'onion', area: 4 }] }, fields); p.settings.strips = strips; suggest(p, at(NL)); return p.plantings; };
  const on = make(true), carrots = on.filter((q) => q.crop === 'carrot'), size = (l, c) => l.filter((q) => q.crop === c).reduce((s, q) => s + q.w * q.h, 0);
  assert.ok(carrots.length >= 3);
  for (const c of carrots) assert.ok(on.some((q) => q.crop === 'onion' && (Math.abs(q.y + q.h - c.y) < 0.02 || Math.abs(c.y + c.h - q.y) < 0.02)), 'an onion strip next to every carrot strip');
  for (const c of ['carrot', 'onion']) assert.ok(size(on, c) >= 3.9 && size(on, c) < 5, `${c} ${size(on, c)}`);
  assert.equal(make(false).filter((q) => q.crop === 'carrot').length, 1);
  const wide = make(true, [[20, 20, 20, 10, 'field']]); assert.ok(size(wide, 'carrot') < 11, 'no strip per part across a wide field');
});
test('chaff is no food: a household grows more oats for the same energy, and the hens still get all of the grain', () => {
  const p = garden(), of = (id) => supply(p, [{ crop: CROP.get(id), expected: 120, weighed: 0 }]).got;
  assert.ok(Math.abs(of('oats').groups.grain - 70) < 1e-6); assert.ok(Math.abs(of('oats').kcal - 700 * CROP.get('oats').kcal) < 1); assert.ok(Math.abs(of('winter-wheat').groups.grain - 100) < 1e-6);
});
test('vegetables in jars: every one that is not sour has a tested time under pressure and a recipe', () => {
  const sour = ['tomato', 'tomato-cherry', 'rhubarb', 'pear', 'plum', 'cherry'];
  for (const c of CROPS.filter((x) => !x.own && x.keep.includes('can') && !sour.includes(x.id))) assert.ok(PRESSURE.times[c.id]?.[0] >= 25, c.id);
  for (const [id, [, url]] of Object.entries(PRESSURE.times)) assert.ok(CROP.has(id) && url.startsWith('https://nchfp.uga.edu/how/can/'), id);
});
test('filling up is a choice: without it nothing is added to the wishes', () => {
  const p = garden({ wishes: [{ crop: 'potato', area: 10 }] }, [[10, 10, 10, 10, 'field']]), c = at(NL);
  suggest(p, c); assert.deepEqual([...new Set(p.plantings.map((q) => q.crop))], ['potato']);
  p.settings.fill = true; suggest(p, c); assert.ok(p.plantings.some((q) => q.crop === 'phacelia'));
  p.wishes = []; nextYear(p); assert.deepEqual(p.wishes.map((w) => w.crop), ['potato']);
});
