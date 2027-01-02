// Editor state: the gardens in this browser, the open one, undo and redo, autosave and share links.
// Every change goes through commit(), so that it can be undone and is saved.
import { normalise, clone, forLink, newId, number } from '../core/model.js';
import { useOwnCrops } from '../data/crops.js';
import { key } from './common/host.js';
import { encodeLink, decodeLink } from './common/share.js';
import { analyse } from '../analysis/index.js';

const INDEX = key('mp.gardens'), CURRENT = key('mp.current'), DOC = key('mp.garden.'), LINK = key('mp.file.');
const MAX_HISTORY = 80;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

/** A short fingerprint of a garden, to see whether it was changed since the last save. */
export function mark(project) {
  const s = JSON.stringify(normalise({ ...project, id: 'x' }));
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; a |= 0; b |= 0; }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

export class Store {
  #project = null;
  constructor() { this.undoStack = []; this.redoStack = []; this.selected = null; this.listeners = new Set(); this.timer = null; this.failed = false; this.result = null; }
  /** The open garden; the catalogue holds its own crops as long as it is open. */
  get project() { return this.#project; }
  set project(p) { this.#project = p; useOwnCrops(p?.crops); }
  on(fn) { this.listeners.add(fn); }
  emit(what) { for (const fn of this.listeners) fn(what); }

  /** The analysis of the current plan; recalculated only after a change. */
  get a() { return (this.result ??= analyse(this.project)); }

  gardens() { return (read(INDEX) ?? []).filter((g) => g && typeof g.id === 'string'); }
  open(project) {
    this.flush();
    this.project = normalise(project); this.undoStack = []; this.redoStack = []; this.selected = null; this.result = null;
    this.saveNow(); this.emit('load');
  }
  openId(id) { const p = read(DOC + id); if (p) this.open(p); return !!p; }
  static restore() { try { const id = localStorage.getItem(CURRENT); return id ? read(DOC + id) : null; } catch { return null; } }
  /** Put a garden beside the others without opening it. False when the storage is full: then nothing of it is left behind. */
  add(p) {
    try { localStorage.setItem(DOC + p.id, JSON.stringify(p)); } catch { return false; }
    try { localStorage.setItem(INDEX, JSON.stringify([...this.gardens().filter((g) => g.id !== p.id), { id: p.id, name: p.name }])); return true; } catch { localStorage.removeItem(DOC + p.id); return false; }
  }
  /** Every garden there is: the open one first, also when it could not be saved. */
  all() { const p = this.project; return p ? [{ id: p.id, name: p.name }, ...this.gardens().filter((g) => g.id !== p.id)] : this.gardens(); }
  remove(id) {
    localStorage.removeItem(DOC + id); localStorage.removeItem(LINK + id);
    localStorage.setItem(INDEX, JSON.stringify(this.gardens().filter((g) => g.id !== id)));
  }

  commit(fn) {
    const before = JSON.stringify(this.project), res = fn(this.project);
    number(this.project);
    this.record(before);
    return res;
  }
  record(before) {
    if (before === JSON.stringify(this.project)) return;
    this.undoStack.push(before);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = []; this.touched();
  }
  touched() { useOwnCrops(this.project.crops); this.result = null; this.save(); this.emit('change'); }
  beginGesture() { this.gesture = JSON.stringify(this.project); }
  endGesture() { const b = this.gesture; this.gesture = null; if (b != null) this.record(b); }
  cancelGesture() { if (this.gesture != null) { this.project = JSON.parse(this.gesture); this.gesture = null; this.result = null; this.emit('change'); } }

  undo() { this.swap(this.undoStack, this.redoStack); }
  redo() { this.swap(this.redoStack, this.undoStack); }
  swap(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(this.project));
    this.project = JSON.parse(from.pop());
    if (this.selected && !this.find(this.selected)) this.selected = null;
    this.touched();
  }
  find(id) { return this.project.objects.find((o) => o.id === id) ?? this.project.plantings.find((p) => p.id === id) ?? null; }
  select(id) { this.selected = id; this.emit('select'); }

  /** The same garden was changed in another tab: take that over, or the last tab to save would undo the other. */
  elsewhere(key, value) {
    if (!this.project || key !== DOC + this.project.id || !value || this.gesture != null) return;
    try { this.take(JSON.parse(value)); } catch { /* damaged: keep ours */ }
  }
  /** Another version of the open garden (another tab, Nextcloud) comes in its place. */
  take(project) {
    this.project = normalise({ ...project, id: this.project.id });
    clearTimeout(this.timer); this.timer = null; this.undoStack = []; this.redoStack = []; this.result = null;
    if (this.selected && !this.find(this.selected)) this.selected = null;
    this.emit('load');
  }
  /** Which file in Nextcloud belongs to a garden: { id, rev, name, saved … }. Not in the project itself. */
  static link(id) { return read(LINK + id); }
  static setLink(id, link) { if (link) localStorage.setItem(LINK + id, JSON.stringify(link)); else localStorage.removeItem(LINK + id); }
  static read(id) { return read(DOC + id); }

  save() { clearTimeout(this.timer); this.timer = setTimeout(() => this.saveNow(), 300); }
  flush() { if (this.timer) this.saveNow(); }
  saveNow() {
    clearTimeout(this.timer); this.timer = null;
    const p = this.project;
    if (!p) return;
    try {
      localStorage.setItem(DOC + p.id, JSON.stringify(p));
      localStorage.setItem(INDEX, JSON.stringify([{ id: p.id, name: p.name }, ...this.gardens().filter((g) => g.id !== p.id)]));
      localStorage.setItem(CURRENT, p.id);
      this.failed = false;
    } catch { if (!this.failed) { this.failed = true; this.emit('save-failed'); } }
  }
}

// --- share links: the plan in the address after # (common/share.js) --------------------------------------------------------
export const encodeShare = (project) => encodeLink(forLink(project));
export const decodeShare = async (s) => ({ ...await decodeLink(s), id: newId('g') });
