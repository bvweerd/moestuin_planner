// UI language: t() and the rest of common/i18n.js, and what only this app needs: numbers, money and dates.
// The catalogue holds its own three languages: L(crop.name) picks the right one.
import { language } from './common/i18n.js';
export * from './common/i18n.js';

const INDEX = { en: 0, nl: 1, sv: 2 };
const LOCALE = { en: 'en-GB', nl: 'nl-NL', sv: 'sv-SE' };
const formats = new Map();
export const L = (texts) => texts?.[INDEX[language()]] ?? texts?.[0] ?? '';

const fmt = (key, make) => { const k = `${language()} ${key}`; if (!formats.has(k)) formats.set(k, make(LOCALE[language()])); return formats.get(k); };
export function num(v, digits = 1) { return fmt(`n${digits}`, (l) => new Intl.NumberFormat(l, { maximumFractionDigits: digits })).format(v); }
/** An amount of money; currency: 'EUR' or 'SEK'. */
export const money = (v, currency) => fmt(`c${currency}`, (l) => new Intl.NumberFormat(l, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })).format(v);
/** Its sign: € or kr. */
export const moneySign = (currency) => fmt(`s${currency}`, (l) => new Intl.NumberFormat(l, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((x) => x.type === 'currency').value);
const dateFmt = (o) => (day) => fmt(JSON.stringify(o), (l) => new Intl.DateTimeFormat(l, { timeZone: 'UTC', ...o })).format(new Date(day * 864e5));
export const dayText = dateFmt({ day: 'numeric', month: 'short' });
export const dayLong = dateFmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const weekday = dateFmt({ weekday: 'short', day: 'numeric', month: 'short' });
export const weekdayName = dateFmt({ weekday: 'long' });
export const monthName = (m, style = 'short') => dateFmt({ month: style })(m * 30.5 + 14);
export function areaText(m2) { return m2 >= 5000 ? `${num(m2 / 10000, 2)} ha` : `${num(m2, m2 < 10 ? 1 : 0)} m²`; }
export const kgText = (kg) => (kg >= 10 ? `${num(kg, 0)} kg` : `${num(kg, 1)} kg`);
