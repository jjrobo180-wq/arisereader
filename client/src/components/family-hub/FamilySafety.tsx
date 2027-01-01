// Family Safety (FamilyHub and LifeHub section "safety", WorkHub tab "safety"; shared/familySafety.ts): where the
// family is, arrival and departure alerts for saved places, driving reports and SOS. Everything is the family's
// FamilyHub family, kept on the server (server/familySafety.ts); each person turns sharing on for themselves.
// Colors come from familySafety.css, so it looks right in light, night and a hub's own look.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Bell, Car, CheckCircle2, ChevronRight, Copy, HeartPulse, Home, Loader2, Map as MapIcon, MapPin, Minus, Navigation, Phone, Plus, RefreshCw, Send, Settings2, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
import { IosAvatar, IosCard, IosEmpty, IosGroup, IosHeader, IosHero, IosPage, IosRow, IosSheet, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp, webOrigin } from "@/lib/nativeApp";
import {
  appleMapPicture, currentFix, hasBackgroundLocation, nativeLocationStatus, openLocationSettings, startNativeSharing, stopNativeSharing, updateNativePlaces, watchWebLocation,
  type NativeLocationStatus,
} from "@/lib/familySafetyLocation";
import {
  distanceM, inviteMessage, mapsLink, miles, mph, sayAgo, sayDistance,
  type SafetyDrive, type SafetyEvent, type SafetyFix, type SafetyPlace, type SafetySos,
} from "@shared/familySafety";
import { thin, type AlertSchedule, type CrashCheck, type EmergencyInfo, type SafetyTrip, type TrailPoint } from "@shared/familySafetyPlus";
import "./familySafety.css";

type Member = { id: number; name: string; me: boolean; sharing: boolean; fix: SafetyFix | null; inside: string[]; driving: boolean; sos: SafetySos | null; drives: SafetyDrive[]; shareDrives: boolean;
  trail?: TrailPoint[]; trip?: SafetyTrip | null; crash?: CrashCheck | null; info?: EmergencyInfo | null };
type Settings = { sharing: boolean; shareDrives: boolean; alerts: boolean; linkVisible?: boolean; schedule?: AlertSchedule; info?: EmergencyInfo | null };
type Guest = { id: string; name: string; by: number; mine: boolean; sharing: boolean; fix: SafetyFix | null; created: number; ended?: boolean; endsAt?: number; untilName?: string };
type View = { family: { name: string }; solo?: boolean; me: number; members: Member[]; guests: Guest[]; places: SafetyPlace[]; events: SafetyEvent[]; settings: Settings; speedMph?: number; now: number };
/** One row of people: someone in the family, or someone added by link. */
type Person = { key: string; name: string; me: boolean; color: string; sharing: boolean; fix: SafetyFix | null; member?: Member; guest?: Guest };

const COLORS = ["#0f766e", "#7c3aed", "#e11d48", "#ea580c", "#2563eb", "#ca8a04", "#16a34a", "#db2777"];
export const FLS_ACCENT = { day: "#0F766E", night: "#30D158", onNight: "#000000" };
const colorOf = (members: Member[], id: number) => COLORS[Math.max(0, members.findIndex((m) => m.id === id)) % COLORS.length];

function useSafetyApi() {
  const { token } = useAuth();
  const call = useCallback(async <T,>(path: string, init?: { method?: string; body?: unknown }): Promise<T> => {
    const res = await fetch(`${API_BASE}/api/family-safety${path}`, { method: init?.method || "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: init?.body !== undefined ? JSON.stringify(init.body) : undefined });
    const b = await res.json().catch(() => null);
    if (!res.ok) { const e: any = new Error(b?.message || "Family Safety can't be reached right now."); e.status = res.status; e.code = b?.code; throw e; }
    return b as T;
  }, [token]);
  return { call, token };
}

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="fs-switch" onClick={() => onChange(!on)} />;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="fs-sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label={title} className="fs-card fs-sheet">
      <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-black">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="fs-btn fs-ghost !min-h-10 !w-10 !rounded-full !p-0"><X size={18} /></button></div>
      {children}
    </div>
  </div>;
}

/** Where a person is, said plainly: "At Home", "Driving", "2.3 mi away". */
function whereWords(m: Member, places: SafetyPlace[], from: SafetyFix | null): string {
  if (!m.sharing) return "Not sharing their location";
  if (!m.fix) return "Sharing is on; waiting for their phone";
  if (m.driving) return "Driving";
  const at = places.find((p) => m.inside.includes(p.id));
  if (at) return `At ${at.name}`;
  if (m.me) return "You";
  if (from) return `${sayDistance(distanceM(from, m.fix))} away`;
  return "Location shared";
}

type Pin = { id: string; name: string; color: string; lat: number; lng: number; me?: boolean };

/** It opens at once with what it showed last time, then updates (the owner, Dec 29, 2026: "it takes a while to load"). */
const viewCacheKey = (id: unknown) => `arise-safety-view-v1-${String(id ?? "")}`;
const MAP_CACHE = "arise-safety-map-v1";
function readCachedView(id: unknown): View | null {
  try { const v = JSON.parse(localStorage.getItem(viewCacheKey(id)) || "null"); return v && Array.isArray(v.members) && v.settings ? { ...v, guests: Array.isArray(v.guests) ? v.guests : [] } : null; } catch { return null; }
}
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };

/** Web map tiles' math (Web Mercator, 256-pixel tiles). */
const TILE = 256;
function project(lat: number, lng: number, z: number) {
  const n = TILE * 2 ** z, sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n };
}

/** A real map with everyone sharing on it (the owner, Dec 29, 2026: "the map isn't real"). In the iPhone app it's
 *  Apple Maps (native/arise-location snapshot); on the website, OpenStreetMap's map. Tap a person to get directions. */
/** `full`: edge to edge under the hub's banner, no corners, with its own buttons over it (layout D), and the last map
 *  kept for the next time it opens. */
function SafetyMap({ pins, places, trail = [], height, full = false }: { pins: Pin[]; places: SafetyPlace[]; trail?: TrailPoint[]; height?: number; full?: boolean }) {
  const cached = !height || full;
  const box = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [apple, setApple] = useState<{ image: string; points: { x: number; y: number }[]; key: string } | null>(() => { if (!cached) return null; try { const m = JSON.parse(localStorage.getItem(MAP_CACHE) || "null"); return m && typeof m.image === "string" && Array.isArray(m.points) ? m : null; } catch { return null; } });
  const [appleFailed, setAppleFailed] = useState(false);
  const H = height ?? 300;
  const line = useMemo(() => thin(trail, 40), [trail]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el); setW(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const all = useMemo(() => [...pins.map((p) => ({ lat: p.lat, lng: p.lng })), ...places.map((p) => ({ lat: p.lat, lng: p.lng })), ...line.map((p) => ({ lat: p.lat, lng: p.lng }))], [pins, places, line]);
  const path = (xy: { x: number; y: number }[]) => xy.length > 1 ? <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden><polyline points={xy.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke="var(--fs-accent)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} /></svg> : null;
  const at = pins.length + places.length;
  const key = `${w}|${all.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";")}`;
  useEffect(() => {
    if (!w || !all.length || !hasBackgroundLocation() || appleFailed) return;
    let live = true;
    const dark = !!box.current?.closest(".todo-night, .hub-night") || document.body.classList.contains("todo-night") || document.body.classList.contains("hub-night");
    if (apple?.key === key) return;
    void appleMapPicture(w, H, all, dark).then((r) => { if (!live) return; if (r) { setApple({ ...r, key }); if (cached && pins.length > 1) keep(MAP_CACHE, { ...r, key }); } else setAppleFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, appleFailed]);

  const dot = (p: Pin, x: number, y: number) => <a key={p.id} href={mapsLink(p.lat, p.lng, p.me ? "You" : p.name)} target="_blank" rel="noreferrer" className="fs-map-pin" style={{ left: x, top: y }} aria-label={`Directions to ${p.name}`}>
    <span className="fs-map-dot" style={{ background: p.color }}>{p.name.trim().charAt(0).toUpperCase()}</span><span className="fs-map-tag">{p.me ? "You" : p.name.split(" ")[0]}</span>
  </a>;
  const placeDot = (p: SafetyPlace, x: number, y: number) => <span key={`pl-${p.id}`} className="fs-map-place" style={{ left: x, top: y }} title={p.name}><Home size={11} /></span>;

  let body: ReactNode = null;
  // The last picture shows until the new one is ready (same people and places, so every dot has its spot).
  if (w && apple && apple.points.length === all.length && hasBackgroundLocation() && !appleFailed) {
    body = <>
      <img src={apple.image} alt="Map" className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} />
      {path(apple.points.slice(at))}
      {places.map((p, i) => placeDot(p, apple.points[pins.length + i].x, apple.points[pins.length + i].y))}
      {pins.map((p, i) => dot(p, apple.points[i].x, apple.points[i].y))}
    </>;
  } else if (w && (!hasBackgroundLocation() || appleFailed)) {
    // Fit everyone: the closest zoom where all of them fit with room around the edges.
    let z = 15;
    if (all.length > 1) for (z = 17; z > 2; z--) {
      const ps = all.map((p) => project(p.lat, p.lng, z));
      const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
      if (Math.max(...xs) - Math.min(...xs) < w * 0.75 && Math.max(...ys) - Math.min(...ys) < H * 0.7) break;
    }
    z = Math.max(2, Math.min(18, z + zoom));
    const ps = all.map((p) => project(p.lat, p.lng, z));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const left = cx - w / 2, top = cy - H / 2, n = 2 ** z;
    const tiles: ReactNode[] = [];
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++) for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + H) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      tiles.push(<img key={`${z}-${tx}-${ty}`} alt="" draggable={false} referrerPolicy="no-referrer" className="absolute max-w-none select-none" style={{ left: tx * TILE - left, top: ty * TILE - top, width: TILE, height: TILE }}
        src={`https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`} />);
    }
    body = <>
      {tiles}
      {path(ps.slice(at).map((q) => ({ x: q.x - left, y: q.y - top })))}
      {places.map((p, i) => placeDot(p, ps[pins.length + i].x - left, ps[pins.length + i].y - top))}
      {pins.map((p, i) => dot(p, ps[i].x - left, ps[i].y - top))}
      {!full && <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button type="button" className="fs-map-zoom" aria-label="Zoom in" onClick={() => setZoom((v) => Math.min(6, v + 1))}><Plus size={18} /></button>
        <button type="button" className="fs-map-zoom" aria-label="Zoom out" onClick={() => setZoom((v) => Math.max(-8, v - 1))}><Minus size={18} /></button>
      </div>}
      <a className="fs-map-credit" style={full ? { bottom: 36 } : undefined} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </>;
  } else body = <div className="grid h-full place-items-center"><Loader2 className="animate-spin fs-muted" /></div>;
  return <div ref={box} className={`fs-map relative w-full overflow-hidden ${full ? "" : "rounded-[1.1rem]"}`} style={{ height: H }} data-testid="safety-map">{body}</div>;
}

/** `inHub`: WorkHub already shows the plugin's name over its tab, so only the family's name is shown here. */
export default function FamilySafety({ say, inHub = false }: { say: (message: string) => void; inHub?: boolean }) {
  const { call, token } = useSafetyApi();
  const { user } = useAuth() as { user?: { id?: number; name?: string; username?: string; email?: string } | null };
  const [view, setView] = useState<View | null>(() => readCachedView(user?.id));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [native, setNative] = useState<NativeLocationStatus | null>(null);
  const [explain, setExplain] = useState(false);
  const [sheet, setSheet] = useState<null | "add" | "places" | "drives" | "sos" | "settings">(() => { try { const t = new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab"); return t === "sos" ? t : null; } catch { return null; } });
  const [addPlace, setAddPlace] = useState<null | { name: string; lat?: number; lng?: number; radius: number; from?: string }>(null);
  const [webError, setWebError] = useState("");
  const [guestMenu, setGuestMenu] = useState<Guest | null>(null);
  const [personOpen, setPersonOpen] = useState<number | null>(null);
  const [tripOpen, setTripOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  // Layout D (the owner's pick, Dec 31, 2026): the map on top, People, Places, Drives and Me in the sheet under it.
  const [tab, setTab] = useState<"people" | "places" | "drives" | "me">(() => { try { const t = new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab"); return t === "places" || t === "drives" ? t : "people"; } catch { return "people"; } });
  const [focus, setFocus] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const v = await call<View>(""); if (!v || !Array.isArray(v.members) || !v.settings) throw new Error("Family Safety can't be reached right now."); const next = { ...v, guests: Array.isArray(v.guests) ? v.guests : [] }; setView(next); keep(viewCacheKey(user?.id), next); setError(null); }
    catch (e: any) { setError(e.message); }
  }, [call, user?.id]);
  useEffect(() => { void load(); const t = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000); return () => window.clearInterval(t); }, [load]);
  useEffect(() => { if (hasBackgroundLocation()) void nativeLocationStatus().then(setNative); }, []);

  const settings = view?.settings;
  const places = view?.places ?? [];
  const placeList = useMemo(() => places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, radius: p.radius })), [places]);

  // Sharing is on: the iPhone app sends from the phone (also while closed); the website sends while this is open.
  const placesKey = JSON.stringify(placeList);
  useEffect(() => {
    if (!settings?.sharing || !token) return;
    if (hasBackgroundLocation()) {
      void startNativeSharing(token, placeList).then(setNative).catch(() => setWebError("Your phone couldn't start sharing. Open Family Safety again to try."));
      return;
    }
    setWebError("");
    return watchWebLocation(token, setWebError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.sharing, token]);
  useEffect(() => { if (settings?.sharing) void updateNativePlaces(placeList); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [placesKey]);
  // Coming back from the Settings app: the permission may have changed.
  useEffect(() => { const f = () => { if (document.visibilityState === "visible" && hasBackgroundLocation()) void nativeLocationStatus().then(setNative); }; document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);

  const save = async (patch: Partial<Settings> & { schedule?: AlertSchedule }) => {
    setBusy(true);
    try {
      const r = await call<{ settings: Settings }>("/settings", { method: "POST", body: patch });
      setView((v) => (v ? { ...v, settings: r.settings } : v));
      if (patch.sharing === false) { await stopNativeSharing(); say("Location sharing is off. Nobody sees where you are now."); }
      if (patch.sharing === true) say("Location sharing is on. Your people can see where you are.");
      void load();
    } catch (e: any) { say(e.message); }
    finally { setBusy(false); }
  };

  if (error && !view) return <div className="fsafe mx-auto w-full max-w-[760px] pb-8 pt-2" data-testid="family-safety">
    <div className="fs-card p-6 text-center">
      <ShieldCheck className="mx-auto fs-accent-text" size={36} />
      <h2 className="mt-3 text-xl font-black">Family Location Sharing</h2>
      <p className="mx-auto mt-2 max-w-md text-sm fs-muted">{error}</p>
      <button type="button" className="fs-btn fs-ghost mt-4" onClick={() => void load()}><RefreshCw size={16} />Try again</button>
    </div>
  </div>;
  if (!view) return <div className="fsafe grid min-h-[40vh] place-items-center" data-testid="family-safety"><Loader2 className="animate-spin fs-muted" /></div>;

  const meMember = view.members.find((m) => m.me);
  const myFix = meMember?.fix ?? null;
  const sosNow = view.members.filter((m) => m.sos && !m.me);
  const people: Person[] = [
    ...view.members.map((m, i): Person => ({ key: `m${m.id}`, name: m.name, me: m.me, color: COLORS[i % COLORS.length], sharing: m.sharing, fix: m.fix, member: m })),
    ...view.guests.map((g, i): Person => ({ key: `g${g.id}`, name: g.name, me: false, color: COLORS[(view.members.length + i) % COLORS.length], sharing: g.sharing, fix: g.fix, guest: g })),
  ];
  const pins: Pin[] = people.filter((p) => p.sharing && p.fix).map((p) => ({ id: p.key, name: p.me ? "You" : p.name, color: p.color, lat: p.fix!.lat, lng: p.fix!.lng, me: p.me }));
  const where = (p: Person) => {
    if (p.guest?.ended) return "Link ended";
    if (p.guest && !p.guest.sharing) return `Hasn't shared yet · got your link${p.guest.endsAt ? ` · ends ${clockOf(p.guest.endsAt)}` : p.guest.untilName ? ` · ends at ${p.guest.untilName}` : ""}`;
    if (p.member) return whereWords(p.member, places, myFix);
    if (!p.fix) return "Waiting for their phone";
    const at = places.find((pl) => distanceM(pl, p.fix!) <= pl.radius);
    return at ? `At ${at.name}` : myFix ? `${sayDistance(distanceM(myFix, p.fix))} away` : "Sharing where they are";
  };
  const myName = (user?.name || user?.username || "").trim() || "Me";

  // "since 3:12 PM": when they got to the place they're at, from today's arrivals.
  const sinceAt = (m: Member) => {
    const at = places.find((p) => m.inside.includes(p.id));
    if (!at) return null;
    const e = view.events.filter((x) => x.kind === "arrive" && x.userId === m.id && x.placeId === at.id).sort((a, b) => b.at - a.at)[0];
    return e ? e.at : null;
  };
  const rowSub = (p: Person) => {
    const base = where(p).replace(/^At /, "");
    if (!p.sharing || !p.fix || p.guest?.ended) return base;
    const speed = p.member?.driving && p.fix.speed != null ? ` · ${mph(p.fix.speed * 3.6)} mph` : "";
    const since = p.member ? sinceAt(p.member) : null;
    const age = view.now - p.fix.at < 120_000 ? "Now" : sayAgo(p.fix.at, view.now);
    // A long place name leaves out "since" so the line fits, like Find My.
    return `${base}${speed}${since && base.length <= 14 ? ` · since ${clockOf(since)}` : ""} · ${age}`;
  };
  const battery = (p: Person) => (p.sharing && p.fix?.battery != null && !p.guest?.ended ? Math.round(p.fix.battery * 100) : null);
  const shown = focus ? pins.filter((p) => p.id === focus) : pins;
  const mePin = pins.find((p) => p.me);
  const sharingCount = people.filter((p) => !p.me && p.sharing && p.fix).length;
  const driving = view.members.filter((m) => m.driving && !m.me);
  const todayStart = new Date(view.now); todayStart.setHours(0, 0, 0, 0);
  const today = view.events.filter((e) => e.at >= todayStart.getTime() && (e.kind === "arrive" || e.kind === "leave")).sort((a, b) => b.at - a.at).slice(0, 12);
  const nameOf = (id: number) => { const m = view.members.find((x) => x.id === id); return m ? (m.me ? "You" : m.name) : "Someone"; };
  const tile = (Icon: typeof Home, color: string) => <IosTile color={color}><Icon size={16} /></IosTile>;

  return <IosPage accent={FLS_ACCENT} className="fsafe" testId="family-safety">
    <IosHero height={inHub ? 380 : 430}>
      {pins.length ? <SafetyMap pins={shown} places={focus ? [] : places} height={inHub ? 380 : 430} full />
        : <div className="fs-map grid h-full place-items-center p-8 text-center" style={{ color: "var(--sec)", fontSize: 15 }}><span><MapPin className="mx-auto mb-2" size={30} color="var(--a)" />Turn on sharing, or add someone, and you'll see everyone here on the map.</span></div>}
      {pins.length > 0 && <div className="fls-mapbtns">
        <button type="button" aria-label="Show everyone" aria-pressed={!focus} onClick={() => setFocus(null)} data-testid="safety-fit"><MapIcon size={20} /></button>
        <button type="button" aria-label="Show me" aria-pressed={!!focus && focus === mePin?.id} disabled={!mePin} onClick={() => setFocus(focus === mePin?.id ? null : mePin?.id ?? null)} data-testid="safety-me"><Navigation size={20} fill={focus && focus === mePin?.id ? "currentColor" : "none"} /></button>
      </div>}
    </IosHero>

    <IosSheet testId="safety-sheet">
      {sosNow.map((m) => <div key={m.id} className="fls-alert" role="alert">
        <AlertTriangle size={24} />
        <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 17 }}>SOS from {m.name}</b><div style={{ fontSize: 14, opacity: .9 }}>{sayAgo(m.sos!.at, view.now)}{m.sos!.note ? ` · "${m.sos!.note}"` : ""}</div>
          {m.info && <div style={{ fontSize: 14, marginTop: 6 }}><InfoLines info={m.info} /></div>}</div>
        {m.sos!.lat !== undefined && <a className="fls-alert-btn" href={mapsLink(m.sos!.lat!, m.sos!.lng!, m.name)} target="_blank" rel="noreferrer"><Navigation size={15} />Directions</a>}
      </div>)}
      {meMember?.crash && <div className="fls-alert" role="alert" data-testid="safety-crash">
        <AlertTriangle size={24} />
        <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 17 }}>Are you OK?</b><div style={{ fontSize: 14, opacity: .9 }}>Your phone stopped suddenly from driving speed. If you don't answer, your family gets an SOS {sayAgo(meMember.crash.at, view.now) === "just now" ? "in 2 minutes" : "soon"}.</div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" className="fls-alert-btn is-white" onClick={async () => { try { await call("/crash", { method: "POST", body: { ok: true } }); say("Glad you're OK."); void load(); } catch (e: any) { say(e.message); } }}>I'm OK</button>
            <button type="button" className="fls-alert-btn" onClick={async () => { try { await call("/crash", { method: "POST", body: { help: true } }); say("SOS sent to your family."); void load(); } catch (e: any) { say(e.message); } }}>Get Help</button>
          </div></div>
      </div>}
      <IosTabs value={tab} onChange={setTab} label="Family Location Sharing pages" tabs={[{ id: "people", label: "People", testId: "safety-tab-people" }, { id: "places", label: "Places", testId: "safety-tab-places" }, { id: "drives", label: "Drives", testId: "safety-tab-drives" }, { id: "me", label: "Me", testId: "safety-tab-me" }]} />

      {tab === "people" && <div data-testid="safety-people">
        <div style={{ padding: "14px 16px 4px" }}>
          {!inHub && <h2 style={{ fontSize: 20, fontWeight: 700 }}>Family Location Sharing</h2>}
          <p style={{ fontSize: 15, color: "var(--sec)" }}>{!view.solo ? `${view.family.name} · ` : ""}{driving.length ? `${driving[0].name.split(" ")[0]} is driving` : sharingCount ? `${sharingCount} sharing with you` : "Nobody sharing yet"}</p>
        </div>
        {!settings?.sharing && <div className="ios-stack" style={{ paddingTop: 8 }}><IosCard testId="safety-sharing">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>{tile(MapPin, "var(--a)")}<div style={{ flex: 1 }}><div style={{ fontSize: 17, fontWeight: 600 }}>Share where you are</div><div style={{ fontSize: 13, color: "var(--sec)" }}>Off. Only you can turn it on.</div></div>
            <IosSwitch on={false} disabled={busy} label="Share my location" onChange={() => setExplain(true)} /></div>
        </IosCard></div>}
        <IosGroup style={{ marginTop: 10 }}>
          {people.map((p) => { const b = battery(p);
            return <IosRow key={p.key} height={64} testId="safety-person" onClick={() => (p.guest ? setGuestMenu(p.guest) : p.member && setPersonOpen(p.member.id))}
              lead={<IosAvatar name={p.name} color={p.color} />}
              title={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{p.me ? `${p.name === "You" ? myName : p.name.split(" ")[0]} (you)` : p.name}{p.member?.sos && <span className="fls-tag is-red">SOS</span>}{p.member?.driving && <Car size={15} color="var(--a)" />}</span>}
              wrap={!!p.member?.trip} sub={p.member?.trip ? `Heading to ${p.member.trip.placeName}${p.member.trip.eta ? ` · about ${Math.max(1, Math.round((p.member.trip.eta - view.now) / 60_000))} min` : ""}${p.member.trip.lateSent ? " · late" : ""}` : rowSub(p)}
              end={b !== null ? <span style={{ color: b <= 15 ? "var(--red)" : "var(--sec)", fontSize: 13 }}>{b}%</span> : undefined} />; })}
          <IosRow onClick={() => setSheet("add")} chev={false} testId="safety-add-person" title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 10 }}><UserPlus size={20} />Add Someone</span>} />
        </IosGroup>
        <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Tap someone for today's stops and directions. Added by link? Tap them to send a new link or remove them.</p>
      </div>}

      {tab === "places" && <div data-testid="safety-places">
        <IosHeader>Places</IosHeader>
        <IosGroup>
          {places.map((pl) => { const here = view.members.filter((m) => m.inside.includes(pl.id));
            return <IosRow key={pl.id} chev={false} lead={tile(/^home$/i.test(pl.name) ? Home : MapPin, /^home$/i.test(pl.name) ? "var(--a)" : "#FF9500")} title={pl.name}
              sub={here.length ? `Here now: ${here.map((m) => (m.me ? "you" : m.name.split(" ")[0])).join(", ")}` : `Nobody here · ${sayDistance(pl.radius)} around it`}
              end={<button type="button" aria-label={`Remove ${pl.name}`} style={{ color: "var(--ter)", display: "grid", placeItems: "center", width: 32, height: 32 }} onClick={async () => {
                if (!window.confirm(`Remove ${pl.name}? Nobody gets alerts for it after that.`)) return;
                try { const r = await call<{ places: SafetyPlace[] }>("/places", { method: "POST", body: { remove: pl.id } }); setView((v) => (v ? { ...v, places: r.places } : v)); } catch (e: any) { say(e.message); }
              }}><Trash2 size={17} /></button>} />; })}
          <IosRow onClick={() => setAddPlace({ name: "", radius: 150 })} chev={false} testId="safety-add-place" title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 10 }}><Plus size={20} />Add a Place</span>} />
        </IosGroup>
        <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>{places.length ? "You get a notification when someone arrives at or leaves one of these." : "Add Home first, then school or work, to know when everyone gets there."}</p>
        {today.length > 0 && <><IosHeader>Today</IosHeader><IosGroup>{today.map((e) => <IosRow key={e.id} chev={false}
          lead={tile(e.kind === "arrive" ? MapPin : Navigation, e.kind === "arrive" ? "#34C759" : "#FF9500")}
          title={`${nameOf(e.userId)} ${e.kind === "arrive" ? "arrived at" : "left"} ${e.placeName ?? "a place"}`} end={<span style={{ fontSize: 13 }}>{clockOf(e.at)}</span>} />)}</IosGroup></>}
      </div>}

      {tab === "drives" && <div data-testid="safety-drives"><Drives view={view} /></div>}

      {tab === "me" && <div data-testid="safety-me-tab">
        <IosHeader>Sharing</IosHeader>
        <IosGroup>
          <IosRow testId="safety-sharing" lead={tile(MapPin, "var(--a)")} title="Share My Location"
            sub={settings?.sharing ? (hasBackgroundLocation() ? (native?.permission === "always" ? "Your people see you, also while the app is closed" : "Your people see you while the app is open") : "Your people see you while this page is open") : "Off. Only you can turn it on."}
            end={<IosSwitch on={!!settings?.sharing} disabled={busy} label="Share my location" onChange={(v) => (v ? setExplain(true) : void save({ sharing: false }))} />} />
          {settings?.sharing && hasBackgroundLocation() && native && native.permission !== "always" && <IosRow onClick={() => void openLocationSettings()} lead={tile(Settings2, "#8E8E93")}
            title="Open Settings" sub={native.permission === "denied" ? "Location is off for Todo Super App, so nothing is shared" : "Set Location to Always to keep sharing while the app is closed"} />}
          {settings?.sharing && !hasBackgroundLocation() && webError && <IosRow wrap lead={tile(AlertTriangle, "#FF9500")} title="Not sharing right now" sub={webError} />}
          <IosRow testId="safety-checkin" lead={tile(CheckCircle2, "#34C759")} title="I'm OK" sub="Tell your family you're OK, with where you are" onClick={async () => {
            try { const fix = await currentFix(6000); const r = await call<{ told: number }>("/checkin", { method: "POST", body: { fix } }); say(r.told ? `Told ${r.told} ${r.told === 1 ? "person" : "people"} you're OK.` : "Checked in. Add your family to tell them too."); void load(); } catch (e: any) { say(e.message); }
          }} />
          <IosRow testId="safety-trip" lead={tile(Navigation, "#0A84FF")} onClick={() => setTripOpen(true)}
            title={meMember?.trip ? `To ${meMember.trip.placeName}` : "Start a Trip"} sub={meMember?.trip ? (meMember.trip.eta ? `Arriving about ${clockOf(meMember.trip.eta)}` : "Working out the time") : "Your family sees when you'll get there"} />
        </IosGroup>
        <IosHeader>Emergency</IosHeader>
        <IosGroup>
          <IosRow testId="safety-open-sos" lead={tile(AlertTriangle, "#FF3B30")} onClick={() => setSheet("sos")} title={<span style={{ color: "var(--red)", fontWeight: 600 }}>SOS</span>} sub={meMember?.sos ? "Your SOS is on" : "Hold to alert your family with where you are"} />
          <IosRow testId="safety-info" lead={tile(HeartPulse, "#FF2D55")} onClick={() => setInfoOpen(true)} title="My Emergency Info" sub="Allergies, medicines and contacts" />
        </IosGroup>
        <IosHeader>Alerts</IosHeader>
        <IosGroup>
          <IosRow lead={tile(Bell, "#FF9500")} title="Arrivals and Departures" sub="When someone gets to or leaves a place" end={<IosSwitch on={!!settings?.alerts} disabled={busy} label="Arrival and departure alerts" onChange={(v) => void save({ alerts: v })} />} />
          <IosRow lead={tile(Car, "#5856D6")} title="Show My Drives" sub="Your driving reports, for your family" end={<IosSwitch on={!!settings?.shareDrives} disabled={busy} label="Show my drives to my family" onChange={(v) => void save({ shareDrives: v })} />} />
          <IosRow testId="safety-settings" lead={tile(Settings2, "#8E8E93")} onClick={() => setSheet("settings")} title="Alert Times, Speed and Privacy" />
        </IosGroup>
        <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Low battery alerts go out at 15%. SOS alerts your family only; it doesn't call 911.</p>
      </div>}
    </IosSheet>

    {sheet === "add" && <AddPerson call={call} say={say} myName={myName} places={places} onClose={() => setSheet(null)} onAdded={() => void load()} />}
    {personOpen !== null && (() => { const m = view.members.find((x) => x.id === personOpen); if (!m) return null; const i = view.members.indexOf(m);
      return <Sheet title={m.me ? "You" : m.name} onClose={() => setPersonOpen(null)}><PersonDetail m={m} color={COLORS[i % COLORS.length]} places={places} now={view.now} /></Sheet>; })()}
    {tripOpen && <TripSheet trip={meMember?.trip ?? null} places={places} sharing={!!settings?.sharing} call={call} say={say} onClose={() => setTripOpen(false)} onDone={() => { setTripOpen(false); void load(); }} />}
    {infoOpen && <InfoSheet info={settings?.info ?? null} call={call} say={say} onClose={() => setInfoOpen(false)} onSaved={() => { setInfoOpen(false); void load(); }} />}
    {guestMenu && <GuestSheet guest={guestMenu} call={call} say={say} myName={myName} onClose={() => setGuestMenu(null)} onChanged={() => { setGuestMenu(null); void load(); }} />}
    {sheet === "sos" && <Sheet title="SOS" onClose={() => setSheet(null)}><Sos view={view} call={call} say={say} reload={load} /></Sheet>}
    {sheet === "settings" && <Sheet title="Settings" onClose={() => setSheet(null)}>
      <div className="space-y-4">
        {!view.solo && <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Show me on my family's links</span><span className="block text-sm fs-muted">People your family adds by link see where you are and your battery. Your own links always show you.</span></span>
          <Switch on={!!settings?.linkVisible} disabled={busy} label="Show me to people my family added by link" onChange={(v) => void save({ linkVisible: v })} /></label>}
        <ScheduleEditor schedule={settings?.schedule} disabled={busy} onChange={(schedule) => void save({ schedule } as Partial<Settings>)} />
        <label className="block"><span className="block font-bold">Speed alert</span><span className="mb-2 block text-sm fs-muted">Tell the family when anyone drives faster than this.</span>
          <select className="fs-input" value={view.speedMph ?? 0} onChange={async (e) => { try { await call("/family", { method: "POST", body: { speedMph: Number(e.target.value) } }); void load(); } catch (err: any) { say(err.message); } }} data-testid="safety-speed">
            <option value={0}>Off</option>{[55, 65, 70, 75, 80, 85, 90].map((v) => <option key={v} value={v}>{v} mph</option>)}
          </select></label>
        <p className="text-xs fs-muted">A crash check asks "Are you OK?" when a phone stops suddenly from driving speed; it's worked out from the phone's speed, so it can miss a crash or ask when there wasn't one.</p>
        <button type="button" className="fs-btn fs-danger-soft w-full" onClick={async () => {
          if (!window.confirm("Delete everything Family Location Sharing kept about you? Sharing turns off, and your location, drives and alerts are deleted.")) return;
          try { await call("/me", { method: "DELETE" }); await stopNativeSharing(); try { localStorage.removeItem(viewCacheKey(user?.id)); localStorage.removeItem(MAP_CACHE); } catch { /* ok */ } say("Your Family Location Sharing data is deleted."); setSheet(null); void load(); } catch (e: any) { say(e.message); }
        }}><Trash2 size={16} />Delete My Location Data</button>
      </div>
    </Sheet>}

    {explain && <Sheet title="Share where you are?" onClose={() => setExplain(false)}>
      <div className="space-y-3 text-sm">
        <p>{view.solo ? "The people you add" : <>Everyone in <b>{view.family.name}</b> and the people you add</>} will see where you are and when your phone last checked in.</p>
        {hasBackgroundLocation() ? <p className="fs-soft p-3">Your iPhone will ask to use your location. To keep sharing while the app is closed, choose <b>Allow While Using App</b>, then <b>Change to Always Allow</b> when it asks again.</p>
          : <p className="fs-soft p-3">{isNativeApp() ? "This version of the app shares while Family Location Sharing is open." : "On the website, your location is shared only while this page is open. Your browser will ask first."}</p>}
        <p className="fs-muted">You can turn it off any time, here.</p>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" className="fs-btn fs-ghost flex-1" onClick={() => setExplain(false)}>Not now</button>
        <button type="button" className="fs-btn fs-primary flex-1" data-testid="safety-share-on" onClick={() => { setExplain(false); void save({ sharing: true }); }}>Share my location</button>
      </div>
    </Sheet>}

    {addPlace && <PlaceSheet draft={addPlace} setDraft={setAddPlace} members={view.members} call={call} say={say} onSaved={(p) => setView((v) => (v ? { ...v, places: p } : v))} />}
  </IosPage>;
}

const clockOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Allergies, medicines, conditions, blood type and contacts, as plain lines. */
function InfoLines({ info }: { info: EmergencyInfo }) {
  const rows = [["Allergies", info.allergies], ["Medicines", info.meds], ["Conditions", info.conditions], ["Blood type", info.blood]].filter(([, v]) => v);
  return <div className="space-y-1">
    {rows.map(([k, v]) => <p key={k}><b>{k}:</b> {v}</p>)}
    {info.contacts.map((c, i) => <p key={i}><b>Contact:</b> {c.name}{c.phone ? <> · <a className="underline" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a></> : null}</p>)}
  </div>;
}

/** One person: today's trail on the map, their stops by time, and their emergency info. */
function PersonDetail({ m, color, places, now }: { m: Member; color: string; places: SafetyPlace[]; now: number }) {
  const trail = m.trail ?? [];
  const stops = useMemo(() => {
    const out: { at: number; label: string }[] = [];
    for (const p of trail) {
      const place = places.find((pl) => distanceM(pl, p) <= pl.radius);
      const label = place ? `At ${place.name}` : "On the move";
      if (!out.length || out[out.length - 1].label !== label) out.push({ at: p.at, label });
    }
    return out.reverse().slice(0, 20);
  }, [trail, places]);
  return <div className="space-y-4">
    {m.sharing && m.fix ? <SafetyMap pins={[{ id: `p${m.id}`, name: m.me ? "You" : m.name, color, lat: m.fix.lat, lng: m.fix.lng, me: m.me }]} places={[]} trail={trail} height={240} />
      : <p className="fs-soft p-4 text-center text-sm fs-muted">{m.me ? "You're" : `${m.name} is`} not sharing right now, so there's no history.</p>}
    {stops.length > 0 && <div><p className="fs-eyebrow mb-2">Today</p><ul className="space-y-1.5">{stops.map((x, i) => <li key={i} className="flex justify-between gap-3 text-sm"><span className="font-semibold">{x.label}</span><span className="fs-muted">{clockOf(x.at)}</span></li>)}</ul></div>}
    {m.sharing && m.fix && !m.me && <a href={`https://maps.apple.com/?daddr=${m.fix.lat},${m.fix.lng}`} target="_blank" rel="noreferrer" className="fs-btn fs-primary w-full"><Navigation size={16} />Directions · {sayAgo(m.fix.at, now)}</a>}
    {m.info && <div className="fs-soft p-3 text-sm"><p className="fs-eyebrow mb-1">Emergency info</p><InfoLines info={m.info} /></div>}
    <p className="text-xs fs-muted">History is kept for one day, and only while sharing is on.</p>
  </div>;
}

/** A trip to a saved place: the family sees an ETA, gets told when you're there, and if you're late. */
function TripSheet({ trip, places, sharing, call, say, onClose, onDone }: { trip: SafetyTrip | null; places: SafetyPlace[]; sharing: boolean; call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; onClose: () => void; onDone: () => void }) {
  const [placeId, setPlaceId] = useState(places[0]?.id ?? "");
  const [mins, setMins] = useState(30);
  if (trip) return <Sheet title={`Trip to ${trip.placeName}`} onClose={onClose}>
    <div className="space-y-3 text-sm">
      <p>{trip.eta ? <>About <b>{clockOf(trip.eta)}</b> to get there.</> : "Waiting for your phone to work out the time."} Your family is told when you arrive{trip.lateSent ? "." : <>, and if you're not there by <b>{clockOf(trip.due)}</b>.</>}</p>
      <button type="button" className="fs-btn fs-danger-soft w-full" onClick={async () => { try { await call("/trip", { method: "POST", body: { cancel: true } }); say("Trip ended."); onDone(); } catch (e: any) { say(e.message); } }}>End trip</button>
    </div>
  </Sheet>;
  return <Sheet title="Start a trip" onClose={onClose}>
    {!places.length ? <p className="text-sm fs-muted">Save a place first (Places, at the bottom), like Home or School.</p> : !sharing ? <p className="text-sm fs-muted">Turn on Share where you are first, so your family can follow your trip.</p> : <div className="space-y-4">
      <p className="text-sm fs-muted">Your family sees about how long until you get there, and gets told when you do. If you're not there in time, they get an alert.</p>
      <label className="block"><span className="mb-1 block text-sm font-bold">Going to</span>
        <select className="fs-input" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div><span className="mb-1 block text-sm font-bold">Alert them if I'm not there in</span>
        <div className="grid grid-cols-4 gap-2">{[15, 30, 60, 120].map((v) => <button key={v} type="button" aria-pressed={mins === v} className={`fs-btn ${mins === v ? "fs-primary" : "fs-ghost"} !px-1 !text-xs`} onClick={() => setMins(v)}>{v < 60 ? `${v} min` : `${v / 60} h`}</button>)}</div></div>
      <button type="button" className="fs-btn fs-primary w-full !min-h-12" data-testid="safety-trip-start" onClick={async () => {
        try { await call("/trip", { method: "POST", body: { placeId, due: Date.now() + mins * 60_000 } }); say(`Trip started. Your family can follow you to ${places.find((p) => p.id === placeId)?.name ?? "there"}.`); onDone(); } catch (e: any) { say(e.message); }
      }}><Navigation size={16} />Start trip</button>
    </div>}
  </Sheet>;
}

/** My emergency info: my family sees it; a link shows it only while my SOS is on. */
function InfoSheet({ info, call, say, onClose, onSaved }: { info: EmergencyInfo | null; call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<EmergencyInfo>(() => info ?? { allergies: "", meds: "", conditions: "", blood: "", contacts: [] });
  const contact = (i: number) => d.contacts[i] ?? { name: "", phone: "" };
  const setContact = (i: number, c: { name: string; phone: string }) => { const list = [contact(0), contact(1)]; list[i] = c; setD({ ...d, contacts: list }); };
  const field = (k: "allergies" | "meds" | "conditions", label: string, ph: string) => <label className="block"><span className="mb-1 block text-sm font-bold">{label}</span><input className="fs-input" value={d[k]} maxLength={200} placeholder={ph} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>;
  return <Sheet title="My emergency info" onClose={onClose}>
    <div className="space-y-3">
      <p className="text-sm fs-muted">Your family sees this. People with a link see it only while your SOS is on.</p>
      {field("allergies", "Allergies", "Peanuts, penicillin…")}
      {field("meds", "Medicines", "Inhaler, insulin…")}
      {field("conditions", "Conditions", "Asthma, diabetes…")}
      <label className="block"><span className="mb-1 block text-sm font-bold">Blood type</span><input className="fs-input" value={d.blood} maxLength={6} placeholder="O+" onChange={(e) => setD({ ...d, blood: e.target.value })} /></label>
      {[0, 1].map((i) => <div key={i} className="grid grid-cols-2 gap-2">
        <input className="fs-input" value={contact(i).name} maxLength={40} placeholder={`Contact ${i + 1} name`} onChange={(e) => setContact(i, { ...contact(i), name: e.target.value })} />
        <input className="fs-input" value={contact(i).phone} maxLength={30} inputMode="tel" placeholder="Phone" onChange={(e) => setContact(i, { ...contact(i), phone: e.target.value })} />
      </div>)}
      <button type="button" className="fs-btn fs-primary w-full" data-testid="safety-info-save" onClick={async () => { try { await call("/settings", { method: "POST", body: { info: d } }); say("Emergency info saved."); onSaved(); } catch (e: any) { say(e.message); } }}>Save</button>
    </div>
  </Sheet>;
}

/** Alerts only at chosen times: days of the week, from and to. */
function ScheduleEditor({ schedule, disabled, onChange }: { schedule?: AlertSchedule; disabled: boolean; onChange: (s: AlertSchedule) => void }) {
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago"; } catch { return "America/Chicago"; } })();
  const s: AlertSchedule = { on: false, days: [1, 2, 3, 4, 5], from: 900, to: 1080, ...(schedule ?? {}), tz };
  const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const mins = (v: string) => { const [h, mm] = v.split(":").map(Number); return (h || 0) * 60 + (mm || 0); };
  return <div className="space-y-2">
    <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Only alert me at certain times</span><span className="block text-sm fs-muted">Arrivals, departures, low battery and speed. SOS always comes.</span></span>
      <Switch on={s.on} disabled={disabled} label="Only alert me at certain times" onChange={(on) => onChange({ ...s, on })} /></label>
    {s.on && <div className="fs-soft space-y-2 p-3">
      <div className="flex flex-wrap gap-1.5">{["S", "M", "T", "W", "T", "F", "S"].map((l, d) => <button key={d} type="button" aria-pressed={s.days.includes(d)} aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}
        className={`fs-btn !min-h-9 !w-9 !rounded-full !p-0 ${s.days.includes(d) ? "fs-primary" : "fs-ghost"}`} onClick={() => onChange({ ...s, days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d] })}>{l}</button>)}</div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <label>From<input type="time" className="fs-input mt-1" value={time(s.from)} onChange={(e) => onChange({ ...s, from: mins(e.target.value) })} /></label>
        <label>To<input type="time" className="fs-input mt-1" value={time(s.to)} onChange={(e) => onChange({ ...s, to: mins(e.target.value) })} /></label>
      </div>
    </div>}
  </div>;
}

/** The link for someone added by link, and the words to text them (the owner: "send a message with link"). */
const linkFor = (token: string) => `${webOrigin()}/where/${token}`;
async function sendLink(name: string, myName: string, token: string, say: (m: string) => void): Promise<void> {
  const url = linkFor(token), text = inviteMessage(name, myName, url);
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e: any) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); say("The message and link are copied. Paste them into a text."); } catch { window.location.href = `sms:&body=${encodeURIComponent(text)}`; }
}

function AddPerson({ call, say, myName, places, onClose, onAdded }: { call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; myName: string; places: SafetyPlace[]; onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState("");
  const [ends, setEnds] = useState<string>("never");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ name: string; token: string } | null>(null);
  const go = async () => {
    const n = name.trim(); if (!n) return;
    setSending(true);
    try {
      const r = await call<{ token: string }>("/invite", { method: "POST", body: { name: n, fromName: myName, ends: ends.startsWith("place:") ? { placeId: ends.slice(6) } : ends } });
      setSent({ name: n, token: r.token }); onAdded();
      await sendLink(n, myName, r.token, say);
    } catch (e: any) { say(e.message); }
    finally { setSending(false); }
  };
  return <Sheet title={sent ? `${sent.name} is added` : "Add someone"} onClose={onClose}>
    {!sent ? <div className="space-y-4">
      <p className="text-sm fs-muted">Text them a link. They tap it to see where you are on a map, and can share where they are back. No app or sign-in needed.</p>
      <label className="block"><span className="mb-1 block text-sm font-bold">Their name</span>
        <input className="fs-input" value={name} autoFocus maxLength={40} placeholder="Mom, Jayden, Grandpa…" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void go(); }} data-testid="safety-add-name" /></label>
      <label className="block"><span className="mb-1 block text-sm font-bold">Link works</span>
        <select className="fs-input" value={ends} onChange={(e) => setEnds(e.target.value)} data-testid="safety-link-ends">
          <option value="never">Until I remove them</option><option value="1h">For 1 hour</option><option value="8h">For 8 hours</option>
          {places.map((p) => <option key={p.id} value={`place:${p.id}`}>Until I get to {p.name}</option>)}
        </select></label>
      <button type="button" className="fs-btn fs-primary w-full !min-h-12 !text-base" disabled={sending || !name.trim()} onClick={() => void go()} data-testid="safety-send-link">{sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}Send them a link</button>
    </div> : <div className="space-y-3">
      <p className="text-sm">When {sent.name} taps the link, they'll see where you are. If they share back, they show up on your map.</p>
      <button type="button" className="fs-btn fs-primary w-full" onClick={() => void sendLink(sent.name, myName, sent.token, say)}><Send size={16} />Send the link again</button>
      <button type="button" className="fs-btn fs-ghost w-full" onClick={async () => { try { await navigator.clipboard.writeText(linkFor(sent.token)); say("Link copied."); } catch { say(linkFor(sent.token)); } }}><Copy size={16} />Copy the link</button>
      <button type="button" className="fs-btn fs-ghost w-full" onClick={onClose}>Done</button>
    </div>}
  </Sheet>;
}

function GuestSheet({ guest, call, say, myName, onClose, onChanged }: { guest: Guest; call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; myName: string; onClose: () => void; onChanged: () => void }) {
  return <Sheet title={guest.name} onClose={onClose}>
    <div className="space-y-3">
      <p className="text-sm fs-muted">Added by link. {guest.sharing ? "They're sharing where they are." : "They haven't shared where they are yet."}</p>
      <button type="button" className="fs-btn fs-primary w-full" onClick={async () => {
        try { const r = await call<{ token: string }>("/guests", { method: "POST", body: { renew: guest.id } }); await sendLink(guest.name, myName, r.token, say); onChanged(); } catch (e: any) { say(e.message); }
      }}><Send size={16} />Send a new link</button>
      <p className="text-xs fs-muted">A new link stops the old one from working.</p>
      <button type="button" className="fs-btn fs-danger-soft w-full" onClick={async () => {
        if (!window.confirm(`Remove ${guest.name}? Their link stops working and they won't see where you are.`)) return;
        try { await call("/guests", { method: "POST", body: { remove: guest.id } }); say(`${guest.name} is removed.`); onChanged(); } catch (e: any) { say(e.message); }
      }}><Trash2 size={16} />Remove {guest.name}</button>
    </div>
  </Sheet>;
}

function PlaceSheet({ draft, setDraft, members, call, say, onSaved }: {
  draft: { name: string; lat?: number; lng?: number; radius: number; from?: string };
  setDraft: (d: null | { name: string; lat?: number; lng?: number; radius: number; from?: string }) => void;
  members: Member[]; call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; onSaved: (p: SafetyPlace[]) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const close = () => setDraft(null);
  const here = async () => {
    setLocating(true);
    const f = await currentFix();
    setLocating(false);
    if (!f) { say("Your location couldn't be found. Check that location is allowed, or pick someone who is there."); return; }
    setDraft({ ...draft, lat: f.lat, lng: f.lng, from: "where you are now" });
  };
  const sizes = [[100, "Small (a house)"], [200, "Medium (a school)"], [400, "Large (a campus)"]] as const;
  return <Sheet title="Add a place" onClose={close}>
    <div className="space-y-4">
      <label className="block"><span className="mb-1 block text-sm font-bold">Name</span>
        <input className="fs-input" value={draft.name} maxLength={40} placeholder="Home, School, Work…" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
      <div>
        <span className="mb-1 block text-sm font-bold">Where</span>
        {draft.lat !== undefined ? <div className="fs-soft flex items-center gap-2 p-3 text-sm"><MapPin size={16} className="fs-accent-text" /><span className="min-w-0 flex-1">At {draft.from}</span><button type="button" className="fs-btn fs-ghost !min-h-9" onClick={() => setDraft({ ...draft, lat: undefined, lng: undefined, from: undefined })}>Change</button></div>
          : <div className="space-y-2">
            <button type="button" className="fs-btn fs-ghost w-full justify-between" onClick={() => void here()} disabled={locating}><span className="flex items-center gap-2">{locating ? <Loader2 size={16} className="animate-spin" /> : <Navigation size={16} />}Where I am now</span><ChevronRight size={16} /></button>
            {members.filter((m) => !m.me && m.sharing && m.fix).map((m) => <button key={m.id} type="button" className="fs-btn fs-ghost w-full justify-between" onClick={() => setDraft({ ...draft, lat: m.fix!.lat, lng: m.fix!.lng, from: `where ${m.name} is now` })}><span className="flex items-center gap-2"><Users size={16} />Where {m.name} is now</span><ChevronRight size={16} /></button>)}
          </div>}
      </div>
      <div><span className="mb-1 block text-sm font-bold">Size</span>
        <div className="grid grid-cols-3 gap-2">{sizes.map(([r, label]) => <button key={r} type="button" aria-pressed={draft.radius === r} className={`fs-btn ${draft.radius === r ? "fs-primary" : "fs-ghost"} !px-2 text-center !text-xs`} onClick={() => setDraft({ ...draft, radius: r })}>{label}</button>)}</div></div>
      <button type="button" className="fs-btn fs-primary w-full" disabled={saving || !draft.name.trim() || draft.lat === undefined} onClick={async () => {
        setSaving(true);
        try { const r = await call<{ places: SafetyPlace[] }>("/places", { method: "POST", body: { place: { name: draft.name, lat: draft.lat, lng: draft.lng, radius: draft.radius } } }); onSaved(r.places); say(`${draft.name.trim()} is saved. Your family gets alerts for it.`); close(); }
        catch (e: any) { say(e.message); }
        finally { setSaving(false); }
      }}>Save place</button>
    </div>
  </Sheet>;
}

function Drives({ view }: { view: View }) {
  const drivers = view.members.filter((m) => m.drives.length > 0);
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return <div>
    {drivers.length === 0 ? <IosEmpty title="No drives yet">They show here after a drive of at least half a mile, for you and for anyone who chose to show theirs.</IosEmpty>
      : drivers.map((m) => {
        const total = m.drives.reduce((a, d) => a + d.km, 0);
        const brakes = m.drives.reduce((a, d) => a + d.hardBrakes, 0);
        return <div key={m.id} data-testid="safety-driver">
          <IosHeader>{m.me ? "Your drives" : `${m.name}'s drives`} · {miles(total)} mi · {brakes} hard brake{brakes === 1 ? "" : "s"}</IosHeader>
          <IosGroup>{m.drives.slice(0, 10).map((d) => <IosRow key={d.id} chev={false} wrap testId="safety-drive"
            lead={<IosTile color={colorOf(view.members, m.id)} size={36} radius={10}><Car size={18} /></IosTile>}
            title={`${d.from || "Start"} → ${d.to || "End"}`}
            sub={`${day(d.start)}, ${clock(d.start)} · ${miles(d.km)} mi · ${Math.max(1, Math.round((d.end - d.start) / 60_000))} min · top ${mph(d.topKph)} mph${d.hardBrakes ? ` · ${d.hardBrakes} hard brake${d.hardBrakes === 1 ? "" : "s"}` : " · no hard brakes"}${d.hardStarts ? ` · ${d.hardStarts} hard start${d.hardStarts === 1 ? "" : "s"}` : ""}${d.fastKm > 0 ? ` · ${miles(d.fastKm)} mi above 80 mph` : ""}`} />)}</IosGroup>
        </div>;
      })}
    <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Drives are found from the phone's speed while location sharing is on. Hard brakes and starts are estimated from how fast the speed changed, so treat them as a guide.</p>
  </div>;
}

/** SOS: held for two seconds (so a pocket tap doesn't send it), it alerts everyone in the family with where you
 *  are. It doesn't contact emergency services; the 911 button opens the phone's dialer for you to call. */
function Sos({ view, call, say, reload }: { view: View; call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; reload: () => Promise<void> }) {
  const me = view.members.find((m) => m.me);
  const [holding, setHolding] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  const timer = useRef<number | null>(null);
  const others = view.members.filter((m) => !m.me).length;
  const send = async () => {
    setSending(true);
    try {
      const fix = await currentFix(8000);
      const r = await call<{ told: number }>("/sos", { method: "POST", body: { fix, note } });
      say(r.told ? `SOS sent to ${r.told} ${r.told === 1 ? "person" : "people"} in your family${fix ? ", with where you are" : ""}.` : "SOS is on, but nobody else is in your family yet.");
      await reload();
    } catch (e: any) { say(e.message); }
    finally { setSending(false); }
  };
  const start = () => { if (sending) return; setHolding(true); timer.current = window.setTimeout(() => { setHolding(false); void send(); }, 2000); };
  const cancel = () => { setHolding(false); if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  useEffect(() => cancel, []);
  return <div className="space-y-4">
    {me?.sos ? <div className="fs-card space-y-3 p-5 text-center" data-testid="safety-sos-active">
      <AlertTriangle className="mx-auto fs-danger-text" size={36} />
      <p className="text-xl font-black">Your SOS is on</p>
      <p className="text-sm fs-muted">Sent {sayAgo(me.sos.at, view.now)} to everyone in your family{me.sos.lat !== undefined ? ", with where you were" : ""}.</p>
      <button type="button" className="fs-btn fs-primary w-full" onClick={async () => { try { await call("/sos", { method: "POST", body: { safe: true } }); say("Your family was told you're safe."); await reload(); } catch (e: any) { say(e.message); } }}>I'm safe</button>
    </div> : <div className="fs-card flex flex-col items-center gap-4 p-6 text-center">
      <p className="text-sm fs-muted">Press and hold for 2 seconds to alert {others ? `the ${others} other ${others === 1 ? "person" : "people"} in your family` : "your family"} with where you are.</p>
      <button type="button" className="fs-sos" data-holding={holding} aria-label="Press and hold to send SOS to your family" disabled={sending} data-testid="safety-sos"
        onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={cancel}>
        <span className="fs-sos-fill" /><span className="relative">{sending ? <Loader2 className="mx-auto animate-spin" size={36} /> : "SOS"}</span>
      </button>
      <input className="fs-input" value={note} maxLength={200} placeholder="Add a note (optional)" onChange={(e) => setNote(e.target.value)} />
    </div>}
    <div className="fs-card space-y-3 p-4">
      <p className="text-sm font-semibold">SOS alerts your family only. It does not call 911 or contact emergency services. In an emergency, call 911 yourself.</p>
      <a href="tel:911" className="fs-btn fs-danger w-full"><Phone size={16} />Call 911</a>
    </div>
  </div>;
}
