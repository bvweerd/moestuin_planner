import { test, expect, start, project } from './helpers.mjs';

// CI draws WebGL on the processor: a smaller picture is quicker, and the limit leaves room for a busy machine.
test.use({ viewport: { width: 1000, height: 640 } });
test.setTimeout(90_000);

const plants = (page) => page.locator('#canvas3d').getAttribute('data-plants').then(Number);
const colours = (page) => page.evaluate(async () => { // the number of different colours in the picture: is there something to see?
  const v = window.__view3d; v.renderer.render(v.scene, v.camera);
  const c = document.createElement('canvas'); c.width = 80; c.height = 60; const x = c.getContext('2d'); x.drawImage(v.dom, 0, 0, 80, 60);
  return new Set(new Uint32Array(x.getImageData(0, 0, 80, 60).data.buffer)).size;
});
test('3D: plants through the year, sun, select, back to the plan', async ({ page }) => {
  await start(page, { template: 'greenhouse' });
  await page.click('[data-act=threeD]');
  await expect(page.locator('#canvas3d')).toBeVisible({ timeout: 30_000 }); // three.js and the first picture, drawn on the processor
  expect(await plants(page)).toBeGreaterThan(300); expect(await colours(page)).toBeGreaterThan(200);
  const july = await plants(page);
  await page.locator('[data-live=doy]').fill('15'); await expect(page.locator('#doyText')).toContainText('15');
  expect(await plants(page)).toBeLessThan(july);
  await page.locator('[data-live=doy]').fill('200'); await page.locator('[data-live=hour]').fill('20.5'); await expect(page.locator('#hourText')).toHaveText('20:30');

  // click on the greenhouse bed in the picture, found by its place in the garden
  const bed = (await project(page)).objects.find((o) => o.code === 'F1');
  const at = await page.evaluate((o) => { const v = window.__view3d, q = v.controls.target.clone().set(o.x, 0.3, o.y).project(v.camera), r = v.dom.getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; }, bed);
  await page.mouse.click(...at);
  const picked = await page.evaluate(() => { const s = window.__app.store; return s.find(s.selected); });
  expect(picked.bed ?? picked.id).toBe(bed.id);

  await page.locator('[data-act=playYear]').click(); const before = await page.locator('#doyText').textContent();
  await expect(page.locator('#doyText')).not.toHaveText(before);
  await page.locator('[data-act=playYear]').click();
  const eye = () => page.evaluate(() => window.__view3d.camera.position.toArray().map((v) => v.toFixed(2)).join());
  await page.locator('#canvas3d').focus(); const stood = await eye(); await page.keyboard.press('ArrowLeft'); const turned = await eye(); await page.keyboard.press('+');
  expect(turned).not.toBe(stood); expect(await eye()).not.toBe(turned);
  await page.click('[data-act=threeD]');
  await expect(page.locator('#canvas .plot')).toBeVisible(); await expect(page.locator('#doyText')).toHaveText('2027');
  await page.click('[data-act=threeD]'); await page.click('.modes [data-mode=plan]'); await page.click('[data-tool=bed]'); // drawing is done on the plan
  await expect(page.locator('#canvas .plot')).toBeVisible(); await expect(page.locator('#canvas3d')).toHaveCount(0);
});
test('3D: walk, movement on and off, a picture, a house in the way', async ({ page }) => {
  await start(page, { template: 'greenhouse' }); await page.click('[data-act=threeD]');
  await expect(page.locator('#canvas3d')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-set=moving]').uncheck(); expect(await page.evaluate(() => window.__view3d.alive)).toBe(false);
  await page.click('[data-act=walk]'); await expect(page.locator('.drawhint')).toContainText('walk there');
  const eye = () => page.evaluate(() => window.__view3d.camera.position.toArray());
  await expect.poll(async () => (await eye())[1]).toBeLessThan(1.8);
  const [, , z] = await eye(); await page.keyboard.down('ArrowUp'); await expect.poll(async () => (await eye())[2], { timeout: 15_000 }).toBeLessThan(z - 0.2); await page.keyboard.up('ArrowUp');
  const file = page.waitForEvent('download'); await page.click('[data-act=photo3d]'); expect((await file).suggestedFilename()).toMatch(/2027-07-19\.png$/);
  await page.locator('#canvas3d').focus(); await page.keyboard.press('Escape'); await expect(page.locator('[data-act=walk]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await eye())[1]).toBeGreaterThan(4);
});
test('3D on a phone: tap the grass to walk there, and the button brings you back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 }); await start(page, { template: 'greenhouse' }); await page.click('[data-act=threeD]');
  await expect(page.locator('#canvas3d')).toBeVisible({ timeout: 30_000 }); await page.locator('[data-set=moving]').uncheck(); await page.click('[data-act=walk]');
  const to = await page.evaluate(async () => { // a spot on the grass before the feet
    const v = window.__view3d, w = v.walk; w.pitch = -0.5; v.draw(); w.place(v.camera); v.camera.updateMatrixWorld(); const r = v.dom.getBoundingClientRect();
    const q = v.controls.target.clone().set(w.x + 0.5, 0, w.y - 1.1).project(v.camera); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height, w.x, w.y];
  });
  await page.mouse.click(to[0], to[1]); await expect.poll(() => page.evaluate(([x, y]) => Math.hypot(window.__view3d.walk.x - x, window.__view3d.walk.y - y), to.slice(2)), { timeout: 15_000 }).toBeGreaterThan(0.8);
  await page.click('[data-act=walk]'); expect(await page.evaluate(() => window.__view3d.walk)).toBeNull(); // nothing lies over the button
});
test('without WebGL the plan stays', async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : get.call(this, k, ...a); }; });
  await start(page);
  page.removeAllListeners('console'); // three.js reports it as an error, rightly
  await page.click('[data-act=threeD]');
  await expect(page.locator('#toast')).toContainText('cannot show 3D'); await expect(page.locator('#canvas .plot')).toBeVisible();
});
test('3D on a very slow device: the movement stops by itself, but not after one long gap', async ({ page }) => {
  await start(page, { template: 'greenhouse' }); await page.click('[data-act=threeD]');
  await expect(page.locator('#canvas3d')).toBeVisible({ timeout: 30_000 });
  const slow = await page.evaluate(() => { // the clock by hand, without drawing
    const v = window.__view3d; v.draw = v.redraw = () => {}; cancelAnimationFrame(v.frame); v.revive(); v.fresh = v.long = false; v.last = 1000;
    return [4000, 4040, 7000, 10000].map((now) => { v.step(now); return v.slow; });
  });
  expect(slow).toEqual([false, false, false, true]);
});
