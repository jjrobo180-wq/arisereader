// Knowledge batch 42 on the server (Dec 25, 2026): feelings, personality and mind words, and nutrition words (no diagnoses,
// no diet targets).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH42, batch42Lines } from "../server/offlineAiPackBatch42";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 42 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch42Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH42.MIND, ...BATCH42.NUTRITION]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 42 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // Built-in replies take a few first: the gratitude list ("explain gratitude"), medicine names ("ambivert" sounds
  // like Antivert, "prebiotics" like probiotics) and the food diary ("macros"). These asks still reach the entries.
  const OTHER: Record<string, [string, string]> = {
    gratitude: ["what is gratitude", "gratitude meaning"], ambivert: ["explain ambivert", "ambivert meaning"],
    prebiotics: ["explain prebiotics", "prebiotics meaning"], macros: ["explain macros", "what are macronutrients"],
  };
  for (const [name, , a] of [...BATCH42.MIND, ...BATCH42.NUTRITION]) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("what is kosher salt"), /coarse/);
  assert.match(ask("what is confidence interval"), /margin of error/);
  assert.match(ask("i'm addicted"), /1-800-662-4357/);
  assert.match(ask("what is intermittent fasting"), /check with a doctor/);
});

test("commands, moods, habits and the crisis reply keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to call my therapist", "add organic milk to my shopping list", "start a habit of reading", "i feel hopeless"]) assert.equal(at(q).kind, "action", q);
  assert.equal(at("i want to die").kind, "chat");
  assert.match(ask("how much protein in an egg"), /6 g/);
  assert.match(ask("what is my bmi"), /body mass index/);
});
