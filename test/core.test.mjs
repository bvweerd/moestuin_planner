import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, doyOf, fromIso, toIso, weekOf, yearOf, today } from '../app/js/core/dates.js';
import { toWorld, toLocal, contains, overlaps, collide, corners } from '../app/js/core/geom.js';
import { normalise, envOf, moveTo, forLink, defaultYear } from '../app/js/core/model.js';
import { sanitize, NotAProject } from '../app/js/core/sanitize.js';
import { chooseLanguage } from '../app/js/ui/i18n.js';
import { encodeShare, decodeShare } from '../app/js/ui/store.js';
import { garden, planting } from './helpers.mjs';

test('days: there and back, leap years and ISO weeks', () => {
  for (const iso of ['1999-12-31', '2024-02-29', '2027-01-01', '2027-07-04']) assert.equal(toIso(fromIso(iso)), iso);
  assert.equal(doyOf(fromIso('2024-12-31')), 366);
  assert.equal(yearOf(dayOf(2027, 366)), 2028);
  assert.equal(fromIso('2027-13-01'), null);
  assert.equal(fromIso('tomorrow'), null);
  // ISO 8601 examples
  for (const [iso, w] of [['2026-12-31', 53], ['2027-01-03', 53], ['2027-01-04', 1], ['2024-12-30', 1], ['2020-12-31', 53]]) assert.equal(weekOf(fromIso(iso)), w, iso);
});
test('today is the day on the clock of the user, not in UTC', () => assert.equal(toIso(today(new Date(2027, 5, 1, 0, 30))), '2027-06-01'));
test('from October on a new plan is for next year', () => {
  assert.equal(defaultYear(fromIso('2026-09-15')), 2026);
  assert.equal(defaultYear(fromIso('2026-12-23')), 2027);
});

test('turned rectangles', () => {
  const o = { x: 5, y: 5, w: 4, h: 1, rot: 90 }, p = { x: 1.2, y: -0.3 }, q = toLocal(o, toWorld(o, p));
  assert.ok(Math.abs(q.x - p.x) < 1e-9 && Math.abs(q.y - p.y) < 1e-9);
  assert.ok(contains(o, { x: 5, y: 6.9 }) && !contains(o, { x: 6.9, y: 5 }));
  assert.ok(corners(o).every((c) => Math.abs(c.x - 5) < 0.51));
  assert.ok(collide(o, { x: 5, y: 7, w: 1, h: 1 }) && !collide(o, { x: 7, y: 5, w: 1, h: 1 }));
  assert.ok(!overlaps({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }), 'touching is not overlapping');
});

test('a bed inside a greenhouse gets its climate', () => {
  const p = garden({}, [[3, 3, 3, 4, 'greenhouse'], [3, 3, 1, 3], [8, 3, 1, 3], [8, 8, 1, 1, 'bed', { raised: true }]]);
  assert.deepEqual(p.objects.slice(1).map((b) => envOf(p, b)), ['greenhouse', 'open', 'raised']);
  p.objects[0].heated = true;
  assert.equal(envOf(p, p.objects[1]), 'heated');
});

test('moving a greenhouse takes the beds in it along, and nothing else', () => {
  const p = garden({}, [[3, 3, 3, 4, 'greenhouse'], [3, 3, 1, 3], [8, 3, 1, 3]]);
  moveTo(p, p.objects[0], 4.5, 3.1);
  assert.deepEqual(p.objects.map((o) => [o.x, o.y]), [[4.5, 3.1], [4.5, 3.1], [8, 3]]); assert.equal(envOf(p, p.objects[1]), 'greenhouse');
  moveTo(p, p.objects[1], 4, 3); assert.equal(p.objects[0].x, 4.5);
});
test('sanitize: only known fields of the right type come through', () => {
  const evil = { garden: { w: '12', h: 1e9, north: 'x' }, name: { toString: 1 }, extra: 1, objects: [
    { id: 'b1', type: 'bed', x: 1, y: 1, w: 1, h: 1, name: '<img src=x onerror=alert(1)>', onclick: 'x' }, { id: 'b1', type: 'bed', x: 1, y: 1, w: 1, h: 1 },
    { id: 'b"2', type: 'bed', x: 1, y: 1, w: 1, h: 1 }, { id: 'b3', type: 'script', x: 1, y: 1, w: 1, h: 1 }, { id: 'b4', type: 'bed', x: NaN, y: 1, w: 1, h: 1 }],
  plantings: [{ id: 'p1', crop: 'constructor', bed: 'b1', year: 2027, x: 0, y: 0, w: 1, h: 1 }], pantry: [{ id: 'x', crop: 'carrot', method: 'toString', date: '2027-01-01', kg: 1 }],
  background: { src: 'https://example.com/x.png', x: 0, y: 0, w: 1, h: 1 }, done: { 'p1.sow': 'soon', 'p1.plant': '2027-05-01' } };
  const p = sanitize(JSON.parse(JSON.stringify(evil)));
  assert.deepEqual(p.garden, { w: 12, h: 2000 });
  assert.equal('name' in p || 'extra' in p, false);
  assert.equal(p.objects.length, 1);
  assert.equal('onclick' in p.objects[0], false);
  assert.deepEqual([p.plantings, p.pantry, p.background], [[], [], null]);
  assert.deepEqual(p.done, { 'p1.plant': '2027-05-01' });
  for (const x of [null, [], 3, 'x', {}, { objects: 'x' }]) assert.throws(() => sanitize(x), NotAProject);
});
test('opening a file that the app wrote changes nothing; an older one gets the missing fields', () => {
  const p = garden(); p.plantings.push(planting('p1', 'carrot', { pinned: true, start: '2027-04-01', note: 'x' }));
  assert.deepEqual(normalise(JSON.parse(JSON.stringify(p))), p);
  const old = normalise({ garden: { w: 5, h: 5 }, objects: [] });
  assert.equal(old.settings.rest, true);
  assert.deepEqual(old.journal, []);
});
test('a planting whose bed is gone disappears', () => {
  const p = garden(); p.plantings.push(planting('p1', 'carrot', { bed: 'nowhere' }));
  assert.equal(normalise(p).plantings.length, 0);
});

test('share link: the plan survives, what is private stays home', async () => {
  const p = garden({ name: 'Tuin åäö 🥕' });
  p.plantings.push(planting('p1', 'carrot', { note: 'secret' })); p.journal.push({ id: 'j1', date: '2027-06-01', type: 'note', text: 'secret' }); p.done['p1.plant'] = '2027-04-01';
  const link = await encodeShare(p);
  assert.match(link, /^[\w-]+$/);
  const back = normalise(await decodeShare(link));
  assert.notEqual(back.id, p.id);
  assert.deepEqual({ ...back, id: p.id }, normalise(forLink(p)));
  assert.ok(!JSON.stringify(back).includes('secret'));
  await assert.rejects(decodeShare(link.slice(0, 40)));
});

test('language: the address first, then the last choice, then the browser; se means Swedish', () => {
  assert.equal(chooseLanguage('se', 'nl', ['en-GB']), 'sv');
  assert.equal(chooseLanguage(null, 'nl', ['en-GB']), 'nl');
  assert.equal(chooseLanguage(null, null, ['fr-FR', 'sv-SE']), 'sv');
  assert.equal(chooseLanguage('xx', null, ['fr']), 'en');
});
test('beds have numbers that stay; numbering anew goes row by row; a taken number is swapped', async () => {
  const { number, renumber, normalise, newObject } = await import('../app/js/core/model.js');
  const o = (id, x, y, type = 'bed') => newObject(type, x, y, { id, w: 1, h: 2 });
  const p = normalise({ garden: { w: 12, h: 10 }, objects: [o('c', 2, 7), o('b', 5, 2), o('a', 2, 2.3), o('f', 8, 7, 'field'), o('t', 9, 1, 'tree')] });
  const codes = () => p.objects.map((x) => x.code);
  assert.deepEqual(codes(), ['B3', 'B2', 'B1', 'F1', undefined]);
  p.objects.splice(2, 1); p.objects.push(o('n', 10, 7)); number(p);
  assert.deepEqual(codes(), ['B3', 'B2', 'F1', undefined, 'B1'], 'the others keep theirs');
  number(p, 'F');
  assert.deepEqual(codes(), ['F2', 'F1', 'F3', undefined, 'F4']);
  assert.equal(renumber(p, p.objects[0], 'F1'), true);
  assert.deepEqual(codes().slice(0, 2), ['F1', 'F2']);
  assert.equal(renumber(p, p.objects[0], '<b>'), false);
  assert.deepEqual(normalise(JSON.parse(JSON.stringify(p))).objects, p.objects);
});
test('the list of what is not eaten survives saving, without strange values', async () => {
  const { normalise } = await import('../app/js/core/model.js');
  assert.deepEqual(normalise({ garden: { w: 5, h: 5 }, settings: { avoid: ['pea', '<b>', 'pea', 3] } }).settings.avoid, ['pea']);
  assert.deepEqual(normalise({ garden: { w: 5, h: 5 }, settings: {} }).settings.avoid, []);
});
