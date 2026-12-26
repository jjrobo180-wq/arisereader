// Knowledge batch 38 on the server (Dec 25, 2026): everyday health conditions and injuries (home care, when to see a doctor;
// never doses), and grammar, punctuation and writing words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH38, batch38Lines } from "../server/offlineAiPackBatch38";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;

test("batch 38 lines are well formed, answers are a good length, names aren't repeated", () => {
  for (const l of batch38Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  const seen = new Set<string>();
  for (const [name, alts, a] of [...BATCH38.HEALTH3, ...BATCH38.GRAMMAR]) {
    assert.ok(a.length >= 120 && a.length <= 500, name);
    for (const n of [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)]) { assert.ok(!seen.has(n), n); seen.add(n); }
  }
});

test("every batch 38 entry answers, asked two ways", () => {
  installPack(buildPack(""));
  // The app's own health table answers "what is laryngitis" (sore throat), its calendar takes "free verse", and its
  // people names take "blister" (Lister) for "explain".
  const OTHER: Record<string, [string, string]> = { laryngitis: ["what causes laryngitis", "explain laryngitis"], "free verse": ["free verse meaning", "explain free verse"], blister: ["what is a blister", "how do i treat a blister"] };
  for (const [name, , a] of [...BATCH38.HEALTH3, ...BATCH38.GRAMMAR]) {
    const [one, two] = OTHER[name] ?? [`what is ${name}`, `explain ${name}`];
    assert.equal(ask(one), a, name);
    assert.equal(ask(two), a, name);
  }
  assert.match(ask("how do i cite a website"), /MLA/);
  assert.match(ask("what is mla format"), /Works Cited/);
  assert.match(ask("what is the colon"), /punctuation/);
  assert.match(ask("how do i treat a sprained ankle"), /ice/);
  assert.doesNotMatch(ask("where are my settings"), /story/);
});

test("commands and the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.equal(at("remind me to write my essay").kind, "action");
  assert.match(ask("what is a noun"), /person, place, thing/);
  assert.match(ask("what is a simile"), /like/);
  assert.match(ask("i have a uti"), /burning/);
  assert.match(ask("what is a broken bone"), /crack or break/);
});
