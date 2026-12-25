// Knowledge batch 37 on the server (Dec 25, 2026): car parts and car-owner words, and house systems, renting and
// buying words, and home gadgets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH37, batch37Lines } from "../server/offlineAiPackBatch37";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 37 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch37Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH37.CAR_PARTS, ...BATCH37.HOUSE3]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 37 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  const TABLE = new Set<string>();
  for (const [name, , a] of [...BATCH37.CAR_PARTS, ...BATCH37.HOUSE3]) {
    assert.equal(ask(TABLE.has(name) ? `what are ${name}s` : `what is ${name}`), a, name);
    assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("can my landlord keep my deposit"), /normal wear and tear/);
  assert.match(ask("what is a lease"), /landlord and tenant/);
  assert.match(ask("what is a foundation makeup"), /skin tone/);
  assert.match(ask("what is a space heater"), /3 feet/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to change the furnace filter", "add surge protector to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("how do i change a tire"), /lug nuts/);
  assert.match(ask("what does the check engine light mean"), /gas cap/);
  assert.match(ask("what is insulin"), /hormone/);
  assert.match(ask("what is a timing belt"), /crankshaft/);
});
