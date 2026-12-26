// Knowledge batch 39 on the server (Dec 25, 2026): math words for students, parents and teachers, each with a
// plain definition and a small example.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH39, batch39Lines } from "../server/offlineAiPackBatch39";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 39 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch39Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH39.NUMBERS3, ...BATCH39.ALGEBRA3, ...BATCH39.STATS_SHAPES]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 39 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's own math table answers "explain pi" with the short value; "what is pi" and "value of pi" come here.
  const OTHER: Record<string, [string, string]> = { pi: ["what is pi", "value of pi"] };
  for (const [name, , a] of [...BATCH39.NUMBERS3, ...BATCH39.ALGEBRA3, ...BATCH39.STATS_SHAPES]) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("what is a love triangle"), /romantic/);
  assert.match(ask("what is the mode in math"), /most often/);
  assert.match(ask("what is a traffic cone"), /traffic cone/);
  assert.doesNotMatch(ask("what is dark mode"), /most often/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to study for the math test").kind, "action");
  assert.match(ask("what is the mean of 2 4 and 9"), /5/);
  assert.match(ask("what is 5 factorial"), /120/);
  assert.match(ask("what is the square root of 16"), /4/);
  assert.match(ask("what is the pythagorean theorem"), /a² \+ b² = c²/);
  assert.match(ask("what is a variable in math"), /letter or symbol/);
  assert.match(ask("what is two factor authentication"), /second/);
});
