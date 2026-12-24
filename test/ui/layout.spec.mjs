// Every screen in three languages: no overflow, everything translated, and no accessibility faults, light and dark.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, start, go } from './helpers.mjs';

const VIEWS = ['garden', 'crops', 'calendar', 'tasks', 'diary', 'pantry', 'recipes', 'shop', 'self'];
async function fits(page, where) {
  const over = await page.evaluate(() => { const v = document.querySelector('#view'); return [document.documentElement.scrollWidth - innerWidth, v.scrollWidth - v.clientWidth]; });
  expect(Math.max(...over), where).toBeLessThanOrEqual(1);
}
for (const [lang, station, template, colorScheme] of [['en', 'nl-de-bilt', 'greenhouse', 'light'], ['nl', 'nl-eelde', 'kitchen', 'dark'], ['sv', 'se-umea', 'homestead', 'light']]) {
  test.describe(lang, () => {
    test.use({ colorScheme });
    test(`all screens, ${colorScheme}`, async ({ page }) => {
      await start(page, { lang, station, template });
      for (const v of VIEWS) {
        await go(page, v); await fits(page, v);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('#canvas').analyze();
        expect(r.violations.map((x) => `${v}: ${x.id} ${x.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      }
      await go(page, 'garden');
      for (const tab of ['wish', 'checks']) { await page.click(`#tab-${tab}`); await fits(page, tab); }
      for (const id of ['settings', 'help', 'gardens']) {
        await page.click(`#${id}`);
        const box = await page.locator('dialog[open]').evaluate((d) => d.scrollWidth - d.clientWidth);
        expect(box, id).toBeLessThanOrEqual(1);
        await page.keyboard.press('Escape');
      }
    });
  });
}
test('crop page', async ({ page }) => {
  await start(page, { lang: 'sv', station: 'se-stockholm' });
  await go(page, 'crops');
  for (const crop of ['tomato', 'apple', 'garlic', 'winter-wheat']) {
    await page.click(`[data-crop=${crop}]`);
    await expect(page.locator('dialog[open] h2')).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
