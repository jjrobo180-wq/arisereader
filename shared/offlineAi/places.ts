// Arise Offline AI: countries (capital, continent, currency), US states (capital, abbreviation), the planets and the
// chemical elements, stable facts that work with no internet. Written Dec 22, 2026.

import { findEntity } from "./fuzzy";

// Country | capital | continent | currency | other names
const COUNTRIES = `
Afghanistan|Kabul|Asia|Afghan afghani
Albania|Tirana|Europe|Albanian lek
Algeria|Algiers|Africa|Algerian dinar
Andorra|Andorra la Vella|Europe|euro
Angola|Luanda|Africa|Angolan kwanza
Antigua and Barbuda|St. John's|North America|East Caribbean dollar|antigua
Argentina|Buenos Aires|South America|Argentine peso
Armenia|Yerevan|Asia|Armenian dram
Australia|Canberra|Oceania|Australian dollar
Austria|Vienna|Europe|euro
Azerbaijan|Baku|Asia|Azerbaijani manat
Bahamas|Nassau|North America|Bahamian dollar|the bahamas
Bahrain|Manama|Asia|Bahraini dinar
Bangladesh|Dhaka|Asia|Bangladeshi taka
Barbados|Bridgetown|North America|Barbadian dollar
Belarus|Minsk|Europe|Belarusian ruble
Belgium|Brussels|Europe|euro
Belize|Belmopan|North America|Belize dollar
Benin|Porto-Novo (Cotonou is the seat of government)|Africa|West African CFA franc
Bhutan|Thimphu|Asia|Bhutanese ngultrum
Bolivia|Sucre (constitutional) and La Paz (seat of government)|South America|Bolivian boliviano
Bosnia and Herzegovina|Sarajevo|Europe|convertible mark|bosnia
Botswana|Gaborone|Africa|Botswana pula
Brazil|Brasília|South America|Brazilian real
Brunei|Bandar Seri Begawan|Asia|Brunei dollar
Bulgaria|Sofia|Europe|euro (since January 2026)
Burkina Faso|Ouagadougou|Africa|West African CFA franc
Burundi|Gitega (political capital; Bujumbura is the largest city)|Africa|Burundian franc
Cabo Verde|Praia|Africa|Cape Verdean escudo|cape verde
Cambodia|Phnom Penh|Asia|Cambodian riel
Cameroon|Yaoundé|Africa|Central African CFA franc
Canada|Ottawa|North America|Canadian dollar
Central African Republic|Bangui|Africa|Central African CFA franc|car
Chad|N'Djamena|Africa|Central African CFA franc
Chile|Santiago|South America|Chilean peso
China|Beijing|Asia|renminbi (yuan)|prc
Colombia|Bogotá|South America|Colombian peso
Comoros|Moroni|Africa|Comorian franc
Republic of the Congo|Brazzaville|Africa|Central African CFA franc|congo-brazzaville
Democratic Republic of the Congo|Kinshasa|Africa|Congolese franc|drc,dr congo,congo-kinshasa,congo
Costa Rica|San José|North America|Costa Rican colón
Côte d'Ivoire|Yamoussoukro (Abidjan is the largest city)|Africa|West African CFA franc|ivory coast,cote d'ivoire
Croatia|Zagreb|Europe|euro
Cuba|Havana|North America|Cuban peso
Cyprus|Nicosia|Europe|euro
Czechia|Prague|Europe|Czech koruna|czech republic
Denmark|Copenhagen|Europe|Danish krone
Djibouti|Djibouti|Africa|Djiboutian franc
Dominica|Roseau|North America|East Caribbean dollar
Dominican Republic|Santo Domingo|North America|Dominican peso
Ecuador|Quito|South America|US dollar
Egypt|Cairo|Africa|Egyptian pound
El Salvador|San Salvador|North America|US dollar
Equatorial Guinea|Malabo|Africa|Central African CFA franc
Eritrea|Asmara|Africa|Eritrean nakfa
Estonia|Tallinn|Europe|euro
Eswatini|Mbabane (administrative) and Lobamba (royal and legislative)|Africa|lilangeni|swaziland
Ethiopia|Addis Ababa|Africa|Ethiopian birr
Fiji|Suva|Oceania|Fijian dollar
Finland|Helsinki|Europe|euro
France|Paris|Europe|euro
Gabon|Libreville|Africa|Central African CFA franc
Gambia|Banjul|Africa|Gambian dalasi|the gambia
Georgia|Tbilisi|Asia|Georgian lari
Germany|Berlin|Europe|euro
Ghana|Accra|Africa|Ghanaian cedi
Greece|Athens|Europe|euro
Grenada|St. George's|North America|East Caribbean dollar
Guatemala|Guatemala City|North America|Guatemalan quetzal
Guinea|Conakry|Africa|Guinean franc
Guinea-Bissau|Bissau|Africa|West African CFA franc
Guyana|Georgetown|South America|Guyanese dollar
Haiti|Port-au-Prince|North America|Haitian gourde
Honduras|Tegucigalpa|North America|Honduran lempira
Hungary|Budapest|Europe|Hungarian forint
Iceland|Reykjavík|Europe|Icelandic króna
India|New Delhi|Asia|Indian rupee
Indonesia|Jakarta (a new capital, Nusantara, is being built)|Asia|Indonesian rupiah
Iran|Tehran|Asia|Iranian rial
Iraq|Baghdad|Asia|Iraqi dinar
Ireland|Dublin|Europe|euro
Israel|Jerusalem (most embassies are in Tel Aviv)|Asia|Israeli new shekel
Italy|Rome|Europe|euro
Jamaica|Kingston|North America|Jamaican dollar
Japan|Tokyo|Asia|Japanese yen
Jordan|Amman|Asia|Jordanian dinar
Kazakhstan|Astana|Asia|Kazakhstani tenge
Kenya|Nairobi|Africa|Kenyan shilling
Kiribati|South Tarawa|Oceania|Australian dollar
North Korea|Pyongyang|Asia|North Korean won
South Korea|Seoul|Asia|South Korean won|korea
Kosovo|Pristina|Europe|euro
Kuwait|Kuwait City|Asia|Kuwaiti dinar
Kyrgyzstan|Bishkek|Asia|Kyrgyzstani som
Laos|Vientiane|Asia|Lao kip
Latvia|Riga|Europe|euro
Lebanon|Beirut|Asia|Lebanese pound
Lesotho|Maseru|Africa|Lesotho loti
Liberia|Monrovia|Africa|Liberian dollar
Libya|Tripoli|Africa|Libyan dinar
Liechtenstein|Vaduz|Europe|Swiss franc
Lithuania|Vilnius|Europe|euro
Luxembourg|Luxembourg|Europe|euro
Madagascar|Antananarivo|Africa|Malagasy ariary
Malawi|Lilongwe|Africa|Malawian kwacha
Malaysia|Kuala Lumpur (Putrajaya is the seat of government)|Asia|Malaysian ringgit
Maldives|Malé|Asia|Maldivian rufiyaa
Mali|Bamako|Africa|West African CFA franc
Malta|Valletta|Europe|euro
Marshall Islands|Majuro|Oceania|US dollar
Mauritania|Nouakchott|Africa|Mauritanian ouguiya
Mauritius|Port Louis|Africa|Mauritian rupee
Mexico|Mexico City|North America|Mexican peso
Micronesia|Palikir|Oceania|US dollar
Moldova|Chișinău|Europe|Moldovan leu
Monaco|Monaco|Europe|euro
Mongolia|Ulaanbaatar|Asia|Mongolian tögrög
Montenegro|Podgorica|Europe|euro
Morocco|Rabat|Africa|Moroccan dirham
Mozambique|Maputo|Africa|Mozambican metical
Myanmar|Naypyidaw|Asia|Myanmar kyat|burma
Namibia|Windhoek|Africa|Namibian dollar
Nauru|Yaren (no official capital)|Oceania|Australian dollar
Nepal|Kathmandu|Asia|Nepalese rupee
Netherlands|Amsterdam (The Hague is the seat of government)|Europe|euro|holland,the netherlands
New Zealand|Wellington|Oceania|New Zealand dollar
Nicaragua|Managua|North America|Nicaraguan córdoba
Niger|Niamey|Africa|West African CFA franc
Nigeria|Abuja|Africa|Nigerian naira
North Macedonia|Skopje|Europe|Macedonian denar|macedonia
Norway|Oslo|Europe|Norwegian krone
Oman|Muscat|Asia|Omani rial
Pakistan|Islamabad|Asia|Pakistani rupee
Palau|Ngerulmud|Oceania|US dollar
Palestine|Ramallah (administrative; East Jerusalem is the declared capital)|Asia|Israeli new shekel (also Jordanian dinar)
Panama|Panama City|North America|Panamanian balboa and US dollar
Papua New Guinea|Port Moresby|Oceania|Papua New Guinean kina
Paraguay|Asunción|South America|Paraguayan guaraní
Peru|Lima|South America|Peruvian sol
Philippines|Manila|Asia|Philippine peso|the philippines
Poland|Warsaw|Europe|Polish złoty
Portugal|Lisbon|Europe|euro
Qatar|Doha|Asia|Qatari riyal
Romania|Bucharest|Europe|Romanian leu
Russia|Moscow|Europe and Asia|Russian ruble
Rwanda|Kigali|Africa|Rwandan franc
Saint Kitts and Nevis|Basseterre|North America|East Caribbean dollar|st kitts
Saint Lucia|Castries|North America|East Caribbean dollar|st lucia
Saint Vincent and the Grenadines|Kingstown|North America|East Caribbean dollar|st vincent
Samoa|Apia|Oceania|Samoan tālā
San Marino|San Marino|Europe|euro
São Tomé and Príncipe|São Tomé|Africa|São Tomé and Príncipe dobra|sao tome
Saudi Arabia|Riyadh|Asia|Saudi riyal
Senegal|Dakar|Africa|West African CFA franc
Serbia|Belgrade|Europe|Serbian dinar
Seychelles|Victoria|Africa|Seychellois rupee
Sierra Leone|Freetown|Africa|Sierra Leonean leone
Singapore|Singapore|Asia|Singapore dollar
Slovakia|Bratislava|Europe|euro
Slovenia|Ljubljana|Europe|euro
Solomon Islands|Honiara|Oceania|Solomon Islands dollar
Somalia|Mogadishu|Africa|Somali shilling
South Africa|Pretoria (executive), Cape Town (legislative) and Bloemfontein (judicial)|Africa|South African rand
South Sudan|Juba|Africa|South Sudanese pound
Spain|Madrid|Europe|euro
Sri Lanka|Sri Jayawardenepura Kotte (Colombo is the largest city)|Asia|Sri Lankan rupee
Sudan|Khartoum|Africa|Sudanese pound
Suriname|Paramaribo|South America|Surinamese dollar
Sweden|Stockholm|Europe|Swedish krona
Switzerland|Bern|Europe|Swiss franc
Syria|Damascus|Asia|Syrian pound
Taiwan|Taipei|Asia|New Taiwan dollar
Tajikistan|Dushanbe|Asia|Tajikistani somoni
Tanzania|Dodoma (Dar es Salaam is the largest city)|Africa|Tanzanian shilling
Thailand|Bangkok|Asia|Thai baht
Timor-Leste|Dili|Asia|US dollar|east timor
Togo|Lomé|Africa|West African CFA franc
Tonga|Nukuʻalofa|Oceania|Tongan paʻanga
Trinidad and Tobago|Port of Spain|North America|Trinidad and Tobago dollar|trinidad
Tunisia|Tunis|Africa|Tunisian dinar
Turkey|Ankara|Asia and Europe|Turkish lira|türkiye,turkiye
Turkmenistan|Ashgabat|Asia|Turkmenistan manat
Tuvalu|Funafuti|Oceania|Australian dollar
Uganda|Kampala|Africa|Ugandan shilling
Ukraine|Kyiv|Europe|Ukrainian hryvnia
United Arab Emirates|Abu Dhabi|Asia|UAE dirham|uae,emirates
United Kingdom|London|Europe|pound sterling|uk,britain,great britain,england
United States|Washington, D.C.|North America|US dollar|usa,us,america,united states of america
Uruguay|Montevideo|South America|Uruguayan peso
Uzbekistan|Tashkent|Asia|Uzbekistani som
Vanuatu|Port Vila|Oceania|Vanuatu vatu
Vatican City|Vatican City|Europe|euro|vatican,holy see
Venezuela|Caracas|South America|Venezuelan bolívar
Vietnam|Hanoi|Asia|Vietnamese đồng|viet nam
Yemen|Sanaa|Asia|Yemeni rial
Zambia|Lusaka|Africa|Zambian kwacha
Zimbabwe|Harare|Africa|Zimbabwe Gold (ZiG) and US dollar
Scotland|Edinburgh|Europe|pound sterling
Wales|Cardiff|Europe|pound sterling
Northern Ireland|Belfast|Europe|pound sterling
Puerto Rico|San Juan|North America|US dollar
Greenland|Nuuk|North America|Danish krone
`;

// State | capital | abbreviation
const STATES = `Alabama|Montgomery|AL
Alaska|Juneau|AK
Arizona|Phoenix|AZ
Arkansas|Little Rock|AR
California|Sacramento|CA
Colorado|Denver|CO
Connecticut|Hartford|CT
Delaware|Dover|DE
Florida|Tallahassee|FL
Georgia|Atlanta|GA
Hawaii|Honolulu|HI
Idaho|Boise|ID
Illinois|Springfield|IL
Indiana|Indianapolis|IN
Iowa|Des Moines|IA
Kansas|Topeka|KS
Kentucky|Frankfort|KY
Louisiana|Baton Rouge|LA
Maine|Augusta|ME
Maryland|Annapolis|MD
Massachusetts|Boston|MA
Michigan|Lansing|MI
Minnesota|Saint Paul|MN
Mississippi|Jackson|MS
Missouri|Jefferson City|MO
Montana|Helena|MT
Nebraska|Lincoln|NE
Nevada|Carson City|NV
New Hampshire|Concord|NH
New Jersey|Trenton|NJ
New Mexico|Santa Fe|NM
New York|Albany|NY
North Carolina|Raleigh|NC
North Dakota|Bismarck|ND
Ohio|Columbus|OH
Oklahoma|Oklahoma City|OK
Oregon|Salem|OR
Pennsylvania|Harrisburg|PA
Rhode Island|Providence|RI
South Carolina|Columbia|SC
South Dakota|Pierre|SD
Tennessee|Nashville|TN
Texas|Austin|TX
Utah|Salt Lake City|UT
Vermont|Montpelier|VT
Virginia|Richmond|VA
Washington|Olympia|WA
West Virginia|Charleston|WV
Wisconsin|Madison|WI
Wyoming|Cheyenne|WY`;

const ELEMENTS = "H Hydrogen,He Helium,Li Lithium,Be Beryllium,B Boron,C Carbon,N Nitrogen,O Oxygen,F Fluorine,Ne Neon,Na Sodium,Mg Magnesium,Al Aluminum,Si Silicon,P Phosphorus,S Sulfur,Cl Chlorine,Ar Argon,K Potassium,Ca Calcium,Sc Scandium,Ti Titanium,V Vanadium,Cr Chromium,Mn Manganese,Fe Iron,Co Cobalt,Ni Nickel,Cu Copper,Zn Zinc,Ga Gallium,Ge Germanium,As Arsenic,Se Selenium,Br Bromine,Kr Krypton,Rb Rubidium,Sr Strontium,Y Yttrium,Zr Zirconium,Nb Niobium,Mo Molybdenum,Tc Technetium,Ru Ruthenium,Rh Rhodium,Pd Palladium,Ag Silver,Cd Cadmium,In Indium,Sn Tin,Sb Antimony,Te Tellurium,I Iodine,Xe Xenon,Cs Cesium,Ba Barium,La Lanthanum,Ce Cerium,Pr Praseodymium,Nd Neodymium,Pm Promethium,Sm Samarium,Eu Europium,Gd Gadolinium,Tb Terbium,Dy Dysprosium,Ho Holmium,Er Erbium,Tm Thulium,Yb Ytterbium,Lu Lutetium,Hf Hafnium,Ta Tantalum,W Tungsten,Re Rhenium,Os Osmium,Ir Iridium,Pt Platinum,Au Gold,Hg Mercury,Tl Thallium,Pb Lead,Bi Bismuth,Po Polonium,At Astatine,Rn Radon,Fr Francium,Ra Radium,Ac Actinium,Th Thorium,Pa Protactinium,U Uranium,Np Neptunium,Pu Plutonium,Am Americium,Cm Curium,Bk Berkelium,Cf Californium,Es Einsteinium,Fm Fermium,Md Mendelevium,No Nobelium,Lr Lawrencium,Rf Rutherfordium,Db Dubnium,Sg Seaborgium,Bh Bohrium,Hs Hassium,Mt Meitnerium,Ds Darmstadtium,Rg Roentgenium,Cn Copernicium,Nh Nihonium,Fl Flerovium,Mc Moscovium,Lv Livermorium,Ts Tennessine,Og Oganesson";

// Planet | order | type | average distance from the Sun | diameter | a fact
const PLANETS = `Mercury|1|rocky|about 58 million km (36 million miles)|4,879 km|It's the smallest planet and the closest to the Sun, and a year there lasts 88 Earth days.
Venus|2|rocky|about 108 million km (67 million miles)|12,104 km|It's the hottest planet (about 465°C) because its thick air traps heat, and it spins backwards.
Earth|3|rocky|about 150 million km (93 million miles)|12,742 km|It's the only planet known to have life and liquid water on its surface.
Mars|4|rocky|about 228 million km (142 million miles)|6,779 km|It's called the Red Planet because of iron oxide (rust) in its soil, and it has the tallest volcano, Olympus Mons.
Jupiter|5|gas giant|about 778 million km (484 million miles)|139,820 km|It's the largest planet; more than 1,300 Earths could fit inside it, and its Great Red Spot is a giant storm.
Saturn|6|gas giant|about 1.43 billion km (886 million miles)|116,460 km|It has the most impressive rings, made of ice and rock, and it's light enough that it would float in water.
Uranus|7|ice giant|about 2.87 billion km (1.78 billion miles)|50,724 km|It spins on its side, tilted about 98 degrees.
Neptune|8|ice giant|about 4.5 billion km (2.8 billion miles)|49,244 km|It's the farthest planet from the Sun and has the fastest winds in the solar system.`;

export type Country = { name: string; capital: string; continent: string; currency: string; names: string[] };
export const COUNTRY_LIST: Country[] = COUNTRIES.trim().split("\n").map((l) => {
  const [name, capital, continent, currency, other] = l.split("|");
  return { name, capital, continent, currency, names: [name.toLowerCase(), ...(other ? other.split(",") : [])] };
});
export type State = { name: string; capital: string; abbr: string };
export const STATE_LIST: State[] = STATES.split("\n").map((l) => { const [name, capital, abbr] = l.split("|"); return { name, capital, abbr }; });
export const ELEMENT_LIST = ELEMENTS.split(",").map((e, i) => { const [symbol, name] = e.split(" "); return { n: i + 1, symbol, name }; });
export const PLANET_LIST = PLANETS.split("\n").map((l) => { const [name, order, type, distance, diameter, fact] = l.split("|"); return { name, order: Number(order), type, distance, diameter, fact }; });

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
const norm = (s: string) => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim()} `;
function findIn<T>(list: T[], keys: (x: T) => string[], q: string): T | null {
  const t = norm(q); let best: T | null = null, len = 0;
  for (const x of list) for (const k of keys(x)) { const n = norm(k); if (t.includes(n) && n.length > len) { best = x; len = n.length; } }
  // Misspelled ("austrailia", "phillipines"): a letter or two off, for names of 5 letters or more.
  return best ?? findEntity(q, list, (x) => keys(x).filter((k) => k.length >= 5));
}

const THE = new Set(["United Kingdom", "United States", "United Arab Emirates", "Netherlands", "Philippines", "Bahamas", "Gambia", "Democratic Republic of the Congo", "Republic of the Congo", "Central African Republic", "Dominican Republic", "Marshall Islands", "Solomon Islands", "Maldives", "Comoros", "Seychelles", "Vatican City"]);
/** "the United Kingdom", "France". */
const named = (c: Country) => (THE.has(c.name) ? `the ${c.name}` : c.name);
const Named = (c: Country) => (THE.has(c.name) ? `The ${c.name}` : c.name);

/** Countries, states, planets and elements: an answer, or null. */
export function placeAnswer(q: string): string | null {
  const t = q.toLowerCase();
  // US states first when they say "state" or the name is only a state ("capital of texas").
  const st = findIn(STATE_LIST, (s) => [s.name], q);
  const co = findIn(COUNTRY_LIST, (c) => c.names, q);
  const wantsState = st && (/\bstate\b/.test(t) || !co || (st.name === "Georgia" ? /\bstate\b|atlanta/.test(t) : norm(st.name).length >= norm(co.name).length));
  if (/\bcapit[ao]l\b/.test(t)) {
    if (st?.name === "Georgia" && co?.name === "Georgia" && !/\bstate\b|\bcountry\b/.test(t)) return "The capital of the US state of Georgia is Atlanta. The capital of the country of Georgia is Tbilisi.";
    if (wantsState && st) return `The capital of ${st.name} is ${st.capital}.`;
    if (co) return `The capital of ${named(co)} is ${co.capital}.`;
    // "what is Paris the capital of".
    const city = COUNTRY_LIST.find((c) => norm(t).includes(norm(c.capital.split(" (")[0])) && norm(c.capital).length > 4);
    if (city) return `${city.capital.split(" (")[0]} is the capital of ${named(city)}.`;
  }
  if (/\b(currency|money)\b/.test(t) && co) return `${Named(co)} uses the ${co.currency}.`;
  if (/\bcontinent\b/.test(t) && co) return `${Named(co)} is in ${co.continent}.`;
  // "where is Peru", "where is Japan located": the continent and the capital (a state's region is in the pack).
  if (/\b(where is|where'?s|where are|located|location of|where on (the )?(map|earth))\b/.test(t) && co && !wantsState && !/\b(capital|city|cities|river|mountain|lake|park|tower|bridge|museum|monument)\b/.test(t)) {
    if (co.name === "Georgia" && !/\bcountry\b/.test(t)) return "The country of Georgia is in the Caucasus, where Europe meets Asia, on the Black Sea; its capital is Tbilisi. The US state of Georgia is in the southeastern United States; its capital is Atlanta.";
    return `${Named(co)} is a country in ${co.continent}. Its capital is ${co.capital}.`;
  }
  if (/\b(abbreviation|abbreviated|postal code)\b/.test(t) && st) return `${st.name}'s abbreviation is ${st.abbr}.`;
  // Planets.
  const pl = findIn(PLANET_LIST, (p) => [p.name], q);
  if (pl && (/\bplanet\b|\bsun\b|\bfar\b|\bbig\b|\blarge\b|\bdiameter\b|\btell me about\b|\bwhat is\b|\bfact\b/.test(t)) && !/\belement\b|\bmetal\b|\bsymbol\b/.test(t)) {
    if (/\bfar\b|\bdistance\b/.test(t)) return `${pl.name} is ${pl.distance} from the Sun on average.`;
    if (/\bbig\b|\bsize\b|\bdiameter\b|\bwide\b/.test(t)) return `${pl.name} is ${pl.diameter} across.`;
    return `${pl.name} is the ${ORD[pl.order - 1]} planet from the Sun, a ${pl.type} planet. ${pl.fact}`;
  }
  if (/\bhow many planets\b/.test(t)) return "There are 8 planets in our solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune. Pluto was reclassified as a dwarf planet in 2006.";
  if (/\b(order of the planets|planets in order|list the planets|name the planets)\b/.test(t)) return "From the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. (A memory trick: My Very Educated Mother Just Served Us Nachos.)";
  if ((/\b(\d+)(st|nd|rd|th)? planet\b/.test(t) || /\b(first|second|third|fourth|fifth|sixth|seventh|eighth) planet\b/.test(t))) {
    const m = /\b(\d+)(?:st|nd|rd|th)? planet\b/.exec(t); const k = m ? Number(m[1]) : ORD.findIndex((o) => t.includes(`${o} planet`)) + 1;
    const p = PLANET_LIST[k - 1]; if (p) return `The ${ORD[k - 1]} planet from the Sun is ${p.name}.`;
  }
  // Elements: "symbol for gold", "what element is Fe", "atomic number of carbon", "element 26".
  if (/\b(element|symbol|atomic number|periodic table)\b/.test(t)) {
    const byName = ELEMENT_LIST.find((e) => new RegExp(`\\b${e.name.toLowerCase()}\\b`).test(t) || (e.name === "Aluminum" && /\baluminium\b/.test(t)) || (e.name === "Sulfur" && /\bsulphur\b/.test(t)));
    const numM = /\b(?:element|atomic number)\s*(?:number\s*)?(\d{1,3})\b/.exec(t);
    const symM = /\b(?:is|symbol)\s+([A-Z][a-z]?)\b/.exec(q);
    if (byName && /\batomic number\b/.test(t)) return `${byName.name} (${byName.symbol}) has atomic number ${byName.n}.`;
    if (byName) return `The symbol for ${byName.name.toLowerCase()} is ${byName.symbol}; its atomic number is ${byName.n}.`;
    if (numM) { const e = ELEMENT_LIST[Number(numM[1]) - 1]; if (e) return `Element ${e.n} is ${e.name} (${e.symbol}).`; }
    if (symM) { const e = ELEMENT_LIST.find((x) => x.symbol === symM[1]); if (e) return `${e.symbol} is ${e.name}, atomic number ${e.n}.`; }
    if (/\bhow many elements\b/.test(t)) return "The periodic table has 118 known elements.";
  }
  return null;
}
