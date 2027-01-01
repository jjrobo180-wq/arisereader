// Arise Local (shared/local.ts, server/local.ts): places near you, Arise's own reviews, a map, saved places and trips,
// and Ari to plan a day from real places. A premium plugin that opens inside LifeHub, FamilyHub and WorkHub.
// Dec 13, 2026: Deals (deals businesses post, coupon codes, what you saved: LocalDeals.tsx) and the quiet look (QuietKit).
// The owner picked prototypes 1, 2 and 3 in one (Dec 12, 2026), then "first 2": places from a data provider
// (OpenStreetMap, free and open) plus our own reviews. Deals are posted by the businesses themselves (LocalDeals.tsx); nothing is made up.
// Jan 1, 2027 ("it only shows 3 places I want everything Google offers and more"): 17 kinds of places, each with its
// icon on its chip (Groceries, Gas & EV charging, Hotels, Health, Banks & ATMs, Services, Schools, Worship, Parking,
// Transit...), up to 150 places that the server finds by widening its search, 50 at a time with Show more, and each
// place's details from the map (phone, website, price hint, wheelchair access, outdoor seating, takeout, Wi-Fi...).
// One component for every hub: LifeHub, FamilyHub and WorkHub all open it from ProApps (#/pro?app=local).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Accessibility, Baby, BedDouble, Bookmark, Bus, CalendarDays, Check, ChevronLeft, CircleParking, Clock, Coffee, DollarSign, Fuel, Globe, GraduationCap,
  HandHeart, Heart, HeartPulse, Info, Landmark, Loader2, LocateFixed, MapPin, Navigation, Pencil, Phone, Plus, Search, Share2, ShoppingBag, ShoppingCart,
  Sparkles, Star, Ticket, Trash2, Trees, Users, Utensils, Wine, Wrench,
} from "lucide-react";
import { openNow } from "@shared/openingHours";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { useAppData } from "@/lib/cloudDocs";
import {
  EVERYDAY_CATS, LOCAL_CATS, catOf, cleanLocalData, milesText, stopsOn, tripDays,
  type LocalCat, type LocalData, type Place, type Review, type Trip, type TripStop,
  nearKey,
} from "@shared/local";
import "./local.css";
import LocalDeals from "./LocalDeals";
import { QpSheet } from "@/components/quiet-plugin/QuietKit";
import { IosAvatar, IosCard, IosCircle, IosEmpty, IosGroup, IosHero, IosLarge, IosPage, IosRow, IosSheet, IosTabs, IosTile } from "@/components/ios/IosKit";

const LOCAL_ACCENT = { day: "#0064D2", night: "#0A84FF" };
const ORDERS = [["near", "Nearest"], ["top", "Top rated"]] as const;
import { addBaseMap, loadLeaflet } from "@/lib/baseMap";

type Tab = "explore" | "deals" | "map" | "trips" | "saved";
type View = { kind: "place"; id: string; from?: Place } | { kind: "trip"; id: string } | { kind: "plan"; tripId?: string; day?: string } | null;
type Where = { lat: number; lon: number; label: string };
const CAT_ICON: Record<LocalCat, typeof Utensils> = {
  food: Utensils, coffee: Coffee, todo: Ticket, outdoors: Trees, nightlife: Wine, family: Baby, groceries: ShoppingCart, shopping: ShoppingBag, gas: Fuel,
  hotels: BedDouble, health: HeartPulse, banks: Landmark, services: Wrench, schools: GraduationCap, worship: HandHeart, parking: CircleParking, transit: Bus,
};
const ALL: LocalCat[] = EVERYDAY_CATS;
/** Places shown at a time; Show more adds as many again. */
const PAGE = 50;
type Found = { places: Place[]; km?: number; more?: boolean };
const hostOf = (url: string) => { try { return new URL(url).host.replace(/^www\./, ""); } catch { return url; } };
const WHEEL = { yes: "Wheelchair accessible", limited: "Partly wheelchair accessible", no: "Not wheelchair accessible" } as const;
const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayLabel = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const timeLabel = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const directions = (p: { lat: number; lon: number; name: string }) => `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}`;
const CREDIT = "Places © OpenStreetMap contributors";
/** A place the app already knows (saved, or a stop in a trip), so it opens even before its details load. */
const knownPlace = (s: { placeId?: string; name: string; cat: LocalCat; kind?: string; lat?: number; lon?: number }): Place | undefined =>
  s.placeId && typeof s.lat === "number" && typeof s.lon === "number" ? { id: s.placeId, name: s.name, cat: s.cat, kind: s.kind || catOf(s.cat).label, lat: s.lat, lon: s.lon } : undefined;

// Lists kept on this device between visits (the owner, Jan 1, 2027: "takes forever to load"), so opening Local Places
// shows the last places for the area at once: up to 30 lists, a week each, the newest kept.
const KEPT_KEY = "arise-local-lists-v1", KEPT_FOR = 7 * 24 * 3600_000, KEPT_MAX = 30;
function readKept(): [string, { at: number } & Found][] {
  try { const v = JSON.parse(localStorage.getItem(KEPT_KEY) || "[]"); return Array.isArray(v) ? v.filter((e) => Array.isArray(e) && typeof e[0] === "string" && e[1] && Array.isArray(e[1].places) && Date.now() - e[1].at < KEPT_FOR) : []; } catch { return []; }
}
function writeKept(m: Map<string, { at: number } & Found>) {
  try { localStorage.setItem(KEPT_KEY, JSON.stringify(Array.from(m.entries()).sort((a, b) => b[1].at - a[1].at).slice(0, KEPT_MAX).map(([k, v]) => [k, { at: v.at, places: v.places.slice(0, 60), km: v.km }]))); } catch { /* storage full: this visit only */ }
}

/** Calls Arise's server; gives up after `timeoutMs` (30 seconds unless said) so nothing spins for ever. */
function useApi() {
  const { token } = useAuth();
  return async <T,>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> => {
    const { timeoutMs = 30_000, ...rest } = init;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), timeoutMs);
    let res: Response, body: any;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...rest, signal: stop.signal, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers || {}) } });
      body = await res.json().catch(() => ({}));
    } catch {
      throw new Error(stop.signal.aborted ? "That's taking too long. Try again in a minute." : "Can't reach Arise right now. Check your connection and try again.");
    } finally { clearTimeout(timer); }
    if (!res.ok) throw new Error(body?.message || "Something went wrong. Try again.");
    return body as T;
  };
}

function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return <span className="inline-flex items-center gap-px" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} strokeWidth={0} fill={value >= i - 0.25 ? "var(--l-gold, #FF9500)" : "var(--l-line, rgba(118,118,128,.3))"} aria-hidden="true" />)}
  </span>;
}
function Score({ p }: { p: Place }) {
  return p.rating?.count ? <span className="l-score"><Star size={11} strokeWidth={0} fill="currentColor" aria-hidden="true" />{p.rating.avg.toFixed(1)}</span> : null;
}
function CatTile({ cat, size = 52 }: { cat: LocalCat; size?: number }) {
  const Icon = CAT_ICON[cat];
  return <span className="grid shrink-0 place-items-center text-white" style={{ width: size, height: size, borderRadius: size * 0.3, background: catOf(cat).color }} aria-hidden="true"><Icon size={Math.round(size * 0.42)} /></span>;
}
/** Share a place: the phone's share sheet, or copied (its name, address and a map link). */
async function sharePlace(p: Place) {
  const url = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
  const text = [p.name, p.address, p.hours ? `Hours: ${p.hours}` : ""].filter(Boolean).join("\n");
  try { if (navigator.share) { await navigator.share({ title: p.name, text, url }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); } catch { window.prompt("Copy:", `${text}\n${url}`); }
}

function PlaceRow({ p, onOpen, saved, onSave }: { p: Place; onOpen: () => void; saved: boolean; onSave: () => void }) {
  const o = openNow(p.hours);
  return <div className="ios-row has-sub" data-testid="local-place">
    <button type="button" onClick={onOpen} style={{ display: "flex", flex: 1, minWidth: 0, alignItems: "center", gap: 12, textAlign: "left" }}>
      <CatTile cat={p.cat} size={44} />
      <span className="ios-row-body" style={{ paddingRight: 4 }}><span className="ios-row-text">
        <span className="ios-row-title" style={{ display: "block", fontWeight: 600 }}>{p.name}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--sec)" }}>{p.rating?.count ? <><b style={{ color: "var(--label)", fontWeight: 600 }}>{p.rating.avg.toFixed(1)}</b><Stars value={p.rating.avg} size={11} />({p.rating.count})</> : "No reviews yet"}</span>
        <span className="ios-row-sub" style={{ display: "block" }}>{[p.kind, p.price, milesText(p.km)].filter(Boolean).join(" · ")}{o !== null && <b style={{ fontWeight: 500, color: o ? "var(--green)" : "var(--red)" }}> · {o ? "Open now" : "Closed"}</b>}</span>
      </span></span>
    </button>
    <button type="button" onClick={onSave} aria-pressed={saved} aria-label={saved ? `Unsave ${p.name}` : `Save ${p.name}`} style={{ padding: "0 16px 0 8px", color: saved ? "var(--a)" : "var(--ter)", alignSelf: "stretch", display: "grid", placeItems: "center" }}><Bookmark size={19} fill={saved ? "currentColor" : "none"} /></button>
  </div>;
}
function Back({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} className="l-btn !min-h-[44px] !px-3" aria-label={label}><ChevronLeft size={18} aria-hidden="true" />{label}</button>;
}
function Note({ children, tone = "soft" }: { children: ReactNode; tone?: "soft" | "bad" }) {
  return <p className={`rounded-2xl px-4 py-3 text-sm ${tone === "bad" ? "l-sunk l-accent" : "l-sunk l-soft"}`} role={tone === "bad" ? "alert" : undefined}>{children}</p>;
}

export default function LocalApp() {
  const api = useApi();
  const { data, setData } = useAppData<LocalData>("local", cleanLocalData);
  const [tab, setTab] = useState<Tab>("explore");
  const [view, setView] = useState<View>(null);
  const [cat, setCat] = useState<LocalCat | "all">("all");
  const [places, setPlaces] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [order, setOrder] = useState<"near" | "top">("near");
  const [q, setQ] = useState("");
  const [searched, setSearched] = useState("");
  const [picking, setPicking] = useState(false);
  const [slow, setSlow] = useState(false);
  const [reach, setReach] = useState<number | undefined>(undefined);
  const [moreComing, setMoreComing] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const where = data.where;

  // Only the newest load or search shows (an older one that finishes late is dropped), and lists already loaded
  // show again at once for 10 minutes, so going between kinds of places is quick.
  const ask = useRef(0);
  const loaded = useRef(new Map<string, { at: number } & Found>(readKept()));
  const redo = useRef<(() => void) | null>(null);
  /** `quiet`: a second ask for a fuller list, with the quick list still showing (no spinner, no error). */
  const run = async (key: string, get: () => Promise<Found>, done?: (r: Found) => void, quiet = false) => {
    const n = ++ask.current;
    if (!quiet) { redo.current = () => void run(key, get, done); setBusy(true); setSlow(false); setErr(""); }
    const later = setTimeout(() => { if (ask.current === n && !quiet) setSlow(true); }, 6000);
    try {
      const r = await get(), list = r.places;
      if (key && !r.more) { loaded.current.set(key, { at: Date.now(), ...r }); writeKept(loaded.current); }
      if (ask.current === n) { setPlaces(list); setReach(r.km); setMoreComing(!!r.more); setShown(PAGE); done?.(r); }
    } catch (e: any) { if (ask.current === n && !quiet) setErr(e.message); if (ask.current === n) setMoreComing(false); }
    finally { clearTimeout(later); if (ask.current === n) { setBusy(false); setSlow(false); } }
  };
  // The server searches 3 km around first and widens (8, 15, 25 km) until it has 40 places or more. When its quick
  // backup answered (the map was busy), it says more are coming and the app asks once more a little later.
  const load = (w: Where, c: LocalCat | "all", again = false, followUp = false) => {
    const key = nearKey(w.lat, w.lon, c), had = loaded.current.get(key);
    setSearched("");
    const show = (h: { places: Place[]; km?: number }) => { ask.current++; setPlaces(h.places); setReach(h.km); setMoreComing(false); setShown(PAGE); setErr(""); setBusy(false); setSlow(false); };
    if (!again && had && Date.now() - had.at < 10 * 60_000) { show(had); return; }
    // Kept on this phone from an earlier visit (up to a week): it shows at once, and a fresh list replaces it quietly.
    if (!again && had && Date.now() - had.at < KEPT_FOR) { show(had); void run(key, () => api<Found>(`/api/local/nearby?lat=${w.lat}&lon=${w.lon}&cats=${(c === "all" ? ALL : [c]).join(",")}`, { timeoutMs: 20_000 }), undefined, true); return; }
    void run(key, () => api<Found>(`/api/local/nearby?lat=${w.lat}&lon=${w.lon}&cats=${(c === "all" ? ALL : [c]).join(",")}`, { timeoutMs: 20_000 }), (r) => {
      if (!r.more || followUp) return;
      const mine = ask.current;
      setTimeout(() => { if (ask.current === mine) load(w, c, true, true); }, 8000);
    }, followUp);
  };
  useEffect(() => { if (where) load(where, cat); }, [where?.lat, where?.lon, cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = q.trim();
    if (!where || text.length < 2) return;
    await run("", () => api<Found>(`/api/local/search?q=${encodeURIComponent(text)}&lat=${where.lat}&lon=${where.lon}`, { timeoutMs: 40_000 }), () => setSearched(text));
  };
  const setWhere = (w: Where) => { setData((d) => ({ ...d, where: w })); setPicking(false); };
  const saved = new Set(data.saved.map((s) => s.placeId));
  const toggleSave = (p: Place) => setData((d) => saved.has(p.id) ? { ...d, saved: d.saved.filter((s) => s.placeId !== p.id) }
    : { ...d, saved: [{ placeId: p.id, name: p.name, cat: p.cat, lat: p.lat, lon: p.lon, kind: p.kind, savedAt: new Date().toISOString() }, ...d.saved] });
  const upcoming = [...data.trips].filter((t) => t.end >= todayKey()).sort((a, b) => a.start.localeCompare(b.start))[0];

  const open = (p: Place) => setView({ kind: "place", id: p.id, from: p });
  const body = (() => {
    if (view?.kind === "place") return <PlaceView id={view.id} from={view.from} where={where} saved={saved.has(view.id)} onSave={toggleSave} trips={data.trips}
      onAddStop={(tripId, stop) => setData((d) => ({ ...d, trips: d.trips.map((t) => (t.id === tripId ? { ...t, stops: [...t.stops, stop] } : t)) }))}
      onNewTrip={(t) => setData((d) => ({ ...d, trips: [...d.trips, t] }))} onBack={() => setView(null)} />;
    if (view?.kind === "trip") { const t = data.trips.find((x) => x.id === view.id); if (t) return <TripView trip={t} onBack={() => setView(null)}
      onChange={(next) => setData((d) => ({ ...d, trips: d.trips.map((x) => (x.id === next.id ? next : x)) }))}
      onDelete={() => { setData((d) => ({ ...d, trips: d.trips.filter((x) => x.id !== t.id) })); setView(null); }}
      onPlan={(day) => setView({ kind: "plan", tripId: t.id, day })} onOpenPlace={(s) => s.placeId && setView({ kind: "place", id: s.placeId, from: knownPlace(s) })} />; }
    if (view?.kind === "plan") return <PlanView where={where} trips={data.trips} tripId={view.tripId} day={view.day} onPick={() => setPicking(true)}
      onBack={() => setView(view.tripId ? { kind: "trip", id: view.tripId } : null)}
      onAdd={(trip, stops) => { setData((d) => { const has = d.trips.some((t) => t.id === trip.id); const merged = { ...trip, stops: [...trip.stops, ...stops] }; return { ...d, trips: has ? d.trips.map((t) => (t.id === trip.id ? merged : t)) : [...d.trips, merged] }; }); setView({ kind: "trip", id: trip.id }); setTab("trips"); }} />;
    if (tab === "deals") return <LocalDeals where={where} data={data} setData={setData} onPickWhere={() => setPicking(true)} />;
    if (tab === "map") return <MapTab where={where} places={places} saved={data.saved} onOpen={(id) => setView({ kind: "place", id, from: places.find((p) => p.id === id) })} />;
    if (tab === "trips") return <TripsTab trips={data.trips} onOpen={(id) => setView({ kind: "trip", id })} onPlan={() => setView({ kind: "plan" })}
      onCreate={(t) => { setData((d) => ({ ...d, trips: [...d.trips, t] })); setView({ kind: "trip", id: t.id }); }} />;
    if (tab === "saved") return <section className="space-y-3">
      {data.saved.length ? <ul>{data.saved.map((s) => <li key={s.placeId}><button type="button" onClick={() => setView({ kind: "place", id: s.placeId, from: knownPlace(s) })} className="flex w-full items-center gap-3 border-t l-line py-3 text-left"><CatTile cat={s.cat} /><span className="min-w-0 flex-1"><b className="block truncate">{s.name}</b><span className="text-[12.5px] l-soft">{s.kind || catOf(s.cat).label}</span></span><Heart size={18} className="l-accent" fill="currentColor" aria-label="Saved" /></button></li>)}</ul>
        : <Note>Tap the heart on any place to keep it here.</Note>}</section>;
    // Explore
    const rated = places.filter((p) => p.rating?.count);
    // Open now, and nearest or top rated first (Dec 31, 2026).
    const shownPlaces = places.filter((p) => !openOnly || openNow(p.hours) === true)
      .sort((a, b) => (order === "top" ? (b.rating?.avg ?? 0) - (a.rating?.avg ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) : 0) || (order === "near" ? (a.km ?? 99) - (b.km ?? 99) : 0));
    // Layout A (the owner's pick, "D and A", Dec 31, 2026): search, Open now and the kinds of places, then each place
    // with its rating, what it is, how far and whether it's open.
    return <section data-testid="local-explore">
      <form onSubmit={search} className="ios-search" style={{ marginTop: 12 }} role="search">
        <Search size={17} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search places near you" aria-label="Search places by name or kind, like pizza, gas or pharmacy" enterKeyHint="search" />
        {q.trim().length >= 2 && <button type="submit" style={{ color: "var(--a)", fontWeight: 600 }} disabled={!where}>Search</button>}
      </form>
      <div className="ios-chips" role="group" aria-label="Kinds of places">
        <button type="button" className="ios-pill" aria-pressed={openOnly} onClick={() => { setOpenOnly((v) => !v); setShown(PAGE); }} data-testid="local-open-now">Open now</button>
        <button type="button" className="ios-pill" aria-pressed={cat === "all" && !searched} onClick={() => { setCat("all"); setSearched(""); if (where && cat === "all") load(where, "all", true); }}>All</button>
        {LOCAL_CATS.map((c) => { const Icon = CAT_ICON[c.id]; return <button key={c.id} type="button" className="ios-pill" aria-pressed={cat === c.id && !searched} onClick={() => { if (where && cat === c.id && searched) load(where, c.id); setCat(c.id); }} data-testid={`local-cat-${c.id}`}><Icon size={14} aria-hidden="true" />{c.label}</button>; })}
      </div>
      {upcoming && <IosGroup style={{ marginTop: 12 }}><IosRow onClick={() => setView({ kind: "trip", id: upcoming.id })} lead={<IosTile color="var(--a)"><CalendarDays size={16} /></IosTile>} title={`${upcoming.name} · ${dayLabel(upcoming.start)}`} sub={`${upcoming.stops.length} ${upcoming.stops.length === 1 ? "stop" : "stops"} planned`} /></IosGroup>}
      {!where ? <div style={{ padding: "12px 16px" }}><WhereCard onPick={() => setPicking(true)} /></div>
        : busy ? <p className="flex items-center gap-2 px-4 py-6 text-sm" style={{ color: "var(--sec)" }} role="status"><Loader2 size={16} className="animate-spin" aria-hidden="true" />{slow ? "Still looking. The map is busy right now, a few more seconds…" : "Finding places…"}</p>
        : err ? <div className="space-y-2 px-4 py-3"><p style={{ color: "var(--red)", fontSize: 15 }} role="alert">{err}</p>
            <button type="button" className="ios-pill is-tint" onClick={() => redo.current?.()}>Try again</button></div>
        : <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "14px 16px 6px", fontSize: 15, color: "var(--sec)" }} data-testid="local-sort">
            <span>{searched ? `${shownPlaces.length} result${shownPlaces.length === 1 ? "" : "s"} for “${searched}”` : `${shownPlaces.length} place${shownPlaces.length === 1 ? "" : "s"} ${reach ? `within ${milesText(reach)} of` : "near"} ${where.label.split(",")[0]}`}</span>
            {places.length > 0 && <button type="button" onClick={() => setOrder(order === "near" ? "top" : "near")} style={{ color: "var(--a)" }}>Sort: {ORDERS.find(([k]) => k === order)![1]}</button>}
          </div>
          {moreComing && <p className="flex items-center gap-2" style={{ padding: "0 16px 8px", fontSize: 13, color: "var(--sec)" }} role="status"><Loader2 size={13} className="animate-spin" aria-hidden="true" />The map is busy, so these are quick results. More places are on their way…</p>}
          {shownPlaces.length ? <IosGroup>{shownPlaces.slice(0, shown).map((p) => <PlaceRow key={p.id} p={p} saved={saved.has(p.id)} onSave={() => toggleSave(p)} onOpen={() => open(p)} />)}</IosGroup>
            : places.length ? <IosEmpty title="Nothing open right now">Places without hours on the map don't show with Open now.</IosEmpty>
            : <IosEmpty title="Nothing here yet">Try another kind of place, or a bigger town nearby.</IosEmpty>}
          {shownPlaces.length > shown && <div style={{ padding: "10px 16px 0" }}><button type="button" className="ios-pill is-tint" style={{ width: "100%", justifyContent: "center", height: 40 }} onClick={() => setShown((n) => n + PAGE)} data-testid="local-show-more">Show more ({shownPlaces.length - shown} more)</button></div>}
          {!rated.length && places.length > 0 && <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>No reviews around here yet. Be the first: open a place you've been to and rate it.</p>}
        </>}
    </section>;
  })();

  const TABS: { id: Tab; label: string }[] = [{ id: "explore", label: "Explore" }, { id: "map", label: "Map" }, { id: "saved", label: "Saved" }, { id: "trips", label: "Plans" }, { id: "deals", label: "Deals" }];
  const place = view?.kind === "place";
  return <IosPage accent={LOCAL_ACCENT} testId="local-app">
    {!view && <>
      <IosLarge title="Local Places & Reviews" sub={<button type="button" onClick={() => setPicking(true)} data-testid="local-where-btn" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--sec)" }}><MapPin size={14} aria-hidden="true" />{where?.label || "Pick a place"} <span style={{ color: "var(--a)" }}>Change</span></button>}
        actions={<IosCircle label="Where to look" onClick={() => setPicking(true)}><LocateFixed size={18} /></IosCircle>} />
      <IosTabs value={tab} onChange={setTab} label="Local Places & Reviews" tabs={TABS.map((t) => ({ ...t, testId: `local-tab-${t.id}` }))} />
    </>}
    {place ? body : tab === "explore" && !view ? body : <div className="local-app" style={{ padding: "12px 16px 0" }}><main>{body}</main></div>}
    <p style={{ padding: "16px 32px 0", fontSize: 11, color: "var(--ter)" }}>{CREDIT}. Ratings and reviews are from people on Arise. Deals are posted by the businesses.</p>
    {picking && <div className="local-app"><WherePicker onClose={() => setPicking(false)} onPick={setWhere} /></div>}
  </IosPage>;
}

function WhereCard({ onPick }: { onPick: () => void }) {
  return <div className="l-card space-y-3 p-5 text-center"><MapPin size={28} className="mx-auto l-accent" aria-hidden="true" />
    <p className="text-lg font-semibold">Where should we look?</p><p className="text-sm l-soft">Use where you are now, or pick any city you're going to.</p>
    <button type="button" className="l-btn l-btn-main w-full" onClick={onPick}>Pick a place</button></div>;
}

function WherePicker({ onClose, onPick }: { onClose: () => void; onPick: (w: Where) => void }) {
  const api = useApi();
  const [q, setQ] = useState("");
  const [list, setList] = useState<Where[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const here = () => {
    if (!navigator.geolocation) { setMsg("This device can't share its location. Type a city instead."); return; }
    setBusy(true); setMsg("");
    navigator.geolocation.getCurrentPosition((pos) => { setBusy(false); onPick({ lat: Math.round(pos.coords.latitude * 1e4) / 1e4, lon: Math.round(pos.coords.longitude * 1e4) / 1e4, label: "Near me" }); },
      () => { setBusy(false); setMsg("Location is off for Arise. Type a city instead, or turn location on in Settings."); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
  };
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setMsg("");
    try { const r = await api<{ places: Where[] }>(`/api/local/where?q=${encodeURIComponent(q.trim())}`); setList(r.places); if (!r.places.length) setMsg("No place by that name. Try a city and state."); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return <QpSheet title="Where should we look?" onClose={onClose} testId="local-where-sheet">
    <div className="local-app space-y-3">
      <button type="button" onClick={here} className="l-btn l-btn-main w-full" disabled={busy}><LocateFixed size={18} aria-hidden="true" />Use my location</button>
      <form onSubmit={find} className="flex gap-2"><label className="sr-only" htmlFor="local-where">City or address</label>
        <input id="local-where" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Denver, CO" className="l-field" />
        <button type="submit" className="l-btn l-btn-ink" disabled={busy || q.trim().length < 2}>Find</button></form>
      {busy && <p className="flex items-center gap-2 text-sm l-soft"><Loader2 size={15} className="animate-spin" aria-hidden="true" />One moment…</p>}
      {msg && <Note tone="bad">{msg}</Note>}
      <ul>{list.map((w) => <li key={`${w.lat},${w.lon}`}><button type="button" onClick={() => onPick(w)} className="flex w-full items-center gap-2 border-t l-line py-3 text-left text-sm font-semibold"><MapPin size={16} className="l-accent" aria-hidden="true" />{w.label}</button></li>)}</ul>
    </div>
  </QpSheet>;
}

function PlaceView({ id, from, where, saved, onSave, trips, onAddStop, onNewTrip, onBack }: {
  id: string; from?: Place; where?: Where; saved: boolean; onSave: (p: Place) => void; trips: Trip[];
  onAddStop: (tripId: string, stop: TripStop) => void; onNewTrip: (t: Trip) => void; onBack: () => void;
}) {
  const api = useApi();
  const [place, setPlace] = useState<Place | undefined>(from);
  const [summary, setSummary] = useState<{ avg: number; count: number; bars: number[] } | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [err, setErr] = useState("");
  const [writing, setWriting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState("");
  useEffect(() => {
    let live = true;
    api<{ place: Place; summary: any; reviews: Review[] }>(`/api/local/place/${encodeURIComponent(id)}${where ? `?lat=${where.lat}&lon=${where.lon}` : ""}`)
      .then((r) => {
        if (!live) return;
        // The map servers may be busy: a place the app already has still opens, with its reviews.
        if (r.place) setPlace(r.place); else if (!from) setErr("This place's details couldn't load right now. Try again in a minute.");
        setSummary(r.summary); setReviews(r.reviews);
      })
      .catch((e) => live && setErr(from ? "Reviews couldn't load right now. Try again in a minute." : e.message));
    return () => { live = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = reviews.find((r) => r.mine);
  if (!place) return <div style={{ padding: "12px 16px" }}><button type="button" onClick={onBack} style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", fontSize: 17 }}><ChevronLeft size={22} />Back</button>{err ? <p style={{ color: "var(--red)", padding: "12px 0" }}>{err}</p> : <p className="flex items-center gap-2 py-4 text-sm" style={{ color: "var(--sec)" }}><Loader2 size={16} className="animate-spin" aria-hidden="true" />Opening…</p>}</div>;
  const Icon = CAT_ICON[place.cat];
  const o = openNow(place.hours);
  // Layout D (the owner's pick, Dec 31, 2026): the place's picture on top, then Directions, Call, Website and Add to
  // plan, and the reviews.
  return <article aria-label={place.name} data-testid="local-place-view">
    <IosHero height={250} style={{ background: `linear-gradient(160deg, ${catOf(place.cat).color}, color-mix(in srgb, ${catOf(place.cat).color} 55%, #000))` }}>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "rgba(255,255,255,.9)" }}><Icon size={84} strokeWidth={1.4} /></div>
      <div style={{ position: "absolute", left: 16, right: 16, top: 14, display: "flex", gap: 10 }}>
        <button type="button" onClick={onBack} aria-label="Back" className="local-hero-btn"><ChevronLeft size={20} /></button>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => void sharePlace(place)} aria-label={`Share ${place.name}`} className="local-hero-btn" data-testid="local-share"><Share2 size={17} /></button>
        <button type="button" onClick={() => onSave(place)} aria-pressed={saved} aria-label={saved ? "Unsave" : "Save"} className="local-hero-btn"><Bookmark size={17} fill={saved ? "currentColor" : "none"} /></button>
      </div>
    </IosHero>
    <IosSheet testId="local-place-sheet">
      <div style={{ padding: "8px 16px 0" }}>
        <div style={{ fontSize: 13, color: "var(--sec)" }}>Local Places &amp; Reviews</div>
        <h2 style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>{place.name}</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 15, color: "var(--sec)", marginTop: 2, flexWrap: "wrap" }}>{summary?.count ? <><b style={{ color: "var(--label)" }}>{summary.avg.toFixed(1)}</b><Stars value={summary.avg} size={13} />({summary.count})</> : "No reviews yet"}{[place.kind, place.price, milesText(place.km)].filter(Boolean).map((x) => <span key={x}> · {x}</span>)}</div>
        {o !== null && <div style={{ fontSize: 15, fontWeight: 600, color: o ? "var(--green)" : "var(--red)", marginTop: 4 }}>{o ? "Open now" : "Closed now"}</div>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, padding: "14px 16px 4px" }}>
        <a className="local-act is-main" href={directions(place)} target="_blank" rel="noreferrer"><Navigation size={20} />Directions</a>
        {place.phone ? <a className="local-act" href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}><Phone size={20} />Call</a> : <span className="local-act is-off"><Phone size={20} />Call</span>}
        {place.website ? <a className="local-act" href={place.website} target="_blank" rel="noreferrer"><Globe size={20} />Website</a> : <span className="local-act is-off"><Globe size={20} />Website</span>}
        <button type="button" className="local-act" onClick={() => setAdding((v) => !v)} aria-expanded={adding}><CalendarDays size={20} />Add to plan</button>
      </div>
      {added && <p style={{ padding: "8px 16px 0", fontSize: 15, color: "var(--green)" }}>{added}</p>}
      {adding && <div className="local-app" style={{ padding: "10px 16px 0" }}><AddToTrip place={place} trips={trips} onNewTrip={onNewTrip} onAdd={(tripId, stop, label) => { onAddStop(tripId, stop); setAdding(false); setAdded(`Added to ${label}.`); }} /></div>}
      <IosGroup style={{ marginTop: 12 }}>
        {place.address && <IosRow lead={<MapPin size={18} color="var(--sec)" />} title={place.address} />}
        {place.hours && <IosRow lead={<Clock size={18} color="var(--sec)" />} title={place.hours} sub={o === null ? undefined : o ? "Open now" : "Closed now"} wrap />}
        {place.phone && <IosRow lead={<Phone size={18} color="var(--sec)" />} title={<a href={`tel:${place.phone.replace(/[^\d+]/g, "")}`} style={{ color: "var(--a)" }}>{place.phone}</a>} />}
        {place.website && <IosRow lead={<Globe size={18} color="var(--sec)" />} title={<a href={place.website} target="_blank" rel="noreferrer" style={{ color: "var(--a)" }}>{hostOf(place.website)}</a>} />}
        {place.cuisine && <IosRow lead={<Utensils size={18} color="var(--sec)" />} title={place.cuisine} />}
        {place.price && <IosRow lead={<DollarSign size={18} color="var(--sec)" />} title={place.price} sub="Price hint from the map" />}
        {place.wheelchair && <IosRow lead={<Accessibility size={18} color="var(--sec)" />} title={WHEEL[place.wheelchair]} />}
        {place.about && <IosRow lead={<Info size={18} color="var(--sec)" />} title={place.about} wrap />}
        {!place.address && !place.hours && !place.phone && !place.website && <IosRow title="No address or hours on the map for this place yet." />}
      </IosGroup>
      {place.features?.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "10px 16px 0" }} data-testid="local-features">{place.features.map((f) => <span key={f} className="ios-pill" style={{ fontSize: 13, height: 26 }}><Check size={12} aria-hidden="true" />{f}</span>)}</div> : null}
      {summary?.count ? <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard><div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ textAlign: "center" }}><div style={{ fontSize: 34, fontWeight: 700 }}>{summary.avg.toFixed(1)}</div><div style={{ fontSize: 12, color: "var(--sec)" }}>out of 5</div></div>
        <div style={{ flex: 1, display: "grid", gap: 3 }}>{[5, 4, 3, 2, 1].map((st, i) => { const n = summary.bars[i] || 0; const w = Math.round((n / summary.count) * 100);
          return <div key={st} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--sec)" }}><span style={{ width: 8 }}>{st}</span><span style={{ flex: 1, height: 4, borderRadius: 2, background: "var(--fill)" }}><span style={{ display: "block", height: "100%", width: `${w}%`, borderRadius: 2, background: "var(--label)" }} /></span></div>; })}</div>
      </div></IosCard></div> : null}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "18px 16px 6px" }}><span style={{ fontSize: 20, fontWeight: 700 }}>Reviews</span>
        <button type="button" onClick={() => setWriting((v) => !v)} aria-expanded={writing} style={{ color: "var(--a)", fontSize: 15 }}>{mine ? "Edit Yours" : "Write a Review"}</button></div>
      {writing && <div className="local-app" style={{ padding: "0 16px 10px" }}><ReviewForm place={place} mine={mine} onDone={(r, st) => { setReviews(r); setSummary(st); setWriting(false); }} /></div>}
      {reviews.length ? <div style={{ padding: "0 16px" }}>{reviews.map((r) => <div key={r.userId} style={{ padding: "10px 0", borderBottom: ".5px solid var(--sep)" }} data-testid="local-review">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><IosAvatar name={r.mine ? "You" : r.author} color="var(--a)" size={26} /><b style={{ fontSize: 15 }}>{r.mine ? "You" : r.author}</b><Stars value={r.rating} size={12} /><span style={{ marginLeft: "auto", fontSize: 13, color: "var(--sec)" }}>{new Date(r.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></div>
        {r.body && <p style={{ marginTop: 6, fontSize: 15, lineHeight: 1.4, whiteSpace: "pre-line" }}>{r.body}</p>}
      </div>)}</div> : err ? <p style={{ padding: "0 16px", color: "var(--red)", fontSize: 15 }}>{err}</p> : <p style={{ padding: "0 16px", color: "var(--sec)", fontSize: 15 }}>No reviews yet. Been here? Yours would be the first.</p>}
    </IosSheet>
    <style>{`.ios .local-hero-btn{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(0,0,0,.28);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}.ios .local-act{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:62px;border-radius:12px;background:var(--card);color:var(--a);font-size:12px;font-weight:600;text-decoration:none}.ios .local-act.is-main{background:var(--a);color:var(--ona)}.ios .local-act.is-off{opacity:.35}`}</style>
  </article>;
}

function ReviewForm({ place, mine, onDone }: { place: Place; mine?: Review; onDone: (r: Review[], s: any) => void }) {
  const api = useApi();
  const [rating, setRating] = useState(mine?.rating || 0);
  const [body, setBody] = useState(mine?.body || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) { setErr("Pick 1 to 5 stars."); return; }
    setBusy(true); setErr("");
    try { const r = await api<{ reviews: Review[]; summary: any }>(`/api/local/reviews/${encodeURIComponent(place.id)}`, { method: "POST", body: JSON.stringify({ rating, body, placeName: place.name, lat: place.lat, lon: place.lon }) }); onDone(r.reviews, r.summary); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setErr("");
    try { const r = await api<{ reviews: Review[]; summary: any }>(`/api/local/reviews/${encodeURIComponent(place.id)}`, { method: "DELETE" }); onDone(r.reviews, r.summary); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <form onSubmit={send} className="l-card space-y-3 p-4" data-testid="local-review-form">
    <fieldset><legend className="mb-2 text-sm font-bold">Your rating</legend>
      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((s) => <button key={s} type="button" onClick={() => setRating(s)} aria-pressed={rating >= s} aria-label={`${s} ${s === 1 ? "star" : "stars"}`} className="grid h-11 w-11 place-items-center rounded-xl l-sunk">
        <Star size={24} strokeWidth={rating >= s ? 0 : 1.6} fill={rating >= s ? "var(--l-gold)" : "none"} aria-hidden="true" /></button>)}</div></fieldset>
    <label className="block text-sm font-bold">What was it like? <span className="font-normal l-faint">(optional)</span>
      <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 1500))} className="l-field mt-1" placeholder="What to order, when to go, good for kids?" /></label>
    {err && <Note tone="bad">{err}</Note>}
    <div className="flex gap-2"><button type="submit" className="l-btn l-btn-main flex-1" disabled={busy}>{busy ? "Posting…" : mine ? "Save my review" : "Post review"}</button>
      {mine && <button type="button" className="l-btn" onClick={remove} disabled={busy}><Trash2 size={16} aria-hidden="true" />Delete</button>}</div>
    <p className="text-[11.5px] l-faint">Your first name and last initial show with your review. No hate, threats, harassment or sexual content.</p>
  </form>;
}

function AddToTrip({ place, trips, onAdd, onNewTrip }: { place: Place; trips: Trip[]; onAdd: (tripId: string, stop: TripStop, label: string) => void; onNewTrip: (t: Trip) => void }) {
  const live = trips.filter((t) => t.end >= todayKey());
  const [tripId, setTripId] = useState(live[0]?.id || "new");
  const trip = trips.find((t) => t.id === tripId);
  const days = trip ? tripDays(trip) : [];
  const [day, setDay] = useState(days[0] || todayKey());
  const [time, setTime] = useState(place.cat === "food" ? "12:00" : place.cat === "nightlife" ? "20:00" : "10:00");
  useEffect(() => { if (trip && !tripDays(trip).includes(day)) setDay(tripDays(trip)[0]); }, [tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = () => {
    const stop: TripStop = { id: makeId(), placeId: place.id, name: place.name, cat: place.cat, lat: place.lat, lon: place.lon, day, time };
    if (trip) { onAdd(trip.id, stop, `${trip.name}, ${dayLabel(day)}`); return; }
    const t: Trip = { id: makeId(), name: `${dayLabel(day)} out`, start: day, end: day, stops: [] };
    onNewTrip(t); onAdd(t.id, stop, t.name);
  };
  return <div className="l-card space-y-3 p-4" data-testid="local-add-to-trip">
    <label className="block text-sm font-bold">Trip
      <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="l-field mt-1">
        {live.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}<option value="new">A new day out</option></select></label>
    <div className="grid grid-cols-2 gap-2">
      <label className="block text-sm font-bold">Day{trip ? <select value={day} onChange={(e) => setDay(e.target.value)} className="l-field mt-1">{days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select>
        : <input type="date" value={day} min={todayKey()} onChange={(e) => setDay(e.target.value || todayKey())} className="l-field mt-1" />}</label>
      <label className="block text-sm font-bold">Time<input type="time" value={time} onChange={(e) => setTime(e.target.value || "10:00")} className="l-field mt-1" /></label>
    </div>
    <button type="button" className="l-btn l-btn-main w-full" onClick={add}><Check size={17} aria-hidden="true" />Add {place.name.length > 22 ? "it" : place.name}</button>
  </div>;
}

function TripsTab({ trips, onOpen, onCreate, onPlan }: { trips: Trip[]; onOpen: (id: string) => void; onCreate: (t: Trip) => void; onPlan: () => void }) {
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [start, setStart] = useState(todayKey());
  const [end, setEnd] = useState(todayKey());
  const [budget, setBudget] = useState("");
  const sorted = [...trips].sort((a, b) => b.start.localeCompare(a.start));
  return <section className="space-y-3">
    <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Trips</h2><button type="button" className="l-btn l-btn-main" onClick={() => setMaking((v) => !v)} aria-expanded={making}><Plus size={17} aria-hidden="true" />New trip</button></div>
    <button type="button" onClick={onPlan} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left" style={{ background: "var(--l-accent-soft)", color: "var(--l-accent-ink)" }}>
      <Sparkles size={22} aria-hidden="true" /><span><b className="block">Plan a day with Ari</b><span className="text-[13px]">Tell Ari who's going and what you like. It picks real places nearby.</span></span></button>
    {making && <form className="l-card space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); onCreate({ id: makeId(), name: name.trim() || "My trip", start, end: end < start ? start : end, stops: [], ...(Number(budget) > 0 ? { budget: Math.round(Number(budget)) } : {}) }); setMaking(false); setName(""); }}>
      <label className="block text-sm font-bold">Name<input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="Denver weekend" className="l-field mt-1" /></label>
      <div className="grid grid-cols-2 gap-2"><label className="block text-sm font-bold">First day<input type="date" value={start} onChange={(e) => setStart(e.target.value || todayKey())} className="l-field mt-1" /></label>
        <label className="block text-sm font-bold">Last day<input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value || start)} className="l-field mt-1" /></label></div>
      <label className="block text-sm font-bold">Budget <span className="font-normal l-faint">(optional)</span><input inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, "").slice(0, 7))} placeholder="$600" className="l-field mt-1" /></label>
      <button type="submit" className="l-btn l-btn-ink w-full">Make the trip</button></form>}
    {sorted.length ? <ul>{sorted.map((t) => <li key={t.id}><button type="button" onClick={() => onOpen(t.id)} className="flex w-full items-center gap-3 border-t l-line py-3 text-left">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl l-sunk"><CalendarDays size={20} className="l-accent" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><b className="block truncate">{t.name}</b><span className="text-[12.5px] l-soft">{dayLabel(t.start)}{t.end !== t.start ? ` to ${dayLabel(t.end)}` : ""} · {t.stops.length} {t.stops.length === 1 ? "stop" : "stops"}</span></span></button></li>)}</ul>
      : !making && <Note>No trips yet. Make one, then add places to it from any place's page.</Note>}
  </section>;
}

function TripView({ trip, onBack, onChange, onDelete, onPlan, onOpenPlace }: { trip: Trip; onBack: () => void; onChange: (t: Trip) => void; onDelete: () => void; onPlan: (day: string) => void; onOpenPlace: (stop: TripStop) => void }) {
  const days = tripDays(trip);
  const [day, setDay] = useState(days.includes(todayKey()) ? todayKey() : days[0]);
  const [confirm, setConfirm] = useState(false);
  const stops = stopsOn(trip, day);
  return <article className="space-y-4" aria-label={trip.name}>
    <div className="flex items-center justify-between"><Back onClick={onBack} label="Trips" /><button type="button" className="l-btn l-btn-main" onClick={() => onPlan(day)}><Sparkles size={16} aria-hidden="true" />Plan with Ari</button></div>
    <div><span className="text-xs font-semibold tracking-[.1em] l-accent">{dayLabel(trip.start)}{trip.end !== trip.start ? ` – ${dayLabel(trip.end)}` : ""}</span><h2 className="text-2xl font-semibold leading-tight">{trip.name}</h2>
      {trip.budget ? <p className="text-sm l-soft">Budget ${trip.budget.toLocaleString()}</p> : null}</div>
    {days.length > 1 && <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Days">{days.map((d) => <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => setDay(d)} className="l-chip !min-h-[52px] !rounded-2xl" aria-pressed={d === day}>{dayLabel(d)}</button>)}</div>}
    {stops.length ? <ol className="space-y-0">{stops.map((s, i) => <li key={s.id} className="flex gap-3">
      <span className="w-16 shrink-0 pt-2 text-[12.5px] font-bold l-soft">{timeLabel(s.time)}</span>
      <span className="flex flex-col items-center"><CatTile cat={s.cat} size={36} />{i < stops.length - 1 && <span className="my-1 w-0.5 flex-1 l-sunk" style={{ minHeight: 16 }} />}</span>
      <span className="min-w-0 flex-1 pb-4"><button type="button" disabled={!s.placeId} onClick={() => s.placeId && onOpenPlace(s)} className="block max-w-full truncate text-left text-[15px] font-bold">{s.name}</button>
        <span className="mt-1 flex flex-wrap gap-2">
          <label className="text-[12px] l-soft">Time <input type="time" value={s.time} onChange={(e) => e.target.value && onChange({ ...trip, stops: trip.stops.map((x) => (x.id === s.id ? { ...x, time: e.target.value } : x)) })} className="rounded-lg l-sunk px-2 py-1 text-[12px]" /></label>
          {s.lat !== undefined && s.lon !== undefined && <a className="text-[12px] font-bold l-accent" href={directions({ lat: s.lat, lon: s.lon, name: s.name })} target="_blank" rel="noreferrer">Directions</a>}
          <button type="button" className="text-[12px] font-bold l-soft" onClick={() => onChange({ ...trip, stops: trip.stops.filter((x) => x.id !== s.id) })}>Remove</button>
        </span></span>
    </li>)}</ol> : <Note>Nothing planned on {dayLabel(day)} yet. Add places from Explore, or let Ari plan the day.</Note>}
    <div className="pt-2">{confirm ? <div className="flex items-center gap-2"><span className="text-sm">Delete this trip?</span><button type="button" className="l-btn" onClick={onDelete}>Delete</button><button type="button" className="l-btn" onClick={() => setConfirm(false)}>Keep it</button></div>
      : <button type="button" className="text-sm font-bold l-soft" onClick={() => setConfirm(true)}>Delete trip</button>}</div>
  </article>;
}

function PlanView({ where, trips, tripId, day: startDay, onBack, onAdd, onPick }: { where?: Where; trips: Trip[]; tripId?: string; day?: string; onBack: () => void; onAdd: (trip: Trip, stops: TripStop[]) => void; onPick: () => void }) {
  const api = useApi();
  const trip = trips.find((t) => t.id === tripId);
  const [day, setDay] = useState(startDay || todayKey());
  const [people, setPeople] = useState(2);
  const [kids, setKids] = useState(false);
  const [wants, setWants] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [plan, setPlan] = useState<{ summary: string; stops: { place: Place; time: string; note: string }[] } | null>(null);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!where) { onPick(); return; }
    setBusy(true); setErr(""); setPlan(null);
    try { setPlan(await api(`/api/local/plan`, { method: "POST", body: JSON.stringify({ lat: where.lat, lon: where.lon, day, people, kids, wants }), timeoutMs: 75_000 })); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const addAll = () => {
    if (!plan) return;
    const target: Trip = trip ?? { id: makeId(), name: `${dayLabel(day)} out`, start: day, end: day, stops: [] };
    onAdd(target, plan.stops.map((s) => ({ id: makeId(), placeId: s.place.id, name: s.place.name, cat: s.place.cat, lat: s.place.lat, lon: s.place.lon, day, time: s.time, ...(s.note ? { note: s.note } : {}) })));
  };
  return <section className="space-y-4" aria-label="Plan a day with Ari">
    <Back onClick={onBack} />
    <h2 className="flex items-center gap-2 text-2xl font-semibold"><Sparkles size={22} className="l-accent" aria-hidden="true" />Plan a day with Ari</h2>
    <form onSubmit={ask} className="l-card space-y-3 p-4">
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm font-bold">Day{trip ? <select value={day} onChange={(e) => setDay(e.target.value)} className="l-field mt-1">{tripDays(trip).map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select>
          : <input type="date" value={day} min={todayKey()} onChange={(e) => setDay(e.target.value || todayKey())} className="l-field mt-1" />}</label>
        <label className="block text-sm font-bold">People<input type="number" min={1} max={20} value={people} onChange={(e) => setPeople(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} className="l-field mt-1" /></label>
      </div>
      <label className="flex min-h-[44px] items-center justify-between text-sm font-bold"><span className="flex items-center gap-2"><Users size={17} aria-hidden="true" />Kids are coming</span><input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} className="h-5 w-5" style={{ accentColor: "var(--l-accent)" }} /></label>
      <label className="block text-sm font-bold">What do you like? <span className="font-normal l-faint">(optional)</span><input value={wants} onChange={(e) => setWants(e.target.value.slice(0, 300))} placeholder="Tacos, a museum, something outdoors" className="l-field mt-1" /></label>
      <button type="submit" className="l-btn l-btn-main w-full" disabled={busy}>{busy ? <><Loader2 size={17} className="animate-spin" aria-hidden="true" />Ari is planning…</> : where ? `Plan it around ${where.label}` : "Pick a place first"}</button>
    </form>
    {err && <Note tone="bad">{err}</Note>}
    {plan && <div className="space-y-3" data-testid="local-plan">
      {plan.summary && <p className="text-[15px]">{plan.summary}</p>}
      <ol className="l-card divide-y p-2" style={{ borderColor: "var(--l-line)" }}>{plan.stops.map((s) => <li key={s.place.id} className="flex items-center gap-3 p-2">
        <span className="w-16 shrink-0 text-[12.5px] font-bold l-soft">{timeLabel(s.time)}</span><CatTile cat={s.place.cat} size={36} />
        <span className="min-w-0 flex-1"><b className="block truncate text-sm">{s.place.name}</b><span className="block truncate text-[12px] l-soft">{s.note || s.place.kind}</span></span><Score p={s.place} /></li>)}</ol>
      <button type="button" className="l-btn l-btn-ink w-full" onClick={addAll}><Check size={17} aria-hidden="true" />Add all to {trip ? trip.name : dayLabel(day)}</button>
      <p className="text-[11.5px] l-faint">Ari picks from places on the map. Check hours before you go.</p>
    </div>}
  </section>;
}

function MapTab({ where, places, saved, onOpen }: { where?: Where; places: Place[]; saved: LocalData["saved"]; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const [err, setErr] = useState("");
  const pins = useMemo(() => {
    const seen = new Set(places.map((p) => p.id));
    return [...places.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon, label: p.rating?.count ? `★ ${p.rating.avg.toFixed(1)}` : p.name.slice(0, 18), saved: saved.some((s) => s.placeId === p.id) })),
      ...saved.filter((s) => !seen.has(s.placeId)).map((s) => ({ id: s.placeId, lat: s.lat, lon: s.lon, label: s.name.slice(0, 18), saved: true }))];
  }, [places, saved]);
  useEffect(() => {
    if (!where || !box.current) return;
    let alive = true;
    loadLeaflet().then(async (L) => {
      if (!alive || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([where.lat, where.lon], 14);
        const night = !!document.querySelector(".todo-night, .hub-night, .dark");
        void addBaseMap(map.current, night ? "dark" : "light");
      } else map.current.setView([where.lat, where.lon], map.current.getZoom());
      layer.current?.remove();
      layer.current = L.layerGroup().addTo(map.current);
      L.marker([where.lat, where.lon], { icon: L.divIcon({ className: "", html: '<span class="l-pin is-me">You</span>', iconSize: [0, 0] }), keyboard: false }).addTo(layer.current);
      for (const p of pins) {
        const el = document.createElement("span");
        el.className = `l-pin${p.saved ? " is-saved" : ""}`; el.textContent = p.label;
        const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: "", html: el.outerHTML, iconSize: [0, 0] }), title: p.label, alt: p.label });
        m.on("click", () => onOpen(p.id));
        m.addTo(layer.current);
      }
    }).catch(() => alive && setErr("The map couldn't load. Check your connection."));
    return () => { alive = false; };
  }, [where?.lat, where?.lon, pins]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);
  if (!where) return <WhereCard onPick={() => document.querySelector<HTMLButtonElement>(".local-app header button")?.click()} />;
  return <section className="space-y-3"><h2 className="text-xl font-semibold">Map</h2>
    {err ? <Note tone="bad">{err}</Note> : <div ref={box} className="l-map" role="region" aria-label="Map of places" data-testid="local-map" />}
    <p className="text-[12.5px] l-soft">Stars show Arise ratings. Coral pins are your saved places. Tap a pin to open it.</p></section>;
}
