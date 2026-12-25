// Knowledge batch 78 on the server (Dec 25, 2026): fun facts about 27 countries, so a conversation can go on after
// "what is Japan known for", and landforms and science terms that weren't known. Every
// entry answers two ways, and the app's "facts about …" country answers and city entries stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH78, batch78Lines } from "../server/offlineAiPackBatch78";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 78 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch78Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of [...BATCH78.FUN_FACTS, ...BATCH78.LAND_SCIENCE]) assert.ok(a.length >= 120 && a.length <= 500, n);
});

test("every country's fun facts and every term answer two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH78.FUN_FACTS) { const the = /united|netherlands/.test(n) ? `the ${n}` : n; twoWays([`fun facts about ${the}`, `tell me something interesting about ${the}`, `${alts.split(",")[0]} fun facts`], a, n); }
  for (const [n, alts, a] of BATCH78.LAND_SCIENCE) twoWays([`what is a ${n}`, `what are ${alts.split(",")[0]}`, `explain ${n}`], a, n);
});

test("the app's own answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("facts about egypt"), /Cairo/);
  assert.match(ask("what are the facts about mexico city"), /Mexico City/);
  assert.match(ask("what is a migraine"), /headache/);
  assert.match(ask("what is japan known for"), /temples/);
});
