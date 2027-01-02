import fs from 'node:fs';
import { test, expect, start, go, menu, project } from './helpers.mjs';

const NAME = '<img src=x onerror=alert(1)>Bean';
test('own crop: in every list, on every screen, and never as markup', async ({ page }) => {
  await start(page); await go(page, 'crops');
  await page.click('[data-act=ownCrop]'); await page.fill('dialog [name=name]', NAME); await page.selectOption('dialog [name=like]', 'bean');
  await expect(page.locator('dialog [name=days]')).toHaveAttribute('placeholder', /\d/);
  await page.fill('dialog [name=days]', '70'); await page.click('dialog [value=ok]');
  await expect.poll(async () => (await project(page)).crops.length).toBe(1); const id = (await project(page)).crops[0].id;
  await page.evaluate((crop) => window.__app.store.commit((p) => { const b = p.objects.find((o) => o.type === 'bed'); p.plantings.push({ id: 'pz', crop, bed: b.id, year: p.year, x: 0, y: 0, w: 1, h: 1, pinned: true }); p.wishes.push({ crop, area: 3 }); p.journal.push({ id: 'jz', date: '2027-05-01', type: 'harvest', crop, kg: 2 }); p.pantry.push({ id: 'kz', crop, method: 'freeze', date: '2027-05-01', kg: 1, until: '2028-05-01' }); p.settings.avoid.push(crop); }), id);
  for (const v of ['garden', 'crops', 'calendar', 'tasks', 'diary', 'pantry', 'recipes', 'shop', 'self']) { await go(page, v); await expect(page.locator('#view img[src=x]')).toHaveCount(0); }
  await go(page, 'garden'); await page.click('#tab-wish'); await expect(page.locator('.wishes')).toContainText(NAME);
  await go(page, 'crops'); await page.click(`.croprow[data-crop=${id}]`); await page.click('dialog [value=editCrop]'); await page.click('dialog [value=delete]');
  await expect(page.locator('#toast')).toContainText('still in the plan'); await expect.poll(async () => (await project(page)).crops).toHaveLength(1);
  await page.reload(); await page.locator('#view > *').first().waitFor(); await expect.poll(async () => (await project(page)).plantings.some((x) => x.id === 'pz')).toBe(true);
});
test('variety with its own days: from the crop page and from the planting', async ({ page }) => {
  await start(page); await go(page, 'crops'); await page.click('.croprow[data-crop=carrot]');
  expect(await page.locator('#dlgForm').evaluate((f) => f.scrollTop + f.parentElement.scrollTop)).toBe(0); // opens at the top
  await page.fill('dialog [name=vname]', 'Nantes'); await page.fill('dialog [name=vdays]', '60'); await page.press('dialog [name=vdays]', 'Enter');
  await expect(page.locator('dialog .chips')).toContainText('days earlier'); await page.keyboard.press('Escape');
  await page.evaluate(() => { const s = window.__app.store, p = s.project.plantings.find((x) => x.crop === 'tomato' || x.crop === 'lettuce'); s.select(p.id); }); await go(page, 'garden');
  const harvest = () => page.evaluate(() => { const s = window.__app.store; return s.a.plan.find((x) => x.p.id === s.selected).s.harvest; }), before = await harvest();
  await page.fill('[data-set="o.variety"]', 'Late one'); await page.press('[data-set="o.variety"]', 'Tab');
  const days = page.locator('[data-set="o.days"]'); await days.fill(String(Number(await days.inputValue()) + 12)); await days.press('Tab');
  await expect.poll(harvest).toBeGreaterThan(before);
  await expect.poll(async () => (await project(page)).varieties.map((v) => v.shift).at(-1)).toBe(12);
});
test('varieties for sale: on the crop page, in the wish list, and a warning when there are none', async ({ page }) => {
  await start(page); await page.evaluate(() => window.__app.store.commit((p) => { p.location.station = 'se-umea'; p.wishes = [{ crop: 'carrot', area: 2 }]; }));
  await go(page, 'crops'); await page.selectOption('[data-set=level]', ''); await page.click('.croprow[data-crop=apple]'); await page.click('dialog .sale summary');
  await expect(page.locator('dialog .sale')).toContainText('Sweden'); await expect(page.locator('dialog .sale .cold').first()).toContainText('not hardy enough here');
  await page.keyboard.press('Escape'); await page.click('.croprow[data-crop=oats]'); await expect(page.locator('dialog .msg.warn', { hasText: 'No shop found' })).toBeVisible(); await page.keyboard.press('Escape');
  await go(page, 'garden'); await page.click('#tab-wish'); await page.selectOption('[data-set=wishVariety]', 'Oxhella');
  await expect.poll(async () => (await project(page)).wishes[0].variety).toBe('Oxhella');
});
test('own job: repeat, tick off, change, delete', async ({ page }) => {
  await start(page); await go(page, 'tasks'); await page.click('[data-act=ownJob]');
  await page.fill('dialog [name=title]', 'Turn the heap'); await page.fill('dialog [name=date]', '2027-05-12'); await page.selectOption('dialog [name=every]', 'month'); await page.click('dialog [value=ok]');
  const row = page.locator('.task', { hasText: 'Turn the heap' }).first(); await expect(row).toBeVisible();
  await row.locator('[data-set=done]').click(); await expect.poll(async () => Object.keys((await project(page)).done).some((k) => k.endsWith('2027-05-12'))).toBe(true); // the row then moves to Done
  await page.locator('.task:not(.done) [data-act=ownJob]').first().click(); await page.click('dialog [value=delete]');
  await expect(page.locator('.task', { hasText: 'Turn the heap' })).toHaveCount(0);
});
test('own recipe: write, cook, change', async ({ page }) => {
  await start(page); await go(page, 'recipes'); await page.click('[data-act=ownRecipe]');
  await page.fill('dialog [name=name]', 'Courgette of the house'); await page.selectOption('dialog [name=c0]', 'courgette'); await page.fill('dialog [name=g0]', '150'); await page.fill('dialog [name=extra]', 'flour\neggs'); await page.fill('dialog [name=how]', 'Mix.\nFry.'); await page.click('dialog [value=ok]');
  await page.evaluate(() => window.__app.store.commit((p) => p.journal.push({ id: 'j', date: '2027-05-10', type: 'harvest', crop: 'courgette', kg: 2 })));
  await page.locator('.recipe', { hasText: 'Courgette of the house' }).click();
  await expect(page.locator('dialog[open]')).toContainText('300 g'); await expect(page.locator('dialog .ingredients').last().locator('li')).toHaveCount(2);
  await page.click('dialog [value=edit]'); await expect(page.locator('dialog [name=how]')).toHaveValue('Mix.\nFry.'); await page.click('dialog [value=delete]');
  await expect.poll(async () => (await project(page)).recipes).toEqual([]);
});
test('photo in the diary: kept over a reload, goes along in the file and comes back', async ({ page }) => {
  await start(page); await go(page, 'diary'); await page.click('[data-type=note]');
  await page.fill('.logform [name=text]', 'Leaf spots'); await page.setInputFiles('.logform [name=photos]', 'docs/img/garden.png'); await page.click('.logform .primary');
  const img = page.locator('.photos img'), shown = () => img.evaluate((i) => i.complete && i.naturalWidth);
  await expect.poll(shown).toBeGreaterThan(100);
  await page.click('.photos button'); await expect(page.locator('dialog img.photo')).toBeVisible(); await page.keyboard.press('Escape');
  await page.reload(); await expect.poll(shown).toBeGreaterThan(100);
  const [file] = await Promise.all([page.waitForEvent('download'), menu(page, '#save')]), path = await file.path();
  expect(Object.keys(JSON.parse(fs.readFileSync(path, 'utf8')).photos)).toHaveLength(1);
  await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('moestuin', 1); r.onsuccess = () => { const tx = r.result.transaction('photos', 'readwrite'); tx.objectStore('photos').clear(); tx.oncomplete = ok; }; }));
  await page.setInputFiles('#fileOpen', path); await expect(page.locator('#toast')).toContainText('opened'); await go(page, 'diary'); await expect.poll(shown).toBeGreaterThan(100);
});
test('animals, compost and eggs', async ({ page }) => {
  await start(page, { template: 'homestead' }); await go(page, 'self');
  const hens = page.locator('[data-key=hen]'); await hens.fill('5'); await hens.press('Tab');
  await expect(page.locator('#animals')).toContainText('1,000 eggs'); await page.check('[data-set=feedOwn]'); await expect(page.locator('#animals')).toContainText('goes to the animals');
  await expect(page.locator('#animals')).toContainText('With 30 % less harvest'); await expect(page.locator('.tile', { hasText: 'Energy in a bad year' })).toBeVisible();
  await page.fill('[data-set=reserve]', '10'); await page.locator('[data-set=reserve]').blur(); await expect(page.locator('#animals')).toContainText('With 10 % less harvest');
  await expect(page.locator('#animals .msg.warn', { hasText: 'PFAS' })).toBeVisible();
  await expect(page.locator('#animals details')).toContainText('Dry field pea 2.5 kg'); await page.click('[data-act=feedWishes]'); await expect(page.locator('.sheet, #panel, body').first()).toContainText('Dry field pea'); await go(page, 'self');
  await expect(page.locator('#compost')).toContainText('litres of ripe compost');
  await go(page, 'diary'); await page.click('[data-type=eggs]'); await page.fill('.logform [name=n]', '12'); await page.click('.logform .primary');
  await expect(page.locator('#view')).toContainText('12 written down');
});
test('learned from earlier years, and off again', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.__app.store.commit((p) => { const b = p.objects.find((o) => o.type === 'bed'); p.plantings.push({ id: 'old', crop: 'carrot', bed: b.id, year: p.year - 1, x: 0, y: 0, w: 1, h: 1 }); p.journal.push({ id: 'j', date: `${p.year - 1}-09-01`, type: 'harvest', crop: 'carrot', kg: 1 }); }));
  await go(page, 'diary'); await expect(page.locator('#view')).toContainText('Learned from your harvest'); await page.uncheck('[data-set=learn]');
  await expect.poll(async () => (await project(page)).settings.learn).toBe(false);
});
test('early varieties: which ripen in the north, and a crop that only an early variety makes possible', async ({ page }) => {
  await start(page, { station: 'se-umea' }); await go(page, 'crops'); await page.selectOption('[data-set=level]', '');
  await page.click('.croprow[data-crop=cabbage]'); await page.click('dialog .sale summary');
  const row = (name) => page.locator('dialog .sorts li', { hasText: name });
  await expect(row('Golden Acre')).toContainText('Grows well here'); await expect(row('Dottenfelder Dauer')).toContainText('too late here');
  await page.keyboard.press('Escape'); await page.click('.croprow[data-crop=tomato]'); await page.click('dialog .sale summary');
  await expect(row('Lemon Boy')).toContainText('≈ 71 days'); await expect(row('Agro')).toContainText('early, says the seller'); await expect(row('Ravello')).toContainText('earliness not known');
  await page.keyboard.press('Escape'); await page.click('.croprow[data-crop=sprouts]');
  await expect(page.locator('dialog .msg.error')).toContainText('an early one may just do'); await expect(page.locator('dialog [value=wish]')).toBeVisible();
});
test('using what stays empty can be switched off and on', async ({ page }) => {
  await start(page, { template: 'homestead' }); await page.click('#tab-wish');
  await expect(page.locator('[data-set=fill]')).toBeChecked(); await page.uncheck('[data-set=fill]');
  expect(await page.evaluate(() => window.__app.store.project.settings.fill)).toBe(false);
});
test('strips of carrots and onions are one job in the list, and pests get a reminder', async ({ page }) => {
  await start(page, { template: 'homestead' }); await go(page, 'tasks');
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await expect(page.locator('.task', { hasText: 'Watch out for: Late blight' })).toContainText('Early potato');
  await expect(page.locator('.task', { hasText: 'Watch out for: Slugs' }).locator('.sos')).toContainText('iron(III) phosphate');
  const row = page.locator('.task', { hasText: 'Start harvesting: Carrot' }).first(), keys = (await row.locator('[data-set=done]').getAttribute('data-key')).split(' ');
  expect(keys.length).toBeGreaterThan(3); await row.locator('[data-set=done]').click();
  await expect.poll(() => page.evaluate((l) => l.every((k) => window.__app.store.project.done[k] === '2027-05-12'), keys)).toBe(true);
  await go(page, 'garden'); await page.click('#tab-wish'); await page.uncheck('[data-set=strips]');
  expect(await page.evaluate(() => window.__app.store.project.settings.strips)).toBe(false);
});
