// The winter screen: how much is left over, how to keep it, what is in the pantry and what there is to eat each month.
import { CROP } from '../data/crops.js';
import { METHODS } from '../data/preserve.js';
import { newId } from '../core/model.js';
import { pantryState, winterMenu, bestBefore } from '../analysis/harvest.js';
import { toIso, today, monthOf, fromIso } from '../core/dates.js';
import { t, L, num, dayText, dayLong, kgText, monthName } from './i18n.js';
import { esc, dot, options, cropOptions, dialog, removed, bedCodes, bedLinks } from './dom.js';
import { methodText } from './crops.js';

const name = (k) => L(METHODS[k].name);
export default {
  id: 'pantry', title: 'Winter store',
  render(ctx) {
    const { project: p, a } = ctx, now = today(), rows = a.harvest.filter((r) => r.keep.length).sort((x, y) => y.surplus - x.surplus), stock = pantryState(p, now), left = stock.filter((x) => x.left > 0), menu = winterMenu(a.harvest, p.year);
    const soon = left.filter((x) => x.days < 30);
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Winter store'))}</h1><p class="muted">${esc(t('What you do not eat fresh, and how to keep it for the winter.'))}</p></header>
      <section><h2>${esc(t('To preserve in {year}', { year: p.year }))}</h2>${rows.length ? `<div class="scroll"><table class="keep"><thead><tr><th>${esc(t('Crop'))}</th><th>${esc(t('Bed'))}</th><th>${esc(t('Harvest from'))}</th><th class="num">${esc(t('Expected'))}</th><th class="num">${esc(t('Eat fresh'))}</th><th class="num">${esc(t('Left over'))}</th><th>${esc(t('Best way'))}</th><th>${esc(t('Space'))}</th><th></th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${dot(r.crop)}${esc(L(r.crop.name))}</td><td>${bedLinks(p, r.spots) || '–'}</td><td>${esc(dayText(r.from))}</td><td class="num">${esc(kgText(r.expected))}</td><td class="num">${esc(kgText(r.fresh))}</td><td class="num"><b>${esc(kgText(r.surplus))}</b> <span class="over">${esc(t('left over'))}</span></td><td><button type="button" class="link" data-act="method" data-method="${r.keep[0]}" data-crop="${r.crop.id}">${METHODS[r.keep[0]].icon} ${esc(name(r.keep[0]))}</button>${r.keep.length > 1 ? `<small>${esc(t('or'))} ${r.keep.slice(1).map((k) => `<button type="button" class="link" data-act="method" data-method="${k}" data-crop="${r.crop.id}">${esc(name(k))}</button>`).join(', ')}</small>` : ''}</td><td>${r.litres ? `${num(r.litres, 0)} l` : '–'}</td><td><button type="button" class="btn small" data-act="store" data-crop="${r.crop.id}" data-method="${r.keep[0]}">${esc(t('Put in store…'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${esc(t('With this plan everything is eaten fresh. Grow more of a crop that keeps, such as potatoes, onions, carrots or cabbage.'))}</p>`}</section>
      <section><div class="grouphead"><h2>${esc(t('In store'))} <span class="muted">${esc(kgText(left.reduce((s, x) => s + x.left, 0)))}</span></h2><button type="button" class="btn small" data-act="store">${esc(t('Put in store…'))}</button></div>
        ${soon.length ? `<p class="msg warn"><b aria-hidden="true">!</b> ${esc(t('Eat first'))}: ${soon.map((x) => esc(L(x.crop.name))).join(', ')} <button type="button" class="link" data-act="goto" data-to="recipes">${esc(t('What to cook with it'))}</button></p>` : ''}
        ${stock.length ? `<ul class="log">${stock.map((x) => `<li class="${x.left ? '' : 'used'}"><span aria-hidden="true">${METHODS[x.method].icon}</span><div><b>${esc(L(x.crop.name))}</b> · ${esc(name(x.method))}${x.text ? ` · ${esc(x.text)}` : ''}<small class="muted">${esc(t('put away {a}, best before {b}', { a: dayText(fromIso(x.date)), b: dayLong(x.until) }))}</small><span class="meter" title="${esc(kgText(x.left))} / ${esc(kgText(x.kg))}"><i style="width:${x.kg ? (x.left / x.kg) * 100 : 0}%"></i></span></div><label class="leftover">${esc(t('left (kg)'))} <input type="number" min="0" max="${x.kg}" step="0.1" value="${+x.left.toFixed(2)}" data-set="left" data-id="${esc(x.id)}"></label><button type="button" class="x" data-act="removeStore" data-id="${esc(x.id)}" aria-label="${esc(t('Remove {crop}', { crop: L(x.crop.name) }))}">×</button></li>`).join('')}</ul>` : `<p class="muted">${esc(t('The shelves are still empty.'))}</p>`}</section>
      <section><h2>${esc(t('On the table each month'))}</h2><p class="muted">${esc(t('With this plan, if you preserve the surplus the best way.'))}</p><div class="menu">${menu.map((m) => `<div class="card"><h3>${esc(monthName(monthOf(m.day), 'long'))}</h3>${m.fresh.length ? `<p><b>${esc(t('Fresh'))}</b> ${m.fresh.map((c) => { const b = bedCodes(p, m.spots.get(c)); return esc(b ? `${L(c.name)} (${b})` : L(c.name)); }).join(', ')}</p>` : ''}${m.stored.length ? `<p class="muted"><b>${esc(t('From store'))}</b> ${m.stored.map((c) => esc(L(c.name))).join(', ')}</p>` : ''}${m.fresh.length + m.stored.length ? '' : `<p class="muted">${esc(t('nothing from the garden'))}</p>`}</div>`).join('')}</div></section>
      <section><h2>${esc(t('Ways to preserve'))}</h2>${Object.keys(METHODS).map((k) => `<details class="card" id="m-${k}"><summary>${METHODS[k].icon} <b>${esc(name(k))}</b> <span class="muted">${esc(t('about {n} months', { n: METHODS[k].months }))}</span></summary>${methodText(k)}</details>`).join('')}</section></div>`;
  },
  click: {
    method: (el) => { const c = CROP.get(el.dataset.crop), k = el.dataset.method; dialog(`<h2>${METHODS[k].icon} ${esc(name(k))} · ${esc(L(c.name))}</h2>${methodText(k, c)}<div class="buttons"><button class="btn" value="">${esc(t('Close'))}</button></div>`); },
    store: (el, ctx) => storeDialog(ctx, el.dataset.crop, el.dataset.method),
    removeStore: (el, ctx) => { ctx.store.commit((p) => { p.pantry = p.pantry.filter((x) => x.id !== el.dataset.id); }); removed(ctx.store); },
  },
  change: { left: (el, ctx) => ctx.store.commit((p) => { const x = p.pantry.find((q) => q.id === el.dataset.id), v = Number(el.value); if (v >= 0) x.used = +Math.max(0, x.kg - v).toFixed(2); }) },
};
/** Ask what goes into the store; crop and method may be filled in already. */
export async function storeDialog(ctx, id, method) {
  const r = await dialog(`<h2>${esc(t('Put in store'))}</h2><div class="formgrid"><label>${esc(t('Crop'))} <select name="crop" required>${cropOptions(id ?? '', (c) => c.keep.length > 0, id ? null : 'Choose…')}</select></label>
    <label>${esc(t('How'))} <select name="method">${options(Object.keys(METHODS).map((k) => [k, name(k)]), method)}</select></label><label>kg <input type="number" name="kg" min="0.05" step="0.05" required></label><label>${esc(t('Date'))} <input type="date" name="date" value="${toIso(today())}" required></label><label>${esc(t('Where or what'))} <input name="text" maxlength="200" placeholder="${esc(t('e.g. 6 jars, freezer drawer 2'))}"></label></div>
    <div class="buttons"><button class="btn" value="" formnovalidate>${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Save'))}</button></div>`, { onReady: (f) => f.querySelector(id ? '[name=kg]' : '[name=crop]').focus() });
  if (r?.action !== 'ok' || !r.data.crop || !(Number(r.data.kg) > 0)) return;
  const { crop, method: m, date, text } = r.data;
  ctx.store.commit((p) => p.pantry.push({ id: newId('k'), crop, method: m, date, kg: Number(r.data.kg), until: bestBefore(m, fromIso(date)), ...(text.trim() ? { text: text.trim() } : {}) }));
}
