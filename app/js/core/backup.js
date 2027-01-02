// One file with all gardens: how it looks, and what to do with each garden when it comes back. Nothing is overwritten.
import { normalise, newId } from './model.js';
import { fromIso } from './dates.js';

const FORMAT = 'moestuin-gardens';
export const MAX_GARDENS = 200;
/** Before and after the gardens in the file: they are written one by one, because with photos they can be large. */
export const wrap = (saved) => [`{"format":"${FORMAT}","version":1,"saved":"${saved}","gardens":[`, ']}'];
export const isBackup = (v) => v?.format === FORMAT && Array.isArray(v.gardens);

/** The name of a garden that comes in beside another version of it. */
const beside = (name, saved) => { const s = `(${fromIso(saved) == null ? '2' : saved})`; return name ? `${name.slice(0, 119 - s.length)} ${s}` : s; };
/**
 * What of the file has to come in: { add: [{ project, photos }], known: [the same, already here], copied: Set of those in add, damaged, over }.
 * here: the gardens in this browser; mark: the fingerprint of a garden (ui/store.js). A garden that is here and differs becomes a copy
 * with an id and a name of its own, unless that copy came in before.
 */
export function sortOut(file, here, mark) {
  const print = (p) => { try { return mark(p); } catch { return Symbol('damaged'); } }; // like nothing else, but its id is taken
  const ids = new Map(here.map((p) => [p.id, print(p)])), marks = new Set(ids.values()), out = { add: [], known: [], copied: new Set(), damaged: 0, over: Math.max(0, file.gardens.length - MAX_GARDENS) };
  for (const raw of file.gardens.slice(0, MAX_GARDENS)) {
    let project, copied = false;
    try { project = normalise(raw); } catch { out.damaged++; continue; }
    if (ids.has(project.id)) {
      const copy = { ...project, id: newId('g'), name: beside(project.name, file.saved) };
      if (marks.has(mark(project)) || marks.has(mark(copy))) { out.known.push({ project, photos: raw.photos }); continue; }
      project = copy; copied = true;
    }
    const x = { project, photos: raw.photos }, m = mark(project);
    ids.set(project.id, m); marks.add(m); out.add.push(x); if (copied) out.copied.add(x);
  }
  return out;
}

const PAUSE = 60, SIZE = 10;
/** Is it time to remind of a backup? Days: the first use, the last backup of this garden and the last reminder; null when never. */
export const reminderDue = (project, { first, last, asked }, day) => project.journal.length + Object.keys(project.done).length >= SIZE && day - Math.max(last ?? first ?? day, asked ?? 0) > PAUSE;
