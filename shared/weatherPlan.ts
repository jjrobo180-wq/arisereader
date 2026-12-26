// The Weather plugin's "Plan" look (client/src/components/family-hub/weather/WeatherPlan.tsx): the forecast said in one
// sentence, the best day to be outside this week, and what to bring today. Plain logic on a Forecast, so it's tested.
import { weatherCode, type Forecast } from "./lifePlugins";

const isWet = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
const isSnow = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;

/** "Today", then weekday names (long or short), in the device's language. */
export function dayName(date: string, i: number, short = false) {
  if (i === 0) return "Today";
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: short ? "short" : "long" });
}

/** "41° and mostly clear. Rain likely Saturday." The first wet day after today, if there is one. */
export function sayForecast(w: Forecast): string {
  const now = `${w.current.temp}° and ${weatherCode(w.current.code).text.toLowerCase()}.`;
  const wet = w.days.findIndex((d, i) => i > 0 && (d.rain >= 50 || isWet(d.code) || isSnow(d.code)));
  if (wet < 0) return `${now} Dry all week.`;
  const what = isSnow(w.days[wet].code) ? "Snow" : "Rain";
  return `${now} ${what} likely ${wet === 1 ? "tomorrow" : dayName(w.days[wet].date, wet)}.`;
}

/** The driest day, warmest on a tie, earliest after that. Today counts. Null with no days. */
export function bestDay(w: Forecast): { d: Forecast["days"][number]; i: number } | null {
  if (!w.days.length) return null;
  return w.days.map((d, i) => ({ d, i })).sort((a, b) => a.d.rain - b.d.rain || b.d.high - a.d.high || a.i - b.i)[0];
}

export type BringKind = "umbrella" | "snow" | "coat" | "jacket" | "none";

/** What to bring today: rain gear, snow gear, a coat, a jacket, or nothing extra. */
export function bring(w: Forecast): { kind: BringKind; text: string } {
  const t = w.days[0], cold = w.unit === "F" ? 45 : 7, freezing = w.unit === "F" ? 32 : 0;
  if (t && isSnow(t.code)) return { kind: "snow", text: "Boots and a warm coat · snow today" };
  if (t && (t.rain >= 40 || isWet(t.code))) return { kind: "umbrella", text: `An umbrella · ${t.rain}% chance of rain` };
  if (w.current.feels <= freezing) return { kind: "coat", text: `A warm coat · feels like ${w.current.feels}°` };
  if (w.current.feels <= cold) return { kind: "jacket", text: `A jacket · feels like ${w.current.feels}°` };
  return { kind: "none", text: "Nothing extra · a nice day" };
}
