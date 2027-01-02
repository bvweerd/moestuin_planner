# Nextcloud

The planner as an app in your own Nextcloud. Every garden is a file `<name>.moestuin.json` in the folder *Moestuin*, saved a few
seconds after each change. Nothing goes through another site; only the forecast, when switched on, asks Open-Meteo.

## Install

For Nextcloud 35 with PHP 8.3 or later, on a server where you may add apps.

On the server itself (over SSH):

```sh
curl -fsSL https://bvweerd.github.io/moestuin_planner/site/nextcloud.sh | sudo bash
```

That is all: the script finds Nextcloud, also in Docker or Podman, puts the app in the folder for apps and switches it on. After that it is in
the menu of apps. For some people only: *Apps* → the app → *Limit to groups*; an update keeps that.

- **Update**: the same line again. The gardens are in Files, not in the folder of the app. When something goes wrong the version you had comes back.
- **Not found**: give the folder with `occ`, `… | sudo bash -s -- /path/to/nextcloud`, or the container, `… | sudo bash -s -- --container <name>`.
- **Remove**: `occ app:remove moestuin`; the gardens stay in Files.
- **By hand**: unpack [moestuin.tar.gz](https://github.com/bvweerd/moestuin_planner/releases/download/nextcloud/moestuin.tar.gz) in the folder for apps as the
  user of the web server, and `occ app:enable moestuin`.
- Where you cannot run commands on the server (hosted Nextcloud, the snap) this does not work.

CI puts the package there after every change on main, once all tests are green (the release *nextcloud*). `npm run nextcloud` makes the same one in
`dist/`; `site/nextcloud.sh --package <file>` installs that. The app store is no option: it asks for an open licence.

An existing garden comes along with *Open a file* and a file saved on the public site.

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

## Calendar, tasks and mail

*To do* → *Calendar and mail*, per garden and only for yourself; both are off until you choose them.

- **Calendar**: a new calendar or one of your own. The jobs go there as tasks (also in *Tasks*, and on a phone through DAVx⁵ or another
  CalDAV app), as all-day appointments, or both. When the plan changes, they follow; what you add yourself, such as a reminder, stays.
  It holds this year and every later year that you have planned already, whichever year is on the screen.
- **Remind me**: on the day at 8:00, or the evening before. At most one reminder a day, at its first job. Nextcloud itself gives a
  notification only for appointments, so choose those for it; for tasks the app on your phone rings.
- **A tick goes both ways.** The app reads the calendar while it is open, so a job ticked off on a phone is ticked off in the garden the
  next time somebody opens it. In a garden that you may only read, your ticks stay in your calendar.
- A job deleted in the calendar comes back as long as it is in the plan: tick it off, or remove it in the planner. *Not in a calendar* takes
  away what the app put there, and nothing else.
- **Mail**: on the day you choose, from six in the morning, the jobs of the coming week and what is late, to the address of your
  account. Nextcloud must be able to send mail and run its background jobs (*Administration* → *Basic settings*). No jobs, no mail. The
  server cannot work out a garden: it keeps the list the app left there the last time the garden was open.

## On a phone

In the Nextcloud app for Android (and iOS, where it offers this), under Files: **tap a garden** and it opens in this app, without logging in
again; the **+** button makes a new one. In Files on the web a click does the same.

- It uses *direct editing* of Nextcloud. The phone app reads once in a while what the server can open, so after installing it may take a new
  start of the phone app before it knows.
- Inside the phone app there is no saving of a file, no opening of one and no printing: the app says so. The browser of the phone does it all.
- The page works with a key instead of a login: for one person, only for these gardens in the folder of the opened file, until twelve hours after
  the last use. The server keeps only a hash of it.
- The server knows the files by a type of their own. `occ files:scan` or an upload by another way can give a file the plain type of its
  ending; it is right again after the next save, and after an update of the app.
- Tested through the interface that the phone app uses, with a browser of the size of a phone; not in the phone app itself.

## Inside

`tools/nextcloud.mjs` puts `nextcloud/` (a page, a frame, the translations, the choices for calendar and mail as settings of the user; no tables) and `app/` together. The planner runs in a
frame, for its styles; it talks to WebDAV with the session of the page around it (`ui/common/cloud.js`, `ui/common/cloudmenu.js`) and to
CalDAV (`ui/cloudjobs.js`). `output/agenda.js` works out, without the DOM, what has to go to the calendar and what comes back: every object
remembers in `X-MOESTUIN` what was written last. The folder `web/`
has the version in its name, because browsers keep the files of apps for months.

For a new Nextcloud: raise `max-version` in `nextcloud/appinfo/info.xml` and `VERSION` in `tools/nextcloud-server.sh`, and run
`npm run ui:nextcloud`. That installs a real Nextcloud in `.cache/nextcloud` and tries saving, two devices, sharing, moving, deleting,
working without a network, the calendar and the mail.
CI runs it in two halves and keeps the installed Nextcloud (before the app is in it) until `tools/nextcloud-server.sh` changes.
