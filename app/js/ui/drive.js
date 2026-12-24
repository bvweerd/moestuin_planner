// Google Drive: a garden as a JSON file in the user's own Drive. The browser talks to Google itself, without a server of
// this app. Google Identity Services gives an access token for the scope drive.file (only files that this app made or
// that the user picked with it), the Google Picker chooses a file. Google's scripts are loaded only after a click.
// The keys are in app/drive.json; without them the button stays hidden (docs/drive.md).
const API = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,headRevisionId,modifiedTime,lastModifyingUser(displayName),webViewLink';
export const MIME = 'application/json';
export const revisionOf = (m) => m?.headRevisionId ?? m?.modifiedTime ?? null;

/** The files of the Drive API; fetch and token are given, so that the tests run it against a Drive in memory. */
export class DriveFiles {
  constructor({ fetch, token }) { this.fetch = fetch; this.token = token; }

  async call(url, init = {}) {
    const { fetch } = this, r = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await this.token()}` } });
    if (!r.ok) throw Object.assign(new Error(`${r.status}`), { status: r.status });
    return r;
  }
  async create(name, project) {
    const b = `mp${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: MIME })}\r\n--${b}\r\nContent-Type: ${MIME}\r\n\r\n${JSON.stringify(project)}\r\n--${b}--`;
    return (await this.call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).json();
  }
  async meta(id) { return (await this.call(`${API}/${encodeURIComponent(id)}?fields=${FIELDS}`)).json(); }
  async read(id) {
    const meta = await this.meta(id);
    return { meta, project: await (await this.call(`${API}/${encodeURIComponent(id)}?alt=media`)).json() };
  }
  /**
   * Save, unless somebody saved since revision `known`: then { conflict: true } and nothing is written. Drive has no
   * conditional write, so two saves within the same second can still cross; Drive keeps the revisions of both.
   */
  async write(id, project, known) {
    const now = await this.meta(id);
    if (known && revisionOf(now) !== known) return { meta: now, conflict: true };
    const r = await this.call(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': MIME }, body: JSON.stringify(project) });
    return { meta: await r.json(), conflict: false };
  }
}

/** The keys, or null when Drive is not set up for this site. */
export async function driveConfig() {
  try { const c = await (await fetch('drive.json')).json(); return c?.clientId ? c : null; } catch { return null; }
}

const scripts = new Map();
function script(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = ok;
      s.onerror = () => { scripts.delete(src); s.remove(); no(new Error('offline')); };
      document.head.append(s);
    }));
  }
  return scripts.get(src);
}

/** Signing in and choosing a file. */
export class Drive {
  constructor(cfg) {
    this.cfg = cfg; this.access = null;
    this.files = new DriveFiles({ fetch: async (u, i) => { const r = await fetch(u, i); if (r.status === 401) this.access = null; return r; }, token: () => this.token() });
  }
  get signedIn() { return Boolean(this.access && this.access.until > Date.now()); }

  /** An access token; a new one opens a window of Google, so call this after a click. */
  async token() {
    if (this.signedIn) return this.access.token;
    await script('https://accounts.google.com/gsi/client');
    return new Promise((ok, no) => {
      window.google.accounts.oauth2.initTokenClient({
        client_id: this.cfg.clientId, scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => { if (r.error) { no(new Error(r.error)); return; } this.access = { token: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 }; ok(r.access_token); },
        error_callback: (e) => no(new Error(e?.type ?? 'popup_closed')),
      }).requestAccessToken();
    });
  }
  /** The id of the file the user picks, or null. id: show only this one (shared by somebody else). */
  async pick(id = null) {
    const token = await this.token();
    await script('https://apis.google.com/js/api.js');
    await new Promise((ok, no) => window.gapi.load('picker', { callback: ok, onerror: () => no(new Error('offline')) }));
    const P = window.google.picker, view = new P.DocsView(P.ViewId.DOCS).setMimeTypes(MIME);
    if (id) view.setFileIds(id);
    return new Promise((ok) => {
      new P.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(this.cfg.apiKey ?? '').setAppId(this.cfg.appId ?? '')
        .setCallback((d) => { if (d.action === P.Action.PICKED) ok(d.docs[0].id); else if (d.action === P.Action.CANCEL) ok(null); }).build().setVisible(true);
    });
  }
}
