// Knowledge batch 46 on the server (Dec 25, 2026): what abbreviations stand for, "what's the difference" questions,
// and a few "how many" facts. Every line answers at least two ways; short abbreviations need "stand" or "mean", and
// the app's own abbreviation and unit answers still win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { ABBREV_LINES, DIFF_LINES, HOW_MANY_LINES, batch46Lines } from "../server/offlineAiPackBatch46";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const said = (k: string, pre: string) => pre + k.split(" ").map((g) => g.split("|")[0]).join(" ");

test("batch 46 lines are well formed, in the pack, and the right length", () => {
  const pack = buildPack("");
  const all = [...ABBREV_LINES(), ...DIFF_LINES(), ...HOW_MANY_LINES()];
  assert.ok(all.length >= 30);
  for (const line of batch46Lines().split("\n")) assert.ok(pack.qa.includes(line), line.slice(0, 40));
  for (const { keys, answer } of all) {
    assert.ok(keys.length >= 2 && keys.every((k) => k.trim().split(" ").length >= 2), keys.join(" ; "));
    assert.ok(answer.length >= 100 && answer.length <= 500, answer.slice(0, 40));
  }
  // A short abbreviation is never a key on its own or with just one other word that could be anything.
  for (const { keys } of ABBREV_LINES()) assert.ok(keys.some((k) => /stand|mean|short/.test(k)), keys[0]);
});

test("every batch 46 line answers at least two ways", () => {
  installPack(buildPack(""));
  const groups: [ReturnType<typeof ABBREV_LINES>, string][] = [[ABBREV_LINES(), "what does "], [DIFF_LINES(), "what is the "], [HOW_MANY_LINES(), ""]];
  for (const [lines, pre] of groups) for (const { keys, answer } of lines) assert.ok(keys.map((k) => said(k, pre)).filter((q) => ask(q) === answer).length >= 2, keys[0]);
  assert.match(ask("what's the difference between its and it's"), /it is/);
  assert.match(ask("what is the difference between debit and credit"), /bank account/);
  assert.match(ask("what does i.e. mean"), /id est/);
  assert.match(ask("what does anno domini mean"), /year of the Lord/);
});

test("the app's own answers keep working", () => {
  installPack(buildPack(""));
  assert.match(ask("what does eu stand for"), /European Union/);
  assert.match(ask("what does lol mean"), /Laughing Out Loud/);
  assert.match(ask("convert 5 inches to cm"), /12.7/);
  assert.match(ask("what is ai"), /artificial intelligence/);
});
