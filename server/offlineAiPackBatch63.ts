// Knowledge batch 63 for Arise Offline AI (Dec 25, 2026), sent from the server. Probed first: "what is the tallest
// mountain in Africa" and "the longest river in Asia" were answered with the world's (Everest, the Nile), and state
// flowers, state mottos, national flowers and plug types weren't known. So this batch has: the highest mountain, longest
// river, largest lake, largest desert and largest city of each continent; the national flower, bird, animal, tree,
// sport and anthem of countries; the flower, tree and motto of every US state; and the plugs and voltage of countries.
// Every line is "key ; key => answer", built from the tables below.

const CONTINENTS: Record<string, string[]> = {
  africa: ["africa", "african"],
  asia: ["asia", "asian"],
  europe: ["europe", "european"],
  "north america": ["north america", "north american"],
  "south america": ["south america", "south american"],
  australia: ["australia", "oceania", "australian"],
  antarctica: ["antarctica", "antarctic"],
};

/** continent|measure|answer. Measures: mountain, river, lake, desert, city. */
export const CONTINENT_FACTS = `
africa|mountain|Mount Kilimanjaro in Tanzania is Africa's highest mountain, about 5,895 m (19,341 ft). It's a dormant volcano with three cones and the tallest free-standing mountain in the world, rising alone from the plains. Climbers can reach the top, Uhuru Peak, without ropes, but the thin air makes altitude sickness the main danger.
africa|river|The Nile is Africa's longest river, about 6,650 km (4,130 miles), usually listed as the longest in the world. It flows north through 11 countries into the Mediterranean, from its two main branches, the White Nile from Lake Victoria and the Blue Nile from Ethiopia, which meet at Khartoum, Sudan.
africa|lake|Lake Victoria is Africa's largest lake, about 68,800 km² (26,600 sq mi), shared by Uganda, Kenya and Tanzania. It's the largest tropical lake in the world and the second-largest freshwater lake by area, after Lake Superior. Africa's deepest lake is Lake Tanganyika, about 1,470 m (4,820 ft) deep.
africa|desert|The Sahara is Africa's largest desert, about 9.2 million km² (3.6 million sq mi), covering most of North Africa, nearly the size of the United States. It's the largest hot desert in the world; only the cold deserts of Antarctica and the Arctic are bigger. The Kalahari and the Namib are in southern Africa.
africa|city|Africa's largest cities are Lagos in Nigeria, Cairo in Egypt and Kinshasa in the Democratic Republic of the Congo, each with well over 15 million people in its metro area by most estimates. Cairo and Lagos trade places depending on how the city's edges are drawn.
asia|mountain|Mount Everest, on the border of Nepal and China (Tibet), is Asia's and the world's highest mountain, about 8,849 m (29,032 ft) above sea level. In fact, all 14 of the world's peaks over 8,000 m (26,247 ft) are in Asia, in the Himalaya and Karakoram, including K2, the second-highest.
asia|river|The Yangtze in China is Asia's longest river, about 6,300 km (3,900 miles), and the third-longest in the world after the Nile and the Amazon. It's also the longest river that flows within a single country. It runs from the Tibetan Plateau to the East China Sea at Shanghai, and the Three Gorges Dam crosses it.
asia|lake|The Caspian Sea, on the border of Europe and Asia, is the largest lake in the world, about 371,000 km² (143,000 sq mi), and it's salty. Lake Baikal in Siberia, Russia, is the deepest lake on Earth, about 1,642 m (5,387 ft), and holds about a fifth of the world's unfrozen fresh surface water.
asia|desert|The Arabian Desert, covering most of the Arabian Peninsula, is Asia's largest desert, about 2.3 million km² (900,000 sq mi), and holds the Rub' al Khali, the largest continuous sand sea in the world. The Gobi, in Mongolia and China, is the largest desert in East Asia, about 1.3 million km² (500,000 sq mi), and a cold desert.
asia|city|Tokyo, Japan, is Asia's and the world's largest metro area by most counts, with about 37 million people. Other giants include Delhi, Shanghai, Dhaka, Mumbai, Beijing, Osaka and Jakarta. Depending on how city limits are drawn, Delhi or Jakarta is sometimes ranked first.
europe|mountain|Mount Elbrus in Russia's Caucasus Mountains is usually called Europe's highest mountain, about 5,642 m (18,510 ft), a dormant volcano with two summits. If the Caucasus is counted as Asia, the highest is Mont Blanc in the Alps, on the border of France and Italy, about 4,806 m (15,770 ft).
europe|river|The Volga in Russia is Europe's longest river, about 3,530 km (2,190 miles), flowing into the Caspian Sea, and it's called Russia's national river. The Danube is second, about 2,850 km (1,770 miles), and flows through 10 countries, more than any other river, passing Vienna, Budapest and Belgrade.
europe|lake|Lake Ladoga in northwestern Russia, near St. Petersburg, is the largest lake entirely in Europe, about 17,700 km² (6,800 sq mi). Lake Vänern in Sweden is the largest in the European Union, and the Caspian Sea, on the Europe-Asia border, is larger than all of them.
europe|desert|Europe has no large true desert. The Tabernas Desert in Almería, Spain, is often called Europe's only desert, a dry badlands region used to film many Western movies. Iceland's highlands, with very little plant life, are sometimes called a cold desert, and Russia's Caspian lowlands are semi-desert.
europe|city|Istanbul, Turkey, which spans Europe and Asia, is Europe's largest city, with about 15.7 million people. Moscow, about 13 million, is the largest city entirely in Europe, followed by London and Paris, each with about 9 to 13 million in their metro areas, depending on how they're measured.
north america|mountain|Denali in Alaska is North America's highest mountain, about 6,190 m (20,310 ft). Its base-to-peak rise of about 5,500 m (18,000 ft) is bigger than Everest's. It was officially named Mount McKinley from 1917 to 2015 and again by a 2025 US order, while the state of Alaska and its national park still use Denali.
north america|river|The Missouri is North America's longest single river, about 3,770 km (2,340 miles), just ahead of the Mississippi, about 3,730 km (2,320 miles). Together, the Mississippi-Missouri system is about 6,275 km (3,900 miles), the fourth-longest in the world. The Mackenzie is Canada's longest.
north america|lake|Lake Superior, on the US-Canada border, is North America's largest lake and the largest freshwater lake in the world by area, about 82,100 km² (31,700 sq mi). It holds enough water to cover all of North and South America about 30 cm (1 ft) deep. Great Bear Lake is the largest lake entirely in Canada.
north america|desert|The Chihuahuan Desert, in northern Mexico and the southwestern US, is usually called North America's largest desert, roughly 500,000 km² (190,000 sq mi). The Great Basin, mostly in Nevada and Utah, is the largest desert in the US, and the Mojave holds Death Valley, the hottest, driest place on the continent.
north america|city|Mexico City is North America's largest city, with about 22 million people in its metro area. New York City is the largest in the US, about 8.5 million in the city and about 20 million in the metro area, followed by Los Angeles. Toronto is Canada's largest city.
south america|mountain|Aconcagua in Argentina, in the Andes near the Chilean border, is South America's highest mountain, about 6,961 m (22,838 ft). It's the highest mountain outside Asia and in both the Western and Southern Hemispheres. The Andes are the longest continental mountain range in the world.
south america|river|The Amazon is South America's longest river, about 6,400 km (4,000 miles), and some measurements say it's longer than the Nile. It carries more water than any other river, about a fifth of all the river water reaching the oceans, and flows from the Peruvian Andes across Brazil to the Atlantic.
south america|lake|Lake Titicaca, on the border of Peru and Bolivia, is South America's largest freshwater lake, about 8,372 km² (3,232 sq mi), and at about 3,812 m (12,507 ft) it's often called the highest navigable lake in the world. Lake Maracaibo in Venezuela is larger but is a brackish lagoon open to the sea.
south america|desert|The Patagonian Desert in Argentina and Chile is South America's largest desert, about 670,000 km² (260,000 sq mi), a cold, windy steppe. The Atacama Desert in Chile is smaller but the driest non-polar desert on Earth; some weather stations there have never recorded rain.
south america|city|São Paulo, Brazil, is South America's largest city, with about 22 million people in its metro area, and the largest city in the Southern Hemisphere. Buenos Aires, Rio de Janeiro, Lima and Bogotá are also among the continent's largest.
australia|mountain|Mount Kosciuszko, 2,228 m (7,310 ft), in the Snowy Mountains of New South Wales, is the highest mountain on mainland Australia. Counting the whole continent of Australia-Oceania, including New Guinea, the highest is Puncak Jaya in Indonesia's Papua province, about 4,884 m (16,024 ft).
australia|river|The Murray River is Australia's longest river, about 2,508 km (1,558 miles), flowing from the Australian Alps to the sea in South Australia. With the Darling and other tributaries, the Murray-Darling system drains about a seventh of the continent and waters much of its farmland.
australia|lake|Kati Thanda-Lake Eyre in South Australia is Australia's largest lake, about 9,500 km² (3,700 sq mi) when full, and its lowest point, about 15 m (49 ft) below sea level. It's usually a dry salt flat and fills completely only a few times a century, when it draws huge flocks of birds.
australia|desert|The Great Victoria Desert, in Western and South Australia, is Australia's largest desert, about 349,000 km² (135,000 sq mi). Australia is the driest inhabited continent, and about a fifth of it is desert, including the Great Sandy, Tanami and Simpson Deserts.
australia|city|Sydney and Melbourne are Australia's largest cities, each with about 5 million people; Melbourne's urban area passed Sydney's in 2023 by one official measure. Brisbane and Perth are next. In Oceania, Auckland, New Zealand, has about 1.7 million.
antarctica|mountain|Mount Vinson, or the Vinson Massif, in the Ellsworth Mountains, is Antarctica's highest mountain, about 4,892 m (16,050 ft). It's one of the Seven Summits that climbers aim for, the highest peak on each continent, and it's extremely cold and remote.
antarctica|river|The Onyx River is Antarctica's longest river, about 32 km (20 miles), flowing for only a few weeks each summer from glacier meltwater in the Wright Valley. It flows inland, away from the sea, into Lake Vanda. Most of Antarctica's water is locked in ice up to about 4.8 km (3 miles) thick.
antarctica|lake|Lake Vostok is Antarctica's largest known lake, about 12,500 km² (4,800 sq mi), hidden under about 4 km (2.5 miles) of ice. It has been sealed off for possibly millions of years, and it's one of hundreds of subglacial lakes under the ice sheet.
antarctica|desert|Antarctica itself is the largest desert in the world, about 14 million km² (5.4 million sq mi). A desert is a place with very little precipitation, and much of Antarctica gets less than 5 cm (2 inches) of snow-water a year. Its Dry Valleys haven't had rain for about 2 million years.
antarctica|city|Antarctica has no cities and no permanent residents. Its largest settlement is McMurdo Station, a US research base that holds about 1,000 people in summer and a few hundred in winter. About 30 countries run research stations there under the Antarctic Treaty.
`;

const MEASURE_KEYS: Record<string, string[]> = {
  mountain: ["highest|tallest|biggest mountain|mountains|peak|point"],
  river: ["longest|biggest|largest river|rivers"],
  lake: ["largest|biggest|deepest lake|lakes"],
  desert: ["largest|biggest desert|deserts"],
  city: ["largest|biggest city|cities", "most populous|populated city|cities"],
};

/** country|other names|answer: national flower, bird, animal, tree, sport and anthem. */
export const NATIONAL_SYMBOLS = `
united states|usa,america,us,american|The US national flower is the rose (since 1986), its national bird is the bald eagle (made official by law in 2024), its national mammal is the American bison (2016) and its national tree is the oak (2004). The national anthem is "The Star-Spangled Banner," and baseball is often called the national pastime.
canada|canadian|Canada's national symbols: its national tree is the maple, and the maple leaf is on its flag; its national animal is the beaver; and by a 1994 law its national sports are lacrosse in summer and ice hockey in winter. The national anthem is "O Canada." Canada has no official national flower; each province has its own.
mexico|mexican|Mexico's national flower is the dahlia, its national bird is the golden eagle, shown on its flag eating a snake on a cactus, and its national animal is the Xoloitzcuintle dog by some counts. The national anthem is the "Himno Nacional Mexicano," and charrería, Mexican horsemanship, is its official national sport.
united kingdom|uk,britain,british|The UK's nations each have a floral emblem: the rose for England, the thistle for Scotland, the daffodil (and leek) for Wales, and the shamrock and flax for Northern Ireland. The lion is England's animal symbol, the robin is often called Britain's national bird, and the anthem is "God Save the King."
england|english|England's national flower is the red rose, a symbol since the Tudors, and its national animal is the lion, as on the England sports badges. Its patron saint is St. George, whose red cross is on the flag. England has no anthem of its own and uses "God Save the King."
scotland|scottish|Scotland's national flower is the thistle and its national animal is the unicorn, a symbol of purity and strength. Its patron saint is St. Andrew, whose white diagonal cross on blue is its flag. "Flower of Scotland" is its unofficial anthem, sung at sports games, and golf began there.
wales|welsh|Wales's national flower is the daffodil, and the leek is its national vegetable; both are worn on St. David's Day, March 1. Its national animal is the red dragon, shown on the Welsh flag, and its anthem is "Hen Wlad Fy Nhadau" ("Land of My Fathers"). Rugby is often called its national sport.
ireland|irish|Ireland's national symbols are the shamrock, a three-leaved clover worn on St. Patrick's Day, and the harp, which is on its coins and government seal. Its national anthem is "Amhrán na bhFiann" ("The Soldier's Song"), and Gaelic games, hurling and Gaelic football, are its national sports.
india|indian|India's national flower is the lotus, its national bird is the Indian peafowl (peacock), its national animal is the Bengal tiger and its national tree is the banyan. The national anthem is "Jana Gana Mana," written by Rabindranath Tagore. Field hockey is often called the national sport, though India has no official one.
japan|japanese|Japan has no official national flower, but the cherry blossom (sakura) and the chrysanthemum, the emblem of the imperial family, are its floral symbols. Its national bird is the green pheasant, and its national anthem, "Kimigayo," has one of the oldest lyrics of any anthem. Sumo is often called its national sport.
china|chinese|China has no official national flower, though the peony is often seen as one, and the giant panda is its best-known national animal. Its national anthem is "March of the Volunteers," and table tennis is often called its national sport.
south korea|korea,korean|South Korea's national flower is the Rose of Sharon, a kind of hibiscus called mugunghwa, whose name suggests "eternal blossom." Its national anthem is "Aegukga" ("Patriotic Song"), and taekwondo is its national sport. The tiger is often called its national animal.
france|french|France's best-known national symbols are the Gallic rooster, the iris, shown as the fleur-de-lis, and Marianne, a woman who stands for the Republic. France has no official national flower or animal. Its national anthem is "La Marseillaise," written in 1792, and its motto is "Liberté, égalité, fraternité."
germany|german|Germany's national animal is the eagle, shown on its coat of arms, and the cornflower is often called its national flower, though it isn't official. The national anthem is the third verse of "Das Lied der Deutschen," sung to music by Joseph Haydn. Soccer is its most popular sport.
italy|italian|Italy's national symbols include the Italian wolf and the strawberry tree, whose green leaves, white flowers and red berries match the flag. Its national anthem is "Il Canto degli Italiani," also called "Fratelli d'Italia," and soccer, or calcio, is its most popular sport.
spain|spanish|Spain's unofficial national flower is the red carnation and its best-known national animal is the bull. Its national anthem, the "Marcha Real," is one of the few in the world with no official words. Soccer is its most popular sport, and bullfighting is a contested tradition.
netherlands|dutch,holland|The tulip is often called the Netherlands' national flower, though it isn't official, and the lion is its national animal, shown on its coat of arms. Its national anthem, the "Wilhelmus," is often called the oldest in the world, with words from the 1500s. Orange is its national color.
russia|russian|Russia's best-known national animal is the brown bear, and chamomile is often called its national flower, though it isn't official. Its coat of arms shows a double-headed eagle, and its national anthem is the "State Anthem of the Russian Federation," set to the music of the Soviet anthem. Bandy and ice hockey are popular national sports.
ukraine|ukrainian|The sunflower is often called Ukraine's national flower, and the guelder rose (kalyna) and the trident on its coat of arms are national symbols. Its national anthem is "Shche ne vmerla Ukrainy" ("Ukraine Has Not Yet Perished"). Ukraine is one of the world's biggest growers of sunflowers.
australia|australian|Australia's national flower is the golden wattle, made official in 1988, and the kangaroo and emu, shown on its coat of arms, are its national animals. Its national anthem is "Advance Australia Fair," and its national colors are green and gold. Cricket and Australian rules football are its most popular sports.
new zealand|kiwi|New Zealand's national bird is the kiwi, a flightless bird, and New Zealanders are called Kiwis. The silver fern is its national plant symbol, worn by the All Blacks rugby team, and the kōwhai is often called its national flower. Its national anthems are "God Defend New Zealand" and "God Save the King," and rugby is its national sport.
south africa|south african|South Africa's national flower is the king protea, its national animal is the springbok, its national bird is the blue crane and its national tree is the real yellowwood. Its national anthem combines "Nkosi Sikelel' iAfrika" with "Die Stem" and is sung in five languages.
brazil|brazilian|Brazil's national tree is the pau-brasil (brazilwood), which gave the country its name, and its national bird is the rufous-bellied thrush (sabiá-laranjeira). The ipê-amarelo and the cattleya orchid are often called its national flowers. The national anthem is the "Hino Nacional Brasileiro," and soccer is its passion.
argentina|argentine,argentinian|Argentina's national flower is the ceibo, the red-flowered cockspur coral tree, and its national bird is the rufous hornero, which builds oven-shaped mud nests. Its national sport is pato, a game played on horseback, though soccer is far more popular. Its national anthem is the "Himno Nacional Argentino."
peru|peruvian|Peru's national flower is the cantuta, a red tubular flower sacred to the Incas, its national animal is the vicuña and its national bird is the Andean cock-of-the-rock. The vicuña, the cinchona tree and a horn of plenty are on its coat of arms. Its anthem is the "Himno Nacional del Perú."
chile|chilean|Chile's national flower is the copihue, a red bell-shaped flower, and its national animals are the Andean condor and the huemul deer, both on its coat of arms. Its national sport is rodeo, and its national dance is the cueca. Its anthem is the "Himno Nacional de Chile."
colombia|colombian|Colombia's national flower is the Cattleya trianae orchid, its national bird is the Andean condor and its national tree is the wax palm, the tallest palm in the world. Tejo, a game of throwing metal discs at gunpowder targets, is its national sport, and its anthem is the "Himno Nacional de la República de Colombia."
philippines|filipino|The Philippines' national flower is the sampaguita (Arabian jasmine), its national bird is the Philippine eagle, one of the largest eagles in the world, and its national tree is the narra. Arnis, a martial art with sticks, is its national sport, and its anthem is "Lupang Hinirang."
indonesia|indonesian|Indonesia has three national flowers: the jasmine (melati), the moon orchid and the giant rafflesia, which has the largest single flower on Earth. Its national animal is the Komodo dragon, and its national emblem is the Garuda, a mythical bird. Its anthem is "Indonesia Raya," and badminton is its most successful sport.
thailand|thai|Thailand's national flower is the golden shower tree (ratchaphruek), whose yellow flowers match the color of Monday, the day of the late King Bhumibol's birth. Its national animal is the elephant, its national sport is Muay Thai, and its national anthem is "Phleng Chat Thai."
malaysia|malaysian|Malaysia's national flower is the hibiscus (bunga raya), its national animal is the Malayan tiger and its national bird is the rhinoceros hornbill. Its national anthem is "Negaraku" ("My Country"), and badminton and sepak takraw, a kind of foot volleyball, are its popular national sports.
singapore|singaporean|Singapore's national flower is the Vanda Miss Joaquim, a purple orchid hybrid bred there in the 1890s. Its national symbols include the lion, shown as the Merlion, a lion with a fish's tail, and its anthem, "Majulah Singapura" ("Onward Singapore"), is sung in Malay.
pakistan|pakistani|Pakistan's national flower is the jasmine, its national animal is the markhor, a wild goat with spiral horns, and its national bird is the chukar partridge. Its national tree is the deodar cedar, its national anthem is the "Qaumi Taranah," and field hockey is its national sport.
bangladesh|bangladeshi|Bangladesh's national flower is the water lily (shapla), its national animal is the Royal Bengal tiger, its national bird is the oriental magpie-robin (doel) and its national fruit is the jackfruit. Its anthem is "Amar Shonar Bangla," written by Rabindranath Tagore, and kabaddi is its national sport.
sri lanka|sri lankan|Sri Lanka's national flower is the blue water lily (nil manel), its national bird is the Sri Lankan junglefowl, and its national tree is the ironwood (na). Volleyball is its official national sport, though cricket is the most popular. Its anthem is "Sri Lanka Matha."
nepal|nepali,nepalese|Nepal's national flower is the rhododendron (lali gurans), its national bird is the Himalayan monal (danphe), and its national animal is the cow. Its flag is the only national flag that isn't a rectangle, made of two stacked triangles. Its anthem is "Sayaun Thunga Phulka," and volleyball is its national sport.
israel|israeli|Israel's national flower is the red anemone (kalanit), chosen by a public vote in 2013, and its national bird is the hoopoe, chosen in 2008. Its national tree is the olive, and its national anthem is "Hatikvah" ("The Hope").
egypt|egyptian|Egypt's national flower is the lotus, a symbol of ancient Egypt, and its national bird is the steppe eagle, shown in gold on its flag as the Eagle of Saladin. Its anthem is "Bilady, Bilady, Bilady," and soccer is its most popular sport.
jamaica|jamaican|Jamaica's national flower is the lignum vitae, its national bird is the doctor bird (red-billed streamertail hummingbird), its national tree is the blue mahoe and its national fruit is the ackee. Its anthem is "Jamaica, Land We Love," and cricket is its national sport.
`;

const SYMBOL_KEYS = "national|official flower|flowers|bird|animal|tree|plant|sport|anthem|symbol|symbols|emblem";

/** state|answer: state flower, tree and motto. */
export const STATE_SYMBOLS = `
alabama|Alabama's state flower is the camellia, its state tree is the longleaf pine, and its state motto is "Audemus jura nostra defendere," Latin for "We dare defend our rights."
alaska|Alaska's state flower is the forget-me-not, its state tree is the Sitka spruce, and its state motto is "North to the Future."
arizona|Arizona's state flower is the saguaro cactus blossom, its state tree is the palo verde, and its state motto is "Ditat Deus," Latin for "God enriches."
arkansas|Arkansas's state flower is the apple blossom, its state tree is the pine, and its state motto is "Regnat populus," Latin for "The people rule."
california|California's state flower is the California poppy, its state tree is the California redwood, and its state motto is "Eureka," Greek for "I have found it," recalling the Gold Rush.
colorado|Colorado's state flower is the Rocky Mountain columbine, its state tree is the Colorado blue spruce, and its state motto is "Nil sine numine," Latin for "Nothing without providence."
connecticut|Connecticut's state flower is the mountain laurel, its state tree is the white oak, honoring the Charter Oak, and its state motto is "Qui transtulit sustinet," Latin for "He who transplanted still sustains."
delaware|Delaware's state flower is the peach blossom, its state tree is the American holly, and its state motto is "Liberty and Independence."
florida|Florida's state flower is the orange blossom, its state tree is the sabal palm, and its state motto is "In God We Trust."
georgia|Georgia's state flower is the Cherokee rose, its state tree is the live oak, and its state motto is "Wisdom, Justice, and Moderation."
hawaii|Hawaii's state flower is the yellow hibiscus (maʻo hau hele), its state tree is the kukui, or candlenut, and its state motto is "Ua mau ke ea o ka ʻāina i ka pono," "The life of the land is perpetuated in righteousness."
idaho|Idaho's state flower is the syringa, its state tree is the western white pine, and its state motto is "Esto perpetua," Latin for "Let it be perpetual."
illinois|Illinois's state flower is the violet, its state tree is the white oak, and its state motto is "State Sovereignty, National Union."
indiana|Indiana's state flower is the peony, its state tree is the tulip tree (tulip poplar), and its state motto is "The Crossroads of America."
iowa|Iowa's state flower is the wild prairie rose, its state tree is the oak, and its state motto is "Our liberties we prize and our rights we will maintain."
kansas|Kansas's state flower is the sunflower, its state tree is the cottonwood, and its state motto is "Ad astra per aspera," Latin for "To the stars through difficulties."
kentucky|Kentucky's state flower is the goldenrod, its state tree is the tulip poplar, and its state motto is "United we stand, divided we fall."
louisiana|Louisiana's state flower is the magnolia, its state tree is the bald cypress, and its state motto is "Union, Justice, Confidence."
maine|Maine's state flower is the white pine cone and tassel, its state tree is the eastern white pine, and its state motto is "Dirigo," Latin for "I lead."
maryland|Maryland's state flower is the black-eyed Susan, its state tree is the white oak, and its state motto is "Fatti maschii, parole femine," Italian for "Strong deeds, gentle words."
massachusetts|Massachusetts's state flower is the mayflower (trailing arbutus), its state tree is the American elm, and its state motto is "Ense petit placidam sub libertate quietem," "By the sword we seek peace, but peace only under liberty."
michigan|Michigan's state flower is the apple blossom, its state tree is the eastern white pine, and its state motto is "Si quaeris peninsulam amoenam circumspice," "If you seek a pleasant peninsula, look about you."
minnesota|Minnesota's state flower is the pink and white lady's slipper, its state tree is the red (Norway) pine, and its state motto is "L'Étoile du Nord," French for "The Star of the North."
mississippi|Mississippi's state flower and state tree are both the magnolia, and its state motto is "Virtute et armis," Latin for "By valor and arms."
missouri|Missouri's state flower is the hawthorn blossom, its state tree is the flowering dogwood, and its state motto is "Salus populi suprema lex esto," "Let the good of the people be the supreme law."
montana|Montana's state flower is the bitterroot, its state tree is the ponderosa pine, and its state motto is "Oro y plata," Spanish for "Gold and silver."
nebraska|Nebraska's state flower is the goldenrod, its state tree is the eastern cottonwood, and its state motto is "Equality Before the Law."
nevada|Nevada's state flower is the sagebrush, its state trees are the single-leaf piñon and the bristlecone pine, and its state motto is "All for Our Country."
new hampshire|New Hampshire's state flower is the purple lilac, its state tree is the white (paper) birch, and its state motto is "Live Free or Die," on its license plates.
new jersey|New Jersey's state flower is the violet, its state tree is the northern red oak, and its state motto is "Liberty and Prosperity."
new mexico|New Mexico's state flower is the yucca flower, its state tree is the piñon pine, and its state motto is "Crescit eundo," Latin for "It grows as it goes."
new york|New York's state flower is the rose, its state tree is the sugar maple, and its state motto is "Excelsior," Latin for "Ever upward."
north carolina|North Carolina's state flower is the flowering dogwood, its state tree is the pine, and its state motto is "Esse quam videri," Latin for "To be, rather than to seem."
north dakota|North Dakota's state flower is the wild prairie rose, its state tree is the American elm, and its state motto is "Liberty and Union, Now and Forever, One and Inseparable."
ohio|Ohio's state flower is the red carnation, its state tree is the Ohio buckeye, and its state motto is "With God, all things are possible."
oklahoma|Oklahoma's state flower is the Oklahoma rose, mistletoe is its state floral emblem, its state tree is the redbud, and its state motto is "Labor omnia vincit," Latin for "Labor conquers all things."
oregon|Oregon's state flower is the Oregon grape, its state tree is the Douglas fir, and its state motto is "Alis volat propriis," Latin for "She flies with her own wings."
pennsylvania|Pennsylvania's state flower is the mountain laurel, its state tree is the eastern hemlock, and its state motto is "Virtue, Liberty, and Independence."
rhode island|Rhode Island's state flower is the violet, its state tree is the red maple, and its state motto is a single word: "Hope."
south carolina|South Carolina's state flower is the yellow jessamine, its state tree is the sabal palmetto, and its state mottos are "Dum spiro spero," "While I breathe, I hope," and "Animis opibusque parati," "Prepared in mind and resources."
south dakota|South Dakota's state flower is the American pasqueflower, its state tree is the Black Hills spruce, and its state motto is "Under God the people rule."
tennessee|Tennessee's state flower is the iris, with the passion flower as its state wildflower, its state tree is the tulip poplar, and its state motto is "Agriculture and Commerce."
texas|Texas's state flower is the bluebonnet, its state tree is the pecan, and its state motto is "Friendship," from the Caddo word "taysha," which also gave Texas its name.
utah|Utah's state flower is the sego lily, its state tree is the quaking aspen, which replaced the blue spruce in 2014, and its state motto is "Industry," symbolized by the beehive.
vermont|Vermont's state flower is the red clover, its state tree is the sugar maple, famous for maple syrup, and its state motto is "Freedom and Unity."
virginia|Virginia's state flower and state tree are both the flowering dogwood, and its state motto is "Sic semper tyrannis," Latin for "Thus always to tyrants."
washington|Washington State's flower is the coast rhododendron, its state tree is the western hemlock, and its state motto is "Al-ki," a Chinook Jargon word meaning "By and by."
west virginia|West Virginia's state flower is the rhododendron, its state tree is the sugar maple, and its state motto is "Montani semper liberi," Latin for "Mountaineers are always free."
wisconsin|Wisconsin's state flower is the wood violet, its state tree is the sugar maple, and its state motto is "Forward."
wyoming|Wyoming's state flower is the Indian paintbrush, its state tree is the plains cottonwood, and its state motto is "Equal Rights," for being first to give women the vote, in 1869.
`;

export const TRAVEL_TAIL = " Phone and laptop chargers marked 100–240 V work anywhere with just a plug adapter; hair dryers and other heating devices need one made for the local voltage or a converter.";

/** country|other names|plug and power facts (the travel tip is added to each). */
export const PLUGS = `
united states|usa,america,us|The US uses Type A (two flat pins) and Type B (two flat pins and a round ground pin) plugs, at 120 volts and 60 hertz.
canada|canadian|Canada uses Type A and B plugs, the same as the US, at 120 volts and 60 hertz, so US devices work there without an adapter.
mexico|mexican|Mexico uses Type A and B plugs, the same as the US, at 127 volts and 60 hertz, so US devices work there without an adapter.
japan|japanese|Japan uses Type A and B plugs, like the US, but at 100 volts; 50 hertz in the east, including Tokyo, and 60 hertz in the west, including Osaka. Many outlets take only two-pin plugs, so a three-pin US plug may need an adapter.
united kingdom|uk,britain,england,scotland,wales|The UK uses Type G plugs, with three large rectangular pins and a fuse inside, at 230 volts and 50 hertz.
ireland|irish|Ireland uses Type G plugs, the same three rectangular pins as the UK, at 230 volts and 50 hertz.
france|french|France uses Type E plugs (two round pins, with a ground pin sticking out of the outlet) and Type C, at 230 volts and 50 hertz. Type F plugs from Germany usually fit too.
germany|german|Germany uses Type F (Schuko) and Type C plugs, with two round pins, at 230 volts and 50 hertz.
spain|spanish|Spain uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
italy|italian|Italy uses Type L plugs (three round pins in a row) and Types C and F, at 230 volts and 50 hertz.
netherlands|dutch,holland|The Netherlands uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
switzerland|swiss|Switzerland uses Type J plugs, with three round pins, and the two-pin Type C fits most outlets, at 230 volts and 50 hertz.
greece|greek|Greece uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
portugal|portuguese|Portugal uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
denmark|danish|Denmark uses Type K plugs, and Types C, E and F usually fit, at 230 volts and 50 hertz.
sweden|swedish|Sweden uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
norway|norwegian|Norway uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
iceland|icelandic|Iceland uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
turkey country|turkiye,turkish|Turkey uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
russia|russian|Russia uses Type F and Type C plugs, with two round pins, at 230 volts and 50 hertz.
australia|australian|Australia uses Type I plugs, with two flat pins in a V shape and often a third flat ground pin, at 230 volts and 50 hertz.
new zealand|kiwi|New Zealand uses Type I plugs, the same V-shaped flat pins as Australia, at 230 volts and 50 hertz.
china|chinese|Mainland China uses Type A, Type C and Type I plugs, at 220 volts and 50 hertz. Many outlets accept several plug shapes.
hong kong|hk|Hong Kong uses Type G plugs, with three rectangular pins like the UK, at 220 volts and 50 hertz.
taiwan|taiwanese|Taiwan uses Type A and B plugs, like the US, at 110 volts and 60 hertz.
south korea|korea,korean|South Korea uses Type C and Type F plugs, with two round pins, at 220 volts and 60 hertz.
india|indian|India uses Type C, D and M plugs, with round pins, at 230 volts and 50 hertz.
singapore|singaporean|Singapore uses Type G plugs, with three rectangular pins like the UK, at 230 volts and 50 hertz.
malaysia|malaysian|Malaysia uses Type G plugs, with three rectangular pins like the UK, at 240 volts and 50 hertz.
thailand|thai|Thailand uses Types A, B, C and O plugs, so both flat and round pins often fit, at 230 volts and 50 hertz.
vietnam|vietnamese|Vietnam uses Type A and Type C plugs, flat and round pins, at 220 volts and 50 hertz.
philippines|filipino|The Philippines uses Type A, B and C plugs, at 220 volts and 60 hertz, so US plugs fit but the voltage is higher.
indonesia|bali,indonesian|Indonesia, including Bali, uses Type C and Type F plugs, with two round pins, at 230 volts and 50 hertz.
united arab emirates|uae,dubai,abu dhabi|The United Arab Emirates, including Dubai, uses Type G plugs, with three rectangular pins like the UK, at 230 volts and 50 hertz.
saudi arabia|saudi|Saudi Arabia uses Type G plugs, with three rectangular pins, at 230 volts and 60 hertz.
israel|israeli|Israel uses Type H plugs, with three pins in a triangle, and the two-pin Type C fits, at 230 volts and 50 hertz.
egypt|egyptian|Egypt uses Type C and Type F plugs, with two round pins, at 220 volts and 50 hertz.
south africa|south african|South Africa uses Type M plugs, with three large round pins, and the newer Type N, plus Type C in many places, at 230 volts and 50 hertz.
brazil|brazilian|Brazil uses Type N plugs (three round pins) and Type C, and the voltage depends on the state, 127 or 220 volts, at 60 hertz.
argentina|argentine|Argentina uses Type I plugs, with V-shaped flat pins like Australia, and Type C, at 220 volts and 50 hertz.
chile|chilean|Chile uses Type L and Type C plugs, with round pins, at 220 volts and 50 hertz.
peru|peruvian|Peru uses Type A and Type C plugs, at 220 volts and 60 hertz, so US plugs often fit but the voltage is higher.
colombia|colombian|Colombia uses Type A and B plugs, like the US, at 110 volts and 60 hertz.
costa rica|costa rican|Costa Rica uses Type A and B plugs, like the US, at 120 volts and 60 hertz.
dominican republic|punta cana|The Dominican Republic uses Type A and B plugs, like the US, at 120 volts and 60 hertz.
jamaica|jamaican|Jamaica uses Type A and B plugs, like the US, at 110 volts and 50 hertz.
`;

const PLUG_KEYS = "plug|plugs|outlet|outlets|socket|sockets|adapter|adaptor|adapters|voltage|volts|electrical|electricity";

/** For a name of two or more words, every way of saying the key spelled out ("longest river north america"), so it
 *  outranks the entry about the place itself, which wins on a name alone (packNameAnswer). */
export function spelled(key: string, name: string): string[] {
  if (!name.includes(" ")) return [key];
  let out = [""];
  for (const g of key.split(" ")) out = out.flatMap((o) => g.split("|").map((w) => `${o} ${w}`.trim()));
  return [key, ...out.filter((k) => !/ (mountains|rivers|lakes|deserts|cities|flowers|symbols|plugs|outlets|sockets|adaptor|adapters|volts|electrical|electricity|mottos|trees)\b/.test(k))];
}

/** "key ; key => answer" lines, as many as it takes to keep each under the app's limit of 1,500 characters a line
 *  (PACK_LIMITS.lineChars; a longer line is dropped on the phone). */
export function packLines(keys: string[], answer: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  for (const k of keys) {
    if (cur.length && [...cur, k].join(" ; ").length + answer.length + 4 > 1_450) { out.push(`${cur.join(" ; ")} => ${answer}`); cur = []; }
    cur.push(k);
  }
  if (cur.length) out.push(`${cur.join(" ; ")} => ${answer}`);
  return out;
}

const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));
const bare = (w: string) => w.replace(/ country$/, "");

export function continentLines(): string[] {
  return table(CONTINENT_FACTS).flatMap(([c, m, a]) => packLines(CONTINENTS[c].flatMap((name) => MEASURE_KEYS[m].flatMap((k) => spelled(`${k} ${name}`, name))), a));
}

export function symbolLines(): string[] {
  return table(NATIONAL_SYMBOLS).flatMap(([c, alts, a]) => packLines([bare(c), ...alts.split(",").filter(Boolean)].flatMap((n) => spelled(`${SYMBOL_KEYS} ${n}`, `${n} x`)), a));
}

export function stateLines(): string[] {
  return table(STATE_SYMBOLS).map(([s, a]) => `state flower|flowers|tree|trees|motto|mottos|slogan ${s} ; ${s} flower|tree|motto => ${a}`);
}

export function plugLines(): string[] {
  return table(PLUGS).flatMap(([c, alts, a]) => packLines([bare(c), ...alts.split(",").filter(Boolean)].flatMap((n) => spelled(`${PLUG_KEYS} ${n}`, n)), `${a}${TRAVEL_TAIL}`));
}

/** The Q&A lines for batch 63. */
export function batch63Lines(): string {
  return [...continentLines(), ...symbolLines(), ...stateLines(), ...plugLines()].join("\n");
}
export const BATCH63 = { CONTINENT_FACTS: table(CONTINENT_FACTS), NATIONAL_SYMBOLS: table(NATIONAL_SYMBOLS), STATE_SYMBOLS: table(STATE_SYMBOLS), PLUGS: table(PLUGS) };
export const batch63Count = () => Object.values(BATCH63).reduce((n, t) => n + t.length, 0);
