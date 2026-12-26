// Knowledge batch 74 for Arise Offline AI (Dec 25, 2026), sent from the server: foreign words and phrases used in
// English (Latin, French, German, Yiddish, Japanese and more), the 12 Western zodiac signs, the Chinese
// zodiac animal for every year from 1924 to 2031, and what astrology and Chinese tradition say about each sign and
// animal. (The sign for a birthday is worked out by the app itself.) Probed first: "carpe diem", "schadenfreude", "ad hoc", "bona fide" and about 60 more phrases weren't known,
// "what is a Gemini like" got Google's Gemini, and "the Chinese zodiac for 1990" got the night-sky zodiac.
// Phrase rows: "phrase|other spellings, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

export const PHRASES = `
carpe diem|carpe diem meaning|"Carpe diem" is Latin for "seize the day," meaning make the most of the present instead of waiting for the future. It comes from a poem by the Roman poet Horace, written in 23 BC, and was made famous again by the 1989 film Dead Poets Society.
schadenfreude|schadenfreude meaning|Schadenfreude is a German word for the pleasure some people feel at someone else's misfortune, from "Schaden" (harm) and "Freude" (joy). English borrowed it because it has no single word of its own for that feeling.
ad hoc|ad-hoc|"Ad hoc" is Latin for "for this," meaning made or done for one particular purpose, often quickly, rather than planned in general, like an ad hoc committee formed for one problem or an ad hoc solution.
bona fide|bonafide|"Bona fide" is Latin for "in good faith," meaning genuine or real, made without intent to deceive, like a bona fide offer or a bona fide expert. In law, a bona fide purchaser is one who bought something honestly.
per se|perse|"Per se" is Latin for "by itself" or "in itself," meaning intrinsically, considered alone: "The plan isn't bad per se, but the timing is wrong." It's often misspelled "per say."
quid pro quo|quid-pro-quo|"Quid pro quo" is Latin for "something for something," meaning a favor or advantage given in exchange for something else. In politics and law, it often refers to an improper trade, like a favor in return for a payment.
status quo|the status quo|"Status quo" is Latin for "the state in which," meaning the existing state of affairs, the way things are now: "Some people want change; others prefer the status quo."
vice versa|viceversa|"Vice versa" is Latin for "the position being turned," meaning the other way around: "Cats chase dogs, and vice versa," means dogs also chase cats.
alma mater|almamater|"Alma mater" is Latin for "nourishing mother," meaning the school, college or university someone attended; it can also mean a school's official song.
a priori|apriori|"A priori" is Latin for "from what comes before," meaning knowledge that comes from reasoning rather than experience or evidence, like "all bachelors are unmarried." Its opposite is "a posteriori," knowledge based on experience.
pro bono|probono,pro bono work|"Pro bono" is short for the Latin "pro bono publico," "for the public good," meaning professional work, especially legal work, done for free for people or groups who can't afford it.
in situ|insitu|"In situ" is Latin for "in place," meaning in the original or natural position, like an artifact studied in situ where it was found, or cancer in situ that hasn't spread.
ad nauseam|ad nauseum|"Ad nauseam" is Latin for "to sickness," meaning repeated so often or so long that it becomes annoying: "He talked about his car ad nauseam."
mea culpa|meaculpa|"Mea culpa" is Latin for "through my fault," a phrase from an old Catholic prayer of confession. In English, it means an admission that you were wrong or to blame.
caveat emptor|caveat emptor meaning|"Caveat emptor" is Latin for "let the buyer beware," a principle that buyers are responsible for checking the quality of what they buy before purchase. Modern consumer protection laws have limited it.
e pluribus unum|epluribus unum|"E pluribus unum" is Latin for "out of many, one," the traditional motto of the United States, on the Great Seal and on coins, referring to the union of the states. "In God We Trust" became the official national motto in 1956.
persona non grata|persona-non-grata|"Persona non grata" is Latin for "unwelcome person." In diplomacy, it's a formal declaration that a foreign diplomat is no longer accepted, usually forcing them to leave; in everyday speech, it means someone unwelcome.
magnum opus|magnum-opus|"Magnum opus" is Latin for "great work," meaning the greatest or most important work of a writer, artist or composer, like Michelangelo's Sistine Chapel ceiling.
tabula rasa|tabularasa|"Tabula rasa" is Latin for "scraped tablet," meaning a blank slate: the idea, from philosopher John Locke and others, that people are born without built-in ideas and learn everything from experience. It also means a fresh start.
terra firma|terrafirma|"Terra firma" is Latin for "firm land," meaning dry land, as opposed to sea or air: "After the stormy flight, we were glad to be back on terra firma."
non sequitur|nonsequitur|"Non sequitur" is Latin for "it does not follow," meaning a statement that doesn't logically follow from what came before, or a sudden, unrelated remark in a conversation.
per capita|percapita|"Per capita" is Latin for "by heads," meaning per person, an average for each individual in a population, like income per capita, a country's total income divided by its number of people.
prima facie|primafacie|"Prima facie" is Latin for "at first sight," meaning accepted as correct until proven otherwise. In law, a prima facie case has enough evidence to go forward unless it's disproved.
modus operandi|modus operandi meaning|"Modus operandi" is Latin for "mode of operating," meaning someone's usual way of doing something, often abbreviated M.O. Police use it to describe a criminal's typical methods.
alter ego|alterego|"Alter ego" is Latin for "other self," meaning a second personality or identity, like a superhero's secret identity, a performer's stage persona, or a close friend who's like a second self.
bon appetit|bon appétit|"Bon appétit" is French for "good appetite," said before a meal to wish people an enjoyable one, like "enjoy your meal." The usual reply is "merci" (thank you) or "vous aussi" (you too).
c'est la vie|cest la vie|"C'est la vie" is French for "that's life," said to accept something disappointing that can't be changed, like "oh well, that's how things go."
joie de vivre|joie-de-vivre|"Joie de vivre" is French for "joy of living," meaning a cheerful enjoyment of life and its pleasures: "Her joie de vivre made everyone around her happy."
raison d'etre|raison d'être,raison detre|"Raison d'être" is French for "reason for being," meaning the most important reason or purpose for someone's or something's existence: "Music was his raison d'être."
faux pas|fauxpas|"Faux pas" is French for "false step," meaning an embarrassing social mistake, like calling someone by the wrong name or breaking an etiquette rule. The plural is also "faux pas."
coup d'etat|coup d'état,coup|"Coup d'état" is French for "blow of state," meaning a sudden, illegal seizure of a government, usually by a small group like the military. It's often shortened to "coup," and the "p" is silent.
avant garde|avant-garde|"Avant-garde" is French for "advance guard," meaning new, experimental ideas or people in art, music or culture who push beyond what's accepted, ahead of their time.
je ne sais quoi|jenesaisquoi|"Je ne sais quoi" is French for "I don't know what," meaning a pleasing quality that's hard to describe or name: "The café has a certain je ne sais quoi."
rendezvous|rendez vous,rendez-vous|"Rendezvous" is French for "present yourselves," meaning a planned meeting at a set time and place, or the place itself. In space, it's when two spacecraft meet in orbit.
tete a tete|tête-à-tête,tete-a-tete|"Tête-à-tête" is French for "head to head," meaning a private conversation between two people, or something done face to face.
nom de plume|pen name|"Nom de plume" is French for "pen name," meaning a made-up name an author writes under, like Mark Twain, the pen name of Samuel Clemens, or George Eliot, of Mary Ann Evans.
hors d'oeuvre|hors d'oeuvres,horderves|"Hors d'oeuvre" is French for "outside the work," meaning a small appetizer served before a meal, like canapés or stuffed mushrooms. It's pronounced "or-DURV."
a la carte|à la carte,ala carte|"À la carte" is French for "by the menu," meaning dishes ordered and priced separately rather than as a set meal. It also means choosing and paying only for the items you want, like à la carte TV channels.
cul de sac|cul-de-sac|"Cul-de-sac" is French for "bottom of the bag," meaning a dead-end street with a circle at the end for turning around. It can also mean a situation with no way forward.
wanderlust|wanderlust meaning|Wanderlust is a German word for a strong desire to travel and explore the world, from "wandern" (to hike or wander) and "Lust" (desire).
doppelganger|doppelgänger|A doppelgänger is a German word for "double walker," meaning a person who looks exactly like someone else, a look-alike. In folklore, seeing your own doppelgänger was an omen of bad luck.
kitsch|kitschy|Kitsch, from German, means art, decorations or objects in poor or showy taste that some people enjoy ironically, like garden gnomes, lava lamps or souvenir snow globes.
wunderkind|wunderkinds|Wunderkind is German for "wonder child," meaning a child prodigy or someone who achieves great success very young, like Mozart, who composed music at age 5.
hygge|hygge meaning|Hygge (pronounced "HOO-gah") is a Danish and Norwegian word for a cozy, warm, content feeling, often from simple pleasures like candles, blankets, hot drinks and time with friends during long winters.
ikigai|ikigai meaning|Ikigai is a Japanese word meaning "a reason for being," the thing that makes life worth living and gives you a sense of purpose, like work you love, family or a hobby.
wabi sabi|wabi-sabi|Wabi-sabi is a Japanese view of beauty that finds it in things that are imperfect, simple, natural and impermanent, like a handmade, slightly uneven tea bowl or moss on old stone.
kaizen|kaizen meaning|Kaizen is a Japanese word for "change for the better," meaning continuous improvement through small, steady changes. It became famous through Japanese manufacturing, especially Toyota.
que sera sera|qué será será|"Que sera, sera" means "whatever will be, will be," an attitude of accepting the future. The phrase is often thought to be Spanish but isn't correct Spanish; it was made famous by a 1956 song sung by Doris Day.
hasta la vista|hasta la vista baby|"Hasta la vista" is Spanish for "until the sight," meaning "see you later" or "goodbye." It became famous in English from the line "Hasta la vista, baby" in the 1991 film Terminator 2.
chutzpah|chutzpa,hutzpah|Chutzpah is a Yiddish word for boldness or nerve, sometimes admirable courage and sometimes shameless rudeness, like asking for a raise on your first day of work.
schmooze|schmoozing|To schmooze, from Yiddish, means to chat in a friendly, persuasive way, often to make social or business connections, like schmoozing at a networking event.
mazel tov|mazal tov|"Mazel tov" is a Hebrew and Yiddish phrase meaning "good luck" or, in practice, "congratulations," said at happy events like weddings, births and bar and bat mitzvahs.
aloha|aloha meaning|Aloha is a Hawaiian word used for hello and goodbye, but it also means love, compassion and kindness. The "aloha spirit" describes the warm, welcoming way of life in Hawaii.
ohana|ohana meaning|ʻOhana is a Hawaiian word for family, in a broad sense that includes extended family, close friends and others you choose to care for, not only blood relatives.
hakuna matata|hakuna matata meaning|"Hakuna matata" is a Swahili phrase meaning "no worries" or "there are no problems," used in East Africa, and made famous worldwide by a song in Disney's The Lion King (1994).
ubuntu|ubuntu meaning|Ubuntu is a Nguni Bantu word from southern Africa meaning "humanity toward others," often explained as "I am because we are," the idea that people are connected through community. Ubuntu is also the name of a popular free Linux operating system.
inshallah|insha allah,inshaallah|"Inshallah" is Arabic for "if God wills," said by many Muslims and Arabic speakers about future plans, like "See you tomorrow, inshallah," showing hope while accepting that the future is up to God.
bon voyage|bonvoyage|"Bon voyage" is French for "good journey," said to wish someone a safe and pleasant trip before they leave. In English, it often appears on cards and at going-away parties for travelers.
fait accompli|fait-accompli|"Fait accompli" is French for "accomplished fact," meaning something that's already been done or decided before others could object, leaving them no choice but to accept it.
deus ex machina|deus-ex-machina|"Deus ex machina" is Latin for "god from the machine," from ancient Greek theater, where a crane lowered an actor playing a god to solve the plot. In stories, it means an unlikely, sudden event that conveniently solves a problem.
in vino veritas|in vino veritas meaning|"In vino veritas" is Latin for "in wine, there is truth," meaning people are more likely to say what they really think after drinking alcohol.
veni vidi vici|veni, vidi, vici|"Veni, vidi, vici" is Latin for "I came, I saw, I conquered," reported to be Julius Caesar's message after a quick victory in 47 BC. It's used to describe a fast, easy success.
memento mori|memento-mori|"Memento mori" is Latin for "remember that you will die," a reminder of the shortness of life, often shown in art as a skull, meant to encourage living well and wisely.
`;

/** Western zodiac signs: name|first month,day|last month,day|symbol and element|traits astrology gives the sign. */
export const SIGNS = `
aries|3,21|4,19|the ram, a fire sign ruled by Mars|Astrology describes Aries as bold, energetic, competitive and a natural leader, but sometimes impatient and impulsive.
taurus|4,20|5,20|the bull, an earth sign ruled by Venus|Astrology describes Taurus as patient, reliable, practical and fond of comfort and good food, but sometimes stubborn.
gemini|5,21|6,20|the twins, an air sign ruled by Mercury|Astrology describes Gemini as curious, witty, talkative and adaptable, but sometimes restless or indecisive.
cancer|6,21|7,22|the crab, a water sign ruled by the Moon|Astrology describes Cancer as caring, loyal, emotional and devoted to home and family, but sometimes moody or overly sensitive.
leo|7,23|8,22|the lion, a fire sign ruled by the Sun|Astrology describes Leo as confident, generous, warm and dramatic, loving attention, but sometimes proud or bossy.
virgo|8,23|9,22|the maiden, an earth sign ruled by Mercury|Astrology describes Virgo as organized, practical, helpful and detail-minded, but sometimes critical or a worrier.
libra|9,23|10,22|the scales, an air sign ruled by Venus|Astrology describes Libra as fair-minded, charming, social and peace-loving, but sometimes indecisive.
scorpio|10,23|11,21|the scorpion, a water sign ruled by Mars and Pluto|Astrology describes Scorpio as passionate, determined, intense and loyal, but sometimes secretive or jealous.
sagittarius|11,22|12,21|the archer, a fire sign ruled by Jupiter|Astrology describes Sagittarius as adventurous, optimistic, honest and freedom-loving, but sometimes blunt or restless.
capricorn|12,22|1,19|the sea goat, an earth sign ruled by Saturn|Astrology describes Capricorn as disciplined, ambitious, responsible and patient, but sometimes serious or stubborn.
aquarius|1,20|2,18|the water bearer, an air sign ruled by Saturn and Uranus|Astrology describes Aquarius as independent, original, humanitarian and forward-thinking, but sometimes distant or unpredictable.
pisces|2,19|3,20|the fish, a water sign ruled by Jupiter and Neptune|Astrology describes Pisces as compassionate, imaginative, artistic and intuitive, but sometimes dreamy or escapist.
`;

/** Chinese zodiac animals, in order from the Rat: animal|traits tradition gives it. */
export const ANIMALS = `
rat|clever, quick-witted, resourceful and thrifty
ox|hardworking, patient, dependable and strong
tiger|brave, confident, competitive and adventurous
rabbit|gentle, kind, elegant and cautious
dragon|powerful, ambitious, lucky and charismatic, the most admired sign
snake|wise, calm, thoughtful and mysterious
horse|energetic, free-spirited, cheerful and hardworking
goat|gentle, creative, kind and calm (also called the Sheep or Ram)
monkey|smart, curious, playful and inventive
rooster|confident, observant, hardworking and honest
dog|loyal, honest, protective and fair
pig|generous, kind, easygoing and sincere
`;

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const ELEMENTS = ["metal", "metal", "water", "water", "wood", "wood", "fire", "fire", "earth", "earth"];
const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

const range = (r: string[]) => { const [am, ad] = r[1].split(",").map(Number), [bm, bd] = r[2].split(",").map(Number); return `${cap(MONTHS[am - 1])} ${ad} to ${cap(MONTHS[bm - 1])} ${bd}`; };

export const signInfo = (r: string[]) => `${cap(r[0])} is the zodiac sign for people born from about ${range(r)}. Its symbol is ${r[3]}. ${r[4]} These are traditions of astrology, not science.`;

export function animalFor(y: number): [string, string, string] {
  const [animal, traits] = table(ANIMALS)[(((y - 4) % 12) + 12) % 12];
  return [animal, ELEMENTS[y % 10], traits];
}
export function yearAnswer(y: number): string {
  const [animal, el] = animalFor(y);
  return `${y} was the Year of the ${cap(animal)}, the ${cap(el)} ${cap(animal)}, in the Chinese zodiac. Chinese years start at Lunar New Year, in late January or February, so people born in January or early February ${y} may belong to the year before. The animals repeat every 12 years, and the elements every 10.`;
}
export const animalInfo = (animal: string, traits: string) => {
  const years = Array.from({ length: 108 }, (_, i) => 1924 + i).filter((y) => animalFor(y)[0] === animal).filter((y) => y >= 1948);
  return `In the Chinese zodiac, people born in the Year of the ${cap(animal)} are traditionally said to be ${traits}. Recent ${cap(animal)} years include ${years.slice(0, -1).join(", ")} and ${years.at(-1)} (each starting at Lunar New Year). These are cultural traditions, not science.`;
};

export function phraseLines(): string[] {
  return table(PHRASES).flatMap(([p, alts, a]) => packLines([p, ...alts.split(",").filter(Boolean)].flatMap((x) => [`${x} mean|meaning|means|define|definition|translate|translation|origin|say`, `what ${x}`].flatMap((k) => spelled(k, "x y")).concat(x.includes(" ") || x.length >= 7 ? [x] : [])), a));
}
export function zodiacLines(): string[] {
  // The sign for a birthday ("what sign is March 15") is already worked out by the app itself.
  const out: string[] = [];
  // "Cancer" is also the disease, so its asks leave out words like "signs" and "like".
  for (const r of table(SIGNS)) {
    const keys = r[0] === "cancer" ? ["cancer zodiac|horoscope|astrology|personality", "cancer star sign", "zodiac sign cancer"] : [`${r[0]} zodiac|sign|traits|personality|dates|horoscope|astrology|like|compatible`, `what ${r[0]} like|traits`, `${r[0]} star sign`];
    out.push(...packLines(keys.flatMap((k) => spelled(k, "x y")), signInfo(r)));
  }
  return out;
}
export function chineseLines(): string[] {
  const out: string[] = [];
  for (let y = 1924; y <= 2031; y++) out.push(...packLines([`chinese zodiac|year|animal|sign ${y}`, `${y} chinese zodiac|year|animal|sign`, `what animal ${y}`, `born ${y} chinese|zodiac|animal`].flatMap((k) => spelled(k, "x y")), yearAnswer(y)));
  for (const [animal, traits] of table(ANIMALS)) out.push(...packLines([`year ${animal} chinese|zodiac|traits|personality`, `chinese zodiac ${animal}`, `year of the ${animal}`].flatMap((k) => spelled(k, "x y")), animalInfo(animal, traits)));
  return out;
}

/** The Q&A lines for batch 74. */
export function batch74Lines(): string {
  return [...phraseLines(), ...zodiacLines(), ...chineseLines()].join("\n");
}
export const BATCH74 = { PHRASES: table(PHRASES), SIGNS: table(SIGNS), ANIMALS: table(ANIMALS) };
export const batch74Count = () => BATCH74.PHRASES.length + 12 + (2031 - 1924 + 1) + 12;
