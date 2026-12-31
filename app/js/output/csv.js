// Tables as CSV, so that a spreadsheet opens them with a double click: a BOM for the accents, and the separator and decimal sign
// that it expects in the language. A number stays a number, a date is text like 2027-05-12, null is an empty cell.
const STYLE = { nl: [';', ','], sv: [';', ','], en: [',', '.'] };

/** A text that a spreadsheet would take for a formula gets an apostrophe in front: texts may come from somebody else's file. */
const safe = (s) => (/^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s);
function cell(v, decimal) {
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '';
  if (typeof v === 'number') return String(+v.toFixed(3) || 0).replace('.', decimal);
  const s = safe(String(v)).replace(/\r\n?/g, '\n');
  return /[",;\n\t]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** rows: [[text, number or null]], the first one the heads. */
export function csv(rows, language = 'en') {
  const [separator, decimal] = STYLE[language] ?? STYLE.en;
  return `\uFEFF${rows.map((r) => `${r.map((v) => cell(v, decimal)).join(separator)}\r\n`).join('')}`;
}
