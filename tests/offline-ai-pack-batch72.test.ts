// Knowledge batch 72 on the server (Dec 25, 2026): a short history of 45 countries, with independence or founding,
// and their main religions. Before it, "the history of Japan", "when did Mexico become independent" and "what
// religion is Japan" weren't known. Both answers for every country are reached two ways; India's own short
// independence answer, continents and cities keep theirs; and "tell us …" doesn't turn into US history.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH72, batch72Lines } from "../server/offlineAiPackBatch72";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 72 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch72Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , h, r] of BATCH72.HISTORY) { assert.ok(h.length >= 200 && h.length <= 500, n); assert.ok(r.length >= 120 && r.length <= 400, n); }
});

test("every country's history and religion answers two ways", () => {
  installPack(buildPack(""));
  for (const [n0, alts, h, r] of BATCH72.HISTORY) {
    const n = n0.replace(/ country$/, ""), the = /united|netherlands|philippines/.test(n) ? `the ${n}` : n, alt = alts.split(",")[0];
    twoWays([`what is the history of ${the}`, `history of ${alt}`, `${n} history`], h, n);
    twoWays([`what is the main religion in ${the}`, `what religion is ${alt}`, `religion in ${n}`], r, n);
  }
});

test("other answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("when did india gain independence"), /August 15, 1947/);
  assert.match(ask("history of south america"), /continent/);
  assert.match(ask("what is the history of rome"), /Rome/);
  assert.match(ask("when did mexico become independent"), /1821/);
  assert.doesNotMatch(ask("tell us a joke"), /13 British colonies/);
});
