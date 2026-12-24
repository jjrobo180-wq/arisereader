// Arise Offline AI: more about countries (languages, phone codes, which side they drive on, people), US states
// (nicknames, when they joined, largest city) and Canada's provinces. Written Dec 23, 2026. Populations are
// rounded 2026 estimates (UN World Population Prospects) and said as "about".
import { findEntity } from "./fuzzy";

// Country | official or main languages | calling code | drives on the left (L)
const COUNTRY_MORE = `
Afghanistan|Pashto and Dari|93
Albania|Albanian|355
Algeria|Arabic and Tamazight (Berber)|213
Argentina|Spanish|54
Armenia|Armenian|374
Australia|English|61|L
Austria|German|43
Azerbaijan|Azerbaijani|994
Bahamas|English|1-242|L
Bahrain|Arabic|973
Bangladesh|Bengali|880|L
Barbados|English|1-246|L
Belarus|Belarusian and Russian|375
Belgium|Dutch, French and German|32
Belize|English|501
Bolivia|Spanish and 36 Indigenous languages, including Quechua and Aymara|591
Bosnia and Herzegovina|Bosnian, Croatian and Serbian|387
Botswana|English and Setswana|267|L
Brazil|Portuguese|55
Bulgaria|Bulgarian|359
Cambodia|Khmer|855
Cameroon|French and English|237
Canada|English and French|1
Chile|Spanish|56
China|Mandarin Chinese|86
Colombia|Spanish|57
Costa Rica|Spanish|506
Croatia|Croatian|385
Cuba|Spanish|53
Cyprus|Greek and Turkish|357|L
Czech Republic|Czech|420
Denmark|Danish|45
Dominican Republic|Spanish|1-809
Ecuador|Spanish|593
Egypt|Arabic|20
El Salvador|Spanish|503
Estonia|Estonian|372
Ethiopia|Amharic, Afaan Oromo, Somali, Tigrinya and Afar (the federal working languages)|251
Fiji|English, Fijian and Fiji Hindi|679|L
Finland|Finnish and Swedish|358
France|French|33
Georgia|Georgian|995
Germany|German|49
Ghana|English|233
Greece|Greek|30
Guatemala|Spanish|502
Haiti|Haitian Creole and French|509
Honduras|Spanish|504
Hungary|Hungarian|36
Iceland|Icelandic|354
India|Hindi and English (plus 22 scheduled languages)|91|L
Indonesia|Indonesian|62|L
Iran|Persian (Farsi)|98
Iraq|Arabic and Kurdish|964
Ireland|Irish and English|353|L
Israel|Hebrew|972
Italy|Italian|39
Jamaica|English|1-876|L
Japan|Japanese|81|L
Jordan|Arabic|962
Kazakhstan|Kazakh and Russian|7
Kenya|Swahili and English|254|L
Kuwait|Arabic|965
Laos|Lao|856
Latvia|Latvian|371
Lebanon|Arabic|961
Libya|Arabic|218
Lithuania|Lithuanian|370
Luxembourg|Luxembourgish, French and German|352
Madagascar|Malagasy and French|261
Malaysia|Malay|60|L
Maldives|Dhivehi|960|L
Malta|Maltese and English|356|L
Mexico|Spanish (plus 68 Indigenous languages)|52
Monaco|French|377
Mongolia|Mongolian|976
Morocco|Arabic and Tamazight (Berber)|212
Mozambique|Portuguese|258|L
Myanmar|Burmese|95
Nepal|Nepali|977|L
Netherlands|Dutch|31
New Zealand|English, Māori and New Zealand Sign Language|64|L
Nicaragua|Spanish|505
Nigeria|English|234
North Korea|Korean|850
Norway|Norwegian|47
Oman|Arabic|968
Pakistan|Urdu and English|92|L
Panama|Spanish|507
Paraguay|Spanish and Guaraní|595
Peru|Spanish, Quechua and Aymara|51
Philippines|Filipino and English|63
Poland|Polish|48
Portugal|Portuguese|351
Qatar|Arabic|974
Romania|Romanian|40
Russia|Russian|7
Rwanda|Kinyarwanda, French, English and Swahili|250
Saudi Arabia|Arabic|966
Senegal|French (Wolof is widely spoken)|221
Serbia|Serbian|381
Singapore|English, Malay, Mandarin and Tamil|65|L
Slovakia|Slovak|421
Slovenia|Slovene|386
Somalia|Somali and Arabic|252
South Africa|12 official languages, including Zulu, Xhosa, Afrikaans and English|27|L
South Korea|Korean|82
Spain|Spanish (Catalan, Basque and Galician are co-official in their regions)|34
Sri Lanka|Sinhala and Tamil|94|L
Sudan|Arabic and English|249
Sweden|Swedish|46
Switzerland|German, French, Italian and Romansh|41
Syria|Arabic|963
Taiwan|Mandarin Chinese|886
Tanzania|Swahili and English|255|L
Thailand|Thai|66|L
Trinidad and Tobago|English|1-868|L
Tunisia|Arabic|216
Turkey|Turkish|90
Uganda|English and Swahili|256|L
Ukraine|Ukrainian|380
United Arab Emirates|Arabic|971
United Kingdom|English|44|L
United States|English (no official language at the federal level until a March 2025 executive order named English the official language)|1
Uruguay|Spanish|598
Uzbekistan|Uzbek|998
Venezuela|Spanish|58
Vietnam|Vietnamese|84
Yemen|Arabic|967
Zambia|English|260|L
Zimbabwe|16 official languages, including English, Shona and Ndebele|263|L
`;
const POPULATION: Record<string, string> = {
  India: "1.47 billion", China: "1.41 billion", "United States": "343 million", Indonesia: "287 million", Pakistan: "258 million", Nigeria: "238 million",
  Brazil: "213 million", Bangladesh: "177 million", Russia: "144 million", Ethiopia: "136 million", Mexico: "133 million", Japan: "123 million",
  Egypt: "120 million", Philippines: "118 million", "Democratic Republic of the Congo": "116 million", Vietnam: "102 million", Iran: "93 million",
  Turkey: "88 million", Germany: "84 million", Thailand: "72 million", "United Kingdom": "70 million", Tanzania: "71 million", France: "66 million",
  "South Africa": "65 million", Italy: "59 million", Kenya: "58 million", "South Korea": "52 million", Colombia: "53 million", Spain: "48 million",
  Argentina: "46 million", Canada: "41 million", Poland: "38 million", Australia: "28 million", Netherlands: "18 million", Sweden: "11 million",
  Israel: "10 million", Ireland: "5.3 million", "New Zealand": "5.3 million", Norway: "5.6 million", Iceland: "400,000",
};
type CountryMore = { name: string; lang: string; code: string; left: boolean };
const MORE: CountryMore[] = COUNTRY_MORE.trim().split("\n").map((l) => { const [name, lang, code, left] = l.split("|"); return { name, lang, code, left: left === "L" }; });

// State | nickname | year it joined (order) | largest city
const STATE_MORE = `
Alabama|the Yellowhammer State|1819 (22nd)|Huntsville
Alaska|the Last Frontier|1959 (49th)|Anchorage
Arizona|the Grand Canyon State|1912 (48th)|Phoenix
Arkansas|the Natural State|1836 (25th)|Little Rock
California|the Golden State|1850 (31st)|Los Angeles
Colorado|the Centennial State|1876 (38th)|Denver
Connecticut|the Constitution State|1788 (5th)|Bridgeport
Delaware|the First State|1787 (1st)|Wilmington
Florida|the Sunshine State|1845 (27th)|Jacksonville
Georgia|the Peach State|1788 (4th)|Atlanta
Hawaii|the Aloha State|1959 (50th)|Honolulu
Idaho|the Gem State|1890 (43rd)|Boise
Illinois|the Prairie State|1818 (21st)|Chicago
Indiana|the Hoosier State|1816 (19th)|Indianapolis
Iowa|the Hawkeye State|1846 (29th)|Des Moines
Kansas|the Sunflower State|1861 (34th)|Wichita
Kentucky|the Bluegrass State|1792 (15th)|Louisville
Louisiana|the Pelican State|1812 (18th)|New Orleans
Maine|the Pine Tree State|1820 (23rd)|Portland
Maryland|the Old Line State|1788 (7th)|Baltimore
Massachusetts|the Bay State|1788 (6th)|Boston
Michigan|the Great Lakes State|1837 (26th)|Detroit
Minnesota|the North Star State|1858 (32nd)|Minneapolis
Mississippi|the Magnolia State|1817 (20th)|Jackson
Missouri|the Show-Me State|1821 (24th)|Kansas City
Montana|Big Sky Country (the Treasure State)|1889 (41st)|Billings
Nebraska|the Cornhusker State|1867 (37th)|Omaha
Nevada|the Silver State|1864 (36th)|Las Vegas
New Hampshire|the Granite State|1788 (9th)|Manchester
New Jersey|the Garden State|1787 (3rd)|Newark
New Mexico|the Land of Enchantment|1912 (47th)|Albuquerque
New York|the Empire State|1788 (11th)|New York City
North Carolina|the Tar Heel State|1789 (12th)|Charlotte
North Dakota|the Peace Garden State|1889 (39th)|Fargo
Ohio|the Buckeye State|1803 (17th)|Columbus
Oklahoma|the Sooner State|1907 (46th)|Oklahoma City
Oregon|the Beaver State|1859 (33rd)|Portland
Pennsylvania|the Keystone State|1787 (2nd)|Philadelphia
Rhode Island|the Ocean State|1790 (13th)|Providence
South Carolina|the Palmetto State|1788 (8th)|Charleston
South Dakota|the Mount Rushmore State|1889 (40th)|Sioux Falls
Tennessee|the Volunteer State|1796 (16th)|Nashville
Texas|the Lone Star State|1845 (28th)|Houston
Utah|the Beehive State|1896 (45th)|Salt Lake City
Vermont|the Green Mountain State|1791 (14th)|Burlington
Virginia|the Old Dominion|1788 (10th)|Virginia Beach
Washington|the Evergreen State|1889 (42nd)|Seattle
West Virginia|the Mountain State|1863 (35th)|Charleston
Wisconsin|the Badger State|1848 (30th)|Milwaukee
Wyoming|the Equality State|1890 (44th)|Cheyenne
`;
type StateMore = { name: string; nick: string; joined: string; city: string };
const STATES: StateMore[] = STATE_MORE.trim().split("\n").map((l) => { const [name, nick, joined, city] = l.split("|"); return { name, nick, joined, city }; });

const PROVINCES = `Alberta|Edmonton|Calgary
British Columbia|Victoria|Vancouver
Manitoba|Winnipeg|Winnipeg
New Brunswick|Fredericton|Moncton
Newfoundland and Labrador|St. John's|St. John's
Nova Scotia|Halifax|Halifax
Ontario|Toronto|Toronto
Prince Edward Island|Charlottetown|Charlottetown
Quebec|Quebec City|Montreal
Saskatchewan|Regina|Saskatoon
Northwest Territories|Yellowknife|Yellowknife
Nunavut|Iqaluit|Iqaluit
Yukon|Whitehorse|Whitehorse`.split("\n").map((l) => { const [name, capital, city] = l.split("|"); return { name, capital, city }; });

export const worldCounts = () => ({ countries: MORE.length, populations: Object.keys(POPULATION).length, states: STATES.length, provinces: PROVINCES.length });
const the = (n: string) => (/^(United|Netherlands|Philippines|Bahamas|Czech|Democratic|Maldives|Dominican)/.test(n) ? `the ${n}` : n);
const The = (n: string) => { const s = the(n); return s[0].toUpperCase() + s.slice(1); };

/** Languages, phone codes, driving side, population for countries; nicknames, statehood and big cities for states. */
export function worldAnswer(q: string): string | null {
  const t = q.toLowerCase();
  // Canada first: "capital of ontario".
  const prov = findEntity(q, PROVINCES, (p) => [p.name]);
  if (prov && /\bcapit[ao]l\b/.test(t)) return `The capital of ${prov.name} is ${prov.capital}.`;
  if (prov && /\b(largest|biggest) city\b/.test(t)) return `${prov.name}'s largest city is ${prov.city}.`;
  if (/\b(provinces|territories)\b/.test(t) && /\bcanada\b/.test(t)) return "Canada has 10 provinces (Alberta, British Columbia, Manitoba, New Brunswick, Newfoundland and Labrador, Nova Scotia, Ontario, Prince Edward Island, Quebec, Saskatchewan) and 3 territories (Northwest Territories, Nunavut, Yukon).";
  const st = findEntity(q, STATES, (s) => [s.name]);
  const co = findEntity(q, MORE, (c) => [c.name, ...(c.name === "United States" ? ["usa", "us", "america", "united states of america"] : c.name === "United Kingdom" ? ["uk", "britain", "great britain", "england"] : c.name === "Czech Republic" ? ["czechia"] : c.name === "South Korea" ? ["korea"] : [])]);
  const isState = st && (/\bstate\b|\bnickname\b|\bstatehood\b|\bjoin(ed)?\b|\badmitted\b/.test(t) || !co || st.name.length > co.name.length || (st.name === "Georgia" && /\bstate\b/.test(t)));
  if (isState && st) {
    if (/\bnickname|called\b/.test(t)) return `${st.name}'s nickname is ${st.nick}.`;
    if (/\b(statehood|become a state|became a state|join(ed)? the union|admitted|when did .* (become|join))\b/.test(t)) return `${st.name} became a state in ${st.joined.replace(/ \((\d+\w+)\)/, ", the $1 state")}.`;
    if (/\b(largest|biggest|most populous) city\b/.test(t)) return `${st.name}'s largest city is ${st.city}.`;
  }
  if (co) {
    if (/\b(language|languages|speak|spoken)\b/.test(t)) return `${The(co.name)}: ${co.lang}.`;
    if (/\b(calling|country|dialing|dial|phone|area) code\b|\bcode for (calling|phoning)\b|\bcall .* code\b/.test(t)) return `The country calling code for ${the(co.name)} is +${co.code}.`;
    if (/\b(drive|drives|driving)\b/.test(t)) return `${The(co.name)} drives on the ${co.left ? "left" : "right"}.`;
    if (/\bpopulation|how many people|people live\b/.test(t)) { const p = POPULATION[co.name]; if (p) return `About ${p} people live in ${the(co.name)} (2026 estimate).`; }
  }
  if (/\bpopulation\b|how many people\b/.test(t)) {
    const c2 = findEntity(q, Object.keys(POPULATION), (n) => [n, ...(n === "United States" ? ["usa", "america"] : [])]);
    if (c2) return `About ${POPULATION[c2]} people live in ${the(c2)} (2026 estimate).`;
  }
  if (/\bwhich countries drive on the left|countries .* drive .* left\b/.test(t)) return `About 75 countries drive on the left, including the UK, Ireland, Japan, India, Australia, New Zealand, South Africa, Indonesia, Thailand, Malaysia, Singapore and Jamaica. Most of the world drives on the right.`;
  return null;
}
