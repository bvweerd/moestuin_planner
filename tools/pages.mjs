// npm run pages: the pages for search engines, as plain HTML. The app itself is one page behind a #, which they do not read.
//   index.html (English), nl/index.html, sv/index.html   home
//   <language>/<crop>/index.html                          a crop of pages-crops.mjs: when, how, neighbours, pests, keeping
//   <language>/<sow in month>/index.html                  what to sow, plant and harvest in a month
//   sitemap.xml
// --check only compares (npm test). Everything on them comes from the crop data and the timing model of the app; the texts of
// the app are in app/i18n/, those that are only here are written in the three languages: [English, Dutch, Swedish].
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, walk } from './lib.mjs';
import { PAGE_CROPS } from './pages-crops.mjs';
import { CROPS, CROP, KINDS, modelOf } from '../app/js/data/crops.js';
import { FAMILIES, PESTS } from '../app/js/data/families.js';
import { METHODS } from '../app/js/data/preserve.js';
import { climateOf } from '../app/js/plan/climate.js';
import { suitability, windowOf, defaultMethod } from '../app/js/plan/timing.js';
import { MONTH_START } from '../app/js/core/dates.js';
import { t, L, num, monthName, setLanguage, language, missing, LANGUAGES } from '../app/js/ui/i18n.js';
import { yearBar, monthsHead, barLegend, levelPill, methodText } from '../app/js/ui/crops.js';
import { esc, KIND_NAMES } from '../app/js/ui/dom.js';

export const SITE = 'https://bvweerd.github.io/moestuin_planner/';
const KOFI = 'https://ko-fi.com/bvweerd', PLANS = 'https://bvweerd.github.io/Buildplans/';
const CODES = ['en', 'nl', 'sv'];
/** Places in the tables of a language: its own country first. The first is the one in the running text. */
const PLACES = {
  en: ['nl-de-bilt', 'nl-eelde', 'se-malmo', 'se-goteborg', 'se-stockholm', 'se-ostersund', 'se-umea', 'se-kiruna'],
  nl: ['nl-de-bilt', 'nl-vlissingen', 'nl-schiphol', 'nl-maastricht', 'nl-eelde', 'se-goteborg', 'se-stockholm', 'se-umea'],
  sv: ['se-stockholm', 'se-malmo', 'se-goteborg', 'se-karlstad', 'se-sundsvall', 'se-ostersund', 'se-umea', 'se-kiruna'],
};
/** Places of the month pages: one per kind of climate, so that the lists stay short enough to read. */
const MONTH_PLACES = { en: ['nl-de-bilt', 'se-stockholm'], nl: ['nl-de-bilt'], sv: ['se-malmo', 'se-stockholm', 'se-umea'] };
const climates = new Map();
const climateAt = (id) => { if (!climates.has(id)) climates.set(id, climateOf({ station: id })); return climates.get(id); };

const fill = (texts, vars = {}) => L(texts).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replaceAll(' ', '-');
/** The name of the catalogue as it stands in a sentence. */
const inSentence = (s) => (/^(Chinese|Oost-|French|Brussels|Swiss|Jerusalem|Florence)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const inLanguage = (l, texts) => texts[CODES.indexOf(l)];

// ---------- dates in words: the model is right to about two weeks, so no day of the month ----------
const PART = [['early {m}', 'begin {m}', 'början av {m}'], ['mid-{m}', 'half {m}', 'mitten av {m}'], ['late {m}', 'eind {m}', 'slutet av {m}']];
const monthOfDay = (doy) => { const d = ((Math.round(doy) - 1) % 365 + 365) % 365 + 1; let m = 11; while (MONTH_START[m] > d) m--; return [m, d - MONTH_START[m]]; };
export function about(doy) { const [m, day] = monthOfDay(doy); return fill(PART[Math.min(2, Math.floor(day / 10))], { m: monthName(m, 'long') }); }
const span = (a, b) => (about(a) === about(b) ? about(a) : `${about(a)} – ${about(b)}`);
const harvestText = (h) => (h == null ? '–' : h > 365 ? fill(['{d} next year', '{d} het jaar erna', '{d} året efter'], { d: about(h) }) : about(h));

// ---------- what the model says about a crop at a place ----------
/** The method of the page: sowing in its place, raising indoors, or both; null when the crop does not suit the place. */
function timesOf(crop, station) {
  const climate = climateAt(station), fit = suitability(crop, climate);
  if (fit.level === 'no') return { climate, fit };
  const main = fit.method ?? defaultMethod(crop), w = windowOf(crop, climate, fit.env, main), weeks = main === 'indoor' ? crop.indoor * 7 : 0;
  const last = w.last ?? w.start, direct = main === 'indoor' && crop.direct ? windowOf(crop, climate, fit.env, 'direct') : null;
  return { climate, fit, w, last, main, indoors: weeks ? [Math.max(1, w.start - weeks), Math.max(1, last - weeks)] : null, bestIndoors: weeks ? Math.max(1, w.best - weeks) : null, direct: direct?.last != null ? direct : null };
}
const placeName = (id) => climateAt(id).station.name;
const COVER = { fleece: ['under fleece', 'onder vliesdoek', 'under fiberduk'], greenhouse: ['in a greenhouse', 'in de kas', 'i växthus'], heated: ['in a heated greenhouse', 'in een verwarmde kas', 'i uppvärmt växthus'] };
const where = (fit) => (COVER[fit.env] ? L(COVER[fit.env]) : '');

// ---------- addresses ----------
const homeOf = (l) => (l === 'en' ? '' : `${l}/`);
const cropFolder = (l, id) => `${l}/${slug(inLanguage(l, PAGE_CROPS[id]))}/`;
const MONTH_WORDS = ['sow in {m}', 'zaaien in {m}', 'så i {m}'];
const monthFolders = {};
const appUrl = (up, hash = '') => `${up}app/?lang=${language() === 'sv' ? 'se' : language()}${hash}`;

function layout({ folders, title, description, crumbs = [], body }) {
  const l = language(), here = folders[l], up = '../'.repeat(here.split('/').length - 1);
  const trail = crumbs.map(([name, folder], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + folder }));
  return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${here}">
${CODES.map((c) => `<link rel="alternate" hreflang="${c}" href="${SITE}${folders[c]}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}${folders.en}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Moestuin planner"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${SITE}${here}"><meta property="og:image" content="${SITE}docs/img/garden.png">
<meta name="twitter:card" content="summary_large_image">
${trail.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail }).replace(/</g, '\\u003c')}</script>\n` : ''}<link rel="icon" href="${up}app/icons/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="${up}site/pages.css">
</head><body>
<header><a class="mark" href="${up}${homeOf(l) || './'}"><img src="${up}app/icons/icon.svg" alt="" width="28" height="28">Moestuin planner</a>
<nav aria-label="${L(['Site', 'Site', 'Webbplats'])}"><a href="${appUrl(up)}">${L(['Open the planner', 'Open de planner', 'Öppna planeraren'])}</a><a href="${KOFI}" target="_blank" rel="noopener">${L(['Support on Ko-fi', 'Steun via Ko-fi', 'Stöd via Ko-fi'])}</a></nav>
<nav class="languages" aria-label="${L(['Language', 'Taal', 'Språk'])}">${CODES.map((c) => (c === l ? `<span aria-current="true">${LANGUAGES[c][1]}</span>` : `<a href="${up}${folders[c] || './'}" hreflang="${c}" lang="${c}">${LANGUAGES[c][1]}</a>`)).join('')}</nav></header>
<main>
${crumbs.length ? `<nav class="crumbs" aria-label="${L(['You are here', 'Je bent hier', 'Du är här'])}">${crumbs.map(([name, folder], i) => (i < crumbs.length - 1 ? `<a href="${up}${folder || './'}">${esc(name)}</a> › ` : `<span aria-current="page">${esc(name)}</span>`)).join('')}</nav>\n` : ''}${body(up)}
<aside class="support"><h2>${L(['Free, without ads', 'Gratis en zonder reclame', 'Gratis och utan reklam'])}</h2><p>${L(['The planner is free, without an account, and your garden stays in your browser. Is it useful to you? A coffee helps to keep it going.', 'De planner is gratis, zonder account, en je tuin blijft in je eigen browser. Heb je er iets aan? Met een kop koffie help je hem in de lucht te houden.', 'Planeraren är gratis, utan konto, och din trädgård stannar i din webbläsare. Har du nytta av den? En kopp kaffe hjälper den att leva vidare.'])}</p>
<p><a class="button" href="${KOFI}" target="_blank" rel="noopener">${L(['Buy me a coffee on Ko-fi', 'Trakteer me op een koffie via Ko-fi', 'Bjud mig på en kaffe via Ko-fi'])}</a></p></aside>
</main>
<footer><p>${L(['Dates are estimates from 30 years of measurements (KNMI and SMHI, CC BY 4.0): two weeks earlier or later is normal. The weather and the seed packet come first.', 'De datums zijn schattingen uit 30 jaar metingen (KNMI en SMHI, CC BY 4.0): twee weken eerder of later is normaal. Het weer en het zaadzakje gaan voor.', 'Datumen är uppskattningar från 30 års mätningar (KNMI och SMHI, CC BY 4.0): två veckor tidigare eller senare är normalt. Vädret och fröpåsen går före.'])}</p>
<p>${L(['Want to build a raised bed or a greenhouse?', 'Zelf een moestuinbak of kas bouwen?', 'Vill du bygga en odlingslåda eller ett växthus?'])} <a href="${PLANS}${l === 'en' ? '' : `${l}/`}">${L(['Free building plans', 'Gratis bouwtekeningen', 'Gratis ritningar'])}</a></p><p>© 2026 bvweerd · <a href="https://github.com/bvweerd/moestuin_planner">GitHub</a></p></footer>
</body></html>
`;
}

// ---------- a crop ----------
/** Planted as a set, tuber or clove, or sown? */
const isPlanted = (crop) => !!crop.sets;
const question = (crop, name) => fill(isPlanted(crop) ? ['When to plant {x}', 'Wanneer {x} planten?', 'När ska man plantera {x}?'] : ['When to sow {x}', 'Wanneer {x} zaaien?', 'När ska man så {x}?'], { x: name });

/** The answer in two sentences, for one place. */
function answer(crop, name, station) {
  const { fit, w, last, indoors, main } = timesOf(crop, station), place = placeName(station), under = where(fit) ? ` ${where(fit)}` : '';
  if (fit.level === 'no') return fill(['{x} do not suit the climate of {p}.', 'In {p} is het klimaat niet geschikt voor {x}.', 'Klimatet i {p} passar inte för {x}.'], { x: upper(name), p: place });
  const v = { x: name, p: place, u: under, i: indoors ? about(indoors[0]) : '', a: about(w.start), z: about(last), b: about(w.best), h: harvestText(w.harvest) };
  const first = indoors ? ['Near {p} you can sow {x} indoors from {i} and plant out{u} from {a}, until {z} at the latest.', 'Rond {p} kun je {x} vanaf {i} binnen voorzaaien en vanaf {a}{u} uitplanten, tot uiterlijk {z}.', 'I trakten av {p} kan du förså {x} inomhus från {i} och plantera ut{u} från {a}, senast {z}.']
    : main === 'direct' && !crop.sets ? ['Near {p} you can sow {x} outside{u} from {a}, until {z} at the latest.', 'Rond {p} kun je {x} vanaf {a}{u} buiten zaaien, tot uiterlijk {z}.', 'I trakten av {p} kan du så {x} ute{u} från {a}, senast {z}.']
      : ['Near {p} you can plant {x}{u} from {a}, until {z} at the latest.', 'Rond {p} kun je {x} vanaf {a}{u} planten, tot uiterlijk {z}.', 'I trakten av {p} kan du plantera {x}{u} från {a}, senast {z}.'];
  const then = about(w.best) === about(w.start) ? ['Start at the beginning of that period and the first harvest comes around {h}.', 'Begin je aan het begin van die periode, dan is de eerste oogst rond {h}.', 'Börjar du i början av perioden kommer första skörden omkring {h}.']
    : ['The planner suggests {b} for the bed; the first harvest then comes around {h}.', 'De planner raadt {b} aan voor in het bed; de eerste oogst is dan rond {h}.', 'Planeraren föreslår {b} för bädden; första skörden kommer då omkring {h}.'];
  return `${fill(first, v)} ${fill(then, v)}`;
}

function cropPage(id) {
  const l = language(), crop = CROP.get(id), name = L(PAGE_CROPS[id]), h1 = question(crop, name), stations = PLACES[l], here = cropFolder(l, id);
  const out = isPlanted(crop) ? t('Plant out') : crop.indoor ? t('Plant out') : t('Sow outside');
  const rows = stations.map((s) => {
    const { climate, fit, w, last, indoors, direct } = timesOf(crop, s), cells = 1 + (crop.indoor ? 1 : 0) + (crop.indoor && crop.direct ? 1 : 0);
    return `<tr><th scope="row">${esc(placeName(s))}${levelPill(fit.level)}</th>${fit.level === 'no' ? `<td colspan="${cells + 1}">${esc(t('does not ripen'))}</td>` : `${crop.indoor ? `<td>${indoors ? span(...indoors) : '–'}</td>` : ''}${crop.indoor && crop.direct ? `<td>${direct ? span(direct.start, direct.last) : '–'}</td>` : ''}<td>${span(w.start, last)}</td><td>${harvestText(w.harvest)}</td>`}</tr>
<tr class="bar"><td colspan="${cells + 2}">${yearBar(crop, climate, fit)}</td></tr>`;
  }).join('\n');
  const link = (x, up) => (PAGE_CROPS[x] ? `<a href="${up}${cropFolder(l, x)}">${esc(L(PAGE_CROPS[x]))}</a>` : esc(inSentence(L(CROP.get(x).name))));
  const pests = PESTS.filter((p) => p.fam.includes(crop.fam) && (!p.crops || p.crops.includes(modelOf(crop))) && !(p.greenhouse && crop.gh < 2));
  const fact = (k, v) => `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>`, rest = FAMILIES[crop.fam].rest;
  const related = Object.keys(PAGE_CROPS).filter((x) => x !== id && (CROP.get(x).fam === crop.fam || CROP.get(x).kind === crop.kind)).slice(0, 8);
  return layout({
    folders: Object.fromEntries(CODES.map((c) => [c, cropFolder(c, id)])),
    title: fill(['{q}: calendar, spacing and harvest', '{q} Kalender, afstand en oogst', '{q} Kalender, avstånd och skörd'], { q: h1 }),
    description: answer(crop, name, stations[0]),
    crumbs: [['Moestuin planner', homeOf(l)], [upper(name), here]],
    body: (up) => `<h1>${esc(h1)}</h1>
${(l === 'en' ? ['nl-de-bilt', 'se-stockholm'] : [stations[0]]).map((s) => `<p class="lead">${esc(answer(crop, name, s))}</p>`).join('\n')}
<p class="tip">${esc(L(crop.tip))}</p>
<h2>${esc(fill(['{x}: calendar per place', '{x}: kalender per plaats', '{x}: kalender per ort'], { x: upper(name) }))}</h2>
${barLegend()}
<div class="scroll" tabindex="0" role="region" aria-label="${L(['Calendar', 'Kalender', 'Kalender'])}"><table class="when"><thead><tr><th>${L(['Place', 'Plaats', 'Ort'])}</th>${crop.indoor ? `<th>${esc(t('Sow indoors'))}</th>` : ''}${crop.indoor && crop.direct ? `<th>${esc(t('Sow outside'))}</th>` : ''}<th>${esc(out)}</th><th>${esc(t('Harvest from'))}</th></tr></thead><tbody>
<tr class="bar"><td colspan="${3 + (crop.indoor ? 1 : 0) + (crop.indoor && crop.direct ? 1 : 0)}">${monthsHead()}</td></tr>
${rows}</tbody></table></div>
<p>${L(['From the first to the last possible moment in an average year, with room for a late frost. A label such as “Greenhouse” means that the dates hold there. For 43 places, your own frost dates and other covers:', 'Van het eerste tot het laatst mogelijke moment in een gemiddeld jaar, met marge voor late vorst. Staat er bijvoorbeeld “Kas”, dan gelden de datums daar. Voor 43 plaatsen, je eigen vorstdatums en andere afdekking:', 'Från första till sista möjliga tidpunkt ett vanligt år, med marginal för sen frost. En etikett som ”Växthus” betyder att datumen gäller där. För 43 orter, dina egna frostdatum och annan täckning:'])}</p>
<p><a class="button" href="${appUrl(up, '#crops')}">${L(['See the dates for your place', 'Bekijk de datums voor jouw plaats', 'Se datumen för din ort'])}</a></p>
<h2>${esc(fill(['Growing {x}: the facts', '{x} kweken: de feiten', 'Odla {x}: fakta'], { x: name })).replace(/^./, (c) => c.toUpperCase())}</h2>
<dl>${fact('Distance', crop.rate ? `${num(crop.rate)} g/m², ${esc(t('rows {n} cm', { n: crop.space[1] }))}` : `${crop.space[0]} × ${crop.space[1]} cm`)}${fact('Depth', `${num(crop.depth)} cm`)}${crop.sets ? '' : fact('Comes up in', esc(t('{n} days', { n: crop.germ })))}${crop.yield ? fact('Yield', `± ${num(crop.yield)} kg/m²`) : ''}
${fact('Sun', esc(t(['', 'Bears shade', 'Half a day', 'Full sun'][crop.sun])))}${fact('Water', esc(t(['', 'Little', 'Medium', 'A lot'][crop.water])))}${fact('Feeding', esc(t(['None', 'Light', 'Medium', 'Heavy'][crop.feed])))}${fact('Soil pH', `${num(crop.ph[0])}–${num(crop.ph[1])}`)}${rest ? fact('Rotation', `${esc(t('{n} years', { n: rest }))} (${esc(L(FAMILIES[crop.fam].name).toLowerCase())})`) : ''}</dl>
${crop.care.length ? `<h3>${L(['Care', 'Verzorging', 'Skötsel'])}</h3><ul>${crop.care.map(([days, task]) => `<li>${esc(fill(days < 4 ? ['Straight after sowing or planting', 'Direct na het zaaien of planten', 'Direkt efter sådd eller plantering'] : ['About {n} days after sowing or planting', 'Ongeveer {n} dagen na het zaaien of planten', 'Ungefär {n} dagar efter sådd eller plantering'], { n: days }))}: ${esc(t(task))}</li>`).join('')}</ul>` : ''}
${crop.good.length + crop.bad.length ? `<h2>${L(['Good and bad neighbours', 'Goede en slechte buren', 'Bra och dåliga grannar'])}</h2><p>${crop.good.length ? `<b>${esc(t('Good neighbours'))}:</b> ${crop.good.map((x) => link(x, up)).join(', ')}` : ''}${crop.good.length && crop.bad.length ? '<br>' : ''}${crop.bad.length ? `<b>${esc(t('Bad neighbours'))}:</b> ${crop.bad.map((x) => link(x, up)).join(', ')}` : ''}</p>` : ''}
${pests.length ? `<h2>${esc(t('Watch out for'))}</h2>${pests.map((p) => `<h3>${esc(L(p.name))}</h3><p>${esc(L(p.do))}</p>`).join('')}` : ''}
${crop.keep.length ? `<h2>${esc(fill(['Keeping {x} for the winter', '{x} bewaren voor de winter', 'Förvara {x} till vintern'], { x: name })).replace(/^./, (c) => c.toUpperCase())}</h2>${crop.keep.map((k) => `<h3>${esc(L(METHODS[k].name))} <small>${esc(t('about {n} months', { n: METHODS[k].months }))}</small></h3>${methodText(k, crop)}`).join('')}` : ''}
<h2>${L(['More crops', 'Meer gewassen', 'Fler grödor'])}</h2><ul class="links">${related.map((x) => `<li>${link(x, up)}</li>`).join('')}</ul>`,
  });
}

// ---------- a month ----------
/** Days that [a, b] (may run past New Year) shares with month m. */
const shared = (a, b, m) => [0, 365].reduce((n, y) => n + Math.max(0, Math.min(b, y + (MONTH_START[m + 1] ?? 366) - 1) - Math.max(a, y + MONTH_START[m]) + 1), 0);
const ENOUGH = 7, USUAL = 21;
/** What to do in a month at a place: { indoors, outside, plant, harvest }, each [{ crop, fit, late }]; late: it can, but earlier is better. */
export function monthWork(m, station) {
  const out = { indoors: [], outside: [], plant: [], harvest: [] };
  for (const crop of CROPS) {
    if (['grain', 'oil', 'green'].includes(crop.kind)) continue;
    const { fit, w, last, indoors, bestIndoors, direct, main } = timesOf(crop, station);
    if (fit.level === 'no' || w.start == null) continue;
    const add = (list, a, b, best) => { if (b >= a && shared(a, b, m) >= Math.min(ENOUGH, b - a + 1)) list.push({ crop, fit, late: shared(a, Math.min(b, best + USUAL), m) < Math.min(ENOUGH, Math.min(b, best + USUAL) - a + 1) }); };
    if (!crop.perennial) {
      if (indoors) add(out.indoors, ...indoors, bestIndoors);
      if (direct) add(out.outside, direct.start, direct.last, direct.best);
      add(main === 'direct' && !crop.sets ? out.outside : out.plant, w.start, last, w.best);
    }
    if (w.harvest != null) { const end = Math.min(w.harvest + crop.pick, w.kill == null || crop.perennial || w.kill < w.harvest ? Infinity : w.kill); if (shared(w.harvest, end, m) >= Math.min(ENOUGH, end - w.harvest + 1)) out.harvest.push({ crop, fit, late: false }); }
  }
  return out;
}
const WORK = {
  indoors: ['Sow indoors', 'Binnen voorzaaien', 'Förså inomhus'], outside: ['Sow outside', 'Buiten zaaien', 'Så ute'],
  plant: ['Plant out', 'Uitplanten en poten', 'Plantera ut'], harvest: ['Harvest', 'Oogsten', 'Skörda'],
};

function monthPage(m) {
  const l = language(), month = monthName(m, 'long'), here = monthFolders[l][m];
  const item = ({ crop, fit }, up) => { const name = esc(PAGE_CROPS[crop.id] ? L(PAGE_CROPS[crop.id]) : inSentence(L(crop.name))); return `<li>${PAGE_CROPS[crop.id] ? `<a href="${up}${cropFolder(l, crop.id)}">${name}</a>` : name}${where(fit) ? ` <small>${esc(where(fit))}</small>` : ''}</li>`; };
  const byKind = (list) => [...list].sort((a, b) => KINDS.indexOf(a.crop.kind) - KINDS.indexOf(b.crop.kind));
  const stations = MONTH_PLACES[l], first = monthWork(m, stations[0]), starts = byKind([...first.indoors, ...first.outside, ...first.plant].filter((x) => !x.late && PAGE_CROPS[x.crop.id]));
  const names = [...new Set((starts.length ? starts : byKind(first.harvest).filter((x) => PAGE_CROPS[x.crop.id])).map((x) => L(PAGE_CROPS[x.crop.id])))].slice(0, 5).join(', ');
  const h1 = fill(['What to sow in {m}', 'Wat zaaien in {m}?', 'Vad kan man så i {m}?'], { m: month });
  const section = (station, up) => {
    const work = monthWork(m, station), parts = Object.keys(WORK).filter((k) => work[k].length).map((k) => {
      const best = byKind(work[k].filter((x) => !x.late)), late = byKind(work[k].filter((x) => x.late));
      return `<h3>${L(WORK[k])}</h3>${best.length ? `<ul class="links">${best.map((x) => item(x, up)).join('')}</ul>` : ''}${late.length ? `<p class="late">${L(['Also still possible, earlier is better:', 'Kan ook nog, maar eerder is beter:', 'Går också ännu, men tidigare är bättre:'])}</p><ul class="links late">${late.map((x) => item(x, up)).join('')}</ul>` : ''}`;
    });
    return `<h2>${esc(fill(['{m} near {p}', '{m} rond {p}', '{m} i trakten av {p}'], { m: upper(month), p: placeName(station) }))}</h2>${parts.join('\n') || `<p>${L(['Nothing to sow, plant or harvest fresh: a month for plans, seed and tools.', 'Niets te zaaien, planten of vers te oogsten: een maand voor plannen, zaad en gereedschap.', 'Inget att så, plantera eller skörda färskt: en månad för planer, frön och redskap.'])}</p>`}`;
  };
  const next = (m + 1) % 12, before = (m + 11) % 12;
  return layout({
    folders: Object.fromEntries(CODES.map((c) => [c, monthFolders[c][m]])),
    title: fill(['{q}: sowing calendar for the kitchen garden', '{q} Zaaikalender voor de moestuin', '{q} Såkalender för köksträdgården'], { q: h1 }),
    description: fill(starts.length ? ['Kitchen garden in {m}: time for {n} and more. What to sow indoors and outside, plant out and harvest, worked out from 30 years of weather.', 'Moestuin in {m}: tijd voor onder meer {n}. Wat je binnen en buiten zaait, uitplant en oogst, berekend uit 30 jaar weer.', 'Köksträdgården i {m}: dags för bland annat {n}. Vad du sår inne och ute, planterar ut och skördar, beräknat från 30 års väder.']
      : ['Kitchen garden in {m}: hardly anything to sow, but {n} can still come from the garden. Worked out from 30 years of weather.', 'Moestuin in {m}: nauwelijks iets te zaaien, maar wel te oogsten: {n}. Berekend uit 30 jaar weer.', 'Köksträdgården i {m}: nästan inget att så, men att skörda: {n}. Beräknat från 30 års väder.'], { m: month, n: names || '–' }),
    crumbs: [['Moestuin planner', homeOf(l)], [upper(month), here]],
    body: (up) => `<h1>${esc(h1)}</h1>
<p class="lead">${esc(fill(['What to sow, plant out and harvest in the kitchen garden in {m}. The lists are worked out from 30 years of daily temperatures, day length and frost dates.', 'Wat je in {m} zaait, uitplant en oogst in de moestuin. De lijsten zijn berekend uit 30 jaar dagtemperaturen, daglengte en vorstdatums.', 'Vad du sår, planterar ut och skördar i köksträdgården i {m}. Listorna är beräknade från 30 års dygnstemperaturer, dagslängd och frostdatum.'], { m: month }))}</p>
${stations.map((s) => section(s, up)).join('\n')}
<p><a class="button" href="${appUrl(up, '#crops')}">${L(['Make the calendar for your place', 'Maak de kalender voor jouw plaats', 'Gör kalendern för din ort'])}</a></p>
<nav class="pager" aria-label="${L(['Months', 'Maanden', 'Månader'])}"><a href="${up}${monthFolders[l][before]}">← ${esc(upper(monthName(before, 'long')))}</a><a href="${up}${monthFolders[l][next]}">${esc(upper(monthName(next, 'long')))} →</a></nav>`,
  });
}

// ---------- home ----------
const CARDS = [
  [['Draw', 'Tekenen', 'Rita'], ['Beds, fields, greenhouse, trees and buildings, over a map or photo if you like, with the hours of sun per bed.', 'Bedden, akkers, kas, bomen en gebouwen, als je wilt over een kaart of foto, met de zonuren per bed.', 'Bäddar, åkrar, växthus, träd och byggnader, över en karta eller ett foto om du vill, med soltimmar per bädd.']],
  [['Crops that suit the place', 'Gewassen die bij de plek passen', 'Grödor som passar platsen'], ['{n} crops judged for 43 places from Vlissingen to Kiruna, from 30 years of daily temperatures, day length and frost.', '{n} gewassen beoordeeld voor 43 plaatsen van Vlissingen tot Kiruna, uit 30 jaar dagtemperaturen, daglengte en vorst.', '{n} grödor bedömda för 43 orter från Vlissingen till Kiruna, från 30 års dygnstemperaturer, dagslängd och frost.']],
  [['The right moment', 'Het juiste moment', 'Rätt tidpunkt'], ['Sowing, planting and harvest dates per bed, a calendar, and a to-do list that moves along with what you tick off.', 'Zaai-, plant- en oogstdatums per bed, een kalender en een takenlijst die meeschuift met wat je afvinkt.', 'Datum för sådd, plantering och skörd per bädd, en kalender och en att göra-lista som följer med när du bockar av.']],
  [['Rotation', 'Wisselteelt', 'Växtföljd'], ['Fill the beds with one button, year after year, with rest years, neighbours, sun and greenhouse taken into account.', 'Vul de bedden met één knop, jaar na jaar, met oog voor rustjaren, buren, zon en kas.', 'Fyll bäddarna med en knapp, år efter år, med hänsyn till viloår, grannar, sol och växthus.']],
  [['For the winter', 'Voor de winter', 'För vintern'], ['What is left over, how to keep it – cellar, freezer, jars, crock, dried or milled – and until when.', 'Wat er overblijft, hoe je het bewaart – kelder, vriezer, weckpot, gefermenteerd, gedroogd of gemalen – en tot wanneer.', 'Vad som blir över, hur du förvarar det – källare, frys, burkar, syrat, torkat eller malet – och hur länge.']],
  [['Self-sufficient', 'Zelfvoorzienend', 'Självförsörjande'], ['How much land your household needs, with grain, potatoes, pulses, oil, vegetables and fruit.', 'Hoeveel grond jouw huishouden nodig heeft, met graan, aardappelen, peulvruchten, olie, groente en fruit.', 'Hur mycket mark ditt hushåll behöver, med spannmål, potatis, baljväxter, olja, grönsaker och frukt.']],
];
function homePage() {
  const l = language();
  return layout({
    folders: Object.fromEntries(CODES.map((c) => [c, homeOf(c)])),
    title: L(['Kitchen garden planner: free, with sowing calendar for your place', 'Moestuin planner: gratis, met zaaikalender voor jouw plaats', 'Planera köksträdgården: gratis, med såkalender för din ort']),
    description: L(['Plan your kitchen garden for free: draw the beds, choose crops that suit the Netherlands or Sweden, and get sowing dates, rotation, jobs and a winter store.', 'Plan je moestuin gratis: teken de bedden, kies gewassen die bij jouw plaats passen en krijg zaaidatums, wisselteelt, taken en een wintervoorraad.', 'Planera din köksträdgård gratis: rita bäddarna, välj grödor som passar din ort och få sådatum, växtföljd, sysslor och vinterförråd.']),
    body: (up) => `<h1>${L(['Kitchen garden planner', 'Moestuin planner', 'Planera köksträdgården'])}</h1>
<p class="lead">${L(['Plan a kitchen garden, a greenhouse or a whole self-sufficient homestead in the Netherlands or Sweden: from floor plan to winter store, with crops and dates that suit your place.', 'Plan een moestuin, een kas of een heel zelfvoorzienend erf in Nederland of Zweden: van plattegrond tot wintervoorraad, met gewassen en datums die bij jouw plaats passen.', 'Planera en köksträdgård, ett växthus eller en hel självförsörjande gård i Sverige eller Nederländerna: från planritning till vinterförråd, med grödor och datum som passar din ort.'])}</p>
<p><a class="button" href="${appUrl(up)}">${L(['Open the planner', 'Open de planner', 'Öppna planeraren'])}</a></p>
<img class="shot" src="${up}docs/img/garden.png" width="1920" height="1200" alt="${L(['A garden plan with a greenhouse, beds and fruit, and the panel with frost dates and expected harvest', 'Een tuinplan met kas, bedden en fruit, en het paneel met vorstdatums en verwachte oogst', 'En trädgårdsplan med växthus, bäddar och frukt, och panelen med frostdatum och väntad skörd'])}">
<h2>${L(['Sowing calendar per month', 'Zaaikalender per maand', 'Såkalender per månad'])}</h2>
<ul class="links">${MONTH_START.map((x, m) => `<li><a href="${up}${monthFolders[l][m]}">${esc(upper(monthName(m, 'long')))}</a></li>`).join('')}</ul>
<h2>${L(['When to sow and plant', 'Wanneer zaaien en planten', 'När man sår och planterar'])}</h2>
${KINDS.map((k) => [k, Object.keys(PAGE_CROPS).filter((id) => CROP.get(id).kind === k)]).filter(([, ids]) => ids.length).map(([k, ids]) => `<h3>${esc(t(KIND_NAMES[k]))}</h3><ul class="links">${ids.map((id) => `<li><a href="${up}${cropFolder(l, id)}">${esc(L(PAGE_CROPS[id]))}</a></li>`).join('')}</ul>`).join('\n')}
<h2>${L(['What the planner does', 'Wat de planner doet', 'Vad planeraren gör'])}</h2>
<div class="grid">${CARDS.map(([h, p]) => `<div class="card"><h3>${L(h)}</h3><p>${fill(p, { n: CROPS.length })}</p></div>`).join('\n')}</div>`,
  });
}

/** Every file (relative to the root) → content, and the texts without a translation. */
export function makePages() {
  const files = new Map(), lacking = [];
  const books = Object.fromEntries(CODES.map((l) => [l, l === 'en' ? {} : JSON.parse(fs.readFileSync(path.join(ROOT, `app/i18n/${l}.json`), 'utf8'))]));
  const add = (folder, html) => { if (files.has(`${folder}index.html`)) throw new Error(`Two pages at ${folder}`); files.set(`${folder}index.html`, html); };
  for (const l of CODES) { setLanguage(l, books[l]); monthFolders[l] = MONTH_START.map((x, m) => `${l}/${slug(fill(MONTH_WORDS, { m: monthName(m, 'long') }))}/`); }
  for (const l of CODES) {
    setLanguage(l, books[l]);
    add(homeOf(l), homePage());
    for (let m = 0; m < 12; m++) add(monthFolders[l][m], monthPage(m));
    for (const id of Object.keys(PAGE_CROPS)) add(cropFolder(l, id), cropPage(id));
    lacking.push(...missing().map((s) => `${l}: ${s}`));
  }
  setLanguage('en');
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...files.keys()].map((f) => `<url><loc>${SITE}${f.replace('index.html', '')}</loc></url>`).join('\n')}
</urlset>
`);
  files.set('en/index.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Moestuin planner</title><link rel="canonical" href="${SITE}"><meta http-equiv="refresh" content="0; url=../"></head><body><a href="../">Moestuin planner</a></body></html>
`);
  return { files, lacking };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check'), { files, lacking } = makePages();
  const read = (f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n') : '');
  const old = [...files].filter(([f, text]) => read(f) !== text);
  const extra = CODES.filter((l) => fs.existsSync(path.join(ROOT, l))).flatMap((l) => walk(path.join(ROOT, l))).map((f) => path.relative(ROOT, f).split(path.sep).join('/')).filter((f) => !files.has(f));
  for (const s of lacking) console.log(`✗ no translation: ${s}`);
  if (check) for (const f of [...old.map(([f]) => f), ...extra]) console.log(`✗ ${f} is old: run npm run pages`);
  else {
    for (const [f, text] of old) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), text); }
    for (const f of extra) fs.unlinkSync(path.join(ROOT, f));
  }
  console.log(`pages: ${files.size} files${check ? '' : `, ${old.length} written, ${extra.length} removed`}`);
  process.exit(lacking.length || (check && old.length + extra.length) ? 1 : 0);
}
