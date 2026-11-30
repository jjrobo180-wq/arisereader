import { test } from "node:test";
import assert from "node:assert/strict";
import { abDayOf, cleanAbCalendar, cleanClass, cleanLesson, copyLesson, meetsOn, nextMeetings, setAbDay, withCalendar } from "../shared/lessonPlanner";

// Mon Nov 30 2026 is an A day.
const cal = cleanAbCalendar({ on: true, anchor: "2026-11-30", anchorDay: "A", set: {} })!;

test("A and B days alternate over school days, so a week can start on either", () => {
  assert.deepEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((d) => abDayOf(cal, d)), ["A", "B", "A", "B", "A"]);
  assert.equal(abDayOf(cal, "2026-12-05"), null, "weekends are neither");
  assert.equal(abDayOf(cal, "2026-12-07"), "B", "the next week starts on B");
  assert.equal(abDayOf(cal, "2026-11-27"), "B", "and days before the anchor count back");
});

test("a no-school day is skipped, and a day set by hand moves the days after it", () => {
  const off = setAbDay(cal, "2026-12-01", "off");
  assert.equal(abDayOf(off, "2026-12-01"), "off");
  assert.equal(abDayOf(off, "2026-12-02"), "B");
  const fixed = setAbDay(cal, "2026-12-03", "A");
  assert.equal(abDayOf(fixed, "2026-12-03"), "A");
  assert.equal(abDayOf(fixed, "2026-12-04"), "B");
});

test("A-day and B-day classes meet only on their days; a class can be marked as not meeting one day", () => {
  const [a, b] = withCalendar([cleanClass({ id: "a", name: "P1", rotation: "A" })!, cleanClass({ id: "b", name: "P2", rotation: "B", off: ["2026-12-01"] })!], cal);
  assert.ok(meetsOn(a, "2026-11-30") && !meetsOn(a, "2026-12-01"));
  assert.ok(!meetsOn(b, "2026-12-01"), "marked as not meeting");
  assert.deepEqual(nextMeetings(b, "2026-11-30", 2), ["2026-12-03", "2026-12-07"]);
  assert.ok(!("cal" in cleanClass({ ...a })!), "the calendar is never saved with the class");
});

test("a lesson that wasn't finished keeps why and where it stopped, and its copy picks up from there", () => {
  const l = cleanLesson({ id: "l", title: "Fractions", date: "2026-11-30", status: "partial", stopWhy: "Fire drill", stopAt: "Stopped after the I do", summary: "Plan" })!;
  assert.equal(l.status, "partial"); assert.equal(l.stopWhy, "Fire drill");
  const next = copyLesson(l, "l2", { date: "2026-12-02" });
  assert.equal(next.status, "ready");
  assert.match(next.summary!, /^Pick up where we stopped \(fire drill\): Stopped after the I do/);
  assert.equal(next.stopWhy, undefined);
});
