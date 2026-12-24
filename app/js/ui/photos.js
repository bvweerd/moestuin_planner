// Photos of the diary. They live in IndexedDB of this browser, not in the project: that has to fit in localStorage. The
// diary entry holds their ids; a saved file takes the photos along, a share link and Google Drive do not.
// In Nextcloud they are files beside the garden (cloud.js).
import { key } from './host.js';

const DAY = 864e5, SIZE = 1280, IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, ID = /^[\w-]{1,60}$/;
let db = null;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open(key('moestuin'), 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
}));
async function run(mode, fn) {
  const tx = (await open()).transaction('photos', mode), q = fn(tx.objectStore('photos'));
  return new Promise((ok, no) => { tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error); });
}
/** A photo that is in this browser. */
export const readPhoto = async (id) => (await run('readonly', (s) => s.get(id)))?.src ?? null;
let elsewhere = null;
/** Where to look for a photo that is not in this browser (Nextcloud). */
export const fetchPhotosWith = (fn) => { elsewhere = fn; };
export async function getPhoto(id) {
  const here = await readPhoto(id).catch(() => null);
  if (here || !elsewhere || !ID.test(id)) return here;
  const src = await elsewhere(id);
  if (!src || !IMAGE.test(src)) return null;
  await put(id, src).catch(() => {});
  return src;
}
const put = (id, src) => run('readwrite', (s) => s.put({ id, src, time: Date.now() }));

/** Make a picture smaller and keep it; gives its id. Throws when it is not a picture. */
export async function addPhoto(file, id) {
  const img = await createImageBitmap(file), f = Math.min(1, SIZE / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * f)); c.height = Math.max(1, Math.round(img.height * f));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  await put(id, c.toDataURL('image/jpeg', 0.78));
  return id;
}
const idsOf = (project) => (project.journal ?? []).flatMap((j) => j.photos ?? []);
/** The project with its photos, for a file. */
export async function withPhotos(project) {
  const photos = {};
  for (const id of idsOf(project)) { const src = await getPhoto(id).catch(() => null); if (src) photos[id] = src; }
  return Object.keys(photos).length ? { ...project, photos } : project;
}
/** Keep the photos that came with a file; never over one that is already here. */
export async function takePhotos({ photos }) {
  if (!photos || typeof photos !== 'object') return;
  for (const [id, src] of Object.entries(photos).slice(0, 5000)) if (ID.test(id) && typeof src === 'string' && IMAGE.test(src) && !(await readPhoto(id))) await put(id, src);
}
/** Remove photos that no garden uses any more; those of the last day stay, for undo and for another tab. */
export async function tidy(projects) {
  const used = new Set(projects.flatMap(idsOf)), all = await run('readonly', (s) => s.getAll());
  for (const x of all) if (!used.has(x.id) && x.time < Date.now() - DAY) await run('readwrite', (s) => s.delete(x.id));
}
/** Fill the <img data-photo> of a screen. */
export async function showPhotos(root, away) {
  for (const img of root.querySelectorAll('img[data-photo]')) {
    const src = await getPhoto(img.dataset.photo).catch(() => null);
    if (src) img.src = src; else img.replaceWith(Object.assign(document.createElement('small'), { textContent: away }));
  }
}
