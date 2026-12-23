// npm run check: the data hangs together, and every template works at every place, this year and the next three.
import os from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { CROPS, CROP, KINDS } from '../app/js/data/crops.js';
import { FAMILIES } from '../app/js/data/families.js';
import { METHODS } from '../app/js/data/preserve.js';
import { STATIONS } from '../app/js/data/climate.js';
import { TEMPLATES } from '../app/js/data/templates.js';
import { GROUPS, INSTEAD } from '../app/js/data/needs.js';
import { fromTemplate } from '../app/js/plan/start.js';
import { nextYear, suggest } from '../app/js/plan/suggest.js';
import { analyse, sunCache } from '../app/js/analysis/index.js';
import { normalise, beds } from '../app/js/core/model.js';

let bad = 0, runs = 0, slowest = 0;
const fail = (s) => { console.log(`✗ ${s}`); bad++; };
if (isMainThread) data();
const parts = Math.min(4, os.availableParallelism());
if (isMainThread) {
  const all = await Promise.all(Array.from({ length: parts }, (_, i) => new Promise((done, no) => { new Worker(new URL(import.meta.url), { workerData: i }).on('message', done).on('error', no); })));
  for (const r of all) { bad += r.bad; runs += r.runs; slowest = Math.max(slowest, r.slowest); }
  console.log(bad ? `${bad} problems` : `✓ ${CROPS.length} crops, ${STATIONS.length} places, ${runs} plans without errors (slowest place and template: ${Math.round(slowest)} ms for four years)`);
  process.exitCode = bad ? 1 : 0;
} else { plans(STATIONS.filter((_, i) => i % parts === workerData)); parentPort.postMessage({ bad, runs, slowest }); }

function data() {
  const three = (x, what) => { if (!Array.isArray(x) || x.length !== 3 || x.some((s) => typeof s !== 'string' || !s.trim())) fail(`${what}: needs a text in three languages`); };
  const inside = (v, a, b) => typeof v === 'number' && v >= a && v <= b;

  for (const c of CROPS) {
    three(c.name, c.id); three(c.tip, `${c.id} tip`);
    if (!FAMILIES[c.fam]) fail(`${c.id}: family ${c.fam}`);
    if (!KINDS.includes(c.kind)) fail(`${c.id}: kind ${c.kind}`);
    for (const n of [...c.good, ...c.bad]) if (!CROP.has(n) || n === c.id) fail(`${c.id}: neighbour ${n}`);
    for (const n of c.good) if (c.bad.includes(n) || CROP.get(n)?.bad.includes(c.id)) fail(`${c.id}: ${n} is a good and a bad neighbour`);
    for (const k of c.keep) if (!METHODS[k]) fail(`${c.id}: method ${k}`);
    if (!(c.opt > c.base) || !inside(c.space[0], 1, 1500) || !inside(c.space[1], 1, 1500) || !inside(c.pick, 1, 365)) fail(`${c.id}: temperature, distance or harvest time`);
    if (c.kind !== 'green' && c.kind !== 'flower' && !(c.yield > 0)) fail(`${c.id}: yield`);
    if (c.perennial ? !inside(c.perennial.ripe, 90, 330) || !inside(c.perennial.zone, 1, 8) : !inside(c.days ?? c.tdays, 15, 400)) fail(`${c.id}: days`);
    if (!c.perennial && !c.indoor && !c.direct && !c.sets) fail(`${c.id}: no way to start it`);
  }
  for (const [k, m] of Object.entries(METHODS)) { three(m.name, k); three(m.how, k); three(m.where, k); if (!inside(m.months, 1, 60)) fail(`${k}: months`); if (!CROPS.some((c) => c.keep.includes(k))) fail(`${k}: used by no crop`); }
  for (const [k, g] of Object.entries(GROUPS)) { const sum = Object.values(g.crops).reduce((a, b) => a + b, 0); if (Math.abs(sum - 1) > 0.02) fail(`${k}: shares add up to ${sum}`); for (const c of Object.keys(g.crops)) if (!CROP.has(c)) fail(`${k}: ${c}`); }
  for (const [k, l] of Object.entries(INSTEAD)) for (const c of [k, ...l]) if (!CROP.has(c)) fail(`instead of ${k}: ${c}`);
  for (const s of STATIONS) {
    if (!inside(s.lat, 50, 69.5) || !inside(s.lon, 3, 25) || s.temp.length !== 12 || s.rain.length !== 12 || !inside(s.zone, 1, 8)) fail(`${s.id}: position, months or zone`);
    if (!(s.last[0][0] < s.first[0][0]) || s.last[0][1] < s.last[0][0]) fail(`${s.id}: frost days`);
  }
}

function plans(stations) {
  for (const s of stations) for (const key of Object.keys(TEMPLATES)) {
    const at = `${s.id} ${key}`, t0 = performance.now(), { project: p } = fromTemplate(key, { year: 2027, location: { station: s.id } }, sunCache);
    for (let y = 0; y < 4; y++) {
      if (y) { nextYear(p); suggest(p, analyse(p).climate); }
      const a = analyse(p); runs++;
      if (JSON.stringify(normalise(JSON.parse(JSON.stringify(p)))) !== JSON.stringify(p)) fail(`${at}: changes when saved and opened`);
      const found = new Set(a.checks.filter((c) => c.level === 'error').map((c) => c.code));
      if (found.size) fail(`${at} ${p.year}: the suggestion itself has errors: ${[...found].join(', ')}`);
      for (const { p: q, s: x } of a.plan) {
        const bed = beds(p).find((b) => b.id === q.bed);
        if (!(q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= bed.w + 1e-6 && q.y + q.h <= bed.h + 1e-6)) fail(`${at}: ${q.crop} outside its bed`);
        if (![x.from, x.to].every(Number.isFinite) || x.to < x.from || (x.harvest != null && x.harvest < x.from && !x.crop.perennial)) fail(`${at}: dates of ${q.crop}`);
      }
      if (a.tasks.some((x) => !Number.isFinite(x.day))) fail(`${at}: a task without a day`);
      if (a.harvest.some((r) => !Number.isFinite(r.expected) || r.expected < 0)) fail(`${at}: harvest`);
    }
    slowest = Math.max(slowest, performance.now() - t0);
  }
}
