import { test as base, expect } from '@playwright/test';

/** Every test fails on a console error, a page error, a request to another host or a text without a translation. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const bad = [];
    page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
    page.on('pageerror', (e) => bad.push(e.stack));
    page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && u.hostname !== '127.0.0.1' && !page.allow?.includes(u.hostname)) bad.push(`request to ${u.hostname}`); });
    await page.clock.setFixedTime(new Date('2027-05-12T10:00:00+02:00'));
    await use(page);
    expect(bad).toEqual([]);
    expect(await page.evaluate(() => window.__app?.missing() ?? [])).toEqual([]);
  },
});
export { expect };

/** Open the app with a new garden from a template. */
export async function start(page, { template = 'kitchen', station = 'nl-de-bilt', lang = 'en', hash = '' } = {}) {
  await page.goto(`?lang=${lang}${hash}`);
  await page.locator('dialog[open]').waitFor();
  await page.selectOption('[name=station]', station);
  await page.check(`[value=${template}]`);
  await page.click('button[value=ok]');
  await page.locator('#canvas .plot').waitFor();
}
export async function go(page, view) {
  if (!await page.locator(`#nav [data-to=${view}]`).isVisible()) await page.click('#nav [popovertarget=more]'); // on a phone
  await page.click(`#nav [data-to=${view}]`);
}
/** Press something in the menu at the top right. */
export async function menu(page, selector) { await page.click('#menuBtn'); await page.click(`#menu ${selector}`); }
/** Open a folded part of the panel. */
export const unfold = (page, text) => page.locator('#sideBody details:not([open]) > summary', { hasText: text }).click();
export const project = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__app.store.project)));
/** Position on the page of a point in the garden, in metres. */
export const at = (page, x, y) => page.evaluate(([a, b]) => { const c = window.__canvas, r = c.svg.getBoundingClientRect(); return { x: r.left + (a - c.view.x) * c.view.k, y: r.top + (b - c.view.y) * c.view.k }; }, [x, y]);
export async function drag(page, from, to) {
  const a = await at(page, ...from), b = await at(page, ...to);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2); await page.mouse.move(b.x, b.y); await page.mouse.up();
}
