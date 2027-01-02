// The to-do screen: what to do now, what is late and what comes; watering and, when wanted, the weather forecast.
import { grouped, merged, groupOf, perBed, GROUPS } from '../analysis/tasks.js';
import { watering } from '../analysis/water.js';
import { METHODS } from '../data/preserve.js';
import { newId } from '../core/model.js';
import { today, toIso, weekOf, yearOf, dayOf, monthOf } from '../core/dates.js';
import { jobForm } from './own.js';
import { calendar, reminded } from '../output/ics.js';
import { key } from './common/host.js';
import { t, L, num, weekday, dayText, monthName } from './i18n.js';
import { sosHtml } from './sos.js';
import { T } from '../core/text.js';
import { esc, dot, download, button, toast, removed, bedName, bedCodes, bedLinks, dialog, options, $ } from './dom.js';

const ICON = { sow: '🌱', prick: '🪴', harden: '🌤️', plant: '🌿', direct: '🌾', thin: '✂️', feed: '💩', care: '🔧', protect: '🧣', chit: '🥔', harvest: '🧺', clear: '🍂', chore: '🧹', renew: '♻️', own: '📌', pest: '🐛' };
export const taskTitle = (x) => (x.kind === 'pest' ? `${t(x.text)}: ${L(x.chore.title)}` : x.chore ? L(x.chore.title) : `${t(x.text)}: ${L(x.crop.name)}${x.p.variety ? ` (${x.p.variety})` : ''}`);
export function taskNote(x) {
  if (x.kind === 'pest') return `${x.crops.map((c) => L(c.name)).join(', ')}. ${L(x.chore.text)}`;
  if (x.chore) return L(x.chore.text);
  const c = x.crop;
  if (x.kind === 'sow' || x.kind === 'direct') return t('{depth} cm deep; comes up in about {days} days.', { depth: num(c.depth), days: c.germ });
  if (x.kind === 'plant') return c.rate ? t('{g} g of seed per m², rows {cm} cm apart.', { g: num(c.rate), cm: c.space[1] }) : t('{a} × {b} cm apart.', { a: c.space[0], b: c.space[1] });
  if (x.kind === 'harden') return t('Put them outside by day for a week, in the shade at first; inside again on cold nights.');
  if (x.kind === 'prick') return t('Hold them by the leaf, never by the stem, and plant them up to the first leaves.');
  if (x.kind === 'harvest') return c.keep.length ? `${t('Keep it')}: ${c.keep.slice(0, 3).map((k) => L(METHODS[k].name)).join(', ')}` : t('Eat it fresh: it does not keep.');
  if (x.kind === 'feed') return t('Compost, organic pellets or diluted nettle water; water it in.');
  if (x.kind === 'protect') return t('Keep fleece at hand: a late night frost is still possible.');
  if (x.kind === 'chit') return t('In egg boxes, light and cool (10–12 °C), with the eyes up.');
  if (x.kind === 'clear') return t('Leave the roots of peas and beans in the soil; sow a green manure or cover with leaves.');
  if (x.kind === 'thin') return t('To {n} cm in the row; on a cloudy evening and water afterwards.', { n: c.space[0] });
  if (x.kind === 'renew') return t('Plant runners in another bed; the old plants give less and less.');
  return '';
}
/** The jobs for a calendar, with the bed in the title: [{ key, day, title, text, done }] */
export const jobItems = (project, tasks) => tasks.map((x) => { const bed = bedName(project, x.p?.bed ?? x.own?.bed); return { key: x.key, day: x.day, title: bed ? `${taskTitle(x)} · ${bed}` : taskTitle(x), text: taskNote(x), done: x.done, watch: x.kind === 'pest' }; });
/** The choice for a reminder, for the file and for Nextcloud. */
export const REMINDERS = { 0: T('No reminder'), 8: T('On the day itself, at 8:00'), '-5': T('The evening before, at 19:00') };
/** One job with its tick. inBed: it stands under the name of its bed, which need not be said again. */
export const item = (ctx, x, inBed = false) => `<li class="task${x.done != null ? ' done' : ''}"><label class="tick"><input type="checkbox" data-set="done" data-key="${esc(x.keys.join(' '))}"${x.done != null ? ' checked' : ''}><span class="sr">${esc(taskTitle(x))}</span></label>
  <span class="ticon" aria-hidden="true">${ICON[x.kind]}</span><div class="tbody"><b>${esc(taskTitle(x))}</b><small>${esc(taskNote(x))}</small>${x.kind === 'pest' ? sosHtml(ctx.a.climate, x.chore) : ''}</div>
  <span class="tmeta">${x.done != null ? `<input type="date" data-set="doneDate" data-key="${esc(x.keys.join(' '))}" value="${toIso(x.done)}" aria-label="${esc(t('Done on'))}">` : esc(weekday(x.day))}${inBed ? '' : new Set(x.spots.map((p) => p.bed)).size > 1 ? bedLinks(ctx.project, x.spots) : x.p ? `<button type="button" class="link" data-act="show" data-id="${esc(x.p.id)}">${esc(bedName(ctx.project, x.p.bed))}</button>` : ''}${x.own ? `${!inBed && x.own.bed && bedName(ctx.project, x.own.bed) ? `<button type="button" class="link" data-act="show" data-id="${esc(x.own.bed)}">${esc(bedName(ctx.project, x.own.bed))}</button> ` : ''}<button type="button" class="link" data-act="ownJob" data-id="${esc(x.own.id)}">${esc(t('Change'))}</button>` : ''}</span></li>`;

/** The jobs of now, with the filter: { late, now, soon, later, done, watch }. Without a filter the pests of now stand apart, in watch. */
function sorted(ctx, at) {
  const only = ctx.ui.jobs ?? '', g = grouped(ctx.a.tasks.filter((x) => !only || groupOf(x) === only), at), pest = (x) => x.kind === 'pest', job = (x) => !pest(x);
  return only ? { ...g, watch: [] } : { ...g, late: g.late.filter(job), now: g.now.filter(job), watch: [...g.late, ...g.now].filter(pest) };
}
/** What is late or due in a bed, for the panel of the garden. */
export const bedJobs = (ctx, id) => { const g = grouped(ctx.a.tasks.filter((x) => (x.p?.bed ?? x.own?.bed) === id), today()); return merged([...g.late, ...g.now]); };
export default {
  id: 'tasks', title: 'To do',
  render(ctx) {
    const { a, project: p, ui } = ctx, now = today(), same = yearOf(now) === p.year, at = same || now > dayOf(p.year, 1) ? now : Math.max(now, dayOf(p.year - 1, 335));
    const g = Object.fromEntries(Object.entries(sorted(ctx, at)).map(([k, l]) => [k, merged(l)])), w = ctx.weather, water = watering(p, a.climate, a.plan, now, w?.rain ?? null);
    const list = (title, items, cls = '', max = 1e9) => (items.length ? `<section class="${cls}"><h2>${esc(t(title))} <span class="muted">${items.length}</span></h2><ul class="tasks">${items.slice(0, max).map((x) => item(ctx, x)).join('')}</ul></section>` : '');
    const watch = g.watch.length ? `<details class="fold watch"><summary><b>🐛 ${esc(t('Keep an eye on'))}</b> <span class="muted">${g.watch.length}</span></summary><p class="hint">${esc(t('Pests that may come now. No job to finish: look at the plants when you walk past.'))}</p><ul class="tasks">${g.watch.map((x) => item(ctx, x)).join('')}</ul></details>` : '';
    const months = new Map(), many = g.late.length > 5; // a long list of what was missed must not hide this week
    for (const x of g.later) { const k = `${yearOf(x.day)}-${monthOf(x.day)}`; months.set(k, [...(months.get(k) ?? []), x]); }
    const chip = (act, k, text, on) => `<button type="button" data-act="${act}" data-type="${k}" class="${on ? 'on' : ''}" aria-pressed="${on}">${esc(t(text))}</button>`;
    const round = ui.jobsBy === 'bed' ? perBed(p, [...sorted(ctx, at).late, ...sorted(ctx, at).now]) : null;
    return `<div class="page"><header class="pagehead split"><h1>${esc(t('To do'))} <span class="muted">${esc(t('week {n}', { n: weekOf(now) }))} · ${esc(dayText(now))}</span></h1>
      <div class="row">${button('ailment', 'Something wrong with a plant?')}${ctx.jobs ? button('agenda', 'Calendar and mail') : button('ics', 'To my calendar (.ics)')}${p.settings.weather ? button('refreshWeather', 'Refresh the weather') : button('weatherOn', 'Show frost and rain forecast')}${button('ownJob', 'Own job')}</div></header>
      <div class="jobfilter"><div class="choice" role="group" aria-label="${esc(t('Show'))}">${[['', T('Everything')], ...Object.entries(GROUPS)].map(([k, text]) => chip('jobs', k, text, (ui.jobs ?? '') === k)).join('')}</div>
        <div class="choice" role="group" aria-label="${esc(t('Order'))}">${chip('jobsBy', 'date', T('By date'), !round)}${chip('jobsBy', 'bed', T('By bed'), Boolean(round))}</div></div>
      ${weatherHtml(ctx)}
      ${waterHtml(ctx, water)}
      ${round ? `<p class="hint">${esc(t('What is late or due this week, bed by bed: a round through the garden.'))}</p>${round.map(([id, items]) => `<section><h2>${id ? `<button type="button" class="link" data-act="show" data-id="${esc(id)}">${esc(bedName(p, id))}</button>` : esc(t('Whole garden'))} <span class="muted">${merged(items).length}</span></h2><ul class="tasks">${merged(items).map((x) => item(ctx, x, true)).join('')}</ul></section>`).join('') || `<p class="muted">${esc(t('Nothing this week. Time for a cup of coffee in the garden.'))}</p>`}` : `${many ? '' : list('Late', g.late, 'late')}${g.now.length ? list('Now', g.now) : `<section><h2>${esc(t('Now'))}</h2><p class="muted">${esc(t('Nothing this week. Time for a cup of coffee in the garden.'))}</p></section>`}
      ${many ? `<details class="late fold"><summary><b>${esc(t('Late'))}</b> <span class="muted">${g.late.length}</span></summary><p class="hint">${esc(t('Did you do these, or are they no longer needed? Tick them off one by one, or all at once on the planned day.'))}</p><div class="row">${button('allLate', 'Tick off all late jobs')}</div><ul class="tasks">${g.late.map((x) => item(ctx, x)).join('')}</ul></details>` : ''}${watch}${list('The coming month', g.soon)}
      ${[...months].map(([, items]) => `<details><summary>${esc(monthName(monthOf(items[0].day), 'long'))} ${yearOf(items[0].day)} <span class="muted">${items.length}</span></summary><ul class="tasks">${items.map((x) => item(ctx, x)).join('')}</ul></details>`).join('')}
      ${g.done.length ? `<details${ui.showDone ? ' open' : ''}><summary>${esc(t('Done'))} <span class="muted">${g.done.length}</span></summary><ul class="tasks">${g.done.sort((x, y) => y.done - x.done).map((x) => item(ctx, x)).join('')}</ul></details>` : ''}`}${round ? watch : ''}</div>`;
  },
  change: {
    done: (el, ctx) => {
      const keys = el.dataset.key.split(' '), x = ctx.a.tasks.find((q) => q.key === keys[0]);
      ctx.store.commit((p) => { for (const k of keys) if (el.checked) p.done[k] = toIso(today()); else delete p.done[k]; });
      if (el.checked && x.kind === 'harvest') toast(t('Enjoy! Weigh the harvest in the diary, then you see what your garden really yields.'));
      else if (el.checked && ['sow', 'plant', 'direct'].includes(x.kind)) toast(t('Noted. The harvest date moves along.'));
    },
    doneDate: (el, ctx) => { if (el.value) ctx.store.commit((p) => { for (const k of el.dataset.key.split(' ')) p.done[k] = el.value; }); },
  },
  after(root, { ui }) { const d = $('.card.water', root); if (d) d.ontoggle = () => { ui.waterOpen = d.open; }; },
  click: {
    // what is advised, as given today
    watered: (el, ctx) => {
      const { bed, litres } = el.dataset;
      ctx.ui.waterOpen = true; ctx.store.commit((p) => { p.journal.push({ id: newId('j'), date: toIso(today()), type: 'water', bed, litres: Number(litres) }); });
      ($('[data-act=watered]') ?? $('.card.water summary'))?.focus({ preventScroll: true }); removed(ctx.store, t('Written in the diary.'));
    },
    jobs: (el, ctx) => { ctx.ui.jobs = el.dataset.type; ctx.render(); }, jobsBy: (el, ctx) => { ctx.ui.jobsBy = el.dataset.type; ctx.render(); },
    ownJob: (el, ctx) => jobForm(ctx, el.dataset.id),
    agenda: (el, ctx) => ctx.jobs.menu(),
    ics: async (el, ctx) => {
      let last = 8; try { last = JSON.parse(localStorage.getItem(key('mp.remind'))) ?? 8; } catch { /* private window */ }
      const r = await dialog(`<h2>${esc(t('To my calendar (.ics)'))}</h2><p>${esc(t('A file with all open jobs of this year, for the calendar on your phone or computer.'))}</p>
        <div class="field"><label for="jr">${esc(t('Remind me'))}</label><select id="jr" name="remind">${options(Object.entries(REMINDERS).map(([k, x]) => [k, t(x)]), last)}</select></div>
        <p class="hint">${esc(t('At most one reminder a day, at the first job of that day. Your own calendar rings; nothing goes to a server. Did the plan change? Save the file again: most calendars then replace the old jobs.'))}</p>
        <div class="buttons"><button class="btn" value="">${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Save'))}</button></div>`);
      if (r?.action !== 'ok') return;
      const remind = Number(r.data.remind); try { localStorage.setItem(key('mp.remind'), remind); } catch { /* private window */ }
      const items = reminded(jobItems(ctx.project, ctx.a.tasks).filter((x) => x.done == null && x.day >= today() - 7), remind, today());
      download('moestuin.ics', calendar(items, ctx.project.name || t('Kitchen garden')), 'text/calendar');
      toast(t('{n} jobs saved. Open the file to put them in your calendar.', { n: items.length }));
    },
    // on the planned day, so that the dates after it stay as they are
    allLate: (el, ctx) => { const { late } = sorted(ctx, today()); /* only what is shown */ ctx.store.commit((p) => { for (const x of late) p.done[x.key] = toIso(x.day); }); removed(ctx.store, t('{n} jobs ticked off.', { n: late.length })); },
    weatherOn: async (el, ctx) => { ctx.store.commit((p) => { p.settings.weather = true; }); await ctx.loadWeather(true); },
    refreshWeather: (el, ctx) => ctx.loadWeather(true),
  },
};
/** The water of this week per bed: what is still to give, what was given, and a button to write it down. */
function waterHtml({ project: p, weather: w, ui }, water) {
  if (!water.beds.length) return '';
  const left = (b) => (b.litres ? `${num(b.litres, 0)} l` : `<span class="ok">✓ ${esc(t('Enough'))}</span>`);
  const was = (b) => [b.given ? t('{n} of {m} l given', { n: num(b.given, 0), m: num(b.need, 0) }) : '', b.watered != null ? t('watered on {date}, amount not known', { date: dayText(b.watered) }) : ''].filter(Boolean).map((x) => `<small>${esc(x)}</small>`).join('');
  return `<details class="card water"${ui.waterOpen ? ' open' : ''}><summary><b>💧 ${esc(water.total ? t('Water this week: about {n} litres', { n: num(water.total, 0) }) : t('Water this week: everything has been given'))}</b> <span class="muted">${water.given ? `${esc(t('{n} litres given in the last 7 days', { n: num(water.given, 0) }))} · ` : ''}${esc(w ? t('with {n} mm of rain in the last 7 days', { n: num(w.rain, 0) }) : t('with the usual rain; less when it rained more'))}</span></summary>
    <table><tbody>${water.beds.sort((x, y) => y.litres - x.litres).map((b) => `<tr class="${b.litres ? '' : 'have'}"><td>${esc(bedName(p, b.bed.id))}${b.covered ? ` <span class="muted">${esc(t('under cover'))}</span>` : ''}${was(b)}</td><td class="num">${left(b)}</td><td class="num muted">${b.litres ? `${num(b.mm, 0)} l/m²` : ''}</td><td class="num">${b.litres ? `<button type="button" class="btn small" data-act="watered" data-bed="${esc(b.bed.id)}" data-litres="${b.litres}">${esc(t('Given'))}<span class="sr">: ${esc(bedName(p, b.bed.id))}, ${num(b.litres, 0)} l</span></button>` : ''}</td></tr>`).join('')}</tbody></table>
    <p class="hint">${esc(t('Rather once or twice a week a lot than a little every day; in the morning and at the foot of the plants.'))} ${esc(t('“Given” writes this amount in the diary of today. What you gave in the last 7 days is taken off.'))}</p></details>`;
}
const byCrop = (list) => { const m = new Map(); for (const x of list) m.set(x.s.crop, [...(m.get(x.s.crop) ?? []), x]); return m; };
function weatherHtml(ctx) {
  const { project: p, weather: w, a } = ctx;
  if (!p.settings.weather) return '';
  if (!w) return `<div class="card muted">${esc(ctx.weatherError ? t('The forecast cannot be reached now.') : t('Loading the forecast…'))}</div>`;
  const cold = w.days.filter((d) => d.min <= 2), tender = [...byCrop(a.plan.filter(({ s }) => s.crop.frost === 'tender' && ['open', 'raised'].includes(s.env) && s.from <= today() + 7 && s.to >= today()))].map(([c, xs]) => `${L(c.name)} (${bedCodes(p, xs.map((x) => x.p), 9)})`);
  return `<div class="card weather">${cold.length && tender.length ? `<p class="msg error"><b aria-hidden="true">!</b> ${esc(t('Frost risk on {day} ({min} °C). Cover: {crops}.', { day: weekday(cold[0].day), min: num(cold[0].min), crops: tender.join(', ') }))}</p>` : ''}
    <div class="days">${w.days.map((d) => `<div class="${d.min <= 0 ? 'frost' : ''}"><small>${esc(weekday(d.day))}</small><b>${num(d.max, 0)}°</b> <span>${num(d.min, 0)}°</span><small>${num(d.rain, 0)} mm</small></div>`).join('')}</div>
    <p class="hint">${esc(t('Forecast for {place}', { place: a.climate.station.name }))} · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0) <button type="button" class="link" data-act="settings">${esc(t('Turn off'))}</button></p></div>`;
}
