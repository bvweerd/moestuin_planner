// The floor plan editor: draw, move, resize and turn objects; move and resize plantings inside their bed.
// Positions are metres; `view` maps them to the screen: screen = (metre − view.x) × view.k.
import { planMarkup, northArrow } from '../output/plan.js';
import { OBJECTS, newObject, beds } from '../core/model.js';
import { toLocal, toWorld, clamp, snap, round, bounds, contains } from '../core/geom.js';
import { dayOf } from '../core/dates.js';
import { t, L, num } from './i18n.js';

const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const MIN_SIZE = 0.2;

export class Canvas {
  constructor(svg, store, ui) {
    Object.assign(this, { svg, store, ui, view: { x: -1, y: -1, k: 40 }, pointers: new Map(), drag: null });
    svg.addEventListener('pointerdown', (e) => this.down(e));
    svg.addEventListener('pointermove', (e) => this.move(e));
    for (const e of ['pointerup', 'pointercancel']) svg.addEventListener(e, (ev) => this.up(ev));
    svg.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e); }, { passive: false });
    svg.addEventListener('keydown', (e) => this.key(e));
    svg.addEventListener('dblclick', () => { if (this.ui.tool === 'select' && !store.selected) this.fit(); });
    this.size = new ResizeObserver(() => { const r = svg.getBoundingClientRect(); if (r.width) this.resized(r); });
    this.size.observe(svg);
  }
  /** Another size: the whole garden stays in view, or else the same place, with what is selected. */
  resized(r) {
    const v = this.view, s = this.last; this.last = { w: r.width, h: r.height };
    if (!this.fitted || (s && this.home === JSON.stringify(v))) { this.fit(); return; }
    if (s) {
      const sel = this.store.selected && this.store.find(this.store.selected), o = sel && (sel.type ? sel : this.store.find(sel.bed)), old = { x: v.x + s.w / 2 / v.k, y: v.y + s.h / 2 / v.k };
      const inside = o && Math.abs(o.x - old.x) < r.width / 2 / v.k && Math.abs(o.y - old.y) < r.height / 2 / v.k, c = o && !inside ? o : old;
      this.view = { k: v.k, x: c.x - r.width / 2 / v.k, y: c.y - r.height / 2 / v.k };
    }
    this.draw();
  }
  destroy() { this.size.disconnect(); }
  get step() { const p = this.store.project.garden; return Math.max(p.w, p.h) > 40 ? 0.5 : 0.1; }

  fit() {
    const r = this.svg.getBoundingClientRect(), g = this.store.project.garden;
    if (!r.width) return;
    const b = this.store.project.objects.length ? bounds(this.store.project.objects) : { x0: 0, y0: 0, x1: g.w, y1: g.h };
    const x0 = Math.min(0, b.x0), y0 = Math.min(0, b.y0), w = Math.max(g.w, b.x1) - x0, h = Math.max(g.h, b.y1) - y0, m = r.width < 600 ? 22 : 44, low = r.height < 400 ? m : 72; // low: room for the day slider
    const k = Math.min((r.width - 2 * m) / w, (r.height - m - low) / h);
    this.view = { k, x: x0 - (r.width / k - w) / 2, y: y0 - ((r.height - low + m) / k - h) / 2 };
    this.fitted = true; this.home = JSON.stringify(this.view); this.draw();
  }
  zoom(f, e) {
    const r = this.svg.getBoundingClientRect(), v = this.view, sx = e ? e.clientX - r.left : r.width / 2, sy = e ? e.clientY - r.top : r.height / 2;
    const k = clamp(v.k * f, 0.5, 600), x = v.x + sx / v.k, y = v.y + sy / v.k;
    this.view = { k, x: x - sx / k, y: y - sy / k }; this.draw();
  }
  at(e) { const r = this.svg.getBoundingClientRect(); return { x: this.view.x + (e.clientX - r.left) / this.view.k, y: this.view.y + (e.clientY - r.top) / this.view.k }; }

  draw() {
    const r = this.svg.getBoundingClientRect(), { x, y, k } = this.view, p = this.store.project, g = p.garden, a = this.store.a, ui = this.ui;
    if (!r.width) return;
    const W = r.width / k, H = r.height / k, day = ui.wholeYear ? null : dayOf(p.year, ui.doy), px = 1 / k;
    const nameOf = (c) => L(c.name), labelOf = (type) => t(OBJECTS[type].label);
    const steps = [0.1, 0.5, 1, 5, 10, 50, 100], minor = steps.find((s) => s * k >= 9) ?? 500, major = steps.find((s) => s * k >= 45) ?? 500;
    const lines = (s) => { let d = ''; for (let i = 0; i <= g.w + 1e-6; i += s) d += `M${round(i)} 0V${g.h}`; for (let i = 0; i <= g.h + 1e-6; i += s) d += `M0 ${round(i)}H${g.w}`; return d; };
    const bg = p.background, sel = this.store.selected && this.store.find(this.store.selected);
    this.svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    this.svg.setAttribute('class', ui.tool === 'select' ? 'select' : 'drawing');
    this.svg.innerHTML = `<g transform="scale(${k}) translate(${-x} ${-y})">
      <rect class="plot" width="${g.w}" height="${g.h}"/>
      ${bg ? `<image href="${bg.src}" x="${bg.x}" y="${bg.y}" width="${bg.w}" height="${bg.h}" opacity="${bg.opacity ?? 0.5}" preserveAspectRatio="none"/>` : ''}
      ${ui.grid ? `<path class="grid minor" d="${lines(minor)}"/><path class="grid major" d="${lines(major)}"/>` : ''}
      <rect class="plotline" width="${g.w}" height="${g.h}"/>
      ${planMarkup(p, a.plan, day, { nameOf, labelOf, k, selected: this.store.selected, sunOf: ui.sun ? (o) => a.sunOf(o) : null })}
      ${this.draft ? `<rect class="draft" x="${this.draft.x}" y="${this.draft.y}" width="${this.draft.w}" height="${this.draft.h}"/>` : ''}
      ${sel ? this.frame(sel, px) : ''}</g>
      ${this.ruler(r, major)}
      ${northArrow(r.width - 26, r.height - 26, 13, g.north || 0)}`;
  }
  ruler(r, major) {
    const { x, y, k } = this.view, g = this.store.project.garden, len = major * k;
    let s = `<g class="scale" transform="translate(14 ${r.height - 16})"><path d="M0 -5V0H${len}V-5"/><text x="${len / 2}" y="-6">${num(major)} m</text></g>`;
    s += `<text class="edge" x="${clamp((g.w / 2 - x) * k, 40, r.width - 40)}" y="${clamp(-y * k - 6, 14, r.height)}">${num(g.w)} m</text>`;
    const ex = clamp(-x * k - 6, 12, r.width), ey = clamp((g.h / 2 - y) * k, 40, r.height - 40);
    return `${s}<text class="edge" x="${ex}" y="${ey}" transform="rotate(-90 ${ex} ${ey})">${num(g.h)} m</text>`;
  }
  /** Selection frame with handles, for an object or for a planting inside its bed. */
  frame(o, px) {
    const f = this.frameOf(o), touch = matchMedia('(pointer: coarse)').matches ? 11 : 6, r = touch * px;
    const tiny = Math.min(f.w, f.h) / px < 44;
    const hs = HANDLES.map(([i, j], n) => ((i === 0 || j === 0) && tiny ? '' : `<g class="handle" data-handle="${n}" transform="translate(${(i * f.w) / 2} ${(j * f.h) / 2})"><circle class="hit" r="${r * 2}"/><rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="${r / 3}"/></g>`)).join('');
    const dim = `<g class="dims" font-size="${12 * px}"><text y="${f.h / 2 + 22 * px}">${num(o.w, 2)} × ${num(o.h, 2)} m</text></g>`;
    const turn = o.type ? `<g class="handle turn" data-handle="turn"><path d="M0 ${-f.h / 2}V${-f.h / 2 - 24 * px}" stroke-width="${px * 1.5}"/><circle class="hit" cy="${-f.h / 2 - 24 * px}" r="${r * 2}"/><circle cy="${-f.h / 2 - 24 * px}" r="${r}"/></g>` : '';
    return `<g class="frame" transform="translate(${f.x} ${f.y}) rotate(${f.rot || 0})"><rect class="outline" x="${-f.w / 2}" y="${-f.h / 2}" width="${f.w}" height="${f.h}" stroke-width="${2 * px}"/>${turn}${hs}${dim}</g>`;
  }
  /** World position (centre, size, turn) of an object or a planting. */
  frameOf(o) {
    if (o.type) return o;
    const bed = this.store.find(o.bed), c = toWorld(bed, { x: o.x + o.w / 2 - bed.w / 2, y: o.y + o.h / 2 - bed.h / 2 });
    return { ...c, w: o.w, h: o.h, rot: bed.rot };
  }

  down(e) {
    if (e.button === 2) return;
    this.svg.focus({ preventScroll: true });
    this.svg.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) { this.abort(); this.pinch = this.span(); return; }
    if (this.pointers.size > 2) return;
    const p = this.at(e), s = this.store, handle = e.target.closest('[data-handle]')?.dataset.handle;
    if (e.button === 1) { this.drag = { kind: 'pan', view: { ...this.view }, x: e.clientX, y: e.clientY }; return; }
    if (this.ui.tool !== 'select') { this.drag = { kind: 'new', from: this.snapped(p) }; return; }
    const sel = s.selected && s.find(s.selected);
    if (handle != null && sel) { this.drag = { kind: handle === 'turn' ? 'turn' : 'size', o: sel, h: HANDLES[handle], start: structuredClone(sel), f: { ...this.frameOf(sel) }, p }; s.beginGesture(); return; }
    // a planting inside the selected bed, else the object under the pointer
    const plant = e.target.closest('.planting')?.dataset.id, ob = e.target.closest('.object')?.dataset.id;
    const hit = plant && (s.selected === ob || s.selected === plant || s.find(s.selected)?.bed === ob) ? plant : ob;
    this.drag = { kind: 'press', hit, id: hit === s.selected ? hit : null, view: { ...this.view }, x: e.clientX, y: e.clientY, p };
    // drag at once what is already selected; on a mouse also what was not
    if (hit && (hit === s.selected || e.pointerType === 'mouse')) this.drag.id = hit;
  }
  span() { const [a, b] = [...this.pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, view: { ...this.view } }; }
  snapped(p) { return { x: round(snap(p.x, this.step)), y: round(snap(p.y, this.step)) }; }
  abort() { if (this.drag?.moving) this.store.cancelGesture(); this.drag = null; this.draft = null; this.store.gesture = null; }

  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const n = this.span(), o = this.pinch, r = this.svg.getBoundingClientRect(), k = clamp((o.view.k * n.d) / Math.max(1, o.d), 0.5, 600);
      const x = o.view.x + (o.x - r.left) / o.view.k, y = o.view.y + (o.y - r.top) / o.view.k;
      this.view = { k, x: x - (n.x - r.left) / k, y: y - (n.y - r.top) / k };
      this.draw(); return;
    }
    const d = this.drag, s = this.store;
    if (!d) return;
    const p = this.at(e);
    if (d.kind === 'press') {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      if (d.id) {
        if (s.selected !== d.id) s.select(d.id);
        const o = s.find(d.id);
        Object.assign(d, { kind: 'drag', o, start: structuredClone(o), moving: true });
        if (o.type && OBJECTS[o.type].container) d.inside = beds(s.project).filter((b) => contains(o, b)).map((b) => [b, b.x, b.y]);
        s.beginGesture();
      } else d.kind = 'pan';
    }
    if (d.kind === 'pan') { this.view = { ...d.view, x: d.view.x - (e.clientX - d.x) / d.view.k, y: d.view.y - (e.clientY - d.y) / d.view.k }; this.draw(); return; }
    if (d.kind === 'new') { const q = this.snapped(p); this.draft = { x: Math.min(d.from.x, q.x), y: Math.min(d.from.y, q.y), w: Math.abs(q.x - d.from.x), h: Math.abs(q.y - d.from.y) }; this.draw(); return; }
    d.moving = true;
    if (d.kind === 'drag') this.dragTo(d, p); else if (d.kind === 'size') this.sizeTo(d, p, e.shiftKey); else if (d.kind === 'turn') {
      const a = (Math.atan2(p.x - d.o.x, -(p.y - d.o.y)) * 180) / Math.PI;
      d.o.rot = Math.round(e.shiftKey ? a : snap(a, 5)) % 360;
    }
    if (!d.o.type) d.o.pinned = true;
    s.result = null; this.draw();
  }
  dragTo(d, p) {
    const o = d.o, step = this.step;
    if (o.type) {
      // snap the corner, so that edges line up on the grid
      const nx = round(snap(d.start.x - d.start.w / 2 + p.x - d.p.x, step) + o.w / 2), ny = round(snap(d.start.y - d.start.h / 2 + p.y - d.p.y, step) + o.h / 2);
      o.x = nx; o.y = ny;
      for (const [b, x, y] of d.inside ?? []) { b.x = round(x + nx - d.start.x); b.y = round(y + ny - d.start.y); }
      return;
    }
    // a planting may move to another bed
    const s = this.store, home = s.find(d.start.bed), target = beds(s.project).filter((b) => contains(b, p)).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? s.find(o.bed);
    const g = toLocal(home, d.p), q = toLocal(target, p);
    o.bed = target.id;
    o.w = Math.min(d.start.w, target.w); o.h = Math.min(d.start.h, target.h);
    if (target.id !== home.id && (target.w >= target.h) !== (home.w >= home.h)) { o.w = Math.min(d.start.h, target.w); o.h = Math.min(d.start.w, target.h); }
    o.x = round(clamp(snap(q.x + target.w / 2 - (g.x + home.w / 2 - d.start.x), 0.05), 0, target.w - o.w));
    o.y = round(clamp(snap(q.y + target.h / 2 - (g.y + home.h / 2 - d.start.y), 0.05), 0, target.h - o.h));
  }
  sizeTo(d, p, free) {
    const [i, j] = d.h, o = d.o, q = toLocal(d.f, p), step = free ? 0.01 : o.type ? this.step : 0.05;
    let x0 = -d.f.w / 2, x1 = d.f.w / 2, y0 = -d.f.h / 2, y1 = d.f.h / 2;
    if (i < 0) x0 = Math.min(x1 - snap(x1 - q.x, step), x1 - MIN_SIZE); if (i > 0) x1 = Math.max(x0 + snap(q.x - x0, step), x0 + MIN_SIZE);
    if (j < 0) y0 = Math.min(y1 - snap(y1 - q.y, step), y1 - MIN_SIZE); if (j > 0) y1 = Math.max(y0 + snap(q.y - y0, step), y0 + MIN_SIZE);
    if (o.type) {
      const c = toWorld(d.f, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
      Object.assign(o, { x: round(c.x), y: round(c.y), w: round(x1 - x0), h: round(y1 - y0) });
    } else {
      const bed = this.store.find(o.bed), cx = d.start.x + d.f.w / 2, cy = d.start.y + d.f.h / 2;
      const a = clamp(cx + x0, 0, bed.w - 0.05), b = clamp(cx + x1, 0.05, bed.w), c = clamp(cy + y0, 0, bed.h - 0.05), e = clamp(cy + y1, 0.05, bed.h);
      Object.assign(o, { x: round(a), y: round(c), w: round(b - a), h: round(e - c) });
    }
  }

  up(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pinch) { if (!this.pointers.size) this.pinch = null; return; }
    const d = this.drag, s = this.store;
    this.drag = null;
    if (!d) return;
    if (e.type === 'pointercancel') { this.drag = d; this.abort(); this.draw(); return; }
    if (d.kind === 'press') { s.select(d.hit ?? null); return; }
    if (d.kind === 'new') {
      const type = this.ui.tool, b = this.draft, def = OBJECTS[type];
      this.draft = null;
      // a click puts down the usual size; a drag draws it
      const o = b && b.w >= MIN_SIZE && b.h >= MIN_SIZE ? newObject(type, b.x + b.w / 2, b.y + b.h / 2, { w: round(b.w), h: round(b.h) }) : newObject(type, d.from.x + def.w / 2, d.from.y + def.h / 2);
      s.commit((p) => p.objects.push(o));
      if (!e.shiftKey) this.ui.setTool('select');
      s.select(o.id); return;
    }
    if (d.moving && d.kind !== 'pan') { if (d.o.type) this.shrink(d.o); s.endGesture(); s.emit('select'); } else s.gesture = null;
  }
  /** Plantings stay inside a bed that became smaller. */
  shrink(bed) {
    for (const p of this.store.project.plantings) if (p.bed === bed.id) { p.w = Math.min(p.w, bed.w); p.h = Math.min(p.h, bed.h); p.x = round(clamp(p.x, 0, bed.w - p.w)); p.y = round(clamp(p.y, 0, bed.h - p.h)); }
  }

  key(e) {
    const s = this.store, o = s.selected && s.find(s.selected);
    if (e.key === 'Escape') { this.ui.setTool('select'); s.select(null); return; }
    if (e.key === '+' || e.key === '=') return this.zoom(1.25);
    if (e.key === '-') return this.zoom(0.8);
    if (e.key === '0') return this.fit();
    if (!o || e.ctrlKey || e.metaKey || e.altKey) return undefined;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const by = e.shiftKey ? 1 : o.type ? this.step : 0.05, bed = o.type ? null : s.find(o.bed);
      s.commit(() => { o.x = round(o.x + dir[0] * by); o.y = round(o.y + dir[1] * by); if (bed) { o.x = clamp(o.x, 0, bed.w - o.w); o.y = clamp(o.y, 0, bed.h - o.h); o.pinned = true; } });
    }
    return undefined;
  }
}
