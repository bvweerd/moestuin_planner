// The crop screen: what grows at this place, and when; with a page per crop.
import { CROPS, CROP, KINDS, modelOf } from '../data/crops.js';
import { FAMILIES, PESTS } from '../data/families.js';
import { sosHtml } from './sos.js';
import { ailmentDialog } from './ailments.js';
import { forSale, SHOPS, CHECKED } from '../data/varieties.js';
import { newId } from '../core/model.js';
import { METHODS, PRESSURE } from '../data/preserve.js';
import { ENVS } from '../plan/climate.js';
import { suitability, varietyFit, windowOf, defaultMethod, LEVELS } from '../plan/timing.js';
import { dayOf, today, doyOf, yearOf, fromIso } from '../core/dates.js';
import { t, L, num, dayText, dayLong, monthName } from './i18n.js';
import { T } from '../core/text.js';
import { cropForm, varietyText } from './own.js';
import { esc, dialog, dot, options, KIND_NAMES, toast } from './dom.js';

export const LEVEL = { good: 'Grows well here', tight: 'Only in a good summer', cover: 'With fleece', greenhouse: 'Greenhouse', heated: 'Heated greenhouse', no: 'Not here' };
export const levelPill = (level) => `<span class="pill l-${level}">${esc(t(LEVEL[level]))}</span>`;

/** The bars of one crop on a year of 365 days: raising indoors, in the ground, harvest. */
export function yearBar(crop, climate, fit) {
  const w = fit.window ?? windowOf(crop, climate, fit.env, fit.method ?? defaultMethod(crop)), bars = [];
  const bar = (cls, a, b, title) => { // wraps around New Year
    a = Math.round(a); b = Math.round(b);
    const parts = b > 365 && a <= 365 ? [[a, 365], [1, b - 365]] : a > 365 ? [[a - 365, Math.min(365, b - 365)]] : [[a, b]];
    for (const [x, y] of parts) bars.push(`<i class="${cls}" style="left:${(((x - 1) / 365) * 100).toFixed(1)}%;width:${(((y - x + 1) / 365) * 100).toFixed(1)}%" title="${esc(title)}"></i>`);
  };
  if (w.start == null || fit.level === 'no') return '<div class="yearbar none"></div>';
  const range = (a, b) => `${dayText(dayOf(2027, a))} – ${dayText(dayOf(2027, b))}`;
  if (crop.perennial) { if (w.harvest) bar('harvest', w.harvest, w.harvest + crop.pick, `${t('Harvest')}: ${range(w.harvest, w.harvest + crop.pick)}`); return `<div class="yearbar">${bars.join('')}</div>`; }
  const last = w.last ?? w.start, method = fit.method ?? defaultMethod(crop);
  if (method === 'indoor') bar('indoor', Math.max(1, w.start - crop.indoor * 7), Math.max(1, last - crop.indoor * 7), `${t('Sow indoors')}: ${range(Math.max(1, w.start - crop.indoor * 7), last - crop.indoor * 7)}`);
  bar('ground', w.start, last, `${t(method === 'direct' && !crop.sets ? 'Sow outside' : 'Plant out')}: ${range(w.start, last)}`);
  const first = windowOf(crop, climate, fit.env, method), h = first.harvest;
  if (h) bar('harvest', h, Math.min(h + crop.pick + Math.max(0, last - w.best) * 0.8, Math.max(h + 7, w.kill === Infinity ? h + crop.pick : w.kill)), `${t('Harvest')}: ${dayText(dayOf(2027, h))} →`);
  return `<div class="yearbar">${bars.join('')}</div>`;
}
export const monthsHead = () => `<div class="months" aria-hidden="true">${Array.from({ length: 12 }, (_, m) => `<span>${esc(monthName(m, 'narrow'))}</span>`).join('')}</div>`;
export const barLegend = () => `<p class="legend"><span><i class="k indoor"></i>${esc(t('Sow indoors'))}</span><span><i class="k ground"></i>${esc(t('Sow or plant outside'))}</span><span><i class="k harvest"></i>${esc(t('Harvest'))}</span></p>`;

/** Can something be done with this crop in the coming two weeks? */
function nowPossible(crop, fit, climate, doy) {
  if (fit.level === 'no' || crop.perennial) return null;
  const w = fit.window ?? windowOf(crop, climate, fit.env, fit.method), last = w.last ?? w.start, m = fit.method ?? defaultMethod(crop);
  const inside = (a, b) => doy + 14 >= a && doy <= b;
  if (m === 'indoor' && inside(w.start - crop.indoor * 7, last - crop.indoor * 7)) return 'Sow indoors';
  return inside(w.start, last) ? (m === 'direct' && !crop.sets ? 'Sow outside' : 'Plant out') : null;
}

export default {
  id: 'crops', title: 'Crops',
  render(ctx) {
    const { ui, a } = ctx, f = (ui.cropFilter ??= { q: '', kind: '', level: 'yes', now: false }), doy = doyOf(today());
    const rows = CROPS.map((c) => ({ c, fit: suitability(c, a.climate) })).map((r) => ({ ...r, now: nowPossible(r.c, r.fit, a.climate, doy) }));
    const q = f.q.trim().toLowerCase();
    const shown = rows.filter(({ c, fit, now }) => (!q || c.name.concat(c.latin).some((x) => x.toLowerCase().includes(q))) && (!f.kind || c.kind === f.kind)
      && (f.level === '' || (f.level === 'yes' ? fit.level !== 'no' : fit.level === f.level)) && (!f.now || now));
    const groups = KINDS.map((k) => [k, shown.filter((r) => r.c.kind === k).sort((x, y) => LEVELS.indexOf(x.fit.level) - LEVELS.indexOf(y.fit.level) || L(x.c.name).localeCompare(L(y.c.name)))]).filter(([, l]) => l.length);
    const good = rows.filter((r) => r.fit.level === 'good').length;
    return `<div class="page"><header class="pagehead split"><h1>${esc(t('Crops for {place}', { place: a.climate.station.name }))}</h1>
      <p class="muted">${esc(t('{good} of {all} crops grow well here in the open; {no} do not suit this place. Worked out from 30 years of daily temperatures, day length and frost.', { good, all: rows.length, no: rows.filter((r) => r.fit.level === 'no').length }))} <button type="button" class="link" data-act="settings">${esc(t('Change place'))}</button></p><div class="row"><button type="button" class="btn" data-act="ownCrop">+ ${esc(t('Own crop'))}</button></div></header>
      <div class="filters"><input type="search" data-live="q" value="${esc(f.q)}" placeholder="${esc(t('Search'))}" aria-label="${esc(t('Search'))}">
        <select data-set="kind" aria-label="${esc(t('Kind'))}">${options([['', t('All kinds')], ...KINDS.map((k) => [k, t(KIND_NAMES[k])])], f.kind)}</select>
        <select data-set="level" aria-label="${esc(t('Suits this place'))}">${options([['yes', t('Possible here')], ['', t('Everything')], ...LEVELS.map((l) => [l, t(LEVEL[l])])], f.level)}</select>
        <label><input type="checkbox" data-set="now"${f.now ? ' checked' : ''}> ${esc(t('Sow or plant now'))}</label></div>
      ${barLegend()}
      <div class="croplist">${groups.map(([k, list]) => `<section><div class="grouphead"><h2>${esc(t(KIND_NAMES[k]))}</h2>${monthsHead()}</div>${list.map(({ c, fit, now }) => `<button type="button" class="croprow" data-act="cropInfo" data-crop="${c.id}"><span class="cname">${dot(c)}<b>${esc(L(c.name))}</b> <i>${esc(c.latin)}</i></span><span class="cfit">${levelPill(fit.level)}${now ? `<span class="pill now">${esc(t(now))}</span>` : ''}</span>${yearBar(c, a.climate, fit)}</button>`).join('')}</section>`).join('') || `<p class="muted">${esc(t('No crop matches.'))}</p>`}</div></div>`;
  },
  live: { q(el, ctx) { ctx.ui.cropFilter.q = el.value; ctx.render(); } },
  change: { kind: (el, ctx) => { ctx.ui.cropFilter.kind = el.value; ctx.render(); }, level: (el, ctx) => { ctx.ui.cropFilter.level = el.value; ctx.render(); }, now: (el, ctx) => { ctx.ui.cropFilter.now = el.checked; ctx.render(); } },
  click: { ownCrop: (el, ctx) => cropForm(ctx), cropInfo: (el, ctx) => cropDialog(ctx, el.dataset.crop), ailment: (el, ctx) => ailmentDialog(ctx, el.dataset) },
};

export async function cropDialog(ctx, id) {
  const c = CROP.get(id), { climate } = ctx.a, fit = suitability(c, climate), year = ctx.project.year, day = (d) => (d == null || d === Infinity ? '–' : dayText(dayOf(year, d)));
  const envs = Object.keys(ENVS).filter((e) => (c.perennial || c.autumn || c.gh === 0 ? ['open', 'raised', 'fleece'] : Object.keys(ENVS)).includes(e));
  const table = c.perennial ? '' : `<div class="scroll"><table><thead><tr><th>${esc(t('Where'))}</th>${c.indoor ? `<th>${esc(t('Sow indoors'))}</th>` : ''}<th>${esc(t(c.direct && !c.sets ? 'Sow or plant outside' : 'Plant out'))}</th><th>${esc(t('Harvest from'))}</th></tr></thead><tbody>${envs.map((e) => {
    const m = c.indoor ? 'indoor' : defaultMethod(c), w = windowOf(c, climate, e, m), ok = w.last != null;
    return `<tr class="${ok ? '' : 'off'}"><td>${esc(t(ENVS[e].label))}</td>${ok ? `${c.indoor ? `<td>${day(Math.max(1, w.start - c.indoor * 7))} – ${day(w.last - c.indoor * 7)}</td>` : ''}<td>${day(w.start)} – ${day(w.last)}</td><td>${day(w.harvest)}${w.harvest > 365 ? ` ${yearOf(dayOf(year, w.harvest))}` : ''}</td>` : `<td colspan="${c.indoor ? 3 : 2}">${esc(t('does not ripen'))}</td>`}</tr>`;
  }).join('')}</tbody></table></div>`;
  const mine = ctx.project.varieties.filter((v) => v.crop === id), usual = c.tdays ?? c.days;
  const names = (ids) => ids.map((x) => esc(L(CROP.get(x).name))).join(', ') || '–';
  const pests = PESTS.filter((p) => p.fam.includes(c.fam) && (!p.crops || p.crops.includes(modelOf(c))) && !(p.greenhouse && c.gh < 2));
  const fact = (k, v) => `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>`;
  const can = possible(ctx, c);
  const why = fit.level === 'no' ? (fit.why === 'zone' ? t('Not hardy enough: suited to growing zone {a} at most, this place is zone {b}.', { a: c.perennial?.zone ?? c.zoneMax, b: climate.zone }) : can ? t('The usual varieties ripen too late here, but an early one may just do: see what is for sale below.') : t('The summer here is too short or too cool for it.')) : fit.why === 'early' ? t('Choose an early variety: the usual ones ripen too late here.') : '';
  const r = await dialog(`<h2 tabindex="-1" autofocus>${dot(c)}${esc(L(c.name))} <i class="muted">${esc(c.latin)}</i></h2>
    <p>${levelPill(fit.level)} <span class="muted">${esc(L(FAMILIES[c.fam].name))}</span></p>${why ? `<p class="msg ${fit.level === 'no' ? 'error' : 'warn'}">${esc(why)}</p>` : ''}
    <p class="tip">${esc(L(c.tip))}</p>
    ${monthsHead()}${yearBar(c, climate, fit)}${barLegend()}${table}
    <dl class="facts">${fact('Distance', c.rate ? `${num(c.rate)} g/m², ${esc(t('rows {n} cm', { n: c.space[1] }))}` : `${c.space[0]} × ${c.space[1]} cm`)}${fact('Depth', `${num(c.depth)} cm`)}${c.sets ? '' : fact('Comes up in', esc(t('{n} days', { n: c.germ })))}${fact('Yield', c.yield ? `${num(c.yield)} kg/m²` : '–')}
      ${fact('Feeding', esc(t(['None', 'Light', 'Medium', 'Heavy'][c.feed])))}${fact('Water', esc(t(['', 'Little', 'Medium', 'A lot'][c.water])))}${fact('Sun', esc(t(['', 'Bears shade', 'Half a day', 'Full sun'][c.sun])))}${fact('Soil pH', `${num(c.ph[0])}–${num(c.ph[1])}`)}
      ${c.perennial ? fact('First harvest', esc(t('year {n}', { n: c.perennial.first }))) + fact('Hardy to zone', c.perennial.zone) : fact('Rotation', FAMILIES[c.fam].rest ? esc(t('{n} years', { n: FAMILIES[c.fam].rest })) : '–')}${c.kcal ? fact('Energy', `${c.kcal} kcal/100 g`) : ''}</dl>${!c.perennial && FAMILIES[c.fam].rest >= 4 ? `<p class="hint">${esc(t('Rotation: this is the least. Organic farms wait 6 years; do that too if you have the room or have had a soil disease.'))}</p>` : ''}
    <h3>${esc(t('Varieties'))}</h3>${mine.length ? `<ul class="chips">${mine.map((v) => `<li>${esc(v.name)} <small class="muted">${esc(varietyText(v))}</small> <button class="x" value="dropVariety:${esc(v.id)}" formnovalidate aria-label="${esc(t('Remove {crop}', { crop: v.name }))}">×</button></li>`).join('')}</ul>` : ''}
    <div class="formrow"><label>${esc(t('Variety'))} <input name="vname" maxlength="80" list="onSale"></label>${sortList('onSale', ctx, id)}<label>${esc(t(c.perennial ? 'Days earlier (−) or later (+)' : 'Days to harvest'))} <input type="number" name="vdays" step="1" ${c.perennial ? 'min="-120" max="120"' : `min="15" max="400" placeholder="${usual}"`}></label><button class="btn" value="variety" formnovalidate>${esc(t('Add'))}</button></div>
    ${c.perennial ? '' : `<p class="hint">${esc(t(c.tdays != null ? 'Usual here in the catalogue: {n} days from planting out. Packets often count that way too; if yours counts from sowing, take off the weeks indoors.' : 'Usual in the catalogue: {n} days from sowing or planting outside.', { n: usual }))}</p>`}
    ${saleText(ctx, c)}
    <p><b>${esc(t('Good neighbours'))}:</b> ${names(c.good)}<br><b>${esc(t('Bad neighbours'))}:</b> ${names(c.bad)}</p>
    ${c.keep.length ? `<h3>${esc(t('For the winter'))}</h3>${c.keep.map((k) => `<details><summary>${METHODS[k].icon} ${esc(L(METHODS[k].name))} <span class="muted">${esc(t('about {n} months', { n: METHODS[k].months }))}</span></summary>${methodText(k, c)}</details>`).join('')}` : ''}
    ${pests.length ? `<h3>${esc(t('Watch out for'))}</h3>${pests.map((p) => `<details><summary>${esc(L(p.name))}</summary><p>${esc(L(p.do))}</p>${sosHtml(climate, p)}</details>`).join('')}` : ''}
    <p><button class="btn" value="ailment" formnovalidate>${esc(t('Something wrong with a plant?'))}</button></p>
    <div class="buttons">${c.own ? `<button class="btn" value="editCrop" formnovalidate>${esc(t('Change'))}</button>` : ''}${!can ? '' : `<label>m² <input type="number" name="area" min="0.5" step="0.5" value="${c.kind === 'tree' ? Math.round((c.space[0] * c.space[1]) / 1e4) : c.field && c.rate ? 100 : 2}"></label><button class="btn primary" value="wish">${esc(t('Add to wish list'))}</button>`}<button class="btn" value="">${esc(t('Close'))}</button></div>`, { cls: 'wide' });
  if (r?.action === 'ailment') { await ailmentDialog(ctx, { crop: id }); return; }
  if (r?.action === 'editCrop') { await cropForm(ctx, id); return; }
  if (r?.action.startsWith('dropVariety:')) { ctx.store.commit((p) => { p.varieties = p.varieties.filter((v) => v.id !== r.action.slice(12)); }); await cropDialog(ctx, id); return; }
  if (r?.action === 'variety') {
    const n = Number(r.data.vdays), shift = c.perennial ? n : n - usual;
    if (r.data.vname.trim() && r.data.vdays !== '' && Number.isFinite(n) && Math.abs(shift) <= 120) ctx.store.commit((p) => setVariety(p, id, r.data.vname, shift)); else toast(t('Give a name and the number of days.'));
    await cropDialog(ctx, id); return;
  }
  if (r?.action === 'wish' && Number(r.data.area) > 0) {
    ctx.store.commit((p) => { const w = p.wishes.find((x) => x.crop === id); if (w) w.area = +(w.area + Number(r.data.area)).toFixed(1); else p.wishes.push({ crop: id, area: Number(r.data.area) }); });
    toast(t('{crop} is on the wish list.', { crop: L(c.name) }));
  }
}
export const countryName = (climate) => (climate.station.country === 'SE' ? t('Sweden') : t('the Netherlands'));
const tooCold = (v, climate) => v.zone != null && v.zone < climate.zone;
/** Names to choose from for a crop: the user's own varieties first, then what is for sale in the country and hardy enough, early enough first. */
export function sortNames(ctx, crop) {
  const mine = ctx.project.varieties.filter((v) => v.crop === crop).map((v) => v.name), known = new Set(mine.map((n) => n.toLowerCase()));
  const names = (forSale(crop, ctx.a.climate.station.country) ?? []).filter((v) => !tooCold(v, ctx.a.climate)).map((v) => v.name).filter((n) => n && !known.has(n.toLowerCase()));
  return [...mine, ...names.sort((a, b) => rank(ctx, crop, a) - rank(ctx, crop, b))];
}
/** Best first; a variety of unknown earliness counts as a usual one. */
const rank = (ctx, crop, name) => LEVELS.indexOf(varietyFit(ctx.project, CROP.get(crop), name, ctx.a.climate).level);
/** Is there a way to grow it here: as it usually is, or as an early variety for sale in the country? */
export const possible = (ctx, crop) => suitability(crop, ctx.a.climate).level !== 'no'
  || (!crop.perennial && sortNames(ctx, crop.id).some((n) => varietyFit(ctx.project, crop, n, ctx.a.climate).level !== 'no'));
export const sortList = (listId, ctx, crop) => `<datalist id="${listId}">${sortNames(ctx, crop).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
const SAYS = { early: T('early, says the seller'), mid: T('fairly early, says the seller'), late: T('rather late, says the seller') };
/** The varieties for sale in the country of the garden, best first: early enough, and hardy enough for its growing zone. */
function saleText(ctx, crop) {
  const { id } = crop, { climate } = ctx.a, list = forSale(id, climate.station.country), country = countryName(climate);
  if (!list) return '';
  if (!list.length) return `<p class="msg warn">${esc(t('No shop found in {country} that sells this in amounts for a home garden. Ask a nursery, or a seed dealer for farmers.', { country }))}</p>`;
  const cold = (v) => tooCold(v, climate), shops = [...new Set(list.flatMap((v) => v.shops))];
  const fit = new Map(list.map((v) => [v, varietyFit(ctx.project, crop, v.name, climate)])), known = list.filter((v) => fit.get(v).known);
  const differ = known.some((v) => fit.get(v).level !== 'good'), low = (v) => cold(v) || (fit.get(v).known && fit.get(v).level === 'no');
  // what is not known goes after what does well here and before what surely ripens too late
  const place = (v) => (cold(v) ? 99 : !differ ? 0 : !fit.get(v).known ? LEVELS.length - (v.said === 'early' ? 1.7 : v.said === 'late' ? 1.3 : 1.5) : LEVELS.indexOf(fit.get(v).level));
  const ripe = (v) => (!fit.get(v).known && v.said ? t(SAYS[v.said]) : !differ ? '' : !fit.get(v).known ? t('earliness not known') : fit.get(v).level === 'no' ? t('too late here') : t(LEVEL[fit.get(v).level]));
  const note = (v) => [ripe(v), v.days ? `${v.about ? '≈ ' : ''}${t('{n} days', { n: v.days })}` : '', v.shops.map((s) => SHOPS[s][0]).join(', '), v.zone ? t('to zone {n}', { n: v.zone }) : '', v.now ? '' : t('was sold out')].filter(Boolean).join(' · ');
  return `<details class="sale"><summary>${esc(t('For sale in {country}', { country }))} <span class="muted">(${list.length})</span></summary>
    <ul class="sorts">${[...list].sort((a, b) => place(a) - place(b) || (differ ? (a.days ?? 999) - (b.days ?? 999) : 0)).map((v) => `<li${low(v) ? ' class="cold"' : ''}><span>${esc(v.name || t('without the name of a variety'))}</span> <small class="muted">${esc(note(v))}${cold(v) ? ` · ${esc(t('not hardy enough here'))}` : ''}</small></li>`).join('')}</ul>
    ${known.length ? `<p class="hint">${differ ? '' : `${esc(t('All varieties of which the earliness is known are early enough here.'))} `}${esc(t('Whether a variety is early enough here is an estimate: from its days to harvest in ideal weather, according to Runåbergs, compared with the other varieties, and the climate of your place. ≈ comes from other seed houses, converted. Take the earlier one when in doubt.'))}</p>` : ''}
    <p class="hint">${esc(t('Seen in these shops on {date}; a part of what there is, and no promise that it is in stock. Plants, tubers and sets are often sold out in winter.', { date: dayLong(fromIso(CHECKED)) }))} ${shops.map((s) => `<a href="${esc(SHOPS[s][1])}" target="_blank" rel="noopener noreferrer">${esc(SHOPS[s][0])}</a>`).join(', ')}</p></details>`;
}
export function methodText(key, crop) {
  const m = METHODS[key];
  return `<p>${esc(L(m.how))}</p><p class="muted">${esc(L(m.where))}${key === 'freeze' && crop?.blanch ? ` · ${esc(t('blanch {n} minutes', { n: crop.blanch }))}` : ''}</p>${m.warn ? `<p class="msg warn"><b aria-hidden="true">!</b> ${esc(L(m.warn))}</p>` : ''}${key === 'can' ? pressureHtml(crop) : ''}${key === 'pickle' ? `<details><summary>${esc(t('Measure how sour it is'))}</summary><p>${esc(L(PRESSURE.acid))}</p></details>` : ''}`;
}
/** How to can vegetables with proper equipment: for one crop, or without a crop for all with a tested time. */
function pressureHtml(crop) {
  const list = crop ? [modelOf(crop)].filter((id) => PRESSURE.times[id]) : Object.keys(PRESSURE.times);
  if (!list.length) return '';
  return `<details><summary>${esc(t('Vegetables in jars after all: the semi-professional way'))}</summary><p class="msg warn"><b aria-hidden="true">!</b> ${esc(L(PRESSURE.advice))}</p><p>${esc(L(PRESSURE.buy))}</p>
    <ul>${list.map((id) => `<li>${esc(L(CROP.get(id).name))}: <b>${esc(t('{n} minutes', { n: PRESSURE.times[id][0] }))}</b> · <a href="${esc(PRESSURE.times[id][1])}" target="_blank" rel="noopener noreferrer">${esc(t('tested recipe (in English)'))}</a></li>`).join('')}</ul>
    <ol>${PRESSURE.steps.map((x) => `<li>${esc(L(x))}</li>`).join('')}</ol><p class="hint">${esc(L(PRESSURE.sell))}</p></details>`;
}
/** Remember that a variety is ready `shift` days earlier (−) or later than the crop usually is. */
export function setVariety(project, crop, text, shift) {
  const name = text.trim(), v = project.varieties.find((x) => x.crop === crop && x.name.toLowerCase() === name.toLowerCase());
  if (v) v.shift = Math.round(shift); else project.varieties.push({ id: newId('v'), crop, name, shift: Math.round(shift) });
}
