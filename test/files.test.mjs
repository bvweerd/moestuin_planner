// The files that belong together: translations, offline list, and no address outside the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { report } from '../tools/i18n.mjs';
import { spawnSync } from 'node:child_process';
import { ROOT, walk } from '../tools/lib.mjs';

test('Dutch and Swedish are complete', async () => { for (const r of await report()) assert.deepEqual([r.missing, r.unused, r.broken], [[], [], []], r.lang); });
test('app/sw.js lists all files (npm run offline)', () => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/offline.mjs'), '--check'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); });
test('only Open-Meteo is ever contacted, and only from weather.js', () => {
  for (const f of walk(path.join(ROOT, 'app/js'), '.js')) {
    const hosts = [...fs.readFileSync(f, 'utf8').matchAll(/fetch\([^)]*https?:\/\/([\w.-]+)/g)].map((m) => m[1]);
    assert.deepEqual(hosts, f.endsWith('weather.js') ? ['api.open-meteo.com'] : [], f);
  }
});
test('no inline scripts or handlers (content security policy)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*src=)(?! type="importmap">)/);
  const map = html.replace(/\r\n/g, '\n').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1], sum = createHash('sha256').update(map).digest('base64');
  assert.ok(html.includes(`'sha256-${sum}'`), `the import map changed: put 'sha256-${sum}' in the content security policy`);
  for (const f of walk(path.join(ROOT, 'app/js'), '.js')) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), / on(click|change|input|load|error)="/, f);
});
test('three.js in app/vendor is the version of package.json (copy it again after an update)', () => {
  for (const [ours, theirs] of [['three.module.min.js', 'build/three.module.min.js'], ['three.core.min.js', 'build/three.core.min.js'], ['OrbitControls.js', 'examples/jsm/controls/OrbitControls.js'], ['exporters/USDZExporter.js', 'examples/jsm/exporters/USDZExporter.js'], ['libs/fflate.module.js', 'examples/jsm/libs/fflate.module.js'], ['LICENSE', 'LICENSE']]) {
    const [a, b] = [`app/vendor/three/${ours}`, `node_modules/three/${theirs}`].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n'));
    assert.ok(a === b, ours);
  }
});
