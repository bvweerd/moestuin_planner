// "Something wrong with a plant?": choose what you see and compare the possible causes. Offline; nothing is sent.
import { CROP } from '../data/crops.js';
import { PARTS, ailmentsOf, causesOf } from '../data/ailments.js';
import { t, L } from './i18n.js';
import { sosHtml } from './sos.js';
import { logDialog } from './diary.js';
import { esc, dialog, options, cropOptions } from './dom.js';

const cause = (climate) => (c) => `<li><b>${esc(L(c.name))}</b><p><span class="muted">${esc(t('How to tell'))}:</span> ${esc(L(c.see))}</p><p><span class="muted">${esc(t('What to do'))}:</span> ${esc(L(c.do))}</p>${c.pest ? sosHtml(climate, c.pest) : ''}</li>`;
const ailment = (climate, crop) => (x) => `<details name="ailment" data-ailment="${x.id}"><summary>${esc(L(x.name))}</summary>
  ${x.eat ? `<p class="msg warn"><b>${esc(t('Eating it'))}:</b> ${esc(L(x.eat))}</p>` : ''}<ul class="causes">${causesOf(x, crop).map(cause(climate)).join('')}</ul>
  <p class="hint">${esc(t('Read more'))}: ${x.links.map(([name, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>`).join(' · ')}</p>
  <button class="btn" value="log:${x.id}" formnovalidate>${esc(t('Write in the diary'))}</button></details>`;
const list = (climate, crop) => { const all = ailmentsOf(crop); return Object.entries(PARTS).map(([part, name]) => [name, all.filter((x) => x.part === part)]).filter(([, l]) => l.length).map(([name, l]) => `<section><h3>${esc(L(name))}</h3>${l.map(ailment(climate, crop)).join('')}</section>`).join(''); };

export async function ailmentDialog(ctx, { crop, bed } = {}) {
  const { climate } = ctx.a, planned = [...new Set(ctx.a.plan.map((x) => x.p.crop))];
  const r = await dialog(`<h2 tabindex="-1" autofocus>${esc(t('Something wrong with a plant?'))}</h2>
    <p>${esc(t('Choose what you see and compare the causes. This helps you look; it is not a diagnosis, and more than one thing can be wrong.'))}</p>
    <div class="formrow"><label>${esc(t('Crop'))} <select name="crop"><option value="">${esc(t('All crops'))}</option>${planned.length ? `<optgroup label="${esc(t('In your plan'))}">${options(planned.map((c) => [c, L(CROP.get(c).name)]).sort((x, y) => x[1].localeCompare(y[1])), crop)}</optgroup>` : ''}${cropOptions(planned.includes(crop) ? '' : crop, (c) => !planned.includes(c.id))}</select></label></div>
    <div class="ailments">${list(climate, CROP.get(crop))}</div>
    <div class="buttons"><button class="btn" value="">${esc(t('Close'))}</button></div>`, { cls: 'wide', onReady: (f) => { const el = f.elements.crop; el.onchange = () => { const open = f.querySelector('[data-ailment][open]')?.dataset.ailment; f.querySelector('.ailments').innerHTML = list(climate, CROP.get(el.value)); f.querySelector(`[data-ailment="${open}"]`)?.setAttribute('open', ''); }; } });
  if (!r?.action.startsWith('log:')) return;
  const x = ailmentsOf().find((a) => a.id === r.action.slice(4)), chosen = r.data.crop || undefined;
  await logDialog(ctx, { type: 'pest', crop: chosen, bed: chosen === crop ? bed : undefined, text: L(x.name) });
}
