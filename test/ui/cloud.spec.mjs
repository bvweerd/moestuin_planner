import fs from 'node:fs';
import { test as base, expect } from '@playwright/test';

/** A Nextcloud as the app sees it: files with a version, of which some may be refused. The real one: test/nextcloud. */
const test = base.extend({
  cloud: async ({ page }, use) => {
    const files = new Map(), refuse = new Set(), puts = []; let n = 0;
    const host = { uid: 'u', dav: '/dav', texts: '/app/i18n/xx.json', jobs: '/jobs/0', files: '/', show: '/f/', share: 'http://127.0.0.1/', lang: 'en' };
    const about = ([path, f]) => `<d:response><d:href>${path}</d:href><d:propstat><d:prop><oc:fileid>${f.id}</oc:fileid><d:getetag>"${f.rev}"</d:getetag><d:getlastmodified>Wed, 12 May 2027 10:00:00 GMT</d:getlastmodified><oc:permissions>RGDNVW</oc:permissions><oc:owner-id>u</oc:owner-id></d:prop></d:propstat></d:response>`;
    const answer = (list) => ({ status: 207, contentType: 'text/xml', body: `<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">${list.map(about).join('')}</d:multistatus>` });
    const errors = []; page.on('pageerror', (e) => errors.push(e.stack));
    await page.route((u) => u.pathname === '/app/', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync('app/index.html', 'utf8').replace('<head>', `<head><meta name="nextcloud" content="${JSON.stringify(host).replace(/"/g, '&quot;')}">`) }));
    await page.route('**/jobs/**', (r) => r.fulfill({ json: { calendar: '', mail: -1 } }));
    await page.route('**/dav/**', (r) => {
      const q = r.request(), path = new URL(q.url()).pathname, f = files.get(path), method = q.method();
      if (method === 'SEARCH') return r.fulfill(answer([...files]));
      if (method === 'PROPFIND') return r.fulfill(f ? answer([[path, f]]) : { status: 404 });
      if (method === 'MKCOL') return r.fulfill({ status: 405 });
      if (method === 'MOVE') { files.delete(path); files.set(new URL(q.headers().destination).pathname, f); return r.fulfill({ status: 201 }); }
      if (method !== 'PUT') return r.fulfill({ status: 404 });
      puts.push(path);
      if (refuse.has(path)) return r.fulfill({ status: 403 });
      const rev = `r${++n}`; files.set(path, { id: f?.id ?? String(100 + n), rev });
      return r.fulfill({ status: f ? 204 : 201, headers: { 'OC-ETag': `"${rev}"` } });
    });
    await use({ files, refuse, puts });
    expect(errors).toEqual([]);
  },
});

test('the server refuses another garden: the open one is still saved', async ({ page, cloud }) => {
  const at = (name) => `/dav/files/u/Moestuin/${name}.moestuin.json`, state = (s) => expect(page.locator('#cloud')).toHaveAttribute('data-state', s);
  const change = (name) => page.evaluate((x) => window.__app.store.commit((p) => { p.name = x; p.wishes.push({ crop: 'leek', area: 7 }); }), name);
  const links = () => page.evaluate(() => Object.fromEntries(window.__app.store.gardens().map((g) => [g.name, Boolean(window.__app.store.constructor.link(g.id)?.readonly)])));
  await page.goto('?lang=en'); await page.check('[value=kitchen]'); await page.click('button[value=ok]'); await page.locator('#canvas .plot').waitFor();
  await page.evaluate(() => window.__app.store.commit((p) => { p.name = 'A'; })); await state('saved');
  await page.evaluate(() => { const p = JSON.parse(JSON.stringify(window.__app.store.project)); window.__app.store.open({ ...p, id: 'gB', name: 'B' }); });
  await expect.poll(() => cloud.files.has(at('B'))).toBe(true); await state('saved');

  cloud.refuse.add(at('B')); await change('B'); // not saved yet when the other garden opens
  await page.evaluate(() => { const s = window.__app.store; s.saveNow(); s.openId(s.gardens().find((g) => g.name === 'A').id); });
  await expect.poll(links).toEqual({ A: false, B: true }); await state('saved');
  const before = cloud.puts.length; await change('A'); await state('saved');
  expect(cloud.puts.slice(before)).toEqual([at('A')]);

  cloud.refuse.add(at('A')); await change('A'); await state('readonly'); // and what is refused for the open garden is said there
});
