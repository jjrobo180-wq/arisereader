// Knowledge batch 54 on the server (Dec 25, 2026): what people in more jobs do, and workplace, project and benefits
// words. Every entry answers two ways, and the app's own insurance, union and bowling answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH54, batch54Lines } from "../server/offlineAiPackBatch54";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const ALL = Object.values(BATCH54).flat();

test("batch 54 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 70);
  for (const line of batch54Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 54 entry answers two ways", () => {
  installPack(buildPack(""));
  // The app's calendar takes "event" and its unit converter "b2c" (2 °C) in some asks; these still reach them.
  const OTHER: Record<string, string[]> = { "event planner": ["explain event planner", "event planner job"], b2c: ["what does b2c mean", "b2c meaning"] };
  for (const [name, , a] of ALL) {
    const qs = OTHER[name] ?? [`what does a ${name} do`, `what is a ${name}`, `explain ${name}`];
    assert.ok(qs.filter((q) => ask(q) === a).length >= 2, name);
  }
  assert.match(ask("what is a kanban board"), /To Do/);
  assert.match(ask("what is an out of pocket maximum"), /most you'll pay/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what is a deductible"), /before insurance/);
  assert.match(ask("what is a labor union"), /workers/);
  assert.match(ask("what is a strike in bowling"), /10 pins/);
  assert.equal(at("remind me to write my resignation letter").kind, "action");
});
