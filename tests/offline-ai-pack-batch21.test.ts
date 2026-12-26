// Knowledge batch 21 on the server (Dec 25, 2026): flowers, houseplants, food plants, everyday vegetables and
// peppers, and lilies and cats.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH21, batch21Lines } from "../server/offlineAiPackBatch21";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
import { BATCH13 } from "../server/offlineAiPackBatch13";
import { BATCH14 } from "../server/offlineAiPackBatch14";
import { BATCH15 } from "../server/offlineAiPackBatch15";
import { BATCH16 } from "../server/offlineAiPackBatch16";
import { BATCH17 } from "../server/offlineAiPackBatch17";
import { BATCH18 } from "../server/offlineAiPackBatch18";
import { HISTORY3 } from "../server/offlineAiPackBatch19";
import { BATCH20 } from "../server/offlineAiPackBatch20";
import { BATCH8 } from "../server/offlineAiPackBatch8";
import { BATCH7 } from "../server/offlineAiPackBatch7";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
// The app's own modules answer these asks first (calendar, goals, food diary, medicine names); they need an app build.
const TAKEN = new Set<string>();

test("batch 21 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH21).flat();
  assert.ok(all.length >= 60, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14, BATCH15, BATCH16, BATCH17, BATCH18, { HISTORY3 }, BATCH20].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch21Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 21 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH21)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    const art = /s$/.test(name) || kind === "HOUSEPLANTS" ? "" : /^[aeiou]/.test(name) ? "an " : "a ";
    assert.equal(ask(`what is ${art}${name}`), a, name);
    assert.equal(ask(kind === "CRAWLERS" ? `what are the facts about ${name}` : `explain ${name}`), a, name);
  }
  assert.match(ask("is a lily toxic to cats"), /kidney failure/);
  assert.match(ask("what is a tomato"), /nightshade/);
  assert.match(ask("what are coffee beans"), /arabica/);
  assert.match(ask("how do i care for a peace lily"), /low light/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  for (const [q, re] of [["what are onion rings", /batter/], ["what is potato salad", /boiled, cubed/], ["what is olive oil", /pressed from olives/], ["what are jelly beans", /candies/], ["what is a sweet potato", /root vegetables/], ["what is tomato soup", /tomatoes/], ["how do i grow tomatoes", /6(–| to )8 hours/], ["what is a venus flytrap", /meat-eating/], ["how many calories in a potato", /calories/]] as const) assert.match(ask(q), re, q);
});
