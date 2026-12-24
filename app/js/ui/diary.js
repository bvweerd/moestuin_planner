// The diary: harvests weighed, notes, pests and weather. The weighed harvest is set against the expectation.
import { CROP } from '../data/crops.js';
import { newId, beds } from '../core/model.js';
import { toIso, today, fromIso } from '../core/dates.js';
import { t, L, num, dayLong, kgText } from './i18n.js';
import { esc, options, button, cropOptions, dot, bedName, bedLinks, $ } from './dom.js';

export const LOG = { harvest: ['🧺', 'Harvest'], note: ['📝', 'Note'], work: ['🔧', 'Work done'], water: ['💧', 'Watered'], feed: ['💩', 'Fed'], pest: ['🐛', 'Pest or disease'], weather: ['🌦️', 'Weather'] };

export default {
  id: 'diary', title: 'Diary',
  render(ctx) {
    const { project: p, a, ui } = ctx, planned = new Set(a.plan.map((x) => x.p.crop)), type = ui.logType ?? 'harvest', filter = ui.logFilter ?? '';
    const list = p.journal.filter((j) => !filter || j.type === filter || j.crop === filter).sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id));
    const rows = a.harvest.filter((r) => r.expected > 0 || r.weighed > 0), max = Math.max(1, ...rows.map((r) => Math.max(r.expected, r.weighed))), weighed = rows.some((r) => r.weighed > 0);
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Diary'))}</h1></header>
      <form class="card logform" data-form="log"><div class="seg" role="group" aria-label="${esc(t('Kind'))}">${Object.entries(LOG).map(([k, [i, text]]) => `<button type="button" class="${k === type ? 'on' : ''}" aria-pressed="${k === type}" data-act="logType" data-type="${k}"><span aria-hidden="true">${i}</span> ${esc(t(text))}</button>`).join('')}</div>
        <div class="formrow"><label>${esc(t('Date'))} <input type="date" name="date" value="${toIso(today())}" required></label>
        <label>${esc(t('Crop'))} <select name="crop"${type === 'harvest' ? ' required' : ''}><option value="">–</option><optgroup label="${esc(t('In your plan'))}">${options([...planned].map((c) => [c, L(CROP.get(c).name)]).sort((x, y) => x[1].localeCompare(y[1])), ui.logCrop)}</optgroup>${cropOptions('', (c) => !planned.has(c.id))}</select></label>
        ${type === 'harvest' ? `<label>kg <input type="number" name="kg" min="0" step="0.05" inputmode="decimal" required></label>` : ''}
        <label>${esc(t('Bed'))} <select name="bed"><option value="">–</option>${options(beds(p).sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true })).map((o) => [o.id, bedName(p, o.id)]), ui.logBed)}</select></label>
        <label class="grow">${esc(t('Note'))} <input name="text" maxlength="4000"${type === 'note' ? ' required' : ''}></label><button class="btn primary">${esc(t('Save'))}</button></div></form>
      ${weighed ? `<section class="card"><h2>${esc(t('Weighed against expected, {year}', { year: p.year }))}</h2><p class="legend"><span><i class="k harvest"></i>${esc(t('Weighed'))}</span><span><i class="k expect"></i>${esc(t('Expected'))}</span></p>
        <div class="bars">${rows.filter((r) => r.weighed > 0).sort((x, y) => y.weighed - x.weighed).map((r) => `<div class="barrow"><span>${esc(L(r.crop.name))}</span><span class="track" title="${esc(`${t('Weighed')} ${kgText(r.weighed)} · ${t('Expected')} ${kgText(r.expected)}`)}"><i class="expect" style="width:${(r.expected / max) * 100}%"></i><i class="harvest" style="width:${(r.weighed / max) * 100}%"></i></span><span class="num">${num(r.weighed)} / ${esc(kgText(r.expected))}</span></div>`).join('')}</div></section>` : ''}
      <section><div class="grouphead"><h2>${esc(t('Entries'))} <span class="muted">${list.length}</span></h2><select data-set="logFilter" aria-label="${esc(t('Show'))}">${options([['', t('Everything')], ...Object.entries(LOG).map(([k, [, x]]) => [k, t(x)]), ...[...new Set(p.journal.map((j) => j.crop).filter(Boolean))].map((c) => [c, L(CROP.get(c).name)])], filter)}</select></div>
        <ul class="log">${list.slice(0, ui.logAll ? 5000 : 60).map((j) => `<li><span aria-hidden="true">${LOG[j.type][0]}</span><div><b>${j.crop ? `${dot(CROP.get(j.crop))}${esc(L(CROP.get(j.crop).name))}` : esc(t(LOG[j.type][1]))}${j.kg != null ? ` · ${esc(kgText(j.kg))}` : ''}</b>${j.text ? `<p>${esc(j.text)}</p>` : ''}<small class="muted">${esc(dayLong(fromIso(j.date)))}${j.bed && bedName(p, j.bed) ? ` · ${bedLinks(p, [{ id: j.bed, bed: j.bed }])}` : ''}</small></div><button type="button" class="x" data-act="removeLog" data-id="${esc(j.id)}" aria-label="${esc(t('Remove entry'))}">×</button></li>`).join('') || `<li class="muted">${esc(t('Nothing written yet. Write down what you sow, see and harvest: next year you will be glad you did.'))}</li>`}</ul>
        ${list.length > 60 && !ui.logAll ? button('logAll', 'Show all') : ''}</section></div>`;
  },
  click: {
    logType: (el, ctx) => { ctx.ui.logType = el.dataset.type; ctx.render(); },
    logAll: (el, ctx) => { ctx.ui.logAll = true; ctx.render(); },
    removeLog: (el, ctx) => ctx.store.commit((p) => { p.journal = p.journal.filter((j) => j.id !== el.dataset.id); }),
  },
  change: { logFilter: (el, ctx) => { ctx.ui.logFilter = el.value; ctx.render(); } },
  submit: {
    log: (data, ctx) => {
      const type = ctx.ui.logType ?? 'harvest', j = { id: newId('j'), date: data.date, type };
      if (data.crop) j.crop = data.crop;
      if (data.bed) j.bed = data.bed;
      if (type === 'harvest') j.kg = Number(data.kg);
      if (data.text.trim()) j.text = data.text.trim();
      ctx.ui.logCrop = data.crop; ctx.ui.logBed = data.bed;
      ctx.store.commit((p) => { p.journal.push(j); });
      $('.logform [name=kg], .logform [name=text]')?.focus();
    },
  },
};
