// Knowledge batch 80 on the server (Dec 25, 2026): advanced vocabulary (SAT and GRE words) with a meaning and an
// example. Before it, the app's dictionary didn't know any of these. Every word answers two ways, and words the
// dictionary already knew keep their answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH80, batch80Lines, wordAnswer } from "../server/offlineAiPackBatch80";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 80 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch80Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  assert.ok(BATCH80.WORDS.length >= 150);
  const seen = new Set<string>();
  for (const r of BATCH80.WORDS) {
    assert.equal(r.length, 4, r[0]);
    assert.ok(!seen.has(r[0]), `twice: ${r[0]}`); seen.add(r[0]);
    assert.match(r[1], /^(noun|verb|adjective|adverb)$/, r[0]);
    assert.ok(/[.!?]$/.test(r[3]), r[0]);
  }
});

test("every word answers two ways", () => {
  installPack(buildPack(""));
  for (const r of BATCH80.WORDS) twoWays([`what does ${r[0]} mean`, `define ${r[0]}`, `what is the meaning of ${r[0]}`, `${r[0]} definition`], wordAnswer(r), r[0]);
});

test("words the dictionary already knew keep their answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what does ubiquitous mean"), /everywhere/);
  assert.match(ask("what does ephemeral mean"), /short time/);
  assert.match(ask("what does serendipity mean"), /chance/);
});
