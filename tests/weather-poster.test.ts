// Weather brought up to standard (Dec 30, 2026; the owner: "1 push and allow the user to choose between simple and fun
// theme weather easily … make plugin up to quality"): Simple and Poster one tap apart, hour by hour, today's details,
// saved places, and a morning heads-up on bad-weather days, in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseForecast, type Forecast } from "../shared/lifePlugins";
import { clockName, hourName, morningHeadsUp, nextWet, posterHeadline, weatherAlert, weatherDetails, weekBars, windWord } from "../shared/weatherPlan";
import { addWeatherPlace, cleanWeatherPrefs, removeWeatherPlace, switchWeatherPlace, weatherStyleFor, WEATHER_STYLES } from "../shared/weatherPrefs";
import { cleanFamily, emptyFamily } from "../shared/familyHub";
import { defaultNotify } from "../shared/todoNotify";
import { dueTodoReminders } from "../shared/todoReminders";
import { dueHubReminders } from "../shared/hubReminders";
import { PLUGINS } from "../shared/pluginStore";

const read = (f: string) => readFileSync(f, "utf8");
const hrs = (from: number, list: [number, number, number][]) => list.map(([code, temp, rain], i) => ({ time: `2026-12-30T${String(from + i).padStart(2, "0")}:00`, code, temp, rain }));
const fc = (over: Partial<Forecast> = {}): Forecast => ({
  place: "Boulder, CO", unit: "F",
  current: { temp: 41, feels: 36, code: 2, wind: 8, humidity: 46, windDir: 315, isDay: true, time: "2026-12-30T13:00" },
  days: [{ date: "2026-12-30", code: 71, high: 47, low: 28, rain: 70, sunrise: "07:21", sunset: "16:46", uv: 2, windMax: 16, amount: 1.2, snow: 2 },
    { date: "2026-12-31", code: 73, high: 31, low: 18, rain: 85 }, { date: "2027-01-01", code: 0, high: 28, low: 15, rain: 0 }],
  hours: hrs(13, [[2, 41, 5], [2, 43, 5], [3, 44, 10], [3, 42, 30], [71, 38, 60], [73, 35, 80]]),
  ...over,
});

test("Simple and Poster: the person's pick, else Poster in Marquee and Simple elsewhere", () => {
  assert.deepEqual(WEATHER_STYLES.map((s) => s.id), ["simple", "poster"]);
  assert.equal(weatherStyleFor({}, "marquee"), "poster");
  assert.equal(weatherStyleFor({}, "spotlight"), "simple");
  assert.equal(weatherStyleFor({ style: "simple" }, "marquee"), "simple");
  assert.equal(weatherStyleFor({ style: "poster" }, null), "poster");
});

test("the saved settings keep style, places and the heads-up, and nothing else", () => {
  const p = cleanWeatherPrefs({ place: "Boulder, CO", unit: "C", style: "poster", places: ["Denver, CO", " denver, co ", "Boulder, CO", "", 4, "Austin, TX"], alert: { date: "2026-12-31", title: "Snow today", body: "x" }, junk: 1 });
  assert.deepEqual(p, { place: "Boulder, CO", unit: "C", style: "poster", places: ["Denver, CO", "Austin, TX"], alert: { date: "2026-12-31", title: "Snow today", body: "x" } });
  assert.deepEqual(cleanWeatherPrefs({ style: "fun", alert: { date: "soon", title: "x" } }), { place: "", unit: "F" });
  assert.equal(cleanWeatherPrefs({ places: Array.from({ length: 10 }, (_, i) => `Town ${i}`) }).places?.length, 6);
  // Both hubs keep them (LifeHub's cleanFamily; WorkHub's workspace reads the same cleaner).
  assert.equal(cleanFamily({ weather: { place: "Boulder, CO", unit: "F", style: "poster" } } as any).weather.style, "poster");
  assert.match(read("shared/teacherHub.ts"), /cleanWeatherPrefs\(raw\.weather\)/);
});

test("places: switch to one (the old town takes its spot), add, remove", () => {
  const p = cleanWeatherPrefs({ place: "Boulder, CO", unit: "F", places: ["Denver, CO"] });
  assert.deepEqual(switchWeatherPlace(p, "Denver, CO"), { place: "Denver, CO", unit: "F", places: ["Boulder, CO"] });
  assert.deepEqual(addWeatherPlace(p, "Austin, TX").places, ["Denver, CO", "Austin, TX"]);
  assert.deepEqual(addWeatherPlace(p, "Boulder, CO").places, ["Denver, CO"]);
  assert.equal(removeWeatherPlace(p, "Denver, CO").places, undefined);
});

test("the forecast reads the next 24 hours from now, sunrise, sunset, UV, wind and amounts", () => {
  const json = {
    current: { time: "2026-12-30T13:15", temperature_2m: 41.2, apparent_temperature: 35.6, weather_code: 2, wind_speed_10m: 8, relative_humidity_2m: 46, wind_direction_10m: 312, is_day: 1 },
    hourly: { time: Array.from({ length: 48 }, (_, i) => `2026-12-${i < 24 ? 30 : 31}T${String(i % 24).padStart(2, "0")}:00`), temperature_2m: Array.from({ length: 48 }, (_, i) => 30 + (i % 24)), weather_code: Array(48).fill(3), precipitation_probability: Array(48).fill(10) },
    daily: { time: ["2026-12-30"], weather_code: [71], temperature_2m_max: [47], temperature_2m_min: [28], precipitation_probability_max: [70], sunrise: ["2026-12-30T07:21"], sunset: ["2026-12-30T16:46"], uv_index_max: [2.4], wind_speed_10m_max: [16.2], precipitation_sum: [1.23], snowfall_sum: [2.04] },
  };
  const f = parseForecast(json, "Boulder, CO", "F")!;
  assert.equal(f.hours?.length, 24);
  assert.equal(f.hours?.[0].time, "2026-12-30T13:00");
  assert.equal(f.hours?.[0].temp, 43);
  assert.deepEqual({ ...f.days[0] }, { date: "2026-12-30", code: 71, high: 47, low: 28, rain: 70, sunrise: "07:21", sunset: "16:46", uv: 2, windMax: 16, amount: 1.2, snow: 2 });
  assert.equal(f.current.isDay, true);
  assert.equal(f.current.windDir, 312);
  // An answer saved before has no hours, and still reads.
  assert.equal(parseForecast({ current: json.current, daily: json.daily }, "Boulder", "F")?.hours, undefined);
  assert.match(read("server/lifehubPlugins.ts"), /hourly=temperature_2m,weather_code,precipitation_probability&daily=.*sunrise,sunset,uv_index_max,wind_speed_10m_max,precipitation_sum,snowfall_sum/);
});

test("Poster's words: the headline, the heads-up poster and the hours", () => {
  const w = fc();
  assert.deepEqual(nextWet(w), { i: 4, what: "Snow", time: "2026-12-30T17:00" });
  assert.equal(posterHeadline(w), "Snow at 5 PM");
  assert.equal(posterHeadline(fc({ hours: hrs(13, [[2, 41, 5], [2, 41, 5], [2, 41, 5], [2, 41, 5], [2, 41, 5], [71, 30, 80]]).map((h, i) => ({ ...h, time: `2026-12-30T${String(15 + i).padStart(2, "0")}:00` })) })), "Snow tonight");
  assert.equal(posterHeadline(fc({ current: { ...fc().current, code: 73 } })), "Snowing now");
  assert.equal(posterHeadline(fc({ hours: [], days: [{ date: "2026-12-30", code: 0, high: 50, low: 30, rain: 0 }] , current: { ...fc().current, code: 0 } })), "Clear");
  assert.deepEqual(weatherAlert(w), { kind: "wet", title: "Snow starts at 5 PM", text: "Leave a little early and dress warm. About 2 in today." });
  assert.equal(weatherAlert(fc({ hours: [], current: { ...fc().current, feels: 9 } }))?.kind, "cold");
  assert.equal(weatherAlert(fc({ hours: [], days: [{ date: "2026-12-30", code: 0, high: 99, low: 70, rain: 0 }] }))?.kind, "heat");
  assert.equal(weatherAlert(fc({ hours: [], days: [{ date: "2026-12-30", code: 0, high: 60, low: 40, rain: 0 }] })), null);
  assert.equal(hourName("2026-12-30T00:00"), "Midnight");
  assert.equal(hourName("2026-12-30T12:00"), "Noon");
  assert.equal(hourName("2026-12-30T17:00"), "5 PM");
  assert.equal(clockName("16:46"), "4:46 PM");
  assert.equal(windWord(315), "NW");
});

test("today's details and the week's bars", () => {
  const d = weatherDetails(fc());
  assert.deepEqual(d.map((x) => x.id), ["feels", "wind", "humidity", "rain", "uv", "sun"]);
  assert.deepEqual(d.find((x) => x.id === "wind"), { id: "wind", label: "Wind", value: "8 mph", note: "From the NW" });
  assert.deepEqual(d.find((x) => x.id === "rain"), { id: "rain", label: "Snow chance", value: "70%", note: "About 2 in" });
  assert.deepEqual(d.find((x) => x.id === "sun"), { id: "sun", label: "Sunset", value: "4:46", note: "Sunrise 7:21 AM" });
  assert.deepEqual(weekBars(fc()), [{ left: 41, right: 0 }, { left: 9, right: 50 }, { left: 0, right: 59 }]);
});

test("the morning heads-up: written for tomorrow only on bad-weather days, sent at the morning time in both hubs", () => {
  const up = morningHeadsUp(fc())!;
  assert.deepEqual(up, { date: "2026-12-31", title: "Snow today · 31° high", body: "85% chance of snow. Leave a little early and dress warm." });
  assert.equal(morningHeadsUp(fc({ days: [fc().days[0], { date: "2026-12-31", code: 1, high: 50, low: 30, rain: 5 }] })), null);
  // LifeHub: only with Weather added, at the morning time, once.
  const family = emptyFamily();
  family.sections = { ...family.sections, weather: true } as any;
  family.notify = { ...defaultNotify(), morning: { on: true, time: "07:00" } };
  family.weather = { place: "Boulder, CO", unit: "F", alert: up };
  const ws = { version: 2, lists: [], tasks: [], family };
  const at = (date: string, hm: string) => Date.parse(`${date}T${hm}:00-07:00`);
  const due = dueTodoReminders(ws, at("2026-12-31", "07:02"), "America/Denver", {});
  const wx = due.find((r) => r.key === "todo:weather:2026-12-31");
  assert.ok(wx, due.map((r) => r.key).join(","));
  assert.equal(wx!.title, "Snow today · 31° high");
  assert.match(wx!.url, /go=weather/);
  assert.ok(!dueTodoReminders(ws, at("2026-12-30", "07:02"), "America/Denver", {}).some((r) => r.key.startsWith("todo:weather:")), "not the day before");
  assert.ok(!dueTodoReminders(ws, at("2026-12-31", "07:02"), "America/Denver", { "todo:weather:2026-12-31": 1 }).some((r) => r.key.startsWith("todo:weather:")), "only once");
  // WorkHub.
  const work = dueHubReminders({ weather: { place: "Boulder, CO", unit: "F", alert: up } } as any, at("2026-12-31", "07:02"), "America/Denver", {});
  assert.ok(work.some((r) => r.key === "weather:2026-12-31" && /go=weather/.test(r.url)), work.map((r) => r.key).join(","));
});

test("the page: the switch in both styles, Poster drawn from the real forecast, every hub, the store says so", () => {
  const shell = read("client/src/components/family-hub/weather/common.tsx");
  assert.match(shell, /label="Weather style"/);
  assert.match(shell, /setPrefs\(\{ alert: headsUp \?\? undefined \}\)/);
  const poster = read("client/src/components/family-hub/weather/WeatherPoster.tsx");
  for (const id of ["weather-poster", "weather-poster-temp", "weather-poster-headline", "weather-poster-alert", "weather-poster-hours"]) assert.match(poster, new RegExp(`data-testid="${id}"`), id);
  assert.match(poster, /data-testid=\{`weather-style-\$\{s\.id\}`\}/);
  assert.match(read("client/src/components/family-hub/weather/WeatherPlan.tsx"), /v\.style === "poster" \? <WeatherPoster v=\{v\} \/> : <SimpleWeather v=\{v\} \/>/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /import Weather from "@\/components\/family-hub\/weather\/WeatherPlan"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /tab === "weather" && <WeatherPlan/);
  for (const id of ["life-weather", "work-weather"]) {
    const p = PLUGINS.find((x) => x.id === id)!;
    assert.equal(p.name, "Weather");
    assert.ok(p.features.includes("Simple or Poster") && p.features.includes("Morning heads-up"), id);
  }
});
