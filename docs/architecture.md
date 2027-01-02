# Architecture

## Layers

```
app/js/core      dates, geometry, project format, cleaning of outside data
app/js/data      crops, families and pests, complaints about plants, ways to preserve, recipes, food needs, templates, climate (generated)
app/js/plan      climate → timing → schedule → suggest, rotation, self-sufficiency, start from a template
app/js/analysis  sun, water, tasks and chores, harvest and store, recipes, shopping, checks; analyse() runs them all
app/js/output    drawing (SVG markup), calendar file and CSV
app/js/ui        screens, editor, store, languages; the only layer with a DOM
```

A module imports only from its own or a lower layer (`npm run layers` is part of `npm run check`).

## The flow

`project` (JSON) → `climateOf(location)` → `schedule()` per planting → `analyse()` → screens. The analysis is worked out again
after each change (about 15 ms for a homestead) and nothing of it is stored.

## The project

```jsonc
{ "version": 1, "id": "g…", "name": "", "year": 2027,
  "location": { "station": "se-umea", "offset": 0, "lastFrost": null, "firstFrost": null, "zone": null }, // own values or null
  "garden": { "w": 12, "h": 10, "north": 0 },              // metres; north: degrees clockwise from up
  "settings": { "careful": true, "adults": 2, "children": 0, "share": 25, "weather": false, "rest": true, "diet": "all", "avoid": ["dry-bean"] },
  "objects":   [{ "id", "type", "x", "y", "w", "h", "rot", "height", "name", "ph", "soil", "raised", "heated", "code" }], // x, y: centre
  "plantings": [{ "id", "crop", "bed", "year", "x", "y", "w", "h", "method", "variety", "cover", "start", "pinned" }], // x, y: corner, in the bed
  "wishes":  [{ "crop", "area" }], "seeds": [], "journal": [], "pantry": [],
  "done": { "<planting>.sow": "2027-03-20" }, "background": null }
```

`normalise()` opens every document: `sanitize()` keeps only known fields of the right type, then defaults fill the rest.
`number()` gives every bed a `code` of its own (B1, F1, C1) after each change; it stays when other beds go.
Share links hold the plan without diary, store, seed box, ticks, notes and picture (deflate + base64url after `#p=`).

## Timing

- **Growth** per day = share of full speed from temperature (`base` to `opt`) × light (nothing below 8 hours, up to 15 % extra
  in the long northern days). The catalogue holds days to harvest at De Bilt; their sum is what the crop needs everywhere.
- **First day**: warm enough (`start`) and past the frost it cannot stand; "careful" takes the date that is later only one
  year in ten. **Last day**: the last on which the harvest still comes before the killing frost.
- **Cover** moves mean and night temperature: fleece, cold frame, polytunnel, greenhouse, heated (`ENVS`).
- **Special**: `aim` plans autumn crops towards the first frost; `bolt` avoids sowing around midsummer; `autumn` crops start
  when it gets cool; perennials ripen on the heat sum from 1 January and need a growing zone.
- **Suitability** tries open → fleece or greenhouse → heated, and keeps the first that leaves enough days.

## Filling the beds

`suggest()` places wish after wish, the hardest first (perennials, greenhouse crops, large areas). Every free stretch of every
bed gets a score: fit, season, right cover, sun, neighbours, pH, field or bed. Rotation is a hard rule in open ground and a
penalty in greenhouses, which have few beds. `from` keeps everything after today.

What should be in the ground by then stays, also without a tick.

`turns()` (`plan/turns.js`) adds the later sowings of one planting the user put down, in the ground of that bed that is free then (`gaps()`),
under the same rules of rotation. It changes nothing itself: it returns the plantings to add, all pinned, and per day why one was left out.

## Recipes

`onHand()` collects what there is on a day: ripe after the plan or weighed lately, in the winter store, and what should be in
store when the surplus was kept as advised. It looks at two years, so that January still has the potatoes of last summer.
`cookable()` keeps recipes whose main ingredient is there and orders them: complete, using up what goes off, fresh. A way of
keeping counts only where it fits (`usable()`): nothing frozen in a salad, only fermented cabbage as sauerkraut.

## What the user adds

- **Own crops** (`project.crops`) take after one of the catalogue. `useOwnCrops()` puts those of the open garden in `CROP`; use
  `modelOf(crop)` where code asks for a certain crop by id.
- **Varieties** (`project.varieties`: crop, name, `shift` in days) are matched by the name on a planting or wish. `sortOf()` gives the
  crop with those days, only for timing; `s.crop` stays the crop itself.
- **For sale** (`data/varieties.js`): names, shops and Swedish zones per crop and country, to choose from. `null` is not looked up, an empty list is
  looked up and not found. The days to harvest of Runåbergs give the `earliness()` of a variety within its crop (days ÷ the middle
  one, at least three known); `shiftOf()` turns that into days of our catalogue unless the user entered their own. So a variety
  chosen by name also changes the dates of its planting.
- **Learning** (`analysis/learn.js`): weighed against expected in earlier years gives a factor per crop, `s.learned`.
- **Animals, compost and manure**: `data/animals.js`, `analysis/balance.js`; the shopping list buys only the rest.
  Their feed from the own land is `plan/feed.js`: crops that ripen here, and a mixture for poultry with its limits.
- **Photos** (`ui/photos.js`) are in IndexedDB; the diary holds their ids. A saved file has them in `photos`.

## Keeping the data

- `ui/backup.js`, only on the public site: `persist()` asks the browser to keep the storage, after the first change and at most once a month;
  `mp.backup` holds the first use, the last reminder and, per garden, when it was last saved as a file. `remind()` speaks up 60 days after
  that, when the diary and ticks together have ten entries and the garden is not in Google Drive.
- **All gardens in one file**: `{ "format": "moestuin-gardens", "version": 1, "saved": "2027-05-12", "gardens": [ … ] }`, each garden as in a file of
  its own, with `photos`. `sortOut()` in `core/backup.js` decides what comes in: never over a garden that is here; a different version becomes a copy
  with the date of the file in its name; at most 200. `Store.add()` puts it in the browser, or nothing of it when the storage is full.
- **Tables** (`ui/export.js`, `output/csv.js`): one CSV file per table, with the separator and decimal sign of the language. Texts that look like a
  formula get an apostrophe.

## Pages for search engines

Search engines ignore what is after a `#`. `npm run pages` (`tools/pages.mjs`) therefore writes plain HTML in the three languages: a
home (`index.html` is the English one), a page per crop of `tools/pages-crops.mjs` and one per month, from the same data and timing as
the app. They are never edited by hand. Dates are in words ("half mei"), because the model is right to about two weeks; the month
pages keep the usual time apart from what is still possible. An address that is live stays. `google*.html` proves to Google Search
Console who owns the site.

## Where it runs

`ui/host.js`: `host` is null on the public site. In Nextcloud (docs/nextcloud.md) it tells the user and the addresses, names in the
browser's storage get the user in front (`key()`), `ui/cloudmenu.js` keeps every garden in step with its file, and
`ui/cloudjobs.js` with `output/agenda.js` its jobs with a calendar and the weekly mail.

## The interface

- **Wide screen**: name, year and undo at the left, place, share and the menu (`#menu`: file, print, help, language) at the right; below it the
  nine screens. **Up to 900 px**: four screens and “More” in a bar at the bottom, the panel of the garden is a sheet (`ui.sheet`), the tools
  open from the button “Draw”. `chrome()` in `ui/main.js` draws the navigation for both.
- The garden screen has three modes (`MODES` in `ui/garden.js`, keys 1–3): `plan` changes objects, `plant` changes plantings, `look`
  nothing. `Canvas.can(o)` is the one answer to "may this change now?" for handles, dragging, keys and the bar. The mode belongs to the
  browser, not to the garden: a garden with beds opens for planting (or looking, if that was last), an empty one on the floor plan.
- `project.bought` holds the ticks of the shopping list with the amount that was needed then, per year: when the plan grows, the difference
  comes back (`analysis/shopping.js`). Things that last (`lasts`: nets, pots, stakes) stay ticked in
  later years. A share link does not hold it. `paid` in such an entry is what the user paid in that year (euros or kronor, after the country of the place): `tick()`
  keeps it when the plan grew, `spent()` adds up. The app knows no prices, and the printed list leaves them out.
- `watering()` takes off the `litres` of the diary entries of the last 7 days: from the bed of the entry, or without a bed from all beds after their need.
  An entry without litres counts for nothing; the bed only says that it was watered.
- Icons are in `ui/icons.js`, one style; `data-icon` in `index.html`. Emoji only belong to content (jobs, recipes).
- What removes something calls `removed(store)`: a message with “Undo”. No question beforehand.
- One main button (`.primary`) per screen or panel; what is set once goes into a folded part (`details.fold`).

## 3D view

`output/scene.js` says, without the DOM, what stands where on a day: size, ripeness, colours, season, sun. The looks per crop are
in `data/looks.js`. `ui/garden3d.js` turns that into triangles with three.js and draws only when something changes: `plants3d.js` has the
shapes of plants (one instanced mesh per shape and part, a lighter version for more than 700), `things3d.js` beds, greenhouses, houses,
hedges and hens, `surfaces3d.js` the materials and their grain (`fuse()` joins what is of one material: far fewer draw calls). `land3d.js` has
the sky and a landscape as a backdrop (windmill and poplars, or hills with spruces), `life3d.js` what moves (snow, leaves, butterflies, smoke), `walk3d.js` walking
at eye height, without three.js. The wind is a line in the vertex shader; `wind` in `land3d.js` is the one clock. With “Movement” on, the picture is drawn at most 30 times a
second; a slow device gets fewer pixels and then a still picture (`pace()`). It starts off when the device asks for less movement. A house is of brick in the Netherlands and red boards in Sweden. It is loaded at the first use; without WebGL the plan stays. A field is drawn with fewer plants than it
has (at most about 13 000 in all). Seasons and sizes are a picture, not a calculation. Updating three.js: change the version in
`package.json`, run `npm run vendor` (it copies the files and minifies the two big ones) and `npm run sw`.

**Augmented reality** (`ui/ar3d.js`, placing without the DOM in `output/align.js`). The button appears only on a device that can do it. Android: WebXR `immersive-ar` with
`hit-test` and `dom-overlay`; the garden stands where the phone aims, one tap puts it down, and then the fingers move it
(where each points at the ground). Exact: two corners of a real bed or house; GPS and compass are metres and degrees off. The same scene is drawn, in `Garden3d.world`, with fewer plants and without sky and landscape; an invisible ground hides what is under it. iPhone: no WebXR,
so `still()` bakes one day into plain meshes and three's `USDZExporter` makes a file for Quick Look. The page never sees the picture of the camera.

## Shared with the other two apps

The kitchen garden planner, the electrical planner and the building app look and work the same. `app/js/ui/common/` is byte for byte the
same in all three: `icons.js` (one set of line icons), `shell.js` (menus, the message with *Undo*, a file to download) and `onplan.js`
(guides, free space, the bar at what is selected, a tool dragged onto the plan). They know nothing of one app. To change one: change it
here, run `npm run common -- --give` with the three repositories beside each other, and test all three. `npm run common` compares the files
with `tools/common.json`; a test does the same, so that a change in one app only does not go unseen.
Of the Nextcloud apps `nextcloud/lib/Direct/`, `DirectController.php` (opening from the phone app) and `nextcloud/js/files.js` are shared too; there
only the PHP namespace differs. What an app calls itself, its files and its folder stand in `nextcloud/lib/AppInfo/Application.php`.

## Tools

| | |
|---|---|
| `npm test` | Node tests of the planning, analysis, format, translations and offline list |
| `npm run check` | layers, `sw.js`, all crop data, and 688 plans: 43 places × 4 templates × 4 years |
| `npm run i18n` | missing, unused or damaged translations (`node tools/i18n.mjs --list` prints all texts) |
| `npm run ui` | Playwright: every screen, three languages, light and dark, phone and desktop, axe. `CHROMIUM=/path` uses your own browser |
| `npm run sw` | renews the `modulepreload` links in `app/index.html` (so the browser fetches every module at once) and the file list and version in `app/sw.js` |
| `npm run climate` | fetches the climate data anew from KNMI and SMHI (some minutes) |
