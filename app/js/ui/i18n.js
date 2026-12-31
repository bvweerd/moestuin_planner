// UI language: English is the key; Dutch and Swedish are translations in app/i18n/<lang>.json.
//   t('{n} plants', { n: 12 })  → '12 planten'
// The catalogue holds its own three languages: L(crop.name) picks the right one.
// Swedish has the language code sv; the button and ?lang= also know it as SE.
export const LANGUAGES = { nl: ['NL', 'Nederlands'], en: ['EN', 'English'], sv: ['SE', 'Svenska'] };
const INDEX = { en: 0, nl: 1, sv: 2 };
const LOCALE = { en: 'en-GB', nl: 'nl-NL', sv: 'sv-SE' };
let lang = 'en', book = {};
const absent = new Set();
const formats = new Map();

export function chooseLanguage(asked, saved, browser = []) {
  for (const c of [asked, saved, ...browser]) {
    const k = String(c ?? '').toLowerCase().slice(0, 2).replace('se', 'sv');
    if (k in LANGUAGES) return k;
  }
  return 'en';
}
export function setLanguage(code, dict = {}) { lang = code; book = dict; absent.clear(); formats.clear(); }
export const language = () => lang;
export const missing = () => [...absent];
export const L = (texts) => texts?.[INDEX[lang]] ?? texts?.[0] ?? '';

export function t(text, vars) {
  let s = String(text ?? '');
  if (lang !== 'en' && /\p{L}{2}/u.test(s)) { if (book[s]) s = book[s]; else absent.add(s); }
  // “okt.” at the end of a sentence: one full stop is enough
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)).replace(/([^.])\.\.(?!\.)/g, '$1.') : s;
}
const fmt = (key, make) => { if (!formats.has(key)) formats.set(key, make()); return formats.get(key); };
export function num(v, digits = 1) { return fmt(`n${digits}`, () => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: digits })).format(v); }
/** An amount of money; currency: 'EUR' or 'SEK'. */
export const money = (v, currency) => fmt(`c${currency}`, () => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })).format(v);
/** Its sign: € or kr. */
export const moneySign = (currency) => fmt(`s${currency}`, () => new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((x) => x.type === 'currency').value);
const dateFmt = (o) => (day) => fmt(JSON.stringify(o), () => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...o })).format(new Date(day * 864e5));
export const dayText = dateFmt({ day: 'numeric', month: 'short' });
export const dayLong = dateFmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const weekday = dateFmt({ weekday: 'short', day: 'numeric', month: 'short' });
export const weekdayName = dateFmt({ weekday: 'long' });
export const monthName = (m, style = 'short') => dateFmt({ month: style })(m * 30.5 + 14);
export function areaText(m2) { return m2 >= 5000 ? `${num(m2 / 10000, 2)} ha` : `${num(m2, m2 < 10 ? 1 : 0)} m²`; }
export const kgText = (kg) => (kg >= 10 ? `${num(kg, 0)} kg` : `${num(kg, 1)} kg`);

export function translateDom(root = document) {
  for (const el of root.querySelectorAll('[data-t]')) { el.dataset.key ??= el.textContent.trim(); el.textContent = t(el.dataset.key); }
  for (const el of root.querySelectorAll('[data-t-title]')) { el.dataset.keyTitle ??= el.title || el.getAttribute('aria-label'); el.title = t(el.dataset.keyTitle); el.setAttribute('aria-label', t(el.dataset.keyTitle)); }
}
