// The Weather plugin's page: the saved town and °F/°C (family.weather), the forecast feed, the page head, the town box,
// and the empty / loading / error states. Built from the Quiet plugin kit (quiet-plugin/QuietKit.tsx), like Chores,
// Sleep Score and Arise Local, so it follows the hub's menu look and night colours by itself. WeatherPlan draws the rest.
import { useState, type FormEvent, type ReactNode } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, RefreshCw, Sun, Thermometer, type LucideIcon } from "lucide-react";
import type { Forecast } from "@shared/lifePlugins";
import { useLifeFeed } from "../useLifeFeed";
import type { SectionProps } from "../ui";
import { QpButton, QpChips, QpEmpty, QpHead, QpIconButton, QpPage } from "../../quiet-plugin/QuietKit";
import "./weather.css";

/** A line icon for an Open-Meteo weather code. */
export function wxIcon(code: number): LucideIcon {
  if (code === 0) return Sun;
  if (code === 1 || code === 2) return CloudSun;
  if (code === 3) return Cloud;
  if (code === 45 || code === 48) return CloudFog;
  if (code >= 51 && code <= 57) return CloudDrizzle;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return CloudRain;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return CloudSnow;
  if (code >= 95) return CloudLightning;
  return Thermometer;
}

export function WxIcon({ code, size = 18, className = "qw-icon" }: { code: number; size?: number; className?: string }) {
  const Icon = wxIcon(code);
  return <Icon size={size} strokeWidth={1.6} className={className} aria-hidden />;
}

/**
 * The page: trail, the town as the title, °F/°C and refresh on the right. Before a town is
 * saved it shows the town box; after, a small "Change" link under the title opens it again.
 */
export function WeatherShell({ family, setFamily, testId, children }: SectionProps & { testId: string; children: (w: Forecast) => ReactNode }) {
  const prefs = family.weather;
  const [draft, setDraft] = useState(prefs.place);
  const [editing, setEditing] = useState(false);
  const [round, setRound] = useState(0);
  const feed = useLifeFeed<Forecast>(prefs.place ? `/api/lifehub/weather?place=${encodeURIComponent(prefs.place)}&unit=${prefs.unit}` : null, round);
  const setPrefs = (p: Partial<typeof prefs>) => setFamily((f) => ({ ...f, weather: { ...f.weather, ...p } }));
  const w = feed.data;
  const save = (e: FormEvent) => { e.preventDefault(); if (draft.trim()) { setPrefs({ place: draft.trim() }); setEditing(false); } };
  const showForm = !prefs.place || editing;
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  return <QpPage testId={testId}>
    <QpHead trail={`Weather · ${today}`} title={w ? w.place.split(",")[0] : "Weather"}
      sub={prefs.place && !editing ? <>{w?.place || prefs.place} · <button type="button" className="qp-link qw-change" onClick={() => setEditing(true)}>Change</button></> : "Right now and the week ahead."}
      actions={prefs.place ? <>
        <QpChips value={prefs.unit} options={[["F", "°F"], ["C", "°C"]]} onChange={(unit) => setPrefs({ unit })} label="Units" />
        <QpIconButton onClick={() => setRound((r) => r + 1)} label="Refresh"><RefreshCw size={16} className={feed.busy ? "qp-spin" : ""} /></QpIconButton>
      </> : undefined} />

    {showForm && <form onSubmit={save} className="qw-town qp-section">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} placeholder="Your town (Denver, CO)" className="qp-field" aria-label="Town or city" autoFocus={editing} />
      <QpButton type="submit" kind="main" disabled={!draft.trim() || draft.trim() === prefs.place}>{prefs.place ? "Change" : "Show weather"}</QpButton>
      {editing && <QpButton kind="plain" onClick={() => { setDraft(prefs.place); setEditing(false); }}>Cancel</QpButton>}
    </form>}

    {!prefs.place ? <div className="qp-section"><QpEmpty title={<><CloudSun size={20} strokeWidth={1.6} style={{ display: "block", margin: "0 auto 8px" }} />Where are you?</>}>Type your town above to see the forecast.</QpEmpty></div>
      : feed.busy && !w ? <p className="qp-muted qp-section" style={{ display: "flex", alignItems: "center", gap: 8 }}><RefreshCw size={15} className="qp-spin" />Checking the sky…</p>
      : feed.error ? <p className="qp-note is-bad qp-section" role="alert">{feed.error}</p>
      : w ? <>{children(w)}<p className="qw-credit">Weather data by Open-Meteo.com</p></> : null}
  </QpPage>;
}
