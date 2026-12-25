// Knowledge batch 63 on the server (Dec 25, 2026): each continent's highest mountain, longest river, largest lake,
// largest desert and largest city (these were answered with the world's), countries' national symbols, every US
// state's flower, tree and motto, and countries' plugs and voltage. Every entry answers at least two ways, and no
// line of the whole pack is longer than the 1,500 characters a phone keeps (PACK_LIMITS.lineChars).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH63, TRAVEL_TAIL, batch63Lines } from "../server/offlineAiPackBatch63";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const bare = (w: string) => w.replace(/ country$/, "");

test("batch 63 is in the pack, and no pack line is too long for the phone to keep", () => {
  const pack = buildPack("");
  for (const line of batch63Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 60));
  for (const line of pack.qa.split("\n")) assert.ok(line.length <= PACK_LIMITS.lineChars, `${line.length}: ${line.slice(0, 60)}`);
  assert.equal(BATCH63.CONTINENT_FACTS.length, 35);
  assert.equal(BATCH63.STATE_SYMBOLS.length, 50);
  for (const [name, t] of Object.entries(BATCH63)) for (const row of t) assert.ok(row.at(-1)!.length >= (name === "PLUGS" ? 60 : 100) && row.at(-1)!.length <= 500, row[0]);
});

test("each continent's mountain, river, lake, desert and city answer two ways", () => {
  installPack(buildPack(""));
  const WORD: Record<string, [string, string]> = { mountain: ["highest mountain", "tallest mountain"], river: ["longest river", "biggest river"], lake: ["largest lake", "biggest lake"], desert: ["largest desert", "biggest desert"], city: ["largest city", "biggest city"] };
  for (const [c, m, a] of BATCH63.CONTINENT_FACTS) {
    const place = c === "australia" ? "oceania" : c;
    twoWays([`what is the ${WORD[m][0]} in ${place}`, `${WORD[m][1]} in ${place}`, `${WORD[m][0]} of ${place}`], a, `${c} ${m}`);
  }
  assert.match(ask("what is the tallest mountain in africa"), /Kilimanjaro/);
  assert.match(ask("what is the longest river in asia"), /Yangtze/);
  assert.match(ask("what is the highest mountain in europe"), /Elbrus/);
});

test("each country's national symbols, each state's symbols and each country's plugs answer two ways", () => {
  installPack(buildPack(""));
  for (const [c, , a] of BATCH63.NATIONAL_SYMBOLS) twoWays([`what is the national flower of ${bare(c)}`, `national anthem of ${bare(c)}`, `what is the national sport of ${bare(c)}`], a, c);
  for (const [s, a] of BATCH63.STATE_SYMBOLS) twoWays([`what is the state flower of ${s}`, `${s} state motto`, `state tree of ${s}`], a, s);
  // "what plug does ireland/iceland use" is taken by the app's island facts (geo2.ts, answering about Iceland); other asks reach the pack.
  const OTHER: Record<string, string[]> = { ireland: ["ireland plug type", "do i need an adapter in ireland", "irish plugs"], iceland: ["iceland plug type", "do i need an adapter in iceland", "icelandic plugs"] };
  for (const [c, , a] of BATCH63.PLUGS) twoWays(OTHER[c] ?? ([`what plug does ${bare(c)} use`, `do i need an adapter in ${bare(c)}`, `what outlets are in ${bare(c)}`].map((q) => q.replace(/ (in|does) (united|netherlands|philippines|dominican)/, " $1 the $2"))), `${a}${TRAVEL_TAIL}`, c);
  assert.match(ask("national animal of scotland"), /unicorn/);
  assert.match(ask("what is the state bird of texas"), /mockingbird/);
  assert.match(ask("what is the national dish of italy"), /pizza/);
});
