// The recipe screen: what to cook now, or in another month, with what the garden and the winter store give.
import { RECIPE_KINDS } from '../data/recipes.js';
import { onHand, cookable, takeFromStore, methodOf } from '../analysis/recipes.js';
import { eaters } from '../plan/needs.js';
import { dayOf, today } from '../core/dates.js';
import { t, L, num, dayText, monthName } from './i18n.js';
import { T } from '../core/text.js';
import { CROP } from '../data/crops.js';
import { esc, dot, options, dialog, toast, bedCodes, bedLinks } from './dom.js';
import { recipeForm } from './own.js';
import { storeDialog } from './pantry.js';

const KIND = { main: T('Main dishes'), soup: T('Soups'), salad: T('Salads'), side: T('Side dishes'), sweet: T('Sweet'), bread: T('Bread and grain'), keep: T('For the store') };
const DIET = { all: T('Everything'), vegetarian: T('Vegetarian'), vegan: T('Vegan') };
const ICON = { main: '🍲', soup: '🥣', salad: '🥗', side: '🥘', sweet: '🥧', bread: '🍞', keep: '🫙' };

/** The day to cook for: today, or the middle of the chosen month of the plan year. */
const dayFor = (ctx) => (ctx.ui.cookMonth ? dayOf(ctx.project.year, 15) + Math.round((ctx.ui.cookMonth - 1) * 30.4) : today());
const grams = (g) => (g >= 1000 ? `${num(g / 1000, 1)} kg` : g < 10 ? `${num(Math.max(1, Math.round(g)), 0)} g` : `${num(Math.round(g / 5) * 5, 0)} g`);
/** What the household does not eat is only looked up in the garden ingredients. */
const avoided = ({ project: p }) => (p.settings.avoid.length ? `<p class="hint">${esc(t('Without what you do not eat: {crops}. This looks only at what comes from the garden, not at flour, nuts and other things you buy. With an allergy, read every recipe and label.', { crops: p.settings.avoid.map((id) => L(CROP.get(id).name)).join(', ') }))}</p>` : '');
/** “{50} ml milk” for the whole household. */
const scaled = (text, n) => text.replace(/\{([\d.]+)\}/g, (m, v) => { const x = Number(v) * n; return num(x >= 20 ? Math.round(x / 5) * 5 : Math.max(0.5, Math.round(x * 2) / 2), 1); });
const cropName = (id) => L(CROP.get(id).name);
const names = (ids, sep) => ids.map((c) => esc(L(c.name))).join(sep);

function sourceText(x) {
  const m = methodOf(x);
  if (x.source === 'garden') return t('from the garden');
  if (x.source === 'store') return `${L(m.name)} · ${t('best before {date}', { date: dayText(x.until) })}`;
  return t('if you kept it: {method}', { method: L(m.name) });
}
const codes = (p, x) => { const c = bedCodes(p, x?.spots); return c ? ` <small class="muted">${esc(c)}</small>` : ''; };
function card(p, r) {
  const { recipe: c, items, missing, soon } = r;
  return `<button type="button" class="card recipe" data-act="recipe" data-id="${esc(c.id)}"><b>${ICON[c.kind]} ${esc(L(c.name))}</b>
    <span class="muted">${esc(t(KIND[c.kind]))} · ${esc(t('{n} min', { n: c.minutes }))}${c.diet === 'all' ? '' : ` · ${esc(t(DIET[c.diet]))}`}</span>
    <span>${items.filter((x) => x.have).map((x) => `<span class="crop">${dot(x.have.crop)}${esc(L(x.have.crop.name))}${codes(p, x.have)}</span>`).join(' ')}</span>
    ${soon.length ? `<span class="pill l-tight">${esc(t('uses up'))}: ${names(soon, ', ')}</span>` : ''}
    ${missing.length ? `<small class="muted">${esc(t('also needed'))}: ${missing.map((x) => orList(x.any)).join(', ')}</small>` : ''}</button>`;
}
/** The first month from now on in which there is something to cook. */
function ahead({ project: p, a }) {
  const now = today(), m = Array.from({ length: 12 }, (_, i) => i + 1).find((x) => { const d = dayFor({ project: p, ui: { cookMonth: x } }); return d > now && cookable(p, onHand(p, a.climate, d), { diet: p.settings.diet }).some((r) => r.complete); });
  return m ? `<p><button type="button" class="btn primary" data-act="lookAhead" data-month="${m}">${esc(t('Look ahead to {month}', { month: monthName(m - 1, 'long') }))}</button></p>` : '';
}
const orList = (any) => any.slice(0, 2).map((id) => esc(cropName(id))).join(` ${esc(t('or'))} `);

export default {
  id: 'recipes', title: 'Recipes',
  render(ctx) {
    const { project: p, a, ui } = ctx, day = dayFor(ctx), hand = onHand(p, a.climate, day), diet = p.settings.diet;
    const every = cookable(p, hand, { diet }), kind = every.some((r) => r.recipe.kind === ui.cookKind) ? ui.cookKind : '', all = every.filter((r) => !kind || r.recipe.kind === kind), full = all.filter((r) => r.complete && r.recipe.kind !== 'keep'), almost = all.filter((r) => !r.complete && r.recipe.kind !== 'keep'), keep = all.filter((r) => r.recipe.kind === 'keep');
    const have = [...hand].map(([id, xs]) => ({ id, x: xs[0], fresh: xs.some((x) => x.source === 'garden') })), fresh = have.filter((h) => h.fresh), stored = have.filter((h) => !h.fresh);
    const xsOf = (id) => hand.get(id).find((x) => x.source === 'garden').spots;
    const group = (title, list, hint = '') => (list.length ? `<section><h2>${esc(t(title))} <span class="muted">${list.length}</span></h2>${hint ? `<p class="hint">${esc(t(hint))}</p>` : ''}<div class="recipes">${list.map((r) => card(p, r)).join('')}</div></section>` : '');
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Recipes'))}</h1><p class="muted">${esc(t('What to cook with what is ripe and what is in store, for {n} eaters. What goes off first comes first.', { n: num(Math.max(1, eaters(p.settings))) }))}</p></header>
      <div class="filters"><label>${esc(t('When'))} <select data-set="cookMonth">${options([['', `${t('Now')} (${dayText(today())})`], ...Array.from({ length: 12 }, (_, i) => [i + 1, `${monthName(i, 'long')} ${p.year}`])], ui.cookMonth ?? '')}</select></label>
        <label>${esc(t('Diet'))} <select data-set="diet">${options(Object.entries(DIET).map(([k, v]) => [k, t(v)]), diet)}</select></label>
        <label>${esc(t('Kind'))} <select data-set="cookKind">${options([['', t('Everything')], ...RECIPE_KINDS.filter((k) => every.some((r) => r.recipe.kind === k)).map((k) => [k, t(KIND[k])])], kind)}</select></label></div>
      <section class="card"><p><b>${esc(t('Fresh'))}</b> ${fresh.map((h) => { const b = bedLinks(p, xsOf(h.id)); return `${esc(cropName(h.id))}${b ? ` (${b})` : ''}`; }).join(', ') || '–'}</p><p><b>${esc(t('From store'))}</b> ${stored.map((h) => esc(cropName(h.id))).join(', ') || '–'}</p>
        <p class="hint">${esc(t('After the plan, the diary and the winter store. Something missing? Write the harvest in the diary, or put it in store.'))}</p>${avoided(ctx)}</section>
      ${group(ui.cookMonth ? T('With what is there then') : T('You can make this now'), full)}
      ${group(T('Almost: one or two things to buy'), almost)}
      ${group(T('To preserve now'), keep, T('The amounts are for one batch.'))}
      ${all.length ? '' : `<p class="muted">${esc(t('Nothing to cook from the garden in this period. Choose another month to look ahead.'))}</p>${ahead(ctx)}`}
      <section class="card"><div class="grouphead"><h2>${esc(t('My own recipes'))} <span class="muted">${p.recipes.length}</span></h2><button type="button" class="btn small" data-act="ownRecipe">+ ${esc(t('Own recipe'))}</button></div>${p.recipes.length ? `<ul class="chips">${p.recipes.map((r) => `<li><button type="button" class="link" data-act="ownRecipe" data-id="${esc(r.id)}">${esc(r.name)}</button></li>`).join('')}</ul>` : ''}</section></div>`;
  },
  change: {
    cookKind: (el, ctx) => { ctx.ui.cookKind = el.value; ctx.render(); },
    cookMonth: (el, ctx) => { ctx.ui.cookMonth = Number(el.value) || null; ctx.render(); },
    diet: (el, ctx) => ctx.store.commit((p) => { p.settings.diet = el.value; }),
  },
  click: { lookAhead: (el, ctx) => { ctx.ui.cookMonth = Number(el.dataset.month); ctx.render(); }, ownRecipe: (el, ctx) => recipeForm(ctx, KIND, DIET, el.dataset.id), recipe: (el, ctx) => recipeDialog(ctx, el.dataset.id) },
};

async function recipeDialog(ctx, id) {
  const { project: p, a } = ctx, day = dayFor(ctx), r = cookable(p, onHand(p, a.climate, day), { diet: 'all' }).find((x) => x.recipe.id === id);
  if (!r) return;
  const c = r.recipe, n = c.kind === 'keep' ? 1 : Math.max(1, eaters(p.settings));
  const now = !ctx.ui.cookMonth, take = now ? takeFromStore(p, r.items, day) : [], main = r.items[0].have.crop;
  const line = (x) => `<li class="${x.have ? '' : 'muted'}"><b>${esc(grams(x.grams))}</b> ${x.have ? `${dot(x.have.crop)}${esc(L(x.have.crop.name))} <small class="muted">${esc(sourceText(x.have))}${x.have.spots?.length ? `: ${bedLinks(p, x.have.spots)}` : ''}</small>` : `${orList(x.any)} <small>${esc(t(x.optional ? 'may be left out' : 'to buy'))}</small>`}</li>`;
  const res = await dialog(`<h2>${ICON[c.kind]} ${esc(L(c.name))}</h2>
    <p class="muted">${esc(t('{n} min', { n: c.minutes }))} · ${esc(c.kind === 'keep' ? t('one batch') : t('for {n} eaters', { n: num(n) }))}${c.diet === 'all' ? '' : ` · ${esc(t(DIET[c.diet]))}`}</p>
    <h3>${esc(t('From the garden'))}</h3><ul class="ingredients">${r.items.map(line).join('')}</ul>
    ${L(c.extra) ? `<h3>${esc(t('Also'))}</h3><ul class="ingredients">${scaled(L(c.extra), n).split('; ').map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${L(c.how) ? `<h3>${esc(t('How'))}</h3><p class="how">${esc(L(c.how))}</p>` : ''}
    <div class="buttons">${c.own ? `<button class="btn" value="edit">${esc(t('Change'))}</button>` : ''}<button class="btn" value="">${esc(t('Close'))}</button>${c.kind === 'keep' && now ? `<button class="btn primary" value="store">${esc(t('Put in store…'))}</button>` : take.length ? `<button class="btn primary" value="cook">${esc(t('Cooked: take it out of the store'))}</button>` : ''}</div>`, { cls: 'wide' });
  if (res?.action === 'edit') await recipeForm(ctx, KIND, DIET, id);
  if (res?.action === 'store') await storeDialog(ctx, main.id, c.method);
  if (res?.action === 'cook') {
    ctx.store.commit((q) => { for (const { id: key, kg } of take) { const x = q.pantry.find((y) => y.id === key); if (x) x.used = Math.min(x.kg, +((x.used ?? 0) + kg).toFixed(3)); } });
    toast(t('Enjoy your meal! The winter store is up to date.'));
  }
}
