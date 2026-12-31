# Working agreements

A browser app that plans kitchen gardens and homesteads in the Netherlands and Sweden: floor plan → crops that suit the
place → dates, rotation and jobs → diary, harvest and winter store. Structure and tools: `docs/architecture.md`.

## Language

- Code, comments, docs, tests and commits: **English**. Interface: English text is the key, with Dutch and Swedish in
  `app/i18n/`. Crops, families, methods and chores carry their three languages in the data: `[English, Dutch, Swedish]`.
- Swedish has the language code `sv`; the button and `?lang=se` say SE.
- Mark a text that reaches `t()` through a variable with `T('…')`, so that `npm run i18n` finds it.

## Technology

- Plain ES modules, **no build step, no framework**, on GitHub Pages: every merge to `main` goes live. Only three.js, for
  the 3D view, is copied into `app/vendor/`; a test compares it with `package.json`.
- Everything but `ui/` runs **without the DOM**. Layers: `core, data → plan → analysis → output → ui`.
- A garden is one JSON document in the browser, a file or a share link. Old files and links must keep opening. A new field
  goes into the lists of `core/sanitize.js`, or it is lost on loading.
- The content security policy in `app/index.html` allows no inline scripts and only Open-Meteo and
  Google (Drive, `docs/drive.md`) as other hosts.
- After every change in `app/`: `npm run sw` (offline file list and preload links; a test fails without it).
- After a change to crops, climate, timing, pests, preserving or their texts: `npm run pages` (the pages for search engines; a test
  fails without it).

## Rules for the domain

1. **The place decides.** No calendar dates in the crop data: a crop says what it needs, `plan/timing.js` works out when.
2. **The user decides.** A planting changed by hand is *pinned*; "Fill the beds" never moves it, nor what is already sown.
3. **Checks warn, they never repair**, and `NOT_CHECKED` says what is not looked at.
4. **Take the safe side**, above all with preserving and cooking food. Do not relax a safety text without an official source.
5. **Say how sure it is.** Dates and yields are estimates: no false precision, and a source or "rule of practice" with data.
6. **Nothing leaves the browser** unless the user asks: the forecast is off by default and sends only the station;
   Google Drive starts with a click, and its scripts are not loaded before.

## Code review

Every change gets a code review before it is merged, also a small one and also one made by an agent: read the whole diff with fresh eyes (`/code-review`),
look for bugs, lost data, old files that no longer open, texts and safety rules, and fix or note what is found. A green test run is not a review.

## Before every commit

`npm test && npm run check && npm run i18n`; after interface changes also `npm run ui`. A change to the timing model or the
crop data must keep `test/plan.test.mjs` green: its ranges come from sowing calendars, not from the app.
