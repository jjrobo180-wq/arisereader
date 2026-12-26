// Knowledge batch 32 on the server (Dec 25, 2026): well-known companies, apps and organizations
// (settled history only: no prices, user counts or current bosses).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH32, batch32Lines } from "../server/offlineAiPackBatch32";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 32 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch32Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH32.TECH_CO, ...BATCH32.BRANDS, ...BATCH32.GROUPS]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 32 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's own inventions and people tables answer "explain" for a few; "what is it about" still works.
  const TABLE = new Set(["wikipedia", "disney", "lego"]);
  for (const [name, , a] of [...BATCH32.TECH_CO, ...BATCH32.BRANDS, ...BATCH32.GROUPS]) {
    assert.equal(ask(`what is ${name}`), a, name);
    assert.equal(ask(TABLE.has(name) ? `what is ${name} about` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is an apple"), /fruit/);
  assert.match(ask("what is apple"), /tech company/);
  assert.match(ask("what is the amazon"), /rainforest/);
  assert.match(ask("what is amazon prime"), /Jeff Bezos/);
  assert.match(ask("who owns instagram"), /Meta/);
  assert.match(ask("what is zelle"), /can't be reversed/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["add pepsi to my shopping list", "remind me to call uber at 5"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is the amazon river"), /4,000 miles/);
  assert.match(ask("who is steve jobs"), /co-founder of Apple/);
  assert.match(ask("who was nikola tesla"), /inventor/);
  assert.match(ask("how many calories in an apple"), /95 calories/);
  assert.match(ask("what is chatgpt"), /OpenAI/);
});
