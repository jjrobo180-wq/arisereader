// Knowledge batch 25 on the server (Dec 25, 2026): jobs and pay, workplace benefits, kinds of businesses,
// business money words, marketing, retail, unions, retirement and the European Union.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH25, batch25Lines } from "../server/offlineAiPackBatch25";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 25 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch25Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH25.WORK) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 25 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of BATCH25.WORK) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("what is my salary"), /fixed amount of pay/);
  assert.match(ask("what is the european union"), /single market/);
  assert.match(ask("what is a bowling strike"), /all 10 pins/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to send the invoice friday").kind, "action");
  assert.match(ask("what is the minimum wage"), /\$7.25/);
  assert.match(ask("how do i negotiate a raise"), /research typical pay/);
  assert.match(ask("what is a w-2"), /January 31/);
});
