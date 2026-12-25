// Knowledge batch 35 on the server (Dec 25, 2026): the night sky, prehistoric animals and periods, and rocks,
// minerals and gems (astrology described as a belief, not a science).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH35, batch35Lines } from "../server/offlineAiPackBatch35";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 35 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch35Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH35.SKY3, ...BATCH35.PREHISTORIC, ...BATCH35.ROCKS]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 35 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  const TABLE = new Set<string>();
  for (const [name, , a] of [...BATCH35.SKY3, ...BATCH35.PREHISTORIC, ...BATCH35.ROCKS]) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(TABLE.has(name) ? `what is ${name} like` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is the hardest mineral"), /Diamond/);
  assert.match(ask("how do i find north at night"), /Big Dipper/);
  assert.match(ask("what is astrology"), /isn't a science/);
  assert.match(ask("what is amber alert"), /abducted/);
  assert.match(ask("what is a ford taurus"), /Ford/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to watch the blood moon", "add granite cleaner to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what sign is april 25"), /Taurus/);
  assert.match(ask("what is a t rex"), /66 million years/);
  assert.match(ask("what is a diamond"), /carbon/);
});
