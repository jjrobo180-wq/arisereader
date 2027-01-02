// Sleep Score on the Apple Watch (Dec 13, 2026): Going to sleep, I'm awake, cancel and how rested, saved to the same
// Sleep data as the phone, and what the watch's Sleep page shows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addNight, cleanSleep, SOURCE_NAME, type Sleep } from "../shared/fitSleep";
import { applyWatchSleep, watchSleepPart } from "../shared/watchSleep";
import { registerWatchDuoRoutes, watchDuoPayload, type WatchDuoDeps } from "../server/watchDuo";

const H = 3_600_000;
const bed = Date.UTC(2026, 11, 13, 5, 30); // 10:30 PM in Denver on the 12th
const wake = bed + 8 * H;

test("going to sleep and waking up on the watch saves a night on the watch's own day", () => {
  const started = applyWatchSleep(undefined, { type: "start", day: "2026-12-12" }, bed)!;
  assert.equal(started.sleep.asleepAt, bed);
  const woke = applyWatchSleep(started.sleep, { type: "awake", day: "2026-12-13", q: 4 }, wake)!;
  assert.equal(woke.sleep.asleepAt, undefined);
  assert.deepEqual(woke.sleep.nights.map((n) => [n.date, n.bed, n.wake, n.src, n.q]), [["2026-12-13", bed, wake, "watch", 4]]);
  assert.match(woke.said, /8h 0m/);
  assert.equal(SOURCE_NAME.watch, "Apple Watch");
  assert.equal(cleanSleep(woke.sleep)!.nights[0].src, "watch", "the phone keeps where it came from");
  // Too short, too long, nothing started, a bad day.
  assert.equal(applyWatchSleep({ ...started.sleep }, { type: "awake", day: "2026-12-13" }, bed + 10 * 60_000)!.sleep.nights.length, 0);
  assert.match(applyWatchSleep(started.sleep, { type: "awake", day: "2026-12-13" }, bed + 21 * H)!.said, /over 20 hours/);
  assert.equal(applyWatchSleep(undefined, { type: "awake", day: "2026-12-13" }, wake), null);
  assert.equal(applyWatchSleep(undefined, { type: "start", day: "today" }, wake), null);
  assert.equal(applyWatchSleep(started.sleep, { type: "cancel", day: "2026-12-13" }, wake)!.sleep.asleepAt, undefined);
  // How rested, after.
  const rated = applyWatchSleep(addNight(undefined, bed, wake, undefined, { date: "2026-12-13" }), { type: "rate", day: "2026-12-13", q: 5 }, wake)!;
  assert.equal(rated.sleep.nights[0].q, 5);
  assert.equal(applyWatchSleep(rated.sleep, { type: "rate", day: "2026-12-13", q: 9 }, wake), null);
});

test("the watch's Sleep page: last night, the week and the schedule", () => {
  let s: Sleep | undefined;
  for (let i = 6; i >= 0; i--) s = addNight(s, bed - i * 24 * H, wake - i * 24 * H - (i % 2) * H, undefined, { date: `2026-12-${String(13 - i).padStart(2, "0")}` });
  s = { ...s!, schedule: { bed: "22:30", wake: "06:30" }, asleepAt: undefined };
  const p = watchSleepPart(s, "2026-12-13");
  assert.equal(p.last!.date, "2026-12-13"); assert.equal(p.last!.isToday, true); assert.equal(p.last!.hours, 8);
  assert.ok(p.last!.score > 0 && p.last!.word.length > 0);
  assert.deepEqual(p.week, [8, 7, 8, 7, 8, 7, 8]);
  assert.equal(p.bed, "22:30"); assert.equal(p.wake, "06:30"); assert.equal(p.goalH, 8);
  assert.equal(watchSleepPart(undefined, "2026-12-13").last, null);
});

test("the server: the watch's payload carries Sleep, and a tap saves it", async () => {
  let fit: any = { sleep: { goalH: 8, nights: [] } };
  const routes = new Map<string, (req: any, res: any) => Promise<void>>();
  const app: any = { get: (p: string, _a: unknown, h: any) => routes.set(`GET ${p}`, h), post: (p: string, _a: unknown, h: any) => routes.set(`POST ${p}`, h) };
  // Near the real clock: a sleep started more than 20 hours ago is dropped when the data is cleaned.
  const bed2 = Date.now() - 8 * H, wake2 = Date.now();
  // The watch says which day it is: the morning it woke up on (here, the real one).
  const wd = new Date(wake2), wday = `${wd.getFullYear()}-${String(wd.getMonth() + 1).padStart(2, "0")}-${String(wd.getDate()).padStart(2, "0")}`;
  let clock = bed2;
  const deps: WatchDuoDeps = {
    createSession: async () => ({ token: "t" }), nameOf: async () => "Jermaine Robinson",
    readLife: async () => null, changeLife: async () => true, readFamily: async () => null, saveFamily: async () => true,
    readWork: async () => null, saveWork: async () => true, makeId: () => "x", now: () => new Date(clock),
    readFit: async () => fit, saveFit: async (_id, d) => { fit = d; },
  };
  registerWatchDuoRoutes(app, () => {}, deps);
  const call = async (body: any) => { let out: any; let code = 200; const res: any = { status: (c: number) => { code = c; return res; }, json: (x: any) => { out = x; }, set: () => {} }; await routes.get("POST /api/watch/duo/sleep")!({ user: { id: 7 }, body }, res); return { code, out }; };
  const a = await call({ type: "start", day: "2026-12-12" });
  assert.equal(a.code, 200); assert.equal(fit.sleep.asleepAt, bed2); assert.equal(a.out.sleep.asleepAt, bed2); assert.equal(a.out.said, "Sleep well.");
  clock = wake2;
  const b = await call({ type: "awake", day: wday });
  assert.equal(fit.sleep.nights[0].date, wday); assert.equal(b.out.sleep.last.hours, 8); assert.equal(b.out.sleep.asleepAt, undefined);
  assert.equal((await call({ type: "nap", day: "2026-12-13" })).code, 400);
  assert.equal((await watchDuoPayload(deps, 7, "2026-12-13")).name, "Jermaine");
  assert.match(readFileSync("server/routes.ts", "utf8"), /readFit: \(id\) => createSupabaseFitStore\(\)\.get\(id\),\n\s+saveFit: \(id, data\) => createSupabaseFitStore\(\)\.set\(id, cleanFit\(data\)\),/);
});

test("inside Todo Super App, Sleep Score and Premium use Arise's names and look", () => {
  const plus = readFileSync("client/src/pages/fit/FitPlus.tsx", "utf8");
  // Outside Todo Super App the name was "Cooked Fitness by Arise Premium" until Jan 1, 2027 ("no more Cooked names":
  // Cooked is Arise in every screen); inside it, it is still Todo Super App Unlimited.
  assert.match(plus, /const PREMIUM = duo \? "Todo Super App Unlimited" : "Arise Health & Fitness Premium";/);
  assert.doesNotMatch(plus, /Cooked Fitness by Arise/);
  assert.match(plus, /You have \{PLUS\}/);
  assert.match(plus, /const plainCtx = useContext\(FitPlainCtx\), duo = useContext\(InDuoCtx\);/, "both hooks always run");
  const lab = readFileSync("client/src/pages/fit/FitSleepLab.tsx", "utf8");
  assert.match(lab, /if \(duo\) return <Layer><div className="qp fixed inset-0/);
  assert.doesNotMatch(lab.slice(lab.indexOf("export function PillowTracker("), lab.indexOf("// ─── The Sleep Lab card")), /leave Cooked open|and Cooked open|Settings > Cooked/);
  // Since Dec 31, 2026 other plugins with a layout of their own (Breathing & Meditation, Running & Trails, HIIT &
  // Intervals) also hide the chip row, so Sleep is the first of several: `duo && (open === "sleep" || …)`.
  assert.match(readFileSync("client/src/pages/fit/FitGroupPage.tsx", "utf8"), /const ownTabs = duo && \(open === "sleep"( \|\| [^\n]*)?\);/);
  const watch = readFileSync("native/duo-watch/DuoWatchApp.swift", "utf8");
  assert.match(watch, /struct DuoSleepPage: View/);
  assert.match(watch, /\/api\/watch\/duo\/sleep/);
  assert.match(watch, /if link\.payload\["sleep"\] != nil \{ NavigationLink \{ DuoSleepPage\(\) \}/);
});
