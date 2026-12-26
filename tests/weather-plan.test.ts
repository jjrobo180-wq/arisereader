// The Weather plugin's Plan look (shared/weatherPlan.ts): the sentence, the best day outside and what to bring.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Forecast } from "../shared/lifePlugins";
import { bestDay, bring, dayName, sayForecast } from "../shared/weatherPlan";

const day = (date: string, code: number, high: number, low: number, rain: number) => ({ date, code, high, low, rain });
const week = (over: Partial<Forecast> = {}): Forecast => ({
  place: "Denver, Colorado, United States", unit: "F",
  current: { temp: 41, feels: 36, code: 1, wind: 9, humidity: 38 },
  days: [day("2026-12-16", 1, 48, 27, 5), day("2026-12-17", 3, 44, 30, 20), day("2026-12-18", 61, 39, 31, 70), day("2026-12-19", 63, 41, 29, 55),
    day("2026-12-20", 0, 52, 33, 0), day("2026-12-21", 2, 55, 36, 10), day("2026-12-22", 71, 34, 22, 60)],
  ...over,
});

test("the sentence says now and the first wet day after today", () => {
  assert.equal(sayForecast(week()), `41° and mostly clear. Rain likely ${dayName("2026-12-18", 2)}.`);
});

test("a wet day tomorrow says tomorrow; snow says snow; a dry week says so", () => {
  const w = week();
  assert.match(sayForecast({ ...w, days: [w.days[0], day("2026-12-17", 61, 40, 30, 80)] }), /Rain likely tomorrow\.$/);
  assert.match(sayForecast({ ...w, days: [w.days[0], w.days[1], day("2026-12-18", 73, 30, 20, 30)] }), /Snow likely /);
  assert.match(sayForecast({ ...w, days: [w.days[0], w.days[1], w.days[4]] }), /Dry all week\.$/);
});

test("rain today doesn't count for the sentence (it's in Bring today)", () => {
  const w = week();
  assert.match(sayForecast({ ...w, days: [day("2026-12-16", 61, 40, 30, 90), w.days[1]] }), /Dry all week\.$/);
});

test("the best day is the driest, then the warmest, then the earliest", () => {
  assert.equal(bestDay(week())?.d.date, "2026-12-20");
  const w = week({ days: [day("2026-12-16", 0, 50, 30, 0), day("2026-12-17", 0, 60, 30, 0), day("2026-12-18", 0, 60, 30, 0)] });
  assert.equal(bestDay(w)?.i, 1);
  assert.equal(bestDay(week({ days: [] })), null);
});

test("what to bring follows today's rain, snow and how cold it feels", () => {
  assert.equal(bring(week()).kind, "jacket");
  assert.equal(bring(week()).text, "A jacket · feels like 36°");
  assert.equal(bring(week({ days: [day("2026-12-16", 61, 40, 30, 80)] })).kind, "umbrella");
  assert.equal(bring(week({ days: [day("2026-12-16", 73, 30, 20, 60)] })).kind, "snow");
  assert.equal(bring(week({ current: { temp: 20, feels: 12, code: 0, wind: 5, humidity: 40 }, days: [day("2026-12-16", 0, 25, 10, 0)] })).kind, "coat");
  assert.equal(bring(week({ current: { temp: 70, feels: 70, code: 0, wind: 5, humidity: 40 }, days: [day("2026-12-16", 0, 75, 55, 0)] })).kind, "none");
});

test("°C uses °C thresholds", () => {
  const c = week({ unit: "C", current: { temp: 10, feels: 9, code: 0, wind: 5, humidity: 40 }, days: [day("2026-12-16", 0, 12, 4, 0)] });
  assert.equal(bring(c).kind, "none");
  assert.equal(bring({ ...c, current: { ...c.current, feels: 5 } }).kind, "jacket");
  assert.equal(bring({ ...c, current: { ...c.current, feels: -2 } }).kind, "coat");
});

test("Weather in WorkHub too (Dec 16, 2026): its own tab, the town kept in the workspace, Premium", async () => {
  const { readFileSync } = await import("node:fs");
  const { HUB_TABS, normalizeWorkspace: cleanWorkspace, emptyWorkspace } = await import("../shared/teacherHub");
  const { pluginsFor, pluginTier } = await import("../shared/pluginStore");
  assert.ok((HUB_TABS as readonly string[]).includes("weather"));
  const p = pluginsFor("work", { teacher: true, arise: true }).find((x) => x.id === "work-weather");
  assert.ok(p && pluginTier(p) === "premium");
  const kept = cleanWorkspace({ ...emptyWorkspace(), weather: { place: "Denver", unit: "C" } } as any);
  assert.deepEqual(kept.weather, { place: "Denver", unit: "C" });
  const work = readFileSync(new URL("../client/src/pages/TeacherHub.tsx", import.meta.url), "utf8");
  assert.match(work, /tab === "weather" && <WeatherPlan \{\.\.\.workWeatherProps\(workspace\.weather,/);
});

