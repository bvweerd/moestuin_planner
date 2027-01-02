// In Nextcloud: the jobs of a garden in a calendar of the user (through CalDAV) and once a week by mail. Both are off
// until the user chooses them, per garden. The choice, and for the mail the list of jobs, is kept on the server
// (nextcloud/lib/Controller/JobsController.php); the calendar itself is read and written straight from the browser.
import { Cloud } from './common/cloud.js';
import { FILES } from './cloudgardens.js';
import { Store } from './store.js';
import { host } from './common/host.js';
import { t, language, weekdayName } from './i18n.js';
import { esc, options, dialog, toast } from './dom.js';
import { jobItems, REMINDERS } from './tasks.js';
import { reminded } from '../output/ics.js';
import { compare, prefix } from '../output/agenda.js';
import { tasksAhead, LATE } from '../analysis/tasks.js';
import { today } from '../core/dates.js';

const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/"', SOON = 4000, LOOK = 60000, OWN = 'moestuin';
const xml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const last = (href) => decodeURIComponent(href.replace(/\/$/, '').split('/').pop());

/** A server that is busy for a moment (“database is locked”) is asked again; only for what may safely be asked twice. */
async function patient(fn) {
  for (const wait of [500, 1500, 4000]) {
    try { return await fn(); } catch (e) { if (!(e.status >= 500 || e.status === 423)) throw e; }
    await new Promise((ok) => setTimeout(ok, wait));
  }
  return fn();
}

/** The calendars of this user, and the objects of one garden in them. */
class Calendars {
  constructor(cloud) { this.cloud = cloud; this.home = `${cloud.host.dav}/calendars/${encodeURIComponent(cloud.host.uid)}/`; }
  async ask(method, path, body, depth) {
    const r = await patient(() => this.cloud.call(method, path, { body: `<?xml version="1.0"?>${body}`, headers: { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' } }));
    return [...new DOMParser().parseFromString(await r.text(), 'text/xml').getElementsByTagNameNS('DAV:', 'response')].map((el) => ({ el, href: el.getElementsByTagNameNS('DAV:', 'href')[0].textContent, get: (n) => el.getElementsByTagNameNS('*', n)[0]?.textContent ?? '', has: (n) => el.getElementsByTagNameNS('*', n).length > 0 }));
  }
  /** Those in which this user may write: [{ id, name, tasks, events }] */
  async list() {
    const all = await this.ask('PROPFIND', this.home, `<d:propfind ${NS}><d:prop><d:resourcetype/><d:displayname/><c:supported-calendar-component-set/><d:current-user-privilege-set/></d:prop></d:propfind>`, '1');
    return all.filter((r) => r.has('calendar') && (r.has('write') || r.has('bind'))).map((r) => {
      const can = [...r.el.getElementsByTagNameNS('*', 'comp')].map((c) => c.getAttribute('name'));
      return { id: last(r.href), name: r.get('displayname') || last(r.href), tasks: can.includes('VTODO'), events: can.includes('VEVENT') };
    }).filter((c) => c.tasks || c.events);
  }
  async create(name) {
    const body = `<?xml version="1.0"?><c:mkcalendar ${NS}><d:set><d:prop><d:displayname>${xml(name)}</d:displayname><x:calendar-color xmlns:x="http://apple.com/ns/ical/">#3e7d3a</x:calendar-color><c:supported-calendar-component-set><c:comp name="VEVENT"/><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`;
    for (let n = 1; n < 100; n++) {
      const id = n === 1 ? OWN : `${OWN}-${n}`, r = await this.cloud.call('MKCALENDAR', this.home + id, { body, headers: { 'Content-Type': 'application/xml; charset=utf-8' }, fine: [405] });
      if (r.ok) return id;
    }
    throw new Error('name');
  }
  path(id, name = '') { return `${this.home + encodeURIComponent(id)}/${encodeURIComponent(name)}`; }
  /** Changes with every change in the calendar. */
  async version(id) { return (await this.ask('PROPFIND', this.path(id), `<d:propfind ${NS}><d:prop><cs:getctag/></d:prop></d:propfind>`, '0'))[0].get('getctag'); }
  async names(id, file) { return (await this.ask('PROPFIND', this.path(id), `<d:propfind ${NS}><d:prop><d:getetag/></d:prop></d:propfind>`, '1')).filter((r) => last(r.href).startsWith(prefix(file))); }
  async objects(id, file) {
    const names = await this.names(id, file), out = new Map();
    for (let i = 0; i < names.length; i += 100) {
      const body = `<c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${names.slice(i, i + 100).map((r) => `<d:href>${xml(r.href)}</d:href>`).join('')}</c:calendar-multiget>`;
      for (const r of await this.ask('REPORT', this.path(id), body, '1')) if (r.has('calendar-data')) out.set(last(r.href), { text: r.get('calendar-data'), etag: r.get('getetag') });
    }
    return out;
  }
  // 412: somebody was there in the meantime; the next look sees it
  put(id, { name, text, etag }) { return patient(() => this.cloud.call('PUT', this.path(id, name), { body: text, headers: { 'Content-Type': 'text/calendar; charset=utf-8', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) }, fine: [412] })); }
  remove(id, { name, etag }) { return patient(() => this.cloud.call('DELETE', this.path(id, name), { headers: etag ? { 'If-Match': etag } : {}, fine: [404, 412] })); }
}
/** One at a time: a Nextcloud with SQLite refuses (“database is locked”) what is written side by side. */
async function each(list, fn) { for (const x of list) await fn(x); }

export function cloudJobs({ store }) {
  const cloud = new Cloud(host, FILES), calendars = new Calendars(cloud), known = new Map(), seen = new Map();
  let chain = Promise.resolve(), timer = null, told = null;
  const link = () => store.project && Store.link(store.project.id), url = (file) => host.jobs.replace(/0$/, file);
  const send = async (method, path, data) => (await cloud.call(method, path, { body: data && JSON.stringify(data), headers: { 'Content-Type': 'application/json' } })).json();
  const queue = (fn) => { const r = chain.then(fn); chain = r.catch(() => {}); return r; };
  async function choice(file) { if (!known.has(file)) known.set(file, await patient(() => send('GET', url(file)))); return known.get(file); }
  const save = async (file, set) => known.set(file, { ...known.get(file), ...await patient(() => send('PUT', url(file), set)) }).get(file);

  const jobs = () => jobItems(store.project, tasksAhead(store.project, store.a.climate, today()));
  /** Calendar and garden together: ticks come in, new and changed jobs go out. */
  async function agenda(file, set, l) {
    if (!set.calendar) return;
    const id = set.calendar, kinds = [set.task && 'task', set.event && 'event'].filter(Boolean), old = seen.get(file);
    let version;
    try { version = await calendars.version(id); } catch (e) {
      if (e.status !== 404) throw e;
      await save(file, { calendar: '' }); toast(t('The calendar of this garden is gone, so its jobs are no longer kept there.')); return;
    }
    const there = old?.version === version && old.id === id ? old.there : await calendars.objects(id, file);
    if (link()?.id !== file || store.gesture != null || document.querySelector('#dlg').open) return; // another garden, or busy: next time
    const c = compare(file, there, reminded(jobs(), set.remind ?? 0), kinds, { fixed: Boolean(l.readonly) }), n = Object.keys(c.ticks).length;
    if (n) {
      store.commit((p) => { for (const [k, date] of Object.entries(c.ticks)) if (date) p.done[k] = date; else delete p.done[k]; });
      toast(t('{n} jobs changed in the calendar, taken over here.', { n }));
    }
    seen.set(file, { id, version, there });
    if (!c.put.length && !c.remove.length) return;
    seen.delete(file); // what is written now is read again the next time
    await each(c.put, (x) => calendars.put(id, x)); await each(c.remove, (x) => calendars.remove(id, x));
  }
  const mailList = () => ({ items: jobs().filter((x) => x.done == null && x.day >= today() - LATE).slice(0, 500).map((x) => [x.day, x.title]), name: store.project.name, lang: language() });
  /** The list for the weekly mail: the server cannot work out a garden, so it gets what still has to be done. */
  async function mail(file, set) {
    if (set.mail < 0) return;
    const list = mailList(), text = JSON.stringify(list);
    if (set.sent === text) return;
    await save(file, list); known.get(file).sent = text;
  }
  const sync = () => queue(async () => {
    clearTimeout(timer); timer = null;
    const l = link(), file = l?.id;
    if (!file || l.gone) return;
    try { const set = await choice(file); if (link()?.id !== file) return; await agenda(file, set, l); if (link()?.id === file) await mail(file, set); told = null; } catch (e) {
      if (e.status && told !== e.status) { told = e.status; toast(t('The calendar or the mail list could not be brought up to date ({code}). It is tried again by itself.', { code: e.status })); }
    }
  });
  const soon = () => { clearTimeout(timer); timer = setTimeout(sync, SOON); };

  async function menu() {
    const l = link(), file = l?.id;
    if (!file) { toast(t('First the garden must be saved in Nextcloud.')); return; }
    let set, list;
    try { [set, list] = await Promise.all([choice(file), calendars.list()]); } catch { toast(t('Nextcloud cannot be reached now.')); return; }
    const own = list.some((c) => c.id === OWN), day = today() - ((today() + 3) % 7); // a Monday
    const r = await dialog(`<h2>${esc(t('Calendar and mail'))}</h2>
      <h3>${esc(t('Jobs in my calendar'))}</h3>
      <div class="field"><label for="jc">${esc(t('Calendar'))}</label><select id="jc" name="calendar">${options([['', t('Not in a calendar')], ...(own ? [] : [['+', t('A new calendar for the garden')]]), ...list.map((c) => [c.id, c.name])], set.calendar)}</select></div>
      <label class="inline full"><input type="checkbox" name="task"${set.task ? ' checked' : ''}> ${esc(t('As tasks to tick off'))}</label>
      <label class="inline full"><input type="checkbox" name="event"${set.event ? ' checked' : ''}> ${esc(t('As all-day appointments'))}</label>
      <div class="field"><label for="jr">${esc(t('Remind me'))}</label><select id="jr" name="remind">${options(Object.entries(REMINDERS).map(([k, x]) => [k, t(x)]), set.remind ?? 0)}</select></div>
      <p class="hint">${esc(t('At most one reminder a day, at the first job of that day. Nextcloud itself rings only for appointments; for tasks the app on your phone does.'))}</p>
      <p class="hint">${esc(t('A task that you tick off in Tasks or on your phone is ticked off here too, the next time the planner is open. When the plan changes, the dates in the calendar follow.'))}</p>
      <h3>${esc(t('Week list by mail'))}</h3>
      <div class="field"><label for="jm">${esc(t('Send it on'))}</label><select id="jm" name="mail"${set.email ? '' : ' disabled'}>${options([[-1, t('No mail')], ...Array.from({ length: 7 }, (_, i) => [(i + 1) % 7, weekdayName(day + i)])], set.mail)}</select></div>
      <p class="hint">${esc(set.email ? t('To {address}: the jobs of the coming week and what is late. After a change in the plan, open the planner once, so that the list is right.', { address: set.email }) : t('Your Nextcloud account has no e-mail address yet. Fill it in under your personal settings.'))}</p>
      <div class="buttons"><button class="btn" value="">${esc(t('Cancel'))}</button>${set.email ? `<button class="btn" value="now">${esc(t('Mail it now'))}</button>` : ''}<button class="btn primary" value="ok">${esc(t('OK'))}</button></div>`);
    if (!r?.action || link()?.id !== file) return;
    const d = r.data, want = { calendar: d.calendar, task: d.task != null, event: d.event != null, remind: Number(d.remind ?? 0), mail: Number(d.mail ?? -1) };
    if (!want.task && !want.event) want.calendar = '';
    try {
      if (r.action === 'now') {
        const a = await send('POST', `${url(file)}/mail`, mailList());
        toast(a.sent ? t('Mailed to {address}.', { address: set.email }) : t('The mail could not be sent. Can your Nextcloud send mail?')); return;
      }
      const chosen = list.find((c) => c.id === want.calendar);
      if (chosen && (want.task && !chosen.tasks || want.event && !chosen.events)) { toast(t('“{name}” takes no {what}. Choose another calendar.', { name: chosen.name, what: chosen.tasks ? t('appointments') : t('tasks') })); return; }
      await queue(async () => {
        if (want.calendar === '+') { want.calendar = await calendars.create(t('Kitchen garden')); want.task ||= !want.event; }
        if (set.calendar && set.calendar !== want.calendar) { // what this app put there goes away again, and nothing else
          const names = await calendars.names(set.calendar, file).catch((e) => { if (e.status === 404) return []; throw e; });
          await each(names, (x) => calendars.remove(set.calendar, { name: last(x.href) }));
        }
        delete (await save(file, want)).sent; seen.delete(file);
      });
      await sync();
      toast(want.calendar ? t('Done. The jobs are in your calendar and follow the plan.') : t('Saved'));
    } catch (e) { toast(e.status === 403 ? t('You may not write in this calendar.') : t('Nextcloud cannot be reached now.')); }
  }
  function begin() {
    store.on((what) => { if (what === 'change' || what === 'load') soon(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    setInterval(() => { if (!document.hidden) sync(); }, LOOK);
    soon();
  }
  return { begin, menu, sync };
}
