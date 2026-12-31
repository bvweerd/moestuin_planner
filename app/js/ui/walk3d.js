// Walking through the 3D garden at eye height: drag to look, tap the ground to go there, or the arrow keys (WASD). Houses
// and water stop you; a greenhouse does not, nor does a hedge or fence: nobody draws the gate, and a closed plot could not be entered.
import { contains, clamp } from '../core/geom.js';

const EYE = 1.62, PACE = 1.5, STOPS = new Set(['building', 'water', 'compost', 'coop']);
const KEYS = { ArrowUp: 'on', w: 'on', ArrowDown: 'back', s: 'back', ArrowLeft: 'left', ArrowRight: 'right', a: 'stepLeft', d: 'stepRight' };
/** May somebody stand here? A little room round what is in the way, and not further than some metres from the plot. */
export function free(project, x, y) {
  const { w, h } = project.garden, m = 8;
  return x > -m && y > -m && x < w + m && y < h + m && !project.objects.some((o) => STOPS.has(o.type) && contains({ ...o, w: o.w + 0.6, h: o.h + 0.6 }, { x, y }));
}
/** The next place on the way: straight on, or along what is in the way. */
export function step(project, x, y, dx, dy) {
  if (free(project, x + dx, y + dy) || !free(project, x, y)) return [x + dx, y + dy];
  if (free(project, x + dx, y)) return [x + dx, y];
  if (free(project, x, y + dy)) return [x, y + dy];
  return [x, y];
}

export class Walk {
  constructor(project) { this.keys = new Set(); this.goal = null; this.bob = 0; this.start(project); }
  /** At the edge of the garden, where there is room, with the garden in front. */
  start(project) {
    const { w, h } = project.garden; let best = [w / 2, h + 2];
    for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) if (free(project, w * f, h + 1.6)) { best = [w * f, h + 1.6]; break; }
    [this.x, this.y] = best; this.yaw = Math.atan2(this.x - w / 2, this.y - h / 2); this.pitch = -0.12; this.goal = null;
  }
  key(k, down) { const name = KEYS[k.length === 1 ? k.toLowerCase() : k]; if (!name) return false; if (down) { this.keys.add(name); this.goal = null; } else this.keys.delete(name); return true; }
  look(dx, dy) { this.yaw += dx * 0.0042; this.pitch = clamp(this.pitch + dy * 0.0036, -1.2, 0.9); }
  /** Forward or back, for the buttons and the wheel. */
  go(project, metres) { [this.x, this.y] = step(project, this.x, this.y, -Math.sin(this.yaw) * metres, -Math.cos(this.yaw) * metres); this.goal = null; }
  get busy() { return this.keys.size > 0 || !!this.goal; }
  move(project, dt) {
    const k = this.keys, on = k.has('on') - k.has('back'), side = k.has('stepRight') - k.has('stepLeft'); let dx = 0, dy = 0;
    this.yaw += (k.has('left') - k.has('right')) * dt * 1.5;
    if (on || side) { const l = (PACE * 1.3 * dt) / Math.hypot(on, side), s = Math.sin(this.yaw), c = Math.cos(this.yaw); dx = (-s * on + c * side) * l; dy = (-c * on - s * side) * l; }
    else if (this.goal) {
      const gx = this.goal[0] - this.x, gy = this.goal[1] - this.y, d = Math.hypot(gx, gy);
      if (d < 0.05) this.goal = null; else { const l = Math.min(d, PACE * dt * (d > 6 ? 2.2 : 1.2)); dx = (gx / d) * l; dy = (gy / d) * l; }
    }
    if (!dx && !dy) return;
    const [x, y] = step(project, this.x, this.y, dx, dy);
    if (Math.hypot(x - this.x, y - this.y) < Math.hypot(dx, dy) * 0.05) this.goal = null; // against a wall
    this.x = x; this.y = y; this.bob += dt * 7;
  }
  place(camera) { camera.position.set(this.x, EYE + 0.018 * Math.sin(this.bob), this.y); camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); }
}
