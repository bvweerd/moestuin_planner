// Build a project from a template, adapted to the place: crops that do not ripen there are replaced or left out.
import { TEMPLATES } from '../data/templates.js';
import { newProject, newObject, number } from '../core/model.js';
import { climateOf } from './climate.js';
import { suggest } from './suggest.js';
import { selfSufficiency, fitting } from './needs.js';

// When the plot is too small: first less reserve for a bad year, then a smaller part of all food, so that no crop falls out.
const LESS = [[1, 1], [2 / 3, 1], [1 / 3, 1], [0, 1], [0, 0.85], [0, 0.7], [0, 0.6], [0, 0.5], [0, 0.35], [0, 0.2]];

/** less: { share, reserve } the plot had room for, when that is not what the settings ask. */
export function fromTemplate(key, over = {}, sunOf, from) {
  const t = TEMPLATES[key], p = newProject({ ...over, garden: { ...t.garden, north: over.garden?.north ?? 0 }, settings: { ...(t.share ? { share: t.share } : {}), ...(t.fill ? { fill: true } : {}), ...over.settings } });
  p.objects = t.objects.map(([type, x, y, w, h, extra = {}]) => newObject(type, x + w / 2, y + h / 2, { w, h, ...extra }));
  number(p);
  const climate = climateOf(p.location, p.settings.careful), covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
  const self = t.wishes === 'self';
  let staple = new Set(); // what the food needs, without the extras: only that can make the plan smaller
  const wishFor = (settings) => {
    p.wishes = self ? selfSufficiency(settings, climate, { covered }).wishes.map(({ crop, area }) => ({ crop, area })) : [];
    staple = new Set(p.wishes.map((w) => w.crop));
    for (const [id, area] of self ? t.extra : t.wishes) {
      const c = fitting(id, climate, covered, p.settings.avoid);
      const same = c && p.wishes.find((w) => w.crop === c.id);
      if (same) same.area += area; else if (c) p.wishes.push({ crop: c.id, area });
    }
  };
  const sun = sunOf?.(p, climate), { share, reserve } = p.settings;
  for (const [i, [r, s]] of LESS.entries()) {
    const now = { share: Math.round(share * s), reserve: Math.round(reserve * r) };
    wishFor({ ...p.settings, ...now }); p.plantings = [];
    const { missing } = suggest(p, climate, { sunOf: sun, from });
    if (!self || i === LESS.length - 1 || !missing.some((m) => staple.has(m.crop) && (m.why === 'space' || m.why === 'rotation'))) return { project: p, missing, ...(i && self ? { less: now } : {}) };
  }
}
