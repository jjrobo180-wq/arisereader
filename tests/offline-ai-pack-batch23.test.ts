// Knowledge batch 23 on the server (Dec 25, 2026): pets: young animals, health care, working dogs, adopting,
// training, grooming and feeding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH23, batch23Lines } from "../server/offlineAiPackBatch23";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 23 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch23Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH23.PETS) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 23 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of BATCH23.PETS) {
    assert.equal(ask(`what is a ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how do i potty train a puppy"), /after meals/);
  assert.match(ask("how often should i bathe my dog"), /month or two/);
  assert.match(ask("how much should i feed my cat"), /feeding guide/);
  assert.match(ask("what is the iditarod"), /Nome/);
});

test("pet commands and the app's own animal answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to walk the dog at 6").kind, "action");
  assert.equal(at("add dog food to my shopping list").kind, "action");
  assert.match(ask("what foods are toxic to dogs"), /chocolate/);
  assert.match(ask("what is a golden retriever"), /Scottish breed/);
});
