// The Weather page's Notifications (shared/weatherNotify.ts, sent by server/weatherNotify.ts): the daily forecast at a
// time the person picks, and alerts for official warnings, storms, snow, rain, cold, heat and wind. The choices are
// kept with the town (family.weather.notify or workspace.weather.notify) and sent to the server, which reads the
// forecast itself, so they come with the app closed. Every hub: LifeHub, FamilyHub and WorkHub share this page.
import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { isNativeApp } from "@/lib/nativeApp";
import { ensureApplePush } from "@/lib/applePush";
import { WEATHER_ALERT_KINDS, cleanWeatherNotify, type WeatherNotify, type WeatherNotifyHub } from "@shared/weatherNotify";
import type { WeatherPrefs } from "@shared/weatherPrefs";
import { QpRow, QpSection, QpSwitch } from "../../quiet-plugin/QuietKit";

const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } };
/** The hub this page is in, so a tap on a notification opens the same hub's Weather. */
export const weatherHubHere = (): WeatherNotifyHub => {
  const h = typeof window === "undefined" ? "" : window.location.hash;
  return /#\/(workhub|teacherhub)/.test(h) ? "work" : /#\/familyhub/.test(h) ? "family" : "life";
};

/** Asks the phone or browser for permission, right after the tap. False when notifications are off for the app. */
async function askToNotify(): Promise<boolean> {
  if (isNativeApp()) return ensureApplePush();
  if (typeof Notification === "undefined") return true; // the hub's own Notifications screen signs this device up
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission().catch(() => "default")) === "granted";
}

export function WeatherNotifyPanel({ prefs, onChange }: { prefs: WeatherPrefs; onChange: (n: WeatherNotify) => void }) {
  const { token } = useAuth();
  const n = cleanWeatherNotify(prefs.notify);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const sentKey = useRef("");
  const touched = useRef(false);

  // The server's copy follows the saved choices, town and unit (a change on another device, or a new town).
  const key = JSON.stringify([n, prefs.place, prefs.unit]);
  useEffect(() => {
    // Off and never touched here: nothing to tell the server. A switch turned off is always sent.
    if (!token || !prefs.place || (!n.on && !touched.current)) return;
    if (key === sentKey.current) return;
    const t = window.setTimeout(() => {
      fetch(`${API_BASE}/api/me/weather-notify`, {
        method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...n, place: prefs.place, unit: prefs.unit, tz: zone(), hub: weatherHubHere() }),
      }).then((r) => { if (r.ok) sentKey.current = key; else setNote({ text: "Your choices couldn't be saved. Try again in a minute.", bad: true }); })
        .catch(() => setNote({ text: "Your choices couldn't be saved. Check your connection.", bad: true }));
    }, 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, token]);

  const set = (p: Partial<WeatherNotify>) => (touched.current = true, onChange(cleanWeatherNotify({ ...n, ...p })));
  const turn = async (on: boolean) => {
    set({ on });
    setNote(null);
    if (on && !(await askToNotify())) setNote({ text: "Notifications are off for this app. Turn them on in your phone's Settings to get these.", bad: true });
    else if (on) setNote({ text: `You'll get ${n.daily ? "the forecast each morning and " : ""}alerts for ${prefs.place.split(",")[0]}.` });
  };

  return <QpSection title={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Bell size={15} aria-hidden />Notifications</span>} testId="weather-notify">
    <QpRow title="Weather notifications" sub={n.on ? `For ${prefs.place.split(",")[0]}, even with the app closed` : "The daily forecast and alerts for storms, snow and more"}
      end={<QpSwitch on={n.on} onChange={(v) => void turn(v)} label="Weather notifications" testId="weather-notify-on" />} />
    {n.on && <>
      <QpRow title="Daily forecast" sub={n.daily ? "Today's high, low, sky and what to bring" : "Off"}
        end={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {n.daily && <input type="time" value={n.time} onChange={(e) => e.target.value && set({ time: e.target.value })} className="qp-field" style={{ width: 112, minHeight: 36, padding: "4px 8px" }} aria-label="Daily forecast time" data-testid="weather-notify-time" />}
          <QpSwitch on={n.daily} onChange={(v) => set({ daily: v })} label="Daily forecast" testId="weather-notify-daily" />
        </span>} />
      {WEATHER_ALERT_KINDS.map((k) => <QpRow key={k.id} title={k.label} sub={k.detail}
        end={<QpSwitch on={n[k.id]} onChange={(v) => set({ [k.id]: v } as Partial<WeatherNotify>)} label={k.label} testId={`weather-notify-${k.id}`} />} />)}
      <p className="qp-muted" style={{ fontSize: 12, margin: "8px 2px 0" }}>Everyday alerts come between 7 AM and 9 PM. Official warnings come any time.</p>
    </>}
    {note && <p className={`qp-note ${note.bad ? "is-bad" : ""}`} role="status" style={{ marginTop: 8 }}>{note.text}</p>}
  </QpSection>;
}
