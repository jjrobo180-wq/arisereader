// Knowledge batch 88 on the server (Dec 25, 2026): fun facts about 34 big cities, so a conversation can keep going
// after "what is Paris known for". Every city answers two ways, and the cities' own entries stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH88, batch88Lines } from "../server/offlineAiPackBatch88";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 88 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch88Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH88.CITY_FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every city answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH88.CITY_FACTS) twoWays([`fun facts about ${n}`, `tell me something interesting about ${n}`, `${alts.split(",")[0]} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the cities' own entries stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is paris famous for"), /Paris/);
  assert.match(ask("what is the capital of france"), /Paris/);
  assert.match(ask("what is chicago known for"), /Chicago/);
});
