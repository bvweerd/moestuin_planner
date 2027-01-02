// The picture of the garden on a day, without drawing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneOf, season, sunOn, growth } from '../app/js/output/scene.js';
import { LOOKS } from '../app/js/data/looks.js';
import { CROPS } from '../app/js/data/crops.js';
import { fromTemplate } from '../app/js/plan/start.js';
import { analyse, sunCache } from '../app/js/analysis/index.js';
import { toLocal } from '../app/js/core/geom.js';
import { dayOf } from '../app/js/core/dates.js';
import { free, step, Walk } from '../app/js/ui/walk3d.js';
import { at, garden, planting, YEAR } from './helpers.mjs';

const day = (n) => dayOf(YEAR, n), NL = at('nl-de-bilt');
test('every crop has a look', () => {
  assert.deepEqual(CROPS.filter((c) => !LOOKS[c.id]).map((c) => c.id), []);
  for (const [id, [shape, high, leaf, fruit]] of Object.entries(LOOKS)) assert.ok(CROPS.some((c) => c.id === id) && shape && high > 0 && high < 10 && [leaf, fruit].every((c) => c === null || /^#[0-9a-f]{6}$/.test(c)), id);
});
test('plants stand in their bed on every day of the year, not too many, with sound sizes', () => {
  for (const key of ['greenhouse', 'homestead']) {
    const { project: p } = fromTemplate(key, { year: YEAR, location: { station: 'se-karlstad' }, settings: { share: 100 } }, sunCache), a = analyse(p);
    for (let d = 5; d < 365; d += 30) {
      const s = sceneOf(p, a.climate, a.plan, day(d)), beds = new Map(p.plantings.map((q) => [q.id, p.objects.find((o) => o.id === q.bed)]));
      assert.ok(s.plants.length < 14000);
      for (const x of s.plants) {
        const q = toLocal(beds.get(x.id), x), b = beds.get(x.id);
        assert.ok(Math.abs(q.x) <= b.w / 2 + 0.01 && Math.abs(q.y) <= b.h / 2 + 0.01 && x.height > 0 && x.height < 10 && x.width > 0, `${x.id} day ${d}`);
      }
    }
  }
});
test('a crop grows, ripens and goes; trees follow the seasons', () => {
  const p = garden(); p.plantings.push(planting('a', 'bean'), planting('b', 'apple', { y: 1, h: 3, year: YEAR - 8 }));
  const a = analyse(p), bean = a.plan.find((x) => x.p.id === 'a'), g = (d) => growth(bean, d, season(NL, d), NL), { from, harvest } = bean.s;
  assert.ok(g(from).size < 0.3 && g(from + 30).size > g(from).size && g(harvest).size > 0.95 && g(harvest).ripe && !g(from + 20).ripe);
  const tree = (n) => sceneOf(p, NL, a.plan, day(n)).plants.find((x) => x.id === 'b');
  assert.equal(tree(20).leaf, null); assert.ok(tree(118).fruit && tree(190).leaf && !tree(190).fruit);
  assert.ok(!sceneOf(p, NL, a.plan, day(20)).plants.some((x) => x.id === 'a'));
  assert.equal(season(at('se-karlstad'), day(20)).snow, true); assert.equal(season(NL, day(20)).snow, false);
});
test('the sun: south at noon, west in the evening, turned with the plot', () => {
  const p = garden(), noon = sunOn(p, NL, day(172), 12), evening = sunOn(p, NL, day(172), 18);
  assert.ok(noon.y > 0.4 && Math.abs(noon.x) < 0.01 && Math.abs(noon.alt - 61.3) < 1); assert.ok(evening.x < -0.8);
  p.garden.north = 180;
  assert.ok(sunOn(p, NL, day(172), 12).y < -0.4);
});
test('walking: houses stop you, a greenhouse does not, and you slide along a wall', () => {
  const p = garden(); p.garden = { w: 12, h: 10, north: 0 };
  p.objects = [{ id: 'h', type: 'building', x: 6, y: 3, w: 4, h: 2 }, { id: 'k', type: 'greenhouse', x: 2, y: 8, w: 2, h: 2 }];
  assert.ok(!free(p, 6, 3) && free(p, 2, 8) && free(p, 6, 6) && !free(p, 40, 5));
  assert.deepEqual(step(p, 6, 4.35, 0.1, -0.2), [6.1, 4.35]);
  const w = new Walk(p); assert.ok(free(p, w.x, w.y)); w.goal = [6, 3];
  for (let i = 0; i < 600; i++) { w.move(p, 0.033); assert.ok(free(p, w.x, w.y)); }
  assert.equal(w.goal, null); assert.ok(w.y < 5); // stopped in front of the house
  p.objects.push({ id: 'f', type: 'hedge', x: 6, y: 9.8, w: 12, h: 0.4 }); assert.ok(free(p, 6, 9.8), 'a closed plot can be entered');
  assert.deepEqual(step(p, 6, 3, 0.1, 0), [6.1, 3], 'out of a place where nobody can stand');
});
