// Where the app runs. On its own site host is null; in Nextcloud the page brings a <meta name="nextcloud"> with
// { uid, dav, texts, jobs, files, show, share, lang } (nextcloud/lib/Controller/PageController.php).
const meta = globalThis.document?.querySelector('meta[name=nextcloud]');
export const host = meta ? JSON.parse(meta.content) : null;
/** The name of something kept in the browser; in Nextcloud per user, because all users share one address. */
export const key = (name) => (host ? `${host.uid}/${name}` : name);
