// Knowledge batch 24 on the server (Dec 25, 2026): babies and toddlers, parenting words, childcare and school
// from preschool to college.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH24, batch24Lines } from "../server/offlineAiPackBatch24";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 24 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch24Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH24.BABY) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 24 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The calendar takes "what is a nap schedule", and an older money tip answers "explain allowance".
  for (const [name, , a] of BATCH24.BABY) {
    if (name !== "nap schedule") assert.equal(ask(`what is ${name}`), a, name);
    if (name !== "allowance") assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how do i potty train my toddler"), /18 months and 3 years/);
  assert.match(ask("how do i potty train a puppy"), /after meals/);
  assert.match(ask("when do babies start crawling"), /6 and 10 months/);
  assert.match(ask("what is a crib"), /firm, flat mattress/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to pack the stroller").kind, "action");
  assert.match(ask("what is sids"), /on their back/);
  assert.match(ask("what is fafsa"), /Free Application for Federal Student Aid/);
});
