// What is for sale per country: every crop is looked up, and the list is well formed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { earliness, forSale, SHOPS } from '../app/js/data/varieties.js';
import { CROP, CROPS } from '../app/js/data/crops.js';
import { climateOf } from '../app/js/plan/climate.js';
import { shiftOf, varietyFit } from '../app/js/plan/timing.js';

test('every crop was looked up in both countries, with known shops and zones and no name twice', () => {
  for (const c of CROPS) for (const land of ['NL', 'SE']) {
    const list = forSale(c.id, land), at = `${c.id} ${land}`;
    assert.ok(Array.isArray(list), at);
    assert.equal(new Set(list.map((v) => v.name.toLowerCase())).size, list.length, at);
    for (const v of list) {
      assert.ok(v.shops.length && v.shops.every((s) => SHOPS[s]), `${at} ${v.name}: shop`);
      assert.ok(v.zone == null || (land === 'SE' && v.zone >= 1 && v.zone <= 8), `${at} ${v.name}: zone`);
      assert.ok(v.days == null || ((land === 'SE' || v.about) && v.days >= 20 && v.days <= 200 && !c.perennial), `${at} ${v.name}: days`);
      assert.ok(v.name === v.name.trim() && v.name.length <= 80, `${at} ${v.name}`);
    }
  }
});
test('an own crop is not looked up; what was not found is an empty list; sold out is told apart', () => {
  assert.equal(forSale('x1', 'SE'), null);
  assert.deepEqual(forSale('barley', 'SE'), []);
  assert.ok(forSale('carrot', 'SE').every((v) => v.now));
  assert.ok(forSale('potato', 'NL').some((v) => !v.now));
  assert.ok(forSale('apple', 'SE').some((v) => v.zone >= 6), 'an apple for the north');
});
const none = { varieties: [] }, fit = (crop, name, station, project = none) => varietyFit(project, CROP.get(crop), name, climateOf({ station }));
test('an early variety does where a late one does not, as the shop says', () => {
  assert.equal(fit('cabbage', 'Golden Acre', 'se-umea').level, 'good');
  assert.equal(fit('cabbage', 'Dottenfelder Dauer', 'se-umea').level, 'no'); // "for the south, up to zone 3"
  assert.notEqual(fit('pumpkin', 'Gold Nugget', 'se-umea').level, 'no'); // "a good harvest in large parts of Norrland"
  assert.deepEqual(fit('cabbage', 'No such name', 'se-umea').known, false);
});
test('other seed houses fill in what Runåbergs does not have; a word of the seller is not calculated with', () => {
  const of = (crop, name) => forSale(crop, 'SE').find((v) => v.name === name);
  assert.deepEqual([of('runner-bean', 'Preisgewinner').days, of('runner-bean', 'Preisgewinner').about], [67, true]);
  assert.equal(of('runner-bean', 'Prizewinner').about, false);
  assert.equal(of('tomato', 'Agro').said, 'early'); assert.equal(earliness('tomato', 'Agro'), null);
  const src = readFileSync(new URL('../app/js/data/varieties.js', import.meta.url), 'utf8'), [, days, words] = src.match(/const ELSEWHERE = \{([^]*?)\n\};\nconst SAID = \{([^]*?)\n\};/);
  const listed = (text) => (text.match(/: \d+/g) ?? []).length;
  assert.equal(CROPS.flatMap((c) => forSale(c.id, 'SE').filter((v) => v.about)).length, listed(days), 'every name is one that is for sale');
  assert.equal(CROPS.flatMap((c) => forSale(c.id, 'SE').filter((v) => v.said)).length, [...words.matchAll(/\[([^\]]*)\]/g)].reduce((n, m) => n + m[1].split("', '").length, 0));
});
test('the days of the user go before those of the shop; unknown varieties, trees and own crops keep the usual time', () => {
  const tomato = CROP.get('tomato'), own = { varieties: [{ crop: 'tomato', name: 'Stupice', shift: 0 }] };
  assert.ok(shiftOf(none, tomato, ' stupice ') < 0); assert.ok(shiftOf(none, tomato, 'Brandywine') > 0);
  assert.equal(shiftOf(own, tomato, 'Stupice'), 0); assert.equal(shiftOf(none, tomato, 'Agro'), 0);
  assert.equal(shiftOf(none, CROP.get('apple'), 'Antonovka'), 0); assert.equal(earliness('x1', 'Stupice'), null);
  assert.equal(earliness('spinach', 'Matador'), null, 'one variety says nothing about early or late');
});
