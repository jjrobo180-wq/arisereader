// Arise Offline AI: knowledge tables, part 3 (Dec 23, 2026): champions by year, US cities and states, phrases in
// other languages, chemical formulas, landmarks, dog breeds, car brands, companies, sports teams, Olympic hosts,
// alphabets and codes, zodiac signs, birthstones and anniversary gifts. Settled facts; populations are 2020 census.
import { findEntity, plainWords, addVocab } from "./fuzzy";

const rows = (s: string) => s.trim().split("\n").map((l) => l.split("|").map((x) => x.trim()));
const yearOf = (t: string) => Number(/\b(19[0-9]{2}|20[0-4][0-9])\b/.exec(t)?.[1] ?? NaN);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ── Champions ───────────────────────────────────────────────────────────────────────────────────────────────
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI", "XXII", "XXIII", "XXIV", "XXV", "XXVI", "XXVII", "XXVIII", "XXIX", "XXX", "XXXI", "XXXII", "XXXIII", "XXXIV", "XXXV", "XXXVI", "XXXVII", "XXXVIII", "XXXIX", "XL", "XLI", "XLII", "XLIII", "XLIV", "XLV", "XLVI", "XLVII", "XLVIII", "XLIX", "50", "LI", "LII", "LIII", "LIV", "LV", "LVI", "LVII", "LVIII", "LIX", "LX"];
const SUPER_BOWL = "Green Bay Packers,Green Bay Packers,New York Jets,Kansas City Chiefs,Baltimore Colts,Dallas Cowboys,Miami Dolphins,Miami Dolphins,Pittsburgh Steelers,Pittsburgh Steelers,Oakland Raiders,Dallas Cowboys,Pittsburgh Steelers,Pittsburgh Steelers,Oakland Raiders,San Francisco 49ers,Washington (then the Redskins),Los Angeles Raiders,San Francisco 49ers,Chicago Bears,New York Giants,Washington (then the Redskins),San Francisco 49ers,San Francisco 49ers,New York Giants,Washington (then the Redskins),Dallas Cowboys,Dallas Cowboys,San Francisco 49ers,Dallas Cowboys,Green Bay Packers,Denver Broncos,Denver Broncos,St. Louis Rams,Baltimore Ravens,New England Patriots,Tampa Bay Buccaneers,New England Patriots,New England Patriots,Pittsburgh Steelers,Indianapolis Colts,New York Giants,Pittsburgh Steelers,New Orleans Saints,Green Bay Packers,New York Giants,Baltimore Ravens,Seattle Seahawks,New England Patriots,Denver Broncos,New England Patriots,Philadelphia Eagles,New England Patriots,Kansas City Chiefs,Tampa Bay Buccaneers,Los Angeles Rams,Kansas City Chiefs,Kansas City Chiefs,Philadelphia Eagles,Seattle Seahawks".split(",");
// World Series 1950–2026 (none in 1994).
const WORLD_SERIES = "Yankees,Yankees,Yankees,Yankees,New York Giants,Brooklyn Dodgers,Yankees,Milwaukee Braves,Yankees,Los Angeles Dodgers,Pittsburgh Pirates,Yankees,Yankees,Los Angeles Dodgers,St. Louis Cardinals,Los Angeles Dodgers,Baltimore Orioles,St. Louis Cardinals,Detroit Tigers,New York Mets,Baltimore Orioles,Pittsburgh Pirates,Oakland Athletics,Oakland Athletics,Oakland Athletics,Cincinnati Reds,Cincinnati Reds,Yankees,Yankees,Pittsburgh Pirates,Philadelphia Phillies,Los Angeles Dodgers,St. Louis Cardinals,Baltimore Orioles,Detroit Tigers,Kansas City Royals,New York Mets,Minnesota Twins,Los Angeles Dodgers,Oakland Athletics,Cincinnati Reds,Minnesota Twins,Toronto Blue Jays,Toronto Blue Jays,-,Atlanta Braves,Yankees,Florida Marlins,Yankees,Yankees,Yankees,Arizona Diamondbacks,Anaheim Angels,Florida Marlins,Boston Red Sox,Chicago White Sox,St. Louis Cardinals,Boston Red Sox,Philadelphia Phillies,Yankees,San Francisco Giants,St. Louis Cardinals,San Francisco Giants,Boston Red Sox,San Francisco Giants,Kansas City Royals,Chicago Cubs,Houston Astros,Boston Red Sox,Washington Nationals,Los Angeles Dodgers,Atlanta Braves,Houston Astros,Texas Rangers,Los Angeles Dodgers,Los Angeles Dodgers,Milwaukee Brewers".split(",").map((x) => (x === "Yankees" ? "New York Yankees" : x));
// NBA champions 1980–2026.
const NBA = "Los Angeles Lakers,Boston Celtics,Los Angeles Lakers,Philadelphia 76ers,Boston Celtics,Los Angeles Lakers,Boston Celtics,Los Angeles Lakers,Los Angeles Lakers,Detroit Pistons,Detroit Pistons,Chicago Bulls,Chicago Bulls,Chicago Bulls,Houston Rockets,Houston Rockets,Chicago Bulls,Chicago Bulls,Chicago Bulls,San Antonio Spurs,Los Angeles Lakers,Los Angeles Lakers,Los Angeles Lakers,San Antonio Spurs,Detroit Pistons,San Antonio Spurs,Miami Heat,San Antonio Spurs,Boston Celtics,Los Angeles Lakers,Los Angeles Lakers,Dallas Mavericks,Miami Heat,Miami Heat,San Antonio Spurs,Golden State Warriors,Cleveland Cavaliers,Golden State Warriors,Golden State Warriors,Toronto Raptors,Los Angeles Lakers,Milwaukee Bucks,Golden State Warriors,Denver Nuggets,Boston Celtics,Oklahoma City Thunder,New York Knicks".split(",");
// Stanley Cup 1990–2026 (none in 2005).
const STANLEY = "Edmonton Oilers,Pittsburgh Penguins,Pittsburgh Penguins,Montreal Canadiens,New York Rangers,New Jersey Devils,Colorado Avalanche,Detroit Red Wings,Detroit Red Wings,Dallas Stars,New Jersey Devils,Colorado Avalanche,Detroit Red Wings,New Jersey Devils,Tampa Bay Lightning,-,Carolina Hurricanes,Anaheim Ducks,Detroit Red Wings,Pittsburgh Penguins,Chicago Blackhawks,Boston Bruins,Los Angeles Kings,Chicago Blackhawks,Los Angeles Kings,Chicago Blackhawks,Pittsburgh Penguins,Pittsburgh Penguins,Washington Capitals,St. Louis Blues,Tampa Bay Lightning,Tampa Bay Lightning,Colorado Avalanche,Vegas Golden Knights,Florida Panthers,Florida Panthers,Carolina Hurricanes".split(",");
// Year | winner | host
const WORLD_CUP = rows(`1930|Uruguay|Uruguay
1934|Italy|Italy
1938|Italy|France
1950|Uruguay|Brazil
1954|West Germany|Switzerland
1958|Brazil|Sweden
1962|Brazil|Chile
1966|England|England
1970|Brazil|Mexico
1974|West Germany|West Germany
1978|Argentina|Argentina
1982|Italy|Spain
1986|Argentina|Mexico
1990|West Germany|Italy
1994|Brazil|the United States
1998|France|France
2002|Brazil|South Korea and Japan
2006|Italy|Germany
2010|Spain|South Africa
2014|Germany|Brazil
2018|France|Russia
2022|Argentina|Qatar
2026|Spain|the United States, Canada and Mexico`);
const WOMENS_CUP = rows(`1991|the United States|China
1995|Norway|Sweden
1999|the United States|the United States
2003|Germany|the United States
2007|Germany|China
2011|Japan|Germany
2015|the United States|Canada
2019|the United States|France
2023|Spain|Australia and New Zealand`);
const SUMMER = rows(`1896|Athens
1900|Paris
1904|St. Louis
1908|London
1912|Stockholm
1920|Antwerp
1924|Paris
1928|Amsterdam
1932|Los Angeles
1936|Berlin
1948|London
1952|Helsinki
1956|Melbourne
1960|Rome
1964|Tokyo
1968|Mexico City
1972|Munich
1976|Montreal
1980|Moscow
1984|Los Angeles
1988|Seoul
1992|Barcelona
1996|Atlanta
2000|Sydney
2004|Athens
2008|Beijing
2012|London
2016|Rio de Janeiro
2020|Tokyo (held in 2021)
2024|Paris
2028|Los Angeles
2032|Brisbane`);
const WINTER = rows(`1924|Chamonix, France
1928|St. Moritz, Switzerland
1932|Lake Placid, US
1936|Garmisch-Partenkirchen, Germany
1948|St. Moritz, Switzerland
1952|Oslo, Norway
1956|Cortina d'Ampezzo, Italy
1960|Squaw Valley, US
1964|Innsbruck, Austria
1968|Grenoble, France
1972|Sapporo, Japan
1976|Innsbruck, Austria
1980|Lake Placid, US
1984|Sarajevo, Yugoslavia
1988|Calgary, Canada
1992|Albertville, France
1994|Lillehammer, Norway
1998|Nagano, Japan
2002|Salt Lake City, US
2006|Turin, Italy
2010|Vancouver, Canada
2014|Sochi, Russia
2018|Pyeongchang, South Korea
2022|Beijing, China
2026|Milan and Cortina d'Ampezzo, Italy
2030|the French Alps
2034|Salt Lake City, US`);

function champion(t: string): string | null {
  const y = yearOf(t);
  const winWord = /\b(won|win|winner|champion|champions|champ)\b/.test(t);
  // Super Bowl by number or year.
  const sbNum = /\bsuper bowl\s+([ivxlc]+|\d{1,2})\b/i.exec(t)?.[1]?.toUpperCase();
  if (/\bsuper ?bowl\b/.test(t) && (sbNum || y)) {
    let i = sbNum ? (/^\d+$/.test(sbNum) ? Number(sbNum) - 1 : ROMAN.indexOf(sbNum)) : y - 1967;
    if (sbNum && i < 0) i = -1;
    if (i >= 0 && i < SUPER_BOWL.length) return `The ${SUPER_BOWL[i]} won Super Bowl ${ROMAN[i]}, played in ${1967 + i}${sbNum ? "" : ` (the ${1966 + i} season)`}.`;
    if (y === 2027 || sbNum === "LXI") return "Super Bowl LXI is on February 14, 2027, at SoFi Stadium in Inglewood, California.";
  }
  if (/\bworld series\b/.test(t) && y >= 1950 && y <= 2026) { const w = WORLD_SERIES[y - 1950]; return w === "-" ? "There was no World Series in 1994 because of the players' strike." : `The ${w} won the ${y} World Series.`; }
  if (/\b(nba|basketball)\b/.test(t) && (winWord || /\bfinals?\b/.test(t)) && y >= 1980 && y <= 2026) return `The ${NBA[y - 1980]} won the ${y} NBA championship.`;
  if (/\bstanley cup\b|\bnhl\b.*\b(champion|won|win)/.test(t) && y >= 1990 && y <= 2026) { const w = STANLEY[y - 1990]; return w === "-" ? "There was no Stanley Cup in 2005 because the season was canceled by a lockout." : `The ${w} won the ${y} Stanley Cup.`; }
  if (/\bworld cup\b/.test(t) && y) {
    const list = /\bwomen/.test(t) ? WOMENS_CUP : WORLD_CUP, r = list.find((x) => Number(x[0]) === y);
    if (r) return /\b(host|where|held)\b/.test(t) ? `The ${y} ${/\bwomen/.test(t) ? "Women's " : ""}World Cup was held in ${r[2]}.` : `${cap(r[1])} won the ${y} ${/\bwomen/.test(t) ? "Women's " : ""}World Cup${r[2] !== r[1] ? `, held in ${r[2]}` : " at home"}.`;
  }
  if (/\bolympics?\b/.test(t) && y) {
    const winter = /\bwinter\b/.test(t), r = (winter ? WINTER : SUMMER).find((x) => Number(x[0]) === y);
    if (r) return `The ${y} ${winter ? "Winter" : "Summer"} Olympics ${y > 2026 ? "will be" : "were"} in ${r[1]}.`;
    if (!winter) { const w = WINTER.find((x) => Number(x[0]) === y); if (w) return `The ${y} Winter Olympics ${y > 2026 ? "will be" : "were"} in ${w[1]}.`; }
  }
  if (/\bwomen'?s world cup\b/.test(t) && /\b(most|won the most)\b/.test(t)) return "The United States has won the most Women's World Cups: 4 (1991, 1999, 2015, 2019).";
  return null;
}

// ── US cities and states ────────────────────────────────────────────────────────────────────────────────────
// City | state | 2020 census population (thousands)
const CITIES = rows(`New York City|New York|8,804
Los Angeles|California|3,899
Chicago|Illinois|2,746
Houston|Texas|2,305
Phoenix|Arizona|1,608
Philadelphia|Pennsylvania|1,604
San Antonio|Texas|1,435
San Diego|California|1,387
Dallas|Texas|1,304
San Jose|California|1,013
Austin|Texas|962
Jacksonville|Florida|950
Fort Worth|Texas|919
Columbus|Ohio|906
Indianapolis|Indiana|888
Charlotte|North Carolina|875
San Francisco|California|874
Seattle|Washington|737
Denver|Colorado|716
Washington, D.C.|District of Columbia|690
Nashville|Tennessee|689
Oklahoma City|Oklahoma|681
El Paso|Texas|679
Boston|Massachusetts|676
Portland|Oregon|652
Las Vegas|Nevada|642
Detroit|Michigan|639
Memphis|Tennessee|633
Baltimore|Maryland|586
Milwaukee|Wisconsin|577
Albuquerque|New Mexico|565
Tucson|Arizona|543
Fresno|California|542
Sacramento|California|525
Kansas City|Missouri|508
Mesa|Arizona|504
Atlanta|Georgia|499
Omaha|Nebraska|486
Colorado Springs|Colorado|479
Raleigh|North Carolina|468
Long Beach|California|467
Virginia Beach|Virginia|459
Miami|Florida|442
Oakland|California|441
Minneapolis|Minnesota|430
Tulsa|Oklahoma|413
Bakersfield|California|403
Wichita|Kansas|398
Tampa|Florida|385
New Orleans|Louisiana|384
Cleveland|Ohio|373
Honolulu|Hawaii|351
Anaheim|California|347
Lexington|Kentucky|323
Henderson|Nevada|318
Newark|New Jersey|312
St. Paul|Minnesota|312
Cincinnati|Ohio|309
Orlando|Florida|308
Pittsburgh|Pennsylvania|303
St. Louis|Missouri|302
Salt Lake City|Utah|200
Boise|Idaho|236
Anchorage|Alaska|291
Richmond|Virginia|226
Birmingham|Alabama|200
Des Moines|Iowa|214
Little Rock|Arkansas|202
Providence|Rhode Island|190
Hartford|Connecticut|121
Charleston|South Carolina|151
Savannah|Georgia|148
Buffalo|New York|278
Madison|Wisconsin|270
Spokane|Washington|229
Knoxville|Tennessee|190
Chattanooga|Tennessee|182
Fargo|North Dakota|126
Sioux Falls|South Dakota|193
Billings|Montana|117
Cheyenne|Wyoming|65
Burlington|Vermont|45
Portland, Maine|Maine|69
Manchester|New Hampshire|115
Wilmington|Delaware|71
Jackson|Mississippi|154
Baton Rouge|Louisiana|227
Shreveport|Louisiana|187
Montgomery|Alabama|201
Huntsville|Alabama|216
Tallahassee|Florida|196
St. Petersburg|Florida|258
Fort Lauderdale|Florida|183
Durham|North Carolina|284
Greensboro|North Carolina|299
Reno|Nevada|264
Scottsdale|Arizona|242
Irvine|California|308
Santa Ana|California|310
Riverside|California|315
Stockton|California|321
Corpus Christi|Texas|318
Arlington|Texas|394
Plano|Texas|285
Lubbock|Texas|258
Laredo|Texas|256
Aurora|Colorado|386
Louisville|Kentucky|633
Toledo|Ohio|271
Grand Rapids|Michigan|199
Ann Arbor|Michigan|124
Rochester|New York|211
Syracuse|New York|148
Albany|New York|99
Jersey City|New Jersey|292
Norfolk|Virginia|238`);
const STATE_INFO = rows(`Alabama|yellowhammer (northern flicker)|5.0|Central
Alaska|willow ptarmigan|0.7|Alaska (the far western Aleutians use Hawaii–Aleutian time)
Arizona|cactus wren|7.2|Mountain, and most of the state doesn't use daylight saving time (the Navajo Nation does)
Arkansas|northern mockingbird|3.0|Central
California|California quail|39.5|Pacific
Colorado|lark bunting|5.8|Mountain
Connecticut|American robin|3.6|Eastern
Delaware|blue hen chicken|1.0|Eastern
Florida|northern mockingbird|21.5|Eastern (the western Panhandle is Central)
Georgia|brown thrasher|10.7|Eastern
Hawaii|nēnē (Hawaiian goose)|1.5|Hawaii–Aleutian, with no daylight saving time
Idaho|mountain bluebird|1.8|Mountain (the northern panhandle is Pacific)
Illinois|northern cardinal|12.8|Central
Indiana|northern cardinal|6.8|Eastern (a few northwest and southwest counties are Central)
Iowa|eastern goldfinch|3.2|Central
Kansas|western meadowlark|2.9|Central (four western counties are Mountain)
Kentucky|northern cardinal|4.5|split: Eastern in the east, Central in the west
Louisiana|brown pelican|4.7|Central
Maine|black-capped chickadee|1.4|Eastern
Maryland|Baltimore oriole|6.2|Eastern
Massachusetts|black-capped chickadee|7.0|Eastern
Michigan|American robin|10.1|Eastern (four Upper Peninsula counties are Central)
Minnesota|common loon|5.7|Central
Mississippi|northern mockingbird|3.0|Central
Missouri|eastern bluebird|6.2|Central
Montana|western meadowlark|1.1|Mountain
Nebraska|western meadowlark|2.0|Central (the western part is Mountain)
Nevada|mountain bluebird|3.1|Pacific
New Hampshire|purple finch|1.4|Eastern
New Jersey|eastern goldfinch|9.3|Eastern
New Mexico|greater roadrunner|2.1|Mountain
New York|eastern bluebird|20.2|Eastern
North Carolina|northern cardinal|10.4|Eastern
North Dakota|western meadowlark|0.8|Central (the southwest is Mountain)
Ohio|northern cardinal|11.8|Eastern
Oklahoma|scissor-tailed flycatcher|4.0|Central
Oregon|western meadowlark|4.2|Pacific (most of Malheur County is Mountain)
Pennsylvania|ruffed grouse|13.0|Eastern
Rhode Island|Rhode Island Red (a chicken)|1.1|Eastern
South Carolina|Carolina wren|5.1|Eastern
South Dakota|ring-necked pheasant|0.9|split: Central in the east, Mountain in the west
Tennessee|northern mockingbird|6.9|split: Eastern in the east, Central in the middle and west
Texas|northern mockingbird|29.1|Central (El Paso and the far west are Mountain)
Utah|California gull|3.3|Mountain
Vermont|hermit thrush|0.6|Eastern
Virginia|northern cardinal|8.6|Eastern
Washington|American goldfinch|7.7|Pacific
West Virginia|northern cardinal|1.8|Eastern
Wisconsin|American robin|5.9|Central
Wyoming|western meadowlark|0.6|Mountain`);

function usPlaces(q: string, t: string): string | null {
  const st = findEntity(q, STATE_INFO, (s) => [s[0]]);
  if (st && /\bstate bird\b|\bbird\b/.test(t)) return `${st[0]}'s state bird is the ${st[1]}.`;
  if (st && /\b(population|how many people|people live)\b/.test(t)) return `About ${st[2]} million people lived in ${st[0]} at the 2020 census.`;
  if (st && /\btime ?zone\b/.test(t)) return st[3].startsWith("split") ? `${st[0]} is ${st[3].replace(/^split: /, "split between time zones: ")}.` : `${st[0]} is on ${st[3].replace(/^(\w+(?:–\w+)?)/, "$1 time")}.`;
  const c = findEntity(q, CITIES, (x) => [x[0], x[0].replace(/,.*$/, "")].filter((n) => n.length >= 4));
  if (c && /\b(what state|which state|state is|located|where is)\b/.test(t)) return `${c[0].replace(/, Maine$/, "")} is in ${c[1]}.`;
  if (c && /\b(population|how many people|people live|how big)\b/.test(t)) return `About ${c[2]},000 people lived in ${c[0].replace(/, Maine$/, "")} at the 2020 census.`;
  if (/\b(largest|biggest) cities\b.*\b(us|usa|america|united states)\b|\b(us|usa|america|united states)\b.*\b(largest|biggest) cities\b/.test(t)) return `The largest US cities (2020 census): ${CITIES.slice(0, 10).map((x, i) => `${i + 1}. ${x[0]}`).join(", ")}.`;
  return null;
}

// ── Phrases in other languages ──────────────────────────────────────────────────────────────────────────────
const PHRASES = ["hello", "goodbye", "thank you", "please", "yes", "no", "good morning", "good night", "how are you", "i love you", "sorry", "excuse me", "cheers", "happy birthday", "merry christmas"];
const LANGS = rows(`spanish|hola|adiós|gracias|por favor|sí|no|buenos días|buenas noches|¿cómo estás?|te quiero (or te amo)|lo siento|perdón (or disculpe)|¡salud!|¡feliz cumpleaños!|¡feliz Navidad!
french|bonjour|au revoir|merci|s'il vous plaît|oui|non|bonjour|bonne nuit|comment ça va ?|je t'aime|désolé|excusez-moi|santé !|joyeux anniversaire !|joyeux Noël !
german|hallo|tschüss (or auf Wiedersehen)|danke|bitte|ja|nein|guten Morgen|gute Nacht|wie geht's?|ich liebe dich|es tut mir leid|entschuldigung|prost!|alles Gute zum Geburtstag!|frohe Weihnachten!
italian|ciao|arrivederci|grazie|per favore|sì|no|buongiorno|buonanotte|come stai?|ti amo|mi dispiace|scusi|salute!|buon compleanno!|buon Natale!
portuguese|olá|tchau (or adeus)|obrigado (said by a man) or obrigada (by a woman)|por favor|sim|não|bom dia|boa noite|como vai?|eu te amo|desculpa|com licença|saúde!|feliz aniversário!|feliz Natal!
japanese|konnichiwa (こんにちは)|sayōnara (さようなら)|arigatō (ありがとう)|onegaishimasu (お願いします)|hai (はい)|iie (いいえ)|ohayō gozaimasu (おはようございます)|oyasuminasai (おやすみなさい)|o-genki desu ka? (お元気ですか)|aishiteru (愛してる)|gomen nasai (ごめんなさい)|sumimasen (すみません)|kanpai! (乾杯)|o-tanjōbi omedetō! (お誕生日おめでとう)|merii kurisumasu! (メリークリスマス)
chinese|nǐ hǎo (你好)|zàijiàn (再见)|xièxie (谢谢)|qǐng (请)|shì (是) or duì (对)|bù (不) or bú shì (不是)|zǎoshang hǎo (早上好)|wǎn'ān (晚安)|nǐ hǎo ma? (你好吗)|wǒ ài nǐ (我爱你)|duìbuqǐ (对不起)|bù hǎoyìsi (不好意思)|gānbēi! (干杯)|shēngrì kuàilè! (生日快乐)|shèngdàn kuàilè! (圣诞快乐)
korean|annyeonghaseyo (안녕하세요)|annyeonghi gaseyo (안녕히 가세요)|gamsahamnida (감사합니다)|juseyo (주세요)|ne (네)|aniyo (아니요)|joeun achim (좋은 아침)|annyeonghi jumuseyo (안녕히 주무세요)|eotteoke jinaeseyo? (어떻게 지내세요)|saranghae (사랑해)|mianhamnida (미안합니다)|sillyehamnida (실례합니다)|geonbae! (건배)|saengil chukha hamnida! (생일 축하합니다)|meri keuriseumaseu! (메리 크리스마스)
arabic|marhaban (مرحبا)|ma'a as-salama (مع السلامة)|shukran (شكرا)|min fadlak (من فضلك)|na'am (نعم)|la (لا)|sabah al-khayr (صباح الخير)|tusbih 'ala khayr (تصبح على خير)|kayf halak? (كيف حالك)|uhibbuk (أحبك)|asif (آسف)|'afwan (عفوا)|fi sihhatak! (في صحتك)|eid milad sa'eed! (عيد ميلاد سعيد)|eid milad majid! (عيد ميلاد مجيد)
hindi|namaste (नमस्ते)|alvida (अलविदा)|dhanyavaad (धन्यवाद)|kripya (कृपया)|haan (हाँ)|nahin (नहीं)|suprabhat (सुप्रभात)|shubh ratri (शुभ रात्रि)|aap kaise hain? (आप कैसे हैं)|main tumse pyaar karta hoon (मैं तुमसे प्यार करता हूँ; karti for a woman)|maaf kijiye (माफ़ कीजिए)|suniye (सुनिए)|cheers! (चियर्स)|janmdin mubarak! (जन्मदिन मुबारक)|krismas ki shubhkamnaye! (क्रिसमस की शुभकामनाएँ)
russian|privet (привет), or formally zdravstvuyte (здравствуйте)|do svidaniya (до свидания)|spasibo (спасибо)|pozhaluysta (пожалуйста)|da (да)|net (нет)|dobroye utro (доброе утро)|spokoynoy nochi (спокойной ночи)|kak dela? (как дела?)|ya tebya lyublyu (я тебя люблю)|izvinite (извините)|prostite (простите)|za zdorovye! (за здоровье)|s dnyom rozhdeniya! (с днём рождения)|s Rozhdestvom! (с Рождеством)
dutch|hallo|tot ziens|dank je (or dank u)|alstublieft|ja|nee|goedemorgen|goedenacht|hoe gaat het?|ik hou van jou|sorry|pardon|proost!|gefeliciteerd!|vrolijk kerstfeest!`);
function phrase(t: string): string | null {
  const lang = LANGS.find((l) => new RegExp(`\\b${l[0]}\\b|\\b${({ spanish: "espanol", chinese: "mandarin", japanese: "jp", portuguese: "brazilian" } as Record<string, string>)[l[0]] ?? "@@"}\\b`).test(t));
  if (!lang || !/\b(say|in|translate|how do you|what is|what's|word for)\b/.test(t)) return null;
  const i = [...PHRASES].map((p, k) => [p, k] as const).sort((a, b) => b[0].length - a[0].length).find(([p]) => new RegExp(`\\b${p}\\b`).test(t.replace(/\bthanks\b/, "thank you").replace(/\bhi\b/, "hello").replace(/\bbye\b/, "goodbye").replace(/\bnight\b(?!.*good)/, "good night")))?.[1];
  if (i === undefined) return null;
  return `"${cap(PHRASES[i])}" in ${cap(lang[0])} is ${lang[i + 1]}.`;
}

// ── Science: chemical formulas ──────────────────────────────────────────────────────────────────────────────
const FORMULAS = rows(`water|H₂O
carbon dioxide|CO₂
carbon monoxide|CO
oxygen gas|O₂
ozone|O₃
nitrogen gas|N₂
hydrogen gas|H₂
table salt|NaCl (sodium chloride)
sodium chloride|NaCl
baking soda|NaHCO₃ (sodium bicarbonate)
sodium bicarbonate|NaHCO₃
vinegar|about 5% acetic acid, CH₃COOH, in water
acetic acid|CH₃COOH
sugar|C₁₂H₂₂O₁₁ (sucrose)
sucrose|C₁₂H₂₂O₁₁
glucose|C₆H₁₂O₆
fructose|C₆H₁₂O₆
methane|CH₄
ammonia|NH₃
bleach|NaOCl (sodium hypochlorite) in water
hydrogen peroxide|H₂O₂
rust|Fe₂O₃ (iron(III) oxide, usually hydrated)
chalk|CaCO₃ (calcium carbonate)
limestone|CaCO₃
calcium carbonate|CaCO₃
sulfuric acid|H₂SO₄
hydrochloric acid|HCl
nitric acid|HNO₃
phosphoric acid|H₃PO₄
ethanol|C₂H₅OH
rubbing alcohol|C₃H₇OH (isopropyl alcohol)
isopropyl alcohol|C₃H₇OH
caffeine|C₈H₁₀N₄O₂
aspirin|C₉H₈O₄
propane|C₃H₈
butane|C₄H₁₀
octane|C₈H₁₈
quartz|SiO₂ (silicon dioxide)
sand|mostly SiO₂ (silicon dioxide)
lye|NaOH (sodium hydroxide)
sodium hydroxide|NaOH
potassium chloride|KCl
epsom salt|MgSO₄·7H₂O (magnesium sulfate)
gypsum|CaSO₄·2H₂O
laughing gas|N₂O (nitrous oxide)
nitrous oxide|N₂O
dry ice|solid CO₂
diamond|pure carbon, C
graphite|pure carbon, C
sulfur dioxide|SO₂
chlorine gas|Cl₂
hydrogen sulfide|H₂S
cholesterol|C₂₇H₄₆O
vitamin c|C₆H₈O₆ (ascorbic acid)
ascorbic acid|C₆H₈O₆
citric acid|C₆H₈O₇
lactic acid|C₃H₆O₃
urea|CH₄N₂O
acetone|C₃H₆O
formaldehyde|CH₂O
benzene|C₆H₆
ethylene|C₂H₄
acetylene|C₂H₂
msg|C₅H₈NO₄Na (monosodium glutamate)
calcium oxide|CaO (quicklime)
magnesium oxide|MgO
iron oxide|Fe₂O₃ (or Fe₃O₄ for magnetite)
silver nitrate|AgNO₃
copper sulfate|CuSO₄`);
function formula(t: string): string | null {
  if (!/\b(formula|chemical|made of|molecule|symbol)\b/.test(t)) return null;
  const f = [...FORMULAS].sort((a, b) => b[0].length - a[0].length).find((x) => new RegExp(`\\b${x[0]}\\b`).test(t));
  return f ? `The chemical formula for ${f[0]} is ${f[1]}.` : null;
}

// ── Landmarks, dog breeds, cars, companies, teams ───────────────────────────────────────────────────────────
const LANDMARKS = rows(`Eiffel Tower|Paris, France
Statue of Liberty|New York Harbor, US
Big Ben|London, UK (it's the bell; the tower is the Elizabeth Tower)
Tower of London|London, UK
Buckingham Palace|London, UK
Stonehenge|Wiltshire, England
Colosseum|Rome, Italy
Leaning Tower of Pisa|Pisa, Italy
Vatican|Vatican City, inside Rome
Sistine Chapel|Vatican City
Acropolis|Athens, Greece
Parthenon|Athens, Greece
Sagrada Família|Barcelona, Spain
Alhambra|Granada, Spain
Louvre|Paris, France
Notre-Dame|Paris, France
Arc de Triomphe|Paris, France
Versailles|Versailles, near Paris, France
Mont Saint-Michel|Normandy, France
Brandenburg Gate|Berlin, Germany
Neuschwanstein Castle|Bavaria, Germany
Kremlin|Moscow, Russia
Red Square|Moscow, Russia
Great Wall|northern China
Forbidden City|Beijing, China
Terracotta Army|Xi'an, China
Taj Mahal|Agra, India
Angkor Wat|Siem Reap, Cambodia
Petra|southern Jordan
Pyramids of Giza|Giza, near Cairo, Egypt
Great Sphinx|Giza, Egypt
Burj Khalifa|Dubai, United Arab Emirates
Mount Fuji|Honshu, Japan (about 100 km west of Tokyo)
Sydney Opera House|Sydney, Australia
Uluru|Northern Territory, Australia
Great Barrier Reef|off Queensland, Australia
Christ the Redeemer|Rio de Janeiro, Brazil
Machu Picchu|the Andes of Peru
Chichén Itzá|Yucatán, Mexico
Easter Island statues|Easter Island (Rapa Nui), Chile
Iguazu Falls|the Argentina–Brazil border
Victoria Falls|the Zambia–Zimbabwe border
Kilimanjaro|Tanzania
Table Mountain|Cape Town, South Africa
Niagara Falls|the US–Canada border (New York and Ontario)
CN Tower|Toronto, Canada
Golden Gate Bridge|San Francisco, US
Alcatraz|San Francisco Bay, US
Hollywood Sign|Los Angeles, US
Space Needle|Seattle, US
Gateway Arch|St. Louis, US
Mount Rushmore|South Dakota, US
Grand Canyon|Arizona, US
Yellowstone|mostly Wyoming, US (it reaches into Montana and Idaho)
Old Faithful|Yellowstone National Park, Wyoming, US
Yosemite|California, US
Times Square|New York City, US
Empire State Building|New York City, US
Central Park|New York City, US
Brooklyn Bridge|New York City, US
White House|Washington, D.C., US
Lincoln Memorial|Washington, D.C., US
Washington Monument|Washington, D.C., US
Liberty Bell|Philadelphia, US
Alamo|San Antonio, Texas, US
Las Vegas Strip|Las Vegas, Nevada, US
Disney World|near Orlando, Florida, US
Disneyland|Anaheim, California, US
Kennedy Space Center|Merritt Island, Florida, US
Hoover Dam|the Nevada–Arizona border, US
Pearl Harbor|Oahu, Hawaii, US
Mount Everest|the Nepal–China (Tibet) border
Dead Sea|the border of Jordan, Israel and the West Bank
Blue Mosque|Istanbul, Turkey
Hagia Sophia|Istanbul, Turkey
Petronas Towers|Kuala Lumpur, Malaysia
Marina Bay Sands|Singapore
Galápagos Islands|Ecuador, in the Pacific
Amazon rainforest|mostly Brazil, plus 8 other South American countries
Santorini|Greece, in the Aegean Sea
Venice canals|Venice, Italy
Trevi Fountain|Rome, Italy
Edinburgh Castle|Edinburgh, Scotland
Loch Ness|the Scottish Highlands
Cliffs of Moher|County Clare, Ireland
Matterhorn|the Switzerland–Italy border
Northern Lights viewing|far-north places like Norway, Iceland, Finland, Alaska and Canada
Bora Bora|French Polynesia, in the South Pacific
Banff|Alberta, Canada
Hollywood Walk of Fame|Los Angeles, US
Graceland|Memphis, Tennessee, US
Space Center Houston|Houston, Texas, US
Mall of America|Bloomington, Minnesota, US
Wrigley Field|Chicago, US
Fenway Park|Boston, US`);
const DOGS = rows(`Labrador Retriever|Canada (Newfoundland)|large, friendly and easy to train
Golden Retriever|Scotland|large, gentle and great with families
German Shepherd|Germany|large, smart and loyal; common as police and service dogs
French Bulldog|France|small, playful and quiet; often the most popular breed in the US
Bulldog|England|medium, calm and stocky
Poodle|Germany (popularized in France)|comes in toy, miniature and standard sizes; very smart and low-shedding
Beagle|England|small to medium, curious, with a strong nose
Rottweiler|Germany|large, strong and protective
Dachshund|Germany|small, long-bodied, bred to hunt badgers
German Shorthaired Pointer|Germany|medium to large, energetic hunting dog
Yorkshire Terrier|England|tiny and bold
Boxer|Germany|medium to large, playful and energetic
Siberian Husky|Siberia (Russia)|medium, high-energy sled dog
Corgi (Pembroke Welsh)|Wales|small herding dog with short legs; Queen Elizabeth II's favorite
Great Dane|Germany|giant; among the tallest dogs
Chihuahua|Mexico|the smallest breed
Shih Tzu|China (Tibet)|small, affectionate lap dog
Pug|China|small, wrinkly-faced and playful
Border Collie|the England–Scotland border|medium; often called the smartest breed
Australian Shepherd|the United States (despite the name)|medium, energetic herding dog
Cavalier King Charles Spaniel|England|small and affectionate
Doberman Pinscher|Germany|large, sleek and protective
Pomeranian|Germany and Poland (the Pomerania region)|tiny and fluffy
Shiba Inu|Japan|small to medium, fox-like and independent
Akita|Japan|large and loyal
Bernese Mountain Dog|Switzerland|large, gentle and fluffy
Saint Bernard|Switzerland|giant, gentle rescue dog of the Alps
Newfoundland|Canada|giant, gentle and a strong swimmer
Maltese|Malta|tiny, white and silky
Bichon Frise|the Mediterranean (popular in France)|small, fluffy and cheerful
Havanese|Cuba|small and sociable
Basset Hound|France|medium, short-legged scent hound
Bloodhound|Belgium|large scent hound with the best nose of any breed
Greyhound|ancient Egypt and Middle East (developed in England)|large and the fastest dog, up to about 45 mph
Whippet|England|medium, fast and gentle
Dalmatian|Croatia|medium to large with black or liver spots
Cocker Spaniel|England (the American and English types differ)|medium and sweet
Shetland Sheepdog|Scotland|small herding dog that looks like a mini collie
Collie|Scotland|large herding dog (Lassie)
Bull Terrier|England|medium with an egg-shaped head
Pit Bull (American Pit Bull Terrier)|the United States (from British bull and terrier dogs)|medium and muscular
Staffordshire Bull Terrier|England|medium and affectionate
Jack Russell Terrier|England|small and very energetic
Schnauzer|Germany|comes in miniature, standard and giant sizes
Weimaraner|Germany|large, silver-gray hunting dog
Vizsla|Hungary|medium, affectionate hunting dog
Samoyed|Siberia (Russia)|medium, white and fluffy, with a "smile"
Alaskan Malamute|Alaska|large, strong sled dog
Chow Chow|China|medium with a blue-black tongue
Shar-Pei|China|medium and very wrinkly
Boston Terrier|the United States|small; "the American gentleman"
Goldendoodle|the United States (Golden Retriever × Poodle mix)|medium to large, often low-shedding
Labradoodle|Australia (Labrador × Poodle mix)|medium to large, often low-shedding
Cane Corso|Italy|large mastiff-type guard dog
Mastiff|England|giant and calm
Irish Wolfhound|Ireland|giant; the tallest breed
Papillon|France and Belgium|tiny with butterfly-shaped ears
Bernedoodle|the United States (Bernese × Poodle mix)|medium to large and gentle`);
const CARS = rows(`Toyota|Japan|1937
Honda|Japan|1948
Nissan|Japan|1933
Mazda|Japan|1920
Subaru|Japan|1953
Mitsubishi|Japan|1970 (as Mitsubishi Motors)
Lexus|Japan (Toyota's luxury brand)|1989
Acura|Japan (Honda's luxury brand)|1986
Infiniti|Japan (Nissan's luxury brand)|1989
Hyundai|South Korea|1967
Kia|South Korea|1944
Genesis|South Korea (Hyundai's luxury brand)|2015
Ford|the United States|1903
Chevrolet|the United States (part of General Motors)|1911
General Motors|the United States|1908
GMC|the United States (part of General Motors)|1911
Cadillac|the United States (part of General Motors)|1902
Buick|the United States (part of General Motors)|1903
Chrysler|the United States (part of Stellantis)|1925
Dodge|the United States (part of Stellantis)|1900
Jeep|the United States (part of Stellantis)|1941
Ram|the United States (part of Stellantis)|2010 (as its own brand)
Lincoln|the United States (Ford's luxury brand)|1917
Tesla|the United States|2003
Rivian|the United States|2009
Lucid|the United States|2007
Volkswagen|Germany|1937
BMW|Germany|1916
Mercedes-Benz|Germany|1926
Audi|Germany (part of Volkswagen Group)|1909
Porsche|Germany|1931
Opel|Germany|1862
Ferrari|Italy|1939
Lamborghini|Italy (owned by Audi)|1963
Maserati|Italy (part of Stellantis)|1914
Fiat|Italy (part of Stellantis)|1899
Alfa Romeo|Italy (part of Stellantis)|1910
Bugatti|France (founded by an Italian, Ettore Bugatti)|1909
Peugeot|France (part of Stellantis)|1810 (cars from 1889)
Renault|France|1899
Citroën|France (part of Stellantis)|1919
Volvo|Sweden (owned by China's Geely)|1927
Saab|Sweden|1945 (car brand ended in 2016)
Polestar|Sweden|2017
Jaguar|England (owned by India's Tata Motors)|1922
Land Rover|England (owned by Tata Motors)|1948
Rolls-Royce|England (owned by BMW)|1906
Bentley|England (owned by Volkswagen Group)|1919
Aston Martin|England|1913
McLaren|England|1985 (road cars), racing from 1963
Mini|England (owned by BMW)|1959
Lotus|England|1952
Škoda|Czechia (part of Volkswagen Group)|1895
SEAT|Spain (part of Volkswagen Group)|1950
BYD|China|1995 (cars from 2003)
Geely|China|1986
Tata Motors|India|1945
Mahindra|India|1945
Koenigsegg|Sweden|1994
Harley-Davidson|the United States (motorcycles)|1903`);
const COMPANIES = rows(`Apple|1976|Cupertino, California
Microsoft|1975|Redmond, Washington
Google|1998|Mountain View, California
Alphabet|2015|Mountain View, California
Amazon|1994|Seattle, Washington
Meta (Facebook)|2004|Menlo Park, California
Facebook|2004|Menlo Park, California
Netflix|1997|Los Gatos, California
Tesla|2003|Austin, Texas
Nvidia|1993|Santa Clara, California
Intel|1968|Santa Clara, California
IBM|1911|Armonk, New York
Oracle|1977|Austin, Texas
Samsung|1938|Suwon, South Korea
Sony|1946|Tokyo, Japan
Nintendo|1889|Kyoto, Japan
Walmart|1962|Bentonville, Arkansas
Target|1902|Minneapolis, Minnesota
Costco|1983|Issaquah, Washington
Home Depot|1978|Atlanta, Georgia
Starbucks|1971|Seattle, Washington
McDonald's|1955 (as a franchise company; the first restaurant opened in 1940)|Chicago, Illinois
Coca-Cola|1892 (the drink was invented in 1886)|Atlanta, Georgia
PepsiCo|1965 (Pepsi the drink, 1893)|Purchase, New York
Nike|1964|Beaverton, Oregon
Adidas|1949|Herzogenaurach, Germany
Disney|1923|Burbank, California
Boeing|1916|Arlington, Virginia
Ford Motor Company|1903|Dearborn, Michigan
General Electric|1892|Boston, Massachusetts
Johnson & Johnson|1886|New Brunswick, New Jersey
Procter & Gamble|1837|Cincinnati, Ohio
JPMorgan Chase|2000 (roots to 1799)|New York City
Berkshire Hathaway|1839 (as a textile company; Warren Buffett took control in 1965)|Omaha, Nebraska
Visa|1958|San Francisco, California
Mastercard|1966|Purchase, New York
PayPal|1998|San Jose, California
eBay|1995|San Jose, California
Uber|2009|San Francisco, California
Airbnb|2008|San Francisco, California
Spotify|2006|Stockholm, Sweden
YouTube|2005|San Bruno, California
Twitter (now X)|2006|Bastrop, Texas
TikTok|2016 (owned by China's ByteDance)|Los Angeles and Singapore
OpenAI|2015|San Francisco, California
Anthropic|2021|San Francisco, California
IKEA|1943|Delft, Netherlands (founded in Sweden)
LEGO|1932|Billund, Denmark
Toyota Motor|1937|Toyota City, Japan
Volkswagen Group|1937|Wolfsburg, Germany
Walt Disney World|1971 (opened)|near Orlando, Florida
Chick-fil-A|1946|Atlanta, Georgia
Subway|1965|Shelton, Connecticut
KFC|1952|Louisville, Kentucky
Burger King|1953|Miami, Florida
Wendy's|1969|Dublin, Ohio
Taco Bell|1962|Irvine, California
Domino's|1960|Ann Arbor, Michigan
Pizza Hut|1958|Plano, Texas
Dunkin'|1950|Canton, Massachusetts
Chipotle|1993|Newport Beach, California
Kellogg's|1906|Battle Creek, Michigan
Hershey|1894|Hershey, Pennsylvania
Mattel|1945|El Segundo, California
Hasbro|1923|Pawtucket, Rhode Island`);
const TEAMS = rows(`Arizona Cardinals|Glendale, Arizona|NFL
Atlanta Falcons|Atlanta|NFL
Baltimore Ravens|Baltimore|NFL
Buffalo Bills|Orchard Park, New York (Buffalo area)|NFL
Carolina Panthers|Charlotte|NFL
Chicago Bears|Chicago|NFL
Cincinnati Bengals|Cincinnati|NFL
Cleveland Browns|Cleveland|NFL
Dallas Cowboys|Arlington, Texas (Dallas area)|NFL
Denver Broncos|Denver|NFL
Detroit Lions|Detroit|NFL
Green Bay Packers|Green Bay, Wisconsin|NFL
Houston Texans|Houston|NFL
Indianapolis Colts|Indianapolis|NFL
Jacksonville Jaguars|Jacksonville|NFL
Kansas City Chiefs|Kansas City, Missouri|NFL
Las Vegas Raiders|Las Vegas|NFL
Los Angeles Chargers|Inglewood, California (Los Angeles)|NFL
Los Angeles Rams|Inglewood, California (Los Angeles)|NFL
Miami Dolphins|Miami Gardens, Florida|NFL
Minnesota Vikings|Minneapolis|NFL
New England Patriots|Foxborough, Massachusetts|NFL
New Orleans Saints|New Orleans|NFL
New York Giants|East Rutherford, New Jersey|NFL
New York Jets|East Rutherford, New Jersey|NFL
Philadelphia Eagles|Philadelphia|NFL
Pittsburgh Steelers|Pittsburgh|NFL
San Francisco 49ers|Santa Clara, California|NFL
Seattle Seahawks|Seattle|NFL
Tampa Bay Buccaneers|Tampa|NFL
Tennessee Titans|Nashville|NFL
Washington Commanders|Landover, Maryland (Washington area)|NFL
Atlanta Hawks|Atlanta|NBA
Boston Celtics|Boston|NBA
Brooklyn Nets|Brooklyn, New York|NBA
Charlotte Hornets|Charlotte|NBA
Chicago Bulls|Chicago|NBA
Cleveland Cavaliers|Cleveland|NBA
Dallas Mavericks|Dallas|NBA
Denver Nuggets|Denver|NBA
Detroit Pistons|Detroit|NBA
Golden State Warriors|San Francisco|NBA
Houston Rockets|Houston|NBA
Indiana Pacers|Indianapolis|NBA
Los Angeles Clippers|Inglewood, California (Los Angeles)|NBA
Los Angeles Lakers|Los Angeles|NBA
Memphis Grizzlies|Memphis|NBA
Miami Heat|Miami|NBA
Milwaukee Bucks|Milwaukee|NBA
Minnesota Timberwolves|Minneapolis|NBA
New Orleans Pelicans|New Orleans|NBA
New York Knicks|New York City|NBA
Oklahoma City Thunder|Oklahoma City|NBA
Orlando Magic|Orlando|NBA
Philadelphia 76ers|Philadelphia|NBA
Phoenix Suns|Phoenix|NBA
Portland Trail Blazers|Portland, Oregon|NBA
Sacramento Kings|Sacramento|NBA
San Antonio Spurs|San Antonio|NBA
Toronto Raptors|Toronto|NBA
Utah Jazz|Salt Lake City|NBA
Washington Wizards|Washington, D.C.|NBA
Arizona Diamondbacks|Phoenix|MLB
Atlanta Braves|Atlanta area (Cumberland, Georgia)|MLB
Baltimore Orioles|Baltimore|MLB
Boston Red Sox|Boston|MLB
Chicago Cubs|Chicago|MLB
Chicago White Sox|Chicago|MLB
Cincinnati Reds|Cincinnati|MLB
Cleveland Guardians|Cleveland|MLB
Colorado Rockies|Denver|MLB
Detroit Tigers|Detroit|MLB
Houston Astros|Houston|MLB
Kansas City Royals|Kansas City, Missouri|MLB
Los Angeles Angels|Anaheim, California|MLB
Los Angeles Dodgers|Los Angeles|MLB
Miami Marlins|Miami|MLB
Milwaukee Brewers|Milwaukee|MLB
Minnesota Twins|Minneapolis|MLB
New York Mets|Queens, New York City|MLB
New York Yankees|the Bronx, New York City|MLB
Athletics|West Sacramento, California, while their Las Vegas ballpark is built (they left Oakland after 2024)|MLB
Philadelphia Phillies|Philadelphia|MLB
Pittsburgh Pirates|Pittsburgh|MLB
San Diego Padres|San Diego|MLB
San Francisco Giants|San Francisco|MLB
Seattle Mariners|Seattle|MLB
St. Louis Cardinals|St. Louis|MLB
Tampa Bay Rays|Tampa Bay area, Florida|MLB
Texas Rangers|Arlington, Texas|MLB
Toronto Blue Jays|Toronto|MLB
Washington Nationals|Washington, D.C.|MLB
Anaheim Ducks|Anaheim, California|NHL
Boston Bruins|Boston|NHL
Buffalo Sabres|Buffalo|NHL
Calgary Flames|Calgary|NHL
Carolina Hurricanes|Raleigh, North Carolina|NHL
Chicago Blackhawks|Chicago|NHL
Colorado Avalanche|Denver|NHL
Columbus Blue Jackets|Columbus, Ohio|NHL
Dallas Stars|Dallas|NHL
Detroit Red Wings|Detroit|NHL
Edmonton Oilers|Edmonton|NHL
Florida Panthers|Sunrise, Florida|NHL
Los Angeles Kings|Los Angeles|NHL
Minnesota Wild|St. Paul, Minnesota|NHL
Montreal Canadiens|Montreal|NHL
Nashville Predators|Nashville|NHL
New Jersey Devils|Newark, New Jersey|NHL
New York Islanders|Elmont, New York|NHL
New York Rangers|New York City|NHL
Ottawa Senators|Ottawa|NHL
Philadelphia Flyers|Philadelphia|NHL
Pittsburgh Penguins|Pittsburgh|NHL
San Jose Sharks|San Jose|NHL
Seattle Kraken|Seattle|NHL
St. Louis Blues|St. Louis|NHL
Tampa Bay Lightning|Tampa|NHL
Toronto Maple Leafs|Toronto|NHL
Utah Mammoth|Salt Lake City|NHL
Vancouver Canucks|Vancouver|NHL
Vegas Golden Knights|Las Vegas|NHL
Washington Capitals|Washington, D.C.|NHL
Winnipeg Jets|Winnipeg|NHL`);

function things(q: string, t: string): string | null {
  if (/\b(where is|where's|where are|located|what (city|country) is|in what (city|country))\b/.test(t)) {
    const l = findEntity(q, LANDMARKS, (x) => [x[0], x[0].replace(/^the /i, "")]);
    if (l) return `The ${l[0].replace(/^the /i, "")} is in ${l[1]}.`.replace(/^The (Mount|Stonehenge|Big Ben|Petra|Uluru|Machu|Chichén|Kilimanjaro|Alcatraz|Yellowstone|Yosemite|Times|Central|Pearl|Banff|Graceland|Venice|Santorini|Loch|Bora|Versailles|Disney|Easter|Iguazu|Victoria|Niagara|Fenway|Wrigley|Old Faithful|Red Square|Matterhorn|Galápagos|Marina|Hagia|Mont|Northern)/, "$1");
  }
  const team = findEntity(q, TEAMS, (x) => [x[0], x[0].split(" ").slice(-1)[0] === "Athletics" ? "athletics" : x[0].replace(/^(Los Angeles|New York|San Francisco|San Antonio|San Diego|San Jose|St\. Louis|Tampa Bay|Golden State|New England|New Orleans|Kansas City|Las Vegas|Oklahoma City|Green Bay|Salt Lake) /, "").replace(/^[A-Z][a-z.]+ /, "")].filter((n) => n.length >= 4));
  if (team && /\b(where|what city|which city|based|play|home|from)\b/.test(t)) return `The ${team[0]} (${team[2]}) play in ${team[1]}.`;
  const dog = findEntity(q, DOGS, (x) => [x[0], x[0].replace(/ \(.*\)/, "")]);
  if (dog && /\b(dog|breed|from|origin|come from|size|big|like|temperament)\b/.test(t)) return `The ${dog[0]} comes from ${dog[1]}: ${dog[2]}.`;
  const car = findEntity(q, CARS, (x) => [x[0]].filter((n) => n.length >= 3));
  if (car && /\b(car|cars|brand|company|from|made|country|owns|owned|founded|start)\b/.test(t) && !/\bfounder\b/.test(t)) return /\bfounded|start/.test(t) ? `${car[0]} was founded in ${car[2]}, in ${car[1]}.` : `${car[0]} is from ${car[1]}.`;
  const co = findEntity(q, COMPANIES, (x) => [x[0], x[0].replace(/ \(.*\)/, "")].filter((n) => n.length >= 3));
  if (co && /\b(founded|started|when was|headquarter|hq|based|where is|located)\b/.test(t)) return /\b(headquarter|hq|based|where|located)\b/.test(t) ? `${co[0]} is headquartered in ${co[2]}.` : `${co[0]} was founded in ${co[1]}.`;
  return null;
}

// ── Codes and symbols ───────────────────────────────────────────────────────────────────────────────────────
addVocab(() => [SUPER_BOWL, WORLD_SERIES, NBA, STANLEY, WORLD_CUP, WOMENS_CUP, SUMMER, WINTER, CITIES, STATE_INFO, FORMULAS, LANDMARKS, DOGS, CARS, COMPANIES, TEAMS]);
const NATO = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const MORSE: Record<string, string> = { a: "·−", b: "−···", c: "−·−·", d: "−··", e: "·", f: "··−·", g: "−−·", h: "····", i: "··", j: "·−−−", k: "−·−", l: "·−··", m: "−−", n: "−·", o: "−−−", p: "·−−·", q: "−−·−", r: "·−·", s: "···", t: "−", u: "··−", v: "···−", w: "·−−", x: "−··−", y: "−·−−", z: "−−··", "0": "−−−−−", "1": "·−−−−", "2": "··−−−", "3": "···−−", "4": "····−", "5": "·····", "6": "−····", "7": "−−···", "8": "−−−··", "9": "−−−−·" };
const GREEK = "Alpha Α α|Beta Β β|Gamma Γ γ|Delta Δ δ|Epsilon Ε ε|Zeta Ζ ζ|Eta Η η|Theta Θ θ|Iota Ι ι|Kappa Κ κ|Lambda Λ λ|Mu Μ μ|Nu Ν ν|Xi Ξ ξ|Omicron Ο ο|Pi Π π|Rho Ρ ρ|Sigma Σ σ|Tau Τ τ|Upsilon Υ υ|Phi Φ φ|Chi Χ χ|Psi Ψ ψ|Omega Ω ω".split("|");
const ZODIAC = rows(`Aries|March 21 – April 19|the ram|fire
Taurus|April 20 – May 20|the bull|earth
Gemini|May 21 – June 20|the twins|air
Cancer|June 21 – July 22|the crab|water
Leo|July 23 – August 22|the lion|fire
Virgo|August 23 – September 22|the maiden|earth
Libra|September 23 – October 22|the scales|air
Scorpio|October 23 – November 21|the scorpion|water
Sagittarius|November 22 – December 21|the archer|fire
Capricorn|December 22 – January 19|the goat|earth
Aquarius|January 20 – February 18|the water bearer|air
Pisces|February 19 – March 20|the fish|water`);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const BIRTHSTONE = ["garnet", "amethyst", "aquamarine (or bloodstone)", "diamond", "emerald", "pearl, moonstone or alexandrite", "ruby", "peridot (or spinel)", "sapphire", "opal or tourmaline", "topaz or citrine", "turquoise, tanzanite or zircon"];
const FLOWER = ["carnation and snowdrop", "violet and primrose", "daffodil", "daisy and sweet pea", "lily of the valley and hawthorn", "rose and honeysuckle", "larkspur and water lily", "gladiolus and poppy", "aster and morning glory", "marigold and cosmos", "chrysanthemum", "narcissus and holly"];
const ANNIV = rows(`1|paper
2|cotton
3|leather
4|fruit and flowers (modern: linen or silk)
5|wood
6|iron (or sugar)
7|wool or copper
8|bronze
9|pottery (or willow)
10|tin or aluminum
11|steel
12|silk or linen
13|lace
14|ivory (today often gold jewelry)
15|crystal
20|china
25|silver
30|pearl
35|coral (or jade)
40|ruby
45|sapphire
50|gold
55|emerald
60|diamond
70|platinum
75|diamond (or gold)`);

function codes(t: string, now: Date): string | null {
  const letter = /\b(?:nato|phonetic|military|police)\b.*\bfor (?:the letter )?([a-z])\b|\bwhat is ([a-z]) in (?:the )?(?:nato|phonetic|military)\b/.exec(t);
  if (letter) { const l = (letter[1] ?? letter[2]).toUpperCase(); return `${l} is "${NATO[l.charCodeAt(0) - 65]}" in the NATO phonetic alphabet.`; }
  if (/\b(nato|phonetic|military) alphabet\b/.test(t)) return `The NATO phonetic alphabet: ${NATO.join(", ")}.`;
  const morse = /\bmorse code (?:for|of)\s+["']?([a-z0-9 ]{1,20}?)["']?\??$|\b(?:how do you say|what is|what's)\s+["']?([a-z0-9 ]{1,20}?)["']? in morse( code)?\b|\bsos in morse\b/.exec(t);
  if (morse) { const w = (morse[1] ?? morse[2] ?? "sos").trim(); return `"${w.toUpperCase()}" in Morse code: ${w.split("").map((c) => (c === " " ? "/" : MORSE[c] ?? "?")).join(" ")}`; }
  const g = /\bgreek (?:letter|alphabet)\b/.test(t) ? GREEK.find((x) => new RegExp(`\\b${x.split(" ")[0].toLowerCase()}\\b`).test(t)) : undefined;
  if (g) { const [n, U, l] = g.split(" "); return `${n} is the Greek letter ${U} (capital) / ${l} (small), number ${GREEK.indexOf(g) + 1} of 24.`; }
  if (/\bgreek alphabet\b/.test(t)) return `The Greek alphabet has 24 letters: ${GREEK.map((x) => x.split(" ")[0]).join(", ")}.`;
  if (/\b(zodiac|star sign|sign|horoscope|astrology)\b/.test(t)) {
    const z = ZODIAC.find((x) => new RegExp(`\\b${x[0].toLowerCase()}\\b`).test(t));
    if (z) return `${z[0]} (${z[2]}, a ${z[3]} sign) runs ${z[1]}.`;
    const m = MONTHS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t)), d = Number(/\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(t)?.[1] ?? 0);
    if (m >= 0 && d) {
      const starts = [[0, 20], [1, 19], [2, 21], [3, 20], [4, 21], [5, 21], [6, 23], [7, 23], [8, 23], [9, 23], [10, 22], [11, 22]];
      // Aquarius starts Jan 20 (index 10 in ZODIAC), and so on.
      const order = [10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      const i = d >= starts[m][1] ? order[m] : order[(m + 11) % 12];
      return `Someone born on ${cap(MONTHS[m])} ${d} is a ${ZODIAC[i][0]} (${ZODIAC[i][1]}).`;
    }
    if (/\bsigns\b/.test(t)) return `The 12 zodiac signs: ${ZODIAC.map((x) => x[0]).join(", ")}.`;
  }
  const mi = MONTHS.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t));
  if (/\bbirthstone\b/.test(t) && mi >= 0) return `${cap(MONTHS[mi])}'s birthstone is ${BIRTHSTONE[mi]}.`;
  if (/\bbirth ?flower\b|\bflower (?:for|of) (?:the month|[a-z]+)\b/.test(t) && mi >= 0) return `${cap(MONTHS[mi])}'s birth flower${/ and /.test(FLOWER[mi]) ? "s are" : " is"} ${FLOWER[mi]}.`;
  const an = /\b(\d{1,2})(?:st|nd|rd|th)? (?:wedding )?anniversary\b/.exec(t);
  if (an) { const r = ANNIV.find((x) => Number(x[0]) === Number(an[1])); if (r) return `The traditional ${an[1]}${["th", "st", "nd", "rd"][Number(an[1]) % 10 > 3 || [11, 12, 13].includes(Number(an[1]) % 100) ? 0 : Number(an[1]) % 10] ?? "th"} anniversary gift is ${r[1]}.`; }
  void now;
  return null;
}

export const know3Count = () => SUPER_BOWL.length + WORLD_SERIES.length + NBA.length + STANLEY.length + WORLD_CUP.length * 2 + WOMENS_CUP.length * 2 + SUMMER.length + WINTER.length
  + CITIES.length * 2 + STATE_INFO.length * 3 + LANGS.length * PHRASES.length + FORMULAS.length + LANDMARKS.length + DOGS.length + CARS.length * 2 + COMPANIES.length * 2 + TEAMS.length
  + NATO.length + Object.keys(MORSE).length + GREEK.length + ZODIAC.length * 2 + 12 * 2 + ANNIV.length;

/** Everything in this file, for a question it understands. */
export function extraAnswer(q: string): string | null {
  const t = plainWords(q).join(" ");
  return champion(t) ?? phrase(t) ?? formula(t) ?? codes(t, new Date()) ?? usPlaces(q, t) ?? things(q, t);
}
