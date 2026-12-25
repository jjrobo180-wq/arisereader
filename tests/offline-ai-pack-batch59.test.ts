// Knowledge batch 59 on the server (Dec 25, 2026): places of worship and holy sites, religious leaders and roles,
// beliefs, and faith traditions and denominations, described respectfully and neutrally. Every entry answers two
// ways, "what the hell" doesn't get a theology lesson, and the app's own pope and Dalai Lama answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH59, batch59Lines } from "../server/offlineAiPackBatch59";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const ALL = Object.values(BATCH59).flat();

test("batch 59 rows are well formed and in the pack", () => {
  const pack = buildPack("");
  assert.ok(ALL.length >= 50);
  for (const line of batch59Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const [name, , a] of ALL) assert.ok(name && a.length >= 120 && a.length <= 500, name);
});

test("every batch 59 entry answers two ways", () => {
  installPack(buildPack(""));
  for (const [name, , a] of ALL) assert.ok([`what is ${name}`, `what is a ${name}`, `explain ${name}`].filter((q) => ask(q) === a).length >= 2, name);
  assert.doesNotMatch(ask("what the hell is that"), /punishment/);
  assert.match(ask("what is hell in religion"), /punishment/);
  assert.match(ask("what is a llama"), /camelid/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("who is the pope"), /Leo XIV/);
  assert.match(ask("who is the dalai lama"), /Tibetan Buddhism/);
});
