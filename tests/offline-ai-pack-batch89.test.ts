// Knowledge batch 89 on the server (Dec 25, 2026): fun facts about 27 landmarks and natural wonders, so a conversation can keep going
// after "what is the Eiffel Tower". Every landmark answers two ways, and the landmarks' own entries stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH89, batch89Lines } from "../server/offlineAiPackBatch89";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 89 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch89Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH89.LANDMARK_FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every landmark answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH89.LANDMARK_FACTS) twoWays([`fun facts about the ${n}`, `fun facts about ${n}`, `tell me something interesting about ${n}`, `${alts.split(",")[0]} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the landmarks' own entries stay", () => {
  installPack(buildPack(""));
  assert.match(ask("how tall is the eiffel tower"), /m|ft/);
  assert.match(ask("what is the tallest mountain in the world"), /Everest/);
  assert.match(ask("fun facts about paris"), /Eiffel/);
});
