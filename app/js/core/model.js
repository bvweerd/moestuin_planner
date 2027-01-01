// The project: one JSON document per garden. docs/architecture.md describes the format.
import { T } from './text.js';
import { sanitize, CODE } from './sanitize.js';
import { contains, round } from './geom.js';
import { doyOf, yearOf, today } from './dates.js';

export const VERSION = 1;

// plant: can hold plantings · height: default in metres, casts shade · cover: what it does to beds inside it
export const OBJECTS = {
  bed: { label: T('Bed'), plant: true, w: 1.2, h: 4 },
  field: { label: T('Field'), plant: true, w: 10, h: 10 },
  frame: { label: T('Cold frame'), plant: true, w: 1.2, h: 0.8, cover: 'frame' },
  greenhouse: { label: T('Greenhouse'), w: 3, h: 4, cover: 'greenhouse', container: true },
  tunnel: { label: T('Polytunnel'), w: 4, h: 8, cover: 'tunnel', container: true },
  path: { label: T('Path'), w: 0.6, h: 4 },
  lawn: { label: T('Grass'), w: 4, h: 4 },
  building: { label: T('House or shed'), w: 5, h: 4, height: 4 },
  tree: { label: T('Tree'), w: 4, h: 4, height: 6, round: true },
  hedge: { label: T('Hedge or fence'), w: 6, h: 0.5, height: 1.8 },
  compost: { label: T('Compost'), w: 1, h: 1 },
  water: { label: T('Water'), w: 0.8, h: 0.8, round: true },
  coop: { label: T('Chicken coop'), w: 2, h: 3, height: 1.8 },
};
export const SOILS = { loam: T('Loam'), sand: T('Sand'), clay: T('Clay'), peat: T('Peat'), compost: T('Potting mix or compost') };

let n = 0;
export const newId = (p = 'o') => `${p}${Date.now().toString(36)}${(n++ % 1296).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export const clone = (v) => JSON.parse(JSON.stringify(v));

/** From October on, a new plan is for next year. */
export const defaultYear = (day = today()) => yearOf(day) + (doyOf(day) > 273 ? 1 : 0);

export const DEFAULTS = {
  version: VERSION, id: '', name: '', year: 0,
  location: { station: 'nl-de-bilt', offset: 0, lastFrost: null, firstFrost: null, zone: null },
  garden: { w: 12, h: 10, north: 0 },
  settings: { careful: true, adults: 2, children: 0, share: 25, weather: false, rest: true, diet: 'all', avoid: [], learn: true, feedOwn: false, reserve: 30, fill: false, strips: true },
  crops: [], varieties: [], jobs: [], recipes: [], animals: [],
  objects: [], plantings: [], wishes: [], seeds: [], journal: [], pantry: [], bought: [], done: {}, background: null,
};

export function newProject(over = {}) {
  const p = clone(DEFAULTS);
  return normalise({ ...p, id: newId('g'), year: defaultYear(), ...over, location: { ...p.location, ...over.location }, garden: { ...p.garden, ...over.garden }, settings: { ...p.settings, ...over.settings } });
}

/** Clean a document from outside and fill in what an older version did not have. */
export function normalise(raw) {
  const p = sanitize(raw);
  const out = { ...clone(DEFAULTS), ...p, version: VERSION };
  for (const k of ['location', 'garden', 'settings']) out[k] = { ...DEFAULTS[k], ...p[k] };
  out.id ||= newId('g');
  if (!(out.year >= 2000 && out.year <= 2200)) out.year = defaultYear();
  const beds = new Set(out.objects.filter((o) => OBJECTS[o.type].plant).map((o) => o.id));
  out.plantings = out.plantings.filter((q) => beds.has(q.bed));
  number(out);
  return out;
}

export const newObject = (type, x, y, over = {}) => ({ id: newId('o'), type, x: round(x), y: round(y), w: OBJECTS[type].w, h: OBJECTS[type].h, rot: 0, ...(OBJECTS[type].height ? { height: OBJECTS[type].height } : {}), ...over });
/** Row by row from the top, each row from left to right. */
function readingOrder(list) {
  const rest = [...list].sort((a, b) => a.y - a.h / 2 - (b.y - b.h / 2) || a.x - b.x), out = [];
  while (rest.length) {
    const low = rest[0].y + rest[0].h / 2, row = rest.filter((o) => o.y <= low + 1e-6);
    out.push(...row.sort((a, b) => a.x - b.x || a.y - b.y));
    for (const o of row) rest.splice(rest.indexOf(o), 1);
  }
  return out;
}
const PREFIX = { bed: 'B', field: 'F', frame: 'C' };
/**
 * Every bed has a number of its own that stays when others come and go. Gives one to beds without; with a prefix
 * ('F' → F1, F2, …) or '' (B for beds, F for fields, C for cold frames) all beds are numbered anew.
 */
export function number(project, prefix = null) {
  const all = readingOrder(beds(project)), used = new Set();
  if (prefix != null) for (const o of all) delete o.code;
  for (const o of all) if (used.has(o.code)) delete o.code; else if (o.code) used.add(o.code);
  for (const o of all) {
    if (o.code) continue;
    const letter = prefix || PREFIX[o.type];
    let i = 1;
    while (used.has(`${letter}${i}`)) i++;
    o.code = `${letter}${i}`; used.add(o.code);
  }
}
/** Give a bed another number; the bed that had it takes the old one. False when it is not a number. */
export function renumber(project, bed, code) {
  if (!CODE.test(code)) return false;
  const other = beds(project).find((o) => o !== bed && o.code === code);
  if (other) other.code = bed.code;
  bed.code = code;
  return true;
}
export const beds = (p) => p.objects.filter((o) => OBJECTS[o.type].plant);
export const area = (o) => o.w * o.h;
/** Move an object; a greenhouse or tunnel takes the beds in it along. */
export function moveTo(project, o, x, y) {
  const along = OBJECTS[o.type].container ? beds(project).filter((b) => b !== o && contains(o, b)) : [], dx = x - o.x, dy = y - o.y;
  for (const b of [o, ...along]) { b.x = round(b.x + dx); b.y = round(b.y + dy); }
}

/** The growing conditions of a bed: open, raised, frame, tunnel, greenhouse or heated. */
export function envOf(project, bed) {
  if (bed.type === 'frame') return 'frame';
  const house = project.objects.find((o) => OBJECTS[o.type].container && contains(o, bed));
  if (house) return house.heated ? 'heated' : OBJECTS[house.type].cover;
  return bed.raised ? 'raised' : 'open';
}
export const COVERED = new Set(['tunnel', 'greenhouse', 'heated']);

/** What a share link holds: the plan, without the diary, the pantry and the picture. */
export function forLink(p) {
  const c = clone(p);
  c.journal = []; c.pantry = []; c.seeds = []; c.bought = []; c.jobs = []; c.done = {}; c.background = null;
  for (const o of [...c.objects, ...c.plantings]) delete o.note;
  return c;
}
