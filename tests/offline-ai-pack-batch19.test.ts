// Knowledge batch 19 on the server (Dec 25, 2026): more history, and everyday how-tos written as word groups.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { HISTORY3, HOWTO2_LINES, batch19Lines } from "../server/offlineAiPackBatch19";
import { offlineAnswer, installPack } from "../shared/offlineAi";

const pic = { text: "", refs: {}, more: {} } as any;
const at = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] });
const ask = (q: string) => at(q).reply;
const HOWQ = ["how do i sharpen a knife", "how do i iron a shirt", "how do i sew a button", "how do i build a campfire", "how do i pitch a tent", "how do i whistle", "how do i juggle", "how do i do a cartwheel", "how do i float in water", "how do i skip a stone", "how do i fly a kite", "how do i shuffle cards", "how do i fall asleep fast", "how do i do a push up", "how do i do a plank", "how do i improve my posture", "how do i pay off debt", "how do i build credit", "how do i negotiate a raise", "how do i prepare for an interview", "how do i learn a language", "how do i speed read"];

test("batch 19 lines are well formed and every answer is a good length", () => {
  for (const l of batch19Lines().split("\n")) assert.match(l, /^[a-z0-9 |;]+ => \S/, l.slice(0, 60));
  for (const [name, , a] of HISTORY3) assert.ok(a.length >= 120 && a.length <= 500, name);
  for (const { answer } of HOWTO2_LINES()) assert.ok(answer.length >= 120 && answer.length <= 500, answer.slice(0, 40));
  assert.equal(HOWQ.length, HOWTO2_LINES().length);
});

test("every history entry answers two ways, and every how-to answers its question", () => {
  installPack(buildPack(""));
  for (const [name, , a] of HISTORY3) { assert.equal(ask(`what was ${name}`), a, name); assert.equal(ask(`explain ${name}`), a, name); }
  HOWQ.forEach((q, i) => assert.equal(ask(q), HOWTO2_LINES()[i].answer, q));
  assert.match(ask("how long should i hold a plank"), /20 to 30 seconds/);
  assert.match(ask("how do i improve my credit score"), /pay every bill on time/);
});

test("everyday questions and commands keep their own answers", () => {
  installPack(buildPack(""));
  assert.match(ask("how do you say thank you in japanese"), /arigat/);
  assert.match(ask("how do i get a stain out"), /blot/);
  assert.match(ask("tell me a joke"), /\?/);
  assert.equal(at("remind me to pay my debt tomorrow").kind, "action");
});
