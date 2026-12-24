// Games with Arise Offline AI (Dec 24, 2026): trivia, hangman, word scramble, guess my number, rock paper scissors and
// would you rather. A game in progress is kept in memory on this device only. While a game is on, short replies are
// read as moves; anything longer goes to Ari as usual, and the game waits. Arise's server can send more trivia,
// words and would-you-rathers (pack sets), so games get new questions with no app update.
import { packSet } from "./pack";

export type GameReply = { reply: string };
type Trivia = { q: string; a: string; wrong: string[] };
type State =
  | { game: "trivia"; item: Trivia; choices: string[]; right: number; asked: number; used: Set<string> }
  | { game: "hangman"; word: string; guessed: Set<string>; lives: number }
  | { game: "scramble"; word: string; shown: string; hints: number; right: number; asked: number }
  | { game: "number"; n: number; tries: number; max: number }
  | { game: "rps"; you: number; me: number }
  | { game: "wyr"; asked: string };

let state: State | null = null;
let rnd = Math.random;
/** For tests: a fixed random source, and a clean start. */
export function setGameRandom(f: () => number) { rnd = f; }
export function resetGame() { state = null; }
export const gameOn = () => state?.game ?? null;
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = (s: string) => s.toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

const TRIVIA_RAW = `What is the largest planet in our solar system?|Jupiter|Saturn|Neptune|Earth
How many continents are there?|7|5|6|8
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Which ocean is the largest?|Pacific|Atlantic|Indian|Arctic
What gas do plants take in from the air?|Carbon dioxide|Oxygen|Nitrogen|Helium
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Vincent van Gogh|Pablo Picasso
How many legs does a spider have?|8|6|10|12
What is the hardest natural substance?|Diamond|Gold|Iron|Quartz
Which planet is known as the Red Planet?|Mars|Venus|Mercury|Jupiter
What is the longest river in South America?|Amazon|Paraná|Orinoco|São Francisco
How many sides does a hexagon have?|6|5|7|8
What is the chemical symbol for gold?|Au|Ag|Gd|Go
In which country are the pyramids of Giza?|Egypt|Mexico|Peru|Sudan
What is the smallest prime number?|2|1|3|5
Which animal is the tallest in the world?|Giraffe|Elephant|Camel|Moose
What language has the most native speakers?|Mandarin Chinese|English|Spanish|Hindi
Who wrote Romeo and Juliet?|William Shakespeare|Charles Dickens|Jane Austen|Mark Twain
How many bones are in the adult human body?|206|186|226|306
What is the freezing point of water in Fahrenheit?|32|0|100|212
What is the capital of Japan?|Tokyo|Kyoto|Osaka|Hiroshima
Which is the largest desert in the world (counting cold deserts)?|Antarctica|Sahara|Gobi|Arabian
How many players are on a soccer team on the field?|11|9|10|12
What is the largest mammal?|Blue whale|African elephant|Sperm whale|Giraffe
Who was the first president of the United States?|George Washington|John Adams|Thomas Jefferson|Abraham Lincoln
What is H2O better known as?|Water|Salt|Hydrogen peroxide|Oxygen
Which country gave the Statue of Liberty to the United States?|France|England|Spain|Italy
How many minutes are in a day?|1,440|1,000|2,400|3,600
What is the fastest land animal?|Cheetah|Lion|Pronghorn|Greyhound
What is the main ingredient in guacamole?|Avocado|Tomato|Lime|Onion
Which planet has the most moons as of 2025?|Saturn|Jupiter|Uranus|Neptune
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
How many strings does a standard guitar have?|6|4|5|7
What year did humans first land on the Moon?|1969|1965|1972|1959
What is the largest organ of the human body?|Skin|Liver|Heart|Lungs
Which element does "O" stand for on the periodic table?|Oxygen|Osmium|Gold|Oganesson
In which city is the Eiffel Tower?|Paris|Lyon|Rome|Brussels
How many hearts does an octopus have?|3|1|2|8
What is the square root of 144?|12|14|11|16
Which is the smallest country in the world?|Vatican City|Monaco|San Marino|Liechtenstein
What do bees make?|Honey|Silk|Wax only|Nectar
Who discovered penicillin?|Alexander Fleming|Louis Pasteur|Marie Curie|Isaac Newton
What is the tallest mountain on Earth above sea level?|Mount Everest|K2|Kilimanjaro|Denali
How many days are in a leap year?|366|365|364|367
What is the capital of Italy?|Rome|Milan|Venice|Florence
Which instrument has 88 keys?|Piano|Organ|Accordion|Harp
What is the currency of Japan?|Yen|Won|Yuan|Ringgit
How many colors are in a rainbow?|7|6|5|8
What is the boiling point of water in Celsius at sea level?|100|90|110|212
Which bird is known for mimicking human speech?|Parrot|Crow|Owl|Pigeon
What is the largest country by area?|Russia|Canada|China|United States
Who invented the telephone (first US patent)?|Alexander Graham Bell|Thomas Edison|Nikola Tesla|Samuel Morse
What shape has three sides?|Triangle|Square|Pentagon|Circle
What is the closest star to Earth?|The Sun|Proxima Centauri|Sirius|Polaris
Which sport uses a shuttlecock?|Badminton|Tennis|Squash|Volleyball
What is the capital of Spain?|Madrid|Barcelona|Seville|Valencia
How many weeks are in a year?|52|48|50|54
Which vitamin do we get from sunlight?|Vitamin D|Vitamin C|Vitamin A|Vitamin B12
What do caterpillars turn into?|Butterflies or moths|Beetles|Dragonflies|Bees
What is the capital of Germany?|Berlin|Munich|Frankfurt|Hamburg
Which metal is liquid at room temperature?|Mercury|Lead|Aluminum|Zinc`;
const TRIVIA: Trivia[] = TRIVIA_RAW.split("\n").map((l) => { const [q, a, ...wrong] = l.split("|"); return { q, a, wrong }; });
const WORDS = "apple,banana,garden,window,planet,rocket,guitar,pencil,butter,castle,dragon,forest,island,jungle,kitten,ladder,market,needle,orange,parrot,puzzle,rabbit,silver,tomato,turtle,violin,winter,yellow,zipper,anchor,basket,candle,donkey,engine,falcon,ginger,hammer,igloo,jacket,kettle,lemon,magnet,napkin,ocean,pepper,quartz,river,saddle,tunnel,umbrella,valley,walrus,breeze,cactus,dinner,feather,glacier,harbor,lantern,meadow,orchid,pirate,sunset,thunder,unicorn,volcano,whistle,blanket,chimney,diamond,elephant,festival,giraffe,horizon,journey,keyboard,library,mountain,notebook,octopus,penguin,rainbow,sandwich,treasure,vacation,waterfall,airplane,backpack,calendar,dinosaur,football,hospital,kangaroo,lollipop,midnight,popcorn,squirrel,strawberry,telescope,tornado,triangle,blueberry,chocolate,adventure,butterfly,crocodile,fireworks,hurricane,jellyfish,lighthouse,pineapple,snowflake".split(",");
const WYR = `have more time or more money?|be able to fly or be invisible?|live by the beach or in the mountains?|only eat pizza or only eat tacos for a year?|be able to talk to animals or speak every language?|always be 10 minutes early or 20 minutes late?|have a pet dragon or a pet unicorn?|explore space or the deep ocean?|never use social media again or never watch TV again?|be really good at one thing or pretty good at everything?|live without music or without movies?|have summer all year or winter all year?|read minds or see the future?|be the funniest person in the room or the smartest?|have a personal chef or a personal driver?|travel back in time or forward in time?|give up coffee or give up dessert?|live in a treehouse or a houseboat?|have super strength or super speed?|always know the right thing to say or always know when someone is lying?|be famous or be rich?|have no phone for a month or no hot water for a month?|be able to teleport or to pause time?|camp in the woods or stay in a fancy hotel?|sing every time you talk or dance every time you walk?|have a rewind button or a pause button for your life?|be a kid again for a week or skip ahead ten years for a day?|eat breakfast for dinner or dinner for breakfast?|have unlimited books or unlimited movies?|visit every country or every planet in the solar system?`.split("|").map((s) => `Would you rather ${s}`);

const trivia = () => [...TRIVIA, ...packSet("trivia").map((l) => { const [q, a, ...wrong] = l.split("|"); return { q, a, wrong }; }).filter((t) => t.q && t.a && t.wrong.length >= 1)];
const words = () => [...WORDS, ...packSet("words").map((w) => w.toLowerCase().trim()).filter((w) => /^[a-z]{4,12}$/.test(w))];
export const wouldYouRather = () => pick([...WYR, ...packSet("wyr")]);

function askTrivia(s: { right: number; asked: number; used: Set<string> }): string {
  const pool = trivia().filter((t) => !s.used.has(t.q));
  const item = pick(pool.length ? pool : trivia());
  s.used.add(item.q);
  const choices = shuffle([item.a, ...item.wrong.slice(0, 3)]);
  state = { game: "trivia", item, choices, right: s.right, asked: s.asked, used: s.used };
  return `**Question ${s.asked + 1}:** ${item.q}\n${choices.map((c, i) => `${"ABCD"[i]}. ${c}`).join("\n")}\n\n_Answer with a letter or the answer. Say "stop" to end._`;
}
const hangmanView = (s: Extract<State, { game: "hangman" }>) => `${[...s.word].map((c) => (s.guessed.has(c) ? c.toUpperCase() : "_")).join(" ")}\n\nLives: ${"❤️".repeat(s.lives)}${s.guessed.size ? `\nGuessed: ${[...s.guessed].sort().join(" ").toUpperCase()}` : ""}`;
const scramble = (w: string) => { let s = w; for (let i = 0; i < 6 && s === w; i++) s = shuffle([...w]).join(""); return s.toUpperCase(); };

const MENU = "Let's play! I can do:\n- **Trivia** (\"quiz me\")\n- **Hangman**\n- **Word scramble**\n- **Guess my number**\n- **Rock paper scissors**\n- **Would you rather**\n- **Riddles** (\"tell me a riddle\")\n\nWhich one?";

/** A game move or the start of a game, or null when the message isn't for a game. */
export function playGame(question: string): GameReply | null {
  const q = question.toLowerCase().replace(/[!?.]+$/g, "").trim();
  const said = (reply: string): GameReply => ({ reply });
  // Starting a game.
  if (/^(let'?s |can we |wanna |want to |i want to )?(play a game|play something|play with me|games?|what games (can|do) you (play|have)|i'?m bored,? let'?s play)$/.test(q)) return said(MENU);
  if (/^(let'?s play |play |start )?(trivia|a quiz|quiz me|quiz|trivia game|test me|ask me (a )?trivia( question)?)$/.test(q) || /^(trivia|quiz)( please| time)?$/.test(q)) return said(askTrivia({ right: 0, asked: 0, used: new Set() }));
  if (/^(let'?s play |play |start )?hangman$/.test(q)) { const word = pick(words()); state = { game: "hangman", word, guessed: new Set(), lives: 6 }; return said(`Hangman! The word has ${word.length} letters.\n\n${hangmanView(state)}\n\n_Guess a letter, or the whole word._`); }
  if (/^(let'?s play |play |start )?(word scramble|scramble|unscramble|anagram)( game)?$/.test(q)) { const word = pick(words()); state = { game: "scramble", word, shown: scramble(word), hints: 0, right: 0, asked: 1 }; return said(`Unscramble this word: **${state.shown}**\n\n_Say "hint" for a clue or "give up"._`); }
  if (/^(let'?s play |play |start )?(guess (my|the|a) number|number guessing( game)?|guessing game|pick a number)$/.test(q)) { state = { game: "number", n: 1 + Math.floor(rnd() * 100), tries: 0, max: 100 }; return said("I'm thinking of a number from 1 to 100. Guess!"); }
  if (/^(let'?s play |play |start )?(rock,? paper,? scissors?|rps)$/.test(q)) { state = { game: "rps", you: 0, me: 0 }; return said("Rock, paper or scissors? Pick one!"); }
  if (/^(would you rather|wyr|give me a would you rather|another would you rather|play would you rather)$/.test(q)) { const w = wouldYouRather(); state = { game: "wyr", asked: w }; return said(`${w} Tell me which, or say "another".`); }

  if (!state) return null;
  // While a game is on: stop, or short answers are moves.
  if (/^(stop|quit|end( game)?|i'?m done|done|exit|no more|stop playing|that'?s enough)$/.test(q)) {
    const s = state; state = null;
    const score = s.game === "trivia" ? ` You got ${s.right} of ${s.asked} right.` : s.game === "rps" ? ` Final score: you ${s.you}, me ${s.me}.` : s.game === "scramble" ? ` You got ${s.right} of ${s.asked}.` : s.game === "hangman" ? ` The word was ${s.word.toUpperCase()}.` : s.game === "number" ? ` My number was ${s.n}.` : "";
    return said(`Good game!${score}`);
  }
  if (q.length > 40) return null;
  const s = state;
  if (s.game === "trivia") {
    const letter = /^([abcd])(\)|\.|$)/.exec(q)?.[1];
    const pickIdx = letter ? "abcd".indexOf(letter) : s.choices.findIndex((c) => norm(c) === norm(q));
    if (pickIdx < 0) { if (!/^(i don'?t know|idk|skip|pass|no idea|next|another|give up)$/.test(q)) return null; s.asked += 1; return said(`It's **${s.item.a}**. Score: ${s.right}/${s.asked}.\n\n${askTrivia(s)}`); }
    const ok = s.choices[pickIdx] === s.item.a;
    s.asked += 1; if (ok) s.right += 1;
    return said(`${ok ? "✅ Correct!" : `❌ Not quite. It's **${s.item.a}**.`} Score: ${s.right}/${s.asked}.\n\n${askTrivia(s)}`);
  }
  if (s.game === "hangman") {
    const g = q.replace(/^(is there an? |the letter |letter |i guess )/, "").trim();
    if (!/^[a-z]+$/.test(g)) return null;
    if (g.length > 1) { if (g === s.word) { state = null; return said(`🎉 Yes! It's **${s.word.toUpperCase()}**. Play again? Say "hangman".`); } if (g.length < 3) return null; s.lives -= 1; }
    else { if (s.guessed.has(g)) return said(`You already guessed ${g.toUpperCase()}.\n\n${hangmanView(s)}`); s.guessed.add(g); if (!s.word.includes(g)) s.lives -= 1; }
    if ([...s.word].every((c) => s.guessed.has(c))) { state = null; return said(`🎉 You got it: **${s.word.toUpperCase()}**! Play again? Say "hangman".`); }
    if (s.lives <= 0) { state = null; return said(`Out of lives! The word was **${s.word.toUpperCase()}**. Say "hangman" to try another.`); }
    return said(`${g.length === 1 ? (s.word.includes(g) ? `Yes, there's ${/^[aeiou]/.test(g) ? "an" : "a"} ${g.toUpperCase()}!` : `No ${g.toUpperCase()}.`) : `Not ${g.toUpperCase()}.`}\n\n${hangmanView(s)}`);
  }
  if (s.game === "scramble") {
    const next = () => { const word = pick(words()); s.word = word; s.shown = scramble(word); s.hints = 0; s.asked += 1; return `Next: **${s.shown}**`; };
    if (/^(hint|clue|help)$/.test(q)) { s.hints += 1; return said(`It starts with **${s.word.slice(0, s.hints).toUpperCase()}**. (${s.word.length} letters)`); }
    if (/^(give up|i give up|skip|pass|next|answer)$/.test(q)) return said(`It was **${s.word.toUpperCase()}**.\n\n${next()}`);
    if (!/^[a-z]+$/.test(q)) return null;
    if (q === s.word) { s.right += 1; return said(`✅ Yes, **${s.word.toUpperCase()}**! (${s.right}/${s.asked})\n\n${next()}`); }
    return said(`Not quite. Try again, or say "hint". **${s.shown}**`);
  }
  if (s.game === "number") {
    const n = Number(/^(is it |maybe |how about |i guess )?(\d{1,3})$/.exec(q)?.[2]);
    if (!Number.isFinite(n)) return null;
    s.tries += 1;
    if (n === s.n) { state = null; return said(`🎉 You got it! It was **${n}**, in ${s.tries} ${s.tries === 1 ? "try" : "tries"}. Play again? Say "guess my number".`); }
    return said(`${n < s.n ? "Higher" : "Lower"}! ${s.tries >= 7 ? "Hint: " + (s.n % 2 ? "it's odd." : "it's even.") : ""}`.trim());
  }
  if (s.game === "wyr") {
    if (/^(another|next|one more|again|more|yes)$/.test(q)) { const w = wouldYouRather(); state = { game: "wyr", asked: w }; return said(`${w}`); }
    const options = /rather (.+?) or (.+?)\?$/i.exec(s.asked);
    const chose = options ? [options[1], options[2]].find((o) => norm(o).split(" ").filter((w) => w.length > 3).some((w) => norm(q).includes(w))) : undefined;
    if (!chose && !/^(the )?(first|second|1|2|both|neither|hmm+|idk)( one)?$/.test(q)) { state = null; return null; }
    return said(`${chose ? `Good pick: ${chose}!` : /neither/.test(q) ? "Tough one!" : "Good pick!"} ${pick(["I think I'd choose the same.", "I'd have a hard time choosing.", "That's what most people say.", "Bold choice."])} Want another? Say "another".`);
  }
  if (s.game === "rps") {
    const moves = ["rock", "paper", "scissors"];
    const you = moves.findIndex((m) => q === m || q === m.replace(/s$/, "") || q === m[0]);
    if (you < 0) return /^(again|yes|another|play again)$/.test(q) ? said("Rock, paper or scissors?") : null;
    const me = Math.floor(rnd() * 3);
    const out = you === me ? "It's a tie!" : (you - me + 3) % 3 === 1 ? (s.you++, "You win! 🎉") : (s.me++, "I win! 😄");
    return said(`I picked **${moves[me]}**. ${out} Score: you ${s.you}, me ${s.me}. Again?`);
  }
  return null;
}
