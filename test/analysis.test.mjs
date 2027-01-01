import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, sunHours, bedSun } from '../app/js/analysis/sun.js';
import { evaporation, watering } from '../app/js/analysis/water.js';
import { harvestPlan, pantryState } from '../app/js/analysis/harvest.js';
import { analyse } from '../app/js/analysis/index.js';
import { seedState } from '../app/js/analysis/shopping.js';
import { grouped, groupOf, perBed, tasksAhead, GROUPS } from '../app/js/analysis/tasks.js';
import { lookBack } from '../app/js/analysis/lookback.js';
import { FAMILIES, PESTS, SOS } from '../app/js/data/families.js';
import { CROP } from '../app/js/data/crops.js';
import { AILMENTS, PARTS, ailmentsOf, causesOf } from '../app/js/data/ailments.js';
import { calendar, reminded } from '../app/js/output/ics.js';
import { compare, nameOf, readJob } from '../app/js/output/agenda.js';
import { planMarkup } from '../app/js/output/plan.js';
import { newObject } from '../app/js/core/model.js';
import { suggest, nextYear } from '../app/js/plan/suggest.js';
import { sanitize } from '../app/js/core/sanitize.js';
import { dayOf, fromIso } from '../app/js/core/dates.js';
import { at, garden, planting, YEAR } from './helpers.mjs';

test('sun: height at noon and direction', () => {
  assert.ok(Math.abs(sunAt(52.1, 172, 12).alt - 61.3) < 0.3); // 90 − 52.1 + 23.4
  assert.ok(Math.abs(sunAt(59.3, 355, 12).alt - 7.3) < 0.3);
  const near = (a, b) => Math.abs(((a - b + 540) % 360) - 180) < 1;
  assert.ok(near(sunAt(52.1, 172, 12).az, 180) && near(sunAt(52.1, 80, 6).az, 90) && near(sunAt(52.1, 80, 18).az, 270));
});
test('a house to the south takes the sun, one to the north does not; turning the garden swaps them', () => {
  const p = garden(), spot = { x: 5, y: 5 }, free = sunHours(p, 52.1, spot, 80);
  p.objects.push(newObject('building', 5, 8, { w: 10, h: 2, height: 6 }));
  const south = sunHours(p, 52.1, spot, 80);
  p.garden.north = 180;
  const north = sunHours(p, 52.1, spot, 80);
  assert.ok(south < free / 2, `${south} of ${free} hours`);
  assert.ok(north > free * 0.9);
});
test('a tree gives less shade than a house of its size, and a bed does not shade itself', () => {
  const p = garden(); p.objects.push(newObject('tree', 2, 7, { w: 3, h: 3, height: 5 }));
  const tree = bedSun(p, 52.1, p.objects[0], 172);
  Object.assign(p.objects[1], { type: 'building' });
  assert.ok(bedSun(p, 52.1, p.objects[0], 172) <= tree);
});

test('water: about 25 mm a week in a Dutch July, nothing in January, rain counts', () => {
  const c = at('nl-de-bilt'), et = evaporation(c, 197);
  assert.ok(et > 18 && et < 32, `${et} mm`); // KNMI: Makkink about 90–100 mm in July
  assert.ok(evaporation(c, 15) < 4);
  const p = garden(); p.plantings.push(planting('p1', 'tomato', { h: 2 }));
  const a = analyse(p), day = dayOf(YEAR, 197), dry = watering(p, c, a.plan, day, 0).total, wet = watering(p, c, a.plan, day, 40).total;
  assert.ok(dry > 40 && dry < 90, `${dry} litres`);
  assert.equal(wet, 0);
});

test('tasks: in order, with stable keys, and ticked off', () => {
  const p = garden(); p.plantings.push(planting('p1', 'tomato', { h: 2 }));
  const a = analyse(p), mine = a.tasks.filter((t) => t.p);
  const order = mine.map((t) => t.kind);
  assert.deepEqual(['sow', 'prick', 'harden', 'plant', 'harvest', 'clear'].map((k) => order.indexOf(k)).every((v, i, l) => v >= 0 && (!i || v > l[i - 1])), true, order.join());
  assert.equal(new Set(a.tasks.map((t) => t.key)).size, a.tasks.length);
  p.done['p1.sow'] = `${YEAR}-03-20`;
  const g = grouped(analyse(p).tasks, fromIso(`${YEAR}-06-01`));
  assert.deepEqual(g.done.map((t) => t.key), ['p1.sow']);
  assert.ok(g.late.some((t) => t.key === 'p1.plant'));
});
test('a raised bed freezes like open ground: the same warning for a tender crop that goes out early', () => {
  const warned = (extra) => { const p = garden({}, [[2, 3, 1.2, 4, 'bed', extra]]); p.plantings.push(planting('p1', 'courgette', { method: 'indoor', start: `${YEAR}-05-08` })); return analyse(p).tasks.some((t) => t.key === 'p1.protect'); };
  assert.deepEqual([{}, { raised: true }].map(warned), [true, true]);
});
test('jobs ahead: looking at another year takes no open job out of the calendar', () => {
  const now = fromIso(`${YEAR}-10-01`), p = garden(); p.wishes = [{ crop: 'leek', area: 1 }, { crop: 'kale', area: 1 }]; suggest(p, at('nl-de-bilt'));
  const keys = () => tasksAhead(p, analyse(p).climate, now).map((t) => t.key), open = analyse(p).tasks.map((t) => t.key);
  assert.deepEqual(keys().sort(), [...open].sort()); // only this year has something in it
  nextYear(p); suggest(p, at('nl-de-bilt')); const ahead = keys();
  assert.ok(open.every((k) => ahead.includes(k))); assert.ok(ahead.some((k) => k.endsWith(`.${YEAR + 1}`)));
  assert.equal(new Set(ahead).size, ahead.length);
  p.year = YEAR; assert.deepEqual(keys(), ahead); // and back again: the same list
});
test('pests: a reminder when their season starts, only for what grows, later in the north', () => {
  const pests = (station, ...list) => { const p = garden({ location: { station } }); p.plantings.push(...list); return new Map(analyse(p).tasks.filter((x) => x.kind === 'pest').map((x) => [x.chore.id, x])); };
  const nl = pests('nl-de-bilt', planting('p1', 'carrot', { h: 1 })), north = pests('se-umea', planting('p1', 'carrot', { h: 1 }));
  assert.deepEqual([...nl.keys()], ['carrot-fly']); assert.deepEqual(nl.get('carrot-fly').crops.map((c) => c.id), ['carrot']);
  assert.ok(nl.get('carrot-fly').day < fromIso(`${YEAR}-05-10`)); assert.ok(north.get('carrot-fly').day > nl.get('carrot-fly').day + 20);
  assert.equal(pests('nl-de-bilt').size, 0); assert.ok(!pests('nl-de-bilt', planting('p1', 'tomato', { h: 1 })).has('greenhouse'), 'whitefly only under cover');
});
test('the last resort: every entry belongs to a pest, in both countries and three languages, and nothing banned in Sweden', () => {
  for (const [id, x] of Object.entries(SOS)) {
    assert.ok(PESTS.some((p) => p.id === id), id);
    for (const land of ['NL', 'SE']) { assert.equal(x[land].length, 3); assert.ok(x[land].every((s) => s.length > 20)); }
    assert.ok(!/rapeseed|mandipropamid|kurstaki/.test(x.SE[0]), `${id}: not allowed in a Swedish garden`);
  }
});
test('shopping: a tick stays, and comes back for the difference when the plan grows', () => {
  const p = garden(); p.plantings.push(planting('p1', 'carrot')); const first = () => analyse(p).shopping.seeds[0], need = first().amount;
  assert.equal(first().bought, false); p.bought.push({ item: first().item, year: YEAR, amount: need }); assert.equal(first().bought, true);
  assert.deepEqual(sanitize(p).bought, p.bought);
  p.plantings[0].h *= 2; assert.equal(first().bought, false); assert.ok(Math.abs(first().more - (first().amount - need)) < 1e-6 && first().more > 0);
  p.bought[0].year = YEAR - 1; assert.equal(first().more, 0); // every year its own list
  // a net is still there next year, compost is not
  const thing = (s) => analyse(p).shopping.materials.find((m) => m.text.startsWith(s));
  p.bought = ['Insect net', 'Ripe compost'].map((s) => ({ item: thing(s).item, year: YEAR - 1, amount: thing(s).amount }));
  assert.deepEqual([thing('Insect net').bought, thing('Insect net').since, thing('Ripe compost').bought], [true, YEAR - 1, false]);
});
test('jobs: every kind has a filter, and a round goes bed by bed with the garden last', () => {
  const p = garden(); p.plantings.push(planting('p1', 'carrot'), planting('p2', 'tomato')); const { tasks } = analyse(p), round = perBed(p, tasks);
  for (const x of tasks) assert.ok(GROUPS[groupOf(x)], x.kind);
  assert.equal(round.at(-1)[0], null); assert.equal(round.reduce((n, [, l]) => n + l.length, 0), tasks.length);
});
test('shopping: nets with the right mesh, and hoops', () => {
  const p = garden({}, [[5, 5, 5, 5]]); p.plantings.push(planting('p1', 'carrot', { w: 5, h: 1 }), planting('p2', 'kale', { w: 5, h: 1, y: 1 }));
  const m = new Map(analyse(p).shopping.materials.map((x) => [x.text, x.amount]));
  assert.equal(m.get('Insect net, mesh about 1.3 mm'), 8); assert.equal(m.get('Fine insect net, mesh 0.8 mm or less'), 8); assert.equal(m.get('Hoops for the nets'), 9); assert.ok(!m.has('Yellow sticky cards'));
});
test('harvest: what is weighed counts, and what is left over gets a way to keep it', () => {
  const p = garden({}, [[5, 5, 5, 5]]); p.plantings.push(planting('p1', 'potato', { w: 5, h: 5 }));
  p.journal.push({ id: 'j1', date: `${YEAR}-09-10`, type: 'harvest', crop: 'potato', kg: 31 });
  const [r] = harvestPlan(p, analyse(p).plan);
  assert.equal(r.weighed, 31);
  assert.ok(r.expected > 40 && r.surplus > 0 && Math.abs(r.fresh + r.surplus - r.expected) < 1e-9);
  assert.equal(r.keep[0], 'cellar');
});
test('pantry: first what goes off first, empty jars last', () => {
  const p = garden(); p.pantry = [{ id: 'a', crop: 'potato', method: 'cellar', date: '2027-10-01', kg: 10 }, { id: 'b', crop: 'bean', method: 'freeze', date: '2027-08-01', kg: 2, used: 2 }, { id: 'c', crop: 'carrot', method: 'cellar', date: '2027-09-01', kg: 5, until: '2027-12-01' }];
  assert.deepEqual(pantryState(p, fromIso('2027-11-01')).map((x) => x.id), ['c', 'a', 'b']);
});
test('seed goes old', () => assert.deepEqual([2027, 2026, 2020].map((year) => seedState({ crop: 'leek', year }, 2027)), ['good', 'good', 'old']));

test('checks: each fault is reported once, on the right planting', () => {
  const find = (setup) => { const p = garden(); setup(p); return analyse(p).checks.filter((c) => c.level !== 'info').map((c) => `${c.code}:${c.ref}`); };
  assert.deepEqual(find((p) => p.plantings.push(planting('a', 'carrot'), planting('b', 'beetroot', { y: 1.5 }))), []);
  assert.ok(find((p) => p.plantings.push(planting('a', 'carrot'), planting('b', 'beetroot', { y: 0.5 }))).includes('overlap:a'));
  assert.ok(find((p) => p.plantings.push(planting('a', 'tomato', { start: `${YEAR}-04-01` }))).includes('early:a'));
  assert.ok(find((p) => p.plantings.push(planting('a', 'tomato', { start: `${YEAR}-08-15` }))).includes('ripen:a'));
  assert.ok(find((p) => p.plantings.push(planting('z', 'cabbage', { year: YEAR - 1 }), planting('a', 'kale'))).includes('rotation:a'));
  assert.ok(find((p) => { p.objects[0].ph = 4.2; p.plantings.push(planting('a', 'cabbage')); }).includes('ph:a'));
  assert.ok(find((p) => p.objects.push(newObject('bed', 2, 3, { id: 'x' }))).includes('collide:b1'));
});
test('a plan with warnings is never changed by the checks', () => {
  const p = garden(); p.plantings.push(planting('a', 'tomato', { start: `${YEAR}-04-01` }), planting('b', 'potato'));
  const before = JSON.stringify(p); analyse(p);
  assert.equal(JSON.stringify(p), before);
});

test('ics: whole days, escaped, lines of at most 75 bytes', () => {
  const s = calendar([{ key: 'p1.sow', day: fromIso('2027-12-31'), title: 'Zaai; prei, ui', text: `${'å'.repeat(80)}\nx` }], 'Tuin', new Date(0));
  assert.match(s, /DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n/);
  assert.match(s, /SUMMARY:Zaai\\; prei\\, ui/);
  for (const l of s.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75);
  assert.ok(s.replace(/\r\n /g, '').includes(`${'å'.repeat(80)}\\nx`));
});
test('agenda: what goes to the calendar and what comes back', () => {
  const now = fromIso('2027-05-01'), job = { key: 'p1.sow', day: now + 2, title: 'Sow', text: '', done: null }, both = ['task', 'event'], there = new Map(), name = nameOf(7, job.key, 'task');
  const go = (jobs, kinds = both, o = {}) => { const c = compare(7, there, jobs, kinds, { now, ...o }); for (const x of c.put) there.set(x.name, { text: x.text, etag: 'e' }); for (const x of c.remove) there.delete(x.name); return [c.ticks, c.put.length, c.remove.length]; };
  assert.deepEqual(go([job, { ...job, key: 'old', day: now - 60 }, { ...job, key: 'did', done: now }]), [{}, 2, 0]); // nothing old, nothing done
  assert.deepEqual(go([job]), [{}, 0, 0]);
  assert.deepEqual(go([{ ...job, day: now + 4 }]), [{}, 2, 0]);
  // ticked in the calendar: into the garden once, and the appointment gets its ✓
  there.set(name, { etag: 'e', text: there.get(name).text.replace('STATUS:NEEDS-ACTION', 'STATUS:COMPLETED\r\nCOMPLETED:20270430T120000Z') });
  assert.deepEqual(go([{ ...job, day: now + 4 }], both, { fixed: true })[0], {}); // a garden that may only be read
  const done = { ...job, day: now + 4, done: now - 1 };
  there.set(name, { etag: 'e', text: there.get(name).text.replace(/X-MOESTUIN:done/, 'X-MOESTUIN:open') });
  assert.deepEqual(go([{ ...job, day: now + 4 }])[0], { 'p1.sow': '2027-04-30' });
  assert.match(there.get(nameOf(7, job.key, 'event')).text, /SUMMARY:✓ Sow/);
  assert.deepEqual(go([done]), [{}, 0, 0]);
  assert.deepEqual(go([{ ...done, done: null }]), [{}, 2, 0]); assert.equal(readJob(there.get(name).text, 'task').done, null); // opened again in the garden
  assert.deepEqual(go([job], ['task']).slice(1), [1, 1]); assert.deepEqual(go([]), [{}, 0, 1]);
  there.set('dentist.ics', { text: 'BEGIN:VCALENDAR', etag: 'e' }); there.set(nameOf(70, 'p1.sow', 'task'), { text: '', etag: 'e' });
  assert.deepEqual(go([], []), [{}, 0, 0]); // of others and of another garden
});
test('reminders: one a day, at the first open job, and your own reminder stays', () => {
  const now = fromIso('2027-05-01'), job = (key, day, o = {}) => ({ key, day: now + day, title: key, text: '', done: null, ...o });
  const list = [job('pest', 1, { watch: true }), job('a', 1), job('b', 1), job('done', 2, { done: now }), job('c', 2), job('old', -3)], rings = (h, from) => reminded(list, h, from).filter((x) => x.alarm).map((x) => x.key);
  assert.deepEqual(rings(8, now), ['a', 'c']); assert.deepEqual(rings(0), []); assert.deepEqual(rings(-5), ['a', 'c', 'old']);
  const file = calendar(reminded(list, -5, now), 'x'); assert.equal(file.match(/BEGIN:VALARM/g).length, 2); assert.match(file, /TRIGGER:-PT5H\r\n/);
  const there = new Map(), go = (h, kinds, jobs = [job('a', 1)]) => { const c = compare(7, there, reminded(jobs, h), kinds, { now }); for (const x of c.put) there.set(x.name, { text: x.text, etag: 'e' }); for (const x of c.remove) there.delete(x.name); return c.put.length; };
  const task = nameOf(7, 'a', 'task'), event = nameOf(7, 'a', 'event'), alarms = (n) => there.get(n).text.match(/BEGIN:VALARM/g)?.length ?? 0;
  go(0, ['task']); assert.equal(alarms(task), 0); assert.equal(go(8, ['task']), 1); assert.match(there.get(task).text, /TRIGGER;RELATED=END:PT8H/); assert.equal(go(8, ['task']), 0);
  there.set(task, { etag: 'e', text: there.get(task).text.replace('END:VTODO', 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT1H\r\nEND:VALARM\r\nEND:VTODO') });
  assert.equal(go(-5, ['task']), 1); assert.equal(alarms(task), 2); assert.match(there.get(task).text, /RELATED=END:-PT5H/);
  go(8, ['task', 'event']); assert.deepEqual([alarms(task), alarms(event)], [1, 1]); assert.match(there.get(task).text, /-PT1H/); // both: only the appointment rings
  assert.equal(readJob(there.get(task).text, 'task').done, null);
});
test('looking back at a bed: crops, what was weighed and notes per year, only of that bed', () => {
  const p = garden(); p.plantings.push(planting('p1', 'carrot', { year: YEAR - 1 }), planting('p2', 'beetroot'), planting('p3', 'strawberry', { year: YEAR - 2, y: 2 }));
  const j = (id, date, o) => ({ id, date, type: 'harvest', bed: 'b1', ...o });
  p.journal.push(j('a', `${YEAR - 1}-08-01`, { crop: 'carrot', kg: 2 }), j('b', `${YEAR - 1}-09-01`, { crop: 'carrot', kg: 1.5, text: 'nice' }), j('c', `${YEAR - 1}-09-01`, { crop: 'carrot', kg: 9, bed: 'other' }), j('d', `${YEAR}-05-01`, { type: 'pest', text: 'slugs' }));
  const [now, last, first] = lookBack(p, 'b1');
  assert.deepEqual([now.year, now.crops.length, now.notes.map((x) => x.id)], [YEAR, 0, ['d']]);
  assert.deepEqual([last.year, last.crops.map((x) => [x.crop.id, x.kg]).sort(), last.notes.map((x) => x.id)], [YEAR - 1, [['carrot', 3.5], ['strawberry', 0]], ['b']]);
  assert.equal(first.year, YEAR - 2); assert.deepEqual(lookBack(p, 'nowhere'), []);
});
test('drawing: names are escaped', () => {
  const p = garden(); p.objects[0].name = '<script>"&'; p.plantings.push(planting('a', 'carrot', { variety: '<b>' }));
  const s = planMarkup(p, analyse(p).plan, null, { nameOf: (c) => c.id, labelOf: (x) => x });
  assert.ok(!s.includes('<script>') && !s.includes('<b>') && s.includes('&lt;script&gt;'));
});
test('complaints: three languages, real crops and pests, sources, and only what fits the crop', () => {
  const three = (x, why) => { assert.equal(x?.length, 3, why); assert.ok(x.every((s) => s.length > 2), why); };
  assert.equal(new Set(AILMENTS.map((x) => x.id)).size, AILMENTS.length);
  for (const x of AILMENTS) {
    three(x.name, x.id); assert.ok(PARTS[x.part], x.id); assert.ok(x.causes.length > 1, x.id); if (x.eat) three(x.eat, x.id);
    assert.ok(x.links.length && x.links.every(([name, url]) => name && /^https:/.test(url)), x.id);
    for (const c of [x, ...x.causes]) { assert.ok((c.fam ?? []).every((f) => FAMILIES[f]), x.id); assert.ok((c.crops ?? []).every((id) => CROP.has(id)), `${x.id}: ${c.crops}`); }
    for (const c of x.causes) { if (c.pest) assert.ok(PESTS.some((p) => p.id === c.pest), c.pest); for (const k of c.pest ? ['see'] : ['name', 'see', 'do']) three(c[k], `${x.id}.${k}`); }
  }
  const ids = (crop) => ailmentsOf(CROP.get(crop)).map((x) => x.id);
  assert.ok(ids('tomato').includes('black-end') && !ids('potato').includes('black-end') && !ids('tomato').includes('bitter') && ids('courgette').includes('bitter'));
  assert.ok(ids('carrot').includes('forked') && !ids('lettuce').includes('forked')); assert.equal(ailmentsOf().length, AILMENTS.length);
  const wilting = AILMENTS.find((x) => x.id === 'wilting'), pests = (crop) => causesOf(wilting, crop && CROP.get(crop)).filter((c) => c.pest).map((c) => c.pest.id);
  assert.deepEqual(pests('cabbage'), ['clubroot', 'cabbage-fly']); assert.deepEqual(pests('tomato'), []);
  assert.match(AILMENTS.find((x) => x.id === 'bitter').eat[0], /not even cooked/); // safety: never softer
});
