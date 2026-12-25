// Knowledge batch 64 on the server (Dec 25, 2026): world records (malls, churches, caves, trees, bridges, trains…),
// the tallest building of big cities, every US state's highest point, and the largest provinces and states of Canada,
// Mexico and Australia. Before it, "the largest tree in the world" got the Norse world tree, "the oldest university"
// got a note on US college and "the tallest building in New York" got the Burj Khalifa. Every entry answers two ways.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH64, batch64Lines, highPointAnswer } from "../server/offlineAiPackBatch64";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
/** An ask written the way a person would say it: the first word of each choice ("largest|biggest mall world" →
 *  "largest mall in the world"), or the second word with `alt`. */
const say = (k: string, alt = false) => k.replace("@us", "us").split(" ").map((g) => g.split("|")[alt ? Math.min(1, g.split("|").length - 1) : 0]).join(" ").replace(/ (world|earth|us|canada|mexico|australia|hawaii)$/, " in the $1").replace(/the (canada|mexico|australia|hawaii)$/, "$1");

test("batch 64 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch64Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  assert.equal(BATCH64.HIGH_POINTS.length, 50);
  for (const [, a] of BATCH64.RECORDS) assert.ok(a.length >= 120 && a.length <= 500, a.slice(0, 40));
  for (const [, , a] of BATCH64.TALLEST) assert.ok(a.length >= 120 && a.length <= 500, a.slice(0, 40));
});

test("every record answers two ways", () => {
  installPack(buildPack(""));
  for (const [asks, a] of BATCH64.RECORDS) twoWays([`what is the ${say(asks[0])}`, say(asks[0], true), say(asks[1] ?? asks[0])], a, asks[0]);
  assert.match(ask("what is the largest tree in the world"), /General Sherman/);
  assert.match(ask("what is the largest island in the us"), /Big Island/);
});

test("every city's tallest building and every state's highest point answer two ways", () => {
  installPack(buildPack(""));
  for (const [c, alts, a] of BATCH64.TALLEST) twoWays([`what is the tallest building in ${c}`, `biggest skyscraper in ${c}`, `tallest building in ${alts.split(",")[0]}`], a, c);
  for (const [s, rest] of BATCH64.HIGH_POINTS) twoWays([`what is the highest point in ${s}`, `tallest mountain in ${s}`, `${s} highest peak`], highPointAnswer(s, rest), s);
  // The app's own answers stay.
  assert.match(ask("what is the tallest building in the world"), /Burj Khalifa/);
  assert.match(ask("what is the largest city in texas"), /Houston/);
  assert.match(ask("highest mountain in africa"), /Kilimanjaro/);
});
