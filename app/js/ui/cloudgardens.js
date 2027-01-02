// The gardens of this browser as plans for common/cloudmenu.js, which keeps each of them in step with a file in Nextcloud, and the
// photos of the diary, which are files beside the garden.
import { cloudMenu } from './common/cloudmenu.js';
import { Store } from './store.js';
import { readPhoto, getPhoto, fetchPhotosWith } from './photos.js';
import { normalise, newId } from '../core/model.js';
import { t } from './i18n.js';
import { $ } from './dom.js';

/** How the files of this app are called in Nextcloud. */
export const FILES = { ext: '.moestuin.json', folder: 'Moestuin', photos: 'moestuin-photos' };
const photosOf = (p) => [...new Set((p.journal ?? []).flatMap((j) => j.photos ?? []))];

export function cloudGardens({ store, goto, newGarden }) {
  const cloud = cloudMenu({
    button: $('#cloud'), ...FILES, hint: () => t('Share the whole folder to share the photos too.'), plans: {
      id: () => store.project?.id ?? null, project: () => store.project, list: () => store.gardens(), read: (id) => Store.read(id),
      keep: () => store.saveNow(), clean: (p) => normalise({ ...p, id: 'x' }), // the id is of this browser, not of the file
      open: (id) => { store.openId(id); goto('garden'); }, add: (p) => { store.open({ ...p, id: newId('g') }); goto('garden'); }, take: (p) => store.take(p),
      link: (id) => Store.link(id), setLink: (id, link) => Store.setLink(id, link),
      busy: () => store.gesture != null || $('#dlg').open, fresh: newGarden,
      // the photos of the file that is left come along, also those that were never shown here
      apart: async () => { for (const id of photosOf(store.project)) await getPhoto(id).catch(() => null); },
      about: (p) => ({ photos: photosOf(p) }),
      async beside(p, link, files, set) {
        let l = link;
        for (const id of photosOf(p)) {
          if (l.photos?.includes(id)) continue;
          const src = await readPhoto(id);
          if (src) { await files.putPhoto(l.path, id, src); l = { ...l, photos: [...l.photos ?? [], id] }; set(l); }
        }
      },
    },
  });
  fetchPhotosWith(async (id) => { const l = cloud.link(store.project?.id); return l && !l.gone ? cloud.cloud.getPhoto(l.path, id) : null; });
  store.on((what) => { if (what === 'change' || what === 'load') cloud.changed(); });
  return cloud;
}
