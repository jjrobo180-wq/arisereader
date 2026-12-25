// Knowledge batch 34 on the server (Dec 25, 2026): dog, cat and horse breeds Ari didn't know
// (where from, typical size in kg and lb, what each is like).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH34, batch34Lines } from "../server/offlineAiPackBatch34";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 34 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch34Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH34.DOGS2, ...BATCH34.CATS_HORSES]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 34 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  const TABLE = new Set<string>();
  for (const [name, , a] of [...BATCH34.DOGS2, ...BATCH34.CATS_HORSES]) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(TABLE.has(name) ? `what is ${name} like` : `explain ${name}`), a, name);
  }
  assert.match(ask("how big is a saint bernard"), /54 to 82 kg/);
  assert.match(ask("what is a pony"), /14.2 hands/);
  assert.match(ask("what is a schnauzer"), /beard/);
  assert.match(ask("tell me about thoroughbreds"), /Kentucky Derby/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to walk the westie", "add dog food to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is a labrador retriever"), /popular/);
  assert.match(ask("what is a golden retriever"), /Scottish/);
  assert.match(ask("what is a horse"), /domesticated/);
});
