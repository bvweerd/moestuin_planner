import net from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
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
      await page.goto(`${SITE}/index.php/login?redirect_url=${encodeURIComponent('/index.php/apps/moestuin/')}`); await page.fill('#user', uid(user)); await page.fill('#password', PASS); await page.keyboard.press('Enter'); await page.waitForURL('**/apps/moestuin/', { waitUntil: 'commit' });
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
  await expect.poll(async () => (await garden())?.wishes.some((w) => w.crop === 'leek' && w.area === 7)).toBe(true);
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
  await expect.poll(async () => (await garden())?.wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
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
  await expect.poll(async () => (await garden('anna', 'Elsewhere/G.moestuin.json'))?.wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
  expect(await garden()).toBe(null);
  await dav('anna', 'DELETE', 'Elsewhere/G.moestuin.json'); await a.look(); await a.state('gone');
  await a.change("p.wishes.push({ crop: 'leek', area: 3 })"); await a.state('gone'); expect(await garden()).toBe(null);
  await a.app.locator('#cloud').click(); await a.app.locator('dialog [value=again]').click(); await a.state('saved'); expect((await garden()).name).toBe('My garden');
});
test('a server that is busy for a moment: saved a few seconds later, not half a minute', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  let refused = 0; await a.context.route('**/remote.php/dav/files/**', (r) => (r.request().method() === 'PUT' && !refused++ ? r.fulfill({ status: 503, body: '' }) : r.fallback()));
  await a.change("p.wishes.push({ crop: 'leek', area: 5 })"); await a.state('offline'); await a.state('saved'); expect(refused).toBe(2);
  expect((await garden()).wishes.some((w) => w.crop === 'leek' && w.area === 5)).toBe(true);
});
test('no network: work goes on, and is saved later', async ({ device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  await a.context.setOffline(true); await a.change("p.wishes.push({ crop: 'kale', area: 3 })"); await a.state('offline');
  await a.context.setOffline(false); await a.state('saved'); expect((await garden()).wishes.some((w) => w.crop === 'kale' && w.area === 3)).toBe(true);
});
test('without an account there is nothing to see', async ({ page }) => {
  for (const p of ['apps/moestuin/', 'apps/moestuin/frame']) { await page.goto(`${SITE}/index.php/${p}`); await expect(page.locator('#user')).toBeVisible(); }
});

// --- calendar, tasks and mail ------------------------------------------------------------------------------------------
const CAL = `${SITE}/remote.php/dav/calendars/${encodeURIComponent(uid('anna'))}`;
const cal = (method, path, o = {}) => fetch(`${CAL}/${path}`, { method, body: o.body, headers: { ...auth('anna'), ...o.headers } });
const objects = async (id) => { const r = await cal('PROPFIND', `${id}/`, { headers: { Depth: '1' } }); return [...(await r.text()).matchAll(/<d:href>[^<]*\/([^/<]+\.ics)<\/d:href>/g)].map((m) => decodeURIComponent(m[1])); };
/** A mail server that keeps what it gets. */
async function mailbox(use) {
  const mails = [], server = net.createServer((s) => {
    let data = false, text = ''; s.write('220 test\r\n'); s.on('error', () => {});
    s.on('data', (d) => { text += d; for (;;) {
      if (data) { const i = text.indexOf('\r\n.\r\n'); if (i < 0) return; mails.push(text.slice(0, i)); text = text.slice(i + 5); data = false; s.write('250 ok\r\n'); continue; }
      const i = text.indexOf('\r\n'); if (i < 0) return;
      const c = text.slice(0, i).toUpperCase(); text = text.slice(i + 2);
      if (c === 'DATA') { data = true; s.write('354 go\r\n'); } else if (c === 'QUIT') { s.end('221 bye\r\n'); return; } else s.write('250 ok\r\n');
    } });
  });
  await new Promise((ok) => { server.listen(8230 + Number(process.env.TEST_PARALLEL_INDEX), '127.0.0.1', ok); });
  try { await use(mails); } finally { server.close(); }
}
const plain = (mail) => Buffer.from(mail.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString();
async function withJobs(device) {
  for (const c of ['moestuin', 'moestuin-2']) await cal('DELETE', c, { headers: { 'X-NC-CalDAV-No-Trashbin': '1' } });
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved');
  const now = new Date().toISOString(), day = (n) => [new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), `${now.slice(0, 4)}-12-31`].sort()[0]; // a garden shows the jobs of one year
  // without plants: from 1 January the jobs of a whole year are still to come, some 270 objects that go to the calendar one by one
  await a.change("p.year = +a[0].slice(0, 4); p.plantings = []; p.jobs.push({ id: 'jA', title: 'Mend the fence, please', date: a[0], every: null, note: 'Two; boards', bed: null }, { id: 'jB', title: 'Turn the compost', date: a[1], every: null, note: '', bed: null })", [day(3), day(5)]); await a.state('saved');
  await a.app.locator('#nav [data-to=tasks]').click();
  return { ...a, day, open: () => a.app.locator('[data-act=agenda]').click(), sync: () => a.frame().evaluate(() => window.__app.ctx.jobs.sync()), done: () => a.frame().evaluate(() => window.__app.store.project.done) };
}
test('jobs as tasks in a calendar: ticks go both ways, own additions stay, and off means gone', async ({ device }) => {
  const a = await withJobs(device), fence = async () => (await objects('moestuin')).find((n) => n.includes('-jA.') && n.endsWith('-task.ics'));
  await a.open(); await a.app.locator('dialog [name=calendar]').selectOption('+'); await a.app.locator('dialog [name=event]').check(); await a.app.locator('dialog [name=remind]').selectOption('8'); await a.app.locator('dialog [value=ok]').click();
  await expect.poll(fence).toBeTruthy(); const name = await fence(), get = async () => (await cal('GET', `moestuin/${name}`)).text();
  expect(await get()).toContain('SUMMARY:Mend the fence\\, please'); expect(await get()).toContain('STATUS:NEEDS-ACTION');
  expect((await objects('moestuin')).filter((n) => n.includes('-jB.')).length).toBe(2); // the task and the appointment
  await expect.poll(async () => (await (await cal('GET', `moestuin/${name.replace('-task', '-event')}`)).text())).toContain('TRIGGER:PT8H'); expect(await get()).not.toContain('VALARM'); // Nextcloud rings for the appointment
  // ticked off on a phone, with a reminder of one's own
  const text = (await get()).replace('STATUS:NEEDS-ACTION', `STATUS:COMPLETED\r\nCOMPLETED:${a.day(0).replaceAll('-', '')}T090000Z\r\nCATEGORIES:outside`).replace('END:VTODO', 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:x\r\nTRIGGER:-PT1H\r\nEND:VALARM\r\nEND:VTODO');
  expect((await cal('PUT', `moestuin/${name}`, { body: text, headers: { 'Content-Type': 'text/calendar' } })).status).toBe(204);
  await a.sync(); await expect.poll(async () => Object.entries(await a.done()).find(([k]) => k.startsWith('jA.'))?.[1]).toBe(a.day(0));
  // and open again in the planner
  await a.change("for (const k of Object.keys(p.done)) if (k.startsWith('jA.')) delete p.done[k]"); await a.sync(); await a.sync();
  await expect.poll(get).toContain('STATUS:NEEDS-ACTION'); expect(await get()).toContain('BEGIN:VALARM'); expect(await get()).toContain('CATEGORIES:outside'); expect(await get()).not.toContain('COMPLETED:');
  expect(Object.keys(await a.done()).some((k) => k.startsWith('jA.'))).toBe(false);
  // a job that is no longer in the plan goes, an appointment of somebody else stays
  await cal('PUT', 'moestuin/dentist.ics', { body: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:dentist\r\nDTSTAMP:20260101T000000Z\r\nDTSTART;VALUE=DATE:20260105\r\nSUMMARY:Dentist\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n', headers: { 'Content-Type': 'text/calendar' } });
  await a.change("p.jobs = p.jobs.filter((j) => j.id !== 'jB')"); await a.sync();
  await expect.poll(async () => (await objects('moestuin')).some((n) => n.includes('-jB.'))).toBe(false);
  // off, while the server is busy for a moment: asked again, so nothing stays behind
  let refused = 0; await a.context.route('**/remote.php/dav/calendars/**', (r) => (r.request().method() === 'DELETE' && !refused++ ? r.fulfill({ status: 500, body: '' }) : r.fallback()));
  await a.open(); await expect(a.app.locator('dialog [name=calendar]')).toHaveValue('moestuin'); await expect(a.app.locator('dialog [name=remind]')).toHaveValue('8'); await a.app.locator('dialog [name=calendar]').selectOption(''); await a.app.locator('dialog [value=ok]').click();
  await expect.poll(() => objects('moestuin')).toEqual(['dentist.ics']); expect(refused).toBeGreaterThan(1);
});
test('the week list comes by mail, on request and on the chosen day', async ({ device }) => {
  await mailbox(async (mails) => {
    const a = await withJobs(device), n = process.env.TEST_PARALLEL_INDEX;
    await a.open(); await expect(a.app.locator('#dlg')).toContainText('anna@example.test'); await a.app.locator('dialog [value=now]').click();
    await expect.poll(() => mails.length).toBe(1); expect(mails[0]).toMatch(/^To: .*anna@example\.test/m); expect(plain(mails[0])).toContain('Mend the fence, please'); expect(plain(mails[0])).toContain('My garden');
    // a time zone in which it is about noon now, so that the test does not depend on the hour
    const shift = 12 - new Date().getUTCHours(), zone = shift === 0 ? 'UTC' : `Etc/GMT${shift > 0 ? '-' : '+'}${Math.abs(shift)}`, there = new Date(Date.now() + shift * 36e5).getUTCDay();
    const dir = path.resolve(process.env.NEXTCLOUD_DIR ?? '.cache/nextcloud'), occ = async (...x) => (await promisify(execFile)('php', [`${dir}/nextcloud/occ`, ...x], { env: { ...process.env, NEXTCLOUD_CONFIG_DIR: `${dir}/config${n}` }, encoding: 'utf8' })).stdout; // not the synchronous one: the mailbox is in this process
    await occ('user:setting', uid('anna'), 'core', 'timezone', zone);
    await a.open(); await a.app.locator('dialog [name=mail]').selectOption(String(there)); await a.app.locator('dialog [value=ok]').click(); await a.sync();
    const job = JSON.parse(await occ('background-job:list', '-c', 'OCA\\Moestuin\\BackgroundJob\\WeekMail', '--output=json'))[0].id, run = () => occ('background-job:execute', String(job), '--force-execute');
    await run(); await expect.poll(() => mails.length).toBe(2); expect(plain(mails[1])).toContain('Turn the compost');
    await run(); expect(mails.length).toBe(2); // once a day
  });
});

// --- the app of a phone: no session, only a key in the address (nextcloud/lib/Controller/DirectController.php) ------------
const ocs = async (method, path, body) => (await (await fetch(`${SITE}/ocs/v2.php/apps/files/api/v1/directEditing${path}?format=json`, { method, body: body && JSON.stringify(body), headers: { ...auth('anna'), 'OCS-APIRequest': 'true', 'Content-Type': 'application/json' } })).json()).ocs.data;
test('the Nextcloud app of a phone opens a plan by tapping it, makes a new one, and needs no login', async ({ browser, device }) => {
  const a = await device('anna', { fresh: true }); await a.rename('My garden'); await a.state('saved'); await expect.poll(async () => (await garden())?.name).toBe('My garden');
  const type = async (path) => (await (await dav('anna', 'PROPFIND', path, { headers: { Depth: '0' } })).text()).match(/getcontenttype>([^<]+)/)?.[1];
  expect(await type(FILE)).toBe('application/x-moestuin');
  const can = await ocs('GET', ''); expect(can.editors['moestuin'].mimetypes).toEqual(['application/x-moestuin']); expect(can.creators['moestuin'].extension).toBe('moestuin.json');
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), bad = [];
  await context.addInitScript(() => { window.DirectEditingMobileInterface = { loaded() { window.__loaded = true; } }; });
  const phone = async (url) => { const p = await context.newPage(); p.on('pageerror', (e) => bad.push(e.stack)); p.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) bad.push(m.text()); }); await p.goto(url); await p.waitForFunction(() => window.__loaded); return p; };
  const page = await phone((await ocs('POST', '/open', { path: '/Moestuin/My garden.moestuin.json' })).url), name = page.locator('#name'), state = (s) => expect(page.locator('#cloud')).toHaveAttribute('data-state', s);
  await expect(name).toHaveValue('My garden'); await state('saved');
  await page.evaluate(() => { window.__app.store.commit((p) => { p.garden.w = 17; }); }); await expect.poll(async () => (await garden())?.garden.w).toBe(17); await state('saved');
  await page.reload(); await expect(name).toHaveValue('My garden'); // the key holds for more than one time
  await name.fill('Other name'); await name.press('Tab'); await expect.poll(async () => (await dav('anna', 'GET', 'Moestuin/Other%20name.moestuin.json')).status).toBe(200);
  const fresh = await phone((await ocs('POST', '/create', { path: '/Moestuin/From the phone.moestuin.json', editorId: 'moestuin', creatorId: 'moestuin' })).url);
  await expect(fresh.locator('#name')).toHaveValue('From the phone');
  const key = page.url().replace(/#.*/, ''); expect(bad).toEqual([]);
  // another key gives nothing, and the page has no session
  expect((await fetch(`${key.slice(0, -4)}zzzz/files`)).status).toBe(401); expect((await fetch(`${key}/files/1/x`)).status).toBe(404);
  await page.goto(`${SITE}/index.php/apps/moestuin/`); await expect(page.locator('#user')).toBeVisible(); await context.close();
  // in Files on the web a click opens the plan in the app
  await a.page.goto(`${SITE}/index.php/apps/files/files?dir=/Moestuin`); await a.page.locator('[data-cy-files-list-row-name="From the phone.moestuin.json"] [data-cy-files-list-row-name-link]').click();
  await a.page.waitForURL(/apps\/moestuin\/\?file=\d+/); await expect(a.app.locator('#name')).toHaveValue('From the phone');
});
