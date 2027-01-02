// The jobs in a calendar of Nextcloud: one iCalendar object per job, as a task (with a tick) or as an all-day appointment.
//
// Each object remembers what this app wrote last, in X-MOESTUIN: “<done|open> <fingerprint>”. So it is clear, on every
// device and without a list of its own, who changed something: a tick that differs from it was set in the calendar and
// goes to the garden; a fingerprint that differs means that the plan has changed, and the job is written again.
import { esc, fold, compact, alarm } from './ics.js';
import { today, toIso } from '../core/dates.js';

const OURS = ['SUMMARY', 'DESCRIPTION', 'DTSTAMP', 'LAST-MODIFIED', 'DTSTART', 'DTEND', 'DUE', 'STATUS', 'PERCENT-COMPLETE', 'COMPLETED', 'TRANSP', 'X-MOESTUIN'];
export const KINDS = { task: 'VTODO', event: 'VEVENT' };
export const prefix = (file) => `moestuin-${file}-`;
export const nameOf = (file, key, kind) => `${prefix(file)}${key}-${kind}.ics`;
const parse = (file, name) => { const m = name.startsWith(prefix(file)) && name.slice(prefix(file).length).match(/^(.+)-(task|event)\.ics$/); return m ? { key: m[1], kind: m[2] } : null; };
const field = (line) => line.split(/[;:]/, 1)[0].toUpperCase();
const print = (s) => { let a = 5381; for (let i = 0; i < s.length; i++) a = ((a * 33) ^ s.charCodeAt(i)) | 0; return (a >>> 0).toString(36); };

/** The lines of the component itself: { before, own, after } without what is nested in it (an alarm goes to `after`). */
function open(text, kind) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).filter(Boolean), a = lines.findIndex((l) => l.toUpperCase() === `BEGIN:${KINDS[kind]}`), b = lines.findIndex((l) => l.toUpperCase() === `END:${KINDS[kind]}`);
  if (a < 0 || b < a) return null;
  const nested = lines.findIndex((l, i) => i > a && i < b && /^BEGIN:/i.test(l)), end = nested < 0 ? b : nested;
  return { before: lines.slice(0, a + 1), own: lines.slice(a + 1, end), after: lines.slice(end) };
}
/** The nested parts without the reminder that this app put there; reminders of the user stay. */
function noAlarm(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const end = /^BEGIN:VALARM$/i.test(lines[i]) ? lines.findIndex((l, j) => j > i && /^END:VALARM$/i.test(l)) : -1;
    if (end > 0 && lines.slice(i, end).some((l) => field(l) === 'X-MOESTUIN-ALARM')) i = end; else out.push(lines[i]);
  }
  return out;
}
/** What an object says: { done: day or null, base: was it done when we wrote it, sum } */
export function readJob(text, kind) {
  const x = open(text, kind);
  if (!x) return null;
  const get = (n) => { const l = x.own.find((y) => field(y) === n); return l?.slice(l.indexOf(':') + 1).trim(); };
  const [base, sum] = (get('X-MOESTUIN') ?? '').split(' '), at = get('COMPLETED')?.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d))?/);
  const done = kind === 'event' ? base === 'done' : get('STATUS') === 'COMPLETED' || Boolean(at);
  return { done: done ? (at ? today(new Date(Date.UTC(at[1], at[2] - 1, at[3], at[4] ?? 12, at[5] ?? 0))) : today()) : null, base: base === 'done', sum };
}
/** The object of a job; what somebody added to `old` (a reminder, a category) stays. job: { key, day, title, text, done, alarm } */
export function writeJob(job, kind, uid, old = null, stamp = new Date()) {
  const now = `${stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, day = compact(job.day), ready = job.done != null;
  const lines = [`DTSTAMP:${now}`, `LAST-MODIFIED:${now}`, `SUMMARY:${esc(`${ready && kind === 'event' ? '✓ ' : ''}${job.title}`)}`, ...(job.text ? [`DESCRIPTION:${esc(job.text)}`] : []),
    ...(kind === 'event' ? [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${compact(job.day + 1)}`, 'TRANSP:TRANSPARENT']
      : [`DUE;VALUE=DATE:${day}`, ...(ready ? ['STATUS:COMPLETED', 'PERCENT-COMPLETE:100', `COMPLETED:${compact(job.done)}T120000Z`] : ['STATUS:NEEDS-ACTION', 'PERCENT-COMPLETE:0'])]),
    `X-MOESTUIN:${ready ? 'done' : 'open'} ${sumOf(job)}`, ...(job.alarm ? alarm(job.alarm, job.title, kind === 'task') : [])];
  const x = old && open(old, kind);
  const out = x ? [...x.before, ...x.own.filter((l) => !OURS.includes(field(l))), ...lines, ...noAlarm(x.after)]
    : ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bvweerd//moestuin planner//EN', 'CALSCALE:GREGORIAN', `BEGIN:${KINDS[kind]}`, `UID:${uid}`, ...lines, `END:${KINDS[kind]}`, 'END:VCALENDAR'];
  return [...out, ''].map(fold).join('\r\n');
}
const sumOf = (job) => print([job.day, job.title, job.text, job.done ?? '', ...(job.alarm ? [job.alarm] : [])].join('\n'));

const BACK = 14; // days: older jobs that were not done are not put in any more
/**
 * What has to be done to bring calendar and garden together.
 * @param there Map of file name → { text, etag }: our objects in the calendar
 * @param jobs all jobs of the garden: [{ key, day, title, text, done: day or null }]
 * @param kinds ['task', 'event'] what the user wants to have
 * @param fixed the garden may not be changed: ticks from the calendar stay there
 * @returns ticks for the garden { key: date or null }, objects to write [{ name, text, etag }] and to remove [{ name, etag }]
 */
export function compare(file, there, jobs, kinds, { fixed = false, now = today() } = {}) {
  const ticks = {}, put = [], remove = [], list = new Map(jobs.map((j) => [j.key, { ...j }])), have = new Map();
  for (const [name, { text }] of there) {
    const id = parse(file, name), is = id && readJob(text, id.kind), job = id && list.get(id.key);
    if (!is) continue;
    have.set(name, is);
    if (!job || id.kind !== 'task') continue;
    if (fixed) job.done = is.done;
    else if ((is.done != null) !== is.base && (is.done != null) !== (job.done != null)) { job.done = is.done; ticks[job.key] = is.done == null ? null : toIso(is.done); }
  }
  for (const [name, { etag }] of there) {
    const id = parse(file, name), is = have.get(name);
    if (id && (!is || !kinds.includes(id.kind) || (!list.has(id.key) && is.done == null))) remove.push({ name, etag });
  }
  for (const one of list.values()) for (const kind of kinds) {
    const job = kind === 'task' && kinds.includes('event') ? { ...one, alarm: 0 } : one; // both: only the appointment rings
    const name = nameOf(file, job.key, kind), old = there.get(name), is = have.get(name);
    if (is ? is.sum === sumOf(job) && is.base === (job.done != null) : old || job.done != null || job.day < now - BACK) continue;
    put.push({ name, text: writeJob(job, kind, name.slice(0, -4), old?.text), etag: old?.etag ?? null });
  }
  return { ticks, put, remove };
}
