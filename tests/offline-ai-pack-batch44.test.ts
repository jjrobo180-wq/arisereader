// Knowledge batch 44 on the server (Dec 25, 2026): world cities: where each is, what it.s known for and landmarks
// (rough sizes only; disputed places described with each side's position).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH44, batch44Lines } from "../server/offlineAiPackBatch44";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 44 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch44Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH44.CITIES3) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 44 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's people names take "explain munich" (Edvard Munch); "what is munich" and "munich facts" still work.
  const OTHER: Record<string, [string, string]> = { munich: ["what is munich", "munich facts"] };
  for (const [name, , a] of BATCH44.CITIES3) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("what is st petersburg florida"), /Tampa Bay/);
  assert.match(ask("what is jerusalem"), /disputed/);
  assert.match(ask("what is auckland"), /Wellington, not Auckland/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to book cancun").kind, "action");
  assert.match(ask("where is oslo"), /Norway/);
  assert.match(ask("what is the capital of norway"), /Oslo/);
  assert.match(ask("how far is milan from rome"), /480 km/);
  assert.match(ask("what is a hamburger"), /ground beef/);
});
