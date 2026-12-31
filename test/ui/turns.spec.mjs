// Watering written down, what things cost, and sowing in turns.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, start, go, project, unfold } from './helpers.mjs';

const fits = async (page) => expect(await page.evaluate(() => { const v = document.querySelector('#view'); return Math.max(document.documentElement.scrollWidth - innerWidth, v.scrollWidth - v.clientWidth); })).toBeLessThanOrEqual(1);
const clean = async (page, on) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include(on).analyze()).violations.map((x) => `${x.id} ${x.nodes[0].target}`)).toEqual([]);
/** One bed of 1.2 × 5 m with lettuce at the top, selected. */
async function lettuce(page, over = {}) {
  await start(page, { template: 'empty', ...over });
  await page.evaluate(() => { const { store } = window.__app; store.commit((p) => { p.objects.push({ id: 'b1', type: 'bed', x: 2, y: 4, w: 1.2, h: 5, rot: 0 }); p.plantings.push({ id: 'p1', crop: 'lettuce', bed: 'b1', year: p.year, x: 0, y: 0, w: 1.2, h: 1, method: 'direct', start: `${p.year}-04-25`, pinned: true }); }); });
}

test('watering: written down as given, taken off the advice, and undone', async ({ page }) => {
  await start(page); await go(page, 'tasks'); const card = page.locator('.card.water'), rows = card.locator('tr'); await card.locator('summary').click();
  const n = await card.locator('[data-act=watered]').count(), first = card.locator('[data-act=watered]').first(), bed = await first.getAttribute('data-bed'), litres = Number(await first.getAttribute('data-litres')); expect(n).toBeGreaterThan(1);
  await first.click(); await expect(card.locator('table')).toBeVisible(); await expect(card.locator('[data-act=watered]')).toHaveCount(n - 1);
  expect((await project(page)).journal).toMatchObject([{ type: 'water', bed, litres, date: '2027-05-12' }]);
  await expect(rows.last()).toContainText(`${litres} of ${litres} l given`); await expect(rows.last()).toContainText('Enough'); await expect(card.locator('summary')).toContainText(`${litres} litres given in the last 7 days`); await expect(card.locator('[data-act=watered]').first()).toBeFocused();
  await page.locator('#toast button').click(); await expect(card.locator('[data-act=watered]')).toHaveCount(n); expect((await project(page)).journal).toEqual([]); await expect(card.locator('table')).toBeVisible();
  for (let i = n; i > 0; i--) { await card.locator('[data-act=watered]').first().click(); await expect(card.locator('[data-act=watered]')).toHaveCount(i - 1); }
  await expect(card.locator('summary')).toContainText('everything has been given'); await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 }); await clean(page, '.card.water');
});
test('watering in the diary: with litres, at the bed too; without litres nothing is taken off', async ({ page }) => {
  await start(page); await go(page, 'diary'); await expect(page.locator('[name=litres]')).toHaveCount(0); await page.click('[data-act=logType][data-type=water]');
  const b1 = (await project(page)).objects.find((o) => o.code === 'B1').id; await page.selectOption('[name=bed]', b1); await page.fill('[name=litres]', '7,5'); await page.click('.logform .primary');
  await expect(page.locator('.log')).toContainText('7.5 l'); await page.click('.logform .primary'); await expect(page.locator('.log li')).toHaveCount(2); expect((await project(page)).journal[1]).not.toHaveProperty('litres');
  await go(page, 'tasks'); await page.locator('.card.water summary').click(); const row = page.locator('.card.water tr', { hasText: 'Bed B1' }); await expect(row).toContainText('8 of'); await expect(row).toContainText('watered on 12 May, amount not known');
  await go(page, 'garden'); await page.evaluate((id) => window.__app.store.select(id), b1); await page.click('#sideBody [data-type=note]'); const field = page.locator('dialog [name=litres]'); await expect(field).toBeHidden();
  await page.selectOption('dialog [name=type]', 'water'); await field.fill('5'); await page.selectOption('dialog [name=type]', 'work'); await expect(field).toBeHidden(); await page.selectOption('dialog [name=type]', 'water'); await page.click('dialog .primary');
  await expect.poll(async () => (await project(page)).journal[2]).toMatchObject({ type: 'water', bed: b1, litres: 5 }); await unfold(page, 'Looking back'); await expect(page.locator('.back-then .log')).toContainText('7.5 l');
});
test('shopping: what was paid is added up, stays when the plan grows, and is not printed', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; }); await start(page); await go(page, 'shop'); await expect(page.locator('[data-set=paid], .cost')).toHaveCount(0);
  const box = page.locator('.shop [data-set=bought]').first(), key = await box.getAttribute('data-key'), paid = page.locator(`#view [data-set=paid][data-id="${key}"]`), tick = page.locator(`#view [data-set=bought][data-key="${key}"]`); await box.click();
  await paid.fill('12.5'); await page.keyboard.press('Tab'); await expect(page.locator('.cost')).toContainText('Paid in 2027: €12.50'); await expect.poll(async () => (await project(page)).bought[0].paid).toBe(12.5);
  await page.evaluate((id) => window.__app.store.commit((p) => { for (const q of p.plantings) if (q.crop === id) q.h *= 2; }), key.split('|')[1]); await expect(tick).not.toBeChecked(); await expect(paid).toHaveValue('12.5');
  await tick.click(); await expect(tick).toBeChecked(); await expect(paid).toHaveValue('12.5'); await clean(page, '.shop');
  await page.reload(); await expect(page.locator('.cost')).toContainText('€12.50'); await page.click('#menuBtn'); await page.click('#menu #printBtn'); await expect(page.locator('#print .shop').first()).toBeAttached(); await expect(page.locator('#print :is([data-set=paid], .cost)')).toHaveCount(0);
  await tick.click(); await expect(page.locator('.cost')).toHaveCount(0); await page.locator('#toast button').click(); await expect(page.locator('.cost')).toContainText('€12.50');
});
test('shopping in Sweden, on a narrow phone: kronor', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 720 }); await start(page, { lang: 'sv', station: 'se-umea' }); await go(page, 'shop'); await page.locator('.shop [data-set=bought]').first().click();
  await page.locator('[data-set=paid]').fill('1234.5'); await page.keyboard.press('Tab'); await expect(page.locator('.cost')).toContainText(/1\s234,50\skr/); await fits(page);
  await go(page, 'tasks'); await page.locator('.card.water summary').click(); await page.locator('[data-act=watered]').first().click(); await fits(page);
});
test('sow in turns: the later sowings stand in the same bed, and Undo takes them away', async ({ page }) => {
  await lettuce(page); await page.evaluate(() => window.__app.store.select('p1')); await unfold(page, 'Sow in turns'); await expect(page.locator('#turnDays')).toHaveValue('21'); await expect(page.locator('#turnTimes')).toHaveValue('3');
  await page.click('[data-act=turns]'); await expect(page.locator('#toast')).toContainText('2 sowings added.'); let p = await project(page);
  expect(p.plantings.slice(1)).toMatchObject([{ crop: 'lettuce', bed: 'b1', method: 'direct', start: '2027-05-16', pinned: true, y: 1, h: 1, w: 1.2 }, { start: '2027-06-06', pinned: true, y: 2, h: 1 }]);
  await expect(page.locator('#canvas .planting')).toHaveCount(3); await page.locator('#toast button').click(); await expect.poll(async () => (await project(page)).plantings.length).toBe(1);
  await page.fill('#turnDays', '35'); await page.fill('#turnTimes', '8'); await page.click('[data-act=turns]'); await expect(page.locator('#toast')).toContainText('too late to ripen'); p = await project(page); expect(p.plantings.length).toBeGreaterThan(2); expect(p.plantings.length).toBeLessThan(8);
  await expect(page.locator('#turnDays')).toHaveValue('35'); await page.click('[data-act=turns]'); await expect(page.locator('#toast')).toContainText('No sowing added.'); expect((await project(page)).plantings).toEqual(p.plantings);
});
test('sow in turns: not while looking, and not for what is sown once', async ({ page }) => {
  await lettuce(page, { lang: 'nl' }); await page.evaluate(() => { const { store } = window.__app; store.commit((p) => p.plantings.push({ id: 'p2', crop: 'strawberry', bed: 'b1', year: p.year, x: 0, y: 3, w: 1.2, h: 1, method: 'bought', pinned: true })); store.select('p1'); });
  await expect(page.locator('.turns')).toHaveCount(1); await page.evaluate(() => window.__app.store.select('p2')); await expect(page.locator('#sideBody h2')).toContainText('Aardbei'); await expect(page.locator('.turns')).toHaveCount(0);
  await page.evaluate(() => window.__app.store.select('p1')); await page.locator('.turns summary').click(); await clean(page, '.turns'); await page.click('.modes [data-mode=look]'); await expect(page.locator('.turns')).toHaveCount(0);
});
test('an amount with a comma stays that amount, whatever language the browser has', async ({ page }) => {
  await start(page, { lang: 'nl' }); await go(page, 'shop'); await page.locator('.shop [data-set=bought]').first().click();
  const paid = page.locator('[data-set=paid]').first(); await paid.click(); await paid.pressSequentially('12,50'); await page.keyboard.press('Tab');
  await expect.poll(async () => (await project(page)).bought[0].paid).toBe(12.5); await expect(paid).toHaveValue('12,5');
  await paid.fill('twaalf'); await page.keyboard.press('Tab'); await expect(page.locator('#toast')).toContainText('12,50'); expect((await project(page)).bought[0].paid).toBe(12.5);
  await go(page, 'diary'); await page.selectOption('.logform [name=crop]', 'carrot'); await page.locator('.logform [name=kg]').pressSequentially('2,5'); await page.click('.logform .primary');
  await expect.poll(async () => (await project(page)).journal.at(-1)?.kg).toBe(2.5);
});
