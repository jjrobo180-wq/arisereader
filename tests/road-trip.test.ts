// Arise Arcade's Road trip shelf (the owner, Dec 21, 2026): hands-free voice games for the car, and Roadside History.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALL_TAGS, MIX_ORDER, ROAD_GAMES, RULES, RULES_WORDS, STARTER, pointsWords, questionPoints, signed, welcomeWords, askLine, cleanPack, commandOf, hintLine, hintOf, isRight, normAnswer, numberWords, packPrompt, playersFrom,
  pointWords, pointsFor, retryLine, scoreWords, startingQuestions, tagsOf, triesFor, winnerWords, type RoadQ,
} from "../shared/arcade/roadTrip";
import { CATEGORIES, CATEGORY, CATEGORY_GROUPS, catsWords, categoriesFor, cleanCats, modesForCats } from "../shared/arcade/roadCategories";
import { sayYears, yearWords } from "../shared/spokenYears";
import { bearingTo, cleanStory, headingBetween, milesBetween, nextTheme, placeNote, placeWords, pointAhead, roughFix, storyPrompt, timeForStory } from "../shared/arcade/roadside";
import { HUB_GAMES, HUB_SHELF_ORDER, GAME_SHELF, gamePluginId } from "../shared/arcade/hubArcade";
import { PLUGINS, pluginTier } from "../shared/pluginStore";
import { coverScene } from "../shared/arcade/covers";
import { registerRoadTripRoutes, wikiAround } from "../server/roadTrip";

const q = (over: Partial<RoadQ>): RoadQ => ({ id: "x", mode: "history", prompt: "Q?", clues: [], hint: "", answer: "", aliases: [], fact: "", cats: [], ...over });

test("answers said out loud are understood, the way a speech recognizer writes them", () => {
  assert.equal(numberWords("seventeen seventy six"), "1776");
  assert.equal(numberWords("nineteen twenty"), "1920");
  assert.equal(numberWords("the thirteenth"), "the 13");
  assert.equal(normAnswer("Um, I think it's The Mayflower!"), "mayflower");
  const hist = q({ answer: "1776" });
  assert.ok(isRight(hist, "seventeen seventy six"));
  assert.ok(isRight(hist, "is it 1776"));
  assert.ok(!isRight(hist, "1775"));
  const song = q({ mode: "songs", answer: "Crazy in Love", aliases: ["crazy in love by beyonce"] });
  assert.ok(isRight(song, "crazy in love"));
  assert.ok(isRight(song, "Crazy in Love by Beyoncé"));
  assert.ok(isRight(song, "crazy and love"), "a misheard word still counts");
  assert.ok(!isRight(song, "drunk in love"));
  const person = q({ mode: "people", answer: "Harriet Tubman", aliases: ["tubman"] });
  assert.ok(isRight(person, "tubman"));
  assert.ok(isRight(person, "I think you're Harriet Tubman"));
  assert.ok(!isRight(person, "sojourner truth"));
  const fact = q({ mode: "facts", answer: "false" });
  assert.ok(isRight(fact, "fiction"));
  assert.ok(isRight(fact, "that's false"));
  assert.ok(!isRight(fact, "fact"));
  assert.ok(!isRight(fact, "true or false"), "both said: not an answer");
  assert.ok(isRight(q({ mode: "lyrics", answer: "Cracker Jack", aliases: ["crackerjack"] }), "cracker jack"));
});

test("commands work by voice, and only as short commands", () => {
  assert.equal(commandOf("repeat that"), "repeat");
  assert.equal(commandOf("Can you say that again?"), "repeat");
  assert.equal(commandOf("give me a hint"), "hint");
  assert.equal(commandOf("I don't know"), "skip");
  assert.equal(commandOf("pass"), "skip");
  assert.equal(commandOf("what's the score"), "score");
  assert.equal(commandOf("stop the game"), "stop");
  assert.equal(commandOf("hold on"), "pause");
  assert.equal(commandOf("the answer is help"), null);
  assert.equal(commandOf("Respect"), null);
});

test("one hint per question, and it costs a point; 3 points first try, 2 second; Fact or Fiction 2, one try", () => {
  assert.deepEqual(RULES, { first: 3, second: 2, facts: 2, hintCost: 1 });
  assert.equal(RULES_WORDS, "3 points if you get it first try, 2 on your second. A hint costs 1 point.");
  // The hint comes off when the question ends, so the score shows what it was worth (Dec 24, 2026).
  assert.equal(questionPoints(q({ mode: "people" }), 0, true, true), 2, "right first try with a hint: 3 − 1");
  assert.equal(questionPoints(q({ mode: "people" }), 1, true, true), 1);
  assert.equal(questionPoints(q({ mode: "people" }), 0, true, false), 3);
  assert.equal(questionPoints(q({ mode: "people" }), 1, false, true), -1, "missed after a hint: −1");
  assert.equal(questionPoints(q({ mode: "people" }), 1, false, false), 0);
  assert.equal(signed(2), "+2"); assert.equal(signed(-1), "−1");
  assert.equal(pointsWords(2, true), "2 points, after the hint.");
  const play = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.doesNotMatch(play, /award\(pi, -RULES\.hintCost\)/, "nothing comes off when the hint is given");
  assert.match(play, /const pts = questionPoints\(q, t, true, hinted\); award\(pi, pts\);/);
  assert.match(play, /text: `\$\{answerWords\(q\)\} · \$\{signed\(pts\)\}`/);
  const w = welcomeWords("Who Am I?", "people", { cats: "Hip-Hop and Rap", voice: true });
  assert.equal(w, "Welcome to Who Am I! I'll give you two clues about someone famous. You tell me who I am. Today's categories: Hip-Hop and Rap. 3 points if you get it first try, 2 on your second. A hint costs 1 point. Just say your answer. You can also say hint, repeat or skip. Let's go!");
  const clue = STARTER.find((x) => x.mode === "songs")!;
  assert.equal(triesFor(clue), 2);
  assert.deepEqual([0, 1].map((t) => pointsFor(clue, t)), [3, 2]);
  assert.equal(askLine(clue, "Maya"), `Maya, Name this song. ${clue.clues[0]} ${clue.clues[1]}`, "two clues read with the question");
  assert.equal(hintOf(clue), clue.clues[2], "the hint is the third, easier clue");
  assert.equal(hintLine(clue), `Here's your hint. It costs 1 point. ${clue.clues[2]}`);
  const hist = STARTER.find((x) => x.mode === "history")!;
  assert.equal(triesFor(hist), 2);
  assert.equal(askLine(hist), hist.prompt);
  assert.equal(hintOf(hist), hist.hint);
  const sing = STARTER.find((x) => x.mode === "lyrics")!;
  assert.match(hintOf(sing), /starts with the letter/);
  const fact = STARTER.find((x) => x.mode === "facts")!;
  assert.equal(triesFor(fact), 1);
  assert.equal(pointsFor(fact, 0), 2);
  assert.equal(hintOf(fact), "", "no hint in Fact or Fiction");
  assert.equal(retryLine(true), "Not quite. One more try. Say hint if you want one, for a point.");
  assert.equal(retryLine(false), "Not quite. One more try.");
  // The game: the hint is paid for when it's given, once, and the button says so.
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.match(game, /if \(hinted\) next = "You already used your hint for this one\.";/);
  assert.match(game, /else \{ hinted = true; setCur\(/);
  assert.match(game, /\{cur\?\.hinted \? "Hint used" : `Hint −\$\{RULES\.hintCost\}`\}/);
  assert.doesNotMatch(game, /Next clue/);
  assert.equal(pointWords(-1), "minus 1 point");
});

test("years are said as years, by the AI voice in every Road trip game", () => {
  assert.equal(sayYears("Billie Jean came out in 1983."), "Billie Jean came out in nineteen eighty-three.");
  assert.equal(sayYears("1776, 1905, 1900, 2000, 2007, 2010, 2024"), "seventeen seventy-six, nineteen oh five, nineteen hundred, two thousand, two thousand seven, twenty ten, twenty twenty-four");
  assert.equal(sayYears("the 1960s, the '80s and the 1990's"), "the nineteen sixties, the eighties and the nineteen nineties");
  assert.equal(sayYears("from 1969–1972"), "from nineteen sixty-nine to nineteen seventy-two");
  assert.equal(sayYears("$1983, 1,983, 1983.5, 19830, 25%, Apollo 11, 381 days"), "$1983, 1,983, 1983.5, 19830, 25%, Apollo 11, 381 days");
  assert.equal(yearWords(1865), "eighteen sixty-five");
  const voice = readFileSync("client/src/components/road-trip/roadVoice.ts", "utf8");
  assert.match(voice, /export const roadWords = \(text: string\) => sayYears\(speakable\(text\)\);/);
  assert.match(voice, /await sayAI\(words, \{ voice, fastStart: true, onError: \(\) => \{ failed = true; \} \}\);\n  if \(failed && id === stopped\) await speakOnDevice\(words\);/);
  for (const f of ["RoadTripGame.tsx", "RoadsideHistory.tsx"]) {
    const src = readFileSync(`client/src/components/road-trip/${f}`, "utf8");
    assert.match(src, /roadSay\(/, f);
    assert.doesNotMatch(src, /\bspeak\(|stopSpeaking/, `${f}: never the phone's voice directly`);
    assert.match(src, /HOST_VOICES\.map/, `${f}: a voice to pick`);
  }
});

test("lots of categories, each fitting its games, and every starter question tagged with real ones", () => {
  assert.ok(CATEGORIES.length >= 60, `${CATEGORIES.length} categories`);
  assert.equal(new Set(CATEGORIES.map((x) => x.id)).size, CATEGORIES.length);
  for (const x of CATEGORIES) { assert.ok(CATEGORY_GROUPS.includes(x.group as any), x.id); assert.ok(x.modes.length, x.id); if (!x.modes.includes("lyrics")) assert.ok(x.topic, x.id); }
  for (const q of STARTER) {
    assert.ok(q.cats.length, `${q.id} has a category`);
    for (const id of q.cats) assert.ok(CATEGORY[id]?.modes.includes(q.mode), `${q.id}: ${id} fits`);
  }
  const keys = new Set(STARTER.map((q) => `${q.mode}:${q.mode === "facts" ? q.prompt.split(" ").slice(0, 3).join(" ") : q.answer}`));
  for (const k of Object.keys(ALL_TAGS)) assert.ok(keys.has(k), `${k} tags a real question`);
  assert.deepEqual(tagsOf("songs", "Thriller"), ["m80s", "pop", "legends"]);
  // Every game offers the categories that fit it; Sing-Along only its own.
  assert.equal(categoriesFor("mix").length, CATEGORIES.length);
  assert.deepEqual(categoriesFor("lyrics").map((x) => x.group), ["Sing-Along", "Sing-Along", "Sing-Along", "Sing-Along", "Sing-Along"]);
  assert.ok(categoriesFor("songs").some((x) => x.id === "m80s") && !categoriesFor("songs").some((x) => x.id === "animals"));
  assert.deepEqual(cleanCats(["m80s", "animals", "nope", "m80s"], "songs"), ["m80s"]);
  // Picking filters the starter questions, and a mix asks only the kinds that fit.
  const qs = startingQuestions("mix", new Set(), () => 0.3, ["blackhistory"]);
  assert.ok(qs.length >= 8 && qs.every((q) => q.cats.includes("blackhistory")));
  assert.deepEqual(modesForCats(["m80s", "animals"], MIX_ORDER), ["songs", "facts"]);
  assert.deepEqual(modesForCats([], MIX_ORDER), [...MIX_ORDER]);
  assert.equal(catsWords([]), "All categories");
  assert.equal(catsWords(["m80s", "animals", "food"]), "80s Hits and 2 more");
  // Fresh questions are written for the picked categories, and tagged with them.
  const p = packPrompt("songs", "medium", [], ["m80s", "animals"]);
  assert.match(p.system, /hit songs from the 1980s \(category "m80s"\)/);
  assert.doesNotMatch(p.system, /animals/);
  const pack = cleanPack({ questions: [{ answer: "Take On Me", category: "m80s", clues: ["A 1985 synth-pop hit from Norway.", "Its video mixes pencil sketches with live action.", "It's by a-ha."] }] }, "songs", [], ["m80s", "rock"]);
  assert.deepEqual(pack[0].cats, ["m80s"]);
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.match(game, /freshPack\(token, m, difficulty, avoid\.current, catsForMode\(cats, m\)\)/);
  assert.match(game, /aria-pressed=\{cats\.includes\(x\.id\)\} onClick=\{\(\) => toggleCat\(x\.id\)\}/);
});

test("every game starts with questions that need no network, unplayed ones first, mixed kinds in a mix", () => {
  for (const m of ["songs", "lyrics", "movies", "people", "history", "facts"] as const) assert.ok(STARTER.filter((x) => x.mode === m).length >= 15, m);
  assert.equal(new Set(STARTER.map((x) => x.id)).size, STARTER.length, "no question twice");
  for (const s of STARTER.filter((x) => ["songs", "movies", "people"].includes(x.mode))) {
    assert.equal(s.clues.length, 3, s.answer);
    assert.ok(!s.clues.slice(0, 2).some((c) => normAnswer(c).includes(normAnswer(s.answer))), `${s.answer}: an early clue names it`);
  }
  const played = new Set(STARTER.filter((x) => x.mode === "songs").slice(0, 3).map((x) => x.id));
  const qs = startingQuestions("songs", played, () => 0.5);
  assert.ok(!played.has(qs[0].id) && played.has(qs[qs.length - 1].id));
  const mix = startingQuestions("mix", new Set());
  assert.ok(mix.slice(0, 20).every((x, i, a) => i === 0 || x.mode !== a[i - 1].mode));
});

test("Song Clues never uses lyrics: fresh songs with quotes are thrown out, Sing-Along is never written fresh", () => {
  const raw = { questions: [
    { answer: "Respect", clues: ["A 1967 soul hit.", "Otis Redding wrote it.", "Aretha Franklin."], fact: "f" },
    { answer: "Hey Jude", clues: ["It goes “na na na”.", "1968.", "The Beatles."] },
    { answer: "Thriller", clues: ["Thriller is the title.", "Zombies.", "Michael Jackson."] },
    { answer: "Purple Rain", clues: ["1984.", "A movie too."] },
  ] };
  const out = cleanPack(raw, "songs", ["respect"]);
  assert.deepEqual(out.map((x) => x.answer), [], "Respect was just played, Hey Jude quotes words, Thriller names itself, Purple Rain has 2 clues");
  assert.equal(cleanPack(raw, "songs").length, 1);
  assert.deepEqual(cleanPack({ questions: [{ prompt: "Old song line…", answer: "x" }] }, "lyrics"), []);
  const facts = cleanPack({ questions: [{ prompt: "Cats can see in total darkness.", answer: "Fiction", fact: "They need a little light." }] }, "facts");
  assert.equal(facts[0].answer, "false");
  // The prompt asks for no lyrics in so many words.
  assert.match(readFileSync("shared/arcade/roadTrip.ts", "utf8"), /NEVER quote or paraphrase any lyrics/);
});

test("Sing-Along only has songs published before 1929 (public domain in the US)", () => {
  const src = readFileSync("shared/arcade/roadTrip.ts", "utf8");
  const block = src.slice(src.indexOf("const LYRICS"), src.indexOf("export const STARTER"));
  for (const y of block.matchAll(/\b(1[0-9]{3})\b/g)) assert.ok(Number(y[1]) < 1929, `${y[1]} in Sing-Along`);
});

test("players, scores and the winner, read aloud", () => {
  assert.deepEqual(playersFrom([]).map((p) => p.name), ["You"]);
  assert.deepEqual(playersFrom(["Maya", "maya", " ", "Jordan"]).map((p) => p.name), ["Maya", "Jordan"]);
  assert.equal(scoreWords([{ name: "Jordan", score: 4 }, { name: "Maya", score: 7 }]), "Maya has 7 points, Jordan has 4 points.");
  assert.equal(winnerWords([{ name: "Maya", score: 7 }, { name: "Jordan", score: 4 }]), "Game over! Maya wins with 7 points!");
  assert.match(winnerWords([{ name: "Maya", score: 3 }, { name: "Jordan", score: 3 }]), /tie, everybody has 3/);
});

test("Roadside History: a story every few miles, themes in turn, rough location only", () => {
  const a = { lat: 32.4074, lon: -87.0211 }, b = { lat: 32.4074, lon: -86.9 };
  assert.ok(Math.abs(milesBetween(a, b) - 7.1) < 0.3);
  assert.ok(timeForStory(null, a, 5));
  assert.ok(timeForStory(a, b, 5) && !timeForStory(a, b, 10));
  assert.equal(nextTheme(["history", "civil_rights", "news"], "civil_rights"), "news");
  assert.equal(nextTheme(["history", "civil_rights"], "civil_rights"), "history");
  assert.deepEqual(roughFix({ lat: 32.40741, lon: -87.02119 }), { lat: 32.41, lon: -87.02 });
  assert.equal(placeWords({ town: "Selma", county: "Dallas County", state: "Alabama" }), "Selma, Dallas County, Alabama");
  const p = storyPrompt({ place: "Selma, Alabama", theme: "civil_rights", material: [{ n: 1, title: "Selma", text: "..." }], told: ["Edmund Pettus Bridge"], long: false });
  assert.match(p.system, /Use ONLY facts found in the SOURCES/);
  assert.match(p.system, /Edmund Pettus Bridge/);
  assert.match(p.system, /honestly and plainly/);
});

test("a story keeps only the sources it was given, and spoken words only", () => {
  const given = [{ title: "Selma, Alabama", url: "https://en.wikipedia.org/wiki/Selma,_Alabama", kind: "wikipedia" as const }];
  const text = "You're rolling into Selma. ".repeat(12) + "See [1] and **this** https://example.com";
  const s = cleanStory({ title: "Bloody Sunday", theme: "civil_rights", text, sources: [1, 7], topic: "Edmund Pettus Bridge" }, given, "Selma, Alabama", "history")!;
  assert.deepEqual(s.sources, given);
  assert.ok(!/\[1\]|\*\*|https?:/.test(s.text));
  assert.equal(s.theme, "civil_rights");
  assert.equal(cleanStory({ title: "x", text, sources: [5] }, given, "Selma", "history"), null, "no real source: no story");
  assert.equal(cleanStory({ title: "x", text: "Too short.", sources: [1] }, given, "Selma", "history"), null);
});

test("they're premium game plugins on a Road trip shelf, in every hub, with covers", () => {
  assert.equal(ROAD_GAMES.length, 8);
  assert.deepEqual(HUB_SHELF_ORDER.slice(0, 3), ["worlds", "action", "road"], "after the open worlds and the action games (tests/adventure-games.test.ts)");
  assert.equal(GAME_SHELF.road.title, "Road trip");
  for (const g of ROAD_GAMES) {
    assert.ok(g.premium && g.category === "road");
    assert.ok(HUB_GAMES.some((x) => x.id === g.id));
    assert.ok(coverScene(g.id), `${g.id} cover`);
    for (const hub of ["life", "work"]) {
      const p = PLUGINS.find((x) => x.id === gamePluginId(hub, g.id));
      assert.ok(p, `${hub} ${g.id}`);
      assert.equal(pluginTier(p!), "game");
      assert.ok(p!.features?.includes("Premium"));
    }
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  assert.match(pro, /isRoadside\(game\.id\)\) return <Suspense[^\n]*<RoadsideHistory/);
  assert.match(pro, /isRoadGame\(game\.id\)\) return <Suspense[^\n]*<RoadTripGame/);
  assert.match(readFileSync("client/src/components/arcade-hub/ArcadeApp.tsx", "utf8"), /else if \(isRoadGame\(id\)(?: \|\| isAdventureGame\(id\))?\) setRoad\(id\)/);
  const plist = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  assert.match(plist, /answer out loud in the Road trip games/);
  assert.match(plist, /stories about the places you drive through in Roadside History/);
});

test("the driver never has to look: read aloud, answered out loud, with a safety note", () => {
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.match(game, /keep your eyes on the road/);
  assert.match(game, /let next = askLine\(q, nameOf\(pi\)\);/);
  assert.match(game, /if \(next\) await say\(next\);/);
  assert.match(game, /void listen\(/);
  assert.match(game, /keepScreenOn\(\)/);
  const tour = readFileSync("client/src/components/road-trip/RoadsideHistory.tsx", "utf8");
  assert.match(tour, /keep your eyes on the road/);
  assert.match(tour, /navigator\.geolocation\.watchPosition/);
  assert.match(tour, /s\.kind === "wikipedia" \? "Wikipedia" : "News"/);
});

test("Roadside History is a live map and a tour guide: what's coming up, on which side, how far", () => {
  const car = { lat: 32.4074, lon: -87.06 };
  assert.ok(Math.abs(bearingTo(car, { lat: 33.4, lon: -87.06 })) < 1, "north is 0");
  assert.ok(Math.abs(bearingTo(car, { lat: 32.4074, lon: -86.9 }) - 90) < 1, "east is 90");
  const ahead = pointAhead(car, 90, 2);
  assert.ok(Math.abs(milesBetween(car, ahead) - 2) < 0.01 && ahead.lon > car.lon);
  // Heading east: north is on the left, south on the right.
  assert.equal(placeNote(car, 90, pointAhead(car, 90, 2)).words, "about 2 miles ahead");
  assert.equal(placeNote(car, 90, pointAhead(car, 130, 1)).words, "about a mile ahead, on your right");
  assert.equal(placeNote(car, 90, pointAhead(car, 20, 3)).words, "about 3 miles off to your left");
  assert.deepEqual(placeNote(car, 90, pointAhead(car, 270, 2)), { words: "about 2 miles behind you", ahead: false, miles: placeNote(car, 90, pointAhead(car, 270, 2)).miles });
  assert.equal(placeNote(car, 90, pointAhead(car, 90, 0.1)).words, "right where you are now");
  assert.equal(placeNote(car, null, pointAhead(car, 90, 0.6)).words, "about half a mile from you");
  assert.equal(headingBetween(null, car), null);
  assert.equal(headingBetween(car, pointAhead(car, 45, 0.01)), null, "too close to tell");
  assert.ok(Math.abs(headingBetween(car, pointAhead(car, 45, 0.2))! - 45) < 1);
  const p = storyPrompt({ place: "Selma", theme: "landmarks", material: [{ n: 1, title: "Edmund Pettus Bridge", text: "...", where: "about a mile ahead, on your right" }], told: [], long: false, moving: true });
  assert.match(p.system, /Talk like a tour guide riding along/);
  assert.match(p.system, /Coming up on your right, in about a mile/);
  assert.match(p.system, /never make up a direction or a distance/);
  assert.match(p.system, /Never promise they'll see something from the road/);
  assert.match(p.system, /Start with what's coming up/);
  assert.match(p.user, /\[1\] Edmund Pettus Bridge \[about a mile ahead, on your right\]/);
  const tour = readFileSync("client/src/components/road-trip/RoadsideHistory.tsx", "utf8");
  assert.match(tour, /L\.map\(box\.current/);
  // The streets come from OpenFreeMap (CARTO now needs a key and shows "API KEY REQUIRED"), bundled, no key.
  assert.match(tour, /void addBaseMap\(map, "streets"\);/);
  assert.doesNotMatch(tour, /cartocdn/);
  assert.match(tour, /x\.car\.setLatLng\(\[fix\.lat, fix\.lon\]\)/);
  assert.match(tour, /heading: headingRef\.current/);
  assert.match(tour, /className="rt-root rt-play rt-roadside rt-light"/);
  assert.match(tour, /className="rt-root rt-setup rt-light"/);
  assert.match(readFileSync("client/src/components/road-trip/roadTrip.css", "utf8"), /\.rt-light \{ background: #f6f4ef; color: #1c1c1e; \}/);
  // The trivia games are light too (the owner, Dec 22, 2026).
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  for (const screen of ["rt-setup", "rt-over", "rt-play"]) assert.match(game, new RegExp(`className="rt-root ${screen} rt-light"`), screen);
  assert.doesNotMatch(game, /className="rt-root rt-(?:setup|over|play)"/);
});

// The server, with stand-ins for OpenStreetMap, Wikipedia, the news and the AI.
type Res = { code: number; body: any };
function routes(deps: Parameters<typeof registerRoadTripRoutes>[2]) {
  const handlers: Record<string, any[]> = {};
  const app: any = { post: (path: string, ...h: any[]) => { handlers[path] = h; } };
  registerRoadTripRoutes(app, (_req: any, _res: any, next: any) => next(), deps);
  return async (path: string, body: any): Promise<Res> => {
    const out: Res = { code: 200, body: null };
    const res: any = { status(c: number) { out.code = c; return res; }, json(b: any) { out.body = b; return res; } };
    const req: any = { user: { id: Math.floor(Math.random() * 1e9) }, body };
    const chain = handlers[path];
    let i = 0;
    const next = async () => { const h = chain[i++]; if (h) await h(req, res, next); };
    await next();
    return out;
  };
}
const fakeWiki = async (url: string) => {
  if (url.includes("nominatim")) return { address: { town: "Selma", county: "Dallas County", state: "Alabama", country: "United States" } };
  if (url.includes("list=geosearch")) return { query: { geosearch: [{ title: "Edmund Pettus Bridge", lat: 32.4058, lon: -87.0186 }] } };
  if (url.includes("list=search")) return { query: { search: [{ title: "Selma, Alabama" }] } };
  if (url.includes("prop=extracts")) return { query: { pages: [
    { title: "Selma, Alabama", extract: "Selma is a city in Dallas County, Alabama. ".repeat(10) },
    { title: "Edmund Pettus Bridge", extract: "The Edmund Pettus Bridge carries U.S. Route 80 across the Alabama River in Selma. ".repeat(5) },
  ] } };
  return {};
};

test("the story route reads Wikipedia around you and keeps the AI to those sources", async () => {
  let asked = "";
  const call = routes({ aiMeter: (_q: any, _s: any, n: any) => n(), configured: () => true, fetchJson: fakeWiki, news: async () => [],
    ask: async (system, user) => { asked = system + user; return JSON.stringify({ title: "The bridge", theme: "civil_rights", text: "You're crossing into Selma. ".repeat(10), sources: [2], topic: "Edmund Pettus Bridge" }); } });
  const r = await call("/api/road-trip/story", { lat: 32.4074, lon: -87.0211, themes: ["civil_rights"], told: [] });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(r.body.story.place, "Selma, Dallas County, Alabama");
  assert.equal(r.body.story.sources[0].title, "Edmund Pettus Bridge");
  assert.match(r.body.story.sources[0].url, /^https:\/\/en\.wikipedia\.org\/wiki\/Edmund_Pettus_Bridge$/);
  assert.match(asked, /\[1\] Selma, Alabama/);
  assert.match(asked, /civil rights and racism history/);
  const bad = await call("/api/road-trip/story", { lat: 999, lon: 0 });
  assert.equal(bad.code, 400);
  const around = await wikiAround(32.4, -87.02, { town: "Selma", county: "Dallas County", state: "Alabama", country: "" }, "history", fakeWiki);
  assert.deepEqual(around.items.map((a) => a.title), ["Selma, Alabama", "Edmund Pettus Bridge"]);
  assert.deepEqual(around.pins, [{ title: "Edmund Pettus Bridge", lat: 32.4058, lon: -87.0186, url: "https://en.wikipedia.org/wiki/Edmund_Pettus_Bridge" }]);
  assert.equal(r.body.pins.length, 1, "pins for the map come with the story");
  assert.equal(r.body.story.sources[0].lat, 32.4058, "the story's places can be pinned");
});

test("driving toward something, the guide is told where it is from the car", async () => {
  let asked = "";
  const call = routes({ aiMeter: (_q: any, _s: any, n: any) => n(), configured: () => true, fetchJson: fakeWiki, news: async () => [],
    ask: async (system, user) => { asked = system + user; return JSON.stringify({ title: "Coming up: the bridge", theme: "history", text: "Coming up ahead of you is a bridge. ".repeat(10), sources: [2], topic: "the bridge" }); } });
  const r = await call("/api/road-trip/story", { lat: 32.4074, lon: -87.06, heading: 90, themes: ["history"], told: [] });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.match(asked, /\[2\] Edmund Pettus Bridge \[about 2 miles ahead\]/);
  assert.match(asked, /Start with what's coming up/);
  const still = await call("/api/road-trip/story", { lat: 32.4074, lon: -87.06, heading: "north", themes: ["history"], told: [] });
  assert.equal(still.code, 200);
  assert.match(asked, /\[2\] Edmund Pettus Bridge \[about 2 miles from you\]/, "no heading: just how far");
});

test("the pack route checks what the AI wrote, and Free accounts get the AI meter's answer", async () => {
  const call = routes({ aiMeter: (_q: any, _s: any, n: any) => n(), configured: () => true,
    ask: async () => JSON.stringify({ questions: [{ prompt: "What year did the Titanic sink?", answer: "1912", hint: "Before World War One.", fact: "It sank in April 1912." }] }) });
  const r = await call("/api/road-trip/pack", { mode: "history", difficulty: "easy", avoid: [] });
  assert.equal(r.code, 200);
  assert.equal(r.body.questions[0].answer, "1912");
  assert.equal((await call("/api/road-trip/pack", { mode: "lyrics" })).code, 400, "Sing-Along is never written fresh");
  const free = routes({ aiMeter: (_q: any, res: any) => res.status(402).json({ code: "todo_ai_limit", message: "Unlimited" }), configured: () => true, ask: async () => "{}" });
  assert.equal((await free("/api/road-trip/pack", { mode: "history" })).code, 402);
  const routesSrc = readFileSync("server/routes.ts", "utf8");
  assert.match(routesSrc, /"\/api\/road-trip\/pack", "\/api\/road-trip\/story",[^\]]*\], authMiddleware, aiOffGuard\)/);
  assert.match(routesSrc, /registerRoadTripRoutes\(app, authMiddleware, \{ aiMeter: plans\.aiMeter \}\)/);
});

test("Back during or after a game goes to that game's setup; Back on setup leaves (Dec 24, 2026)", () => {
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.match(game, /if \(phase === "setup"\) \{ end\(\); return; \}\n\s*halt\(\); setPhase\("setup"\);/);
  assert.match(game, /className="rt-back" onClick=\{goBack\}/);
  assert.match(game, /const gone = \(\) => gen\.current !== my;/, "a game left with Back never talks over the next one");
  const arcade = readFileSync("client/src/components/arcade-hub/ArcadeApp.tsx", "utf8");
  assert.match(arcade, /onLeave=\{\(\) => \{ const id = match\.gameId; void game\.leave\(\); void refresh\(\); if \(!one && GAME_INFO\[id\]\) setOpen\(id\); \}\}/);
});

test("the map's worker is bundled and started from memory, so the roads draw in the app and on the web", async () => {
  const { workerSource } = await import("../client/src/lib/baseMap");
  const raw = readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "utf8");
  const plain = workerSource(raw);
  assert.doesNotMatch(plain.slice(-400), /export\s*\{/, "a plain worker can't have export");
  assert.ok(plain.length > raw.length - 200, "only the export at the end is removed");
  const map = readFileSync("client/src/lib/baseMap.ts", "utf8");
  assert.match(map, /setWorkerUrl\)\(`\$\{url\}#maplibre-worker\.cjs`\)/);
  assert.match(map, /await mapWorkerReady\(\);/);
  const tour = readFileSync("client/src/components/road-trip/RoadsideHistory.tsx", "utf8");
  assert.match(tour, /Math\.max\(x\.map\.getZoom\(\), 15\)/, "street level, like a GPS");
});
