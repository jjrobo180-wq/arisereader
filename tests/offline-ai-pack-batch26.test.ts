// Knowledge batch 26 on the server (Dec 25, 2026): computer and phone words, file types, storage and gear,
// the web, and staying safe online.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH26, batch26Lines } from "../server/offlineAiPackBatch26";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 26 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch26Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of BATCH26.TECH2) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 26 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's inventor table answers "explain laptop" and "explain email" first.
  for (const [name, , a] of BATCH26.TECH2) {
    assert.equal(ask(`what is ${name}`), a, name);
    if (name !== "laptop" && name !== "email") assert.equal(ask(`explain ${name}`), a, name);
  }
  assert.match(ask("how do i take a screenshot"), /volume up/);
  assert.match(ask("how do i make a strong password"), /password manager/);
  assert.match(ask("what is a scam"), /ReportFraud/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  for (const q of ["email mom that i will be late", "send an email to john"]) assert.equal(at(q).kind, "action", q);
  assert.match(ask("what is phishing"), /fake messages/);
  assert.match(ask("what is a pdf"), /Portable Document Format/);
  assert.match(ask("what is two factor authentication"), /second step/);
});
