// The garden as SVG markup, in metres. Used on the screen and on paper; t() and names come from the caller.
import { OBJECTS } from '../core/model.js';
import { grid, isActive } from '../plan/schedule.js';
import { FAMILIES } from '../data/families.js';
import { overlaps } from '../core/geom.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n = (v) => +v.toFixed(3);
const ORDER = ['lawn', 'path', 'water', 'compost', 'coop', 'field', 'greenhouse', 'tunnel', 'bed', 'frame', 'building', 'hedge', 'tree'];
export const sorted = (objects) => [...objects].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));

const rect = (w, h, cls, r = 0) => `<rect class="${cls}" x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" rx="${r}"/>`;
function shape(o) {
  const { w, h } = o;
  if (OBJECTS[o.type].round) return `<ellipse class="ob ${o.type}" rx="${n(w / 2)}" ry="${n(h / 2)}"/>${o.type === 'tree' ? `<ellipse class="crown" rx="${n(w * 0.3)}" ry="${n(h * 0.3)}"/><circle class="trunk" r="0.12"/>` : ''}`;
  let s = rect(w, h, `ob ${o.type}${o.raised ? ' raised' : ''}`, o.type === 'bed' ? 0.06 : 0);
  if (o.type === 'greenhouse' || o.type === 'tunnel' || o.type === 'frame') {
    const along = h >= w, L = Math.max(w, h), W = Math.min(w, h), k = Math.max(2, Math.round(L / 0.75));
    let d = '';
    for (let i = 1; i < k; i++) { const at = n(-L / 2 + (L * i) / k); d += along ? `M${n(-W / 2)} ${at}H${n(W / 2)}` : `M${at} ${n(-W / 2)}V${n(W / 2)}`; }
    s += `<path class="glazing" d="${d}${along ? `M0 ${n(-L / 2)}V${n(L / 2)}` : `M${n(-L / 2)} 0H${n(L / 2)}`}"/>`;
  }
  if (o.type === 'building') s += `<path class="ridge" d="${w >= h ? `M${n(-w / 2)} 0H${n(w / 2)}` : `M0 ${n(-h / 2)}V${n(h / 2)}`}"/>`;
  return s;
}

/** Text that shrinks to fit w × h metres; '' when it would become unreadable at k pixels per metre. */
export function fitText(text, x, y, w, h, k, cls = 'lbl') {
  const turn = h > w * 1.6, W = turn ? h : w, H = turn ? w : h;
  const size = Math.min(H * 0.55, (W * 0.94) / Math.max(3, text.length * 0.56), 15 / k, 1.4);
  if (size * k < 8) return '';
  return `<text class="${cls}" x="${n(x)}" y="${n(y)}" font-size="${n(size)}" style="stroke-width:${n(size * 0.22)}"${turn ? ` transform="rotate(-90 ${n(x)} ${n(y)})"` : ''}>${esc(text)}</text>`;
}

/** One planting in the coordinates of its bed (origin in the corner). k: pixels per metre. */
function patch({ p, s }, name, k, selected, ghost) {
  const c = s.crop, color = FAMILIES[c.fam].color, g = grid(p, c), x = g.along === 'x';
  let marks = '';
  const cell = Math.min(c.space[0], c.space[1]) / 100;
  if (!c.rate && cell * k > 5 && g.count <= 600) {
    const L = Math.max(p.w, p.h), W = Math.min(p.w, p.h), r = n(Math.max(0.018, Math.min(0.42 * cell, 1.6)));
    for (let i = 0; i < g.rows; i++) for (let j = 0; j < g.perRow; j++) {
      const a = n((L * (j + 0.5)) / g.perRow), b = n((W * (i + 0.5)) / g.rows);
      marks += `<circle cx="${x ? a : b}" cy="${x ? b : a}" r="${r}"/>`;
    }
  } else {
    const W = Math.min(p.w, p.h), L = Math.max(p.w, p.h), step = Math.max(c.space[1] / 100, W / 40, 6 / k);
    let d = '';
    for (let b = step / 2; b < W; b += step) d += x ? `M0.03 ${n(b)}H${n(L - 0.03)}` : `M${n(b)} 0.03V${n(L - 0.03)}`;
    marks = `<path class="rows" d="${d}"/>`;
  }
  return `<g class="planting${selected ? ' selected' : ''}${ghost ? ' ghost' : ''}" data-id="${esc(p.id)}" style="--c:${color}" transform="translate(${n(p.x)} ${n(p.y)})"><title>${esc(name)}</title>`
    + `<rect class="soil" width="${n(p.w)}" height="${n(p.h)}" rx="0.04"/><g class="marks">${marks}</g>${s.env === 'fleece' ? `<rect class="fleece" width="${n(p.w)}" height="${n(p.h)}"/>` : ''}</g>`;
}
/** The part of a that b leaves free: the largest strip beside it. */
function beside(a, b) {
  if (!overlaps(a, b)) return a;
  const right = a.x + a.w, low = a.y + a.h, cut = (x0, y0, x1, y1) => ({ x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) });
  return [cut(a.x, a.y, b.x, low), cut(b.x + b.w, a.y, right, low), cut(a.x, a.y, right, b.y), cut(a.x, b.y + b.h, right, low)].sort((p, q) => q.w * q.h - p.w * p.h)[0];
}
/** The names, each in the part of its planting that no later one and not the number of the bed covers. */
function names(inside, nameOf, k, code) {
  return `<g class="names" pointer-events="none">${inside.map((x, i) => {
    const r = inside.slice(i + 1).reduce((a, b) => beside(a, b.p), x.p);
    const text = (q) => (q.w > 0.05 && q.h > 0.05 ? fitText(nameOf(x), q.x + q.w / 2, q.y + q.h / 2, q.w, q.h, k) : '');
    return (code && text(beside(r, code))) || text(r);
  }).join('')}</g>`;
}

/**
 * All objects with what grows in them. day: show what is in the beds that day; null: everything of the year.
 * opts: { nameOf(crop), labelOf(type), k, selected, sunOf }
 */
export function planMarkup(project, plan, day, { nameOf, labelOf, k = 40, selected = null, sunOf = null }) {
  const byBed = new Map();
  for (const x of plan) {
    if (day != null && !isActive(x.s, day)) continue;
    if (!byBed.has(x.p.bed)) byBed.set(x.p.bed, []);
    byBed.get(x.p.bed).push(x);
  }
  return sorted(project.objects).map((o) => {
    const inside = (byBed.get(o.id) ?? []).sort((a, b) => b.p.w * b.p.h - a.p.w * a.p.h);
    const full = (x) => nameOf(x.s.crop) + (x.p.variety ? ` · ${x.p.variety}` : '');
    const plants = inside.length ? `<g transform="translate(${n(-o.w / 2)} ${n(-o.h / 2)})">${inside.map((x) => patch(x, full(x), k, x.p.id === selected)).join('')}${names(inside, full, k, o.code && OBJECTS[o.type].plant ? badgeBox(o, k) : null)}</g>` : '';
    const label = o.name || (['building', 'compost', 'lawn', 'coop', 'water'].includes(o.type) || (OBJECTS[o.type].container && !plants) ? labelOf(o.type) : '');
    const sun = sunOf && OBJECTS[o.type].plant ? sunOf(o) : null;
    const text = plants && OBJECTS[o.type].plant ? '' : label && fitText(label, 0, OBJECTS[o.type].container ? (o.y - o.h / 2 < 0.8 ? 1 : -1) * (o.h / 2 + 0.3) : 0, o.w, OBJECTS[o.type].container ? Math.max(0.6, 24 / k) : o.h, k, 'lbl obl');
    return `<g class="object${o.id === selected ? ' selected' : ''}" data-id="${esc(o.id)}" transform="translate(${n(o.x)} ${n(o.y)}) rotate(${n(o.rot || 0)})"><title>${esc([o.code, o.name || labelOf(o.type)].filter(Boolean).join(' · '))}</title>${shape(o)}${plants}${text}`
      + `${sun != null ? `<g class="sun" pointer-events="none"><rect class="s${Math.min(4, Math.floor(sun / 2.5))}" x="${n(-o.w / 2)}" y="${n(-o.h / 2)}" width="${n(o.w)}" height="${n(o.h)}"/>${fitText(`${sun.toFixed(0)} h`, 0, 0, o.w, o.h, k)}</g>` : ''}${o.code && OBJECTS[o.type].plant ? badge(o, k) : ''}</g>`;
  }).join('');
}
/** The place of the number of a bed, in its corner; null when it would be too small to read. */
function badgeBox(o, k) {
  const size = Math.min(11 / k, o.w / (o.code.length * 0.66 + 0.8), o.h * 0.6);
  return size * k < 5 ? null : { x: 0, y: 0, w: size * (o.code.length * 0.66 + 0.7), h: size * 1.35, size };
}
function badge(o, k) {
  const box = badgeBox(o, k);
  if (!box) return '';
  const { w, size } = box;
  return `<g class="code" pointer-events="none" transform="translate(${n(-o.w / 2)} ${n(-o.h / 2)})"><rect width="${n(w)}" height="${n(size * 1.35)}" rx="${n(size * 0.25)}"/><text x="${n(w / 2)}" y="${n(size * 0.7)}" font-size="${n(size)}">${esc(o.code)}</text></g>`;
}
export function northArrow(x, y, size, north) {
  return `<g class="north" transform="translate(${n(x)} ${n(y)}) rotate(${n(north)}) scale(${n(size)})"><path d="M0 -1L0.45 0.7L0 0.35L-0.45 0.7Z"/><text y="-1.15" font-size="0.8">N</text></g>`;
}
