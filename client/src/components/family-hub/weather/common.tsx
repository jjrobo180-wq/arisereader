// The Weather plugin's page: the saved town and °F/°C (family.weather, or workspace.weather in WorkHub), the forecast
// feed, the head, the town box, the saved places, and the empty / loading / error states. Built from the Quiet plugin
// kit (quiet-plugin/QuietKit.tsx), so it follows the hub's menu look and night colours by itself.
// Two styles, one tap apart (the owner, Dec 30, 2026: "allow the user to choose between simple and fun theme weather
// easily"): Simple (WeatherPlan.tsx's Quiet page) and Poster (WeatherPoster.tsx, the canvas's "1 · Big number").
// The switch is in the head; the pick is saved with the town. Until one is picked, Marquee hubs show Poster.
// Reading the forecast also writes tomorrow's morning heads-up (shared/weatherPlan.ts morningHeadsUp), which the hub's
// reminders send at the morning time.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Plus, RefreshCw, Sun, Thermometer, X, type LucideIcon } from "lucide-react";
import type { Forecast } from "@shared/lifePlugins";
import { morningHeadsUp } from "@shared/weatherPlan";
import { WEATHER_STYLES, addWeatherPlace, cleanWeatherPrefs, removeWeatherPlace, switchWeatherPlace, weatherStyleFor, type WeatherPrefs, type WeatherStyle } from "@shared/weatherPrefs";
import { useMarqueeHere } from "@/lib/useMarqueeHere";
import { useLifeFeed } from "../useLifeFeed";
import type { SectionProps } from "../ui";
import { QpButton, QpChips, QpEmpty, QpHead, QpIconButton, QpPage } from "../../quiet-plugin/QuietKit";
import { WeatherNotifyPanel } from "./WeatherNotifyPanel";
import "./weather.css";

/** A line icon for an Open-Meteo weather code (the moon for a clear night). */
export function wxIcon(code: number, night = false): LucideIcon {
  if (code === 0) return night ? Moon : Sun;
  if (code === 1 || code === 2) return night ? Moon : CloudSun;
  if (code === 3) return Cloud;
  if (code === 45 || code === 48) return CloudFog;
  if (code >= 51 && code <= 57) return CloudDrizzle;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return CloudRain;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return CloudSnow;
  if (code >= 95) return CloudLightning;
  return Thermometer;
}

export function WxIcon({ code, size = 18, className = "qw-icon", night = false }: { code: number; size?: number; className?: string; night?: boolean }) {
  const Icon = wxIcon(code, night);
  return <Icon size={size} strokeWidth={1.6} className={className} aria-hidden />;
}

/** What the two styles share: the forecast and the controls in the head. */
export type WeatherView = {
  w: Forecast; style: WeatherStyle; prefs: WeatherPrefs;
  setStyle: (s: WeatherStyle) => void; setUnit: (u: "F" | "C") => void; refresh: () => void; busy: boolean;
  /** The saved places row (the main town first), and the town box for adding one. */
  places: ReactNode;
};

export function WeatherShell({ family, setFamily, testId, children }: SectionProps & { testId: string; children: (v: WeatherView) => ReactNode }) {
  const prefs = cleanWeatherPrefs(family.weather);
  const [draft, setDraft] = useState(prefs.place);
  const [editing, setEditing] = useState<false | "change" | "add">(false);
  const [round, setRound] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const marquee = useMarqueeHere(box);
  const style = weatherStyleFor(prefs, marquee ? "marquee" : null);
  const feed = useLifeFeed<Forecast>(prefs.place ? `/api/lifehub/weather?place=${encodeURIComponent(prefs.place)}&unit=${prefs.unit}` : null, round);
  const save = (next: WeatherPrefs) => setFamily((f) => ({ ...f, weather: cleanWeatherPrefs(next) }));
  const setPrefs = (p: Partial<WeatherPrefs>) => setFamily((f) => ({ ...f, weather: cleanWeatherPrefs({ ...cleanWeatherPrefs(f.weather), ...p }) }));
  const w = feed.data;

  // Tomorrow's heads-up, kept with the town so the morning reminder can send it (only for the main town).
  const headsUp = w ? morningHeadsUp(w) : null;
  const headsKey = headsUp ? `${headsUp.date}|${headsUp.title}|${headsUp.body}` : "";
  const savedKey = prefs.alert ? `${prefs.alert.date}|${prefs.alert.title}|${prefs.alert.body}` : "";
  useEffect(() => {
    if (!w || headsKey === savedKey) return;
    setPrefs({ alert: headsUp ?? undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, headsKey, savedKey]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const town = draft.trim();
    if (!town) return;
    if (editing === "add") save(addWeatherPlace(prefs, town));
    else setPrefs({ place: town, alert: undefined });
    setEditing(false); setDraft(editing === "add" ? prefs.place : town);
  };
  const showForm = !prefs.place || !!editing;
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  const townForm = showForm && <form onSubmit={submit} className="qw-town qp-section" data-testid="weather-town-form">
    <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} placeholder={editing === "add" ? "Another town (Austin, TX)" : "Your town (Denver, CO)"} className="qp-field" aria-label="Town or city" autoFocus={!!editing} />
    <QpButton type="submit" kind="main" disabled={!draft.trim() || (editing !== "add" && draft.trim() === prefs.place)}>{editing === "add" ? "Add" : prefs.place ? "Change" : "Show weather"}</QpButton>
    {editing && <QpButton kind="plain" onClick={() => { setDraft(prefs.place); setEditing(false); }}>Cancel</QpButton>}
  </form>;

  const places = prefs.place && <div className="qw-places" role="group" aria-label="Your places" data-testid="weather-places">
    <span className="qw-place is-on" aria-current="true">{w?.place.split(",")[0] || prefs.place.split(",")[0]}</span>
    {(prefs.places ?? []).map((p) => <span key={p} className="qw-place">
      <button type="button" className="qw-place-go" onClick={() => { save(switchWeatherPlace(prefs, p)); setDraft(p); }} data-testid="weather-place">{p.split(",")[0]}</button>
      <button type="button" className="qw-place-x" aria-label={`Remove ${p}`} onClick={() => save(removeWeatherPlace(prefs, p))}><X size={12} aria-hidden /></button>
    </span>)}
    {(prefs.places?.length ?? 0) < 6 && <button type="button" className="qw-place qw-place-add" onClick={() => { setDraft(""); setEditing("add"); }} data-testid="weather-add-place"><Plus size={13} aria-hidden />Add a place</button>}
    <button type="button" className="qw-place qw-place-add" onClick={() => { setDraft(prefs.place); setEditing("change"); }}>Change town</button>
  </div>;

  const styleSwitch = <QpChips value={style} options={WEATHER_STYLES.map((s) => [s.id, s.label] as [WeatherStyle, ReactNode])} onChange={(s) => setPrefs({ style: s })} label="Weather style" />;
  const unitSwitch = <QpChips value={prefs.unit} options={[["F", "°F"], ["C", "°C"]]} onChange={(unit) => setPrefs({ unit })} label="Units" />;
  const refresh = () => setRound((r) => r + 1);

  const state = !prefs.place ? <div className="qp-section"><QpEmpty title={<><CloudSun size={20} strokeWidth={1.6} style={{ display: "block", margin: "0 auto 8px" }} />Where are you?</>}>Type your town above to see the forecast.</QpEmpty></div>
    : feed.busy && !w ? <p className="qp-muted qp-section" style={{ display: "flex", alignItems: "center", gap: 8 }}><RefreshCw size={15} className="qp-spin" />Checking the sky…</p>
    : feed.error ? <p className="qp-note is-bad qp-section" role="alert">{feed.error}</p> : null;

  return <div ref={box} style={{ display: "contents" }}>
    <QpPage testId={testId} className={style === "poster" ? "wxp-page" : ""}>
      {(style === "simple" || !w) && <QpHead trail={`Weather · ${today}`} title={w ? w.place.split(",")[0] : "Weather"}
        sub={prefs.place ? w?.place || prefs.place : "Right now and the week ahead."}
        actions={prefs.place ? <>{styleSwitch}{unitSwitch}
          <QpIconButton onClick={refresh} label="Refresh"><RefreshCw size={16} className={feed.busy ? "qp-spin" : ""} /></QpIconButton></> : undefined} />}
      {(style === "simple" || !w) && places}
      {townForm}
      {state ?? (w ? <div data-weather-style={style} data-testid="weather-style">
        {children({ w, style, prefs, setStyle: (s) => setPrefs({ style: s }), setUnit: (unit) => setPrefs({ unit }), refresh, busy: feed.busy, places: style === "poster" ? places : null })}
        <WeatherNotifyPanel prefs={prefs} onChange={(notify) => setPrefs({ notify })} />
        <p className="qw-credit">Weather data by Open-Meteo.com</p>
      </div> : null)}
    </QpPage>
  </div>;
}
