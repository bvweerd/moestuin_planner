# Sources

## Climate (`app/js/data/climate.js`, fetched 2026-12-23)

- **KNMI** daily data, `daggegevens.knmi.nl`, 11 stations, and **SMHI** open data, `opendata.smhi.se`, corrected archive,
  32 stations, 1996–2025, both CC BY 4.0. `tools/climate.mjs` works out monthly means, rain, and frost days with the median and
  1 in 10 years. Rain comes from the nearest station with a long series. Stations with less than 15 good years are left out.
- **Growing zones** (odlingszon I–VIII) are read from the map of Riksförbundet Svensk Trädgård and approximate; the Dutch
  places count as zone 1. Change them under *Place*.
- Gains under fleece, frame, tunnel and greenhouse stay rules of practice: no measurements for this climate were found (2026-12-30). Growers and sellers give 2–3 °C against frost for
  light fleece and about 3 °C on a mild frosty night in a tunnel, some nothing at all; the app counts 1.5 to 2. [Penn State](https://extension.psu.edu/high-tunnel-production) lets a tunnel crop start four to six weeks earlier (all search summaries).

## Crops (`crops.js`, `families.js`, `chores.js`)

Written from general growing knowledge as found on Dutch and Swedish seed packets and in extension leaflets; not copied from
one source, and **not checked crop by crop against a publication**. The dates that follow for common crops are tested against
ranges from ordinary sowing calendars. Energy and protein are rounded values as in food tables. Zones and years to the first
fruit of trees differ per variety and rootstock: ask the nursery. Yields are for an ordinary
home garden, not for a professional.

**Checked on 2026-12-30:**
- Field yields, set near the level of organic farms. Means of the Netherlands 2013–2022 ([CBS 7100oogs](https://opendata.cbs.nl/ODataApi/odata/7100oogs)), and for Sweden the standard yields
  of 2020 with the ratio of organic farms 2016–2018 ([Jordbruksverket JO 15 SM 2001](https://jordbruksverket.se/download/18.514d3694172cce07237d4c87/1592779265210/JO15SM2001.pdf)). In tonnes per ha, the Netherlands / Sweden, ratio, here: winter
  wheat 9.2 / 6.9, 59–68 %, 4.5; rye 3.7 / 6.4, 55–66 %, 3.0; spring barley 6.6 / 4.9, 61–74 %, 3.8; oats 5.3 / 4.2, 70–73 %, 3.3; peas – / 3.2, 75–85 %, 2.5;
  winter rape 3.5 / 3.5, 55–72 %, 2.2; spring rape – / 1.8, 1.2; linseed 0.8 / 1.8, 1.0; potatoes 47.6 / 36.5, 66–70 %, 28; brown beans 2.9 / –, 2.0. Rye, oats, peas, rape and linseed were
  higher before. The ratio for the Netherlands is assumed to be like that of Sweden.
- Chaff (`hull`) is no food: oats 30 % (24 % is hull, [MTT 2004](https://journal.fi/afs/article/download/5771/4969/13951), a household loses more), barley 20 %, spelt 40 % (search summaries), buckwheat 30 % ([70 % is left as groats](https://pmc.ncbi.nlm.nih.gov/articles/PMC10340665/), search summary; for spelt [eOrganic](https://eorganic.org/node/13028) gives 63 % left as a rule of thumb, 50 % to be careful).
- Energy: 20 crops compared with the food database of [Livsmedelsverket](https://dataportal.livsmedelsverket.se/livsmedel/); staples within 5 %. Pumpkin is lower there (26 kcal against 40 here, for the dry-fleshed winter squash).
- Vegetables, mean of Dutch farms 2013–2025 ([CBS 37738](https://opendata.cbs.nl/ODataApi/odata/37738)) in kg per m² → here: broccoli 1.0 → 1; cauliflower 1.8 → 1.6; kale 2.0 → 1.7; peas 0.6 → 0.6; broad beans 0.7 → 0.7;
  fennel 1.7 → 1.5; endive 3.1 → 2.5; courgette 4.8 → 4 (these were higher here before); white cabbage 8.1 → 4; pointed cabbage 3.3 → 3; Chinese cabbage 3.3 → 3; sprouts 2.1 → 1.2; leek 3.8 → 3;
  winter carrots 6.8 → 3.5; beetroot 5.3 → 3; celeriac 4.7 → 2.5; onions 4.6 → 2.5; lettuce 2.5 → 2; spinach 1.9 → 1.5; asparagus 0.6 → 0.4; salsify 2.2 → 1.8; strawberries in the open 2.1 → 1.2.
  French beans 1.2 → 1.5: a machine picks once, by hand several times ([University of California](https://ucanr.edu/program/uc-master-gardener-program/approximate-yields): 15 lb per 15 ft of row in a garden).
  Tomatoes, cucumbers and peppers on farms stand in heated greenhouses and give 8 to 9 times as much; that says nothing about a garden.
- Fruit: apples 3.9 → 2 and pears 3.3 → 1.8 kg per m² ([CBS 84499NED](https://opendata.cbs.nl/ODataApi/odata/84499NED)); currants and gooseberries 4 to 5 kg a bush in search summaries, against 1 to 1.2 per m² here;
  walnuts 1000 kg of kernels and hazelnuts 1800 kg per ha, against 800 here (WWF, search summary).
- Rotation: the [RHS](https://www.rhs.org.uk/vegetables/crop-rotation) describes four years for a garden and lets cucumbers, pumpkins and salads go anywhere, not too often in the same place. Dutch organic farms keep at
  least one in six for the carrot family, leek, cabbage and sprouts, better one in eight for winter carrots ([Zeven teelten in praktijk](https://edepot.wur.nl/41310)). The app keeps to four and says so.

Not found: yields of plums, cherries, quince, buckwheat, sunflower, spelt, kohlrabi, herbs and tomatoes in a cold greenhouse. These stay rules of practice.

## Varieties for sale (`varieties.js`, collected 2026-12-29)

Names and stock from the public product pages and product lists of [Vreeken's Zaden](https://www.vreeken.nl/) and
[Fruitbomen.net](https://fruitbomen.net/) for the Netherlands, and [Runåbergs fröer](https://www.runabergsfroer.se/),
[Nelson Garden](https://www.nelsongarden.se/), [Blomsterlandet](https://www.blomsterlandet.se/) and
[Organic Fruit Trees](https://organicfruittrees.eu/) for Sweden, with one product each of
[Cramers Blommor](https://shop.cramersblommor.com/) and [Bauhaus](https://www.bauhaus.se/). Seed that was sold out is left out; plants,
tubers and sets stay in with a mark, because winter is not their season. Nelson Garden does not say what is in stock. At most 30
names per crop (in Sweden 45 for plants and 70 for the rest), first those with more shops or for sale in both countries. **A choice from a few shops, not
the market.** Zones are those of Blomsterlandet and Bauhaus, the lowest if they gave more. Early and maincrop potatoes were
told apart from general knowledge. Shops whose `robots.txt` or page refuses automatic readers were not used.

**Early enough?** The days are the [utvecklingsdagar of Runåbergs](https://www.runabergsfroer.se/?m=23): from sowing or planting outside,
in ideal weather, compared by them for years in the north and the south, and by their own words a hint of how early varieties are
among each other, not a time to harvest. So the app only uses the ratio within a crop, never less than 0.72, with its own timing model.
Where they give a range, the longest counts. It agrees with most of what they say about zones; it is stricter for the cabbage
'Türkis' (they: up to zone 5) and the squash 'Blue Hubbard' (they: also in the north). Two borlotto-type beans whose days are for
fresh beans have none here, as a dry bean takes longer.

Nelson Garden hardly gives days. For its varieties (`ELSEWHERE`): the same variety under another spelling at Runåbergs, or the days of
[Tomato Growers](https://www.tomatogrowers.com/), [Territorial](https://territorialseed.com/), [West Coast Seeds](https://www.westcoastseeds.com/),
[William Dam](https://www.damseeds.com/), [MIgardener](https://migardener.com/), [Baker Creek](https://www.rareseeds.com/),
[Pinetree](https://www.superseeds.com/) and [Burpee](https://www.burpee.com/), the middle one, divided by the usual ratio between
them and Runåbergs for the varieties both sell (108 pairs; correlation of the earliness 0.57, so a rough estimate). Not used where that
ratio rests on fewer than three varieties or does not hold: chillies, beans, chard, courgettes, fennel, onions, broccoli and herbs. The two kinds
of tomatoes share one ratio, and so do the two kinds of peas. Where there is only a word (`SAID`) it comes from Nelson Garden or the breeder
[Semo](https://www.semo.cz/en/); 'Blumini' and 'Beatrix' are called early because Nelson Garden gives 9 weeks and 2.5 months from sowing. A word is
worth less: Nelson Garden calls 'Noire de Crimée' early, the days say otherwise.

## Food needs (`needs.js`)

Rounded kilograms per adult per year for a diet that leans on the garden; a child counts as 0.6. A starting point for the land
you need, **not a diet**. Salt, sugar and vitamin B12 are outside it; milk, eggs and meat count only through the animals you enter.
The fifth is a rule of practice: a farm store lost 6 % of its potatoes until March ([Zeven teelten in praktijk](https://edepot.wur.nl/41310)), a house cellar 11.5 % in seven months (search summary); peeling, mice and rot in
the garden come on top. What a plan delivers is counted after a fifth of losses, and of oil seeds only the oil from a press at home (about 30 % of the
seed), so 100 % of the groups gives roughly 85 % of the energy. With all groups chosen, `plan/needs.js` lets potatoes, grain and pulses
bring the rest, in the same proportion; what animals give is not counted on.

**Reserve for a bad year** (`settings.reserve`, 30 % unless changed): the areas for food and feed are divided by 1 − reserve. A rule
of practice between two official figures for Sweden in the dry year 2018, against the mean of the five years before, both read in
the reports on 2026-12-30: grain 43 % less ([SCB](https://www.scb.se/contentassets/86bc59b0e8714d3c957c00a5c83394dc/jo0601_2018a01_sm_jo19sm1802.pdf), preliminary) and
potatoes 17 % less ([SCB](https://scb.se/contentassets/35e4f9bb037a46948e202c1e790d0ae2/jo0601_2018a01_sm_jo16sm1901.pdf)). One percentage for all crops; it does not cover the loss of a whole crop.

## Animals and compost (`animals.js`, `balance.js`)

**Rules of practice**, rounded to the cautious side, compared with published figures on 2026-12-30:
- Hay: a ewe about 2 kg a day in winter (search summaries of feeding guides), so 350 kg for 175 days (it was 250; Dutch ewes that graze through the winter need only 55 kg, [CBS/WUM 2015](https://zoek.officielebekendmakingen.nl/blg-895223.pdf));
  a goat 3–5 % of her weight in dry matter ([Alabama Extension](https://www.aces.edu/blog/topics/sheep-goats/dairy-goat-and-sheep-nutrition-and-forages/)), 600 kg beside grazing (it was 500). Without pasture she needs more.
- Manure in kg a year, WUM → here: dairy goat 1300 → 700; ewe 2540, nearly all in the meadow → 500 from the winter in the stable; pig 1000 for a full year → 450 for half of one; rabbit with young 377 → 200.
- Feed: ewe with lambs 45 kg of concentrates there (young included), 25 here. Feed of goats, rabbits, ducks and pigs was not found.
Ranges that were looked up on 2026-12-24, in search summaries: about 200 eggs a year per hen
([Mother Earth News](https://www.motherearthnews.com/homesteading-and-livestock/food-self-sufficiency-zm0z12onzkon/)); 545–1180 kg of
milk per goat ([Wisconsin](https://polk.extension.wisc.edu/files/2011/08/DairyGOATSFactSheet06.pdf)), here 500; honey 34–51 kg per
colony in Germany and Sweden, 11 kg in Britain, here 15; about half of the weight lost in home composting
([Imperial College](https://imperial.ac.uk/media/imperial-college/research-centres-and-groups/environmental-and-water-resource-engineering/ecwm/phase-1/Summary.PDF)).
**Off the fields** (`balance.js`), read in the sources themselves on 2026-12-30:
- Straw, 450 g per kg of grain: of a wheat crop with 11.0 t of grain about half of the other 9 t of dry matter can be baled
  ([AHDB](https://ahdb.org.uk/knowledge-library/the-main-components-of-yield-in-wheat)); used for the other grains too.
- Phacelia, 1 kg per m² for the heap: about 2.3 kg of fresh growth per m² ([WUR](https://edepot.wur.nl/475851)). Mustard was not looked up.
- Clover replaces 80 % of the manure of the next crop: in a trial at Nagele it was worth 55 kg of nitrogen per ha to that crop
  ([Ekoland 1997](https://edepot.wur.nl/110332)). The 25 t of manure per ha of the app hold about 64 kg that works in the first year: 6.4 kg
  per tonne ([RVO table 11](https://www.rvo.nl/sites/default/files/2026-10/Tabel%2011%20-%20Normen%20en%20mestcodes%20aanvoer%20en%20afvoer%20%28dierlijke%29%20mest%20-%20oktober2026.pdf)), 40 % of it working ([RVO table 9](https://www.rvo.nl/sites/default/files/2026-06/Tabel%209%20-%20Werkzame%20stikstof%20landbouwgrond%20-%202026.pdf), search summary). The other matters in manure are not replaced.
- Manure: [CBS](https://www.cbs.nl/nl-nl/longread/rapportages/2026/dierlijke-mest-en-mineralen-2025?onepage=true) counts 1220 kg a year for a dairy goat (here 700, on the safe side) and for a laying hen 18 kg of
  (drier) barn manure with 0.78 kg of nitrogen excreted; the 13 kg of pellets that a hen replaces here hold about 0.5 kg.
- Two centimetres of compost a year is less than the 1–2 inches that [Colorado State](https://extension.colostate.edu/resource/vegetable-gardens-soil-management-and-fertilization/) gives for beds older than three years, but more than
  the half inch it gives for compost with manure in it.
- Garden waste, 2 kg per m²: about 2 in a Polish study of 1150 households that compost, 0.95 to 3.24 in a Portuguese one ([MDPI](https://mdpi.com/2079-9276/9/1/8) and others, search summaries). Kitchen: 24.5 kg per head a year of peelings, coffee and the like
  that cannot be avoided, 53 kg with what is wasted (Voedingscentrum/CREM 2019, search summary); the app counts 30 (it was 60).
- Litres: 35 to 50 % of the weight is left and ripe compost weighs 0.5 to 0.7 kg a litre (search summaries), so 0.5 to 1 litre per kg; here 0.6.
The shopping list counts only what the fields gave last year.
**Pests** (`families.js`, `pestTasks`, the nets on the shopping list), looked up on 2026-12-30:
- Carrot fly: active May to October, eggs in late May and June and again in August and September ([RHS](https://www.rhs.org.uk/biodiversity/carrot-fly)); Dutch
  growers see the first flight from the middle of April. Leek moth: April to October ([RHS](https://www.rhs.org.uk/biodiversity/leek-moth)).
- Mesh of 1.3 mm stops carrot, cabbage root and onion fly, but not flea beetles and leek moth; edges at least 5 cm under the soil
  ([RHS](https://www.rhs.org.uk/prevention-protection/insect-proof-mesh)). That 0.8 mm keeps leek moth out is a claim of sellers.
- Carrots and onions in turns: fewer attacks while the onions are young, hardly any effect once they bulb
  ([Uvah and Coaker 1984](https://agris.fao.org/search/en/records/65deb2ea0f3e94b9e5d08c14), search summary). So the net stays the advice.
- Cabbage root fly: in Sweden first in mid-May to early June, again seven to eight weeks later; carrot fly there from mid-May in the south to late June in the north, its larvae do harm August to October; onion fly in June and August
  (growing sheets of [SLU](https://pub.epsilon.slu.se/), search summary). Dutch carrot fly flies until after September ([WUR](https://edepot.wur.nl/298635) and others, search summary), so its months now run to October.
- Rule of practice: the months of the other pests, moving them with the last frost (two weeks earlier to six later than De Bilt), 1.6 m² of
  net per m² of bed, a hoop per metre, a sticky card per 5 m² of greenhouse.

**Last resort against pests** (`SOS` in `families.js`), read on 2026-12-30. Substances only: the label decides about crop, dose and waiting days.
- The Netherlands: only products that the Ctgb approved for non-professional use, no salt, vinegar or other household products
  ([NVWA](https://www.nvwa.nl/onderwerpen/plant/gewasbescherming/gebruiken/particulier)). Uses from the [Ctgb register](https://toelatingen.ctgb.nl/) (its public API):
  iron(III) phosphate and rapeseed oil for the kitchen garden, Bacillus thuringiensis for cabbages, potassium bicarbonate and sulphur for
  mildew, fatty acid soap for fruiting vegetables and cabbages, mandipropamid for the kitchen garden, pyrethrins against flea beetles, onion oil against carrot fly, granulovirus for apples and pears.
- Sweden: a ban in gardens, allotments and private greenhouses since 2021 ([SFS 2014:425, chapter 2, 37 §](https://data.riksdagen.se/dokument/sfs-2014-425.text)); exempt substances in the
  [list of Kemikalieinspektionen](https://www.kemi.se/lagar-och-regler/lagstiftningar-inom-kemikalieomradet/bekampningsmedel/vaxtskyddsmedel/anvandning-av-vaxtskyddsmedel/forbud-mot-viss-anvandning-av-vaxtskyddsmedel/verksamma-amnen-som-ar-undantagna-forbudet-mot-viss-anvandning). Which class 3 products exist was not looked up.
- Rule of practice: two weeks between cutting blighted foliage and lifting, no spraying on flowers, pyrethrins harming bees and ladybirds, sulphur in hot weather, small caterpillars.

**What you see on a plant** (`ailments.js`), looked up on 2026-12-30, mostly in search summaries. Every complaint carries its own links in the app.
- Yellow leaves by age of the leaf, bolting, blossom end rot, splitting, greenback, mildews, rust, scab, clubroot, wireworms: RHS. Holes: UMass Extension. Seedlings: UC
  Master Gardeners, Minnesota. Fruit set (about 32 °C by day, 13 °C at night; sources differ by some degrees): Maryland, Ontario. Purple leaves: Texas A&M. Forked roots: Utah State.
- Weedkiller in manure: the test with beans from [NC State](https://content.ces.ncsu.edu/herbicide-carryover); not eating damaged plants from
  [Oregon State](https://extension.oregonstate.edu/sites/default/files/documents/em9307.pdf).
- Bitter cucurbits: do not eat, heat does not help, first taste a tiny raw piece ([ANSES](https://www.anses.fr/en/content/beware-inedible-gourds),
  [Poison Control](https://www.poison.org/articles/toxic-squash-syndrome-if-it-s-bitter-it-s-not-dinner)); the Swedish number from [Giftinformationscentralen](https://giftinformation.se/).
- Green potatoes: Consumentenbond and [BfR](https://www.bfr.bund.de/en/faq/solanine__glycoalkaloids__in_potatoes-204310.html). Mould on soft and firm produce: Voedingscentrum, 2016.
- Rule of practice: the order of the causes, thrips, leaf miners, virus, pigeons, cutworms, nematodes, sunburn, 15 to 18 °C for seedlings, 12 °C for growth, the test with ten seeds.

**Feed for poultry** (`POULTRY_MIX`, `plan/feed.js`), looked up in search summaries on 2026-12-24, not a ration by a nutritionist. Peas at
most 30 % and white-flowering field beans at most 5 % for laying hens: [SLU, 2024](https://slu.se/globalassets/ew/org/centrb/epok/dokument/fou-dokumentation/2024/helena-wall-presentation-ekodagar.pdf);
sunflower seed up to 5.6 % without fewer eggs: [Brazilian trial](https://doaj.org/article/2151f83a33334ad9903614b16569f3d3); 16 % protein or more:
[Alabama Extension](https://www.aces.edu/wp-content/uploads/2022/09/ANR-2913_FeedingtheLayingHen_080822L-G.pdf); oyster shell and grit apart:
[Oregon State](https://extension.oregonstate.edu/sites/default/files/documents/pnw477.pdf). Raw kidney beans harm birds too:
[FAO AGRIS](https://agris.fao.org/search/en/records/65de28280f3e94b9e5cb39b1). Leaving out rye and the parts of each grain are choices on the safe side.
The ban on feeding kitchen scraps is article 11(1)(b) of [Regulation (EC) 1069/2009](https://www.legislation.gov.uk/eur/2009/1069/article/11/data.html).
Eggs of hens kept at home: [RIVM, 15 April 2025](https://www.rivm.nl/nieuws/rivm-adviseert-geen-particuliere-eieren-meer-te-eten),
not to eat them in the Netherlands because of PFAS. Sweden: no advice of
Livsmedelsverket for people with their own hens was found (searched 2026-12-24). [Naturvårdsverket, 27 February 2025](https://www.naturvardsverket.se/49323e/contentassets/c719b2f79a23403ba488c136f68f8685/kunskap-om-pfas-i-livsmedel-och-miljo.pdf):
PFAS in the eggs of 19 of 20 hobby flocks, above the food limit in half of them; 10 of 13 in the city region, none of the three near a
polluted site and none of the three in the countryside. Registration of all poultry in Sweden: [Livsmedelsverket](https://kontrollwiki.livsmedelsverket.se/artikel/print/pdf/869).
 Do not take the warning out while that advice stands.

## Preserving (`preserve.js`)

Rules of practice. These safety limits were read in the sources on 2026-12-30:

- Vegetables that are not sour only from a pressure canner; tomatoes with 2 tablespoons of bottled lemon juice per litre:
  [Penn State Extension](https://extension.psu.edu/acidifying-canned-products-for-safety),
  [Virginia Tech](https://pubs.ext.vt.edu/348/348-585.html), [NCHFP](https://nchfp.uga.edu/newsflash/acidifying-tomatoes-when-canning).
- Botulism with home-made preserves: [RIVM](https://www.rivm.nl/botulisme) and
  [Livsmedelsverket L 2021 no. 16](https://www.livsmedelsverket.se/globalassets/publikationsdatabas/rapporter/2021/l-2021-nr-16-heminlaggning-av-gronsaker_.pdf),
  also for vegetables in oil.

- Times in boiling water, at most 1 litre and up to 300 m above the sea: crushed hot tomatoes 45 minutes, but
  [raw whole ones](https://nchfp.uga.edu/how/can/how-do-i-can-tomatoes/whole-or-halved-tomatoes-packed-raw-without-added-liquid/) 85, so the app says 85 for all; [berries](https://nchfp.uga.edu/how/can/how-do-i-can-fruit/berries-whole/) 15–20,
  [plums](https://nchfp.uga.edu/how/can/how-do-i-can-fruit/plums-halved-or-whole/) 20–25, [apples](https://nchfp.uga.edu/how/can/how-do-i-can-fruit/apples-sliced/) 20; the app says 30 for fruit. Until then it said 85–90 °C and 45 minutes.
- [Voedingscentrum](https://www.voedingscentrum.nl/encyclopedie/wecken.aspx): only fruit is suited to canning at home; it advises against vegetables and meat.
- The Swedish 1-2-3 brine has a good margin (pH 2.5); vinegar of 6 % has to be doubled against ättika of 12 % (Livsmedelsverket, the report above, which also
  wants vegetables in oil at 3 °C or colder). Herbs in oil: 2 to 4 days in the refrigerator ([Penn State](https://extension.psu.edu/how-to-safely-make-infused-oils)).

- Vegetables under pressure (`PRESSURE`): minutes for a quart jar from the nine NCHFP recipes the app links to; equipment, venting 10 minutes, starting again after a drop in pressure and
  cooling from its page on [canners](https://nchfp.uga.edu/how/can/general-information/recommended-canners/). A quart is 0.95 litre, so larger jars have no tested time. Boiling before eating is 10 minutes there and 15 at Voedingscentrum: the app
  says 15. Measuring pH: [University of Minnesota](https://extension.umn.edu/cottage-food/using-ph-meter-test-cottage-foods) (4.6 or lower); the margin of 4.2 is a rule of practice. Registering for sale: search summaries of NVWA and Livsmedelsverket.

The lemon juice, the salt for fermenting and drying were compared in search summaries only. Follow the authority in your country when in doubt.

## Recipes (`recipes.js`)

Written for this app from general knowledge of Dutch and Swedish home cooking, **not cooked and tested one by one**. The texts on
beans, jars and oil follow the safety limits above; bitter squash, ergot and rhubarb leaves are common food-safety advice.

## Forecast

[Open-Meteo](https://open-meteo.com/), CC BY 4.0, only after you turn it on, with the position of the weather station.
