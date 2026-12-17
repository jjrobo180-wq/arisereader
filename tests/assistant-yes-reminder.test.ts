// Arise Intelligence: "Sure" to its own offer to remind you makes the reminder; it's never met with "I can't do that".
// And the chat panel is always solid, so the to-dos behind never show through (Nov 29, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASSISTANT_SYSTEM, agreedReminder, asked, saidYes } from "../shared/lifeAssistant";

const offer = "That's okay, Jermaine. Sometimes resting a bit is the best thing. If you want, I can remind you gently later to check in or help you with something small when you're ready. Would you like that?";

test("late at night, 'Sure' sets a reminder for the morning", () => {
  const r = agreedReminder("Sure", offer, "Now: Sunday 2026-11-29 23:08 (America/Denver)")!;
  assert.deepEqual(r.action, { type: "add_task", title: "Check in: pick one small thing to do", due: "2026-11-30", time: "08:00" });
  assert.equal(r.when, "tomorrow at 8:00 AM");
});

test("in the afternoon, two hours from now, or what the offer said", () => {
  assert.equal(agreedReminder("ok", offer, "Now: Monday 2026-11-30 14:07")!.action.time, "16:10");
  const r = agreedReminder("yes please", "Want me to remind you to call the dentist in 30 minutes?", "Now: Monday 2026-11-30 14:07")!;
  assert.equal(r.action.time, "14:40");
  assert.equal(r.action.title, "Call the dentist");
  assert.equal(agreedReminder("yeah", "Should I remind you in an hour?", "Now: Monday 2026-11-30 10:00")!.action.time, "11:00");
});

test("only for a yes to an offer to remind", () => {
  assert.equal(agreedReminder("Nothing", offer, "Now: Sunday 2026-11-29 23:08"), null);
  assert.equal(agreedReminder("Sure", "Want to tackle one of these first?", "Now: Sunday 2026-11-29 23:08"), null);
  assert.equal(agreedReminder("Sure", offer, ""), null, "no time known");
  for (const y of ["Sure", "ok", "Yes please", "do it", "sounds good", "yep"]) assert.ok(saidYes(y), y);
  assert.ok(!saidYes("not sure"));
  assert.ok(asked({ type: "add_task", title: "Check in" }, "Sure", () => "", offer), "the yes lets the reminder through");
});

test("the AI is told to do what it offers, and the chat panel is solid", () => {
  assert.ok(ASSISTANT_SYSTEM.includes("Only offer what your actions can do"));
  assert.ok(ASSISTANT_SYSTEM.includes("DO it in this answer"));
  const server = readFileSync(new URL("../server/lifeAssistant.ts", import.meta.url), "utf8");
  assert.ok(server.indexOf("agreedReminder(lastText") < server.indexOf("I can't do that from here yet"), "tried before giving up");
  const chat = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.ok(/\{open && <div \{\.\.\.\(night \? \{ "data-dark-island": "" \} : \{ "data-light-island": "" \}\)\} data-chat-night=\{night \? "1" : "0"\} ref=\{sheet\} className="fixed inset-0 kb-sheet/.test(chat));
});
