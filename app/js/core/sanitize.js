// Projects come from outside: a share link or a file that somebody else made. sanitize() builds a new document from
// only the fields the app knows, each of its own type, so that a value can never become markup or stall a calculation.
// A project written by the app passes unchanged. A new field goes into the lists below, or it is lost on loading.
import { CROP } from '../data/crops.js';
import { METHODS } from '../data/preserve.js';

export class NotAProject extends Error {}

const TYPES = new Set(['bed', 'field', 'frame', 'greenhouse', 'tunnel', 'path', 'lawn', 'building', 'tree', 'hedge', 'compost', 'water', 'coop']);
const LOG = new Set(['note', 'harvest', 'water', 'feed', 'pest', 'weather', 'work']);
const num = (a, b) => (v) => { const x = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : undefined; };
const text = (max) => (v) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,60}$/.test(v) && v !== '__proto__' ? v : undefined);
const date = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);
const bool = (v) => (typeof v === 'boolean' ? v : undefined);
const oneOf = (...a) => (v) => (a.includes(v) ? v : undefined);
const crop = (v) => (CROP.has(v) ? v : undefined);
const cropList = (v) => (Array.isArray(v) ? [...new Set(v.slice(0, 500).filter((x) => crop(x)))] : undefined);
const nullable = (f) => (v) => (v === null ? null : f(v));
const image = (v) => (typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
/** The number of a bed: “B3”, “F12”. */
export const CODE = /^[\p{L}\p{N}-]{1,6}$/u;
const pos = num(-1e4, 1e4), size = num(0.05, 1e4);

const SPEC = {
  location: { station: id, offset: num(-5, 5), lastFrost: nullable(num(1, 200)), firstFrost: nullable(num(200, 365)), zone: nullable(num(1, 8)) },
  garden: { w: num(1, 2000), h: num(1, 2000), north: num(-360, 360) },
  settings: { careful: bool, adults: num(0, 50), children: num(0, 50), share: num(1, 200), weather: bool, rest: bool, diet: oneOf('all', 'vegetarian', 'vegan'), avoid: cropList },
  background: { src: image, x: pos, y: pos, w: size, h: size, opacity: num(0.05, 1) },
};
const LISTS = {
  objects: [{ id, type: (v) => (TYPES.has(v) ? v : undefined), x: pos, y: pos, w: size, h: size },
    { rot: num(-360, 360), name: text(80), height: num(0, 60), heated: bool, raised: bool, soil: oneOf('loam', 'sand', 'clay', 'peat', 'compost'), ph: num(3, 10), note: text(2000), shade: bool, code: (v) => (typeof v === 'string' && CODE.test(v) ? v : undefined) }],
  plantings: [{ id, crop, bed: id, year: num(1990, 2200), x: pos, y: pos, w: size, h: size },
    { variety: text(80), method: oneOf('indoor', 'direct', 'bought'), cover: oneOf('fleece'), start: date, until: num(1990, 2200), pinned: bool, note: text(2000) }],
  wishes: [{ crop, area: num(0, 1e6) }, { kg: num(0, 1e6) }],
  seeds: [{ id, crop }, { variety: text(80), year: num(1990, 2200), amount: text(60), shop: text(80) }],
  journal: [{ id, date, type: (v) => (LOG.has(v) ? v : undefined) }, { planting: id, bed: id, crop, kg: num(0, 1e5), text: text(4000) }],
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
  const out = fields(p, { id, name: text(120), year: num(1990, 2200) });
  for (const [k, spec] of Object.entries(SPEC)) if (isObject(p[k])) out[k] = fields(p[k], spec);
  if (out.background && !['src', 'x', 'y', 'w', 'h'].every((k) => k in out.background)) out.background = null;
  for (const [k, [must, may]] of Object.entries(LISTS)) {
    if (!Array.isArray(p[k])) continue;
    const seen = new Set();
    out[k] = p[k].slice(0, 5000).map((o) => fields(o, { ...must, ...may }))
      .filter((o) => Object.keys(must).every((f) => o[f] !== undefined) && !(o.id && seen.has(o.id)) && (o.id ? seen.add(o.id) : true));
  }
  if (isObject(p.done)) out.done = Object.fromEntries(Object.entries(p.done).filter(([k, v]) => /^[\w.-]{1,120}$/.test(k) && k !== '__proto__' && date(v)));
  return out;
}
