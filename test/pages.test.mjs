// The pages for search engines (tools/pages.mjs) say the same as the app, and lead somewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../tools/lib.mjs';
import { SITE, makePages, monthWork, about, slug } from '../tools/pages.mjs';
import { PAGE_CROPS } from '../tools/pages-crops.mjs';
import { CROP } from '../app/js/data/crops.js';
import { METHODS } from '../app/js/data/preserve.js';

const { files, lacking } = makePages();
const pages = [...files].filter(([f]) => f.endsWith('.html') && f !== 'en/index.html').map(([f, html]) => [f.replace('index.html', ''), html]);

test('the pages are up to date and translated (npm run pages)', () => {
  assert.deepEqual(lacking, []);
  for (const [f, text] of files) assert.ok(fs.existsSync(path.join(ROOT, f)) && fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n') === text, `${f} is old: npm run pages`);
});
test('every link and picture exists; every page has its own title, a description and languages that point back', () => {
  const titles = new Set(), other = (html) => [...html.matchAll(/hreflang="[^"]+" href="(http[^"]+)"/g)].map((m) => m[1]), at = new Map(pages);
  for (const [p, html] of pages) {
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const f = link.startsWith(SITE) ? link.slice(SITE.length) : link.startsWith('http') ? null : path.posix.join(p, link.split(/[?#]/)[0]);
      if (f != null) assert.ok(fs.existsSync(path.join(ROOT, f)), `${p}: ${link}`);
    }
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(!titles.has(title), `twice: ${title}`); titles.add(title);
    assert.match(html, /<meta name="description" content="[^"]{60,}"/, p);
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ''), /undefined|NaN|null|\{\w+\}/, p);
    for (const o of other(html)) assert.ok(other(at.get(o.slice(SITE.length))).includes(SITE + p), `${o} does not point back to ${p}`);
  }
});
test('a crop page keeps every safety warning about preserving', () => {
  const plain = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replaceAll('&#39;', "'");
  for (const [id, names] of Object.entries(PAGE_CROPS)) names.forEach((name, i) => {
    const html = files.get(`${['en', 'nl', 'sv'][i]}/${slug(name)}/index.html`).replaceAll('&#39;', "'");
    for (const k of CROP.get(id).keep) if (METHODS[k].warn) assert.ok(html.includes(plain(METHODS[k].warn[i])), `${name}: ${k}`);
  });
});
test('the months hold what a sowing calendar says', () => {
  const has = (list, id) => list.find((x) => x.crop.id === id), march = monthWork(2, 'nl-de-bilt'), may = monthWork(4, 'nl-de-bilt'), october = monthWork(9, 'nl-de-bilt');
  assert.equal(has(march.indoors, 'tomato')?.late, false);
  assert.ok(!has(march.plant, 'tomato'));
  assert.equal(has(may.plant, 'tomato')?.late, false);
  assert.equal(has(may.outside, 'bean')?.late, false);
  assert.ok(has(october.plant, 'garlic') || has(monthWork(10, 'nl-de-bilt').plant, 'garlic'));
  assert.ok(!has(may.plant, 'apple') && !has(may.plant, 'winter-wheat'), 'no trees or field crops');
  assert.equal(about(135), 'mid-May'); assert.equal(about(366), 'early January');
});
