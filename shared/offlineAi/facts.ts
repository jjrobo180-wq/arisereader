// Arise Offline AI: common knowledge, stable facts only (nothing that changes from year to year, like who holds an
// office or a population count). Each fact is found by its words: every group must be in the question
// ("boil|boiling water" = one of boil/boiling, and water). Written Dec 22, 2026; the admin adds more as data
// (server/offlineAi.ts), and those reach every device with no app update.

import { libraryFacts } from "./library";
import { parseQa, QA } from "./qa";
import { packQa, onPackChange } from "./pack";
import { NOW_QA } from "./now";
import { QA2 } from "./qa2";
import { QA3 } from "./qa3";
import { QA4 } from "./qa4";
import { QA5 } from "./qa5";
import { QA6 } from "./qa6";
import { editDistance, allowed, extraKnown } from "./fuzzy";

export type Fact = { k: string; a: string; /** The word groups, when made by a table (otherwise read from k). */ g?: string[][] };

export const FACTS: Fact[] = [
  // Science
  { k: "boil|boils|boiling water", a: "Water boils at 100°C (212°F) at sea level. It boils at a lower temperature higher up, about 95°C (203°F) in Denver." },
  { k: "freeze|freezes|freezing water", a: "Water freezes at 0°C (32°F)." },
  { k: "speed light", a: "Light travels about 299,792 km per second (about 186,282 miles per second) in a vacuum." },
  { k: "speed sound", a: "Sound travels about 343 meters per second (about 767 mph) in air at room temperature." },
  { k: "gravity earth|acceleration", a: "Gravity on Earth pulls at about 9.8 m/s² (32 ft/s²)." },
  { k: "photosynthesis", a: "Photosynthesis is how plants make food: they use sunlight, water and carbon dioxide to make sugar (glucose), and give off oxygen." },
  { k: "dna", a: "DNA (deoxyribonucleic acid) is the molecule that carries the genetic instructions for living things. It's shaped like a twisted ladder called a double helix." },
  { k: "atom", a: "An atom is the smallest unit of an element. It has a nucleus of protons and neutrons, with electrons around it." },
  { k: "states matter", a: "The three common states of matter are solid, liquid and gas. Plasma is a fourth, found in stars and lightning." },
  { k: "water formula|h2o|chemical water", a: "Water is H₂O: two hydrogen atoms and one oxygen atom." },
  { k: "air made|air composed|atmosphere made", a: "Air is about 78% nitrogen, 21% oxygen, and about 1% argon, with a little carbon dioxide and other gases." },
  { k: "sky blue", a: "The sky looks blue because air scatters blue sunlight more than red light (Rayleigh scattering)." },
  { k: "rainbow colors|colors rainbow|roygbiv", a: "A rainbow's colors are red, orange, yellow, green, blue, indigo and violet (ROY G BIV)." },
  { k: "primary colors", a: "For paint, the traditional primary colors are red, yellow and blue. For light (screens), they're red, green and blue." },
  { k: "pi", a: "Pi (π) is about 3.14159. It's a circle's circumference divided by its diameter." },
  { k: "pythagorean|pythagoras", a: "The Pythagorean theorem: in a right triangle, a² + b² = c², where c is the longest side (the hypotenuse)." },
  { k: "area circle", a: "The area of a circle is π × r² (pi times the radius squared)." },
  { k: "prime number", a: "A prime number has exactly two factors, 1 and itself: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29…" },
  { k: "absolute zero", a: "Absolute zero is −273.15°C (−459.67°F), or 0 kelvin, the coldest anything can be." },
  { k: "mammal", a: "Mammals are warm-blooded animals with hair or fur that feed their young milk. Humans, dogs, whales and bats are mammals." },
  { k: "largest animal|biggest animal", a: "The blue whale is the largest animal ever known, up to about 30 m (100 ft) long." },
  { k: "fastest animal|fastest land animal", a: "The cheetah is the fastest land animal, up to about 110 km/h (70 mph). The peregrine falcon is fastest overall, diving at over 300 km/h (186 mph)." },
  { k: "tallest animal", a: "The giraffe is the tallest animal, up to about 5.5 m (18 ft)." },
  // The human body
  { k: "bones body|bones adult|bones human", a: "An adult human has 206 bones. Babies are born with about 270, and some fuse as they grow." },
  { k: "teeth adult|adult teeth", a: "Adults usually have 32 teeth (including 4 wisdom teeth). Children have 20 baby teeth." },
  { k: "heart chambers|chambers heart", a: "The human heart has four chambers: two atria on top and two ventricles below." },
  { k: "largest organ|biggest organ", a: "The skin is the body's largest organ. The liver is the largest internal organ." },
  { k: "blood types", a: "The main blood types are A, B, AB and O, each positive or negative. O negative can be given to anyone; AB positive can receive any type." },
  { k: "normal body temperature|body temp", a: "Normal body temperature is about 98.6°F (37°C), and it naturally varies a little. A fever is usually 100.4°F (38°C) or higher." },
  { k: "fever", a: "A fever is usually a temperature of 100.4°F (38°C) or higher. Call a doctor for a high or lasting fever, or any fever in a baby under 3 months." },
  { k: "resting heart rate|normal heart rate|normal pulse", a: "A normal resting heart rate for adults is 60 to 100 beats per minute." },
  { k: "normal blood pressure", a: "Normal blood pressure for adults is under 120/80 mmHg." },
  { k: "sleep adults|hours sleep|much sleep", a: "Adults need 7 or more hours of sleep a night. Teens need 8 to 10, and school-age kids 9 to 12." },
  { k: "much water drink|water should drink|water day", a: "A common guide is about 15.5 cups (3.7 L) of fluids a day for men and about 11.5 cups (2.7 L) for women, including water from food and other drinks. Needs go up with heat and exercise." },
  { k: "calories pound", a: "A pound of body fat holds about 3,500 calories." },
  { k: "protein calories|calories gram protein", a: "Protein and carbohydrates have about 4 calories per gram; fat has about 9; alcohol about 7." },
  // First aid (basics only; for emergencies call 911)
  { k: "cpr", a: "For adult CPR: call 911, then push hard and fast in the center of the chest, at least 2 inches deep, 100 to 120 times a minute, letting the chest come back up each time. Use an AED as soon as one is there. A CPR class is the best way to learn." },
  { k: "choking", a: "If an adult is choking and can't cough, talk or breathe: call 911 and give abdominal thrusts (the Heimlich maneuver), standing behind them with your fist just above the belly button, pressing in and up." },
  { k: "stroke signs|signs stroke", a: "Signs of a stroke (BE FAST): Balance loss, Eyes (vision trouble), Face drooping, Arm weakness, Speech trouble, Time to call 911 right away." },
  { k: "heart attack signs|signs heart attack", a: "Signs of a heart attack include chest pain or pressure, pain in the arm, back, neck or jaw, shortness of breath, cold sweat, nausea or lightheadedness. Call 911 right away." },
  { k: "poison control", a: "US Poison Control: call 1-800-222-1222, any time, for free help." },
  { k: "emergency number", a: "In the US and Canada, call 911 for emergencies. In Europe it's 112; in the UK, 999 or 112." },
  { k: "burn treat|treat burn|burn first aid", a: "For a minor burn, cool it under cool (not cold) running water for about 10 to 20 minutes, then cover it loosely. Don't use ice or butter. Get help for large, deep or face burns." },
  // Earth and space
  { k: "continents", a: "There are 7 continents: Asia, Africa, North America, South America, Antarctica, Europe and Australia (Oceania)." },
  { k: "oceans", a: "The five oceans are the Pacific, Atlantic, Indian, Southern and Arctic. The Pacific is the largest and deepest." },
  { k: "largest ocean|biggest ocean", a: "The Pacific is the largest ocean, covering about a third of Earth's surface." },
  { k: "tallest mountain|highest mountain|mount everest|everest", a: "Mount Everest is the highest mountain above sea level, about 8,849 m (29,032 ft)." },
  { k: "longest river", a: "The Nile (about 6,650 km, or 4,130 miles) is usually listed as the longest river; some measurements put the Amazon slightly longer." },
  { k: "largest desert|biggest desert", a: "Antarctica is the largest desert (deserts are places with very little rain). The Sahara is the largest hot desert." },
  { k: "largest country|biggest country", a: "Russia is the largest country by area. Canada is second." },
  { k: "smallest country", a: "Vatican City is the smallest country, about 0.44 km² (110 acres)." },
  { k: "most populous country|most people country|largest population", a: "India has the most people, having passed China in 2023." },
  { k: "deepest ocean|deepest point|mariana trench", a: "The deepest point in the ocean is the Challenger Deep in the Mariana Trench, about 10,900 m (35,800 ft) down." },
  { k: "tallest building", a: "The Burj Khalifa in Dubai is the tallest building, 828 m (2,717 ft)." },
  { k: "largest state|biggest state", a: "Alaska is the largest US state by area; Texas is second. California has the most people." },
  { k: "smallest state", a: "Rhode Island is the smallest US state by area." },
  { k: "distance sun|far sun|earth sun", a: "Earth is about 150 million km (93 million miles) from the Sun. Sunlight takes about 8 minutes and 20 seconds to reach us." },
  { k: "distance moon|far moon|earth moon", a: "The Moon is about 384,400 km (238,900 miles) from Earth on average." },
  { k: "sun star", a: "Yes, the Sun is a star, a yellow dwarf about 4.6 billion years old." },
  { k: "pluto", a: "Pluto was reclassified as a dwarf planet in 2006. It's smaller than Earth's Moon." },
  { k: "moon landing|first man moon|walk moon", a: "Apollo 11 landed on the Moon on July 20, 1969. Neil Armstrong was the first person to walk on it, followed by Buzz Aldrin." },
  { k: "earth old|age earth", a: "Earth is about 4.5 billion years old." },
  { k: "seasons", a: "Seasons happen because Earth is tilted about 23.5 degrees, so each half gets more direct sunlight for part of the year." },
  { k: "days year", a: "A year has 365 days, or 366 in a leap year. Leap years come every 4 years, except century years not divisible by 400." },
  { k: "solar eclipse", a: "A solar eclipse is when the Moon passes between the Sun and Earth and blocks the Sun's light. Never look at it without proper eclipse glasses." },
  // US government and history
  { k: "branches government", a: "The US government has three branches: legislative (Congress makes laws), executive (the President carries them out) and judicial (the courts interpret them)." },
  { k: "how many states", a: "The United States has 50 states." },
  { k: "how many senators|senators", a: "The US Senate has 100 senators, two from each state, elected for 6-year terms." },
  { k: "representatives house|house representatives", a: "The US House of Representatives has 435 voting members, with 2-year terms, divided among states by population." },
  { k: "supreme court justices|justices supreme court", a: "The US Supreme Court has 9 justices, appointed for life." },
  { k: "president term|term president", a: "A US President serves a 4-year term and can be elected at most twice." },
  { k: "amendments constitution|constitution amendments", a: "The US Constitution has 27 amendments. The first 10 are the Bill of Rights." },
  { k: "bill rights", a: "The Bill of Rights is the first 10 amendments to the US Constitution, ratified in 1791. The First protects freedom of speech, religion, press, assembly and petition." },
  { k: "declaration independence", a: "The Declaration of Independence was adopted on July 4, 1776. It was written mainly by Thomas Jefferson." },
  { k: "constitution written|constitution signed", a: "The US Constitution was signed on September 17, 1787, in Philadelphia, and took effect in 1789." },
  { k: "first president", a: "George Washington was the first President of the United States (1789–1797)." },
  { k: "lincoln", a: "Abraham Lincoln was the 16th President (1861–1865). He led the country through the Civil War and issued the Emancipation Proclamation." },
  { k: "civil war", a: "The American Civil War was fought from 1861 to 1865." },
  { k: "world war ii|world war 2|ww2|wwii|second world war", a: "World War II lasted from 1939 to 1945." },
  { k: "world war i|world war 1|ww1|wwi|first world war", a: "World War I lasted from 1914 to 1918." },
  { k: "titanic", a: "The Titanic sank on April 15, 1912, after hitting an iceberg on its first voyage." },
  { k: "berlin wall", a: "The Berlin Wall fell on November 9, 1989." },
  { k: "voting age", a: "The voting age in the US is 18 (the 26th Amendment, 1971)." },
  { k: "national anthem", a: "The US national anthem is \"The Star-Spangled Banner\", written by Francis Scott Key in 1814." },
  { k: "stripes flag|flag stripes|stars flag", a: "The US flag has 13 stripes for the original colonies and 50 stars for the states." },
  // Arts and words
  { k: "mona lisa", a: "Leonardo da Vinci painted the Mona Lisa. It hangs in the Louvre in Paris." },
  { k: "romeo juliet|hamlet|macbeth", a: "William Shakespeare wrote it. He lived from 1564 to 1616." },
  { k: "starry night", a: "Vincent van Gogh painted The Starry Night in 1889." },
  { k: "days week", a: "The days of the week: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday." },
  { k: "months year|months order", a: "The months: January, February, March, April, May, June, July, August, September, October, November, December." },
  { k: "days february", a: "February has 28 days, or 29 in a leap year." },
  { k: "days month|thirty days", a: "30 days have September, April, June and November. February has 28 (29 in a leap year). The rest have 31." },
  { k: "noun", a: "A noun is a word for a person, place, thing or idea (teacher, park, book, happiness)." },
  { k: "verb", a: "A verb is an action or being word (run, think, is)." },
  { k: "adjective", a: "An adjective describes a noun (a red car, a happy dog)." },
  { k: "adverb", a: "An adverb describes a verb, adjective or another adverb, often ending in -ly (quickly, very)." },
  { k: "olympics", a: "The Summer and Winter Olympic Games are each held every 4 years, two years apart." },
  // Cooking and food safety (USDA)
  { k: "chicken temperature|temperature chicken|poultry temperature|turkey temperature|chicken done", a: "Cook chicken and turkey (and any ground poultry) to 165°F (74°C)." },
  { k: "ground beef temperature|burger temperature|hamburger temperature", a: "Cook ground beef, pork and lamb to 160°F (71°C)." },
  { k: "steak temperature|pork temperature|pork chop temperature|roast temperature", a: "Cook beef, pork, veal and lamb steaks, chops and roasts to 145°F (63°C), then let them rest 3 minutes. (For steak: rare is about 125°F, medium about 140°F before resting, if you choose to eat it less done.)" },
  { k: "fish temperature|salmon temperature", a: "Cook fish to 145°F (63°C), until it's opaque and flakes with a fork." },
  { k: "leftovers temperature|reheat", a: "Reheat leftovers to 165°F (74°C)." },
  { k: "fridge temperature|refrigerator temperature", a: "Keep your fridge at 40°F (4°C) or below, and your freezer at 0°F (−18°C)." },
  { k: "food out|leave food|sit out", a: "Don't leave food out more than 2 hours (1 hour if it's above 90°F / 32°C)." },
  { k: "leftovers last|leftovers fridge", a: "Leftovers keep about 3 to 4 days in the fridge. Freeze them to keep longer." },
  { k: "buttermilk substitute|substitute buttermilk", a: "For 1 cup of buttermilk: put 1 tablespoon of lemon juice or white vinegar in a cup and fill it with milk. Let it sit 5 minutes." },
  { k: "egg substitute|substitute egg|replace egg", a: "For one egg in baking: 1 tablespoon ground flaxseed mixed with 3 tablespoons water (let it sit 5 minutes), or 1/4 cup applesauce or mashed banana." },
  { k: "baking powder substitute|substitute baking powder", a: "For 1 teaspoon of baking powder: 1/4 teaspoon baking soda plus 1/2 teaspoon cream of tartar." },
  { k: "self rising flour|self-rising flour", a: "For 1 cup of self-rising flour: 1 cup all-purpose flour, 1 1/2 teaspoons baking powder and 1/4 teaspoon salt." },
  { k: "long cook chicken|long bake chicken|chicken breast oven|long chicken oven", a: "Bake boneless chicken breasts at 400°F (200°C) for about 20 to 25 minutes, or a whole chicken at 375°F (190°C) for about 20 minutes per pound. It's done at 165°F (74°C) inside." },
  { k: "long cook turkey|long turkey oven|turkey per pound", a: "Roast a thawed turkey at 325°F (163°C) for about 13 to 15 minutes per pound (unstuffed), until it reaches 165°F (74°C) in the thickest part of the thigh." },
  { k: "long thaw turkey|thaw turkey", a: "Thaw a turkey in the fridge: allow about 24 hours for every 4 to 5 pounds." },
  { k: "long cook steak|steak minutes", a: "For a 1-inch steak in a hot pan, about 4 to 5 minutes per side for medium-rare (130–135°F before resting) to medium. Let it rest 5 minutes." },
  { k: "long bake potato|baked potato long", a: "Bake potatoes at 400°F (200°C) for about 45 to 60 minutes, until a fork slides in easily." },
  { k: "hard boil egg|boil eggs|boiled eggs", a: "Hard-boiled eggs: put eggs in a pot, cover with cold water, bring to a boil, turn off the heat, cover, and let them sit 10 to 12 minutes. Then cool them in ice water." },
  { k: "cook rice|rice water", a: "White rice: about 1 cup of rice to 2 cups of water. Bring to a boil, cover, and simmer on low for about 18 minutes, then let it rest 5." },
  { k: "cook pasta|boil pasta", a: "Boil pasta in plenty of salted water, stirring now and then, for the time on the box (usually 8 to 12 minutes) until it's tender but still a little firm." },
  // Money and everyday
  { k: "compound interest", a: "Compound interest is interest earned on both your money and the interest it already earned, so savings grow faster over time." },
  { k: "credit score", a: "A credit score (FICO) runs from 300 to 850. Paying on time and keeping balances low help it most." },
  { k: "rule 72", a: "The rule of 72: divide 72 by the yearly interest rate to estimate how many years it takes money to double (at 8%, about 9 years)." },
  { k: "time zones us|us time zones", a: "The main US time zones are Eastern, Central, Mountain and Pacific, plus Alaska and Hawaii." },
  { k: "daylight saving", a: "In most of the US, daylight saving time starts the second Sunday in March (clocks go forward an hour) and ends the first Sunday in November (back an hour). Hawaii and most of Arizona don't change." },
  { k: "spring forward|fall back", a: "Spring forward, fall back: clocks go ahead an hour in March and back an hour in November in most of the US." },
  { k: "dozen", a: "A dozen is 12. A baker's dozen is 13, and a gross is 144 (a dozen dozens)." },
  { k: "feet mile", a: "There are 5,280 feet in a mile." },
  { k: "zodiac signs", a: "The 12 zodiac signs: Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces." },
  { k: "anniversary gifts|wedding anniversary", a: "Traditional anniversary gifts: 1st paper, 5th wood, 10th tin, 15th crystal, 20th china, 25th silver, 30th pearl, 40th ruby, 50th gold, 60th diamond." },
  { k: "birthstone", a: "Birthstones by month: January garnet, February amethyst, March aquamarine, April diamond, May emerald, June pearl, July ruby, August peridot, September sapphire, October opal, November topaz, December turquoise." },
];

// Words people say for the same thing.
const SAME: [RegExp, string][] = [[/\btemps?\b|\bhow hot\b|\bdegrees\b/g, "temperature"], [/\bfridge\b/g, "fridge refrigerator"], [/\bcook(ed|ing)?\b/g, "cook"]];
const tok = (s: string) => { let t = s.toLowerCase().replace(/[’']/g, "'").replace(/'s\b/g, ""); for (const [re, w] of SAME) t = t.replace(re, w); return ` ${t.replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim()} `; };
const has = (t: string, w: string) => t.includes(` ${w} `) || t.includes(` ${w}s `) || (w.includes(" ") && t.includes(w));
/** The groups of a fact: "boil|boils|boiling water" → [["boil","boils","boiling"],["water"]], keeping multi-word alternatives together. */
export function groupsOf(k: string): string[][] {
  // Alternatives with spaces ("ground beef temperature|burger temperature") are whole phrases split on |;
  // single words separated by spaces are separate groups.
  if (k.includes("|") && k.split("|").some((x) => x.includes(" "))) {
    const alts = k.split("|");
    if (alts.every((a) => a.trim().split(" ").length > 1)) return [alts.map((a) => a.trim())].map((g) => g);
    // "boil|boils|boiling water": the last alternative carries the other groups.
    const last = alts[alts.length - 1].trim().split(" ");
    return [[...alts.slice(0, -1).map((a) => a.trim()), last[0]], ...last.slice(1).map((w) => [w])];
  }
  return k.split(" ").map((g) => g.split("|"));
}
function matches(t: string, groups: string[][]): boolean {
  if (groups.length === 1 && groups[0].some((a) => a.includes(" "))) return groups[0].some((phrase) => phrase.split(" ").every((w) => has(t, w)));
  return groups.every((g) => g.some((w) => has(t, w)));
}

let every: { f: Fact; g: string[][] }[] | null = null;
let vocab: Set<string> | null = null;
// A new knowledge pack from the server (pack.ts) joins the built-in facts the next time they are used.
onPackChange(() => { every = null; vocab = null; packNamed = null; rarity = null; });
// Server knowledge about something with a name of two or more words ("golden gate bridge", "christ the redeemer"):
// when every word of that name is in the question, it's what was asked about, ahead of a person whose name is only
// close ("Bill Gates", "Agatha Christie").
let packNamed: { a: string; g: string[][]; name: number }[] | null = null;
// Words that ask nothing in particular ("who is the Eiffel Tower" is still just "the Eiffel Tower").
const GENERIC = new Set("who what where when which why how is are was were the a an of tell me about facts fact info information know something some do does did you can could should i my eat eats have has give get".split(" "));
export function packNameAnswer(q: string): string | null {
  packNamed ??= parseQa(packQa()).map((f) => { const g = f.g ?? groupsOf(f.k); return { a: f.a, g, name: g.filter((x) => x.length === 1 && !/^(what|is|a|an|the|who|was|does|do|of)$/.test(x[0])).length }; }).filter((x) => x.name >= 2);
  const t = tok(q);
  let best: { a: string; g: string[][] } | null = null, score = 0;
  for (const f of packNamed) if (matches(t, f.g) && f.name > score) { best = f; score = f.name; }
  if (!best) return null;
  // A more specific fact about the same thing wins ("how tall is the Eiffel Tower" gets its height, not the overview),
  // when it names the thing too.
  const other = bestFact(q), named = best.g.filter((x) => x.length === 1).map((x) => x[0]);
  const tt = fixWords(t), asksMore = other?.g.flat().filter((w) => !w.includes(" ") && has(tt, w) && !named.includes(w) && !GENERIC.has(w)).length ?? 0;
  if (other && asksMore && other.a !== best.a && other.score > keyScore(tt, best.g) + 0.5 && named.every((w) => tok(other.a).includes(` ${w}`))) return other.a;
  return best.a;
}
/** Every built-in fact (the hand-written ones, the tables, the everyday Q&A and the dated ones), made once. */
export function allFacts(): Fact[] { return built().map((x) => x.f); }
function built() {
  if (!every) {
    every = [...FACTS, ...parseQa(NOW_QA), ...parseQa(QA), ...parseQa(QA2), ...parseQa(QA3), ...parseQa(QA4), ...parseQa(QA5), ...parseQa(QA6), ...libraryFacts(), ...parseQa(packQa())].map((f) => ({ f, g: f.g ?? groupsOf(f.k) }));
    vocab = new Set(every.flatMap((x) => x.g.flat().flatMap((w) => w.split(" "))));
  }
  return every;
}
/** A word the built-in facts use (so it's spelled right, even if it looks like a misspelled command word). */
export function knownWord(w: string): boolean { built(); return vocab!.has(w) || vocab!.has(w.replace(/s$/, "")) || extraKnown(w); }
/** The question's words with misspellings of words the facts use fixed ("photosinthesis" → "photosynthesis"). */
function fixWords(t: string): string {
  built();
  return ` ${t.trim().split(" ").map((w) => {
    if (w.length < 5 || vocab!.has(w) || vocab!.has(w.replace(/s$/, ""))) return w;
    let best = w, bd = 9;
    // A word Ari knows elsewhere is left as typed; otherwise a letter or two off, two only for a long typed word
    // ("moraine" isn't a typo for "migraine").
    if (extraKnown(w)) return w;
    for (const v of vocab!) { if (v.length < 5 || Math.abs(v.length - w.length) > 2 || v[0] !== w[0]) continue; const d = editDistance(w, v, allowed(v)); if (d <= allowed(v) && (d < 2 || (allowed(w) >= 2 && w.slice(0, 3) === v.slice(0, 3))) && d < bd) { best = v; bd = d; } }
    return best;
  }).join(" ")} `;
}

/** The best fact for a question (most words matched), from the built-in ones and any the admin added. */
export function factAnswer(q: string, extra: Fact[] = []): string | null { return bestFact(q, extra)?.a ?? null; }
/** How much a fact's key says about a question (0 when it doesn't match), as factAnswer weighs it. */
export function keyScore(t: string, groups: string[][]): number {
  if (!matches(t, groups)) return 0;
  const weight = rareWeight();
  let s = 0, len = 0;
  for (const group of groups) {
    let gb = 0;
    for (const alt of group) { const parts = alt.split(" "); if (parts.every((x) => has(t, x))) { gb = Math.max(gb, parts.reduce((a, x) => a + weight(x), 0)); len += alt.length; } }
    // Between two keys that say the same, one whose word came from a long catch-all list ("what|tell|about|…|cook")
    // loses to one that asks for it by itself ("cook lentils").
    s += group.length > 6 ? gb - 0.002 : gb;
  }
  return s + len / 1000;
}
function bestFact(q: string, extra: Fact[] = []): { a: string; score: number; g: string[][] } | null {
  const t = fixWords(tok(q));
  let best: Fact | null = null, score = 0, bestG: string[][] = [];
  const pool = [...extra.map((f) => ({ f, g: groupsOf(f.k), mine: true })), ...built().map((x) => ({ ...x, mine: false }))];
  // The fact whose key says the most about the question wins: each matched word counts by how rare it is across all
  // the facts, so "chicken" + "fridge" (how long cooked chicken keeps) beats "refrigerator" alone (how a fridge works),
  // and the length of the words matched settles ties, as before.
  for (const { f, g: groups, mine } of pool) {
    const k = keyScore(t, groups);
    if (!k) continue;
    const s = k + (mine ? 0.5 : 0);
    if (s > score) { best = f; score = s; bestG = groups; }
  }
  return best ? { a: best.a, score, g: bestG } : null;
}

/** The facts that share the most words with a question, best first, for the phone's own AI model to answer from
 *  (shared/phoneAi.ts): "the Eiffel Tower" finds the Eiffel Tower's entries even when the question is worded in a way
 *  no fact matches exactly. Words that say little ("what", "about", "tell") don't count. */
export function relatedFacts(question: string, n = 4, strict = false): string[] {
  const t = fixWords(tok(question));
  const stem = (w: string) => w.replace(/(es|s)$/, "");
  const words = new Set(t.trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w)).flatMap((w) => [w, w.replace(/s$/, ""), stem(w)]));
  if (!words.size) return [];
  const pool = built();
  const weight = rareWeight(), r = rarity!;
  const asked = [...new Set(t.trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w)))];
  const scored = new Map<string, number>();
  for (const { f, g } of pool) {
    if (f.a.length > 700 || /^\(|spelling guard/i.test(f.a)) continue;
    let s = 0;
    for (const group of g) {
      let best = 0;
      for (const alt of group) { const parts = alt.split(" "); if (parts.every((x) => words.has(x))) best = Math.max(best, parts.reduce((a, x) => a + weight(x), 0)); }
      s += best;
    }
    if (!s) continue;
    // The words of the question that the answer itself uses ("spring" in "Japan's best time is spring"), and how many
    // of the question's words it covers in all: a fact about two of them beats one about a single rarer word.
    const said = r.said.get(f.a)!, keyWords = new Set(g.flat().flatMap((x) => x.split(" ")));
    let covered = 0, inKey = 0, keyWeight = 0, allWeight = 0;
    for (const w of asked) {
      const inAnswer = said.has(w) || said.has(stem(w)), key = keyWords.has(w) || keyWords.has(stem(w)) || keyWords.has(w.replace(/s$/, ""));
      if (inAnswer) s += 0.6 * weight(w);
      if (inAnswer || key) covered++;
      if (key) { inKey++; keyWeight += weight(w); }
      allWeight += weight(w);
    }
    // Strict (an answer shown on its own, as "the closest thing I know"): its key must have every word that was asked,
    // and the answer must itself use each of them ("what happens when you die" isn't about Die Hard).
    if (strict && (asked.length === 1 || covered < Math.max(2, Math.ceil(asked.length * 0.67)) || inKey < asked.length || keyWeight < allWeight * 0.75 || !asked.every((w) => saysRoot(said, w)))) continue;
    s *= covered;
    if (s > (scored.get(f.a) ?? 0)) scored.set(f.a, s);
  }
  // Only facts close to the best match, so the model isn't handed things off the point.
  const top = [...scored.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length);
  const bar = Math.max(8, (top[0]?.[1] ?? 0) * 0.6);
  return top.filter(([, v]) => v >= bar).slice(0, n).map(([a]) => a);
}
let rarity: { df: Map<string, number>; n: number; said: Map<string, Set<string>> } | null = null;
/** A word without its ending ("formed" → "form", "taxes" → "tax"). */
const root = (w: string) => w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s|ly|er)$/, "");
/** Whether an answer's words include a word with the same root. */
function saysRoot(said: Set<string>, w: string): boolean {
  const r = root(w);
  if (r.length < 3) return said.has(w);
  for (const x of said) if (root(x) === r) return true;
  return false;
}
/** How much a word of a fact's key says: rare words ("photosynthesis") far more than common ones ("old"). Also keeps
 *  each answer's own words, for relatedFacts. Made once per pack. */
function rareWeight(): (w: string) => number {
  if (!rarity) {
    const pool = built(), stem = (w: string) => w.replace(/(es|s)$/, "");
    const df = new Map<string, number>(), said = new Map<string, Set<string>>();
    for (const { f, g } of pool) {
      for (const w of new Set(g.flat().flatMap((x) => x.split(" ")).map(one))) df.set(w, (df.get(w) ?? 0) + 1);
      if (!said.has(f.a)) said.set(f.a, new Set(tok(f.a).trim().split(" ").filter((w) => w.length > 2).flatMap((w) => [w, stem(w)])));
    }
    rarity = { df, n: pool.length, said };
  }
  const r = rarity;
  return (w: string) => Math.max(0.5, Math.log(r.n / (1 + (r.df.get(one(w)) ?? 0))));
}
/** One form for a word and its plural ("lentil", "lentils"), so both count as rare as each other. */
const one = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
// The words of a request (write, plan, explain) say what to do, not what it's about, so they don't pick facts either.
const STOP = new Set("write writing draft poem story essay email letter note message caption speech toast short shorter long longer explain summarize summarise summary plan planning help ideas idea list tips suggest suggestions brainstorm describe year years old kid kids child simple simply words sentence sentences paragraph rewrite reword rephrase better nicer funny what whats when where which who whom whose why how the and for are was were is does did do can could would should will about tell me you your yours this that these those there their them they with from have has had any some more most much many give make please into onto than then also just like know need want get got its it's our out over very really thing things kind sort way ways ok okay best good great fun stuff made done off after before without under".split(" "));

/** Another fact about the same thing (for "tell me more"): the one sharing the most words with what was said, not
 *  one already given. */
export function relatedFact(about: string, not: string[]): string | null {
  const t = fixWords(tok(about));
  const words = new Set(t.trim().split(" ").filter((w) => w.length > 3 && !/^(what|when|where|which|about|there|their|that|this|with|from|have|does|many|much|long|tell)$/.test(w)));
  let best: string | null = null, score = 0;
  for (const { f, g } of built()) {
    if (not.includes(f.a)) continue;
    // The thing it's about (its first word group) must be one of the words said.
    if (!g[0].some((w) => words.has(w))) continue;
    const s = g.flat().filter((w) => words.has(w)).length;
    if (s > score) { best = f.a; score = s; }
  }
  return best;
}
