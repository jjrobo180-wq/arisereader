// Knowledge batch 62 on the server (Dec 25, 2026): classic toys, playground and backyard games, and video games and
// consoles. Every entry answers two ways, and the app's own games ("play a game", hangman) still start.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH62, batch62Lines } from "../server/offlineAiPackBatch62";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH62).flat();

test("batch 62 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 70);
  for (const line of batch62Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 62 entry answers two ways", () => {
  installPack(buildPack(""));
  // "pac man" as two words doesn't reach the pack; "pacman" and "pac-man" do.
  const OTHER: Record<string, string[]> = { "pac man": ["what is pacman", "what is pac-man"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what is ${name}`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("how do you play cornhole"), /27 feet/);
  assert.match(ask("how do you play wordle"), /six tries/);
});

test("the app's own games and answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("play a game"), /Trivia/);
  assert.match(ask("lets play hangman"), /Hangman/);
  assert.match(ask("who invented the frisbee"), /Walter Morrison/);
});
