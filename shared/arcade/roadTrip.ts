// Arise Arcade's Road trip shelf (Dec 21, 2026, the owner: "travel friendly games … guess the lyrics, song, movie,
// person, history, facts etc that works with voice responses for the driver and other players", and "a historical
// location based one where as the user drives you tell history, popular news stories, racism history, entertainment
// etc for the particular area the user is driving through in real live time … make these premium").
//
// Hands-free first: a question is read aloud, the player whose turn it is answers out loud, and the game says whether
// it's right, so the driver never has to look or tap. Passengers can use the screen (repeat, hint, skip, mark right).
//   - Song Clues, Movie Clues and Who Am I?: three clues, hardest first; each miss gives the next clue (3, 2, 1 points).
//   - History Hunt: a question, then a hint (2 points, then 1).
//   - Fact or Fiction: true or false, one try.
//   - Sing-Along: finish the line of a classic song. Only songs published before 1929 (public domain in the US), and
//     only from the list below: lyrics of newer songs are never quoted, so Song Clues uses clues, never lyrics.
//   - Road Trip Mix: all of them.
// Every game starts from the questions below; with Todo Super App Unlimited the server writes fresh ones each round
// (server/roadTrip.ts, POST /api/road-trip/pack), so a long drive doesn't repeat.
//
// Roadside History (shared/arcade/roadside.ts) is the tour guide.
import type { GameInfo } from "./catalog";

export type RoadMode = "songs" | "lyrics" | "movies" | "people" | "history" | "facts";
export type RoadGameMode = RoadMode | "mix";
/** One question. `clues` hardest first (clue games), `hint` for one-question games, `answer` "true"/"false" for facts. */
export type RoadQ = { id: string; mode: RoadMode; prompt: string; clues: string[]; hint: string; answer: string; aliases: string[]; fact: string };

/** The Road trip games, as Arise Arcade lists them (each its own plugin, like every game). */
export const ROAD_GAMES: readonly (GameInfo & { mode: RoadGameMode | "roadside" })[] = [
  { id: "road_mix", mode: "mix", name: "Road trip trivia", title: "Road Trip Mix", tagline: "Songs, movies, people, history and facts, all by voice.", emoji: "🚗", category: "road", premium: true, color: "#4f46e5", minutes: 20,
    blurb: "Every road trip game in one show.", how: ["Add everyone in the car, then just talk: each player answers out loud on their turn.", "Songs, movies, famous people, history and fact or fiction, mixed.", "Say “repeat”, “hint” or “skip” any time. The driver never needs to look."] },
  { id: "road_songs", mode: "songs", name: "Name that song", title: "Song Clues", tagline: "Three clues. Name the song.", emoji: "🎵", category: "road", premium: true, color: "#db2777", minutes: 15,
    blurb: "Name the song from three clues.", how: ["Hear a clue about a song: when it came out, who made it, what it's known for.", "Say the title. Miss, and you get an easier clue: 3 points, then 2, then 1.", "No lyrics needed, just music smarts."] },
  { id: "road_lyrics", mode: "lyrics", name: "Finish the lyric", title: "Sing-Along", tagline: "Finish the line of a classic song.", emoji: "🎤", category: "road", premium: true, color: "#ea580c", minutes: 10,
    blurb: "Finish the line of a classic sing-along.", how: ["Hear the start of a line from a classic song everyone knows.", "Say (or sing) the missing words.", "Folk songs, spirituals, anthems and campfire favorites, all over a century old."] },
  { id: "road_movies", mode: "movies", name: "Guess the movie", title: "Movie Clues", tagline: "Three clues. Name the movie.", emoji: "🎬", category: "road", premium: true, color: "#0f766e", minutes: 15,
    blurb: "Name the movie from three clues.", how: ["Hear a clue about a movie, hardest first.", "Say the title. Each miss brings an easier clue: 3 points, then 2, then 1.", "Classics, blockbusters and family favorites."] },
  { id: "road_people", mode: "people", name: "Guess the person", title: "Who Am I?", tagline: "A famous person describes themselves. Who are they?", emoji: "🕵️", category: "road", premium: true, color: "#7c3aed", minutes: 15,
    blurb: "Guess the famous person from their clues.", how: ["A famous person gives three clues about their life, hardest first.", "Say who it is. Last names count.", "Leaders, athletes, artists, scientists and stars."] },
  { id: "road_history", mode: "history", name: "History trivia", title: "History Hunt", tagline: "History questions, read aloud.", emoji: "🏛️", category: "road", premium: true, color: "#b45309", minutes: 15,
    blurb: "History questions you answer out loud.", how: ["Hear a history question and answer out loud.", "Miss it, and you get a hint for a point.", "American history, Black history, world history and more."] },
  { id: "road_facts", mode: "facts", name: "True or false", title: "Fact or Fiction", tagline: "Real fact or made up? Say it.", emoji: "🤔", category: "road", premium: true, color: "#0284c7", minutes: 10,
    blurb: "Is it a real fact or fiction?", how: ["Hear a surprising statement.", "Say “fact” or “fiction”.", "Then hear the real story behind it."] },
  { id: "road_roadside", mode: "roadside", name: "Live history tour", title: "Roadside History", tagline: "Stories about the places you're driving through, as you drive.", emoji: "🗺️", category: "road", premium: true, color: "#166534", minutes: 60,
    blurb: "A tour guide for wherever you're driving.", how: ["Start it before you drive: it follows your location and tells a story every few miles.", "History, civil rights and racism history, famous people and entertainment, recent news, landmarks: you pick.", "Say “tell me more”, “next” or “pause”. Every story says where its facts come from."] },
];
export const ROAD_GAME_INFO: Readonly<Record<string, (typeof ROAD_GAMES)[number]>> = Object.fromEntries(ROAD_GAMES.map((g) => [g.id, g]));
export const isRoadGame = (gameId: string) => gameId in ROAD_GAME_INFO;
export const isRoadside = (gameId: string) => gameId === "road_roadside";
export const roadModeOf = (gameId: string): RoadGameMode | "roadside" | null => ROAD_GAME_INFO[gameId]?.mode ?? null;
export const MODE_NAME: Record<RoadMode, string> = { songs: "Song Clues", lyrics: "Sing-Along", movies: "Movie Clues", people: "Who Am I?", history: "History Hunt", facts: "Fact or Fiction" };
export const CLUE_MODES: ReadonlySet<RoadMode> = new Set(["songs", "movies", "people"]);
/** What the game asks before the first clue. */
export const ASK: Record<RoadMode, string> = {
  songs: "Name this song.", movies: "Name this movie.", people: "Who am I?", history: "", facts: "Fact or fiction?", lyrics: "Finish the line.",
};

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────────────────────
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORD: Record<string, string> = { first: "1", second: "2", third: "3", fourth: "4", fifth: "5", sixth: "6", seventh: "7", eighth: "8", ninth: "9", tenth: "10", eleventh: "11", twelfth: "12", thirteenth: "13", fourteenth: "14", fifteenth: "15", sixteenth: "16", seventeenth: "17", eighteenth: "18", nineteenth: "19", twentieth: "20" };
/** Number words to digits, as a speech recognizer may write them out: "seventeen seventy six" → "1776", "thirteenth" → "13". */
export function numberWords(s: string): string {
  const words = s.split(" ");
  const out: string[] = [];
  const small = (w: string) => { const i = ONES.indexOf(w); return i >= 0 ? i : -1; };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (ORD[w]) { out.push(ORD[w]); continue; }
    const a = small(w), t = TENS.indexOf(w);
    let n = -1;
    if (t >= 2) { n = t * 10; const u = small(words[i + 1] ?? ""); if (u > 0 && u < 10) { n += u; i++; } }
    else if (a >= 0) n = a;
    if (n < 0) { out.push(w); continue; }
    // "seventeen seventy six", "nineteen sixty nine": a year said in two parts.
    const next = words[i + 1] ?? "";
    const nt = TENS.indexOf(next), na = small(next);
    if (n >= 10 && n <= 20 && (nt >= 2 || (na >= 10))) {
      let m = nt >= 2 ? nt * 10 : na; i++;
      if (nt >= 2) { const u = small(words[i + 1] ?? ""); if (u > 0 && u < 10) { m += u; i++; } }
      out.push(String(n * 100 + m)); continue;
    }
    if (words[i + 1] === "hundred") { i++; out.push(String(n * 100)); continue; }
    out.push(String(n));
  }
  return out.join(" ");
}
const FILLER = /^(?:(?:um+|uh+|hmm+|okay|ok|so|well|like|yeah|i think|i guess|i believe|i'm pretty sure|maybe|is it|was it|it's|its|it is|that's|thats|that is|the answer is|my answer is|answer|my guess is|i'll say|i say|i'm going to say|i'm gonna say|gonna say|i'll go with|let me say|you are|you're|are you)\s+)+/;
/** An answer as words to compare: lower case, no punctuation, numbers as digits, no "the" or "a" in front. */
export function normAnswer(s: string): string {
  let t = ` ${String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")} `
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  t = numberWords(t);
  t = t.replace(FILLER, "").replace(/^(?:the|a|an)\s+/, "").replace(/\s+(?:right|i think|maybe|please)$/, "").trim();
  return t.replace(/\bversus\b|\bvs\b/g, "v").replace(/\bsaint\b/g, "st").replace(/\bdoctor\b/g, "dr").replace(/\bjunior\b/g, "jr").replace(/\bmister\b/g, "mr");
}
/** How alike two strings are, 0 to 1 (Levenshtein). */
export function likeness(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}
const TRUE_WORDS = /\b(?:true|fact|real|yes|yeah|yep|correct|its true|thats true)\b/;
const FALSE_WORDS = /\b(?:false|fiction|fake|no|nope|made up|not true|myth|lie|wrong)\b/;
/** Whether what someone said answers the question. */
export function isRight(q: Pick<RoadQ, "mode" | "answer" | "aliases">, said: string): boolean {
  const heard = normAnswer(said);
  if (!heard) return false;
  if (q.mode === "facts") {
    const t = TRUE_WORDS.test(heard), f = FALSE_WORDS.test(heard);
    if (t === f) return false; // both or neither: not an answer
    return (q.answer === "true") === t;
  }
  const wanted = [q.answer, ...q.aliases].map(normAnswer).filter(Boolean);
  for (const w of wanted) {
    if (heard === w) return true;
    // Said inside a sentence ("is it the mayflower ship"), or the whole answer said with a little more.
    if (w.length >= 3 && ` ${heard} `.includes(` ${w} `)) return true;
    // Close enough for a recognizer's spelling ("beyonce" for "beyoncé", "hotel californa").
    const bar = w.length <= 4 ? 1 : w.length <= 8 ? 0.8 : 0.78;
    if (likeness(heard, w) >= bar) return true;
  }
  return false;
}

export type RoadCommand = "repeat" | "hint" | "skip" | "pause" | "stop" | "score";
/** A short thing said that's a command, not an answer. */
export function commandOf(said: string): RoadCommand | null {
  const t = String(said || "").toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.split(" ").length > 6) return null;
  if (/^(?:(?:can you |could you |please )?(?:repeat(?: that| it| the question)?|say (?:that|it) again|again|what|come again|one more time|read it again)(?: please)?)$/.test(t)) return "repeat";
  if (/^(?:(?:give me |can i (?:get|have) )?(?:a |another )?(?:hint|clue)(?: please)?|help(?: me)?)$/.test(t)) return "hint";
  if (/^(?:skip(?: it| this| this one)?|pass|next(?: question)?|i don'?t know|no idea|i give up|give up|i have no idea|dunno)$/.test(t)) return "skip";
  if (/^(?:pause(?: the game)?|hold on|wait|hang on)$/.test(t)) return "pause";
  if (/^(?:stop(?: the game)?|end(?: the)? game|quit|we'?re done|game over|that'?s enough)$/.test(t)) return "stop";
  if (/^(?:(?:what'?s|whats|what is) the score|score|scores|who'?s winning|who is winning)$/.test(t)) return "score";
  return null;
}

/** The hint a one-question game gives after a miss: its own, or for Sing-Along the first letter. "" when none. */
export function hintOf(q: Pick<RoadQ, "mode" | "hint" | "answer">): string {
  if (q.hint) return q.hint;
  if (q.mode === "lyrics") { const c = q.answer.trim()[0]; return c ? `It starts with the letter ${c.toUpperCase()}.` : ""; }
  return "";
}
/** Points for a right answer: clue games 3, 2, 1 by the clue it took; others 2 on the first try, 1 after the hint. */
export function pointsFor(q: Pick<RoadQ, "mode">, tryIndex: number): number {
  if (q.mode === "facts") return 1;
  if (CLUE_MODES.has(q.mode)) return Math.max(1, 3 - tryIndex);
  return tryIndex === 0 ? 2 : 1;
}
/** How many tries a question gets: one per clue, two with a hint, one for fact or fiction. */
export function triesFor(q: Pick<RoadQ, "mode" | "clues" | "hint" | "answer">): number {
  if (q.mode === "facts") return 1;
  if (CLUE_MODES.has(q.mode)) return Math.max(1, Math.min(3, q.clues.length));
  return hintOf(q as RoadQ) ? 2 : 1;
}
/** What's read aloud to ask (a player's name in front), for the try about to start. */
export function askLine(q: RoadQ, tryIndex: number, player?: string): string {
  const who = player ? `${player}, ` : "";
  if (CLUE_MODES.has(q.mode)) {
    const clue = q.clues[Math.min(tryIndex, q.clues.length - 1)] || "";
    return tryIndex === 0 ? `${who}${ASK[q.mode]} Clue one: ${clue}` : `Clue ${["one", "two", "three"][tryIndex] || tryIndex + 1}: ${clue}`;
  }
  if (tryIndex > 0 && hintOf(q)) return `Here's a hint: ${hintOf(q)}`;
  if (q.mode === "facts") return `${who}fact or fiction? ${q.prompt}`;
  if (q.mode === "lyrics") return `${who}finish the line. ${q.prompt}`;
  return `${who}${q.prompt}`;
}
/** The answer, as said when someone gets it or nobody does. */
export function answerWords(q: RoadQ): string {
  if (q.mode === "facts") return q.answer === "true" ? "It's a fact." : "It's fiction.";
  return q.answer;
}

// ── Packs ───────────────────────────────────────────────────────────────────────────────────────────────────────
const str = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const idOf = (mode: RoadMode, answer: string) => `${mode}:${normAnswer(answer).replace(/ /g, "-").slice(0, 60)}`;
/** A clue that gives the answer away (it names it), which a fresh pack must not have. */
const givesAway = (clue: string, answer: string) => {
  const a = normAnswer(answer), c = ` ${normAnswer(clue)} `;
  return a.length >= 3 && a.split(" ").filter((w) => w.length >= 4 && !/^(?:the|and|with|from)$/.test(w)).some((w) => c.includes(` ${w} `));
};
/** A fresh pack from the server's AI, checked: the right shape, short answers, clues that don't name the answer, no
 *  quotes in a song's clues (so no lyrics), nothing already played. Sing-Along is never written fresh. */
export function cleanPack(raw: unknown, mode: RoadMode, avoid: readonly string[] = []): RoadQ[] {
  const list: any[] = Array.isArray((raw as any)?.questions) ? (raw as any).questions : Array.isArray(raw) ? (raw as any[]) : [];
  if (mode === "lyrics") return [];
  const seen = new Set(avoid.map(normAnswer));
  const out: RoadQ[] = [];
  for (const r of list.slice(0, 30)) {
    const answer = mode === "facts" ? (/^(?:true|fact)$/i.test(String(r?.answer)) ? "true" : /^(?:false|fiction)$/i.test(String(r?.answer)) ? "false" : "") : str(r?.answer, 80);
    if (!answer || (mode !== "facts" && answer.split(" ").length > 8)) continue;
    const key = normAnswer(mode === "facts" ? str(r?.prompt, 300) : answer);
    if (!key || seen.has(key)) continue;
    const clues = Array.isArray(r?.clues) ? r.clues.map((c: unknown) => str(c, 200)).filter(Boolean).slice(0, 3) : [];
    if (CLUE_MODES.has(mode)) {
      if (clues.length < 3) continue;
      if (clues.slice(0, 2).some((c: string) => givesAway(c, answer))) continue;
      if (mode === "songs" && clues.some((c: string) => /["“”]/.test(c))) continue;
    }
    const prompt = CLUE_MODES.has(mode) ? "" : str(r?.prompt, 300);
    if (!CLUE_MODES.has(mode) && prompt.length < 8) continue;
    if (mode === "history" && givesAway(prompt, answer)) continue;
    const aliases = Array.isArray(r?.aliases) ? r.aliases.map((a: unknown) => str(a, 80)).filter((a: string) => a && normAnswer(a).length >= 2).slice(0, 6) : [];
    seen.add(key);
    out.push({ id: mode === "facts" ? `facts:${key.replace(/ /g, "-").slice(0, 60)}` : idOf(mode, answer), mode, prompt, clues, hint: mode === "history" ? str(r?.hint, 160) : "", answer, aliases, fact: str(r?.fact, 260) });
  }
  return out;
}
export const PACK_SIZE = 12;
const DIFF: Record<string, string> = { easy: "easy: things most kids and families would know", medium: "medium: a fun challenge for grown-ups", hard: "hard: for trivia buffs" };
/** What the server asks the AI for a fresh pack (JSON: { "questions": [...] }). */
export function packPrompt(mode: RoadMode, difficulty: string, avoid: readonly string[]): { system: string; user: string } {
  const shape: Record<RoadMode, string> = {
    songs: `{"answer":"song title","aliases":["other ways to say the title","title and artist"],"clues":["hard clue","medium clue","easy clue that names the artist"],"fact":"one fun true fact"}. Clues describe the song: when it came out, who made it, what it's known for, awards, movies it was in. NEVER quote or paraphrase any lyrics, and never put words from the song in quotation marks.`,
    movies: `{"answer":"movie title","aliases":["short titles people use"],"clues":["hard clue: year and genre","medium clue: the story","easy clue: a star or famous character"],"fact":"one fun true fact"}. Never quote lines from the movie.`,
    people: `{"answer":"full name","aliases":["last name","what people call them"],"clues":["hard clue in the first person (I was born...)","medium clue","easy clue: what they're most famous for"],"fact":"one fun true fact"}. Real, famous people only (historic or alive), never anyone private, and nothing about their health or private life.`,
    history: `{"prompt":"a question","answer":"a short answer (one to five words, or a year)","aliases":["other right ways to say it"],"hint":"a hint that doesn't give it away","fact":"one sentence of context"}. Mix American history, Black history, women's history, world history and inventions.`,
    facts: `{"prompt":"a surprising statement","answer":"true or false","fact":"the real story in one or two sentences"}. About half true and half false; false ones should be common myths.`,
    lyrics: "",
  };
  const system = `You write questions for a road trip voice game: they are read aloud in a car and answered out loud. Write ${PACK_SIZE} questions for ${MODE_NAME[mode]}, ${DIFF[difficulty] ?? DIFF.medium}.
Every fact must be true and well known; if you aren't sure of something, leave that question out. Family friendly: nothing violent, sexual or cruel. Answers must be easy to say out loud. Each clue is one short spoken sentence with no emoji, no parentheses and no abbreviations a voice would stumble on.
Reply with JSON only: {"questions":[ ... ]} where each question is ${shape[mode]}`;
  const user = avoid.length ? `Don't use any of these, they were just played: ${avoid.slice(-80).join("; ")}.` : "Make them varied.";
  return { system, user };
}

/** Questions for a game: unplayed starter questions first (shuffled), then the rest. */
export function startingQuestions(mode: RoadGameMode, played: ReadonlySet<string>, rand: () => number = Math.random): RoadQ[] {
  const pool = mode === "mix" ? STARTER : STARTER.filter((q) => q.mode === mode);
  const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fresh = shuffle(pool.filter((q) => !played.has(q.id))), old = shuffle(pool.filter((q) => played.has(q.id)));
  return mode === "mix" ? interleave([...fresh, ...old]) : [...fresh, ...old];
}
/** A mix that doesn't ask two of the same kind in a row when it can help it. */
export function interleave(qs: RoadQ[]): RoadQ[] {
  const left = [...qs], out: RoadQ[] = [];
  while (left.length) {
    const i = left.findIndex((q) => q.mode !== out[out.length - 1]?.mode);
    out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}
/** For a mix, the kind to ask the server for next (round robin, Sing-Along never). */
export const MIX_ORDER: readonly RoadMode[] = ["songs", "movies", "people", "history", "facts"];

export type Player = { name: string; score: number };
/** Players from the names typed: up to 6, no blanks or repeats; nobody named yet is "You". */
export function playersFrom(names: readonly string[]): Player[] {
  const seen = new Set<string>(), out: Player[] = [];
  for (const n of names) { const t = str(n, 24); if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push({ name: t, score: 0 }); } if (out.length >= 6) break; }
  return out.length ? out : [{ name: "You", score: 0 }];
}
/** The scores read aloud: "Maya has 7, Jordan has 4." Ties and one player read naturally. */
export function scoreWords(players: readonly Player[]): string {
  const p = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;
  if (players.length === 1) return `You have ${p(players[0].score)}.`;
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted.map((x) => `${x.name} has ${p(x.score)}`).join(", ") + ".";
}
/** Who won, read aloud at the end. */
export function winnerWords(players: readonly Player[]): string {
  if (players.length === 1) return `Game over! You finished with ${players[0].score} ${players[0].score === 1 ? "point" : "points"}.`;
  const top = Math.max(...players.map((x) => x.score));
  const best = players.filter((x) => x.score === top).map((x) => x.name);
  if (best.length === players.length) return `Game over! It's a tie, everybody has ${top}.`;
  if (best.length > 1) return `Game over! It's a tie between ${best.slice(0, -1).join(", ")} and ${best[best.length - 1]}, with ${top} each.`;
  return `Game over! ${best[0]} wins with ${top} ${top === 1 ? "point" : "points"}!`;
}

// ── Starter questions: written and checked by hand, so every game works from the first drive (and offline) ──────
type S = [string, string[], string, string[], string, string?];
const clueQ = (mode: "songs" | "movies" | "people", [answer, clues, fact, aliases]: S): RoadQ => ({ id: idOf(mode, answer), mode, prompt: "", clues, hint: "", answer, aliases, fact });
const SONGS: S[] = [
  ["Respect", ["A 1967 soul hit that became an anthem for civil rights and women's rights.", "It was written and first recorded by Otis Redding.", "Aretha Franklin spells out its one-word title."], "Aretha Franklin's version reached number one and won two Grammys.", ["respect by aretha franklin"]],
  ["Bohemian Rhapsody", ["A six-minute rock song from 1975 with an opera section in the middle.", "People worried it was far too long for radio, and it became a smash anyway.", "It's by Queen, sung by Freddie Mercury."], "In 1992 the movie Wayne's World sent it back into the American top ten.", ["bohemian rhapsody by queen"]],
  ["Thriller", ["The title song of the best-selling album of all time.", "Its fourteen-minute music video is full of dancing zombies.", "Michael Jackson, 1982."], "The horror actor Vincent Price performs the spooky spoken part.", ["thriller by michael jackson"]],
  ["Hey Jude", ["A 1968 number-one hit that runs more than seven minutes.", "Paul McCartney wrote it to comfort John Lennon's young son, Julian.", "It's by the Beatles."], "Its long sing-along ending lasts about four minutes.", ["hey jude by the beatles"]],
  ["Crazy in Love", ["A 2003 hit built around a horn sample from a 1970 soul song.", "It features a verse by Jay-Z.", "Beyoncé's first number-one single on her own."], "It spent eight weeks at number one in the United States.", ["crazy in love by beyonce"]],
  ["Hotel California", ["A 1977 rock song famous for the dueling guitar solos at the end.", "Its title is a made-up place to stay in a sunny state.", "It's by the Eagles."], "It won the Grammy for Record of the Year.", ["hotel california by the eagles"]],
  ["Lose Yourself", ["A 2002 rap song written for the movie 8 Mile.", "It was the first rap song to win the Oscar for Best Original Song.", "It's by Eminem."], "It spent twelve weeks at number one in the United States.", ["lose yourself by eminem"]],
  ["Purple Rain", ["A 1984 power ballad that closes a movie with the same name.", "Its title is a color and a kind of weather.", "Prince and the Revolution."], "Prince played it at his 2007 Super Bowl halftime show in a real downpour.", ["purple rain by prince"]],
  ["Billie Jean", ["A 1983 number-one song about a woman who says a singer is her child's father.", "In its video, the sidewalk lights up with every step.", "Michael Jackson first did the moonwalk on TV performing it."], "That moonwalk was on the Motown 25 TV special in 1983.", ["billie jean by michael jackson"]],
  ["Shake It Off", ["A 2014 pop song about ignoring the critics.", "It was the first single from the album 1989.", "It's by Taylor Swift."], "It went straight to number one in its first week.", ["shake it off by taylor swift"]],
  ["What's Going On", ["A 1971 soul song inspired by police violence against protesters in 1969.", "It's also the name of the album, one of the most praised ever made.", "It's by Marvin Gaye."], "Rolling Stone named the album the greatest of all time in 2020.", ["whats going on by marvin gaye", "what is going on"]],
  ["Old Town Road", ["A 2019 country rap song that took off on TikTok.", "It spent a record nineteen weeks at number one.", "Lil Nas X, with Billy Ray Cyrus on the remix."], "It was the first song to hold number one for nineteen weeks.", ["old town road by lil nas x"]],
  ["I Will Always Love You", ["Dolly Parton wrote it and had a country hit with it in 1974.", "A 1992 cover of it spent fourteen weeks at number one.", "Whitney Houston sang it in The Bodyguard."], "Whitney Houston's version is one of the best-selling singles of all time.", ["i will always love you by whitney houston"]],
  ["Don't Stop Believin'", ["A 1981 rock anthem that plays in the final scene of The Sopranos.", "Its piano opening is known by just about everyone.", "It's by Journey."], "It became one of the best-selling digital songs of all time, decades after it came out.", ["dont stop believing", "dont stop believin by journey"]],
  ["Sweet Home Alabama", ["A 1974 Southern rock song written as a reply to two songs by Neil Young.", "It names a state in its title.", "It's by Lynyrd Skynyrd."], "It reached number eight on the Billboard Hot 100.", ["sweet home alabama by lynyrd skynyrd"]],
];
const MOVIES: S[] = [
  ["Jaws", ["A 1975 summer movie that made people afraid to go in the ocean.", "Steven Spielberg directed it, and its two-note theme is famous.", "A giant great white shark terrorizes a beach town."], "It's often called the first summer blockbuster.", []],
  ["The Wizard of Oz", ["A 1939 musical that switches from sepia to bright color.", "A girl, her little dog and three new friends follow a yellow road.", "Judy Garland plays Dorothy."], "The ruby slippers were silver in the book; the movie made them red to show off its color.", ["wizard of oz"]],
  ["Titanic", ["A 1997 movie that won eleven Oscars.", "James Cameron directed it.", "A love story aboard a giant ship that sinks in 1912."], "It was the highest-grossing movie ever until Cameron's own Avatar.", []],
  ["Black Panther", ["A 2018 superhero movie set in a hidden African nation.", "Chadwick Boseman plays its hero, who is also its king.", "The kingdom is called Wakanda."], "It was the first superhero movie nominated for Best Picture.", []],
  ["Toy Story", ["The first feature film made entirely with computer animation, in 1995.", "A cowboy doll gets jealous of a new space ranger toy.", "Woody and Buzz Lightyear."], "Tom Hanks voices Woody and Tim Allen voices Buzz.", []],
  ["Back to the Future", ["A 1985 comedy about a teenager stuck in 1955.", "Time travel happens at eighty-eight miles per hour.", "Marty McFly and Doc Brown drive a DeLorean."], "Michael J. Fox filmed it at night while making a TV show by day.", []],
  ["The Lion King", ["A 1994 animated movie inspired in part by Hamlet.", "Set on the African savanna, with songs by Elton John.", "A lion cub named Simba."], "James Earl Jones voices Simba's father, Mufasa.", ["lion king"]],
  ["Star Wars", ["A 1977 space movie that started one of the biggest franchises ever.", "A farm boy, a princess and a smuggler take on an evil empire.", "Luke Skywalker and Darth Vader."], "It was later retitled A New Hope.", ["a new hope", "star wars a new hope"]],
  ["Forrest Gump", ["A 1994 Best Picture winner that sweeps through decades of American history.", "Its hero runs back and forth across the country for over three years.", "Tom Hanks tells his life story on a bench at a bus stop."], "Tom Hanks won his second Oscar in a row for it.", []],
  ["Get Out", ["A 2017 horror movie that won the Oscar for Best Original Screenplay.", "It was Jordan Peele's first movie as a director.", "A young Black man visits his white girlfriend's family for the weekend."], "Jordan Peele was the first Black writer to win that Oscar.", []],
  ["E.T. the Extra-Terrestrial", ["A 1982 Steven Spielberg movie.", "A boy hides a lost visitor from space in his closet.", "Bikes fly across the full moon."], "For years it was the highest-grossing movie ever made.", ["et", "e t", "et the extra terrestrial"]],
  ["Frozen", ["A 2013 Disney movie that became the biggest animated film of its time.", "Two royal sisters, and one of them has icy powers.", "Elsa and Anna."], "It won the Oscar for Best Animated Feature.", []],
  ["Rocky", ["The 1976 Best Picture winner about an underdog boxer.", "He trains by running up the steps of a Philadelphia art museum.", "Sylvester Stallone wrote it and starred in it."], "There's now a statue of the character by those museum steps.", []],
  ["Jurassic Park", ["A 1993 movie with groundbreaking computer effects.", "A theme park on an island goes terribly wrong.", "Dinosaurs brought back from old DNA."], "It's based on a novel by Michael Crichton.", []],
  ["Coming to America", ["A 1988 comedy about an African prince looking for a bride in New York.", "He takes a job at a fast-food place called McDowell's.", "Eddie Murphy and Arsenio Hall play several parts each."], "A sequel came out 33 years later, in 2021.", []],
];
const PEOPLE: S[] = [
  ["Harriet Tubman", ["I was born into slavery in Maryland around 1822.", "I went back about thirteen times to lead others to freedom.", "I was the most famous conductor of the Underground Railroad."], "She also served as a scout and spy for the Union Army.", ["tubman"]],
  ["Martin Luther King Jr.", ["I was a Baptist minister from Atlanta.", "I won the Nobel Peace Prize at thirty-five.", "I gave the I Have a Dream speech in 1963."], "A national holiday honors him every January.", ["martin luther king", "mlk", "dr king", "dr martin luther king"]],
  ["Abraham Lincoln", ["I was born in a log cabin in Kentucky in 1809.", "I gave a very short speech at Gettysburg.", "I was president during the Civil War."], "He's on both the penny and the five-dollar bill.", ["lincoln", "abe lincoln"]],
  ["Serena Williams", ["I won twenty-three Grand Slam singles titles.", "I learned to play on public courts in Compton, California.", "My big sister Venus is a champion too."], "She won the 2017 Australian Open while pregnant.", ["serena"]],
  ["Albert Einstein", ["I was born in Germany in 1879.", "I won the 1921 Nobel Prize in Physics.", "My most famous equation is E equals m c squared."], "His Nobel Prize was for explaining the photoelectric effect.", ["einstein"]],
  ["Oprah Winfrey", ["I was born in rural Mississippi in 1954.", "My talk show ran for twenty-five seasons.", "I started a famous book club and a TV network called OWN."], "She was the first Black woman billionaire in North America.", ["oprah"]],
  ["Neil Armstrong", ["I grew up in Ohio and flew planes for the Navy.", "I commanded Apollo 11.", "I was the first person to walk on the Moon."], "He got his pilot's license before his driver's license.", ["armstrong"]],
  ["Rosa Parks", ["I worked as a seamstress in Montgomery, Alabama.", "My arrest in 1955 started a bus boycott that lasted 381 days.", "I refused to give up my seat on a city bus."], "Congress later called her the first lady of civil rights.", ["parks"]],
  ["Michael Jordan", ["I played college basketball at North Carolina.", "I won six NBA championships, all with one team.", "I wore number 23 for the Chicago Bulls."], "He also played a season of minor league baseball.", ["jordan", "mj"]],
  ["Amelia Earhart", ["I was born in Kansas in 1897.", "I was the first woman to fly solo across the Atlantic.", "I vanished over the Pacific in 1937."], "Searchers still look for her plane today.", ["earhart"]],
  ["Muhammad Ali", ["I won Olympic gold in 1960 under my birth name, Cassius Clay.", "I lost my title for refusing to fight in the Vietnam War.", "I said I could float like a butterfly and sting like a bee."], "He lit the Olympic flame at the 1996 Atlanta Games.", ["ali", "cassius clay"]],
  ["Frida Kahlo", ["I was born in Mexico City in 1907.", "I painted dozens of self-portraits, often with flowers in my hair.", "I was married to the muralist Diego Rivera."], "Her home in Mexico City, the Blue House, is now a museum.", ["frida", "kahlo"]],
  ["George Washington Carver", ["I was born into slavery in Missouri.", "I taught farming science at the Tuskegee Institute for decades.", "I found hundreds of uses for the peanut."], "He helped Southern farmers save their soil by planting peanuts and sweet potatoes.", ["carver"]],
  ["Dolly Parton", ["I grew up in the Smoky Mountains of Tennessee, one of twelve children.", "My theme park is called Dollywood.", "I wrote Jolene and 9 to 5."], "Her Imagination Library has given children more than 200 million free books.", ["dolly"]],
  ["Jackie Robinson", ["I starred in four sports at UCLA.", "I won the first Rookie of the Year award in 1947.", "I broke baseball's color line with the Brooklyn Dodgers."], "Every Major League team has retired his number, 42.", ["robinson"]],
];
const HISTORY: [string, string, string[], string, string][] = [
  ["In what year did the United States declare its independence?", "1776", [], "It's in the 1700s.", "The Declaration of Independence was adopted on July 4, 1776."],
  ["Which amendment to the Constitution ended slavery in the United States?", "13th", ["13", "thirteenth", "the 13th amendment"], "It's a number between ten and fifteen.", "The 13th Amendment was ratified in December 1865."],
  ["What was the name of the NASA program that landed people on the Moon?", "Apollo", ["apollo program"], "It's named after a Greek god.", "Six Apollo missions landed twelve astronauts on the Moon between 1969 and 1972."],
  ["Which wall, built in 1961, was torn down in 1989?", "The Berlin Wall", ["berlin"], "It split a German city in two.", "It divided East and West Berlin for 28 years."],
  ["Juneteenth marks the day in 1865 when news of freedom reached enslaved people in which state?", "Texas", [], "It's the biggest state in the lower 48.", "Union troops announced it in Galveston on June 19, 1865."],
  ["What ship carried the Pilgrims to America in 1620?", "The Mayflower", ["mayflower"], "Its name has a spring flower in it.", "It landed at Cape Cod before the Pilgrims settled Plymouth."],
  ["In 1954, which Supreme Court case ruled that segregated public schools were unconstitutional?", "Brown v. Board of Education", ["brown v board", "brown versus board of education", "brown"], "It's named after a family from Topeka, Kansas.", "Thurgood Marshall argued the case and later joined the Supreme Court himself."],
  ["Which city was the first capital of the United States under the Constitution?", "New York City", ["new york"], "It's the biggest city in the country.", "George Washington took the oath of office there in 1789."],
  ["The Tulsa Race Massacre of 1921 destroyed a thriving Black neighborhood known by what nickname?", "Black Wall Street", ["greenwood"], "Its nickname compares it to a famous street of banks.", "The Greenwood District was rebuilt by its residents after the massacre."],
  ["What is the name of the forced removal of the Cherokee and other nations from their homelands in the 1830s?", "The Trail of Tears", ["trail of tears"], "Its name means a path of sadness.", "Thousands of people died on the forced march west."],
  ["Which ancient empire built the mountain city of Machu Picchu?", "The Inca", ["inca", "incan", "inca empire", "incas"], "It ruled the Andes in South America.", "Machu Picchu was built in the 1400s and rediscovered by the wider world in 1911."],
  ["In what year did the 19th Amendment give American women the right to vote?", "1920", [], "It's the start of the Roaring Twenties.", "It was ratified in August 1920, after more than 70 years of campaigning."],
  ["Who wrote the Letter from Birmingham Jail in 1963?", "Martin Luther King Jr.", ["martin luther king", "mlk", "dr king"], "He also gave the I Have a Dream speech.", "He wrote it in the margins of a newspaper while he was locked up."],
  ["What did the Wright brothers fly for the first time in 1903?", "An airplane", ["airplane", "a plane", "plane", "the flyer", "wright flyer", "aeroplane"], "It has wings and an engine.", "The first flight, at Kitty Hawk, North Carolina, lasted twelve seconds."],
  ["Who was the first president of the United States?", "George Washington", ["washington"], "His face is on the one-dollar bill.", "He served two terms, from 1789 to 1797."],
];
const FACTS: [string, "true" | "false", string][] = [
  ["Octopuses have three hearts.", "true", "Two pump blood to the gills, and one pumps it to the rest of the body."],
  ["You can easily see the Great Wall of China from the Moon with your own eyes.", "false", "It's far too narrow to see from the Moon."],
  ["Honey can last for thousands of years without spoiling.", "true", "Archaeologists have found honey in ancient Egyptian tombs that was still edible."],
  ["Bananas grow on trees.", "false", "A banana plant is a giant herb: its trunk is made of tightly rolled leaves."],
  ["A day on Venus is longer than a year on Venus.", "true", "Venus takes longer to spin once than to go around the Sun."],
  ["Goldfish only remember things for three seconds.", "false", "Studies show goldfish can remember things for months."],
  ["Sharks have been around longer than trees.", "true", "Sharks go back over 400 million years; the first trees came later."],
  ["Lightning never strikes the same place twice.", "false", "The Empire State Building is hit about twenty times a year."],
  ["The Eiffel Tower grows a little taller in the summer.", "true", "Heat makes its iron expand by up to about fifteen centimeters."],
  ["People only use ten percent of their brains.", "false", "Brain scans show we use nearly all of it, just not all at once."],
  ["Wombats make cube-shaped poop.", "true", "Their intestines shape it into cubes, which helps it stay put."],
  ["Bulls get angry when they see the color red.", "false", "Bulls can't see red well; it's the cape's movement that sets them off."],
  ["There are more possible games of chess than atoms in the observable universe.", "true", "The number of possible games is far bigger than the number of atoms."],
  ["Mount Everest is the tallest mountain on Earth from base to peak.", "false", "Mauna Kea in Hawaii is taller from its base on the ocean floor."],
  ["A group of flamingos is called a flamboyance.", "true", "They really are called a flamboyance."],
];
/** Sing-Along: classic songs published before 1929, public domain in the United States. Nothing newer, ever. */
const LYRICS: [string, string, string[], string][] = [
  ["Take me out to the ball game, take me out with the…", "crowd", [], "Take Me Out to the Ball Game was written in 1908, and its writers hadn't been to a game yet."],
  ["Buy me some peanuts and…", "Cracker Jack", ["crackerjack", "cracker jacks"], "That's also from Take Me Out to the Ball Game, 1908."],
  ["O beautiful for spacious skies, for amber waves of…", "grain", [], "America the Beautiful began as a poem by Katharine Lee Bates in 1895."],
  ["Dashing through the snow, in a one-horse open…", "sleigh", ["sleigh ride"], "Jingle Bells was first published in 1857, under the name One Horse Open Sleigh."],
  ["Twinkle, twinkle, little star, how I wonder what you…", "are", [], "Its words come from a poem by Jane Taylor, published in 1806."],
  ["Row, row, row your boat, gently down the…", "stream", [], "Row, Row, Row Your Boat was first published in 1852."],
  ["Oh give me a home where the buffalo…", "roam", [], "Home on the Range is the state song of Kansas."],
  ["Amazing grace, how sweet the sound, that saved a wretch like…", "me", [], "John Newton, a former slave ship captain, wrote the words in the 1770s."],
  ["She'll be coming 'round the mountain when she…", "comes", ["comes in", "comes yeah"], "This folk song grew out of an older spiritual."],
  ["Mine eyes have seen the glory of the coming of the…", "Lord", [], "Julia Ward Howe wrote the Battle Hymn of the Republic in 1861."],
  ["Lift every voice and sing, till earth and heaven…", "ring", [], "James Weldon Johnson wrote it in 1900; it's often called the Black national anthem."],
  ["Swing low, sweet chariot, coming for to carry me…", "home", [], "The Fisk Jubilee Singers made this spiritual famous around the world in the 1870s."],
  ["Old MacDonald had a farm, E I E I…", "O", ["oh"], "Versions of this farm song go back to the early 1900s."],
  ["Yankee Doodle went to town, a-riding on a…", "pony", [], "British soldiers first sang Yankee Doodle to make fun of the colonists."],
  ["My Bonnie lies over the ocean, my Bonnie lies over the…", "sea", [], "This Scottish folk song was popular with college singers in the 1880s."],
  ["O say can you see, by the dawn's early…", "light", [], "Francis Scott Key wrote the words in 1814, watching a battle at Fort McHenry."],
  ["Should old acquaintance be forgot, and never brought to…", "mind", [], "Robert Burns wrote down Auld Lang Syne in 1788; it's sung at midnight on New Year's."],
  ["Gonna lay down my burden, down by the…", "riverside", ["river side", "river"], "Down by the Riverside is a spiritual first published in 1918."],
  ["Oh when the saints go marching in, oh Lord I want to be in that…", "number", [], "This spiritual became a New Orleans jazz standard."],
  ["Deck the halls with boughs of…", "holly", [], "The words of Deck the Halls date back to 1862."],
  ["I've been working on the railroad, all the live-long…", "day", [], "It was first published in 1894."],
  ["This old man, he played one, he played knick-knack on my…", "thumb", [], "This counting song was first written down in the early 1900s."],
];
export const STARTER: readonly RoadQ[] = [
  ...SONGS.map((s) => clueQ("songs", s)),
  ...MOVIES.map((s) => clueQ("movies", s)),
  ...PEOPLE.map((s) => clueQ("people", s)),
  ...HISTORY.map(([prompt, answer, aliases, hint, fact]): RoadQ => ({ id: idOf("history", answer), mode: "history", prompt, clues: [], hint, answer, aliases, fact })),
  ...FACTS.map(([prompt, answer, fact]): RoadQ => ({ id: `facts:${normAnswer(prompt).replace(/ /g, "-").slice(0, 60)}`, mode: "facts", prompt, clues: [], hint: "", answer, aliases: [], fact })),
  ...LYRICS.map(([prompt, answer, aliases, fact]): RoadQ => ({ id: `lyrics:${normAnswer(prompt).replace(/ /g, "-").slice(0, 60)}`, mode: "lyrics", prompt, clues: [], hint: "", answer, aliases, fact })),
];
