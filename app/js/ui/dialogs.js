// New garden, place and settings, garden list, help and print.
import { STATIONS, climateOf, nearest } from '../plan/climate.js';
import { fromTemplate } from '../plan/start.js';
import { TEMPLATES } from '../data/templates.js';
import { sunCache } from '../analysis/index.js';
import { PERIOD } from '../data/climate.js';
import { host } from './common/host.js';
import { beds } from '../core/model.js';
import { clamp } from '../core/geom.js';
import { dayOf, toIso, fromIso, doyOf, today } from '../core/dates.js';
import { planMarkup, northArrow } from '../output/plan.js';
import { OBJECTS } from '../core/model.js';
import { grouped } from '../analysis/tasks.js';
import { t, L, dayText, monthName, language } from './i18n.js';
import { esc, dialog, options, toast, confirmBox, $ } from './dom.js';
import { taskTitle } from './tasks.js';
import { calendarHtml, table } from './calendar.js';
import { shopTables } from './shop.js';
import { lastBackup, promise, saveAll, openButton, wireOpen } from './backup.js';

const COUNTRY = { NL: 'Netherlands', SE: 'Sweden' };
export function stationSelect(value) {
  const order = language() === 'sv' ? ['SE', 'NL'] : ['NL', 'SE'];
  return `<select name="station">${order.map((c) => `<optgroup label="${esc(t(COUNTRY[c]))}">${options(STATIONS.filter((s) => s.country === c).map((s) => [s.id, `${s.name} · ${dayText(dayOf(2027, s.last[0][1]))} – ${dayText(dayOf(2027, s.first[0][0]))}`]), value)}</optgroup>`).join('')}</select>`;
}
const near = `<button type="button" class="btn" data-near></button>`;
function wireNear(f) {
  const b = f.querySelector('[data-near]');
  b.textContent = t('Nearest to me');
  if (!navigator.geolocation) { b.remove(); return; }
  b.addEventListener('click', () => navigator.geolocation.getCurrentPosition(
    ({ coords }) => { const s = nearest(coords.latitude, coords.longitude); f.elements.station.value = s.id; f.elements.station.dispatchEvent(new Event('change')); },
    () => toast(t('Your position is not available. Choose the nearest place in the list.')), { maximumAge: 6e5, timeout: 1e4 }));
}

/** The starting garden as a small drawing. */
const miniature = ({ garden: g, objects }) => `<svg class="mini" viewBox="${-g.w * 0.01} ${-g.h * 0.01} ${g.w * 1.02} ${g.h * 1.02}" aria-hidden="true"><rect class="plot" width="${g.w}" height="${g.h}"/>${objects.map(([type, x, y, w, h]) => `<rect class="ob ${type}" x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</svg>`;
export async function newGarden(ctx, first = false) {
  const guess = ctx.project?.location.station ?? (language() === 'sv' ? 'se-stockholm' : 'nl-de-bilt'), old = ctx.project?.settings;
  const r = await dialog(`<h2>${esc(t(first ? 'Welcome to your kitchen garden' : 'New garden'))}</h2>
    <p class="muted">${esc(t('The plan, the crops and all dates follow from the place. You can change everything later.'))}</p>
    ${first ? `<div class="row"><span>${esc(t('Do you have a file with your garden or a backup?'))}</span>${openButton('small')}</div><p class="msg warn" data-says role="alert" hidden></p>` : ''}
    <div class="formgrid people"><label class="full">${esc(t('Where is the garden?'))} <span class="with">${stationSelect(guess)}${near}</span><small>${esc(t('Choose the nearest place with a similar height. The dates are the average last and first frost.'))}</small></label>
      <label>${esc(t('Name'))} <input name="name" maxlength="120" placeholder="${esc(t('My kitchen garden'))}"></label><label>${esc(t('Adults'))} <input type="number" name="adults" min="0" max="50" value="${old?.adults ?? 2}"></label><label>${esc(t('Children'))} <input type="number" name="children" min="0" max="50" value="${old?.children ?? 0}"></label></div>
    <fieldset class="cards"><legend>${esc(t('Start with'))}</legend>${Object.entries(TEMPLATES).map(([k, x], i) => `<label class="card"><input type="radio" name="template" value="${k}"${i === 0 ? ' checked' : ''}><b>${esc(t(x.label))}</b><span class="muted">${esc(t(x.text))}</span>${miniature(x)}</label>`).join('')}</fieldset>
    <div class="buttons">${first ? '' : `<button class="btn" value="" formnovalidate>${esc(t('Cancel'))}</button>`}<button class="btn primary" value="ok">${esc(t('Start'))}</button></div>`, { cls: 'wide', onReady: (f) => { wireNear(f); wireOpen(f); if (first) f.elements.station.focus(); } });
  if (!r) return false;
  const { station, name, adults, children, template } = r.data;
  const { project, less } = fromTemplate(template, { name: name.trim() || t(TEMPLATES[template].label), location: { station }, settings: { adults: Number(adults) || 0, children: Number(children) || 0 } }, sunCache, today());
  ctx.ui.wholeYear = true; ctx.ui.missing = null;
  ctx.store.open(project); ctx.goto('garden');
  if (less) toast(t('This plot is too small for what you asked. Planned now: {n} % of your food, with {m} % reserve for a bad year.', { n: less.share, m: less.reserve }));
  return true;
}

export async function settings(ctx) {
  const p = ctx.project, loc = p.location, y = p.year, iso = (d) => (d == null ? '' : toIso(dayOf(y, d)));
  const summary = (f) => { // live: what the choice means
    const d = Object.fromEntries(new FormData(f)), c = climateOf({ ...loc, station: d.station, offset: Number(d.offset) || 0, lastFrost: d.last ? doyOf(fromIso(d.last)) : null, firstFrost: d.first ? doyOf(fromIso(d.first)) : null }, d.careful === 'on');
    f.querySelector('#climate').innerHTML = `${esc(t('Last frost'))} <b>${esc(dayText(dayOf(y, c.last[0][c.careful ? 1 : 0])))}</b> · ${esc(t('first frost'))} <b>${esc(dayText(dayOf(y, c.first[0][0])))}</b> · ${esc(t('growing zone {zone}', { zone: d.zone || c.station.zone }))}<br>${c.temp.map((v, m) => `${esc(monthName(m))} ${Math.round(v)}°`).join(' · ')}`;
  };
  const r = await dialog(`<h2>${esc(t('Place and settings'))}</h2><div class="formgrid">
    <label class="full">${esc(t('Nearest place'))} <span class="with">${stationSelect(loc.station)}${near}</span></label><p class="full card" id="climate"></p>
    <label>${esc(t('Warmer or colder than there (°C)'))} <input type="number" name="offset" step="0.5" min="-5" max="5" value="${loc.offset}"><small>${esc(t('100 m higher is about 0.6 °C colder; a sheltered town garden 1 °C warmer.'))}</small></label>
    <label>${esc(t('Growing zone (Sweden)'))} <select name="zone">${options([['', t('of the place')], ...[1, 2, 3, 4, 5, 6, 7, 8].map((z) => [z, ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][z]])], loc.zone ?? '')}</select></label>
    <label>${esc(t('My own last frost'))} <input type="date" name="last" value="${iso(loc.lastFrost)}"></label><label>${esc(t('My own first frost'))} <input type="date" name="first" value="${iso(loc.firstFrost)}"></label>
    <label class="inline full"><input type="checkbox" name="careful"${p.settings.careful ? ' checked' : ''}> ${esc(t('Careful with frost: only 1 year in 10 is it later than planned'))}</label>
    <label class="inline full"><input type="checkbox" name="rest"${p.settings.rest ? ' checked' : ''}> ${esc(t('Keep to the crop rotation'))}</label>
    <label class="inline full"><input type="checkbox" name="weather"${p.settings.weather ? ' checked' : ''}> ${esc(t('Weather forecast (asks Open-Meteo for the weather at the chosen place; nothing else is sent)'))}</label></div>
    <p class="hint">${esc(t('Climate: daily series {period} of KNMI and SMHI.', { period: PERIOD }))}</p>
    <div class="buttons"><button class="btn" value="" formnovalidate>${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Save'))}</button></div>`, { cls: 'wide', onReady: (f) => { wireNear(f); summary(f); f.oninput = f.onchange = () => { if (f.elements.station) summary(f); }; } });
  $('#dlgForm').oninput = $('#dlgForm').onchange = null;
  if (r?.action !== 'ok') return;
  const d = r.data, day = (s, a, b) => { const x = fromIso(s); return x == null ? null : clamp(doyOf(x), a, b); };
  const moved = d.station !== loc.station;
  ctx.store.commit((q) => {
    q.location = { station: d.station, offset: Number(d.offset) || 0, lastFrost: day(d.last, 1, 200), firstFrost: day(d.first, 200, 365), zone: d.zone ? Number(d.zone) : null };
    Object.assign(q.settings, { careful: d.careful === 'on', rest: d.rest === 'on', weather: d.weather === 'on' });
  });
  if (moved) toast(t('All dates are now for {place}. Look at the checks and press “Fill the beds” for crops that fit.', { place: ctx.a.climate.station.name }));
  ctx.loadWeather();
}

export async function gardenList(ctx) {
  const list = ctx.store.all(), kept = await promise();
  const r = await dialog(`<h2>${esc(t('My gardens'))}</h2><ul class="log">${list.map((g) => `<li><div><button class="link" value="open:${esc(g.id)}"><b>${esc(g.name || t('Garden'))}</b></button><small class="muted">${esc(lastBackup(g.id))}</small></div>${g.id === ctx.project.id ? `<span class="pill l-good">${esc(t('open'))}</span>` : `<button class="btn small danger" value="del:${esc(g.id)}">${esc(t('Delete'))}</button>`}</li>`).join('')}</ul><p class="hint">${esc(t('Gardens are kept in this browser. Save a file now and then as a backup or to take them to another device.'))} ${esc(kept)}</p>
    <div class="row"><button class="btn" value="backup">${esc(t('Save all gardens in one file'))}</button>${openButton()}</div><p class="msg warn" data-says role="alert" hidden></p><div class="buttons"><button class="btn" value="">${esc(t('Close'))}</button><button class="btn primary" value="new">${esc(t('New garden'))}</button></div>`, { onReady: wireOpen });
  if (!r) return;
  const [act, id] = r.action.split(':');
  if (act === 'new') await newGarden(ctx);
  if (act === 'backup') await saveAll(ctx.store);
  if (act === 'open') { ctx.store.openId(id); ctx.goto('garden'); }
  if (act === 'del' && await confirmBox(t('Delete “{name}” for good?', { name: list.find((g) => g.id === id)?.name }), t('Delete'))) { ctx.store.remove(id); await gardenList(ctx); }
}

export function help() {
  const keys = [['1 · 2 · 3', t('Floor plan · Planting · Look')], ['V / Esc', t('Select')], [t('Drag'), t('Move; on an empty spot: shift the plan')], [t('Wheel or two fingers'), t('Zoom')], [t('Arrows'), t('Move the selection a little (Shift: 1 m)')], ['Del', t('Delete')], ['Ctrl+D', t('Duplicate')], ['Ctrl+Z / Ctrl+Y', t('Undo / redo')], ['+ − 0', t('Zoom in, out, fit')]];
  return dialog(`<h2>${esc(t('How it works'))}</h2><ol class="steps">
    <li>${esc(t('Garden: draw your plot with beds, greenhouse, trees and buildings; a map can go underneath.'))}</li><li>${esc(t('Above the plan you choose what can be changed: the floor plan, the planting, or nothing. So a finished plan does not move by accident.'))}</li><li>${esc(t('Wish list: say what you want to eat, or let Self-sufficiency work out the areas.'))}</li><li>${esc(t('Fill the beds: the app chooses place and date. Move, resize or change anything; what you changed stays.'))}</li>
    <li>${esc(t('To do: tick off what you did. The dates that follow move along.'))}</li><li>${esc(t('Diary and Winter store: weigh the harvest and see what to preserve, how, and until when it keeps.'))}</li><li>${esc(t('In autumn go to the next year with ›: the rotation remembers what grew where.'))}</li></ol>
    <h3>${esc(t('Keys on the plan'))}</h3><table><tbody>${keys.map(([k, x]) => `<tr><th>${esc(k)}</th><td>${esc(x)}</td></tr>`).join('')}</tbody></table>
    <h3>${esc(t('About the dates'))}</h3><p>${esc(t('They follow from 30 years of measurements near you: when the soil is warm enough, when the frost is over and how much warmth and light a crop needs. Two weeks earlier or later is normal. Your own experience and the seed packet come first.'))}</p>
    <h3>${esc(t('Your data'))}</h3><p>${esc(host ? t('Your gardens are files in your own Nextcloud, with a copy in this browser. A share link holds the plan, without diary, store, notes and picture.') : t('Everything stays in this browser, unless you save it as a file or share a link. A share link holds the plan, without diary, store, notes and picture.'))}</p>
    <p>${esc(t('The planner is free and without ads.'))} <a href="https://ko-fi.com/bvweerd" target="_blank" rel="noopener">${esc(t('Support on Ko-fi'))}</a></p><div class="buttons"><button class="btn primary" value="">${esc(t('Close'))}</button></div>`, { cls: 'wide' });
}

export function print(ctx) {
  const { project: p, a } = ctx, g = p.garden, k = 1000 / Math.max(g.w, g.h * 0.75), months = new Map(), all = grouped(a.tasks, 0);
  for (const x of [...all.late, ...all.now, ...all.soon, ...all.later]) { const m = `${toIso(x.day).slice(0, 7)}`; months.set(m, [...(months.get(m) ?? []), x]); }
  const m = Math.max(g.w, g.h) * 0.03;
  $('#print').innerHTML = `<section><h1>${esc(p.name || t('Kitchen garden'))} ${p.year}</h1><p>${esc(a.climate.station.name)} · ${esc(t('frost until about {a}, again from {b}', { a: dayText(dayOf(p.year, a.climate.last[0][a.climate.careful ? 1 : 0])), b: dayText(dayOf(p.year, a.climate.first[0][0])) }))} · ${beds(p).length} ${esc(t('beds'))} · ${g.w} × ${g.h} m</p>
    <svg class="printplan" viewBox="${-m} ${-m} ${g.w + 2 * m} ${g.h + 2 * m}"><rect class="plot" width="${g.w}" height="${g.h}"/><rect class="plotline" width="${g.w}" height="${g.h}"/>${planMarkup(p, a.plan, null, { nameOf: (c) => L(c.name), labelOf: (x) => t(OBJECTS[x].label), k })}${northArrow(g.w - m, g.h - m, m * 0.7, g.north)}</svg></section>
    <section><h2>${esc(t('Calendar {year}', { year: p.year }))}</h2>${calendarHtml(ctx, { sort: 'bed' })}</section><section>${table(ctx, true)}</section>
    <section><h2>${esc(t('To do'))}</h2><div class="printmonths">${[...months].map(([, items]) => `<div><h3>${esc(monthName(new Date(items[0].day * 864e5).getUTCMonth(), 'long'))} ${toIso(items[0].day).slice(0, 4)}</h3><ul>${items.map((x) => `<li>☐ ${esc(dayText(x.day))} ${esc(taskTitle(x))}</li>`).join('')}</ul></div>`).join('')}</div></section><section>${shopTables(ctx)}</section>`;
  window.print();
}
