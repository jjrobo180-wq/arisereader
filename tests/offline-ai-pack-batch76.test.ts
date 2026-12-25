// Knowledge batch 76 on the server (Dec 25, 2026): yoga poses, hairstyles, cocktails and drinks, teas, a few martial
// arts and an instrument, and differences people ask about. Before it, all were unknown and "a mullet" got millet.
// Every entry answers two ways, and the differences already in the app (jam and jelly, a city and a town) keep theirs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH76, batch76Lines } from "../server/offlineAiPackBatch76";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const say = (k: string, n = 0) => k.split(" ").map((g) => { const c = g.split("|"); return c[Math.min(n, c.length - 1)]; }).join(" ");

test("batch 76 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch76Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of [...BATCH76.YOGA, ...BATCH76.HAIR, ...BATCH76.DRINKS, ...BATCH76.MISC]) assert.ok(a.length >= 120 && a.length <= 500, n);
  for (const [k, a] of BATCH76.DIFFS) assert.ok(a.length >= 120 && a.length <= 500, k[0]);
});

test("every entry answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of [...BATCH76.YOGA, ...BATCH76.HAIR, ...BATCH76.DRINKS, ...BATCH76.MISC]) twoWays([`what is ${n}`, `what is a ${alts.split(",")[0]}`, `explain ${n}`], a, n);
  for (const [asks, a] of BATCH76.DIFFS) { const [x, y] = say(asks[0]).replace("prime minister", "prime-minister").split(" ").slice(1).map((w) => w.replace("-", " ")); twoWays([`what is the difference between a ${x} and a ${y}`, say(asks[1] ?? asks[0]), `${x} vs ${y}`], a, asks[0]); }
});

test("differences already in the app and everyday words keep their answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is the difference between jam and jelly"), /fruit/);
  assert.match(ask("what is the difference between a city and a town"), /city/i);
  assert.match(ask("what is millet"), /grain/);
});
