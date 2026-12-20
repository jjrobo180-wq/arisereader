// "Feedback & issues" in every hub (Dec 13, 2026): reports go to the admin Inbox; replies come back in the sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { feedbackText, feedbackThread } from "../shared/todoFeedback";

const read = (p: string) => readFileSync(p, "utf8");

test("a report is a problem report the admin Inbox and email understand, with where it came from", () => {
  const t = feedbackText("bug", "  Save lost my task  ", { hub: "LifeHub", screen: "lifehub", device: "iPhone app" })!;
  assert.match(t, /^\[REPORT A PROBLEM - Todo Super App · Bug\]\nSave lost my task\n\n— Sent from LifeHub · lifehub · iPhone app$/);
  // The Inbox's own pattern (components/admin/AdminInbox.tsx) reads it as a report.
  assert.equal(/^\[REPORT A PROBLEM(?: - ([^\]]+))?\]\s*/i.exec(t)?.[1], "Todo Super App · Bug");
  assert.equal(feedbackText("idea", "   ", { hub: "WorkHub" }), null);
  assert.equal(feedbackText("idea", "x".repeat(5000), { hub: "WorkHub" })!.length < 2200, true);
});

test("the sheet shows your To Do reports and the team's replies, not other messages", () => {
  const thread = feedbackThread([
    { id: 1, senderType: "student", messageText: "[REPORT A PROBLEM - Bug/Error]\nquiz wrong", createdAt: "2026-12-01" },
    { id: 2, senderType: "student", messageText: feedbackText("idea", "Dark widgets", { hub: "LifeHub", device: "web" })!, createdAt: "2026-12-02" },
    { id: 3, senderType: "admin", messageText: "Coming soon!", createdAt: "2026-12-03" },
  ]);
  assert.deepEqual(thread.map((m) => [m.mine, m.kind, m.text]), [[true, "Idea", "Dark widgets"], [false, null, "Coming soon!"]]);
});

test("in every hub's ⋯ menu and You sheet, and mounted in LifeHub, FamilyHub, WorkHub and custom hubs", () => {
  assert.match(read("client/src/components/HubMoreMenu.tsx"), /id: "feedback", label: "Feedback & issues"/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<FeedbackHost hub=\{customSpace\?\.name \?\? \(familySpace \? "FamilyHub" : "LifeHub"\)\} \/>/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<FeedbackHost hub=\{space\?\.name \?\? "WorkHub"\} \/>/);
});
