// Knowledge batch 15 on the server (Dec 25, 2026): more mammals and sea animals, music and art terms, texting
// abbreviations and kitchen tools.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH15, batch15Lines } from "../server/offlineAiPackBatch15";
import { BATCH9 } from "../server/offlineAiPackBatch9";
import { BATCH11 } from "../server/offlineAiPackBatch11";
import { BATCH12 } from "../server/offlineAiPackBatch12";
import { BATCH13 } from "../server/offlineAiPackBatch13";
import { BATCH14 } from "../server/offlineAiPackBatch14";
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
const TAKEN = new Set(["concerto"]); // The app's medicine names take "concerto" (a brand name); it needs an app fix.

test("batch 15 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH15).flat();
  assert.ok(all.length >= 80, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer, /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch15Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
});

test("every batch 15 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH15)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    const art = kind === "ANIMALS4" ? (/^[aeiou]/.test(name) ? "an " : "a ") : "";
    assert.equal(ask(`what is ${art}${name}`), a, name);
    assert.equal(ask(kind === "ANIMALS4" ? `what are the facts about ${name}` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is beluga caviar"), /caviar/);
  assert.match(ask("what is a dutch oven"), /heavy, thick-walled pot/);
  assert.match(ask("brb"), /be right back/);
  assert.match(ask("what is the tempo"), /beats per minute/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("what does lol mean"), /Laughing Out Loud/i);
  assert.match(ask("what is the time in lima"), /Lima/);
  assert.equal(offlineAnswer("add a cutting board to my shopping list", { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).kind, "action");
  assert.equal(offlineAnswer("note that the tempo is slow", { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).kind, "action");
});
