// The backup of all gardens, the reminder and the tables for a spreadsheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wrap, isBackup, sortOut, reminderDue, MAX_GARDENS } from '../app/js/core/backup.js';
import { NotAProject } from '../app/js/core/sanitize.js';
import { normalise } from '../app/js/core/model.js';
import { analyse } from '../app/js/analysis/index.js';
import { mark } from '../app/js/ui/store.js';
import { TABLES } from '../app/js/ui/export.js';
import { csv } from '../app/js/output/csv.js';
import { garden, planting, YEAR } from './helpers.mjs';

const file = (...gardens) => { const [head, tail] = wrap('2027-05-12'); return JSON.parse(head + gardens.map((g) => JSON.stringify(g)).join(',') + tail); };
const named = (id, name, over = {}) => garden({ id, name, ...over });

test('a file with all gardens is recognised, and is not a garden itself', () => {
  assert.ok(isBackup(file(named('a', 'A')))); assert.ok(isBackup(file()));
  for (const x of [null, 3, [], {}, named('a', 'A'), { format: 'moestuin-gardens', gardens: 3 }]) assert.equal(isBackup(x), false);
  assert.throws(() => normalise(file(named('a', 'A'))), NotAProject);
});
test('gardens come back beside what is here; nothing is overwritten', () => {
  const mine = named('b', 'Mine now'), same = named('c', 'Same');
  const r = sortOut(file(named('a', 'New'), named('b', 'Older'), { ...same, photos: { f1: 'x' } }, { no: 1 }, null, 'x'), [mine, same], mark);
  assert.deepEqual(r.add.map((x) => x.project.name), ['New', 'Older (2027-05-12)']);
  assert.equal(r.add[0].project.id, 'a'); assert.ok(!['a', 'b', 'c'].includes(r.add[1].project.id));
  assert.deepEqual(r.known.map((x) => [x.project.id, x.photos]), [['c', { f1: 'x' }]]);
  assert.deepEqual([r.copied.size, r.damaged, r.over], [1, 3, 0]);
  const again = sortOut(file(named('a', 'New'), named('b', 'Older')), [mine, same, ...r.add.map((x) => x.project)], mark);
  assert.deepEqual([again.add.length, again.known.length], [0, 2], 'the same file a second time brings nothing');
});
test('the same id twice in a file, a long name and too many gardens', () => {
  const twice = sortOut(file(named('a', 'x'.repeat(120)), named('a', `${'x'.repeat(119)}y`)), [], mark);
  assert.equal(new Set(twice.add.map((x) => x.project.id)).size, 2);
  assert.ok(twice.add[1].project.name.length <= 120 && twice.add[1].project.name.endsWith('(2027-05-12)'));
  assert.equal(mark(twice.add[1].project), mark(normalise(twice.add[1].project)));
  const many = sortOut(file(...Array.from({ length: MAX_GARDENS + 3 }, (_, i) => ({ id: `m${i}`, garden: {} }))), [], mark);
  assert.deepEqual([many.add.length, many.over], [MAX_GARDENS, 3]);
});
test('a reminder only with much to lose, and 60 days after the last backup, the first use or the last reminder', () => {
  const p = garden(), much = { ...p, journal: Array(6).fill({}), done: { a: 1, b: 1, c: 1, d: 1 } }, less = { ...much, done: {} };
  const due = (o, x = much) => reminderDue(x, { first: null, last: null, asked: null, ...o }, 1000);
  assert.equal(due({}), false, 'the first time the app is used');
  assert.equal(due({ first: 939 }), true); assert.equal(due({ first: 939 }, less), false); assert.equal(due({ first: 940 }), false);
  assert.equal(due({ first: 100, last: 990 }), false); assert.equal(due({ first: 100, last: 900 }), true);
  assert.equal(due({ first: 100, last: 900, asked: 940 }), false); assert.equal(due({ first: 100, last: 900, asked: 939 }), true);
});

test('CSV: separator and decimal sign of the language, quotes, line ends', () => {
  const rows = [['Crop', 'kg'], ['Kål; röd', 1.5], ['say "hi"', 0.1 + 0.2], ['two\r\nlines', 1200], [null, -0.0001], [undefined, NaN], ['2027-05-12', -2.5]];
  assert.equal(csv(rows, 'nl'), '\uFEFFCrop;kg\r\n"Kål; röd";1,5\r\n"say ""hi""";0,3\r\n"two\nlines";1200\r\n;0\r\n;\r\n2027-05-12;-2,5\r\n');
  assert.equal(csv([['a', 1.5]], 'sv'), '\uFEFFa;1,5\r\n'); assert.equal(csv([['a, b', 1.5]], 'en'), '\uFEFF"a, b",1.5\r\n');
});
test('CSV: a text is never a formula, a number stays a number', () => {
  for (const x of ['=1+1', '+1', '-1', '@SUM(A1)']) assert.equal(csv([[x]]), `\uFEFF'${x}\r\n`);
  assert.equal(csv([['\t=1']]), '\uFEFF"\'\t=1"\r\n'); assert.equal(csv([['\r=1']]), '\uFEFF"\'\n=1"\r\n');
  assert.equal(csv([['=HYPERLINK("http://x","y")']]), '\uFEFF"\'=HYPERLINK(""http://x"",""y"")"\r\n');
  assert.equal(csv([[-1]]), '\uFEFF-1\r\n'); assert.equal(csv([['a=1', 'e-mail']]), '\uFEFFa=1,e-mail\r\n');
});
test('the tables: as many cells as heads, dates as ISO', () => {
  const p = garden({ journal: [{ id: 'j2', date: '2027-08-01', type: 'harvest', crop: 'carrot', bed: 'b1', kg: 2.5 }, { id: 'j1', date: '2026-08-01', type: 'eggs', n: 6, text: '=x' }], jobs: [{ id: 't1', title: 'Turn the heap', date: '2027-05-12', bed: 'b1' }], seeds: [{ id: 's1', crop: 'carrot', year: YEAR }] });
  p.plantings.push(planting('p1', 'carrot', { variety: 'Nantes' }), planting('p2', 'apple', { y: 1 }), planting('p3', 'tomato', { y: 2 })); p.done['p3.sow'] = '2027-03-20';
  const a = analyse(p), rows = Object.fromEntries(Object.entries(TABLES).map(([k, [, f]]) => [k, f(p, a)]));
  for (const [k, [head, ...list]] of Object.entries(rows)) { assert.ok(list.length, k); for (const r of list) assert.equal(r.length, head.length, k); }
  const [bed, crop, variety, sow, from, harvest, free, m2, n, kg] = rows.plantings.find((r) => r[1] === 'Carrot');
  assert.deepEqual([bed, crop, variety, sow, m2], ['Bed B1', 'Carrot', 'Nantes', null, 1.2]);
  for (const d of [from, harvest, free]) assert.match(d, /^2027-\d\d-\d\d$/);
  assert.ok(n > 10 && kg > 0);
  assert.equal(rows.plantings.find((r) => r[1] === 'Apple')[6], null, 'a tree stays');
  assert.equal(rows.plantings.find((r) => r[1] === 'Tomato')[3], '2027-03-20');
  assert.ok(rows.jobs.some((r) => r[3] === '2027-03-20')); assert.ok(rows.jobs.some((r) => r[1] === 'Turn the heap' && r[2] === 'Bed B1' && r[3] === null));
  assert.equal(rows.harvest.find((r) => r[0] === 'Carrot')[2], 2.5);
  assert.equal(rows.shopping.find((r) => r[0] === 'Carrot Nantes')[3], 'In the seed box');
  assert.deepEqual(rows.diary.slice(1), [['2026-08-01', 'Eggs', null, null, undefined, 6, undefined, '=x'], ['2027-08-01', 'Harvest', 'Carrot', 'Bed B1', 2.5, undefined, undefined, undefined]]);
});
