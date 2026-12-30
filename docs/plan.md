# The plan

**Goal:** one app for the whole cycle of a kitchen garden, from an empty plot to the last jar in March, that is right for a
garden in Utrecht and for one in Umeå. For a few raised beds and for a homestead with grain.

## Decisions

| Question | Choice | Why |
|---|---|---|
| How do dates depend on the place? | A model on 30 years of daily temperature, day length and frost instead of a fixed calendar | A Dutch sowing calendar is 4–8 weeks off in northern Sweden, and in opposite directions in spring and autumn |
| Which places? | 11 Dutch and 32 Swedish stations, plus a correction in °C and own frost dates | Open data; the user knows a frost pocket or a sheltered yard best |
| What is a planting? | A rectangle in a bed with a crop, a year and dates that follow from the climate | Simple to draw, and rotation can compare the same ground over the years |
| Who plans? | The app proposes from a wish list, the user changes; changes are pinned | A blank plan stops people; an app that moves your things does too |
| Greenhouse? | Beds drawn inside it get its climate | One model for open ground, fleece, cold frame, polytunnel, greenhouse and heated |
| Self-sufficiency? | From what the household eats back to square metres, with replacements for what does not ripen | Tomatoes are easy; bread, oil and winter are the hard part |
| Winter? | Expected harvest minus what is eaten fresh → way to keep it → what to eat first | That is when a garden pays |
| Technology | Plain ES modules, no build, no server, everything in the browser; Google Drive only on request | Like the other projects of the owner; works without a network in the garden |
| Land left over? | On request (`settings.fill`, on in the homestead): more greenhouse crops under cover, clover on one field a year, phacelia on the others | Clover saves manure, but with peas and beans it gets at most a quarter of the fields: one family, four years of rest. Phacelia is related to no food crop |
| A bad year? | One reserve on all areas, 30 % unless changed; on a small plot first the reserve gives way, then the share, until the plan also brings its energy in the two years after | Dry 2018 cost Sweden 43 % of its grain; a plan that only just suffices fails then |

## Phases, all built

1. **Base** – project format, geometry, dates, cleaning of outside data, saving, undo, several gardens, share link.
2. **Climate and crops** – generator for the station data; 95 crops, 17 kinds of trouble, families with rest years.
3. **Planning** – first and last day, harvest, suitability; fill the beds; rotation; next year; starting in mid-season.
4. **Drawing** – floor plan with drag, resize, turn, keys and touch; picture underneath; day slider; hours of sun.
5. **Following** – to-do list, ticks that move the dates, watering, forecast, calendar file, diary, weighed harvest.
6. **Winter and homestead** – twelve ways to keep food, store with best-before, monthly menu, fields with grain and oil,
   food groups, energy and protein.
7. **Finish** – Dutch, English, Swedish; phone, dark, print, offline, accessibility; tests and CI.
8. **Second round** – a review of all code, recipes by season and store, numbers for the beds, fruit and nut trees with age,
   shade and pollination, and Google Drive.
9. **What we do not eat, and 3D** – leaving crops out with replacements, and the garden in 3D through the year.
10. **Your own garden** – varieties, own crops, jobs and recipes, photos, animals, compost, and learning from the harvest.

## Done when

- Every template at every place gives a plan without errors for four years in a row (`npm run check`: 688 plans).
- Dates for common crops in De Bilt, Stockholm and Umeå fall within ranges from sowing calendars (`test/plan.test.mjs`).
- All screens work in three languages, on a phone and a desktop, without overflow or WCAG A/AA faults (`npm run ui`).

What is left out, and what could come next: [open-work.md](open-work.md).
