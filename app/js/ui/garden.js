// The garden screen: tools, plan, time slider and the panel with what is selected, the wish list and the checks.
import { OBJECTS, SOILS, envOf, beds, area, newId, newObject, clone, moveTo, COVERED, number as numberBeds, renumber } from '../core/model.js';
import { CROP } from '../data/crops.js';
import { FAMILIES } from '../data/families.js';
import { ENVS } from '../plan/climate.js';
import { windowOf, methodsOf, defaultMethod, daysOf, shiftOf, suitability } from '../plan/timing.js';
import { schedule, plantCount, seedNeed, expectedKg } from '../plan/schedule.js';
import { history } from '../plan/rotation.js';
import { suggest, replaceable } from '../plan/suggest.js';
import { turns, inTurns, WHY_NOT, DAYS, TIMES, MOST } from '../plan/turns.js';
import { lookBack } from '../analysis/lookback.js';
import { NOT_CHECKED } from '../analysis/checks.js';
import { dayOf, toIso, fromIso, today } from '../core/dates.js';
import { round, clamp } from '../core/geom.js';
import { T } from '../core/text.js';
import { t, L, num, dayText, areaText, kgText } from './i18n.js';
import { esc, field, input, number, check, select, button, cropOptions, options, dot, toast, removed, bedName, download, dialog, $ } from './dom.js';
import { icon as uiIcon } from './common/icons.js';
import { key } from './common/host.js';
import { Canvas } from './canvas.js';
import tasks, { bedJobs, item } from './tasks.js';
import diary, { logDialog, LOG } from './diary.js';
import { showPhotos } from './photos.js';
import { dragOut } from './common/onplan.js';
import { cropDialog, possible, setVariety, sortList, sortNames, monthsHead } from './crops.js';

const ICONS = {
  select: '<path d="M5 3l14 8-6 2-3 6z"/>', bed: '<rect x="3" y="7" width="18" height="10" rx="1"/><path d="M7 10v4M12 10v4M17 10v4"/>', field: '<path d="M3 4h18v16H3zM3 9h18M3 14h18"/>',
  frame: '<path d="M4 8h16v10H4zM12 8v10M4 8l3-4h10l3 4"/>', greenhouse: '<path d="M4 20V10l8-6 8 6v10zM12 4v16M4 12h16"/>', tunnel: '<path d="M3 20v-6a9 9 0 0118 0v6zM9 20V6M15 20V6"/>',
  path: '<path d="M8 21c0-6 6-6 6-10s-4-4-4-8M14 21c0-5 5-6 5-10s-4-4-4-8"/>', lawn: '<path d="M4 20c0-6-1-8-2-10M8 20c0-7 0-9-1-13M13 20c0-8 1-10 3-14M18 20c0-5 1-7 3-9"/>', building: '<path d="M3 11l9-7 9 7v9H3zM10 20v-6h4v6"/>',
  tree: '<circle cx="12" cy="9" r="6"/><path d="M12 9v12"/>', hedge: '<path d="M3 19V9l2-3 2 3v10M10 19V9l2-3 2 3v10M17 19V9l2-3 2 3v10M3 13h18"/>', compost: '<path d="M4 8h16v12H4zM4 12h16M4 16h16M9 8l3-4 3 4"/>', water: '<path d="M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"/>', coop: '<path d="M4 20v-9l8-6 8 6v9zM9 20v-5a3 3 0 016 0v5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
export const METHOD = { indoor: 'Raise indoors', direct: 'Sow in place', bought: 'Buy plants' };
let canvas = null;

/** The 3D view: three.js is loaded at the first use and the picture is kept while the screen around it is built anew. */
let view3d = null, playing = false;
const clock = (h) => `${Math.floor(h)}:${h % 1 ? '30' : '00'}`;
const draw = (ctx) => { if (ctx.ui.threeD) show3d(ctx); else canvas.draw(); };
function show3d({ project, a, ui, store }) {
  if (view3d?.el?.isConnected) view3d.show(project, { climate: a.climate, plan: a.plan, day: dayOf(project.year, ui.doy), hour: ui.hour ?? 13, selected: store.selected, numbers: ui.numbers !== false, moving: moving(ui) });
}
/** Wind, clouds and animals: as chosen, else on unless the device asks for less movement. */
const moving = (ui) => ui.moving ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
async function open3d(root, ctx) {
  const el = $('#stage3d', root);
  try { view3d ??= new (await import('./garden3d.js')).Garden3d(); } catch (e) {
    if (!el.isConnected) return;
    ctx.ui.threeD = false; if (ctx.ui.before3d) ctx.ui.wholeYear = true;
    ctx.render(); toast(t('This browser cannot show 3D.')); console.warn(e); return;
  }
  if (!el.isConnected || !ctx.ui.threeD) return;
  $('.empty', el)?.remove();
  view3d.dom.setAttribute('role', 'img'); view3d.dom.setAttribute('aria-label', t('The garden in 3D. Drag or use the arrow keys to turn, + and − to zoom, click to select.'));
  view3d.onPick = (id) => ctx.store.select(id);
  view3d.onView = (a) => $('#compass g')?.setAttribute('transform', `rotate(${(a * 180) / Math.PI + (ctx.project.garden.north || 0)})`);
  offerAr();
  view3d.onLeave = () => $('[data-act=walk]')?.click();
  view3d.attach(el); window.__view3d = view3d; show3d(ctx); view3d.turning = playing && moving(ctx.ui); view3d.stroll(!!ctx.ui.walk);
}
/** The button for augmented reality. Where a device cannot do it, it says which can. */
let arHere = null;
async function offerAr() { arHere ??= import('./ar3d.js').then((m) => m.arKind()); const can = await arHere, b = $('[data-act=ar]'); if (!b) return; if (can) b.hidden = false; else (await import('./ar3d.js')).noAr(b); }
async function augment(ctx) {
  if (!view3d || view3d.ar || !await arHere) return;
  playing = false; view3d.turning = false; const film = $('[data-act=playYear]'); if (film) { film.textContent = '▶'; film.setAttribute('aria-pressed', false); }
  if (await arHere === 'live') {
    try { ctx.ui.walk = false; await view3d.augment({ doy: ctx.ui.doy, onDay: (d) => { ctx.ui.doy = d; show3d(ctx); }, refresh: () => { if (view3d.ar) show3d(ctx); else ctx.render(); } }); } catch (e) { console.warn(e); toast(t('Augmented reality does not start. Allow the camera, and check that the phone has Google Play Services for AR.')); }
    return;
  }
  let url = null, closed = false; // the iPhone opens the model only from a link that is pressed itself
  const ready = async (f) => {
    const make = async (size) => { const out = f.querySelector('.armodel'); f.querySelectorAll('[data-size]').forEach((b) => { b.disabled = true; }); out.textContent = t('The model is being made…'); await new Promise((ok) => setTimeout(ok, 30));
      try { const file = await view3d.model(size); if (url) URL.revokeObjectURL(url); if (closed) return; url = URL.createObjectURL(file); out.innerHTML = `<a class="btn primary" rel="ar" href="${url}#allowsContentScaling=${size ? 1 : 0}" download="garden.usdz" aria-label="${esc(t('Augmented reality'))}"><img src="${esc(new URL('../../icons/icon.svg', import.meta.url).href)}" alt="" width="22" height="22"></a><span>${esc(t('Tap the picture to open the camera.'))}</span>`; } catch (e) { console.warn(e); out.textContent = t('The model could not be made.'); }
      f.querySelectorAll('[data-size]').forEach((b) => { b.disabled = false; }); };
    f.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => make(Number(b.dataset.size) || null)));
  };
  await dialog(`<h2>${esc(t('Augmented reality'))}</h2><p>${esc(t('A still model of {date}, for the viewer of your iPhone or iPad. Choose a size:', { date: dayText(dayOf(ctx.project.year, ctx.ui.doy)) }))}</p><div class="row"><button type="button" class="btn" data-size="0.8">${esc(t('On the table'))}</button><button type="button" class="btn" data-size="0">${esc(t('True size'))}</button></div><p class="armodel row" role="status"></p><div class="buttons"><button class="btn" value="">${esc(t('Close'))}</button></div>`, { onReady: ready });
  closed = true; if (url) setTimeout(() => URL.revokeObjectURL(url), 60_000); // the viewer may still be reading
}
/** The year in about fifteen seconds, while the garden slowly turns. */
function play(ctx) {
  let last = performance.now(), at = ctx.ui.doy;
  const step = (now) => {
    if (!playing || !ctx.ui.threeD || !view3d?.el?.isConnected) { playing = false; if (view3d) view3d.turning = false; return; }
    if (now - last >= 50) {
      at = (at + Math.min(10, ((now - last) / 1000) * 25)) % 365; last = now;
      ctx.ui.doy = Math.floor(at) + 1; $('[data-live=doy]').value = ctx.ui.doy; $('#doyText').textContent = dayText(dayOf(ctx.project.year, ctx.ui.doy)); show3d(ctx);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** Drawing is done on the plan, so another tool leaves the 3D view. */
function choose(ctx, root, k) {
  ctx.ui.tool = k;
  if (ctx.ui.threeD && k !== 'select') { ctx.ui.threeD = false; if (ctx.ui.before3d) ctx.ui.wholeYear = true; ctx.render(); return; }
  tools(root, k); draw(ctx);
}
const walkHint = (ui) => (ui.walk ? `<span>${esc(t('Tap the grass or a path to walk there, drag to look around. Or use the arrow keys.'))}</span>` : '');
const drawHint = (k) => (k === 'select' ? '' : `<span>${icon(k)} <b>${esc(t(OBJECTS[k].label))}</b> ${esc(t('drag on the plan to draw'))}</span>${button('stopDrawing', 'Stop')}`);
/** What can be changed on this screen: keys 1, 2 and 3. A garden that has beds never opens on the floor plan, so that it is not moved by accident. */
export const MODES = { plan: [T('Floor plan'), T('Draw and move beds, buildings and paths. The crops stay as they are.')], plant: [T('Planting'), T('Add, move and change crops. The beds stay where they are.')], look: [T('Look'), T('The plan cannot be changed. You can tick off jobs and write in the diary.')] };
const LOOK = 'mp.look';
export function firstMode(project) {
  if (!beds(project).length) return 'plan';
  try { return localStorage.getItem(key(LOOK)) ? 'look' : 'plant'; } catch { return 'plant'; }
}
/** Another mode; what is selected stays when it can. */
function setMode(ctx, mode) {
  const { ui, store } = ctx, o = sel(ctx);
  if (!MODES[mode] || ui.mode === mode) return;
  Object.assign(ui, { mode, tool: 'select', toolsOpen: false });
  try { if (mode === 'look') localStorage.setItem(key(LOOK), '1'); else localStorage.removeItem(key(LOOK)); } catch { /* private window */ }
  if (mode === 'plan' && o && !o.type) store.selected = o.bed;
  ctx.render();
}
/** While looking, the plan cannot be changed; what was done in the garden can be written down. */
const READING = ['pick', 'cropInfo', 'mode', 'show', 'goto', 'log', 'ownJob', 'photo', 'ailment'];
function readOnly(body, mode) {
  if (mode !== 'look') return;
  for (const el of body.querySelectorAll('input, select, textarea')) if (!el.closest('.jobs')) el.disabled = true;
  for (const el of body.querySelectorAll('[data-act]')) if (!READING.includes(el.dataset.act)) el.hidden = true;
}
const TABS = [['sel', 'Garden'], ['wish', 'Wish list'], ['checks', 'Checks']];
/** The first tab says what is selected; on a phone that is all there is to see of the panel until it is opened. */
function selName(ctx) { const o = sel(ctx); return !o ? t('Garden') : o.crop ? L(CROP.get(o.crop).name) : o.code ? bedName(ctx.project, o.id) : o.name || t(OBJECTS[o.type].label); }

export default {
  id: 'garden', title: 'Garden',
  render(ctx) {
    const { ui, project: p, a } = ctx;
    if (ui.mode === 'plan' && sel(ctx)?.bed) ui.mode = 'plant'; // sent here for a crop
    const bad = a.checks.filter((c) => c.level !== 'info').length;
    return `<div class="gardenview mode-${ui.mode}${ui.sheet ? ' sheet' : ''}">
      <div class="tools${ui.toolsOpen ? ' open' : ''}" role="toolbar" aria-label="${esc(t('Tools'))}">${['select', ...Object.keys(OBJECTS)].map((k) => `<button type="button" class="tool${ui.tool === k ? ' on' : ''}" data-act="tool" data-tool="${k}" aria-pressed="${ui.tool === k}">${icon(k)}<span>${esc(t(k === 'select' ? 'Select' : OBJECTS[k].label))}</span></button>`).join('')}</div>
      <div class="drawing"><div class="modes" role="group" aria-label="${esc(t('What can be changed'))}">${Object.entries(MODES).map(([k, [name, what]], i) => `<button type="button" data-act="mode" data-mode="${k}" aria-pressed="${k === ui.mode}" title="${esc(t(what))} (${i + 1})">${esc(t(name))}</button>`).join('')}</div>
      <section class="stage">
        ${ui.threeD ? `<div id="stage3d"><p class="empty">${esc(t('The 3D view is loading…'))}</p><svg id="compass" viewBox="-14 -14 28 28" role="img" aria-label="${esc(t('North'))}"><g><path d="M0 -10L5 7L0 3.5L-5 7Z"/></g></svg></div>` : ''}
        <svg id="canvas"${ui.threeD ? ' hidden' : ''} tabindex="0" role="application" aria-label="${esc(t('Garden plan'))}" xmlns="http://www.w3.org/2000/svg"></svg>
        ${p.objects.length || ui.threeD || ui.mode !== 'plan' ? '' : `<p class="empty">${esc(t('Choose “Bed” and drag on the plan to draw your first bed.'))}</p>`}
        <div class="actbar" role="toolbar" aria-label="${esc(t('What is selected'))}" hidden>${[['duplicate', 'copy', T('Duplicate')], ['quarter', 'rotate', T('Quarter turn')], ['remove', 'remove', T('Delete')]].map(([act, pic, text]) => `<button type="button" data-act="${act}" title="${esc(t(text))}" aria-label="${esc(t(text))}">${uiIcon(pic)}</button>`).join('')}</div>
        <div class="zoom">${[['zoomIn', 'add', T('Zoom in')], ['zoomOut', 'less', T('Zoom out')], ['zoomFit', 'fit', T('Fit to window')]].map(([act, pic, name]) => `<button type="button" class="btn icon" data-act="${act}" title="${esc(t(name))}" aria-label="${esc(t(name))}">${uiIcon(pic)}</button>`).join('')}</div>
        <div class="layers">${button('threeD', ui.threeD ? T('Back to the plan') : T('View in 3D'), { cls: 'three' })}${ui.threeD ? `<label>${check('numbers', ui.numbers !== false)} ${esc(t('Numbers'))}</label><label>${check('moving', moving(ui))} ${esc(t('Movement'))}</label>${button('walk', T('Walk around'), { cls: 'three', 'aria-pressed': String(!!ui.walk) })}<button type="button" class="btn three" data-act="ar" hidden>${uiIcon('place')} ${esc(t('See it in your garden'))}</button><button type="button" class="btn icon" data-act="photo3d" title="${esc(t('Save as a picture'))}" aria-label="${esc(t('Save as a picture'))}">${uiIcon('save')}</button>` : `<label>${check('sun', ui.sun)} ${esc(t('Sun hours'))}</label><label>${check('grid', ui.grid)} ${esc(t('Grid'))}</label>`}</div>
        <div class="drawhint" role="status">${ui.threeD ? walkHint(ui) : drawHint(ui.tool)}</div>
        <button type="button" class="btn primary drawbtn" data-act="toolsOpen" aria-expanded="${Boolean(ui.toolsOpen)}">${uiIcon('draw')} ${esc(t('Draw'))}</button>
        <div class="time${ui.threeD ? ' in3d' : ''}">${ui.threeD ? button('playYear', playing ? '❚❚' : '▶', { cls: 'icon', 'aria-pressed': String(playing), 'aria-label': t('Play the year') }) : `<label><input type="checkbox" data-set="wholeYear"${ui.wholeYear ? ' checked' : ''}> ${esc(t('Whole year'))}</label>`}
          <span class="doy${ui.wholeYear ? ' all' : ''}"><input type="range" min="1" max="365" step="1" value="${ui.doy}" data-live="doy" aria-label="${esc(t('Day of the year'))}">${monthsHead()}</span><output id="doyText">${esc(ui.wholeYear ? String(p.year) : dayText(dayOf(p.year, ui.doy)))}</output>${ui.threeD ? `<span class="hour"><span aria-hidden="true">☀</span><input type="range" min="4" max="22" step="0.5" value="${ui.hour ?? 13}" data-live="hour" aria-label="${esc(t('Time of day (sun time)'))}"><output id="hourText">${clock(ui.hour ?? 13)}</output></span>` : ''}</div>
      </section></div>
      <aside class="side" aria-label="${esc(t('Details'))}">
        <div class="tabbar"><div class="tabs" role="tablist">${TABS.map(([k, text]) => `<button type="button" role="tab" id="tab-${k}" aria-selected="${ui.tab === k}" aria-controls="sideBody" data-act="tab" data-tab="${k}"><span class="tabtext">${esc(k === 'sel' ? selName(ctx) : t(text))}</span>${k === 'checks' && bad ? ` <b class="badge">${bad}</b>` : ''}</button>`).join('')}</div><button type="button" class="grip" data-act="sheet" aria-expanded="${Boolean(ui.sheet)}" aria-label="${esc(t('Details'))}">${uiIcon('down')}</button></div>
        <div class="sidebody" id="sideBody" role="tabpanel" aria-labelledby="tab-${ui.tab}">${side(ctx)}</div>
      </aside></div>`;
  },
  after(root, ctx) {
    const view = canvas?.store === ctx.store && canvas.pid === ctx.project.id && canvas.fitted ? canvas.view : null;
    const home = canvas?.home, last = canvas?.last;
    canvas?.destroy();
    canvas = new Canvas($('#canvas', root), ctx.store, Object.assign(ctx.ui, { setTool: (k) => { choose(ctx, root, k); } }));
    canvas.pid = ctx.project.id; window.__canvas = canvas;
    if (view) { Object.assign(canvas, { view, home, last, fitted: true }); canvas.draw(); }
    if (ctx.ui.threeD) open3d(root, ctx); else playing = false;
    readOnly($('#sideBody', root), ctx.ui.mode); photosIn($('#sideBody', root));
    $('.tools', root).addEventListener('pointerdown', (e) => fromTools(e, ctx));
  },
  /** A change of selection only needs the panel and the drawing. */
  select(root, ctx) {
    if (ctx.ui.mode === 'plan' && sel(ctx)?.bed) { setMode(ctx, 'plant'); return; }
    ctx.ui.tab = ctx.store.selected || ctx.ui.tab === 'sel' ? 'sel' : ctx.ui.tab; this.panel(root, ctx); draw(ctx);
  },
  panel(root, ctx) {
    const what = `${ctx.ui.tab} ${ctx.store.selected}`, body = $('#sideBody', root);
    body.innerHTML = side(ctx); readOnly(body, ctx.ui.mode); photosIn(body); if (what !== ctx.ui.shown) body.scrollTop = 0; ctx.ui.shown = what;
    for (const b of root.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', b.dataset.tab === ctx.ui.tab);
    $('#tab-sel .tabtext', root).textContent = selName(ctx);
    $('#sideBody', root).setAttribute('aria-labelledby', `tab-${ctx.ui.tab}`);
  },
  live: {
    hour(el, ctx) { ctx.ui.hour = +el.value; $('#hourText').textContent = clock(ctx.ui.hour); draw(ctx); },
    doy(el, ctx) { ctx.ui.doy = +el.value; if (ctx.ui.wholeYear) { ctx.ui.wholeYear = false; $('[data-set=wholeYear]').checked = false; el.parentElement.classList.remove('all'); } $('#doyText').textContent = dayText(dayOf(ctx.project.year, ctx.ui.doy)); draw(ctx); },
  },
  click: {
    mode: (el, ctx) => setMode(ctx, el.dataset.mode),
    log: (el, ctx) => logDialog(ctx, el.dataset), ownJob: tasks.click.ownJob, photo: diary.click.photo,
    tool: (el, ctx) => { ctx.ui.toolsOpen = false; $('.tools').classList.remove('open'); $('.drawbtn').setAttribute('aria-expanded', false); ctx.ui.setTool(el.dataset.tool); },
    toolsOpen: (el, ctx) => { ctx.ui.toolsOpen = !ctx.ui.toolsOpen; $('.tools').classList.toggle('open', ctx.ui.toolsOpen); el.setAttribute('aria-expanded', ctx.ui.toolsOpen); if (ctx.ui.toolsOpen) $('.tool').focus(); },
    drawBed: (el, ctx) => { setMode(ctx, 'plan'); sheet(ctx, false); ctx.ui.setTool('bed'); },
    stopDrawing: (el, ctx) => ctx.ui.setTool('select'),
    tab: (el, ctx) => { sheet(ctx, !ctx.ui.sheet || ctx.ui.tab !== el.dataset.tab); ctx.ui.tab = el.dataset.tab; ctx.view.panel(ctx.root, ctx); },
    toTab: (el, ctx) => { ctx.ui.tab = el.dataset.to; sheet(ctx, true); ctx.view.panel(ctx.root, ctx); },
    sheet: (el, ctx) => sheet(ctx, !ctx.ui.sheet),
    zoomIn: (el, ctx) => (ctx.ui.threeD ? view3d?.zoom(1.3) : canvas.zoom(1.3)), zoomOut: (el, ctx) => (ctx.ui.threeD ? view3d?.zoom(1 / 1.3) : canvas.zoom(1 / 1.3)), zoomFit: (el, ctx) => (ctx.ui.threeD ? view3d?.fit() : canvas.fit()),
    threeD: (el, ctx) => {
      const { ui } = ctx;
      ui.threeD = !ui.threeD; ui.tool = 'select'; ui.walk = false;
      if (ui.threeD) { ui.before3d = ui.wholeYear; if (ui.wholeYear) ui.doy = 200; ui.wholeYear = false; } else if (ui.before3d) ui.wholeYear = true; // the whole year at once has no picture: high summer first
      ctx.render(); $('[data-act=threeD]').focus();
    },
    playYear: (el, ctx) => { playing = !playing; el.textContent = playing ? '❚❚' : '▶'; el.setAttribute('aria-pressed', playing); if (view3d) view3d.turning = playing && moving(ctx.ui); if (playing) play(ctx); },
    walk: (el, ctx) => { if (!view3d) return; ctx.ui.walk = !ctx.ui.walk; el.setAttribute('aria-pressed', ctx.ui.walk); $('.drawhint').innerHTML = walkHint(ctx.ui); view3d.stroll(ctx.ui.walk); view3d.dom.focus({ preventScroll: true }); },
    ar: (el, ctx) => augment(ctx),
    photo3d: async (el, ctx) => { const blob = await view3d?.photo(); if (blob) download(`${ctx.project.name || 'moestuin'}-${toIso(dayOf(ctx.project.year, ctx.ui.doy))}.png`, blob, 'image/png'); },
    pick: (el, ctx) => { ctx.ui.tab = 'sel'; ctx.store.select(el.dataset.id); },
    remove: (el, ctx) => removeSelected(ctx), quarter: () => canvas.quarter(),
    duplicate: (el, ctx) => duplicate(ctx),
    turns: (el, ctx) => sowTurns(ctx),
    unpin: (el, ctx) => ctx.store.commit(() => { const p = sel(ctx); delete p.pinned; delete p.start; }),
    cropInfo: (el, ctx) => cropDialog(ctx, el.dataset.crop),
    addWish: (el, ctx) => {
      const id = $('#wishCrop').value, m2 = Number($('#wishArea').value);
      if (!id || !(m2 > 0)) return;
      ctx.store.commit((p) => { const w = p.wishes.find((x) => x.crop === id); if (w) w.area = round(w.area + m2, 1); else p.wishes.push({ crop: id, area: m2 }); });
    },
    removeWish: (el, ctx) => { ctx.store.commit((p) => { p.wishes = p.wishes.filter((w) => w.crop !== el.dataset.crop); }); removed(ctx.store); },
    suggest: (el, ctx) => {
      if (!beds(ctx.project).length) { toast(t('Draw a bed first.')); return; }
      if (!ctx.project.wishes.length) { toast(t('Put crops on the wish list first.')); return; }
      const r = ctx.store.commit((p) => suggest(p, ctx.a.climate, { sunOf: ctx.a.sunOf, from: today() }));
      ctx.ui.missing = r.missing; ctx.ui.wholeYear = true; ctx.ui.tab = 'wish'; if (ctx.ui.mode === 'plan') setMode(ctx, 'plant'); else ctx.render();
      toast(r.missing.length ? t('Beds filled; not everything fitted, see the wish list.') : t('Beds filled. Move or change anything: your own changes stay.'));
    },
    clearPlan: (el, ctx) => { ctx.store.commit((p) => { p.plantings = p.plantings.filter((x) => !replaceable(p, x)); }); removed(ctx.store); },
    numberBeds: (el, ctx) => {
      const letter = $('#codeLetter').value.trim();
      if (!/^\p{L}{0,3}$/u.test(letter)) { toast(t('Use one to three letters, or nothing.')); return; }
      ctx.store.commit((p) => numberBeds(p, letter));
    },
    picture: () => $('#filePicture').click(),
    removePicture: (el, ctx) => { ctx.store.commit((p) => { p.background = null; }); removed(ctx.store); },
  },
  change: {
    done: tasks.change.done, doneDate: tasks.change.doneDate,
    strips: (el, ctx) => ctx.store.commit((p) => { p.settings.strips = el.checked; }),
    fill: (el, ctx) => ctx.store.commit((p) => { p.settings.fill = el.checked; }),
    sun: (el, ctx) => { ctx.ui.sun = el.checked; draw(ctx); },
    moving: (el, ctx) => { ctx.ui.moving = el.checked; view3d?.revive(); draw(ctx); },
    numbers: (el, ctx) => { ctx.ui.numbers = el.checked; draw(ctx); },
    grid: (el, ctx) => { ctx.ui.grid = el.checked; draw(ctx); },
    wholeYear: (el, ctx) => { ctx.ui.wholeYear = el.checked; ctx.render(); },
    addCrop: (el, ctx) => { if (el.value) addCrop(ctx, sel(ctx), el.value); },
    fruitTree: (el, ctx) => { if (el.value) fruitTree(ctx, sel(ctx), el.value); },
    wishArea: (el, ctx) => ctx.store.commit((p) => { const w = p.wishes.find((x) => x.crop === el.dataset.crop); if (Number(el.value) >= 0) w.area = Number(el.value); }),
    wishVariety: (el, ctx) => ctx.store.commit((p) => { const w = p.wishes.find((x) => x.crop === el.dataset.crop); if (el.value) w.variety = el.value; else delete w.variety; }),
    gardenW: (el, ctx) => plot(ctx, 'w', el), gardenH: (el, ctx) => plot(ctx, 'h', el),
    north: (el, ctx) => ctx.store.commit((p) => { p.garden.north = clamp(Number(el.value) || 0, -360, 360); }),
    bgW: (el, ctx) => ctx.store.commit((p) => { const b = p.background, v = Number(el.value); if (v > 0) { b.h = round((b.h * v) / b.w); b.w = v; } }),
    bgX: (el, ctx) => ctx.store.commit((p) => { p.background.x = Number(el.value) || 0; }), bgY: (el, ctx) => ctx.store.commit((p) => { p.background.y = Number(el.value) || 0; }),
    bgO: (el, ctx) => ctx.store.commit((p) => { p.background.opacity = clamp(Number(el.value) / 100, 0.05, 1); }),
    // fields of the selected object or planting: data-set="o.<field>"
    'o.': (el, ctx, key) => setField(ctx, key, el),
  },
  keys(e, ctx) {
    if (e.target.closest('input, select, textarea, dialog')) return;
    const mod = e.ctrlKey || e.metaKey, mode = Object.keys(MODES)[Number(e.key) - 1];
    if (mode && !mod && !e.altKey) { setMode(ctx, mode); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && ctx.store.selected) { e.preventDefault(); removeSelected(ctx); }
    if (mod && e.key.toLowerCase() === 'd' && ctx.store.selected) { e.preventDefault(); duplicate(ctx); }
  },
};

const sel = (ctx) => ctx.store.selected && ctx.store.find(ctx.store.selected);
/** On a phone the panel is a sheet that comes up from below; on a wide screen this changes nothing. */
function sheet(ctx, open) { ctx.ui.sheet = open; $('.gardenview').classList.toggle('sheet', open); $('.grip').setAttribute('aria-expanded', open); }
function tools(root, k) { $('.drawhint', root).innerHTML = drawHint(k); for (const b of root.querySelectorAll('.tool')) { b.classList.toggle('on', b.dataset.tool === k); b.setAttribute('aria-pressed', b.dataset.tool === k); } }
const plot = (ctx, k, el) => { const v = Number(el.value); if (v >= 1 && v <= 2000) { ctx.store.commit((p) => { p.garden[k] = v; }); canvas.fit(); } };

/** An object dragged from the tools onto the plan. On a phone the tools close first, so that the plan can be seen. */
function fromTools(e, ctx) {
  const type = e.target.closest('.tool')?.dataset.tool;
  if (!type || type === 'select' || ctx.ui.threeD || (e.pointerType === 'touch' && !ctx.ui.toolsOpen)) return;
  let o = null;
  const over = (ev) => { const r = canvas.svg.getBoundingClientRect(), on = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; o = canvas.ghost(on ? ev : null, type); };
  const close = () => { ctx.ui.toolsOpen = false; $('.tools').classList.remove('open'); $('.drawbtn').setAttribute('aria-expanded', false); };
  dragOut(e, { over, drop: () => { close(); if (o) canvas.put(o); else canvas.ghost(null); }, stop: () => { close(); canvas.ghost(null); } });
}
function removeSelected(ctx) {
  const o = sel(ctx);
  if (!canvas.can(o)) return;
  const parent = o.type ? null : o.bed;
  ctx.store.selected = null;
  ctx.store.commit((p) => {
    if (o.type) { p.objects = p.objects.filter((x) => x.id !== o.id); p.plantings = p.plantings.filter((x) => x.bed !== o.id); } else p.plantings = p.plantings.filter((x) => x.id !== o.id);
  });
  if (parent) ctx.store.select(parent);
  removed(ctx.store);
}
function duplicate(ctx) {
  const o = sel(ctx);
  if (!canvas.can(o)) return;
  const copy = { ...clone(o), id: newId(o.type ? 'o' : 'p') };
  delete copy.code; // a number of its own
  if (o.type) { copy.x = round(o.x + (o.w <= o.h ? o.w + 0.5 : 0)); copy.y = round(o.y + (o.w <= o.h ? 0 : o.h + 0.5)); } else { copy.pinned = true; const bed = ctx.store.find(o.bed); if (bed.w >= bed.h) copy.x = round(clamp(o.x + o.w, 0, bed.w - o.w)); else copy.y = round(clamp(o.y + o.h, 0, bed.h - o.h)); }
  ctx.store.commit((p) => (o.type ? p.objects : p.plantings).push(copy));
  ctx.store.select(copy.id);
}

/** Put a crop in the first free stretch of the bed; where nothing is free it goes on top and the check says so. */
export function addCrop(ctx, bed, id) {
  const crop = CROP.get(id), p = ctx.project, across = Math.min(bed.w, bed.h), long = Math.max(bed.w, bed.h), horizontal = bed.w >= bed.h;
  const q = { id: newId('p'), crop: id, bed: bed.id, year: p.year, x: 0, y: 0, w: bed.w, h: bed.h, method: defaultMethod(crop), pinned: true };
  const w = windowOf(crop, ctx.a.climate, envOf(p, bed), q.method);
  if (w.last == null && suitability(crop, ctx.a.climate).level === 'cover' && !COVERED.has(envOf(p, bed))) q.cover = 'fleece';
  const s = schedule(p, ctx.a.climate, q);
  const busy = ctx.a.plan.filter((x) => x.p.bed === bed.id && x.s.from <= s.to && x.s.to >= s.from).map(({ p: o }) => (horizontal ? [o.x, o.x + o.w] : [o.y, o.y + o.h])).sort((a, b) => a[0] - b[0]);
  let at = 0, best = [0, 0];
  for (const [a, b] of [...busy, [long, long]]) { if (a - at > best[1] - best[0]) best = [at, a]; at = Math.max(at, b); }
  const usual = bed.type === 'field' ? long / 2 : crop.kind === 'tree' ? crop.space[0] / 100 : Math.max(1, (crop.space[1] / 100) * 2);
  const [from, len] = best[1] - best[0] >= 0.1 ? [best[0], Math.min(best[1] - best[0], usual)] : [0, Math.min(long, usual)];
  Object.assign(q, horizontal ? { x: round(from), y: 0, w: round(len), h: across } : { x: 0, y: round(from), w: across, h: round(len) });
  ctx.ui.wholeYear = true;
  ctx.store.commit((x) => x.plantings.push(q));
  ctx.store.select(q.id);
}

/** A drawn tree becomes a small orchard with that fruit in it. */
function fruitTree(ctx, tree, crop) {
  const field_ = newObject('field', tree.x, tree.y, { w: Math.max(3, tree.w), h: Math.max(3, tree.h), rot: tree.rot ?? 0, ...(tree.name ? { name: tree.name } : {}), ...(tree.note ? { note: tree.note } : {}) });
  const q = { id: newId('p'), crop, bed: field_.id, year: ctx.project.year, x: 0, y: 0, w: field_.w, h: field_.h, method: defaultMethod(CROP.get(crop)), pinned: true };
  ctx.ui.wholeYear = true; ctx.store.selected = null;
  ctx.store.commit((p) => { p.objects = p.objects.filter((o) => o.id !== tree.id); p.objects.push(field_); p.plantings.push(q); });
  ctx.store.select(q.id);
}

/** The later sowings of the selected planting, as asked in the panel; what is left out is said with the reason. */
function sowTurns(ctx) {
  const p = sel(ctx), whole = (id, a, b, usual) => { const v = Number($(id).value); return v ? clamp(Math.round(v), a, b) : usual; };
  if (!p?.crop || ctx.ui.mode === 'look') return;
  const ask = { every: whole('#turnDays', 3, 180, CROP.get(p.crop).repeat ?? DAYS), times: whole('#turnTimes', 2, MOST, TIMES) }, { add, skipped } = turns(ctx.project, ctx.a.climate, p, { ...ask, from: today() });
  const why = Object.entries(WHY_NOT).map(([k, text]) => [skipped.filter((x) => x.why === k).map((x) => dayText(x.day)), t(text)]).filter(([days]) => days.length).map(([days, text]) => `${days.join(', ')}: ${text}`).join(' · ');
  const text = `${add.length === 1 ? t('1 sowing added.') : add.length ? t('{n} sowings added.', { n: add.length }) : t('No sowing added.')}${why ? ` ${t('Left out')}: ${why}.` : ''}`;
  ctx.ui.turns = { id: p.id, ...ask };
  if (!add.length) { toast(text, null, 7000); return; }
  if (!ctx.ui.threeD) ctx.ui.wholeYear = true;
  ctx.store.commit((x) => { x.plantings.find((q) => q.id === p.id).pinned = true; x.plantings.push(...add); }); removed(ctx.store, text);
}

function setField(ctx, key, el) {
  const o = sel(ctx), v = el.type === 'checkbox' ? el.checked : el.value, n = Number(v);
  ctx.store.commit((p) => {
    if (key === 'left') moveTo(p, o, n + o.w / 2, o.y); else if (key === 'top') moveTo(p, o, o.x, n + o.h / 2);
    else if (key === 'w' || key === 'h') {
      if (!(n >= 0.05 && n <= 2000)) return;
      if (o.type) { o[key] = n; canvas.shrink(o); } else { const bed = ctx.store.find(o.bed); o[key] = Math.min(n, bed[key]); const c = key === 'w' ? 'x' : 'y'; o[c] = round(clamp(o[c], 0, bed[key] - o[key])); }
    } else if (['height', 'ph', 'rot'].includes(key)) { if (v === '') delete o[key]; else if (Number.isFinite(n)) o[key] = key === 'height' ? clamp(n, 0, 60) : key === 'ph' ? clamp(n, 3, 10) : clamp(n, -360, 360); }
    else if (key === 'crop') { o.crop = v; o.method = defaultMethod(CROP.get(v)); delete o.start; delete o.variety; }
    else if (key === 'code') { if (!renumber(p, o, v.trim())) toast(t('Use at most 6 letters and digits, such as F12.')); }
    else if (key === 'year') { if (n >= 1990 && n <= p.year) { o.year = Math.round(n); delete o.start; } }
    else if (key === 'days' || key === 'shift') { const c = CROP.get(o.crop), d = key === 'shift' ? n : n - daysOf(c, o.method ?? defaultMethod(c)); if (v !== '' && Math.abs(d) <= 120) setVariety(p, o.crop, o.variety, d); }
    else if (key === 'variety') { if (v.trim()) o.variety = v.trim(); else delete o.variety; }
    else if (key === 'start') { const d = fromIso(v); if (d) o.start = v; else delete o.start; }
    else if (key === 'fleece') { if (v) o.cover = 'fleece'; else delete o.cover; }
    else if (v === '' || v === false) delete o[key]; else o[key] = v;
    if (!o.type) o.pinned = true;
  });
}

// --- the panel --------------------------------------------------------------------------------------------------------
function side(ctx) {
  if (ctx.ui.tab === 'wish') return wishPanel(ctx);
  if (ctx.ui.tab === 'checks') return checkPanel(ctx);
  const o = sel(ctx);
  return !o ? plotPanel(ctx) : o.type ? objectPanel(ctx, o) : plantingPanel(ctx, o);
}
/** The letter all beds share, or nothing. */
const letterOf = (list) => { const s = new Set(list.map((b) => b.code.replace(/\d+$/, ''))); return s.size === 1 && list.some((b) => b.type !== 'bed') || (s.size === 1 && ![...s].includes('B')) ? [...s][0] : ''; };
/** A way to the mode in which this can be changed; while looking there is none in the panel. */
const toMode = (mode, text) => `<div class="row">${button('mode', text, { 'data-mode': mode })}</div>`;
function plotPanel(ctx) {
  const { project: p, a } = ctx, c = a.climate, list = beds(p), m2 = list.reduce((s, b) => s + area(b), 0), y = p.year;
  const kg = a.harvest.reduce((s, r) => s + r.expected, 0), bg = p.background;
  const next = !list.length ? [T('Draw a bed to begin, or choose another tool.'), T('Draw a bed'), 'drawBed'] : !p.wishes.length && !p.plantings.length ? [T('Now say what you want to grow.'), T('To the wish list'), 'toTab'] : !a.plan.length ? [T('The beds are still empty. The app finds the best place and time for your wishes.'), 'Fill the beds', 'suggest'] : null;
  return `<h2>${esc(t('This garden'))}</h2>
    ${next ? `<div class="next"><p>${esc(t(next[0]))}</p>${button(next[2], next[1], { cls: 'primary', 'data-to': 'wish' })}</div>` : ''}
    <dl class="facts"><div><dt>${esc(t('Bed area'))}</dt><dd>${esc(areaText(m2))}</dd></div><div><dt>${esc(t('Expected harvest'))}</dt><dd>${esc(kgText(kg))}</dd></div>
      <div><dt>${esc(t('Last spring frost'))}</dt><dd>${esc(dayText(dayOf(y, c.last[0][c.careful ? 1 : 0])))}</dd></div><div><dt>${esc(t('First autumn frost'))}</dt><dd>${esc(dayText(dayOf(y, c.first[0][0])))}</dd></div></dl>
    <p class="muted">${esc(c.station.name)} · ${esc(t('growing zone {zone}', { zone: c.zone }))} <button type="button" class="link" data-act="settings">${esc(t('Change'))}</button></p>
    <h3>${esc(t('Beds'))} <span class="muted">${list.length}</span></h3>
    ${[...list].sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true })).map((b) => { const in_ = a.plan.filter((x) => x.p.bed === b.id), crops = [...new Map(in_.map((x) => [x.s.crop.id, x.s.crop])).values()]; return `<button type="button" class="listrow bedrow" data-act="pick" data-id="${esc(b.id)}"><b class="tag">${esc(b.code)}</b><span>${b.name ? `<b>${esc(b.name)}</b> ` : ''}${crops.length ? crops.slice(0, 6).map((x) => `<span class="crop">${dot(x)}${esc(L(x.name))}</span>`).join(' ') + (crops.length > 6 ? ` +${crops.length - 6}` : '') : `<span class="muted">${esc(t('empty'))}</span>`}</span><span class="muted">${esc(areaText(area(b)))}</span></button>`; }).join('') || `<p class="muted">${esc(t('No beds yet.'))}</p>`}
    ${ctx.ui.mode !== 'plan' ? toMode('plan', T('Change the floor plan')) : `<details class="fold"><summary>${esc(t('Size of the plot and north'))}</summary>
      ${field('Width (m)', number('gardenW', p.garden.w, { min: 1, max: 2000 }))}${field('Length (m)', number('gardenH', p.garden.h, { min: 1, max: 2000 }))}
      ${field('North points to (°)', number('north', p.garden.north, { min: -360, max: 360, step: 5 }))}
      <p class="hint">${esc(t('0° is up. The sun hours follow from this and from the height of buildings, trees and hedges.'))}</p></details>
    <details class="fold"${bg ? ' open' : ''}><summary>${esc(t('Picture underneath'))}</summary>
      ${bg ? `${field('Width of the picture (m)', number('bgW', bg.w, { min: 0.5 }))}${field('From the left (m)', number('bgX', bg.x))}${field('From the top (m)', number('bgY', bg.y))}${field('Visibility (%)', number('bgO', Math.round((bg.opacity ?? 0.5) * 100), { min: 5, max: 100, step: 5 }))}<div class="row">${button('removePicture', 'Remove picture')}</div>`
    : `<p class="hint">${esc(t('Use a map, sketch or aerial photo as a base and draw over it. The picture is kept with the garden; a share link does not hold it.'))}</p><div class="row">${button('picture', 'Choose picture…')}</div>`}</details>
    ${list.length > 1 ? `<details class="fold"><summary>${esc(t('Number the beds'))}</summary><div class="row"><label for="codeLetter">${esc(t('Letter'))}</label> <input id="codeLetter" class="letter" maxlength="3" value="${esc(letterOf(list))}">${button('numberBeds', 'Number again')}</div><p class="hint">${esc(t('From top left to bottom right. Without a letter: B for beds, F for fields, C for cold frames.'))}</p></details>` : ''}`}`;
}
const photosIn = (body) => showPhotos(body, t('This photo is on another device.'));
/** What grew in this bed, what was weighed there and what was written about it. */
function backThen(ctx, id) {
  const { project: p } = ctx, years = lookBack(p, id);
  if (!years.length) return '';
  const crop = (x) => `<li>${dot(x.crop)}${esc(L(x.crop.name))}${x.kg ? ` <b>${esc(kgText(x.kg))}</b>${x.m2 ? ` <span class="muted">${num(x.kg / x.m2, 1)} kg/m²</span>` : ''}` : ''}</li>`;
  const note = (j) => `<li><span aria-hidden="true">${LOG[j.type][0]}</span><div>${j.crop ? `<b>${esc(L(CROP.get(j.crop).name))}</b>` : `<b>${esc(t(LOG[j.type][1]))}</b>`}${j.litres != null ? ` · ${num(j.litres)} l` : ''}${j.text ? `<p>${esc(j.text)}</p>` : ''}${j.photos?.length ? `<div class="photos">${j.photos.map((x) => `<button type="button" data-act="photo" data-id="${esc(x)}" aria-label="${esc(t('Show the photo'))}"><img data-photo="${esc(x)}" alt=""></button>`).join('')}</div>` : ''}<small class="muted">${esc(dayText(fromIso(j.date)))}</small></div></li>`;
  return `<details class="fold back-then"><summary>${esc(t('Looking back at this bed'))}</summary>${years.map((y) => `<h3>${y.year}</h3>${y.crops.length ? `<ul class="grew">${y.crops.map(crop).join('')}</ul>` : ''}${y.notes.length ? `<ul class="log">${y.notes.slice(0, 40).map(note).join('')}</ul>` : ''}`).join('')}</details>`;
}
/** What is to be done here, and buttons to write down what was done. */
function jobsHere(ctx, bed, planting = null) {
  const list = bedJobs(ctx, bed).filter((x) => !planting || x.keys.some((k) => k.startsWith(`${planting.id}.`)));
  return list.length ? `<section class="jobs"><h3>${esc(t('To do here'))} <span class="muted">${list.length}</span></h3><ul class="tasks">${list.map((x) => item(ctx, x, true)).join('')}</ul></section>` : '';
}
function objectPanel(ctx, o) {
  const plan = ctx.ui.mode === 'plan', def = OBJECTS[o.type], { a, project: p } = ctx, env = def.plant ? envOf(p, o) : null;
  const plants = a.plan.filter((x) => x.p.bed === o.id).sort((x, y) => x.s.from - y.s.from), hist = def.plant ? history(p, o.id, p.year) : [];
  return `<button type="button" class="link back" data-act="pick" data-id="">← ${esc(t('This garden'))}</button>
    <h2>${esc(def.plant ? bedName(p, o.id) : o.name || t(def.label))} <span class="muted">${esc(areaText(area(o)))}</span></h2>
    ${def.plant ? `${plan ? toMode('plant', T('Plant this bed')) : ctx.ui.mode === 'look' ? '' : `<label class="add"><span>${esc(t('Add a crop'))}</span><select data-set="addCrop">${cropOptions('', (c) => (o.type === 'field' || c.kind !== 'tree') && !(COVERED.has(env) && c.gh === 0), 'Choose…')}</select></label>`}
      <div class="plantlist">${plants.map((x) => row(x)).join('') || `<p class="muted">${esc(t('Nothing planned in {year} yet.', { year: p.year }))}</p>`}</div>${plan ? '' : `${jobsHere(ctx, o.id)}<div class="row">${button('log', 'Write in the diary', { 'data-type': 'note', 'data-bed': o.id })}${button('ailment', 'Something wrong with a plant?', { 'data-bed': o.id })}</div>${backThen(ctx, o.id)}`}
      <p class="hint">${esc(t(ENVS[env].label))} · ${esc(t('about {n} hours of sun a day', { n: num(a.sunOf(o), 0) }))}${hist.length ? `<br>${esc(t('Before'))}: ${hist.slice(0, 4).map((h) => `${h.year} ${h.fams.map((f) => esc(L(FAMILIES[f].name))).join(', ')}`).join(' · ')}` : ''}</p>` : ''}
    ${plan ? '' : `${o.note ? `<p>${esc(o.note)}</p>` : ''}${ctx.ui.mode === 'plant' ? toMode('plan', T('Change this on the floor plan')) : ''}`}${!plan ? '' : `${def.container ? `<p class="hint">${esc(t('Draw beds inside it: they move along and get its climate.'))}</p>` : ''}
    ${o.type === 'tree' ? `<label class="add"><span>${esc(t('Is it a fruit tree? Which one'))}</span><select data-set="fruitTree">${cropOptions('', (c) => c.kind === 'tree', 'Choose…')}</select></label><p class="hint">${esc(t('It then gets its harvest, jobs and shade by age.'))}</p>` : ''}
    ${def.plant ? field('Number', input('o.code', o.code, { maxlength: 6 })) : ''}
    ${field('Name', input('o.name', o.name, { maxlength: 80 }))}
    <div class="pair">${field('Width (m)', number('o.w', o.w, { min: 0.05, max: 2000 }))}${field('Length (m)', number('o.h', o.h, { min: 0.05, max: 2000 }))}</div>
    ${def.plant ? `<details class="fold"><summary>${esc(t('Position, soil and more'))}</summary>` : ''}<div class="pair">${field('From the left (m)', number('o.left', round(o.x - o.w / 2)))}${field('From the top (m)', number('o.top', round(o.y - o.h / 2)))}</div>
    ${field('Turn (°)', number('o.rot', o.rot || 0, { step: 5 }))}
    ${def.height ? field('Height (m)', number('o.height', o.height ?? def.height, { min: 0, max: 60 })) : ''}
    ${def.container ? field('Kept frost-free (heated)', check('o.heated', o.heated)) : ''}
    ${def.plant ? `${o.type === 'bed' ? field('Raised bed', check('o.raised', o.raised)) : ''}${field('Soil', select('o.soil', [['', '–'], ...Object.entries(SOILS).map(([k, v]) => [k, t(v)])], o.soil))}${field('Soil pH', number('o.ph', o.ph, { min: 3, max: 10, step: 0.1 }))}</details>` : ''}
    ${field('Note', `<textarea data-set="o.note" rows="2" maxlength="2000">${esc(o.note)}</textarea>`)}
    <div class="row">${button('duplicate', 'Duplicate')}${button('remove', 'Delete', { cls: 'danger' })}</div>`}`;
}
const row = ({ p, s }) => `<button type="button" class="listrow" data-act="pick" data-id="${esc(p.id)}">${dot(s.crop)}<b>${esc(L(s.crop.name))}</b>${p.variety ? ` <span class="muted">${esc(p.variety)}</span>` : ''}<small>${esc(dayText(s.from))} – ${s.crop.perennial ? esc(t('perennial')) : esc(dayText(s.to))}${s.harvest != null ? ` · ${esc(t('harvest from {date}', { date: dayText(s.harvest) }))}` : ''}</small></button>`;

function plantingPanel(ctx, p) {
  const { a, project } = ctx, s = a.plan.find((x) => x.p.id === p.id)?.s ?? schedule(project, a.climate, p), c = s.crop, n = plantCount(p, c), need = seedNeed(p, c, s.method);
  const w = s.window, own = a.checks.filter((m) => m.ref === p.id), others = a.plan.filter((x) => x.p.bed === p.bed && x.p.id !== p.id).map((x) => x.s.crop);
  const good = [...new Set(others.filter((o) => c.good.includes(o.id) || o.good.includes(c.id)))];
  const shift = shiftOf(project, c, p.variety), weighed = project.journal.filter((j) => j.type === 'harvest' && j.crop === c.id && j.bed === p.bed && j.date.startsWith(String(project.year))).reduce((sum, j) => sum + (j.kg ?? 0), 0);
  const line = (label, day) => (day == null ? '' : `<div><dt>${esc(t(label))}</dt><dd>${esc(dayText(day))}</dd></div>`);
  return `<button type="button" class="link back" data-act="pick" data-id="${esc(p.bed)}">← ${esc(bedName(project, p.bed))}</button>
    <h2>${dot(c)}${esc(L(c.name))} <button type="button" class="link" data-act="cropInfo" data-crop="${c.id}">${esc(t('About this crop'))}</button></h2>
    ${own.map(message).join('')}
    <dl class="facts">${line('Sow indoors', s.sow)}${line(s.method === 'direct' && !c.sets ? 'Sow outside' : 'Plant out', s.from)}${line('First harvest', s.harvest)}${line('Bed free', c.perennial ? null : s.to)}
      <div><dt>${esc(t('Plants'))}</dt><dd>${n == null ? `${num(need.grams, 0)} g ${esc(t('seed'))}` : num(n, 0)}</dd></div><div><dt>${esc(t('Expected'))}</dt><dd>${c.yield ? esc(kgText(c.perennial && s.harvest == null ? 0 : expectedKg(p, s, project.year))) : '–'}</dd></div>${weighed ? `<div><dt>${esc(t('Weighed'))}</dt><dd>${esc(kgText(weighed))}</dd></div>` : ''}</dl>
    <div class="row">${c.yield ? button('log', 'Write down a harvest', { 'data-type': 'harvest', 'data-crop': c.id, 'data-bed': p.bed }) : ''}${button('log', 'Write in the diary', { 'data-type': 'note', 'data-crop': c.id, 'data-bed': p.bed })}${button('ailment', 'Something wrong with a plant?', { 'data-crop': c.id, 'data-bed': p.bed })}</div>${jobsHere(ctx, p.bed, p)}
    ${field('Crop', `<select data-set="o.crop">${cropOptions(c.id)}</select>`)}
    ${field('Variety', input('o.variety', p.variety, { maxlength: 80, list: 'sorts' }))}${sortList('sorts', ctx, c.id)}
    ${p.variety ? (c.perennial ? field('Days earlier (−) or later (+)', number('o.shift', shift, { min: -120, max: 120, step: 1 })) : field('Days to harvest', number('o.days', daysOf(c, s.method) + shift, { min: 15, max: 400, step: 1 }))) + `<p class="hint">${esc(c.perennial ? t('Compared with the usual time; for this variety everywhere in the garden.') : t('Usual: {n}. For this variety everywhere in the garden.', { n: daysOf(c, s.method) }))}</p>` : ''}
    ${field('How', select('o.method', methodsOf(c).map((m) => [m, t(c.sets && m !== 'indoor' ? 'Plant sets or tubers' : METHOD[m])]), s.method))}
    ${field(s.method === 'direct' && !c.sets ? 'Sow outside on' : 'Plant out on', input('o.start', p.start ?? toIso(s.from), { type: 'date' }))}
    ${w.start != null && w.last != null && !c.perennial ? `<p class="hint">${esc(t('Possible here from {a} to {b}.', { a: dayText(dayOf(p.year, w.start)), b: dayText(dayOf(p.year, w.last)) }))}</p>` : ''}
    ${c.perennial ? field('Planted in (year)', number('o.year', p.year, { min: 1990, max: project.year, step: 1 })) + `<p class="hint">${esc(t('First harvest in {year}. Is it in the garden already? Enter the year it was planted.', { year: p.year + c.perennial.first }))}</p>` : ''}
    ${COVERED.has(s.env) || s.env === 'frame' || c.perennial ? '' : field('Under fleece at first', check('o.fleece', p.cover === 'fleece'))}
    <div class="pair">${field('Width (m)', number('o.w', p.w, { min: 0.05 }))}${field('Length (m)', number('o.h', p.h, { min: 0.05 }))}</div>
    ${ctx.ui.mode === 'look' || !inTurns(c) ? '' : turnsPart(ctx, p, c)}${field('Note', `<textarea data-set="o.note" rows="2" maxlength="2000">${esc(p.note)}</textarea>`)}
    <p class="tip">${esc(L(c.tip))}</p>
    ${good.length ? `<p class="hint">${esc(t('Good company here'))}: ${good.map((g) => esc(L(g.name))).join(', ')}</p>` : ''}
    <div class="row">${button('duplicate', 'Duplicate')}${p.pinned ? button('unpin', 'Let the app plan it', { title: t('A new suggestion may then move or replace it') }) : ''}${button('remove', 'Delete', { cls: 'danger' })}</div>`;
}

function turnsPart({ ui }, p, c) {
  const ask = ui.turns?.id === p.id ? ui.turns : { every: c.repeat ?? DAYS, times: TIMES };
  return `<details class="fold turns"><summary>${esc(t('Sow in turns'))}</summary><p class="hint">${esc(t('A little every few weeks instead of everything at once. The later sowings go where this bed is free by then; what comes too late or has no room is left out.'))}</p>
    <div class="pair"><div class="field"><label for="turnDays">${esc(t('Every … days'))}</label><input id="turnDays" type="number" min="3" max="180" step="1" inputmode="numeric" value="${ask.every}"></div><div class="field"><label for="turnTimes">${esc(t('Times, with this one'))}</label><input id="turnTimes" type="number" min="2" max="${MOST}" step="1" inputmode="numeric" value="${ask.times}"></div></div>
    <div class="row">${button('turns', 'Add the later sowings')}</div></details>`;
}

const WHY = { climate: 'does not ripen here', greenhouse: 'needs a greenhouse', rotation: 'no bed free after the rotation', space: 'no room', late: 'too late for this year' };
function wishPanel(ctx) {
  const { project: p, a, ui } = ctx, planted = (id) => a.plan.filter((x) => x.p.crop === id && (x.p.year === p.year || x.s.crop.perennial)).reduce((s, x) => s + x.p.w * x.p.h, 0);
  const total = p.wishes.reduce((s, w) => s + w.area, 0), room = beds(p).reduce((s, b) => s + area(b), 0);
  const sorts = (w) => { const list = sortNames(ctx, w.crop); if (w.variety && !list.includes(w.variety)) list.unshift(w.variety); return list.length ? `<select data-set="wishVariety" data-crop="${esc(w.crop)}" aria-label="${esc(t('Variety'))}">${options([['', '–'], ...list.map((n) => [n, n])], w.variety ?? '')}</select>` : ''; };
  return `<h2>${esc(t('What do you want to grow?'))}</h2>
    <p class="hint">${esc(t('Say how many square metres you want of each crop. The app then looks for the best bed and time, with rotation, neighbours, sun and your climate.'))}</p>
    <div class="row">${button('suggest', 'Fill the beds', { cls: 'primary' })}${button('clearPlan', 'Clear suggestions')}</div>
    <p><label class="inline"><input type="checkbox" data-set="fill"${p.settings.fill ? ' checked' : ''}> ${esc(t('Also use what stays empty'))}</label> <small class="muted">${esc(t('More greenhouse crops from your list under cover; on the fields clover before next year’s grain (one field a year) and phacelia as green manure. Works at the next “Fill the beds”.'))}</small></p>
    <p><label class="inline"><input type="checkbox" data-set="strips"${p.settings.strips ? ' checked' : ''}> ${esc(t('Carrots and onions in turns'))}</label> <small class="muted">${esc(t('In strips next to each other. It helps a little against carrot fly while the onions are young; the net stays necessary.'))}</small></p>
    <table class="wishes"><thead><tr><th>${esc(t('Crop'))}</th><th class="num">m²</th><th class="num">${esc(t('In plan'))}</th><th></th></tr></thead><tbody>
    ${p.wishes.map((w) => { const c = CROP.get(w.crop), lack = ui.missing?.find((m) => m.crop === w.crop), got = planted(w.crop); return `<tr><td>${dot(c)}<button type="button" class="link" data-act="cropInfo" data-crop="${c.id}">${esc(L(c.name))}</button>${lack && got < w.area * 0.9 ? `<small class="warn">${esc(t(WHY[lack.why]))}</small>` : ''}${sorts(w)}</td><td class="num"><input type="number" min="0" step="0.5" data-set="wishArea" data-crop="${c.id}" value="${w.area}" aria-label="${esc(L(c.name))} m²"></td><td class="num">${num(got, got < 10 ? 1 : 0)}</td><td><button type="button" class="x" data-act="removeWish" data-crop="${c.id}" aria-label="${esc(t('Remove {crop}', { crop: L(c.name) }))}">×</button></td></tr>`; }).join('')}
    </tbody><tfoot><tr><th>${esc(t('Total'))}</th><th class="num">${num(total, 0)}</th><th class="num">${esc(t('of {n} m² bed', { n: num(room, 0) }))}</th><th></th></tr></tfoot></table>
    <div class="addwish"><label for="wishCrop" class="sr">${esc(t('Crop'))}</label><select id="wishCrop">${cropOptions('', (c) => possible(ctx, c) && !p.settings.avoid.includes(c.id), 'Choose…')}</select><label for="wishArea" class="sr">m²</label><input id="wishArea" type="number" min="0.5" step="0.5" value="2">${button('addWish', 'Add')}</div>
    <p class="hint">${esc(t('Only crops that can succeed at your place are in this list.'))} <button type="button" class="link" data-act="goto" data-to="self">${esc(t('Work out areas for self-sufficiency'))}</button></p>`;
}
export function message(m) {
  const v = { ...m.params };
  for (const k of ['crop', 'other']) if (v[k]) v[k] = L(CROP.get(v[k]).name);
  if (v.fam) v.family = L(FAMILIES[v.fam].name);
  if (v.day != null) v.date = dayText(v.day);
  const text = esc(t(m.text, v)), mark = { error: '✕', warn: '!', info: 'i' }[m.level];
  return m.ref ? `<button type="button" class="msg ${m.level}" data-act="pick" data-id="${esc(m.ref)}"><b aria-hidden="true">${mark}</b> ${text}</button>` : `<div class="msg ${m.level}"><b aria-hidden="true">${mark}</b> ${text}</div>`;
}
function checkPanel({ a }) {
  return `<h2>${esc(t('Checks'))}</h2>${a.checks.map(message).join('') || `<div class="msg ok">✓ ${esc(t('Nothing to report: rotation, season, space and neighbours are fine.'))}</div>`}<p class="hint">${esc(t(NOT_CHECKED))}</p>`;
}
/** Load a picture, made smaller so that it fits in the browser's storage. */
export async function loadPicture(ctx, file) {
  try {
    const img = await createImageBitmap(file), f = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    ctx.store.commit((p) => { p.background = { src: c.toDataURL('image/jpeg', 0.75), x: 0, y: 0, w: p.garden.w, h: round((p.garden.w * c.height) / c.width), opacity: 0.5 }; });
    toast(t('Now set the real width of the picture in the panel.'));
  } catch { toast(t('This picture cannot be read. Use a JPG or PNG.')); }
}

