// Knowledge batch 78 for Arise Offline AI (Dec 25, 2026), sent from the server: fun facts about countries, so a
// conversation can keep going after "what is Japan known for" ("fun facts about Japan", "tell me something
// interesting about Japan"), plus landforms and science terms that weren't known ("a butte", "tectonic plates",
// "mutualism", "Ohm's law"). ("A moraine" is left out: the app's medicine names read it as migraine.) Rows: "name|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";
import { entryLines, rows } from "./offlineAiPackBatch3";

export const FUN_FACTS = `
japan|japanese|Fun facts about Japan: it's made of more than 14,000 islands; it has more than 100 active volcanoes; its bullet trains average delays of under a minute; there are more pets than children; and the world's oldest known company, Kongō Gumi, a temple builder founded in 578, operated there for over 1,400 years.
china|chinese|Fun facts about China: the whole country uses one time zone, though it spans about five; it's the world's biggest producer of rice and has the world's largest high-speed rail network; fortune cookies are actually an American invention; and giant pandas, found only in China, spend up to 14 hours a day eating bamboo.
india|indian|Fun facts about India: it has 22 officially recognized languages and hundreds more; it's the world's largest producer of milk; chess, yoga and the number zero as a digit have roots there; and the Kumbh Mela festival is one of the largest gatherings of people on Earth, seen from space.
mexico|mexican|Fun facts about Mexico: it introduced the world to chocolate, corn and chilies; Mexico City is sinking, by up to about 50 cm (20 in) a year in places, because it's built on an old lakebed; it has the most Spanish speakers of any country; and its national university's library has one of the world's largest murals.
brazil|brazilian|Fun facts about Brazil: it borders every South American country except Chile and Ecuador; it's the world's biggest coffee producer; the Amazon rainforest, mostly in Brazil, makes much of its own rain; and it has more Catholics than any other country.
canada|canadian|Fun facts about Canada: it has the longest coastline of any country, about 243,000 km (151,000 miles); it has more lakes than the rest of the world combined; it's the world's second-largest country; and its capital, Ottawa, has a canal that becomes a skating rink almost 8 km (5 miles) long in winter.
united kingdom|uk,britain,england|Fun facts about the UK: nowhere in it is more than about 113 km (70 miles) from the sea; it has no single written constitution; London's Underground, opened in 1863, is the world's oldest subway; and Windsor Castle is the oldest and largest castle in the world that's still lived in.
france|french|Fun facts about France: it has the most time zones of any country, 12, thanks to overseas territories; it makes over 1,000 kinds of cheese; the Louvre is the world's most visited museum; and the Eiffel Tower was meant to stand only 20 years when it was built for the 1889 World's Fair.
italy|italian|Fun facts about Italy: it has among the most UNESCO World Heritage Sites of any country; two independent countries, Vatican City and San Marino, sit inside it; people throw about €1.5 million in coins into Rome's Trevi Fountain each year, given to charity; and the piano, the electric battery and the espresso machine were invented there.
spain|spanish|Fun facts about Spain: it's the world's biggest producer of olive oil; Madrid's Restaurante Botín, from 1725, is called the world's oldest restaurant still running; Spain's national anthem has no official words; and the La Tomatina festival in Buñol is a giant tomato fight.
germany|german|Fun facts about Germany: it has over 20,000 castles; there are more than 1,000 kinds of sausage and about 1,500 breweries; the printing press with movable type was invented there by Johannes Gutenberg; and many stretches of its Autobahn have no speed limit.
australia|australian|Fun facts about Australia: it's wider than the Moon; it has more than 10,000 beaches, so you could visit one a day for over 27 years; there are more kangaroos than people; and it's home to the Great Barrier Reef, which can be seen from space.
russia|russian|Fun facts about Russia: it's the largest country, covering 11 time zones; Lake Baikal holds about a fifth of the world's unfrozen fresh surface water; the Trans-Siberian Railway, about 9,300 km (5,800 miles) long, is the longest railway line; and Russia and the US are only about 4 km (2.5 miles) apart at the Diomede Islands.
egypt|egyptian|Fun facts about Egypt: the Great Pyramid was the world's tallest human-made structure for about 3,800 years; ancient Egyptians invented an early form of paper, papyrus, and used toothpaste; about 95% of Egyptians live along the Nile, on a small part of the land; and some ancient tombs had curses written in them to scare off robbers.
greece|greek|Fun facts about Greece: it has about 6,000 islands, of which around 200 are inhabited; no spot in it is more than about 137 km (85 miles) from the sea; the first Olympic Games were held at Olympia in 776 BC; and about 80% of the country is mountains.
kenya|kenyan|Fun facts about Kenya: the equator runs through it; it's one of the world's biggest exporters of tea and flowers; its runners have won many of the world's major marathons; and the mobile-money service M-Pesa, launched there in 2007, changed how millions of people pay.
peru|peruvian|Fun facts about Peru: it has thousands of varieties of potatoes, where they were first farmed; Machu Picchu was rarely known outside the region until 1911; Lake Titicaca, shared with Bolivia, has floating islands made of reeds; and parts of its desert coast, including Lima, get almost no rain.
south korea|korea,korean|Fun facts about South Korea: by the traditional way of counting, babies were 1 year old at birth, until a 2023 law made international age the standard; it has some of the fastest internet in the world; Hangul, its alphabet, was created in 1443 by King Sejong; and Seoul's subway is one of the busiest in the world.
thailand|thai|Fun facts about Thailand: Bangkok's full ceremonial name is one of the longest place names in the world; Thailand was never colonized by a European power; it's one of the world's biggest rice exporters; and the bumblebee bat, one of the world's smallest mammals, lives there.
norway|norwegian|Fun facts about Norway: in the far north, the sun doesn't set for weeks in summer; it introduced salmon sushi to Japan in the 1980s; its sovereign wealth fund, built from oil money, is one of the largest in the world; and it gives a Christmas tree each year to London's Trafalgar Square, as thanks for help in World War II.
iceland|icelandic|Fun facts about Iceland: it has no army; most of its electricity and heat comes from geothermal and hydro power; and an app helps Icelanders check if they're related before dating, since most share family trees going back centuries.
new zealand|kiwi|Fun facts about New Zealand: it was the first country to give women the vote, in 1893; it has about five sheep for every person; it was the last major land mass to be settled by humans; and Wellington is the southernmost capital of a sovereign state.
ireland|irish|Fun facts about Ireland: it has no native snakes; Halloween grew from the ancient Irish festival of Samhain; the harp is its national symbol; and more people of Irish descent live in the US than in Ireland itself.
netherlands|dutch,holland|Fun facts about the Netherlands: about a quarter of the country lies below sea level; there are more bicycles than people; Dutch people are among the tallest in the world on average; and Amsterdam's stock exchange, from 1602, is often called the world's first.
switzerland|swiss|Fun facts about Switzerland: it has four national languages; it has enough nuclear fallout shelters for its whole population; the Swiss eat more chocolate per person than almost anyone; and its flag is one of only two square national flags, with Vatican City's.
argentina|argentine,argentinian|Fun facts about Argentina: it has the highest mountain outside Asia, Aconcagua; Argentines eat more beef per person than almost anyone; the ballpoint pen was patented there by Ladislao Bíró in 1943; and its capital's Avenida 9 de Julio is one of the widest avenues in the world.
south africa|south african|Fun facts about South Africa: it has three capital cities, Pretoria, Cape Town and Bloemfontein; it has 12 official languages; the world's first human heart transplant was done in Cape Town in 1967; and it's the only country where two Nobel Peace Prize winners, Nelson Mandela and Desmond Tutu, lived on the same street, Vilakazi Street in Soweto.
`;

export const LAND_SCIENCE = rows(`
butte|buttes|A butte is an isolated hill with steep sides and a small, flat top, smaller than a mesa, left standing after the land around it eroded. Buttes are common in the American West, like those in Monument Valley.
steppe|steppes|A steppe is a vast, dry, treeless grassland, especially the Eurasian Steppe stretching from Hungary and Ukraine across Kazakhstan to Mongolia. Its climate is too dry for forests but not dry enough for desert; it's like the North American prairie.
oasis|oases|An oasis is a fertile spot in a desert where water from a spring or underground source lets plants grow, often with date palms. Oases have long been stops for travelers and caravans crossing deserts like the Sahara.
tributary|tributaries|A tributary is a river or stream that flows into a larger river rather than into the sea. The Missouri River, for example, is a tributary of the Mississippi.
floodplain|flood plain|A floodplain is the flat land beside a river that floods when the river overflows. Floods leave rich soil, so floodplains are often good farmland, like along the Nile, but building on them carries flood risk.
gorge|gorges|A gorge is a narrow valley with steep, rocky walls, usually cut by a river over a long time. It's similar to a canyon, though "gorge" is often used for narrower ones, like the Columbia River Gorge.
cliff|cliffs|A cliff is a steep, high rock face, often along a coast where waves wear away the land, or in mountains. The White Cliffs of Dover in England and the Cliffs of Moher in Ireland are famous.
dune|sand dune,sand dunes|A dune is a hill or ridge of sand piled up by the wind, found in deserts and along beaches. Some dunes move slowly with the wind, and some, like in Namibia, reach over 300 m (1,000 ft) tall.
fault line|fault lines,geologic fault|A fault line is a crack in Earth's crust where blocks of rock move past each other. Sudden slips along faults cause earthquakes; California's San Andreas Fault is one of the most famous.
tectonic plates|plate tectonics,tectonic plate|Tectonic plates are giant slabs of Earth's outer shell that slowly move, a few centimeters (about an inch) a year, over hot rock below. Where they collide, pull apart or slide past each other, they cause earthquakes and volcanoes and build mountains.
heat dome|heat domes|A heat dome is when a strong area of high pressure sits over a region for days or weeks, trapping hot air like a lid on a pot, causing a long, intense heat wave. The 2021 Pacific Northwest heat wave was caused by one.
haboob|haboobs|A haboob is an intense dust storm, a towering wall of dust and sand pushed ahead by strong winds from a collapsing thunderstorm. They're common in the Sahara and Middle East and also happen in Arizona. The name comes from Arabic for "blowing."
air quality index|aqi|The Air Quality Index (AQI) is a scale from 0 to 500 for how polluted the air is: 0 to 50 is good, 51 to 100 moderate, 101 to 150 unhealthy for sensitive groups, 151 to 200 unhealthy and higher numbers very unhealthy to hazardous. On bad days, limit outdoor exercise.
mutualism|mutualistic|Mutualism is a relationship between two species where both benefit, like bees getting nectar while pollinating flowers, or clownfish living safely among sea anemones and keeping them clean.
parasitism|parasitic relationship|Parasitism is a relationship where one living thing, the parasite, benefits by living on or in another, the host, and harms it, like ticks, tapeworms and fleas. It's one kind of symbiosis.
noble gases|noble gas,inert gases|The noble gases are the elements in the last column of the periodic table: helium, neon, argon, krypton, xenon and radon. Their outer electron shells are full, so they hardly react with other elements, which is why they're also called inert gases.
ultraviolet|uv light,ultraviolet light|Ultraviolet (UV) light is invisible light with shorter wavelengths than violet light. The Sun's UV rays tan and burn skin and can cause skin cancer, so sunscreen helps. UV light also kills germs and makes some materials glow.
ohms law|ohm's law|Ohm's law says that the voltage across a circuit equals the current times the resistance: V = I × R. So more voltage pushes more current, and more resistance lets less through. It's named after German physicist Georg Ohm, from 1827.
superconductor|superconductors,superconductivity|A superconductor is a material that conducts electricity with zero resistance when cooled below a certain, usually very cold, temperature. Superconducting magnets are used in MRI machines and particle accelerators.
`);

const FUN_ASKS = (n: string) => [`fun|interesting|cool|surprising|random facts|fact|trivia ${n}`, `tell something interesting|cool ${n}`, `${n} fun|interesting|cool facts|fact|trivia`];
const ASK = "what|whats|explain|define|definition|mean|meaning|means|tell|about|example|examples|is|are|how|work|works|formed|form";
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));
const alls = (n: string, alts: string) => [n, ...alts.split(",").filter(Boolean)];

/** The Q&A lines for batch 78. */
export function batch78Lines(): string {
  return [
    ...table(FUN_FACTS).flatMap(([n, alts, a]) => packLines(alls(n, alts).flatMap((x) => FUN_ASKS(x).flatMap((k) => spelled(k, "x y"))), a)),
    ...entryLines(LAND_SCIENCE, ASK),
  ].join("\n");
}
export const BATCH78 = { FUN_FACTS: table(FUN_FACTS), LAND_SCIENCE };
export const batch78Count = () => BATCH78.FUN_FACTS.length + LAND_SCIENCE.length;
