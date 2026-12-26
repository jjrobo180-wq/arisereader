// Knowledge batch 85 on the server (Dec 25, 2026): more advanced vocabulary (S to Z and some A words) with meanings and examples, in
// the form of batches 80, 82 and 83. Before it, the app's dictionary didn't know these words. Every word answers two ways, none repeats a
// batch 80, 82 or 83 word, and words the dictionary already knew keep their answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH80, wordAnswer } from "../server/offlineAiPackBatch80";
import { BATCH82 } from "../server/offlineAiPackBatch82";
import { BATCH83 } from "../server/offlineAiPackBatch83";
import { BATCH85, batch85Lines } from "../server/offlineAiPackBatch85";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 85 is in the pack, well formed, new, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch85Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  const seen = new Set([...BATCH80.WORDS, ...BATCH82.WORDS2, ...BATCH83.WORDS3].map((r) => r[0]));
  for (const r of BATCH85.WORDS4) {
    assert.equal(r.length, 4, r[0]);
    assert.ok(!seen.has(r[0]), `twice: ${r[0]}`); seen.add(r[0]);
    assert.match(r[1], /^(noun|verb|adjective|adverb)$/, r[0]);
    assert.ok(/[.!?]$/.test(r[3]), r[0]);
  }
});

test("every word answers two ways", () => {
  installPack(buildPack(""));
  for (const r of BATCH85.WORDS4) twoWays([`what does ${r[0]} mean`, `define ${r[0]}`, `what is the meaning of ${r[0]}`, `${r[0]} definition`], wordAnswer(r), r[0]);
});

test("words the dictionary already knew keep their answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what does mitigate mean"), /less|reduce|severe/i);
  assert.match(ask("what does melancholy mean"), /sad/);
  assert.doesNotMatch(ask("what holidays are in august"), /respected and impressive/);
});
