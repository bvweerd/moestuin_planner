// The calendar: one line per planting through the year, with the frost at both ends.
import { OBJECTS } from '../core/model.js';
import { dayOf, today, yearOf } from '../core/dates.js';
import { t, L, dayText, monthName } from './i18n.js';
import { esc, dot, options } from './dom.js';

const DAYS = 425; // to the end of February: winter vegetables
export function calendarHtml(ctx, { sort = 'start' } = {}) {
  const { project: p, a } = ctx, start = dayOf(p.year, 1), pct = (d) => `${((Math.max(0, Math.min(DAYS, d - start)) / DAYS) * 100).toFixed(2)}%`;
  const wide = (x, y) => `left:${pct(x)};width:calc(${((Math.max(0, Math.min(DAYS, y + 1 - start) - Math.max(0, x - start)) / DAYS) * 100).toFixed(2)}% - 1px)`;
  const bed = (x) => { const o = p.objects.find((q) => q.id === x.p.bed); return o.name || `${t(OBJECTS[o.type].label)} ${1 + p.objects.filter((q) => q.type === o.type).indexOf(o)}`; };
  const first = (x) => (x.s.crop.perennial ? x.s.harvest ?? x.s.from : x.s.sow ?? x.s.from);
  const list = [...a.plan].sort(sort === 'bed' ? (x, y) => p.objects.findIndex((o) => o.id === x.p.bed) - p.objects.findIndex((o) => o.id === y.p.bed) || first(x) - first(y) : sort === 'harvest' ? (x, y) => (x.s.harvest ?? 1e9) - (y.s.harvest ?? 1e9) : (x, y) => first(x) - first(y));
  const months = Array.from({ length: 14 }, (_, i) => [dayOf(p.year + Math.floor(i / 12), 1) + [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][i % 12], i % 12]);
  const now = today(), inRange = now >= start && now < start + DAYS, c = a.climate;
  const grid = `<div class="calgrid" aria-hidden="true"><i class="cold" style="left:0;width:${pct(start + c.last[0][c.careful ? 1 : 0])}"></i><i class="cold" style="left:${pct(start + c.first[0][0])};right:0"></i>${months.map(([d]) => `<i class="m" style="left:${pct(d)}"></i>`).join('')}${inRange ? `<i class="today" style="left:${pct(now)}"></i>` : ''}</div>`;
  let lastBed = null;
  return `<div class="cal"><div class="calhead"><span></span><div>${months.map(([d, m]) => `<span style="left:${pct(d)}">${esc(monthName(m))}</span>`).join('')}</div></div><div class="calbody">
    ${list.map((x) => {
    const { p: q, s } = x, text = [];
    const bar = (cls, u, v, label) => { if (u == null || v < start || u >= start + DAYS) return ''; text.push(`${label}: ${dayText(u)} – ${dayText(v)}`); return `<i class="${cls}" style="${wide(u, v)}"></i>`; };
    const bars = (s.crop.perennial ? (q.year === p.year ? bar('ground', s.from, s.from + 14, t('Plant out')) : '') : (s.sow != null ? bar('indoor', s.sow, s.from - 1, t('Indoors')) : '') + bar('ground', s.from, s.harvest != null ? s.harvest - 1 : s.to, t('In the bed'))) + (s.harvest != null ? bar('harvest', s.harvest, s.end, t('Harvest')) : '');
    const head = sort === 'bed' && lastBed !== q.bed ? `<div class="calgroup">${esc(bed(x))}</div>` : ''; lastBed = q.bed;
    return `${head}<button type="button" class="calrow" data-act="show" data-id="${esc(q.id)}" title="${esc(text.join('\n'))}"><span class="cname">${dot(s.crop)}<b>${esc(L(s.crop.name))}</b>${sort === 'bed' ? '' : ` <small>${esc(bed(x))}</small>`}</span><span class="calbars">${bars}<span class="sr">${esc(text.join(', '))}</span></span></button>`;
  }).join('') || `<p class="muted pad">${esc(t('Nothing planned in {year} yet.', { year: p.year }))}</p>`}${grid}</div></div>`;
}
export default {
  id: 'calendar', title: 'Calendar',
  render(ctx) {
    const { project: p, a, ui } = ctx, c = a.climate;
    return `<div class="page wide"><header class="pagehead"><h1>${esc(t('Calendar {year}', { year: p.year }))}</h1><p class="muted">${esc(t('{place}: frost until about {a} and again from {b}. All dates are an estimate; the weather and what you tick off move them.', { place: c.station.name, a: dayText(dayOf(p.year, c.last[0][c.careful ? 1 : 0])), b: dayText(dayOf(p.year, c.first[0][0])) }))}</p></header>
      <div class="filters"><label>${esc(t('Order'))} <select data-set="sort">${options([['start', t('By first job')], ['bed', t('By bed')], ['harvest', t('By harvest')]], ui.calSort)}</select></label>
      <p class="legend"><span><i class="k indoor"></i>${esc(t('Indoors'))}</span><span><i class="k ground"></i>${esc(t('In the bed'))}</span><span><i class="k harvest"></i>${esc(t('Harvest'))}</span><span><i class="k cold"></i>${esc(t('Frost risk'))}</span></p></div>
      ${calendarHtml(ctx, { sort: ui.calSort })}
      ${table(ctx)}</div>`;
  },
  change: { sort: (el, ctx) => { ctx.ui.calSort = el.value; ctx.render(); } },
  click: { show: (el, ctx) => { ctx.ui.tab = 'sel'; ctx.store.selected = el.dataset.id; ctx.goto('garden'); } },
};
export function table({ a, project }, open = false) {
  const d = (x) => (x == null ? '–' : `${dayText(x)}${yearOf(x) !== project.year ? ` ${yearOf(x)}` : ''}`);
  return `<details class="tableview"${open ? ' open' : ''}><summary>${esc(t('As a table'))}</summary><div class="scroll"><table><thead><tr>${['Crop', 'Variety', 'Sow indoors', 'In the bed', 'First harvest', 'Last harvest', 'Bed free'].map((h) => `<th>${esc(t(h))}</th>`).join('')}</tr></thead><tbody>
    ${a.plan.filter(({ p }) => p.year === project.year).sort((x, y) => (x.s.sow ?? x.s.from) - (y.s.sow ?? y.s.from)).map(({ p, s }) => `<tr><td>${esc(L(s.crop.name))}</td><td>${esc(p.variety ?? '')}</td><td>${d(s.sow)}</td><td>${d(s.from)}</td><td>${d(s.harvest)}</td><td>${d(s.end)}</td><td>${s.crop.perennial ? '–' : d(s.to)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
