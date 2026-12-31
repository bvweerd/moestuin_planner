// Tables for a spreadsheet: the plantings, jobs, harvest, shopping and diary, one CSV file each.
import { csv } from '../output/csv.js';
import { T } from '../core/text.js';
import { CROP } from '../data/crops.js';
import { toIso } from '../core/dates.js';
import { plantCount, expectedKg } from '../plan/schedule.js';
import { t, L, language } from './i18n.js';
import { esc, dialog, options, download, toast, bedName } from './dom.js';
import { taskTitle } from './tasks.js';
import { LOG } from './diary.js';
import { slug } from './backup.js';

const day = (d) => (d == null ? null : toIso(d)), round = (v) => (v == null ? null : +v.toFixed(2)), kg = (text) => `${text} (kg)`;
const named = (r) => `${L(r.crop.name)}${r.variety ? ` ${r.variety}` : ''}`;
/** Each table: its name and, from the project and its analysis, the rows with the heads first. */
export const TABLES = {
  plantings: [T('Plantings'), (p, a) => [[t('Bed'), t('Crop'), t('Variety'), t('Sow indoors'), t('In the bed'), t('First harvest'), t('Bed free'), 'm²', t('Plants'), kg(t('Expected'))],
    ...a.plan.map(({ p: q, s }) => [bedName(p, q.bed), L(s.crop.name), q.variety, day(s.sow), day(s.from), day(s.harvest), s.crop.perennial && !q.until ? null : day(s.to), round(q.w * q.h), plantCount(q, s.crop), s.crop.yield ? round(expectedKg(q, s, p.year)) : null])]],
  jobs: [T('Jobs'), (p, a) => [[t('Date'), t('Job'), t('Bed'), t('Done on')],
    ...[...a.tasks].sort((x, y) => x.day - y.day).map((x) => [day(x.day), taskTitle(x), bedName(p, x.p?.bed ?? x.own?.bed), day(x.done)])]],
  harvest: [T('Harvest and surplus'), (p, a) => [[t('Crop'), kg(t('Expected')), kg(t('Weighed')), kg(t('Surplus'))],
    ...a.harvest.filter((r) => r.expected > 0 || r.weighed > 0).map((r) => [L(r.crop.name), round(r.expected), round(r.weighed), round(r.surplus)])]],
  shopping: [T('Shopping'), (p, { shopping: s }) => [[t('Item'), t('Amount'), t('Unit'), t('Bought'), t('Paid')],
    ...s.seeds.map((r) => [named(r), r.amount, r.plants ? t('plants or sets') : r.grams ? 'g' : t('seeds'), r.stock === 'good' && !r.bought ? t('In the seed box') : bought(r), r.mine?.paid]),
    ...s.materials.map((m) => [t(m.text), m.amount, t(m.unit), bought(m), m.mine?.paid])]],
  diary: [T('Diary'), (p) => [[t('Date'), t('Kind'), t('Crop'), t('Bed'), 'kg', t('Count'), t('Litres'), t('Note')],
    ...[...p.journal].sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id)).map((j) => [j.date, t(LOG[j.type][1]), j.crop ? L(CROP.get(j.crop).name) : null, j.bed ? bedName(p, j.bed) : null, j.kg, j.n, j.litres, j.text])]],
};
const bought = (r) => (r.bought ? t('yes') : r.more ? t('partly') : t('no'));

export async function exportTable({ project: p, a }) {
  const all = Object.fromEntries(Object.entries(TABLES).map(([k, [title, rows]]) => [k, { title: t(title), rows: rows(p, a) }]));
  const r = await dialog(`<h2>${esc(t('Export to a spreadsheet'))}</h2><div class="field"><label for="table">${esc(t('Table'))}</label><select id="table" name="table">${options(Object.entries(all).map(([k, x]) => [k, `${x.title} (${x.rows.length - 1})`]))}</select></div>
    <p class="hint">${esc(t('A CSV file for {year}, with numbers written as a spreadsheet in the language of this app expects. The diary holds all years. It is not a backup: use “Save as a file” for that.', { year: p.year }))}</p>
    <div class="buttons"><button class="btn" value="">${esc(t('Cancel'))}</button><button class="btn primary" value="ok">${esc(t('Download'))}</button></div>`);
  const x = r?.action === 'ok' && all[r.data.table];
  if (!x) return;
  if (x.rows.length < 2) { toast(t('There is nothing in this table yet.')); return; }
  download(`${slug(p.name)}-${p.year}-${slug(x.title)}.csv`, csv(x.rows, language()), 'text/csv;charset=utf-8');
  toast(t('Saved as a file in your downloads.'));
}
