// Podster home: a browse layout (top search bar, side menu, topic chips, a grid of episodes). Picking an
// episode opens the swipe feed on it, so listening always happens there. Everything shown is real:
// shows and episodes come from the same /api/podscroll routes the swipe feed uses (Apple Podcasts
// through the Arise server). Follows, likes and Listen later come from the swipe feed's saved state.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAutoHideHeader } from "../client/src/hooks/useAutoHideHeader";
import { GENRE, GENRES, chooseEpisode, hiRes, isTeaser, pickNext, tasteOf, type Candidate, type PodMode, type Earshot, type PodEpisode, type PodShow, type PoolShow, type SavedEpisode, type Signal } from "@shared/earshot";
import { Mic2 } from "lucide-react";
import { StandupHub } from "./Standup";
import { StudioView } from "./Studio";
import { ImportView } from "./Import";
import { ArrowDownToLine } from "lucide-react";
import { Briefcase, GraduationCap } from "lucide-react";
import { AccountSheet } from "./Account";
import { Bell, BookOpen, Check, ListMusic, LogOut, PlusCircle, ShieldCheck, Zap, Moon, Sun, UserCircle, Clock, Heart, Home as HomeIcon, Library, Loader2, Menu, Monitor, MessageCircle, Mic, MoreVertical, Radio as RadioIcon, Music as MusicIcon, Search, Sparkles, GalleryVertical, ThumbsUp, Users, X, Pause, Play } from "lucide-react";
import { NewsStationsView, RadioBar, RadioView, type Station } from "./Radio";
import { NEWS_RADIO_ID, NEWS_RADIO_NAME } from "../client/src/components/family-hub/earshot/newsRadio";
import { MusicBar, MusicView, type Listening } from "./Music";
import { AudiobookBar, AudiobooksView, BookPage, type Reading } from "./Audiobooks";
import { prepareClean, setPrepareApi, type NowPlaying } from "../client/src/components/family-hub/earshot/EarshotPlayer";
import { PartyRoom } from "./Party";
import { artIn } from "./art";
import { SearchPage } from "./Search";
import { Endless, NewsNow, genreMore, topicMore } from "./Endless";
import { AddToMenu, ModePage, ModesRow, NewModeDialog, makeMode, toSaved } from "./Hubs";
import { GoLiveSheet, LiveRoom, type LiveSummary } from "../client/src/components/family-hub/earshot/EarshotCreators";
import { setTheme, useTheme } from "../client/src/components/family-hub/earshot/EarshotPlayer";
import { HoursBackCard } from "../client/src/components/family-hub/earshot/EarshotListen";
import { WikiMini, WikiView } from "./Wiki";
import { SmartDownloads, setSmartDownloads, smartDownloadsOn } from "./smartDownloads";

type Api = (path: string, init?: { method?: string; body?: unknown }) => Promise<any>;
export type View = { kind: "home" } | { kind: "modes" } | { kind: "search"; q: string } | { kind: "liked" } | { kind: "later" } | { kind: "radio" } | { kind: "music" } | { kind: "books" } | { kind: "book"; id: string } | { kind: "party"; id: string } | { kind: "mode"; id: string } | { kind: "live" } | { kind: "now" } | { kind: "newsstations" } | { kind: "standup" } | { kind: "study" } | { kind: "meeting" } | { kind: "import" } | { kind: "clips" } | { kind: "watch"; showId: string; episodeId: string } | { kind: "wiki" };

const DEFAULT_GENRES = ["comedy", "news", "science", "tech", "truecrime", "history", "business", "culture"];
const ACCENT = "#ff6a1f";

const fmtTime = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
const ago = (iso: string) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = Math.max(0, (Date.now() - t) / 1000);
  const units: [number, string][] = [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [n, w] of units) if (d >= n) { const k = Math.floor(d / n); return `${k} ${w}${k > 1 ? "s" : ""} ago`; }
  return "just now";
};
const plain = (s: string) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function parseHash(): View {
  const h = location.hash.replace(/^#\/?/, "");
  const [a, b, c] = h.split("/");
  if (a === "watch" && /^\d+$/.test(b || "") && /^\d+$/.test(c || "")) return { kind: "watch", showId: b, episodeId: c };
  if (a === "search" && b) return { kind: "search", q: decodeURIComponent(b) };
  if (a === "liked") return { kind: "liked" };
  if (a === "later") return { kind: "later" };
  if (a === "radio") return { kind: "radio" };
  if (a === "music") return { kind: "music" };
  if (a === "books") return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(b || "") ? { kind: "book", id: b } : { kind: "books" };
  if (a === "live") return { kind: "live" };
  if (a === "now" || a === "news") return { kind: "now" };
  if (a === "newsstations") return { kind: "newsstations" };
  if (a === "standup") return { kind: "standup" };
  if (a === "study") return { kind: "study" };
  if (a === "meeting") return { kind: "meeting" };
  if (a === "import") return { kind: "import" };
  if (a === "wiki") return { kind: "wiki" };
  // Clips was taken out of Podster (October 2026); old links open the home page.
  if (a === "party" && /^(new|[A-Za-z0-9_-]{6,20})$/.test(b || "")) return { kind: "party", id: b };
  if (a === "modes") return { kind: "modes" };
  if (a === "mode" && /^[a-z0-9-]{1,30}$/.test(b || "")) return { kind: "mode", id: b };
  return { kind: "home" };
}
const hashOf = (v: View) => v.kind === "book" ? `#/books/${v.id}` : v.kind === "party" ? `#/party/${v.id}` : v.kind === "mode" ? `#/mode/${v.id}` : v.kind === "watch" ? `#/watch/${v.showId}/${v.episodeId}` : v.kind === "search" ? `#/search/${encodeURIComponent(v.q)}` : v.kind === "home" ? "#/" : `#/${v.kind}`;

const fromSaved = (s: SavedEpisode): PodEpisode => ({ id: s.id, showId: s.showId, show: s.show, author: "", title: s.title, about: "", audio: s.audio || "", date: s.date || s.at, secs: s.secs, art: s.art, link: "", explicit: false });

const readLs = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const loadTopics = (): string[] => { try { const v = JSON.parse(readLs("podscroll.topics") || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).slice(0, 20) : []; } catch { return []; } };

/** Same order for the whole visit, different every visit: nothing is ranked by how popular it is. */
function shuffled<T>(list: T[], seed: number): T[] {
  const out = list.slice(); let s = seed || 1;
  const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Dark mode for the home page and its pages: its light colors swapped for dark ones. */
const MENU_CSS = "@keyframes ps-slide{from{transform:translateX(-100%)}to{transform:none}}.ps-slide{animation:ps-slide .28s cubic-bezier(.2,.8,.2,1) both}@keyframes ps-fade{from{opacity:0}to{opacity:1}}.ps-fade{animation:ps-fade .2s ease-out both}@media (prefers-reduced-motion:reduce){.ps-slide,.ps-fade{animation:none}}";
const DARK_CSS = ".ps-dark .ring-white{--tw-ring-color:#0f0f0f}.ps-dark{background-color:#0f0f0f!important;color:#f1f1f1!important}.ps-dark .bg-white{background-color:#0f0f0f}.ps-dark .bg-\\[\\#f2f2f2\\]{background-color:#272727}.ps-dark .bg-\\[\\#f7f7f5\\]{background-color:#1c1c1c}.ps-dark .bg-\\[\\#f8f8f8\\]{background-color:#222}.ps-dark .bg-\\[\\#e5e5e5\\]{background-color:#333}.ps-dark .bg-\\[\\#fff1e8\\]{background-color:#3a2416}.ps-dark .bg-\\[\\#fff4ee\\]{background-color:#2b1b11}.ps-dark .bg-\\[\\#fff4ec\\]{background-color:#2b1b11}.ps-dark .ring-\\[\\#ffd9bf\\]{--tw-ring-color:#5a3418}.ps-dark .hover\\:bg-\\[\\#f8f8f8\\]:hover{background-color:#222}.ps-dark .hover\\:bg-\\[\\#f0f0f0\\]:hover{background-color:#262626}.ps-dark .hover\\:text-\\[\\#0f0f0f\\]:hover{color:#fff}.ps-dark .bg-\\[\\#fef3f2\\]{background-color:#3a1d1b}.ps-dark .bg-\\[\\#ececec\\]{background-color:#2a2a2a}.ps-dark .hover\\:bg-\\[\\#f2f2f2\\]:hover{background-color:#272727}.ps-dark .hover\\:bg-\\[\\#e5e5e5\\]:hover{background-color:#3a3a3a}.ps-dark .hover\\:bg-\\[\\#f7f7f5\\]:hover{background-color:#1f1f1f}.ps-dark .hover\\:bg-\\[\\#ffe9dc\\]:hover{background-color:#3a2416}.ps-dark .hover\\:bg-\\[\\#def1ff\\]:hover{background-color:#1d2b3a}.ps-dark .hover\\:bg-\\[\\#efefec\\]:hover{background-color:#262626}.ps-dark .hover\\:bg-\\[\\#fee4e2\\]:hover{background-color:#4a2420}.ps-dark .hover\\:bg-\\[\\#272727\\]:hover{background-color:#d9d9d9}.ps-dark .hover\\:bg-\\[\\#fef3f2\\]:hover{background-color:#3a1d1b}.ps-dark .text-\\[\\#0f0f0f\\]{color:#f1f1f1}.ps-dark .text-\\[\\#606060\\]{color:#aaaaaa}.ps-dark .text-\\[\\#767676\\]{color:#9a9a9a}.ps-dark .text-\\[\\#3a3a3a\\]{color:#d0d0d0}.ps-dark .text-\\[\\#065fd4\\]{color:#3ea6ff}.ps-dark .text-\\[\\#b42318\\]{color:#ff8a80}.ps-dark .text-\\[\\#9a3412\\]{color:#ffb38a}.ps-dark .text-\\[\\#c2410c\\]{color:#ff9a5a}.ps-dark .border-\\[\\#e5e5e5\\]{border-color:#3a3a3a}.ps-dark .border-\\[\\#ececec\\]{border-color:#3a3a3a}.ps-dark .border-\\[\\#d3d3d3\\]{border-color:#3a3a3a}.ps-dark .border-\\[\\#c4c4c4\\]{border-color:#3a3a3a}.ps-dark .border-\\[\\#1a1a1c\\]{border-color:#3a3a3a}.ps-dark .divide-\\[\\#ececec\\]>:not([hidden])~:not([hidden]){border-color:#2e2e2e}.ps-dark .divide-\\[\\#e5e5e5\\]>:not([hidden])~:not([hidden]){border-color:#2e2e2e}.ps-dark .ring-\\[\\#c4c4c4\\]{--tw-ring-color:#4a4a4a}.ps-dark .ring-\\[\\#d3d3d3\\]{--tw-ring-color:#4a4a4a}.ps-dark .bg-\\[\\#0f0f0f\\]:not(.ps-keep){background-color:#f1f1f1;color:#0f0f0f}.ps-dark .bg-\\[\\#0f0f0f\\]:not(.ps-keep).text-white{color:#0f0f0f}.ps-dark .bg-white\\/95{background-color:rgba(15,15,15,.95)}.ps-dark input:not([type=color]),.ps-dark textarea{color:#f1f1f1;background-color:#121212}.ps-dark input::placeholder,.ps-dark textarea::placeholder{color:#8a8a8a}.ps-dark .shadow-2xl{box-shadow:0 20px 60px rgba(0,0,0,.6)}.ps-dark .bg-\\[\\#d3d3d3\\]{background-color:#4a4a4a}.ps-dark .ps-keep .text-white{color:#fff}";

const HINTS = [
  "Search podcasts",
  "Video killed the radio star",
  "Phone down, podcast on",
  "Screen off. Still on.",
  "Free with the screen off",
  "Nothing to stare at",
  "Keep your eyes free",
  "Get your hours back",
  "Listen while you do",
  "No algorithm bait",
  "Your taste, not view counts",
  "Small shows count",
  "Real podcasts only",
  "No clickbait. Ever.",
];

/** The orange words at the start of the strip, one at a time in random order. */
const TAGS = ["Phone down. Podcast on.", "Video killed the radio star.", "Screen off. Still playing.", "Eyes free. Ears on.", "Less scrolling. More signal.", "Your taste, not view counts.", "Listen while you live.", "No ads stacked on ads."];

const WHY: { h: string; p: string }[] = [
  { h: "Video killed the radio star.", p: "Audio's back, and it doesn't need your screen." },
  { h: "Lock your phone. It keeps playing.", p: "On YouTube that takes Premium. Here it's free." },
  { h: "Free to listen.", p: "Podster is free, with ads. We don't add any ads of our own, and Arise All Access skips the ones in the shows." },
  { h: "Nothing to stare at.", p: "Video wants your eyes. Audio leaves them for the drive, the gym, the work." },
  { h: "Get the hours back.", p: "The people getting things done aren't scrolling. They're listening while they do it." },
  { h: "No algorithm bait.", p: "Popular gets you started; after that your feed follows your taste, not view counts. The thing you need might come from a show with one follower." },
  { h: "Swipe through substance.", p: "Every swipe is a real podcast, not a clip built to bait a click." },
];

export function Home({ es, update, api, say, onOpenFeed, onEditInterests, pro, paid = false, allAccess, onJoin, onSignIn, email, onSignOut, device, nickname, setNickname, liveBase, signal, visible = true, nowPod = null, onPodToggle, onPodOpen, embed }: {
  /** Podster inside Arise To Do (client/src/components/super-apps/PodsterInDuo.tsx): To Do shows the page
   *  (its row of pages replaces the header, side menu and tab bar here) and the address stays To Do's. */
  embed?: { view: View; onView: (v: View) => void };
  /** On screen (it keeps running, hidden, while the swipe player is open). */
  visible?: boolean;
  /** The podcast playing in the swipe player, with its pause button and a way back to it. */
  nowPod?: NowPlaying | null; onPodToggle?: () => void; onPodOpen?: () => void;
  es: Earshot;
  update: (fn: (e: Earshot) => Earshot) => void;
  api: Api;
  say: (m: string) => void;
  onOpenFeed: (start?: { showId: string; episodeId: string; ep?: PodEpisode; next?: PodEpisode[] }, page?: "openmic" | "social" | "library", mode?: { id: string; index: number; shuffle?: boolean; order?: "in" | "shuffle" | "shows" }) => void;
  onEditInterests: () => void;
  pro: boolean;
  /** On Arise All Access (ad-free). */
  paid?: boolean;
  /** The All Access offer (in-app price, or the link to buy it on Podster's page on arisetodo.com). */
  allAccess?: ReactNode;
  onJoin: () => void;
  onSignIn: () => void;
  email: string;
  onSignOut: () => void;
  signal: (genre: string, s: Signal) => void;
  device: string;
  nickname: string;
  setNickname: (n: string) => void;
  liveBase: string;
}) {
  const [ownView, setViewState] = useState<View>(() => (embed ? embed.view : parseHash()));
  const view = embed ? embed.view : ownView;
  const embedRef = useRef(embed); embedRef.current = embed;
  const [wikiOpen, setWikiOpen] = useState<string | null>(null);
  // Switch views right away, and keep the address in step (so Back and links work). Inside To Do, To Do
  // keeps the page instead (its address is To Do's own).
  const go = useCallback((v: View) => { if (embedRef.current) { embedRef.current.onView(v); window.scrollTo(0, 0); return; } const h = hashOf(v); setViewState(v); if (location.hash !== h) location.hash = h; window.scrollTo(0, 0); }, []);
  useEffect(() => { if (embedRef.current) return; const on = () => { setViewState(parseHash()); window.scrollTo(0, 0); }; window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  // Light or dark: the same setting as the swipe feed (follows the phone unless changed).
  const { theme, day } = useTheme();
  const dark = !day;
  useEffect(() => { if (visible && !embedRef.current) document.documentElement.style.background = dark ? "#0f0f0f" : "#ffffff"; }, [dark, visible]);


  const ex = es.settings.explicit ? "&explicit=1" : "";
  const genres = useMemo(() => (es.setupDone && es.genres.length ? es.genres : DEFAULT_GENRES).filter((g) => GENRE[g]).slice(0, 12), [es.setupDone, es.genres]);
  const [pools, setPools] = useState<Record<string, PoolShow[]> | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setErr(""); setPools(null);
    const get = () => api(`/api/earshot/feed?genres=${genres.join(",")}${ex}`).then((b) => b.pools || {});
    const empty = (p: Record<string, unknown[]>) => !Object.values(p).some((x) => Array.isArray(x) && x.length);
    // Every genre empty, or the directory busy (it warms up after a restart): asked again a few times, a little longer
    // each time, while the cards' placeholders show, before saying anything didn't load (Dec 2, 2026).
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const attempt = async (n: number): Promise<Record<string, PoolShow[]>> => {
      try { const p = await get(); if (!empty(p) || n >= 4) return p; }
      catch (e) { if (n >= 4) throw e; }
      await wait([1500, 3000, 5000, 8000][n] ?? 8000);
      return attempt(n + 1);
    };
    attempt(0).then((p) => setPools(p)).catch((e) => setErr(e.message));
  }, [api, genres, ex]);
  useEffect(() => { load(); }, [load]);
  const [seed] = useState(() => Math.floor(Math.random() * 4294967296));

  // One card per show (its newest episode), shuffled and taking turns between genres: a show with a
  // handful of listeners gets the same spot as the biggest one.
  const cardsOf = useCallback((g: string, list: PoolShow[]) => shuffled(list.map((p) => p.episodes[0] && { ...p.episodes[0], art: p.episodes[0].art || p.show.art, genre: g }).filter(Boolean) as (PodEpisode & { genre: string })[], seed), [seed]);
  // "All" is your For You feed laid out as a grid: the same picks and the same learning as the swipe
  // feed (shared/earshot pickNext). A brand-new listener starts from what's popular across podcast
  // apps; that head start fades as they listen, tap and like, until the feed is theirs.
  const esRef = useRef(es); esRef.current = es;
  const poolsRef = useRef<Record<string, PoolShow[]>>({});
  const [feed, setFeed] = useState<(PodEpisode & { genre: string })[]>([]);
  const feedRef = useRef(feed); feedRef.current = feed;
  const shownShows = useRef(new Set<string>());
  const showGenre = useRef(new Map<string, string>());
  const morePage = useRef(new Map<string, number | null>());
  const growing = useRef(false);
  const fails = useRef(0);
  const [chart, setChart] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setChart((c) => c ?? new Map()), 2500);
    api("/api/earshot/top").then((b) => setChart(new Map((b.shows || []).map((sh: PodShow, i: number) => [sh.id, i + 1] as [string, number])))).catch(() => setChart((c) => c ?? new Map()));
    return () => clearTimeout(t);
  }, [api]);
  const chartRef = useRef(chart); chartRef.current = chart;
  const candidates = useCallback((): (Candidate & { episodes: PodEpisode[] })[] => {
    const e = esRef.current;
    const learned = Math.min(1, (e.heard.length + 2 * e.liked.length + 2 * e.follows.length + e.saved.length) / 40);
    const out: (Candidate & { episodes: PodEpisode[] })[] = []; const seen = new Set<string>();
    for (const [g, list] of Object.entries(poolsRef.current)) for (const p of list) {
      if (seen.has(p.show.id)) continue; seen.add(p.show.id);
      const show = { ...p.show, genre: p.show.genre || g };
      showGenre.current.set(show.id, show.genre);
      const c = chartRef.current?.get(show.id);
      const rank = c !== undefined ? p.rank - Math.round((1 - learned) * (45 - Math.min(c, 40))) : p.rank;
      out.push({ show, rank, episodes: p.episodes });
    }
    return out;
  }, []);
  const buildRef = useRef<(n: number) => void>(() => {});
  const grow = useCallback(() => {
    if (growing.current || fails.current >= 3) return;
    growing.current = true;
    const e = esRef.current;
    const loaded = Object.keys(poolsRef.current);
    const open = GENRES.map((g) => g.id).filter((g) => !loaded.includes(g) && g !== "kids").sort((a, b) => tasteOf(e, b) - tasteOf(e, a));
    let job: Promise<void> | null = null;
    if (open.length) {
      const g = Math.random() < 0.7 ? open[0] : open[Math.floor(Math.random() * open.length)];
      job = api(`/api/earshot/feed?genres=${g}${ex}`).then((b) => { poolsRef.current[g] = b.pools?.[g] || []; });
    } else {
      const g = loaded.filter((x) => morePage.current.get(x) !== null).sort((a, b) => tasteOf(e, b) - tasteOf(e, a))[0];
      if (g) {
        const page = morePage.current.get(g) ?? 0;
        job = api(`/api/earshot/more?genre=${g}&page=${page}${ex}`).then((b) => {
          morePage.current.set(g, typeof b.next === "number" ? b.next : null);
          const have = new Set((poolsRef.current[g] || []).map((x) => x.show.id));
          poolsRef.current[g] = [...(poolsRef.current[g] || []), ...((b.pool || []) as PoolShow[]).filter((x) => !have.has(x.show.id))];
        });
      } else {
        // Every show has had a turn: start the rotation again, newest unheard episodes first.
        shownShows.current = new Set(feedRef.current.slice(-30).map((x) => x.showId));
      }
    }
    const done = (ok: boolean) => { growing.current = false; fails.current = ok ? 0 : fails.current + 1; if (ok || fails.current < 3) buildRef.current(12); };
    if (job) job.then(() => done(true), () => done(false)); else done(true);
  }, [api, ex]);
  const build = useCallback((n: number) => {
    const e = esRef.current;
    const cands = candidates();
    const picks = pickNext(e, cands, { recentShows: feedRef.current.slice(-5).map((x) => x.showId), shownShows: shownShows.current, follows: e.follows.map((f) => f.id) }, n);
    const byId = new Map(cands.map((c) => [c.show.id, c] as [string, (typeof cands)[number]]));
    const add: (PodEpisode & { genre: string })[] = [];
    for (const p of picks) {
      shownShows.current.add(p.show.id);
      const c = byId.get(p.show.id);
      const ep = c?.episodes.length ? chooseEpisode(e, c.episodes) : null;
      if (ep && !feedRef.current.some((x) => x.id === ep.id)) add.push({ ...ep, art: ep.art || p.show.art, genre: p.show.genre });
    }
    if (add.length) setFeed((f) => { const next = [...f, ...add]; feedRef.current = next; return next; });
    if (picks.length < n) grow();
  }, [candidates, grow]);
  buildRef.current = build;
  // Start (and restart when their topics change) once the shows and the popularity list are in.
  useEffect(() => {
    if (!pools || !chart) return;
    poolsRef.current = { ...pools }; shownShows.current = new Set(); morePage.current = new Map(); fails.current = 0;
    feedRef.current = []; setFeed([]);
    buildRef.current(24);
  }, [pools, chart]);
  const all = feed;
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = moreRef.current; if (!el) return;
    const io = new IntersectionObserver((ents) => { if (ents.some((x) => x.isIntersecting)) buildRef.current(12); }, { rootMargin: "800px 0px" });
    io.observe(el); return () => io.disconnect();
  });

  const [chip, setChip] = useState("all");
  // Live radio keeps playing while you browse the rest of the home page.
  const [station, setStation] = useState<Station | null>(null);
  const stopRadio = useCallback(() => setStation(null), []);
  // An audiobook keeps playing in its own bar the same way; only one of the two plays at a time.
  const [reading, setReading] = useState<Reading | null>(null);
  const [bookPlaying, setBookPlaying] = useState(false);
  const stopBook = useCallback(() => { setReading(null); setBookPlaying(false); }, []);
  // Music plays in its own bar too; only one of radio, audiobook or music plays at a time.
  const [listening, setListening] = useState<Listening | null>(null);
  const stopMusic = useCallback(() => setListening(null), []);
  const playMusic = useCallback((l: Listening) => { setStation(null); setReading(null); setBookPlaying(false); setListening(l); }, []);
  const playBook = useCallback((r: Reading) => { setStation(null); setListening(null); setReading(r); }, []);
  const playStation = useCallback((st: Station | null) => { if (st) { setReading(null); setBookPlaying(false); setListening(null); } setStation(st); }, []);
  const [bookTap, setBookTap] = useState(0);
  const toggleBook = useCallback(() => setBookTap((n) => n + 1), []);
  // Listening together and the radio don't mix: the radio stops when a group opens.
  useEffect(() => { if (view.kind === "party") { setStation(null); setReading(null); setListening(null); } }, [view.kind]);
  const onPartyRoom = useCallback((id: string) => { if (embedRef.current) return; if (location.hash !== `#/party/${id}`) history.replaceState(null, "", `${location.pathname}${location.search}#/party/${id}`); }, []);

  // LivePod (audio-only live): who's live now, on the home page too.
  const [live, setLive] = useState<LiveSummary[]>([]);
  const [liveRoom, setLiveRoom] = useState<{ id: string; ticket?: string } | null>(null);
  const [goLive, setGoLive] = useState(false);
  useEffect(() => {
    const pull = () => { if (document.visibilityState === "visible") api("/api/earshot/creators/live").then((b) => setLive(b.live || [])).catch(() => {}); };
    pull(); const t = setInterval(pull, 30_000); return () => clearInterval(t);
  }, [api]);
  const openLive = (id: string) => { setStation(null); setReading(null); setListening(null); setLiveRoom({ id }); };
  // Pod Modes: "Add to" from any episode card, and making a new mode.
  const [addTo, setAddTo] = useState<PodEpisode | null>(null);
  // ⋮ → Not interested / Don't show this podcast: the card goes at once, the feed learns from it,
  // and a message offers Undo for a few seconds.
  const [hiddenEps, setHiddenEps] = useState<Set<string>>(() => new Set());
  const [undo, setUndo] = useState<{ text: string; undo: () => void } | null>(null);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 6000); return () => clearTimeout(t); }, [undo]);
  const genreOfEp = (e: PodEpisode) => (e as { genre?: string }).genre || showGenre.current.get(e.showId) || "";
  const dislike = (e: PodEpisode) => {
    const g = genreOfEp(e); if (GENRE[g]) signal(g, "dislike");
    update((x) => ({ ...x, skipped: [e.showId, e.showId, ...x.skipped].slice(0, 80), liked: x.liked.filter((l) => l.id !== e.id) }));
    setHiddenEps((h) => new Set(h).add(e.id));
    setUndo({ text: "Got it. You'll see fewer like this.", undo: () => {
      setHiddenEps((h) => { const n = new Set(h); n.delete(e.id); return n; });
      update((x) => { const i = x.skipped.indexOf(e.showId); const sk = x.skipped.slice(); if (i >= 0) sk.splice(i, 2); return { ...x, skipped: sk }; });
    } });
  };
  const block = (e: PodEpisode) => {
    const g = genreOfEp(e); if (GENRE[g]) signal(g, "block");
    update((x) => ({ ...x, blocked: [e.showId, ...x.blocked.filter((b) => b !== e.showId)].slice(0, 300), follows: x.follows.filter((f) => f.id !== e.showId) }));
    setUndo({ text: `You won't see ${e.show} again.`, undo: () => update((x) => ({ ...x, blocked: x.blocked.filter((b) => b !== e.showId) })) });
  };
  const hidden = useMemo(() => ({ shows: new Set(es.blocked ?? []), eps: hiddenEps }), [es.blocked, hiddenEps]);
  const [acctOpen, setAcctOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  /** The phone tab bar's two sheets: "+" (make something) and "You" (account, library and settings). */
  const [tabSheet, setTabSheet] = useState<"create" | "you" | null>(null);
  // Fresh Pod Modes rebuild once a day with the newest episodes (Morning Briefing: today's top news).
  const freshTried = useRef(new Set<string>());
  useEffect(() => {
    const today = new Date().toLocaleDateString("en-CA");
    const daysOld = (d: string) => (Date.now() - Date.parse(d)) / 86_400_000;
    const playable = (e: PodEpisode) => /^https:\/\//i.test(e.audio || "") && !isTeaser(e);
    const build = async (m: PodMode): Promise<PodEpisode[]> => {
      if (m.id === "briefing") {
        const b = await api(`/api/earshot/feed?genres=news${ex}`);
        const list: PoolShow[] = ((b.pools?.news || []) as PoolShow[]).slice().sort((a, c) => a.rank - c.rank);
        const newest = list.map((p) => { const e = p.episodes.filter(playable).sort((a, c) => Date.parse(c.date) - Date.parse(a.date))[0]; return e ? { ...e, art: e.art || p.show.art } : null; }).filter((e): e is PodEpisode => !!e);
        const today1 = newest.filter((e) => daysOld(e.date) <= 1.5);
        return (today1.length >= 5 ? today1 : newest.filter((e) => daysOld(e.date) <= 4)).slice(0, 12);
      }
      let prefs: { prompt?: string; avoid?: string[] } = {};
      try { prefs = JSON.parse(readLs(`podscroll.ai.${m.id}`) || "{}") || {}; } catch { /* none */ }
      const q = (prefs.prompt || "").trim() || m.name;
      const b = await api(`/api/earshot/search?q=${encodeURIComponent(q.slice(0, 70))}${ex}`);
      const avoid = (prefs.avoid || []).map((w) => w.toLowerCase());
      const eps = ((b.episodes || []) as PodEpisode[]).filter((e) => playable(e) && !avoid.some((w) => `${e.show} ${e.title} ${e.about}`.toLowerCase().includes(w)))
        .sort((a, c) => Date.parse(c.date) - Date.parse(a.date));
      const recent = eps.filter((e) => daysOld(e.date) <= 7);
      const per = new Map<string, number>(); const out: PodEpisode[] = [];
      for (const e of recent.length >= 4 ? recent : eps) { const n = per.get(e.showId) ?? 0; if (n >= 2) continue; per.set(e.showId, n + 1); out.push(e); if (out.length >= 12) break; }
      return out;
    };
    const due = es.modes.filter((m) => m.fresh && m.freshDay !== today && !freshTried.current.has(`${m.id}:${today}:${m.freshDay ?? ""}`));
    if (!due.length) return;
    due.forEach((m) => freshTried.current.add(`${m.id}:${today}:${m.freshDay ?? ""}`));
    // One at a time, after the page has loaded what's on screen.
    const t = setTimeout(async () => {
      for (const m of due) {
        try {
          const eps = await build(m);
          if (eps.length) update((e) => ({ ...e, modes: e.modes.map((x) => (x.id === m.id && x.fresh ? { ...x, episodes: eps.map(toSaved), freshDay: today } : x)) }));
        } catch { /* next visit */ }
      }
    }, 6000);
    void t;
  }, [es.modes, api, ex, update]);
  const [newMode, setNewMode] = useState(false);
  // Any genre can be a chip, not just the ones picked: its shows load the first time it's tapped.
  const [extra, setExtra] = useState<Record<string, PodEpisode[] | "loading" | "error">>({});
  const [extraShows, setExtraShows] = useState<Record<string, PodShow[]>>({});
  const [extraPools, setExtraPools] = useState<Record<string, PoolShow[]>>({});
  // One endless loader per genre tab, kept while the page is open, so it remembers how far it got.
  const moreFns = useRef(new Map<string, ReturnType<typeof genreMore>>());
  const moreFor = (g: string, first: PoolShow[]) => {
    const k = `${g}${ex}`;
    let f = moreFns.current.get(k);
    if (!f) { f = genreMore(api, g, ex, first); moreFns.current.set(k, f); }
    return f;
  };
  useEffect(() => {
    if (chip === "all" || chip.startsWith("t:") || genres.includes(chip) || extra[chip]) return;
    setExtra((x) => ({ ...x, [chip]: "loading" }));
    api(`/api/earshot/feed?genres=${chip}${ex}`).then((b) => { const list: PoolShow[] = b.pools?.[chip] || []; setExtraPools((x) => ({ ...x, [chip]: list })); setExtraShows((x) => ({ ...x, [chip]: byRank(list) })); setExtra((x) => ({ ...x, [chip]: cardsOf(chip, list) })); }).catch(() => setExtra((x) => ({ ...x, [chip]: "error" })));
  }, [chip, genres, extra, api, ex, cardsOf]);
  // The round "Top shows" row: real popularity from the server (Apple's Top Podcasts charts for All
  // and each genre). Only this row is ranked by popularity; the grid below never is.
  // Kept on this device for 6 hours and fetched for every topic in the background as soon as the
  // page opens, so tapping a topic shows its row at once.
  const [tops, setTops] = useState<Record<string, PodShow[]>>(() => { try { const v = JSON.parse(readLs("podscroll.tops") || "null"); return v && Date.now() - v.at < 6 * 3600_000 ? v.tops : {}; } catch { return {}; } });
  useEffect(() => { if (Object.keys(tops).length) writeLs("podscroll.tops", JSON.stringify({ at: Date.now(), tops })); }, [tops]);
  const topsRef = useRef(tops); topsRef.current = tops;
  const asked = useRef(new Set<string>());
  const fetchTop = useCallback((g: string) => {
    if (topsRef.current[g]?.length || asked.current.has(g)) return Promise.resolve();
    asked.current.add(g);
    const path = g.startsWith("t:") ? `/api/earshot/top?q=${encodeURIComponent(g.slice(2))}` : `/api/earshot/top?genre=${encodeURIComponent(g)}`;
    return api(path).then((b) => {
      if (b.shows?.length) setTops((t) => ({ ...t, [g]: b.shows }));
      else { asked.current.delete(g); if (b.pending) setTimeout(() => { if (chipRef.current === g) void fetchTopRef.current(g); }, 8000); }
    }).catch(() => { asked.current.delete(g); });
  }, [api]);
  const chipRef = useRef(chip); chipRef.current = chip;
  const fetchTopRef = useRef(fetchTop); fetchTopRef.current = fetchTop;
  const topKey = chip;
  useEffect(() => { if (topKey && topKey !== "all") void fetchTop(topKey); }, [topKey, fetchTop]);
  const topShows = topKey ? tops[topKey] || [] : [];
  const openShowLatest = (sh: PodShow) => api(`/api/earshot/show/${sh.id}?x=1${ex}`).then((b) => { const e = (b.episodes || [])[0]; if (e) openEp(e); else say("No episodes to play yet."); }).catch((e) => say(e.message));
  const chipGenres = useMemo(() => [...genres, ...GENRES.map((g) => g.id).filter((g) => !genres.includes(g) && g !== "kids")], [genres]);

  // Your own topics: a tab for anything (a person, a place, an idea) that pulls every episode, new or
  // old, that mentions it.
  const [topics, setTopicsState] = useState<string[]>(loadTopics);
  useEffect(() => {
    let stop = false;
    const t = setTimeout(async () => {
      // Gently: their own topics and genres, one at a time with a pause, so real searches come first.
      const queue = [...topics.map((x) => `t:${x}`), ...genres];
      while (!stop && queue.length) { await fetchTop(queue.shift()!); await new Promise((r) => setTimeout(r, 1500)); }
    }, 4000);
    return () => { stop = true; clearTimeout(t); };
  }, [genres, fetchTop, topics]);
  const setTopics = (t: string[]) => { setTopicsState(t); writeLs("podscroll.topics", JSON.stringify(t)); };
  const [adding, setAdding] = useState(false);
  const [newTopic, setNewTopic] = useState("");
  const addTopic = () => {
    const t = newTopic.replace(/\s+/g, " ").trim().slice(0, 40);
    if (t.length < 2) return;
    if (!topics.some((x) => x.toLowerCase() === t.toLowerCase())) setTopics([...topics, t].slice(0, 20));
    setChip(`t:${t}`); setNewTopic(""); setAdding(false);
  };
  // New here: ask for two or more topics (skippable). Skipped, the feed starts from what's popular.
  const [askTopics, setAskTopics] = useState(() => !es.setupDone && readLs("podscroll.asked") !== "yes");
  const doneAsking = (picked: string[] | null) => {
    writeLs("podscroll.asked", "yes"); setAskTopics(false);
    if (picked && picked.length >= 2) update((e) => ({ ...e, setupDone: true, genres: picked, taste: { ...e.taste, ...Object.fromEntries(picked.map((g) => [g, Math.max(3, e.taste[g] ?? 0)])) } }));
  };
  const [tag, setTag] = useState(0);
  useEffect(() => { const t = setInterval(() => setTag((n) => { let k = n; while (k === n) k = Math.floor(Math.random() * TAGS.length); return k; }), 4200); return () => clearInterval(t); }, []);
  const [side, setSide] = useState(true);
  // The slide-out menu (phones and tablets; on wide screens the menu button shows/hides the side panel).
  const [drawer, setDrawer] = useState(false);
  const headerHidden = useAutoHideHeader(visible && !drawer);
  // While the menu is open the page behind it stays put (on iPhone it scrolled and dragged along).
  useEffect(() => { if (!drawer) return; const b = document.body.style, o = b.overflow; b.overflow = "hidden"; return () => { b.overflow = o; }; }, [drawer]);
  useEffect(() => { if (!drawer) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [drawer]);
  const toggleMenu = () => { if (typeof matchMedia === "function" && matchMedia("(min-width: 1024px)").matches) setSide((x) => !x); else setDrawer((d) => !d); };
  const [q, setQ] = useState(view.kind === "search" ? view.q : "");
  // The search box's placeholder: "Search podcasts" first, then a short line every few seconds, in
  // random order. Paused while the box is in use. Short enough to fit a phone's search box.
  const [hint, setHint] = useState(0);
  const [searching, setSearching] = useState(false);
  // A phone's search box only fits about ten letters, so the slogans (cut off mid-word) stay on wider
  // screens and phones just say "Search".
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(max-width: 639px)").matches);
  useEffect(() => { const m = window.matchMedia?.("(max-width: 639px)"); if (!m) return; const f = () => setNarrow(m.matches); m.addEventListener?.("change", f); return () => m.removeEventListener?.("change", f); }, []);
  useEffect(() => {
    if (searching || narrow) return;
    const t = setInterval(() => setHint((h) => { let n = h; while (n === h) n = 1 + Math.floor(Math.random() * (HINTS.length - 1)); return n; }), 4000);
    return () => clearInterval(t);
  }, [searching, narrow]);
  // Browse here; listen in the swipe feed, starting on the episode you picked.
  // Episodes shown here are made ad-free before they're tapped (EarshotPlayer prepareClean).
  useEffect(() => { setPrepareApi(api); }, [api]);
  const openEp = useCallback((e: PodEpisode, next?: PodEpisode[]) => {
    // A tap teaches the feed too (a small nudge toward that show's genre).
    const g = (e as { genre?: string }).genre || showGenre.current.get(e.showId);
    if (g && GENRE[g]) signal(g, "open");
    onOpenFeed({ showId: e.showId, episodeId: e.id, ep: e, next });
  }, [onOpenFeed, signal]);
  // An older #/watch/... link opens that episode in the swipe feed.
  useEffect(() => {
    if (view.kind !== "watch") return;
    history.replaceState(null, "", location.pathname + location.search + "#/");
    onOpenFeed({ showId: view.showId, episodeId: view.episodeId });
  }, [view, onOpenFeed]);

  const header = (
    <header className={`sticky top-0 z-30 bg-white pt-[var(--sat,env(safe-area-inset-top,0px))] transition-transform duration-300 ease-out motion-reduce:transition-none ${headerHidden ? "-translate-y-full lg:translate-y-0" : "translate-y-0"}`} data-testid="pod-header" data-header-hidden={headerHidden ? "true" : undefined}>
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
      <div className="flex shrink-0 items-center gap-1 sm:gap-3">
        <button onClick={toggleMenu} aria-label="Menu" aria-expanded={drawer} className="-ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[#f2f2f2]"><Menu size={22} strokeWidth={1.8} /></button>
        <button onClick={() => { setChip("all"); go({ kind: "home" }); }} aria-label="Podster home" className="inline-flex items-center gap-1.5 px-1 py-2">
          <svg width="30" height="21" viewBox="0 0 30 21" aria-hidden="true"><rect width="30" height="21" rx="6" fill={ACCENT} /><rect x="8" y="7.5" width="2.4" height="6" rx="1.2" fill="#fff" /><rect x="12.2" y="4.5" width="2.4" height="12" rx="1.2" fill="#fff" /><rect x="16.4" y="6.5" width="2.4" height="8" rx="1.2" fill="#fff" /><rect x="20.6" y="8.5" width="2.4" height="4" rx="1.2" fill="#fff" /></svg>
          <span className="text-[20px] font-bold tracking-[-0.04em]">Podster</span>
        </button>
      </div>
      <form role="search" className="flex min-w-0 max-w-[640px] flex-1 items-center" onSubmit={(e) => { e.preventDefault(); const t = q.trim(); if (t.length >= 2) go({ kind: "search", q: t }); }}>
        <label htmlFor="ps-q" className="sr-only">Search podcasts</label>
        <input id="ps-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => { setSearching(true); setHint(0); }} onBlur={() => setSearching(false)} placeholder={narrow ? "Search" : HINTS[hint]} aria-label="Search podcasts" className="h-10 min-w-0 flex-1 rounded-l-full border border-r-0 border-[#d3d3d3] px-3 text-base sm:px-4 text-[#0f0f0f] outline-none placeholder:text-[#888] focus:border-[#1c62b9]" />
        <button type="submit" aria-label="Search" className="inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-r-full border border-[#d3d3d3] bg-[#f8f8f8] hover:bg-[#f0f0f0] sm:w-16"><Search size={20} strokeWidth={1.8} /></button>
      </form>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <div role="group" aria-label="Appearance: Auto, Light, Dark" className="hidden shrink-0 items-center gap-0.5 rounded-full border border-[#d3d3d3] p-1 lg:flex">
          {([["system", "Auto", Monitor], ["light", "Light", Sun], ["dark", "Dark", Moon]] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" onClick={() => setTheme(value)} aria-pressed={theme === value} title={value === "system" ? "Auto — match device theme" : `${label} mode`}
              className={`flex h-8 items-center justify-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition-colors ${theme === value ? "bg-[#ff6a1f] text-white" : "text-[#606060] hover:bg-[#f2f2f2]"}`}><Icon size={15} strokeWidth={1.9} /><span>{label}</span></button>
          ))}
        </div>
        <button onClick={() => onOpenFeed()} className="hidden h-9 items-center gap-2 rounded-full border border-[#e5e5e5] px-4 text-sm font-medium hover:bg-[#f2f2f2] md:inline-flex"><GalleryVertical size={17} strokeWidth={1.8} />Swipe feed</button>
        {!pro
          ? <button onClick={onSignIn} aria-label="Sign in" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#d3d3d3] px-2 text-sm font-medium text-[#065fd4] hover:bg-[#def1ff] min-[420px]:px-3"><UserCircle size={19} strokeWidth={1.8} /><span className="hidden min-[420px]:inline">Sign in</span></button>
          : <span className="relative">
            <button onClick={() => setAcctOpen((v) => !v)} aria-expanded={acctOpen} aria-label="Your account" className="grid h-9 w-9 place-items-center rounded-full bg-[#ff6a1f] text-sm font-bold text-white">{email ? email.slice(0, 1).toUpperCase() : <UserCircle size={20} />}</button>
            {acctOpen && <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-[#e5e5e5] bg-white p-2 text-[#0f0f0f] shadow-2xl">
              <p className="truncate px-3 pb-2 pt-1 text-sm font-semibold">{email || "Signed in"}</p>
              <p className="px-3 pb-2 text-xs text-[#606060]">Podster Member</p>
              <button onClick={() => { setAcctOpen(false); setPrivacyOpen(true); }} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-[#f2f2f2]"><ShieldCheck size={16} />Account & privacy</button>
              <button onClick={() => { const on = !smartDownloadsOn(); setSmartDownloads(on); setAcctOpen(false); say(on ? "Smart downloads are on." : "Smart downloads are off."); }} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-[#f2f2f2]"><ArrowDownToLine size={16} />Smart downloads: {smartDownloadsOn() ? "on" : "off"}</button>
              <button onClick={() => { setAcctOpen(false); onSignOut(); }} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-[#f2f2f2]"><LogOut size={16} />Sign out</button>
            </div>}
          </span>}
        <button aria-label="Notifications" className="hidden h-10 w-10 items-center justify-center rounded-full hover:bg-[#f2f2f2] sm:inline-flex"><Bell size={21} strokeWidth={1.8} /></button>
      </div>
      </div>
    </header>
  );

  const navItem = (label: string, icon: React.ReactNode, on: boolean, act: () => void) => (
    <button key={label} onClick={() => { setDrawer(false); act(); }} className={`flex h-10 w-full items-center gap-6 rounded-[10px] px-3 text-left text-sm hover:bg-[#f2f2f2] ${on ? "bg-[#f2f2f2] font-semibold" : ""}`}>{icon}<span className="truncate">{label}</span></button>
  );
  const menuBody = <>
      {navItem("Home", <HomeIcon size={22} strokeWidth={1.8} />, view.kind === "home", () => { setChip("all"); go({ kind: "home" }); })}
      {navItem("Pod modes", <ListMusic size={22} strokeWidth={1.8} />, view.kind === "modes" || view.kind === "mode", () => go({ kind: "modes" }))}
      {navItem("Swipe feed",<GalleryVertical size={22} strokeWidth={1.8} />, false, () => onOpenFeed())}
      {navItem("Open Mic", <Mic size={22} strokeWidth={1.8} />, false, () => onOpenFeed(undefined, "openmic"))}
      {navItem("Social", <MessageCircle size={22} strokeWidth={1.8} />, false, () => onOpenFeed(undefined, "social"))}
      {navItem("Radio", <RadioIcon size={22} strokeWidth={1.8} />, view.kind === "radio", () => go({ kind: "radio" }))}
      {navItem("Music", <MusicIcon size={22} strokeWidth={1.8} />, view.kind === "music", () => go({ kind: "music" }))}
      {navItem(NEWS_RADIO_NAME, <span className="grid h-[22px] w-[22px] place-items-center"><span className="h-2.5 w-2.5 rounded-full bg-[#ff3b30] motion-safe:animate-pulse" /></span>, false, () => onOpenFeed(undefined, undefined, { id: NEWS_RADIO_ID, index: 0 }))}
      {navItem("Live news stations", <RadioIcon size={22} strokeWidth={1.8} />, view.kind === "newsstations", () => go({ kind: "newsstations" }))}
      {navItem("Up to the minute news", <Zap size={22} strokeWidth={1.8} />, view.kind === "now", () => go({ kind: "now" }))}
      {navItem("Stand-up", <Mic2 size={22} strokeWidth={1.8} />, view.kind === "standup", () => go({ kind: "standup" }))}
      {navItem("Audiobooks", <BookOpen size={22} strokeWidth={1.8} />, view.kind === "books" || view.kind === "book", () => go({ kind: "books" }))}
      {navItem("Wiki podcasts", <Library size={22} strokeWidth={1.8} />, view.kind === "wiki", () => go({ kind: "wiki" }))}
      {navItem("Listen together", <Users size={22} strokeWidth={1.8} />, view.kind === "party", () => go({ kind: "party", id: "new" }))}
      {navItem("Study Podster", <GraduationCap size={22} strokeWidth={1.8} />, view.kind === "study", () => go({ kind: "study" }))}
      {navItem("Meeting Pod", <Briefcase size={22} strokeWidth={1.8} />, view.kind === "meeting", () => go({ kind: "meeting" }))}
      {navItem(live.length ? `Live · ${live.length}` : "Live", <span className="grid h-[22px] w-[22px] place-items-center"><span className={`h-2.5 w-2.5 rounded-full bg-[#ff3b30] ${live.length ? "motion-safe:animate-pulse" : "opacity-50"}`} /></span>, view.kind === "live", () => go({ kind: "live" }))}
      {navItem("Go live", <Mic size={22} strokeWidth={1.8} />, false, () => setGoLive(true))}
      <div className="my-3 h-px bg-[#e5e5e5]" />
      <p className="mx-3 mb-1.5 mt-1 text-base font-semibold">You</p>
      {navItem("Library", <Library size={22} strokeWidth={1.8} />, false, () => onOpenFeed(undefined, "library"))}
      {navItem("Bring your shows", <ArrowDownToLine size={22} strokeWidth={1.8} />, view.kind === "import", () => go({ kind: "import" }))}
      {navItem("Liked episodes", <ThumbsUp size={22} strokeWidth={1.8} />, view.kind === "liked", () => go({ kind: "liked" }))}
      {navItem("Listen later", <Clock size={22} strokeWidth={1.8} />, view.kind === "later", () => go({ kind: "later" }))}
      <div className="my-3 h-px bg-[#e5e5e5]" />
      <p className="mx-3 mb-1.5 mt-1 text-base font-semibold">Topics</p>
      {navItem("All", <Sparkles size={22} strokeWidth={1.8} />, view.kind === "home" && chip === "all", () => { setChip("all"); go({ kind: "home" }); })}
      {topics.map((t) => navItem(t, <span className="grid h-[22px] w-[22px] place-items-center text-base font-semibold text-[#606060]">#</span>, view.kind === "home" && chip === `t:${t}`, () => { setChip(`t:${t}`); go({ kind: "home" }); }))}
      {adding
        ? <form onSubmit={(e) => { e.preventDefault(); addTopic(); setDrawer(false); go({ kind: "home" }); }} className="flex items-center gap-1.5 px-2 py-1">
          <label htmlFor="ps-topic-menu" className="sr-only">New topic</label>
          <input id="ps-topic-menu" autoFocus value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="Anyone or anything" maxLength={40} className="h-9 min-w-0 flex-1 rounded-lg border border-[#d3d3d3] px-3 text-sm outline-none focus:border-[#1c62b9]" />
          <button type="submit" className="h-9 rounded-lg bg-[#0f0f0f] px-3 text-sm font-semibold text-white">Add</button>
        </form>
        : <button onClick={() => setAdding(true)} className="flex h-10 w-full items-center gap-6 rounded-[10px] px-3 text-left text-sm text-[#065fd4] hover:bg-[#def1ff]"><span className="grid h-[22px] w-[22px] place-items-center rounded-full ring-1 ring-[#c4c4c4] text-[#606060]">+</span>Your own topic</button>}
      {chipGenres.map((g) => navItem(GENRE[g].name, <span className="grid h-[22px] w-[22px] place-items-center"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GENRE[g].color }} /></span>, view.kind === "home" && chip === g, () => { setChip(g); go({ kind: "home" }); }))}
      <div className="my-3 h-px bg-[#e5e5e5]" />
      {navItem("Your interests", <Heart size={22} strokeWidth={1.8} />, false, onEditInterests)}
      {es.follows.length > 0 && <>
        <div className="my-3 h-px bg-[#e5e5e5]" />
        <p className="mx-3 mb-1.5 mt-1 text-base font-semibold">Following</p>
        {es.follows.slice(0, 12).map((f) => navItem(f.name, <img src={hiRes(f.art, 60)} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />, false, () => {
          api(`/api/earshot/show/${f.id}?x=1${ex}`).then((b) => { const e = (b.episodes || [])[0]; if (e) openEp(e); else say("No episodes to play yet."); }).catch((e) => say(e.message));
        }))}
      </>}
      <div className="my-3 h-px bg-[#e5e5e5]" />
      {navItem("Account & privacy", <ShieldCheck size={22} strokeWidth={1.8} />, false, () => setPrivacyOpen(true))}
      <div className="my-3 h-px bg-[#e5e5e5]" />
      {pro
        ? <><p className="mx-3 text-sm text-[#606060]"><b className="text-[#0f0f0f]">Podster Member.</b> Your show can earn, and your place is kept on every device.{paid ? " Ad-free with Arise All Access." : ""}</p>
          {!paid && allAccess && <div className="mx-1 mt-3" data-testid="pod-all-access">{allAccess}</div>}</>
        : <div className="mx-1 rounded-xl border border-[#e5e5e5] p-3">
          <p className="text-sm font-semibold">Podster Membership</p>
          <p className="mt-1 text-[13px] leading-snug text-[#606060]">Listening is free, with ads. Arise All Access skips the ads and lets you get paid for your own show.</p>
          <button onClick={onJoin} className="mt-3 h-9 w-full rounded-full bg-[#0f0f0f] text-sm font-semibold text-white hover:bg-[#272727]">Become a member</button>
        </div>}
  </>;
  const sidebar = !embed && side && view.kind !== "watch" && (
    <nav aria-label="Library" className="sticky top-[calc(3.5rem+var(--sat,env(safe-area-inset-top,0px)))] hidden max-h-[calc(100vh-56px-var(--sat,env(safe-area-inset-top,0px)))] w-[240px] shrink-0 flex-col gap-0.5 overflow-y-auto p-3 lg:flex">
      {menuBody}
    </nav>
  );

  let content: React.ReactNode;
  if (view.kind === "watch") {
    content = <div className="flex justify-center py-32"><Loader2 className="animate-spin text-[#606060]" size={28} /></div>;
  } else if (view.kind === "search") {
    content = <SearchPage key={view.q} q={view.q} api={api} ex={ex} onOpen={openEp} onMore={setAddTo} hidden={hidden} onSearch={(n) => { setQ(n); go({ kind: "search", q: n }); }} />;
  } else if (view.kind === "modes") {
    content = <div className="min-w-0 flex-1 px-4 pb-16 pt-4 sm:px-6">
      <ModesRow quiet={!!embed} es={es} update={update} onOpen={(m) => go({ kind: "mode", id: m.id })} onNew={() => setNewMode(true)} onDrive={() => onOpenFeed(undefined, undefined, { id: "__drive", index: 0 })} onNews={() => go({ kind: "now" })} onNewsRadio={() => onOpenFeed(undefined, undefined, { id: NEWS_RADIO_ID, index: 0 })} onNewsStations={() => go({ kind: "newsstations" })} />
    </div>;
  } else if (view.kind === "mode") {
    content = <ModePage es={es} id={view.id} update={update} say={say} onBack={() => go({ kind: "modes" })} api={api} ex={ex} onPlay={(index, order) => onOpenFeed(undefined, undefined, { id: view.id, index, order })} />;
  } else if (view.kind === "party") {
    content = <PartyRoom key="party" room={view.id} api={api} wsBase={liveBase} device={device} nickname={nickname} setNickname={setNickname} say={say} pickFrom={all} ex={ex} onRoom={onPartyRoom} onLeave={() => go({ kind: "home" })} />;
  } else if (view.kind === "live") {
    content = <section aria-label="Live now" className="mx-auto max-w-[1100px] px-4 pb-16 pt-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><span className={`h-2 w-2 rounded-full bg-[#ff3b30] ${live.length ? "motion-safe:animate-pulse" : "opacity-40"}`} />Live now</h1>
          <button onClick={() => setGoLive(true)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e5e5e5] px-3 text-sm font-medium hover:bg-[#f2f2f2]"><Mic size={15} />Go live</button>
        </div>
        {live.length
          ? <div className="mt-3 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
            {live.map((l) => <button key={l.id} onClick={() => openLive(l.id)} className="flex w-[220px] shrink-0 items-center gap-3 rounded-xl bg-[#fff4ee] p-3 text-left hover:bg-[#ffe9dc]">
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-xl ring-2 ring-[#ff3b30]">{l.host.avatar || l.host.name.slice(0, 1)}<span className="absolute -bottom-1.5 rounded bg-[#ff3b30] px-1 text-[9px] font-bold text-white">LIVE</span></span>
              <span className="flex min-w-0 flex-col">
                <span className="line-clamp-2 text-sm font-semibold leading-snug">{l.title}</span>
                <span className="truncate text-xs text-[#606060]">@{l.host.handle} · {l.listeners} listening</span>
              </span>
            </button>)}
          </div>
          : <p className="mt-1 text-sm text-[#606060]">No one's live right now. Audio only, so you can go live from anywhere, camera off.</p>}
      </section>;
  } else if (view.kind === "now") {
    content = <div className="min-w-0 flex-1 px-4 pb-16 sm:px-6"><NewsNow api={api} ex={ex} onOpen={openEp} onRadio={() => onOpenFeed(undefined, undefined, { id: NEWS_RADIO_ID, index: 0 })} onBack={() => go({ kind: "home" })} grid={(list) => <Grid list={list} onOpen={openEp} />} /></div>;
  } else if (view.kind === "standup") {
    content = <div className="min-w-0 flex-1 px-4 sm:px-6"><StandupHub api={api} ex={ex} say={say} onBack={() => go({ kind: "home" })} grid={(list) => <Grid list={list} onOpen={openEp} />} /></div>;
  } else if (view.kind === "import") {
    content = <ImportView api={api} es={es} update={update} say={say} onBack={() => go({ kind: "home" })} onSearch={(q) => go({ kind: "search", q })} onFollowing={() => onOpenFeed(undefined, "library")} />;
  } else if (view.kind === "study" || view.kind === "meeting") {
    content = <StudioView kind={view.kind} api={api} apiBase={liveBase.replace(/^ws/, "http")} say={say} onBack={() => go({ kind: "home" })} onSwitch={(k) => go({ kind: k })} />;
  } else if (view.kind === "radio") {
    content = <RadioView onPlay={playStation} current={station} />;
  } else if (view.kind === "newsstations") {
    content = <NewsStationsView onPlay={playStation} current={station} onBack={() => go({ kind: "home" })} />;
  } else if (view.kind === "music") {
    content = <MusicView api={api} current={listening} onPlay={playMusic} />;
  } else if (view.kind === "wiki") {
    content = <WikiView onBack={() => go({ kind: "home" })} start={wikiOpen} />;
  } else if (view.kind === "books") {
    content = <AudiobooksView api={api} pro={pro} onJoin={onJoin} current={reading} onOpen={(id) => go({ kind: "book", id })} />;
  } else if (view.kind === "book") {
    content = <BookPage key={view.id} api={api} id={view.id} current={reading} playing={bookPlaying} onPlay={playBook} onToggle={toggleBook} onBack={() => go({ kind: "books" })} onOpen={(id) => go({ kind: "book", id })} />;
  } else if (view.kind === "liked" || view.kind === "later") {
    const list = (view.kind === "liked" ? es.liked : es.saved).map(fromSaved);
    content = <div className="px-4 pb-16 pt-4 sm:px-6">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">{view.kind === "liked" ? "Liked episodes" : "Listen later"}</h1>
      {list.length ? <Grid list={list} onOpen={openEp} /> : <p className="text-[#606060]">{view.kind === "liked" ? "Episodes you like show up here." : "Tap Save on any episode to keep it here for later."}</p>}
    </div>;
  } else {
    const chipCls = (on: boolean) => `h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-medium ${on ? "bg-[#0f0f0f] text-white" : "bg-[#f2f2f2] hover:bg-[#e5e5e5]"}`;
    const topic = chip.startsWith("t:") ? chip.slice(2) : null;
    const more = !topic && chip !== "all" && !genres.includes(chip) ? extra[chip] : null;
    // Home is never blank when there are shows: if the picker found none it could use, their genres' shows are shown as they are.
    const fallback = chip === "all" && !feed.length && pools ? genres.flatMap((g) => cardsOf(g, pools[g] || [])) : [];
    const shown = chip === "all" ? (feed.length ? feed : fallback) : Array.isArray(more) ? more : cardsOf(chip, pools?.[chip] || []);
    const noShows = chip === "all" && !!pools && !shown.length;
    content = <div className="min-w-0 flex-1 px-4 pb-16 sm:px-6">
      <section aria-label="Why Podster" className="ps-keep relative mb-5 mt-3 flex h-11 items-center overflow-hidden rounded-full bg-[#0f0f0f] text-white ring-1 ring-white/10">
        <style>{"@keyframes ps-tag{0%{opacity:0;transform:translateY(70%);filter:blur(3px)}60%{filter:blur(0)}100%{opacity:1;transform:translateY(0)}}.ps-tag{animation:ps-tag .6s cubic-bezier(.2,.8,.2,1) both}@keyframes ps-tick{from{transform:translateX(0)}to{transform:translateX(-50%)}}.ps-tick{animation:ps-tick 70s linear infinite}.ps-strip:hover .ps-tick,.ps-strip:active .ps-tick,.ps-strip:focus-within .ps-tick{animation-play-state:paused}@media (prefers-reduced-motion:reduce){.ps-tick,.ps-tag{animation:none}}"}</style>
        <span className="ps-keep relative z-10 flex h-full w-[11.5rem] shrink-0 items-center overflow-hidden bg-[#0f0f0f] pl-4 pr-2 text-[13px] font-semibold text-[#ff8a3d] sm:w-[13.5rem]" aria-live="off"><span key={tag} className="ps-tag block truncate">{TAGS[tag]}</span></span>
        <div className="ps-strip relative h-full min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_24px,#000_calc(100%-24px),transparent)]">
          <p className="sr-only">{WHY.map((w) => `${w.h} ${w.p}`).join(" ")}</p>
          <div aria-hidden="true" className="ps-tick flex h-full w-max items-center whitespace-nowrap">
            {[0, 1].map((k) => <span key={k} className="flex items-center">
              {WHY.map((w) => <span key={w.h} className="flex items-center pr-8 text-[13px]"><b className="font-semibold">{w.h}</b><span className="ml-1.5 text-white/70">{w.p}</span><span className="ml-8 h-1 w-1 rounded-full bg-white/30" /></span>)}
            </span>)}
          </div>
        </div>
      </section>
      {chip !== "all" && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {!topic && <h1 className="text-2xl font-bold tracking-tight">{GENRE[chip]?.name}</h1>}
        <div className={`flex gap-2 ${topic ? "ml-auto" : ""}`}>
          {topic && <button onClick={() => { setTopics(topics.filter((x) => x !== topic)); setChip("all"); }} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-[#606060] hover:bg-[#f2f2f2]">Remove topic</button>}
          <button onClick={() => setChip("all")} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f2f2f2] pl-4 pr-3 text-sm font-medium hover:bg-[#e5e5e5]">All<X size={15} /></button>
        </div>
      </div>}

      {chip === "all" && <ContinueListening nowPod={nowPod} visible={visible} onToggle={onPodToggle} onOpenNow={onPodOpen}
        onResume={(id, sp) => onOpenFeed({ showId: sp.showId, episodeId: id })} />}
      {chip === "all" && !pro && <section aria-label="Podster Membership" className="ps-keep relative mb-6 mt-1 overflow-hidden rounded-2xl bg-[#0f0f0f] text-white ring-1 ring-white/10">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#ff8a3d]">Podster Membership</p>
            <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight sm:text-[30px]">Make your show pay.</h2>
            <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-[14px] text-white/80 sm:grid-cols-2">
              <li className="flex items-center gap-2"><Check size={15} className="shrink-0 text-[#ff8a3d]" />Get paid for your own show</li>
              <li className="flex items-center gap-2"><Check size={15} className="shrink-0 text-[#ff8a3d]" />Your place saved on every device</li>
              <li className="flex items-center gap-2"><Check size={15} className="shrink-0 text-[#ff8a3d]" />Your Pod Modes and likes everywhere</li>
              <li className="flex items-center gap-2"><Check size={15} className="shrink-0 text-[#ff8a3d]" />Free to listen, with ads (All Access skips them)</li>
            </ul>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <button onClick={onJoin} className="h-12 rounded-full px-7 text-[15px] font-semibold hover:opacity-90" style={{ background: "#ffffff", color: "#0f0f0f" }}>Become a member</button>
            <span className="text-xs text-white/55">Sign in with your email. No card needed today.</span>
          </div>
        </div>
      </section>}

      {!topic && chip !== "all" && <TopShows shows={topShows} onShow={openShowLatest} label={`Top in ${GENRE[chip]?.name ?? ""}`} note="Everything below stays unranked." />}

      {chip === "all" && es.settings.hoursBack && <div className="mb-5"><HoursBackCard light member quiet={!!embed} onJoin={onJoin} onHide={() => { update((e) => ({ ...e, settings: { ...e.settings, hoursBack: false } })); say("Hours back is hidden. Turn it on again in Settings."); }} /></div>}


      {topic ? <TopicResults key={topic} topic={topic} api={api} ex={ex} onOpen={openEp} top={tops[`t:${topic}`] || []} />
        : err ? <div className="py-20 text-center"><p className="text-[#606060]">{err}</p><button onClick={load} className="mt-4 h-9 rounded-full bg-[#0f0f0f] px-4 text-sm font-semibold text-white">Try again</button></div>
        : !pools || more === "loading" ? <Skeleton />
        : more === "error" ? <p className="py-20 text-center text-[#606060]">Couldn't load {GENRE[chip]?.name}. Try again in a moment.</p>
        : chip === "all" && shown.length ? <>{embed ? <><h2 className="mb-1 text-[12px] font-semibold uppercase tracking-[.06em] text-[#787774]">Up next</h2><QuietList list={shown} onOpen={openEp} /></> : <Grid list={shown} onOpen={openEp} />}<div ref={moreRef} className="flex justify-center py-10" aria-hidden="true"><Loader2 className="animate-spin text-[#606060]" size={22} /></div></>
        : shown.length ? <Endless key={chip} resetKey={chip} seed={shown} more={moreFor(chip, Array.isArray(more) ? (extraPools[chip] || []) : (pools?.[chip] || []))} grid={(list) => <Grid list={list} onOpen={openEp} />} />
        : noShows ? <div className="py-20 text-center" data-testid="pod-empty"><p className="text-[#606060]">Podcasts are taking longer than usual to load.</p><button onClick={load} className="mt-4 h-9 rounded-full bg-[#0f0f0f] px-4 text-sm font-semibold text-white">Try again</button></div>
        : <p className="py-20 text-center text-[#606060]">Nothing here yet. Try another topic.</p>}
    </div>;
  }

  return <MoreCtx.Provider value={setAddTo}><HiddenCtx.Provider value={hidden}><div data-ps-root="" className={`min-h-full bg-white text-[#0f0f0f] [&_input]:text-[#0f0f0f] [&_input::placeholder]:text-[#767676] ${dark ? "ps-dark [color-scheme:dark]" : "[color-scheme:light]"} [font-family:Roboto,Inter,ui-sans-serif,system-ui,-apple-system,'Segoe_UI',sans-serif]`}>
    <style>{MENU_CSS}</style>
    {dark && <style>{DARK_CSS}</style>}
    {!embed && header}
    {drawer && <div className="fixed inset-0 z-[65]" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="ps-fade absolute inset-0 touch-none bg-black/45" onClick={() => setDrawer(false)} />
      <nav aria-label="Menu" className="ps-slide absolute inset-y-0 left-0 flex w-[290px] max-w-[85vw] touch-pan-y flex-col gap-0.5 overflow-y-auto overflow-x-hidden overscroll-contain bg-white px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-0 shadow-2xl">
        {/* Stays at the top while the list scrolls, so items never slide up under the clock. */}
        <div className="sticky top-0 z-10 -mx-3 mb-2 flex shrink-0 items-center justify-between bg-white pb-1 pl-5 pr-3 pt-[calc(var(--sat,env(safe-area-inset-top,0px))+0.5rem)]">
          <span className="inline-flex items-center gap-1.5"><svg width="30" height="21" viewBox="0 0 30 21" aria-hidden="true"><rect width="30" height="21" rx="6" fill="#ff6a1f" /><rect x="8" y="7.5" width="2.4" height="6" rx="1.2" fill="#fff" /><rect x="12.2" y="4.5" width="2.4" height="12" rx="1.2" fill="#fff" /><rect x="16.4" y="6.5" width="2.4" height="8" rx="1.2" fill="#fff" /><rect x="20.6" y="8.5" width="2.4" height="4" rx="1.2" fill="#fff" /></svg><span className="text-[19px] font-bold tracking-[-0.04em]">Podster</span></span>
          <button onClick={() => setDrawer(false)} aria-label="Close menu" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#f2f2f2]"><X size={22} /></button>
        </div>
        {menuBody}
        <div className="my-3 h-px bg-[#e5e5e5]" />
        <div className="px-3 py-2" role="group" aria-label="Appearance">
          <p className="mb-2 text-xs font-semibold text-[#606060]">Appearance</p>
          <div className="flex gap-1 rounded-xl border border-[#e5e5e5] p-1">
            {([["system", "Auto", Monitor], ["light", "Light", Sun], ["dark", "Dark", Moon]] as const).map(([value, label, Icon]) => (
              <button type="button" key={value} onClick={() => setTheme(value)} aria-pressed={theme === value}
                className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ${theme === value ? "bg-[#ff6a1f] text-white" : "text-[#606060] hover:bg-[#f2f2f2]"}`}><Icon size={16} />{label}</button>
            ))}
          </div>
        </div>
        {pro
          ? <button onClick={() => { setDrawer(false); onSignOut(); }} className="flex min-h-10 w-full items-center gap-6 rounded-[10px] px-3 py-1.5 text-left text-sm hover:bg-[#f2f2f2]"><LogOut size={22} strokeWidth={1.8} className="shrink-0" /><span className="min-w-0 flex-1"><span className="block">Sign out</span>{email && <span className="block truncate text-xs opacity-60">{email}</span>}</span></button>
          : <button onClick={() => { setDrawer(false); onSignIn(); }} className="flex h-10 w-full items-center gap-6 rounded-[10px] px-3 text-left text-sm font-medium text-[#065fd4] hover:bg-[#def1ff]"><UserCircle size={22} strokeWidth={1.8} />Sign in</button>}
      </nav>
    </div>}
    <div className={`flex items-start ${station || reading || listening || nowPod ? "pb-20" : ""}`}>{sidebar}<main className="min-w-0 flex-1 pb-24 lg:pb-0">{content}</main></div>
    {/* Phones: a floating tab bar (Home, Swipe feed, Create, You), like the iPhone's own apps. It
        sits above whatever is playing at the bottom. The full menu is still behind ☰. */}
    {!embed && view.kind !== "watch" && <nav aria-label="Podster tabs" className="ps-keep fixed left-1/2 z-[45] flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between rounded-full bg-[#121212]/90 p-1.5 text-white shadow-[0_10px_40px_rgba(0,0,0,.35)] ring-1 ring-white/10 backdrop-blur-xl lg:hidden"
      style={{ bottom: `calc(env(safe-area-inset-bottom, 0px) + ${station || reading || listening || nowPod ? "5.25rem" : "0.75rem"})` }}>
      {([
        ["home", "Home", <HomeIcon key="h" size={24} strokeWidth={1.9} />, view.kind === "home" && !tabSheet, () => { setTabSheet(null); setChip("all"); go({ kind: "home" }); }],
        ["feed", "Swipe feed", <GalleryVertical key="f" size={24} strokeWidth={1.9} />, false, () => { setTabSheet(null); onOpenFeed(); }],
        ["create", "Create", <PlusCircle key="c" size={28} strokeWidth={1.7} />, tabSheet === "create", () => setTabSheet((t) => (t === "create" ? null : "create"))],
        ["you", "You", pro && email ? <span key="y" className="grid h-8 w-8 place-items-center rounded-full bg-[#ff6a1f] text-sm font-bold">{email.slice(0, 1).toUpperCase()}</span> : <UserCircle key="y" size={26} strokeWidth={1.8} />, tabSheet === "you", () => setTabSheet((t) => (t === "you" ? null : "you"))],
      ] as const).map(([id, label, icon, on, act]) => <button key={id} type="button" onClick={act} aria-label={label} aria-pressed={on} data-testid={`pod-tab-${id}`}
        className={`flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition ${on ? "bg-white/15" : "active:bg-white/10"}`}>{icon}<span className="text-[10px] font-semibold leading-none text-white/80">{id === "feed" ? "Swipe" : label}</span></button>)}
    </nav>}
    {tabSheet && <div role="dialog" aria-modal="true" aria-label={tabSheet === "create" ? "Create" : "You"} onClick={(e) => { if (e.target === e.currentTarget) setTabSheet(null); }}
      className="fixed inset-0 z-[44] flex items-end bg-black/40 px-3 lg:hidden" style={{ paddingBottom: `calc(env(safe-area-inset-bottom, 0px) + ${station || reading || listening || nowPod ? "10rem" : "5.5rem"})` }}>
      <div className="max-h-[70dvh] w-full overflow-y-auto rounded-3xl bg-white p-2 text-[#0f0f0f] shadow-2xl">
        {tabSheet === "create" ? <>
          <p className="px-3 pb-1 pt-2 text-sm font-semibold text-[#606060]">Create</p>
          {navItem("Study Podster", <GraduationCap size={22} strokeWidth={1.8} />, view.kind === "study", () => { setTabSheet(null); go({ kind: "study" }); })}
          {navItem("Meeting Pod", <Briefcase size={22} strokeWidth={1.8} />, view.kind === "meeting", () => { setTabSheet(null); go({ kind: "meeting" }); })}
          {navItem("Post on Social", <MessageCircle size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); onOpenFeed(undefined, "social"); })}
          {navItem("Go live", <Mic size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); setGoLive(true); })}
          {navItem("Listen together", <Users size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); go({ kind: "party", id: "new" }); })}
          {navItem("Open Mic", <Mic2 size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); onOpenFeed(undefined, "openmic"); })}
        </> : <>
          <div className="flex items-center gap-3 px-3 py-2">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ff6a1f] text-lg font-bold text-white">{pro && email ? email.slice(0, 1).toUpperCase() : <UserCircle size={24} />}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{pro ? email || "Podster Member" : "Listening without an account"}</span><span className="block text-xs text-[#606060]">{pro ? "Podster Member" : "Sign in to keep your place on every device"}</span></span>
            {!pro && <button type="button" onClick={() => { setTabSheet(null); onSignIn(); }} className="h-9 shrink-0 rounded-full bg-[#0f0f0f] px-4 text-sm font-semibold text-white">Sign in</button>}
          </div>
          <div className="my-1 h-px bg-[#e5e5e5]" />
          {navItem("Library", <Library size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); onOpenFeed(undefined, "library"); })}
          {navItem("Bring your shows from another app", <ArrowDownToLine size={22} strokeWidth={1.8} />, view.kind === "import", () => { setTabSheet(null); go({ kind: "import" }); })}
          {navItem("Liked episodes", <ThumbsUp size={22} strokeWidth={1.8} />, view.kind === "liked", () => { setTabSheet(null); go({ kind: "liked" }); })}
          {navItem("Listen later", <Clock size={22} strokeWidth={1.8} />, view.kind === "later", () => { setTabSheet(null); go({ kind: "later" }); })}
          {navItem("Your interests", <Heart size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); onEditInterests(); })}
          <div className="px-3 py-2" role="group" aria-label="Appearance">
            <p className="mb-2 text-xs font-semibold text-[#606060]">Appearance</p>
            <div className="flex gap-1 rounded-xl border border-[#e5e5e5] p-1">
              {([["system", "Auto", Monitor], ["light", "Light", Sun], ["dark", "Dark", Moon]] as const).map(([value, label, Icon]) => (
                <button type="button" key={value} onClick={() => setTheme(value)} aria-pressed={theme === value}
                  className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ${theme === value ? "bg-[#ff6a1f] text-white" : "text-[#606060] hover:bg-[#f2f2f2]"}`}><Icon size={16} />{label}</button>
              ))}
            </div>
          </div>
          {navItem("Account & privacy", <ShieldCheck size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); setPrivacyOpen(true); })}
          {pro && navItem("Sign out", <LogOut size={22} strokeWidth={1.8} />, false, () => { setTabSheet(null); onSignOut(); })}
        </>}
      </div>
    </div>}
    {privacyOpen && <AccountSheet api={api} email={email} signedIn={pro} say={say} onClose={() => setPrivacyOpen(false)} />}
    {view.kind !== "wiki" && <WikiMini lift={!!(station || reading || listening || nowPod)} onOpen={(t) => { setWikiOpen(t); go({ kind: "wiki" }); }} />}
    {nowPod && !station && !reading && !listening && <div role="region" aria-label="Now playing podcast" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5e5e5] bg-white/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-3">
        <button onClick={onPodOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${nowPod.title}`}>
          <img src={nowPod.art} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" referrerPolicy="no-referrer" />
          <span className="flex min-w-0 flex-col"><span className="truncate text-[14px] font-semibold leading-tight">{nowPod.title}</span><span className="truncate text-[12px] text-[#606060]">{nowPod.show}</span></span>
        </button>
        <button onClick={onPodToggle} aria-label={nowPod.playing ? "Pause" : "Play"} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full">{nowPod.playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</button>
      </div>
    </div>}
    {station && <RadioBar station={station} onStop={stopRadio} say={say} />}
    {listening && <MusicBar listening={listening} onChange={setListening} onStop={stopMusic} say={say} />}
    {reading && <AudiobookBar api={api} pro={pro} onJoin={onJoin} reading={reading} tap={bookTap} onChange={setReading} onStop={stopBook} onPlaying={setBookPlaying} say={say} onOpen={() => go({ kind: "book", id: reading.book.id })} />}
    {askTopics && view.kind === "home" && <TopicsPrompt onDone={doneAsking} />}
    {addTo && <AddToMenu es={es} ep={addTo} update={update} say={say} onClose={() => setAddTo(null)} onDislike={dislike} onBlock={block} />}
    {undo && <div role="status" className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[85] flex w-[min(92vw,440px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl bg-[#0f0f0f] py-2.5 pl-4 pr-2 text-sm text-white shadow-2xl ps-keep" style={{ animation: "ps-fade .2s ease-out both" }}>
      <span className="min-w-0">{undo.text}</span>
      <button onClick={() => { undo.undo(); setUndo(null); }} className="h-9 shrink-0 rounded-lg px-3 font-semibold text-[#3ea6ff] hover:bg-white/10">Undo</button>
    </div>}
    {newMode && <NewModeDialog onClose={() => setNewMode(false)} onMake={(name) => { const id = makeMode(update, name); setNewMode(false); go({ kind: "mode", id }); }} />}
    {visible && pro && <SmartDownloads api={api} follows={es.follows} heard={es.heard} member={pro} ex={ex} say={say} />}
    {goLive && <GoLiveSheet api={api} say={(m) => { say(m); if (/sign in|profile|account/i.test(m)) { setGoLive(false); onJoin(); } }} onClose={() => setGoLive(false)} onStarted={(id, ticket) => { setGoLive(false); setStation(null); setReading(null); setListening(null); setLiveRoom({ id, ticket }); }} />}
    {liveRoom && <LiveRoom key={liveRoom.id} api={api} say={say} roomId={liveRoom.id} ticket={liveRoom.ticket} wsBase={liveBase}
      onClose={() => { setLiveRoom(null); api("/api/earshot/creators/live").then((b) => setLive(b.live || [])).catch(() => {}); }} />}
  </div></HiddenCtx.Provider></MoreCtx.Provider>;
}

/** A 16:9 picture made from a square cover: the cover sits in the middle over a blurred copy of itself. */
/** The cover art itself, edge to edge: rounded, a soft shadow, zooms a little on hover. */
function Thumb({ e, previewing = false }: { e: PodEpisode; previewing?: boolean }) {
  const art = hiRes(e.art, 600);
  return <div className={`relative aspect-square w-full overflow-hidden rounded-2xl bg-[#e5e5e5] transition-shadow duration-300 ${previewing ? "shadow-[0_22px_50px_-18px_rgba(0,0,0,.7)]" : "shadow-[0_12px_30px_-16px_rgba(0,0,0,.55)]"}`}>
    {art && <span className={`absolute inset-0 ${previewing ? "pz-live" : "pz-hover"}`}><img src={art} alt="" loading="lazy" draggable={false} {...artIn} className="pz-art h-full w-full object-cover" /></span>}
    <span className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-black/[.06]" />
    {previewing && <>
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
      <span className="absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-full bg-black/60 py-1 pl-2 pr-2.5 text-[11px] font-semibold text-white backdrop-blur-sm" aria-live="polite">
        <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">{[0, 1, 2, 3].map((k) => <span key={k} className="pz-eq w-[3px] rounded-full bg-[#ff8a3d]" style={{ animationDelay: `${k * 0.15}s` }} />)}</span>
        Preview
      </span>
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25"><span className="pz-fill block h-full bg-[#ff6a1f]" style={{ animationDuration: `${PREVIEW_SECS}s` }} /></span>
    </>}
    {!previewing && e.secs > 0 && <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">{fmtTime(e.secs)}</span>}
  </div>;
}

/** Opens "Add to" for an episode (Listen later, Pod Modes); set once for the whole home page. */
const MoreCtx = createContext<((e: PodEpisode) => void) | null>(null);
/** Shows they blocked and episodes they marked Not interested: never drawn. */
const HiddenCtx = createContext<{ shows: Set<string>; eps: Set<string> }>({ shows: new Set(), eps: new Set() });

function Grid({ list, onOpen }: { list: PodEpisode[]; onOpen: (e: PodEpisode) => void }) {
  // The first ones shown are made ad-free before they're tapped.
  useEffect(() => { prepareClean(list.slice(0, 6)); }, [list]);
  const onMore = useContext(MoreCtx);
  const hidden = useContext(HiddenCtx);
  return <div className="grid gap-x-3.5 gap-y-7 pt-3 [grid-template-columns:repeat(auto-fill,minmax(min(180px,calc(50%_-_7px)),1fr))]">
    {list.filter((e) => !hidden.shows.has(e.showId) && !hidden.eps.has(e.id)).map((e) => <Card key={e.id} e={e} onOpen={onOpen} onMore={onMore} />)}
  </div>;
}

/** The hubs' new look (Arise Podcasts in a hub, Dec 7, 2026): the home page's episodes as a plain list, each row its
 *  art, title, show and length, with Play and ⋮ (add to a Pod Mode or Listen later). */
function QuietList({ list, onOpen }: { list: PodEpisode[]; onOpen: (e: PodEpisode) => void }) {
  useEffect(() => { prepareClean(list.slice(0, 6)); }, [list]);
  const onMore = useContext(MoreCtx);
  const hidden = useContext(HiddenCtx);
  const len = (s: number) => { const m = Math.round((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : m ? `${m} min` : ""; };
  return <ul className="divide-y divide-[#ebebea]" data-testid="pod-quiet-list">{list.filter((e) => !hidden.shows.has(e.showId) && !hidden.eps.has(e.id)).map((e) => <li key={e.id} className="flex items-center gap-3 py-2.5">
    <button type="button" onClick={() => onOpen(e)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {e.art ? <img src={hiRes(e.art, 120)} alt="" {...artIn} className="h-11 w-11 shrink-0 rounded-[10px] object-cover" /> : <span className="h-11 w-11 shrink-0 rounded-[10px] bg-[#efecfd]" />}
      <span className="min-w-0"><span className="block truncate text-[14px] font-semibold text-[#191919]">{e.title}</span><span className="block truncate text-[12.5px] text-[#787774]">{[e.show, len(e.secs)].filter(Boolean).join(" · ")}</span></span>
    </button>
    {onMore && <button type="button" onClick={() => onMore(e)} aria-label={`More for ${e.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#787774] hover:bg-[#f7f7f5]"><MoreVertical size={17} /></button>}
    <button type="button" onClick={() => onOpen(e)} aria-label={`Play ${e.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#ebebea] bg-white text-[#191919]"><Play size={13} fill="currentColor" /></button>
  </li>)}</ul>;
}

/** An episode card: tap to listen; tap ⋮, or press and hold, to add it to a Pod Mode. */
// Press and hold an episode: a short preview plays while you hold (let go to stop). One shared
// player for every card. It starts muted the moment a finger lands (phones only allow sound that a
// touch started) and turns its sound on once the hold counts, so a quick tap never makes a noise.
let previewAudio: HTMLAudioElement | null = null;
const previewEl = () => { if (!previewAudio) { previewAudio = new Audio(); previewAudio.preload = "auto"; } return previewAudio; };
const PREVIEW_SECS = 30;
/** Where a preview starts: past the intro and opening ads (90 s in, or 15% into a short episode). */
const previewAt = (secs: number) => (secs && secs < 600 ? Math.round(secs * 0.15) : 90);

/** An episode card: tap to listen; press and hold to hear a preview; ⋮ adds it to a Pod Mode. */
function Card({ e, onOpen, onMore }: { e: PodEpisode; onOpen: (e: PodEpisode) => void; onMore: ((e: PodEpisode) => void) | null }) {
  const hold = useRef<{ t: ReturnType<typeof setTimeout> | null; stop: ReturnType<typeof setTimeout> | null; x: number; y: number; fired: boolean }>({ t: null, stop: null, x: 0, y: 0, fired: false });
  const [previewing, setPreviewing] = useState(false);
  const canPreview = /^https:\/\//i.test(e.audio || "");
  const end = () => {
    const h = hold.current;
    if (h.t) clearTimeout(h.t); h.t = null;
    if (h.stop) clearTimeout(h.stop); h.stop = null;
    const a = previewAudio;
    if (a && a.dataset.ep === e.id) { a.pause(); a.muted = true; delete a.dataset.ep; }
    setPreviewing(false);
  };
  useEffect(() => () => end(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const start = (ev: React.PointerEvent) => {
    if (ev.button !== 0 || !canPreview) return;
    const h = hold.current;
    h.fired = false; h.x = ev.clientX; h.y = ev.clientY;
    const a = previewEl();
    a.pause(); a.muted = true; a.volume = 1;
    a.dataset.ep = e.id;
    a.src = `${e.audio}#t=${previewAt(e.secs)}`;
    a.play().catch(() => {});
    if (h.t) clearTimeout(h.t);
    h.t = setTimeout(() => {
      h.t = null; h.fired = true;
      if (a.dataset.ep !== e.id) return;
      a.muted = false;
      if (a.paused) a.play().catch(() => {});
      setPreviewing(true);
      try { navigator.vibrate?.(12); } catch { /* no vibration */ }
      h.stop = setTimeout(end, PREVIEW_SECS * 1000);
    }, 420);
  };
  return <div className={`group relative min-w-0 select-none transition-transform duration-300 [-webkit-touch-callout:none] ${previewing ? "z-10 scale-[1.03]" : ""}`}>
    <button
      onClick={() => { if (hold.current.fired) { hold.current.fired = false; return; } onOpen(e); }}
      onPointerDown={start}
      onPointerMove={(ev) => { const h = hold.current; if (!h.fired && h.t && Math.hypot(ev.clientX - h.x, ev.clientY - h.y) > 10) end(); }}
      onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
      onContextMenu={(ev) => ev.preventDefault()}
      className="flex w-full min-w-0 flex-col gap-2 rounded-[10px] text-left [touch-action:manipulation] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c62b9] focus-visible:ring-offset-4">
      <Thumb e={e} previewing={previewing} />
      <div className="flex gap-2.5 pr-7">
        <img src={hiRes(e.art, 60)} alt="" draggable={false} className="h-7 w-7 shrink-0 rounded-full bg-[#e5e5e5] object-cover" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="line-clamp-2 text-sm font-semibold leading-snug">{e.title}</span>
          <span className="truncate text-xs text-[#606060]">{e.show}</span>
          <span className="text-xs text-[#606060]">{ago(e.date)}</span>
        </div>
      </div>
    </button>
    {onMore && <button onClick={() => onMore(e)} aria-label={`Add “${e.title}” to a Pod Mode`} className="absolute right-[-6px] top-[calc(100%-3.6rem)] inline-flex h-9 w-9 items-center justify-center rounded-full text-[#0f0f0f] hover:bg-[#f2f2f2] sm:opacity-70 sm:group-hover:opacity-100"><MoreVertical size={18} /></button>}
  </div>;
}

/** First visit: pick two or more topics for the feed, or skip and start from what's popular. */
function TopicsPrompt({ onDone }: { onDone: (picked: string[] | null) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (g: string) => setPicked((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]));
  return <div role="dialog" aria-modal="true" aria-labelledby="ps-topics-title" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 px-3 pb-3 sm:items-center">
    <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white text-[#0f0f0f] shadow-2xl">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 id="ps-topics-title" className="text-xl font-bold tracking-tight">What are you into?</h2>
          <p className="mt-1 text-sm text-[#606060]">Pick two or more. Your feed starts there and keeps learning from what you play.</p>
        </div>
        <button onClick={() => onDone(null)} aria-label="Skip" className="-mr-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[#f2f2f2]"><X size={20} /></button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 overflow-y-auto px-5 pb-4">
        {GENRES.filter((g) => g.id !== "kids").map((g) => { const on = picked.includes(g.id); return <button key={g.id} onClick={() => toggle(g.id)} aria-pressed={on} className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${on ? "bg-[#0f0f0f] text-white" : "bg-[#f2f2f2] hover:bg-[#e5e5e5]"}`}>{on && <Check size={15} />}{g.name}</button>; })}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#ececec] px-5 py-4">
        <button onClick={() => onDone(null)} className="h-11 rounded-full px-4 text-sm font-medium text-[#606060] hover:bg-[#f2f2f2]">Skip for now</button>
        <button onClick={() => onDone(picked)} disabled={picked.length < 2} className="h-11 rounded-full bg-[#0f0f0f] px-6 text-sm font-semibold text-white disabled:opacity-40">{picked.length < 2 ? `Pick ${2 - picked.length} more` : "Start my feed"}</button>
      </div>
    </div>
  </div>;
}

const byRank = (list: PoolShow[]): PodShow[] => list.slice().sort((a, b) => a.rank - b.rank).map((p) => p.show).slice(0, 16);

/** Big round show covers: the most popular shows for a genre or topic. */
function TopShows({ shows, onShow, label, note }: { shows: PodShow[]; onShow: (s: PodShow) => void; label: string; note: string }) {
  if (!shows.length) return null;
  return <section aria-label={label} className="mb-6 mt-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="text-base font-semibold">{label}</h2>
      <span className="text-xs text-[#606060]">{note}</span>
    </div>
    <div className="-mx-1 mt-3 flex gap-5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      {shows.map((sh, i) => <button key={sh.id} onClick={() => onShow(sh)} className="flex w-[96px] shrink-0 flex-col items-center gap-2 text-center sm:w-[112px]">
        <span className="relative">
          <span className="block overflow-hidden rounded-full bg-[#f2f2f2]"><img src={hiRes(sh.art, 240)} alt="" loading="lazy" {...artIn} className="pz-art h-[96px] w-[96px] rounded-full object-cover transition-transform duration-500 hover:scale-110 sm:h-[112px] sm:w-[112px]" /></span>
          <span className="absolute -bottom-1 -left-1 grid h-7 min-w-7 place-items-center rounded-full bg-[#0f0f0f] px-1.5 text-xs font-bold text-white ring-2 ring-white">{i + 1}</span>
        </span>
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug">{sh.name}</span>
      </button>)}
    </div>
  </section>;
}

function Skeleton() {
  return <div className="grid gap-x-3.5 gap-y-7 pt-3 [grid-template-columns:repeat(auto-fill,minmax(min(180px,calc(50%_-_7px)),1fr))]" aria-label="Loading" role="status">
    {Array.from({ length: 18 }, (_, i) => <div key={i} className="flex flex-col gap-2 motion-safe:animate-pulse">
      <div className="aspect-video rounded-[10px] bg-[#f2f2f2]" />
      <div className="flex gap-2.5"><div className="h-7 w-7 rounded-full bg-[#f2f2f2]" /><div className="flex flex-1 flex-col gap-2"><div className="h-4 w-11/12 rounded bg-[#f2f2f2]" /><div className="h-4 w-2/3 rounded bg-[#f2f2f2]" /></div></div>
    </div>)}
  </div>;
}

function SearchResults({ q, api, ex, onOpen }: { q: string; api: Api; ex: string; onOpen: (e: PodEpisode) => void }) {
  const [res, setRes] = useState<{ shows: PodShow[]; episodes: PodEpisode[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api(`/api/earshot/search?q=${encodeURIComponent(q)}${ex}`).then((b) => setRes({ shows: b.shows || [], episodes: b.episodes || [] })).catch((e) => setErr(e.message)); }, [api, q, ex]);
  const openShow = (s: PodShow) => api(`/api/earshot/show/${s.id}?x=1${ex}`).then((b) => { const e = (b.episodes || [])[0]; if (e) onOpen(e); }).catch((e) => setErr(e.message));
  return <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-4 sm:px-6">
    <h1 className="mb-4 text-xl font-semibold">Results for “{q}”</h1>
    {err ? <p className="text-[#606060]">{err}</p> : !res ? <Skeleton /> : <>
      {res.shows.length > 0 && <section aria-label="Shows" className="mb-8">
        <div className="flex gap-6 overflow-x-auto pb-2 [scrollbar-width:none]">
          {res.shows.slice(0, 12).map((s) => <button key={s.id} onClick={() => openShow(s)} className="flex w-[120px] shrink-0 flex-col items-center gap-2 text-center">
            <img src={hiRes(s.art, 240)} alt="" className="h-[120px] w-[120px] rounded-full bg-[#f2f2f2] object-cover" />
            <span className="line-clamp-2 text-sm font-semibold">{s.name}</span>
            <span className="line-clamp-1 text-xs text-[#606060]">{s.author}</span>
          </button>)}
        </div>
      </section>}
      {res.episodes.length ? <Grid list={res.episodes} onOpen={onOpen} /> : !res.shows.length && <p className="text-[#606060]">No podcasts found. Try different words.</p>}
    </>}
  </div>;
}

/** A topic tab: every episode that mentions it, newest first, from any show however small. */
function TopicResults({ topic, api, ex, onOpen, top }: { topic: string; api: Api; ex: string; onOpen: (e: PodEpisode) => void; top: PodShow[] }) {
  const [list, setList] = useState<PodEpisode[] | null>(null);
  const [shows, setShows] = useState<PodShow[]>([]);

  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    api(`/api/earshot/search?q=${encodeURIComponent(topic)}${ex}`).then(async (b) => {
      const eps: PodEpisode[] = b.episodes || [];
      const found: PodShow[] = b.shows || [];
      // Shows named for the topic: their latest episodes count too.
      const named = found.filter((s) => s.name.toLowerCase().includes(topic.toLowerCase())).slice(0, 2);
      const extra = await Promise.all(named.map((s) => api(`/api/earshot/show/${s.id}?x=1${ex}`).then((r) => (r.episodes || []).slice(0, 6).map((e: PodEpisode) => ({ ...e, art: e.art || s.art }))).catch(() => [])));
      const seen = new Set<string>(); const out: PodEpisode[] = [];
      for (const e of [...eps, ...extra.flat()]) if (!seen.has(e.id)) { seen.add(e.id); out.push(e); }
      out.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
      if (live) { setList(out); setShows(found.slice(0, 12)); }
    }).catch((e) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [api, topic, ex]);
  const openShow = (s: PodShow) => api(`/api/earshot/show/${s.id}?x=1${ex}`).then((b) => { const e = (b.episodes || [])[0]; if (e) onOpen(e); }).catch((e) => setErr(e.message));
  const moreFn = useMemo(() => topicMore(api, topic, ex), [api, topic, ex]);
  return <div className="pt-2">
    <h2 className="text-xl font-bold tracking-tight">{topic}</h2>
    <p className="mt-1 text-sm text-[#606060]">Every episode we can find that mentions it, newest first. Big show or brand new, same shelf.</p>
    {err ? <p className="py-16 text-center text-[#606060]">{err}</p> : !list ? <div className="mt-4"><Skeleton /></div> : <>
      <TopShows shows={top} onShow={openShow} label={`Top shows covering ${topic}`} note="Everything below stays unranked." />
      {list.length ? <div className="mt-2"><p className="mb-1 text-[12px] font-semibold uppercase tracking-[.14em] text-[#767676]">Every episode, newest first</p><Endless resetKey={topic} seed={list} more={moreFn} grid={(l) => <Grid list={l} onOpen={onOpen} />} /></div> : <p className="py-16 text-center text-[#606060]">Nothing mentions “{topic}” yet. Try a different spelling.</p>}
    </>}
  </div>;
}


// ---- Continue listening: the episode you were on, and the ones you didn't finish ----
// Each podcast's spot is kept on this device by the player (EarshotPlayer saveSpot, "earshot.spots"),
// and playing an episode again starts from there, so a tap here picks up where you stopped.
type Spot = { t: number; secs: number; title: string; show: string; showId: string; art: string; at: number };
function readSpotsHere(): [string, Spot][] {
  try {
    const v = JSON.parse(localStorage.getItem("earshot.spots") || "{}");
    if (!v || typeof v !== "object") return [];
    return (Object.entries(v) as [string, Spot][]).filter(([, s]) => s && s.showId && s.title && s.t > 0).sort((a, b) => b[1].at - a[1].at);
  } catch { return []; }
}
const leftWords = (s: Spot) => { if (!s.secs) return `${Math.max(1, Math.round(s.t / 60))} min in`; const m = Math.max(1, Math.round((s.secs - s.t) / 60)); return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min left` : `${m} min left`; };

function ContinueListening({ nowPod, visible, onToggle, onOpenNow, onResume }: { nowPod: NowPlaying | null; visible: boolean; onToggle?: () => void; onOpenNow?: () => void; onResume: (id: string, s: Spot) => void }) {
  const [spots, setSpots] = useState<[string, Spot][]>(readSpotsHere);
  // Fresh every time Home is shown (the player saves spots while it plays).
  useEffect(() => { if (visible) setSpots(readSpotsHere()); }, [visible, nowPod?.title]);
  // …and the moment the player saves one (switching shows, pausing), or another tab does.
  useEffect(() => {
    const again = () => setSpots(readSpotsHere());
    window.addEventListener("earshot-spots", again); window.addEventListener("storage", again);
    return () => { window.removeEventListener("earshot-spots", again); window.removeEventListener("storage", again); };
  }, []);
  const hide = (id: string) => {
    try { const v = JSON.parse(localStorage.getItem("earshot.spots") || "{}"); delete v[id]; localStorage.setItem("earshot.spots", JSON.stringify(v)); } catch { /* not kept */ }
    setSpots((x) => x.filter(([k]) => k !== id));
  };
  const rest = spots.filter(([, s]) => !nowPod || s.title !== nowPod.title).slice(0, 12);
  if (!nowPod && !rest.length) return null;
  const art = (src: string) => src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-lg object-cover" /> : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#f2f2f2] text-[#909090]"><Play size={16} /></span>;
  const card = "relative flex w-[17.5rem] shrink-0 snap-start items-center gap-2.5 overflow-hidden rounded-2xl border border-[#e8e8e8] bg-white py-2 pl-2 pr-2.5";
  // One slim row you swipe sideways: what's playing (or paused) first, then the episodes you didn't finish.
  return <section aria-label="Continue listening" className="mb-5 mt-1" data-testid="pod-continue">
    <p className="mb-1.5 text-[13px] font-semibold text-[#606060]">Continue listening</p>
    <div className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden" data-testid="pod-continue-row">
      {nowPod && <div className={card}>
        <button onClick={onOpenNow} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-label={`Open ${nowPod.title}`}>
          {art(nowPod.art)}
          <span className="min-w-0"><span className="block truncate text-[14px] font-semibold leading-tight">{nowPod.title}</span>
            <span className="mt-0.5 block truncate text-[12px] text-[#606060]">{nowPod.playing ? "Playing now" : "Paused"} · {nowPod.show}</span></span>
        </button>
        <button onClick={onToggle} data-testid="pod-continue-toggle" aria-label={nowPod.playing ? "Pause" : "Resume"} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#0f0f0f] text-white">{nowPod.playing ? <Pause size={15} fill="currentColor" strokeWidth={0} /> : <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</button>
      </div>}
      {rest.map(([id, sp], k) => <div key={id} className={card}>
        <button onClick={() => onResume(id, sp)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-label={`Continue ${sp.title}`}>
          {art(sp.art)}
          <span className="min-w-0"><span className="block truncate text-[14px] font-semibold leading-tight">{sp.title}</span>
            <span className="mt-0.5 block truncate text-[12px] text-[#606060]">{leftWords(sp)} · {sp.show}</span></span>
        </button>
        <button onClick={() => onResume(id, sp)} data-testid={!nowPod && k === 0 ? "pod-continue-play" : undefined} aria-label={`Play ${sp.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#e0e0e0] text-[#0f0f0f]"><Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" /></button>
        <button onClick={() => hide(id)} aria-label={`Remove ${sp.title} from Continue listening`} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#b0b0b0] hover:bg-[#f2f2f2] hover:text-[#606060]"><X size={14} /></button>
        {sp.secs > 0 && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#f0f0f0]"><span className="block h-full bg-[#ff6a1f]" style={{ width: `${Math.min(100, (sp.t / sp.secs) * 100)}%` }} /></span>}
      </div>)}
    </div>
  </section>;
}
