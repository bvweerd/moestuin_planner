// npm run climate: rebuild app/js/data/climate.js from the open daily series of KNMI (NL) and SMHI (SE).
// Needs a network connection; the result is committed, so the app itself never calls these services.
//
// Per station, over the years in PERIOD:
//   temp   mean air temperature per month (°C)
//   rain   mean precipitation per month (mm)
//   last   last day in spring with a minimum below 0 °C / −3 °C: [median, late (1 year in 10 is later)], day of the year
//   first  first day in autumn with a minimum below 0 / −3 / −8 °C: [median, early (1 year in 10 is earlier)];
//          above 365 = in the next year, null = does not happen in half (or 1 in 10) of the years
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PERIOD = [1996, 2025];
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../app/js/data/climate.js');

// zone: the Swedish growing zone (odlingszon I–VIII, Riksförbundet Svensk Trädgård) at the place, read from the map:
// approximate, the user can change it. The Dutch stations count as zone 1, except the colder north-east.
// rain: another station nearby when the temperature station has no long precipitation series.
const STATIONS = [
  ['nl-de-kooy', 'Den Helder (De Kooy)', 'NL', 235, 1], ['nl-schiphol', 'Amsterdam (Schiphol)', 'NL', 240, 1],
  ['nl-de-bilt', 'Utrecht (De Bilt)', 'NL', 260, 1], ['nl-leeuwarden', 'Leeuwarden', 'NL', 270, 1],
  ['nl-eelde', 'Groningen (Eelde)', 'NL', 280, 1], ['nl-twenthe', 'Enschede (Twenthe)', 'NL', 290, 1],
  ['nl-deelen', 'Arnhem (Deelen)', 'NL', 275, 1], ['nl-rotterdam', 'Rotterdam', 'NL', 344, 1],
  ['nl-vlissingen', 'Vlissingen', 'NL', 310, 1], ['nl-eindhoven', 'Eindhoven', 'NL', 370, 1],
  ['nl-maastricht', 'Maastricht', 'NL', 380, 1],
  ['se-malmo', 'Malmö', 'SE', 52350, 1], ['se-lund', 'Lund', 'SE', 53430, 1], ['se-kristianstad', 'Kristianstad', 'SE', 64030, 1],
  ['se-kalmar', 'Kalmar', 'SE', 66420, 1], ['se-vaxjo', 'Växjö', 'SE', 64510, 3],
  ['se-goteborg', 'Göteborg', 'SE', 71420, 1], ['se-boras', 'Borås', 'SE', 72450, 3], ['se-jonkoping', 'Jönköping (Axamo)', 'SE', 74460, 3],
  ['se-visby', 'Visby', 'SE', 78400, 1], ['se-skara', 'Skara', 'SE', 83270, 3], ['se-linkoping', 'Linköping', 'SE', 85240, 3],
  ['se-norrkoping', 'Norrköping', 'SE', 86340, 2], ['se-orebro', 'Örebro', 'SE', 95130, 3], ['se-karlstad', 'Karlstad', 'SE', 93220, 3],
  ['se-stockholm', 'Stockholm (Bromma)', 'SE', 97200, 2], ['se-vasteras', 'Västerås', 'SE', 96350, 3], ['se-uppsala', 'Uppsala', 'SE', 97510, 3],
  ['se-borlange', 'Borlänge', 'SE', 105260, 4], ['se-falun', 'Falun', 'SE', 105370, 4], ['se-gavle', 'Gävle', 'SE', 107420, 4],
  ['se-mora', 'Mora', 'SE', 104580, 5], ['se-hudiksvall', 'Delsbo', 'SE', 116490, 5], ['se-sveg', 'Ytterhogdal', 'SE', 124110, 6],
  ['se-sundsvall', 'Sundsvall', 'SE', 127310, 5], ['se-ostersund', 'Östersund', 'SE', 134110, 6],
  ['se-umea', 'Umeå', 'SE', 140480, 5], ['se-lycksele', 'Lycksele', 'SE', 148330, 7], ['se-skelleftea', 'Skellefteå', 'SE', 151380, 6],
  ['se-lulea', 'Luleå', 'SE', 162860, 6], ['se-arvidsjaur', 'Arvidsjaur', 'SE', 159880, 7], ['se-gallivare', 'Gällivare', 'SE', 180760, 8],
  ['se-kiruna', 'Kiruna', 'SE', 180940, 8],
];
const NL_PLACES = { 235: [52.93, 4.78], 240: [52.32, 4.79], 260: [52.10, 5.18], 270: [53.22, 5.75], 280: [53.12, 6.58], 290: [52.27, 6.89], 275: [52.06, 5.87], 344: [51.96, 4.45], 310: [51.44, 3.60], 370: [51.45, 5.38], 380: [50.91, 5.76] };

const get = async (url, opts) => {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, opts); if (r.status === 404) return null; if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.text(); } catch (e) { if (i > 3) throw e; await new Promise((ok) => setTimeout(ok, 2000 * 2 ** i)); }
  }
};

async function knmi(id) {
  const rows = JSON.parse(await get('https://www.daggegevens.knmi.nl/klimatologie/daggegevens', { method: 'POST', body: new URLSearchParams({ start: `${PERIOD[0]}0101`, end: `${PERIOD[1]}1231`, vars: 'TG:TN:RH', stns: String(id), fmt: 'json' }) }));
  const days = new Map();
  for (const r of rows) days.set(r.date.slice(0, 10), { mean: r.TG == null ? null : r.TG / 10, min: r.TN == null ? null : r.TN / 10, rain: r.RH == null ? null : Math.max(0, r.RH) / 10 });
  return { days, lat: NL_PLACES[id][0], lon: NL_PLACES[id][1] };
}

let smhiStations = null;
const cache = new Map();
/** Daily values of one SMHI parameter: Map date → value. */
async function smhiSeries(param, id) {
  const key = `${param}/${id}`;
  if (cache.has(key)) return cache.get(key);
  const csv = await get(`https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/${param}/station/${id}/period/corrected-archive/data.csv`);
  const out = new Map();
  for (const line of (csv ?? '').split('\n')) {
    const c = line.split(';'); // from; to; representative day; value; quality
    if (c.length > 3 && /^\d{4}-\d\d-\d\d$/.test(c[2]) && c[3] !== '') out.set(c[2], Number(c[3]));
  }
  cache.set(key, out);
  return out;
}
const full = (s) => { let n = 0; for (const k of s.keys()) { const y = +k.slice(0, 4); if (y >= PERIOD[0] && y <= PERIOD[1]) n++; } return n > 365 * 15; };

async function smhi(id) {
  const list = async (p) => JSON.parse(await get(`https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/${p}.json`)).station;
  smhiStations ??= { temp: await list(2), rain: await list(5) };
  const st = smhiStations.temp.find((s) => +s.key === id);
  const mean = await smhiSeries(2, id), min = await smhiSeries(19, id);
  // precipitation: the same station, else the nearest one with 15 years of data
  const near = smhiStations.rain.map((s) => [(s.latitude - st.latitude) ** 2 + ((s.longitude - st.longitude) * Math.cos(st.latitude * Math.PI / 180)) ** 2, s])
    .filter(([, s]) => s.from < Date.UTC(2005) && s.to > Date.UTC(2018)).sort((a, b) => a[0] - b[0]);
  let rain = new Map();
  for (const [, s] of near.slice(0, 6)) { rain = await smhiSeries(5, s.key); if (full(rain)) break; }
  const days = new Map();
  for (const k of new Set([...mean.keys(), ...min.keys(), ...rain.keys()])) {
    const y = +k.slice(0, 4);
    if (y >= PERIOD[0] && y <= PERIOD[1]) days.set(k, { mean: mean.get(k) ?? null, min: min.get(k) ?? null, rain: rain.get(k) ?? null });
  }
  return { days, lat: +st.latitude.toFixed(2), lon: +st.longitude.toFixed(2) };
}

const iso = (y, doy) => new Date(Date.UTC(y, 0, doy)).toISOString().slice(0, 10);
const round = (v) => (Number.isFinite(v) ? Math.round(v) : null);
const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); const i = q * (s.length - 1), lo = Math.floor(i), hi = Math.ceil(i); return lo === hi || s[lo] === s[hi] ? s[lo] : s[lo] + (s[hi] - s[lo]) * (i - lo); };

function summarise({ days }) {
  const sum = () => Array.from({ length: 12 }, () => [0, 0]);
  const t = sum(), r = sum();
  for (const [k, d] of days) {
    const m = +k.slice(5, 7) - 1;
    if (d.mean != null) { t[m][0] += d.mean; t[m][1]++; }
    if (d.rain != null) { r[m][0] += d.rain; r[m][1]++; }
  }
  const temp = t.map(([s, n]) => +(s / n).toFixed(1));
  const len = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const rain = r.map(([s, n], m) => Math.round((s / n) * len[m]));
  const last = {}, first = {};
  let years = 0;
  const seasons = [];
  for (let y = PERIOD[0]; y <= PERIOD[1]; y++) {
    const spring = [], autumn = [];
    for (let i = 60; i <= 195; i++) spring.push(days.get(iso(y, i))?.min ?? null);
    for (let i = 196; i <= 365 + 59; i++) autumn.push(days.get(iso(y, i))?.min ?? null);
    const have = (a, n) => a.slice(0, n).filter((v) => v != null).length / n;
    seasons.push({ y, spring: have(spring, 136) > 0.95 ? spring : null, autumn: have(autumn, 140) > 0.95 ? autumn : null });
    if (seasons.at(-1).spring && seasons.at(-1).autumn) years++;
  }
  for (const c of [0, -3]) {
    const v = seasons.filter((s) => s.spring).map((s) => { let at = 45; s.spring.forEach((x, i) => { if (x != null && x < c) at = 60 + i; }); return at; });
    last[c] = [round(quantile(v, 0.5)), round(quantile(v, 0.9))];
  }
  for (const c of [0, -3, -8]) {
    const v = seasons.filter((s) => s.autumn).map((s) => { const i = s.autumn.findIndex((x) => x != null && x < c); return i < 0 ? Infinity : 196 + i; });
    first[c] = [round(quantile(v, 0.5)), round(quantile(v, 0.1))];
  }
  return { years, temp, rain, last, first };
}

const out = [];
for (const [id, name, country, station, zone] of STATIONS) {
  const raw = await (country === 'NL' ? knmi : smhi)(station);
  const s = summarise(raw);
  console.log(`${id.padEnd(18)} ${String(s.years).padStart(2)} years · last frost ${s.last[0]} · first frost ${s.first[0]} · July ${s.temp[6]} °C`);
  if (s.years < 15 || s.temp.concat(s.rain).some((v) => !Number.isFinite(v))) { console.log('  ✗ too little data, left out'); continue; }
  out.push({ id, name, country, station, lat: raw.lat, lon: raw.lon, zone, ...s });
}
fs.writeFileSync(OUT, `// Generated by tools/climate.mjs from open daily data, ${PERIOD.join('–')}. Do not edit by hand.
// Sources: KNMI daggegevens (https://www.daggegevens.knmi.nl), SMHI open data (https://opendata.smhi.se), CC BY 4.0.
// Fetched ${new Date().toISOString().slice(0, 10)}. The meaning of the fields: see tools/climate.mjs.
export const PERIOD = '${PERIOD.join('–')}';
export const STATIONS = [
${out.map((s) => `  ${JSON.stringify(s)},`).join('\n')}
];
`);
console.log(`${out.length} stations → ${path.relative(process.cwd(), OUT)}`);
