// Knowledge batch 64 for Arise Offline AI (Dec 25, 2026), sent from the server. Probed first: "the largest tree in
// the world" got the Norse world tree, "the oldest university" got a note on US college, "the tallest building in New
// York" got the Burj Khalifa and "the largest state in Mexico" got Alaska, and many records weren't known. This batch
// has world records (buildings, bridges, caves, trees, places), the tallest building of big cities, the highest point
// of every US state, and Canada's and Mexico's largest provinces and states. Every line is "key ; key => answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

/** asks (";" between them, "|" between words that mean the same)|answer */
export const RECORDS = `
largest|biggest mall|malls world ; largest|biggest shopping mall|center ; mall of america|Which mall is the world's largest depends on how it's measured: the Dubai Mall is often called the largest by total area, with about 1,200 stores, and some malls in China and Iran have more space to rent. The largest in the US is usually given as the Mall of America in Bloomington, Minnesota, with about 520 stores.
largest|biggest church|churches world ; largest|biggest cathedral|basilica world ; st peter basilica|St. Peter's Basilica in Vatican City is the largest church in the world by interior area, about 15,000 m² (163,000 sq ft), built from 1506 to 1626 with a dome designed by Michelangelo. The Basilica of Our Lady of Peace in Yamoussoukro, Côte d'Ivoire, modeled on it, is sometimes ranked larger counting its grounds.
largest|biggest mosque|mosques world ; masjid al haram|grand mosque mecca|The Masjid al-Haram, the Great Mosque of Mecca in Saudi Arabia, is the largest mosque in the world. It surrounds the Kaaba, Islam's holiest site, and can hold well over 2 million worshippers during the Hajj pilgrimage. The Prophet's Mosque in Medina is the second-largest.
largest|biggest temple|temples world ; largest|biggest religious monument|building|site world|The largest religious monument in the world is Angkor Wat in Cambodia, built in the early 1100s for King Suryavarman II, first as a Hindu temple to Vishnu and later Buddhist. Its grounds cover about 162 hectares (400 acres), and it's on Cambodia's flag.
largest|biggest palace|palaces world ; largest|biggest palace|palaces|The Forbidden City in Beijing is the largest palace complex in the world, about 72 hectares (180 acres) with around 980 buildings, home to Chinese emperors from 1420 to 1912 and now the Palace Museum. The Palace of the Parliament in Bucharest, Romania, is the heaviest building on Earth.
largest|biggest castle|castles world ; largest|biggest castle|castles|By land area, Malbork Castle in Poland, a brick fortress built by the Teutonic Knights from the 1270s, is often called the largest castle in the world. Prague Castle in the Czech Republic is listed as the largest ancient castle complex, and Windsor Castle in England is the largest castle still lived in.
largest|biggest cave|caves world ; longest cave|caves world ; son doong|hang son doong|Hang Sơn Đoòng in Vietnam is the largest known cave passage in the world, more than 5 km (3 miles) long and up to about 200 m (660 ft) high, with its own jungle and clouds; it was explored in 2009. The longest cave system is Mammoth Cave in Kentucky, with more than 680 km (420 miles) mapped.
deepest cave|caves world ; deepest cave|caves|The deepest known cave in the world is Veryovkina Cave in the Caucasus Mountains of Abkhazia, Georgia, explored to about 2,212 m (7,257 ft) deep. The nearby Krubera Cave is about 2,197 m (7,208 ft) deep. Caves this deep take cavers weeks underground to explore.
largest|biggest tree|trees world ; largest|biggest tree|trees ; general sherman tree|The largest tree in the world by volume is General Sherman, a giant sequoia in Sequoia National Park, California, about 1,490 m³ (52,500 cubic ft) of wood and about 84 m (275 ft) tall, thought to be around 2,200 years old. The tallest tree is Hyperion, a coast redwood, about 116 m (380 ft) tall.
oldest tree|trees world ; oldest tree|trees ; oldest living tree|thing|The oldest known single tree is Methuselah, a Great Basin bristlecone pine in California's White Mountains, about 4,800 years old, whose exact spot is kept secret to protect it. Some clonal colonies are far older, like Pando, a grove of aspens in Utah sharing one root system, thought to be thousands of years old.
largest|biggest|deepest canyon|canyons world ; largest|biggest|deepest canyon|canyons|The Grand Canyon in Arizona is the most famous large canyon, about 446 km (277 miles) long and up to about 1.8 km (6,000 ft) deep, carved by the Colorado River. The Yarlung Tsangpo Grand Canyon in Tibet is deeper and is often called the deepest canyon in the world.
largest|biggest volcano|volcanoes world ; largest|biggest volcano|volcanoes ; largest|biggest active volcano|Mauna Loa in Hawaii is the largest active volcano on Earth, rising about 9 km (5.6 miles) from the seafloor, more than half of it underwater, and it last erupted in 2022. Olympus Mons on Mars is the largest volcano in the solar system, about 22 km (14 miles) high.
largest|biggest coral|reef reef|reefs world ; largest|biggest coral|reef reef|reefs|The Great Barrier Reef, off Queensland, Australia, is the world's largest coral reef system, about 2,300 km (1,400 miles) long with over 2,900 separate reefs. It's the largest structure made by living things and can be seen from space. Warming seas have caused several mass coral bleachings there.
tallest|biggest|largest statue|statues world ; tallest|biggest|largest statue|statues ; statue unity|The tallest statue in the world is the Statue of Unity in Gujarat, India, 182 m (597 ft) tall, showing independence leader Sardar Vallabhbhai Patel; it was finished in 2018. For comparison, the Statue of Liberty is about 93 m (305 ft) from the ground to the torch, including its pedestal.
largest|biggest|tallest pyramid|pyramids world ; largest|biggest|tallest pyramid|pyramids|The largest pyramid by volume is the Great Pyramid of Cholula in Mexico, now covered by a hill with a church on top. The tallest is the Great Pyramid of Giza in Egypt, built around 2560 BC, originally about 146.6 m (481 ft), the oldest of the Seven Wonders and the only one still standing.
longest|biggest|largest wall|walls world ; longest|biggest|largest wall|walls ; how long great wall china|The Great Wall of China is the longest wall in the world: all its branches built over about 2,000 years total about 21,196 km (13,171 miles), according to a 2012 Chinese survey. The best-known parts, near Beijing, were built of brick and stone by the Ming dynasty. Contrary to a popular myth, it can't be seen from the Moon.
tallest|highest tower|towers world ; tallest|highest tower|towers ; tokyo skytree|The tallest tower in the world (a structure that isn't a building) is the Tokyo Skytree, 634 m (2,080 ft), opened in 2012. The CN Tower in Toronto is about 553 m (1,815 ft). The Burj Khalifa in Dubai, 828 m (2,717 ft), is the tallest building and the tallest structure of all.
largest|biggest|longest ship|ships|boat|boats world ; largest|biggest cruise ship|ships|The largest ships are giant oil tankers and container ships nearly 400 m (1,300 ft) long. The longest ever was the oil tanker Seawise Giant, 458 m (1,504 ft), scrapped in 2010. The largest cruise ships are Royal Caribbean's Icon class, starting with Icon of the Seas in 2024, about 365 m (1,198 ft) long and carrying over 7,000 passengers.
fastest train|trains world ; fastest train|trains ; fastest bullet train|The fastest train ever is Japan's L0 Series maglev, which reached 603 km/h (375 mph) in a 2015 test; its Chuo Shinkansen line is being built. The fastest wheeled train is France's TGV, which set a 574.8 km/h (357 mph) record in 2007. China's high-speed trains are among the fastest in daily service, at up to 350 km/h (217 mph).
largest|biggest swamp|swamps|wetland|wetlands world ; largest|biggest swamp|swamps|wetland|wetlands|The Pantanal, mostly in Brazil with parts in Bolivia and Paraguay, is the largest tropical wetland in the world, roughly 150,000 to 195,000 km² (58,000 to 75,000 sq mi), famous for jaguars, caimans and capybaras. Louisiana's Atchafalaya Basin is the largest river swamp in the US.
highest|tallest|biggest waterfall|waterfalls @us ; yosemite falls|Yosemite Falls in California, about 739 m (2,425 ft), is usually called the tallest waterfall in the continental US. Olo'upena Falls on the island of Molokai, Hawaii, about 900 m (2,953 ft), is often listed as the tallest in the whole country. The tallest in the world is Angel Falls in Venezuela, 979 m (3,212 ft).
oldest city|cities world ; oldest city|cities ; oldest inhabited city|cities|Jericho in the West Bank, settled about 11,000 years ago, and Damascus, Syria, are often called the oldest continuously inhabited cities in the world. Other contenders include Byblos in Lebanon, Aleppo in Syria and Plovdiv in Bulgaria, the oldest in Europe. The oldest US city founded by Europeans is St. Augustine, Florida, from 1565.
most visited city|cities world ; most visited city|cities ; most popular tourist city|cities|The rankings change each year, but Bangkok, Istanbul, London, Paris and Dubai are usually the most visited cities in the world by international travelers, each with well over 15 million a year. France is usually the most visited country, and Orlando and New York are among the most visited US cities.
largest|biggest island @us ; largest|biggest island hawaii|hawaiian|The largest island in the United States is Hawaiʻi, known as the Big Island, about 10,430 km² (4,028 sq mi), bigger than all the other Hawaiian islands combined. Kodiak Island in Alaska is second. The largest island in the world is Greenland.
largest|biggest lake @us ; largest|biggest lake entirely @us|Lake Michigan is the largest lake entirely in the United States, about 58,000 km² (22,400 sq mi). Lake Superior, shared with Canada, is larger and is the largest freshwater lake in the world by area. The Great Salt Lake in Utah is the largest saltwater lake in the Western Hemisphere.
oldest|first national park|parks ; oldest|first national park|parks world ; when was yellowstone|Yellowstone, mostly in Wyoming with parts in Montana and Idaho, was the first national park in the US and the world, created on March 1, 1872, by President Ulysses S. Grant. It's famous for Old Faithful and its other geysers, hot springs, bison and wolves, and it sits on a huge volcanic hotspot.
wettest place|places|city earth|world ; rainiest place|places|city earth|world ; wettest|rainiest place|places|Mawsynram in Meghalaya, India, is usually called the wettest place on Earth, averaging about 11,870 mm (467 inches) of rain a year, most during the summer monsoon; nearby Cherrapunji is close behind. In the US, Mount Waiʻaleʻale on Kauai, Hawaii, is one of the rainiest spots.
largest|biggest stadium|stadiums world ; largest|biggest stadium|stadiums ; largest|biggest stadium|stadiums @us|The Narendra Modi Stadium in Ahmedabad, India, a cricket ground seating about 132,000, is the largest stadium in the world by capacity. Rungrado May Day Stadium in Pyongyang, North Korea, is also very large. The largest in the US is Michigan Stadium, "The Big House," seating 107,601.
longest bridge|bridges world ; longest bridge|bridges ; longest bridge|bridges water|over|The longest bridge in the world is the Danyang–Kunshan Grand Bridge in China, a high-speed railway viaduct 164.8 km (102.4 miles) long, opened in 2011. The longest bridge continuously over water is the Lake Pontchartrain Causeway in Louisiana, about 38.4 km (23.8 miles). The longest suspension span is Turkey's 1915 Çanakkale Bridge, 2,023 m (6,637 ft).
busiest airport|airports world ; busiest airport|airports ; biggest|largest airport|airports world|Hartsfield–Jackson Atlanta International Airport has been the world's busiest airport by passengers in most years since 1998, with about 108 million passengers in 2024. Dubai International is the busiest for international passengers, and King Fahd International in Saudi Arabia is the largest by land area.
oldest university|universities|college|colleges world ; oldest university|universities|college|colleges|The University of al-Qarawiyyin in Fez, Morocco, founded in 859 by Fatima al-Fihri, is often called the oldest existing university in the world. The University of Bologna, from 1088, is the oldest in Europe and the Western world, followed by Oxford. Harvard, founded in 1636, is the oldest in the US.
largest|biggest museum|museums world ; largest|biggest museum|museums ; most visited museum|museums|The Louvre in Paris is the world's largest art museum by gallery space and its most visited, with about 9 million visitors a year; it's home to the Mona Lisa. The Smithsonian Institution in Washington, D.C., with 21 museums and the National Zoo, is the largest museum and research complex.
`;

/** city|other names|answer: each city's tallest building. */
export const TALLEST = `
new york|nyc,new york city,manhattan|The tallest building in New York City is One World Trade Center, 541 m (1,776 ft) to the tip of its spire, a height chosen to honor the year of the Declaration of Independence. It opened in 2014 on the site of the twin towers. Central Park Tower is the tallest by roof height.
chicago|chicago illinois|The tallest building in Chicago is the Willis Tower, formerly the Sears Tower, 442 m (1,451 ft) to its roof, finished in 1973; it was the world's tallest building until 1998. Its Skydeck has glass boxes, called the Ledge, that stick out from the 103rd floor.
los angeles|la|The tallest building in Los Angeles is the Wilshire Grand Center, about 335 m (1,100 ft) to the top of its spire, opened in 2017; it's also the tallest building west of the Mississippi River. The US Bank Tower, 310 m (1,018 ft), held the title before it.
san francisco|sf|The tallest building in San Francisco is the Salesforce Tower, 326 m (1,070 ft), finished in 2018, with a giant LED art display on its top floors at night. The Transamerica Pyramid, 260 m (853 ft), was the tallest from 1972 to 2018.
houston|houston texas|The tallest building in Houston, and in Texas, is the JPMorgan Chase Tower, 305 m (1,002 ft), finished in 1982. It's a five-sided skyscraper, and it's the tallest five-sided building in the world.
philadelphia|philly|The tallest building in Philadelphia is the Comcast Technology Center, 342 m (1,121 ft), finished in 2018, with a Four Seasons hotel near the top. Until 1987, a gentlemen's agreement kept buildings shorter than the William Penn statue on top of City Hall.
atlanta|atlanta georgia|The tallest building in Atlanta is the Bank of America Plaza, 312 m (1,023 ft), finished in 1992, the tallest US building outside New York and Chicago when it was built. Its top is a gold-leafed pyramid with an obelisk spire.
seattle|seattle washington|The tallest building in Seattle is the Columbia Center, 284 m (933 ft), finished in 1985, with an observation deck called Sky View. The Space Needle, 184 m (605 ft), is a tower, not a building.
boston|boston massachusetts|The tallest building in Boston is 200 Clarendon, formerly the John Hancock Tower, 241 m (790 ft), a glass tower finished in 1976. The Prudential Tower, 228 m (749 ft), is second.
miami|miami florida|The tallest building in Miami is the Panorama Tower in Brickell, about 265 m (868 ft), finished in 2018, a mix of apartments, offices and a hotel. Taller towers have since been planned and built along Biscayne Bay.
las vegas|vegas|The tallest building in Las Vegas is the Fontainebleau Las Vegas hotel, about 224 m (735 ft), opened in 2023. The Strat's tower, about 350 m (1,149 ft), is taller but is a tower, not a building, with thrill rides on top.
toronto|toronto canada|The tallest building in Toronto, and in Canada, is First Canadian Place, 298 m (978 ft), finished in 1975. The CN Tower, about 553 m (1,815 ft), is far taller but is a tower, not a building, and was the world's tallest freestanding structure until 2007.
mexico city|cdmx|The tallest building in Mexico City is Torre Mítikah, about 267 m (876 ft), finished in 2021. Mexico City's tall buildings are built to withstand strong earthquakes, since the city sits on an old lakebed.
london|london england|The tallest building in London and the UK is the Shard, about 310 m (1,016 ft), designed by Renzo Piano and opened in 2012, with viewing galleries near the top. It's shaped like a glass spire or shard.
st petersburg|saint petersburg|The tallest building in St. Petersburg, Russia, and in all of Europe, is the Lakhta Center, about 462 m (1,516 ft), finished in 2019, the headquarters of the energy company Gazprom.
moscow|moscow russia|The tallest building in Moscow is the Vostok tower of the Federation Tower complex, about 374 m (1,227 ft), finished in 2017 in the Moscow City business district. It was Europe's tallest building until the Lakhta Center opened in St. Petersburg.
shanghai|shanghai china|The tallest building in Shanghai and in China is the Shanghai Tower, 632 m (2,073 ft), finished in 2015, the third-tallest building in the world. Its twisting shape cuts wind loads, and it has some of the world's fastest elevators.
kuala lumpur|kl|The tallest building in Kuala Lumpur, Malaysia, is Merdeka 118, about 679 m (2,227 ft), finished in 2023, the second-tallest building in the world after the Burj Khalifa. The Petronas Twin Towers, 452 m (1,483 ft), were the world's tallest from 1998 to 2004.
taipei|taipei taiwan|The tallest building in Taipei, Taiwan, is Taipei 101, 508 m (1,667 ft), the world's tallest from 2004 to 2010. It has a giant steel ball, a tuned mass damper weighing 660 tonnes (728 tons), that steadies it in typhoons and earthquakes.
hong kong|hk|The tallest building in Hong Kong is the International Commerce Centre, 484 m (1,588 ft), finished in 2010, with a hotel and the Sky100 observation deck on its upper floors.
seoul|seoul korea|The tallest building in Seoul and South Korea is the Lotte World Tower, 555 m (1,821 ft), opened in 2017, with an observation deck called Seoul Sky that has a glass floor.
tokyo|tokyo japan|The tallest building in Tokyo and Japan is the Azabudai Hills Mori JP Tower, about 325 m (1,066 ft), finished in 2023. The Tokyo Skytree, 634 m (2,080 ft), is far taller but is a broadcasting tower, not a building.
singapore|singapore city|The tallest buildings in Singapore are capped at about 280 to 290 m (920 to 950 ft) because of nearby airport flight paths; Guoco Tower, about 290 m (951 ft), finished in 2016, is the tallest. Marina Bay Sands, with its rooftop SkyPark, is the best known.
mecca|makkah|The tallest building in Mecca, Saudi Arabia, is the Abraj Al-Bait Clock Tower, about 601 m (1,972 ft), finished in 2012, near the Great Mosque. Its clock faces are the largest in the world.
dubai|dubai uae|The tallest building in Dubai, and in the world, is the Burj Khalifa, 828 m (2,717 ft), opened in 2010 with 163 floors. Its observation decks are on floors 124, 125 and 148.
`;

/** state|answer: each US state's highest point. */
export const HIGH_POINTS = `
alabama|Cheaha Mountain, about 735 m (2,413 ft)
alaska|Denali, about 6,190 m (20,310 ft), the highest point in North America
arizona|Humphreys Peak, about 3,851 m (12,633 ft), near Flagstaff
arkansas|Mount Magazine, about 839 m (2,753 ft)
california|Mount Whitney, about 4,421 m (14,505 ft), the highest point in the lower 48 states
colorado|Mount Elbert, about 4,401 m (14,440 ft), the highest peak in the Rocky Mountains
connecticut|the south slope of Mount Frissell, about 725 m (2,380 ft); the summit itself is in Massachusetts
delaware|Ebright Azimuth, about 137 m (448 ft), near Wilmington
florida|Britton Hill, about 105 m (345 ft), the lowest state high point in the US
georgia|Brasstown Bald, about 1,458 m (4,784 ft)
hawaii|Mauna Kea, about 4,207 m (13,803 ft), over 10,000 m (33,000 ft) tall when measured from its base on the seafloor
idaho|Borah Peak, about 3,859 m (12,662 ft)
illinois|Charles Mound, about 376 m (1,235 ft), near the Wisconsin border
indiana|Hoosier Hill, about 383 m (1,257 ft), a gentle rise in farmland
iowa|Hawkeye Point, about 509 m (1,670 ft)
kansas|Mount Sunflower, about 1,231 m (4,039 ft), a gentle rise on a ranch near Colorado
kentucky|Black Mountain, about 1,263 m (4,145 ft)
louisiana|Driskill Mountain, about 163 m (535 ft)
maine|Mount Katahdin, about 1,606 m (5,269 ft), the northern end of the Appalachian Trail
maryland|Hoye-Crest on Backbone Mountain, about 1,024 m (3,360 ft)
massachusetts|Mount Greylock, about 1,063 m (3,489 ft)
michigan|Mount Arvon, about 603 m (1,979 ft), in the Upper Peninsula
minnesota|Eagle Mountain, about 701 m (2,301 ft), near Lake Superior
mississippi|Woodall Mountain, about 246 m (807 ft)
missouri|Taum Sauk Mountain, about 540 m (1,772 ft), in the Ozarks
montana|Granite Peak, about 3,901 m (12,799 ft)
nebraska|Panorama Point, about 1,653 m (5,424 ft), near the Colorado and Wyoming borders
nevada|Boundary Peak, about 4,007 m (13,147 ft)
new hampshire|Mount Washington, about 1,917 m (6,288 ft), known for some of the strongest winds ever measured
new jersey|High Point, about 550 m (1,803 ft)
new mexico|Wheeler Peak, about 4,011 m (13,161 ft)
new york|Mount Marcy, about 1,629 m (5,344 ft), in the Adirondacks
north carolina|Mount Mitchell, about 2,037 m (6,684 ft), the highest point east of the Mississippi River
north dakota|White Butte, about 1,069 m (3,506 ft)
ohio|Campbell Hill, about 472 m (1,549 ft)
oklahoma|Black Mesa, about 1,516 m (4,973 ft), in the Panhandle
oregon|Mount Hood, about 3,429 m (11,249 ft), a volcano near Portland
pennsylvania|Mount Davis, about 979 m (3,213 ft)
rhode island|Jerimoth Hill, about 247 m (812 ft)
south carolina|Sassafras Mountain, about 1,083 m (3,553 ft)
south dakota|Black Elk Peak, about 2,207 m (7,242 ft), in the Black Hills, formerly called Harney Peak
tennessee|Clingmans Dome, about 2,025 m (6,643 ft), in the Great Smoky Mountains
texas|Guadalupe Peak, about 2,667 m (8,751 ft), in Guadalupe Mountains National Park
utah|Kings Peak, about 4,123 m (13,528 ft), in the Uinta Mountains
vermont|Mount Mansfield, about 1,339 m (4,393 ft)
virginia|Mount Rogers, about 1,746 m (5,729 ft)
washington|Mount Rainier, about 4,392 m (14,411 ft), an active volcano near Seattle
west virginia|Spruce Knob, about 1,482 m (4,863 ft)
wisconsin|Timms Hill, about 595 m (1,951 ft)
wyoming|Gannett Peak, about 4,207 m (13,804 ft), in the Wind River Range
`;

/** Canada's provinces and Mexico's states, largest to smallest. */
export const REGIONS = `
largest|biggest province|provinces canada ; largest|biggest province|provinces|territory|territories canada ; smallest province|provinces canada ; most populous|populated province|provinces canada ; how many provinces canada|Canada has 10 provinces and 3 territories. Quebec is the largest province by area, about 1.5 million km² (595,000 sq mi), and Nunavut is the largest territory and the largest region of all. Ontario has the most people, about 16 million, and Prince Edward Island is the smallest in both area and population.
largest|biggest state|states mexico ; smallest state|states mexico ; most populous|populated state|states mexico ; how many states mexico|Mexico has 31 states plus Mexico City, its capital. Chihuahua is the largest state by area, about 247,000 km² (95,500 sq mi), bordering Texas and New Mexico. The State of Mexico (Estado de México), around Mexico City, has the most people, and Tlaxcala is the smallest by area.
largest|biggest state|states australia ; smallest state|states australia ; how many states australia|Australia has six states and two main territories. Western Australia is the largest state, about 2.5 million km² (980,000 sq mi), a third of the country. New South Wales has the most people, and Tasmania is the smallest state. The capital, Canberra, is in the Australian Capital Territory.
`;

const BIG = "tallest|highest|biggest|largest building|buildings|skyscraper|skyscrapers";

const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** A row's asks: "a ; b|answer" (the answer is after the last "|" that's followed by a capital letter). */
function asksAndAnswer(line: string): [string[], string] {
  const m = line.match(/^(.*?)\|([A-Z][^|]*)$/);
  if (!m) throw new Error(`bad row: ${line.slice(0, 40)}`);
  return [m[1].split(/\s*;\s*/), m[2]];
}

export function recordLines(): string[] {
  return [RECORDS, REGIONS].flatMap((t) => t.trim().split("\n")).flatMap((line) => {
    const [asks, a] = asksAndAnswer(line);
    // "@us" is any name for the United States (a name of two words can't be one choice among single words).
    const all = asks.flatMap((k) => (k.includes("@us") ? ["us", "usa", "america", "united states"].map((n) => k.replace("@us", n)) : [k]));
    return packLines(all.flatMap((k) => spelled(k, "x y")), a);
  });
}

export function tallestLines(): string[] {
  return table(TALLEST).flatMap(([c, alts, a]) => packLines([c, ...alts.split(",").filter(Boolean)].flatMap((n) => spelled(`${BIG} ${n}`, `${n} x`)), a));
}

/** "Texas's highest point is Guadalupe Peak, …" */
export const highPointAnswer = (state: string, rest: string) => {
  const name = state.replace(/\b\w/g, (c) => c.toUpperCase());
  return `The highest point in ${name} is ${rest}. Every state's high point is a goal for "highpointers," people who try to climb or visit all 50.`;
};
export function highPointLines(): string[] {
  return table(HIGH_POINTS).flatMap(([s, rest]) => packLines(spelled(`highest|tallest point|peak|mountain|elevation ${s}`, `${s} x`).concat(`${s} highest|tallest point|peak|mountain`), highPointAnswer(s, rest)));
}

/** The Q&A lines for batch 64. */
export function batch64Lines(): string {
  return [...recordLines(), ...tallestLines(), ...highPointLines()].join("\n");
}
export const BATCH64 = {
  RECORDS: [RECORDS, REGIONS].flatMap((t) => t.trim().split("\n")).map(asksAndAnswer),
  TALLEST: table(TALLEST),
  HIGH_POINTS: table(HIGH_POINTS),
};
export const batch64Count = () => BATCH64.RECORDS.length + BATCH64.TALLEST.length + BATCH64.HIGH_POINTS.length;
