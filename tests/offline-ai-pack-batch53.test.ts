// Knowledge batch 53 on the server (Dec 25, 2026): school and teaching words for teachers and parents — special
// education and its laws, teaching methods, assessment, kinds of schools, degrees, school life and reading.
// Every entry answers two ways, and the app's own abbreviations, reminders and plugin guides still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH53, batch53Lines } from "../server/offlineAiPackBatch53";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const ALL = Object.values(BATCH53).flat();

test("batch 53 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 70);
  for (const line of batch53Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 53 entry answers two ways", () => {
  installPack(buildPack(""));
  const OTHER: Record<string, string[]> = { "iep meaning": ["what is an iep", "what is an iep meeting"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what is ${name}`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("what is a 504 plan"), /Section 504/);
  assert.match(ask("what does idea stand for"), /Individuals with Disabilities/);
  assert.match(ask("what is the difference between accommodations and modifications"), /without changing what/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what does iep stand for"), /Individualized Education Program/);
  assert.match(ask("what is fafsa"), /Free Application/);
  assert.equal(at("remind me about the field trip").kind, "action");
});
