// What is for sale per country: every crop is looked up, and the list is well formed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CROPS } from '../app/js/data/crops.js';
import { forSale, SHOPS } from '../app/js/data/varieties.js';

test('every crop was looked up in both countries, with known shops and zones and no name twice', () => {
  for (const c of CROPS) for (const land of ['NL', 'SE']) {
    const list = forSale(c.id, land), at = `${c.id} ${land}`;
    assert.ok(Array.isArray(list), at);
    assert.equal(new Set(list.map((v) => v.name.toLowerCase())).size, list.length, at);
    for (const v of list) {
      assert.ok(v.shops.length && v.shops.every((s) => SHOPS[s]), `${at} ${v.name}: shop`);
      assert.ok(v.zone == null || (land === 'SE' && v.zone >= 1 && v.zone <= 8), `${at} ${v.name}: zone`);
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
