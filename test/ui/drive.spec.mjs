// Google Drive against a Drive in memory, with a stand-in for Google's sign-in and Picker.
import { test, expect, start, project } from './helpers.mjs';
import { fakeDrive } from '../fakedrive.mjs';

const GSI = `window.google = Object.assign(window.google ?? {}, { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: 'Anna', expires_in: 3600 })) }) } } });`;
const API = `window.gapi = { load: (n, o) => { class V { setMimeTypes() { return this; } setFileIds(id) { window.__only = id; return this; } }
  class B { addView() { return this; } setOAuthToken() { return this; } setDeveloperKey() { return this; } setAppId() { return this; } setCallback(f) { this.f = f; return this; } build() { return { setVisible: () => this.f({ action: 'picked', docs: [{ id: window.__only ?? 'file1' }] }) }; } }
  window.google.picker = { DocsView: V, PickerBuilder: B, ViewId: { DOCS: 'docs' }, Action: { PICKED: 'picked', CANCEL: 'cancel' } }; o.callback(); } };`;
async function setup(page, D) {
  page.allow = ['accounts.google.com', 'apis.google.com', 'www.googleapis.com'];
  const js = (body) => ({ contentType: 'text/javascript', body });
  await page.route('**/drive.json', (r) => r.fulfill({ json: { clientId: 'x', apiKey: 'y', appId: '1' } }));
  await page.route('https://accounts.google.com/**', (r) => r.fulfill(js(GSI)));
  await page.route('https://apis.google.com/**', (r) => r.fulfill(js(API)));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: cors }); return; }
    const a = D.handle(q.method(), q.url(), await q.allHeaders(), q.postData() ?? '');
    await r.fulfill({ status: a.status, headers: { ...cors, 'content-type': 'application/json' }, body: a.body });
  });
}
const act = async (page, v) => { await page.click('#drive'); await page.click(`dialog [value=${v}]`); };
const rename = async (page, name) => { await page.fill('#name', name); await page.keyboard.press('Tab'); };

test('without keys there is no Drive button', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.__app.drive);
  await expect(page.locator('#drive')).toBeHidden();
});
test('save in Drive; somebody else saves: take over without changes here, else choose', async ({ page }) => {
  const D = fakeDrive(); await setup(page, D); await start(page);
  await act(page, 'save');
  await expect.poll(() => D.files.size).toBe(1);
  await expect(page.locator('#drive')).toHaveClass(/linked/);
  const f = D.files.get('file1'), other = (name) => Object.assign(f, { text: JSON.stringify({ ...JSON.parse(f.text), name }), rev: f.rev + 1, by: 'Bo' });
  const link = () => page.evaluate(() => localStorage.getItem(`mp.drive.${window.__app.store.project.id}`)), before = await link();
  await rename(page, 'Two'); await act(page, 'save');
  await expect.poll(() => JSON.parse(f.text).name).toBe('Two');
  await expect.poll(link).not.toBe(before); // the app has the answer too: loading the page before that would count as a change here

  other('Of Bo'); // nothing changed here, also not after loading the page again
  await page.reload(); await page.locator('#canvas .plot').waitFor(); await expect(page.locator('#drive')).toBeVisible();
  await act(page, 'save');
  await expect(page.locator('#name')).toHaveValue('Of Bo');
  expect(f.by).toBe('Bo');

  const mine = (await project(page)).id;
  other('Bo again'); await rename(page, 'Mine'); await act(page, 'save');
  await expect(page.locator('dialog[open]')).toContainText('Bo saved this garden too');
  expect(JSON.parse(f.text).name).toBe('Bo again');
  await page.click('dialog [value=theirs]');
  await expect(page.locator('#name')).toHaveValue('Bo again');
  expect(await page.evaluate((id) => JSON.parse(localStorage.getItem(`mp.garden.${id}`)).name, mine)).toBe('Mine');
});
test('open a shared garden from the link', async ({ page }) => {
  const D = fakeDrive(); await setup(page, D); await start(page);
  await rename(page, 'Shared one'); await act(page, 'save'); await expect.poll(() => D.files.size).toBe(1);
  await page.evaluate(() => { window.__app.store.saveNow(); window.__app.store.flush = () => {}; localStorage.clear(); }); // nothing is saved again on leaving
  await page.goto('?lang=en&drive=file1');
  await page.click('dialog [value=ok]'); // the welcome of somebody who is new here
  await page.click('dialog [value=shared]');
  await expect(page.locator('#name')).toHaveValue('Shared one');
  expect(page.url()).not.toContain('drive=');
});
