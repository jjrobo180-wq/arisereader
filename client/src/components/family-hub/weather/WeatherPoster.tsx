// Weather's Poster style (the owner, Dec 30, 2026: "1 push", the the poster theme canvas, board "Weather 1 ·
// Big number"): the date small, the temperature huge in poster type with the sky's icon, the headline ("Snow tonight"),
// high, low and feels like, a color poster when something's coming (rain or snow, real cold, heat, wind, strong sun),
// hour by hour, the week as rows with each day's range on a bar, and today's details as tiles. It takes the page's
// colors from the Quiet kit (--q-*), so it's right by day and at night in every hub. The words come from
// shared/weatherPlan.ts.
import { RefreshCw } from "lucide-react";
import { dayName, hourName, posterHeadline, weatherAlert, weatherDetails, weekBars, type WeatherAlert } from "@shared/weatherPlan";
import { WEATHER_STYLES, type WeatherStyle } from "@shared/weatherPrefs";
import { WxIcon, type WeatherView } from "./common";
import { WeatherRadar } from "./WeatherRadar";
import "./weatherPoster.css";

const isSnow = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;
const isWet = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
/** A poster color for a sky: deep ground, bright icon. */
export function skyTone(code: number): [string, string] {
  if (isSnow(code)) return ["#0f2340", "#bcd8ff"];
  if (code >= 95) return ["#262158", "#a99cff"];
  if (isWet(code)) return ["#19344f", "#6fb6f0"];
  if (code === 0 || code === 1) return ["#3a2a12", "#f3c46b"];
  if (code === 2) return ["#19344f", "#8fc5ee"];
  return ["#16323d", "#7fb4c6"];
}
const ALERT_TONE: Record<WeatherAlert["kind"], [string, string]> = { wet: ["#0f2340", "#bcd8ff"], cold: ["#19344f", "#8fc5ee"], heat: ["#4a1f2a", "#ff9a7a"], wind: ["#1c3a20", "#7fd483"], uv: ["#3f1447", "#e07ef0"] };
const DETAIL_TONE: Record<string, [string, string]> = { feels: ["#4a1f2a", "#ff8fa0"], wind: ["#1c3a20", "#7fd483"], humidity: ["#19344f", "#46a2e0"], rain: ["#0f2340", "#bcd8ff"], uv: ["#3f1447", "#e07ef0"], sun: ["#3a2a12", "#f3c46b"] };

export default function WeatherPoster({ v }: { v: WeatherView }) {
  const { w } = v;
  const night = w.current.isDay === false;
  const alert = weatherAlert(w);
  const bars = weekBars(w);
  const t = w.days[0];
  const date = new Date(`${(w.current.time || t?.date || "").slice(0, 10) || new Date().toISOString().slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return <div className="wxp" data-testid="weather-poster">
    <div className="wxp-top">
      <div className="wxp-switch" role="group" aria-label="Weather style">
        {WEATHER_STYLES.map((s) => <button key={s.id} type="button" aria-pressed={v.style === s.id} onClick={() => v.setStyle(s.id as WeatherStyle)} data-testid={`weather-style-${s.id}`}>{s.label}</button>)}
      </div>
      <div className="wxp-switch" role="group" aria-label="Units">
        {(["F", "C"] as const).map((u) => <button key={u} type="button" aria-pressed={v.prefs.unit === u} onClick={() => v.setUnit(u)}>°{u}</button>)}
      </div>
      <button type="button" className="wxp-round" aria-label="Refresh" onClick={v.refresh}><RefreshCw size={16} className={v.busy ? "qp-spin" : ""} aria-hidden /></button>
    </div>
    {v.places}
    <p className="wxp-date">{date} · {w.place}</p>
    <div className="wxp-now">
      <h1 className="wxp-temp" data-testid="weather-poster-temp">{w.current.temp}°</h1>
      <WxIcon code={w.current.code} night={night} size={112} className="wxp-sky" />
    </div>
    <p className="wxp-headline" data-testid="weather-poster-headline">{posterHeadline(w)}</p>
    {t && <p className="wxp-line">High {t.high}° · Low {t.low}° · Feels like {w.current.feels}°</p>}

    {alert && <section className="wxp-alert" style={{ background: ALERT_TONE[alert.kind][0] }} aria-label="Heads-up" data-testid="weather-poster-alert">
      <WxIcon code={alert.kind === "wet" ? (w.hours?.find((h) => h.rain >= 50)?.code ?? t?.code ?? 61) : alert.kind === "heat" || alert.kind === "uv" ? 0 : 3} size={120} className="wxp-alert-art" />
      <h2 className="wxp-alert-title">{alert.title}</h2>
      <p className="wxp-alert-text">{alert.text}</p>
    </section>}

    {!!w.hours?.length && <section aria-label="Hour by hour">
      <h2 className="wxp-h">Hour by hour</h2>
      <ul className="wxp-hours" data-testid="weather-poster-hours">{w.hours.slice(0, 24).map((h, i) => {
        const hour = Number(h.time.slice(11, 13)), dark = hour < 6 || hour >= 18;
        return <li key={h.time} className="wxp-hour">
          <span className="wxp-hour-name">{i === 0 ? "Now" : hourName(h.time)}</span>
          <WxIcon code={h.code} night={dark} size={26} className="wxp-hour-icon" />
          <span className="wxp-hour-temp">{h.temp}°</span>
          <span className="wxp-hour-rain" data-on={h.rain >= 20 ? "" : undefined}>{h.rain >= 20 ? `${h.rain}%` : " "}</span>
        </li>; })}</ul>
    </section>}

    <WeatherRadar w={w} variant="poster" />

    <section aria-label="This week">
      <h2 className="wxp-h">This week</h2>
      <ul className="wxp-week">{w.days.map((d, i) => { const [, ink] = skyTone(d.code);
        return <li key={d.date} className="wxp-day">
          <span className="wxp-day-name">{dayName(d.date, i, true)}</span>
          <WxIcon code={d.code} size={22} className="wxp-day-icon" />
          <span className="wxp-day-rain">{d.rain >= 30 ? `${d.rain}%` : ""}</span>
          <span className="wxp-bar" aria-hidden><span style={{ left: `${bars[i].left}%`, right: `${bars[i].right}%`, background: ink }} /></span>
          <span className="wxp-day-temps">{d.high}°<span> {d.low}°</span></span>
        </li>; })}</ul>
    </section>

    <section aria-label="Today's details">
      <h2 className="wxp-h">Today</h2>
      <div className="wxp-tiles">{weatherDetails(w).map((x) => { const [bg, ink] = DETAIL_TONE[x.id] ?? ["#16323d", "#7fb4c6"];
        return <div key={x.id} className="wxp-tile" style={{ background: bg }} data-testid={`weather-detail-${x.id}`}>
          <span className="wxp-tile-dot" style={{ background: ink }} aria-hidden />
          <span className="wxp-tile-label">{x.label}</span>
          <span className="wxp-tile-value">{x.value}</span>
          {x.note && <span className="wxp-tile-note">{x.note}</span>}
        </div>; })}</div>
    </section>
  </div>;
}
