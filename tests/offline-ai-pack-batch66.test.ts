// Knowledge batch 66 on the server (Dec 25, 2026): the sizes and rules of sports (fields, courts, pools, nets, balls,
// rounds, team sizes), long-standing running and jumping records, and sports and chess terms. Before it, the height
// of a basketball hoop and the size of a soccer field weren't known, and "an albatross in golf" got the seabird.
// Every entry answers two ways, and the everyday meanings ("an albatross", "hail", "a clock") stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH66, batch66Lines } from "../server/offlineAiPackBatch66";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
/** An ask in plain words: the first word of each choice ("how big|large soccer field" → "how big soccer field"). */
const say = (k: string, n = 0) => k.split(" ").map((g) => { const c = g.split("|"); return c[Math.min(n, c.length - 1)]; }).join(" ");

test("batch 66 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch66Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [, a] of BATCH66.SPORT_SIZES) assert.ok(a.length >= 120 && a.length <= 500, a.slice(0, 40));
  for (const [n, , a] of BATCH66.SPORT_TERMS) assert.ok(a.length >= 120 && a.length <= 500, n);
});

test("every sport size, record and term answers two ways", () => {
  installPack(buildPack(""));
  for (const [asks, a] of BATCH66.SPORT_SIZES) twoWays([say(asks[0]), say(asks[0], 1), say(asks[1] ?? asks[0]), `what is the ${say(asks[1] ?? asks[0], 1)}`], a, asks[0]);
  for (const [n, alts, a] of BATCH66.SPORT_TERMS) twoWays([`what is ${n}`, `what does ${alts.split(",")[0]} mean`, `explain ${n}`], a, n);
});

test("the everyday meanings and the app's own answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is an albatross"), /seabird/);
  assert.match(ask("what is hail"), /ice/);
  assert.match(ask("what is a clock"), /time/);
  assert.match(ask("how long is a football field"), /100 yards/);
  assert.match(ask("what is a grand slam in baseball"), /home run/);
  assert.match(ask("how long is a marathon"), /26\.2/);
  assert.match(ask("how high is a basketball hoop"), /10 ft/);
  // Team sizes of other sports keep their own answers (a "rugby|team" key once took them all).
  assert.match(ask("how many players on a basketball team"), /5 players/);
  assert.match(ask("how many players on a baseball team"), /9 players/);
});
