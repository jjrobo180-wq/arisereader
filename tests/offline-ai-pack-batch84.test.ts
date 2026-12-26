// Knowledge batch 84 on the server (Dec 25, 2026): fun facts about the planets, the Moon, space, the ocean
// and the human body. Before it, "fun facts about the moon", "Mars" and "the human body" weren't known. Every topic
// answers two ways, and the topics' own entries ("what is Mars") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH84, batch84Lines } from "../server/offlineAiPackBatch84";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 84 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch84Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH84.FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every topic answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH84.FACTS) twoWays([`fun facts about ${alts.split(",")[0]}`, `tell me something interesting about ${n}`, `${n} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the topics' own entries stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is mars"), /Mars/);
  assert.match(ask("how far is the moon"), /384|238/);
});
