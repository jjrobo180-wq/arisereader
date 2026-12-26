// Knowledge batch 50 on the server (Dec 25, 2026): gods, heroes and creatures of world myths and folklore, and Hindu
// deities described respectfully. Every entry answers two ways, and the app's own myth and space answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH50, batch50Lines } from "../server/offlineAiPackBatch50";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH50).flat();

test("batch 50 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 55);
  for (const line of batch50Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
  // Hindu deities are described as worshipped in a living faith, not as myths.
  for (const [, , a] of BATCH50.HINDU_DEITIES) assert.match(a, /Hindu/);
});

test("every batch 50 entry answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of ALL) assert.ok([`who is ${name}`, `what is ${name}`, `tell me about ${name}`].filter((q) => ask(q) === a).length >= 2, name);
  assert.match(ask("who is apollo"), /Apollo program/);
  assert.match(ask("what is a unicorn company"), /\$1 billion/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("who is zeus"), /king of the gods/);
  assert.match(ask("who is thor"), /thunder/);
  assert.match(ask("what is the apollo program"), /Moon/);
  assert.match(ask("where is phoenix"), /Arizona/);
  assert.match(ask("what is a komodo dragon"), /largest lizard/);
});
