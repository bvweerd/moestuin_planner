// Small helpers for the screens: escaping, form fields, dialog, message.
import { t, L } from './i18n.js';
import { CROPS, KINDS } from '../data/crops.js';
import { FAMILIES } from '../data/families.js';
import { OBJECTS } from '../core/model.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, root = document) => root.querySelector(s);

export const KIND_NAMES = { 'fruit-veg': 'Fruiting vegetables', legume: 'Peas and beans', cabbage: 'Cabbages and radish', onion: 'Onions and leek', root: 'Roots and potatoes', leaf: 'Leaves', herb: 'Herbs', flower: 'Flowers', berry: 'Berries and perennials', tree: 'Fruit trees', grain: 'Grain', oil: 'Oil and fibre', green: 'Green manure' };
/** The number with the given name or the kind: “B3 · South side”, “Bed B3”. */
export const bedName = (project, id) => { const o = project.objects.find((x) => x.id === id); return !o ? '' : !o.code ? o.name || t(OBJECTS[o.type].label) : o.name ? `${o.code} · ${o.name}` : `${t(OBJECTS[o.type].label)} ${o.code}`; };
/** One spot per bed that still exists, in the order of the numbers. */
const perBed = (project, spots) => [...new Map((spots ?? []).map((x) => [x.bed, { ...x, o: project.objects.find((o) => o.id === x.bed) }])).values()].filter((x) => x.o?.code).sort((x, y) => x.o.code.localeCompare(y.o.code, undefined, { numeric: true }));
/** “B3, F1”: the numbers of the beds, at most `max` of them. */
export function bedCodes(project, spots, max = 3) { const list = perBed(project, spots).map((x) => x.o.code); return list.slice(0, max).join(', ') + (list.length > max ? ` +${list.length - max}` : ''); }
/** The same as links that show the planting in the garden. HTML. */
export const bedLinks = (project, spots) => perBed(project, spots).map((x) => `<button type="button" class="link" data-act="show" data-id="${esc(x.id)}" title="${esc(t('Show in the garden'))}" aria-label="${esc(`${bedName(project, x.bed)}: ${t('Show in the garden')}`)}">${esc(x.o.code)}</button>`).join(', ');
export const cropColor = (crop) => FAMILIES[crop.fam].color;
export const dot = (crop) => `<i class="dot" style="background:${cropColor(crop)}"></i>`;

/** <option>s from [[value, text]], the chosen one selected. */
export const options = (list, value) => list.map(([v, text]) => `<option value="${esc(v)}"${String(v) === String(value ?? '') ? ' selected' : ''}>${esc(text)}</option>`).join('');
export function cropOptions(value, allowed = () => true, empty = null) {
  const groups = KINDS.map((k) => {
    const list = CROPS.filter((c) => c.kind === k && allowed(c)).map((c) => [c.id, L(c.name)]).sort((a, b) => a[1].localeCompare(b[1]));
    return list.length ? `<optgroup label="${esc(t(KIND_NAMES[k]))}">${options(list, value)}</optgroup>` : '';
  });
  return (empty ? `<option value="">${esc(t(empty))}</option>` : '') + groups.join('');
}
let fields = 0;
/** A labelled control. name goes to data-set and arrives in the change handler of the screen. */
export function field(label, control) {
  const id = `f${++fields}`;
  return `<div class="field"><label for="${id}">${esc(t(label))}</label>${control.replace(/^<(input|select|textarea)/, `<$1 id="${id}"`)}</div>`;
}
export const resetFields = () => { fields = 0; };
const attrs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` ${k}="${esc(v === true ? '' : v)}"`).join('');
export const input = (set, value, o = {}) => `<input data-set="${set}" value="${esc(value ?? '')}"${attrs(o)}>`;
export const number = (set, value, o = {}) => input(set, value, { type: 'number', inputmode: 'decimal', step: 'any', ...o });
export const check = (set, on, o = {}) => `<input type="checkbox" data-set="${set}"${on ? ' checked' : ''}${attrs(o)}>`;
export const select = (set, list, value, o = {}) => `<select data-set="${set}"${attrs(o)}>${options(list, value)}</select>`;
export const button = (act, text, o = {}) => { const { cls = '', ...rest } = o; return `<button type="button" class="btn ${cls}" data-act="${act}"${attrs(rest)}>${esc(t(text))}</button>`; };

/** Wide tables scroll sideways; then the arrow keys must reach them too. */
export function scrollable(root) { for (const el of root.querySelectorAll('.scroll')) if (el.scrollWidth > el.clientWidth) el.tabIndex = 0; }

let timer;
/** A short message at the bottom. action: [text, function], such as “Undo”; then it stays a little longer. */
export function toast(text, action = null) {
  const el = $('#toast'), [say, b] = el.children, off = () => { el.classList.remove('on'); b.hidden = true; };
  say.textContent = text; el.classList.add('on');
  b.hidden = !action; if (action) { b.textContent = action[0]; b.onclick = () => { off(); action[1](); }; }
  clearTimeout(timer); timer = setTimeout(off, action ? 7000 : 3500);
}
/** “Removed”, with a button that brings it back as long as nothing else was changed. */
export function removed(store, text = t('Removed.')) {
  const step = store.undoStack.at(-1);
  toast(text, [t('Undo'), () => { if (store.undoStack.at(-1) === step) store.undo(); }]);
}

let pending = null;
/** Show a dialog; the promise gives { action, data } when a button with a value is pressed, null when dismissed. */
export function dialog(html, { onReady, cls = '' } = {}) {
  const d = $('#dlg'), f = $('#dlgForm');
  pending?.(null); // a dialog that is still open gives way
  if (d.open) d.close();
  f.innerHTML = html; d.className = cls; d.returnValue = '';
  d.showModal(); scrollable(f);
  onReady?.(f);
  // Enter presses the main button; the browser would take the first one, and that is often Cancel
  f.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input:not([type=button])')) { e.preventDefault(); (e.target.closest('.formrow')?.querySelector('button[value]') ?? f.querySelector('.buttons .primary'))?.click(); } };
  return new Promise((done) => {
    const end = (r) => { d.removeEventListener('close', closed); pending = null; done(r); };
    // the close event of an earlier dialog may still come in while this one is open
    const closed = () => { if (!d.open) end(d.returnValue ? { action: d.returnValue, data: Object.fromEntries(new FormData(f)) } : null); };
    pending = end; d.addEventListener('close', closed);
  });
}
export async function confirmBox(text, yes) {
  const r = await dialog(`<h2>${esc(text)}</h2><div class="buttons"><button class="btn" value="">${esc(t('Cancel'))}</button><button class="btn primary" value="yes">${esc(yes)}</button></div>`);
  return r?.action === 'yes';
}
export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
