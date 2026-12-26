// Knowledge batch 56 on the server (Dec 25, 2026): banking, payments, credit, borrowing and tax words, with scam
// warnings. Every entry answers two ways, and the app's own credit, tax, task and calendar answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH56, batch56Lines } from "../server/offlineAiPackBatch56";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const ALL = Object.values(BATCH56).flat();

test("batch 56 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 60);
  for (const line of batch56Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 56 entry answers two ways", () => {
  installPack(buildPack(""));
  // "late" goes to the app's overdue tasks and "free" to its calendar for "what is"; these asks still reach them.
  const OTHER: Record<string, string[]> = { "late fee": ["explain late fee", "late fee meaning"], "free trial": ["explain free trial", "free trial meaning"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what is ${name}`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("can i pay the irs with gift cards"), /scammer/);
  assert.match(ask("what is a wire transfer"), /almost impossible to reverse/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what is a credit score"), /300 to 850/);
  assert.match(ask("what is an atm"), /Automated Teller Machine/);
  assert.match(ask("what is a 1099"), /1099/);
  assert.equal(at("remind me to cancel my free trial").kind, "action");
});
