// Knowledge batch 40 on the server (Dec 25, 2026): civics and government words, political ideas (even-handed definitions),
// law and family-law terms, immigration words, and benefits and tax terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH40, batch40Lines } from "../server/offlineAiPackBatch40";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 40 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch40Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH40.GOV3, ...BATCH40.FAMILY_LAW, ...BATCH40.IMMIGRATION_TAX]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 40 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's medicine names take "what is probate" (prostate); the asks below still reach it.
  const OTHER: Record<string, [string, string]> = { probate: ["explain probate", "how does probate work"], "adopt a dog": ["how do i adopt a dog", "how do i adopt a cat"], "attorney general": ["what is an attorney general", "what does the attorney general do"], "first lady": ["what is a first lady", "what does the first lady do"] };
  for (const [name, , a] of [...BATCH40.GOV3, ...BATCH40.FAMILY_LAW, ...BATCH40.IMMIGRATION_TAX]) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("what does a governor do"), /veto state laws/);
  assert.match(ask("what is liberal arts"), /nothing to do with politics/);
  // Asking who holds an office now goes Online, never to a definition.
  for (const q of ["who is the governor of texas", "who is the secretary of state", "who is the speaker of the house"]) assert.equal(at(q).kind, "help", q);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["remind me to file taxes", "add tax forms to my shopping list"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("when are taxes due"), /April 15/);
  assert.match(ask("what is a credit card"), /credit limit/);
  assert.match(ask("what is a cabinet government"), /advisers/);
});
