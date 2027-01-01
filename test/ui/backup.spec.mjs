// Keeping the data: the promise of the browser, the backup of all gardens, the reminder, and the tables for a spreadsheet.
import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, start, go, menu, project } from './helpers.mjs';

const pick = (page, content, name = 'x.json') => page.locator('#fileOpen').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) });
const read = async (dl) => fs.readFileSync(await (await dl).path(), 'utf8');
const names = (page) => page.evaluate(() => window.__app.store.gardens().map((g) => g.name).sort());
const toast = (page) => page.locator('#toast');
async function second(page, name) {
  await page.click('#gardens'); await page.click('dialog [value=new]');
  await page.check('dialog [value=empty]'); await page.fill('dialog [name=name]', name); await page.click('dialog [value=ok]');
  await expect(page.locator('#name')).toHaveValue(name);
}
async function backup(page) {
  const dl = page.waitForEvent('download'); await page.click('#gardens'); await page.click('dialog [value=backup]');
  return { name: (await dl).suggestedFilename(), file: JSON.parse(await read(dl)) };
}
const rename = async (page, name) => { await page.fill('#name', name); await page.keyboard.press('Tab'); };

test('the browser is asked to keep the data after the first change, once', async ({ page }) => {
  await page.addInitScript(() => { window.asked = 0; Object.defineProperty(navigator, 'storage', { value: { persist: async () => { window.asked++; return true; }, persisted: async () => window.asked > 0 } }); });
  await start(page);
  await page.click('#gardens'); await expect(page.locator('dialog')).toContainText('has not promised'); await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.asked)).toBe(0);
  await rename(page, 'One'); await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
  await rename(page, 'Two'); await page.click('#undo'); expect(await page.evaluate(() => window.asked)).toBe(1);
  await page.click('#gardens'); await expect(page.locator('dialog')).toContainText('has promised not to clear'); await expect(page.locator('dialog')).toContainText('lose this device');
});
test('a browser that knows nothing about it, or refuses', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'storage', { value: { persist: async () => { throw new Error('no'); }, persisted: async () => { throw new Error('no'); } } }));
  await start(page); await rename(page, 'One');
  await page.click('#gardens'); await expect(page.locator('dialog')).toContainText('has not promised');
});
test('all gardens in one file, and back on another device', async ({ page, browser }) => {
  await start(page, { template: 'empty' }); await rename(page, 'First');
  await go(page, 'diary'); await page.click('[data-act=logType][data-type=note]'); await page.fill('.logform [name=text]', 'With a photo');
  await page.setInputFiles('.logform [name=photos]', 'app/icons/icon-512.png'); await page.click('.logform .primary'); await expect(page.locator('.log img')).toHaveCount(1);
  await second(page, 'Second');
  await page.click('#gardens'); await expect(page.locator('dialog .log')).toContainText('No backup yet'); await page.keyboard.press('Escape');
  const { name, file } = await backup(page);
  expect(name).toBe('moestuin-2027-05-12.json'); expect(file.gardens.map((g) => g.name)).toEqual(['Second', 'First']);
  expect(Object.keys(file.gardens[1].photos)).toHaveLength(1); await expect(toast(page)).toContainText('Gardens: 2');
  await page.click('#gardens'); await expect(page.locator('dialog .log small', { hasText: 'Last backup: 12 May 2027' })).toHaveCount(2);

  const there = await (await browser.newContext({ baseURL: page.url().replace(/[?#].*/, ''), locale: 'en-GB' })).newPage();
  await there.goto('?lang=en'); await there.locator('dialog[open]').waitFor();
  await pick(there, '{"no":1}'); await expect(there.locator('dialog [data-says]')).toHaveText('This file is not a garden plan.'); // the toast is behind the dialog
  const chooser = there.waitForEvent('filechooser'); await there.click('dialog [data-open]');
  await (await chooser).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(there.locator('dialog[open]')).toHaveCount(0); await expect(there.locator('#name')).toHaveValue('Second');
  await expect(toast(there)).toHaveText('Gardens brought back: 2.');
  expect(await there.evaluate(() => window.__app.store.gardens().map((g) => g.id))).toEqual(file.gardens.map((g) => g.id));
  await there.click('#gardens'); await there.click(`dialog [value="open:${file.gardens[1].id}"]`); await go(there, 'diary');
  await expect.poll(() => there.locator('.log img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(100);
  await there.reload(); await expect(there.locator('#name')).toHaveValue('First');
  await there.context().close();
});
test('a file with one garden opens from the welcome dialog too', async ({ page, browser }) => {
  await start(page); const p = await project(page);
  const there = await (await browser.newContext({ baseURL: page.url().replace(/[?#].*/, '') })).newPage();
  await there.goto('?lang=en'); await there.locator('dialog[open]').waitFor(); await pick(there, { ...p, name: 'From a file' });
  await expect(there.locator('#name')).toHaveValue('From a file'); await expect(there.locator('dialog[open]')).toHaveCount(0);
  expect((await project(there)).id).toBe(p.id); await there.context().close();
});
test('nothing is overwritten: the same is skipped, another version comes in as a copy, damage is counted', async ({ page }) => {
  await start(page, { template: 'empty' }); await rename(page, 'First'); await second(page, 'Second');
  const { file } = await backup(page), open = (await project(page)).id;
  await rename(page, 'Second, changed');
  await pick(page, { ...file, gardens: [...file.gardens, { no: 1 }, null] });
  await expect(toast(page)).toContainText('Gardens brought back: 1. Of these, as a copy beside a different version here: 1. Already here: 1. Damaged and left out: 2.');
  expect(await names(page)).toEqual(['First', 'Second (2027-05-12)', 'Second, changed']);
  expect((await project(page)).id).toBe(open); await expect(page.locator('#name')).toHaveValue('Second, changed');
  await pick(page, file); await expect(toast(page)).toHaveText('Already here: 2.'); expect(await names(page)).toHaveLength(3);
  await pick(page, { ...file, gardens: [] }); await expect(toast(page)).toHaveText('There is no garden in this file that can be read.');
});
test('a full storage is told, and is no success', async ({ page }) => {
  await start(page, { template: 'empty' }); await second(page, 'Second'); const { file } = await backup(page);
  await page.evaluate(() => { let s = 'x'.repeat(1 << 20); for (let i = 0; s.length > 50; i++) try { localStorage.setItem(`fill${i}`, s); } catch { s = s.slice(0, s.length / 2); } });
  const before = await names(page);
  await pick(page, { ...file, gardens: file.gardens.map((g) => ({ ...g, id: `${g.id}-again` })) });
  await expect(toast(page)).toHaveText('The browser storage is full. Gardens that did not fit: 2.');
  expect(await names(page)).toEqual(before); expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^mp\.garden\..*-again$/.test(k)))).toEqual([]);
});
test('a reminder after 60 days, only with much to lose, and not again', async ({ page }) => {
  await start(page, { template: 'empty' });
  const later = async (day) => { await page.clock.setFixedTime(new Date(`${day}T10:00:00+02:00`)); await page.reload(); await page.waitForFunction(() => window.__app?.drive); /* the reminder comes just before */ };
  await later('2027-08-01'); await expect(toast(page)).not.toHaveClass(/on/); // little in it
  await page.evaluate(() => { const { store } = window.__app; store.commit((p) => { for (let i = 0; i < 10; i++) p.journal.push({ id: `j${i}`, date: '2027-06-01', type: 'note', text: 'x' }); }); store.saveNow(); });
  await later('2027-08-02'); await expect(toast(page)).toContainText('there is no backup yet');
  await later('2027-08-03'); await expect(toast(page)).not.toHaveClass(/on/);
  await later('2027-10-02'); await expect(toast(page)).toContainText('there is no backup yet');
  const dl = page.waitForEvent('download'); await toast(page).getByRole('button', { name: 'Save as a file' }).click(); expect(JSON.parse(await read(dl)).journal).toHaveLength(10);
  await later('2027-11-30'); await expect(toast(page)).not.toHaveClass(/on/);
  await page.evaluate(() => localStorage.setItem(`mp.drive.${window.__app.store.project.id}`, '{"id":"d","saved":"older"}'));
  await later('2028-02-01'); await expect(toast(page)).toContainText('after saving to Google Drive'); // not all of it is in Google Drive
  await page.evaluate(async () => { const p = window.__app.store.project, { mark } = await import('./js/ui/store.js'); localStorage.setItem(`mp.drive.${p.id}`, JSON.stringify({ id: 'd', saved: mark(p) })); });
  await later('2028-05-01'); await expect(toast(page)).not.toHaveClass(/on/); // in Google Drive
  await page.evaluate(() => localStorage.removeItem(`mp.drive.${window.__app.store.project.id}`));
  await later('2028-05-01'); await expect(toast(page)).toContainText('The last backup is of 2 October 2027');
});
for (const [lang, head] of [['nl', 'Datum;Soort;Gewas;Bed;kg;Aantal;Liter;Notitie'], ['en', 'Date,Kind,Crop,Bed,kg,Count,Litres,Note']]) test(`tables for a spreadsheet, ${lang}`, async ({ page }) => {
  await start(page, { lang });
  await page.evaluate(() => window.__app.store.commit((p) => { p.name = 'Tuin'; p.journal.push({ id: 'j1', date: '2027-05-01', type: 'harvest', crop: 'carrot', kg: 2.5, text: '=1+1' }); }));
  await menu(page, '#exportBtn'); await expect(page.locator('#table option')).toHaveCount(5);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('dialog').analyze(); expect(r.violations.map((x) => x.id)).toEqual([]);
  const dl = page.waitForEvent('download'); await page.selectOption('#table', 'diary'); await page.click('dialog .primary');
  const text = await read(dl), carrot = lang === 'nl' ? 'Wortel' : 'Carrot';
  expect((await dl).suggestedFilename()).toBe(`tuin-2027-${lang === 'nl' ? 'logboek' : 'diary'}.csv`);
  expect(text).toMatch(new RegExp(`^\uFEFF${head}\r\n2027-05-01[;,]\\w+[;,]${carrot}[^;,]*[;,][;,]2${lang === 'nl' ? ',' : '\\.'}5[;,][;,][;,]'=1\\+1\r\n$`));
  for (const k of ['plantings', 'jobs', 'harvest', 'shopping']) {
    const one = page.waitForEvent('download'); await menu(page, '#exportBtn'); await page.selectOption('#table', k); await page.click('dialog .primary');
    expect((await read(one)).split('\r\n').length, k).toBeGreaterThan(3);
  }
});
test('the dialogs fit a phone', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 720 }); await page.goto('?lang=sv'); await page.locator('dialog[open]').waitFor();
  const over = () => page.locator('dialog[open]').evaluate((d) => d.scrollWidth - d.clientWidth);
  expect(await over()).toBeLessThanOrEqual(1); await page.click('dialog [value=ok]'); await page.locator('#canvas .plot').waitFor();
  await page.click('#gardens'); expect(await over()).toBeLessThanOrEqual(1);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('dialog').analyze(); expect(r.violations.map((x) => x.id)).toEqual([]);
  await page.keyboard.press('Escape'); await menu(page, '#exportBtn'); expect(await over()).toBeLessThanOrEqual(1);
});
test('the open garden goes into the backup, also when the storage is too full to save it', async ({ page }) => {
  await start(page); await page.evaluate(() => { const old = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('mp.garden.')) throw new DOMException('full', 'QuotaExceededError'); old.call(this, k, v); }; });
  await second(page, 'Not saved'); await expect(toast(page)).toContainText('full');
  const { file } = await backup(page); expect(file.gardens.map((g) => g.name)).toContain('Not saved'); expect(file.gardens).toHaveLength(2);
});
test('a garden that fell off the list comes back, and a damaged one does not stop the others', async ({ page }) => {
  await start(page); await rename(page, 'One'); await second(page, 'Two'); const { file } = await backup(page), id = file.gardens.find((g) => g.name === 'One').id;
  await page.evaluate((x) => { const list = JSON.parse(localStorage.getItem('mp.gardens')).filter((g) => g.id !== x); localStorage.setItem('mp.garden.bad', '{}'); localStorage.setItem('mp.gardens', JSON.stringify([...list, { id: 'bad', name: 'Bad' }])); }, id);
  await pick(page, file); await expect(toast(page)).toContainText('Gardens brought back: 1. Already here: 1.'); expect(await names(page)).toEqual(['Bad', 'One', 'Two']);
  const dl = page.waitForEvent('download'); await page.click('#gardens'); await page.click('dialog [value=backup]'); await dl; await expect(toast(page)).toContainText('cannot be read, and so are not in it: 1');
});
