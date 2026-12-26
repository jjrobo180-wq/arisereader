// Knowledge batch 86 on the server (Dec 25, 2026): fun facts about 42 animals, so a conversation can keep going after
// "what is an octopus". Every animal answers two ways, and the animals' own entries ("what is an octopus") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH86, batch86Lines } from "../server/offlineAiPackBatch86";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 86 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch86Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH86.ANIMAL_FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every animal answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH86.ANIMAL_FACTS) twoWays([`fun facts about ${n}`, `tell me something interesting about ${n}`, `${alts.split(",")[0]} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the animals' own entries stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is an octopus"), /octopus/i);
  assert.match(ask("how long do cats live"), /years/);
  assert.match(ask("what is a group of owls called"), /parliament/);
});
