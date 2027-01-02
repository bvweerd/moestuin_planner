// Tasks as an iCalendar file (RFC 5545) for the calendar on a phone.
export const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/([,;])/g, '\\$1');
export const fold = (line) => { // lines of at most 75 bytes, never cut inside a character
  const out = []; let cur = '', size = 0;
  for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (size + b > 73) { out.push(cur); cur = ''; size = 0; } cur += ch; size += b; }
  return [...out, cur].join('\r\n ');
};
export const compact = (day) => new Date(day * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
/** When a reminder rings, in hours from the start of the day of the job. 0: never. */
export const REMIND = [0, 8, -5];
/** One reminder a day, at the first job that is still open; not one for every job. Pests only ring when there is nothing else. */
export function reminded(items, hours, from = -Infinity) {
  if (!hours) return items;
  const first = new Map();
  for (const x of items) if (x.done == null && x.day >= from && (!first.has(x.day) || (first.get(x.day).watch && !x.watch))) first.set(x.day, x);
  return items.map((x) => (first.get(x.day) === x ? { ...x, alarm: hours } : x));
}
/** The lines of a reminder. A task without a start counts from the day it is due. */
export const alarm = (hours, title, task = false) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER${task ? ';RELATED=END' : ''}:${hours < 0 ? '-' : ''}PT${Math.abs(hours)}H`, 'X-MOESTUIN-ALARM:1', 'END:VALARM'];
/** items: [{ key, day, title, text, alarm }] */
export function calendar(items, name, stamp = new Date()) {
  const now = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bvweerd//moestuin planner//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`,
    ...items.flatMap((i) => ['BEGIN:VEVENT', `UID:${i.key}@moestuin-planner`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${compact(i.day)}`, `DTEND;VALUE=DATE:${compact(i.day + 1)}`, `SUMMARY:${esc(i.title)}`, ...(i.text ? [`DESCRIPTION:${esc(i.text)}`] : []), 'TRANSP:TRANSPARENT', ...(i.alarm ? alarm(i.alarm, i.title) : []), 'END:VEVENT']),
    'END:VCALENDAR', ''].map(fold).join('\r\n');
}
