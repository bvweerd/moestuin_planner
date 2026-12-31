// Projects come from outside: a share link or a file that somebody else made. sanitize() builds a new document from
// only the fields the app knows, each of its own type, so that a value can never become markup or stall a calculation.
// A project written by the app passes unchanged. A new field goes into the lists below, or it is lost on loading.
import { BUILTIN } from '../data/crops.js';
import { ANIMALS } from '../data/animals.js';
import { RECIPE_KINDS } from '../data/recipes.js';
import { METHODS } from '../data/preserve.js';

export class NotAProject extends Error {}

const TYPES = new Set(['bed', 'field', 'frame', 'greenhouse', 'tunnel', 'path', 'lawn', 'building', 'tree', 'hedge', 'compost', 'water', 'coop']);
const LOG = new Set(['note', 'harvest', 'water', 'feed', 'pest', 'weather', 'work', 'eggs']);
const num = (a, b) => (v) => { const x = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : undefined; };
const text = (max) => (v) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,60}$/.test(v) && v !== '__proto__' ? v : undefined);
const date = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);
const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const oneOf = (...a) => (v) => (a.includes(v) ? v : undefined);
let own = new Set(); // the crops of the garden that is being read
const crop = (v) => (BUILTIN.has(v) || own.has(v) ? v : undefined);
const name = (max) => (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const list = (f, max) => (v) => (Array.isArray(v) ? v.slice(0, max).map(f).filter((x) => x !== undefined) : undefined);
const cropList = (v) => (Array.isArray(v) ? [...new Set(v.slice(0, 500).filter((x) => crop(x)))] : undefined);
const nullable = (f) => (v) => (v === null ? null : f(v));
const image = (v) => (typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
/** The number of a bed: “B3”, “F12”. */
export const CODE = /^[\p{L}\p{N}-]{1,6}$/u;
const ingredient = (v) => { const o = fields(v, { any: list(crop, 10), g: num(0, 1e5), optional: bool }); return o.any?.length && o.g !== undefined ? o : undefined; };
const pos = num(-1e4, 1e4), size = num(0.05, 1e4);

const SPEC = {
  location: { station: id, offset: num(-5, 5), lastFrost: nullable(num(1, 200)), firstFrost: nullable(num(200, 365)), zone: nullable(num(1, 8)) },
  garden: { w: num(1, 2000), h: num(1, 2000), north: num(-360, 360) },
  settings: { careful: bool, adults: num(0, 50), children: num(0, 50), share: num(1, 200), weather: bool, rest: bool, diet: oneOf('all', 'vegetarian', 'vegan'), avoid: cropList, learn: bool, feedOwn: bool, reserve: num(0, 60), fill: bool, strips: bool },
  background: { src: image, x: pos, y: pos, w: size, h: size, opacity: num(0.05, 1) },
};
const MAX = { crops: 200, varieties: 1000, jobs: 200, recipes: 500, animals: 20 };
const LISTS = {
  crops: [{ id: (v) => (id(v) && !BUILTIN.has(v) ? v : undefined), name: name(60), like: (v) => (BUILTIN.has(v) ? v : undefined) }, { days: num(15, 400), inRow: num(1, 1000), between: num(1, 1000), yield: num(0, 50) }],
  varieties: [{ id, crop, name: name(80), shift: num(-120, 120) }, {}],
  jobs: [{ id, title: name(120), date }, { every: oneOf('week', 'fortnight', 'month', 'year'), note: text(2000), bed: id }],
  recipes: [{ id, name: name(120), kind: oneOf(...RECIPE_KINDS.filter((k) => k !== 'keep')), garden: (v) => { const x = list(ingredient, 12)(v); return x?.length ? x : undefined; } }, { minutes: num(1, 2000), diet: oneOf('all', 'vegetarian', 'vegan'), extra: text(2000), how: text(8000) }],
  animals: [{ id, kind: (v) => (typeof v === 'string' && Object.hasOwn(ANIMALS, v) ? v : undefined), count: num(0, 1000) }, {}],
  objects: [{ id, type: (v) => (TYPES.has(v) ? v : undefined), x: pos, y: pos, w: size, h: size },
    { rot: num(-360, 360), name: text(80), height: num(0, 60), heated: bool, raised: bool, soil: oneOf('loam', 'sand', 'clay', 'peat', 'compost'), ph: num(3, 10), note: text(2000), shade: bool, code: (v) => (typeof v === 'string' && CODE.test(v) ? v : undefined) }],
  plantings: [{ id, crop, bed: id, year: num(1990, 2200), x: pos, y: pos, w: size, h: size },
    { variety: text(80), method: oneOf('indoor', 'direct', 'bought'), cover: oneOf('fleece'), start: date, until: num(1990, 2200), pinned: bool, note: text(2000) }],
  wishes: [{ crop, area: num(0, 1e6) }, { kg: num(0, 1e6), variety: text(80) }],
  seeds: [{ id, crop }, { variety: text(80), year: num(1990, 2200), amount: text(60), shop: text(80) }],
  bought: [{ item: name(200), year: num(1990, 2200), amount: num(0, 1e9) }, { paid: num(0, 1e9), gone: num(1990, 2200) }],
  journal: [{ id, date, type: (v) => (LOG.has(v) ? v : undefined) }, { planting: id, bed: id, crop, kg: num(0, 1e5), n: num(0, 1e5), litres: num(0, 1e8), text: text(4000), photos: list(id, 12) }],
  pantry: [{ id, crop, method: (v) => (typeof v === 'string' && Object.hasOwn(METHODS, v) ? v : undefined), date, kg: num(0, 1e5) }, { used: num(0, 1e5), until: date, text: text(200) }],
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function fields(o, spec) {
  const out = {};
  if (!isObject(o)) return out;
  for (const [k, f] of Object.entries(spec)) {
    if (!Object.hasOwn(o, k)) continue;
    const v = f(o[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function sanitize(p) {
  if (!isObject(p) || (p.objects !== undefined && !Array.isArray(p.objects)) || (!p.garden && !p.objects)) throw new NotAProject('not a project');
  own = new Set(Array.isArray(p.crops) ? p.crops.slice(0, MAX.crops).map((o) => fields(o, LISTS.crops[0])).filter((o) => o.id && o.name && o.like).map((o) => o.id) : []);
  const out = fields(p, { id, name: text(120), year: num(1990, 2200) });
  for (const [k, spec] of Object.entries(SPEC)) if (isObject(p[k])) out[k] = fields(p[k], spec);
  if (out.background && !['src', 'x', 'y', 'w', 'h'].every((k) => k in out.background)) out.background = null;
  for (const [k, [must, may]] of Object.entries(LISTS)) {
    if (!Array.isArray(p[k])) continue;
    const seen = new Set();
    out[k] = p[k].slice(0, MAX[k] ?? 5000).map((o) => fields(o, { ...must, ...may }))
      .filter((o) => Object.keys(must).every((f) => o[f] !== undefined) && !(o.id && seen.has(o.id)) && (o.id ? seen.add(o.id) : true));
  }
  if (isObject(p.done)) out.done = Object.fromEntries(Object.entries(p.done).filter(([k, v]) => /^[\w.-]{1,120}$/.test(k) && k !== '__proto__' && date(v)));
  return out;
}
