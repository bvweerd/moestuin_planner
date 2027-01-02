import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { start } from './helpers.mjs';

test.setTimeout(90_000); // the model is made on the processor, as in garden3d.spec

const open3d = async (page) => { await page.click('[data-act=threeD]'); await expect(page.locator('#canvas3d')).toBeVisible({ timeout: 30_000 }); };
test('augmented reality: a device that cannot do it says which can', async ({ page }) => {
  await start(page); await open3d(page); await page.waitForTimeout(300);
  await page.click('[data-act=ar]'); await expect(page.locator('.tell')).toContainText('Android: Chrome'); await page.click('.tell .primary'); await expect(page.locator('.tell')).toHaveCount(0);
});
test('augmented reality on an iPhone: a model of the garden, on the table or in true size', async ({ page }) => {
  await page.addInitScript(() => { const old = DOMTokenList.prototype.supports; DOMTokenList.prototype.supports = function (x) { return x === 'ar' || old.call(this, x); }; });
  await start(page); await open3d(page);
  await page.click('[data-act=ar]');
  for (const size of ['0.8', '0']) {
    await page.click(`dialog [data-size="${size}"]`);
    const link = page.locator('dialog a[rel=ar]'); await expect(link).toHaveAttribute('href', new RegExp(`^blob:.*allowsContentScaling=${size === '0' ? 0 : 1}$`), { timeout: 20_000 });
    await expect(link.locator('> img:first-child')).toHaveCount(1); // without an image as first child Quick Look does not open
    const [got] = await Promise.all([page.waitForEvent('download'), link.click()]), file = fs.readFileSync(await got.path());
    expect(file.subarray(0, 2).toString()).toBe('PK'); expect(file.includes('def Mesh')).toBe(true); expect(file.length).toBeLessThan(60e6);
    if (process.env.USDZ) fs.writeFileSync(`${process.env.USDZ}-${size}.usdz`, file);
    await page.evaluate(() => document.querySelector('dialog .armodel').replaceChildren());
  }
});

test('augmented reality on Android: put down, moved, lined up by a bed, on the table, and away again', async ({ page }) => {
  await page.addInitScript({ path: 'tools/fakexr.js' });
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page); await open3d(page);
  const panel = page.locator('#ar'), fake = (f) => page.evaluate(f), tap = async () => { await page.waitForTimeout(300); await fake(() => window.fakeXr.tap()); };
  await page.click('[data-act=ar]');
  await expect(panel.locator('p[role=status]')).toContainText(/Tap|tap/, { timeout: 15_000 });
  await tap(); await expect(panel.getByRole('button', { name: 'Line up exactly' })).toBeVisible();
  await fake(() => window.fakeXr.drag([[0, -4]], [[1, -5]])); await panel.getByRole('button', { name: 'Undo' }).click();
  await panel.getByRole('button', { name: 'Line up exactly' }).click(); await panel.locator('.arpick button').first().click();
  await expect(panel).toContainText('Aim at corner 1'); await tap(); await expect(panel).toContainText('aim at corner 2');
  await fake(() => { window.fakeXr.aim = [3, -4]; }); await tap(); await expect(panel.getByRole('button', { name: 'Place again' })).toBeVisible();
  await panel.getByRole('button', { name: 'On the table' }).click(); await tap(); await expect(panel.getByRole('button', { name: 'Larger' })).toBeVisible();
  await panel.getByRole('button', { name: 'Stop' }).click(); await expect(panel).toHaveCount(0);
});
