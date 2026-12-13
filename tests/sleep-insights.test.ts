// Sleep Score insights (shared/sleepInsights.ts) and the new night tags, notes and wind-down routine (shared/fitSleep.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addNight, cleanSleep, type Sleep } from "../shared/fitSleep";
import { bedtimesFor, bestWorst, chronotype, monthScores, regularity, routineStreak, routineToday, scoreTrend, setNightNote, sleepDebt,
  socialJetLag, tagImpact, toggleNightTag, toggleRoutine, tonight, wakeTimesFrom, weekRead, SLEEP_TAGS, DEFAULT_ROUTINE } from "../shared/sleepInsights";

const at = (day: string, hh: number, mm = 0) => { const d = new Date(`${day}T00:00:00`); d.setHours(hh, mm); return d.getTime(); };
const prev = (day: string) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayList = (end: string, n: number) => { const out: string[] = []; let k = end; for (let i = 0; i < n; i++) { out.unshift(k); k = prev(k); } return out; };
/** A night ending on `day`: in bed at bedH:bedM the evening before, up at wakeH. */
const night = (s: Sleep | undefined, day: string, bedH: number, wakeH: number, bedM = 0, wakeM = 0) => {
  const bed = bedH >= 12 ? at(prev(day), bedH, bedM) : at(day, bedH, bedM);
  return addNight(s, bed, at(day, wakeH, wakeM));
};
const NOW = new Date("2026-12-13T09:00:00");

test("tags and notes are kept, cleaned and carried over when a night is replaced", () => {
  let s = night(undefined, "2026-12-13", 23, 7);
  s = toggleNightTag(s, "2026-12-13", "caffeine");
  s = toggleNightTag(s, "2026-12-13", "reading");
  s = setNightNote(s, "2026-12-13", "  Dreamt about the beach  ");
  assert.deepEqual(s.nights[0].tags, ["caffeine", "reading"]);
  assert.equal(s.nights[0].note, "Dreamt about the beach");
  s = toggleNightTag(s, "2026-12-13", "caffeine");
  assert.deepEqual(s.nights[0].tags, ["reading"]);
  // Apple Health rewrites the night in the morning: the tags and note stay.
  s = addNight(s, at("2026-12-12", 22, 50), at("2026-12-13", 6, 55), undefined, { src: "health" });
  assert.deepEqual(s.nights[0].tags, ["reading"]);
  assert.equal(s.nights[0].note, "Dreamt about the beach");
  const c = cleanSleep({ ...s, nights: [{ ...s.nights[0], tags: ["reading", "BAD TAG", "x", "reading", "late-meal"], note: "y".repeat(900) }] })!;
  assert.deepEqual(c.nights[0].tags, ["reading", "late-meal"]);
  assert.equal(c.nights[0].note!.length, 600);
  assert.equal(setNightNote(c, "2026-12-13", "  ").nights[0].note, undefined);
  for (const t of SLEEP_TAGS) assert.match(t.id, /^[a-z][a-z-]{1,19}$/, "every tag survives cleanSleep");
});

test("routine is kept by cleanSleep, ticked per evening and counted as a streak", () => {
  let s: Sleep = { goalH: 8, nights: [], routine: ["Lights low", "Read"] };
  assert.ok(cleanSleep(s), "a routine alone is worth saving");
  s = toggleRoutine(s, "2026-12-11", 0); s = toggleRoutine(s, "2026-12-11", 1);
  s = toggleRoutine(s, "2026-12-12", 0); s = toggleRoutine(s, "2026-12-12", 1);
  s = toggleRoutine(s, "2026-12-13", 0);
  assert.deepEqual(routineToday(s, "2026-12-13"), [0]);
  assert.equal(routineStreak(s, "2026-12-13"), 2, "tonight still open doesn't break it");
  s = toggleRoutine(s, "2026-12-13", 1);
  assert.equal(routineStreak(s, "2026-12-13"), 3);
  s = toggleRoutine(s, "2026-12-13", 1);
  assert.deepEqual(routineToday(s, "2026-12-13"), [0], "tapping again unticks");
  const c = cleanSleep({ ...s, routine: [...s.routine!, "", "x".repeat(80)], routineDone: [...s.routineDone!, { date: "nope", idx: [1] }, { date: "2026-12-10", idx: [0, 0, 99, -1] }] })!;
  assert.equal(c.routine!.length, 3); assert.equal(c.routine![2].length, 60);
  assert.deepEqual(c.routineDone!.find((x) => x.date === "2026-12-10")!.idx, [0]);
  assert.ok(!c.routineDone!.some((x) => x.date === "nope"));
  assert.ok(DEFAULT_ROUTINE.length >= 4 && DEFAULT_ROUTINE.every((x) => x.length <= 60));
});

test("bedtime calculator works in whole 90-minute cycles", () => {
  assert.deepEqual(bedtimesFor("06:30"), [
    { cycles: 6, hours: 9, bed: "9:15 PM" }, { cycles: 5, hours: 7.5, bed: "10:45 PM" }, { cycles: 4, hours: 6, bed: "12:15 AM" }]);
  assert.deepEqual(wakeTimesFrom(22 * 60 + 30).map((x) => x.wake), ["4:45 AM", "6:15 AM", "7:45 AM"]);
  assert.deepEqual(tonight({ goalH: 8, nights: [], schedule: { bed: "22:30", wake: "06:30" } }), { bedtime: "10:30 PM", windDown: "10:00 PM", ideal: "10:15 PM" });
  assert.equal(tonight({ goalH: 8, nights: [] }), null);
});

test("regularity, debt, chronotype and social jet lag", () => {
  let steady: Sleep | undefined;
  for (const d of dayList("2026-12-13", 14)) steady = night(steady, d, 22, 6, 30, 30);
  assert.equal(regularity(steady, NOW), 100);
  assert.equal(sleepDebt(steady, 14, NOW), 0);
  assert.equal(socialJetLag(steady, NOW), 0);
  assert.equal(chronotype(steady, NOW)!.label, "Early bird"); // asleep 10:30 to 6:30: middle 2:30 AM

  let messy: Sleep | undefined;
  dayList("2026-12-13", 14).forEach((d, i) => { messy = i % 2 ? night(messy, d, 21, 5) : night(messy, d, 1, 9); });
  assert.ok(regularity(messy, NOW)! < 30);

  let owl: Sleep | undefined;
  for (const d of dayList("2026-12-13", 21)) {
    const off = [0, 6].includes(new Date(`${d}T12:00:00`).getDay());
    owl = off ? night(owl, d, 2, 10) : night(owl, d, 0, 7);
  }
  assert.equal(chronotype(owl, NOW)!.label, "Night owl"); // days off: 2 to 10, middle 6 AM
  assert.equal(chronotype(owl, NOW)!.free, true);
  assert.equal(socialJetLag(owl, NOW), 2.5); // 6 AM vs 3:30 AM
  assert.equal(sleepDebt({ ...owl!, goalH: 8 }, 7, NOW) > 0, true);

  assert.equal(regularity(undefined, NOW), null);
  assert.equal(chronotype(undefined, NOW), null);
});

test("tag impact finds what helps and what hurts, and the week read says it", () => {
  let s: Sleep | undefined;
  const days = dayList("2026-12-13", 12);
  days.forEach((d, i) => {
    const bad = i % 2 === 0;
    s = bad ? night(s, d, 23, 4, 0, 30) : night(s, d, 23, 7);
    s = toggleNightTag(s!, d, bad ? "alcohol" : "reading");
  });
  const imp = tagImpact(s);
  assert.equal(imp.length, 2);
  const alc = imp.find((x) => x.tag === "alcohol")!, read = imp.find((x) => x.tag === "reading")!;
  assert.ok(alc.diff < -10, `alcohol hurts: ${alc.diff}`);
  assert.ok(read.diff > 10, `reading helps: ${read.diff}`);
  assert.equal(alc.n, 6);
  assert.deepEqual(tagImpact({ goalH: 8, nights: s!.nights.slice(0, 4) }), [], "too few nights says nothing");
  // Short nights make debt the first thing to say.
  assert.match(weekRead(s, NOW), /hours short/);
  assert.match(weekRead(undefined, NOW), /few more nights/);
});

test("month scores, best and worst, and the trend", () => {
  let s: Sleep | undefined;
  for (const d of dayList("2026-12-13", 14)) s = night(s, d, 23, d.endsWith("13") ? 4 : 7);
  const m = monthScores(s, 2026, 11);
  assert.equal(m.size, 13); // Dec 1 to 13
  assert.ok(m.get("2026-12-13")! < m.get("2026-12-12")!);
  const bw = bestWorst(s, NOW)!;
  assert.equal(bw.worst.date, "2026-12-13");
  assert.ok(bw.bestScore > bw.worstScore);
  const tr = scoreTrend(s, 7, NOW)!;
  assert.ok(tr.before != null && tr.now < tr.before);
  assert.equal(scoreTrend(undefined, 7, NOW), null);
});

test("the Home Screen widget gets last night, the week and tonight", async () => {
  const { sleepWidget } = await import("../shared/sleepInsights");
  const { cleanLifeWidgets } = await import("../shared/lifeWidgets");
  let s: Sleep | undefined;
  for (const d of dayList("2026-12-13", 7)) s = night(s, d, 22, 6, 30, 30);
  s = { ...s!, schedule: { bed: "22:30", wake: "06:30" } };
  const w = sleepWidget(s, NOW);
  assert.equal(w.hours, "8h 00m"); assert.equal(w.bed, "10:30 PM"); assert.equal(w.wake, "6:30 AM");
  assert.ok(w.score >= 85); assert.equal(w.label, "Excellent");
  assert.deepEqual(w.week, [8, 8, 8, 8, 8, 8, 8]);
  assert.equal(w.bedtime, "10:30 PM"); assert.equal(w.windDown, "10:00 PM");
  assert.equal(w.debt, "On track");
  assert.deepEqual(cleanLifeWidgets({ date: "x", sleep: w }).sleep, w, "it survives the widget cleaner untouched");
  const empty = sleepWidget(undefined, NOW);
  assert.equal(empty.score, 0); assert.equal(empty.label, "Not logged"); assert.match(empty.tip, /Going to sleep/);
});
