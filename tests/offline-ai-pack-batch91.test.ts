// Knowledge batch 91 on the server (Dec 25, 2026): fun facts about 10 popular sports and games, so a conversation can keep going
// after "what is basketball". Every sport answers two ways, and the sports' own entries stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH91, batch91Lines } from "../server/offlineAiPackBatch91";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);

test("batch 91 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch91Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const [n, , a] of BATCH91.SPORT_FACTS) assert.ok(a.length >= 120 && a.length <= 500 && /^Fun facts about/.test(a), n);
});

test("every sport answers two ways", () => {
  installPack(buildPack(""));
  for (const [n, alts, a] of BATCH91.SPORT_FACTS) twoWays([`fun facts about the ${n}`, `fun facts about ${n}`, `tell me something interesting about ${n}`, `${alts.split(",")[0]} fun facts`, `interesting facts about ${n}`], a, n);
});

test("the sports' own entries stay", () => {
  installPack(buildPack(""));
  // "how many players on a … team" once got rugby from a too-loose batch 66 key ("rugby|team").
  assert.match(ask("how many players on a basketball team"), /5 players/);
  assert.match(ask("how many players on a soccer team"), /11 players/);
  assert.match(ask("how long is a marathon"), /26\.2/);
  assert.match(ask("what is checkmate"), /king/);
});
