# Sources

## Climate (`app/js/data/climate.js`, fetched 2026-12-23)

- **KNMI** daily data, `daggegevens.knmi.nl`, 11 stations, and **SMHI** open data, `opendata.smhi.se`, corrected archive,
  32 stations, 1996–2025, both CC BY 4.0. `tools/climate.mjs` works out monthly means, rain, and frost days with the median and
  1 in 10 years. Rain comes from the nearest station with a long series. Stations with less than 15 good years are left out.
- **Growing zones** (odlingszon I–VIII) are read from the map of Riksförbundet Svensk Trädgård and approximate; the Dutch
  places count as zone 1. Change them under *Place*.
- Gains under fleece, frame, tunnel and greenhouse are rules of practice; a real greenhouse depends on its size and venting.

## Crops (`crops.js`, `families.js`, `chores.js`)

Written from general growing knowledge as found on Dutch and Swedish seed packets and in extension leaflets; not copied from
one source, and **not checked crop by crop against a publication**. The dates that follow for common crops are tested against
ranges from ordinary sowing calendars. Energy and protein are rounded values as in food tables. Zones and years to the first
fruit of trees differ per variety and rootstock: ask the nursery. Yields are for an ordinary
home garden, not for a professional.

## Food needs (`needs.js`)

Rounded kilograms per adult per year for a diet that leans on the garden; a child counts as 0.6. A starting point for the land
you need, **not a diet**. Milk, eggs, meat, salt, sugar and vitamin B12 are outside it.
What a plan delivers is counted after a fifth of losses, and of oil seeds only the oil from a press at home (about 30 % of the
seed), so a plan for 100 % of the groups gives roughly 85 % of the energy: the rest is what is outside it.

## Preserving (`preserve.js`)

Rules of practice. These safety limits were compared on 2026-12-23 with published advice:

- Vegetables that are not sour only from a pressure canner; tomatoes with 2 tablespoons of bottled lemon juice per litre:
  [Penn State Extension](https://extension.psu.edu/acidifying-canned-products-for-safety),
  [Virginia Tech](https://pubs.ext.vt.edu/348/348-585.html), [NCHFP](https://nchfp.uga.edu/newsflash/acidifying-tomatoes-when-canning).
- Botulism with home-made preserves: [RIVM](https://www.rivm.nl/botulisme) and
  [Livsmedelsverket L 2021 no. 16](https://www.livsmedelsverket.se/globalassets/publikationsdatabas/rapporter/2021/l-2021-nr-16-heminlaggning-av-gronsaker_.pdf),
  also for vegetables in oil.

The comparison used search summaries of these pages, not a full reading. Follow the authority in your country when in doubt.

## Recipes (`recipes.js`)

Written for this app from general knowledge of Dutch and Swedish home cooking, **not cooked and tested one by one**. The texts on
beans, jars and oil follow the safety limits above; bitter squash, ergot and rhubarb leaves are common food-safety advice.

## Forecast

[Open-Meteo](https://open-meteo.com/), CC BY 4.0, only after you turn it on, with the position of the weather station.
