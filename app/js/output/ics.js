// Tasks as an iCalendar file (RFC 5545) for the calendar on a phone.
export const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/([,;])/g, '\\$1');
export const fold = (line) => { // lines of at most 75 bytes, never cut inside a character
  const out = []; let cur = '', size = 0;
  for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (size + b > 73) { out.push(cur); cur = ''; size = 0; } cur += ch; size += b; }
  return [...out, cur].join('\r\n ');
};
export const compact = (day) => new Date(day * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
/** items: [{ key, day, title, text }] */
export function calendar(items, name, stamp = new Date()) {
  const now = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bvweerd//moestuin planner//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`,
    ...items.flatMap((i) => ['BEGIN:VEVENT', `UID:${i.key}@moestuin-planner`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${compact(i.day)}`, `DTEND;VALUE=DATE:${compact(i.day + 1)}`, `SUMMARY:${esc(i.title)}`, ...(i.text ? [`DESCRIPTION:${esc(i.text)}`] : []), 'TRANSP:TRANSPARENT', 'END:VEVENT']),
    'END:VCALENDAR', ''].map(fold).join('\r\n');
}
