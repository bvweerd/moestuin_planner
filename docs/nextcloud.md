# Nextcloud

The planner as an app in your own Nextcloud. Every garden is a file `<name>.moestuin.json` in the folder *Moestuin*, saved a few
seconds after each change. Nothing goes through Google or another site; only the forecast, when switched on, asks Open-Meteo.

## Install

For Nextcloud 35 with PHP 8.3 or later, on a server where you may add apps.

1. Get `moestuin.tar.gz`: `npm run nextcloud` makes it in `dist/`.
2. Unpack it in the folder for apps, as the user of the web server:
   ```sh
   cd /var/www/nextcloud/apps        # or custom_apps
   sudo -u www-data tar xzf /path/to/moestuin.tar.gz
   sudo -u www-data php ../occ app:enable moestuin
   ```
   In Docker (official image): `docker cp moestuin.tar.gz <container>:/tmp/`, then
   `docker exec -u www-data <container> sh -c 'cd custom_apps && tar xzf /tmp/moestuin.tar.gz && php ../occ app:enable moestuin'`.
3. *Kitchen garden* is in the menu of apps. For some people only: *Apps* → the app → *Limit to groups*.

**Update**: remove the folder `moestuin` and unpack the new one. The gardens are in Files, not in that folder.
**Remove**: `occ app:remove moestuin`; the gardens stay in Files.

An existing garden comes along with *Open* and a file saved on the public site.

## How it works

- **Files**: the app finds every `*.moestuin.json`, wherever it is moved, also what others share. It follows a file by its number.
  The file takes the name of the garden, until it is renamed in Files.
- **Nothing is overwritten.** A write names the version it replaces (`If-Match`); the server refuses it when the file has changed. Then
  the user chooses: open the other one and keep mine beside it, or go on with mine as a new file.
- Every half minute it looks for a newer version, and takes it over when nothing was changed here.
- **Without a network** work goes on in the browser and is saved later. Logging out of Nextcloud empties the browser's storage, so wait
  for *Saved* first.
- **Photos** of the diary are files in `moestuin-photos` beside the garden. Share the folder, not only the file, to share them too.
- **Older versions, trash and sharing** are those of Files.
- **Share** makes a link that holds the whole plan and opens on the public site, so the other needs no account.

## Inside

`tools/nextcloud.mjs` puts `nextcloud/` (a page, a frame, the translations; no database) and `app/` together. The planner runs in a
frame, for its styles; it talks to WebDAV with the session of the page around it (`ui/cloud.js`, `ui/cloudmenu.js`). The folder `web/`
has the version in its name, because browsers keep the files of apps for months.

For a new Nextcloud: raise `max-version` in `nextcloud/appinfo/info.xml` and `VERSION` in `tools/nextcloud-server.sh`, and run
`npm run ui:nextcloud`. That installs a real Nextcloud in `.cache/nextcloud` and tries saving, two devices, sharing, moving, deleting and
working without a network.
