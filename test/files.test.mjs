// The files that belong together: translations, offline list, and no address outside the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { report } from '../tools/i18n.mjs';
import { build } from '../tools/sw.mjs';
import { ROOT, walk } from '../tools/lib.mjs';

test('Dutch and Swedish are complete', async () => { for (const r of await report()) assert.deepEqual([r.missing, r.unused, r.broken], [[], [], []], r.lang); });
test('app/sw.js lists all files (npm run sw)', () => assert.equal(build(), fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8')));
test('only Open-Meteo is ever contacted, and only from weather.js', () => {
  for (const f of walk(path.join(ROOT, 'app/js'), '.js')) {
    const hosts = [...fs.readFileSync(f, 'utf8').matchAll(/fetch\([^)]*https?:\/\/([\w.-]+)/g)].map((m) => m[1]);
    assert.deepEqual(hosts, f.endsWith('weather.js') ? ['api.open-meteo.com'] : [], f);
  }
});
test('no inline scripts or handlers (content security policy)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*src=)/);
  for (const f of walk(path.join(ROOT, 'app/js'), '.js')) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), / on(click|change|input|load|error)="/, f);
});
