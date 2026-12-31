// The diary: harvests weighed, notes, pests and weather. The weighed harvest is set against the expectation.
import { CROP } from '../data/crops.js';
import { newId, beds } from '../core/model.js';
import { toIso, today, fromIso } from '../core/dates.js';
import { t, L, num, dayLong, kgText } from './i18n.js';
import { host } from './host.js';
import { addPhoto, showPhotos, getPhoto } from './photos.js';
import { esc, options, button, cropOptions, dot, dialog, toast, removed, bedName, bedLinks, $ } from './dom.js';

export const LOG = { harvest: ['🧺', 'Harvest'], note: ['📝', 'Note'], work: ['🔧', 'Work done'], water: ['💧', 'Watered'], feed: ['💩', 'Fed'], pest: ['🐛', 'Pest or disease'], weather: ['🌦️', 'Weather'], eggs: ['🥚', 'Eggs'] };

/** The litres of a watering: more than nothing, or not written down. */
const litres = (type, v) => (type === 'water' && Number(v) > 0 ? { litres: Number(v) } : {});
const litresField = (shown = true) => `<label data-litres${shown ? '' : ' hidden'}>${esc(t('Litres, if you know'))} <input type="number" name="litres" min="0" max="100000" step="any" inputmode="decimal"></label>`;

/** Write an entry, with its photos. False when another garden was opened in the meantime. */
async function save(ctx, j, chosen) {
  const files = [...(chosen ?? [])].slice(0, 12), garden = ctx.project.id, photos = [];
  for (const f of files) try { photos.push(await addPhoto(f, newId('f'))); } catch { toast(t('This picture cannot be read. Use a JPG or PNG.')); }
  if (photos.length) j.photos = photos;
  if (ctx.project.id !== garden) return false;
  ctx.store.commit((p) => { p.journal.push({ id: newId('j'), ...j }); });
  return true;
}
/** Write something down from the garden: bed and crop are known already. */
export async function logDialog(ctx, { type, crop, bed, text: start = '' }) {
  const harvest = type === 'harvest', { project: p } = ctx; let files = null;
  const r = await dialog(`<h2>${esc(harvest ? `${t('Harvest')}: ${L(CROP.get(crop).name)}` : t('Write in the diary'))}</h2><p class="hint">${esc([bed ? bedName(p, bed) : '', !harvest && crop ? L(CROP.get(crop).name) : ''].filter(Boolean).join(' · '))}</p>
    <div class="formgrid"><label>${esc(t('Date'))} <input type="date" name="date" value="${toIso(today())}" required></label>
    ${harvest ? `<label>kg <input type="number" name="kg" min="0" step="any" inputmode="decimal" required autofocus></label>` : `<label>${esc(t('Kind'))} <select name="type">${options(['note', 'work', 'water', 'feed', 'pest'].map((k) => [k, t(LOG[k][1])]), type)}</select></label>${litresField(type === 'water')}`}
    <label class="full">${esc(t('Note'))} <textarea name="text" rows="2" maxlength="4000">${esc(start)}</textarea></label><label class="full">${esc(t('Add photos'))} <input type="file" name="photos" accept="image/*" multiple></label></div>
    <div class="buttons"><button class="btn" value="" formnovalidate>${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Save'))}</button></div>`, { onReady: (f) => { const el = f.elements.photos; el.onchange = () => { files = [...el.files]; }; if (!harvest) f.elements.type.onchange = (e) => { $('[data-litres]', f).hidden = e.target.value !== 'water'; }; } });
  if (r?.action !== 'ok' || fromIso(r.data.date) == null || (harvest && !(Number(r.data.kg) >= 0 && r.data.kg !== ''))) return;
  const text = r.data.text.trim();
  if (await save(ctx, { date: r.data.date, type: harvest ? type : r.data.type, ...(crop ? { crop } : {}), ...(bed ? { bed } : {}), ...(harvest ? { kg: Number(r.data.kg) } : litres(r.data.type, r.data.litres)), ...(text ? { text } : {}) }, files)) removed(ctx.store, t('Written in the diary.'));
}

export default {
  id: 'diary', title: 'Diary',
  render(ctx) {
    const { project: p, a, ui } = ctx, planned = new Set(a.plan.map((x) => x.p.crop)), type = ui.logType ?? 'harvest', filter = ui.logFilter ?? '';
    const list = p.journal.filter((j) => !filter || j.type === filter || j.crop === filter).sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id));
    const rows = a.harvest.filter((r) => r.expected > 0 || r.weighed > 0), max = Math.max(1, ...rows.map((r) => Math.max(r.expected, r.weighed))), weighed = rows.some((r) => r.weighed > 0);
    const eggs = p.journal.filter((j) => j.type === 'eggs' && j.date.startsWith(String(p.year))).reduce((s, j) => s + (j.n ?? 0), 0);
    return `<div class="page"><header class="pagehead"><h1>${esc(t('Diary'))}</h1></header>
      <form class="card logform" data-form="log"><div class="choice" role="group" aria-label="${esc(t('Kind'))}">${Object.entries(LOG).map(([k, [i, text]]) => `<button type="button" class="${k === type ? 'on' : ''}" aria-pressed="${k === type}" data-act="logType" data-type="${k}"><span aria-hidden="true">${i}</span> ${esc(t(text))}</button>`).join('')}</div>
        <div class="formrow"><label>${esc(t('Date'))} <input type="date" name="date" value="${toIso(today())}" required></label>
        <label>${esc(t('Crop'))} <select name="crop"${type === 'harvest' ? ' required' : ''}><option value="">–</option><optgroup label="${esc(t('In your plan'))}">${options([...planned].map((c) => [c, L(CROP.get(c).name)]).sort((x, y) => x[1].localeCompare(y[1])), ui.logCrop)}</optgroup>${cropOptions('', (c) => !planned.has(c.id))}</select></label>
        ${type === 'harvest' ? `<label>kg <input type="number" name="kg" min="0" step="0.05" inputmode="decimal" required></label>` : ''}
        <label>${esc(t('Bed'))} <select name="bed"><option value="">–</option>${options(beds(p).sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true })).map((o) => [o.id, bedName(p, o.id)]), ui.logBed)}</select></label>
        ${type === 'eggs' ? `<label>${esc(t('Number of eggs'))} <input type="number" name="n" min="1" step="1" inputmode="numeric" required></label>` : ''}
        ${type === 'water' ? litresField() : ''}
        <label class="grow">${esc(t('Note'))} <input name="text" maxlength="4000"${type === 'note' ? ' required' : ''}></label><label class="btn file"><input type="file" name="photos" accept="image/*" multiple data-set="photos"><span aria-hidden="true">📷</span> <span>${esc(t('Add photos'))}</span></label><button class="btn primary">${esc(t('Save'))}</button></div></form>
      ${eggs || a.animals.eggs ? `<p class="card">🥚 ${esc(t('Eggs in {year}: {n} written down, about {m} expected in a full year.', { year: p.year, n: num(eggs, 0), m: num(a.animals.eggs, 0) }))}</p>` : ''}
      ${weighed ? `<section class="card"><h2>${esc(t('Weighed against expected, {year}', { year: p.year }))}</h2><p class="legend"><span><i class="k harvest"></i>${esc(t('Weighed'))}</span><span><i class="k expect"></i>${esc(t('Expected'))}</span></p>
        <div class="bars">${rows.filter((r) => r.weighed > 0).sort((x, y) => y.weighed - x.weighed).map((r) => `<div class="barrow"><span>${esc(L(r.crop.name))}</span><span class="track" title="${esc(`${t('Weighed')} ${kgText(r.weighed)} · ${t('Expected')} ${kgText(r.expected)}`)}"><i class="expect" style="width:${(r.expected / max) * 100}%"></i><i class="harvest" style="width:${(r.weighed / max) * 100}%"></i></span><span class="num">${num(r.weighed)} / ${esc(kgText(r.expected))}</span></div>`).join('')}</div></section>` : ''}
      ${a.lessons.size ? `<section class="card"><h2>${esc(t('Learned from your harvest'))}</h2><p><label class="inline"><input type="checkbox" data-set="learn"${p.settings.learn ? ' checked' : ''}> ${esc(t('Use my own harvests of earlier years for the expectation'))}</label></p>
        <div class="scroll"><table><thead><tr><th>${esc(t('Crop'))}</th><th class="num">${esc(t('Usual'))}</th><th class="num">${esc(t('In your garden'))}</th><th>${esc(t('Weighed / expected'))}</th></tr></thead><tbody>${[...a.lessons.values()].map((x) => `<tr><td>${dot(x.crop)}${esc(L(x.crop.name))}</td><td class="num">${num(x.crop.yield, 2)} kg/m²</td><td class="num"><b>${num(x.crop.yield * x.factor, 2)} kg/m²</b></td><td>${x.years.map((y) => `${y.year}: ${esc(kgText(y.weighed))} / ${esc(kgText(y.expected))}`).join('<br>')}</td></tr>`).join('')}</tbody></table></div>
        <p class="hint">${esc(t('Counts only when you weighed the whole harvest of that crop. The usual yield counts as one year, so that a single good or bad summer does not decide.'))}</p></section>` : ''}
      <section><div class="grouphead"><h2>${esc(t('Entries'))} <span class="muted">${list.length}</span></h2><select data-set="logFilter" aria-label="${esc(t('Show'))}">${options([['', t('Everything')], ...Object.entries(LOG).map(([k, [, x]]) => [k, t(x)]), ...[...new Set(p.journal.map((j) => j.crop).filter(Boolean))].map((c) => [c, L(CROP.get(c).name)])], filter)}</select></div>
        <ul class="log">${list.slice(0, ui.logAll ? 5000 : 60).map((j) => `<li><span aria-hidden="true">${LOG[j.type][0]}</span><div><b>${j.crop ? `${dot(CROP.get(j.crop))}${esc(L(CROP.get(j.crop).name))}` : esc(t(LOG[j.type][1]))}${j.kg != null ? ` · ${esc(kgText(j.kg))}` : ''}${j.n != null ? ` · ${num(j.n, 0)}` : ''}${j.litres != null ? ` · ${num(j.litres)} l` : ''}</b>${j.text ? `<p>${esc(j.text)}</p>` : ''}${j.photos?.length ? `<div class="photos">${j.photos.map((id) => `<button type="button" data-act="photo" data-id="${esc(id)}" aria-label="${esc(t('Show the photo'))}"><img data-photo="${esc(id)}" alt=""></button>`).join('')}</div>` : ''}<small class="muted">${esc(dayLong(fromIso(j.date)))}${j.bed && bedName(p, j.bed) ? ` · ${bedLinks(p, [{ id: j.bed, bed: j.bed }])}` : ''}</small></div><button type="button" class="x" data-act="removeLog" data-id="${esc(j.id)}" aria-label="${esc(t('Remove entry'))}">×</button></li>`).join('') || `<li class="muted">${esc(t('Nothing written yet. Write down what you sow, see and harvest: next year you will be glad you did.'))}</li>`}</ul>
        ${p.journal.some((j) => j.photos?.length) ? `<p class="hint">${esc(host ? t('Photos are kept in Nextcloud, in the folder moestuin-photos beside the garden. A share link does not hold them.') : t('Photos stay in this browser. “Save” puts them in the file; a share link and Google Drive do not hold them.'))}</p>` : ''}
        ${list.length > 60 && !ui.logAll ? button('logAll', 'Show all') : ''}</section></div>`;
  },
  click: {
    logType: (el, ctx) => { ctx.ui.logType = el.dataset.type; ctx.render(); },
    photo: async (el) => { const src = await getPhoto(el.dataset.id).catch(() => null); if (src) dialog(`<img class="photo" src="${esc(src)}" alt="${esc(t('Photo from the diary'))}"><div class="buttons"><button class="btn" value="">${esc(t('Close'))}</button></div>`, { cls: 'wide' }); },
    logAll: (el, ctx) => { ctx.ui.logAll = true; ctx.render(); },
    removeLog: (el, ctx) => { ctx.store.commit((p) => { p.journal = p.journal.filter((j) => j.id !== el.dataset.id); }); removed(ctx.store); },
  },
  after(root) { showPhotos(root, t('This photo is on another device.')); },
  change: { photos: (el) => { el.parentElement.lastElementChild.textContent = el.files.length ? t('{n} photos chosen', { n: el.files.length }) : t('Add photos'); }, learn: (el, ctx) => ctx.store.commit((p) => { p.settings.learn = el.checked; }), logFilter: (el, ctx) => { ctx.ui.logFilter = el.value; ctx.render(); } },
  submit: {
    log: async (data, ctx) => {
      const type = ctx.ui.logType ?? 'harvest', j = { date: data.date, type };
      if (data.crop) j.crop = data.crop;
      if (data.bed) j.bed = data.bed;
      if (type === 'eggs') j.n = Math.round(Number(data.n));
      if (type === 'harvest') j.kg = Number(data.kg);
      Object.assign(j, litres(type, data.litres));
      if (data.text.trim()) j.text = data.text.trim();
      ctx.ui.logCrop = data.crop; ctx.ui.logBed = data.bed;
      if (!await save(ctx, j, $('.logform [name=photos]')?.files)) return;
      $('.logform [name=kg], .logform [name=text]')?.focus();
    },
  },
};
