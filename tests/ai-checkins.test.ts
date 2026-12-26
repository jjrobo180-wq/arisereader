// Arise Intelligence as a friend: check-in notifications, and how their days went (shared/aiCheckins.ts, shared/lifeAssistant.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { checkinText, followUp, planCheckins } from "../shared/aiCheckins";
import { applyAll, emptyAssistant, onlyAsked, ASSISTANT_SYSTEM, type World } from "../shared/lifeAssistant";
import { cleanAssistant } from "../shared/assistantPrefs";
import { emptyFamily } from "../shared/familyHub";

const info = { name: "Jay Robo", today: ["Pay overdue invoice", "Call mom"], overdue: [], memory: [{ text: "Job interview at Acme on Tuesday", at: "2026-11-24T15:00:00Z" }], days: [] };

test("three friendly check-ins a day, about their real day, and a follow-up on what they mentioned", () => {
  const now = new Date(2026, 10, 29, 7, 0);
  const plan = planCheckins(info, now);
  assert.equal(plan.length, 6);
  assert.deepEqual(plan.slice(0, 3).map((c) => c.kind), ["morning", "midday", "evening"]);
  assert.match(plan[0].title, /Jay/);
  assert.match(plan[0].body, /2 things on today's list, starting with "Pay overdue invoice"/);
  assert.match(plan[1].body, /Job interview at Acme on Tuesday.*How did it go\?/);
  assert.ok(plan.every((c) => c.opener.length > 10 && c.at > now.getTime()));
  // Times already gone today are skipped.
  assert.equal(planCheckins(info, new Date(2026, 10, 29, 21, 0)).length, 3);
  assert.equal(followUp({ ...info, memory: [{ text: "I like pizza", at: "2026-11-24T15:00:00Z" }] }, now), "");
  assert.match(checkinText("evening", info, now).body, /\?/);
});

test("it notes how their day went, remembers it, and asks about it later", () => {
  const w: World = { tasks: [], lists: [], family: emptyFamily() } as any;
  const now = new Date(2026, 10, 29, 20, 30);
  const r = applyAll([{ type: "log_day", text: "Long day, the interview went well", mood: 4 } as any], w, emptyAssistant(), {}, now, () => "x1");
  assert.equal(r.done.length, 1);
  assert.deepEqual(r.prefs.days, [{ date: "2026-11-29", text: "Long day, the interview went well", mood: 4 }]);
  assert.deepEqual(cleanAssistant(r.prefs)!.days, r.prefs.days); // kept when saved
  assert.equal(onlyAsked([{ type: "log_day", text: "Good day" } as any], "It was good, just tired", () => "").keep.length, 1);
  // The friend part of its instructions, with its limits.
  assert.match(ASSISTANT_SYSTEM, /friend and assistant/);
  assert.match(ASSISTANT_SYSTEM, /never a romantic or sexual partner/);
  assert.match(ASSISTANT_SYSTEM, /not a doctor/);
  assert.match(ASSISTANT_SYSTEM, /988/);
});
