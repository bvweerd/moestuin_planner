// Start of the app: language, stored garden or share link, the screens, and one place for all events.
//
// A screen has render(ctx) → HTML and handlers by name:
//   click[data-act]   change[data-set]   live[data-live] (while typing or sliding)   submit[data-form]
import { Store, encodeShare, decodeShare } from './store.js';
import { chooseLanguage, setLanguage, language, translateDom, t, LANGUAGES, missing } from './i18n.js';
import { $, esc, toast, download, resetFields, scrollable } from './dom.js';
import { icon, drawIcons } from './common/icons.js';
import { menu } from './common/shell.js';
import { newGarden, settings, gardenList, help, print } from './dialogs.js';
import { withPhotos, takePhotos, tidy } from './photos.js';
import { saved as savedAs, slug, persist, remind, restoreAll, say, absent, awayText } from './backup.js';
import { exportTable } from './export.js';
import { isBackup } from '../core/backup.js';
import { nextYear, suggest } from '../plan/suggest.js';
import { grouped, merged } from '../analysis/tasks.js';
import { doyOf, today } from '../core/dates.js';
import { NotAProject } from '../core/sanitize.js';
import { newId } from '../core/model.js';
import { T } from '../core/text.js';
import { forecast } from './weather.js';
import { driveMenu } from './drivemenu.js';
import { cloudMenu } from './cloudmenu.js';
import { cloudJobs } from './cloudjobs.js';
import { host, key } from './host.js';
import './install.js';
import garden, { loadPicture, firstMode } from './garden.js';
import crops from './crops.js';
import calendar from './calendar.js';
import tasks from './tasks.js';
import diary from './diary.js';
import pantry from './pantry.js';
import recipes from './recipes.js';
import shop from './shop.js';
import self from './self.js';

const VIEWS = [garden, crops, calendar, tasks, diary, pantry, recipes, shop, self];
/** On a phone these four are in the bar at the bottom; the others are under “More”. */
const FIRST = ['garden', 'tasks', 'crops', 'diary'], compact = matchMedia('(max-width: 900px)');
const store = new Store(), root = $('#view');
let opened = null; // the garden for which the mode was chosen
let cloud = null; // in Nextcloud: the gardens as files
const ctx = {
  store, root, view: garden, jobs: null, weather: null, weatherError: false,
  ui: { mode: 'plant', tool: 'select', tab: 'sel', wholeYear: true, doy: doyOf(today()), sun: false, grid: true, calSort: 'start', setTool() {} },
  get project() { return store.project; }, get a() { return store.a; },
  render, goto, loadWeather,
};

function goto(id) {
  if ($('#more')?.matches(':popover-open')) $('#more').hidePopover();
  ctx.view = VIEWS.find((v) => v.id === id) ?? garden;
  if (location.hash.slice(1) !== ctx.view.id) history.pushState(null, '', `#${ctx.view.id}`);
  render(); root.scrollTop = 0;
}
function render() {
  if (!store.project) return;
  const active = document.activeElement, keep = active && root.contains(active) ? marker(active) : null, scroll = root.scrollTop, side = $('#sideBody')?.scrollTop, open = new Set([...root.querySelectorAll('details[open] > summary')].map((s) => s.textContent.replace(/\d+/g, '')));
  const caret = active?.type === 'search' ? active.selectionStart : null;
  resetFields();
  root.className = `view-${ctx.view.id}`;
  root.innerHTML = ctx.view.render(ctx);
  for (const s of root.querySelectorAll('details > summary')) if (open.has(s.textContent.replace(/\d+/g, ''))) s.parentElement.open = true;
  scrollable(root);
  ctx.view.after?.(root, ctx);
  const what = `${ctx.ui.tab} ${store.selected}`; // the panel shows something else: from the top
  root.scrollTop = scroll; if (side && $('#sideBody') && what === ctx.ui.shown) $('#sideBody').scrollTop = side;
  ctx.ui.shown = what;
  if (keep) { const el = root.querySelector(keep); el?.focus({ preventScroll: true }); if (caret != null) el?.setSelectionRange(caret, caret); }
  chrome();
}
/** A selector that finds the same control again after drawing the screen anew. */
function marker(el) {
  if (el.id && !/^f\d+$/.test(el.id)) return `#${CSS.escape(el.id)}`;
  const d = ['act', 'set', 'live', 'key', 'id', 'crop', 'tab', 'tool', 'mode', 'type', 'method'].filter((k) => el.dataset[k] != null).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  return d || (el.name ? `[name="${CSS.escape(el.name)}"]` : null);
}
function chrome() {
  const p = store.project;
  document.title = `${p.name || t('Kitchen garden')} – ${t(ctx.view.title)}`;
  if (document.activeElement !== $('#name')) $('#name').value = p.name;
  $('#year').textContent = p.year;
  $('#undo').disabled = !store.undoStack.length; $('#redo').disabled = !store.redoStack.length;
  const g = grouped(store.a.tasks.filter((x) => x.kind !== 'pest'), today()), late = merged(g.late).length + merged(g.now).length;
  $('#place').textContent = store.a.climate.station.name;
  const link = (v) => `<a href="#${v.id}" data-to="${v.id}"${v === ctx.view ? ' aria-current="page"' : ''}>${icon(v.id)}<span>${esc(t(v.title))}</span>${v === tasks && late ? `<b class="badge">${late}</b>` : ''}</a>`;
  const nav = $('#nav'), rest = VIEWS.filter((v) => !FIRST.includes(v.id)), open = $('#more')?.matches(':popover-open');
  if (open) return; // the sheet is being read: leave it
  nav.innerHTML = compact.matches ? `${FIRST.map((id) => link(VIEWS.find((v) => v.id === id))).join('')}<button type="button" popovertarget="more"${rest.includes(ctx.view) ? ' class="here"' : ''}>${icon('more')}<span>${esc(t('More'))}</span></button><div id="more" popover>${rest.map(link).join('')}</div>` : VIEWS.map(link).join('');
  if (compact.matches) return;
  const here = $('#nav [aria-current]');
  nav.scrollLeft = here.offsetLeft - nav.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
}
compact.addEventListener('change', () => render());
store.on((what) => {
  if (what === 'select') { if (ctx.view === garden && $('#canvas')) garden.select(root, ctx); chrome(); return; }
  if (what === 'save-failed') { toast(t('The browser storage is full: save a file, or remove the picture.')); return; }
  if (what === 'load') { if (opened !== store.project.id) { opened = store.project.id; Object.assign(ctx.ui, { mode: firstMode(store.project), tool: 'select' }); } ctx.weather = null; ctx.ui.missing = null; loadWeather(); }
  if (what === 'change' && store.undoStack.length) persist();
  render();
});

async function loadWeather(fresh = false) {
  if (!store.project?.settings.weather) return;
  ctx.weatherError = false;
  const { station } = store.a.climate;
  let weather = null, failed = false;
  try { weather = await forecast(station, fresh); } catch { failed = true; }
  if (store.a.climate.station !== station) return; // another place in the meantime
  ctx.weather = weather; ctx.weatherError = failed;
  if (ctx.view === tasks) render();
}

// --- events ----------------------------------------------------------------------------------------------------------
const common = { settings: () => settings(ctx), goto: (el) => goto(el.dataset.to),
  show: (el) => { if ($('#dlg').open) $('#dlg').close(); ctx.ui.tab = 'sel'; ctx.store.selected = el.dataset.id; goto('garden'); } };
root.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el) return; (ctx.view.click?.[el.dataset.act] ?? crops.click[el.dataset.act] ?? common[el.dataset.act])?.(el, ctx, e); });
$('#dlg').addEventListener('click', (e) => { const el = e.target.closest('[data-act=show]'); if (el) common.show(el); });
root.addEventListener('change', (e) => {
  const k = e.target.dataset.set, h = ctx.view.change;
  if (!k || !h) return;
  if (h[k]) h[k](e.target, ctx); else if (k.startsWith('o.')) h['o.']?.(e.target, ctx, k.slice(2));
});
root.addEventListener('input', (e) => { const k = e.target.dataset.live; if (k) ctx.view.live?.[k]?.(e.target, ctx); });
root.addEventListener('submit', (e) => { e.preventDefault(); const h = ctx.view.submit?.[e.target.dataset.form]; if (h) h(Object.fromEntries(new FormData(e.target)), ctx); });
document.addEventListener('keydown', (e) => {
  if ($('#dlg').open) return;
  const typing = e.target.closest('input, textarea, select'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && !typing && k === 'z') { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); return; }
  if (mod && !typing && k === 'y') { e.preventDefault(); store.redo(); return; }
  if (mod && k === 's') { e.preventDefault(); saveFile(); return; }
  if (!typing && !mod && k === 'v' && ctx.view === garden) ctx.ui.setTool('select');
  ctx.view.keys?.(e, ctx);
  // arrow keys between tabs
  const tab = e.target.closest?.('[role=tab]');
  if (tab && (k === 'arrowright' || k === 'arrowleft')) { const all = [...tab.parentElement.children], n = all[(all.indexOf(tab) + (k === 'arrowright' ? 1 : all.length - 1)) % all.length]; n.focus(); n.click(); }
});
window.addEventListener('popstate', () => { const id = location.hash.slice(1); if (id.startsWith('p=')) boot(); else if (VIEWS.some((v) => v.id === id)) { ctx.view = VIEWS.find((v) => v.id === id); render(); } });
window.addEventListener('pagehide', () => store.flush());
window.addEventListener('storage', (e) => store.elsewhere(e.key, e.newValue));
document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });

$('#nav').addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); goto(a.dataset.to); } });
menu($('#menu'));
$('#name').addEventListener('change', (e) => store.commit((p) => { p.name = e.target.value.trim(); }));
const saveFile = async () => { document.activeElement?.blur(); // a field that is being typed in counts too
  const p = store.project;
  const all = await withPhotos(p), away = absent(p, all);
  download(`${slug(p.name)}-${p.year}.json`, JSON.stringify(all, null, 1)); savedAs(store, [p.id]); toast(`${t('Saved as a file in your downloads.')} ${awayText(away)}`.trim(), null, away ? 12000 : 3500); };
const on = (id, fn) => $(id).addEventListener('click', fn);
on('#undo', () => store.undo()); on('#redo', () => store.redo());
on('#gardens', () => (cloud ? cloud.menu() : gardenList(ctx))); on('#settings', () => settings(ctx)); on('#help', () => help()); on('#printBtn', () => print(ctx)); on('#save', saveFile);
on('#openBtn', () => $('#fileOpen').click()); on('#exportBtn', () => exportTable(ctx));
on('#share', async () => {
  const url = `${host?.share ?? location.origin + location.pathname}#p=${await encodeShare(store.project)}`;
  try { await navigator.clipboard.writeText(url); toast(t('Link copied. It holds the plan, without diary, store, notes and picture.')); } catch { window.prompt(t('Copy this link'), url); }
});
on('#prev', () => { store.selected = null; store.commit((p) => { p.year -= 1; }); });
on('#next', () => {
  store.selected = null;
  const p = store.project, has = p.plantings.some((x) => x.year === p.year + 1);
  if (has || !p.plantings.length) { store.commit((q) => { q.year += 1; }); return; }
  // the first time: carry on with the same wishes in a new rotation
  store.commit((q) => { nextYear(q); suggest(q, store.a.climate, { sunOf: store.a.sunOf, from: today() }); });
  toast(t('{year}: same wishes, new places after the rotation. Change what you like.', { year: store.project.year }));
});
$('#fileOpen').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const p = JSON.parse(await f.text());
    if (isBackup(p)) {
      const had = Boolean(store.project), { ok, text } = await restoreAll(store, p);
      if (ok) { if ($('#dlg').open) $('#dlg').close(); if (!had) goto('garden'); cloud?.saveAll(); }
      say(text, 12000); return;
    }
    if (store.gardens().some((g) => g.id === p.id)) p.id = newId('g'); /* never over a garden that is already here, also not the open one */
    await takePhotos(p).catch(() => {});
    store.open(p); if ($('#dlg').open) $('#dlg').close(); goto('garden'); toast(t('Garden opened.')); } catch (err) { say(t(err instanceof NotAProject || err instanceof SyntaxError ? 'This file is not a garden plan.' : 'The file cannot be opened.')); }
});
$('#filePicture').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadPicture(ctx, f); });

// --- language --------------------------------------------------------------------------------------------------------
async function useLanguage(code) {
  let dict = {};
  if (code !== 'en') try { dict = await (await fetch(host ? host.texts.replace(/xx$/, code) : `i18n/${code}.json`)).json(); } catch { code = 'en'; }
  setLanguage(code, dict);
  document.documentElement.lang = code;
  try { localStorage.setItem(key('mp.lang'), code); } catch { /* private window */ }
  $('#lang').innerHTML = Object.entries(LANGUAGES).map(([k, [short, long]]) => `<button type="button" data-lang="${k}" lang="${k}" aria-label="${long}" title="${long}" aria-pressed="${k === code}">${short}</button>`).join('');
  translateDom(); render(); cloud?.relabel();
}
$('#lang').addEventListener('click', (e) => { const l = e.target.closest('[data-lang]')?.dataset.lang; if (l) useLanguage(l); });

async function boot() {
  const hash = location.hash.slice(1), link = hash.startsWith('p=') ? hash.slice(2) : null;
  ctx.view = VIEWS.find((v) => v.id === hash) ?? garden;
  if (link) {
    history.replaceState(null, '', `${location.pathname}${location.search}#garden`);
    try { store.open(await decodeShare(link)); toast(t('Garden from the link opened as a copy of your own.')); return; } catch { toast(t('This link is damaged or incomplete.')); }
  }
  const saved = Store.restore();
  if (!saved && await cloud?.first()) return;
  try { if (saved) { store.open(saved); return; } } catch { /* damaged: start anew */ }
  for (;;) if (await newGarden(ctx, true) || store.project) return; // the welcome dialog is the only way in: a new garden or a file
}
let saved = null;
try { saved = localStorage.getItem(key('mp.lang')); } catch { /* private window */ }
await useLanguage(chooseLanguage(new URLSearchParams(location.search).get('lang'), saved, [host?.lang, ...navigator.languages].filter(Boolean)));
drawIcons();
if (host) { $('#save span').dataset.key = T('Download'); translateDom(); } // the gardens are saved by themselves: this button makes a copy
window.__app = { store, ctx, missing, language };
if (host) { cloud = window.__app.cloud = await cloudMenu({ store, goto, newGarden: () => newGarden(ctx) }); if (!host.direct) ctx.jobs = cloudJobs({ store }); }
await boot();
if (!new URLSearchParams(location.search).has('drive')) remind(store, saveFile);
tidy(store.gardens().map((g) => Store.read(g.id) ?? {})).catch(() => {});
if (cloud) { cloud.begin(); ctx.jobs?.begin(); }
else window.__app.drive = driveMenu({ store, goto }); // hidden when this site has no keys (app/drive.json)
if (!host && 'serviceWorker' in navigator && location.protocol === 'https:') {
  const had = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', function fresh() { // a message with a button (the reminder of a backup) goes first
    if (had) { if ($('#toast.on button:not([hidden])')) setTimeout(fresh, 5000); else toast(t('A new version is ready; it opens the next time.')); }
  });
}
