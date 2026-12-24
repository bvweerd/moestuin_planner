// The Drive button: save the open garden in Google Drive, open one, and work on it with others. Nothing is overwritten:
// when somebody else saved in the meantime the user chooses. A newer version comes in by itself only when nothing was
// changed here. Which file belongs to a garden is kept in this browser, so a share link or file holds no Drive id.
import { Drive, driveConfig, revisionOf } from './drive.js';
import { Store } from './store.js';
import { normalise, newId } from '../core/model.js';
import { t } from './i18n.js';
import { $, esc, dialog, toast } from './dom.js';

/** A short fingerprint of a garden, to see whether it was changed since the last save. */
function mark(project) {
  const s = JSON.stringify(normalise({ ...project, id: 'x' }));
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; a |= 0; b |= 0; }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

export async function driveMenu({ store, goto }) {
  const cfg = await driveConfig();
  if (!cfg) return;
  const drive = new Drive(cfg), b = $('#drive');
  let shared = new URL(location.href).searchParams.get('drive'), told = null;
  const link = () => store.project && Store.drive(store.project.id);
  const show = () => { b.classList.toggle('linked', Boolean(link())); };
  const remember = (meta, project) => { Store.setDrive(store.project.id, { id: meta.id, rev: revisionOf(meta), name: meta.name, view: /^https:\/\//.test(meta.webViewLink ?? '') ? meta.webViewLink : null, saved: mark(project) }); show(); };
  const who = (meta) => meta.lastModifyingUser?.displayName ?? t('Somebody');
  const fileName = () => `${store.project.name || t('Kitchen garden')}.json`;

  /** A file from Drive: in the place of the same garden when that has no changes, else as a garden of its own. */
  function put(meta, project) {
    normalise(project); // throws on a file that is not a garden
    const known = store.gardens().find((g) => Store.drive(g.id)?.id === meta.id);
    if (known && known.id !== store.project?.id) store.openId(known.id);
    if (known && mark(store.project) === link().saved) { store.take(project); store.saveNow(); } else store.open({ ...project, id: newId('g') });
    remember(meta, store.project);
  }
  async function save() {
    const l = link(), project = store.project;
    if (!l) { remember(await drive.files.create(fileName(), project), project); toast(t('Saved in Google Drive.')); return; }
    const mine = mark(project), r = await drive.files.write(l.id, project, l.rev);
    if (!r.conflict) { remember(r.meta, project); toast(t('Saved in Google Drive.')); return; }
    if (mine === l.saved) { const x = await drive.files.read(l.id); put(x.meta, x.project); toast(t('Updated from Google Drive: {who} saved it.', { who: who(x.meta) })); return; }
    const a = await dialog(`<h2>${esc(t('{who} saved this garden too', { who: who(r.meta) }))}</h2><p>${esc(t('The file in Google Drive was changed after you opened it. Nothing is overwritten: what do you want to do?'))}</p>
      <div class="buttons"><button class="btn" value="">${esc(t('Cancel'))}</button><button class="btn" value="new">${esc(t('Save mine as a new file'))}</button><button class="btn primary" value="theirs">${esc(t('Open theirs, keep mine beside it'))}</button></div>`);
    if (a?.action === 'new') { remember(await drive.files.create(fileName().replace(/\.json$/, ' (2).json'), project), project); toast(t('Saved in Google Drive.')); }
    if (a?.action === 'theirs') {
      const x = await drive.files.read(l.id); normalise(x.project);
      Store.setDrive(project.id, null); // mine goes on without the file
      put(x.meta, x.project); goto('garden');
    }
  }
  async function open(id = null) {
    const picked = await drive.pick(id);
    if (!picked) return false;
    const { meta, project } = await drive.files.read(picked);
    put(meta, project); goto('garden'); toast(t('Garden opened.'));
    return true;
  }
  async function copyLink() {
    const url = `${location.origin}${location.pathname}?drive=${encodeURIComponent(link().id)}`;
    try { await navigator.clipboard.writeText(url); toast(t('Link copied. Share the file itself in Google Drive with the people who may open it.')); } catch { window.prompt(t('Copy this link'), url); }
  }
  /** Is there a newer version? Only while signed in, and never in the middle of something. */
  async function look() {
    const l = link(), id = store.project?.id;
    if (!l || document.hidden || !drive.signedIn || store.gesture != null || $('#dlg').open) return;
    const meta = await drive.files.meta(l.id);
    if (revisionOf(meta) === l.rev) return;
    const same = () => store.project.id === id && store.gesture == null && !$('#dlg').open && link()?.rev === l.rev;
    if (mark(store.project) === l.saved) {
      const x = await drive.files.read(l.id);
      if (same() && mark(store.project) === l.saved) { put(x.meta, x.project); toast(t('Updated from Google Drive: {who} saved it.', { who: who(x.meta) })); }
    } else if (told !== revisionOf(meta)) { told = revisionOf(meta); toast(t('{who} saved a newer version in Google Drive. Save yours to choose.', { who: who(meta) })); }
  }
  async function guard(f) {
    try { await f(); } catch (e) {
      const closed = /popup|access_denied/.test(e.message);
      toast(closed ? t('Not signed in to Google Drive.') : e.status === 404 ? t('This file is not in Google Drive any more, or you may not open it.') : t('Google Drive does not work now ({error}). Your garden is safe in this browser.', { error: e.message }));
    }
  }
  async function menu() {
    const l = link(), item = (v, text, cls = '') => `<button class="btn ${cls}" value="${v}">${esc(text)}</button>`;
    const r = await dialog(`<h2>Google Drive</h2><p>${esc(l ? t('This garden is kept in Google Drive as “{name}”.', { name: l.name }) : t('Keep this garden as a file in your own Google Drive, to open it on another device or work on it together.'))}</p>
      ${shared ? `<p>${item('shared', t('Open the shared garden'), 'primary')}</p>` : ''}
      <div class="stack">${item('save', t('Save in Drive'), shared ? '' : 'primary')}${item('open', t('Open from Drive…'))}${l ? item('copy', t('Copy link for others')) : ''}${l?.view ? `<a class="btn" href="${esc(l.view)}" target="_blank" rel="noopener">${esc(t('Share the file in Google Drive'))}</a>` : ''}${l ? item('forget', t('Unlink from Drive')) : ''}</div>
      <p class="hint">${esc(t('The whole garden goes along, also the diary, store, notes and picture. The app can only see files that it made or that you pick.'))}</p><div class="buttons">${item('', t('Close'))}</div>`);
    if (r?.action === 'save') await guard(save);
    if (r?.action === 'open') await guard(() => open());
    if (r?.action === 'copy') await guard(copyLink);
    if (r?.action === 'forget') { Store.setDrive(store.project.id, null); show(); toast(t('Unlinked. The file stays in Google Drive.')); }
    if (r?.action === 'shared') await guard(async () => { if (await open(shared)) { shared = null; const u = new URL(location.href); u.searchParams.delete('drive'); history.replaceState(null, '', u.href); } });
  }
  b.hidden = false; b.addEventListener('click', menu);
  store.on(show); show();
  setInterval(() => look().catch(() => {}), 60000);
  if (shared) await menu();
  return { look };
}
