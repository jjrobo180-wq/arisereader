// Knowledge batch 71 on the server (Dec 25, 2026): what each US state is known for. Before it, "what is Ohio known
// for" and "what is Texas famous for" weren't known. Every state answers two ways, and the app's own state facts
// (capitals, nicknames, state birds, the pack's state flowers) stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH71, batch71Lines } from "../server/offlineAiPackBatch71";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 71 has all 50 states, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch71Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  assert.equal(BATCH71.STATES.length, 50);
  for (const [s, a] of BATCH71.STATES) assert.ok(a.length >= 120 && a.length <= 500, s);
});

test("every state answers two ways", () => {
  installPack(buildPack(""));
  for (const [s, a] of BATCH71.STATES) twoWays([`what is ${s} known for`, `what is ${s} famous for`, `what is the state of ${s} known for`], a, s);
});

test("the app's own state facts stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is the capital of wyoming"), /Cheyenne/);
  assert.match(ask("what is the nickname of florida"), /Sunshine/);
  assert.match(ask("what is the state bird of texas"), /mockingbird/);
  assert.match(ask("what is the state flower of texas"), /bluebonnet/);
  assert.match(ask("what is chicago known for"), /Chicago/);
});
