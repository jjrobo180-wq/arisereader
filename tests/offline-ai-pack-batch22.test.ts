// Knowledge batch 22 on the server (Dec 25, 2026): everyday foods and drinks, and the spelling guard that keeps
// ordinary words from being "corrected" into words the server knows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH22, batch22Lines, spellGuardWords } from "../server/offlineAiPackBatch22";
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
import { BATCH21 } from "../server/offlineAiPackBatch21";
import { BATCH8 } from "../server/offlineAiPackBatch8";
import { BATCH7 } from "../server/offlineAiPackBatch7";
import { BATCH6 } from "../server/offlineAiPackBatch6";
import { ANIMALS, FOODS, JOBS } from "../server/offlineAiPackBatch3";
import * as B4 from "../server/offlineAiPackBatch4";
import * as B5 from "../server/offlineAiPackBatch5";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const TAKEN = new Set(["sandwich", "protein shake", "protein powder"]); // inventor table and food diary take these asks first
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const lists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
// The app's own modules answer these asks first (calendar, goals, food diary, medicine names); they need an app build.

test("batch 22 rows are well formed, short enough and not repeated (also across earlier batches)", () => {
  const all = Object.values(BATCH22).flat();
  assert.ok(all.length >= 40, `${all.length} entries`);
  const earlier = new Set([...ANIMALS, ...FOODS, ...JOBS, ...lists(B4).flat(), ...lists(B5).flat(), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14, BATCH15, BATCH16, BATCH17, BATCH18, { HISTORY3 }, BATCH20, BATCH21].flatMap((b) => Object.values(b).flat())].flatMap(([n, alts]) => [n, ...alts.split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const seen = new Set<string>();
  for (const [name, alts, answer] of all) {
    assert.ok(answer.length >= 120 && answer.length <= 500, `${name}: ${answer.length} characters`);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) {
      assert.ok(!seen.has(n.toLowerCase()), `repeated: ${n}`); seen.add(n.toLowerCase());
      assert.ok(!earlier.has(n.toLowerCase()), `already in an earlier batch: ${n}`);
    }
    assert.doesNotMatch(answer.replace(/[\d,]+ mg of (sodium|caffeine)/g, ""), /\b\d+\s?(mg|mcg|milligrams?)\b/, `no doses: ${name}`);
  }
  for (const l of batch22Lines().split("\n")) { assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60)); assert.ok(l.length <= 1500, "line too long"); }
});

test("every batch 22 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  for (const [kind, list] of Object.entries(BATCH22)) for (const [name, , a] of list) {
    if (TAKEN.has(name)) continue;
    const art = "";
    assert.equal(ask(`what is ${art}${name}`), a, name);
    assert.equal(ask(kind === "CRAWLERS" ? `what are the facts about ${name}` : `explain ${name}`), a, name);
  }
  assert.match(ask("what is a ham radio"), /amateur radio/);
  assert.match(ask("what is a corn dog"), /cornmeal/);
  assert.match(ask("what is a pie chart"), /circle/);
  assert.match(ask("what is cold brew"), /steeping/);
});

test("the spelling guard keeps ordinary words from being turned into other words, and never answers", () => {
  installPack(buildPack(""));
  const pack = buildPack("");
  assert.ok(spellGuardWords(pack.qa).length > 8000);
  assert.ok(pack.qa.split("\n").filter((l) => l.startsWith("arisespellguard ")).length > 50, "the guard is in the pack");
  for (const [q, not] of [["what is a reminder", /Reindeer/], ["what is a speaker", /Sneakers/], ["what is starting", /starling/], ["what is a screw", /Shrews/], ["what is a magazine", /Margarine/], ["what is education", /equation/], ["what is bitter", /Butter is made/], ["what is causing this", /Caulk/], ["click the button", /clock/]] as const) assert.doesNotMatch(ask(q), not, q);
  assert.doesNotMatch(ask("arisespellguard"), /spelling guard/);
  assert.match(ask("what is photosinthesis"), /Photosynthesis/);
});

test("everyday questions keep their own answers", () => {
  installPack(buildPack(""));
  for (const [q, re] of [["what is a buttermilk substitute", /lemon juice/], ["what is milk chocolate", /cocoa butter/], ["how do i hard boil eggs", /cold water/], ["how much water should i drink", /15.5 cups/], ["what is baking soda", /leavening/], ["what is cheesecake", /cream cheese/], ["what is egg drop soup", /beaten eggs/]] as const) assert.match(ask(q), re, q);
  assert.equal(offlineAnswer("remind me to drink water", { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).kind, "action");
});
