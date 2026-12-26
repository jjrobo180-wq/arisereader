// Knowledge batch 87 on the server (Dec 25, 2026): more "on this day in history" dates, none already in batch 81.
// Before it, none were known. Every date answers two ways, and the app's own date answers ("what day is July 4") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH81, dayAnswer } from "../server/offlineAiPackBatch81";
import { BATCH87, batch87Lines } from "../server/offlineAiPackBatch87";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

test("batch 87 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch87Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  const seen = new Set<string>(BATCH81.DAYS.map(([m, d]) => `${m}/${d}`));
  for (const [m, d, e] of BATCH87.DAYS2) {
    assert.ok(+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31, `${m}/${d}`);
    assert.ok(!seen.has(`${m}/${d}`), `twice: ${m}/${d}`); seen.add(`${m}/${d}`);
    assert.ok(e.length >= 40 && e.length <= 420 && /\.$/.test(e), `${m}/${d}`);
  }
});

test("every date answers two ways", () => {
  installPack(buildPack(""));
  for (const [m, d, e] of BATCH87.DAYS2) { const mo = MONTHS[+m - 1]; twoWays([`what happened on ${mo} ${d}`, `${mo} ${d} in history`, `what happened on ${mo} ${d} in history`, `on this day ${mo} ${d}`], dayAnswer(+m, +d, e), `${mo} ${d}`); }
});

test("the app's own date answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what day is march 15"), /2027/);
  assert.match(ask("when is christmas"), /December 25/);
});
