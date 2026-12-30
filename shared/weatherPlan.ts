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

// ── The Poster style (WeatherPoster.tsx, the owner's pick "1 · Big number", Dec 30, 2026) and the Simple page's new
//    hour and detail rows. All plain logic on a Forecast. ──

/** "5 PM", "Noon", "Midnight" from a place-clock time like "2026-12-30T17:00". */
export function hourName(time: string): string {
  const h = Number(time.slice(11, 13));
  if (!Number.isFinite(h)) return "";
  if (h === 0) return "Midnight";
  if (h === 12) return "Noon";
  return `${h % 12} ${h < 12 ? "AM" : "PM"}`;
}
/** "7:18 AM" from "07:18". */
export function clockName(hm?: string): string {
  if (!hm || !/^\d\d:\d\d$/.test(hm)) return "";
  const h = Number(hm.slice(0, 2));
  return `${h % 12 || 12}:${hm.slice(3)} ${h < 12 ? "AM" : "PM"}`;
}
const wetWord = (code: number) => (isSnow(code) ? "Snow" : code >= 95 ? "Storms" : "Rain");
const wetHour = (x: { code: number; rain: number }) => x.rain >= 50 && (isWet(x.code) || isSnow(x.code) || x.rain >= 70);

/** The next wet hour in the coming 12, if any: its index in hours and what falls. */
export function nextWet(w: Forecast): { i: number; what: "Snow" | "Rain" | "Storms"; time: string } | null {
  const hs = w.hours ?? [];
  const i = hs.slice(0, 12).findIndex(wetHour);
  return i < 0 ? null : { i, what: wetWord(hs[i].code) as "Snow" | "Rain" | "Storms", time: hs[i].time };
}

/** The big words under the temperature: "Snow now", "Rain at 5 PM", "Snow tonight", or the sky, like "Cloudy". */
export function posterHeadline(w: Forecast): string {
  if (isSnow(w.current.code)) return "Snowing now";
  if (isWet(w.current.code)) return w.current.code >= 95 ? "Storms now" : "Raining now";
  const wet = nextWet(w);
  if (wet) {
    const h = Number(wet.time.slice(11, 13));
    return wet.i <= 1 ? `${wet.what} soon` : h >= 18 || h < 4 ? `${wet.what} tonight` : `${wet.what} at ${hourName(wet.time)}`;
  }
  const t = w.days[0];
  if (t && (isWet(t.code) || isSnow(t.code)) && t.rain >= 50) return `${wetWord(t.code)} later`;
  return weatherCode(w.current.code).text;
}

export type WeatherAlert = { kind: "wet" | "cold" | "heat" | "wind" | "uv"; title: string; text: string };

/** The one poster worth a heads-up, most pressing first, or null on an ordinary day. */
export function weatherAlert(w: Forecast): WeatherAlert | null {
  const t = w.days[0], f = w.unit === "F";
  const wet = nextWet(w);
  if (wet) {
    const amount = wet.what === "Snow" ? t?.snow : t?.amount;
    const much = amount && amount > 0 ? ` About ${amount} ${wet.what === "Snow" ? (f ? "in" : "cm") : (f ? "in" : "mm")} today.` : "";
    return { kind: "wet", title: wet.i === 0 ? `${wet.what} now` : `${wet.what} starts at ${hourName(wet.time)}`, text: `${wet.what === "Snow" ? "Leave a little early and dress warm." : "Bring an umbrella."}${much}` };
  }
  if (w.current.feels <= (f ? 15 : -9)) return { kind: "cold", title: `Feels like ${w.current.feels}°`, text: "Cover your skin outside: a hat, gloves and a warm coat." };
  if (t && t.high >= (f ? 95 : 35)) return { kind: "heat", title: `Up to ${t.high}° today`, text: "Drink water, find shade, and check on anyone who feels the heat." };
  if ((t?.windMax ?? 0) >= (f ? 30 : 48)) return { kind: "wind", title: `Gusts near ${t!.windMax} ${f ? "mph" : "km/h"}`, text: "Bring in anything loose outside." };
  if ((t?.uv ?? 0) >= 8) return { kind: "uv", title: `UV ${t!.uv} today`, text: "Sunscreen and shade around midday." };
  return null;
}

/** The compass word for a wind direction in degrees: "NW". */
export function windWord(deg?: number): string {
  if (deg == null || !Number.isFinite(deg)) return "";
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
/** "Low", "Moderate", "High", "Very high", "Extreme" for a UV index. */
export function uvWord(uv?: number): string {
  if (uv == null) return "";
  return uv < 3 ? "Low" : uv < 6 ? "Moderate" : uv < 8 ? "High" : uv < 11 ? "Very high" : "Extreme";
}

/** Today's details as label, value and a short note, for the tiles. Only the ones the forecast has. */
export function weatherDetails(w: Forecast): { id: string; label: string; value: string; note: string }[] {
  const t = w.days[0], f = w.unit === "F", out: { id: string; label: string; value: string; note: string }[] = [];
  out.push({ id: "feels", label: "Feels like", value: `${w.current.feels}°`, note: w.current.feels < w.current.temp - 2 ? "The wind makes it colder" : w.current.feels > w.current.temp + 2 ? "Humid, so it feels warmer" : "About the same" });
  out.push({ id: "wind", label: "Wind", value: `${w.current.wind} ${f ? "mph" : "km/h"}`, note: w.current.windDir != null ? `From the ${windWord(w.current.windDir)}` : t?.windMax ? `Up to ${t.windMax} today` : "" });
  out.push({ id: "humidity", label: "Humidity", value: `${w.current.humidity}%`, note: w.current.humidity >= 70 ? "Damp" : w.current.humidity <= 30 ? "Dry" : "Comfortable" });
  if (t) out.push({ id: "rain", label: isSnow(t.code) ? "Snow chance" : "Rain chance", value: `${t.rain}%`, note: t.amount ? `About ${isSnow(t.code) && t.snow ? t.snow : t.amount} ${isSnow(t.code) ? (f ? "in" : "cm") : (f ? "in" : "mm")}` : "Today" });
  if (t?.uv != null) out.push({ id: "uv", label: "UV", value: uvWord(t.uv), note: `${t.uv} of 11` });
  if (t?.sunset) out.push({ id: "sun", label: "Sunset", value: clockName(t.sunset).replace(/ [AP]M$/, ""), note: t.sunrise ? `Sunrise ${clockName(t.sunrise)}` : "" });
  return out;
}

/** Where each day's low and high sit on the week's range, as percentages from the left, for the week bars. */
export function weekBars(w: Forecast): { left: number; right: number }[] {
  if (!w.days.length) return [];
  const lo = Math.min(...w.days.map((d) => d.low)), hi = Math.max(...w.days.map((d) => d.high)), span = hi - lo || 1;
  return w.days.map((d) => ({ left: Math.round(((d.low - lo) / span) * 100), right: Math.round(100 - ((d.high - lo) / span) * 100) }));
}

/** The morning heads-up the plugin sets on the phone: only when tomorrow brings rain, snow, storms, real cold or heat. */
export function morningHeadsUp(w: Forecast): { title: string; body: string; date: string } | null {
  const d = w.days[1], f = w.unit === "F";
  if (!d) return null;
  if (d.rain >= 60 && (isWet(d.code) || isSnow(d.code))) {
    const what = wetWord(d.code);
    return { date: d.date, title: `${what} today · ${d.high}° high`, body: `${d.rain}% chance of ${what.toLowerCase()}${what === "Snow" ? ". Leave a little early and dress warm." : ". Bring an umbrella."}` };
  }
  if (d.low <= (f ? 10 : -12)) return { date: d.date, title: `Cold morning · ${d.low}°`, body: "A hat, gloves and a warm coat today." };
  if (d.high >= (f ? 95 : 35)) return { date: d.date, title: `Hot day · up to ${d.high}°`, body: "Drink water and find shade around midday." };
  return null;
}
