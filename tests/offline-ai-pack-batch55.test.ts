// Knowledge batch 55 on the server (Dec 25, 2026): body and medical-care words, and what to do in emergencies, with
// 911 and Poison Control first. Every entry answers two ways, and the app's own health and safety answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH55, EMERGENCY_LINES, batch55Lines } from "../server/offlineAiPackBatch55";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 55 entries are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(BATCH55.MED3.length >= 35 && EMERGENCY_LINES().length >= 30);
  for (const line of batch55Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of BATCH55.MED3) assert.ok(a.length >= 120 && a.length <= 500, name);
  for (const { keys, answer } of EMERGENCY_LINES()) {
    assert.ok(keys.length >= 2 && answer.length >= 120 && answer.length <= 500, keys[0]);
    assert.doesNotMatch(answer, /\d+ ?mg\b/, "no doses");
  }
});

test("every batch 55 entry answers two ways", () => {
  installPack(buildPack(""));
  // The app's unit converter takes "what is a1c" (1 °C); these asks still reach it.
  const OTHER: Record<string, string[]> = { a1c: ["a1c meaning", "explain a1c test"] };
  for (const [name, , a] of BATCH55.MED3) {
    const qs = OTHER[name] ?? [`what is ${name}`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  for (const { keys, answer } of EMERGENCY_LINES()) assert.ok(keys.map((k) => k.split(" ").map((g) => g.split("|")[0]).join(" ")).filter((q) => ask(q) === answer).length >= 2, keys[0]);
  assert.match(ask("my child swallowed a battery"), /1-800-222-1222/);
  assert.match(ask("i smell gas"), /leave the building/);
  assert.match(ask("what to do in an earthquake"), /drop/);
  assert.match(ask("what to do if there is a fire"), /get out fast/);
  assert.match(ask("what to do if someone overdoses"), /911/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what to do if someone is choking"), /911/);
  assert.match(ask("i have a fever"), /100.4/);
  assert.match(ask("find my phone"), /icloud.com\/find/);
  assert.match(ask("what is an earthquake"), /shaking/);
});
