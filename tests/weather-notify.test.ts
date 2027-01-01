// Weather notifications: the daily forecast and alerts for warnings, storms, snow and more (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Forecast } from "../shared/lifePlugins";
import { cleanWeatherNotify, cleanWeatherNotifySaved, dailyNote, nwsNotes, weatherDue, weatherNotifyUrl, weatherWatch, WEATHER_NOTIFY_DEFAULT } from "../shared/weatherNotify";
import { cleanWeatherPrefs } from "../shared/weatherPrefs";

const day = (o: Partial<Forecast["days"][number]> = {}) => ({ date: "2026-12-31", code: 3, high: 40, low: 25, rain: 10, windMax: 10, ...o });
const fc = (o: Partial<Forecast> = {}, d = day(), hours: Forecast["hours"] = []): Forecast => ({ place: "Denver, Colorado, US", unit: "F", current: { temp: 30, feels: 25, code: 3, wind: 5, humidity: 50 }, days: [d], hours, ...o });
const on = { ...WEATHER_NOTIFY_DEFAULT, on: true };

test("choices are cleaned, off until turned on, with a 7 AM forecast", () => {
  assert.deepEqual(cleanWeatherNotify(null), WEATHER_NOTIFY_DEFAULT);
  assert.equal(cleanWeatherNotify({ time: "25:00" }).time, "07:00");
  assert.equal(cleanWeatherNotify({ on: true, snow: false }).snow, false);
  const s = cleanWeatherNotifySaved({ on: true, place: "  Denver,  CO ", tz: "America/Denver", hub: "work", unit: "C" })!;
  assert.deepEqual([s.place, s.tz, s.hub, s.unit], ["Denver, CO", "America/Denver", "work", "C"]);
  assert.equal(weatherNotifyUrl("family"), "/#/familyhub?go=weather");
  assert.equal(cleanWeatherPrefs({ place: "Denver", notify: { on: true } }).notify?.on, true);
});

test("storms, snow, cold, heat and wind are spotted", () => {
  const kinds = (w: Forecast) => weatherWatch(w).map((n) => n.kind);
  assert.deepEqual(kinds(fc({}, day(), [{ time: "2026-12-31T15:00", temp: 70, code: 95, rain: 70 }])), ["storms"]);
  assert.deepEqual(kinds(fc({}, day({ code: 73, rain: 80, snow: 4 }))), ["snow"]);
  assert.deepEqual(kinds(fc({ current: { temp: 2, feels: -12, code: 3, wind: 10, humidity: 50 } }, day({ low: -5 }))), ["cold"]);
  assert.deepEqual(kinds(fc({}, day({ high: 101 }))), ["heat"]);
  assert.deepEqual(kinds(fc({}, day({ windMax: 45 }))), ["wind"]);
  assert.deepEqual(kinds(fc()), []);
  assert.match(dailyNote(fc({}, day({ code: 73, rain: 80, snow: 4 })))!.title, /^Denver today: 40° \/ 25°$/);
});

test("the daily forecast goes once in its hour and covers the alerts it names; quiet hours hold everyday alerts", () => {
  const snowy = fc({}, day({ code: 73, rain: 80, snow: 4 }));
  const first = weatherDue(on, snowy, 7 * 60 + 5, new Set());
  assert.deepEqual(first.send.map((n) => n.kind), ["daily"]);
  assert.ok(first.mark.includes("snow:2026-12-31"));
  assert.deepEqual(weatherDue(on, snowy, 9 * 60, new Set(first.mark)).send, []);
  assert.deepEqual(weatherDue({ ...on, daily: false }, snowy, 9 * 60, new Set()).send.map((n) => n.kind), ["snow"]);
  assert.deepEqual(weatherDue({ ...on, daily: false }, snowy, 23 * 60, new Set()).send, []);
  assert.deepEqual(weatherDue({ ...on, daily: false, snow: false }, snowy, 9 * 60, new Set()).send, []);
  assert.deepEqual(weatherDue({ ...on, on: false }, snowy, 7 * 60, new Set()).send, []);
});

test("official warnings: Severe and Extreme only, any hour, once", () => {
  const json = { features: [
    { properties: { id: "a1", event: "Winter Storm Warning", severity: "Severe", status: "Actual", headline: "Winter Storm Warning until 6 PM" } },
    { properties: { id: "a2", event: "Frost Advisory", severity: "Minor", status: "Actual" } },
  ] };
  const nws = nwsNotes(json);
  assert.deepEqual(nws.map((n) => n.title), ["Winter Storm Warning"]);
  assert.deepEqual(weatherDue({ ...on, daily: false }, fc(), 2 * 60, new Set(), nws).send.map((n) => n.key), ["nws:a1"]);
  assert.deepEqual(weatherDue({ ...on, daily: false }, fc(), 2 * 60, new Set(["nws:a1"]), nws).send, []);
  assert.deepEqual(nwsNotes(null), []);
});

test("wired: the server sends them, the page has the switches, and the old heads-up steps aside", () => {
  const idx = readFileSync("server/index.ts", "utf8");
  assert.match(idx, /registerWeatherNotifyRoutes\(app, authMiddleware\)/);
  assert.match(idx, /startWeatherNotify\(\)/);
  assert.match(readFileSync("client/src/components/family-hub/weather/common.tsx", "utf8"), /<WeatherNotifyPanel prefs=\{prefs\}/);
  assert.match(readFileSync("shared/todoReminders.ts", "utf8"), /!family\.weather\?\.notify\?\.on/);
  assert.match(readFileSync("shared/hubReminders.ts", "utf8"), /!workspace\.weather\?\.notify\?\.on/);
});
