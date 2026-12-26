// Arise Offline AI: more geography and travel (Dec 24, 2026): world cities, rivers, mountains, lakes, islands, deserts,
// airports and currency codes. Settled facts; lengths and heights rounded.
import { findEntity, plainWords, addVocab } from "./fuzzy";

const rows = (s: string) => s.trim().split("\n").filter(Boolean).map((l) => l.split("|").map((x) => x.trim()));

// City | country | note (capital, state or region)
const CITIES = rows(`Tokyo|Japan|capital
Osaka|Japan|Kansai region
Kyoto|Japan|former imperial capital
Yokohama|Japan|Kanagawa
Sapporo|Japan|Hokkaido
Hiroshima|Japan|Chūgoku region
Seoul|South Korea|capital
Busan|South Korea|south coast
Beijing|China|capital
Shanghai|China|largest city
Hong Kong|China|special administrative region
Shenzhen|China|Guangdong
Guangzhou|China|Guangdong
Chengdu|China|Sichuan
Xi'an|China|Shaanxi
Macau|China|special administrative region
Taipei|Taiwan|capital
Manila|Philippines|capital
Cebu|Philippines|Visayas
Hanoi|Vietnam|capital
Ho Chi Minh City|Vietnam|largest city (formerly Saigon)
Bangkok|Thailand|capital
Phuket|Thailand|island province
Chiang Mai|Thailand|north
Kuala Lumpur|Malaysia|capital
Singapore|Singapore|city-state
Jakarta|Indonesia|capital (a new capital, Nusantara, is being built)
Bali|Indonesia|island province
Mumbai|India|Maharashtra
New Delhi|India|capital
Delhi|India|National Capital Territory
Bangalore|India|Karnataka (Bengaluru)
Bengaluru|India|Karnataka
Chennai|India|Tamil Nadu
Kolkata|India|West Bengal
Hyderabad|India|Telangana
Jaipur|India|Rajasthan
Agra|India|Uttar Pradesh
Goa|India|state on the west coast
Karachi|Pakistan|largest city
Lahore|Pakistan|Punjab
Islamabad|Pakistan|capital
Dhaka|Bangladesh|capital
Kathmandu|Nepal|capital
Colombo|Sri Lanka|largest city
Kabul|Afghanistan|capital
Tehran|Iran|capital
Baghdad|Iraq|capital
Riyadh|Saudi Arabia|capital
Mecca|Saudi Arabia|Islam's holiest city
Medina|Saudi Arabia|holy city
Jeddah|Saudi Arabia|Red Sea coast
Dubai|United Arab Emirates|largest city
Abu Dhabi|United Arab Emirates|capital
Doha|Qatar|capital
Kuwait City|Kuwait|capital
Muscat|Oman|capital
Amman|Jordan|capital
Jerusalem|Israel|capital (its status is disputed internationally)
Tel Aviv|Israel|coastal city
Beirut|Lebanon|capital
Damascus|Syria|capital
Istanbul|Turkey|largest city
Ankara|Turkey|capital
Cairo|Egypt|capital
Alexandria|Egypt|Mediterranean coast
Luxor|Egypt|ancient Thebes
Casablanca|Morocco|largest city
Marrakech|Morocco|central Morocco
Rabat|Morocco|capital
Tunis|Tunisia|capital
Algiers|Algeria|capital
Lagos|Nigeria|largest city
Abuja|Nigeria|capital
Accra|Ghana|capital
Nairobi|Kenya|capital
Addis Ababa|Ethiopia|capital
Kampala|Uganda|capital
Kigali|Rwanda|capital
Dar es Salaam|Tanzania|largest city
Zanzibar|Tanzania|island region
Johannesburg|South Africa|largest city
Cape Town|South Africa|legislative capital
Pretoria|South Africa|executive capital
Durban|South Africa|KwaZulu-Natal
Kinshasa|Democratic Republic of the Congo|capital
Luanda|Angola|capital
Dakar|Senegal|capital
London|United Kingdom|capital (England)
Manchester|United Kingdom|England
Liverpool|United Kingdom|England
Birmingham (UK)|United Kingdom|England
Edinburgh|United Kingdom|capital of Scotland
Glasgow|United Kingdom|Scotland's largest city
Cardiff|United Kingdom|capital of Wales
Belfast|United Kingdom|capital of Northern Ireland
Oxford|United Kingdom|England
Cambridge|United Kingdom|England
Dublin|Ireland|capital
Cork|Ireland|south
Paris|France|capital
Marseille|France|south coast
Lyon|France|southeast
Nice|France|French Riviera
Bordeaux|France|southwest
Monaco|Monaco|city-state
Brussels|Belgium|capital
Amsterdam|Netherlands|capital
Rotterdam|Netherlands|port city
The Hague|Netherlands|seat of government
Berlin|Germany|capital
Munich|Germany|Bavaria
Hamburg|Germany|north
Frankfurt|Germany|Hesse
Cologne|Germany|North Rhine-Westphalia
Vienna|Austria|capital
Salzburg|Austria|Mozart's birthplace
Zürich|Switzerland|largest city
Geneva|Switzerland|French-speaking west
Bern|Switzerland|federal city (capital)
Rome|Italy|capital
Milan|Italy|Lombardy
Venice|Italy|Veneto
Florence|Italy|Tuscany
Naples|Italy|Campania
Turin|Italy|Piedmont
Madrid|Spain|capital
Barcelona|Spain|Catalonia
Seville|Spain|Andalusia
Valencia|Spain|east coast
Ibiza|Spain|Balearic Islands
Lisbon|Portugal|capital
Porto|Portugal|north
Athens|Greece|capital
Copenhagen|Denmark|capital
Stockholm|Sweden|capital
Oslo|Norway|capital
Helsinki|Finland|capital
Reykjavík|Iceland|capital
Warsaw|Poland|capital
Kraków|Poland|south
Prague|Czechia|capital
Budapest|Hungary|capital
Bucharest|Romania|capital
Sofia|Bulgaria|capital
Belgrade|Serbia|capital
Zagreb|Croatia|capital
Dubrovnik|Croatia|Dalmatian coast
Kyiv|Ukraine|capital
Moscow|Russia|capital
Saint Petersburg|Russia|former imperial capital
Toronto|Canada|Ontario
Montreal|Canada|Quebec
Vancouver|Canada|British Columbia
Calgary|Canada|Alberta
Ottawa|Canada|capital
Quebec City|Canada|capital of Quebec
Mexico City|Mexico|capital
Cancún|Mexico|Quintana Roo
Guadalajara|Mexico|Jalisco
Monterrey|Mexico|Nuevo León
Tijuana|Mexico|Baja California
Havana|Cuba|capital
San Juan|Puerto Rico|capital (a US territory)
Kingston|Jamaica|capital
Panama City|Panama|capital
San José (Costa Rica)|Costa Rica|capital
Bogotá|Colombia|capital
Medellín|Colombia|Antioquia
Cartagena|Colombia|Caribbean coast
Lima|Peru|capital
Cusco|Peru|former Inca capital
Quito|Ecuador|capital
Caracas|Venezuela|capital
Santiago|Chile|capital
Buenos Aires|Argentina|capital
Montevideo|Uruguay|capital
São Paulo|Brazil|largest city
Rio de Janeiro|Brazil|southeast coast
Brasília|Brazil|capital
Sydney|Australia|New South Wales
Melbourne|Australia|Victoria
Brisbane|Australia|Queensland
Perth|Australia|Western Australia
Adelaide|Australia|South Australia
Canberra|Australia|capital
Auckland|New Zealand|largest city
Wellington|New Zealand|capital
Queenstown|New Zealand|South Island
Honolulu|United States|Hawaii
Anchorage|United States|Alaska
Ulaanbaatar|Mongolia|capital
Tashkent|Uzbekistan|capital
Almaty|Kazakhstan|largest city
Astana|Kazakhstan|capital
Tbilisi|Georgia|capital
Yerevan|Armenia|capital
Baku|Azerbaijan|capital
Minsk|Belarus|capital
Vilnius|Lithuania|capital
Riga|Latvia|capital
Tallinn|Estonia|capital
Bratislava|Slovakia|capital
Ljubljana|Slovenia|capital
Valletta|Malta|capital
Nicosia|Cyprus|capital
Luxembourg City|Luxembourg|capital
Vatican City|Vatican City|city-state inside Rome`);

// River | length (miles) | flows through | ends in
const RIVERS = rows(`Nile|4,130|Egypt, Sudan, Uganda and 8 other countries|the Mediterranean Sea
Amazon|about 4,000|Brazil, Peru, Colombia|the Atlantic Ocean
Yangtze|3,900|China|the East China Sea
Mississippi|2,340|10 US states|the Gulf of Mexico
Missouri|2,341|7 US states|the Mississippi River
Yellow River|3,395|China|the Bohai Sea
Mekong|2,700|China, Myanmar, Laos, Thailand, Cambodia, Vietnam|the South China Sea
Congo|2,900|Democratic Republic of the Congo and neighbors|the Atlantic Ocean
Niger|2,600|Guinea, Mali, Niger, Nigeria|the Gulf of Guinea
Ganges|1,560|India and Bangladesh|the Bay of Bengal
Indus|1,980|China, India, Pakistan|the Arabian Sea
Danube|1,770|10 countries including Germany, Austria, Hungary, Serbia and Romania|the Black Sea
Volga|2,190|Russia|the Caspian Sea
Rhine|766|Switzerland, Germany, France, the Netherlands|the North Sea
Thames|215|England|the North Sea
Seine|483|France|the English Channel
Tiber|252|Italy|the Tyrrhenian Sea
Jordan|156|Israel, Jordan, Syria|the Dead Sea
Tigris|1,150|Turkey, Syria, Iraq|the Shatt al-Arab, then the Persian Gulf
Euphrates|1,740|Turkey, Syria, Iraq|the Shatt al-Arab, then the Persian Gulf
Colorado|1,450|the US Southwest and Mexico|the Gulf of California (it often runs dry before reaching it)
Rio Grande|1,900|the US and Mexico border|the Gulf of Mexico
Columbia|1,240|Canada and the US Pacific Northwest|the Pacific Ocean
Yukon|1,980|Canada and Alaska|the Bering Sea
St. Lawrence|744|Canada and the US|the Gulf of St. Lawrence (Atlantic)
Ohio|981|6 US states|the Mississippi River
Hudson|315|New York|New York Harbor (Atlantic)
Potomac|405|Maryland, Virginia, West Virginia, D.C.|the Chesapeake Bay
Tennessee|652|Tennessee, Alabama, Mississippi, Kentucky|the Ohio River
Arkansas|1,469|Colorado, Kansas, Oklahoma, Arkansas|the Mississippi River
Snake|1,078|Wyoming, Idaho, Oregon, Washington|the Columbia River
Mackenzie|1,080|Canada|the Arctic Ocean
Paraná|3,030|Brazil, Paraguay, Argentina|the Río de la Plata
Orinoco|1,330|Venezuela and Colombia|the Atlantic Ocean
Zambezi|1,600|6 African countries including Zambia and Zimbabwe|the Indian Ocean
Limpopo|1,100|South Africa, Botswana, Zimbabwe, Mozambique|the Indian Ocean
Murray|1,560|Australia|the Southern Ocean
Ob|2,270|Russia|the Arctic Ocean (Gulf of Ob)
Lena|2,730|Russia|the Arctic Ocean (Laptev Sea)
Yenisei|2,160|Mongolia and Russia|the Arctic Ocean (Kara Sea)
Amur|1,755|Russia and China|the Sea of Okhotsk
Elbe|680|Czechia and Germany|the North Sea
Loire|634|France|the Atlantic Ocean
Po|405|Italy|the Adriatic Sea
Ebro|565|Spain|the Mediterranean Sea
Shannon|224|Ireland|the Atlantic Ocean`);

// Mountain | height (feet) | where
const MOUNTAINS = rows(`Mount Everest|29,032|the Himalayas, Nepal–China border
K2|28,251|the Karakoram, Pakistan–China border
Kangchenjunga|28,169|the Himalayas, Nepal–India border
Lhotse|27,940|the Himalayas, Nepal–China border
Makalu|27,766|the Himalayas, Nepal–China border
Annapurna|26,545|the Himalayas, Nepal
Aconcagua|22,837|the Andes, Argentina (highest in the Americas)
Denali|20,310|Alaska (highest in North America)
Mount Kilimanjaro|19,341|Tanzania (highest in Africa)
Mount Elbrus|18,510|the Caucasus, Russia (highest in Europe)
Vinson Massif|16,050|Antarctica (highest in Antarctica)
Mont Blanc|15,774|the Alps, France–Italy border
Matterhorn|14,692|the Alps, Switzerland–Italy border
Mount Whitney|14,505|California (highest in the lower 48)
Mount Elbert|14,440|Colorado (highest in the Rockies)
Mount Rainier|14,411|Washington
Pikes Peak|14,115|Colorado
Mauna Kea|13,803|Hawaii (over 33,000 ft from its base on the sea floor)
Mount Fuji|12,388|Japan
Mount Hood|11,249|Oregon
Mount St. Helens|8,363|Washington (it lost about 1,300 ft in the 1980 eruption)
Mount Kosciuszko|7,310|Australia (highest on the mainland)
Mount Olympus|9,570|Greece
Mount Etna|about 10,900|Sicily, Italy (Europe's most active big volcano)
Mount Vesuvius|4,203|near Naples, Italy
Ben Nevis|4,413|Scotland (highest in the UK)
Mount Washington|6,288|New Hampshire (famous for extreme winds)
Mount Mitchell|6,684|North Carolina (highest east of the Mississippi)
Clingmans Dome|6,643|Tennessee–North Carolina (highest in the Great Smokies)
Mount Logan|19,551|Yukon (highest in Canada)
Mount Cook (Aoraki)|12,218|New Zealand
Mount Ararat|16,854|Turkey
Mount Sinai|7,497|Egypt
Table Mountain|3,563|Cape Town, South Africa`);

// Airport code | airport and city
const AIRPORTS = rows(`ATL|Hartsfield–Jackson Atlanta International Airport (the world's busiest by passengers)
LAX|Los Angeles International Airport
ORD|Chicago O'Hare International Airport
MDW|Chicago Midway International Airport
DFW|Dallas/Fort Worth International Airport
DAL|Dallas Love Field
DEN|Denver International Airport
JFK|John F. Kennedy International Airport, New York
LGA|LaGuardia Airport, New York
EWR|Newark Liberty International Airport, New Jersey (New York area)
SFO|San Francisco International Airport
OAK|Oakland International Airport
SJC|San José Mineta International Airport
SEA|Seattle–Tacoma International Airport
LAS|Harry Reid International Airport, Las Vegas
MCO|Orlando International Airport
MIA|Miami International Airport
FLL|Fort Lauderdale–Hollywood International Airport
TPA|Tampa International Airport
CLT|Charlotte Douglas International Airport
PHX|Phoenix Sky Harbor International Airport
IAH|George Bush Intercontinental Airport, Houston
HOU|William P. Hobby Airport, Houston
BOS|Boston Logan International Airport
MSP|Minneapolis–Saint Paul International Airport
DTW|Detroit Metropolitan Wayne County Airport
PHL|Philadelphia International Airport
BWI|Baltimore/Washington International Airport
DCA|Ronald Reagan Washington National Airport
IAD|Washington Dulles International Airport
SLC|Salt Lake City International Airport
SAN|San Diego International Airport
PDX|Portland International Airport, Oregon
STL|St. Louis Lambert International Airport
BNA|Nashville International Airport
AUS|Austin–Bergstrom International Airport
SAT|San Antonio International Airport
MSY|Louis Armstrong New Orleans International Airport
RDU|Raleigh–Durham International Airport
MCI|Kansas City International Airport
IND|Indianapolis International Airport
CLE|Cleveland Hopkins International Airport
CMH|John Glenn Columbus International Airport
CVG|Cincinnati/Northern Kentucky International Airport
PIT|Pittsburgh International Airport
SMF|Sacramento International Airport
SNA|John Wayne Airport, Orange County, California
BUR|Hollywood Burbank Airport
ONT|Ontario International Airport, California
HNL|Daniel K. Inouye International Airport, Honolulu
OGG|Kahului Airport, Maui
ANC|Ted Stevens Anchorage International Airport
ABQ|Albuquerque International Sunport
OKC|Will Rogers International Airport, Oklahoma City
TUL|Tulsa International Airport
OMA|Eppley Airfield, Omaha
MKE|Milwaukee Mitchell International Airport
JAX|Jacksonville International Airport
RSW|Southwest Florida International Airport, Fort Myers
PBI|Palm Beach International Airport
SJU|Luis Muñoz Marín International Airport, San Juan, Puerto Rico
BDL|Bradley International Airport, Hartford
PVD|Rhode Island T. F. Green International Airport
BUF|Buffalo Niagara International Airport
ELP|El Paso International Airport
BOI|Boise Airport
RNO|Reno–Tahoe International Airport
YYZ|Toronto Pearson International Airport
YVR|Vancouver International Airport
YUL|Montréal–Trudeau International Airport
YYC|Calgary International Airport
MEX|Mexico City International Airport
CUN|Cancún International Airport
LHR|London Heathrow Airport
LGW|London Gatwick Airport
STN|London Stansted Airport
CDG|Paris Charles de Gaulle Airport
ORY|Paris Orly Airport
AMS|Amsterdam Airport Schiphol
FRA|Frankfurt Airport
MUC|Munich Airport
BER|Berlin Brandenburg Airport
MAD|Adolfo Suárez Madrid–Barajas Airport
BCN|Barcelona–El Prat Airport
FCO|Rome Fiumicino Airport
MXP|Milan Malpensa Airport
ZRH|Zurich Airport
VIE|Vienna International Airport
DUB|Dublin Airport
LIS|Lisbon Airport
ATH|Athens International Airport
IST|Istanbul Airport
CPH|Copenhagen Airport
ARN|Stockholm Arlanda Airport
OSL|Oslo Airport, Gardermoen
HEL|Helsinki Airport
KEF|Keflavík International Airport, Iceland
DXB|Dubai International Airport
AUH|Zayed International Airport, Abu Dhabi
DOH|Hamad International Airport, Doha
HND|Tokyo Haneda Airport
NRT|Tokyo Narita International Airport
KIX|Kansai International Airport, Osaka
ICN|Incheon International Airport, Seoul
PEK|Beijing Capital International Airport
PKX|Beijing Daxing International Airport
PVG|Shanghai Pudong International Airport
HKG|Hong Kong International Airport
TPE|Taiwan Taoyuan International Airport, Taipei
SIN|Singapore Changi Airport
BKK|Suvarnabhumi Airport, Bangkok
KUL|Kuala Lumpur International Airport
CGK|Soekarno–Hatta International Airport, Jakarta
MNL|Ninoy Aquino International Airport, Manila
DEL|Indira Gandhi International Airport, Delhi
BOM|Chhatrapati Shivaji Maharaj International Airport, Mumbai
SYD|Sydney Airport
MEL|Melbourne Airport
AKL|Auckland Airport
JNB|O. R. Tambo International Airport, Johannesburg
CPT|Cape Town International Airport
CAI|Cairo International Airport
GRU|São Paulo/Guarulhos International Airport
GIG|Rio de Janeiro/Galeão International Airport
EZE|Ministro Pistarini International Airport (Ezeiza), Buenos Aires
BOG|El Dorado International Airport, Bogotá
LIM|Jorge Chávez International Airport, Lima
SCL|Arturo Merino Benítez International Airport, Santiago`);

// Currency code | currency | where
const CURRENCIES = rows(`USD|US dollar|the United States (also used in Ecuador, El Salvador, Panama and others)
EUR|euro|21 of the 27 EU countries (Bulgaria joined on January 1, 2026), plus others like Montenegro and Kosovo
GBP|pound sterling|the United Kingdom
JPY|yen|Japan
CNY|yuan (renminbi)|China
CAD|Canadian dollar|Canada
AUD|Australian dollar|Australia
NZD|New Zealand dollar|New Zealand
CHF|Swiss franc|Switzerland and Liechtenstein
MXN|Mexican peso|Mexico
INR|Indian rupee|India
KRW|South Korean won|South Korea
BRL|Brazilian real|Brazil
RUB|Russian ruble|Russia
ZAR|South African rand|South Africa
SEK|Swedish krona|Sweden
NOK|Norwegian krone|Norway
DKK|Danish krone|Denmark
PLN|Polish złoty|Poland
CZK|Czech koruna|Czechia
HUF|Hungarian forint|Hungary
TRY|Turkish lira|Turkey
ILS|Israeli new shekel|Israel
AED|UAE dirham|United Arab Emirates
SAR|Saudi riyal|Saudi Arabia
QAR|Qatari riyal|Qatar
EGP|Egyptian pound|Egypt
NGN|Nigerian naira|Nigeria
KES|Kenyan shilling|Kenya
THB|Thai baht|Thailand
VND|Vietnamese đồng|Vietnam
PHP|Philippine peso|Philippines
IDR|Indonesian rupiah|Indonesia
MYR|Malaysian ringgit|Malaysia
SGD|Singapore dollar|Singapore
HKD|Hong Kong dollar|Hong Kong
TWD|New Taiwan dollar|Taiwan
PKR|Pakistani rupee|Pakistan
BDT|Bangladeshi taka|Bangladesh
ARS|Argentine peso|Argentina
CLP|Chilean peso|Chile
COP|Colombian peso|Colombia
PEN|Peruvian sol|Peru
UAH|Ukrainian hryvnia|Ukraine
ISK|Icelandic króna|Iceland
MAD|Moroccan dirham|Morocco
JMD|Jamaican dollar|Jamaica
DOP|Dominican peso|Dominican Republic
CUP|Cuban peso|Cuba
BTC|Bitcoin (not an official ISO code; XBT is sometimes used)|a cryptocurrency, not a country's money`);

// Lake / island / desert | fact
const OTHER = rows(`Lake Superior|lake|the largest freshwater lake by area (31,700 sq mi), on the US–Canada border
Lake Michigan|lake|the only Great Lake entirely in the US
Lake Huron|lake|the second-largest Great Lake, on the US–Canada border
Lake Erie|lake|the shallowest Great Lake
Lake Ontario|lake|the smallest Great Lake by area, feeding the St. Lawrence River
Lake Baikal|lake|in Siberia, Russia: the deepest (5,387 ft) and oldest lake, holding about 20% of Earth's unfrozen fresh water
Lake Victoria|lake|Africa's largest lake, shared by Uganda, Kenya and Tanzania; a source of the Nile
Lake Titicaca|lake|on the Peru–Bolivia border, one of the highest navigable lakes (12,507 ft)
Caspian Sea|lake|the largest lake on Earth by area, bordered by Russia, Kazakhstan, Turkmenistan, Iran and Azerbaijan
Lake Tahoe|lake|on the California–Nevada border, the largest alpine lake in North America
Great Salt Lake|lake|in Utah, the largest saltwater lake in the Western Hemisphere
Crater Lake|lake|in Oregon, the deepest lake in the US (1,949 ft)
Lake Okeechobee|lake|in Florida, the second-largest freshwater lake wholly within the lower 48 states
Loch Ness|lake|a deep lake in the Scottish Highlands, famous for the "Nessie" legend
Lake Geneva|lake|on the Switzerland–France border
Lake Como|lake|in northern Italy
Greenland|island|the world's largest island (836,000 sq mi), part of the Kingdom of Denmark
New Guinea|island|the second-largest island, shared by Papua New Guinea and Indonesia
Borneo|island|the third-largest island, shared by Indonesia, Malaysia and Brunei
Madagascar|island|the fourth-largest island, off southeast Africa, home to lemurs found nowhere else
Iceland|island|a volcanic island nation in the North Atlantic
Great Britain|island|the largest island in Europe (England, Scotland and Wales)
Hawaii (Big Island)|island|the largest of the Hawaiian Islands, with active volcanoes Kīlauea and Mauna Loa
Sicily|island|the largest island in the Mediterranean, part of Italy
Cuba|island|the largest island in the Caribbean
Tasmania|island|an Australian state south of the mainland
Galápagos|island|islands of Ecuador in the Pacific, whose wildlife inspired Darwin
Easter Island|island|Rapa Nui, a Chilean island in the Pacific famous for its moai statues
Sahara|desert|the largest hot desert (about 3.6 million sq mi), across North Africa
Gobi|desert|a cold desert in Mongolia and northern China
Kalahari|desert|in southern Africa (Botswana, Namibia, South Africa)
Atacama|desert|in Chile, the driest non-polar place on Earth
Mojave|desert|in the US Southwest, home to Death Valley and Las Vegas
Sonoran|desert|in Arizona, California and Mexico, home of the saguaro cactus
Arabian|desert|covering most of the Arabian Peninsula
Namib|desert|along Namibia's coast, possibly the oldest desert on Earth
Great Victoria|desert|the largest desert in Australia`);

addVocab(() => [CITIES, RIVERS, MOUNTAINS, AIRPORTS, CURRENCIES, OTHER]);
export const geo2Count = () => CITIES.length + RIVERS.length * 3 + MOUNTAINS.length * 2 + AIRPORTS.length * 2 + CURRENCIES.length * 2 + OTHER.length;

export function geo2Answer(q: string): string | null {
  const t = plainWords(q).join(" ");
  // Airports: "what airport is LAX", "what's the airport code for Denver".
  const code = /\b([a-z]{3})\b(?=.*\b(airport|code|stand for|mean)\b)|\b(?:airport|code)\s+([a-z]{3})\b/i.exec(t);
  if (/\bairport\b|\bairport code\b/.test(t)) {
    const byCode = (code ? AIRPORTS.find((a) => a[0].toLowerCase() === (code[1] ?? code[3])) : undefined) ?? AIRPORTS.find((a) => new RegExp(`\\b${a[0].toLowerCase()}\\b`).test(t.replace(/\b(the|and|for|its|what|is)\b/g, "")));
    if (byCode && !/\bcode for\b/.test(t)) return `${byCode[0]} is ${byCode[1]}.`;
    const byCity = findEntity(q, AIRPORTS, (a) => [a[1].replace(/ International Airport.*| Airport.*/, ""), ...(/, (.+?)( \(|$)/.exec(a[1])?.[1] ? [/, (.+?)( \(|$)/.exec(a[1])![1]] : [])].filter((n) => n.length >= 4));
    if (byCity && /\bcode\b/.test(t)) { const all = AIRPORTS.filter((a) => a[1].includes(byCity[1].split(",").pop()!.trim()) || a[1] === byCity[1]); return `${all.map((a) => `${a[0]} (${a[1]})`).join("; ")}.`; }
  }
  // Currency codes: "what currency is JPY", "currency code for the euro".
  if (/\bcurrency\b|\bcurrency code\b|\bwhat is ([a-z]{3})\b/.test(t)) {
    const c = CURRENCIES.find((x) => new RegExp(`\\b${x[0].toLowerCase()}\\b`).test(t));
    if (c && !/\bcode for\b/.test(t)) return `${c[0]} is the ${c[1]}, used in ${c[2]}.`;
    const n = findEntity(q, CURRENCIES, (x) => [x[1].replace(/ \(.*\)/, "")]);
    if (n && /\bcode\b/.test(t)) return `The currency code for the ${n[1]} is ${n[0]}.`;
  }
  const r = findEntity(q, RIVERS, (x) => [`${x[0]} river`, x[0]].filter((n) => n.length >= 3));
  if (r && (/\briver\b/.test(t) || /\b(how long|length|flows?|flow into|where does)\b/.test(t))) {
    if (/\b(long|length)\b/.test(t)) return `The ${r[0]} River is ${/about/.test(r[1]) ? r[1] : `about ${r[1]}`} miles long.`.replace("Yellow River River", "Yellow River");
    if (/\b(end|empty|flow into|flows into|mouth|drain)\b/.test(t)) return `The ${r[0]} flows into ${r[3]}.`;
    if (/\b(where|countries|through|flow|located)\b/.test(t)) return `The ${r[0]} flows through ${r[2]}, into ${r[3]}.`;
  }
  const m = findEntity(q, MOUNTAINS, (x) => [x[0], x[0].replace(/^Mount /, "")].filter((n) => n.length >= 2));
  if (m && /\b(tall|high|height|elevation|where|located|how big)\b/.test(t)) return /\b(where|located)\b/.test(t) ? `${m[0]} is ${/\bborder\b/.test(m[2]) ? "on" : "in"} ${m[2]}.` : `${m[0]} is ${/about/.test(m[1]) ? m[1] : m[1]} feet (about ${Math.round(Number(m[1].replace(/[^\d]/g, "")) * 0.3048).toLocaleString("en-US")} m) tall, in ${m[2]}.`;
  const o = findEntity(q, OTHER, (x) => [x[0]].filter((n) => n.length >= 4));
  if (o && /\b(what|where|tell me about|facts?|how (big|deep|large))\b/.test(t)) return `${o[0]}: ${o[2]}.`;
  const c = findEntity(q, CITIES, (x) => [x[0], x[0].replace(/ \(.*\)/, "")].filter((n) => n.length >= 4));
  if (c && /\b(what country|which country|where is|located|in what country|country is)\b/.test(t)) return `${c[0].replace(/ \(.*\)/, "")} is in ${c[1]} (${c[2]}).`;
  return null;
}
