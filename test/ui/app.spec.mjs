import fs from 'node:fs';
import { test, expect, start, go, project, at, drag, menu, unfold } from './helpers.mjs';

test('draw a bed, fill it, move a crop, undo and redo', async ({ page }) => {
  await start(page, { template: 'empty' });
  await page.click('[data-tool=bed]');
  await drag(page, [2, 2], [3.2, 6]);
  let p = await project(page);
  expect(p.objects).toHaveLength(1);
  expect(p.objects[0]).toMatchObject({ type: 'bed', w: 1.2, h: 4, x: 2.6, y: 4 });

  await expect(page.locator('[data-set=addCrop]')).toHaveCount(0); await page.locator('#sideBody [data-mode=plant]').click(); // the floor plan is for beds
  await page.selectOption('[data-set=addCrop]', 'carrot');
  await page.selectOption('[data-set="o.crop"]', 'beetroot');
  p = await project(page);
  expect(p.plantings[0]).toMatchObject({ crop: 'beetroot', pinned: true, bed: p.objects[0].id });
  await drag(page, [2.6, 2 + p.plantings[0].h / 2], [2.6, 5]);
  const moved = await project(page);
  expect(moved.plantings[0].y).toBeGreaterThan(p.plantings[0].y + 1);

  await page.locator('#canvas').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await project(page)).plantings[0].y).toBe(p.plantings[0].y);
  await page.keyboard.press('Control+y');
  await expect.poll(async () => (await project(page)).plantings[0].y).toBe(moved.plantings[0].y);
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await project(page)).plantings).toHaveLength(0);
});
test('a crop that does not ripen in the open can still be put in a bed', async ({ page }) => {
  await start(page, { template: 'empty' });
  await page.click('[data-tool=bed]'); await drag(page, [2, 2], [3.2, 6]);
  await page.click('.modes [data-mode=plant]');
  await page.selectOption('[data-set=addCrop]', 'pepper');
  await expect.poll(async () => (await project(page)).plantings.map((x) => x.crop)).toEqual(['pepper']);
});
test('a greenhouse moved with the keys or by its position takes its beds along', async ({ page }) => {
  await start(page, { template: 'greenhouse' });
  const before = await project(page), house = before.objects.find((o) => o.type === 'greenhouse'), inside = before.objects.find((o) => o.type === 'bed' && Math.abs(o.x - house.x) < 1.5 && Math.abs(o.y - house.y) < 2);
  await page.click('.modes [data-mode=plan]'); await page.evaluate((id) => window.__app.store.select(id), house.id);
  const gap = async () => { const p = await project(page), [h, b] = [house, inside].map((x) => p.objects.find((o) => o.id === x.id)); return [+(h.x - house.x).toFixed(2), +(h.y - house.y).toFixed(2), +(b.x - inside.x).toFixed(2), +(b.y - inside.y).toFixed(2)]; };
  await page.locator('#canvas').focus(); await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(gap).toEqual([0, 1, 0, 1]);
  const left = page.locator('[data-set="o.left"]'); await left.fill(String(+(house.x - house.w / 2 + 2).toFixed(2))); await left.press('Tab');
  await expect.poll(gap).toEqual([2, 1, 2, 1]);
});
test('a harvest of 1.23 kg can be written down and put in store', async ({ page }) => {
  await start(page); await go(page, 'diary'); await page.click('[data-type=harvest]');
  await page.selectOption('.logform [name=crop]', 'carrot'); await page.fill('.logform [name=kg]', '1.23'); await page.click('.logform .primary');
  await expect.poll(async () => (await project(page)).journal.map((j) => j.kg)).toEqual([1.23]);
  await go(page, 'pantry'); await page.locator('[data-act=store]').first().click();
  await page.selectOption('dialog [name=crop]', 'carrot'); await page.fill('dialog [name=kg]', '1.23'); await page.click('dialog [value=ok]');
  await expect.poll(async () => (await project(page)).pantry.map((x) => x.kg)).toEqual([1.23]);
});
test('move, resize and turn a bed; the greenhouse takes its beds along', async ({ page }) => {
  await start(page, { template: 'greenhouse' });
  const before = await project(page), house = before.objects.find((o) => o.type === 'greenhouse'), inside = before.objects.find((o) => o.type === 'bed' && Math.abs(o.x - house.x) < 1.5 && Math.abs(o.y - house.y) < 2);
  await page.evaluate((id) => window.__app.store.select(id), house.id);
  await drag(page, [house.x, house.y], [house.x - 1, house.y + 0.5]);
  expect((await project(page)).objects).toEqual(before.objects); // it opens for planting: nothing moves
  await page.click('.modes [data-mode=plan]'); await page.click('[data-act=zoomFit]');
  await drag(page, [house.x, house.y], [house.x - 1, house.y + 0.5]);
  let p = await project(page);
  const find = (id) => p.objects.find((o) => o.id === id);
  expect(find(house.id).x).toBeCloseTo(house.x - 1, 1);
  expect(find(inside.id).x - find(house.id).x).toBeCloseTo(inside.x - house.x, 2);

  const bed = p.objects.find((o) => o.type === 'bed' && o.h === 5);
  await page.evaluate((id) => window.__app.store.select(id), bed.id);
  await drag(page, [bed.x, bed.y + bed.h / 2], [bed.x, bed.y + bed.h / 2 - 2]);
  p = await project(page);
  expect(find(bed.id).h).toBeCloseTo(3, 1);
  for (const q of p.plantings.filter((x) => x.bed === bed.id)) expect(q.y + q.h).toBeLessThanOrEqual(find(bed.id).h + 0.001);
  await unfold(page, 'Position');
  await page.locator('[data-set="o.rot"]').fill('30'); await page.keyboard.press('Tab');
  p = await project(page);
  expect(find(bed.id).rot).toBe(30);
});
test('three modes: the floor plan, the crops, or only looking', async ({ page }) => {
  await start(page); const mode = () => page.locator('.modes [aria-pressed=true]').getAttribute('data-mode'), all = await project(page), q = all.plantings[0], bed = all.objects.find((o) => o.id === q.bed);
  expect(await mode()).toBe('plant'); await expect(page.locator('.tools')).toBeHidden();
  const spot = [bed.x - bed.w / 2 + q.x + q.w / 2, bed.y - bed.h / 2 + q.y + q.h / 2], click = async () => { const c = await at(page, ...spot); await page.mouse.click(c.x, c.y); }, chosen = () => page.evaluate(() => window.__app.store.selected);
  await click(); expect(all.plantings.some((x) => x.id === q.id)).toBe(true); expect((await project(page)).plantings.map((x) => x.id)).toContain(await chosen()); await expect(page.locator('.handle').first()).toBeAttached();
  await page.locator('#canvas').focus(); await page.keyboard.press('3'); expect(await mode()).toBe('look'); await expect(page.locator('.handle')).toHaveCount(0); await expect(page.locator('.actbar')).toBeHidden();
  await expect(page.locator('#sideBody [data-set="o.crop"]')).toBeDisabled(); await page.locator('#canvas').focus(); await page.keyboard.press('Delete'); await page.keyboard.press('ArrowDown');
  expect(await project(page)).toEqual(all);
  await page.reload(); await page.locator('#canvas .plot').waitFor(); expect(await mode()).toBe('look');
  await page.locator('#canvas').focus(); await page.keyboard.press('1'); expect(await mode()).toBe('plan'); await expect(async () => { await click(); expect(await chosen()).toBe(bed.id); }).toPass(); // the tools come in and move the plan
  await page.reload(); await page.locator('#canvas .plot').waitFor(); expect(await mode()).toBe('plant'); // never again on the floor plan by itself
});
test('fill the beds from the wish list; own changes stay', async ({ page }) => {
  await start(page);
  const own = await page.evaluate(() => { const { store } = window.__app; store.commit((p) => { p.plantings[0].pinned = true; }); return store.project.plantings[0]; });
  await page.click('#tab-wish');
  await page.selectOption('#wishCrop', 'chard'); await page.fill('#wishArea', '1'); await page.click('[data-act=addWish]');
  await page.click('[data-act=suggest]');
  const p = await project(page);
  expect(p.plantings.some((q) => q.crop === 'chard') || (await page.locator('.side').innerText()).includes('Chard')).toBe(true);
  expect(p.plantings.find((q) => q.id === own.id)).toEqual(own);
});
test('the time slider shows what is in the beds on a day', async ({ page }) => {
  await start(page);
  const all = await page.locator('#canvas .planting').count();
  await page.locator('[data-live=doy]').fill('20'); // moving the slider is enough
  await expect(page.locator('[data-set=wholeYear]')).not.toBeChecked();
  expect(await page.locator('#canvas .planting').count()).toBeLessThan(all);
  await expect(page.locator('#doyText')).toHaveText('20 Jan');
});
test('sun hours, zoom and keys', async ({ page }) => {
  await start(page, { template: 'greenhouse' });
  await page.check('[data-set=sun]');
  expect(await page.locator('#canvas .sun').count()).toBeGreaterThan(8);
  const k = () => page.evaluate(() => window.__canvas.view.k), k0 = await k();
  await page.click('[data-act=zoomIn]'); expect(await k()).toBeGreaterThan(k0);
  await page.click('[data-act=zoomFit]'); expect(await k()).toBeCloseTo(k0, 3);
});

test('tick off a job: the harvest moves and the tick stays', async ({ page }) => {
  await start(page);
  await go(page, 'tasks');
  const box = page.locator('.tasks [data-set=done]').first(), key = await box.getAttribute('data-key');
  await box.click();
  await expect.poll(async () => (await project(page)).done[key]).toBeTruthy();
  await expect.poll(async () => (await project(page)).done[key]).toBe('2027-05-12');
  await page.reload();
  await expect.poll(async () => (await project(page)).done[key]).toBe('2027-05-12');
  const file = page.waitForEvent('download');
  await page.click('[data-act=ics]'); await page.selectOption('dialog [name=remind]', '-5'); await page.click('dialog .primary');
  const ics = fs.readFileSync(await (await file).path(), 'utf8'); expect(ics).toContain('BEGIN:VEVENT'); expect(ics).toContain('TRIGGER:-PT5H');
  await page.click('[data-act=ics]'); await expect(page.locator('dialog [name=remind]')).toHaveValue('-5'); await page.keyboard.press('Escape');
});
test('diary and winter store', async ({ page }) => {
  await start(page);
  await go(page, 'diary');
  await page.selectOption('[name=crop]', 'carrot'); await page.fill('[name=kg]', '2.5'); await page.fill('[name=text]', '<b>big</b> ones');
  await page.click('.logform .primary');
  await expect(page.locator('.log')).toContainText('2.5 kg');
  await expect(page.locator('.log')).toContainText('<b>big</b> ones');
  await go(page, 'pantry');
  await page.locator('[data-act=store]').first().click();
  await page.selectOption('dialog [name=crop]', 'carrot');
  await page.fill('dialog [name=kg]', '3');
  await page.click('dialog .primary');
  await page.locator('[data-set=left]').fill('1'); await page.keyboard.press('Tab');
  const p = await project(page);
  expect(p.pantry[0]).toMatchObject({ crop: 'carrot', kg: 3, used: 2 });
});
test('seed box and shopping list', async ({ page }) => {
  await start(page);
  await go(page, 'shop');
  await page.selectOption('[name=crop]', 'carrot'); await page.fill('[name=year]', '2027');
  await page.locator('#view form .primary').click();
  await expect(page.locator('tr.have')).toContainText('Carrot');
});
test('shopping: tick off what is bought', async ({ page }) => {
  await start(page); await go(page, 'shop'); const box = page.locator('.shop [data-set=bought]').first(), key = await box.getAttribute('data-key'); await expect(box).not.toBeChecked();
  await box.click(); await expect(box).toBeChecked(); await expect(page.locator('h2').first()).toContainText('1 of');
  await page.reload(); await expect(page.locator(`[data-key="${key}"]`)).toBeChecked(); await page.locator(`[data-key="${key}"]`).click(); await expect.poll(async () => (await project(page)).bought).toEqual([]);
});
test('jobs by kind and by bed; pests stand apart', async ({ page }) => {
  await start(page); await go(page, 'tasks'); const badge = Number(await page.locator('#nav .badge').textContent());
  await page.locator('.watch > summary').click(); const pests = await page.locator('.watch .task').count(); expect(pests).toBeGreaterThan(0);
  await page.click('[data-act=jobs][data-type=pest]'); await expect(page.locator('.watch')).toHaveCount(0); expect(await page.locator('#view .task').count()).toBeGreaterThanOrEqual(pests); await expect(page.locator('#nav .badge')).toHaveText(String(badge));
  await page.click('[data-act=jobs][data-type=""]'); await page.click('[data-act=jobsBy][data-type=bed]'); await expect(page.locator('#view h2').first()).toContainText('Bed B');
  const id = (await project(page)).objects.find((o) => o.code === 'B1').id; await page.evaluate((x) => { window.__app.store.commit((p) => p.jobs.push({ id: 'j1', title: 'Fix the edge', date: '2027-05-12', bed: x })); }, id);
  await page.locator('#view section', { hasText: 'Bed B1' }).locator('.task', { hasText: 'Fix the edge' }).locator('[data-set=done]').click(); await expect.poll(async () => (await project(page)).done['j1.2027-05-12']).toBe('2027-05-12');
});
test('write down a harvest and tick a job at the bed, also while only looking', async ({ page }) => {
  await start(page); await page.click('.modes [data-mode=look]'); const p = await project(page), q = p.plantings.find((x) => !['clover', 'phacelia'].includes(x.crop));
  await page.evaluate(([x, bed]) => { const { store } = window.__app; store.commit((g) => g.jobs.push({ id: 'j1', title: 'Fix the edge', date: '2027-05-12', bed })); store.select(x); }, [q.id, q.bed]);
  await page.click('#sideBody [data-type=harvest]'); await page.fill('dialog [name=kg]', '1.5'); await page.fill('dialog [name=text]', 'first'); await page.click('dialog .primary');
  await expect.poll(async () => (await project(page)).journal).toMatchObject([{ type: 'harvest', crop: q.crop, bed: q.bed, kg: 1.5, text: 'first', date: '2027-05-12' }]);
  await expect(page.locator('#sideBody .facts')).toContainText('1.5 kg'); await expect(page.locator('#sideBody [data-set="o.crop"]')).toBeDisabled();
  await page.click('#sideBody .back'); await page.locator('.jobs .task', { hasText: 'Fix the edge' }).locator('[data-set=done]').click(); await expect.poll(async () => (await project(page)).done['j1.2027-05-12']).toBe('2027-05-12');
  await page.click('#sideBody [data-type=note]'); await page.selectOption('dialog [name=type]', 'water'); await page.setInputFiles('dialog [name=photos]', 'app/icons/icon-512.png'); await page.click('dialog .primary');
  await expect.poll(async () => (await project(page)).journal[1]?.photos?.length).toBe(1); expect((await project(page)).plantings).toEqual(p.plantings);
  await unfold(page, 'Looking back'); await expect(page.locator('.back-then .log')).toContainText('first'); await expect(page.locator('.back-then img').first()).toHaveAttribute('src', /^data:image/); await page.locator('.back-then .photos button').click(); await expect(page.locator('dialog img.photo')).toBeVisible();
});
test('self-sufficiency: the wish list follows from the household', async ({ page }) => {
  await start(page, { template: 'homestead', station: 'se-stockholm' });
  await go(page, 'self');
  const land = () => page.locator('.big').innerText(), before = await land();
  await page.locator('[data-set=adults]').fill('4'); await page.keyboard.press('Tab');
  expect(await land()).not.toBe(before);
  await page.click('[data-act=useWishes]');
  await expect(page.locator('.side')).toContainText('Winter wheat');
});

test('next year rotates, last year stays', async ({ page }) => {
  await start(page);
  const first = (await project(page)).plantings.filter((q) => q.year === 2027).length;
  await page.click('#next');
  const p = await project(page);
  expect(p.year).toBe(2028);
  expect(p.plantings.filter((q) => q.year === 2027)).toHaveLength(first);
  expect(p.plantings.some((q) => q.year === 2028)).toBe(true);
  await page.click('#prev');
  await expect(page.locator('#year')).toHaveText('2027');
});
test('another place gives other dates, and the change can be undone', async ({ page }) => {
  await start(page);
  const text = await page.locator('.side').innerText();
  await page.click('#settings');
  await page.selectOption('dialog [name=station]', 'se-umea');
  await page.click('dialog button[value=ok]');
  await expect(page.locator('.side')).toContainText('Umeå');
  expect(await page.locator('.side').innerText()).not.toBe(text);
  await page.click('#undo');
  await expect(page.locator('.side')).toContainText('De Bilt');
});
test('save, open and share', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await start(page);
  await page.fill('#name', 'Proef & tuin'); await page.keyboard.press('Tab');
  const dl = page.waitForEvent('download');
  await menu(page, '#save');
  const file = await dl, saved = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  expect(file.suggestedFilename()).toBe('proef-tuin-2027.json');
  await page.click('#share');
  await expect(page.locator('#toast')).toContainText('Link copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.locator('#fileOpen').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"no":1}') });
  await expect(page.locator('#toast')).toContainText('not a garden plan');
  await page.locator('#fileOpen').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });
  await expect.poll(async () => (await project(page)).name).toBe('Proef & tuin');
  await page.goto('about:blank'); await page.goto(link);
  await page.locator('#canvas .planting').first().waitFor();
  const shared = await project(page);
  expect(shared.id).not.toBe(saved.id);
  expect(shared.plantings).toHaveLength(saved.plantings.length);
});
test('several gardens', async ({ page }) => {
  await start(page);
  const one = (await project(page)).id;
  await page.click('#gardens'); await page.click('dialog [value=new]');
  await page.check('dialog [value=empty]'); await page.fill('dialog [name=name]', 'Second'); await page.click('dialog [value=ok]');
  await expect(page.locator('#name')).toHaveValue('Second');
  await page.click('#gardens'); await page.click(`dialog [value="open:${one}"]`);
  await expect.poll(async () => (await project(page)).id).toBe(one);
});
test('change the language while working', async ({ page }) => {
  await start(page);
  await menu(page, '#lang [data-lang=nl]'); await expect(page.locator('#nav')).toContainText('Gewassen');
  await page.click('#lang [data-lang=sv]'); await expect(page.locator('#nav')).toContainText('Grödor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
  await page.goto('?'); await expect(page.locator('#nav')).toContainText('Grödor');
});
test('a picture underneath', async ({ page }) => {
  await start(page, { template: 'empty' });
  await page.locator('#filePicture').setInputFiles('app/icons/icon-512.png');
  await expect(page.locator('#canvas image')).toHaveCount(1);
  await expect.poll(async () => (await project(page)).background.src).toMatch(/^data:image\//);
});
test('forecast: only when asked, only the position of the station', async ({ page }) => {
  page.allow = ['api.open-meteo.com'];
  const urls = [], days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2027, 4, 5 + i)).toISOString().slice(0, 10));
  await page.route('https://api.open-meteo.com/**', (r) => { urls.push(r.request().url()); return r.fulfill({ json: { daily: { time: days, temperature_2m_max: days.map(() => 14), temperature_2m_min: days.map((_, i) => (i === 9 ? -1.5 : 6)), precipitation_sum: days.map(() => 2) } } }); });
  await start(page);
  await go(page, 'tasks');
  expect(urls).toHaveLength(0);
  await page.click('[data-act=weatherOn]');
  await expect(page.locator('.weather .days > div')).toHaveCount(7);
  await expect(page.locator('.weather')).toContainText('Frost risk on Fri 14 May (-1.5 °C)');
  await expect(page.locator('.card.water')).toContainText('14 mm');
  expect(new URL(urls[0]).searchParams.get('latitude')).toBe('52.1');
});
test('print: plan, calendar, jobs and shopping list', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { window.printed = true; }; });
  await start(page);
  await menu(page, '#printBtn');
  await page.emulateMedia({ media: 'print' });
  expect(await page.evaluate(() => window.printed)).toBe(true);
  await expect(page.locator('#print .printplan')).toBeVisible();
  await expect(page.locator('#print > section')).toHaveCount(5);
  await expect(page.locator('#nav')).toBeHidden();
});
test('a damaged store or link does not lock the app', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('mp.current', 'g1'); localStorage.setItem('mp.garden.g1', '[1,2'); } });
  await page.goto('#p=notalink');
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toBeVisible();
});
test('works without a network after the first visit', async ({ page, context }) => {
  await start(page, { lang: 'nl' });
  await page.goto('?lang=nl&offline=1'); // on localhost only when asked
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#nav')).toContainText('Gewassen');
  await expect(page.locator('#canvas .planting').first()).toBeVisible();
});
test('recipes: from the store, cooked and taken out', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.__app.store.commit((p) => { p.pantry.push({ id: 'k1', crop: 'pumpkin', method: 'dry_store', date: '2026-10-20', kg: 2, until: '2027-05-25' }); }));
  await go(page, 'recipes');
  await expect(page.locator('.recipe').first()).toContainText('uses up');
  await page.click('[data-id=pumpkin-soup]');
  await expect(page.locator('dialog[open]')).toContainText('600 g');
  await page.click('dialog [value=cook]');
  await expect.poll(async () => (await project(page)).pantry[0].used).toBe(0.6);
  await page.selectOption('[data-set=cookMonth]', '8');
  await expect(page.locator('#view')).toContainText('Ratatouille');
  await page.selectOption('[data-set=diet]', 'vegan');
  await expect.poll(async () => (await project(page)).settings.diet).toBe('vegan');
});
test('recipes, winter store and diary say in which bed', async ({ page }) => {
  await start(page, { template: 'greenhouse' });
  await go(page, 'recipes'); await page.selectOption('[data-set=cookMonth]', '8');
  await expect(page.locator('.recipe small').filter({ hasText: /^[BFC]\d/ }).first()).toBeVisible();
  await page.locator('.recipe').filter({ has: page.locator('small', { hasText: /^[BFC]\d/ }) }).first().click();
  const link = page.locator('dialog [data-act=show]').first(), id = await link.getAttribute('data-id'), code = await link.textContent();
  await link.click();
  await expect(page.locator('dialog[open]')).toHaveCount(0); await expect(page.locator('#canvas .plot')).toBeVisible();
  expect(await page.evaluate(() => window.__app.store.selected)).toBe(id);
  const p = await project(page), bed = p.objects.find((o) => o.id === p.plantings.find((x) => x.id === id).bed);
  expect(bed.code).toBe(code);
  await go(page, 'pantry'); await expect(page.locator('.keep [data-act=show]').first()).toHaveText(/^[BFC]\d/);
  await go(page, 'diary'); await page.selectOption('.logform [name=crop]', 'tomato'); await page.selectOption('.logform [name=bed]', bed.id); await page.fill('.logform [name=kg]', '1'); await page.click('.logform .primary');
  await expect(page.locator('.log [data-act=show]')).toHaveText(code);
});
test('Enter in a dialog saves instead of cancelling', async ({ page }) => {
  await start(page);
  await go(page, 'pantry');
  await page.click('.grouphead [data-act=store]');
  await page.selectOption('dialog [name=crop]', 'carrot');
  await page.fill('dialog [name=kg]', '3');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await project(page)).pantry.length).toBe(1);
});
test('a backup of the open garden opens as a copy; another tab does not undo changes', async ({ page, context }) => {
  await start(page);
  const old = await project(page);
  await page.fill('#name', 'Newer'); await page.keyboard.press('Tab');
  await page.setInputFiles('#fileOpen', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) });
  await expect.poll(async () => (await project(page)).id).not.toBe(old.id);
  expect(await page.evaluate((id) => JSON.parse(localStorage.getItem(`mp.garden.${id}`)).name, old.id)).toBe('Newer');
  const other = await context.newPage();
  await other.goto('?lang=en'); await other.locator('#canvas .plot').waitFor();
  await other.fill('#name', 'From the other tab'); await other.keyboard.press('Tab');
  await expect(page.locator('#name')).toHaveValue('From the other tab');
});
test('numbers of beds, and a drawn tree becomes a fruit tree', async ({ page }) => {
  await start(page);
  await page.click('.modes [data-mode=plan]');
  await expect(page.locator('#canvas .code').first()).toBeVisible();
  await unfold(page, 'Number the beds');
  await page.fill('#codeLetter', 'F'); await page.click('[data-act=numberBeds]');
  const n = (await project(page)).objects.filter((o) => o.code).map((o) => o.code);
  expect(new Set(n)).toEqual(new Set(n.map((_, i) => `F${i + 1}`)));
  await page.evaluate(() => window.__app.store.commit((p) => { p.objects.push({ id: 'tr', type: 'tree', x: 10, y: 8, w: 3, h: 3, rot: 0, height: 5 }); }));
  await page.evaluate(() => window.__app.store.select('tr'));
  await page.selectOption('[data-set=fruitTree]', 'apple');
  await page.fill('[data-set="o.year"]', '2015'); await page.keyboard.press('Tab');
  const p = await project(page);
  expect(p.objects.some((o) => o.id === 'tr')).toBe(false);
  expect(p.plantings.at(-1)).toMatchObject({ crop: 'apple', year: 2015 });
  await expect(page.locator('#sideBody')).toContainText('First harvest');
});
test('we do not eat this: beans leave the wish list, peas come instead, and can return', async ({ page }) => {
  await start(page, { template: 'homestead', station: 'se-karlstad' });
  await go(page, 'self');
  await page.selectOption('[data-set=avoid]', '@beans');
  await expect(page.locator('.chips li')).toHaveCount(4);
  await expect(page.locator('.swaps')).toContainText('Dry bean → Dry field pea');
  const p = await project(page);
  expect(p.wishes.some((w) => /bean/.test(w.crop))).toBe(false);
  await page.click('[data-act=useWishes]'); await page.click('[data-act=suggest]');
  await expect.poll(async () => (await project(page)).plantings.some((q) => /bean/.test(q.crop))).toBe(false);
  await go(page, 'recipes'); await expect(page.locator('#view')).toContainText('With an allergy');
  await go(page, 'self'); await page.locator('[data-act=eatAgain]').first().click();
  await expect(page.locator('.chips li')).toHaveCount(3);
});
test('removed by mistake: “Undo” in the message brings it back', async ({ page }) => {
  await start(page);
  const id = await page.evaluate(() => { const s = window.__app.store, o = s.project.objects[0]; s.select(o.id); return o.id; }), has = async () => (await project(page)).objects.some((o) => o.id === id);
  await page.keyboard.press('Delete'); expect(await has()).toBe(true); await page.click('.modes [data-mode=plan]');
  await page.locator('.actbar [data-act=remove]').click(); expect(await has()).toBe(false);
  await page.click('#toast button'); expect(await has()).toBe(true); await expect(page.locator('#toast button')).toBeHidden();
});
test('on a phone: draw from the tools, the panel opens and closes, every screen is within reach', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 }); await start(page, { template: 'empty' });
  await expect(page.locator('.sidebody')).toBeHidden(); await expect(page.locator('.tools')).toBeHidden();
  await page.click('[data-act=toolsOpen]'); await page.click('[data-tool=bed]'); await expect(page.locator('.tools')).toBeHidden(); await expect(page.locator('.drawhint')).toContainText('Bed');
  await drag(page, [3, 3], [4.2, 6]); await expect.poll(async () => (await project(page)).objects).toHaveLength(1);
  await expect(page.locator('#tab-sel')).toHaveText('Bed B1'); await expect(page.locator('.drawhint')).toBeEmpty();
  await page.click('#tab-sel'); await expect(page.locator('.sidebody')).toBeVisible(); await page.click('.grip'); await expect(page.locator('.sidebody')).toBeHidden();
  await go(page, 'self'); await expect(page.locator('h1')).toHaveText('Self-sufficiency'); await expect(page.locator('#more')).toBeHidden();
});

test('a bed dragged out of the tools lines up with the one beside it; the bar at it copies, turns and deletes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a mouse');
  await start(page, { template: 'empty' });
  await page.click('[data-act=tool][data-tool=bed]'); await drag(page, [2, 2], [3.2, 6]);
  const tool = await page.locator('[data-tool=bed]').boundingBox(), to = await at(page, 4.41, 4.04);
  await page.mouse.move(tool.x + 20, tool.y + 20); await page.mouse.down(); await page.mouse.move(to.x - 40, to.y - 30); await page.mouse.move(to.x, to.y);
  await expect(page.locator('.guides .line').first()).toBeAttached(); await expect(page.locator('.guides text').first()).toContainText('m');
  await page.mouse.up();
  let [a, b] = (await project(page)).objects;
  expect(b.y).toBe(a.y); // lined up, middle with middle
  await expect(page.locator('.guides')).toHaveCount(0);
  const bar = page.locator('.actbar'); await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Quarter turn' }).click(); await expect.poll(async () => (await project(page)).objects[1].rot).toBe(90);
  await bar.getByRole('button', { name: 'Duplicate' }).click(); await expect.poll(async () => (await project(page)).objects).toHaveLength(3);
  await bar.getByRole('button', { name: 'Delete' }).click(); await expect.poll(async () => (await project(page)).objects).toHaveLength(2);
  await page.locator('#toast button').click(); await expect.poll(async () => (await project(page)).objects).toHaveLength(3);
  // nothing selected: no bar
  await page.locator('#canvas').focus(); await page.keyboard.press('Escape'); await expect(bar).toBeHidden();
});
test('something wrong with a plant: from what you see to the causes, and into the diary', async ({ page }) => {
  await start(page); await go(page, 'tasks');
  await page.click('[data-act=ailment]');
  const d = page.locator('#dlg'), item = (id) => d.locator(`[data-ailment=${id}]`);
  await expect(item('bitter')).toBeVisible();
  await d.locator('[name=crop]').selectOption('tomato');
  await expect(item('bitter')).toHaveCount(0);
  await item('curled').locator('summary').first().click();
  await expect(item('curled').locator('.causes > li')).toHaveCount(4);
  await d.locator('[name=crop]').selectOption('courgette');
  await expect(item('curled').locator('.causes > li')).toHaveCount(3); // still open, without what only tomatoes have
  await item('bitter').locator('summary').click(); await expect(item('bitter')).toContainText('not even cooked');
  await expect(item('curled')).not.toHaveAttribute('open', '');
  await item('bitter').getByRole('button', { name: 'Write in the diary' }).click();
  await expect(d.locator('[name=text]')).toHaveValue(/Bitter courgette/); await d.locator('[value=ok]').click();
  await expect.poll(async () => (await project(page)).journal.at(-1)).toMatchObject({ type: 'pest', crop: 'courgette' });
});
