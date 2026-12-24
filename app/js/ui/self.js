// Self-sufficiency: what the household eats, what the plan yields and how much land the rest would take.
import { GROUPS, TOGETHER } from '../data/needs.js';
import { CROP } from '../data/crops.js';
import { selfSufficiency, replaceWishes, eaters } from '../plan/needs.js';
import { beds, area } from '../core/model.js';
import { t, L, num, areaText, kgText } from './i18n.js';
import { esc, number, dot, button, toast, cropOptions, options } from './dom.js';

const under = (p) => p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
/** “We do not eat this”, with what comes instead. */
function avoidCard(p, r) {
  const { avoid } = p.settings, name = (id) => L(CROP.get(id).name), groups = Object.entries(TOGETHER).filter(([, x]) => x.crops.some((id) => !avoid.includes(id)));
  const swaps = r.swaps.map(({ from, to }) => `<li>${esc(name(from))} → ${to ? `<b>${esc(name(to))}</b>` : esc(t('more of the other staples for the same energy'))}</li>`).join('');
  return `<section class="card"><h2>${esc(t('We do not eat this'))}</h2>
    ${avoid.length ? `<ul class="chips">${avoid.map((id) => `<li>${dot(CROP.get(id))}${esc(name(id))} <button type="button" class="x" data-act="eatAgain" data-crop="${id}" aria-label="${esc(t('Eat {crop} again', { crop: name(id) }))}">×</button></li>`).join('')}</ul>` : ''}
    <label>${esc(t('Leave out'))} <select data-set="avoid"><option value="">${esc(t('Choose…'))}</option><optgroup label="${esc(t('Several at once'))}">${options(groups.map(([k, x]) => [`@${k}`, t(x.label)]), '')}</optgroup>${cropOptions('', (c) => c.kind !== 'green' && c.yield > 0 && !avoid.includes(c.id))}</select></label>
    ${swaps ? `<h3>${esc(t('Instead'))}</h3><ul class="swaps">${swaps}</ul>` : ''}${r.short ? `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('No potatoes, grain or pulses are left to make up for the energy.'))}</p>` : ''}
    <p class="hint">${esc(t('The areas below are worked out again. The wish list, suggestions and recipes leave these crops out; what is already planted stays until you fill the beds again, and your own plantings always.'))}</p></section>`;
}
const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
export default {
  id: 'self', title: 'Self-sufficiency',
  render(ctx) {
    const { project: p, a, ui } = ctx, { need, got } = a.supply, groups = (ui.groups ??= new Set(Object.keys(GROUPS)));
    const covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel'), r = selfSufficiency(p.settings, a.climate, { covered, groups: [...groups] }), room = beds(p).reduce((s, b) => s + area(b), 0);
    const tile = (label, value, sub) => `<div class="tile"><small>${esc(t(label))}</small><b>${value}</b><span class="muted">${sub}</span></div>`;
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Self-sufficiency'))}</h1><p class="muted">${esc(t('How far this plan feeds your household in a full year, once the fruit bears.'))}</p></header>
      <div class="card formrow"><label>${esc(t('Adults'))} ${number('adults', p.settings.adults, { min: 0, max: 50, step: 1 })}</label><label>${esc(t('Children'))} ${number('children', p.settings.children, { min: 0, max: 50, step: 1 })}</label><span class="muted">${esc(t('counts as {n} eaters', { n: num(eaters(p.settings)) }))}</span></div>
      ${avoidCard(p, r)}
      <div class="tiles">${tile('Energy', `${num(pct(got.kcal, need.kcal), 0)} %`, `${num(got.kcal / 1000, 0)} / ${num(need.kcal / 1000, 0)} Mcal`)}${tile('Protein', `${num(pct(got.protein, need.protein), 0)} %`, `${num(got.protein, 0)} / ${num(need.protein, 0)} kg`)}${tile('Days of food', num(Math.min(365, (365 * got.kcal) / (need.kcal || 1)), 0), esc(t('of 365, by energy')))}</div>
      <section class="card"><h2>${esc(t('Per food group'))}</h2><div class="bars">${Object.entries(GROUPS).map(([k, g]) => { const f = pct(got.groups[k], need.groups[k]); if (r.gone.includes(k)) return `<div class="barrow"><span>${esc(t(g.label))}</span><span class="muted">${esc(t('You do not eat this.'))}</span></div>`; return `<div class="barrow"><span>${esc(t(g.label))}</span><span class="track" title="${esc(kgText(got.groups[k]))} / ${esc(kgText(need.groups[k]))}"><i class="ground" style="width:${Math.min(100, f)}%"></i></span><span class="num"><b>${num(f, 0)} %</b> <small>${num(got.groups[k], 0)} / ${esc(kgText(need.groups[k]))}</small></span></div>`; }).join('')}</div></section>
      <section class="card"><h2>${esc(t('How much land do you need?'))}</h2>
        <div class="formrow"><label>${esc(t('Share of your food (%)'))} ${number('share', p.settings.share, { min: 5, max: 100, step: 5 })}</label>${Object.entries(GROUPS).map(([k, g]) => `<label class="inline"><input type="checkbox" data-set="group" data-key="${k}"${groups.has(k) ? ' checked' : ''}> ${esc(t(g.label))}</label>`).join('')}</div>
        <p class="big">${esc(areaText(r.area))} <span class="muted">${esc(t('to plant; you have {n}. Add a third for paths, compost and headlands.', { n: areaText(room) }))}</span></p>
        <div class="scroll"><table><thead><tr><th>${esc(t('Crop'))}</th><th class="num">${esc(t('Harvest per year'))}</th><th class="num">${esc(t('Area'))}</th></tr></thead><tbody>${r.wishes.map((w) => `<tr><td>${dot(CROP.get(w.crop))}${esc(L(CROP.get(w.crop).name))}</td><td class="num">${esc(kgText(w.kg))}</td><td class="num">${esc(areaText(w.area))}</td></tr>`).join('')}</tbody></table></div>
        ${r.without.length ? `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('Not possible here, and no replacement'))}: ${r.without.map((c) => esc(L(CROP.get(c).name))).join(', ')}</p>` : ''}
        <div class="row">${button('useWishes', 'Use this as my wish list', { cls: 'primary' })}</div>
        <p class="hint">${esc(t('Crops that do not ripen at your place are already replaced. Counted after a fifth of losses; of oil seeds only the pressed oil. Sources: average consumption in the Netherlands and Sweden and ordinary garden yields; in a bad year half is possible. Not included: milk, eggs and meat, salt, sugar and vitamin B12.'))}</p></section>
      <section class="card"><h2>${esc(t('Four fields in rotation'))}</h2><ol class="rotation"><li><b>${esc(t('Year 1: potatoes and cabbages'))}</b> ${esc(t('with manure or after clover; loosens the soil and suppresses weeds'))}</li><li><b>${esc(t('Year 2: grain'))}</b> ${esc(t('eats what is left; undersow clover in spring'))}</li><li><b>${esc(t('Year 3: peas, beans and clover'))}</b> ${esc(t('bring nitrogen for the year after'))}</li><li><b>${esc(t('Year 4: roots, onions and oil crops'))}</b> ${esc(t('then back to potatoes; so clubroot and eelworm stay away'))}</li></ol><p class="hint">${esc(t('“Fill the beds” keeps to these rest years by itself.'))}</p></section></div>`;
  },
  change: {
    avoid: (el, ctx) => {
      const ids = el.value.startsWith('@') ? TOGETHER[el.value.slice(1)].crops : [el.value];
      if (!el.value) return;
      const { a } = ctx;
      ctx.store.commit((p) => { p.settings.avoid = [...new Set([...p.settings.avoid, ...ids])]; replaceWishes(p, a.climate, under(p)); });
      toast(t('Taken off the wish list. Press “Fill the beds” in the garden to change the plan.'));
    },
    adults: (el, ctx) => set(ctx, 'adults', el, 50), children: (el, ctx) => set(ctx, 'children', el, 50), share: (el, ctx) => set(ctx, 'share', el, 100, 1),
    group: (el, ctx) => { if (el.checked) ctx.ui.groups.add(el.dataset.key); else ctx.ui.groups.delete(el.dataset.key); ctx.render(); },
  },
  click: {
    eatAgain: (el, ctx) => ctx.store.commit((p) => { p.settings.avoid = p.settings.avoid.filter((id) => id !== el.dataset.crop); }),
    useWishes: (el, ctx) => {
      const { project: p, a, ui } = ctx, covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
      const { wishes } = selfSufficiency(p.settings, a.climate, { covered, groups: [...ui.groups] });
      ctx.store.commit((q) => { q.wishes = wishes.map(({ crop, area: m2 }) => ({ crop, area: m2 })); });
      ctx.ui.tab = 'wish'; ctx.store.selected = null; ctx.goto('garden');
      toast(t('This is your wish list now. Draw enough beds and fields and press “Fill the beds”.'));
    },
  },
};
const set = (ctx, k, el, max, min = 0) => { const v = Number(el.value); if (el.value !== '' && v >= min && v <= max) ctx.store.commit((p) => { p.settings[k] = v; }); };
