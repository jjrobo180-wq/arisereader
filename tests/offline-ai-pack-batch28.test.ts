// Knowledge batch 28 on the server (Dec 25, 2026): dances, martial arts, board games, card games
// and group activities.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH28, batch28Lines } from "../server/offlineAiPackBatch28";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 28 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch28Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH28.DANCE_FIGHT, ...BATCH28.GAMES2]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 28 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's inventor table answers "explain" for a few inventions first.
  const INVENTOR = new Set(["scrabble"]);
  for (const [name, , a] of [...BATCH28.DANCE_FIGHT, ...BATCH28.GAMES2]) {
    assert.equal(ask(`what is a ${name}`), a, name);
    if (!INVENTOR.has(name)) assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how do you play monopoly"), /Parker Brothers/);
  assert.match(ask("what is a hula hoop"), /plastic ring/);
  assert.match(ask("how do you play uno card game"), /call "Uno!"/);
});

test("commands and the app's own games keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("lets play hangman"), /Hangman/);
  assert.match(ask("play a game"), /Trivia/);
  assert.match(ask("play trivia"), /Question 1/);
  assert.match(ask("what is the golden gate bridge"), /San Francisco/);
});
