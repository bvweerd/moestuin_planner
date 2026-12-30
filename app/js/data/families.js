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

/**
 * The last resort per pest and country: active substances, never brands or doses, because the label decides. Looked up on
 * 2026-12-30 in the register of the Ctgb and the list of Kemikalieinspektionen (docs/sources.md); approvals lapse.
 */
const SOAP_SE = ['Potassium salts of fatty acids (insecticidal soap). Pyrethrins are not allowed in a private garden in Sweden.', 'Kaliumzouten van vetzuren (insectenzeep). Pyrethrinen mogen in Zweden niet in een particuliere tuin.', 'Kaliumsalter av fettsyror (insektssåpa). Pyretriner får inte användas i en privat trädgård i Sverige.'];
const MILDEW = ['Potassium bicarbonate or sulphur, at the first white spots. Sulphur can burn leaves in hot weather.', 'Kaliumwaterstofcarbonaat of zwavel, bij de eerste witte plekken. Zwavel kan bij heet weer het blad verbranden.', 'Kaliumvätekarbonat eller svavel, vid de första vita fläckarna. Svavel kan bränna bladen i varmt väder.'];
const SLUG = ['Slug pellets with iron(III) phosphate, thinly spread. Avoid metaldehyde: it is poisonous to dogs, cats and hedgehogs.', 'Slakkenkorrels met ijzer(III)fosfaat, dun gestrooid. Vermijd metaldehyde: dat is giftig voor honden, katten en egels.', 'Snigelkorn med järn(III)fosfat, tunt utspridda. Undvik metaldehyd: det är giftigt för hundar, katter och igelkottar.'];
const NO_CURE = ['We found no product that saves the crop. Take sick plants away, not onto the compost, and grow this family elsewhere in the coming years.', 'We vonden geen middel dat de oogst redt. Haal zieke planten weg, niet op de composthoop, en teel deze familie de komende jaren ergens anders.', 'Vi hittade inget medel som räddar skörden. Ta bort sjuka plantor, inte till komposten, och odla familjen på en annan plats de närmaste åren.'];
const BLIGHT = 'Cut the foliage of potatoes off and take it away, wait at least two weeks and then lift them; pick healthy tomatoes.';
export const SOS = {
  blight: {
    NL: [`${BLIGHT} A product with mandipropamid only prevents; it does not cure sick plants.`, 'Snijd het loof van aardappels af en voer het weg, wacht minstens twee weken en rooi dan; pluk de gezonde tomaten. Een middel met mandipropamid werkt alleen voorkomend; zieke planten geneest het niet.', 'Skär av potatisblasten och ta bort den, vänta minst två veckor och ta sedan upp potatisen; plocka friska tomater. Ett medel med mandipropamid förebygger bara; det botar inte sjuka plantor.'],
    SE: [`${BLIGHT} We found no product for private gardens.`, 'Snijd het loof van aardappels af en voer het weg, wacht minstens twee weken en rooi dan; pluk de gezonde tomaten. We vonden geen middel voor particuliere tuinen.', 'Skär av potatisblasten och ta bort den, vänta minst två veckor och ta sedan upp potatisen; plocka friska tomater. Vi hittade inget medel för privata trädgårdar.'],
  },
  'cabbage-fly': {
    NL: ['Against caterpillars: Bacillus thuringiensis (kurstaki), while they are still small. Against the maggots of the root fly there is only the net.', 'Tegen rupsen: Bacillus thuringiensis (kurstaki), zolang ze nog klein zijn. Tegen de maden van de koolvlieg helpt alleen het gaas.', 'Mot larver: Bacillus thuringiensis (kurstaki), medan de är små. Mot kålflugans larver hjälper bara nätet.'],
    SE: ['Pick caterpillars off every day. Bacillus thuringiensis (aizawai) is exempt from the ban, but check whether a product of class 3 exists. Against the root fly there is only the net.', 'Pluk rupsen elke dag weg. Bacillus thuringiensis (aizawai) valt buiten het verbod, maar kijk na of er een middel van klasse 3 is. Tegen de koolvlieg helpt alleen het gaas.', 'Plocka bort larver varje dag. Bacillus thuringiensis (aizawai) är undantagen från förbudet, men kontrollera om det finns ett medel i klass 3. Mot kålflugan hjälper bara nätet.'],
  },
  'bean-seed-fly': {
    NL: ['Against aphids: hose them off first; then rapeseed oil. It has to touch the insects.', 'Tegen luizen: spuit ze eerst weg met water; daarna koolzaadolie. Het moet de luizen raken.', 'Mot bladlöss: spola först bort dem med vatten; sedan rapsolja. Den måste träffa lössen.'],
    SE: SOAP_SE,
  },
  'carrot-fly': {
    NL: ['Nothing helps once the maggots are in the root: lift the carrots early and use the good ones first. Onion oil may be used as a scent that keeps the fly away; the net does more.', 'Zitten de maden in de wortel, dan helpt niets meer: rooi vroeg en eet de goede eerst op. Uienolie mag als geur die de vlieg weghoudt; het gaas doet meer.', 'När larverna sitter i roten hjälper inget: skörda tidigt och ät de friska först. Lökolja får användas som doft som håller flugan borta; nätet gör mer.'],
    SE: ['Nothing helps once the maggots are in the root: lift the carrots early and use the good ones first. Next time the net from sowing.', 'Zitten de maden in de wortel, dan helpt niets meer: rooi vroeg en eet de goede eerst op. Volgende keer het gaas vanaf het zaaien.', 'När larverna sitter i roten hjälper inget: skörda tidigt och ät de friska först. Nästa gång nätet från sådden.'],
  },
  'flea-beetle': {
    NL: ['Against flea beetles: pyrethrins, only on seedlings that would otherwise die. They also kill bees and ladybirds. Bigger plants outgrow the damage.', 'Tegen aardvlooien: pyrethrinen, alleen op kiemplanten die anders doodgaan. Ze doden ook bijen en lieveheersbeestjes. Grotere planten groeien er overheen.', 'Mot jordloppor: pyretriner, bara på groddplantor som annars dör. De dödar också bin och nyckelpigor. Större plantor växer ifrån skadan.'],
    SE: ['Sow again under a fine net; bigger plants outgrow the damage. Pyrethrins are not allowed in a private garden in Sweden.', 'Zaai opnieuw onder fijn gaas; grotere planten groeien er overheen. Pyrethrinen mogen in Zweden niet in een particuliere tuin.', 'Så om under ett fint nät; större plantor växer ifrån skadan. Pyretriner får inte användas i en privat trädgård i Sverige.'],
  },
  clubroot: { NL: NO_CURE, SE: NO_CURE },
  'onion-rot': { NL: NO_CURE, SE: NO_CURE },
  mildew: { NL: MILDEW, SE: MILDEW },
  slugs: { NL: SLUG, SE: SLUG },
  greenhouse: {
    NL: ['Rapeseed oil or potassium salts of fatty acids (insecticidal soap), under the leaves too. They also kill the wasps and mites that you released.', 'Koolzaadolie of kaliumzouten van vetzuren (insectenzeep), ook onder het blad. Ze doden ook de sluipwespen en roofmijten die je hebt uitgezet.', 'Rapsolja eller kaliumsalter av fettsyror (insektssåpa), även under bladen. De dödar också de parasitsteklar och rovkvalster som du har satt ut.'],
    SE: SOAP_SE,
  },
  fruit: {
    NL: ['Against codling moth: codling moth granulovirus, when the eggs hatch. Against grey mould: only pick it off.', 'Tegen fruitmot: het fruitmotvirus (granulosevirus), als de eitjes uitkomen. Tegen vruchtrot: alleen wegplukken.', 'Mot äppelvecklare: granulosvirus, när äggen kläcks. Mot gråmögel: bara plocka bort.'],
    SE: ['Pick off affected fruit and take it away; hang up pheromone traps for the moth. For anything else look in the register.', 'Pluk aangetast fruit weg en voer het af; hang feromoonvallen voor de mot op. Kijk voor iets anders in het register.', 'Plocka bort angripen frukt; häng upp feromonfällor för vecklaren. Sök i registret efter annat.'],
  },
};
export const SOS_RULES = {
  NL: ['First pick off, hose off and cut away. Use a product only when you would lose the crop, and only one with a Dutch approval number (five digits and N) for non-professional use on this crop. Follow the label: dose, protection and days until harvest. Spray in the evening, never on flowers with bees. No salt, cleaning vinegar, chlorine or other household products.', 'Eerst wegplukken, afspuiten met water en wegknippen. Gebruik een middel alleen als je anders de oogst kwijt bent, en alleen een middel met een Nederlands toelatingsnummer (vijf cijfers en N) voor niet-professioneel gebruik in dit gewas. Volg het etiket: dosering, bescherming en dagen tot de oogst. Spuit ’s avonds, nooit op bloemen met bijen. Geen zout, schoonmaakazijn, chloor of andere huishoudmiddelen.', 'Plocka, spola och klipp bort först. Använd ett medel bara när du annars förlorar skörden, och bara ett med nederländskt godkännandenummer (fem siffror och N) för icke-yrkesmässig användning i grödan. Följ etiketten: dos, skydd och dagar till skörd. Spruta på kvällen, aldrig på blommor med bin. Inget salt, städättika, klor eller andra hushållsmedel.'],
  SE: ['First pick off, hose off and cut away. In Sweden most plant protection products are banned in gardens, allotments and private greenhouses; only a few low-risk substances are exempt. Use only an approved product of class 3 for this crop, and follow the label: dose, protection and days until harvest. No salt, vinegar, soap or other household products.', 'Eerst wegplukken, afspuiten met water en wegknippen. In Zweden zijn de meeste middelen verboden in tuinen, volkstuinen en particuliere kassen; alleen enkele stoffen met een laag risico zijn uitgezonderd. Gebruik alleen een toegelaten middel van klasse 3 voor dit gewas, en volg het etiket: dosering, bescherming en dagen tot de oogst. Geen zout, azijn, zeep of andere huishoudmiddelen.', 'Plocka, spola och klipp bort först. I Sverige är de flesta växtskyddsmedel förbjudna i trädgårdar, på kolonilotter och i privata växthus; bara några ämnen med låg risk är undantagna. Använd bara ett godkänt medel i klass 3 för grödan, och följ etiketten: dos, skydd och dagar till skörd. Inget salt, ingen ättika, såpa eller andra hushållsmedel.'],
};
export const SOS_REGISTER = { NL: 'https://toelatingen.ctgb.nl/', SE: 'https://www.kemi.se/bkmreg/bekampningsmedelsregistret' };
