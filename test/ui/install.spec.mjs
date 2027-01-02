import { test, expect, start, menu } from './helpers.mjs';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
/** What Chrome does when the app can be installed. */
const offer = (page) => page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.prompted = (window.prompted ?? 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(e); });

test('install: on a computer only when the browser offers it, and its own window opens', async ({ page }) => {
  await start(page); await page.click('#menuBtn'); await expect(page.locator('#help')).toBeVisible(); await expect(page.locator('#install')).toBeHidden();
  await offer(page); await expect(page.locator('#install')).toBeVisible();
  await page.click('#install'); expect(await page.evaluate(() => window.prompted)).toBe(1);
  await page.click('#menuBtn'); await expect(page.locator('#install')).toBeHidden(); // used, until the browser offers it again
});
for (const [name, userAgent, text] of [['Android', ANDROID, 'Install app'], ['iPhone', IPHONE, 'Save your plan as a file first']]) test.describe(name, () => {
  test.use({ userAgent, viewport: { width: 375, height: 812 } });
  test('install: always in the menu, with the way to do it', async ({ page }) => {
    await start(page); await menu(page, '#install');
    await expect(page.locator('.tell')).toContainText(text); await page.click('.tell .primary');
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled'))); await page.click('#menuBtn'); await expect(page.locator('#install')).toBeHidden();
  });
  test('install: not inside the installed app', async ({ page }) => {
    await page.addInitScript(() => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => (q.includes('standalone') ? real('all') : real(q)); });
    await start(page); await page.click('#menuBtn'); await expect(page.locator('#help')).toBeVisible(); await expect(page.locator('#install')).toBeHidden();
  });
});
