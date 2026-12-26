// Knowledge batch 61 on the server (Dec 25, 2026): household chemicals and materials with safety notes, light and
// waves, electronics parts, energy and water systems, and more music styles, instruments and soccer leagues.
// Every entry answers two ways, and the app's own WD-40 and organ answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH61, batch61Lines } from "../server/offlineAiPackBatch61";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH61).flat();

test("batch 61 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 50);
  for (const line of batch61Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 61 entry answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of ALL) assert.ok([`what is ${name}`, `what is a ${name}`, `explain ${name}`].filter((q) => ask(q) === a).length >= 2, name);
  assert.match(ask("is it safe to use a generator indoors"), /carbon monoxide/);
  assert.match(ask("what is soul food"), /collard greens/);
  assert.doesNotMatch(ask("what is my soul"), /Aretha/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what is wd 40"), /San Diego/);
  assert.match(ask("what is a pipe organ"), /air/);
});
