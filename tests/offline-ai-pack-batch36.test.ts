// Knowledge batch 36 on the server (Dec 25, 2026): sports terms and rules, and oceans, seas, parks and islands
// Ari didn't know.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH36, batch36Lines } from "../server/offlineAiPackBatch36";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 36 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch36Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH36.SPORTS3, ...BATCH36.WATERS_PLACES]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 36 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's people names take "explain catcher" (Thatcher) and its medicine names "what is a rebound" (Zepbound);
  // "what are rebounds" and "explain rebound" still work.
  const TABLE = new Set(["catcher", "rebound"]);
  for (const [name, , a] of [...BATCH36.SPORTS3, ...BATCH36.WATERS_PLACES]) {
    assert.equal(ask(TABLE.has(name) ? `what are ${name}s` : `what is ${name}`), a, name);
    assert.equal(ask(name === "catcher" ? "what does a catcher do" : `explain ${name}`), a, name);
  }
  assert.match(ask("what is the pacific"), /largest and deepest/);
  assert.match(ask("what is a walk in baseball"), /four pitches/);
  assert.match(ask("what is an apple turnover"), /pastry/);
  assert.match(ask("what is a caddy"), /golfer/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me about the kickoff at 7").kind, "action");
  assert.match(ask("how much is a touchdown worth"), /touchdown/);
  assert.match(ask("how many oceans are there"), /five oceans/);
  assert.match(ask("describe field goal"), /3 points/);
});
