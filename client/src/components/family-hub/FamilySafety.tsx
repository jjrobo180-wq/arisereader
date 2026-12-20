// Family Safety (FamilyHub and LifeHub section "safety", WorkHub tab "safety"; shared/familySafety.ts): where the
// family is, arrival and departure alerts for saved places, driving reports and SOS. Everything is the family's
// FamilyHub family, kept on the server (server/familySafety.ts); each person turns sharing on for themselves.
// Colors come from familySafety.css, so it looks right in light, night and a hub's own look.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, BatteryMedium, Car, ChevronRight, Home, Loader2, MapPin, Navigation, Phone, Plus, RefreshCw, Settings2, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp } from "@/lib/nativeApp";
import {
  currentFix, hasBackgroundLocation, nativeLocationStatus, openLocationSettings, startNativeSharing, stopNativeSharing, updateNativePlaces, watchWebLocation,
  type NativeLocationStatus,
} from "@/lib/familySafetyLocation";
import {
  distanceM, mapsLink, miles, mph, sayAgo, sayDistance,
  type SafetyDrive, type SafetyEvent, type SafetyFix, type SafetyPlace, type SafetySos,
} from "@shared/familySafety";
import "./familySafety.css";

type Member = { id: number; name: string; me: boolean; sharing: boolean; fix: SafetyFix | null; inside: string[]; driving: boolean; sos: SafetySos | null; drives: SafetyDrive[]; shareDrives: boolean };
type Settings = { sharing: boolean; shareDrives: boolean; alerts: boolean };
type View = { family: { name: string }; me: number; members: Member[]; places: SafetyPlace[]; events: SafetyEvent[]; settings: Settings; now: number };
type Tab = "people" | "places" | "drives" | "sos";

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

/** A family radar: you (or the family's middle) in the center, everyone else by direction and distance, on rings
 *  that grow by distance so near and far both fit. It's a sketch of where people are, not a street map; each person's
 *  card opens their spot in Maps. */
function Radar({ members, places, center }: { members: Member[]; places: SafetyPlace[]; center: { lat: number; lng: number } }) {
  const W = 300, C = W / 2, R = 128;
  const spots = members.filter((m) => m.sharing && m.fix);
  const far = Math.max(500, ...spots.map((m) => distanceM(center, m.fix!)), ...places.map((p) => distanceM(center, p)));
  const scale = (d: number) => (Math.log10(1 + d) / Math.log10(1 + far)) * R;
  const pos = (p: { lat: number; lng: number }) => {
    const d = distanceM(center, p);
    if (d < 1) return { x: C, y: C };
    const dy = (p.lat - center.lat) * 111_320, dx = (p.lng - center.lng) * 111_320 * Math.cos((center.lat * Math.PI) / 180);
    const len = Math.hypot(dx, dy) || 1, r = scale(d);
    return { x: C + (dx / len) * r, y: C - (dy / len) * r };
  };
  const rings = [0.25, 0.5, 0.75, 1].map((f) => ({ r: R * f, d: Math.pow(10, f * Math.log10(1 + far)) - 1 }));
  // A place where someone is now is named on their card, so its name here would sit under their dot.
  const taken = new Set(spots.flatMap((m) => m.inside));
  return <svg viewBox={`0 0 ${W} ${W}`} className="fs-radar mx-auto block w-full max-w-[340px] rounded-[1.4rem]" role="img" aria-label="Family radar: where everyone sharing is, around you">
    {rings.map((g, i) => <g key={i}><circle cx={C} cy={C} r={g.r} className="fs-radar-ring" /><text x={C + g.r * 0.707 + 3} y={C + g.r * 0.707 + 11} className="fs-radar-label">{sayDistance(g.d)}</text></g>)}
    <text x={C} y={14} textAnchor="middle" className="fs-radar-label">N</text>
    {places.map((p) => { const q = pos(p); return <g key={p.id}><circle cx={q.x} cy={q.y} r={6} className="fs-radar-place" />{!taken.has(p.id) && <text x={q.x} y={q.y + 18} textAnchor="middle" className="fs-radar-label">{p.name}</text>}</g>; })}
    {spots.map((m) => { const q = pos(m.fix!); const col = colorOf(members, m.id); return <g key={m.id}>
      <circle cx={q.x} cy={q.y} r={13} fill={col} stroke="var(--fs-card)" strokeWidth={2.5} />
      <text x={q.x} y={q.y + 4.5} textAnchor="middle" fill="#ffffff" fontSize={12} fontWeight={900}>{m.name.trim().charAt(0).toUpperCase()}</text>
      <text x={q.x} y={q.y - 18} textAnchor="middle" className="fs-radar-name">{m.me ? "You" : m.name.split(" ")[0]}</text>
    </g>; })}
  </svg>;
}

/** `inHub`: WorkHub already shows the plugin's name over its tab, so only the family's name is shown here. */
export default function FamilySafety({ say, inHub = false }: { say: (message: string) => void; inHub?: boolean }) {
  const { call, token } = useSafetyApi();
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<{ message: string; noFamily?: boolean } | null>(null);
  const [tab, setTab] = useState<Tab>(() => { try { return (new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab") as Tab) || "people"; } catch { return "people"; } });
  const [busy, setBusy] = useState(false);
  const [native, setNative] = useState<NativeLocationStatus | null>(null);
  const [explain, setExplain] = useState(false);
  const [addPlace, setAddPlace] = useState<null | { name: string; lat?: number; lng?: number; radius: number; from?: string }>(null);
  const [webError, setWebError] = useState("");

  const load = useCallback(async () => {
    try { const v = await call<View>(""); if (!v || !Array.isArray(v.members) || !v.settings) throw new Error("Family Safety can't be reached right now."); setView(v); setError(null); }
    catch (e: any) { setError({ message: e.message, noFamily: e.code === "NO_FAMILY" }); }
  }, [call]);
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
      if (patch.sharing === false) { await stopNativeSharing(); say("Location sharing is off. Your family no longer sees where you are."); }
      if (patch.sharing === true) say("Location sharing is on. Your family can see where you are.");
      void load();
    } catch (e: any) { say(e.message); }
    finally { setBusy(false); }
  };

  if (error) return <div className="fsafe mx-auto w-full max-w-[760px] pb-8 pt-2" data-testid="family-safety">
    <div className="fs-card p-6 text-center">
      <ShieldCheck className="mx-auto fs-accent-text" size={36} />
      <h2 className="mt-3 text-xl font-black">Family Safety</h2>
      <p className="mx-auto mt-2 max-w-md text-sm fs-muted">{error.noFamily ? "Family Safety works inside your FamilyHub family. Start a family or join one with its code in FamilyHub, then everyone in it can choose to share their location here." : error.message}</p>
      {!error.noFamily && <button type="button" className="fs-btn fs-ghost mt-4" onClick={() => void load()}><RefreshCw size={16} />Try again</button>}
    </div>
  </div>;
  if (!view) return <div className="fsafe grid min-h-[40vh] place-items-center" data-testid="family-safety"><Loader2 className="animate-spin fs-muted" /></div>;

  const meMember = view.members.find((m) => m.me);
  const myFix = meMember?.fix ?? null;
  const sharing = view.members.filter((m) => m.sharing && m.fix);
  const center = myFix ?? (sharing.length ? { lat: sharing.reduce((a, m) => a + m.fix!.lat, 0) / sharing.length, lng: sharing.reduce((a, m) => a + m.fix!.lng, 0) / sharing.length } : places[0] ?? null);
  const sosNow = view.members.filter((m) => m.sos && !m.me);
  const nameOf = (id: number) => view.members.find((m) => m.id === id)?.name ?? "Someone";

  return <div className="fsafe mx-auto w-full max-w-[760px] space-y-4 pb-8 pt-2" data-testid="family-safety">
    {sosNow.map((m) => <div key={m.id} className="fs-sos-alert flex flex-wrap items-center gap-3 p-4" role="alert">
      <AlertTriangle size={26} />
      <div className="min-w-0 flex-1"><p className="text-lg font-black">SOS from {m.name}</p><p className="text-sm opacity-90">{sayAgo(m.sos!.at, view.now)}{m.sos!.note ? ` · "${m.sos!.note}"` : ""}</p></div>
      {m.sos!.lat !== undefined && <a className="fs-btn !bg-white/20" href={mapsLink(m.sos!.lat!, m.sos!.lng!, m.name)} target="_blank" rel="noreferrer"><Navigation size={16} />Where they are</a>}
    </div>)}

    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><p className="fs-eyebrow">{view.family.name}</p>{!inHub && <h1 className="text-[28px] font-black leading-tight">Family Safety</h1>}</div>
      <button type="button" onClick={() => void load()} className="fs-btn fs-ghost !min-h-10" aria-label="Refresh"><RefreshCw size={16} /></button>
    </header>

    <section className="fs-card flex items-center gap-4 p-4" data-testid="safety-sharing">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${settings?.sharing ? "fs-pill-accent" : "fs-soft"}`}><MapPin size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">{settings?.sharing ? "You're sharing your location" : "Your location isn't shared"}</p>
        <p className="text-sm fs-muted">{settings?.sharing ? (hasBackgroundLocation() ? (native?.permission === "always" ? "Your family sees where you are, also while the app is closed." : "Your family sees where you are while Todo Super App is open.") : "Your family sees where you are while this page is open.") : "Only you can turn it on, and you can turn it off any time."}</p>
      </div>
      <Switch on={!!settings?.sharing} disabled={busy} label="Share my location with my family" onChange={(v) => (v ? setExplain(true) : void save({ sharing: false }))} />
    </section>
    {settings?.sharing && hasBackgroundLocation() && native && native.permission !== "always" && <div className="fs-note flex flex-wrap items-center gap-3 p-4 text-sm font-semibold">
      <span className="min-w-0 flex-1">{native.permission === "denied" ? "Location is turned off for Todo Super App, so nothing is shared. Turn it on in Settings to share." : "To keep sharing while the app is closed, set Location for Todo Super App to Always in Settings."}</span>
      <button type="button" className="fs-btn fs-ghost !min-h-10" onClick={() => void openLocationSettings()}><Settings2 size={16} />Open Settings</button>
    </div>}
    {settings?.sharing && !hasBackgroundLocation() && webError && <div className="fs-note p-4 text-sm font-semibold">{webError}</div>}
    {settings?.sharing && !hasBackgroundLocation() && !webError && isNativeApp() && <div className="fs-note p-4 text-sm font-semibold">Update Todo Super App to keep sharing while the app is closed. Until then it shares while Family Safety is open.</div>}

    <div className="fs-tabs" role="tablist" aria-label="Family Safety">
      {([["people", "People"], ["places", "Places"], ["drives", "Drives"], ["sos", "SOS"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="fs-tab" onClick={() => setTab(id)} data-testid={`safety-tab-${id}`}>{label}</button>)}
    </div>

    {tab === "people" && <div className="space-y-4">
      {center && sharing.length > 0 && <div className="fs-card p-3"><Radar members={view.members} places={places} center={center} /></div>}
      <div className="fs-card divide-y" style={{ borderColor: "var(--fs-line)" }}>
        {view.members.map((m) => <div key={m.id} className="flex items-center gap-3 p-4" style={{ borderColor: "var(--fs-line)" }}>
          <Avatar name={m.name} color={colorOf(view.members, m.id)} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-extrabold">{m.name}{m.me ? " (you)" : ""}</p>
            <p className="text-sm fs-muted">{whereWords(m, places, myFix)}{m.sharing && m.fix ? ` · ${sayAgo(m.fix.at, view.now)}` : ""}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {m.sos && <span className="fs-pill fs-pill-danger">SOS</span>}
              {m.driving && <span className="fs-pill fs-pill-accent"><Car size={12} />Driving</span>}
              {m.sharing && m.fix?.battery != null && <span className={`fs-pill ${m.fix.battery <= 0.15 ? "fs-pill-warn" : ""}`}><BatteryMedium size={12} />{Math.round(m.fix.battery * 100)}%</span>}
            </div>
          </div>
          {m.sharing && m.fix && <a href={mapsLink(m.fix.lat, m.fix.lng, m.me ? "You" : m.name)} target="_blank" rel="noreferrer" className="fs-btn fs-ghost !min-h-10 shrink-0" aria-label={`Open where ${m.name} is in Maps`}><Navigation size={16} /><span className="hidden sm:inline">Maps</span></a>}
        </div>)}
      </div>
      {view.events.length > 0 && <div className="fs-card p-4">
        <p className="fs-eyebrow mb-2">Latest</p>
        <ul className="space-y-2">
          {view.events.filter((e) => e.kind !== "drive").slice(0, 12).map((e) => <li key={e.id} className="flex items-center gap-2 text-sm">
            <span className={`fs-pill ${e.kind === "sos" ? "fs-pill-danger" : e.kind === "arrive" ? "fs-pill-accent" : ""}`}>{e.kind === "arrive" ? "Arrived" : e.kind === "leave" ? "Left" : e.kind === "sos" ? "SOS" : "Safe"}</span>
            <span className="min-w-0 flex-1 truncate">{nameOf(e.userId)}{e.placeName ? ` · ${e.placeName}` : ""}</span>
            <span className="shrink-0 fs-muted">{sayAgo(e.at, view.now)}</span>
          </li>)}
        </ul>
      </div>}
      <div className="fs-card space-y-3 p-4">
        <p className="fs-eyebrow">Your settings</p>
        <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Arrival and departure alerts</span><span className="block text-sm fs-muted">A notification when someone arrives at or leaves a saved place</span></span>
          <Switch on={!!settings?.alerts} disabled={busy} label="Arrival and departure alerts" onChange={(v) => void save({ alerts: v })} /></label>
        <label className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-bold">Show my drives to my family</span><span className="block text-sm fs-muted">Your driving reports, kept only while you share your location</span></span>
          <Switch on={!!settings?.shareDrives} disabled={busy} label="Show my drives to my family" onChange={(v) => void save({ shareDrives: v })} /></label>
        <button type="button" className="fs-btn fs-danger-soft w-full" onClick={async () => {
          if (!window.confirm("Delete everything Family Safety kept about you? Sharing turns off, and your location, drives and alerts are deleted.")) return;
          try { await call("/me", { method: "DELETE" }); await stopNativeSharing(); say("Your Family Safety data is deleted."); void load(); } catch (e: any) { say(e.message); }
        }}><Trash2 size={16} />Delete my Family Safety data</button>
      </div>
    </div>}

    {tab === "places" && <div className="space-y-4">
      <div className="fs-card p-4">
        <p className="text-sm fs-muted">Everyone in your family who turned on alerts gets a notification when someone sharing their location arrives at or leaves one of these places.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="fs-btn fs-primary" onClick={() => setAddPlace({ name: "", radius: 150 })} data-testid="safety-add-place"><Plus size={16} />Add a place</button>
        </div>
      </div>
      {places.length === 0 ? <div className="fs-card p-6 text-center text-sm fs-muted">No places yet. Add Home first, then school, work or practice.</div>
        : <div className="fs-card divide-y" style={{ borderColor: "var(--fs-line)" }}>{places.map((p) => {
          const here = view.members.filter((m) => m.inside.includes(p.id));
          return <div key={p.id} className="flex items-center gap-3 p-4" style={{ borderColor: "var(--fs-line)" }}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl fs-pill-accent">{/^home$/i.test(p.name) ? <Home size={18} /> : <MapPin size={18} />}</span>
            <div className="min-w-0 flex-1"><p className="truncate font-extrabold">{p.name}</p><p className="text-sm fs-muted">{here.length ? `Here now: ${here.map((m) => (m.me ? "you" : m.name.split(" ")[0])).join(", ")}` : `${sayDistance(p.radius)} around it`}</p></div>
            <a href={mapsLink(p.lat, p.lng, p.name)} target="_blank" rel="noreferrer" className="fs-btn fs-ghost !min-h-10" aria-label={`Open ${p.name} in Maps`}><Navigation size={16} /></a>
            <button type="button" className="fs-btn fs-ghost !min-h-10" aria-label={`Remove ${p.name}`} onClick={async () => {
              if (!window.confirm(`Remove ${p.name}? Nobody gets alerts for it after that.`)) return;
              try { const r = await call<{ places: SafetyPlace[] }>("/places", { method: "POST", body: { remove: p.id } }); setView((v) => (v ? { ...v, places: r.places } : v)); } catch (e: any) { say(e.message); }
            }}><Trash2 size={16} /></button>
          </div>;
        })}</div>}
    </div>}

    {tab === "drives" && <Drives view={view} />}

    {tab === "sos" && <Sos view={view} call={call} say={say} reload={load} />}

    {explain && <Sheet title="Share your location?" onClose={() => setExplain(false)}>
      <div className="space-y-3 text-sm">
        <p>Everyone in <b>{view.family.name}</b> will see where you are, when your phone last checked in and its battery.</p>
        <p>They'll get an alert when you arrive at or leave a place your family saved, if they turned alerts on.</p>
        <p>Your drives are kept for your own driving reports. Your family sees them only if you choose to show them.</p>
        {hasBackgroundLocation() ? <p className="fs-soft p-3">Your iPhone will ask to use your location. To keep sharing while the app is closed, choose <b>Allow While Using App</b>, then <b>Change to Always Allow</b> when it asks again.</p>
          : <p className="fs-soft p-3">{isNativeApp() ? "This version of the app shares while Family Safety is open." : "On the website, your location is shared only while this page is open. Your browser will ask first."}</p>}
        <p className="fs-muted">You can turn sharing off at any time, here.</p>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" className="fs-btn fs-ghost flex-1" onClick={() => setExplain(false)}>Not now</button>
        <button type="button" className="fs-btn fs-primary flex-1" data-testid="safety-share-on" onClick={() => { setExplain(false); void save({ sharing: true }); }}>Share my location</button>
      </div>
    </Sheet>}

    {addPlace && <PlaceSheet draft={addPlace} setDraft={setAddPlace} members={view.members} call={call} say={say} onSaved={(p) => setView((v) => (v ? { ...v, places: p } : v))} />}
  </div>;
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
