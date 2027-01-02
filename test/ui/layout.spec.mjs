// Every screen in three languages: no overflow, everything translated, and no accessibility faults, light and dark.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, start, go, menu } from './helpers.mjs';

test.setTimeout(60_000); // all screens in one test, with axe on each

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
      await page.evaluate(() => window.__app.store.commit((p) => { p.animals.push({ id: 'a1', kind: 'hen', count: 4 }, { id: 'a2', kind: 'goat', count: 2 }); p.varieties.push({ id: 'v1', crop: p.wishes[0].crop, name: 'Früh und lang', shift: -8 }); p.jobs.push({ id: 't1', title: 'Turn the heap', date: `${p.year}-05-12`, every: 'week' }); p.recipes.push({ id: 'r1', name: 'Soup', kind: 'soup', garden: [{ any: ['onion'], g: 50 }] }); const b = p.objects.find((o) => o.code); p.plantings.push({ id: 'p1', crop: 'carrot', bed: b.id, year: p.year - 1, x: 0, y: 0, w: 1, h: 1 }); p.journal.push({ id: 'j1', date: `${p.year - 1}-09-01`, type: 'harvest', crop: 'carrot', kg: 2 }); }));
      await expect(page.locator('#toast')).toBeHidden({ timeout: 10_000 }); // while it fades, its contrast is measured wrong
      for (const v of VIEWS) {
        await go(page, v); await fits(page, v);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('#canvas').analyze();
        expect(r.violations.map((x) => `${v}: ${x.id} ${x.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      }
      await go(page, 'garden');
      for (const tab of ['wish', 'checks']) { await page.click(`#tab-${tab}`); await fits(page, tab); }
      for (const [v, act] of [['crops', 'ownCrop'], ['tasks', 'ownJob'], ['tasks', 'ailment'], ['recipes', 'ownRecipe']]) {
        await go(page, v); await page.locator(`[data-act=${act}]`).first().click();
        const box = await page.locator('dialog[open]').evaluate((d) => d.scrollWidth - d.clientWidth);
        expect(box, act).toBeLessThanOrEqual(1);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('dialog').analyze(); expect(r.violations.map((x) => `${act}: ${x.id}`)).toEqual([]);
        await page.keyboard.press('Escape');
      }
      const phone = page.viewportSize().width < 900;
      for (const id of ['settings', 'help', 'gardens']) {
        if (id === 'gardens' || (id === 'settings' && !phone)) await page.click(`#${id}`); else await menu(page, id === 'help' ? '#help' : '[data-for=settings]');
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
test('a narrow phone with a wide font: no page is wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 720 }); await start(page, { lang: 'sv', station: 'se-umea', template: 'homestead' });
  await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
  for (const v of VIEWS) { await go(page, v); await fits(page, v); }
});
for (const colorScheme of ['light', 'dark']) {
  test.describe(`pages for search engines, ${colorScheme}`, () => {
    test.use({ colorScheme });
    test('fit the screen, are accessible and lead to the app', async ({ page }) => {
      for (const p of ['', 'nl/', 'nl/tomaten/', 'sv/sa-i-maj/', 'en/kale/']) {
        await page.goto(`../${p}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(1);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        expect(r.violations.map((x) => `${p}: ${x.id} ${x.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`)).toEqual([]);
      }
      await page.goto('../nl/tomaten/');
      await page.click('main .button');
      await expect(page).toHaveURL(/app\/\?lang=nl#crops$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    });
  });
}
