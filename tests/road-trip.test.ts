// Arise Arcade's Road trip shelf (the owner, Dec 21, 2026): hands-free voice games for the car, and Roadside History.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ROAD_GAMES, STARTER, askLine, cleanPack, commandOf, isRight, normAnswer, numberWords, playersFrom, pointsFor, scoreWords,
  startingQuestions, triesFor, winnerWords, type RoadQ,
} from "../shared/arcade/roadTrip";
import { cleanStory, milesBetween, nextTheme, placeWords, roughFix, storyPrompt, timeForStory } from "../shared/arcade/roadside";
import { HUB_GAMES, HUB_SHELF_ORDER, GAME_SHELF, gamePluginId } from "../shared/arcade/hubArcade";
import { PLUGINS, pluginTier } from "../shared/pluginStore";
import { coverScene } from "../shared/arcade/covers";
import { registerRoadTripRoutes, wikiAround } from "../server/roadTrip";

const q = (over: Partial<RoadQ>): RoadQ => ({ id: "x", mode: "history", prompt: "Q?", clues: [], hint: "", answer: "", aliases: [], fact: "", ...over });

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

test("clue games give 3, 2, 1 points; one-question games 2 then 1 after a hint; fact or fiction one try", () => {
  const clue = STARTER.find((x) => x.mode === "songs")!;
  assert.equal(triesFor(clue), 3);
  assert.deepEqual([0, 1, 2].map((t) => pointsFor(clue, t)), [3, 2, 1]);
  assert.match(askLine(clue, 0, "Maya"), /^Maya, Name this song\. Clue one: /);
  assert.match(askLine(clue, 1), /^Clue two: /);
  const hist = STARTER.find((x) => x.mode === "history")!;
  assert.equal(triesFor(hist), 2);
  assert.match(askLine(hist, 1), /^Here's a hint: /);
  const sing = STARTER.find((x) => x.mode === "lyrics")!;
  assert.equal(triesFor(sing), 2, "Sing-Along gives the first letter as its hint");
  assert.match(askLine(sing, 1), /starts with the letter/);
  assert.equal(triesFor(STARTER.find((x) => x.mode === "facts")!), 1);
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
  assert.equal(HUB_SHELF_ORDER[1], "road");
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
  assert.match(readFileSync("client/src/components/arcade-hub/ArcadeApp.tsx", "utf8"), /else if \(isRoadGame\(id\)\) setRoad\(id\)/);
  const plist = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  assert.match(plist, /answer out loud in the Road trip games/);
  assert.match(plist, /stories about the places you drive through in Roadside History/);
});

test("the driver never has to look: read aloud, answered out loud, with a safety note", () => {
  const game = readFileSync("client/src/components/road-trip/RoadTripGame.tsx", "utf8");
  assert.match(game, /keep your eyes on the road/);
  assert.match(game, /await say\(askLine\(q, t, /);
  assert.match(game, /void listen\(/);
  assert.match(game, /keepScreenOn\(\)/);
  const tour = readFileSync("client/src/components/road-trip/RoadsideHistory.tsx", "utf8");
  assert.match(tour, /keep your eyes on the road/);
  assert.match(tour, /navigator\.geolocation\.watchPosition/);
  assert.match(tour, /s\.kind === "wikipedia" \? "Wikipedia" : "News"/);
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
  if (url.includes("list=geosearch")) return { query: { geosearch: [{ title: "Edmund Pettus Bridge" }] } };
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
  assert.deepEqual(around.map((a) => a.title), ["Selma, Alabama", "Edmund Pettus Bridge"]);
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
