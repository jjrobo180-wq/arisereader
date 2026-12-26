// Knowledge batch 92 on the server (Dec 25, 2026): fun facts about 12 great inventions, so a conversation can keep going
// after "who invented the telephone". Every invention answers two ways, and the inventors' answers stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH92, batch92Lines } from "../server/offlineAiPackBatch92";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 92 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch92Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH92.INVENTION_FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every invention answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH92.INVENTION_FACTS) twoWays([`fun facts about the ${n}`, `fun facts about ${n}`, `tell me something interesting about ${n}`, `${alts.split(",")[0]} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the inventors' answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("who invented the telephone"), /Bell/);
  assert.match(ask("who invented the light bulb"), /Edison/);
});
