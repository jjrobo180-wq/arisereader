// Arise Offline AI: still more about every country (Dec 23, 2026): its two-letter code and web domain, what its
// people are called, its largest city, its size, and phone codes and languages for the countries world.ts left out.
// Areas are total area in km², rounded; they're said as "about".
import { findEntity, addVocab } from "./fuzzy";

// Country | ISO code | people | largest city ("-" = the capital) | area km² | calling code | languages
const TEXT = `
Afghanistan|AF|Afghan|-|652,230
Albania|AL|Albanian|-|28,748
Algeria|DZ|Algerian|-|2,381,741
Andorra|AD|Andorran|-|468|376|Catalan
Angola|AO|Angolan|-|1,246,700|244|Portuguese
Antigua and Barbuda|AG|Antiguan or Barbudan|-|443|1-268|English
Argentina|AR|Argentine|-|2,780,400
Armenia|AM|Armenian|-|29,743
Australia|AU|Australian|Sydney|7,692,024
Austria|AT|Austrian|-|83,879
Azerbaijan|AZ|Azerbaijani|-|86,600
Bahamas|BS|Bahamian|-|13,943
Bahrain|BH|Bahraini|-|780
Bangladesh|BD|Bangladeshi|-|148,460
Barbados|BB|Barbadian (Bajan)|-|430
Belarus|BY|Belarusian|-|207,600
Belgium|BE|Belgian|Antwerp (city proper); Brussels is the largest metro|30,689
Belize|BZ|Belizean|Belize City|22,966
Benin|BJ|Beninese|Cotonou|114,763|229|French
Bhutan|BT|Bhutanese|-|38,394|975|Dzongkha
Bolivia|BO|Bolivian|Santa Cruz de la Sierra|1,098,581
Bosnia and Herzegovina|BA|Bosnian (or Herzegovinian)|-|51,197
Botswana|BW|Motswana (one person), Batswana (people)|-|581,730
Brazil|BR|Brazilian|São Paulo|8,515,767
Brunei|BN|Bruneian|-|5,765|673|Malay
Bulgaria|BG|Bulgarian|-|110,994
Burkina Faso|BF|Burkinabè|-|274,200|226|Mooré, Bissa, Dyula and Fula (French is a working language)
Burundi|BI|Burundian|Bujumbura|27,834|257|Kirundi, French and English
Cabo Verde|CV|Cabo Verdean|-|4,033|238|Portuguese
Cambodia|KH|Cambodian|-|181,035
Cameroon|CM|Cameroonian|Douala|475,442
Canada|CA|Canadian|Toronto|9,984,670
Central African Republic|CF|Central African|-|622,984|236|French and Sango
Chad|TD|Chadian|-|1,284,000|235|French and Arabic
Chile|CL|Chilean|-|756,102
China|CN|Chinese|Shanghai|9,596,961
Colombia|CO|Colombian|-|1,141,748
Comoros|KM|Comoran|-|2,235|269|Comorian, Arabic and French
Republic of the Congo|CG|Congolese|-|342,000|242|French
Democratic Republic of the Congo|CD|Congolese|-|2,344,858|243|French
Costa Rica|CR|Costa Rican|-|51,100
Côte d'Ivoire|CI|Ivorian|Abidjan|322,463|225|French
Croatia|HR|Croatian|-|56,594
Cuba|CU|Cuban|-|109,884
Cyprus|CY|Cypriot|-|9,251
Czechia|CZ|Czech|-|78,871|420|Czech
Denmark|DK|Danish (a Dane)|-|42,933
Djibouti|DJ|Djiboutian|-|23,200|253|French and Arabic
Dominica|DM|Dominican|-|751|1-767|English
Dominican Republic|DO|Dominican|-|48,671
Ecuador|EC|Ecuadorian|Guayaquil|276,841
Egypt|EG|Egyptian|-|1,001,450
El Salvador|SV|Salvadoran|-|21,041
Equatorial Guinea|GQ|Equatorial Guinean|Bata|28,051|240|Spanish, French and Portuguese
Eritrea|ER|Eritrean|-|117,600|291|Tigrinya, Arabic and English (working languages)
Estonia|EE|Estonian|-|45,339
Eswatini|SZ|Swazi|Manzini|17,364|268|Swazi and English
Ethiopia|ET|Ethiopian|-|1,104,300
Fiji|FJ|Fijian|-|18,274
Finland|FI|Finnish (a Finn)|-|338,455
France|FR|French|-|643,801
Gabon|GA|Gabonese|-|267,668|241|French
Gambia|GM|Gambian|Serekunda|11,300|220|English
Georgia|GE|Georgian|-|69,700
Germany|DE|German|-|357,592
Ghana|GH|Ghanaian|Accra, with Kumasi close behind|238,533
Greece|GR|Greek|-|131,957
Grenada|GD|Grenadian|-|344|1-473|English
Guatemala|GT|Guatemalan|-|108,889
Guinea|GN|Guinean|-|245,857|224|French
Guinea-Bissau|GW|Bissau-Guinean|-|36,125|245|Portuguese
Guyana|GY|Guyanese|-|214,969|592|English
Haiti|HT|Haitian|-|27,750
Honduras|HN|Honduran|-|112,492
Hungary|HU|Hungarian|-|93,028
Iceland|IS|Icelandic (an Icelander)|-|103,000
India|IN|Indian|Mumbai (city proper); Delhi is the largest metro area|3,287,263
Indonesia|ID|Indonesian|-|1,904,569
Iran|IR|Iranian|-|1,648,195
Iraq|IQ|Iraqi|-|438,317
Ireland|IE|Irish|-|70,273
Israel|IL|Israeli|Jerusalem|22,072
Italy|IT|Italian|-|301,340
Jamaica|JM|Jamaican|-|10,991
Japan|JP|Japanese|-|377,975
Jordan|JO|Jordanian|-|89,342
Kazakhstan|KZ|Kazakhstani|Almaty|2,724,900
Kenya|KE|Kenyan|-|580,367
Kiribati|KI|I-Kiribati|-|811|686|English and Gilbertese
North Korea|KP|North Korean|-|120,538
South Korea|KR|South Korean|-|100,210
Kosovo|XK|Kosovar|-|10,887|383|Albanian and Serbian
Kuwait|KW|Kuwaiti|-|17,818
Kyrgyzstan|KG|Kyrgyz|-|199,951|996|Kyrgyz and Russian
Laos|LA|Lao (or Laotian)|-|236,800
Latvia|LV|Latvian|-|64,589
Lebanon|LB|Lebanese|-|10,452
Lesotho|LS|Mosotho (one person), Basotho (people)|-|30,355|266|Sesotho and English
Liberia|LR|Liberian|-|111,369|231|English
Libya|LY|Libyan|-|1,759,540
Liechtenstein|LI|Liechtensteiner|Schaan|160|423|German
Lithuania|LT|Lithuanian|-|65,300
Luxembourg|LU|Luxembourger|-|2,586
Madagascar|MG|Malagasy|-|587,041
Malawi|MW|Malawian|-|118,484|265|English and Chichewa
Malaysia|MY|Malaysian|-|330,803
Maldives|MV|Maldivian|-|298
Mali|ML|Malian|-|1,240,192|223|Bambara and 12 other national languages
Malta|MT|Maltese|Birkirkara|316
Marshall Islands|MH|Marshallese|-|181|692|Marshallese and English
Mauritania|MR|Mauritanian|-|1,030,700|222|Arabic
Mauritius|MU|Mauritian|-|2,040|230|English and French are used officially; Mauritian Creole is widely spoken
Mexico|MX|Mexican|-|1,964,375
Micronesia|FM|Micronesian|Weno|702|691|English
Moldova|MD|Moldovan|-|33,846|373|Romanian
Monaco|MC|Monégasque|-|2.02
Mongolia|MN|Mongolian|-|1,564,116
Montenegro|ME|Montenegrin|-|13,812|382|Montenegrin
Morocco|MA|Moroccan|Casablanca|446,550
Mozambique|MZ|Mozambican|-|799,380
Myanmar|MM|Burmese|Yangon|676,578
Namibia|NA|Namibian|-|824,292|264|English
Nauru|NR|Nauruan|-|21|674|Nauruan and English
Nepal|NP|Nepali|-|147,516
Netherlands|NL|Dutch|-|41,850
New Zealand|NZ|New Zealander (Kiwi)|Auckland|268,838
Nicaragua|NI|Nicaraguan|-|130,370
Niger|NE|Nigerien|-|1,267,000|227|French (with Hausa and other national languages)
Nigeria|NG|Nigerian|Lagos|923,768
North Macedonia|MK|Macedonian|-|25,713|389|Macedonian and Albanian
Norway|NO|Norwegian|-|385,207
Oman|OM|Omani|-|309,500
Pakistan|PK|Pakistani|Karachi|881,913
Palau|PW|Palauan|Koror|459|680|Palauan and English
Palestine|PS|Palestinian|Hebron in the West Bank (Gaza City was the largest before the 2023 war)|6,020|970|Arabic
Panama|PA|Panamanian|-|75,417
Papua New Guinea|PG|Papua New Guinean|-|462,840|675|English, Tok Pisin, Hiri Motu and PNG Sign Language
Paraguay|PY|Paraguayan|-|406,752
Peru|PE|Peruvian|-|1,285,216
Philippines|PH|Filipino|Quezon City|300,000
Poland|PL|Polish (a Pole)|-|312,696
Portugal|PT|Portuguese|-|92,212
Qatar|QA|Qatari|-|11,586
Romania|RO|Romanian|-|238,397
Russia|RU|Russian|-|17,098,246
Rwanda|RW|Rwandan|-|26,338
Saint Kitts and Nevis|KN|Kittitian or Nevisian|-|261|1-869|English
Saint Lucia|LC|Saint Lucian|-|616|1-758|English
Saint Vincent and the Grenadines|VC|Vincentian|-|389|1-784|English
Samoa|WS|Samoan|-|2,842|685|Samoan and English
San Marino|SM|Sammarinese|Serravalle|61|378|Italian
São Tomé and Príncipe|ST|São Toméan|-|964|239|Portuguese
Saudi Arabia|SA|Saudi|-|2,149,690
Senegal|SN|Senegalese|-|196,722
Serbia|RS|Serbian|-|77,474
Seychelles|SC|Seychellois|-|455|248|Seychellois Creole, English and French
Sierra Leone|SL|Sierra Leonean|-|71,740|232|English
Singapore|SG|Singaporean|-|734
Slovakia|SK|Slovak|-|49,035
Slovenia|SI|Slovenian|-|20,273
Solomon Islands|SB|Solomon Islander|-|28,896|677|English
Somalia|SO|Somali|-|637,657
South Africa|ZA|South African|Johannesburg|1,221,037
South Sudan|SS|South Sudanese|-|644,329|211|English
Spain|ES|Spanish (a Spaniard)|-|505,990
Sri Lanka|LK|Sri Lankan|Colombo|65,610
Sudan|SD|Sudanese|Omdurman|1,886,068
Suriname|SR|Surinamese|-|163,820|597|Dutch
Sweden|SE|Swedish (a Swede)|-|450,295
Switzerland|CH|Swiss|Zürich|41,285
Syria|SY|Syrian|Aleppo (before the civil war; now about level with Damascus)|185,180
Taiwan|TW|Taiwanese|New Taipei|36,197
Tajikistan|TJ|Tajik|-|143,100|992|Tajik
Tanzania|TZ|Tanzanian|Dar es Salaam|947,303
Thailand|TH|Thai|-|513,120
Timor-Leste|TL|Timorese|-|14,874|670|Tetum and Portuguese
Togo|TG|Togolese|-|56,785|228|French
Tonga|TO|Tongan|-|747|676|Tongan and English
Trinidad and Tobago|TT|Trinidadian or Tobagonian|Chaguanas|5,128
Tunisia|TN|Tunisian|-|163,610
Turkey|TR|Turkish|Istanbul|783,562
Turkmenistan|TM|Turkmen|-|488,100|993|Turkmen
Tuvalu|TV|Tuvaluan|-|26|688|Tuvaluan and English
Uganda|UG|Ugandan|-|241,550
Ukraine|UA|Ukrainian|-|603,550
United Arab Emirates|AE|Emirati|Dubai|83,600
United Kingdom|GB|British|-|243,610
United States|US|American|New York City|9,833,517
Uruguay|UY|Uruguayan|-|176,215
Uzbekistan|UZ|Uzbek|-|448,978
Vanuatu|VU|Ni-Vanuatu|-|12,189|678|Bislama, English and French
Vatican City|VA|— (its few hundred residents keep their own nationalities)|-|0.44|379|Italian and Latin
Venezuela|VE|Venezuelan|-|916,445
Vietnam|VN|Vietnamese|Ho Chi Minh City|331,212
Yemen|YE|Yemeni|-|527,968
Zambia|ZM|Zambian|-|752,618
Zimbabwe|ZW|Zimbabwean|-|390,757
`;
type C2 = { name: string; iso: string; people: string; city: string; area: string; code?: string; lang?: string };
const LIST: C2[] = TEXT.trim().split("\n").map((l) => { const [name, iso, people, city, area, code, lang] = l.split("|"); return { name, iso, people, city, area, code: code || undefined, lang: lang || undefined }; });
addVocab(() => LIST);
/** "Italian" → "Italy": demonyms that are a single plain word, for questions like "the Italian flag". */
export const DEMONYMS: [string, string][] = LIST.filter((c) => /^[A-Z][a-z]+$/.test(c.people)).map((c) => [c.people, c.name]);
const domain = (c: C2) => (c.iso === "GB" ? ".uk" : `.${c.iso.toLowerCase()}`);
const the = (n: string) => (/^(United|Netherlands|Philippines|Bahamas|Czech|Democratic|Republic|Maldives|Dominican|Central African|Gambia|Marshall|Solomon|Seychelles|Comoros)/.test(n) ? `the ${n}` : n);
const The = (n: string) => { const s = the(n); return s[0].toUpperCase() + s.slice(1); };

export const countries2Count = () => LIST.length * 5 + LIST.filter((c) => c.code).length * 2;

/** Codes, web domains, people, largest cities and sizes of countries; phone codes and languages for the rest. */
export function countryMoreAnswer(q: string, capitalOf: (name: string) => string | undefined): string | null {
  const t = q.toLowerCase();
  const c = findEntity(q, LIST, (x) => [x.name, ...(x.name === "United States" ? ["usa", "america", "united states of america"] : x.name === "United Kingdom" ? ["uk", "britain", "great britain"] : x.name === "Czechia" ? ["czech republic"] : x.name === "Côte d'Ivoire" ? ["ivory coast", "cote d'ivoire"] : x.name === "Eswatini" ? ["swaziland"] : x.name === "Myanmar" ? ["burma"] : x.name === "North Macedonia" ? ["macedonia"] : x.name === "Timor-Leste" ? ["east timor"] : x.name === "Cabo Verde" ? ["cape verde"] : [])]);
  if (!c) return null;
  if (/\b(country code|iso code|two letter code|2 letter code|abbreviation)\b/.test(t) && !/\b(calling|phone|dial)\b/.test(t)) return `${The(c.name)}'s two-letter country code is ${c.iso}.`;
  if (/\b(domain|web address|website ending|tld|internet code)\b/.test(t)) return `${The(c.name)}'s internet domain is ${domain(c)}.`;
  if (/\b(people called|someone from|person from|demonym|what are people|citizens called|nationality)\b/.test(t)) return `Someone from ${the(c.name)} is ${/^[A-Z]/.test(c.people) && !/^(An?|—)\b/.test(c.people) ? (/^[AEIOU]/.test(c.people) ? "an " : "a ") : ""}${c.people}.`;
  if (/\b(largest|biggest|most populous) city\b/.test(t)) return c.city === "-" ? `${The(c.name)}'s largest city is its capital, ${capitalOf(c.name) ?? "the capital"}.` : `${The(c.name)}'s largest city is ${c.city}.`;
  if (/\b(how big|area|size|square (miles|km|kilometers)|how large)\b/.test(t)) {
    const km = Number(c.area.replace(/[^\d.]/g, ""));
    return `${The(c.name)} covers about ${c.area.replace(/ \(.*\)/, "")} km² (about ${Math.round(km * 0.386102).toLocaleString("en-US")} square miles).`;
  }
  if (c.code && /\b(calling|country|dialing|dial|phone) code\b/.test(t)) return `The country calling code for ${the(c.name)} is +${c.code}.`;
  if (c.lang && /\b(language|languages|speak|spoken)\b/.test(t)) return `${The(c.name)}: ${c.lang}.`;
  return null;
}
