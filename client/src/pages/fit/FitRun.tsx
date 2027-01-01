// Cooked outdoors: GPS run, walk and hike tracking on a live dark map, splits and pace, your route
// history, and a trail finder covering every trail mapped in OpenStreetMap (all over the US), by your
// location or any place you search. Maps: Leaflet with CARTO's dark tiles (© OpenStreetMap contributors).
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Flag, Footprints, LocateFixed, MapPin, Mountain, Pause, Play, Route, Search, Square, Trophy } from "lucide-react";
import type { FitData } from "@shared/fit";
import { uid } from "@shared/fit";
import { MILE, TRAIL_KM, trailCell, acceptFix, distLabel, haversine, pace, parseGeometry, parseTrails, runCalories, shrinkPath, splits, type LatLng, type Run, type RunKind, type Trail } from "@shared/fitRun";
import { useAuth } from "@/context/AuthContext";
import { fitApi } from "./fitStore";
import { sayAI } from "@/lib/aiVoice";
import { saveToHealth } from "./fitNative";
import type { Update } from "./fitStore";
import { latestKg } from "./FitFood";
import { Btn, C, Card, Chips, FitTitleCtx, Layer, Sheet, Title, display, fmtDur, font, inputCls, inputStyle, resolvedTheme, accentNow } from "./fitUi";
import { RunningIos } from "./RunningIos";
import { addBaseMap, loadLeaflet as loadAppLeaflet } from "@/lib/baseMap";

// ——— Leaflet, loaded once from cdnjs ————————————————————————————————————————————————————————————
let leaflet: Promise<any> | null = null;
/** Leaflet from the app's own files (no code from the internet in the iPhone app), kept on window for the effects. */
function loadLeaflet(): Promise<any> {
  if ((window as any).L) return Promise.resolve((window as any).L);
  leaflet ??= loadAppLeaflet().then((L) => { (window as any).L = L; return L; }).catch(() => { leaflet = null; throw new Error("The map couldn't load. Check your connection."); });
  return leaflet;
}

/** A dark map with an optional live route, trail lines and a "you are here" dot. */
export function MapView({ path = [], lines = [], here, follow = false, className = "h-64", fit }: { path?: LatLng[]; lines?: LatLng[][]; here?: LatLng; follow?: boolean; className?: string; fit?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layers = useRef<{ route?: any; trail?: any; dot?: any }>({});
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    loadLeaflet().then((L) => {
      if (!live || !box.current || map.current) return;
      map.current = L.map(box.current, { zoomControl: false, attributionControl: true }).setView(here ?? path[0] ?? lines[0]?.[0] ?? [39.5, -98.35], here || path.length || lines.length ? 15 : 4);
      void addBaseMap(map.current, resolvedTheme() === "light" ? "light" : "dark");
      setTimeout(() => map.current?.invalidateSize(), 50);
    }).catch((e) => live && setErr(e.message));
    return () => { live = false; try { map.current?.remove(); } catch { /* gone */ } map.current = null; layers.current = {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const L = (window as any).L, m = map.current; if (!L || !m) return;
    const l = layers.current;
    l.trail?.remove(); l.trail = lines.length ? L.polyline(lines, { color: "#b9c0c8", weight: 5, opacity: 0.55, dashArray: "6 8" }).addTo(m) : undefined;
    // A finished route draws itself in (fit-route); a live one just grows as you move.
    l.route?.remove(); l.route = path.length > 1 ? L.polyline(path, { color: accentNow(), weight: 5, opacity: 0.95, ...(fit ? { className: "fit-route" } : {}) }).addTo(m) : undefined;
    l.dot?.remove(); const at = here ?? path[path.length - 1];
    l.dot = at ? L.circleMarker(at, { radius: 8, color: "#fff", weight: 3, fillColor: accentNow(), fillOpacity: 1 }).addTo(m) : undefined;
    if (fit && (l.trail || l.route)) { try { m.fitBounds((l.route ?? l.trail).getBounds(), { padding: [24, 24] }); } catch { /* empty */ } }
    else if (follow && at) m.setView(at, Math.max(m.getZoom(), 16), { animate: true });
  }, [path, lines, here, follow, fit]);
  return <div className={`relative overflow-hidden rounded-[14px] ${className}`} style={{ background: C.card2 }}>
    <div ref={box} className="absolute inset-0" />
    {err && <p className="absolute inset-0 grid place-items-center px-4 text-center text-[14px]" style={{ color: C.dim }}>{err}</p>}
  </div>;
}

export const unitOf = (d: FitData): "mi" | "km" => (d.profile.units === "kg" ? "km" : "mi");
export const KIND_LABEL: Record<RunKind, string> = { run: "Run", walk: "Walk", hike: "Hike" };

// ——— The tracker ——————————————————————————————————————————————————————————————————————————————————
export function RunTracker({ data, update, onClose, say, trail }: { data: FitData; update: Update; onClose: () => void; say: (m: string) => void; trail?: { name: string; lines: LatLng[][] } }) {
  const unit = unitOf(data);
  const [kind, setKind] = useState<RunKind>(trail ? "hike" : "run");
  const [state, setState] = useState<"ready" | "running" | "paused" | "done">("ready");
  const [points, setPoints] = useState<{ at: number; ll: LatLng }[]>([]);
  const [here, setHere] = useState<LatLng | undefined>();
  const [acc, setAcc] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(Date.now());
  const run = useRef({ started: 0, pausedMs: 0, pausedAt: 0 });
  const stateRef = useRef(state); stateRef.current = state;
  const meters = useMemo(() => points.reduce((t, p, i) => (i ? t + haversine(points[i - 1].ll, p.ll) : 0), 0), [points]);
  const secs = state === "ready" ? 0 : Math.max(0, ((state === "paused" || state === "done" ? run.current.pausedAt : now) - run.current.started - run.current.pausedMs) / 1000);
  const sp = useMemo(() => splits(points, unit), [points, unit]);
  const lastSplitAnnounced = useRef(0);

  // Location: watched the whole time this screen is open (so "ready" shows where you are).
  useEffect(() => {
    if (!navigator.geolocation) { setErr("This device can't share its location."); return; }
    const id = navigator.geolocation.watchPosition((pos) => {
      const ll: LatLng = [pos.coords.latitude, pos.coords.longitude];
      setHere(ll); setAcc(Math.round(pos.coords.accuracy)); setErr("");
      if (stateRef.current !== "running") return;
      setPoints((ps) => { const last = ps[ps.length - 1]; return acceptFix(last?.ll, ll, pos.coords.accuracy, last ? (pos.timestamp - last.at) / 1000 : 0) ? [...ps, { at: pos.timestamp, ll }] : ps; });
    }, (e) => setErr(e.code === 1 ? `Location is off for ${appNow()}. Turn it on in Settings → ${appNow()} → Location.` : "Looking for GPS… step outside for a clear view of the sky."), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    let lock: any = null; (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock = l; }).catch(() => {});
    return () => { navigator.geolocation.clearWatch(id); try { lock?.release?.(); } catch { /* gone */ } };
  }, []);
  useEffect(() => { if (state !== "running") return; const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, [state]);
  useEffect(() => { if (sp.length > lastSplitAnnounced.current) { lastSplitAnnounced.current = sp.length; navigator.vibrate?.([200, 80, 200]); const line = `${unit === "mi" ? "Mile" : "Kilometer"} ${sp.length}: ${fmtDur(sp[sp.length - 1])}`; say(line); void sayAI(`${unit === "mi" ? "Mile" : "Kilometer"} ${sp.length}. Split ${Math.floor(sp[sp.length - 1] / 60)} minutes ${sp[sp.length - 1] % 60} seconds.`, { voice: "troy" }).catch(() => {}); } }, [sp, unit, say]);

  const start = () => { run.current = { started: Date.now(), pausedMs: 0, pausedAt: 0 }; setPoints(here ? [{ at: Date.now(), ll: here }] : []); setState("running"); navigator.vibrate?.(60); };
  const pause = () => { run.current.pausedAt = Date.now(); setState("paused"); };
  const resume = () => { run.current.pausedMs += Date.now() - run.current.pausedAt; setState("running"); };
  const finish = () => { if (state === "running") run.current.pausedAt = Date.now(); setState("done"); };
  const save = () => {
    const r: Run = { id: uid(), date: new Date(run.current.started).toISOString(), kind, secs: Math.round(secs), meters: Math.round(meters), path: shrinkPath(points.map((p) => p.ll)), ...(trail ? { trail: trail.name } : {}) };
    update((d) => ({ ...d, runs: [...(d.runs ?? []), r].slice(-300), workouts: [...d.workouts, { id: r.id, date: r.date, name: `${trail ? trail.name : `Outdoor ${KIND_LABEL[kind].toLowerCase()}`} · ${distLabel(r.meters, unit)} ${unit}`, programId: "outdoor", dayId: r.id, secs: r.secs, exercises: [] }] }));
    const started = new Date(run.current.started), ended = new Date(run.current.started + r.secs * 1000);
    saveToHealth("distance", r.meters, started, ended); saveToHealth("calories", runCalories(kind, r.meters, latestKg(data)), started, ended);
    say("Saved to your history."); onClose();
  };
  const path = points.map((p) => p.ll);

  return <Layer><div className="fit-sheet fixed inset-0 z-[85] flex flex-col" style={{ background: C.bg, color: C.text, ...font }} data-testid="fit-run">
    <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(10px,var(--sat,env(safe-area-inset-top,0px)))]">
      <button type="button" onClick={() => { if (state === "ready" || window.confirm("Stop tracking? This run won't be saved.")) onClose(); }} className="h-11 rounded-full px-4 text-[15px] font-semibold" style={{ background: C.card }}>{state === "ready" ? "Close" : "Discard"}</button>
      <p className="min-w-0 flex-1 truncate text-center text-[20px]" style={display}>{trail ? trail.name : `Outdoor ${KIND_LABEL[kind]}`}</p>
      <span className="flex h-11 items-center gap-1 rounded-full px-3 text-[12px] font-semibold" style={{ background: C.card, color: acc !== null && acc <= 20 ? C.green : acc !== null && acc <= 35 ? C.orange : C.dim }}><Crosshair className="h-4 w-4" />{acc !== null ? `±${acc}m` : "GPS"}</span>
    </div>
    <div className="px-3"><MapView path={path} lines={trail?.lines} here={here} follow={state === "running"} fit={state === "done"} className="h-[42vh]" /></div>
    {err && <p className="mx-3 mt-2 rounded-[10px] px-3 py-2 text-[13px]" style={{ background: "rgba(255,59,48,.12)", color: C.red }}>{err}</p>}
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      {state === "ready" && <div className="mt-3"><Chips label="Activity" value={kind} onChange={setKind} items={(["run", "walk", "hike"] as RunKind[]).map((k) => ({ id: k, label: KIND_LABEL[k] }))} /></div>}
      <div className="mt-4 text-center">
        <p className="text-[84px] leading-none tabular-nums transition-all" style={display} data-testid="fit-run-distance">{distLabel(meters, unit)}</p>
        <p className="text-[13px] uppercase tracking-[.2em]" style={{ color: C.dim }}>{unit === "mi" ? "miles" : "kilometers"}</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {([[fmtDur(secs), "time"], [pace(secs, meters, unit), `pace /${unit}`], [String(runCalories(kind, meters, latestKg(data))), "kcal"]] as const).map(([v, l]) => <Card key={l} className="!px-1 !py-3"><p className="text-[28px] leading-none tabular-nums" style={display}>{v}</p><p className="mt-1 text-[11px] uppercase tracking-[.1em]" style={{ color: C.dim }}>{l}</p></Card>)}
      </div>
      {sp.length > 0 && <><Title>Splits</Title><Card className="!p-2">{sp.map((s, i) => <div key={i} className="flex items-center justify-between px-2 py-1.5 text-[15px]" style={i ? { borderTop: `1px solid ${C.line}` } : undefined}><span style={{ color: C.dim }}>{unit === "mi" ? "Mile" : "Km"} {i + 1}</span><span className="tabular-nums" style={display}>{fmtDur(s)}</span></div>)}</Card></>}
      {state === "done" && <div className="mt-5 space-y-2">
        <Btn className="w-full" onClick={save} disabled={meters < 20} testId="fit-run-save"><Trophy className="h-5 w-5" />Save {KIND_LABEL[kind].toLowerCase()}</Btn>
        {meters < 20 && <p className="text-center text-[13px]" style={{ color: C.dim }}>Too short to save.</p>}
        <Btn kind="soft" className="w-full" onClick={resume}>Keep going</Btn>
      </div>}
      <p className="mt-6 text-center text-[11px] leading-relaxed" style={{ color: C.dim }}>Keep Cooked open with the screen on while you track. Maps © OpenStreetMap contributors © CARTO.</p>
    </div>
    {state !== "done" && <div className="flex shrink-0 items-center justify-center gap-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-2">
      {state === "ready" && <button type="button" onClick={start} disabled={!here} className="fit-pop grid h-24 w-24 place-items-center rounded-full text-[26px] shadow-[0_12px_36px_rgba(var(--fit-accent-rgb),.45)] active:scale-95 disabled:opacity-40" style={{ ...display, background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-run-start">Go</button>}
      {state === "running" && <button type="button" onClick={pause} aria-label="Pause" className="grid h-20 w-20 place-items-center rounded-full" style={{ background: C.card2 }}><Pause className="h-9 w-9" fill="currentColor" /></button>}
      {state === "paused" && <><button type="button" onClick={resume} aria-label="Resume" className="grid h-20 w-20 place-items-center rounded-full" style={{ background: C.lime, color: "var(--fit-on-accent)" }}><Play className="ml-1 h-9 w-9" fill="currentColor" /></button>
        <button type="button" onClick={finish} aria-label="Finish" className="grid h-20 w-20 place-items-center rounded-full" style={{ background: C.red }} data-testid="fit-run-finish"><Square className="h-8 w-8" fill="currentColor" /></button></>}
    </div>}
  </div></Layer>;
}

// ——— Trails ————————————————————————————————————————————————————————————————————————————————————————
// Trails and place search go through Arise's server (server/fit.ts), which asks OpenStreetMap for us.
// To feel instant: the last place you were is remembered, trails for an area are kept on the phone for a
// week (and fetched once for the widest radius, so changing the distance only filters), and the Run tab
// starts fetching trails in the background before Trails is even opened.
const trailApi = (token: string | null, path: string) => fitApi<any>(token, path).catch((e: Error) => { throw new Error(/reach|fetch|network/i.test(e.message) ? "No connection. Check your internet and try again." : e.message); });
const LOC_KEY = "arise-fit-last-place";
const TRAIL_KEY = "arise-fit-trails:";
const store = { get: (k: string) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }, set: (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } } };
type Place = { ll: LatLng; label: string };
export const lastPlace = (): Place | null => { const p = store.get(LOC_KEY); return p && Array.isArray(p.ll) ? p : null; };
export const keepPlace = (p: Place) => store.set(LOC_KEY, p);

/** Where the phone is: a recent fix right away when there is one (up to 10 minutes old), else a quick one. */
// Inside Todo Super App the fitness pages set data-fit-duo, so name the app the person is in.
const appNow = () => (document.documentElement.dataset.fitDuo ? "Todo Super App" : "Cooked");

export function locate(): Promise<LatLng> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error("This phone can't share its location. Search for a town or park instead."));
    const done = (p: GeolocationPosition) => ok([p.coords.latitude, p.coords.longitude]);
    const app = appNow();
    const why = (e: GeolocationPositionError) => new Error(e.code === 1 ? `Location is off for ${app}. Turn it on in Settings › ${app} › Location, or search for a town or park.` : "Couldn't find your location. Search for a town or park instead.");
    navigator.geolocation.getCurrentPosition(done, (e) => {
      if (e.code === 1) return fail(why(e));
      // Timed out or no quick fix: one more try using GPS.
      navigator.geolocation.getCurrentPosition(done, (e2) => fail(why(e2)), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    }, { enableHighAccuracy: false, timeout: 6000, maximumAge: 600_000 });
  });
}

const fetching = new Map<string, Promise<any>>();
const lineCache = new Map<string, Promise<LatLng[][]>>();
/** Trails around a point: from the phone when they're less than a week old, otherwise from the server. */
export function trailsNear(token: string | null, ll: LatLng): { cached: any | null; quick: Promise<any> | null; fresh: Promise<any> } {
  const [cLat, cLng] = trailCell(ll[0], ll[1]);
  const key = TRAIL_KEY + `${cLat},${cLng}`;
  const hit = store.get(key);
  const cached = hit && Date.now() - hit.at < 7 * 864e5 ? hit.json : null;
  let fresh = fetching.get(key);
  // Nothing kept yet: a nearby-only list (20 km) is asked for at the same time as the full one, and
  // shows first because it comes back much sooner.
  let quick: Promise<any> | null = null;
  if (!fresh && !cached) quick = trailApi(token, `/trails?${new URLSearchParams({ lat: String(cLat), lng: String(cLng), km: "20" })}`);
  if (!fresh) {
    fresh = cached ? Promise.resolve(cached) : trailApi(token, `/trails?${new URLSearchParams({ lat: String(cLat), lng: String(cLng), km: String(TRAIL_KM) })}`).then((json) => { store.set(key, { at: Date.now(), json }); return json; });
    fresh.catch(() => fetching.delete(key));
    fetching.set(key, fresh);
  }
  return { cached, quick, fresh };
}
/** Started by the Run tab so Trails opens with its list already there. */
export function prewarmTrails(token: string | null) { const p = lastPlace(); if (p) trailsNear(token, p.ll).fresh.catch(() => {}); }

export function TrailFinder({ data, onClose, onGo, inline }: { data: FitData; onClose: () => void; onGo: (t: { name: string; lines: LatLng[][] }) => void; inline?: boolean }) {
  const unit = unitOf(data);
  const { token } = useAuth();
  const [from, setFrom] = useState<Place | null>(lastPlace);
  const [q, setQ] = useState("");
  // Search distance, in the person's own units (miles in the US).
  const RADII = unit === "mi" ? [5, 15, 30] : [10, 25, 50];
  const [radius, setRadius] = useState(RADII[1]);
  const [json, setJson] = useState<any | null>(() => { const p = lastPlace(); return p ? trailsNear(token, p.ll).cached : null; });
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<{ t: Trail; lines: LatLng[][] } | null>(null);
  const [diff, setDiff] = useState<"all" | "Easy" | "Moderate" | "Hard">("all");
  // Every radius comes from the same list: changing it only filters, so it's instant.
  const radiusM = (unit === "mi" ? radius * MILE : radius * 1000);
  const trails = useMemo(() => (json && from ? parseTrails(json, from.ll).filter((t) => t.away <= radiusM) : null), [json, from, radiusM]);

  const go = (p: Place) => { setFrom(p); keepPlace(p); };
  const nearMe = (quiet = false) => {
    if (!quiet) setErr("");
    setLocating(true);
    locate().then((ll) => {
      const was = from?.ll;
      // Only move the list when you've really moved (more than about a mile).
      if (!was || from?.label !== "Near you" || haversine(was, ll) > 1500) go({ ll, label: "Near you" });
      else keepPlace({ ll, label: "Near you" });
    }).catch((e) => { if (!quiet || !from) setErr(e.message); }).finally(() => setLocating(false));
  };
  const search = async () => {
    const t = q.trim(); if (t.length < 2) return;
    setErr(""); setBusy(true);
    try {
      const { place } = await trailApi(token, `/places?${new URLSearchParams({ q: t })}`);
      if (!place) { setErr(`Couldn't find "${t}". Try a town, park or zip code.`); return; }
      go({ ll: [place.lat, place.lng], label: place.label });
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  useEffect(() => {
    if (!from) return;
    let live = true;
    const { cached, quick, fresh } = trailsNear(token, from.ll);
    if (cached) setJson(cached); else { setJson(null); setBusy(true); quick?.then((j) => live && setJson((cur: any) => cur ?? j)).catch(() => {}); }
    fresh.then((j) => live && setJson(j)).catch((e) => live && !cached && setErr(e.message)).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [from, token]);
  // Opens on the last place right away, and checks where you are now in the background.
  useEffect(() => { nearMe(!!lastPlace()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A trail opens at once; its line draws on the map as soon as it arrives (fetching starts the
  // moment a finger touches the row).
  const lineOf = (t: Trail) => { const k = `${t.type}${t.id}`; let p = lineCache.get(k); if (!p) { p = trailApi(token, `/trail?${new URLSearchParams({ type: t.type, id: String(t.id) })}`).then(parseGeometry); p.catch(() => lineCache.delete(k)); lineCache.set(k, p); } return p; };
  const openTrail = (t: Trail) => {
    setErr(""); setOpen({ t, lines: [] });
    lineOf(t).then((lines) => setOpen((o) => (o && o.t.id === t.id ? { t, lines } : o))).catch((e: any) => setErr(e.message));
  };
  const shown = (trails ?? []).filter((t) => diff === "all" || t.difficulty === diff);
  const awayLabel = (m: number) => `${(m / (unit === "mi" ? MILE : 1000)).toFixed(1)} ${unit} away`;

  if (open) {
    const km = open.t.km ?? open.lines.reduce((t, l) => t + l.reduce((s, p, i) => (i ? s + haversine(l[i - 1], p) : 0), 0), 0) / 1000;
    return <Sheet title={open.t.name} onClose={() => setOpen(null)} testId="fit-trail">
      <MapView lines={open.lines} fit className="mt-1 h-72" />
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {([[(unit === "mi" ? km / 1.609 : km).toFixed(1), unit], [open.t.difficulty ?? "—", "difficulty"], [open.t.surface ?? "trail", "surface"]] as const).map(([v, l]) => <Card key={l} className="!px-1 !py-3"><p className="truncate text-[22px] capitalize leading-none" style={display}>{v}</p><p className="mt-1 text-[11px] uppercase tracking-[.1em]" style={{ color: C.dim }}>{l}</p></Card>)}
      </div>
      <p className="mt-2 px-1 text-[13px]" style={{ color: C.dim }}>{awayLabel(open.t.away)} · {open.t.kind.replace("_", " ")}</p>
      <Btn className="mt-4 w-full" disabled={!open.lines.length} onClick={() => onGo({ name: open.t.name, lines: open.lines })} testId="fit-trail-go"><Footprints className="h-5 w-5" />Track this trail</Btn>
      <p className="mt-4 text-[11px] leading-relaxed" style={{ color: C.dim }}>Trail data © OpenStreetMap contributors (ODbL). Check conditions, closures and the weather before you go.</p>
    </Sheet>;
  }
  return <Sheet title="Trails" onClose={onClose} testId="fit-trails" inline={inline}>
    <form onSubmit={(e) => { e.preventDefault(); void search(); }} className="mt-1 flex gap-2">
      <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: C.dim }} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Town, park or zip code" className={`${inputCls} pl-10`} style={inputStyle} data-testid="fit-trail-search" /></div>
      <Btn type="submit" kind="soft">Find</Btn>
      <Btn kind="soft" onClick={() => nearMe()} className="!px-3" testId="fit-trail-gps"><LocateFixed className={`h-5 w-5 ${locating ? "animate-pulse" : ""}`} style={{ color: locating ? C.lime : undefined }} /></Btn>
    </form>
    <div className="mt-3 flex items-center justify-between gap-2">
      <p className="flex min-w-0 items-center gap-1.5 truncate text-[14px]" style={{ color: C.steel }}><MapPin className="h-4 w-4 shrink-0" style={{ color: C.lime }} />{locating && !from ? "Finding you…" : from?.label ?? "Tap the target to use your location"}{locating && from ? " · updating" : ""}</p>
      <div className="flex shrink-0 gap-1">{RADII.map((r) => <button key={r} type="button" onClick={() => setRadius(r)} aria-pressed={radius === r} className="h-9 rounded-[8px] px-2.5 text-[13px] font-semibold" style={radius === r ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card }}>{r} {unit}</button>)}</div>
    </div>
    <div className="mt-2"><Chips label="Difficulty" value={diff} onChange={setDiff} items={[{ id: "all", label: "All trails" }, { id: "Easy", label: "Easy" }, { id: "Moderate", label: "Moderate" }, { id: "Hard", label: "Hard" }]} /></div>
    {err && <p className="mt-3 rounded-[10px] px-3 py-2 text-[13px]" style={{ background: "rgba(255,59,48,.12)", color: C.red }}>{err}</p>}
    {busy && !trails && <div className="mt-3 space-y-2" aria-label="Loading trails">{[0, 1, 2, 3].map((k) => <div key={k} className="h-[68px] animate-pulse rounded-[12px]" style={{ background: C.card }} />)}</div>}
    {trails && <p className="mb-2 mt-3 text-[12px]" style={{ color: C.dim }}>{shown.length} trails within {radius} {unit}</p>}
    <ul className="space-y-2">{shown.slice(0, 100).map((t) => <li key={`${t.type}${t.id}`}><button type="button" onPointerDown={() => { lineOf(t).catch(() => {}); }} onClick={() => openTrail(t)} className="flex w-full items-center gap-3 rounded-[12px] p-3 text-left active:scale-[.99]" style={{ background: C.card }} data-testid={`fit-trail-${t.id}`}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px]" style={{ background: C.card2, color: t.difficulty === "Hard" || t.difficulty === "Expert" ? C.red : t.difficulty === "Moderate" ? C.orange : C.lime }}><Mountain className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-[18px] leading-tight" style={display}>{t.name}</span><span className="block truncate text-[12px] capitalize" style={{ color: C.dim }}>{awayLabel(t.away)}{t.km ? ` · ${(unit === "mi" ? t.km / 1.609 : t.km).toFixed(1)} ${unit}` : ""}{t.difficulty ? ` · ${t.difficulty}` : ""}</span></span>
    </button></li>)}</ul>
    {trails && !shown.length && <p className="mt-6 text-center text-[14px]" style={{ color: C.dim }}>No mapped trails here. Try a bigger radius or another place.</p>}
    <p className="mt-6 text-[11px]" style={{ color: C.dim }}>Trail data © OpenStreetMap contributors. Search by Nominatim.</p>
  </Sheet>;
}

// ——— Outdoor hub: start a run, your totals and route history ——————————————————————————————————————
export function OutdoorHub(props: { data: FitData; update: Update; onClose: () => void; say: (m: string) => void; inline?: boolean }) {
  // Running & Trails on its own in a hub is layout B (RunningIos.tsx, the owner's pick, Jan 1, 2027).
  const title = useContext(FitTitleCtx);
  if (props.inline && title === "Running & Trails") return <RunningIos data={props.data} update={props.update} say={props.say} />;
  return <OutdoorSheet {...props} />;
}

function OutdoorSheet({ data, update, onClose, say, inline }: { data: FitData; update: Update; onClose: () => void; say: (m: string) => void; inline?: boolean }) {
  const unit = unitOf(data);
  const { token } = useAuth();
  // Start loading trails near the last place now, so Trails opens with its list already there.
  useEffect(() => { prewarmTrails(token); }, [token]);
  const [tracking, setTracking] = useState<null | { trail?: { name: string; lines: LatLng[][] } }>(null);
  const [trails, setTrails] = useState(false);
  const [view, setView] = useState<Run | null>(null);
  const runs = [...(data.runs ?? [])].reverse();
  const weekAgo = Date.now() - 7 * 864e5;
  const week = runs.filter((r) => Date.parse(r.date) >= weekAgo);
  const best = (m: number) => runs.filter((r) => r.meters >= m && r.kind === "run").map((r) => (r.secs / r.meters) * m).sort((a, b) => a - b)[0];
  return <Sheet title={inline ? "Outdoor run" : "Outdoor"} onClose={onClose} testId="fit-outdoor" inline={inline}>
    <div className="mt-1 grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setTracking({})} className="fit-in fit-shine flex min-h-[110px] flex-col justify-end rounded-[14px] p-4 text-left active:scale-[.98]" style={{ background: "linear-gradient(150deg, var(--fit-accent), var(--fit-accent-deep))", color: "var(--fit-on-accent)" }} data-testid="fit-outdoor-start"><Route className="h-7 w-7" /><span className="mt-2 text-[26px] leading-none" style={display}>Start run</span><span className="text-[12px] font-semibold">GPS · live map</span></button>
      <button type="button" onClick={() => setTrails(true)} className="fit-in flex min-h-[110px] flex-col justify-end rounded-[14px] p-4 text-left active:scale-[.98]" style={{ background: C.card2, animationDelay: ".08s" }} data-testid="fit-outdoor-trails"><Mountain className="h-7 w-7" style={{ color: C.lime }} /><span className="mt-2 text-[26px] leading-none" style={display}>Trails</span><span className="text-[12px]" style={{ color: C.dim }}>Every US trail near you</span></button>
    </div>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
      {([[distLabel(week.reduce((t, r) => t + r.meters, 0), unit), `${unit} this week`], [best(unit === "mi" ? MILE : 1000) ? fmtDur(best(unit === "mi" ? MILE : 1000)!) : "—", `best ${unit}`], [best(5000) ? fmtDur(best(5000)!) : "—", "best 5K"]] as const).map(([v, l]) => <Card key={l} className="!px-1 !py-3"><p className="text-[24px] leading-none tabular-nums" style={display}>{v}</p><p className="mt-1 text-[11px] uppercase tracking-[.08em]" style={{ color: C.dim }}>{l}</p></Card>)}
    </div>
    <Title>History</Title>
    {runs.length ? <div className="space-y-2">{runs.slice(0, 40).map((r) => <Card key={r.id} onClick={() => setView(r)} className="!p-3">
      <div className="flex items-center gap-3"><Flag className="h-5 w-5 shrink-0" style={{ color: C.lime }} />
        <div className="min-w-0 flex-1"><p className="truncate text-[18px] leading-tight" style={display}>{r.trail ?? KIND_LABEL[r.kind]} · {distLabel(r.meters, unit)} {unit}</p><p className="text-[12px]" style={{ color: C.dim }}>{new Date(r.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {fmtDur(r.secs)} · {pace(r.secs, r.meters, unit)}/{unit}</p></div></div>
    </Card>)}</div> : <p className="px-1 text-[14px]" style={{ color: C.dim }}>Your runs, walks and hikes show up here with their maps.</p>}
    {view && <Sheet title={`${view.trail ?? KIND_LABEL[view.kind]} · ${distLabel(view.meters, unit)} ${unit}`} onClose={() => setView(null)}>
      <MapView path={view.path} fit className="mt-1 h-72" />
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">{([[fmtDur(view.secs), "time"], [pace(view.secs, view.meters, unit), `pace /${unit}`], [String(runCalories(view.kind, view.meters, latestKg(data))), "kcal"]] as const).map(([v, l]) => <Card key={l} className="!px-1 !py-3"><p className="text-[24px] leading-none tabular-nums" style={display}>{v}</p><p className="mt-1 text-[11px] uppercase tracking-[.1em]" style={{ color: C.dim }}>{l}</p></Card>)}</div>
      <button type="button" onClick={() => { if (window.confirm("Delete this from your history?")) { update((d) => ({ ...d, runs: (d.runs ?? []).filter((x) => x.id !== view.id), workouts: d.workouts.filter((w) => w.id !== view.id) })); setView(null); } }} className="mt-6 h-12 w-full text-[15px] font-semibold" style={{ color: C.red }}>Delete</button>
    </Sheet>}
    {trails && <TrailFinder data={data} onClose={() => setTrails(false)} onGo={(t) => { setTrails(false); setTracking({ trail: t }); }} />}
    {tracking && <RunTracker data={data} update={update} trail={tracking.trail} say={say} onClose={() => setTracking(null)} />}
  </Sheet>;
}
