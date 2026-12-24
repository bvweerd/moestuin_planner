// npm run nextcloud: make the Nextcloud app from nextcloud/ and app/, in dist/moestuin, and pack it as dist/moestuin.tar.gz.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib.mjs';
import { newProject } from '../app/js/core/model.js';

const DIST = path.join(ROOT, 'dist'), OUT = path.join(DIST, 'moestuin'), APP = path.join(ROOT, 'app');
const SKIP = ['sw.js', 'drive.json', 'manifest.webmanifest']; // no offline copy, Google Drive or install button inside Nextcloud
const version = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8').match(/^const VERSION = '(\w+)'/m)[1];
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'nextcloud'), OUT, { recursive: true });
fs.cpSync(APP, path.join(OUT, 'web', version), { recursive: true, filter: (f) => !SKIP.includes(path.relative(APP, f)) });
const html = path.join(OUT, 'web', version, 'index.html');
// The controller fills in {base}, and sends the content security policy as a header: Nextcloud allows no <base> element.
const page = fs.readFileSync(html, 'utf8').replace(/^\s*<(link rel="manifest"|meta http-equiv="Content-Security-Policy").*\r?\n/gm, '')
  .replace(/(href|src)="(?=(css|js|icons)\/)/g, '$1="{base}').replace(/"\.\/(?=vendor\/)/g, '"{base}');
if ((page.match(/\{base\}/g) ?? []).length < 6 || /Content-Security-Policy/.test(page)) throw new Error('app/index.html looks different: adapt tools/nextcloud.mjs');
fs.writeFileSync(html, page);
fs.writeFileSync(path.join(OUT, 'web', 'current'), `${version}\n`);
const { id, year, ...empty } = newProject(); // for + in the Nextcloud app of a phone (nextcloud/lib/Direct/Creator.php)
fs.writeFileSync(path.join(OUT, 'web', 'new.json'), JSON.stringify(empty));
execFileSync('tar', ['--owner=0', '--group=0', '-czf', 'moestuin.tar.gz', 'moestuin'], { cwd: DIST });
console.log(`dist/moestuin.tar.gz · ${version} · ${Math.round(fs.statSync(path.join(DIST, 'moestuin.tar.gz')).size / 1024)} kB`);
