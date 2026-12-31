# Open work

Known limits, most useful first.

- **Varieties**: only the days to harvest differ; frost, size and yield are those of the crop. What is for sale
  (`data/varieties.js`) was collected once, by hand and script, and gets old; for Sweden no shop was found with small amounts of
  grain (but buckwheat), rapeseed or named walnuts. How early a variety is, is known for those of
  Runåbergs and some of Nelson Garden (most Krebs tomatoes, onions, herbs and new hybrids are not), and compared with the range of Runåbergs: a crop of which they sell mostly early ones looks later than it is.
- **Learning** is per crop, not per variety or bed, and believes the scales: half a harvest weighed looks like a poor year.
- **Animals and compost**: round numbers per year; no young stock, no grazing land or hay meadow; own feed is one
  mixture for poultry and grain for the others.
- **Neighbours** count per bed; only carrots and onions are laid next to each other, in strips across the bed. Mice, pigeons and deer have no advice yet.
- **Bad year**: one percentage for all crops, not per crop or place, and no store that is carried over from year to year.
- **Own crops** take after a crop of the catalogue; they are not in the built-in recipes.
- **Nextcloud**: only for version 35, and not in its app store; photos of deleted notes stay in the folder.
- **Google Drive**: tested with a Drive in memory; not yet against Google itself, which needs the keys (drive.md).
- **Fruit trees**: shade counts as one block that grows with age; rootstock and form (espalier, standard) are not asked.
- **3D view**: to look at and select; drawing and moving is done on the plan. The garden is flat, one look per crop; landscape, snow and moon are a picture, not the
  real surroundings or weather. Shadows do not move with the wind. Tested on a processor without graphics card, not yet on many phones.
- **Augmented reality**: tested with an emulator (Android) and by reading the file with the USD library (iPhone), not yet on a real phone. A large garden drifts, and real things do
  not hide the drawn ones. The iPhone model is one still day with fewer plants.
- **Storage**: the app does not ask the browser to keep its data (`navigator.storage.persist`), nor reminds you to save a file.
- **Watering** does not count what the diary says was watered.
- **Succession sowing** (lettuce every three weeks) has to be planned by hand.
- **Forecast**: tested with a recorded answer, not yet against the live service.
- **Yields per place**: a crop that ripens gives the same per m² everywhere.
- **Photos in the diary** stay in one browser and in a saved file; Google Drive holds only the plan.
- **Several people in one garden**: a share link is a copy; there is no server to keep two in step.
- **Other countries**: `tools/climate.mjs` can take more stations; growing zones and texts assume the Netherlands and Sweden.
