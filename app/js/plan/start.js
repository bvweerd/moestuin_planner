// Build a project from a template, adapted to the place: crops that do not ripen there are replaced or left out.
import { TEMPLATES } from '../data/templates.js';
import { newProject, newObject } from '../core/model.js';
import { climateOf } from './climate.js';
import { suggest } from './suggest.js';
import { selfSufficiency, fitting } from './needs.js';

export function fromTemplate(key, over = {}, sunOf) {
  const t = TEMPLATES[key], p = newProject({ ...over, garden: { ...t.garden, north: over.garden?.north ?? 0 }, settings: { ...(t.share ? { share: t.share } : {}), ...over.settings } });
  p.objects = t.objects.map(([type, x, y, w, h, extra = {}]) => newObject(type, x + w / 2, y + h / 2, { w, h, ...extra }));
  const climate = climateOf(p.location, p.settings.careful), covered = p.objects.some((o) => o.type === 'greenhouse' || o.type === 'tunnel');
  if (t.wishes === 'self') p.wishes = selfSufficiency(p.settings, climate, { covered }).wishes.map(({ crop, area }) => ({ crop, area }));
  else for (const [id, area] of t.wishes) {
    const c = fitting(id, climate, covered);
    const same = c && p.wishes.find((w) => w.crop === c.id);
    if (same) same.area += area; else if (c) p.wishes.push({ crop: c.id, area });
  }
  const { missing } = suggest(p, climate, { sunOf: sunOf?.(p, climate) });
  return { project: p, missing };
}
