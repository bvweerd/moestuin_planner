// npm run sw: write the file list and a hash of their contents into app/sw.js, so that the app works without a network and
// refreshes itself after a change. --check only compares (npm run check).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT, walk } from './lib.mjs';

const APP = path.join(ROOT, 'app'), OUT = path.join(APP, 'sw.js');
export function build() {
  const files = walk(APP).filter((f) => f !== OUT).map((f) => path.relative(APP, f).split(path.sep).join('/'));
  const hash = crypto.createHash('sha256');
  // line ends may differ per computer (Windows): leave them out of the hash
  for (const f of files) { const data = fs.readFileSync(path.join(APP, f)); hash.update(f).update(/\.png$/.test(f) ? data : data.toString('utf8').replace(/\r\n/g, '\n')); }
  return fs.readFileSync(OUT, 'utf8').replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
    .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(files).replaceAll('"', "'").replaceAll("','", "', '")};`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next = build(), same = next === fs.readFileSync(OUT, 'utf8');
  if (process.argv.includes('--check')) { console.log(same ? '✓ app/sw.js is up to date' : '✗ app/sw.js is old: run npm run sw'); process.exit(same ? 0 : 1); }
  if (!same) fs.writeFileSync(OUT, next);
  console.log(same ? 'app/sw.js was up to date' : 'app/sw.js written');
}
