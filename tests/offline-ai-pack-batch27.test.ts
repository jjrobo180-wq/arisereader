// Knowledge batch 27 on the server (Dec 25, 2026): vehicles and transit, boats and aircraft, travel and lodging,
// airports and borders, and road rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH27, batch27Lines } from "../server/offlineAiPackBatch27";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 27 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch27Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH27.VEHICLES, ...BATCH27.TRAVEL]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 27 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's inventor table answers "explain" for a few inventions first.
  const INVENTOR = new Set(["helicopter", "escalator", "elevator"]);
  for (const [name, , a] of [...BATCH27.VEHICLES, ...BATCH27.TRAVEL]) {
    assert.equal(ask(`what is a ${name}`), a, name);
    if (!INVENTOR.has(name)) assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how long is a passport valid"), /10 years/);
  assert.match(ask("what is tsa precheck"), /faster airport security/);
  assert.match(ask("how do roundabouts work"), /yield to cars already/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to renew my passport", "go camping this weekend"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is real id"), /May 7, 2025/);
  assert.match(ask("what is jet lag"), /jet lag/);
  assert.match(ask("what is the speed of light"), /186,282/);
});
