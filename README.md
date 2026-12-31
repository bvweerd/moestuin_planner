# Moestuin planner

Plan a kitchen garden, a greenhouse or a self-sufficient homestead in the **Netherlands or Sweden**: from floor plan to
crops, dates, diary and winter store. Runs in the browser, without an account; interface in Dutch, English and Swedish.
[Nederlandse uitleg](README.nl.md)

![Garden plan](docs/img/garden.png)

## What it does

| Screen | |
|---|---|
| **Garden** | Draw beds, fields, cold frame, greenhouse, polytunnel, trees, hedges and buildings in metres, over a map or photo if you like. Hours of sun per bed. Three modes keep a finished plan in place: *Floor plan* for beds and buildings, *Planting* for the crops, *Look* to change nothing. At a bed you see what is to be done there, write down a harvest or a note, and look back at what grew there in earlier years. Every bed has a number (B3, or F1–F14) that comes back in calendar, jobs and print. |
| **Crops** | 95 crops judged for your place: grows well · only in a good summer · with fleece · greenhouse · not here. Dates, distances, neighbours, pests and storage per crop. Add varieties with their own days to harvest, and crops of your own. |
| **Calendar** | A line per planting: indoors, in the bed, harvest. Prints on A4. |
| **To do** | What to do this week, what is late, how much to water, minus what you wrote down as given. Ticking off moves the later dates. *Something wrong with a plant?* goes from what you see to the possible causes and what to do, with sources. By kind of job, or bed by bed for a round through the garden. Add jobs of your own, once or repeating. To your phone as `.ics`, with one reminder a day if you like; an optional frost and rain forecast. |
| **Diary** | Notes, photos, eggs and weighed harvests against the expectation. Next year's expectation learns from what you weighed. |
| **Winter store** | What is left over after eating fresh, twelve ways to keep it, and what to eat first. |
| **3D view** | Walk around your garden in 3D on any day: plants grow, ripen and are gone, trees blossom, snow falls. Stroll through it at eye height, with wind, butterflies and a lamp in the house at dusk. With the real sun and shade by the hour, the year as a film, and a picture to save. In augmented reality (Android, and as a still model on an iPhone) the garden stands on your own plot in true size, or on the table. |
| **Recipes** | 60 recipes that fit what is ripe and in store now, or in a month to come; what goes off first comes first. With the bed each crop stands in, and room for your own recipes. |
| **Shopping** | Seed, plants and materials, minus what is in the seed box. Tick off what you bought and, if you like, write down what you paid: the total of the year is below the list. |
| **Self-sufficiency** | How far the plan feeds your household (energy, protein, food groups) and how much land the rest takes, with grain, pulses and oil. *We do not eat this* leaves crops out, picks replacements and works the areas out again. With animals (eggs, milk, meat, feed) and a balance of compost and manure. |

One button fills the beds from a wish list, with rotation, season, sun, neighbours and greenhouse taken into account. What
you change yourself stays. Lettuce every three weeks: *Sow in turns* at a planting adds the later sowings where the bed is free. In autumn the next year starts with the same wishes in new places.

A garden lives in the browser, in a file, in a share link, or – once the site has its keys – in your own Google Drive, also to
work on it together. With a Nextcloud of your own it can [run there as an app](docs/nextcloud.md): every garden is then a file in
Nextcloud, saved by itself, on all your devices.

*My gardens* saves all gardens, photos included, in one file; *Open a file* brings them back beside what is there, also on a new
device. *Export to a spreadsheet* in the menu gives plantings, jobs, harvest, shopping or diary as CSV.

![Homestead with grain fields near Stockholm](docs/img/homestead.png)

## How far to trust it

Dates come from 30 years of daily temperatures at 43 stations, day length and frost; they agree with common Dutch and
Swedish sowing calendars, but **two weeks earlier or later is normal**. Yields are ordinary garden yields; half of that is
possible in a bad year. Growing zones are approximate and can be changed. The app says what it does not check. Details and
sources: [docs/sources.md](docs/sources.md).

## Development

No build step and no framework: plain ES modules on GitHub Pages.

```sh
npm start        # http://127.0.0.1:8000/app/
npm ci && npm test && npm run check && npm run i18n && npm run ui
npm run nextcloud    # packs the Nextcloud app; npm run ui:nextcloud tests it in a real Nextcloud (needs PHP 8.3)
npm run sw       # after every change in app/: renews the offline file list
```

[Plan](docs/plan.md) · [Architecture](docs/architecture.md) · [Sources](docs/sources.md) · [Google Drive](docs/drive.md) · [Nextcloud](docs/nextcloud.md) · [Open work](docs/open-work.md) · [Working agreements](CLAUDE.md)

All rights reserved, see [LICENSE](LICENSE). Climate data: KNMI and SMHI, CC BY 4.0.
