// The shopping list with the seed box.
import { CROP } from '../data/crops.js';
import { forSale } from '../data/varieties.js';
import { seedState, tick as setTick, spent } from '../analysis/shopping.js';
import { newId } from '../core/model.js';
import { t, L, num, areaText, money, moneySign } from './i18n.js';
import { countryName } from './crops.js';
import { esc, dot, removed, cropOptions, toast, DECIMAL, decimal, decimalText } from './dom.js';

const STATE = { good: 'still good', test: 'test first', old: 'too old' };
const amount = (r) => (r.plants ? t('{n} × plant or set', { n: num(r.plants, 0) }) : r.grams ? (r.grams >= 1000 ? `${num(r.grams / 1000)} kg` : `${num(r.grams, 0)} g`) : t('{n} seeds', { n: num(r.seeds, 0) }));
/** The tick for "bought"; on paper it is an empty box. */
const tick = (r, name) => `<td class="tickcell"><label class="tick"><input type="checkbox" data-set="bought" data-key="${esc(r.item)}"${r.bought ? ' checked' : ''}><span class="sr">${esc(t('{what}: bought', { what: name }))}</span></label></td>`;
const more = (r, text) => (r.more ? `<small class="more">${esc(t('{n} more than you bought', { n: text }))}</small>` : '');
/** What is paid in: the money of the country the garden is in. */
const currency = (a) => (a.climate.station.country === 'SE' ? 'SEK' : 'EUR');
/** What was paid for something bought this year. Only on the screen. */
const paid = (r, name, a) => (r.mine ? `<label class="paid"><span>${esc(t('Paid'))} ${esc(moneySign(currency(a)))}<span class="sr">: ${esc(name)}</span></span> <input ${DECIMAL} data-set="paid" data-id="${esc(r.item)}" value="${esc(decimalText(r.mine.paid))}"></label>` : '');
function cost({ project, a }) {
  const s = spent(project, a.shopping), sum = (v) => money(v, currency(a));
  if (!s.bought) return '';
  if (!s.known) return `<p class="card">${esc(t('Write down what you paid at what you ticked off; the total of {year} then stands here.', { year: project.year }))}</p>`;
  return `<p class="card cost"><b>${esc(t('Paid in {year}: {sum}', { year: project.year, sum: sum(s.total) }))}</b>${s.known < s.bought ? ` <span class="muted">${esc(t('for {n} of the {m} things you bought', { n: s.known, m: s.bought }))}</span>` : ''}${s.gone ? `<small>${esc(t('Of this {sum} for what is no longer on the list, because it was sown or the plan changed.', { sum: sum(s.gone) }))}</small>` : ''}</p>`;
}
/** The two tables; on paper without what was paid. */
export function shopTables({ a }, screen = false) {
  const pay = (r, name) => (screen ? paid(r, name, a) : '');
  const rare = [...new Set(a.shopping.seeds.filter((r) => r.stock !== 'good' && forSale(r.crop.id, a.climate.station.country)?.length === 0).map((r) => L(r.crop.name)))];
  const s = a.shopping, part = (r) => ({ ...r, seeds: 0, plants: 0, grams: 0, [r.plants ? 'plants' : r.grams ? 'grams' : 'seeds']: r.more });
  const count = (list) => (list.length ? ` <span class="muted">${esc(t('{n} of {m} bought', { n: list.filter((r) => r.bought).length, m: list.length }))}</span>` : '');
  return `<section><h2>${esc(t('Seed and plants'))}${count(s.seeds)}</h2>${s.seeds.length ? `<table class="shop"><thead><tr><th><span class="sr">${esc(t('Bought'))}</span></th><th>${esc(t('Crop'))}</th><th class="num">${esc(t('Needed'))}</th><th class="num wide">${esc(t('For'))}</th></tr></thead><tbody>${s.seeds.map((r) => `<tr class="${r.stock === 'good' || r.bought ? 'have' : ''}">${tick(r, `${L(r.crop.name)}${r.variety ? ` ${r.variety}` : ''}`)}<td>${dot(r.crop)}${esc(L(r.crop.name))}${r.variety ? ` <span class="muted">${esc(r.variety)}</span>` : ''}${r.stock ? ` <span class="pill ${r.stock === 'good' ? 'l-good' : 'l-tight'}">${esc(t('In the seed box'))}: ${esc(t(STATE[r.stock]))}</span>` : ''}${more(r, amount(part(r)))}${pay(r, `${L(r.crop.name)}${r.variety ? ` ${r.variety}` : ''}`)}</td><td class="num">${esc(amount(r))}</td><td class="num wide">${esc(areaText(r.m2))}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${esc(t('Nothing to buy: there is nothing left to sow in this plan.'))}</p>`}${rare.length ? `<p class="msg warn">${esc(t('No shop found in {country} that sells this in amounts for a home garden: {crops}. Ask a nursery, or a seed dealer for farmers.', { country: countryName(a.climate), crops: rare.join(', ') }))}</p>` : ''}</section>
    <section><h2>${esc(t('Materials'))}${count(s.materials)}</h2>${s.materials.length ? `<table class="shop"><tbody>${s.materials.map((m) => `<tr class="${m.bought ? 'have' : ''}">${tick(m, t(m.text))}<td>${esc(t(m.text))}<small>${esc(t(m.why))}</small>${m.since ? `<small>${esc(t('Bought in {year}: check that it is still good.', { year: m.since }))}</small>` : ''}${more(m, `${num(m.more)} ${t(m.unit)}`)}${pay(m, t(m.text))}</td><td class="num">${num(m.amount)} ${esc(t(m.unit))}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">–</p>`}<p class="hint">${esc(t('Amounts are a guideline from the areas in your plan; you may well have some of it.'))} ${esc(t('Every year has its own list; nets, pots and other things that last stay ticked.'))}</p></section>`;
}
export default {
  id: 'shop', title: 'Shopping',
  render(ctx) {
    const { project: p } = ctx;
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Shopping list {year}', { year: p.year }))}</h1></header>${shopTables(ctx, true)}${cost(ctx)}
      <section><h2>${esc(t('Seed box'))} <span class="muted">${p.seeds.length}</span></h2>
        <form class="card formrow" data-form="seed"><label>${esc(t('Crop'))} <select name="crop" required>${cropOptions('', (c) => !c.sets, 'Choose…')}</select></label><label>${esc(t('Variety'))} <input name="variety" maxlength="80"></label><label>${esc(t('Year on the packet'))} <input type="number" name="year" min="1990" max="2200" value="${p.year}" required></label><label>${esc(t('Amount'))} <input name="amount" maxlength="60" placeholder="${esc(t('half a packet'))}"></label><button class="btn primary">${esc(t('Add'))}</button></form>
        ${p.seeds.length ? `<table><tbody>${[...p.seeds].sort((x, y) => L(CROP.get(x.crop).name).localeCompare(L(CROP.get(y.crop).name))).map((x) => { const st = seedState(x, p.year); return `<tr><td>${dot(CROP.get(x.crop))}${esc(L(CROP.get(x.crop).name))}</td><td>${esc(x.variety ?? '')}</td><td>${x.year ?? ''}</td><td>${esc(x.amount ?? '')}</td><td><span class="pill ${{ good: 'l-good', test: 'l-tight', old: 'l-no' }[st]}">${esc(t(STATE[st]))}</span></td><td><button type="button" class="x" data-act="removeSeed" data-id="${esc(x.id)}" aria-label="${esc(t('Remove {crop}', { crop: L(CROP.get(x.crop).name) }))}">×</button></td></tr>`; }).join('')}</tbody></table>` : `<p class="muted">${esc(t('Put in what you still have: the list above then shows what you need not buy.'))}</p>`}</section></div>`;
  },
  click: { removeSeed: (el, ctx) => { ctx.store.commit((p) => { p.seeds = p.seeds.filter((x) => x.id !== el.dataset.id); }); removed(ctx.store); } },
  change: {
    bought: (el, ctx) => {
      const { seeds, materials } = ctx.a.shopping, r = [...seeds, ...materials].find((x) => x.item === el.dataset.key);
      if (!r) return;
      ctx.store.commit((p) => setTick(p, r, el.checked));
      if (!el.checked && r.mine?.paid != null) removed(ctx.store);
    },
    paid: (el, ctx) => {
      const v = el.value.trim() === '' ? null : decimal(el.value);
      if (Number.isNaN(v)) { toast(t('Type an amount as a number, for example 12.50.')); return; }
      ctx.store.commit((p) => { const x = p.bought.find((q) => q.item === el.dataset.id && q.year === p.year); if (!x) return; if (v == null) delete x.paid; else x.paid = Math.round(v * 100) / 100; });
    },
  },
  submit: { seed: (d, ctx) => { if (d.crop) ctx.store.commit((p) => p.seeds.push({ id: newId('s'), crop: d.crop, year: Number(d.year), ...(d.variety.trim() ? { variety: d.variety.trim() } : {}), ...(d.amount.trim() ? { amount: d.amount.trim() } : {}) })); } },
};
