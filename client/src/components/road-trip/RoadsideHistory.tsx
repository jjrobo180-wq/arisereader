// Roadside History (shared/arcade/roadside.ts): a tour guide for wherever you're driving. It follows the phone's
// location and, every few miles, asks the server for a story about the place you're passing (OpenStreetMap,
// Wikipedia and the news, retold by the AI from those sources only), reads it aloud and shows its sources.
// After each story it listens for a moment: "tell me more", "next", "repeat" or "pause". Nothing to look at or tap.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { listen, speak, stopSpeaking, voiceSupport, type Listening } from "@/lib/voice";
import HubCover from "@/components/arcade-hub/HubCover";
import { ROAD_GAME_INFO } from "@shared/arcade/roadTrip";
import { DEFAULT_MILES, ROAD_THEMES, STORY_MILES, milesBetween, nextTheme, timeForStory, type Fix, type RoadTheme, type Story } from "@shared/arcade/roadside";
import { chime, keepScreenOn, nextStory, type ApiErr } from "./roadApi";
import "./roadTrip.css";

const PREFS = "arise-roadside-prefs";
type Prefs = { themes: RoadTheme[]; miles: number; long: boolean };
const readPrefs = (): Prefs => {
  try { const v = JSON.parse(localStorage.getItem(PREFS) || "{}"); return { themes: Array.isArray(v.themes) && v.themes.length ? v.themes : ROAD_THEMES.map((t) => t.id), miles: STORY_MILES.includes(v.miles) ? v.miles : DEFAULT_MILES, long: !!v.long }; }
  catch { return { themes: ROAD_THEMES.map((t) => t.id), miles: DEFAULT_MILES, long: false }; }
};
type Said = "more" | "next" | "repeat" | "pause" | null;
const saidCommand = (t: string): Said => {
  const s = t.toLowerCase();
  if (/\b(?:more|go on|keep going|tell me more|continue)\b/.test(s)) return "more";
  if (/\b(?:next|skip|another|something else|new story)\b/.test(s)) return "next";
  if (/\b(?:repeat|again|say that again|what)\b/.test(s)) return "repeat";
  if (/\b(?:pause|stop|quiet|hold on|wait|enough)\b/.test(s)) return "pause";
  return null;
};
const THEME_NAME = Object.fromEntries(ROAD_THEMES.map((t) => [t.id, t.name])) as Record<RoadTheme, string>;

export default function RoadsideHistory({ onExit }: { onExit?: () => void }) {
  const g = ROAD_GAME_INFO.road_roadside;
  const { token } = useAuth();
  const voice = useRef(voiceSupport()).current;
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const [told, setTold] = useState<Story[]>([]);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [fix, setFix] = useState<Fix | null>(null);
  const [lastAt, setLastAt] = useState<Fix | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const fixRef = useRef<Fix | null>(null), lastRef = useRef<Fix | null>(null), busy = useRef(false), pausedRef = useRef(false);
  const toldRef = useRef<Story[]>([]), lastTheme = useRef<RoadTheme | null>(null), retryAt = useRef(0), alive = useRef(false);
  const ears = useRef<Listening | null>(null);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const speakingRef = useRef(false); speakingRef.current = speaking;

  const savePrefs = (p: Prefs) => { setPrefs(p); try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* fine */ } };
  const hush = () => { stopSpeaking(); ears.current?.cancel(); ears.current = null; setSpeaking(false); };

  /** Reads a story, then listens a few seconds for what to do next. */
  const read = useCallback(async (s: Story) => {
    if (!alive.current) return;
    setSpeaking(true); setStatus("");
    await speak(`${s.title}. ${s.text}`);
    setSpeaking(false);
    if (!alive.current || pausedRef.current || !voice) return;
    setStatus("Say “tell me more”, “next”, “repeat” or “pause”.");
    chime("listen");
    let words = "";
    const h = await listen((t) => { words = t; }, () => {
      ears.current = null; setStatus("");
      const c = saidCommand(words);
      if (c === "more") void tellRef.current({ more: s });
      else if (c === "next") void tellRef.current({});
      else if (c === "repeat") void read(s);
      else if (c === "pause") { pausedRef.current = true; setPaused(true); }
    }, 1200);
    ears.current = h;
    window.setTimeout(() => { if (h && ears.current === h) h.stop(); }, 6500);
  }, [voice]);

  const tell = useCallback(async ({ more }: { more?: Story } = {}) => {
    const at = fixRef.current;
    if (!at || busy.current || !alive.current) return;
    busy.current = true; hush();
    setStatus(more ? "Finding more about that…" : "Finding a story about where you are…"); setNote("");
    const p = prefsRef.current;
    const theme = more ? more.theme : nextTheme(p.themes, lastTheme.current);
    try {
      const { story: s } = await nextStory(token, {
        lat: at.lat, lon: at.lon, themes: p.themes, lastTheme: lastTheme.current, told: toldRef.current.map((x) => x.topic), long: p.long,
        ...(more ? { more: more.topic, sources: more.sources.filter((x) => x.kind === "wikipedia").map((x) => x.title) } : {}),
      });
      lastRef.current = at; setLastAt(at); lastTheme.current = more ? lastTheme.current : theme;
      toldRef.current = [...toldRef.current, s].slice(-40); setTold(toldRef.current); setStory(s);
      busy.current = false;
      void read(s);
    } catch (e) {
      const err = e as ApiErr;
      busy.current = false; setStatus("");
      if (err.status === 402) { setNote(err.message); pausedRef.current = true; setPaused(true); }
      else if (err.status === 404) { lastRef.current = at; setLastAt(at); setNote(err.message); }
      else { retryAt.current = Date.now() + 60_000; setNote(`${err.message} Trying again in a minute.`); }
    }
  }, [token, read]);
  const tellRef = useRef(tell); tellRef.current = tell;

  // Following the road: the location as it changes, and a story whenever it's been far enough.
  useEffect(() => {
    if (!running) return;
    alive.current = true;
    const release = keepScreenOn();
    let watch: number | null = null;
    if (!navigator.geolocation) setNote("Location isn't available on this device.");
    else watch = navigator.geolocation.watchPosition((pos) => {
      const f = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      fixRef.current = f; setFix(f);
    }, (e) => setNote(e.code === 1 ? "Location is off for the app. Turn it on in Settings to hear stories about where you are." : "Waiting for your location…"),
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 });
    const tick = window.setInterval(() => {
      const f = fixRef.current;
      if (!f || busy.current || pausedRef.current || Date.now() < retryAt.current) return;
      if (speakingRef.current) return;
      if (timeForStory(lastRef.current, f, prefsRef.current.miles)) void tellRef.current({});
    }, 4000);
    return () => { alive.current = false; window.clearInterval(tick); if (watch !== null) navigator.geolocation.clearWatch(watch); release(); hush(); };
  }, [running]);

  const start = () => { savePrefs(prefs); setNote(""); setStory(null); toldRef.current = []; setTold([]); lastRef.current = null; setLastAt(null); pausedRef.current = false; setPaused(false); chime("start"); setRunning(true); setStatus("Finding where you are…"); };
  const stop = () => { setRunning(false); hush(); };
  const exit = () => { stop(); onExit ? onExit() : window.history.back(); };
  const togglePause = () => {
    if (pausedRef.current) { pausedRef.current = false; setPaused(false); setNote(""); }
    else { pausedRef.current = true; setPaused(true); hush(); }
  };
  const toggleTheme = (id: RoadTheme) => {
    const has = prefs.themes.includes(id);
    if (has && prefs.themes.length === 1) return;
    savePrefs({ ...prefs, themes: has ? prefs.themes.filter((t) => t !== id) : [...prefs.themes, id] });
  };

  const back = <button type="button" className="rt-back" onClick={exit} aria-label="Back" data-testid="road-back">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;
  const themes = <div className="rt-themes" role="group" aria-label="What to hear about">{ROAD_THEMES.map((t) => <button key={t.id} type="button" aria-pressed={prefs.themes.includes(t.id)} onClick={() => toggleTheme(t.id)}>
    <b>{t.name}</b><span>{t.note}</span></button>)}</div>;

  if (!running) {
    return <div className="rt-root rt-setup" style={{ ["--rt-accent" as any]: g.color }} data-testid="roadside-setup">
      <header className="rt-head">{back}<span className="rt-eyebrow">Road trip · Premium</span></header>
      <div className="rt-cover"><HubCover gameId={g.id} /></div>
      <h1 className="rt-title">{g.title}</h1>
      <p className="rt-tag">{g.tagline}</p>
      <section className="rt-card" aria-labelledby="rs-what"><h2 id="rs-what">What do you want to hear about?</h2>{themes}</section>
      <section className="rt-card" aria-labelledby="rs-how">
        <h2 id="rs-how">How often</h2>
        <div className="rt-seg" role="radiogroup" aria-label="A story every">{STORY_MILES.map((m) => <button key={m} type="button" role="radio" aria-checked={prefs.miles === m} onClick={() => savePrefs({ ...prefs, miles: m })}>Every {m} mi</button>)}</div>
        <div className="rt-seg" role="radiogroup" aria-label="Story length">
          <button type="button" role="radio" aria-checked={!prefs.long} onClick={() => savePrefs({ ...prefs, long: false })}>About a minute</button>
          <button type="button" role="radio" aria-checked={prefs.long} onClick={() => savePrefs({ ...prefs, long: true })}>About two minutes</button>
        </div>
      </section>
      <p className="rt-safe"><b>Driver:</b> start it before you go, then keep your eyes on the road. Stories are read aloud on their own; say “tell me more”, “next” or “pause” after one.</p>
      <p className="rt-sub">Stories use your location to find the place you're passing. Facts come from Wikipedia and news reports, and each story lists them.</p>
      <button type="button" className="rt-go" onClick={start} data-testid="roadside-start">Start the tour</button>
    </div>;
  }

  const left = fix && lastAt ? Math.max(0, prefs.miles - milesBetween(lastAt, fix)) : null;
  return <div className="rt-root rt-play rt-roadside" style={{ ["--rt-accent" as any]: g.color }} data-testid="roadside-running">
    <header className="rt-head">{back}<span className="rt-eyebrow">{g.title}{story ? ` · ${story.place}` : ""}</span></header>
    <section className="rt-stage" aria-live="polite">
      {story ? <>
        <p className="rt-kind">{THEME_NAME[story.theme]}</p>
        <h2 className="rt-story-title">{story.title}</h2>
        <p className={`rt-story ${speaking ? "rt-reading" : ""}`}>{story.text}</p>
        <ul className="rt-sources" aria-label="Sources">{story.sources.map((s) => <li key={s.title + s.url}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}<span>{s.kind === "wikipedia" ? "Wikipedia" : "News"}</span></li>)}</ul>
      </> : <p className="rt-q">{fix ? "Getting the first story ready…" : "Finding where you are…"}</p>}
      <p className="rt-status">{paused ? "Paused." : status || (left !== null && !speaking ? `Next story in about ${left < 1 ? "less than a mile" : `${left.toFixed(1)} miles`}.` : "")}</p>
    </section>
    {note && <p className="rt-note">{note}</p>}
    <nav className="rt-controls" aria-label="Tour controls">
      <button type="button" className={`rt-ctl ${paused ? "rt-ctl-main" : ""}`} onClick={togglePause}>{paused ? "Resume" : "Pause"}</button>
      <button type="button" className="rt-ctl" disabled={!story} onClick={() => story && void read(story)}>Repeat</button>
      <button type="button" className="rt-ctl" disabled={!story || !fix} onClick={() => story && void tell({ more: story })}>Tell me more</button>
      <button type="button" className="rt-ctl rt-ctl-ok" disabled={!fix} onClick={() => void tell({})}>Next story</button>
    </nav>
    {told.length > 1 && <details className="rt-card rt-told"><summary>Earlier on this drive ({told.length - 1})</summary>
      <ul>{told.slice(0, -1).reverse().map((s, i) => <li key={i}><b>{s.title}</b><span>{s.place} · {THEME_NAME[s.theme]}</span></li>)}</ul></details>}
  </div>;
}
