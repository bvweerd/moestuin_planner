// The shopping list with the seed box.
import { CROP } from '../data/crops.js';
import { forSale } from '../data/varieties.js';
import { seedState } from '../analysis/shopping.js';
import { newId } from '../core/model.js';
import { t, L, num, areaText } from './i18n.js';
import { countryName } from './crops.js';
import { esc, dot, removed, cropOptions } from './dom.js';

const STATE = { good: 'still good', test: 'test first', old: 'too old' };
const amount = (r) => (r.plants ? t('{n} × plant or set', { n: num(r.plants, 0) }) : r.grams ? (r.grams >= 1000 ? `${num(r.grams / 1000)} kg` : `${num(r.grams, 0)} g`) : t('{n} seeds', { n: num(r.seeds, 0) }));
export function shopTables({ a }) {
  const rare = [...new Set(a.shopping.seeds.filter((r) => r.stock !== 'good' && forSale(r.crop.id, a.climate.station.country)?.length === 0).map((r) => L(r.crop.name)))];
  const s = a.shopping, varieties = s.seeds.some((r) => r.variety);
  return `<section><h2>${esc(t('Seed and plants'))}</h2>${s.seeds.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('Crop'))}</th>${varieties ? `<th>${esc(t('Variety'))}</th>` : ''}<th class="num">${esc(t('Needed'))}</th><th class="num">${esc(t('For'))}</th><th>${esc(t('In the seed box'))}</th></tr></thead><tbody>${s.seeds.map((r) => `<tr class="${r.stock === 'good' ? 'have' : ''}"><td>${dot(r.crop)}${esc(L(r.crop.name))}</td>${varieties ? `<td>${esc(r.variety ?? '')}</td>` : ''}<td class="num">${esc(amount(r))}</td><td class="num">${esc(areaText(r.m2))}</td><td>${r.stock ? `<span class="pill ${r.stock === 'good' ? 'l-good' : 'l-tight'}">${esc(t(STATE[r.stock]))}</span>` : '–'}</td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${esc(t('Nothing to buy: there is nothing left to sow in this plan.'))}</p>`}${rare.length ? `<p class="msg warn">${esc(t('No shop found in {country} that sells this in amounts for a home garden: {crops}. Ask a nursery, or a seed dealer for farmers.', { country: countryName(a.climate), crops: rare.join(', ') }))}</p>` : ''}</section>
    <section><h2>${esc(t('Materials'))}</h2>${s.materials.length ? `<table><tbody>${s.materials.map((m) => `<tr><td>${esc(t(m.text))}<small>${esc(t(m.why))}</small></td><td class="num">${num(m.amount)} ${esc(t(m.unit))}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">–</p>`}<p class="hint">${esc(t('Amounts are a guideline from the areas in your plan; you may well have some of it.'))}</p></section>`;
}
export default {
  id: 'shop', title: 'Shopping',
  render(ctx) {
    const { project: p } = ctx;
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Shopping list {year}', { year: p.year }))}</h1></header>${shopTables(ctx)}
      <section><h2>${esc(t('Seed box'))} <span class="muted">${p.seeds.length}</span></h2>
        <form class="card formrow" data-form="seed"><label>${esc(t('Crop'))} <select name="crop" required>${cropOptions('', (c) => !c.sets, 'Choose…')}</select></label><label>${esc(t('Variety'))} <input name="variety" maxlength="80"></label><label>${esc(t('Year on the packet'))} <input type="number" name="year" min="1990" max="2200" value="${p.year}" required></label><label>${esc(t('Amount'))} <input name="amount" maxlength="60" placeholder="${esc(t('half a packet'))}"></label><button class="btn primary">${esc(t('Add'))}</button></form>
        ${p.seeds.length ? `<table><tbody>${[...p.seeds].sort((x, y) => L(CROP.get(x.crop).name).localeCompare(L(CROP.get(y.crop).name))).map((x) => { const st = seedState(x, p.year); return `<tr><td>${dot(CROP.get(x.crop))}${esc(L(CROP.get(x.crop).name))}</td><td>${esc(x.variety ?? '')}</td><td>${x.year ?? ''}</td><td>${esc(x.amount ?? '')}</td><td><span class="pill ${{ good: 'l-good', test: 'l-tight', old: 'l-no' }[st]}">${esc(t(STATE[st]))}</span></td><td><button type="button" class="x" data-act="removeSeed" data-id="${esc(x.id)}" aria-label="${esc(t('Remove {crop}', { crop: L(CROP.get(x.crop).name) }))}">×</button></td></tr>`; }).join('')}</tbody></table>` : `<p class="muted">${esc(t('Put in what you still have: the list above then shows what you need not buy.'))}</p>`}</section></div>`;
  },
  click: { removeSeed: (el, ctx) => { ctx.store.commit((p) => { p.seeds = p.seeds.filter((x) => x.id !== el.dataset.id); }); removed(ctx.store); } },
  submit: { seed: (d, ctx) => { if (d.crop) ctx.store.commit((p) => p.seeds.push({ id: newId('s'), crop: d.crop, year: Number(d.year), ...(d.variety.trim() ? { variety: d.variety.trim() } : {}), ...(d.amount.trim() ? { amount: d.amount.trim() } : {}) })); } },
};
