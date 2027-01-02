// Night Clock & Sleep Sounds in the owner's pick, "D and C" (Dec 31, 2026), a premium plugin in LifeHub, FamilyHub and
// WorkHub (#/pro?app=nightclock). C: sleep sounds as tiles you mix together, up to three, each with its own volume,
// under Clock, Sounds and Alarm. D: the night clock itself from the round button, dim red on black with the alarm,
// what's playing and Done. The scenic Standby (4K scenes and live weather, pages/AmbientStandby.tsx) is one tap away
// and shares the alarm.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlarmClock, AudioLines, Bug, Check, CircleDot, CloudSun, Droplet, Droplets,
  Fan, Flame, Leaf, Moon, Mountain, Pause, Plane, Play, Radio, Snowflake,
  TrainFront, Volume2, Waves, Wind, Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ALARM_DEFAULT, SNOOZE_MIN, cleanAlarm, nextAlarm, ringingNow, untilText, type NightAlarm } from "@shared/nightAlarm";
import { MAX_MIX, SLEEP_SOUNDS, SLEEP_TIMERS, cleanMix, mixName, stopsIn, toggleSound, type SleepMix, type SleepSound } from "@shared/sleepMix";
import { chime, scheduleAlarm } from "@/lib/nightAlarmPhone";
import { playMix, stopMix } from "@/lib/sleepMixer";
import { lockPageScroll } from "@/lib/scrollLock";
import { IosButton, IosCard, IosChips, IosGroup, IosHeader, IosPage, IosRow, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import { KITE_THEMES, KITE_THEME_ORDER, type KiteThemeId } from "@/pages/atmosphere/kiteScene";
import { NIGHT_SCENES, NIGHT_SCENE_ORDER, isNightScene, photoUrl, type NightSceneId } from "@/pages/atmosphere/nightScenery";
import { PLAYLISTS, PLAYLIST_ORDER, VIDEO_SCENES, VIDEO_SCENE_ORDER, isPlaylist, isVideoScene } from "@/pages/atmosphere/videoScenery";

const AmbientStandby = lazy(() => import("@/pages/AmbientStandby"));

const NC_ACCENT = { day: "#4F46E5", night: "#7D7AFF" };
const ICON: Record<SleepSound, typeof Droplet> = {
  rain: Droplet, ocean: Waves, fan: Fan, forest: Leaf, brown: Volume2, thunder: Zap,
  pink: AudioLines, white: Radio, fire: Flame, river: Droplets, wind: Wind, crickets: Bug,
  train: TrainFront, cabin: Plane, ac: Snowflake, bowl: CircleDot,
};
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
type Tab = "clock" | "sounds" | "standby" | "alarm";
type Saved = { mix: SleepMix; timer: number; alarm: NightAlarm; theme: string };

const STANDBY_GROUPS: { label: string; ids: string[] }[] = [
  { label: "Live", ids: ["live"] },
  { label: "Long scenes", ids: PLAYLIST_ORDER },
  { label: "Short video loops", ids: VIDEO_SCENE_ORDER },
  { label: "Night scenery", ids: NIGHT_SCENE_ORDER },
  { label: "Kite scenes", ids: KITE_THEME_ORDER },
];
const knownTheme = (id: unknown): id is string => id === "live" || (typeof id === "string" && (id in KITE_THEMES || isNightScene(id) || isVideoScene(id) || isPlaylist(id)));
function standbyInfo(id: string): { name: string; sub: string; bg: string; img?: string; focus?: string; badge?: string } {
  if (id === "live") return { name: "Live Weather", sub: "Matches the sky outside and turns scenic after dark", bg: "linear-gradient(155deg,#3b6b80,#132b34 65%,#0a1622)" };
  if (isPlaylist(id)) {
    const p = PLAYLISTS[id], n = NIGHT_SCENES[p.still];
    return { name: p.name, sub: p.blurb, bg: `linear-gradient(180deg,${n.tint[0]},${n.tint[1]})`, img: photoUrl(n.photo, 120, 65), focus: n.focus, badge: "10m+" };
  }
  if (isVideoScene(id)) {
    const v = VIDEO_SCENES[id], n = NIGHT_SCENES[v.still];
    return { name: v.name, sub: v.blurb, bg: `linear-gradient(180deg,${n.tint[0]},${n.tint[1]})`, img: photoUrl(n.photo, 120, 65), focus: n.focus, badge: "4K" };
  }
  if (isNightScene(id)) {
    const n = NIGHT_SCENES[id as NightSceneId];
    return { name: n.name, sub: n.blurb, bg: `linear-gradient(180deg,${n.tint[0]},${n.tint[1]})`, img: photoUrl(n.photo, 120, 65), focus: n.focus };
  }
  const k = KITE_THEMES[id as KiteThemeId];
  return { name: k.name, sub: k.blurb, bg: `linear-gradient(180deg,${k.sky[0]},${k.sky[k.sky.length - 1]} 62%,${k.layers[1]} 63%,${k.layers[k.layers.length - 1]})` };
}

/** The Standby page's settings hold the alarm and selected theme, so both show the same ones. */
const prefsKey = (id: unknown) => `arise-atmosphere-prefs:${id ?? "guest"}`;
const mixKey = (id: unknown) => `arise-nightclock:${id ?? "guest"}`;
function read(id: unknown): Saved {
  let mix: SleepMix = {}, timer = 45, alarm = ALARM_DEFAULT, theme = "festival";
  try { const m = JSON.parse(localStorage.getItem(mixKey(id)) || "{}"); mix = cleanMix(m.mix); if (SLEEP_TIMERS.includes(m.timer)) timer = m.timer; } catch { /* first time */ }
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey(id)) || "{}");
    alarm = cleanAlarm(p.alarm ?? ALARM_DEFAULT);
    if (knownTheme(p.theme)) theme = p.theme;
  } catch { /* first time */ }
  return { mix, timer, alarm, theme };
}
const clock = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
const ampm = (d: Date) => (d.getHours() < 12 ? "AM" : "PM");
const timeWords = (t: string) => new Date(`2026-01-01T${t}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function NightClockApp() {
  const { user } = useAuth() as { user?: { id?: number } | null };
  const [saved, setSaved] = useState<Saved>(() => read(user?.id));
  const [tab, setTab] = useState<Tab>("sounds");
  const [playing, setPlaying] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [night, setNight] = useState(false);
  const [now, setNow] = useState(new Date());
  const [ringing, setRinging] = useState(false);
  const [snoozeUntil, setSnoozeUntil] = useState(0);
  const [stoppedDay, setStoppedDay] = useState(() => { try { return localStorage.getItem("arise-night-alarm-stopped") || ""; } catch { return ""; } });
  const [note, setNote] = useState("");
  const [standbyOpen, setStandbyOpen] = useState<string | null>(null);
  const { mix, timer, alarm } = saved;
  const count = Object.keys(mix).length;

  useEffect(() => { try { localStorage.setItem(mixKey(user?.id), JSON.stringify({ mix, timer })); } catch { /* not kept */ } }, [mix, timer, user?.id]);
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (playing) void playMix(mix); }, [mix, playing]);
  useEffect(() => () => stopMix(0.5), []);
  // The sleep timer: the sounds fade out when it ends.
  useEffect(() => { if (playing && endsAt && now.getTime() >= endsAt) { stopMix(8); setPlaying(false); setEndsAt(null); } }, [now, playing, endsAt]);
  // The alarm, while this is open (the phone rings it by itself too, from the notifications it schedules).
  useEffect(() => { setRinging(ringingNow(alarm, now, stoppedDay, snoozeUntil)); }, [Math.floor(now.getTime() / 10_000), alarm.on, alarm.time, alarm.days.join(), stoppedDay, snoozeUntil]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ringing) return; let n = 0; const ring = () => { n++; chime(Math.min(0.5, 0.06 + n * 0.03)); }; ring(); const t = window.setInterval(ring, 2600); return () => window.clearInterval(t); }, [ringing]);
  // Keep the screen on while the night clock is up.
  const lock = useRef<any>(null);
  useEffect(() => { if (!night) return; (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock.current = l; }).catch(() => {}); return () => { try { lock.current?.release?.(); } catch { /* gone */ } }; }, [night]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(""), 2600); return () => window.clearTimeout(t); }, [note]);
  useEffect(() => { if (!standbyOpen) return; return lockPageScroll({ fixed: true }); }, [standbyOpen]);

  const setMix = (m: SleepMix) => setSaved((s) => ({ ...s, mix: m }));
  const setAlarm = (p: Partial<NightAlarm>) => {
    const next = cleanAlarm({ ...alarm, ...p });
    setSaved((s) => ({ ...s, alarm: next }));
    try { const k = prefsKey(user?.id); const cur = JSON.parse(localStorage.getItem(k) || "{}"); localStorage.setItem(k, JSON.stringify({ ...cur, alarm: next })); } catch { /* not kept */ }
    void scheduleAlarm(next);
  };
  const setTheme = (id: string, open = false) => {
    setSaved((s) => ({ ...s, theme: id }));
    try { const k = prefsKey(user?.id); const cur = JSON.parse(localStorage.getItem(k) || "{}"); localStorage.setItem(k, JSON.stringify({ ...cur, theme: id })); } catch { /* not kept */ }
    if (open) setStandbyOpen(id);
  };
  const closeStandby = () => {
    setStandbyOpen(null);
    try {
      const p = JSON.parse(localStorage.getItem(prefsKey(user?.id)) || "{}");
      if (knownTheme(p.theme)) setSaved((s) => ({ ...s, theme: p.theme }));
    } catch { /* keep current */ }
  };
  const play = () => { if (!count) { setNote("Pick a sound first."); setTab("sounds"); return; } void playMix(mix); setPlaying(true); setEndsAt(timer ? Date.now() + timer * 60_000 : null); };
  const pause = () => { stopMix(); setPlaying(false); setEndsAt(null); };
  const stopAlarm = () => { const d = new Date().toLocaleDateString("en-CA"); setStoppedDay(d); try { localStorage.setItem("arise-night-alarm-stopped", d); } catch { /* not kept */ } setRinging(false); };
  const next = nextAlarm(alarm, now);
  const pickedStandby = standbyInfo(saved.theme);
  const standby = `#/ambient?mode=standby${/^#\/(workhub|teacher-hub)/.test(window.location.hash) ? "&hub=work" : "&hub=life"}`;

  if (night || ringing) return <div className="nc-night" data-testid="nightclock-face" role="region" aria-label="Night clock">
    {ringing ? <div className="nc-ring" role="alertdialog" aria-label="Alarm">
      <div className="nc-time">{clock(now)}</div><div className="nc-date">Good morning</div>
      <div style={{ display: "flex", gap: 12, marginTop: 30 }}><button type="button" className="nc-btn" onClick={() => { setSnoozeUntil(Date.now() + SNOOZE_MIN * 60_000); setRinging(false); }} data-testid="nightclock-snooze">Snooze {SNOOZE_MIN} min</button><button type="button" className="nc-btn is-stop" onClick={stopAlarm} data-testid="nightclock-stop">Stop</button></div>
    </div> : <>
      <button type="button" className="nc-done" onClick={() => setNight(false)} data-testid="nightclock-done">Done</button>
      <div className="nc-centre">
        <div className="nc-time" data-testid="nightclock-time">{clock(now)}</div>
        <div className="nc-date">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div>
        {alarm.on && next && <div className="nc-alarm"><AlarmClock size={18} />{next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</div>}
      </div>
      {count > 0 && <div className="nc-bar">
        <Droplet size={20} /><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 15, fontWeight: 600 }}>{mixName(mix)}</div><div style={{ fontSize: 13, opacity: 0.8 }}>{playing ? (endsAt ? `Stops in ${stopsIn(endsAt, now.getTime()).replace("stops in ", "")}` : "Playing") : "Paused"}</div></div>
        <button type="button" onClick={playing ? pause : play} aria-label={playing ? "Pause" : "Play"} data-testid="nightclock-play" style={{ color: "inherit" }}>{playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}</button>
      </div>}
    </>}
    <style>{NIGHT_CSS}</style>
  </div>;

  return <IosPage accent={NC_ACCENT} testId="nightclock">
    <IosTabs value={tab} onChange={setTab} label="Night Clock pages" tabs={[
      { id: "clock", label: "Clock", testId: "nightclock-tab-clock" },
      { id: "sounds", label: "Sounds", testId: "nightclock-tab-sounds" },
      { id: "standby", label: "Standby", testId: "nightclock-tab-standby" },
      { id: "alarm", label: "Alarm", testId: "nightclock-tab-alarm" },
    ]} />
    <div style={{ padding: "14px 16px 0" }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>Night Clock &amp; Sleep Sounds</h1>
      <p style={{ fontSize: 15, color: "var(--sec)" }}>{tab === "sounds" ? `${count ? `${count} mixed` : `Mix any of ${SLEEP_SOUNDS.length} sounds`}${timer ? ` · stops in ${timer} min` : ""}` : tab === "standby" ? `Current scene · ${pickedStandby.name}` : tab === "alarm" ? (alarm.on && next ? `Alarm ${untilText(next, now)}` : "No alarm set") : playing ? `${mixName(mix)} · ${stopsIn(endsAt, now.getTime()) || "playing"}` : "Tonight"}</p>
    </div>
    {note && <p style={{ margin: "10px 16px 0", fontSize: 15, color: "var(--red)" }} role="status">{note}</p>}

    {tab === "sounds" && <div className="nc-grid" data-testid="nightclock-sounds">{SLEEP_SOUNDS.map((s) => { const on = mix[s.id] !== undefined; const I = ICON[s.id];
      return <div key={s.id} className={`nc-tile ${on ? "is-on" : ""}`} data-testid={`nightclock-sound-${s.id}`}>
        <button type="button" onClick={() => { const r = toggleSound(mix, s.id); if (r.full) setNote(`Up to ${MAX_MIX} sounds at once. Tap one to take it out.`); else { setMix(r.mix); if (!playing && !on) play2(r.mix); } }} aria-pressed={on} style={{ display: "block", width: "100%", textAlign: "left", color: "inherit" }}>
          <I size={26} strokeWidth={1.8} /><span className="nc-tile-name">{s.label}</span>{!on && <span className="nc-tile-sub">Tap to mix in</span>}</button>
        {on && <input type="range" min={5} max={100} value={mix[s.id]} onChange={(e) => setMix({ ...mix, [s.id]: Number(e.target.value) })} aria-label={`${s.label} volume`} className="nc-vol" />}
      </div>; })}</div>}

    {tab === "clock" && <div data-testid="nightclock-clock">
      <div className="ios-stack" style={{ paddingTop: 14 }}><IosCard>
        <div style={{ textAlign: "center", padding: "6px 0" }}><div style={{ fontSize: 56, fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{clock(now)}<span style={{ fontSize: 20, marginLeft: 6, color: "var(--sec)" }}>{ampm(now)}</span></div>
          <div style={{ fontSize: 15, color: "var(--sec)" }}>{alarm.on && next ? `Alarm ${next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${untilText(next, now)}` : "No alarm set"}</div></div>
      </IosCard></div>
      {count > 0 && <IosGroup style={{ marginTop: 12 }}><IosRow lead={<IosTile color="var(--a)"><AudioLines size={16} /></IosTile>} title={playing ? "Now playing" : "Ready to play"} sub={`${mixName(mix)}${playing && endsAt ? ` · ${stopsIn(endsAt, now.getTime())}` : ""}`}
        end={<button type="button" className="ios-pill is-fill" onClick={playing ? pause : play} data-testid="nightclock-play-row">{playing ? "Pause" : "Play"}</button>} /></IosGroup>}
      <IosHeader>Sleep timer</IosHeader>
      <IosChips value={String(timer)} onChange={(v) => setSaved((s) => ({ ...s, timer: Number(v) }))} label="Stop sounds after" options={SLEEP_TIMERS.map((m) => [String(m), m ? `${m} min` : "Off"] as [string, string])} />
      <div style={{ padding: "16px 16px 0" }}><IosButton onClick={() => { if (!playing && count) play(); setNight(true); }} testId="nightclock-start"><Moon size={18} />Start Night Clock</IosButton></div>
    </div>}

    {tab === "standby" && <div data-testid="nightclock-standby">
      <div style={{ padding: "14px 16px 0" }}>
        <a href={standby} onClick={(e) => { e.preventDefault(); setStandbyOpen(saved.theme); }} className="ios-btn" style={{ textDecoration: "none" }} data-testid="nightclock-scenic"><Mountain size={18} />Open Scenic Standby</a>
      </div>
      {STANDBY_GROUPS.map((g) => <div key={g.label}>
        <IosHeader>{g.label}</IosHeader>
        <IosGroup>
          {g.ids.map((id) => {
            const info = standbyInfo(id);
            const active = saved.theme === id;
            return <IosRow
              key={id}
              onClick={() => setTheme(id, true)}
              chev={false}
              testId={`nightclock-theme-${id}`}
              lead={<span className="nc-swatch" style={{ background: info.bg }}>
                {info.img ? <img src={info.img} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: info.focus }} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : id === "live" ? <CloudSun size={18} strokeWidth={1.6} /> : null}
                {info.badge && <em className="nc-swatch-badge">{info.badge}</em>}
              </span>}
              title={info.name}
              sub={info.sub}
              end={active ? <Check size={18} strokeWidth={2.5} style={{ color: "var(--a)" }} aria-label="Selected" /> : undefined}
            />;
          })}
        </IosGroup>
      </div>)}
    </div>}

    {tab === "alarm" && <div data-testid="nightclock-alarm">
      <IosHeader>Wake-up alarm</IosHeader>
      <IosGroup>
        <div className="ios-row"><span className="ios-row-body" style={{ padding: "10px 16px 10px 0" }}>
          <input type="time" value={alarm.time} onChange={(e) => e.target.value && setAlarm({ time: e.target.value })} aria-label="Alarm time" style={{ flex: 1, border: 0, background: "transparent", fontSize: 44, fontWeight: 300, color: "var(--label)" }} data-testid="nightclock-alarm-time" />
          <IosSwitch on={alarm.on} onChange={(v) => setAlarm({ on: v })} label="Alarm on" testId="nightclock-alarm-on" /></span></div>
        <div className="ios-row"><span className="ios-row-body" style={{ gap: 6, padding: "10px 16px 12px 0" }} role="group" aria-label="Days">{DAYS.map((d, i) => <button key={i} type="button" aria-pressed={alarm.days.includes(i)} onClick={() => setAlarm({ days: alarm.days.includes(i) ? alarm.days.filter((x) => x !== i) : [...alarm.days, i].sort() })}
          aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i]} style={{ width: 36, height: 36, borderRadius: 18, fontSize: 15, fontWeight: 600, background: alarm.days.includes(i) ? "var(--a)" : "var(--fill)", color: alarm.days.includes(i) ? "#fff" : "var(--label)" }}>{d}</button>)}</span></div>
      </IosGroup>
      <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>{alarm.on ? `Rings at ${timeWords(alarm.time)} on the days picked. Snooze is ${SNOOZE_MIN} minutes. Your phone rings it even with the app closed.` : "Turn it on and pick the days it rings."}</p>
    </div>}

    <button type="button" className="ios-fab" onClick={() => { if (!playing && count) play(); setNight(true); }} aria-label="Start the night clock" data-testid="nightclock-moon"><Moon size={24} /></button>
    {standbyOpen && typeof document !== "undefined" && createPortal(
      <div style={{ position: "fixed", inset: 0, zIndex: 900, background: "#091622", overflowY: "auto", WebkitOverflowScrolling: "touch" }} data-testid="nightclock-standby-overlay">
        <Suspense fallback={null}>
          <AmbientStandby initialTheme={standbyOpen} onDone={closeStandby} />
        </Suspense>
      </div>,
      document.body,
    )}
    <style>{`.ios .nc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px 16px 0}.ios .nc-tile{border-radius:18px;padding:16px;min-height:120px;background:var(--card);color:var(--a);display:flex;flex-direction:column;justify-content:space-between}.ios .nc-tile.is-on{background:var(--a);color:#fff}.ios .nc-tile-name{display:block;font-size:17px;font-weight:600;margin-top:18px;color:inherit}.ios .nc-tile:not(.is-on) .nc-tile-name{color:var(--label)}.ios .nc-tile-sub{display:block;font-size:13px;color:var(--sec)}.ios .nc-vol{width:100%;margin-top:10px;accent-color:#fff;height:4px}.ios .nc-swatch{position:relative;width:52px;height:36px;border-radius:8px;overflow:hidden;flex:none;display:grid;place-items:center;color:#fff;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.12)}.ios .nc-swatch img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.ios .nc-swatch-badge{position:absolute;right:3px;bottom:3px;padding:1px 4px;border-radius:4px;background:rgba(0,0,0,.62);color:#fff;font-style:normal;font-size:9px;font-weight:700;letter-spacing:.02em;line-height:1.2}`}</style>
  </IosPage>;

  function play2(m: SleepMix) { void playMix(m); setPlaying(true); setEndsAt(timer ? Date.now() + timer * 60_000 : null); }
}

const NIGHT_CSS = `.nc-night{position:fixed;inset:0;z-index:120;background:#000;color:#ff453a;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",system-ui,sans-serif}
.nc-night .nc-centre{display:flex;flex-direction:column;align-items:center;opacity:.82}
.nc-night .nc-time{font-size:clamp(96px,30vw,220px);font-weight:200;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.03em}
.nc-night .nc-date{font-size:20px;margin-top:12px;opacity:.8}
.nc-night .nc-alarm{display:flex;align-items:center;gap:8px;font-size:18px;margin-top:26px;opacity:.75}
.nc-night .nc-done{position:absolute;right:20px;top:calc(max(14px, var(--sat, env(safe-area-inset-top, 0px))) + 6px);padding:8px 16px;border-radius:18px;background:rgba(255,69,58,.14);color:#ff453a;font-size:17px;font-weight:600}
.nc-night .nc-bar{position:absolute;left:20px;right:20px;bottom:calc(env(safe-area-inset-bottom) + 24px);display:flex;align-items:center;gap:12px;padding:14px 18px;border-radius:20px;background:rgba(255,69,58,.1);color:#ff453a}
.nc-night .nc-ring{display:flex;flex-direction:column;align-items:center}
.nc-night .nc-btn{height:54px;padding:0 24px;border-radius:27px;background:rgba(255,69,58,.16);color:#ff453a;font-size:18px;font-weight:600}
.nc-night .nc-btn.is-stop{background:#ff453a;color:#000}`;
