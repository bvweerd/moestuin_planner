// In Nextcloud: every garden is a file, saved by itself a moment after each change. The copy in the browser stays, so work
// goes on without a network. When somebody else saved too, nothing is overwritten: the user chooses.
//
// The link of a garden (Store.link): { id, path, rev, name, saved, photos, readonly, gone }. saved: fingerprint of what is in the
// file; name: the file name that this app gave, which follows the name of the garden.
import { Cloud, fileName, nameOf, EXT } from './cloud.js';
import { withKey, inPhone } from './common/direct.js';
import { Store, mark } from './store.js';
import { host } from './host.js';
import { readPhoto, fetchPhotosWith } from './photos.js';
import { normalise, newId } from '../core/model.js';
import { t, dayLong } from './i18n.js';
import { fromIso } from '../core/dates.js';
import { $, esc, dialog, toast } from './dom.js';

const WAIT = 2000, LOOK = 30000;
export async function cloudMenu({ store, goto, newGarden }) {
  const cloud = new (withKey(Cloud, host))(host), b = $('#cloud');
  let state = 'saving', chain = Promise.resolve(), timer = null, wait = WAIT, asked = null, told = null;
  const TEXT = { saved: () => t('Saved'), saving: () => t('Saving…'), offline: () => t('Not saved yet'), conflict: () => t('Choose a version'), readonly: () => t('Read only'), gone: () => t('File is gone') };
  const show = (s) => { state = s; b.innerHTML = `☁ <span>${esc(TEXT[s]())}</span>`; b.setAttribute('aria-label', TEXT[s]()); b.dataset.state = s; };
  const link = (id) => Store.link(id), current = () => store.project?.id;
  const busy = () => store.gesture != null || $('#dlg').open;
  const dirty = (p, l) => !l || mark(p) !== l.saved;
  /** One thing at a time, also with a slow server. */
  const queue = (fn) => { const r = chain.then(fn); chain = r.catch(() => {}); return r; };

  /** A file in the browser: in the place of the garden it belongs to when that has no changes, else beside it. */
  function put(meta, project, rev) {
    normalise(project); // throws on a file that is not a garden
    const known = store.gardens().find((g) => link(g.id)?.id === meta.id);
    if (known && known.id !== current()) store.openId(known.id);
    const old = known && link(known.id);
    if (old && !dirty(store.project, old)) { store.take(project); store.saveNow(); } else {
      if (known) Store.setLink(known.id, null); // mine goes on as a garden, and so as a file, of its own
      store.open({ ...project, id: newId('g') });
    }
    const file = nameOf(meta.path), follows = file === fileName(project.name); // else renamed in Files: that name stays
    Store.setLink(current(), { id: meta.id, path: meta.path, rev, name: follows ? file : old?.name ?? null, asked: follows ? file : old?.asked ?? null, saved: mark(store.project), photos: project.journal?.flatMap((j) => j.photos ?? []) ?? [], readonly: !meta.writable });
    show(meta.writable ? 'saved' : 'readonly');
  }
  async function open(meta) { const x = await cloud.read(meta.path); put(meta, x.project, x.rev); }

  /** Bring one garden to its file. Gives what became of it. */
  async function sync(gid) {
    const p = gid === current() ? JSON.parse(JSON.stringify(store.project)) : Store.read(gid);
    if (!p) return 'saved';
    let l = link(gid);
    if (l?.gone) return 'gone';
    if (l?.readonly) return 'readonly';
    const name = fileName(p.name), text = mark(p);
    if (!l) {
      const m = await cloud.create(name, p);
      l = { id: m.id, path: m.path, rev: m.rev, name: nameOf(m.path), asked: name, saved: text, photos: [] };
    } else if (text !== l.saved) {
      let rev = await cloud.write(l.path, p, l.rev);
      if (!rev) {
        const m = await cloud.find(l);
        if (!m) { Store.setLink(gid, { ...l, gone: true }); return 'gone'; }
        l = { ...l, path: m.path, name: nameOf(m.path) === l.name ? l.name : null }; // renamed in Files: that name stays
        if (m.rev !== l.rev) { Store.setLink(gid, l); return 'conflict'; }
        rev = await cloud.write(l.path, p, l.rev);
        if (!rev) return 'conflict';
      }
      l = { ...l, rev, saved: text };
    }
    Store.setLink(gid, l); // the garden is safe; what follows can wait for the next time
    if (l.name && l.asked !== name) { const path = await cloud.rename(l.path, name); l = { ...l, path, name: nameOf(path), asked: name }; Store.setLink(gid, l); }
    for (const id of new Set(p.journal.flatMap((j) => j.photos ?? []))) {
      if (l.photos.includes(id)) continue;
      const src = await readPhoto(id);
      if (src) { await cloud.putPhoto(l.path, id, src); l = { ...l, photos: [...l.photos, id] }; Store.setLink(gid, l); }
    }
    return 'saved';
  }
  /** The same, when the server may refuse it: that is about this garden, and not about the one that is open. */
  async function save(gid) {
    try { return await sync(gid); } catch (e) {
      if (e.status !== 403) throw e;
      if (link(gid)) { Store.setLink(gid, { ...link(gid), readonly: true }); return 'readonly'; }
      if (gid === current()) throw e;
      return 'offline'; // no file yet, and none may be made: said when that garden is open
    }
  }
  async function guard(fn) {
    try { return await fn(); } catch (e) {
      show('offline');
      if (!(e.status < 500) || e.status === 423) { wait = Math.min(wait * 2, LOOK); soon(wait); } // busy or away for a moment: again after 4, 8, 16 … seconds
      const text = e.status === 401 || e.status === 412 ? t('Nextcloud wants you to log in again. Your garden is safe in this browser; load the page again.') : e.status === 507 ? t('Your Nextcloud is full. Your garden is safe in this browser.') : e.status ? t('Nextcloud does not work now ({error}). Your garden is safe in this browser.', { error: e.message }) : null;
      if (text && told !== text) { told = text; toast(text); }
      return null;
    }
  }
  /** Save all that is not in Nextcloud yet; the open garden first. */
  const saveAll = () => queue(() => guard(async () => {
    clearTimeout(timer); timer = null;
    const now = current();
    if (now) {
      const s = await save(now);
      if (now === current()) show(s === 'saved' && dirty(store.project, link(now)) ? 'saving' : s);
      if (s === 'conflict' && asked !== link(now)?.rev) await choose();
    }
    for (const g of store.gardens()) if (g.id !== current()) await save(g.id); // a conflict there waits until it is opened
    told = null; wait = WAIT;
  }));
  const soon = (ms = WAIT) => { clearTimeout(timer); timer = setTimeout(saveAll, ms); };

  /** Somebody else saved the open garden. */
  async function choose() {
    const gid = current(), l = link(gid);
    if (busy()) { soon(); return; }
    const m = await cloud.find(l);
    if (!m || gid !== current()) return;
    const x = await cloud.read(m.path);
    if (!dirty(store.project, l)) { put(m, x.project, x.rev); toast(t('Updated from Nextcloud: somebody else saved this garden.')); return; }
    if (mark(x.project) === mark(store.project)) { Store.setLink(gid, { ...l, path: m.path, rev: x.rev, saved: mark(store.project) }); show('saved'); return; }
    asked = l.rev;
    const a = await dialog(`<h2>${esc(t('This garden was saved somewhere else too'))}</h2><p>${esc(t('The file in Nextcloud was changed after you opened it, by somebody else or on another device. Nothing is overwritten: what do you want to do?'))}</p>
      <div class="buttons"><button class="btn" value="">${esc(t('Later'))}</button><button class="btn" value="new">${esc(t('Go on with mine as a new file'))}</button><button class="btn primary" value="theirs">${esc(t('Open the other one, keep mine beside it'))}</button></div>`);
    if (gid !== current()) return;
    if (a?.action === 'new') { Store.setLink(gid, null); soon(); }
    if (a?.action === 'theirs') { put(m, x.project, x.rev); goto('garden'); soon(); }
  }
  /** Is there a newer version of the open garden? */
  const look = () => queue(async () => {
    const gid = current(), l = gid && link(gid);
    if (!l || l.gone || document.hidden || busy()) return;
    const m = await cloud.meta(l.path);
    if (gid !== current() || busy()) return;
    if (m?.id === l.id && m.rev === l.rev) return;
    if (m?.id === l.id) { if (l.readonly) await open(m); else if (asked !== l.rev) await choose(); return; }
    const moved = await cloud.find(l);
    Store.setLink(gid, moved ? { ...l, path: moved.path, name: nameOf(moved.path) === l.name ? l.name : null } : { ...l, gone: true });
    if (!moved) show('gone');
  }).catch(() => {});

  /** Open a file of the list; what is changed here is kept. */
  async function pick(f) {
    const known = store.gardens().find((g) => link(g.id)?.id === f.id);
    await queue(() => guard(async () => {
      if (known) { store.openId(known.id); goto('garden'); if (f.rev !== link(known.id).rev) await choose(); return; }
      try { await open(f); goto('garden'); } catch (e) { if (e.status) throw e; toast(t('This file is not a garden plan.')); }
    }));
  }

  async function menu() {
    store.saveNow();
    const l = link(current());
    let files = null;
    try { files = await cloud.list(); } catch { /* no network: the gardens in this browser */ }
    const when = (f) => dayLong(fromIso(new Date(f.time).toISOString().slice(0, 10)));
    const rows = files ? files.map((f) => `<li><button class="link" value="file:${esc(f.id)}"><b>${esc(nameOf(f.path).slice(0, -EXT.length))}</b></button> ${f.id === l?.id && !l.gone ? `<span class="pill l-good">${esc(t('open'))}</span>` : ''}<small class="muted">${esc(when(f))}${f.owner ? ` · ${esc(t('from {who}', { who: f.owner }))}` : ''}${f.writable ? '' : ` · ${esc(t('Read only'))}`}</small></li>`)
      : store.gardens().map((g) => `<li><button class="link" value="local:${esc(g.id)}"><b>${esc(g.name || t('Garden'))}</b></button></li>`);
    const note = { offline: t('Not everything is in Nextcloud yet. It is kept in this browser and goes along as soon as there is a connection.'), conflict: t('This garden was saved somewhere else too'), readonly: t('You may look at this garden but not change the file. Your changes stay in this browser only.'), gone: t('The file of this garden is not in Nextcloud any more. The garden itself is still in this browser.') }[state];
    const r = await dialog(`<h2>${esc(t('My gardens'))}</h2>${note ? `<p class="msg warn"><b aria-hidden="true">!</b> ${esc(note)}</p>` : ''}<ul class="log">${rows.join('')}</ul>
      <p class="hint">${esc(t('Every garden is a file in Nextcloud and is saved by itself. To share or delete one, or to go back to an older version, use Files. Share the whole folder to share the photos too.'))}</p>
      <div class="buttons">${state === 'gone' || state === 'readonly' ? `<button class="btn" value="again">${esc(t('Save as a file of my own'))}</button>` : ''}${state === 'conflict' ? `<button class="btn" value="choose">${esc(t('Choose a version'))}</button>` : ''}${host.direct ? '' : `<a class="btn" href="${esc(l && !l.gone ? host.show + l.id : host.files)}" target="_blank" rel="noopener">${esc(t('Show in Files'))}</a>`}<button class="btn" value="new">${esc(t('New garden'))}</button><button class="btn primary" value="">${esc(t('Close'))}</button></div>`);
    const [act, id] = (r?.action ?? '').split(':');
    if (act === 'new') await newGarden();
    if (act === 'local') { store.openId(id); goto('garden'); }
    if (act === 'again') { Store.setLink(current(), null); saveAll(); }
    if (act === 'choose') { asked = null; queue(() => guard(choose)); }
    if (act === 'file' && (id !== l?.id || l.gone)) {
      await pick(files.find((x) => x.id === id));
    }
  }
  /** On a device that has no garden yet: the one that was saved last. */
  async function first() {
    try { const all = await cloud.list(), f = all.find((x) => x.id === host.file) ?? all[0]; if (f) await open(f); return Boolean(f); } catch { return false; }
  }
  /** The page was opened for one file (from Files, or in the app of a phone). */
  async function wanted() { const f = (await cloud.list().catch(() => [])).find((x) => x.id === host.file); if (f) await pick(f); }
  function begin() {
    b.hidden = false; b.addEventListener('click', menu);
    show(link(current())?.readonly ? 'readonly' : 'saving');
    store.on((what) => { if (what === 'change' || what === 'load') { const l = link(current()); show(l?.gone ? 'gone' : l?.readonly ? 'readonly' : dirty(store.project, l) ? 'saving' : 'saved'); soon(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (timer) saveAll(); } else look(); });
    window.addEventListener('online', () => soon());
    window.addEventListener('beforeunload', (e) => { if (state === 'saving' || state === 'offline') { saveAll(); e.preventDefault(); } });
    setInterval(() => { look(); if (state === 'offline' && !timer) soon(); }, LOOK);
    inPhone(host, () => toast(t('This does not work inside the app of Nextcloud. Open the plan in the browser of your phone for it.')));
    return (host.file && link(current())?.id !== host.file ? wanted() : look()).then(saveAll);
  }
  fetchPhotosWith(async (id) => { const l = link(current()); return l && !l.gone ? cloud.getPhoto(l.path, id) : null; });
  return { first, begin, menu, look, saveAll, relabel: () => show(state) };
}
