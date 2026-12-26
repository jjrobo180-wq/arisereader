// Knowledge batch 52 on the server (Dec 25, 2026): space missions, ships, disasters and turning points; wars,
// battles, treaties, laws and court cases; and empires, dynasties and ancient cultures. Every entry answers two
// ways, and the app's own history answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH52, batch52Lines } from "../server/offlineAiPackBatch52";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH52).flat();

test("batch 52 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 70);
  for (const line of batch52Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 52 entry answers two ways", () => {
  installPack(buildPack(""));
  // The app's calendar takes "event" in "what was the tunguska event"; "tell me about" and "explosion" still work.
  const OTHER: Record<string, string[]> = { "tunguska event": ["tell me about the tunguska event", "what was the tunguska explosion"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what was ${name}`, `what was the ${name}`, `tell me about the ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("what is mir"), /space station/);
  assert.match(ask("what is roswell new mexico"), /Project Mogul/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what happened at pearl harbor"), /December 7, 1941/);
  assert.match(ask("when was the civil war"), /1861 to 1865/);
  assert.match(ask("what is angkor wat"), /largest religious monument/);
  assert.match(ask("what is the capital of mali"), /Bamako/);
});
