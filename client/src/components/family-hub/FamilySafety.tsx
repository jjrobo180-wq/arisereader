// Family Safety (FamilyHub and LifeHub section "safety", WorkHub tab "safety"; shared/familySafety.ts): where the
// family is, arrival and departure alerts for saved places, driving reports and SOS. Everything is the family's
// FamilyHub family, kept on the server (server/familySafety.ts); each person turns sharing on for themselves.
// Colors come from familySafety.css, so it looks right in light, night and a hub's own look.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, BatteryMedium, Car, ChevronRight, Copy, Home, Loader2, MapPin, Minus, MoreHorizontal, Navigation, Phone, Plus, RefreshCw, Send, Settings2, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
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
import "./familySafety.css";

type Member = { id: number; name: string; me: boolean; sharing: boolean; fix: SafetyFix | null; inside: string[]; driving: boolean; sos: SafetySos | null; drives: SafetyDrive[]; shareDrives: boolean };
type Settings = { sharing: boolean; shareDrives: boolean; alerts: boolean; linkVisible?: boolean };
type Guest = { id: string; name: string; by: number; mine: boolean; sharing: boolean; fix: SafetyFix | null; created: number };
type View = { family: { name: string }; solo?: boolean; me: number; members: Member[]; guests: Guest[]; places: SafetyPlace[]; events: SafetyEvent[]; settings: Settings; now: number };
/** One row of people: someone in the family, or someone added by link. */
type Person = { key: string; name: string; me: boolean; color: string; sharing: boolean; fix: SafetyFix | null; member?: Member; guest?: Guest };

const COLORS = ["#0f766e", "#7c3aed", "#e11d48", "#ea580c", "#2563eb", "#ca8a04", "#16a34a", "#db2777"];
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

function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-full font-black text-white" style={{ width: size, height: size, background: color, fontSize: size * 0.42, boxShadow: "0 0 0 2px var(--fs-card)" }} aria-hidden>{(name || "?").trim().charAt(0).toUpperCase()}</span>;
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
function SafetyMap({ pins, places }: { pins: Pin[]; places: SafetyPlace[] }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [apple, setApple] = useState<{ image: string; points: { x: number; y: number }[]; key: string } | null>(() => { try { const m = JSON.parse(localStorage.getItem(MAP_CACHE) || "null"); return m && typeof m.image === "string" && Array.isArray(m.points) ? m : null; } catch { return null; } });
  const [appleFailed, setAppleFailed] = useState(false);
  const H = 300;
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)));
    ro.observe(el); setW(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const all = useMemo(() => [...pins.map((p) => ({ lat: p.lat, lng: p.lng })), ...places.map((p) => ({ lat: p.lat, lng: p.lng }))], [pins, places]);
  const key = `${w}|${all.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";")}`;
  useEffect(() => {
    if (!w || !all.length || !hasBackgroundLocation() || appleFailed) return;
    let live = true;
    const dark = !!box.current?.closest(".todo-night, .hub-night") || document.body.classList.contains("todo-night") || document.body.classList.contains("hub-night");
    if (apple?.key === key) return;
    void appleMapPicture(w, H, all, dark).then((r) => { if (!live) return; if (r) { setApple({ ...r, key }); keep(MAP_CACHE, { ...r, key }); } else setAppleFailed(true); });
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
      {places.map((p, i) => placeDot(p, ps[pins.length + i].x - left, ps[pins.length + i].y - top))}
      {pins.map((p, i) => dot(p, ps[i].x - left, ps[i].y - top))}
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button type="button" className="fs-map-zoom" aria-label="Zoom in" onClick={() => setZoom((v) => Math.min(6, v + 1))}><Plus size={18} /></button>
        <button type="button" className="fs-map-zoom" aria-label="Zoom out" onClick={() => setZoom((v) => Math.max(-8, v - 1))}><Minus size={18} /></button>
      </div>
      <a className="fs-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </>;
  } else body = <div className="grid h-full place-items-center"><Loader2 className="animate-spin fs-muted" /></div>;
  return <div ref={box} className="fs-map relative w-full overflow-hidden rounded-[1.1rem]" style={{ height: H }} data-testid="safety-map">{body}</div>;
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
  const [sheet, setSheet] = useState<null | "add" | "places" | "drives" | "sos" | "settings">(() => { try { const t = new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab"); return t === "places" || t === "drives" || t === "sos" ? t : null; } catch { return null; } });
  const [addPlace, setAddPlace] = useState<null | { name: string; lat?: number; lng?: number; radius: number; from?: string }>(null);
  const [webError, setWebError] = useState("");
  const [guestMenu, setGuestMenu] = useState<Guest | null>(null);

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

  const save = async (patch: Partial<Settings>) => {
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
      <h2 className="mt-3 text-xl font-black">Family Safety</h2>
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
    if (p.guest && !p.guest.sharing) return "Hasn't shared yet · got your link";
    if (p.member) return whereWords(p.member, places, myFix);
    if (!p.fix) return "Waiting for their phone";
    const at = places.find((pl) => distanceM(pl, p.fix!) <= pl.radius);
    return at ? `At ${at.name}` : myFix ? `${sayDistance(distanceM(myFix, p.fix))} away` : "Sharing where they are";
  };
  const myName = (user?.name || user?.username || "").trim() || "Me";

  return <div className="fsafe mx-auto w-full max-w-[760px] space-y-3 pb-8 pt-2" data-testid="family-safety">
    {sosNow.map((m) => <div key={m.id} className="fs-sos-alert flex flex-wrap items-center gap-3 p-4" role="alert">
      <AlertTriangle size={26} />
      <div className="min-w-0 flex-1"><p className="text-lg font-black">SOS from {m.name}</p><p className="text-sm opacity-90">{sayAgo(m.sos!.at, view.now)}{m.sos!.note ? ` · "${m.sos!.note}"` : ""}</p></div>
      {m.sos!.lat !== undefined && <a className="fs-btn !bg-white/20" href={mapsLink(m.sos!.lat!, m.sos!.lng!, m.name)} target="_blank" rel="noreferrer"><Navigation size={16} />Where they are</a>}
    </div>)}

    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">{!inHub && <h1 className="text-[28px] font-black leading-tight">Family Safety</h1>}{!view.solo && <p className="fs-eyebrow">{view.family.name}</p>}</div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void load()} className="fs-btn fs-ghost !min-h-10 !w-10 !p-0" aria-label="Refresh"><RefreshCw size={16} /></button>
        <button type="button" onClick={() => setSheet("settings")} className="fs-btn fs-ghost !min-h-10 !w-10 !p-0" aria-label="Settings" data-testid="safety-settings"><Settings2 size={16} /></button>
      </div>
    </header>

    <div className="fs-card p-2">
      {pins.length ? <SafetyMap pins={pins} places={places} /> : <div className="fs-soft grid h-[220px] place-items-center p-6 text-center text-sm fs-muted">
        <span><MapPin className="mx-auto mb-2 fs-accent-text" size={28} />Turn on sharing, or add someone, and you'll see everyone here on the map.</span></div>}
    </div>

    <section className="fs-card flex items-center gap-3 p-4" data-testid="safety-sharing">
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">{settings?.sharing ? "You're sharing where you are" : "Share where you are"}</p>
        <p className="text-sm fs-muted">{settings?.sharing ? (hasBackgroundLocation() ? (native?.permission === "always" ? "Your people see you, also while the app is closed." : "Your people see you while the app is open.") : "Your people see you while this page is open.") : "Off. Only you can turn it on."}</p>
      </div>
      <Switch on={!!settings?.sharing} disabled={busy} label="Share my location" onChange={(v) => (v ? setExplain(true) : void save({ sharing: false }))} />
    </section>
    {settings?.sharing && hasBackgroundLocation() && native && native.permission !== "always" && <div className="fs-note flex flex-wrap items-center gap-3 p-4 text-sm font-semibold">
      <span className="min-w-0 flex-1">{native.permission === "denied" ? "Location is off for Todo Super App, so nothing is shared. Turn it on in Settings." : "To keep sharing while the app is closed, set Location to Always in Settings."}</span>
      <button type="button" className="fs-btn fs-ghost !min-h-10" onClick={() => void openLocationSettings()}><Settings2 size={16} />Open Settings</button>
    </div>}
    {settings?.sharing && !hasBackgroundLocation() && webError && <div className="fs-note p-4 text-sm font-semibold">{webError}</div>}

    <div className="fs-card divide-y" style={{ borderColor: "var(--fs-line)" }} data-testid="safety-people">
      {people.map((p) => <div key={p.key} className="flex items-center gap-3 p-4" style={{ borderColor: "var(--fs-line)" }}>
        <Avatar name={p.name} color={p.color} />
        <button type="button" className="min-w-0 flex-1 text-left" disabled={!p.guest} onClick={() => p.guest && setGuestMenu(p.guest)}>
          <p className="truncate font-extrabold">{p.me ? `${p.name === "You" ? myName : p.name} (you)` : p.name}</p>
          <p className="text-sm fs-muted">{where(p)}{p.sharing && p.fix ? ` · ${sayAgo(p.fix.at, view.now)}` : ""}</p>
          {p.guest && p.guest.sharing && p.guest.fix?.battery != null && <div className="mt-1 flex flex-wrap gap-1.5"><span className={`fs-pill ${p.guest.fix.battery <= 0.15 ? "fs-pill-warn" : ""}`}><BatteryMedium size={12} />{Math.round(p.guest.fix.battery * 100)}%</span></div>}
          {p.member && <div className="mt-1 flex flex-wrap gap-1.5">
            {p.member.sos && <span className="fs-pill fs-pill-danger">SOS</span>}
            {p.member.driving && <span className="fs-pill fs-pill-accent"><Car size={12} />Driving</span>}
            {p.member.sharing && p.member.fix?.battery != null && <span className={`fs-pill ${p.member.fix.battery <= 0.15 ? "fs-pill-warn" : ""}`}><BatteryMedium size={12} />{Math.round(p.member.fix.battery * 100)}%</span>}
          </div>}
        </button>
        {p.sharing && p.fix && !p.me && <a href={`https://maps.apple.com/?daddr=${p.fix.lat},${p.fix.lng}`} target="_blank" rel="noreferrer" className="fs-btn fs-ghost !min-h-10 shrink-0" aria-label={`Directions to ${p.name}`}><Navigation size={16} /><span className="hidden sm:inline">Directions</span></a>}
        {p.guest && <button type="button" className="fs-btn fs-ghost !min-h-10 !w-10 shrink-0 !p-0" aria-label={`Options for ${p.name}`} onClick={() => setGuestMenu(p.guest!)}><MoreHorizontal size={18} /></button>}
      </div>)}
      <div className="p-3"><button type="button" className="fs-btn fs-primary w-full !min-h-12 !text-base" onClick={() => setSheet("add")} data-testid="safety-add-person"><UserPlus size={18} />Add someone</button></div>
    </div>

    <div className="grid grid-cols-3 gap-2">
      <button type="button" className="fs-card fs-tile" onClick={() => setSheet("places")} data-testid="safety-open-places"><Home size={20} className="fs-accent-text" /><span>Places</span></button>
      <button type="button" className="fs-card fs-tile" onClick={() => setSheet("drives")} data-testid="safety-open-drives"><Car size={20} className="fs-accent-text" /><span>Drives</span></button>
      <button type="button" className="fs-card fs-tile" onClick={() => setSheet("sos")} data-testid="safety-open-sos"><AlertTriangle size={20} className="fs-danger-text" /><span>SOS</span></button>
    </div>

    {sheet === "add" && <AddPerson call={call} say={say} myName={myName} onClose={() => setSheet(null)} onAdded={() => void load()} />}
    {guestMenu && <GuestSheet guest={guestMenu} call={call} say={say} myName={myName} onClose={() => setGuestMenu(null)} onChanged={() => { setGuestMenu(null); void load(); }} />}

    {sheet === "places" && <Sheet title="Places" onClose={() => setSheet(null)}>
      <div className="space-y-3">
        <p className="text-sm fs-muted">Get a notification when someone arrives at or leaves one of these.</p>
        <button type="button" className="fs-btn fs-primary w-full" onClick={() => { setSheet(null); setAddPlace({ name: "", radius: 150 }); }} data-testid="safety-add-place"><Plus size={16} />Add a place</button>
        {places.length === 0 ? <p className="fs-soft p-4 text-center text-sm fs-muted">No places yet. Add Home first, then school or work.</p>
          : <div className="divide-y" style={{ borderColor: "var(--fs-line)" }}>{places.map((p) => {
            const here = view.members.filter((m) => m.inside.includes(p.id));
            return <div key={p.id} className="flex items-center gap-3 py-3" style={{ borderColor: "var(--fs-line)" }}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl fs-pill-accent">{/^home$/i.test(p.name) ? <Home size={18} /> : <MapPin size={18} />}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-extrabold">{p.name}</p><p className="text-sm fs-muted">{here.length ? `Here now: ${here.map((m) => (m.me ? "you" : m.name.split(" ")[0])).join(", ")}` : `${sayDistance(p.radius)} around it`}</p></div>
              <button type="button" className="fs-btn fs-ghost !min-h-10" aria-label={`Remove ${p.name}`} onClick={async () => {
                if (!window.confirm(`Remove ${p.name}? Nobody gets alerts for it after that.`)) return;
                try { const r = await call<{ places: SafetyPlace[] }>("/places", { method: "POST", body: { remove: p.id } }); setView((v) => (v ? { ...v, places: r.places } : v)); } catch (e: any) { say(e.message); }
              }}><Trash2 size={16} /></button>
            </div>;
          })}</div>}
      </div>
    </Sheet>}
    {sheet === "drives" && <Sheet title="Drives" onClose={() => setSheet(null)}><Drives view={view} /></Sheet>}
    {sheet === "sos" && <Sheet title="SOS" onClose={() => setSheet(null)}><Sos view={view} call={call} say={say} reload={load} /></Sheet>}
    {sheet === "settings" && <Sheet title="Settings" onClose={() => setSheet(null)}>
      <div className="space-y-4">
        <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Arrival and departure alerts</span><span className="block text-sm fs-muted">When someone gets to or leaves a saved place</span></span>
          <Switch on={!!settings?.alerts} disabled={busy} label="Arrival and departure alerts" onChange={(v) => void save({ alerts: v })} /></label>
        <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Show my drives</span><span className="block text-sm fs-muted">Your driving reports, for your family to see</span></span>
          <Switch on={!!settings?.shareDrives} disabled={busy} label="Show my drives to my family" onChange={(v) => void save({ shareDrives: v })} /></label>
        {!view.solo && <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Show me on my family's links</span><span className="block text-sm fs-muted">People your family adds by link see where you are and your battery. Your own links always show you.</span></span>
          <Switch on={!!settings?.linkVisible} disabled={busy} label="Show me to people my family added by link" onChange={(v) => void save({ linkVisible: v })} /></label>}
        <button type="button" className="fs-btn fs-danger-soft w-full" onClick={async () => {
          if (!window.confirm("Delete everything Family Safety kept about you? Sharing turns off, and your location, drives and alerts are deleted.")) return;
          try { await call("/me", { method: "DELETE" }); await stopNativeSharing(); try { localStorage.removeItem(viewCacheKey(user?.id)); localStorage.removeItem(MAP_CACHE); } catch { /* ok */ } say("Your Family Safety data is deleted."); setSheet(null); void load(); } catch (e: any) { say(e.message); }
        }}><Trash2 size={16} />Delete my Family Safety data</button>
      </div>
    </Sheet>}

    {explain && <Sheet title="Share where you are?" onClose={() => setExplain(false)}>
      <div className="space-y-3 text-sm">
        <p>{view.solo ? "The people you add" : <>Everyone in <b>{view.family.name}</b> and the people you add</>} will see where you are and when your phone last checked in.</p>
        {hasBackgroundLocation() ? <p className="fs-soft p-3">Your iPhone will ask to use your location. To keep sharing while the app is closed, choose <b>Allow While Using App</b>, then <b>Change to Always Allow</b> when it asks again.</p>
          : <p className="fs-soft p-3">{isNativeApp() ? "This version of the app shares while Family Safety is open." : "On the website, your location is shared only while this page is open. Your browser will ask first."}</p>}
        <p className="fs-muted">You can turn it off any time, here.</p>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" className="fs-btn fs-ghost flex-1" onClick={() => setExplain(false)}>Not now</button>
        <button type="button" className="fs-btn fs-primary flex-1" data-testid="safety-share-on" onClick={() => { setExplain(false); void save({ sharing: true }); }}>Share my location</button>
      </div>
    </Sheet>}

    {addPlace && <PlaceSheet draft={addPlace} setDraft={setAddPlace} members={view.members} call={call} say={say} onSaved={(p) => setView((v) => (v ? { ...v, places: p } : v))} />}
  </div>;
}

/** The link for someone added by link, and the words to text them (the owner: "send a message with link"). */
const linkFor = (token: string) => `${webOrigin()}/where/${token}`;
async function sendLink(name: string, myName: string, token: string, say: (m: string) => void): Promise<void> {
  const url = linkFor(token), text = inviteMessage(name, myName, url);
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e: any) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); say("The message and link are copied. Paste them into a text."); } catch { window.location.href = `sms:&body=${encodeURIComponent(text)}`; }
}

function AddPerson({ call, say, myName, onClose, onAdded }: { call: ReturnType<typeof useSafetyApi>["call"]; say: (m: string) => void; myName: string; onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ name: string; token: string } | null>(null);
  const go = async () => {
    const n = name.trim(); if (!n) return;
    setSending(true);
    try {
      const r = await call<{ token: string }>("/invite", { method: "POST", body: { name: n, fromName: myName } });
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
  return <div className="space-y-4">
    <div className="fs-card p-4 text-sm fs-muted">Drives are found from the phone's speed while location sharing is on. Hard brakes and hard starts are estimated from how fast the speed changed, so treat them as a guide.</div>
    {drivers.length === 0 ? <div className="fs-card p-6 text-center text-sm fs-muted">No drives yet. They show here after a drive of at least half a mile, for you and for anyone who chose to show theirs.</div>
      : drivers.map((m) => {
        const total = m.drives.reduce((a, d) => a + d.km, 0);
        const brakes = m.drives.reduce((a, d) => a + d.hardBrakes, 0);
        return <div key={m.id} className="fs-card p-4">
          <div className="mb-3 flex items-center gap-3"><Avatar name={m.name} color={colorOf(view.members, m.id)} size={34} /><div className="min-w-0 flex-1"><p className="font-extrabold">{m.me ? "Your drives" : `${m.name}'s drives`}</p><p className="text-sm fs-muted">{m.drives.length} drive{m.drives.length === 1 ? "" : "s"} · {miles(total)} mi · {brakes} hard brake{brakes === 1 ? "" : "s"}</p></div></div>
          <ul className="space-y-2">{m.drives.slice(0, 10).map((d) => <li key={d.id} className="fs-soft p-3">
            <div className="flex items-center justify-between gap-2 text-sm font-bold"><span className="truncate">{d.from || "Start"} → {d.to || "End"}</span><span className="shrink-0 fs-muted">{day(d.start)}, {clock(d.start)}</span></div>
            <div className="mt-2 grid grid-cols-4 gap-2 text-center">
              {([[`${miles(d.km)}`, "miles"], [`${Math.max(1, Math.round((d.end - d.start) / 60_000))}`, "minutes"], [`${mph(d.topKph)}`, "top mph"], [`${d.hardBrakes}`, "hard brakes"]] as const).map(([v, l]) => <div key={l}><p className="text-lg font-black">{v}</p><p className="text-[11px] font-semibold fs-muted">{l}</p></div>)}
            </div>
            {(d.fastKm > 0 || d.hardStarts > 0) && <p className="mt-2 text-xs font-semibold fs-muted">{[d.fastKm > 0 ? `${miles(d.fastKm)} mi above 80 mph` : "", d.hardStarts > 0 ? `${d.hardStarts} hard start${d.hardStarts === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</p>}
          </li>)}</ul>
        </div>;
      })}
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
