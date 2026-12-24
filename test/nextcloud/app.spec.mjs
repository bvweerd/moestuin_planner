import { test as base, expect } from '@playwright/test';

const PASS = 'Test-geheim-123', SITE = `http://127.0.0.1:813${process.env.TEST_PARALLEL_INDEX}`, DAV = `${SITE}/remote.php/dav/files`;
const uid = (user) => ({ anna: 'anna x@test', bo: 'bo' })[user]; // a name with characters that an address must escape
const auth = (user) => ({ Authorization: `Basic ${Buffer.from(`${uid(user)}:${PASS}`).toString('base64')}` });
/** Files of a user, straight through WebDAV. */
const dav = async (user, method, path, { headers = {}, body } = {}) => fetch(`${DAV}/${encodeURIComponent(uid(user))}/${path}`, { method, body, headers: { ...auth(user), ...headers } });
const FILE = 'Moestuin/My%20garden.moestuin.json';
const garden = async (user = 'anna', path = FILE) => { const r = await dav(user, 'GET', path); return r.ok ? r.json() : null; };

/** A device: a browser of its own, logged in, with the planner open. Errors in the planner fail the test. */
const test = base.extend({
  device: async ({ browser }, use) => {
    const open = [], bad = [];
    await use(async (user = 'anna', { fresh = false } = {}) => {
      const context = await browser.newContext(), page = await context.newPage(); open.push(context);
      page.on('pageerror', (e) => { if (/\/moestuin\//.test(e.stack)) bad.push(e.stack); });
      page.on('console', (m) => { if (m.type() === 'error' && /Content.Security|moestuin\/web/.test(m.text() + m.location().url)) bad.push(m.text()); });
      page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && u.hostname !== '127.0.0.1') bad.push(`request to ${u.hostname}`); });
      await page.goto(`${SITE}/index.php/login`); await page.fill('#user', uid(user)); await page.fill('#password', PASS); await page.keyboard.press('Enter'); await page.waitForURL(/apps/, { waitUntil: 'commit' });
      await page.goto(`${SITE}/index.php/apps/moestuin/`);
      const app = page.frameLocator('#moestuin');
      if (fresh) { await app.locator('[value=kitchen]').check(); await app.locator('button[value=ok]').click(); }
      await app.locator('#canvas .plot').waitFor();
      const frame = () => page.frames().find((f) => f.url().includes('/moestuin/frame'));
      return { page, app, frame, context, state: (s) => expect(app.locator('#cloud')).toHaveAttribute('data-state', s),
        rename: async (n) => { await app.locator('#name').fill(n); await app.locator('#name').press('Tab'); },
        change: (fn, arg) => frame().evaluate(([f, a]) => window.__app.store.commit((p) => (new Function('p', 'a', f))(p, a)), [fn, arg]),
        look: () => frame().evaluate(() => { window.__app.cloud.look(); }) };
    });
    for (const c of open) await c.close();
    expect(bad).toEqual([]);
  },
});
test.beforeEach(async () => { for (const u of ['anna', 'bo']) { await dav(u, 'DELETE', 'Moestuin'); await dav(u, 'DELETE', 'Elsewhere'); await dav(u, 'DELETE', 'My%20garden.moestuin.json'); } });

test('a new garden becomes a file, follows changes and its name, and opens on another device', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  await expect.poll(async () => (await garden())?.name).toBe('My garden');
  await a.change("p.wishes.push({ crop: 'leek', area: 7 })"); await a.state('saved');
  await expect.poll(async () => (await garden()).wishes.some((w) => w.crop === 'leek' && w.area === 7)).toBe(true);
  await a.app.locator('[data-act=threeD]').click(); await expect(a.app.locator('#canvas3d')).toBeVisible(); // the import map works

  const b = await device(); // no welcome dialog: the garden is there
  await expect(b.app.locator('#name')).toHaveValue('My garden'); await b.state('saved');
  await b.app.locator('#menuBtn').click(); await b.app.locator('#lang [data-lang=nl]').click(); await expect(b.app.locator('#cloud')).toContainText('Opgeslagen'); await expect(b.app.locator('#nav')).toContainText('Gewassen'); await expect(b.app.locator('#save')).toHaveText('Downloaden');
  await b.change("p.wishes.push({ crop: 'kale', area: 3 })"); await b.state('saved');
  await a.look(); // nothing changed at a: the newer version comes in
  await expect.poll(() => a.frame().evaluate(() => window.__app.store.project.wishes.some((w) => w.crop === 'kale' && w.area === 3))).toBe(true);
});
test('both changed: nothing is overwritten', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved'); const b = await device();
  await b.change("p.wishes.push({ crop: 'kale', area: 3 })"); await b.state('saved');
  await a.change("p.wishes.push({ crop: 'leek', area: 7 })");
  await expect(a.app.locator('dialog[open]')).toContainText('saved somewhere else too');
  expect((await garden()).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
  await a.app.locator('dialog [value=theirs]').click(); await a.state('saved');
  const second = 'Moestuin/My%20garden%20(2).moestuin.json';
  await expect.poll(async () => (await garden('anna', second))?.wishes.some((w) => w.crop === 'leek' && w.area === 7)).toBe(true);
  expect((await garden()).wishes.some((w) => w.crop === 'leek' && w.area === 7)).toBe(false);
});
test('photos are files; a shared folder brings both to somebody else', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  await a.app.locator('#nav [data-to=diary]').click(); await a.app.locator('[data-type=note]').click();
  await a.app.locator('.logform [name=text]').fill('Spots'); await a.app.locator('.logform [name=photos]').setInputFiles('docs/img/garden.png'); await a.app.locator('.logform .primary').click();
  await expect.poll(async () => (await (await dav('anna', 'PROPFIND', 'Moestuin/moestuin-photos', { headers: { Depth: '1' } })).text()).match(/\.jpg/g)?.length ?? 0).toBeGreaterThan(0);
  const r = await fetch(`${SITE}/ocs/v2.php/apps/files_sharing/api/v1/shares`, { method: 'POST', headers: { ...auth('anna'), 'OCS-APIRequest': 'true', 'Content-Type': 'application/json' }, body: JSON.stringify({ path: '/Moestuin', shareType: 0, shareWith: uid('bo'), permissions: 31 }) });
  expect(r.status).toBe(200);
  const b = await device('bo'); await expect(b.app.locator('#name')).toHaveValue('My garden');
  await b.app.locator('#nav [data-to=diary]').click();
  await expect.poll(() => b.app.locator('.photos img').evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(100);
  await b.app.locator('#gardens').click(); await expect(b.app.locator('dialog[open]')).toContainText('from Anna'); await b.page.keyboard.press('Escape');
  await b.change("p.wishes.push({ crop: 'kale', area: 3 })"); await b.state('saved');
  await expect.poll(async () => (await garden()).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
});
test('a garden that may only be read stays as it is', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved'); await expect.poll(async () => (await garden())?.name).toBe('My garden');
  const r = await fetch(`${SITE}/ocs/v2.php/apps/files_sharing/api/v1/shares`, { method: 'POST', headers: { ...auth('anna'), 'OCS-APIRequest': 'true', 'Content-Type': 'application/json' }, body: JSON.stringify({ path: '/Moestuin/My garden.moestuin.json', shareType: 0, shareWith: uid('bo'), permissions: 1 }) });
  expect(r.status).toBe(200);
  const b = await device('bo'); await b.state('readonly'); await b.change("p.wishes.push({ crop: 'kale', area: 3 })"); await b.state('readonly');
  await b.app.locator('#cloud').click(); await b.app.locator('dialog [value=again]').click(); await b.state('saved');
  await expect.poll(async () => (await garden('bo'))?.wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
  expect((await garden()).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(false);
});
test('moved in Files: goes on there; deleted: not made again by itself', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved'); await expect.poll(async () => (await garden())?.name).toBe('My garden');
  await dav('anna', 'MKCOL', 'Elsewhere'); expect((await dav('anna', 'MOVE', FILE, { headers: { Destination: `${DAV}/${encodeURIComponent(uid('anna'))}/Elsewhere/G.moestuin.json` } })).status).toBe(201);
  await a.change("p.wishes.push({ crop: 'kale', area: 3 })"); await a.state('saved');
  await expect.poll(async () => (await garden('anna', 'Elsewhere/G.moestuin.json')).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
  expect(await garden()).toBe(null);
  await dav('anna', 'DELETE', 'Elsewhere/G.moestuin.json'); await a.look(); await a.state('gone');
  await a.change("p.wishes.push({ crop: 'leek', area: 3 })"); await a.state('gone'); expect(await garden()).toBe(null);
  await a.app.locator('#cloud').click(); await a.app.locator('dialog [value=again]').click(); await a.state('saved'); expect((await garden()).name).toBe('My garden');
});
test('no network: work goes on, and is saved later', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  await a.context.setOffline(true); await a.change("p.wishes.push({ crop: 'kale', area: 3 })"); await a.state('offline');
  await a.context.setOffline(false); await a.state('saved'); expect((await garden()).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
});
test('without an account there is nothing to see', async ({ page }) => {
  for (const p of ['apps/moestuin/', 'apps/moestuin/frame']) { await page.goto(`${SITE}/index.php/${p}`); await expect(page.locator('#user')).toBeVisible(); }
});
