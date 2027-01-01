// Wartime: World War II on the same day it happened (shared/wartime.ts, shared/wartimeEvents.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PHASES, WAR_DAYS, WAR_END, WAR_EVENTS, WAR_START, addDays, bestYear, cleanWarProfile, frontsOn, longDate, mergeWarProfiles, milestones,
  nearest, newWarProfile, phaseOn, promptFor, realTimeDate, sameDay, startFor, storyOf, streak, tickWarCheckin, turningPoints, warDay, withWarCheckin,
} from "../shared/wartime";
import { checkinLink } from "../shared/notifyLinks";
import { dailyReminderPlan, dueDailyReminders } from "../shared/dailyCheckins";

test("days of the war", () => {
  assert.equal(WAR_DAYS, 2194);
  assert.equal(warDay("1939-09-01"), 1);
  assert.equal(warDay("1941-11-29"), 821);
  assert.equal(warDay("1941-12-07"), 829);
  assert.equal(warDay("1945-09-02"), 2194);
  assert.equal(warDay("1939-08-31"), null);
  assert.equal(warDay("1945-09-03"), null);
  assert.equal(longDate("1941-11-29"), "Saturday, November 29, 1941");
  assert.equal(longDate("1942-11-29"), "Sunday, November 29, 1942");
});

test("the library: every date real, in the war, and in order of the war", () => {
  for (const ev of WAR_EVENTS) {
    assert.ok(warDay(ev.d), `${ev.d} ${ev.t}`);
    assert.ok(ev.t.length > 3 && ev.b.length > 30, ev.t);
    assert.ok(!/  /.test(ev.b), ev.t);
  }
  const ds = WAR_EVENTS.map((e) => e.d);
  assert.deepEqual(ds, [...ds].sort(), "listed in order");
  assert.ok(WAR_EVENTS.length >= 130);
});

test("every day of the war sits in exactly one stretch, end to end", () => {
  assert.equal(PHASES[0].from, WAR_START);
  assert.equal(PHASES[PHASES.length - 1].to, WAR_END);
  for (let i = 1; i < PHASES.length; i++) assert.equal(PHASES[i].from, addDays(PHASES[i - 1].to, 1), PHASES[i].title);
  for (let d = WAR_START; d <= WAR_END; d = addDays(d, 9)) assert.ok(phaseOn(d), d);
});

test("November 29 during the war, year by year", () => {
  const all = sameDay("2026-11-29");
  assert.deepEqual(all.map((s) => s.year), [1939, 1940, 1941, 1942, 1943, 1944]);
  const y41 = all.find((s) => s.year === 1941)!;
  assert.equal(y41.day, 821);
  assert.equal(y41.weekday, "Saturday");
  assert.equal(y41.events[0].t, "Tokyo decides on war");
  assert.equal(y41.next!.ev.t, "The Soviet counterattack at Moscow");
  assert.equal(all.find((s) => s.year === 1944)!.events[0].t, "A submarine sinks the giant Shinano");
  assert.ok(promptFor(y41).endsWith("?"));
});

test("August 2 works too, and a day with no story points to the nearest", () => {
  const aug = sameDay("2027-08-02");
  assert.deepEqual(aug.map((s) => s.year), [1940, 1941, 1942, 1943, 1944, 1945], "1939 is before the war");
  assert.equal(aug.find((s) => s.year === 1943)!.events[0].t, "PT-109 is cut in two");
  const quiet = storyOf("1941-12-04")!;
  assert.equal(quiet.events.length, 0);
  assert.equal(quiet.near!.ev.t, "The Soviet counterattack at Moscow");
  assert.equal(quiet.near!.days, 1);
  assert.equal(sameDay("2028-02-29").map((s) => s.year).join(), "1940,1944", "leap day only in leap years");
  assert.equal(bestYear(sameDay("2026-12-07")), 1941);
});

test("family-friendly leaves out the hardest days", () => {
  assert.ok(storyOf("1942-01-20", "full")!.events.length === 1);
  assert.ok(storyOf("1942-01-20", "family")!.events.length === 0);
  assert.ok(milestones("family").every((e) => !e.mature));
  assert.ok(frontsOn("2026-11-29").some((g) => g.label === "Leaders & talks"));
  assert.deepEqual(turningPoints(12).map((e) => e.d), ["1941-12-05", "1941-12-07", "1941-12-08", "1944-12-16"]);
});

test("real-time mode: always today's date, a day a day and a year a year, opened or not", () => {
  assert.equal(realTimeDate("2026-09-01", "2026-09-01"), "1939-09-01");
  assert.equal(realTimeDate("2026-09-01", "2026-11-29"), "1939-11-29");
  assert.equal(realTimeDate("2026-11-29", "2027-01-01"), "1940-01-01", "started November 29: New Year's Day is January 1, 1940");
  assert.equal(realTimeDate("2027-01-01", "2027-01-01"), "1940-01-01", "starting on January 1 starts in 1940");
  assert.equal(realTimeDate("2026-11-29", "2027-12-07"), "1940-12-07");
  assert.equal(realTimeDate("2026-11-29", "2028-12-07"), "1941-12-07");
  assert.equal(realTimeDate("2026-11-29", "2032-02-29"), "1945-02-28", "a leap day the war year doesn't have");
  assert.equal(realTimeDate("2026-09-01", "2040-01-01"), WAR_END, "stops at the end");
  assert.equal(realTimeDate(startFor("1941-12-07", "2026-11-29"), "2026-11-29"), "1941-11-29", "jump to a year, keeping today's date");
});

test("profile: cleaned, merged across devices, streaks", () => {
  const p = cleanWarProfile({ mode: "real", level: "nope", time: "25:00", relived: ["2026-11-28", "x", "2026-11-28"], journal: [{ id: "a", war: "1941-11-29", prompt: "?", text: "  ", at: 1 }] });
  assert.equal(p.mode, "real"); assert.equal(p.level, "full"); assert.equal(p.time, ""); assert.deepEqual(p.relived, ["2026-11-28"]); assert.equal(p.journal.length, 0);
  const a = { ...newWarProfile(), setAt: 5, time: "07:00", relived: ["2026-11-27"], journal: [{ id: "j1", war: "1941-11-29", prompt: "", text: "phone", at: 3 }] };
  const b = { ...newWarProfile(), setAt: 9, time: "20:30", relived: ["2026-11-28"], journal: [{ id: "j1", war: "1941-11-29", prompt: "", text: "laptop", at: 7 }, { id: "j2", war: "1942-11-29", prompt: "", text: "gone", at: 8 }], gone: ["j2"] };
  const m = mergeWarProfiles(a, b);
  assert.equal(m.time, "20:30", "the later settings win");
  assert.deepEqual(m.relived, ["2026-11-27", "2026-11-28"]);
  assert.deepEqual(m.journal.map((j) => j.text), ["laptop"], "newest edit wins; deleted stays deleted");
  assert.equal(streak(["2026-11-27", "2026-11-28"], "2026-11-29"), 2);
  assert.equal(streak(["2026-11-27", "2026-11-28", "2026-11-29"], "2026-11-29"), 3);
  assert.equal(streak(["2026-11-25"], "2026-11-29"), 0);
});

test("the day's reminder is a check-in that opens Wartime, in every hub", () => {
  const on = withWarCheckin(undefined, "07:00");
  assert.equal(on.custom.find((c) => c.id === "wartime")!.time, "07:00");
  assert.equal(withWarCheckin(on, "08:15").custom.filter((c) => c.id === "wartime").length, 1);
  const ticked = tickWarCheckin(on, "2026-11-29")!;
  assert.equal(ticked.log["2026-11-29"].wartime, "");
  assert.equal(tickWarCheckin(ticked, "2026-11-29"), null, "already ticked");
  assert.equal(withWarCheckin(ticked, "").custom.length, 0);
  assert.equal(checkinLink("/#/lifehub", "custom:wartime"), "/#/lifehub?go=wartime");
  const plan = dailyReminderPlan({ settings: on, cooked: false, family: { habits: [], routines: [], notify: undefined as never }, habits: false, routines: false }, "2026-11-29");
  const due = dueDailyReminders(plan, { date: "2026-11-29", minutes: 7 * 60 + 1, sent: {}, keyPrefix: "d:", url: "/#/lifehub", link: (id) => checkinLink("/#/lifehub", id), followUps: 0, every: 60, window: 30 });
  assert.deepEqual(due.map((d) => d.url), ["/#/lifehub?go=wartime"]);
  assert.equal(dueDailyReminders(dailyReminderPlan({ settings: ticked, cooked: false, family: { habits: [], routines: [], notify: undefined as never }, habits: false, routines: false }, "2026-11-29"), { date: "2026-11-29", minutes: 7 * 60 + 1, sent: {}, keyPrefix: "d:", url: "/x", followUps: 0, every: 60, window: 30 }).length, 0, "no reminder once read");
  const hub = readFileSync(new URL("../shared/hubReminders.ts", import.meta.url), "utf8");
  assert.ok(hub.includes('id === "custom:wartime" ? `${HUB_REMINDER_URL}?go=wartime`'));
});

test("nearest prefers what's coming", () => {
  assert.equal(nearest("1944-06-05")!.ev.t, "D-Day");
});

test("pictures for every story, and colors that work in light mode, night mode and every look", () => {
  const ui = readFileSync(new URL("../client/src/components/Wartime.tsx", import.meta.url), "utf8");
  const events = readFileSync(new URL("../shared/wartimeEvents.ts", import.meta.url), "utf8");
  for (const ev of WAR_EVENTS) assert.ok(events.includes(`  ${JSON.stringify(ev.t)}: "`), `an article for ${ev.t}`);
  // Real photos (Jan 1, 2027): the server finds each story's own (its article's lead photo first, shared/warPhotos.ts),
  // so the app never asks Wikipedia itself, and every slide has its own, credited on the photo.
  assert.ok(ui.includes("/api/wartime/photos") && !ui.includes("prop=pageimages"), "each story's photo comes from the server");
  assert.match(ui, /<Credit photo=\{photo\}/);
  // No fixed dark page: the looks recolor text-white and bg-white, which made words black on dark before.
  for (const gone of ["bg-[#0b0d12] px-4", "text-[#f2f2f2]", "bg-white/10 text-white/80", "text-white/85"]) assert.ok(!ui.includes(gone), gone);
  assert.ok(!/className="[^"]*\btext-white\b/.test(ui), "white words are fixed with style, never the text-white class");
});
