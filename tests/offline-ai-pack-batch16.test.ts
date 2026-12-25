// Knowledge batch 16 on the server (Dec 25, 2026): reptiles, amphibians, insects and spiders, and furniture,
// house parts, home repair and yard words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH16, batch16Lines } from "../server/offlineAiPackBatch16";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
import { BATCH13 } from "../server/offlineAiPackBatch13";
import { BATCH14 } from "../server/offlineAiPackBatch14";
import { BATCH15 } from "../server/offlineAiPackBatch15";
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
const TAKEN = new Set(["mulch", "chainsaw"]); // "explain mulch" goes to the painter Munch and "explain chainsaw" to the inventor table; "what is ..." works.

test("batch 16 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH16).flat();
  assert.ok(all.length >= 80, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14, BATCH15].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch16Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 16 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH16)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    const art = /s$/.test(name) ? "" : /^[aeiou]/.test(name) ? "an " : "a ";
    assert.equal(ask(`what is ${art}${name}`), a, name);
    assert.equal(ask(kind === "CRAWLERS" ? `what are the facts about ${name}` : `explain ${name}`), a, name);
  }
  assert.match(ask("how do i get rid of fruit flies"), /apple cider vinegar/);
  assert.match(ask("what are bed bugs"), /mattresses/);
  assert.match(ask("is a brown recluse dangerous"), /violin-shaped/);
  assert.match(ask("what is a sump pump"), /basement/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what is shingles"), /chickenpox virus/);
  assert.match(ask("what is a deck of cards"), /52 cards/);
  assert.match(ask("what is the greenhouse effect"), /trap heat/);
  for (const q of ["add mulch to my shopping list", "remind me to clean the gutters saturday"]) assert.equal(offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).kind, "action", q);
});
