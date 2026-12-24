// The dialogs for what the user adds: own crops, own jobs and own recipes.
import { CROP } from '../data/crops.js';
import { RECIPE_KINDS } from '../data/recipes.js';
import { newId } from '../core/model.js';
import { toIso, today, fromIso } from '../core/dates.js';
import { T } from '../core/text.js';
import { t, num } from './i18n.js';
import { esc, dialog, options, cropOptions, toast, bedName } from './dom.js';

const buttons = (old) => `<div class="buttons">${old ? `<button class="btn danger" value="delete" formnovalidate>${esc(t('Delete'))}</button>` : ''}<button class="btn" value="" formnovalidate>${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Save'))}</button></div>`;
const amount = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? undefined : Number(v));
const put = (list, x) => { const i = list.findIndex((y) => y.id === x.id); if (i < 0) list.push(x); else list[i] = x; };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

/** Is the crop used somewhere? Then it cannot simply go. */
const inUse = (p, id) => ['plantings', 'wishes', 'seeds', 'journal', 'pantry', 'varieties'].some((k) => p[k].some((x) => x.crop === id)) || p.recipes.some((r) => r.garden.some((g) => g.any.includes(id)));
export async function cropForm(ctx, id = null) {
  const old = ctx.project.crops.find((x) => x.id === id);
  const usual = (f) => { // the catalogue's values as an example in the empty fields
    const c = CROP.get(f.elements.like.value), set = (k, v) => { f.elements[k].placeholder = v ?? ''; };
    set('days', c && !c.perennial ? c.tdays ?? c.days : ''); f.elements.days.disabled = Boolean(c?.perennial);
    set('inRow', c?.space[0]); set('between', c?.space[1]); set('yield', c && num(c.yield, 2));
  };
  const n = (k, label, o) => `<label>${esc(t(label))} <input type="number" name="${k}" value="${old?.[k] ?? ''}" ${o}></label>`;
  const r = await dialog(`<h2>${esc(old ? old.name : t('Own crop'))}</h2><p class="hint">${esc(t('Choose a crop that it resembles: season, frost, family, neighbours and care come from there. Leave empty what is the same.'))}</p>
    <div class="formgrid"><label>${esc(t('Name'))} <input name="name" maxlength="60" required value="${esc(old?.name)}"></label>
    <label>${esc(t('Resembles'))} <select name="like" required>${cropOptions(old?.like ?? '', (c) => !c.own, 'Choose…')}</select></label>
    ${n('days', T('Days to harvest'), 'min="15" max="400"')}${n('inRow', T('In the row (cm)'), 'min="1" max="1000"')}${n('between', T('Between rows (cm)'), 'min="1" max="1000"')}${n('yield', T('Harvest (kg per m²)'), 'min="0" max="50" step="any"')}</div>
    <p class="hint">${esc(t('Days to harvest count from planting out for crops you raise first, else from sowing.'))}</p>${buttons(old)}`, { cls: 'wide', onReady: (f) => { usual(f); f.elements.like.onchange = () => usual(f); } });
  if (r?.action === 'delete') {
    if (inUse(ctx.project, id)) { toast(t('This crop is still in the plan, the diary or a list. Remove it there first.')); return; }
    ctx.store.commit((p) => { p.crops = p.crops.filter((x) => x.id !== id); p.settings.avoid = p.settings.avoid.filter((x) => x !== id); });
  }
  if (r?.action !== 'ok' || !r.data.name.trim() || !CROP.has(r.data.like)) return;
  const d = r.data;
  ctx.store.commit((p) => put(p.crops, clean({ id: old?.id ?? newId('x'), name: d.name.trim(), like: d.like, days: amount(d.days), inRow: amount(d.inRow), between: amount(d.between), yield: amount(d.yield) })));
  toast(t('{crop} is in all lists now.', { crop: d.name.trim() }));
}

const EVERY = { '': T('Once'), week: T('Every week'), fortnight: T('Every two weeks'), month: T('Every month'), year: T('Every year') };
export async function jobForm(ctx, id = null) {
  const p = ctx.project, old = p.jobs.find((x) => x.id === id), places = p.objects.filter((o) => o.code || o.name);
  const r = await dialog(`<h2>${esc(t('Own job'))}</h2><div class="formgrid"><label>${esc(t('What'))} <input name="title" maxlength="120" required value="${esc(old?.title)}"></label>
    <label>${esc(t('Date'))} <input type="date" name="date" required value="${old?.date ?? toIso(today())}"></label>
    <label>${esc(t('Repeat'))} <select name="every">${options(Object.entries(EVERY).map(([k, v]) => [k, t(v)]), old?.every ?? '')}</select></label>
    <label>${esc(t('Where'))} <select name="bed"><option value="">–</option>${options(places.map((o) => [o.id, o.code ? bedName(p, o.id) : o.name]), old?.bed ?? '')}</select></label>
    <label class="full">${esc(t('Note'))} <textarea name="note" rows="2" maxlength="2000">${esc(old?.note)}</textarea></label></div>${buttons(old)}`);
  if (r?.action === 'delete') ctx.store.commit((q) => { q.jobs = q.jobs.filter((x) => x.id !== id); for (const k of Object.keys(q.done)) if (k.startsWith(`${id}.`)) delete q.done[k]; });
  if (r?.action !== 'ok' || !r.data.title.trim() || fromIso(r.data.date) == null) return;
  const d = r.data;
  ctx.store.commit((q) => put(q.jobs, clean({ id: old?.id ?? newId('t'), title: d.title.trim(), date: d.date, every: d.every, bed: d.bed, note: d.note.trim() })));
}

const ROWS = 8;
export async function recipeForm(ctx, KIND, DIET, id = null) {
  const old = ctx.project.recipes.find((x) => x.id === id), edible = (c) => c.yield > 0 && c.kind !== 'green';
  const row = (i) => { const g = old?.garden[i]; return `<div class="formrow ingredient"><label>${esc(t(i ? 'Crop' : 'Main ingredient'))} <select name="c${i}"${i ? '' : ' required'}>${cropOptions(g?.any[0] ?? '', edible, i ? '–' : 'Choose…')}</select></label><label>${esc(t('g per eater'))} <input type="number" name="g${i}" min="0" max="100000" step="any" value="${g?.g ?? ''}"${i ? '' : ' required'}></label>${i ? `<label class="inline"><input type="checkbox" name="o${i}"${g?.optional ? ' checked' : ''}> ${esc(t('may be left out'))}</label>` : ''}</div>`; };
  const r = await dialog(`<h2>${esc(old ? old.name : t('Own recipe'))}</h2><div class="formgrid"><label>${esc(t('Name'))} <input name="name" maxlength="120" required value="${esc(old?.name)}"></label>
    <label>${esc(t('Kind'))} <select name="kind">${options(RECIPE_KINDS.filter((k) => k !== 'keep').map((k) => [k, t(KIND[k])]), old?.kind ?? 'main')}</select></label>
    <label>${esc(t('Diet'))} <select name="diet">${options(Object.entries(DIET).map(([k, v]) => [k, t(v)]), old?.diet ?? 'all')}</select></label>
    <label>${esc(t('Minutes'))} <input type="number" name="minutes" min="1" max="2000" value="${old?.minutes ?? 30}"></label></div>
    <h3>${esc(t('From the garden'))}</h3>${Array.from({ length: Math.max(ROWS, old?.garden.length ?? 0) }, (_, i) => row(i)).join('')}
    <div class="formgrid"><label class="full">${esc(t('Also needed, one per line'))} <textarea name="extra" rows="3" maxlength="2000">${esc(old?.extra)}</textarea></label>
    <label class="full">${esc(t('How'))} <textarea name="how" rows="5" maxlength="8000">${esc(old?.how)}</textarea></label></div>
    <p class="hint">${esc(t('For keeping food use the ways under Winter store: those have been compared with safety advice, an own recipe has not.'))}</p>${buttons(old)}`, { cls: 'wide' });
  if (r?.action === 'delete') ctx.store.commit((p) => { p.recipes = p.recipes.filter((x) => x.id !== id); });
  if (r?.action !== 'ok' || !r.data.name.trim()) return;
  const d = r.data, garden = [];
  for (let i = 0; `c${i}` in d; i++) if (CROP.has(d[`c${i}`])) garden.push({ any: [...new Set([d[`c${i}`], ...(old?.garden[i]?.any[0] === d[`c${i}`] ? old.garden[i].any : [])])], g: amount(d[`g${i}`]) ?? 0, ...(d[`o${i}`] ? { optional: true } : {}) });
  if (!garden.length) return;
  ctx.store.commit((p) => put(p.recipes, clean({ id: old?.id ?? newId('r'), name: d.name.trim(), kind: d.kind, diet: d.diet, minutes: amount(d.minutes) ?? 30, garden, extra: d.extra.trim(), how: d.how.trim() })));
  toast(t('Saved. The recipe shows up when its main ingredient is there.'));
}
export const varietyText = (v) => (v.shift === 0 ? t('as usual') : t(v.shift < 0 ? '{n} days earlier' : '{n} days later', { n: Math.abs(v.shift) }));
