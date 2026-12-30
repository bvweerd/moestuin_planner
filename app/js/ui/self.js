// Self-sufficiency: what the household eats, what the plan yields and how much land the rest would take.
import { GROUPS, TOGETHER } from '../data/needs.js';
import { CROP } from '../data/crops.js';
import { ANIMALS, LAYER_PROTEIN } from '../data/animals.js';
import { T } from '../core/text.js';
import { selfSufficiency, replaceWishes, eaters } from '../plan/needs.js';
import { feedPlan, together } from '../plan/feed.js';
import { beds, area, newId } from '../core/model.js';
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
/** Animals: what they give and what they eat. */
function animalCard(p, a) {
  const h = a.animals, count = (k) => p.animals.find((x) => x.kind === k)?.count ?? 0;
  const gives = (x) => (x.pieces ? `${num(x.count * x.pieces, 0)} ${t(x.food)}` : `${kgText(x.count * x.kg)} ${t(x.food)}`);
  return `<section class="card" id="animals"><h2>${esc(t('Animals'))}</h2><div class="formrow">${Object.entries(ANIMALS).map(([k, x]) => `<label>${x.icon} ${esc(t(x.label))} <input type="number" data-set="animal" data-key="${k}" min="0" max="1000" step="1" value="${count(k)}"></label>`).join('')}</div>
    ${h.list.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('Per year'))}</th><th class="num">${esc(t('Gives about'))}</th><th class="num">${esc(t('Dry feed'))}</th><th class="num">${esc(t('Hay'))}</th><th class="num">${esc(t('Manure'))}</th></tr></thead><tbody>${h.list.map((x) => `<tr><td>${x.icon} ${num(x.count, 0)} × ${esc(t(x.label))}</td><td class="num">${esc(gives(x))}</td><td class="num">${esc(kgText(x.count * x.grain))}</td><td class="num">${esc(kgText(x.count * x.hay))}</td><td class="num">${esc(kgText(x.count * x.manure))}</td></tr>`).join('')}</tbody></table></div>
    ${h.grain ? feedPart(p, a) : ''}
    ${h.eggs ? `<p class="msg warn"><b aria-hidden="true">!</b> ${esc(t('RIVM advises everyone in the Netherlands not to eat eggs of hens kept at home, because of PFAS (since April 2025). We found no such advice in Sweden, but a study of 20 small flocks there measured too much PFAS in the eggs of half of them, above all in the city; three flocks in the countryside stayed below the limit. Look for the present advice before you count on these eggs.'))}</p>` : ''}
    <p class="msg info"><b aria-hidden="true">i</b> ${esc(t('Do not feed kitchen scraps: in the EU that is forbidden for farm animals, also for a few hens at home, because of animal diseases. Vegetables straight from the garden are fine. In Sweden you must register hens with Jordbruksverket, even a single one; in the Netherlands ask RVO.'))}</p>` : ''}
    <p class="hint">${esc(t('Cautious round numbers for hobby keeping. Grain alone is not complete feed. Losses, vet and housing are not counted.'))}</p></section>`;
}
/** The feed from the own land: what to grow, on how many square metres, and the mixture for the poultry. */
function feedPart(p, a) {
  const f = feedPlan(p, a.climate, a.learned), own = p.settings.feedOwn, name = (id) => esc(L(CROP.get(id).name)), kg = (x) => `${num(x * 10, 1)} kg`;
  return `<h3>${esc(t('Growing their feed'))}</h3><p><label class="inline"><input type="checkbox" data-set="feedOwn"${own ? ' checked' : ''}> ${esc(t('Feed them from my own fields'))}</label></p>
    ${f.crops.length ? `<div class="scroll"><table><thead><tr><th>${esc(t('Crop'))}</th><th class="num">${esc(t('Per year'))}</th><th class="num">${esc(t('Area'))}</th></tr></thead><tbody>${f.crops.map((x) => `<tr><td>${dot(CROP.get(x.crop))}${name(x.crop)}</td><td class="num">${esc(kgText(x.kg))}</td><td class="num">${esc(areaText(x.area))}</td></tr>`).join('')}</tbody><tfoot><tr><th>${esc(t('Together'))}</th><td></td><td class="num"><b>${esc(areaText(f.area))}</b></td></tr></tfoot></table></div><div class="row">${button('feedWishes', 'Add this feed to my wish list')}</div>` : ''}
    ${f.without.length ? `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('Not every part of the feed can be grown here, or you left it out: buy that part.'))}</p>` : ''}
    <p class="hint">${esc(own ? t('{a} of your harvest goes to the animals and is taken off the table above; they need {b}.', { a: kgText(a.supply.got.fed ?? 0), b: kgText(a.animals.grain) }) : t('Now counted as bought feed.'))} ${esc(t('The harvest needs a dry place where mice cannot get in. Hay is not in this table.'))}</p>
    ${own ? `<p>${esc(t('With {n} % less harvest your fields still give {a} of the {b} feed.', { n: num(p.settings.reserve, 0), a: kgText(a.bad.got.fed ?? 0), b: kgText(a.animals.grain) }))} ${esc(t('The animals are counted first; what is then left for you is under “Energy in a bad year”. Decide after the harvest, not in February: buy feed in time or keep fewer animals through the winter.'))}</p>` : ''}
    ${f.protein ? `<details open><summary>${esc(t('Mixture for hens and ducks'))}</summary><p>${esc(t('For 10 kg of feed'))}: ${f.mix.map((x) => `${name(x.crop)} <b>${kg(x.part)}</b>`).join(', ')}.</p><p>${esc(t('A laying hen eats about 120 g a day. Crush the peas and the grain coarsely. Always give crushed oyster shell or limestone and grit separately: without that lime the eggs get thin shells.'))}</p>
      <p class="msg warn"><b aria-hidden="true">!</b> ${esc(t('This mixture has about {n} % protein, feed for laying hens {m} % or more, with amino acids that peas and grain hardly have. On this alone hens lay less. Mix it with bought feed for laying hens, and give chicks and young hens their own complete feed.', { n: num(f.protein, 0), m: LAYER_PROTEIN }))}</p>
      <p class="msg warn"><b aria-hidden="true">!</b> ${esc(t('Never give raw dry beans, green potatoes or mouldy grain: these are poisonous.'))}</p></details>` : ''}`;
}
/** Compost and manure: need against what the garden makes. */
function compostCard({ balance: b }) {
  const row = (label, need, own, unit) => `<tr><td>${esc(t(label))}</td><td class="num">${num(need, 0)} ${unit}</td><td class="num">${num(own, 0)} ${unit}</td><td class="num"><b>${num(Math.max(0, need - own), 0)} ${unit}</b></td></tr>`;
  const from = [[T('garden waste'), b.fresh.garden], [T('grass'), b.fresh.lawn], [T('leaves and prunings'), b.fresh.leaves], [T('vegetable and fruit peelings'), b.fresh.kitchen], [T('manure'), b.fresh.manure], [T('straw'), b.fresh.straw], [T('mown green manure'), b.fresh.green]].filter(([, x]) => x >= 1);
  return `<section class="card" id="compost"><h2>${esc(t('Compost and manure'))}</h2><div class="scroll"><table><thead><tr><th>${esc(t('Per year'))}</th><th class="num">${esc(t('Needed'))}</th><th class="num">${esc(t('Of your own'))}</th><th class="num">${esc(t('To buy'))}</th></tr></thead><tbody>${row(T('Ripe compost'), b.need.compost, b.own.compost, 'l')}${row(T('Organic fertiliser (pellets)'), b.need.pellets, b.own.pellets, 'kg')}${row(T('Stable manure for the fields'), b.need.manure, b.own.manure, 'kg')}</tbody></table></div>
    ${b.heap ? `<p>${esc(t('The heap makes about {n} litres of ripe compost a year from', { n: num(b.made, 0) }))} ${from.map(([k, x]) => `${esc(t(k))} (${num(x, 0)} kg)`).join(', ')}.</p>` : `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('There is no compost heap on the plan. Draw one in the garden and it counts here.'))}</p>`}
    ${b.own.compost - b.now.compost >= 1 ? `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('What the fields give this year is not compost until next spring. This year you buy {n} litres; the shopping list counts with that.', { n: num(b.need.compost - b.now.compost, 0) }))}</p>` : ''}
    ${b.need.manure > 0 ? `<p>${esc(b.clover >= 1 ? t('Clover grew on {m2} of these fields last year. Its nitrogen replaces about 80 % of the manure there, and that counts as your own. It brings no potash or phosphate: manure that ground again in another year.', { m2: areaText(b.clover) }) : t('Clover on a field saves most of the manure for the hungry crop of the year after; it counts here in that year.'))}</p>` : ''}
    ${b.fresh.straw + b.fresh.green >= 1 ? `<p class="hint">${esc(t('Counted from the fields: 450 g of straw per kg of grain and 1 kg of phacelia or mustard per m²; about as much of it again stays on the field to feed the soil. Mow it before it sets seed, and mix about half green with half brown (straw, leaves).'))}</p>` : ''}
    <p class="hint">${esc(t('An estimate: about half of the weight is left after composting. Let manure compost for at least half a year and do not put it fresh on vegetables: it can carry bacteria that make you ill. The shopping list takes off what is your own.'))}</p></section>`;
}
const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
export default {
  id: 'self', title: 'Self-sufficiency',
  render(ctx) {
    const { project: p, a, ui } = ctx, { need, got } = a.supply, groups = (ui.groups ??= new Set(Object.keys(GROUPS)));
    const covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel'), r = selfSufficiency(p.settings, a.climate, { covered, groups: [...groups], learned: a.learned }), feed = p.settings.feedOwn ? feedPlan(p, a.climate, a.learned) : { crops: [], area: 0 }, room = beds(p).reduce((s, b) => s + area(b), 0);
    const tile = (label, value, sub) => `<div class="tile"><small>${esc(t(label))}</small><b>${value}</b><span class="muted">${sub}</span></div>`;
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Self-sufficiency'))}</h1><p class="muted">${esc(t('How far this plan feeds your household in a full year, once the fruit bears.'))}</p></header>
      <div class="card formrow"><label>${esc(t('Adults'))} ${number('adults', p.settings.adults, { min: 0, max: 50, step: 1 })}</label><label>${esc(t('Children'))} ${number('children', p.settings.children, { min: 0, max: 50, step: 1 })}</label><span class="muted">${esc(t('counts as {n} eaters', { n: num(eaters(p.settings)) }))}</span></div>
      ${avoidCard(p, r)}
      <div class="tiles">${tile('Energy', `${num(pct(got.kcal, need.kcal), 0)} %`, `${num(got.kcal / 1000, 0)} / ${num(need.kcal / 1000, 0)} Mcal`)}${tile('Energy in a bad year', `${num(pct(a.bad.got.kcal, need.kcal), 0)} %`, esc(t('with {n} % less harvest', { n: num(p.settings.reserve, 0) })))}${tile('Protein', `${num(pct(got.protein, need.protein), 0)} %`, `${num(got.protein, 0)} / ${num(need.protein, 0)} kg`)}${tile('Days of food', num(Math.min(365, (365 * got.kcal) / (need.kcal || 1)), 0), esc(t('of 365, by energy')))}</div>
      <section class="card"><h2>${esc(t('Per food group'))}</h2><div class="bars">${Object.entries(GROUPS).map(([k, g]) => { const f = pct(got.groups[k], need.groups[k]); if (r.gone.includes(k)) return `<div class="barrow"><span>${esc(t(g.label))}</span><span class="muted">${esc(t('You do not eat this.'))}</span></div>`; return `<div class="barrow"><span>${esc(t(g.label))}</span><span class="track" title="${esc(kgText(got.groups[k]))} / ${esc(kgText(need.groups[k]))}"><i class="ground" style="width:${Math.min(100, f)}%"></i></span><span class="num"><b>${num(f, 0)} %</b> <small>${num(got.groups[k], 0)} / ${esc(kgText(need.groups[k]))}</small></span></div>`; }).join('')}</div></section>
      ${animalCard(p, a)}${compostCard(a)}
      <section class="card"><h2>${esc(t('How much land do you need?'))}</h2>
        <div class="formrow"><label>${esc(t('Share of your food (%)'))} ${number('share', p.settings.share, { min: 5, max: 100, step: 5 })}</label><label>${esc(t('Reserve for a bad year (%)'))} ${number('reserve', p.settings.reserve, { min: 0, max: 60, step: 5 })}</label>${Object.entries(GROUPS).map(([k, g]) => `<label class="inline"><input type="checkbox" data-set="group" data-key="${k}"${groups.has(k) ? ' checked' : ''}> ${esc(t(g.label))}</label>`).join('')}</div>
        <p class="big">${esc(areaText(r.area + feed.area))} <span class="muted">${esc(t('to plant; you have {n}. Add a third for paths, compost and headlands.', { n: areaText(room) }))}</span></p>
        <div class="scroll"><table><thead><tr><th>${esc(t('Crop'))}</th><th class="num">${esc(t('Harvest per year'))}</th><th class="num">${esc(t('Area'))}</th></tr></thead><tbody>${together(r.wishes, feed.crops).map((w) => `<tr><td>${dot(CROP.get(w.crop))}${esc(L(CROP.get(w.crop).name))}</td><td class="num">${esc(kgText(w.kg))}</td><td class="num">${esc(areaText(w.area))}</td></tr>`).join('')}</tbody></table></div>
        <p class="hint">${esc(t('The reserve is how much less a bad year may bring; the areas, also those for the feed, are larger by that much. In the dry summer of 2018 Sweden harvested 43 % less grain and 17 % less potatoes than usual. A single crop can fail altogether: spread the risk over several crops and sowing times.'))} ${esc(t('In a normal year something is left over: keep dry grain and peas as a store for the next year.'))}</p>
        ${feed.area ? `<p class="hint">${esc(t('Of this, {m2} is feed for the animals.', { m2: areaText(feed.area) }))}</p>` : ''}
        ${r.without.length ? `<p class="msg info"><b aria-hidden="true">i</b> ${esc(t('Not possible here, and no replacement'))}: ${r.without.map((c) => esc(L(CROP.get(c).name))).join(', ')}</p>` : ''}
        <div class="row">${button('useWishes', 'Use this as my wish list', { cls: 'primary' })}</div>
        <p class="hint">${esc(t('Crops that do not ripen at your place are already replaced. Counted after a fifth of losses; of oil seeds only the pressed oil. Sources: average consumption in the Netherlands and Sweden and ordinary garden yields; in a bad year half is possible. Not included: salt, sugar and vitamin B12, and what animals give.'))}</p></section>
      <section class="card"><h2>${esc(t('Four fields in rotation'))}</h2><ol class="rotation"><li><b>${esc(t('Year 1: potatoes and cabbages'))}</b> ${esc(t('with manure or after clover; loosens the soil and suppresses weeds'))}</li><li><b>${esc(t('Year 2: grain'))}</b> ${esc(t('eats what is left; undersow clover in spring'))}</li><li><b>${esc(t('Year 3: peas, beans and clover'))}</b> ${esc(t('bring nitrogen for the year after'))}</li><li><b>${esc(t('Year 4: roots, onions and oil crops'))}</b> ${esc(t('then back to potatoes; so clubroot and eelworm stay away'))}</li></ol><p class="hint">${esc(t('“Fill the beds” keeps to these rest years by itself.'))}</p></section></div>`;
  },
  change: {
    animal: (el, ctx) => {
      const n = Math.round(Number(el.value)), kind = el.dataset.key;
      if (!(n >= 0 && n <= 1000)) return;
      ctx.store.commit((p) => { const x = p.animals.find((y) => y.kind === kind); if (!n) p.animals = p.animals.filter((y) => y.kind !== kind); else if (x) x.count = n; else p.animals.push({ id: newId('a'), kind, count: n }); });
    },
    feedOwn: (el, ctx) => ctx.store.commit((p) => { p.settings.feedOwn = el.checked; }),
    avoid: (el, ctx) => {
      const ids = el.value.startsWith('@') ? TOGETHER[el.value.slice(1)].crops : [el.value];
      if (!el.value) return;
      const { a } = ctx;
      ctx.store.commit((p) => { p.settings.avoid = [...new Set([...p.settings.avoid, ...ids])]; replaceWishes(p, a.climate, under(p)); });
      toast(t('Taken off the wish list. Press “Fill the beds” in the garden to change the plan.'));
    },
    adults: (el, ctx) => set(ctx, 'adults', el, 50), children: (el, ctx) => set(ctx, 'children', el, 50), share: (el, ctx) => set(ctx, 'share', el, 100, 1), reserve: (el, ctx) => set(ctx, 'reserve', el, 60),
    group: (el, ctx) => { if (el.checked) ctx.ui.groups.add(el.dataset.key); else ctx.ui.groups.delete(el.dataset.key); ctx.render(); },
  },
  click: {
    eatAgain: (el, ctx) => ctx.store.commit((p) => { p.settings.avoid = p.settings.avoid.filter((id) => id !== el.dataset.crop); }),
    feedWishes: (el, ctx) => {
      const { crops } = feedPlan(ctx.project, ctx.a.climate, ctx.a.learned);
      ctx.store.commit((p) => { p.settings.feedOwn = true; for (const { crop, area: m2 } of crops) { const w = p.wishes.find((x) => x.crop === crop); if (w) w.area = Math.round(((w.area ?? 0) + m2) * 10) / 10; else p.wishes.push({ crop, area: m2 }); } });
      ctx.ui.tab = 'wish'; ctx.store.selected = null; ctx.goto('garden');
      toast(t('The feed is on your wish list. Draw enough beds and fields and press “Fill the beds”.'));
    },
    useWishes: (el, ctx) => {
      const { project: p, a, ui } = ctx, covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
      const { wishes } = selfSufficiency(p.settings, a.climate, { covered, groups: [...ui.groups], learned: a.learned }), list = together(wishes, p.settings.feedOwn ? feedPlan(p, a.climate, a.learned).crops : []);
      ctx.store.commit((q) => { const sorts = new Map(q.wishes.map((w) => [w.crop, w.variety])); q.wishes = list.map(({ crop, area: m2 }) => ({ crop, area: m2, ...(sorts.get(crop) ? { variety: sorts.get(crop) } : {}) })); });
      ctx.ui.tab = 'wish'; ctx.store.selected = null; ctx.goto('garden');
      toast(t('This is your wish list now. Draw enough beds and fields and press “Fill the beds”.'));
    },
  },
};
const set = (ctx, k, el, max, min = 0) => { const v = Number(el.value); if (el.value !== '' && v >= min && v <= max) ctx.store.commit((p) => { p.settings[k] = v; }); };
