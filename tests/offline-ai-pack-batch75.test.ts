// Knowledge batch 75 on the server (Dec 25, 2026): human anatomy: bones, joints, muscles and organs. Before it, the
// femur, biceps, ACL, aorta and about 60 more weren't known, and "the patella" got paella, "the sacrum" got Scrum
// and "the carpals" got the caracal. Every entry answers two ways, and the words they were mistaken for keep theirs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH75, batch75Lines } from "../server/offlineAiPackBatch75";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 75 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch75Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of Object.values(BATCH75).flat()) assert.ok(a.length >= 120 && a.length <= 500, n);
});

test("every bone, muscle and organ answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of Object.values(BATCH75).flat()) twoWays([`what is the ${n}`, `what are ${n}`, `what is the ${alts.split(",")[0]}`, `where is the ${n} located`], a, n);
});

test("the words they were mistaken for keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is scrum"), /agile/);
  assert.match(ask("what is paella"), /rice/);
  assert.match(ask("what is a caracal"), /cat/);
  assert.match(ask("what is a radius"), /circle/);
  assert.match(ask("what does the liver do"), /bile/);
  assert.match(ask("what is the smallest bone in the body"), /stapes/);
});
