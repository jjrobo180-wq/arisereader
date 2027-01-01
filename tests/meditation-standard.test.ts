// Meditation up to standard (Dec 31, 2026): Breathing & Meditation (the store's plugin) gets courses, progress and
// a reminder; the older Meditate page gets guided sessions, courses, Breathe and Progress.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFit } from "../shared/fit";
import { COURSES, GUIDED, courseProgress, guidedById, minutesByDay, mindCourseNext, pickNow, streaks } from "../shared/meditatePlus";

test("the courses use real guided sessions, and progress counts", () => {
  assert.equal(GUIDED.length, 10);
  for (const c of COURSES) for (const id of c.days) assert.ok(guidedById(id), id);
  const logs = [{ id: "1", date: "2026-12-30", minutes: 3, kind: "course-calm7-1" }, { id: "2", date: "2026-12-31", minutes: 5, kind: "course-calm7-2" }];
  assert.deepEqual(courseProgress(logs, COURSES[0]), { next: 3, done: 2, finished: false });
  assert.deepEqual(mindCourseNext({ courses: { calm7: [1, 2] } }, COURSES[0]), { next: 3, done: 2, finished: false });
  assert.equal(cleanFit({ mind: { courses: { calm7: [1, 2] } } }).mind?.courses.calm7.length, 2);
});

test("a pick for the time of day, minutes by day and streaks", () => {
  assert.ok(["med-sleep", "med-478", "med-scan", "med-coherent"].includes(pickNow(22, "2026-12-31").id));
  const logs = [{ id: "a", date: "2026-12-29", minutes: 5, kind: "calm" }, { id: "b", date: "2026-12-30", minutes: 10, kind: "calm" }, { id: "c", date: "2026-12-31", minutes: 3, kind: "calm" }, { id: "d", date: "2026-12-20", minutes: 3, kind: "calm" }];
  assert.deepEqual(minutesByDay(logs, "2026-12-31", 3).map((d) => d.minutes), [5, 10, 3]);
  assert.deepEqual(streaks(logs, "2026-12-31"), { current: 3, longest: 3 });
});

test("wired: Breathing & Meditation shows courses, progress and the reminder; Meditate has its five pages", () => {
  const a = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  assert.match(a, /\{kind === "mind" && <MindExtras /);
  const y = readFileSync("client/src/pages/fit/FitYogaPlus.tsx", "utf8");
  for (const t of ['testId={`fit-mind-course-${c.id}`}', 'testId="fit-mind-progress"', 'testId="fit-mind-remind"']) assert.ok(y.includes(t), t);
  const m = readFileSync("client/src/components/family-hub/Meditate.tsx", "utf8");
  for (const t of ['id: "guided"', 'id: "courses"', 'id: "breathe"', 'id: "progress"', "<GuidedPlayer"]) assert.ok(m.includes(t), t);
});
