// Plant families: the years a bed should rest before the same family returns, and the usual trouble per family.
// Source of the rotation years: common practice in Dutch and Swedish kitchen gardening (rule of practice, not a standard).
// Names and advice are written in the three languages here: [English, Dutch, Swedish].

export const FAMILIES = {
  solanum: { rest: 4, color: '#c0504d', name: ['Nightshades', 'Nachtschade', 'Potatisväxter'] },
  brassica: { rest: 4, color: '#4f81bd', name: ['Cabbages', 'Kruisbloemigen', 'Kålväxter'] },
  allium: { rest: 4, color: '#9b7fc4', name: ['Onions', 'Uien', 'Lökväxter'] },
  umbel: { rest: 4, color: '#e8923a', name: ['Carrot family', 'Schermbloemigen', 'Flockblommiga'] },
  legume: { rest: 4, color: '#6a9f3f', name: ['Peas and beans', 'Vlinderbloemigen', 'Ärtväxter'] },
  cucurbit: { rest: 3, color: '#d9b22c', name: ['Cucumbers and pumpkins', 'Komkommerachtigen', 'Gurkväxter'] },
  beet: { rest: 3, color: '#a8386b', name: ['Beet and spinach', 'Bieten en spinazie', 'Betor och spenat'] },
  daisy: { rest: 2, color: '#5bb39a', name: ['Lettuce and daisies', 'Composieten', 'Korgblommiga'] },
  grass: { rest: 2, color: '#c9a45c', name: ['Cereals and maize', 'Granen en maïs', 'Spannmål och majs'] },
  mint: { rest: 0, color: '#7a9e87', name: ['Mint family', 'Lipbloemigen', 'Kransblommiga'] },
  rose: { rest: 4, color: '#d46a8c', name: ['Rose family (fruit)', 'Roosachtigen (fruit)', 'Rosväxter (frukt)'] },
  other: { rest: 0, color: '#8a8f98', name: ['Other', 'Overig', 'Övriga'] },
};

export const PESTS = [
  { id: 'blight', fam: ['solanum'], crops: ['potato', 'potato-early', 'tomato', 'tomato-cherry'], months: [6, 9], name: ['Late blight', 'Phytophthora (aardappelziekte)', 'Bladmögel'],
    do: ['Keep leaves dry and airy, grow tomatoes under a roof, choose resistant varieties. Remove sick leaves at once; do not compost sick tubers.', 'Houd het blad droog en luchtig, teel tomaten onder een dak en kies resistente rassen. Haal ziek blad direct weg; zieke knollen niet op de composthoop.', 'Håll bladen torra och luftiga, odla tomater under tak och välj motståndskraftiga sorter. Ta bort sjuka blad genast; kompostera inte sjuka knölar.'] },
  { id: 'clubroot', fam: ['brassica'], months: [5, 10], name: ['Clubroot', 'Knolvoet', 'Klumprotsjuka'],
    do: ['Rotate at least 4 years (7 after an attack), lime to pH 7 or higher, never move soil from an infected bed.', 'Minstens 4 jaar wisselteelt (7 na een aantasting), bekalken tot pH 7 of hoger, nooit grond van een besmet bed verplaatsen.', 'Minst 4 års växtföljd (7 efter angrepp), kalka till pH 7 eller högre, flytta aldrig jord från en smittad bädd.'] },
  { id: 'cabbage-fly', fam: ['brassica'], months: [4, 9], name: ['Cabbage root fly and caterpillars', 'Koolvlieg en rupsen', 'Kålfluga och kållarver'],
    do: ['Cover with insect net from planting day, closed at the edges. Look under the leaves every week.', 'Dek vanaf de plantdag af met insectengaas, rondom dicht. Kijk elke week onder het blad.', 'Täck med insektsnät från planteringsdagen, tätt i kanterna. Titta under bladen varje vecka.'] },
  { id: 'carrot-fly', fam: ['umbel'], months: [5, 9], name: ['Carrot fly', 'Wortelvlieg', 'Morotsfluga'],
    do: ['Insect net from sowing, or sow after the first flight (June). Thin on a windless evening and take the thinnings away.', 'Insectengaas vanaf het zaaien, of zaai na de eerste vlucht (juni). Dun uit op een windstille avond en voer het loof af.', 'Insektsnät från sådd, eller så efter första flygningen (juni). Gallra en vindstilla kväll och ta bort blasten.'] },
  { id: 'onion-rot', fam: ['allium'], months: [5, 9], name: ['White rot, onion fly and leek moth', 'Witrot, uienvlieg en preimot', 'Vitröta, lökfluga och purjolöksmal'],
    do: ['Long rotation, insect net from April. Destroy plants with white mould at the base; the fungus survives for many years.', 'Ruime vruchtwisseling, insectengaas vanaf april. Vernietig planten met witte schimmel aan de voet; die overleeft vele jaren.', 'Lång växtföljd, insektsnät från april. Förstör plantor med vitt mögel vid basen; svampen överlever i många år.'] },
  { id: 'bean-seed-fly', fam: ['legume'], months: [4, 7], name: ['Black bean aphid and seed fly', 'Zwarte bonenluis en bonenvlieg', 'Bönbladlus och stjälkfluga'],
    do: ['Sow in warm soil so that seedlings grow away fast. Pinch out the tops of broad beans when the first pods set.', 'Zaai in warme grond, dan groeien de kiemplanten snel weg. Top tuinbonen zodra de eerste peulen zetten.', 'Så i varm jord så att groddplantorna växer undan fort. Toppa bondbönor när de första baljorna bildas.'] },
  { id: 'mildew', fam: ['cucurbit'], months: [7, 10], name: ['Powdery mildew', 'Echte meeldauw', 'Mjöldagg'],
    do: ['Water at the base, give space and air, remove the oldest leaves.', 'Geef water aan de voet, zorg voor ruimte en lucht, haal het oudste blad weg.', 'Vattna vid roten, ge plats och luft, ta bort de äldsta bladen.'] },
  { id: 'slugs', fam: ['daisy', 'brassica', 'cucurbit', 'legume'], months: [4, 10], name: ['Slugs', 'Slakken', 'Sniglar'],
    do: ['Collect them in the evening, keep the edges of the beds short and dry, water in the morning. Spanish slugs: act early in spring.', 'Zoek ze \'s avonds weg, houd de bedranden kort en droog, geef \'s ochtends water. Begin vroeg in het voorjaar.', 'Plocka dem på kvällen, håll kanterna korta och torra, vattna på morgonen. Mördarsnigel: börja tidigt på våren.'] },
  { id: 'flea-beetle', fam: ['brassica', 'beet'], months: [4, 7], name: ['Flea beetles and beet leaf miner', 'Aardvlooien en bietenvlieg', 'Jordloppor och betfluga'],
    do: ['Keep the seedbed moist and cover it with fleece or net. Pick off mined leaves.', 'Houd het zaaibed vochtig en dek af met vliesdoek of gaas. Pluk aangetast blad weg.', 'Håll såbädden fuktig och täck med väv eller nät. Plocka bort angripna blad.'] },
  { id: 'greenhouse', fam: ['solanum', 'cucurbit'], greenhouse: true, months: [5, 9], name: ['Whitefly and spider mite', 'Wittevlieg en spint', 'Vita flygare och spinn'],
    do: ['Ventilate, hang yellow sticky cards, release ichneumon wasps or predatory mites early. Dry air makes spider mite worse: spray the paths.', 'Ventileer, hang gele vangplaten op, zet vroeg sluipwespen of roofmijten uit. Droge lucht bevordert spint: sproei de paden nat.', 'Vädra, häng upp gula klisterskivor, sätt ut parasitsteklar eller rovkvalster tidigt. Torr luft gynnar spinn: vattna gångarna.'] },
  { id: 'fruit', fam: ['rose'], months: [4, 9], name: ['Scab, codling moth and grey mould', 'Schurft, fruitmot en vruchtrot', 'Skorv, äppelvecklare och gråmögel'],
    do: ['Open pruning, clear fallen leaves and fruit, thin the fruit in June. Straw under strawberries keeps them dry.', 'Snoei open, ruim gevallen blad en fruit op, dun de vruchten in juni. Stro onder aardbeien houdt ze droog.', 'Beskär luftigt, ta bort fallna löv och frukter, gallra i juni. Halm under jordgubbarna håller dem torra.'] },
  { id: 'cereal', fam: ['grass'], months: [5, 8], name: ['Birds, lodging and ergot', 'Vogels, legering en moederkoren', 'Fåglar, liggsäd och mjöldryga'],
    do: ['Net or scare birds when the grain fills. Do not overfeed (the crop falls over). Black ergot grains in rye are poisonous: sort them out.', 'Net of vogelverschrikker zodra de korrel vult. Niet te veel mest (dan gaat het liggen). Zwarte korrels (moederkoren) in rogge zijn giftig: uitzoeken.', 'Nät eller fågelskrämma när kärnan fylls. Gödsla inte för mycket (då blir det liggsäd). Svarta korn (mjöldryga) i råg är giftiga: sortera bort dem.'] },
];
