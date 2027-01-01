// Arise Local (shared/local.ts, server/local.ts): places near you, Arise's own reviews, a map, saved places and trips,
// and Ari to plan a day from real places. A premium plugin that opens inside LifeHub, FamilyHub and WorkHub.
// Dec 13, 2026: Deals (deals businesses post, coupon codes, what you saved: LocalDeals.tsx) and the quiet look (QuietKit).
// The owner picked prototypes 1, 2 and 3 in one (Dec 12, 2026), then "first 2": places from a data provider
// (OpenStreetMap, free and open) plus our own reviews. Deals are posted by the businesses themselves (LocalDeals.tsx); nothing is made up.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Baby, CalendarDays, Check, ChevronLeft, Clock, Coffee, Globe, Heart, Loader2, LocateFixed, MapPin, Navigation, Pencil, Phone,
  Plus, Search, Share2, ShoppingBag, Sparkles, Star, Ticket, Trash2, Trees, Users, Utensils, Wine,
} from "lucide-react";
import { openNow } from "@shared/openingHours";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { useAppData } from "@/lib/cloudDocs";
import {
  LOCAL_CATS, catOf, cleanLocalData, milesText, stopsOn, tripDays,
  type LocalCat, type LocalData, type Place, type Review, type Trip, type TripStop,
} from "@shared/local";
import "./local.css";
import LocalDeals from "./LocalDeals";
import { QpHead, QpPage, QpSheet, QpTabs } from "@/components/quiet-plugin/QuietKit";
import { addBaseMap, loadLeaflet } from "@/lib/baseMap";

type Tab = "explore" | "deals" | "map" | "trips" | "saved";
type View = { kind: "place"; id: string; from?: Place } | { kind: "trip"; id: string } | { kind: "plan"; tripId?: string; day?: string } | null;
type Where = { lat: number; lon: number; label: string };
const CAT_ICON: Record<LocalCat, typeof Utensils> = { food: Utensils, coffee: Coffee, todo: Ticket, outdoors: Trees, nightlife: Wine, family: Baby, shopping: ShoppingBag };
const ALL: LocalCat[] = ["food", "coffee", "todo", "outdoors"];
const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayLabel = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const timeLabel = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const directions = (p: { lat: number; lon: number; name: string }) => `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}`;
const CREDIT = "Places © OpenStreetMap contributors";
/** A place the app already knows (saved, or a stop in a trip), so it opens even before its details load. */
const knownPlace = (s: { placeId?: string; name: string; cat: LocalCat; kind?: string; lat?: number; lon?: number }): Place | undefined =>
  s.placeId && typeof s.lat === "number" && typeof s.lon === "number" ? { id: s.placeId, name: s.name, cat: s.cat, kind: s.kind || catOf(s.cat).label, lat: s.lat, lon: s.lon } : undefined;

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
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} strokeWidth={0} fill={value >= i - 0.25 ? "var(--l-gold)" : "var(--l-line)"} aria-hidden="true" />)}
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

function PlaceRow({ p, onOpen }: { p: Place; onOpen: () => void }) {
  return <li><button type="button" onClick={onOpen} className="flex w-full items-center gap-3 border-t l-line py-3 text-left">
    <CatTile cat={p.cat} />
    <span className="min-w-0 flex-1"><b className="block truncate text-[15px]">{p.name}</b>
      <span className="block truncate text-[12.5px] l-soft">{[p.kind, milesText(p.km)].filter(Boolean).join(" · ")}</span>
      <span className="block text-[12px] l-faint">{(() => { const o = openNow(p.hours); return o === null ? null : <b className={o ? "text-emerald-600" : "text-rose-600"} style={{ fontWeight: 600 }}>{o ? "Open now" : "Closed"} · </b>; })()}{p.rating?.count ? `${p.rating.count} ${p.rating.count === 1 ? "review" : "reviews"} on Arise` : "No reviews yet"}</span></span>
    <Score p={p} />
  </button></li>;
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
  const where = data.where;

  // Only the newest load or search shows (an older one that finishes late is dropped), and lists already loaded
  // show again at once for 10 minutes, so going between kinds of places is quick.
  const ask = useRef(0);
  const loaded = useRef(new Map<string, { at: number; places: Place[] }>());
  const redo = useRef<(() => void) | null>(null);
  const run = async (key: string, get: () => Promise<Place[]>, done?: () => void) => {
    const n = ++ask.current;
    redo.current = () => void run(key, get, done);
    setBusy(true); setSlow(false); setErr("");
    const later = setTimeout(() => { if (ask.current === n) setSlow(true); }, 6000);
    try { const list = await get(); if (key) loaded.current.set(key, { at: Date.now(), places: list }); if (ask.current === n) { setPlaces(list); done?.(); } }
    catch (e: any) { if (ask.current === n) setErr(e.message); }
    finally { clearTimeout(later); if (ask.current === n) { setBusy(false); setSlow(false); } }
  };
  const load = (w: Where, c: LocalCat | "all", again = false) => {
    const key = `${w.lat.toFixed(3)},${w.lon.toFixed(3)}:${c}`, had = loaded.current.get(key);
    setSearched("");
    if (!again && had && Date.now() - had.at < 10 * 60_000) { ask.current++; setPlaces(had.places); setErr(""); setBusy(false); setSlow(false); return; }
    void run(key, async () => (await api<{ places: Place[] }>(`/api/local/nearby?lat=${w.lat}&lon=${w.lon}&cats=${(c === "all" ? ALL : [c]).join(",")}&km=${c === "outdoors" ? 10 : 4}`)).places);
  };
  useEffect(() => { if (where) load(where, cat); }, [where?.lat, where?.lon, cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = q.trim();
    if (!where || text.length < 2) return;
    await run("", async () => (await api<{ places: Place[] }>(`/api/local/search?q=${encodeURIComponent(text)}&lat=${where.lat}&lon=${where.lon}`)).places, () => setSearched(text));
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
    return <section className="space-y-4">
      <form onSubmit={search} className="flex gap-2" role="search">
        <label className="flex flex-1 items-center gap-2 rounded-2xl l-sunk px-3"><Search size={18} className="l-soft" aria-hidden="true" /><span className="sr-only">Search places</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tacos, museums, parks…" className="min-h-[46px] flex-1 bg-transparent text-[15px] outline-none" /></label>
        <button type="submit" className="l-btn l-btn-ink" disabled={!where || q.trim().length < 2}>Search</button>
      </form>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Kinds of places">
        <button type="button" className="l-chip" aria-pressed={cat === "all" && !searched} onClick={() => { setCat("all"); setSearched(""); if (where && cat === "all") load(where, "all", true); }}>All</button>
        {LOCAL_CATS.map((c) => <button key={c.id} type="button" className="l-chip" aria-pressed={cat === c.id && !searched} onClick={() => setCat(c.id)}>{c.label}</button>)}
      </div>
      {upcoming && <button type="button" onClick={() => setView({ kind: "trip", id: upcoming.id })} className="flex w-full items-center gap-3 rounded-2xl p-3 text-left l-btn-ink" style={{ background: "var(--l-ink-btn)", color: "var(--l-ink-btn-text)" }}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: "var(--l-accent)", color: "var(--l-accent-text)" }}><CalendarDays size={20} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><b className="block truncate">{upcoming.name} · {dayLabel(upcoming.start)}</b><span className="text-[12.5px] opacity-80">{upcoming.stops.length} {upcoming.stops.length === 1 ? "stop" : "stops"} planned</span></span>
      </button>}
      {!where ? <WhereCard onPick={() => setPicking(true)} />
        : busy ? <p className="flex items-center gap-2 py-6 text-sm l-soft" role="status"><Loader2 size={16} className="animate-spin" aria-hidden="true" />{slow ? "Still looking. The map is busy right now, a few more seconds…" : "Finding places…"}</p>
        : err ? <div className="space-y-2"><Note tone="bad">{err}</Note>
            <button type="button" className="l-btn" onClick={() => redo.current?.()}>Try again</button></div>
        : <>
          {searched ? <h2 className="text-lg font-semibold">Results for “{searched}”</h2>
            : <h2 className="text-lg font-semibold">{rated.length ? "Top rated near you" : "Near you"}</h2>}
          {places.length > 0 && <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Sort and filter" data-testid="local-sort">
            <button type="button" className="l-chip" aria-pressed={openOnly} onClick={() => setOpenOnly((v) => !v)} data-testid="local-open-now">Open now</button>
            {([["near", "Nearest"], ["top", "Top rated"]] as const).map(([k, l]) => <button key={k} type="button" className="l-chip" aria-pressed={order === k} onClick={() => setOrder(k)}>{l}</button>)}
          </div>}
          {shownPlaces.length ? <ul>{shownPlaces.slice(0, 40).map((p) => <PlaceRow key={p.id} p={p} onOpen={() => open(p)} />)}</ul>
            : places.length ? <Note>Nothing open right now that we know of. Places without hours on the map don't show with Open now.</Note>
            : <Note>Nothing mapped here for that yet. Try another kind of place, or a bigger town nearby.</Note>}
          {!rated.length && places.length > 0 && <Note>No reviews around here yet. Be the first: open a place you've been to and rate it.</Note>}
        </>}
    </section>;
  })();

  const TABS: { id: Tab; label: string }[] = [{ id: "explore", label: "Explore" }, { id: "deals", label: "Deals" }, { id: "map", label: "Map" }, { id: "trips", label: "Trips" }, { id: "saved", label: "Saved" }];
  return <QpPage className="local-app mx-auto max-w-3xl" testId="local-app">
    {!view && <>
      <QpHead trail="Arise Local" title={TABS.find((t) => t.id === tab)!.label}
        sub={<button type="button" onClick={() => setPicking(true)} className="l-where" data-testid="local-where-btn"><MapPin size={14} aria-hidden="true" />{where?.label || "Pick a place"}<span className="l-faint">Change</span></button>} />
      <QpTabs value={tab} onChange={setTab} label="Arise Local" tabs={TABS.map((t) => ({ ...t, testId: `local-tab-${t.id}` }))} />
    </>}
    <main className="pt-3">{body}</main>
    <p className="pt-4 text-[11px] l-faint">{CREDIT}. Ratings and reviews are from people on Arise. Deals are posted by the businesses.</p>
    {picking && <WherePicker onClose={() => setPicking(false)} onPick={setWhere} />}
  </QpPage>;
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
  if (!place) return <div className="space-y-4"><Back onClick={onBack} />{err ? <Note tone="bad">{err}</Note> : <p className="flex items-center gap-2 text-sm l-soft"><Loader2 size={16} className="animate-spin" aria-hidden="true" />Opening…</p>}</div>;
  return <article className="space-y-4" aria-label={place.name}>
    <div className="flex items-center justify-between"><Back onClick={onBack} />
      <button type="button" onClick={() => void sharePlace(place)} className="l-btn !px-3" aria-label={`Share ${place.name}`} data-testid="local-share"><Share2 size={18} aria-hidden="true" />Share</button>
      <button type="button" onClick={() => onSave(place)} className="l-btn !px-3" aria-pressed={saved}><Heart size={18} className="l-accent" fill={saved ? "currentColor" : "none"} aria-hidden="true" />{saved ? "Saved" : "Save"}</button></div>
    <div className="flex items-start gap-3"><CatTile cat={place.cat} size={60} />
      <div className="min-w-0"><h2 className="text-2xl font-semibold leading-tight">{place.name}</h2><p className="text-sm l-soft">{[place.kind, milesText(place.km)].filter(Boolean).join(" · ")}</p></div></div>
    <div className="l-card flex items-center gap-4 p-4">
      <div className="text-center"><b className="block text-3xl font-semibold l-rate">{summary?.count ? summary.avg.toFixed(1) : "–"}</b><Stars value={summary?.avg || 0} size={12} /><span className="mt-1 block text-[11.5px] l-soft">{summary?.count || 0} {summary?.count === 1 ? "review" : "reviews"}</span></div>
      <div className="flex-1 space-y-1">{[5, 4, 3, 2, 1].map((s, i) => { const n = summary?.bars[i] || 0; const w = summary?.count ? Math.round((n / summary.count) * 100) : 0;
        return <div key={s} className="flex items-center gap-2 text-[12px] l-soft"><span className="w-2">{s}</span><span className="h-1.5 flex-1 rounded-full l-sunk"><span className="block h-full rounded-full" style={{ width: `${w}%`, background: "var(--l-rate)" }} /></span></div>; })}</div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <a className="l-btn" href={directions(place)} target="_blank" rel="noreferrer"><Navigation size={17} aria-hidden="true" />Directions</a>
      <button type="button" className="l-btn l-btn-ink" onClick={() => setAdding((v) => !v)} aria-expanded={adding}><CalendarDays size={17} aria-hidden="true" />Add to a trip</button>
    </div>
    {added && <Note>{added}</Note>}
    {adding && <AddToTrip place={place} trips={trips} onNewTrip={onNewTrip} onAdd={(tripId, stop, label) => { onAddStop(tripId, stop); setAdding(false); setAdded(`Added to ${label}.`); }} />}
    <dl className="l-card space-y-2 p-4 text-sm">
      {place.address && <div className="flex gap-2"><dt className="sr-only">Address</dt><MapPin size={16} className="mt-0.5 l-soft" aria-hidden="true" /><dd>{place.address}</dd></div>}
      {place.hours && <div className="flex gap-2"><dt className="sr-only">Hours</dt><Clock size={16} className="mt-0.5 l-soft" aria-hidden="true" /><dd>{place.hours}</dd></div>}
      {place.phone && <div className="flex gap-2"><dt className="sr-only">Phone</dt><Phone size={16} className="mt-0.5 l-soft" aria-hidden="true" /><dd><a className="underline" href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}>{place.phone}</a></dd></div>}
      {place.website && <div className="flex gap-2"><dt className="sr-only">Website</dt><Globe size={16} className="mt-0.5 l-soft" aria-hidden="true" /><dd className="min-w-0 truncate"><a className="underline" href={place.website} target="_blank" rel="noreferrer">{place.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a></dd></div>}
      {!place.address && !place.hours && !place.phone && !place.website && <dd className="l-soft">No address or hours on the map for this place yet.</dd>}
    </dl>
    <section className="space-y-2" aria-label="Reviews">
      <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">Reviews</h3>
        <button type="button" className="l-btn l-btn-main" onClick={() => setWriting((v) => !v)} aria-expanded={writing}>{mine ? <><Pencil size={16} aria-hidden="true" />Edit yours</> : <><Plus size={16} aria-hidden="true" />Write one</>}</button></div>
      {writing && <ReviewForm place={place} mine={mine} onDone={(r, s) => { setReviews(r); setSummary(s); setWriting(false); }} />}
      {reviews.length ? <ul className="space-y-0">{reviews.map((r) => <li key={r.userId} className="border-t l-line py-3">
        <div className="flex items-center gap-2"><b className="text-sm">{r.mine ? "You" : r.author}</b><Stars value={r.rating} size={12} /><span className="ml-auto text-[12px] l-faint">{new Date(r.updatedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span></div>
        {r.body && <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed">{r.body}</p>}
      </li>)}</ul> : err ? <Note tone="bad">{err}</Note> : <Note>No reviews yet. Been here? Yours would be the first.</Note>}
    </section>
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
