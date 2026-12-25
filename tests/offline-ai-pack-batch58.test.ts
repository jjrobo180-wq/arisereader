// Knowledge batch 58 on the server (Dec 25, 2026): holidays and festivals around the world, and sacred texts and
// religious practices, described respectfully as what each faith's followers believe, with no scripture quoted.
// Every entry answers two ways, and the app's own holiday dates still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH58, batch58Lines } from "../server/offlineAiPackBatch58";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH58).flat();

test("batch 58 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 60);
  for (const line of batch58Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 58 entry answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of ALL) assert.ok([`what is ${name}`, `what is a ${name}`, `explain ${name}`].filter((q) => ask(q) === a).length >= 2, name);
  assert.match(ask("what is a confirmation number"), /booking/);
  assert.match(ask("what is confirmation in church"), /Christian ritual/);
  assert.match(ask("when is canada day"), /July 1/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("when is easter"), /2027/);
  assert.match(ask("when is diwali"), /festival of lights/);
});
