// Arise Screen (LifeHub and FamilyHub section "screen", WorkHub tab "screen"): movies and shows as a full-screen
// swipe feed with the trailer on every card, that learns what you like (shared/screenFeed.ts). Titles, posters and
// trailers come from TMDB through server/screenFeed.ts; trailers play through a small page on our server, because
// YouTube's player won't play inside the iPhone app's own pages. The taste and the watchlist are kept on this device
// and on the account, so every device shares them. Student accounts only ever get family-friendly titles.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, Check, Clapperboard, EyeOff, Heart, Info, Loader2, Play, Search, Share2, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { SwipeFeed, type SwipeFeedHandle } from "@/components/swipe/SwipeFeed";
import { tap } from "@/lib/celebrate";
import { API_BASE } from "@/lib/queryClient";
import {
  GENRES, SAFE_GENRES, cleanProfile, freshCards, img, learn, markSeen, mergeProfiles, newProfile, nextAsk, onWatchlist, stayed, toggleWatchlist, weave,
  type Ask, type GenreId, type Lane, type ScreenDetails, type ScreenProfile, type ScreenTitle, type Signal,
} from "@shared/screenFeed";

type Props = { say: (m: string) => void; token?: string | null; student?: boolean; userId?: number };
type Mode = { kind: "you" } | { kind: "trend" } | { kind: "search"; q: string };
const AMBER = "#fbbf24";
const KEY = (uid?: number) => `arise-screen-profile:${uid ?? "me"}`;
const readLocal = (uid?: number): ScreenProfile | null => { try { const v = localStorage.getItem(KEY(uid)); return v ? cleanProfile(JSON.parse(v)) : null; } catch { return null; } };
const writeLocal = (uid: number | undefined, p: ScreenProfile) => { try { localStorage.setItem(KEY(uid), JSON.stringify(p)); } catch { /* this visit only */ } };
const random = Math.random;
const why: Record<Lane, string> = { seed: "More like what you loved", genre: "Picked for your taste", trend: "Trending this week", explore: "Something new to try" };
const genreLabel = (g: GenreId) => GENRES.find((x) => x.id === g)?.label ?? g;

function useProfile(token: string | null | undefined, uid: number | undefined, student: boolean) {
  const [profile, setProfile] = useState<ScreenProfile | null>(() => readLocal(uid));
  const [synced, setSynced] = useState(false);
  const ref = useRef(profile);
  ref.current = profile;
  const auth = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : undefined), [token]);
  useEffect(() => {
    if (!auth) { setSynced(true); return; }
    let live = true;
    fetch(`${API_BASE}/api/screen/profile`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (!live) return;
      const theirs = b?.profile ? cleanProfile(b.profile) : null;
      if (theirs) setProfile((mine) => (mine ? mergeProfiles(mine, theirs) : theirs));
    }).catch(() => {}).finally(() => live && setSynced(true));
    return () => { live = false; };
  }, [auth]);
  const timer = useRef<number>();
  const push = useCallback(() => {
    const p = ref.current;
    if (!p || !auth) return;
    void fetch(`${API_BASE}/api/screen/profile`, { method: "PUT", keepalive: true, headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ profile: p }) }).catch(() => {});
  }, [auth]);
  useEffect(() => {
    if (!profile) return;
    writeLocal(uid, profile);
    if (!synced) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(push, 4000);
  }, [profile, synced, uid, push]);
  useEffect(() => { const bye = () => push(); window.addEventListener("pagehide", bye); return () => { window.removeEventListener("pagehide", bye); push(); }; }, [push]);
  const shown = profile && student ? { ...profile, familyOnly: true } : profile;
  return { profile: shown, setProfile, ref, auth };
}

/** One full-screen card: the backdrop (or the trailer, once it plays), what it is, why it's here, and the buttons. */
function Card({ c, active, near, saved, d, sound, onSound, onSave, onSeen, onShare, onNope, onInfo }: {
  c: ScreenTitle; active: boolean; near: boolean; saved: boolean; d?: ScreenDetails; sound: boolean;
  onSound: () => void; onSave: () => void; onSeen: () => void; onShare: () => void; onNope: () => void; onInfo: () => void;
}) {
  const [play, setPlay] = useState(false);
  // The trailer starts on its own a moment after the card settles (muted, like any feed), and stops when you move on.
  useEffect(() => { if (!active || !(d?.trailer || d?.video)) { setPlay(false); return; } const t = window.setTimeout(() => setPlay(true), 650); return () => window.clearTimeout(t); }, [active, d?.trailer, d?.video]);
  const pic = img(c.backdrop || c.poster, c.backdrop ? "w1280" : "w780");
  const meta = [c.year, c.kind === "tv" ? "Series" : "Movie", d?.runtime, c.genres.slice(0, 2).map(genreLabel).join(" · "), d?.cert].filter(Boolean).join(" · ");
  const rail = (label: string, icon: ReactNode, on: () => void, testid?: string) => <button type="button" onClick={on} aria-label={label} data-testid={testid}
    className="flex min-h-12 min-w-12 flex-col items-center gap-1 text-white [filter:drop-shadow(0_1px_3px_rgba(0,0,0,.6))]">{icon}<span className="text-[11px] font-bold">{label}</span></button>;
  return <div className="absolute inset-0 bg-[#0b0b0f]" data-testid="screen-card">
    {(active || near) && pic && <img src={pic} alt="" className={`absolute inset-0 h-full w-full object-cover transition duration-700 ${play ? "opacity-0" : "opacity-90"}`} draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    {/* While a trailer plays: a clean dark screen (no blurred poster), the trailer centred in the space above the title. */}
    {active && play && <div aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_30%,#2a2230_0%,#0b0b0f_70%)]" />}
    {active && play && (d?.trailer || d?.video) && <div className="absolute inset-x-0 top-[22%] aspect-video w-full bg-black shadow-[0_20px_60px_rgba(0,0,0,.6)]">
      {/* Swipes pass through the player to the feed; sound and stop are the buttons below it. */}
      {d.video
        ? <video key={d.video} src={d.video} autoPlay muted={!sound} playsInline loop preload="auto" aria-label={`${c.title} trailer`} className="pointer-events-none h-full w-full object-contain" />
        : <iframe key={`${d.trailer}${sound ? 1 : 0}`} src={`${API_BASE}/api/screen/player/${d.trailer}?mute=${sound ? 0 : 1}`} title={`${c.title} trailer`} allow="autoplay; encrypted-media; picture-in-picture" className="pointer-events-none h-full w-full border-0" />}
      <div className="absolute -bottom-12 right-3 flex gap-2">
        <button type="button" onClick={onSound} aria-label={sound ? "Sound off" : "Sound on"} className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur">{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
        <button type="button" onClick={() => setPlay(false)} aria-label="Stop the trailer" className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"><X size={18} /></button>
      </div>
    </div>}
    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0%,rgba(0,0,0,0)_22%,rgba(0,0,0,0)_45%,rgba(0,0,0,.92)_100%)]" />
    {active && !play && (d?.trailer || d?.video) && <button type="button" onClick={() => setPlay(true)} className="absolute left-1/2 top-[36%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 text-white" data-testid="screen-play">
      <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/80 bg-black/30 backdrop-blur"><Play size={28} fill="currentColor" className="ml-1" /></span>
      <span className="text-[12px] font-extrabold tracking-[.14em]">TRAILER</span>
    </button>}
    <div className="absolute bottom-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))] right-2.5 flex flex-col items-center gap-4">
      {rail(saved ? "Saved" : "Watchlist", <Bookmark size={30} fill={saved ? AMBER : "none"} stroke={saved ? AMBER : "#fff"} />, onSave, "screen-save")}
      {rail("Seen it", <Check size={30} />, onSeen, "screen-seen")}
      {rail("Share", <Share2 size={27} />, onShare)}
      {rail("Not for me", <EyeOff size={27} />, onNope, "screen-nope")}
    </div>
    <div className="absolute bottom-[max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem))] left-4 right-[5.5rem] flex flex-col gap-2 text-white">
      {play && c.poster && <img src={img(c.poster, "w342")} alt="" className="h-[110px] w-[74px] rounded-lg object-cover shadow-[0_8px_24px_rgba(0,0,0,.6)] ring-1 ring-white/15" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
      {c.lane && <span className="self-start rounded-full border border-[rgba(251,191,36,.45)] bg-[rgba(251,191,36,.18)] px-2.5 py-1 text-[12px] font-bold text-[#fde68a]">{why[c.lane]}</span>}
      <h2 className="text-[30px] font-black leading-[1.05] tracking-[-0.01em] [text-wrap:balance]">{c.title}</h2>
      <p className="text-[13px] font-semibold text-[#d6d3d1]">{meta}{c.rating > 0 && c.votes >= 20 ? <> · <span className="text-[#fde68a]">★ {c.rating.toFixed(1)}</span></> : null}</p>
      <p className="line-clamp-3 text-[14px] leading-snug text-[#e7e5e4]">{c.overview}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" onClick={onInfo} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-[14px] font-extrabold text-[#1c1917]" style={{ background: AMBER }} data-testid="screen-info"><Info size={16} />More info</button>
        {d?.where[0] && <span className="inline-flex min-h-11 items-center rounded-xl bg-white/15 px-3.5 text-[13px] font-bold backdrop-blur">On {d.where[0]}</span>}
      </div>
    </div>
  </div>;
}

/** The details sheet: poster, tagline, rating, cast, where it streams, and the same buttons. */
function Details({ c, d, saved, onClose, onSave, onSeen, onShare, onPlay }: { c: ScreenTitle; d?: ScreenDetails; saved: boolean; onClose: () => void; onSave: () => void; onSeen: () => void; onShare: () => void; onPlay?: () => void }) {
  return <div className="fixed inset-0 kb-sheet z-[530] flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label={c.title} onClick={(e) => e.stopPropagation()} className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] bg-[#141418] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white" data-testid="screen-details">
      <div className="flex gap-4">
        {c.poster ? <img src={img(c.poster, "w342")} alt="" className="h-[150px] w-[100px] shrink-0 rounded-xl object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <div className="flex h-[150px] w-[100px] shrink-0 items-center justify-center rounded-xl bg-white/10"><Clapperboard /></div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2"><h3 className="text-[22px] font-black leading-tight">{c.title}</h3><button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10"><X size={18} /></button></div>
          <p className="mt-1 text-[13px] font-semibold text-white/70">{[c.year, c.kind === "tv" ? "Series" : "Movie", d?.runtime, d?.cert].filter(Boolean).join(" · ")}</p>
          {c.rating > 0 && c.votes >= 20 && <p className="mt-1 text-[13px] font-bold text-[#fde68a]">★ {c.rating.toFixed(1)} <span className="font-semibold text-white/50">from {c.votes.toLocaleString()} ratings</span></p>}
          <p className="mt-1 text-[12px] text-white/60">{c.genres.map(genreLabel).join(" · ")}</p>
        </div>
      </div>
      {d?.tagline && <p className="mt-4 text-[15px] font-bold italic text-white/85">{d.tagline}</p>}
      <p className="mt-3 text-[15px] leading-6 text-white/85">{c.overview}</p>
      {!d && <p className="mt-3 flex items-center gap-2 text-sm text-white/60"><Loader2 size={15} className="animate-spin" />Getting the cast and where to watch…</p>}
      {d && d.cast.length > 0 && <p className="mt-3 text-[13px] leading-5 text-white/70"><span className="font-bold text-white">Starring </span>{d.cast.join(", ")}</p>}
      {d && <p className="mt-2 text-[13px] text-white/70"><span className="font-bold text-white">Where to watch </span>{d.where.length ? d.where.join(", ") : "Not streaming in the US right now"}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        {onPlay && <button type="button" onClick={onPlay} className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-extrabold text-[#1c1917]" style={{ background: AMBER }}><Play size={16} fill="currentColor" />Play the trailer</button>}
        <button type="button" onClick={onSave} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/10 text-[14px] font-bold"><Bookmark size={16} fill={saved ? AMBER : "none"} stroke={saved ? AMBER : "currentColor"} />{saved ? "On your watchlist" : "Add to watchlist"}</button>
        <button type="button" onClick={onSeen} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/10 text-[14px] font-bold"><Check size={16} />Seen it</button>
        <button type="button" onClick={onShare} className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white/10 text-[14px] font-bold"><Share2 size={16} />Share</button>
      </div>
      <p className="mt-4 text-[11px] text-white/60">Movie and show details from TMDB or Apple. Arise Movies isn't endorsed or certified by either.</p>
    </div>
  </div>;
}

export default function ScreenFeed({ say, token, student = false, userId }: Props) {
  const { profile, setProfile, ref: profileRef, auth } = useProfile(token, userId, student);
  const [ready, setReady] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>({ kind: "you" });
  const [cards, setCards] = useState<ScreenTitle[]>([]);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState<Record<string, ScreenDetails>>({});
  const [sound, setSound] = useState(false);
  const [info, setInfo] = useState<ScreenTitle | null>(null);
  const [picks, setPicks] = useState<GenreId[]>([]);
  const [q, setQ] = useState("");
  const feedRef = useRef<SwipeFeedHandle>(null);
  const inFeed = useRef(new Set<string>());
  const busy = useRef(false);
  const gen = useRef(0);
  const searchPage = useRef(0);
  const shownAt = useRef<{ i: number; t: number }>({ i: -1, t: 0 });
  const acted = useRef(new Set<string>());
  const playedAt = useRef(new Set<string>());

  useEffect(() => { fetch(`${API_BASE}/api/screen/status`).then((r) => (r.ok ? r.json() : null)).then((b) => setReady(!!b?.ready)).catch(() => setReady(false)); }, []);

  const get = useCallback(async (path: string): Promise<any> => {
    const r = await fetch(`${API_BASE}${path}`, { headers: auth });
    return r.ok ? r.json() : null;
  }, [auth]);
  const list = useCallback(async (a: Ask): Promise<ScreenTitle[]> => {
    const qs = new URLSearchParams({ lane: a.lane, kind: a.kind, page: String(a.page), ...(a.genre ? { genre: a.genre } : {}), ...(a.from ? { from: a.from } : {}) });
    const b = await get(`/api/screen/list?${qs}`).catch(() => null);
    return Array.isArray(b?.items) ? b.items : [];
  }, [get]);

  const more = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const g = gen.current;
    try {
      const p = profileRef.current ?? newProfile();
      const filter = { seen: [...p.seen, ...inFeed.current], nope: p.nope, watched: p.watched, familyOnly: p.familyOnly || student };
      let out: ScreenTitle[] = [];
      if (mode.kind === "search" && searchPage.current < 3) {
        const b = await get(`/api/screen/search?q=${encodeURIComponent(mode.q)}`).catch(() => null);
        searchPage.current = 3;
        out = freshCards(Array.isArray(b?.items) ? b.items : [], { ...filter, seen: [...inFeed.current] });
      }
      for (let tries = 0; out.length < 6 && tries < 3; tries++) {
        const asks: Ask[] = mode.kind === "trend"
          ? [{ lane: "trend", kind: "movie", page: 1 + Math.floor(random() * 5) }, { lane: "trend", kind: "tv", page: 1 + Math.floor(random() * 5) }]
          : Array.from({ length: 3 }, () => nextAsk(p, random));
        const got = (await Promise.all(asks.map(async (a) => freshCards(await list(a), filter, a)))).flat();
        for (const c of got.sort(() => random() - 0.5)) if (!out.some((o) => o.key === c.key)) out.push(c);
      }
      if (g !== gen.current) return;
      const add = weave(out.slice(0, 12));
      for (const c of add) inFeed.current.add(c.key);
      if (add.length) setCards((cs) => [...cs, ...add]);
      else if (!cards.length) say("Couldn't load movies right now. Check your connection.");
    } finally { busy.current = false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, list, get, student]);

  const startFeed = (m: Mode) => {
    gen.current++; busy.current = false;
    inFeed.current = new Set(); searchPage.current = 0; shownAt.current = { i: -1, t: 0 };
    setCards([]); setIndex(0); setMode(m); setOpen(true);
  };
  useEffect(() => { if (open && !cards.length) void more(); }, [open, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // The trailer, runtime and where it streams, for the card on screen and the next one.
  useEffect(() => {
    for (const c of [cards[index], cards[index + 1]]) {
      if (!c || details[c.key]) continue;
      get(`/api/screen/title/${c.key}`).then((d) => { if (d) setDetails((x) => ({ ...x, [c.key]: d })); }).catch(() => {});
    }
  }, [cards, index, details, get]);

  const signal = useCallback((c: ScreenTitle, s: Signal) => setProfile((p) => learn(p ?? newProfile(), c, s)), [setProfile]);
  const leave = useCallback(() => {
    const { i, t } = shownAt.current;
    const c = cards[i];
    if (c && t && !acted.current.has(c.key)) signal(c, stayed((Date.now() - t) / 1000, playedAt.current.has(c.key)));
  }, [cards, signal]);
  const onIndex = (i: number) => {
    leave();
    shownAt.current = { i, t: Date.now() };
    setIndex(i);
    const c = cards[i];
    if (c) {
      setProfile((p) => markSeen(p ?? newProfile(), [c.key]));
      if (details[c.key]?.trailer || details[c.key]?.video) playedAt.current.add(c.key);
    }
  };
  const close = () => { leave(); shownAt.current = { i: -1, t: 0 }; setOpen(false); setInfo(null); };

  const save = (c: ScreenTitle) => {
    const was = !!profile && onWatchlist(profile, c.key);
    acted.current.add(c.key);
    setProfile((p) => toggleWatchlist(p ?? newProfile(), c));
    tap(); say(was ? "Taken off your watchlist." : "On your watchlist.");
  };
  const seen = (c: ScreenTitle) => { acted.current.add(c.key); signal(c, "seen"); say("Marked as seen. More like it on the way."); setInfo(null); feedRef.current?.next(); };
  const nope = (c: ScreenTitle) => { acted.current.add(c.key); signal(c, "nope"); say("Got it, less like that."); setInfo(null); feedRef.current?.next(); };
  const share = async (c: ScreenTitle) => {
    const url = `https://www.themoviedb.org/${c.kind}/${c.id}`;
    try {
      if (navigator.share) await navigator.share({ title: c.title, text: `${c.title} (${c.year})`, url });
      else { await navigator.clipboard.writeText(`${c.title} (${c.year}) ${url}`); say("Link copied."); }
      acted.current.add(c.key); signal(c, "share");
    } catch { /* closed the share sheet */ }
  };
  const openInfo = (c: ScreenTitle) => { signal(c, "open"); setInfo(c); };
  const soundOn = (c: ScreenTitle) => { if (!sound) signal(c, "trailer"); setSound((s) => !s); };

  const pages: ReactNode[] = cards.map((c, i) => <Card key={c.key} c={c} active={i === index} near={Math.abs(i - index) === 1} saved={!!profile && onWatchlist(profile, c.key)} d={details[c.key]} sound={sound}
    onSound={() => soundOn(c)} onSave={() => save(c)} onSeen={() => seen(c)} onShare={() => void share(c)} onNope={() => nope(c)} onInfo={() => openInfo(c)} />);
  if (open && !cards.length) pages.push(<div key="loading" className="flex h-full items-center justify-center gap-2 text-white/70"><Loader2 className="animate-spin" size={20} />{mode.kind === "search" ? `Finding "${mode.q}"…` : "Finding something good…"}</div>);
  const tabBtn = (on: boolean) => `min-h-10 shrink-0 rounded-full px-3.5 text-[13px] font-extrabold backdrop-blur ${on ? "bg-white text-[#111]" : "bg-black/30 text-white"}`;
  const top = <div className="flex items-center gap-2">
    <button type="button" onClick={() => startFeed({ kind: "you" })} aria-pressed={mode.kind === "you"} className={tabBtn(mode.kind === "you")}>For you</button>
    <button type="button" onClick={() => startFeed({ kind: "trend" })} aria-pressed={mode.kind === "trend"} className={tabBtn(mode.kind === "trend")}>Trending</button>
    {mode.kind === "search" && <span className="max-w-[8rem] truncate rounded-full bg-white px-3.5 py-2.5 text-[13px] font-extrabold text-[#111]">{mode.q}</span>}
  </div>;

  const family = student || !!profile?.familyOnly;
  const genres = family ? GENRES.filter((g) => SAFE_GENRES.includes(g.id)) : GENRES;
  const loves = profile ? GENRES.filter((g) => (profile.genres[g.id] ?? 0) > 0.5).sort((a, b) => (profile.genres[b.id] ?? 0) - (profile.genres[a.id] ?? 0)).slice(0, 5) : [];
  const onboarding = !profile || (profile.n === 0 && !Object.keys(profile.genres).length);
  const watchlist = profile?.watchlist ?? [];
  const chip = (on: boolean) => `min-h-10 rounded-full border px-3.5 text-[14px] font-bold transition ${on ? "border-[#fbbf24] bg-[#fbbf24] text-[#1c1917]" : "border-white/15 bg-white/5 text-white hover:bg-white/10"}`;

  return <div className="mx-auto w-full max-w-2xl py-6" data-testid="screen-feed">
    <div className="relative overflow-hidden rounded-[24px] bg-[#0b0b0f] px-5 pb-6 pt-5 text-white sm:px-7">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,.35),transparent_65%)]" />
      <div className="relative flex items-center gap-2.5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#b45309]"><Clapperboard size={20} /></span><p className="text-[26px] font-black tracking-tight">Movie & Show Trailers</p></div>
      <p className="relative mt-2 text-[15px] leading-snug text-white/75">Movies and shows, one trailer at a time. Swipe up for the next. It learns what you like as you go, so it gets better every time you open it.</p>
      {ready === false ? <p className="relative mt-5 rounded-2xl bg-white/5 p-4 text-sm text-white/75" data-testid="screen-not-ready">Arise Movies can't reach its movie library right now. Try again in a little while.</p>
        : onboarding ? <div className="relative mt-5">
          <p className="text-sm font-bold">What do you like to watch? Pick a few.</p>
          <div className="mt-3 flex flex-wrap gap-2">{genres.map((g) => { const on = picks.includes(g.id); return <button key={g.id} type="button" aria-pressed={on} onClick={() => setPicks((p) => (on ? p.filter((x) => x !== g.id) : [...p, g.id]))} className={chip(on)}>{g.label}</button>; })}</div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" disabled={!ready} onClick={() => { setProfile({ ...newProfile(picks), familyOnly: student }); startFeed({ kind: "you" }); }} className="inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-[15px] font-extrabold text-[#1c1917] disabled:opacity-40" style={{ background: AMBER }} data-testid="screen-start"><Play size={16} fill="currentColor" />{picks.length ? "Start watching" : "Surprise me"}</button>
          </div>
        </div>
        : <div className="relative mt-5 flex flex-wrap items-center gap-3">
          <button type="button" disabled={!ready} onClick={() => (cards.length && mode.kind === "you" ? setOpen(true) : startFeed({ kind: "you" }))} className="inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-[15px] font-extrabold text-[#1c1917] disabled:opacity-40" style={{ background: AMBER }} data-testid="screen-open"><Play size={16} fill="currentColor" />{cards.length && mode.kind === "you" ? "Keep watching" : "Watch For you"}</button>
          <button type="button" disabled={!ready} onClick={() => startFeed({ kind: "trend" })} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white/10 px-5 text-[15px] font-bold disabled:opacity-40"><Sparkles size={16} />Trending</button>
          {loves.length > 0 && <p className="w-full text-xs font-semibold text-white/55">Your taste so far: {loves.map((g) => g.label).join(", ")}</p>}
        </div>}
    </div>

    {ready && <form className="mt-5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3" onSubmit={(e) => { e.preventDefault(); const t = q.trim(); if (t) startFeed({ kind: "search", q: t }); }}>
      <Search size={18} className="shrink-0 text-slate-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search any movie or show" aria-label="Search movies and shows" className="min-h-12 flex-1 bg-transparent text-[15px] text-slate-900 outline-none" />
    </form>}

    <div className="mt-7">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-black uppercase tracking-[.14em] text-slate-500">Your watchlist ({watchlist.length})</p>
        {!student && profile && <label className="flex items-center gap-2 text-xs font-semibold text-slate-500"><input type="checkbox" checked={profile.familyOnly} onChange={(e) => setProfile((p) => ({ ...(p ?? newProfile()), familyOnly: e.target.checked, updatedAt: Date.now() }))} data-testid="screen-family" />Family-friendly only</label>}
      </div>
      {!watchlist.length ? <p className="mt-3 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Tap the bookmark on any card to keep it here, on every device.</p>
        : <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4" data-testid="screen-watchlist">
          {watchlist.slice(0, 120).map((t) => <button key={t.key} type="button" onClick={() => setInfo(t)} className="group relative aspect-[2/3] overflow-hidden rounded-xl bg-slate-800 text-left">
            {t.poster ? <img src={img(t.poster, "w342")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition group-hover:scale-105" /> : <span className="absolute inset-0 flex items-end p-2 text-[13px] font-bold text-white">{t.title}</span>}
            <span className="sr-only">{t.title}</span>
          </button>)}
        </div>}
    </div>
    <p className="mt-6 text-[11px] text-slate-500">Movie and show details from TMDB or Apple. Arise Movies isn't endorsed or certified by either.</p>

    {open && <SwipeFeed key={`${mode.kind}${mode.kind === "search" ? mode.q : ""}`} ref={feedRef} pages={pages} label="Arise Movies" onClose={close} onIndex={onIndex} onNearEnd={() => void more()} top={top} />}
    {info && <Details c={info} d={details[info.key]} saved={!!profile && onWatchlist(profile, info.key)} onClose={() => setInfo(null)} onSave={() => save(info)} onSeen={() => seen(info)} onShare={() => void share(info)}
      onPlay={!open && (details[info.key]?.trailer || details[info.key]?.video) ? () => { const t = info; setInfo(null); gen.current++; inFeed.current = new Set([t.key]); setMode({ kind: "you" }); setCards([t]); setIndex(0); setOpen(true); } : undefined} />}
    <InfoLoader info={info} has={!!(info && details[info.key])} get={get} onLoaded={(k, d) => setDetails((x) => ({ ...x, [k]: d }))} />
  </div>;
}

/** Details for a title opened from the watchlist (the feed loads its own as you swipe). */
function InfoLoader({ info, has, get, onLoaded }: { info: ScreenTitle | null; has: boolean; get: (p: string) => Promise<any>; onLoaded: (k: string, d: ScreenDetails) => void }) {
  useEffect(() => { if (info && !has) get(`/api/screen/title/${info.key}`).then((d) => d && onLoaded(info.key, d)).catch(() => {}); }, [info, has]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
