// Optional forecast (settings.weather, off by default): sends only the position of the chosen weather station,
// rounded to 0.1°, to Open-Meteo. Nothing about the user or the garden goes along.
import { key } from './common/host.js';
import { fromIso, today } from '../core/dates.js';

const KEY = key('mp.weather'), HOURS = 3;
export async function forecast(station, fresh = false) {
  const at = `${station.lat.toFixed(1)},${station.lon.toFixed(1)}`;
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (!fresh && c?.at === at && Date.now() - c.time < HOURS * 36e5) return shape(c.data); } catch { /* no cache */ }
  const [lat, lon] = at.split(',');
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&past_days=7&forecast_days=7&timezone=auto`, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(String(r.status));
  const data = await r.json();
  const out = shape(data);
  try { localStorage.setItem(KEY, JSON.stringify({ at, time: Date.now(), data })); } catch { /* full */ }
  return out;
}
function shape({ daily: d }) {
  const all = d.time.map((x, i) => ({ day: fromIso(x), max: Number(d.temperature_2m_max[i]), min: Number(d.temperature_2m_min[i]), rain: Number(d.precipitation_sum[i]) || 0 })).filter((x) => x.day != null && Number.isFinite(x.min));
  const now = today();
  return { days: all.filter((x) => x.day >= now), rain: all.filter((x) => x.day < now && x.day >= now - 7).reduce((s, x) => s + x.rain, 0) };
}
