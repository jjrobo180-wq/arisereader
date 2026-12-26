import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTitle, extract, fallbackTitle, label, parseDay, parseTime, parseWhen, sentencesOf, shareItem, sharedTodos } from "../shared/shareTodos.ts";

const T = "2026-11-28"; // a Saturday

test("days in words", () => {
  assert.equal(parseDay("today", T), T);
  assert.equal(parseDay("by tomorrow", T), "2026-11-29");
  assert.equal(parseDay("Monday", T), "2026-11-30");
  assert.equal(parseDay("this Friday", T), "2026-12-04");
  assert.equal(parseDay("next Friday", T), "2026-12-04", "the coming Friday from a Saturday");
  assert.equal(parseDay("Saturday", T), "2026-12-05", "the same weekday means next week's");
  assert.equal(parseDay("Dec 4", T), "2026-12-04");
  assert.equal(parseDay("December 4th, 2026", T), "2026-12-04");
  assert.equal(parseDay("4th of December", T), "2026-12-04");
  assert.equal(parseDay("12/4", T), "2026-12-04");
  assert.equal(parseDay("1/9", T), "2027-01-09", "January has passed this year: next January");
  assert.equal(parseDay("in 3 days", T), "2026-12-01");
  assert.equal(parseDay("in 2 weeks", T), "2026-12-12");
  assert.equal(parseDay("next week", T), "2026-11-30");
  assert.equal(parseDay("end of the week", "2026-12-01"), "2026-12-04");
  assert.equal(parseDay("end of the month", T), "2026-11-30");
  assert.equal(parseDay("2026-12-15", T), "2026-12-15");
  assert.equal(parseDay("call Mom", T), "");
  assert.equal(parseDay("Feb 30", T), "", "no such day");
});

test("times in words", () => {
  assert.equal(parseTime("at 3pm"), "15:00");
  assert.equal(parseTime("3:30 PM"), "15:30");
  assert.equal(parseTime("9 a.m."), "09:00");
  assert.equal(parseTime("12am"), "00:00");
  assert.equal(parseTime("noon"), "12:00");
  assert.equal(parseTime("by 5"), "17:00");
  assert.equal(parseTime("at 10"), "10:00");
  assert.equal(parseTime("at 3:30"), "15:30");
  assert.equal(parseTime("in 3 days"), "");
  assert.equal(parseTime("room 204"), "");
  assert.deepEqual(parseWhen("tomorrow at 3pm", T), { due: "2026-11-29", time: "15:00" });
  assert.deepEqual(parseWhen("by 5", T, 10), { due: T, time: "17:00" }, "only a time: today");
  assert.deepEqual(parseWhen("at 9am", T, 14), { due: "2026-11-29", time: "09:00" }, "a time already past: tomorrow");
});

test("titles lose the asking and the date", () => {
  assert.equal(cleanTitle("Hey Jermaine, can you please send me the field trip forms by Friday?"), "Send me the field trip forms");
  assert.equal(cleanTitle("Don't forget to pick up milk tomorrow!"), "Pick up milk");
  assert.equal(cleanTitle("I need you to sign the permission slip by Dec 4 at 3pm, thanks"), "Sign the permission slip");
  assert.equal(cleanTitle("Reminder: report cards are due Monday."), "Report cards are due");
  assert.equal(cleanTitle("Could you call the dentist to reschedule? 🙏"), "Call the dentist to reschedule");
  assert.equal(cleanTitle("Please RSVP for the staff potluck by 12/4."), "RSVP for the staff potluck");
});

test("a text conversation screenshot", () => {
  const shot = `9:41
5G 87%
< Mom
iMessage
Today 2:14 PM
Hey baby, can you pick up your
grandma's prescription tomorrow
at 3pm?
Also don't forget to call the
church about Sunday's dinner
How was your day?
Delivered
I'm good! Will do
Read 2:20 PM`;
  const s = sentencesOf(shot);
  assert.ok(!s.some((x) => /^(9:41|Delivered|iMessage|5G 87%)$/.test(x)), "screen clutter dropped");
  const todos = extract(shot, T, 14);
  assert.deepEqual(todos.map((t) => t.title), ["Pick up your grandma's prescription", "Call the church about Sunday's dinner"]);
  assert.equal(todos[0].due, "2026-11-29"); assert.equal(todos[0].time, "15:00");
  assert.equal(todos[1].due, "", "about Sunday's dinner, not due Sunday");
});

test("an email screenshot", () => {
  const shot = `Inbox
From: Principal Davis
To: me
Subject: Reminders for next week
Good afternoon staff,
Please submit your IEP progress reports by Wednesday, Dec 2.
Report cards are due Friday at noon.
Remember to sign up for a conference slot.
The building will be closed on Thursday for maintenance.
Thanks,
Dr. Davis`;
  const todos = extract(shot, T);
  const titles = todos.map((t) => t.title);
  assert.ok(titles.includes("Submit your IEP progress reports"), titles.join(" | "));
  assert.equal(todos.find((t) => t.title.startsWith("Submit"))!.due, "2026-12-02");
  const rc = todos.find((t) => t.title === "Report cards are due")!;
  assert.deepEqual([rc.due, rc.time], ["2026-12-04", "12:00"]);
  assert.ok(titles.includes("Sign up for a conference slot"));
  assert.ok(!titles.some((t) => /^(Thanks|Dr\. Davis|Good afternoon)/.test(t)), "sign-offs and greetings aren't to-dos");
});

test("nothing to do: chit-chat finds nothing, and the fallback is the first line", () => {
  assert.deepEqual(extract("lol that's so funny\nHow was the game?\nWe won 3-1", T), []);
  assert.equal(fallbackTitle("9:41\nThe new library hours are 8 to 6\nSee you there"), "The new library hours are 8 to 6");
});

test("labels and what the app takes back", () => {
  assert.equal(label(T, "", T), "Today");
  assert.equal(label("2026-11-29", "15:00", T), "Tomorrow · 3:00 PM");
  assert.equal(label("2026-12-04", "", T), "Fri, Dec 4");
  assert.equal(label("", "", T), "No date");
  assert.deepEqual(shareItem('{"title":"  Send forms ","due":"2026-12-04","time":"25:00","notes":"From a screenshot","source":"Screenshot"}'), { title: "Send forms", due: "2026-12-04", time: "", notes: "From a screenshot", source: "Screenshot" });
  assert.equal(shareItem('{"title":""}'), null);
  assert.equal(shareItem("not json"), null);
  const taps = [{ id: "duo.share", action: "add", item: '{"title":"A"}' }, { id: "duo.share.work", action: "add", item: '{"title":"B"}' }, { id: "duo.todos", action: "check", item: "x" }];
  assert.deepEqual(sharedTodos(taps, "life").map((t) => t.title), ["A"]);
  assert.deepEqual(sharedTodos(taps, "work").map((t) => t.title), ["B"]);
});

test("the share extension's copy of this code is up to date, and the app wires it in", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildShareTodos } = await import("../script/buildShareTodos.mjs");
  assert.equal(readFileSync("native/share-extension/ShareTodos.js", "utf8"), await buildShareTodos(), "run: node script/buildShareTodos.mjs");
  const swift = readFileSync("native/share-extension/ShareViewController.swift", "utf8");
  for (const k of ["VNRecognizeTextRequest", "AriseShare", "\"pending\"", "duo.share.work", "FoundationModels", "completeRequest"]) assert.ok(swift.includes(k), k);
  const todo = readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(todo, /sharedTodos\(taps, "life"\)/);
  assert.match(work, /sharedTodos\(taps, "work"\)/);
  const wf = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  assert.match(wf, /add_share_extension\.rb/);
  assert.match(wf, /com\.arisereader\.arisetodo\.share/);
});
