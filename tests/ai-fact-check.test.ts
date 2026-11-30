// Arise Intelligence's fact check (server/factCheck.ts): every dollar amount, time and date in an answer must be in
// what it was given, and answers about their own things get a second AI check against their data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FACT_CHECK_SYSTEM, aboutTheirData, knownFacts, madeUpFacts, readVerdict } from "../server/factCheck";

const data = `Saturday 2026-11-28 09:30
[t1] Pay rent · due 2026-11-25 (OVERDUE)
[t2] Call mom · due 2026-12-04 17:00
Bills: Car Payment $685 due 2026-12-13
Dentist 2026-12-09 at 9:15`;
const known = knownFacts(data, "2026-11-28");

test("amounts, times and dates in an answer must be in their data", () => {
  assert.deepEqual(madeUpFacts("Call mom on Dec 4 at 5 pm. The car payment is $685, due December 13th. Dentist at 9:15.", known), []);
  assert.deepEqual(madeUpFacts("Call mom at 6 pm on Dec 15. Car payment $700.", known).sort(), ["$700", "6 pm", "Dec 15"].sort());
  assert.deepEqual(madeUpFacts("Your dentist is 2026-12-10 at 14:00", known).sort(), ["14:00", "2026-12-10"].sort());
  // Yesterday, today, the coming week and the 1st of a month can always be named.
  assert.deepEqual(madeUpFacts("Tomorrow, Nov 29, this Friday Dec 4, or Jan 1.", known), []);
  // Advice with no times, dates or dollars isn't touched.
  assert.deepEqual(madeUpFacts("Try a 20 minute walk and drink 2 glasses of water.", known), []);
});

test("questions about their own things get the second check; the verdict is read safely", () => {
  for (const q of ["what's due tomorrow", "did I pay rent", "how many calories do I have left", "december money budget", "when is my dentist"]) assert.equal(aboutTheirData(q), true, q);
  assert.equal(aboutTheirData("tell me a joke about cats"), false);
  assert.deepEqual(readVerdict('{"ok": true}'), []);
  assert.deepEqual(readVerdict('Sure: {"ok": false, "wrong": ["Rent paid — it is OVERDUE"]}'), ["Rent paid — it is OVERDUE"]);
  assert.deepEqual(readVerdict("not json"), [], "a check that can't run never blocks the answer");
  assert.match(FACT_CHECK_SYSTEM, /Ignore general knowledge/);
});

test("both checks run on every answer, up to two rounds, before it's sent", () => {
  const s = readFileSync("server/lifeAssistant.ts", "utf8");
  assert.match(s, /for \(let round = 0; round < 2; round\+\+\) \{\s*const wrong = await problems\(answer\.reply\);/);
  assert.match(s, /const exact = madeUpFacts\(reply, known\)/);
  assert.match(s, /content: FACT_CHECK_SYSTEM/);
  assert.ok(s.indexOf("await problems(answer.reply)") < s.indexOf("return res.json({ reply: answer.reply"), "checked before it's sent");
});
