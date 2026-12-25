// Knowledge batch 73 on the server (Dec 25, 2026): every US president, with years, party and what they're remembered
// for. Before it, "who was James Polk" got James Cook, "Rutherford Hayes" got Hades and "Gerald Ford" got Henry Ford.
// Every president answers two ways, and the people they were mistaken for, and "who is the president", keep theirs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH73, batch73Lines } from "../server/offlineAiPackBatch73";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 73 has 45 presidents, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch73Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  assert.equal(BATCH73.PRESIDENTS.length, 45); // 47 presidencies: Cleveland and Trump each served two terms apart
  for (const [n, , a] of BATCH73.PRESIDENTS) assert.ok(a.length >= 150 && a.length <= 500 && /US president/.test(a), n);
});

test("every president answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH73.PRESIDENTS) twoWays([`who was ${n}`, `tell me about ${alts.split(",")[0]}`, `what is ${n} known for`], a, n);
});

test("the people presidents were mistaken for keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("who was henry ford"), /Ford Motor/);
  assert.match(ask("who was james cook"), /explorer/);
  assert.match(ask("who is the president"), /Trump/);
  assert.match(ask("who was the first president"), /Washington/);
  assert.match(ask("who was the 13th president"), /Fillmore/);
});
