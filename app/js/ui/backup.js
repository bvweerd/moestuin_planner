// Keeping the data: ask the browser not to clear it, remember when a garden was last saved as a file, and all gardens in one file.
// Only this browser holds the gardens (without Google Drive or Nextcloud), so a file is the only thing that survives it.
import { wrap, sortOut, reminderDue, MAX_GARDENS } from '../core/backup.js';
import { normalise } from '../core/model.js';
import { toIso, fromIso, today } from '../core/dates.js';
import { Store, mark } from './store.js';
import { withPhotos, takePhotos } from './photos.js';
import { host, key } from './host.js';
import { t, dayLong } from './i18n.js';
import { $, esc, toast, download } from './dom.js';

const NOTES = key('mp.backup'); // { first, asked, persist: dates; gardens: { id: date of the last file } }
const notes = () => { try { const x = JSON.parse(localStorage.getItem(NOTES)); return { ...x, gardens: { ...x?.gardens } }; } catch { return { gardens: {} }; } };
const note = (change) => { try { localStorage.setItem(NOTES, JSON.stringify({ ...notes(), ...change })); return true; } catch { return false; } };
/** The name of a garden as part of a file name. */
export const slug = (name) => (name || 'moestuin').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();

/** These gardens are in a file of this day; a later file counts. */
export function saved(store, ids, day = today()) {
  const old = notes().gardens, here = new Set(store.all().map((g) => g.id)), now = (id) => toIso(Math.max(day, fromIso(old[id]) ?? day));
  note({ gardens: { ...Object.fromEntries(Object.entries(old).filter(([id]) => here.has(id))), ...Object.fromEntries(ids.map((id) => [id, now(id)])) } });
}
export function lastBackup(id) { const day = fromIso(notes().gardens[id]); return day == null ? t('No backup yet') : t('Last backup: {date}', { date: dayLong(day) }); }

let tried = false;
/** Ask the browser to keep the data. Firefox puts a question to the user: so only after a change, and at most once a month. */
export async function persist() {
  if (host || tried) return;
  tried = true;
  try {
    if (await navigator.storage?.persisted?.() || today() - (fromIso(notes().persist) ?? 0) < 30) return;
    note({ persist: toIso(today()) });
    await navigator.storage?.persist?.();
  } catch { /* not in this browser */ }
}
/** What this browser says about keeping the data. */
export async function promise() {
  const yes = await Promise.resolve(navigator.storage?.persisted?.()).catch(() => false);
  return yes ? t('This browser has promised not to clear your gardens by itself. If you clear the site data or lose this device, everything that is not in a file is still gone.')
    : t('This browser has not promised to keep your gardens: it may clear them by itself when space is short, or after a long time without a visit. Then only a file helps.');
}

/** Is all of it in Google Drive? The photos never are. */
const inDrive = (p) => { const l = Store.link(p.id); return Boolean(l) && l.saved === mark(p) && !p.journal.some((j) => j.photos?.length); };
/** At the start: a word about the backup when there is much to lose and it was long ago. */
export function remind(store, save) {
  if (host) return;
  const n = notes(), p = store.project;
  if (!n.first) note({ first: toIso(today()) });
  if (!p || inDrive(p) || $('#dlg').open || !reminderDue(p, { first: fromIso(n.first), last: fromIso(n.gardens[p.id]), asked: fromIso(n.asked) }, today())) return;
  if (!note({ asked: toIso(today()) })) return; // it would come back at every start
  const last = fromIso(n.gardens[p.id]);
  toast(Store.link(p.id) ? t('Photos, and what you changed after saving to Google Drive, are only in this browser. Save to Google Drive again, or as a file.') : last == null ? t('This garden is only in this browser, and there is no backup yet.') : t('This garden is only in this browser. The last backup is of {date}.', { date: dayLong(last) }), [t('Save as a file'), save], 20000);
}

/** How many photos of a garden are missing in what is saved. */
export const absent = (p, all) => new Set((p.journal ?? []).flatMap((j) => j.photos ?? [])).size - Object.keys(all.photos ?? {}).length;
export const awayText = (n) => (n ? t('Photos that are not in this browser, and so not in it: {n}.', { n }) : '');
const LARGE = 200e6; // a file is read back as one text, and a browser has a limit for that (about 500 MB)
export async function saveAll(store) {
  store.flush();
  const files = [], ids = [], now = toIso(today()); let unread = 0, away = 0, size = 0;
  for (const { id } of store.all()) {
    const p = id === store.project?.id ? store.project : Store.read(id);
    try { normalise(p); } catch { unread++; continue; }
    const all = await withPhotos(p);
    const part = new Blob([JSON.stringify(all)]), last = files.at(-1); away += absent(p, all); ids.push(id);
    if (last && last.length < MAX_GARDENS && size + part.size < LARGE) { last.push(part); size += part.size; } else { files.push([part]); size = part.size; }
  }
  const [head, tail] = wrap(now);
  for (const [i, parts] of files.entries()) download(`moestuin-${now}${files.length > 1 ? `-${i + 1}` : ''}.json`, new Blob([head, ...parts.flatMap((x, k) => (k ? [',', x] : [x])), tail]));
  saved(store, ids);
  toast([files.length > 1 ? t('All gardens together are too large for one file: there are {m} in your downloads. Open them one by one to bring everything back.', { m: files.length }) : t('One file with all gardens is in your downloads. Gardens: {n}.', { n: ids.length }),
    unread ? t('Gardens that cannot be read, and so are not in it: {n}.', { n: unread }) : '', awayText(away)].filter(Boolean).join(' '), null, unread || away || files.length > 1 ? 12000 : 5000);
}
/** Bring back the gardens of such a file, beside what is here. Gives { ok, text }; ok: at least one is here now. */
export async function restoreAll(store, file) {
  store.flush();
  const open = store.project, here = new Set([...store.gardens().map((g) => g.id), ...file.gardens.map((g) => g?.id).filter((id) => typeof id === 'string')]);
  // a garden that is still here but fell off the list: back on it
  const listed = new Set(store.all().map((g) => g.id)), found = [...here].filter((id) => !listed.has(id)).map((id) => { try { return normalise(Store.read(id)); } catch { return null; } }).filter((p) => p && store.add(p));
  const r = sortOut(file, [...here].map((id) => (id === open?.id ? open : Store.read(id))).filter(Boolean), mark), added = r.add.filter((x) => store.add(x.project)), full = r.add.length - added.length;
  let photos = true; // also those of a garden that is here already: the browser may have lost them
  for (const x of [...added, ...r.known]) await takePhotos(x).catch(() => { photos = false; });
  const first = [...added, ...r.known][0]?.project, day = fromIso(file.saved), known = r.known.filter((x) => !found.some((p) => p.id === x.project.id));
  if (day != null && day <= today()) saved(store, [...added, ...r.known].map((x) => x.project.id), day);
  if (!store.project && first) store.open(Store.read(first.id) ?? first);
  const copies = added.filter((x) => r.copied.has(x)).length, line = (n, text) => (n ? text : '');
  return { ok: Boolean(first), text: [line(full, t('The browser storage is full. Gardens that did not fit: {n}.', { n: full })), line(!photos, t('Not all photos could be kept.')),
    line(!first && !full, t('There is no garden in this file that can be read.')), line(added.length + found.length, t('Gardens brought back: {n}.', { n: added.length + found.length })), line(copies, t('Of these, as a copy beside a different version here: {n}.', { n: copies })),
    line(known.length, t('Already here: {n}.', { n: known.length })), line(r.damaged, t('Damaged and left out: {n}.', { n: r.damaged })), line(r.over, t('Only the first {n} gardens of the file were read.', { n: MAX_GARDENS }))].filter(Boolean).join(' ') };
}
/** “Open a file” in a dialog; the dialog stays until the file is open. */
export const openButton = (cls = '') => `<button type="button" class="btn ${cls}" data-open>${esc(t('Open a file'))}</button>`;
export const wireOpen = (f) => f.querySelector('[data-open]')?.addEventListener('click', () => $('#fileOpen').click());
/** A message about a file: in the dialog that is open, because that covers the toast. */
export function say(text, ms) {
  const el = $('#dlg[open] [data-says]');
  if (el) { el.textContent = text; el.hidden = false; } else toast(text, null, ms);
}
