# Moestuin planner

Plan a kitchen garden, a greenhouse or a self-sufficient homestead in the **Netherlands or Sweden**: from floor plan to
crops, dates, diary and winter store. Runs in the browser, without an account; interface in Dutch, English and Swedish.
[Nederlandse uitleg](README.nl.md)

![Garden plan](docs/img/garden.png)

## What it does

| Screen | |
|---|---|
| **Garden** | Draw beds, fields, cold frame, greenhouse, polytunnel, trees, hedges and buildings in metres, over a map or photo if you like. Hours of sun per bed. See what stands where on any day. |
| **Crops** | 91 crops judged for your place: grows well · only in a good summer · with fleece · greenhouse · not here. Dates, distances, neighbours, pests and storage per crop. |
| **Calendar** | A line per planting: indoors, in the bed, harvest. Prints on A4. |
| **To do** | What to do this week, what is late, how much to water. Ticking off moves the later dates. To your phone as `.ics`; an optional frost and rain forecast. |
| **Diary** | Notes and weighed harvests against the expectation. |
| **Winter store** | What is left over after eating fresh, twelve ways to keep it, and what to eat first. |
| **Shopping** | Seed, plants and materials, minus what is in the seed box. |
| **Self-sufficiency** | How far the plan feeds your household (energy, protein, food groups) and how much land the rest takes, with grain, pulses and oil. |

One button fills the beds from a wish list, with rotation, season, sun, neighbours and greenhouse taken into account. What
you change yourself stays. In autumn the next year starts with the same wishes in new places.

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
npm run sw       # after every change in app/: renews the offline file list
```

[Plan](docs/plan.md) · [Architecture](docs/architecture.md) · [Sources](docs/sources.md) · [Open work](docs/open-work.md) · [Working agreements](CLAUDE.md)

All rights reserved, see [LICENSE](LICENSE). Climate data: KNMI and SMHI, CC BY 4.0.
