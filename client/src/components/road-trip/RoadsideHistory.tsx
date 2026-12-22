// Roadside History (shared/arcade/roadside.ts): a tour guide for wherever you're driving. The screen is a live map
// that follows the car (the phone's GPS), with pins for the places around it and the ones the guide talks about.
// Every few miles the server writes a story about what's coming up (OpenStreetMap, Wikipedia and the news, retold by
// the AI from those sources only, with where each place is from the car), reads it aloud in the AI voice and shows
// its sources. After each story it listens for a moment: "tell me more", "next", "repeat" or "pause".
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { listen, voiceSupport, type Listening } from "@/lib/voice";
import type { AiVoiceName } from "@/lib/aiVoice";
import HubCover from "@/components/arcade-hub/HubCover";
import { ROAD_GAME_INFO } from "@shared/arcade/roadTrip";
import { DEFAULT_MILES, ROAD_THEMES, STORY_MILES, headingBetween, milesBetween, nextTheme, timeForStory, validHeading, type Fix, type Pin, type RoadTheme, type Story } from "@shared/arcade/roadside";
import { chime, keepScreenOn, nextStory, type ApiErr } from "./roadApi";
import { HOST_VOICES, readHostVoice, roadHush, roadSay, saveHostVoice } from "./roadVoice";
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
const TRAIL_MAX = 2000;

/** The live map: the car (pointing the way it's going) on its trail, the places around it, and the story's places.
 *  It follows the car until someone drags it; "Recenter" follows again. */
function RoadMap({ fix, heading, trail, pins, storyPins }: { fix: Fix | null; heading: number | null; trail: Fix[]; pins: Pin[]; storyPins: Pin[] }) {
  const box = useRef<HTMLDivElement>(null);
  const m = useRef<{ L: any; map: any; car: any; line: any; pins: any } | null>(null);
  const [ready, setReady] = useState(false);
  const [follow, setFollow] = useState(true);
  const [err, setErr] = useState("");
  const followRef = useRef(follow); followRef.current = follow;
  useEffect(() => {
    let alive = true;
    import("leaflet").then(async (mod) => {
      await import("leaflet/dist/leaflet.css");
      if (!alive || !box.current || m.current) return;
      const L: any = (mod as any).default ?? mod;
      const start = fix ?? { lat: 39.5, lon: -98.35 };
      const map = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([start.lat, start.lon], fix ? 14 : 4);
      L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", { maxZoom: 19, subdomains: "abcd", attribution: "© OpenStreetMap contributors © CARTO" }).addTo(map);
      const accent = getComputedStyle(box.current).getPropertyValue("--rt-accent").trim() || "#166534";
      const line = L.polyline([], { color: accent, weight: 5, opacity: 0.85 }).addTo(map);
      const car = L.marker([start.lat, start.lon], { icon: L.divIcon({ className: "rs-car-icon", html: '<span class="rs-car"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#fff"/><circle cx="20" cy="20" r="13" fill="currentColor"/><path d="M20 9 28 27 20 23 12 27Z" fill="#fff"/></svg></span>', iconSize: [40, 40], iconAnchor: [20, 20] }), keyboard: false, interactive: false, zIndexOffset: 1000 }).addTo(map);
      const pinLayer = L.layerGroup().addTo(map);
      map.on("dragstart", () => setFollow(false));
      m.current = { L, map, car, line, pins: pinLayer };
      setReady(true);
      setTimeout(() => map.invalidateSize(), 50);
    }).catch(() => alive && setErr("The map couldn't load. Stories keep coming."));
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { m.current?.map.remove(); m.current = null; }, []);
  // The car and its trail, as the GPS moves.
  useEffect(() => {
    const x = m.current;
    if (!x || !fix) return;
    x.car.setLatLng([fix.lat, fix.lon]);
    const el = x.car.getElement()?.querySelector(".rs-car") as HTMLElement | null;
    if (el) { el.style.transform = `rotate(${heading ?? 0}deg)`; el.classList.toggle("rs-car-still", heading === null); }
    x.line.setLatLngs(trail.map((p) => [p.lat, p.lon]));
    if (followRef.current) x.map.setView([fix.lat, fix.lon], Math.max(x.map.getZoom(), 13), { animate: true, duration: 0.8 });
  }, [fix, heading, trail, ready]);
  // The places: the story's are labeled, the rest are small dots with their names.
  useEffect(() => {
    const x = m.current;
    if (!x) return;
    x.pins.clearLayers();
    const told = new Set(storyPins.map((p) => p.title));
    for (const p of pins) if (!told.has(p.title)) x.L.circleMarker([p.lat, p.lon], { radius: 6, color: "#fff", weight: 2, fillColor: "#64748b", fillOpacity: 0.9 }).bindTooltip(p.title, { direction: "top", offset: [0, -6] }).addTo(x.pins);
    for (const p of storyPins) {
      const el = document.createElement("span"); el.className = "rs-pin"; el.textContent = p.title;
      x.L.marker([p.lat, p.lon], { icon: x.L.divIcon({ className: "rs-pin-icon", html: el.outerHTML, iconSize: [0, 0] }), title: p.title, alt: p.title }).addTo(x.pins);
    }
  }, [pins, storyPins, ready]);
  const recenter = () => { setFollow(true); const x = m.current; if (x && fix) x.map.setView([fix.lat, fix.lon], 14, { animate: true }); };
  return <div className="rs-map-wrap">
    {err ? <p className="rs-map-err">{err}</p> : <div ref={box} className="rs-map" role="region" aria-label="Live map of where you're driving" data-testid="roadside-map" />}
    {!fix && !err && <p className="rs-map-wait">Finding you on the map…</p>}
    {!follow && fix && <button type="button" className="rs-recenter" onClick={recenter}>Recenter</button>}
  </div>;
}

export default function RoadsideHistory({ onExit }: { onExit?: () => void }) {
  const g = ROAD_GAME_INFO.road_roadside;
  const { token } = useAuth();
  const voice = useRef(voiceSupport()).current;
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [host, setHost] = useState<AiVoiceName>(() => readHostVoice());
  const hostRef = useRef(host); hostRef.current = host;
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const [told, setTold] = useState<Story[]>([]);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [fix, setFix] = useState<Fix | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [trail, setTrail] = useState<Fix[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [lastAt, setLastAt] = useState<Fix | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const fixRef = useRef<Fix | null>(null), lastRef = useRef<Fix | null>(null), busy = useRef(false), pausedRef = useRef(false);
  const headingRef = useRef<number | null>(null), turnFrom = useRef<Fix | null>(null);
  const toldRef = useRef<Story[]>([]), lastTheme = useRef<RoadTheme | null>(null), retryAt = useRef(0), alive = useRef(false);
  const ears = useRef<Listening | null>(null);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const speakingRef = useRef(false); speakingRef.current = speaking;

  const savePrefs = (p: Prefs) => { setPrefs(p); try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* fine */ } };
  const hush = () => { roadHush(); ears.current?.cancel(); ears.current = null; setSpeaking(false); };

  /** Reads a story, then listens a few seconds for what to do next. */
  const read = useCallback(async (s: Story) => {
    if (!alive.current) return;
    setSpeaking(true); setStatus("");
    await roadSay(`${s.title}. ${s.text}`, hostRef.current);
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
    setStatus(more ? "Finding more about that…" : "Looking at what's coming up…"); setNote("");
    const p = prefsRef.current;
    const theme = more ? more.theme : nextTheme(p.themes, lastTheme.current);
    try {
      const { story: s, pins: around } = await nextStory(token, {
        lat: at.lat, lon: at.lon, heading: headingRef.current, themes: p.themes, lastTheme: lastTheme.current, told: toldRef.current.map((x) => x.topic), long: p.long,
        ...(more ? { more: more.topic, sources: more.sources.filter((x) => x.kind === "wikipedia").map((x) => x.title) } : {}),
      });
      lastRef.current = at; setLastAt(at); lastTheme.current = more ? lastTheme.current : theme;
      if (around?.length) setPins(around);
      toldRef.current = [...toldRef.current, s].slice(-40); setTold(toldRef.current); setStory(s);
      busy.current = false;
      void read(s);
    } catch (e) {
      const err = e as ApiErr;
      busy.current = false; setStatus("");
      if (err.pins?.length) setPins(err.pins);
      if (err.status === 402) { setNote(err.message); pausedRef.current = true; setPaused(true); }
      else if (err.status === 404) { lastRef.current = at; setLastAt(at); setNote(err.message); }
      else { retryAt.current = Date.now() + 60_000; setNote(`${err.message} Trying again in a minute.`); }
    }
  }, [token, read]);
  const tellRef = useRef(tell); tellRef.current = tell;

  // Following the road: the location (and which way you're going) as it changes, and a story whenever it's been far
  // enough since the last one.
  useEffect(() => {
    if (!running) return;
    alive.current = true;
    const release = keepScreenOn();
    let watch: number | null = null;
    if (!navigator.geolocation) setNote("Location isn't available on this device.");
    else watch = navigator.geolocation.watchPosition((pos) => {
      const f = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      // Which way: the GPS's own heading when moving, or the way from where you were a little while ago.
      const gps = validHeading(pos.coords.heading) && (pos.coords.speed ?? 0) > 2 ? pos.coords.heading : null;
      const between = headingBetween(turnFrom.current, f);
      if (!turnFrom.current || between !== null) turnFrom.current = f;
      const h = gps ?? between ?? headingRef.current;
      headingRef.current = h; setHeading(h);
      fixRef.current = f; setFix(f);
      setTrail((t) => (t.length && milesBetween(t[t.length - 1], f) < 0.01 ? t : [...t, f].slice(-TRAIL_MAX)));
    }, (e) => setNote(e.code === 1 ? "Location is off for the app. Turn it on in Settings to hear about the places you drive through." : "Waiting for your location…"),
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 });
    const tick = window.setInterval(() => {
      const f = fixRef.current;
      if (!f || busy.current || pausedRef.current || Date.now() < retryAt.current || speakingRef.current) return;
      if (timeForStory(lastRef.current, f, prefsRef.current.miles)) void tellRef.current({});
    }, 4000);
    return () => { alive.current = false; window.clearInterval(tick); if (watch !== null) navigator.geolocation.clearWatch(watch); release(); hush(); };
  }, [running]);

  const start = () => {
    savePrefs(prefs); saveHostVoice(host);
    setNote(""); setStory(null); toldRef.current = []; setTold([]); lastRef.current = null; setLastAt(null); setTrail([]); setPins([]);
    turnFrom.current = null; headingRef.current = null; setHeading(null);
    pausedRef.current = false; setPaused(false); chime("start"); setRunning(true); setStatus("Finding where you are…");
  };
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
  const tryVoice = (v: AiVoiceName) => { setHost(v); roadHush(); void roadSay(`Hi, I'm ${HOST_VOICES.find((h) => h.id === v)?.label}. I'll be your tour guide.`, v); };

  const back = <button type="button" className="rt-back" onClick={exit} aria-label="Back" data-testid="road-back">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;
  const themes = <div className="rt-themes" role="group" aria-label="What to hear about">{ROAD_THEMES.map((t) => <button key={t.id} type="button" aria-pressed={prefs.themes.includes(t.id)} onClick={() => toggleTheme(t.id)}>
    <b>{t.name}</b><span>{t.note}</span></button>)}</div>;

  if (!running) {
    return <div className="rt-root rt-setup rt-light" style={{ ["--rt-accent" as any]: g.color }} data-testid="roadside-setup">
      <header className="rt-head">{back}<span className="rt-eyebrow">Road trip · Premium</span></header>
      <div className="rt-cover"><HubCover gameId={g.id} /></div>
      <h1 className="rt-title">{g.title}</h1>
      <p className="rt-tag">Your own tour guide: a live map of your drive, and stories about what's coming up.</p>
      <section className="rt-card" aria-labelledby="rs-what"><h2 id="rs-what">What do you want to hear about?</h2>{themes}</section>
      <section className="rt-card" aria-labelledby="rs-how">
        <h2 id="rs-how">How often</h2>
        <div className="rt-seg" role="radiogroup" aria-label="A story every">{STORY_MILES.map((m) => <button key={m} type="button" role="radio" aria-checked={prefs.miles === m} onClick={() => savePrefs({ ...prefs, miles: m })}>Every {m} mi</button>)}</div>
        <div className="rt-seg" role="radiogroup" aria-label="Story length">
          <button type="button" role="radio" aria-checked={!prefs.long} onClick={() => savePrefs({ ...prefs, long: false })}>About a minute</button>
          <button type="button" role="radio" aria-checked={prefs.long} onClick={() => savePrefs({ ...prefs, long: true })}>About two minutes</button>
        </div>
      </section>
      <section className="rt-card" aria-labelledby="rs-voice">
        <h2 id="rs-voice">Your guide's voice</h2>
        <div className="rt-seg" role="radiogroup" aria-label="Guide voice">{HOST_VOICES.map((v) => <button key={v.id} type="button" role="radio" aria-checked={host === v.id} onClick={() => tryVoice(v.id)}>{v.label}</button>)}</div>
      </section>
      <p className="rt-safe"><b>Driver:</b> start it before you go, then keep your eyes on the road. Stories are read aloud on their own; say “tell me more”, “next” or “pause” after one.</p>
      <p className="rt-sub">Roadside History uses your location to follow you on the map and find what's coming up. Facts come from Wikipedia and news reports, and each story lists them.</p>
      <button type="button" className="rt-go" onClick={start} data-testid="roadside-start">Start the tour</button>
    </div>;
  }

  const left = fix && lastAt ? Math.max(0, prefs.miles - milesBetween(lastAt, fix)) : null;
  const storyPins: Pin[] = (story?.sources ?? []).flatMap((s) => (typeof s.lat === "number" && typeof s.lon === "number" ? [{ title: s.title, lat: s.lat, lon: s.lon, url: s.url }] : []));
  const line = paused ? "Paused." : status || (speaking ? "Your guide is talking…" : left !== null ? `Next story in about ${left < 1 ? "less than a mile" : `${left.toFixed(1)} miles`}.` : "");
  return <div className="rt-root rt-play rt-roadside rt-light" style={{ ["--rt-accent" as any]: g.color }} data-testid="roadside-running">
    <header className="rt-head">{back}<span className="rt-eyebrow">{story ? story.place : g.title}</span></header>
    <RoadMap fix={fix} heading={heading} trail={trail} pins={pins} storyPins={storyPins} />
    <p className={`rs-line ${speaking ? "rs-talking" : ""}`} aria-live="polite">{speaking && <span className="rt-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}{line}</p>
    {note && <p className="rt-note">{note}</p>}
    <nav className="rt-controls" aria-label="Tour controls">
      <button type="button" className={`rt-ctl ${paused ? "rt-ctl-main" : ""}`} onClick={togglePause}>{paused ? "Resume" : "Pause"}</button>
      <button type="button" className="rt-ctl" disabled={!story} onClick={() => story && void read(story)}>Repeat</button>
      <button type="button" className="rt-ctl" disabled={!story || !fix} onClick={() => story && void tell({ more: story })}>Tell me more</button>
      <button type="button" className="rt-ctl rt-ctl-ok" disabled={!fix} onClick={() => void tell({})}>Next story</button>
    </nav>
    {story && <section className="rt-card rs-story" aria-label="The story">
      <p className="rt-kind">{THEME_NAME[story.theme]}</p>
      <h2 className="rt-story-title">{story.title}</h2>
      <p className="rt-story">{story.text}</p>
      <ul className="rt-sources" aria-label="Sources">{story.sources.map((s) => <li key={s.title + s.url}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}<span>{s.kind === "wikipedia" ? "Wikipedia" : "News"}</span></li>)}</ul>
    </section>}
    {told.length > 1 && <details className="rt-card rt-told"><summary>Earlier on this drive ({told.length - 1})</summary>
      <ul>{told.slice(0, -1).reverse().map((s, i) => <li key={i}><b>{s.title}</b><span>{s.place} · {THEME_NAME[s.theme]}</span></li>)}</ul></details>}
  </div>;
}
