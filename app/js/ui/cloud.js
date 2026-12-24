// Gardens as files in Nextcloud, through WebDAV. Every write says which version it replaces (If-Match), so the server
// refuses it when somebody else saved in the meantime. Files are found by name (*.moestuin.json), wherever they are.
export const EXT = '.moestuin.json', FOLDER = 'Moestuin', PHOTOS = 'moestuin-photos';
const PROPS = '<oc:fileid/><d:getetag/><d:getlastmodified/><oc:permissions/><oc:owner-id/><oc:owner-display-name/>';
const xml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const folderOf = (path) => path.slice(0, path.lastIndexOf('/'));
export const nameOf = (path) => decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
/** A file name without the characters that Nextcloud or Windows refuse. */
export const fileName = (name) => `${(name || FOLDER).replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 120) || FOLDER}${EXT}`;

export class Cloud {
  constructor(host) { this.host = host; this.root = `${host.dav}/files/${encodeURIComponent(host.uid)}`; }

  /** One request; `fine`: answers that are no error. The page around this one keeps the token of the session fresh. */
  async call(method, path, { headers = {}, body, fine = [] } = {}) {
    const requesttoken = window.parent.document.head.dataset.requesttoken ?? '';
    const r = await fetch(path, { method, body, headers: { requesttoken, 'X-Requested-With': 'XMLHttpRequest', ...headers }, cache: 'no-store', signal: AbortSignal.timeout(60000) });
    if (!r.ok && !fine.includes(r.status)) throw Object.assign(new Error(String(r.status)), { status: r.status });
    return r;
  }
  files(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), out = [];
    for (const r of doc.getElementsByTagNameNS('DAV:', 'response')) {
      const get = (n) => r.getElementsByTagNameNS('*', n)[0]?.textContent ?? '';
      if (get('fileid')) out.push({ id: get('fileid'), path: new URL(get('href'), location.origin).pathname, rev: get('getetag'), time: Date.parse(get('getlastmodified')) || 0, writable: get('permissions').includes('W'), owner: get('owner-id') === this.host.uid ? null : get('owner-display-name') });
    }
    return out;
  }
  /** All gardens of this user, also those that others share, the latest first. */
  async list() {
    const body = `<?xml version="1.0"?><d:searchrequest xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:basicsearch><d:select><d:prop>${PROPS}</d:prop></d:select><d:from><d:scope><d:href>/files/${xml(encodeURIComponent(this.host.uid))}</d:href><d:depth>infinity</d:depth></d:scope></d:from><d:where><d:like><d:prop><d:displayname/></d:prop><d:literal>%${EXT}</d:literal></d:like></d:where><d:orderby/></d:basicsearch></d:searchrequest>`;
    const r = await this.call('SEARCH', `${this.host.dav}/`, { body, headers: { 'Content-Type': 'text/xml' } });
    return this.files(await r.text()).filter((f) => f.path.endsWith(EXT)).sort((a, b) => b.time - a.time);
  }
  /** What there is at a path, or null. */
  async meta(path) {
    const body = `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop>${PROPS}</d:prop></d:propfind>`;
    const r = await this.call('PROPFIND', path, { body, headers: { Depth: '0', 'Content-Type': 'text/xml' }, fine: [404] });
    return r.status === 404 ? null : this.files(await r.text())[0] ?? null;
  }
  /** The file of a link, also after it was renamed or moved; null when it is gone. */
  async find({ id, path }) {
    const m = await this.meta(path);
    return m?.id === id ? m : (await this.list()).find((f) => f.id === id) ?? null;
  }
  async read(path) {
    const r = await this.call('GET', path);
    return { rev: r.headers.get('OC-ETag') ?? r.headers.get('ETag'), project: await r.json() };
  }
  /** Replace version `rev`; false when the file is another one by now, or gone. */
  async write(path, project, rev) {
    const r = await this.call('PUT', path, { body: JSON.stringify(project), headers: { 'If-Match': rev, 'Content-Type': 'application/json' }, fine: [412] });
    return r.status === 412 ? false : r.headers.get('OC-ETag') ?? r.headers.get('ETag');
  }
  /** Try name.moestuin.json, name (2).moestuin.json … until one is free. */
  async free(folder, name, attempt) {
    for (let n = 1; n < 100; n++) {
      const path = `${folder}/${encodeURIComponent(n === 1 ? name : `${name.slice(0, -EXT.length)} (${n})${EXT}`)}`;
      if (await attempt(path)) return path;
    }
    throw new Error('name');
  }
  async folder(path) { await this.call('MKCOL', path, { fine: [405] }); return path; } // 405: it is already there
  async create(name, project) {
    const folder = await this.folder(`${this.root}/${FOLDER}`);
    const path = await this.free(folder, name, async (p) => (await this.call('PUT', p, { body: JSON.stringify(project), headers: { 'If-None-Match': '*', 'Content-Type': 'application/json' }, fine: [412] })).status !== 412);
    return this.meta(path);
  }
  async rename(path, name) {
    return this.free(folderOf(path), name, async (p) => decodeURIComponent(p) === decodeURIComponent(path) || (await this.call('MOVE', path, { headers: { Destination: location.origin + p, Overwrite: 'F' }, fine: [412] })).status !== 412);
  }
  photo(path, id) { return `${folderOf(path)}/${PHOTOS}/${encodeURIComponent(id)}.jpg`; }
  async putPhoto(path, id, src) {
    await this.folder(`${folderOf(path)}/${PHOTOS}`);
    const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    await this.call('PUT', this.photo(path, id), { body: bytes, headers: { 'If-None-Match': '*', 'Content-Type': 'image/jpeg' }, fine: [412] });
  }
  async getPhoto(path, id) {
    const r = await this.call('GET', this.photo(path, id), { fine: [404] });
    if (r.status === 404) return null;
    const blob = new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
  }
}
