import { test } from "node:test";
import assert from "node:assert/strict";
import { scheduleClashes, shortBlock } from "../shared/hubSchedulePhoto";

const row = (student: string, day: string, start: string, end: string, label: string) => ({ id: `${student}${day}${label}`, student, day, start, end, label });
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

test("one line per clash for all its days; empty and alternating blocks aren't clashes; marked-fine ones go away", () => {
  const rows = [
    ...DAYS.map((d) => row("Amani", d, "08:00", "08:45", "Advisory · Shuster, Jeffrey · Rm 212")),
    ...DAYS.filter((d) => d !== "Wednesday").map((d) => row("Amani", d, "08:05", "08:55", "Math 7 · Padilla, Francisco · Rm 215 · Per 1")),
    ...DAYS.map((d) => row("Javier", d, "09:00", "09:50", "Charter Co-Teaching ELD · Altunel, Veysel · Rm 212 · Alt1")),
    ...DAYS.map((d) => row("Javier", d, "09:00", "09:50", "Case Management MS · Robinson, Jermaine · Alt2")),
    row("Ulysses", "Wednesday", "10:00", "10:50", "No Scheduled Course · L/R"),
    row("Ulysses", "Wednesday", "10:00", "10:50", "Math 7 · Isaac, Kennedy · Rm 213 · Per 2"),
  ];
  const out = scheduleClashes(rows);
  assert.equal(out.length, 1);
  assert.equal(out[0].student, "Amani");
  assert.deepEqual(out[0].days, ["Monday", "Tuesday", "Thursday", "Friday"]);
  assert.equal(shortBlock(out[0].b.label), "Math 7 · Per 1");
  assert.equal(scheduleClashes(rows, [out[0].key]).length, 0);
});

test("saved labels read cleanly: no \"Per Per 1\" or \"Per Advisory\"", async () => {
  const { tidyLabel, labelParts } = await import("../shared/hubSchedulePhoto");
  assert.equal(tidyLabel("Math 7 · Isaac, Kennedy · Rm 213 · Per Per 1"), "Math 7 · Isaac, Kennedy · Rm 213 · Per 1");
  assert.equal(tidyLabel("Advisory · Ross, Sandra · Rm 213 · Per Advisory"), "Advisory · Ross, Sandra · Rm 213");
  assert.equal(tidyLabel("No Scheduled Course · Per L/R"), "No Scheduled Course · L/R");
  assert.deepEqual(labelParts("Math 7 · Rm 213 · Per 1"), { main: "Math 7", rest: "Rm 213 · Per 1" });
});
