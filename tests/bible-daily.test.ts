// Bible plugin, design #2 "Today dashboard" (shared/bibleDaily.ts, components/family-hub/Bible.tsx), in every hub.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALL_CHAPTERS, BIBLE_BOOKS, BIBLE_PLANS, TOTAL_CHAPTERS, bibleStreak, bibleWeek, bookOf, chapterOf, chaptersRead, cleanAiPlan,
  cleanBible, emptyBible, logRead, markPlanRead, planToday, spread, startPlan, stopPlan,
} from "../shared/bibleDaily";
import { HUB_TABS } from "../shared/teacherHub";
import { PLUGINS } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("66 books and 1,189 chapters, and references are read the way people write them", () => {
  assert.equal(BIBLE_BOOKS.length, 66);
  assert.equal(TOTAL_CHAPTERS, 1189);
  assert.equal(ALL_CHAPTERS.length, 1189);
  assert.equal(bookOf("Psalm 23:1")?.name, "Psalms");
  assert.equal(chapterOf("Psalm 23:1-3"), "Psalms 23");
  assert.equal(chapterOf("Jude 2"), "");
  assert.equal(chapterOf("Nowhere 1"), "");
});

test("the plans cover what they say", () => {
  const year = BIBLE_PLANS.find((p) => p.id === "year")!;
  assert.equal(year.days.length, 365);
  assert.equal(year.days.flat().length, 1189);
  assert.equal(BIBLE_PLANS.find((p) => p.id === "proverbs")!.days.length, 31);
  assert.equal(spread(["a", "b"], 5).flat().join(""), "ab");
});

test("a plan moves one day at a time, logs the reading, and finishes", () => {
  let b = startPlan(emptyBible(), "comfort", "2026-12-14");
  assert.deepEqual(planToday(b, b.plans[0], "2026-12-14")?.refs, ["Psalms 23"]);
  b = markPlanRead(b, "comfort", "2026-12-14", 6);
  assert.equal(markPlanRead(b, "comfort", "2026-12-14", 6), b, "once a day");
  const same = planToday(b, b.plans[0], "2026-12-14")!;
  assert.ok(same.doneToday);
  assert.deepEqual(same.refs, ["Psalms 23"]);
  assert.deepEqual(planToday(b, b.plans[0], "2026-12-15")?.refs, ["Psalms 46"]);
  for (let d = 15; d <= 20; d++) b = markPlanRead(b, "comfort", `2026-12-${d}`, 5);
  assert.ok(planToday(b, b.plans[0], "2026-12-21")!.finished);
  assert.equal(b.reads.length, 7);
  assert.equal(stopPlan(b, "comfort").plans.length, 0);
  assert.equal(startPlan(b, "nope", "2026-12-21"), b);
});

test("streaks, the week and chapters read", () => {
  let b = emptyBible();
  for (const d of ["2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14", "2026-12-15"]) b = logRead(b, d, "John 1", 5);
  b = logRead(b, "2026-12-15", "John 3:16", 2);
  assert.deepEqual(bibleStreak(b.reads, "2026-12-16"), { current: 3, best: 3 }, "today not read yet keeps yesterday's streak");
  assert.deepEqual(bibleStreak(b.reads, "2026-12-17"), { current: 0, best: 3 });
  const week = bibleWeek(b.reads, "2026-12-16");
  assert.equal(week.length, 7);
  assert.equal(week[6].date, "2026-12-16");
  assert.equal(week[5].minutes, 7);
  assert.equal(chaptersRead(b.reads), 1, "a verse isn't a whole chapter");
  assert.equal(logRead(b, "2026-12-16", "not a ref!", 5), b);
});

test("saved progress is read back safely", () => {
  const b = cleanBible({ translation: "niv", reads: [{ date: "bad" }, { date: "2026-12-01", refs: ["John 1", "<script>"], minutes: 999 }], plans: [{ id: "year", start: "2026-12-01", done: 3 }, { id: "year", start: "2026-12-02" }, { id: "x", start: "2026-12-01" }], memory: [{ ref: "John 3:16", text: "For God" }, { ref: "" }], memoryGoal: 0 });
  assert.equal(b.translation, "kjv");
  assert.deepEqual(b.reads, [{ date: "2026-12-01", refs: ["John 1"], minutes: 240 }]);
  assert.equal(b.plans.length, 1);
  assert.equal(b.memory.length, 1);
  assert.equal(b.memoryGoal, 12);
  assert.equal(cleanAiPlan({ name: "Hope", days: [["Romans 8"], "Psalms 23"] }, "ai-abcd")?.days.length, 2);
});

test("Bible is a plugin in every hub, and passages come in the chosen translation", () => {
  const app = read("client/src/components/family-hub/Bible.tsx");
  assert.match(app, /useAppData<BibleProgress>\("bible", cleanBible\)/);
  assert.match(app, /&translation=\$\{b\.translation\}/);
  assert.match(read("server/lifehubPlugins.ts"), /bible-api\.com\/\$\{encodeURIComponent\(ref\)\}\?translation=\$\{translation\}/);
  assert.match(read("client/src/components/family-hub/lifeApps.tsx"), /bible: \(p\) => <Bible \{\.\.\.lifeBibleProps\(p\)\} \/>/);
  assert.ok((HUB_TABS as readonly string[]).includes("bible"));
  assert.match(read("client/src/pages/TeacherHub.tsx"), /tab === "bible" && <Bible /);
  for (const id of ["life-bible", "work-bible"]) assert.ok(PLUGINS.some((p) => p.id === id), id);
});
