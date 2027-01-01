// The Earshot/Podscroll podcast player: genre setup, the swipe feed, Explore, Library and the sheets.
// Used by LifeHub's Earshot app (./Earshot.tsx) and by the separate Podscroll website (podscroll/),
// so it imports nothing from the Arise app itself: the caller passes data, saving and the API.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Bookmark, Car, Check, ChevronDown, ChevronLeft, Clock3, Download, ExternalLink, Mic, Sparkles, Flag, Heart, Info, ListVideo, Loader2, Maximize2, Megaphone, MessageCircle, Minimize2, Minus, Moon, Pause, Play, Plus, RotateCcw, RotateCw, Search, Settings2, Share2, SkipForward, ThumbsDown, Trash2, X } from "lucide-react";
import { episodeKey, offlineAudio, useOfflineAudio } from "./offlineAudio";
import {
  EARSHOT_LIMITS, GENRES, GENRE, SPEEDS, safeTo, chooseEpisode, chooseFreshEpisode, clock, compact, durationWords, mergeAds, pickNext, shareText, startAt, tasteOf, type AdMode,
  type AdRange, type Candidate, type Chapter, type Earshot as EarshotData, type PodEpisode, type PodShow, type PoolShow, type SavedEpisode, type Signal, type TranscriptChunk, type TxSegment,
} from "@shared/earshot";
import { alignAds, copyToShow, guessAdAround, playAdAt, showToCopy, type PlayAd, type ServerAd } from "@shared/earshotAds";
import { AddToSheet, AiFinder, ModeView, ModesHub, ShowPage } from "./EarshotExtras";
import { InfoSheet } from "./EarshotInfo";
import { ClipMaker, LIGHT_CSS, ProfileEditor, ShareSheet, UploadSheet, postEpisodeOf, toEpisode as micEpisode, toShow as micShow } from "./EarshotSocial";
import { CreateSheet, GoLiveSheet, LiveChip, LiveRoom, OpenMic, SignInSheet, Studio, useCreator, type LiveSummary, type MicEpisode } from "./EarshotCreators";
import { OWN_EPISODE, isMicSlot, type ListenSource } from "@shared/earshotCreators";
import { SocialApp } from "./social/SocialApp";
import { PreviewCard, Previews, previewPicks, type PreviewPick } from "./EarshotPreviews";
import { SubjectGrid, SubjectView } from "./EarshotTopics";
import type { Topic } from "@shared/earshotTopics";
import { hiRes, type PodMode } from "@shared/earshot";
import { momentsBetween, hoursWords, sumKinds } from "@shared/earshotListen";
import { AskSheet, CatchUpSheet, DriveSheet, HoursBackCard, MomentBubble, catchUpWorthIt, useTimedComments, type TimedComment } from "./EarshotListen";
import { onOtherSound, soundStarted } from "./soundBus";
import { NEWS_RADIO_ID, NEWS_RADIO_NAME } from "./newsRadio";
import { attachVoiceBoost, countCouldSave, countHoursBack, isBoosted, primeVoiceBoost, readHoursBack, resumeVoiceBoost, setVoiceBoost } from "./listenExtras";

type Counts = { likes: number; comments: number; shares: number; liked: boolean };
type Comment = { id: string; author: string; body: string; at: string; mine: boolean; t?: number | null };
/** want: a particular episode to load (from a Pod Mode or a saved one without its audio). */
type Item = { key: string; show: PodShow; why: string; ep: PodEpisode | null; state: "loading" | "ready" | "none"; want?: string;
  /** A show coming back around once the feed has been through every show it has: play an episode this feed hasn't. */
  again?: boolean;
  /** An Open Mic episode (made by someone on Podster), woven into For You. */
  mic?: { post: string; handle: string; name: string; newVoice: boolean; followed: boolean };
  /** Podster Live News Radio: when this bulletin is on air for everyone (server clock, ms) and how long. */
  live?: { startsAt: number; secs: number } };
type Tab = "foryou" | "following" | "openmic" | "social" | "explore" | "library";

export const ACCENT = "#ff8a3d";
const nowIso = () => new Date().toISOString();
const savedOf = (ep: PodEpisode): SavedEpisode => ({ id: ep.id, showId: ep.showId, title: ep.title, show: ep.show, art: ep.art, secs: ep.secs, at: nowIso(), audio: ep.audio, date: ep.date });
/** A saved episode back as one the player can play (no lookup needed when its audio was kept). */
const episodeOf = (s: SavedEpisode): PodEpisode => ({ id: s.id, showId: s.showId, show: s.show, author: "", title: s.title, about: "", audio: s.audio || "", date: s.date || "", secs: s.secs, art: s.art, link: "", explicit: false });
const agoWords = (iso: string) => {
  const d = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(d)) return "";
  if (d < 3600) return `${Math.max(1, Math.floor(d / 60))}m`;
  if (d < 86400) return `${Math.floor(d / 3600)}h`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

// ===========================================================================
// Day, night, or follow the device. Kept on this device; every part of the app that asks hears changes.
// ===========================================================================
export type Theme = "system" | "light" | "dark";
const THEME_KEY = "earshot.theme";
/** Podster inside Todo Super App: To Do's Day or Night decides while it shows (forceTheme), not this device's pick. */
let forcedTheme: Theme | null = null;
const readTheme = (): Theme => { if (forcedTheme) return forcedTheme; try { const v = localStorage.getItem(THEME_KEY); return v === "light" || v === "dark" ? v : "system"; } catch { return "system"; } };
export function forceTheme(t: Theme | null, quiet = false) { if (forcedTheme === t) return; forcedTheme = t; if (!quiet) window.dispatchEvent(new Event("earshot-theme")); }
export function setTheme(t: Theme) { try { localStorage.setItem(THEME_KEY, t); } catch { /* not kept */ } window.dispatchEvent(new Event("earshot-theme")); }
/** The chosen theme, and whether the app should be light right now. */
export function useTheme(): { theme: Theme; day: boolean } {
  const [theme, set] = useState<Theme>(readTheme);
  const [sysDark, setSysDark] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const sys = () => setSysDark(mq.matches), mine = () => set(readTheme());
    mq.addEventListener("change", sys); window.addEventListener("earshot-theme", mine); window.addEventListener("storage", mine);
    return () => { mq.removeEventListener("change", sys); window.removeEventListener("earshot-theme", mine); window.removeEventListener("storage", mine); };
  }, []);
  return { theme, day: theme === "light" || (theme === "system" && !sysDark) };
}
/** Light versions of the dark sheets (with LIGHT_CSS): their panels and the setup card. */
export const LIGHT_SHEETS_CSS = `.ps-light :is([class*="bg-[#1d1720]"],[class*="bg-[#1c1620]"],[class*="bg-[#15121b]"],[class*="bg-[#17151b]"]){background-color:#fff}
.ps-light [class*="bg-white/[.03]"]{background-color:rgba(15,20,25,.04)}
.ps-light [class*="border-white/10"]{border-color:rgba(15,20,25,.1)}
.ps-light [class*="bg-[#0e0d10]"]{background-color:#fff}
.ps-light [class*="to-[#0e0d10]"]{--tw-gradient-to:#fff var(--tw-gradient-to-position)}
.ps-light [role="switch"][aria-checked="true"].h-7>span.bg-white{background-color:#fff}`;

// ===========================================================================
// Setup: pick genres and pace
// ===========================================================================
export function Setup({ initial, student, onDone, onCancel, brand = "Earshot" }: { brand?: string; initial: EarshotData; student: boolean; onDone: (genres: string[], pace: EarshotData["pace"]) => void; onCancel?: () => void }) {
  const [picked, setPicked] = useState<string[]>(initial.genres);
  const [pace, setPace] = useState(initial.pace);
  const list = GENRES.filter((g) => !student || g.kidSafe);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return <div className="mx-auto max-w-3xl rounded-3xl bg-[#15121b] p-5 text-white shadow-xl sm:p-8">
    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em]" style={{ color: ACCENT }}><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />{brand} · real podcasts</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">What do you want in your ears?</h1>
    <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">Pick at least three genres. Every show is a real podcast from Apple Podcasts, and the feed learns from every like, skip, save and share.{student ? " Student accounts only get clean podcasts." : ""}</p>
    <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {list.map((g) => {
        const on = picked.includes(g.id);
        return <button key={g.id} type="button" onClick={() => toggle(g.id)} aria-pressed={on}
          className={`flex min-h-14 items-center gap-3 rounded-2xl px-3 text-left text-sm font-bold ring-2 transition ${on ? "bg-white/10 ring-[#ff8a3d]" : "bg-white/5 ring-transparent hover:bg-white/10"}`}>
          <span className="grid h-9 w-9 flex-none place-items-center rounded-xl text-xs font-semibold" style={{ background: g.color, color: "#fff" }}>{on ? <Check size={18} /> : g.name.slice(0, 1)}</span>
          <span className="leading-tight">{g.name}</span>
        </button>;
      })}
    </div>
    <p className="mt-6 text-xs font-semibold uppercase tracking-[.16em] text-white/45">How long do you like to listen?</p>
    <div className="mt-2 grid grid-cols-3 gap-2">
      {([["short", "Quick hits", "under 25 min"], ["mix", "Mix it up", "any length"], ["deep", "Deep dives", "45 min +"]] as const).map(([v, label, sub]) =>
        <button key={v} type="button" onClick={() => setPace(v)} aria-pressed={pace === v} className={`rounded-2xl px-2 py-3 text-sm font-bold ring-2 ${pace === v ? "bg-white/10 ring-[#ff8a3d]" : "bg-white/5 ring-transparent"}`}>{label}<span className="block text-xs font-medium text-white/55">{sub}</span></button>)}
    </div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-white/60">{picked.length < 3 ? `Pick ${3 - picked.length} more` : `${picked.length} genres picked`}</span>
      <div className="flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="min-h-11 rounded-full bg-white/10 px-5 font-bold">Cancel</button>}
        <button type="button" disabled={picked.length < 3} onClick={() => onDone(picked, pace)} className="min-h-11 rounded-full px-6 font-semibold bg-white text-[#111013] disabled:opacity-40">Start listening</button>
      </div>
    </div>
  </div>;
}

// ===========================================================================
// The player: feed, explore, library
// ===========================================================================
/** What's playing in the swipe player, for a mini bar on other pages (Podster keeps the player running). */
export type NowPlaying = { title: string; show: string; art: string; playing: boolean; /** Podster Live News Radio is on. */ live?: boolean };
export type PlayerControl = { toggle: () => void; pause: () => void };
export type PlayerProps = {
  /** Shown on screen right now (Podster keeps it running, hidden, on other pages so the sound goes on). */
  visible?: boolean;
  onNowPlaying?: (n: NowPlaying | null) => void;
  control?: { current: PlayerControl | null };
  es: EarshotData; esRef: { current: EarshotData }; update: (fn: (e: EarshotData) => EarshotData) => void;
  api: (path: string, init?: { method?: string; body?: unknown }) => Promise<any>;
  signal: (genre: string, s: Signal) => void; say: (m: string) => void; student: boolean; explicit: boolean; onEditInterests: () => void;
  /** Fill the whole window and leave out the full-screen button (the Podscroll website). */
  standalone?: boolean;
  /** A link back to this episode in the app, used when sharing (else the Apple Podcasts link). */
  shareLink?: (show: PodShow, ep: PodEpisode) => string;
  /** The name comments are posted under, when the app has no accounts (Podscroll). */
  nickname?: string; setNickname?: (name: string) => void;
  /** An episode to open first, from a shared link. */
  /** The episode to open on; `ep` (when the page that was tapped has it) lets it start at once. */
  start?: { showId: string; episodeId: string; ep?: PodEpisode; next?: PodEpisode[] } | null;
  /** The full address of a server path, for audio played through the server (smart ad skip). */
  mediaUrl?: (path: string) => string;
  /** Where LivePod connects (wss://…), when the server is on another address (Podscroll). */
  liveBase?: string;
  /** Podster creators sign in with an email code; the app keeps the session and sends it with requests. */
  onSession?: (token: string | null, email?: string) => void;
  /** Nothing plays while this is on (Podster: the free minute is up and there's no account yet). */
  locked?: boolean;
  /** Podster: the site has its own home page. The scroll shows only For You and Following; Open Mic,
   *  Social, Library and Explore open on their own from that home page (initialTab), and a back
   *  button returns to it. */
  onHome?: () => void;
  initialTab?: Tab;
  /** Goes up each time the site opens a page (Social, Open Mic…) in the running player. */
  tabNonce?: number;
  /** Podster: play a Pod Mode back to back from this episode (opened from the home page). */
  playMode?: { id: string; index: number; shuffle?: boolean; order?: "in" | "shuffle" | "shows" } | null;
};

/** What the server found in this listener's own copy of an episode (server/podcastPlay.ts). */
type SessionAds = { ready: boolean; final: boolean; pending?: boolean; startAt?: number; ads: PlayAd[]; how: string; compared: number; dur?: number; gone?: boolean; clean?: boolean };
type PlaySession = { sid: string; showId: string; ads: SessionAds | null; polls: number; timer: ReturnType<typeof setTimeout> | null; used: number; retried?: boolean; clean?: boolean };
/** An episode's ad-free copy (server/podcastClean.ts): the show with its stitched-in ads cut out, played
 *  straight from storage. Its time is show time; `sid` is its shared session (read along, its ads). */
type CleanCopy = { sid: string; url: string; exp: number; secs: number; ads: PlayAd[] };
// Kept while the page is open: the player is made again for each episode opened from the home page.
const cleanKnown = new Map<string, { copy: CleanCopy | null; at: number }>();
const cleanAsking = new Map<string, Promise<CleanCopy | null>>();
const isCleanSid = (sid: string | undefined) => !!sid && /^cl\d{1,20}_*$/.test(sid);
/** The ad-free copy's shared session id (the same as the server's cleanSidOf). */
const cleanSidFor = (episodeId: string) => { const d = String(episodeId || "").replace(/\D/g, "").slice(0, 20); return d ? `cl${d}`.padEnd(16, "_") : ""; };
/** Episodes about to be seen are made ad-free before anyone plays them (server/podcastClean.ts
 *  createPrecleaner): asked for once per page, a few at a time. The home page asks too. */
type PrepApi = (path: string, init?: { method?: string; body?: unknown }) => Promise<any>;
let prepApi: PrepApi | null = null;
const prepAsked = new Set<string>();
export function setPrepareApi(api: PrepApi | null) { prepApi = api; }
/** Ad-free copies are for people with ad skipping (Todo Super App Unlimited); for everyone else none are made or used. */
let cleanOn = true;
export function setCleanEnabled(on: boolean) { cleanOn = on; }
export function prepareClean(eps: (PodEpisode | null | undefined)[], api: PrepApi | null = prepApi) {
  if (!api || !cleanOn) return;
  const list = eps.filter((e): e is PodEpisode => !!e?.id && !!e.audio && !prepAsked.has(e.id) && throughServer(e.audio) && !OWN_EPISODE.test(e.id) && !cleanKnown.get(e.id)?.copy).slice(0, 8);
  if (!list.length) return;
  for (const e of list) prepAsked.add(e.id);
  void api("/api/earshot/clean/prepare", { method: "POST", body: { episodes: list.map((e) => ({ id: e.id, showId: e.showId, audio: e.audio })) } }).catch(() => { for (const e of list) prepAsked.delete(e.id); });
}
/** The play token too: an episode started before a new player had one played straight from the host, ads and all. */
let sharedTok: { token: string; exp: number; audio: string } | null = null;
const newSid = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join(""); };
/** Audio formats the server can look inside (MP3); others play straight from the host. */
const throughServer = (url: string) => !/\.(m4a|mp4|aac|m4b|ogg|opus|wav|flac|webm)(\?|$)/i.test(url) && !/\/storage\/v1\/object\/public\//.test(url);

// ---- where each episode was left off, kept on this device ----
/** c: t is show time (saved while playing the ad-free copy); ct: show time of a spot saved in a copy with ads. */
type Spot = { t: number; secs: number; title: string; show: string; showId: string; art: string; at: number; c?: 1; ct?: number };
/** Where to pick an episode up, in the time of the copy about to play (its ad-free copy, or one with ads). */
function spotTime(spot: Spot | undefined, clean: boolean): number | undefined {
  if (!spot) return undefined;
  return clean && !spot.c && typeof spot.ct === "number" ? spot.ct : spot.t;
}
// Blended ad skips: the sound eases out just before an ad, the jump lands, and it eases back in once
// the audio there is ready, so a skip never cuts mid-word or clicks. Phones that don't let a page set
// volume (iPhones) just jump at the exact moment instead.
let fadeOk: boolean | null = null;
function canFade(): boolean {
  if (fadeOk === null) { try { const t = new Audio(); t.volume = 0.5; fadeOk = Math.abs(t.volume - 0.5) < 0.01; } catch { fadeOk = false; } }
  return fadeOk;
}
const fading = new WeakMap<HTMLAudioElement, ReturnType<typeof setInterval>>();
/** Eases the volume to `to` over `ms`. Timer-based, so it still finishes with the screen off. */
function fadeVolume(a: HTMLAudioElement, to: number, ms: number): Promise<void> {
  if (!canFade()) return Promise.resolve();
  const old = fading.get(a); if (old) clearInterval(old);
  const from = a.volume, start = Date.now();
  return new Promise((done) => {
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / ms), e = k * k * (3 - 2 * k);
      try { a.volume = Math.max(0, Math.min(1, from + (to - from) * e)); } catch { /* ignore */ }
      if (k >= 1) { clearInterval(id); fading.delete(a); done(); }
    }, 16);
    fading.set(a, id);
  });
}
/** Seconds of ads skipped on this device, all time. */
export function adSavedSecs(): number { const h = readHoursBack(); return h.total.ads + h.total.intros; }
/** Ads and intros skipped count toward Hours back (shared/earshotListen.ts). */
function addSaved(secs: number, intro = false) { countHoursBack(intro ? "intros" : "ads", secs); }
const savedWords = (s: number) => { const m = Math.round(s / 60); return m < 1 ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`; };

const SPOTS_KEY = "earshot.spots";
const readSpots = (): Record<string, Spot> => { try { const v = JSON.parse(localStorage.getItem(SPOTS_KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
function saveSpot(ep: PodEpisode, t: number, realSecs = 0, where?: { clean?: boolean; ct?: number }) {
  const all = readSpots();
  // The listed length can be shorter than the file (ads stitched in): the longer of the two counts.
  const secs = Math.max(ep.secs || 0, Number.isFinite(realSecs) ? Math.floor(realSecs) : 0, all[ep.id]?.secs || 0);
  // The ad-free copy is shorter than the listed length (its ads are gone): its own end counts there.
  const end = where?.clean && Number.isFinite(realSecs) && realSecs > 0 ? realSecs : secs;
  if (t < 15 || (end && t > end - 30)) delete all[ep.id];
  else all[ep.id] = { t: Math.floor(t), secs, title: ep.title, show: ep.show, showId: ep.showId, art: ep.art, at: Date.now(), ...(where?.clean ? { c: 1 as const } : typeof where?.ct === "number" && Number.isFinite(where.ct) ? { ct: Math.floor(where.ct) } : {}) };
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 200);
  try { localStorage.setItem(SPOTS_KEY, JSON.stringify(Object.fromEntries(keep))); } catch { /* not kept */ }
  // Continue listening (Home) updates right away.
  try { window.dispatchEvent(new Event(SPOTS_EVENT)); } catch { /* no window */ }
}
/** Sent whenever a spot is saved, so Continue listening redraws without waiting. */
export const SPOTS_EVENT = "earshot-spots";

// ---- a short silent sound, played once on the first tap so every player can start later without one ----
let silentUrl = "";
function silence(): string {
  if (silentUrl) return silentUrl;
  const n = 800, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  silentUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silentUrl;
}

type Tx = { source: TranscriptChunk["source"]; reason: string; segments: TxSegment[]; ads: AdRange[]; chapters: Chapter[]; chunks: Set<number>; loading: Set<number>; more: boolean; chunkSecs: number;
  /** Pieces that came back "not right now": when each may be asked for again, and how many tries so far. */
  wait: Map<number, { at: number; tries: number }> };
const emptyTx = (): Tx => ({ source: "none", reason: "", segments: [], ads: [], chapters: [], chunks: new Set(), loading: new Set(), more: true, chunkSecs: 600, wait: new Map() });

export function Player({ es, esRef, update, api, signal, say, student, explicit, onEditInterests, standalone, shareLink, nickname, setNickname, start, mediaUrl, liveBase, onSession, locked, onHome, initialTab, playMode, visible = true, onNowPlaying, control, tabNonce = 0 }: PlayerProps) {
  const { theme, day } = useTheme();
  const [tab, setTab] = useState<Tab>(initialTab ?? "foryou");
  // The site opened another page in the player that's already running (what's playing keeps playing).
  const firstNonce = useRef(tabNonce);
  useEffect(() => { if (tabNonce !== firstNonce.current) setTab(initialTab ?? "foryou"); }, [tabNonce]); // eslint-disable-line react-hooks/exhaustive-deps
  // The feed tab last open (For You or Following), where the mini player goes back to.
  const lastFeed = useRef<Tab>("foryou");
  if (tab === "foryou" || tab === "following") lastFeed.current = tab;
  const [genreMode, setGenreMode] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef(items); itemsRef.current = items;
  const [active, setActive] = useState(0);
  const activeRef = useRef(0); activeRef.current = active;
  const [unlocked, setUnlocked] = useState(false);
  const unlockedRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  /** A weak connection: the episode is waiting for more sound ("buffering"), or for the signal to come back ("offline"). */
  const [netWait, setNetWait] = useState<null | "buffering" | "offline">(null);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [commentsOn, setCommentsOn] = useState(!student);
  const [previews, setPreviews] = useState<PreviewPick[] | null>(null);
  const [sheet, setSheet] = useState<null | { kind: "comments"; ep: PodEpisode } | { kind: "show"; show: PodShow } | { kind: "info"; show: PodShow } | { kind: "settings" } | { kind: "sleep" } | { kind: "read" } | { kind: "addto"; ep: PodEpisode; genre: string } | { kind: "mode"; id: string } | { kind: "share"; ep: PodEpisode; genre: string; show: PodShow } | { kind: "clip"; ep: PodEpisode; time: number } | { kind: "ask"; ep: PodEpisode } | { kind: "catchup"; ep: PodEpisode; upTo: number; earlier: string[] } | { kind: "drive" }>(null);
  const sheetRef = useRef(sheet); sheetRef.current = sheet;
  const [poolTick, setPoolTick] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [loadState, setLoadState] = useState<"loading" | "ready" | "slow">("loading");
  const [retry, setRetry] = useState(0);
  const [txTick, setTxTick] = useState(0);
  const [skipped, setSkipped] = useState<{ ad: PlayAd; epId: string } | null>(null);
  /** The episode playing muted while the ads at its start are found. */
  const [holding, setHolding] = useState<string | null>(null);
  const holdingRef = useRef(holding); holdingRef.current = holding;
  // Smart ad skip: what the server knows per episode, this listener's marks in progress, and quick forward jumps.
  const serverAds = useRef<Map<string, ServerAd[]>>(new Map());
  // Playback through the server: a play token for audio addresses, and each episode's session.
  const playTok = useRef<{ token: string; exp: number; audio: string } | null>(sharedTok && sharedTok.exp - Date.now() > 10 * 60_000 ? sharedTok : null);
  const plays = useRef<Map<string, PlaySession>>(new Map());
  const direct = useRef<Set<string>>(new Set());
  /** Episodes whose ad-free copy wouldn't play here this time (they go through the server instead). */
  const cleanOff = useRef<Set<string>>(new Set());
  const cleanFails = useRef<Map<string, number>>(new Map());
  /** Picking up again through the server, per episode: how many times lately (a last resort after many). */
  const pickups = useRef<Map<string, number[]>>(new Map());
  /** The episode being lined up again after its copy was lost (muted until it's at the same moment). */
  const lining = useRef<{ ep: string; sid: string } | null>(null);
  /** Episodes asked about (ad-free copy, play token) before their first play here. */
  const prepared = useRef<Set<string>>(new Set());
  const prepTag = useRef(0);
  /** Where each episode last ended by itself, to tell a real end from a copy that was cut short. */
  const endedAt = useRef<Map<string, number>>(new Map());
  // Set below (they're used by code defined before them).
  const toCleanRef = useRef<(a: HTMLAudioElement, ep: PodEpisode, atCopy?: number, play?: boolean, fresh?: boolean) => boolean>(() => false);
  const recoverRef = useRef<(a: HTMLAudioElement, ep: PodEpisode, play: boolean, why?: "error" | "stall" | "net" | "ended", at?: number) => void>(() => {});
  const localAds = useRef<Map<string, PlayAd[]>>(new Map());
  const [adsTick, setAdsTick] = useState(0);
  const [adsShared, setAdsShared] = useState(true);
  const [marking, setMarking] = useState<{ epId: string; s: number } | null>(null);
  const markingRef = useRef(marking); markingRef.current = marking;
  const [draft, setDraft] = useState<{ ep: PodEpisode; showId: string; s: number; e: number; label: string } | null>(null);
  const skipRun = useRef<{ epId: string; from: number; to: number; at: number } | null>(null);
  const skipT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sleepAt, setSleepAt] = useState<number | "end" | null>(null);
  const sleepRef = useRef(sleepAt); sleepRef.current = sleepAt;
  const pools = useRef<Map<string, PoolShow[]>>(new Map());
  /** The next "more shows" page for each genre (null: none left), and whether one is loading. */
  const morePage = useRef<Map<string, number | null>>(new Map());
  /** The feed that's open right now (For You, Following or a genre), for answers that arrive late. */
  const modeRef = useRef("foryou");
  const growing = useRef(false);
  /** Shows coming back around that turned out to have no new episode, in a row (stops a hopeless loop). */
  const againMisses = useRef(0);
  const episodesCache = useRef<Map<string, Promise<{ show: PodShow | null; episodes: PodEpisode[] }>>>(new Map());
  const txs = useRef<Map<string, Tx>>(new Map());
  const undone = useRef<Set<string>>(new Set());
  const players = useRef<HTMLAudioElement[]>([]);
  const cur = useRef<HTMLAudioElement | null>(null);
  const keepSpotRef = useRef<() => void>(() => {});
  /** Podster Live News Radio while it is on (see startNewsRadio). */
  const radio = useRef<{ offset: number; finished: string } | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const listened = useRef(0);
  /** When the feed last moved on by itself (an episode ending, or the "swipe for me" timer). */
  const lastAutoAdvance = useRef(0);
  const lastTime = useRef(0);
  const lastSpot = useRef(0);
  const counted = useRef<Set<string>>(new Set());
  /** When each episode was last listened to, as of opening it this time (for Catch me up after a break). */
  const lastHeardAt = useRef<Map<string, number>>(new Map());
  // Which feed the cards come from: the feed tab open, or the last one open while on another tab
  // (Open Mic, Social, Explore, Library), so visiting those never swaps the feed underneath.
  const feedTab = tab === "foryou" || tab === "following" ? tab : lastFeed.current;
  const picked = useRef(false);
  const mode = feedTab === "following" ? "following" : genreMode ? `genre:${genreMode}` : "foryou";
  modeRef.current = mode;
  const ex = explicit ? "&explicit=1" : "";

  // ---------------- creators: Open Mic, Studio, LivePod ----------------
  const { info: creator, reload: reloadCreator } = useCreator(api, student);
  const [live, setLive] = useState<LiveSummary[]>([]);
  const [maker, setMaker] = useState<null | "create" | "signin" | "golive" | "upload" | "profile" | "studio">(null);
  const afterSignIn = useRef<null | "create" | "golive" | "upload" | "studio">(null);
  const [liveRoom, setLiveRoom] = useState<{ id: string; ticket?: string } | null>(null);
  const [socialPerson, setSocialPerson] = useState<string | null>(null);
  // Social asks for email sign-in before photos and videos; resolves true once signed in.
  const [socialAsk, setSocialAsk] = useState<((ok: boolean) => void) | null>(null);
  const socialSignIn = useCallback(() => new Promise<boolean>((resolve) => setSocialAsk(() => resolve)), []);
  const micPool = useRef<MicEpisode[]>([]);
  const micUsed = useRef<Set<string>>(new Set());
  const micHeard = useRef<{ ep: string; secs: number }>({ ep: "", secs: 0 });
  const sourceOf = useRef<Map<string, ListenSource>>(new Map());
  // Who's live (the top bar shows them), and Open Mic episodes to weave into For You.
  useEffect(() => {
    if (student) return;
    const pull = () => { if (document.visibilityState === "visible") api("/api/earshot/creators/live").then((b) => setLive(b.live || [])).catch(() => {}); };
    const pullMic = () => api("/api/earshot/creators/openmic?tab=fresh").then((b) => { micPool.current = (b.episodes || []).filter((m: MicEpisode) => !m.mine); }).catch(() => {});
    pull(); void pullMic();
    const a = setInterval(pull, 30_000), b = setInterval(pullMic, 5 * 60_000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [api, student]);
  /** Creating needs a profile, and on Podster an email sign-in first. */
  const create = (what: "create" | "golive" | "upload" | "studio") => {
    if (creator && !creator.creator && creator.signIn) { afterSignIn.current = what; setMaker("signin"); return; }
    if (what !== "create" && !creator?.profile) { afterSignIn.current = what; setMaker("profile"); return; }
    if (what === "golive" && creator?.live) { setMaker(null); setLiveRoom({ id: creator.live.id }); return; }
    setMaker(what);
  };
  const joinLive = (id: string) => { pausePlayer(); setLiveRoom({ id }); };
  const openCreator = (handle: string) => { setSocialPerson(handle); setTab("social"); };

  const loadEpisodes = useCallback((showId: string) => {
    let p = episodesCache.current.get(showId);
    if (!p) {
      p = api(`/api/earshot/show/${showId}?x=1${ex}`).then((b) => ({ show: b.show ?? null, episodes: Array.isArray(b.episodes) ? b.episodes : [] }));
      p.catch(() => episodesCache.current.delete(showId));
      episodesCache.current.set(showId, p);
    }
    return p;
  }, [api, ex]);

  /** A show's page lists its 200 newest episodes (not just the 25 the feed knows), so "Oldest
   *  first" really starts near the beginning of a series. */
  const archiveCache = useRef(new Map<string, Promise<{ show: PodShow | null; episodes: PodEpisode[] }>>());
  const loadArchive = useCallback((showId: string) => {
    let p = archiveCache.current.get(showId);
    if (!p) {
      p = api(`/api/earshot/show/${showId}/search?q=${ex}`).then((b) => ({ show: b.show ?? null, episodes: Array.isArray(b.episodes) ? b.episodes : [] }))
        .then((r) => (r.episodes.length ? r : loadEpisodes(showId)), () => loadEpisodes(showId));
      p.catch(() => archiveCache.current.delete(showId));
      archiveCache.current.set(showId, p);
    }
    return p;
  }, [api, ex, loadEpisodes]);

  /** Genres with episodes attached, several in one request. */
  const loadPools = useCallback(async (ids: string[]) => {
    const need = ids.filter((g) => !pools.current.has(g));
    if (!need.length) return;
    const b = await api(`/api/earshot/feed?genres=${need.join(",")}${ex}`);
    for (const g of need) pools.current.set(g, Array.isArray(b?.pools?.[g]) ? b.pools[g] : []);
    setPoolTick((t) => t + 1);
  }, [api, ex]);

  // Picked genres first (one request), then the genres they've warmed to.
  useEffect(() => {
    pools.current.clear(); morePage.current.clear();
    setLoadState("loading"); setLoadError("");
    const slow = setTimeout(() => setLoadState((s) => (s === "loading" ? "slow" : s)), 12_000);
    const ok = (g: string) => !student || !!GENRE[g]?.kidSafe;
    const picked = es.genres.filter(ok).slice(0, 10);
    const warmed = GENRES.map((g) => g.id).filter((g) => ok(g) && !picked.includes(g) && tasteOf(es, g) >= 4).slice(0, 6);
    // The first three genres come back first, so the feed can start while the rest load.
    const first = picked.slice(0, 3), rest = [...picked.slice(3), ...warmed];
    loadPools(first).then(() => { setLoadError(""); setLoadState("ready"); if (rest.length) void loadPools(rest).catch(() => {}); })
      .catch((e: any) => { setLoadError(e?.message || "Podcasts can't be reached right now."); setLoadState("ready"); })
      .finally(() => clearTimeout(slow));
    return () => clearTimeout(slow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [es.genres.join(","), student, explicit, retry]);

  const candidates = useCallback((): (Candidate & { episodes?: PodEpisode[] })[] => {
    if (mode === "following") return esRef.current.follows.map((f, i) => ({ rank: i, show: { id: f.id, name: f.name, author: f.author, art: f.art, genre: f.genre, appleGenre: "", link: "", episodes: 0, explicit: false, latest: "" } }));
    const fromPool = (list: PoolShow[]) => list.map((p) => ({ show: p.show, rank: p.rank, episodes: p.episodes }));
    if (mode.startsWith("genre:")) return fromPool(pools.current.get(mode.slice(6)) ?? []);
    const out: (Candidate & { episodes?: PodEpisode[] })[] = []; const seen = new Set<string>();
    pools.current.forEach((list) => fromPool(list).forEach((c) => { if (!seen.has(c.show.id)) { seen.add(c.show.id); out.push(c); } }));
    return out;
  }, [mode, esRef]);

  const fill = useCallback((item: Item) => {
    loadEpisodes(item.show.id).then(({ episodes }) => {
      const playedHere = new Set<string>(itemsRef.current.map((x: Item) => x.ep?.id).filter((x: string | undefined): x is string => !!x));
      const ep = item.want ? episodes.find((e) => e.id === item.want) ?? null
        : item.again ? chooseFreshEpisode(esRef.current, episodes, playedHere)
        : chooseEpisode(esRef.current, episodes);
      if (item.again) againMisses.current = ep ? 0 : againMisses.current + 1;
      setItems((list) => list.map((x) => (x.key === item.key ? { ...x, ep, state: ep ? "ready" : "none" } : x)));
    }).catch(() => setItems((list) => list.map((x) => (x.key === item.key ? { ...x, state: "none" } : x))));
  }, [loadEpisodes, esRef]);

  /** Finds more shows for these genres (the next page of each genre's searches). Returns how many were new. */
  const loadMore = useCallback(async (ids: string[]): Promise<{ added: number; failed: boolean }> => {
    let added = 0, failed = false;
    for (const g of ids) {
      const page = morePage.current.has(g) ? morePage.current.get(g)! : 0;
      if (page === null) continue;
      try {
        const b = await api(`/api/earshot/more?genre=${encodeURIComponent(g)}&page=${page}${ex}`);
        morePage.current.set(g, typeof b?.next === "number" ? b.next : null);
        const cur = pools.current.get(g) ?? [];
        const have = new Set(cur.map((p) => p.show.id));
        const fresh = (Array.isArray(b?.pool) ? b.pool as PoolShow[] : []).filter((p) => !have.has(p.show.id)).map((p, i) => ({ ...p, show: { ...p.show, genre: g }, rank: 40 + page * 5 + i }));
        if (fresh.length) { pools.current.set(g, [...cur, ...fresh]); added += fresh.length; }
      } catch { failed = true; break; /* Apple is busy: the next swipe tries again */ }
    }
    if (added) setPoolTick((t) => t + 1);
    return { added, failed };
  }, [api, ex]);
  /** Which genres to find more shows for: the open genre, or (For You) their favourite genres that still have more. */
  const growTargets = useCallback(() => {
    if (mode === "following") return [];
    if (mode.startsWith("genre:")) return [mode.slice(6)];
    const ok = (g: string) => (!student || !!GENRE[g]?.kidSafe) && morePage.current.get(g) !== null;
    const mine = (Array.from(pools.current.keys()) as string[]).filter(ok).sort((a, b) => tasteOf(esRef.current, b) - tasteOf(esRef.current, a));
    // the favourite first, plus one other so For You keeps its variety
    return mine.length > 2 ? [mine[0], mine[1 + Math.floor(Math.random() * (mine.length - 1))]] : mine;
  }, [mode, student, esRef]);

  /** For You never runs dry: when every loaded genre is used up, load one more genre (the one they
   *  like most of those not loaded yet, with some chance of a fresh one) and carry on. */
  const extendRef = useRef<(n: number) => void>(() => {});
  const widen = useCallback((short: number) => {
    const open = GENRES.map((g) => g.id).filter((g) => !pools.current.has(g) && (!student || !!GENRE[g]?.kidSafe));
    if (!open.length) return false;
    const byTaste = open.sort((a, b) => tasteOf(esRef.current, b) - tasteOf(esRef.current, a));
    const g = Math.random() < 0.7 ? byTaste[0] : byTaste[Math.floor(Math.random() * byTaste.length)];
    growing.current = true;
    const feed = mode;
    void loadPools([g]).then(() => { growing.current = false; if (feed === modeRef.current) extendRef.current(Math.max(1, short)); }).catch(() => { growing.current = false; });
    return true;
  }, [student, esRef, mode, loadPools]);

  const extend = useCallback((n: number) => {
    // The live news station plays only news: no podcasts after it.
    if (radio.current) return;
    const list = itemsRef.current;
    const pool = candidates();
    const ctxOf = (shown: string[]) => ({ recentShows: list.slice(-5).map((x) => x.show.id), shownShows: shown, follows: esRef.current.follows.map((f) => f.id) });
    let picks = pickNext(esRef.current, pool, ctxOf(list.map((x) => x.show.id)), n);
    /** Picks from here on are shows coming back around. */
    const newShows = picks.length;
    if (picks.length < n) {
      // Running low: find more shows first; only if there are none left do shows come back around.
      const targets = growTargets();
      if (targets.length && !growing.current) {
        growing.current = true;
        const short = n - picks.length;
        const feed = mode;
        void loadMore(targets).then(({ failed }) => {
          growing.current = false;
          // a different feed is open now, or Apple is busy (the next swipe tries again)
          if (feed !== modeRef.current || failed) return;
          extend(short);
        });
      } else if (!targets.length && mode === "foryou" && !growing.current && widen(n - picks.length)) {
        // Every genre so far has run out: For You opens a new one (closest to their taste first), so it never ends.
      } else if (!targets.length && againMisses.current < 8) {
        // Every show has had its turn: bring shows back (not the last 15), each with an episode this feed hasn't played.
        const recent = list.slice(-15).map((x) => x.show.id);
        const back = pickNext(esRef.current, pool, ctxOf([...recent, ...picks.map((p) => p.show.id)]), n - picks.length);
        picks = [...picks, ...back.map((p) => ({ ...p, why: `More from ${p.show.name}` }))];
      }
    }
    if (!picks.length) return;
    const byId = new Map<string, (typeof pool)[number]>(pool.map((c) => [c.show.id, c] as [string, (typeof pool)[number]]));
    const added: Item[] = picks.map((p, k) => {
      const isAgain = k >= newShows;
      const eps = byId.get(p.show.id)?.episodes;
      const ep = isAgain ? null : eps?.length ? chooseEpisode(esRef.current, eps) : null;
      return { key: `${p.show.id}-${Math.random().toString(36).slice(2, 7)}`, show: p.show, why: mode === "following" ? "A show you follow" : p.why, ep, state: ep ? "ready" : "loading", again: isAgain || undefined };
    });
    // For You: every few cards, an episode from Open Mic (new and independent creators).
    const woven: Item[] = [];
    let at = list.length;
    for (const a of added) {
      if (mode === "foryou" && !student && isMicSlot(at)) {
        const m = micPool.current.find((x) => !micUsed.current.has(x.post) && !esRef.current.heard.includes(x.episode.id));
        if (m) {
          micUsed.current.add(m.post);
          const ep = micEpisode(m.episode, m.creator.name);
          sourceOf.current.set(ep.id, "foryou");
          woven.push({ key: `mic-${m.post}`, show: micShow(m.episode, m.creator.name), why: "Open Mic", ep, state: "ready", mic: { post: m.post, handle: m.creator.handle, name: m.creator.name, newVoice: m.newVoice, followed: m.followed } });
          at++;
        }
      }
      woven.push(a); at++;
    }
    if (radio.current) return;
    setItems((c) => [...c, ...woven]);
    added.filter((x) => x.state === "loading").forEach(fill);
  }, [candidates, fill, mode, esRef, student, growTargets, loadMore, widen]);
  extendRef.current = extend;

  // Reset the feed when the mode changes; start it once there's something to pick from.
  useEffect(() => {
    // Something was just picked to play (Explore, a show, Social...): it already started the For You
    // feed with that pick, so there's nothing to clear.
    if (picked.current) { picked.current = false; return; }
    // For You, Following and each genre are separate feeds: switching starts the new one fresh.
    pausePlayer();
    againMisses.current = 0;
    setItems([]); itemsRef.current = []; setActive(0); activeRef.current = 0; prevActive.current = -1;
    if (feedRef.current) feedRef.current.scrollTop = 0;
    if (genreMode) loadPools([genreMode]).then(() => extend(6)).catch((e) => say(e?.message || "That genre didn't load."));
    else extend(6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  // Fill the feed once there's something to pick from, and keep it filled: an episode opened first
  // (a shared link, or a pick from the Podster home page) can land before For You has loaded, and the
  // feed still has to carry on after it.
  useEffect(() => { if (itemsRef.current.length - activeRef.current < 3 && (tab === "foryou" || tab === "following")) extend(6); }, [poolTick, extend, tab, items.length]);

  // Drop shows with nothing playable once they're well ahead of the listener. Never the very next
  // card: taking it out while a swipe is landing on it moved every card after it up one, and the swipe
  // landed one or more podcasts further on.
  useEffect(() => {
    if (items.some((x, i) => x.state === "none" && i > active + 1)) {
      setItems((list) => list.filter((x, i) => !(x.state === "none" && i > activeRef.current + 1)));
      extend(1);
    }
  }, [items, active, extend]);

  // Counts for episodes on screen.
  useEffect(() => {
    const ids = items.map((x) => x.ep?.id).filter((id): id is string => !!id && !counted.current.has(id)).slice(0, 40);
    if (!ids.length) return;
    ids.forEach((id) => counted.current.add(id));
    api(`/api/earshot/counts?ids=${ids.join(",")}`).then((b) => { setCounts((c) => ({ ...c, ...(b.counts || {}) })); if (typeof b.comments === "boolean") setCommentsOn(b.comments); }).catch(() => ids.forEach((id) => counted.current.delete(id)));
  }, [items, api]);

  // Coming back to the feed from another tab: land on the card that's playing, not the top (which the
  // "which card is on screen" watcher below would otherwise take as a swipe and play instead).
  useLayoutEffect(() => {
    if ((tab !== "foryou" && tab !== "following") || !feedRef.current) return;
    const el = feedRef.current.querySelector(`[data-i="${activeRef.current}"]`) as HTMLElement | null;
    if (el) feedRef.current.scrollTop = el.offsetTop;
  }, [tab]);
  // Which card is on screen.
  useEffect(() => {
    const root = feedRef.current; if (!root) return;
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting && en.intersectionRatio > 0.6) setActive(Number((en.target as HTMLElement).dataset.i));
    }, { root, threshold: [0.6] });
    root.querySelectorAll("[data-i]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items.length, tab, full]);

  // ---------------- audio: three players, so the next episode is loaded before you swipe ----------------
  const handlers = useRef({ time: (_a: HTMLAudioElement) => {}, ended: (_a: HTMLAudioElement) => {}, error: (_a: HTMLAudioElement) => {} });
  /** The episode waiting for the signal to come back: which one, where it was, whether it was playing. */
  const netRetry = useRef<{ ep: string; t: number; play: boolean; tries: number; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  /** The connection dropped: keep the same episode and spot, and try again when the signal returns
   *  (and every few seconds, in case the phone doesn't say). Never skips to another episode. */
  const waitForSignal = (a: HTMLAudioElement) => {
    const id = a.dataset.ep || ""; if (!id) return;
    const prev = netRetry.current && netRetry.current.ep === id ? netRetry.current : null;
    if (prev?.timer) clearTimeout(prev.timer);
    const t = Math.max(a.currentTime || 0, prev?.t || 0), play = prev ? prev.play : (!a.paused || playing);
    const tries = (prev?.tries || 0) + 1;
    setNetWait("offline");
    const again = () => {
      const r = netRetry.current; if (!r || r.ep !== id || cur.current !== a || a.dataset.ep !== id) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) { r.timer = setTimeout(again, 3000); return; }
      // Through the server: the server may have let that copy go meanwhile (a restart), and a new copy
      // can have other ads in it, so it's picked up at the same moment of the show instead.
      const epHere = itemsRef.current.find((x) => x.ep?.id === id)?.ep;
      if (epHere && a.dataset.sid && a.dataset.clean !== "1" && !liveOf(id)) { recoverRef.current(a, epHere, r.play, "net", r.t); return; }
      const src = a.currentSrc || a.src; if (!src) return;
      a.src = src; a.load();
      a.addEventListener("loadedmetadata", () => { try { if (r.t > 1) a.currentTime = r.t; } catch { /* not seekable yet */ } }, { once: true });
      if (r.play) a.play().catch(() => {});
    };
    netRetry.current = { ep: id, t, play, tries, timer: setTimeout(again, Math.min(15000, 2000 * tries)) };
  };
  useEffect(() => {
    const back = () => { const r = netRetry.current; if (r) { if (r.timer) clearTimeout(r.timer); r.timer = setTimeout(() => { const a = cur.current; if (a && a.dataset.ep === r.ep) { r.tries = 0; waitForSignal(a); } }, 300); } };
    const gone = () => { const a = cur.current; if (a && a.dataset.ep && !a.paused) setNetWait("offline"); };
    window.addEventListener("online", back); window.addEventListener("offline", gone);
    return () => { window.removeEventListener("online", back); window.removeEventListener("offline", gone); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** The lock screen and headphone buttons control this player again (an audiobook or the radio may
   *  have taken them while they played). */
  /** On the live news station: no skipping or seeking from the lock screen or headphones either. */
  const onAirNow = () => !!itemsRef.current[activeRef.current]?.key.startsWith("nr-");
  const skipButtons = () => {
    const live = onAirNow();
    const set = (k: MediaSessionAction, f: ((d: any) => void) | null) => { try { navigator.mediaSession.setActionHandler(k, f as any); } catch { /* not supported */ } };
    // Like Apple Podcasts: the lock screen shows back 15 / forward 30 and a bar you can drag. (Next and
    // previous track buttons would replace the skip buttons there, so they're left off.)
    set("nexttrack", null);
    set("previoustrack", null);
    set("seekbackward", live ? null : (d: any) => seekBy(-(Number(d?.seekOffset) || 15)));
    set("seekforward", live ? null : (d: any) => seekBy(Number(d?.seekOffset) || 30));
    set("seekto", live ? null : (d: any) => { if (typeof d?.seekTime === "number") seekTo(d.seekTime, true); });
    if (live) {
      const ep = itemsRef.current[activeRef.current]?.ep;
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: `LIVE · ${NEWS_RADIO_NAME}`, artist: ep ? `${ep.show} · ${ep.title}` : "News", album: "Podster", artwork: ep?.art ? [{ src: ep.art, sizes: "600x600" }] : [] }); } catch { /* not supported */ }
    }
  };
  const claimLockScreen = (a: HTMLAudioElement) => {
    if (!("mediaSession" in navigator)) return;
    try {
      const it = itemsRef.current[activeRef.current]; const ep = it?.ep;
      if (ep) navigator.mediaSession.metadata = new MediaMetadata({ title: ep.title, artist: ep.show, album: standalone ? "Podster" : "Earshot", artwork: ep.art ? [{ src: ep.art, sizes: "600x600" }] : [] });
      navigator.mediaSession.setActionHandler("play", () => { cur.current?.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler("pause", () => cur.current?.pause());
      skipButtons();
      void a;
    } catch { /* not supported */ }
  };
  const pool = useCallback(() => {
    if (!players.current.length) for (let k = 0; k < 3; k++) players.current.push(makeAudio());
    return players.current;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function makeAudio() {
    const a = new Audio(); a.preload = "auto";
    a.addEventListener("timeupdate", () => { if (a === cur.current) handlers.current.time(a); });
    a.addEventListener("ended", () => { if (a === cur.current) handlers.current.ended(a); });
    a.addEventListener("play", () => { if (isBoosted(a)) resumeVoiceBoost(); if (a === cur.current) { setPlaying(true); soundStarted("pod"); claimLockScreen(a); } });
    a.addEventListener("pause", () => { if (a === cur.current) { setPlaying(false); keepSpotRef.current(); } });
    a.addEventListener("error", () => { if (a === cur.current && a.dataset.ep) handlers.current.error(a); });
    // Bad signal: say "Buffering…" (after a moment, so a short hiccup doesn't flash it) instead of
    // doing anything drastic; it carries on by itself once enough sound has arrived.
    let slow: ReturnType<typeof setTimeout> | null = null;
    const waiting = () => { if (a !== cur.current || a.paused) return; if (slow) clearTimeout(slow); slow = setTimeout(() => { if (a === cur.current && !a.paused && a.readyState < 3) setNetWait((w) => w ?? "buffering"); }, 800); };
    const flowing = () => { if (slow) { clearTimeout(slow); slow = null; } if (a === cur.current) setNetWait((w) => (w === "buffering" ? null : w)); };
    a.addEventListener("waiting", waiting); a.addEventListener("stalled", waiting);
    a.addEventListener("playing", () => { flowing(); if (a === cur.current) { setNetWait(null); if (netRetry.current?.timer) clearTimeout(netRetry.current.timer); netRetry.current = null; } });
    a.addEventListener("canplay", flowing); a.addEventListener("pause", flowing);
    return a;
  }
  /** Points a player at an episode. Through the server with Voice boost on, the audio is fetched so the
   *  page may shape its sound (crossOrigin). A player whose sound already goes through the boost can't
   *  play audio from other sites (it would be silent), so it is swapped for a fresh one first. */
  const setAudioSrc = (a: HTMLAudioElement, ep: PodEpisode, via: string | null): HTMLAudioElement => {
    a = pointAt(a, ep, via);
    // Loading a new source puts the speed back to the default rate: the listener's speed is the default.
    try { a.defaultPlaybackRate = esRef.current.settings.speed || 1; a.playbackRate = esRef.current.settings.speed || 1; } catch { /* not supported */ }
    return a;
  };
  const pointAt = (a: HTMLAudioElement, ep: PodEpisode, via: string | null): HTMLAudioElement => {
    // Downloaded (Podster): play the copy on this device. It's this page's own, so Voice boost still works.
    const saved = offlineAudio()?.url(episodeKey(ep.id));
    if (saved) {
      a.removeAttribute("crossorigin");
      // A downloaded ad-free copy keeps its session, for its ads and read along.
      if (via && isCleanSid(via)) { a.dataset.sid = via; a.dataset.clean = "1"; } else { delete a.dataset.sid; delete a.dataset.clean; }
      a.src = saved; return a;
    }
    if (!via && isBoosted(a)) {
      const fresh = makeAudio();
      const i = players.current.indexOf(a); if (i >= 0) players.current[i] = fresh;
      a.pause(); a.removeAttribute("src"); a.load();
      if (cur.current === a) cur.current = fresh;
      fresh.dataset.ep = ep.id; a = fresh;
    }
    // Through the server, or its ad-free copy straight from storage (both let Voice boost shape the sound).
    if (via) { if (esRef.current.settings.voiceBoost || isBoosted(a)) a.crossOrigin = "anonymous"; else a.removeAttribute("crossorigin"); a.dataset.sid = via; if (isCleanSid(via)) a.dataset.clean = "1"; else delete a.dataset.clean; a.src = sessionSrc(ep, via); }
    else { a.removeAttribute("crossorigin"); delete a.dataset.sid; delete a.dataset.clean; a.src = ep.audio; }
    return a;
  };
  /** The last resort, when the server can't play this episode at all (it can't reach it, or keeps
   *  failing): straight from the show's host from the same moment, the ads known there still skipped. */
  const goDirect = (a: HTMLAudioElement, ep: PodEpisode, t: number, play: boolean) => {
    direct.current.add(ep.id);
    const p = plays.current.get(ep.id); if (p?.timer) clearTimeout(p.timer);
    const b = setAudioSrc(a, ep, null); b.load();
    if (t > 1) b.addEventListener("loadedmetadata", () => { try { b.currentTime = t; } catch { /* not seekable */ } }, { once: true });
    if (play) b.play().then(() => setPlaying(true), () => setPlaying(false));
    return b;
  };
  // Through the server (or the ad-free copy) and stuck with no sound for 10 seconds: picked up again at
  // the same moment (the ad-free copy if there is one, otherwise a copy through the server), never
  // from the host with its ads. Checked every 2 seconds while something should be playing.
  const stall = useRef<{ ep: string; t: number; n: number }>({ ep: "", t: -1, n: 0 });
  useEffect(() => {
    const iv = setInterval(() => {
      const a = cur.current; const it = itemsRef.current[activeRef.current];
      if (!a || !it?.ep || a.paused || a.dataset.ep !== it.ep.id || !a.dataset.sid || direct.current.has(it.ep.id) || lining.current?.ep === it.ep.id) { stall.current = { ep: "", t: -1, n: 0 }; return; }
      const s0 = stall.current;
      if (s0.ep === it.ep.id && Math.abs(a.currentTime - s0.t) < 0.2 && a.readyState < 3) s0.n++;
      else stall.current = { ep: it.ep.id, t: a.currentTime, n: 0 };
      if (stall.current.n >= 5) { stall.current = { ep: "", t: -1, n: 0 }; if (holdingRef.current === it.ep.id) { a.muted = false; setHolding(null); } recoverRef.current(a, it.ep, true, "stall"); }
    }, 2000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Voice boost on: route the playing episode through it (it must come through the server). */
  const boostCurrent = () => {
    const a = cur.current;
    if (!a || !esRef.current.settings.voiceBoost || !a.dataset.sid) return;
    if (a.crossOrigin === "anonymous") { attachVoiceBoost(a); return; }
    // Loaded before Voice boost was on: load it again the shaping way, from the same moment.
    const ep = itemsRef.current.find((x) => x.ep?.id === a.dataset.ep)?.ep; if (!ep) return;
    const t = a.currentTime || 0, was = !a.paused;
    a.crossOrigin = "anonymous"; a.src = sessionSrc(ep, a.dataset.sid); a.load();
    a.addEventListener("loadedmetadata", () => { try { a.currentTime = t; } catch { /* not seekable */ } attachVoiceBoost(a); }, { once: true });
    if (was) a.play().catch(() => setPlaying(false));
  };
  useEffect(() => () => { players.current.forEach((a) => { a.pause(); a.removeAttribute("src"); a.load(); }); }, []);

  /** Must run inside a tap: lets every player start later without another tap (iPhone rule). */
  const unlock = () => {
    if (unlockedRef.current) return;
    unlockedRef.current = true; setUnlocked(true);
    for (const a of pool()) {
      if (a === cur.current) continue; // the tap itself starts this one
      if (!a.dataset.ep) a.src = silence();
      a.muted = true;
      const p = a.play();
      const done = () => { if (a !== cur.current) a.pause(); a.muted = false; };
      if (p) p.then(done, done); else done();
    }
  };

  // Opened by tapping an episode (or a Pod Mode): that tap unlocks every player right now, so the
  // episode starts by itself when it has loaded, with no second tap on Play.
  useEffect(() => { if (start?.ep || playMode) unlock(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------- playback through the server: ads found in this listener's own copy ----------------
  useEffect(() => {
    if (!mediaUrl) return;
    let stop = false; let t: ReturnType<typeof setTimeout> | null = null;
    const get = () => api("/api/earshot/play-token").then((b) => {
      if (stop || !b?.token) return;
      const first = !playTok.current;
      playTok.current = { token: String(b.token), exp: Number(b.exp) * 1000, audio: String(b.audio || "/api/earshot/audio/") };
      sharedTok = playTok.current;
      // Players loaded before the token came back play straight from the host: switch the ones that
      // haven't started (and the one playing, if it has only just begun: it's still in the pre-roll).
      if (first) for (const a of players.current) {
        const ep = itemsRef.current.find((x) => x.ep?.id === a.dataset.ep)?.ep;
        if (!ep || a.dataset.sid || liveOf(ep.id)) continue;
        const fresh = a.paused ? a.currentTime <= 0.5 : a === cur.current && a.currentTime < 3;
        if (!fresh) continue;
        const was = !a.paused;
        const via = viaServer(ep); if (!via) continue;
        const b2 = setAudioSrc(a, ep, via); b2.load();
        if (was) b2.play().catch(() => setPlaying(false));
      }
      t = setTimeout(get, Math.max(60_000, playTok.current.exp - Date.now() - 30 * 60_000));
    }).catch(() => { if (!stop) t = setTimeout(get, 60_000); });
    void get();
    return () => { stop = true; if (t) clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, mediaUrl ? 1 : 0]);
  /** The episode's ad-free copy, when it has one that plays here (and its address is good for a while). */
  const cleanReady = (epId: string): CleanCopy | null => {
    const c = cleanKnown.get(epId)?.copy;
    return c && c.exp - Date.now() > 10 * 60_000 && !cleanOff.current.has(epId) ? c : null;
  };
  /** Asks the server whether an episode has an ad-free copy yet (remembered for a little while). */
  const askClean = (ep: PodEpisode, force = false): Promise<CleanCopy | null> => {
    if (!ep?.id || !throughServer(ep.audio) || OWN_EPISODE.test(ep.id)) return Promise.resolve(null);
    const k = cleanKnown.get(ep.id);
    if (!force && k && (k.copy ? k.copy.exp - Date.now() > 30 * 60_000 : Date.now() - k.at < 25_000)) return Promise.resolve(k.copy);
    const asking = cleanAsking.get(ep.id);
    if (asking) return asking;
    const p = api(`/api/earshot/clean/${ep.id}?s=${ep.showId}`).then((b: any) => {
      const copy: CleanCopy | null = b?.ready && typeof b.url === "string" && isCleanSid(String(b.sid || "")) ? { sid: String(b.sid), url: b.url, exp: Number(b.exp) || Date.now() + 3600_000, secs: Number(b.secs) || 0, ads: Array.isArray(b.ads) ? b.ads : [] } : null;
      cleanKnown.set(ep.id, { copy, at: Date.now() });
      if (cleanKnown.size > 500) cleanKnown.delete(cleanKnown.keys().next().value as string);
      return copy;
    }).catch(() => k?.copy ?? null).finally(() => { cleanAsking.delete(ep.id); });
    cleanAsking.set(ep.id, p);
    return p;
  };
  /** The ad-free copy's session for this episode (its ads, read along), set up once. */
  const cleanSession = (ep: PodEpisode, sid: string, ads: PlayAd[] = []): string => {
    let q = plays.current.get(ep.id);
    if (!q || q.sid !== sid) {
      if (q?.timer) clearTimeout(q.timer);
      // Ads still at its very start (a pre-roll that was part of the file): it starts after them.
      let at = 0;
      for (const x of ownAds(ads).slice().sort((m, n) => m.s - n.s)) { if (x.sure && x.s <= at + 1 && x.e - x.s <= 8 * 60) at = Math.max(at, x.e); else if (x.s > at + 1) break; }
      q = { sid, showId: ep.showId, ads: { ready: true, final: false, ads, how: "same", compared: 0, clean: true, startAt: at >= 4 && at <= 600 ? at : undefined }, polls: 0, timer: null, used: Date.now(), clean: true };
      plays.current.set(ep.id, q); pollPlay(ep.id);
    }
    q.used = Date.now();
    return q.sid;
  };
  /** A session for this episode (its id): its ad-free copy when it has one, otherwise a copy through the
   *  server when its audio can come that way. Live News Radio keeps to the station's own copy. */
  const viaServer = (ep: PodEpisode, allowClean = esRef.current.settings.adMode === "auto"): string | null => {
    // Downloaded: plays from this device (a downloaded ad-free copy still gets its ads and read along).
    if (offlineAudio()?.url(episodeKey(ep.id))) return offlineAudio()?.isClean?.(episodeKey(ep.id)) && cleanSidFor(ep.id) ? cleanSession(ep, cleanSidFor(ep.id)) : null;
    const c = allowClean && !liveOf(ep.id) ? cleanReady(ep.id) : null;
    if (c) return cleanSession(ep, c.sid, c.ads);
    const tok = playTok.current;
    if (!mediaUrl || !tok || tok.exp - Date.now() < 5 * 60_000 || direct.current.has(ep.id) || !throughServer(ep.audio)) return null;
    let p = plays.current.get(ep.id);
    // The server lets a session go after half an hour unused: start a new one before that.
    if (!p || p.clean || p.ads?.gone || Date.now() - p.used > 20 * 60_000) { if (p?.timer) clearTimeout(p.timer); p = { sid: newSid(), showId: ep.showId, ads: null, polls: 0, timer: null, used: Date.now(), retried: p?.retried }; plays.current.set(ep.id, p); pollPlay(ep.id); }
    p.used = Date.now();
    return p.sid;
  };
  // u: the episode's own address, for an older episode the server's short lists don't have.
  const sessionSrc = (ep: PodEpisode, sid: string) => {
    const saved = isCleanSid(sid) && offlineAudio()?.isClean?.(episodeKey(ep.id)) ? offlineAudio()?.url(episodeKey(ep.id)) : null;
    if (saved) return saved;
    const c = cleanKnown.get(ep.id)?.copy;
    if (c && c.sid === sid) return c.url;
    return mediaUrl!(`${playTok.current!.audio}${sid}?e=${ep.id}&s=${ep.showId}&k=${encodeURIComponent(playTok.current!.token)}&u=${encodeURIComponent(ep.audio || "")}`);
  };
  const skipping = useRef(false);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Past an ad, blended: ease out (when fadeOut), jump, ease back in once the audio there is ready. */
  /** Episodes to play straight through from the top (no intro, ad or saved-spot jumps): one that
   *  ended the moment it started, or that was restarted with Play after it finished. */
  const plainPlay = useRef(new Set<string>());
  const smoothSkip = (a: HTMLAudioElement, ad: PlayAd, epId: string, fadeOut = true) => {
    // Never jump into the last seconds of what's really there (a bad ad guess ended the episode on
    // the spot, and Play then did the same jump again), and never in an episode set to play straight.
    if (plainPlay.current.has(epId)) return;
    if (!safeTo(a, ad.e)) {
      // An ad that runs to the very end (the post-roll), found in the audio itself or marked by
      // listeners: the episode is over where it starts.
      const D = a.duration;
      const tail = Number.isFinite(D) && D > 0 && ad.e >= D - 15 && ad.s > 60 && safeTo(a, ad.s) && (ad.kind === "dai" || ad.kind === "known" || ad.kind === "chapter" || ad.kind === "splice" || ad.kind === "user");
      if (!tail || skipping.current) return;
      skipping.current = true;
      setSkipped({ ad, epId }); addSaved(D - ad.s, false);
      try { a.currentTime = D; } catch { /* not seekable */ }
      setTimeout(() => { skipping.current = false; }, 1500);
      return;
    }
    if (skipping.current) return; skipping.current = true;
    const land = () => {
      // Playing a copy with ads in it and the ad-free copy is ready: carry on in that one, right after this ad.
      const epNow = a.dataset.clean !== "1" && cleanReady(epId) ? itemsRef.current.find((x) => x.ep?.id === epId)?.ep : undefined;
      if (epNow && toCleanRef.current(a, epNow, ad.e)) {
        setSkipped({ ad, epId }); addSaved(ad.e - ad.s, ad.kind === "intro");
        let back = false;
        const up = () => { if (back) return; back = true; skipping.current = false; void fadeVolume(a, 1, 500); };
        a.addEventListener("playing", up, { once: true }); setTimeout(up, 2500);
        return;
      }
      try { a.currentTime = ad.e; } catch { skipping.current = false; void fadeVolume(a, 1, 150); return; }
      let back = false;
      const up = () => { if (back) return; back = true; a.removeEventListener("seeked", up); skipping.current = false; void fadeVolume(a, 1, 500); };
      a.addEventListener("seeked", up); setTimeout(up, 1500);
      setSkipped({ ad, epId }); addSaved(ad.e - ad.s, ad.kind === "intro");
    };
    if (fadeOut && canFade() && !a.paused) void fadeVolume(a, 0, 220).then(land);
    else { if (canFade()) { const f = fading.get(a); if (f) clearInterval(f); a.volume = 0; } land(); }
  };
  /** Jumps past a sure ad the player is in right now (and says so). */
  const skipIfInAd = (a: HTMLAudioElement, ads: PlayAd[]) => {
    const t = a.currentTime || 0;
    const ad = ownAds(ads).find((x) => x.sure && (x.kind !== "intro" || esRef.current.settings.skipIntro) && t >= x.s - 0.5 && t < x.e - 1 && !undone.current.has(x.key));
    if (!ad) return;
    const epId = a.dataset.ep; if (epId) smoothSkip(a, ad, epId, false);
  };
  /** Asks what the server found in this session's copy: soon after it starts, then less often, until it's final. */
  const pollPlay = (epId: string, again = false) => {
    const p = plays.current.get(epId); if (!p) return;
    if (again) { if (p.timer) return; p.polls = 3; }
    if (p.timer) clearTimeout(p.timer);
    const wait = [700, 1200, 1800, 2500, 4000, 6000][p.polls] ?? 9000;
    p.timer = setTimeout(() => {
      p.timer = null;
      const q = plays.current.get(epId); if (q !== p) return;
      p.polls++;
      api(`/api/earshot/play/${p.sid}/ads?e=${epId}&s=${p.showId}`).then((b: SessionAds) => {
        if (plays.current.get(epId) !== p) return;
        // A new copy the server hasn't started yet (the player asks for its audio a moment later): ask again.
        if (b?.gone && !p.clean && p.polls <= 4) { pollPlay(epId); return; }
        // Its ad-free copy is gone from storage: play this episode through the server.
        if (b?.gone && p.clean) { cleanOff.current.add(epId); cleanKnown.delete(epId); }
        p.ads = b; setAdsTick((x) => x + 1);
        // Playing inside an ad this copy turns out to have (the pre-roll, usually): jump past it now.
        const a = cur.current;
        if (a && a.dataset.sid === p.sid && esRef.current.settings.adMode === "auto" && !esRef.current.adFree.includes(p.showId)) skipIfInAd(a, b?.ads ?? []);
        if ((!b?.final || b?.pending) && p.polls < 60) pollPlay(epId);
      }).catch(() => { if (plays.current.get(epId) === p && p.polls < 40) pollPlay(epId); });
    }, wait);
  };
  useEffect(() => () => { plays.current.forEach((p) => { if (p.timer) clearTimeout(p.timer); }); }, []);

  /** Podster skips every ad found in this very copy by itself, sure or not (Undo brings any one back).
   *  Left as an offer: a spot listeners merely skip past, and a seam with weak signs on one side
   *  (often the show's own edit, not an ad). */
  const ownAds = (list: PlayAd[]): PlayAd[] => (standalone ? list.map((x) => (!x.sure && x.kind !== "crowd" && x.kind !== "splice" ? { ...x, sure: true } : x)) : list);
  /** Where an episode starts: the top when it's set to play straight through, otherwise where it was
   *  left off (in the time of the copy about to play) or past a long intro. */
  const startFor = (ep: PodEpisode, clean: boolean, via = true): number => {
    if (plainPlay.current.has(ep.id)) return 0;
    const spot = readSpots()[ep.id];
    const secs = clean ? cleanReady(ep.id)?.secs || 0 : Math.max(ep.secs || 0, spot?.secs || 0);
    return startAt(secs, spotTime(spot, clean), via ? false : esRef.current.settings.skipIntro);
  };
  /** Jumps to `to` once the audio can be sought, and again once it plays (iPhones ignore an early jump). */
  const jumpWhenReady = (b: HTMLAudioElement, epId: string, to: number) => {
    if (!(to > 0.5)) return;
    const jump = () => { try { if (b.dataset.ep === epId && Math.abs(b.currentTime - to) > 2 && safeTo(b, to)) b.currentTime = to; } catch { /* not seekable yet */ } };
    if (b.readyState >= 1) jump(); else b.addEventListener("loadedmetadata", jump, { once: true });
    b.addEventListener("playing", jump, { once: true });
  };
  /** Where this player is, for its saved spot: in show time when it plays the ad-free copy, and the show
   *  time of the moment too when it plays a copy with ads (so the ad-free copy picks up there later). */
  const whereIn = (a: HTMLAudioElement | null | undefined, epId: string): { clean?: boolean; ct?: number } | undefined => {
    if (!a || a.dataset.ep !== epId) return undefined;
    if (a.dataset.clean === "1") return { clean: true };
    const p = plays.current.get(epId);
    return p && !p.clean && a.dataset.sid === p.sid && p.ads?.final ? { ct: copyToShow(a.currentTime || 0, p.ads.ads) } : undefined;
  };
  /** Moves a player over to the episode's ad-free copy at the same moment of the show (or at `atCopy`, a
   *  moment of the copy it's playing; `fresh`: it hasn't really started, so where it should start), and
   *  plays on if it was playing. false when there's no ad-free copy to move to. */
  const toClean = (a: HTMLAudioElement, ep: PodEpisode, atCopy?: number, play?: boolean, fresh = false): boolean => {
    const c = cleanReady(ep.id);
    if (!c || a.dataset.ep !== ep.id || a.dataset.clean === "1" || liveOf(ep.id)) return false;
    const p = plays.current.get(ep.id);
    const onCopy = !!a.dataset.sid && !!p && p.sid === a.dataset.sid && !p.clean;
    const x = atCopy ?? (a.currentTime || 0);
    let to = fresh || (atCopy === undefined && x < 1) ? startFor(ep, true) : onCopy ? copyToShow(x, p!.ads?.ads ?? []) : x;
    if (c.secs > 40) to = Math.min(to, c.secs - 20);
    const was = play ?? !a.paused;
    const sid = viaServer(ep);
    if (!sid || !isCleanSid(sid)) return false;
    if (lining.current?.ep === ep.id) lining.current = null;
    const b = setAudioSrc(a, ep, sid); b.load();
    b.muted = false;
    jumpWhenReady(b, ep.id, to);
    if (was) b.play().catch(() => setPlaying(false));
    if (b === cur.current) { setNetWait(null); setAdsTick((n) => n + 1); }
    return true;
  };
  toCleanRef.current = toClean;
  /** A new copy through the server lined up to show time `ct`: it plays muted until the server knows that
   *  copy's stitched-in ads (seconds), then jumps to the same moment of the show and the sound comes back. */
  const resumeLive = (a: HTMLAudioElement, ep: PodEpisode, ct: number, play: boolean) => {
    if (a.dataset.ep !== ep.id) return;
    // Many times in a few minutes: the server can't play this one now (the very last resort is the host's own copy).
    const now = Date.now(), list = (pickups.current.get(ep.id) ?? []).filter((x) => now - x < 5 * 60_000);
    list.push(now); pickups.current.set(ep.id, list);
    if (list.length > 4) { if (a === cur.current) say("Ad-free play isn't working for this episode right now, so it's playing as the show sent it."); goDirect(a, ep, ct, play); return; }
    const old = plays.current.get(ep.id); if (old?.timer) clearTimeout(old.timer); plays.current.delete(ep.id);
    const sid = viaServer(ep, false);
    if (!sid) { goDirect(a, ep, ct, play); return; }
    const b = setAudioSrc(a, ep, sid); b.load();
    if (ct < 2) { if (play) b.play().catch(() => setPlaying(false)); return; }
    lining.current = { ep: ep.id, sid };
    b.muted = true; if (b === cur.current) setNetWait("buffering");
    const t0 = Date.now();
    const done = (x: number) => {
      if (lining.current?.sid === sid) lining.current = null;
      try { if (b.dataset.ep === ep.id && safeTo(b, x)) b.currentTime = x; } catch { /* not seekable yet */ }
      jumpWhenReady(b, ep.id, x);
      b.muted = false; if (b === cur.current) setNetWait(null);
    };
    const tick = () => {
      if (b.dataset.ep !== ep.id || b.dataset.sid !== sid) { if (lining.current?.sid === sid) lining.current = null; b.muted = false; return; }
      const q = plays.current.get(ep.id);
      if (q && q.sid === sid && q.ads?.final && !q.ads.gone) { done(showToCopy(ct, q.ads.ads)); return; }
      if (Date.now() - t0 > 25_000) { done(ct + (q?.ads?.startAt ?? 0)); return; }
      setTimeout(tick, 300);
    };
    if (play) b.play().catch(() => setPlaying(false));
    setTimeout(tick, 300);
  };
  /** The audio stopped (a dropped connection; the server restarted and let its copy go; an address that
   *  ran out): picked up again at the same moment of the show. The ad-free copy when there is one;
   *  otherwise the same copy if the server still has it, or a new one lined up to the same moment.
   *  Never straight from the host with its ads, except as the very last resort. */
  const recover = (a: HTMLAudioElement, ep: PodEpisode, play: boolean, why: "error" | "stall" | "net" | "ended" = "error", at?: number) => {
    if (a.dataset.ep !== ep.id) return;
    if (liveOf(ep.id)) { radioAgain(a, ep, play); return; }
    // Not really started yet (it failed while loading): where it should start, in show time.
    const fresh = (at ?? (a.currentTime || 0)) < 1;
    const t = fresh ? startFor(ep, true) : at ?? (a.currentTime || 0);
    if (a.dataset.clean !== "1" && toClean(a, ep, fresh ? undefined : t, play, fresh)) return;
    if (a.dataset.clean === "1") {
      // Saved on this device, or only slow for a moment: the same file again from the same moment.
      const here = cleanReady(ep.id);
      if (offlineAudio()?.isClean?.(episodeKey(ep.id)) || (why === "stall" && here)) {
        const b = setAudioSrc(a, ep, a.dataset.sid || cleanSidFor(ep.id)); b.load(); jumpWhenReady(b, ep.id, t);
        if (play) b.play().catch(() => setPlaying(false));
        return;
      }
      // Its address may have run out: a fresh one, at the same moment (twice; then a copy through the server).
      const n = (cleanFails.current.get(ep.id) ?? 0) + 1; cleanFails.current.set(ep.id, n);
      if (n <= 2) {
        void askClean(ep, true).then((c) => {
          if (a.dataset.ep !== ep.id) return;
          if (!c) { cleanOff.current.add(ep.id); resumeLive(a, ep, t, play); return; }
          const b = setAudioSrc(a, ep, c.sid); b.load(); jumpWhenReady(b, ep.id, t);
          if (play) b.play().catch(() => setPlaying(false));
        });
        return;
      }
      cleanOff.current.add(ep.id);
      resumeLive(a, ep, t, play);
      return;
    }
    const sid = a.dataset.sid, p = plays.current.get(ep.id);
    if (!sid || !p || p.sid !== sid) { resumeLive(a, ep, t, play); return; }
    const ct = fresh ? t : copyToShow(t, p.ads?.ads ?? []);
    // Is the server's copy still there? Then carry on in it; if not (a restart), a new one at the same moment.
    api(`/api/earshot/play/${sid}/ads?e=${ep.id}&s=${ep.showId}`).then((b: SessionAds) => {
      if (a.dataset.ep !== ep.id || a.dataset.sid !== sid) return;
      if (b?.gone) { resumeLive(a, ep, ct, play); return; }
      p.ads = b; setAdsTick((n) => n + 1);
      // Still coming in from the show's host (slowly): it plays on by itself once there's sound.
      if (why === "stall" && !b?.dur) { if (a === cur.current) setNetWait("buffering"); return; }
      const b2 = setAudioSrc(a, ep, sid); b2.load(); jumpWhenReady(b2, ep.id, t);
      if (play) b2.play().catch(() => setPlaying(false));
    }).catch(() => {
      // The server can't be reached this moment (restarting): again in a few seconds.
      setTimeout(() => { if (a.dataset.ep === ep.id && a.dataset.sid === sid) recover(a, ep, play, why, t); }, 4000);
    });
  };
  recoverRef.current = recover;
  /** Live News Radio's copy stopped: a new one through the server at the point the station has reached
   *  (twice in a couple of minutes; then the host's own copy). */
  const radioAgain = (a: HTMLAudioElement, ep: PodEpisode, play: boolean) => {
    const live = liveOf(ep.id); if (!live) return;
    const now = Date.now(), list = (pickups.current.get(ep.id) ?? []).filter((x) => now - x < 2 * 60_000);
    list.push(now); pickups.current.set(ep.id, list);
    const old = plays.current.get(ep.id); if (old?.timer) clearTimeout(old.timer); plays.current.delete(ep.id);
    const sid = list.length <= 2 ? viaServer(ep, false) : null;
    if (!sid) { goDirect(a, ep, liveAt(live), play); return; }
    const b = setAudioSrc(a, ep, sid); b.load(); jumpWhenReady(b, ep.id, liveAt(live));
    if (play) b.play().catch(() => setPlaying(false));
  };
  /** An episode's ad-free copy turned up: a player that loaded it ahead changes over at once, and the one
   *  playing does too if it has only just started (otherwise at its next ad, a pause or a hiccup). */
  const cleanArrived = (ep: PodEpisode) => {
    if (!cleanReady(ep.id) || liveOf(ep.id)) return;
    for (const a of players.current) {
      if (a.dataset.ep !== ep.id || a.dataset.clean === "1" || lining.current?.ep === ep.id) continue;
      if (a !== cur.current) { if (a.paused && (a.currentTime || 0) < 1) toClean(a, ep, undefined, false, true); continue; }
      const held = holdingRef.current === ep.id;
      if (held || a.paused || (a.currentTime || 0) < 4) {
        if (held) { a.muted = false; setHolding(null); }
        toClean(a, ep, undefined, undefined, held || (a.currentTime || 0) < 4);
      }
    }
  };

  /** The player holding this episode, loading it into a free one if needed (and starting where it should). */
  const playerFor = (ep: PodEpisode, keep: (HTMLAudioElement | null)[]) => {
    const list = pool();
    let a = list.find((x) => x.dataset.ep === ep.id);
    if (a) return a;
    a = list.find((x) => !keep.includes(x) && x !== cur.current) ?? list.find((x) => !keep.includes(x))!;
    a.pause();
    a.dataset.ep = ep.id;
    const via = viaServer(ep);
    a = setAudioSrc(a, ep, via);
    a.preload = "auto";
    // Through the server the intro is found and skipped exactly; otherwise long episodes start 90 s in.
    const live = liveOf(ep.id);
    const at = live ? liveAt(live) : startFor(ep, a.dataset.clean === "1", !!via);
    a.addEventListener("loadedmetadata", () => {
      // Where to start: a saved spot or intro skip, or after the pre-roll the server found in this copy.
      // Only somewhere well before the real end (Apple's length can be longer than the file).
      const pre = via && !plainPlay.current.has(ep.id) && esRef.current.settings.adMode === "auto" && !esRef.current.adFree.includes(ep.showId) ? plays.current.get(ep.id)?.ads?.startAt ?? 0 : 0;
      const to = Math.max(at || 0, pre);
      try { if (to && a!.dataset.ep === ep.id && a!.currentTime < 1 && safeTo(a!, to)) a!.currentTime = to; } catch { /* the host doesn't allow seeking */ }
    }, { once: true });
    // iPhones ignore a jump made before the audio is ready; check again once it plays.
    // Where you left off: iPhones can ignore the jump made while loading, so it's made again once it plays.
    if (!live && at > 5) a.addEventListener("playing", () => { try { if (a!.dataset.ep === ep.id && a!.currentTime < at - 5 && safeTo(a!, at)) a!.currentTime = at; } catch { /* not seekable */ } }, { once: true });
    a.addEventListener("playing", () => { if (a === cur.current) setAdsTick((x) => x + 1); const p = plays.current.get(ep.id); if (a!.dataset.sid && p && a!.dataset.sid === p.sid && esRef.current.settings.adMode === "auto" && !esRef.current.adFree.includes(ep.showId)) skipIfInAd(a!, p.ads?.ads ?? []); }, { once: true });
    a.load();
    return a;
  };

  /** Saves where the episode in the player is, right now (before switching away from it). */
  function keepSpot() { const it = itemsRef.current[activeRef.current]; const a = cur.current; if (it?.ep && !it.key.startsWith("nr-") && a && a.dataset.ep === it.ep.id && a.currentTime > 0 && lining.current?.ep !== it.ep.id) saveSpot(it.ep, a.currentTime, a.duration, whereIn(a, it.ep.id)); }
  keepSpotRef.current = keepSpot;
  function pausePlayer() { cur.current?.pause(); setPlaying(false); }
  useEffect(() => { if (locked) { players.current.forEach((a) => a.pause()); setPlaying(false); } }, [locked]);
  const leave = useCallback((i: number) => {
    const it = itemsRef.current[i]; if (!it?.ep || !unlockedRef.current) return;
    if (cur.current?.dataset.ep === it.ep.id && !it.key.startsWith("nr-") && lining.current?.ep !== it.ep.id) saveSpot(it.ep, cur.current.currentTime, cur.current.duration, whereIn(cur.current, it.ep.id));
    const secs = listened.current;
    if (secs < 3) { signal(it.show.genre, "skip"); update((e) => ({ ...e, skipped: [it.show.id, ...e.skipped].slice(0, 80) })); }
    else if (secs < 15) signal(it.show.genre, "pass");
    else if (secs >= 30) { signal(it.show.genre, secs >= 300 ? "deep" : "listen"); const id = it.ep.id; update((e) => (e.heard.includes(id) ? e : { ...e, heard: [id, ...e.heard].slice(0, 200) })); }
  }, [signal, update]);

  const activate = useCallback((i: number, play: boolean) => {
    const it = itemsRef.current[i]; if (!it?.ep) return;
    const ep = it.ep;
    // The first time here: a moment (1.5 s at most) to learn whether it has an ad-free copy, and to get
    // the play token, so it never starts straight from the host with its ads in.
    if (!prepared.current.has(ep.id) && !it.live && throughServer(ep.audio) && !offlineAudio()?.url(episodeKey(ep.id)) && !players.current.some((x) => x.dataset.ep === ep.id) && (!cleanKnown.has(ep.id) || (!!mediaUrl && !playTok.current))) {
      const tag = ++prepTag.current;
      if (cur.current && cur.current.dataset.ep !== ep.id) cur.current.pause();
      if (play) setNetWait("buffering");
      const token = new Promise<void>((r) => { const t0 = Date.now(); const f = () => { if (playTok.current || !mediaUrl || Date.now() - t0 > 1500) r(); else setTimeout(f, 100); }; f(); });
      void Promise.race([Promise.all([askClean(ep), token]), new Promise((r) => setTimeout(r, 1500))]).then(() => {
        prepared.current.add(ep.id);
        if (prepTag.current === tag && activeRef.current === i && itemsRef.current[i]?.ep?.id === ep.id) activateRef.current(i, play);
      });
      return;
    }
    prepared.current.add(ep.id);
    const next = itemsRef.current[i + 1]?.ep;
    const a = playerFor(ep, []);
    if (cur.current && cur.current !== a) cur.current.pause();
    cur.current = a;
    // A different episode: whatever was waiting for the signal is let go.
    if (netRetry.current && netRetry.current.ep !== ep.id) { if (netRetry.current.timer) clearTimeout(netRetry.current.timer); netRetry.current = null; }
    setNetWait(null);
    // It failed while loading ahead (through the server): load it again now that it's playing.
    if (a.error && a.dataset.sid) handlers.current.error(a);
    listened.current = 0; lastTime.current = a.currentTime; lastSpot.current = 0; setSkipped(null);
    if (!lastHeardAt.current.has(ep.id)) lastHeardAt.current.set(ep.id, readSpots()[ep.id]?.at ?? 0);
    if (markingRef.current && markingRef.current.epId !== ep.id) setMarking(null);
    // The ads list depends on which player is current (this copy's own ads only count for its own
    // player); it was worked out before this ran, so work it out again now. Without this, ads found
    // while the episode loaded ahead didn't show until you left the episode and came back.
    setAdsTick((x) => x + 1);
    loadAds(ep);
    setTime(a.currentTime || 0); setDur(Number.isFinite(a.duration) ? a.duration : ep.secs || 0);
    a.playbackRate = esRef.current.settings.speed;
    if (esRef.current.settings.voiceBoost && a.dataset.sid) attachVoiceBoost(a);
    // Starting from the top through the server with ads skipped automatically: it plays muted until
    // the server knows the ads at the start of this copy (a few seconds, 8 at most), then jumps past
    // them and the sound comes on. Muted, not paused: iPhones only start sound inside the tap.
    const p0 = plays.current.get(ep.id);
    const resuming = (readSpots()[ep.id]?.t ?? 0) > 5;
    const hold = play && !it.live && !resuming && !!p0 && !p0.ads?.ready && (a.currentTime || 0) < 2 && esRef.current.settings.adMode === "auto" && !esRef.current.adFree.includes(ep.showId);
    if (hold) {
      a.muted = true; setHolding(ep.id);
      const t0 = Date.now();
      const tick = () => {
        const q = plays.current.get(ep.id);
        if (cur.current !== a || a.dataset.ep !== ep.id) { a.muted = false; setHolding(null); return; }
        if (q?.ads?.ready || Date.now() - t0 > 8000) {
          const st = q?.ads?.startAt ?? 0;
          const back = ownAds(q?.ads?.ads ?? []).find((x) => x.sure && x.s <= 1)?.e ?? st;
          const to = plainPlay.current.has(ep.id) || !safeTo(a, Math.max(st, back, 0)) ? 0 : Math.max(st, back, 0);
          // Past the pre-roll; with none, back to the start (the muted seconds weren't heard).
          try { if (to > a.currentTime) a.currentTime = to; else if (!to && a.currentTime <= 9) a.currentTime = 0; } catch { /* not seekable yet */ }
          a.muted = false; setHolding(null);
          return;
        }
        setTimeout(tick, 200);
      };
      setTimeout(tick, 200);
    }
    if (it.live) {
      // Live: to where the station is now (again once it plays: iPhones ignore an early jump).
      const live = it.live;
      const sync = () => { try { const t = liveAt(live); if (a.dataset.ep === ep.id && Math.abs(a.currentTime - t) > 4 && safeTo(a, t)) a.currentTime = t; } catch { /* not seekable yet */ } };
      if (a.readyState >= 1) sync(); else a.addEventListener("loadedmetadata", sync, { once: true });
      a.addEventListener("playing", sync, { once: true });
    }
    if (play) a.play().catch(() => { a.muted = false; setHolding(null); setPlaying(false); });
    if (next) playerFor(next, [a]);
    // Whether this one and the next few have ad-free copies: those then play from storage (one loaded
    // ahead changes over at once).
    for (const x of itemsRef.current.slice(i, i + 4)) { const e2 = x.ep; if (e2 && !x.live) void askClean(e2).then((c) => { if (c) cleanArrived(e2); }); }
    // The ones after that are made ad-free now, before they're reached.
    prepareClean(itemsRef.current.slice(i + 2, i + 8).filter((x) => !x.live).map((x) => x.ep), api);
    // Covers for the next few are fetched now, so they're there the moment you swipe.
    itemsRef.current.slice(i + 1, i + 4).forEach((x) => { const img = new Image(); img.src = x.ep?.art || x.show.art; });
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: ep.title, artist: ep.show, album: standalone ? "Podster" : "Earshot", artwork: ep.art ? [{ src: ep.art, sizes: "600x600" }] : [] });
        skipButtons();
      } catch { /* not supported */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esRef, standalone]);
  const activateRef = useRef(activate); activateRef.current = activate;
  // While a copy with ads in it plays (its ad-free copy not ready yet), ask now and then: once it is,
  // the player changes over at its next ad, pause or hiccup. The next episode, loaded ahead, too: it
  // changes over before it's reached.
  useEffect(() => {
    const iv = setInterval(() => {
      for (const k of [0, 1]) {
        const it = itemsRef.current[activeRef.current + k]; const ep = it?.ep;
        if (!ep || it?.live || cleanOff.current.has(ep.id)) continue;
        const a = players.current.find((x) => x.dataset.ep === ep.id);
        if (!a || a.dataset.clean === "1" || !a.dataset.sid) continue;
        void askClean(ep).then((c) => { if (c) cleanArrived(ep); });
      }
    }, 20_000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevActive = useRef(-1);
  useEffect(() => {
    if (prevActive.current !== active && prevActive.current >= 0) leave(prevActive.current);
    prevActive.current = active;
    if (active >= items.length - 3) extend(4);
    if (items[active]?.ep) activate(active, unlockedRef.current);
    else pausePlayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // When the active card's episode arrives after we got there, or the next one arrives, load them.
  const activeEpId = items[active]?.ep?.id, nextEpId = items[active + 1]?.ep?.id;
  useEffect(() => { if (activeEpId && cur.current?.dataset.ep !== activeEpId) activate(active, unlockedRef.current); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [activeEpId]);
  useEffect(() => { const n = items[active + 1]?.ep; if (n && cur.current) playerFor(n, [cur.current]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [nextEpId]);
  useEffect(() => { players.current.forEach((a) => { try { a.defaultPlaybackRate = es.settings.speed || 1; } catch { /* not supported */ } }); if (cur.current) cur.current.playbackRate = es.settings.speed; }, [es.settings.speed]);
  useEffect(() => { const save = () => { const it = itemsRef.current[activeRef.current]; if (it?.ep && !it.key.startsWith("nr-") && cur.current?.dataset.ep === it.ep.id && lining.current?.ep !== it.ep.id) saveSpot(it.ep, cur.current.currentTime, cur.current.duration, whereIn(cur.current, it.ep.id)); };
    // Leaving the app (iPhone doesn't always send pagehide) saves it too.
    const hidden = () => { if (document.visibilityState === "hidden") save(); };
    window.addEventListener("pagehide", save); document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", hidden); }; }, []);

  const goTo = (i: number) => {
    const root = feedRef.current; if (!root) return;
    const el = root.querySelector(`[data-i="${Math.max(0, i)}"]`) as HTMLElement | null;
    el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const toggle = () => {
    if (locked) return;
    unlock();
    if (esRef.current.settings.voiceBoost) { primeVoiceBoost(); setTimeout(boostCurrent, 150); }
    const it = items[active]; if (!it?.ep) return;
    const a = cur.current;
    if (!a || a.dataset.ep !== it.ep.id) { activate(active, true); return; }
    if (a.paused) {
      // Finished (or stuck at its very end): Play starts it again from the top, with nothing skipped.
      const D = a.duration;
      if (a.ended || (Number.isFinite(D) && D > 0 && a.currentTime >= D - 2)) { plainPlay.current.add(it.ep.id); try { a.currentTime = 0; } catch { /* not seekable */ } }
      a.playbackRate = esRef.current.settings.speed; a.play().catch(() => setPlaying(false));
    } else {
      a.pause();
      // Paused while a copy with ads in it plays and the ad-free copy is ready: it changes over now, unheard.
      if (a.dataset.sid && a.dataset.clean !== "1" && cleanReady(it.ep.id)) toClean(a, it.ep, undefined, false);
    }
  };
  const lastPos = useRef(0);
  const seekBy = (d: number) => {
    const a = cur.current; if (!a || !a.dataset.ep) return;
    const from = a.currentTime;
    a.currentTime = Math.max(0, Math.min((a.duration || dur) - 1, a.currentTime + d));
    if (d > 0 && !markingRef.current) noteSkip(a.dataset.ep, from, a.currentTime);
  };
  /** Plays s..e of the episode playing (the clip maker's "Hear it"), then pauses there. */
  const previewT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewClip = (s: number, e: number) => {
    const a = cur.current; if (!a) return;
    if (previewT.current) clearTimeout(previewT.current);
    a.currentTime = s; setTime(s); void a.play().catch(() => {});
    const stop = () => { if (a.currentTime >= e - 0.1) { a.pause(); a.removeEventListener("timeupdate", stop); } };
    a.addEventListener("timeupdate", stop);
    previewT.current = setTimeout(() => a.removeEventListener("timeupdate", stop), ((e - s) / (a.playbackRate || 1)) * 1000 + 4000);
  };
  /** user: the listener dragged the bar (a big jump forward counts as skipping past something). */
  const seekTo = (t: number, user = false) => {
    const a = cur.current; if (!a || !a.dataset.ep) return;
    const from = a.currentTime;
    // A jump well past what's loaded, through the server: the ad-free copy (when it's ready) goes there at
    // once. Otherwise the server's copy gets there in a moment (it fetches from the start, quickly).
    if (user && a.dataset.sid && a.dataset.clean !== "1") {
      const it = itemsRef.current[activeRef.current];
      let loaded = false; try { for (let i = 0; i < a.buffered.length; i++) if (t >= a.buffered.start(i) - 1 && t <= a.buffered.end(i) + 20) loaded = true; } catch { /* unknown */ }
      if (!loaded && it?.ep && it.ep.id === a.dataset.ep && !it.live && t - from > 60 && toClean(a, it.ep, Math.max(0, t))) { noteSkip(it.ep.id, from, t); return; }
    }
    // Dragged to a spot inside an ad: the listener chose to be there, so it isn't skipped out from under them.
    if (user) { const ad = adsRef.current.find((x) => t >= x.s && t < x.e - 1); if (ad) undone.current.add(ad.key); }
    a.currentTime = Math.max(0, t); setTime(a.currentTime); lastPos.current = 0;
    if (user && a.currentTime - from >= 10 && !markingRef.current) noteSkip(a.dataset.ep, from, a.currentTime);
  };
  // Forward jumps in a row (+30, +30…) are one skip; sent when they stop. Several listeners skipping the
  // same spot is how "Listeners skip this" is found.
  const flushSkip = () => {
    const r = skipRun.current; skipRun.current = null;
    const D = cur.current?.duration;
    const play = cur.current?.dataset.ep === r?.epId ? cur.current?.dataset.sid : undefined;
    if (r && D && Number.isFinite(D) && r.to - r.from >= 10 && r.to - r.from <= 300) api(`/api/earshot/ads/${r.epId}/skip`, { method: "POST", body: { from: r.from, to: r.to, dur: D, play } }).catch(() => {});
  };
  const noteSkip = (epId: string, from: number, to: number) => {
    const r = skipRun.current, now = Date.now();
    if (r && r.epId === epId && now - r.at < 5000 && Math.abs(r.to - from) < 3) { r.to = to; r.at = now; }
    else { flushSkip(); skipRun.current = { epId, from, to, at: now }; }
    if (skipT.current) clearTimeout(skipT.current);
    skipT.current = setTimeout(flushSkip, 5000);
  };

  // ---------------- read along and ad skip ----------------
  const activeEp = items[active]?.ep ?? null;
  /** Podster Live News Radio is on: it plays like a live station (LiveNews), no skipping or swiping. */
  const onAir = !!items[active]?.key.startsWith("nr-");
  // ---------------- timestamped comments, popping up as their moment plays ----------------
  const timed = useTimedComments(api, activeEp?.id, commentsOn && es.settings.liveComments && !student);
  const timedRef = useRef<TimedComment[]>([]); timedRef.current = timed.list;
  const [moment, setMoment] = useState<TimedComment | null>(null);
  const momentT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hiddenMoments = useRef<Set<string>>(new Set());
  function showMoment(c: TimedComment) {
    if (hiddenMoments.current.has(c.id)) return;
    setMoment(c);
    if (momentT.current) clearTimeout(momentT.current);
    momentT.current = setTimeout(() => setMoment(null), 7000);
  }
  useEffect(() => { setMoment(null); }, [activeEp?.id]);
  // Voice boost switched on or off: every routed player follows, and the playing one is routed now.
  useEffect(() => {
    setVoiceBoost(es.settings.voiceBoost, players.current);
    if (es.settings.voiceBoost && unlockedRef.current) { primeVoiceBoost(); setTimeout(boostCurrent, 150); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [es.settings.voiceBoost]);
  /** The play session of the episode playing now, so answers line up with this listener's own copy. */
  const playSid = (ep: PodEpisode) => (cur.current?.dataset.ep === ep.id ? cur.current.dataset.sid || undefined : undefined);
  const openAsk = (ep: PodEpisode) => { setSheet({ kind: "ask", ep }); };
  /** Earlier episodes of the same show they heard, newest first, for the recap's "previously". */
  const openCatchUp = async (ep: PodEpisode) => {
    const upTo = cur.current?.dataset.ep === ep.id ? cur.current.currentTime : readSpots()[ep.id]?.t ?? 0;
    let earlier: string[] = [];
    try { const { episodes } = await loadEpisodes(ep.showId); const heardSet = new Set(esRef.current.heard); earlier = episodes.filter((e) => e.id !== ep.id && heardSet.has(e.id) && (!ep.date || !e.date || e.date <= ep.date)).slice(0, 3).map((e) => e.id); } catch { /* none */ }
    if (upTo < 60 && !earlier.length) { say("Listen a little first, then Catch me up recaps what you heard."); return; }
    cur.current?.pause();
    setSheet({ kind: "catchup", ep, upTo, earlier });
  };
  const txFor = (ep: PodEpisode | null) => (ep ? txs.current.get(ep.id) : undefined);
  const loadTx = useCallback((ep: PodEpisode, chunk: number) => {
    let t = txs.current.get(ep.id);
    if (!t) { t = emptyTx(); txs.current.set(ep.id, t); }
    if (t.chunks.has(chunk) || t.loading.has(chunk) || (chunk > 0 && !t.more)) return;
    const w = t.wait.get(chunk);
    if (w && Date.now() < w.at) return;
    t.loading.add(chunk); setTxTick((x) => x + 1);
    // Playing through the server: the transcript is made from (and timed to) this very copy.
    const p = plays.current.get(ep.id);
    const play = p && players.current.some((a) => a.dataset.ep === ep.id && a.dataset.sid === p.sid) ? `&play=${p.sid}` : "";
    api(`/api/earshot/transcript/${ep.id}?show=${ep.showId}&chunk=${chunk}${play}`).then((r: TranscriptChunk) => {
      const x = txs.current.get(ep.id)!;
      x.loading.delete(chunk);
      // "Not right now" (the transcriber was busy): leave this piece open and ask again in 20 s, up to 6
      // times. It mustn't count as done, nor end the episode's transcript, or every later ad goes unfound.
      if (r.source === "none" && r.retry) {
        const tries = (x.wait.get(chunk)?.tries ?? 0) + 1;
        if (tries < 6) { x.wait.set(chunk, { at: Date.now() + 20_000, tries }); setTxTick((v) => v + 1); return; }
      }
      x.wait.delete(chunk); x.chunks.add(chunk);
      if (r.source !== "none" || chunk === 0) { x.source = r.source === "none" && x.segments.length ? x.source : r.source; x.reason = r.reason || ""; }
      x.chunkSecs = r.chunkSecs || x.chunkSecs; if (!r.retry) x.more = !!r.more;
      const seen = new Set(x.segments.map((s) => s.s));
      x.segments = [...x.segments, ...r.segments.filter((s) => !seen.has(s.s))].sort((a, b) => a.s - b.s);
      x.ads = mergeAds([...x.ads, ...r.ads]);
      if (r.chapters?.length) x.chapters = r.chapters;
      setTxTick((v) => v + 1);
      if (r.ads?.length) { loadAds(ep); if (play) pollPlay(ep.id, true); }
    }).catch(() => { const x = txs.current.get(ep.id); if (x) x.loading.delete(chunk); setTxTick((v) => v + 1); });
  }, [api]);
  /** Everything known about an episode's ads: found automatically, marked by listeners, often skipped. */
  const loadAds = useCallback((ep: PodEpisode) => {
    api(`/api/earshot/ads/${ep.id}`).then((b) => {
      serverAds.current.set(ep.id, Array.isArray(b?.ads) ? b.ads : []);
      if (typeof b?.shared === "boolean") setAdsShared(b.shared);
      setAdsTick((x) => x + 1);
    }).catch(() => {});
  }, [api]);
  const voteAd = (epId: string, key: string, vote: 1 | -1) => {
    if (!/^[auctg]:/.test(key)) return;
    api(`/api/earshot/ads/${epId}/vote`, { method: "POST", body: { key, vote } }).catch(() => {});
  };
  /** Transcripts are fetched once someone is really listening (or opens Read), never just for swiping past. */
  const wantTx = (ep: PodEpisode, t: number) => {
    const x = txs.current.get(ep.id);
    const chunkSecs = x?.chunkSecs || 600;
    const c = Math.floor(t / chunkSecs);
    loadTx(ep, c);
    // The next piece is read for ads well before it plays (it takes up to half a minute).
    if (t % chunkSecs > chunkSecs - 300) loadTx(ep, c + 1);
  };

  handlers.current.time = (a) => {
    // A new copy being lined up to the same moment (playing muted): nothing here counts yet.
    if (lining.current && lining.current.ep === a.dataset.ep) { lastTime.current = a.currentTime; return; }
    const t = a.currentTime; const prev = lastTime.current; const delta = t - prev; lastTime.current = t;
    if (delta > 0 && delta < 2) listened.current += delta;
    // Hours back: listening faster gives back the difference.
    const rate = a.playbackRate || 1;
    if (delta > 0 && delta < 2 && rate > 1) countHoursBack("speed", delta - delta / rate);
    // Listeners' comments pinned to this moment pop up as it plays.
    const due = momentsBetween(timedRef.current, prev, t);
    if (due.length && !sheetRef.current) showMoment(due[due.length - 1]);
    setTime(t); if (a.duration && Number.isFinite(a.duration)) setDur(a.duration);
    // The lock screen's own bar and times.
    if (Date.now() - lastPos.current > 900 && a.duration && Number.isFinite(a.duration) && !itemsRef.current[activeRef.current]?.key.startsWith("nr-")) {
      lastPos.current = Date.now();
      try { navigator.mediaSession?.setPositionState?.({ duration: a.duration, playbackRate: a.playbackRate || 1, position: Math.max(0, Math.min(t, a.duration)) }); } catch { /* not supported */ }
    }
    const it = itemsRef.current[activeRef.current]; const ep = it?.ep;
    if (ep && a.dataset.ep === ep.id && !it?.key.startsWith("nr-") && Math.abs(t - lastSpot.current) > 5) { lastSpot.current = t; saveSpot(ep, t, a.duration, whereIn(a, ep.id)); }
    // Live: this copy runs longer than the station's slot (ads stitched in): everyone else has moved
    // on, so this phone does too.
    if (it?.live && ep && a.dataset.ep === ep.id && !a.paused && liveClock() > it.live.startsAt + it.live.secs * 1000 + 6000 && Date.now() - lastAutoAdvance.current > 10_000) { lastAutoAdvance.current = Date.now(); void tuneIn(ep.id); }
    // Plays and listening time for episodes people made, for their Studio.
    if (ep && OWN_EPISODE.test(ep.id) && delta > 0 && delta < 2) {
      const h = micHeard.current;
      if (h.ep !== ep.id) { h.ep = ep.id; h.secs = 0; }
      h.secs += delta;
      if (h.secs >= 15) { const secs = Math.round(h.secs); h.secs = 0; void api("/api/earshot/creators/listen", { method: "POST", body: { episode: ep.id, secs, source: sourceOf.current.get(ep.id) ?? "other" } }).catch(() => {}); }
    }
    const mode = esRef.current.settings.adMode;
    if (ep && (listened.current > 1.5 || sheetRef.current?.kind === "read") && (mode !== "off" || sheetRef.current?.kind === "read")) wantTx(ep, t);
    // Not skipping ads (no Podster Membership, or ad skip turned off): a found ad that plays is time a
    // member would have had back. Shown as "With Podster you'd have saved…" (HoursBackCard).
    if (ep && it && mode !== "auto" && delta > 0 && delta < 2 && !esRef.current.adFree.includes(it.show.id)) {
      const ad = playAdAt(adsRef.current, t);
      if (ad && ad.sure && ad.kind !== "intro") countCouldSave(delta);
    }
    if (ep && it && mode === "auto" && !esRef.current.adFree.includes(it.show.id) && !markingRef.current) {
      const ad = playAdAt(adsRef.current, t);
      if (ad && ad.sure && !undone.current.has(ad.key)) smoothSkip(a, ad, ep.id, false);
      else if (!skipTimer.current && !a.paused && !skipping.current) {
        // One coming up within 2 s: time the skip to the exact moment, easing out just before it,
        // so the ad never gets a word in (timeupdate alone is a quarter second late).
        const next = adsRef.current.find((x) => x.sure && !undone.current.has(x.key) && x.s > t && x.s - t < 2);
        if (next) {
          const epId = ep.id, wait = Math.max(0, ((next.s - t) / (a.playbackRate || 1)) * 1000 - 230);
          skipTimer.current = setTimeout(() => {
            skipTimer.current = null;
            if (a.dataset.ep !== epId || a.paused || markingRef.current || undone.current.has(next.key) || esRef.current.settings.adMode !== "auto") return;
            const now = a.currentTime;
            if (now >= next.s - 1 && now < next.e - 1) smoothSkip(a, next, epId);
          }, wait);
        }
      }
    }
    const sl = sleepRef.current;
    if (typeof sl === "number" && Date.now() >= sl) { a.pause(); setSleepAt(null); say("Sleep timer: paused. Sleep well."); }
    const adv = esRef.current.settings.advance;
    if (adv && listened.current >= adv && !sheetRef.current && !netRetry.current && Date.now() - lastAutoAdvance.current > 5000) { listened.current = -1e9; lastAutoAdvance.current = Date.now(); goTo(activeRef.current + 1); }
  };
  handlers.current.ended = () => {
    // A stream cut off by a bad signal can say "ended" long before the end: that's not the end, so
    // wait for the signal and carry on from the same spot instead of moving to another episode.
    const ca = cur.current;
    const r0 = netRetry.current;
    const stuck = !!r0 && r0.ep === ca?.dataset.ep && r0.tries >= 2 && Math.abs(r0.t - (ca?.currentTime || 0)) < 3 && navigator.onLine !== false;
    if (ca && !stuck && Number.isFinite(ca.duration) && ca.duration > 0 && ca.currentTime < ca.duration - 8) { waitForSignal(ca); return; }
    // Said "ended" far before the episode's real length (the server's copy was cut short, or the server
    // restarted): not the end. Picked up at the same moment (the ad-free copy, or a copy through the
    // server), never from the host with its ads. Ending at the same place twice is the real end.
    {
      const it0 = itemsRef.current[activeRef.current];
      const onClean = ca?.dataset.clean === "1";
      const real = onClean ? cleanReady(it0?.ep?.id ?? "")?.secs || 0 : it0?.ep?.secs || 0;
      const cutShort = real >= 60 && !!ca && ca.currentTime > 0 && ca.currentTime < (onClean ? real - 20 : real * 0.85 - 10);
      const neverStarted = !!ca?.dataset.sid && (ca?.currentTime ?? 0) < 5;
      const again = !!ca && !!it0?.ep && Math.abs((endedAt.current.get(it0.ep.id) ?? -1e9) - ca.currentTime) < 5;
      if (ca && it0?.ep) endedAt.current.set(it0.ep.id, ca.currentTime);
      if (ca && it0?.ep && ca.dataset.ep === it0.ep.id && ca.dataset.sid && (cutShort || neverStarted) && !again && !direct.current.has(it0.ep.id)) {
        if (r0) { if (r0.timer) clearTimeout(r0.timer); netRetry.current = null; setNetWait(null); }
        recover(ca, it0.ep, true, "ended");
        return;
      }
    }
    if (r0) { if (r0.timer) clearTimeout(r0.timer); netRetry.current = null; setNetWait(null); }
    const it = itemsRef.current[activeRef.current];
    // Live News Radio: straight on to what's on air next (never back to the top of this one).
    if (it?.live && it.ep) { setPlaying(false); lastAutoAdvance.current = Date.now(); void tuneIn(it.ep.id); return; }
    if (it?.ep) { signal(it.show.genre, "finish"); saveSpot(it.ep, 0); const id = it.ep.id; update((e) => (e.heard.includes(id) ? e : { ...e, heard: [id, ...e.heard].slice(0, 200) })); }
    setPlaying(false);
    if (sleepRef.current === "end") { setSleepAt(null); say("Sleep timer: stopped at the end of the episode."); return; }
    // Move on by itself only after really listening, and never twice in a row within seconds. An
    // episode that ends right after it starts (a saved spot at the very end, a skipped outro, a file
    // that won't play) used to chain into several skips at once.
    if (listened.current < 8 && ca && it?.ep && !plainPlay.current.has(it.ep.id)) {
      // It ended within seconds of starting: a jump (saved spot, intro or ad skip) landed at the end.
      // Play it from the top with nothing skipped, instead of stopping on "That episode is over".
      plainPlay.current.add(it.ep.id); listened.current = 0;
      try { ca.currentTime = 0; } catch { /* not seekable */ }
      ca.play().then(() => setPlaying(true), () => setPlaying(false));
      return;
    }
    if (listened.current < 8 || Date.now() - lastAutoAdvance.current < 5000) {
      // Even played from the top it ended within seconds: stay on this episode (never jump to another one
      // by itself) and let the listener choose.
      say("That episode stopped early. Tap play to try again, or swipe up for the next one."); return;
    }
    lastAutoAdvance.current = Date.now();
    if (!sheetRef.current) goTo(activeRef.current + 1);
  };
  handlers.current.error = (a) => {
    // No signal (or the connection broke mid-episode): wait for it, same episode, same spot.
    if (a === cur.current && ((typeof navigator !== "undefined" && navigator.onLine === false) || a.error?.code === 2 || netRetry.current?.ep === a.dataset.ep)) { waitForSignal(a); return; }
    // Through the server or its ad-free copy and it didn't work: picked up again at the same moment of the
    // show (a fresh address for the ad-free copy, the same copy if the server still has it, or a new one).
    const it = itemsRef.current[activeRef.current]; const ep = it?.ep;
    if (ep && a.dataset.sid && a.dataset.ep === ep.id) { recover(a, ep, !a.paused || playing); return; }
    // An episode loaded ahead (not the one playing) that fails is loaded again when you get to it.
    if (a !== cur.current) return;
    if (unlockedRef.current) say("This episode won't play here. Swipe for the next one, or open it in Apple Podcasts.");
  };

  // The ads that fit this listener's copy of the episode (see alignAds), plus their own marks.
  const activeShowId = items[active]?.show.id ?? "";
  const activeAds: PlayAd[] = useMemo(() => {
    if (!activeEp || !(dur > 0)) return [];
    const mine = localAds.current.get(activeEp.id) ?? [];
    // Ads the server found in this very copy (exact), then the rest, leaving out ones they already cover.
    const p = plays.current.get(activeEp.id);
    const mineCopy = !!p && cur.current?.dataset.sid === p.sid;
    const own = mineCopy ? ownAds(p!.ads?.ads ?? []) : [];
    // Once this copy has been compared, guesses from other copies (unsure, found in a copy of another
    // length) are left out; listeners' marks and exact matches stay.
    const compared = mineCopy && !!p!.ads?.final && (p!.ads.how === "diff" || p!.ads.how === "same");
    const covered = (a: PlayAd) => own.some((o) => Math.min(o.e, a.e) - Math.max(o.s, a.s) > 0.5 * (a.e - a.s));
    // The ad-free copy has its own times (show time): guesses made for copies with ads don't fit it.
    const others = mineCopy && p!.clean ? [] : alignAds(serverAds.current.get(activeEp.id) ?? [], dur).filter((a) => !compared || a.sure || a.kind === "user" || a.kind === "crowd");
    return [...own, ...[...others, ...mine].filter((a) => !covered(a))].filter((a) => !undone.current.has(a.key) && (a.kind !== "intro" || esRef.current.settings.skipIntro)).sort((x, y) => x.s - y.s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEp?.id, Math.round(dur * 10), adsTick]);
  const adsRef = useRef(activeAds); adsRef.current = activeAds;
  const adMode: AdMode = es.settings.adMode;
  const adsOn = adMode !== "off" && !es.adFree.includes(activeShowId);
  const adNow = adsOn ? playAdAt(activeAds, time) : null;
  // Shown as a button when it wasn't skipped by itself (Ask mode, or not sure enough to skip).
  const adOffer = adNow && !(adNow.sure && adMode === "auto") ? adNow : null;
  const undoSkip = () => {
    if (!skipped) return;
    undone.current.add(skipped.ad.key); addSaved(-(skipped.ad.e - skipped.ad.s), skipped.ad.kind === "intro"); seekTo(skipped.ad.s); voteAd(skipped.epId, skipped.ad.key, -1); setSkipped(null); setAdsTick((x) => x + 1);
    say("Got it, that wasn't an ad. It won't be skipped for you, and your vote counts for everyone.");
  };
  const takeOffer = () => {
    if (!adOffer || !activeEp) return;
    const a = cur.current;
    if (a && a.dataset.ep === activeEp.id) smoothSkip(a, adOffer, activeEp.id); else seekTo(adOffer.e);
    if (!adOffer.sure) voteAd(activeEp.id, adOffer.key, 1);
  };
  const refuseOffer = () => { if (!adOffer || !activeEp) return; undone.current.add(adOffer.key); voteAd(activeEp.id, adOffer.key, -1); setAdsTick((x) => x + 1); say("Thanks. Marked as not an ad."); };
  useEffect(() => { if (!skipped) return; const t = setTimeout(() => setSkipped(null), 6000); return () => clearTimeout(t); }, [skipped]);
  void txTick;

  // ---------------- "Mark ad": a listener marks an ad, and it's skipped for everyone with the same copy ----------------
  const startMark = () => {
    const a = cur.current, ep = activeEp; if (!a || !ep || a.dataset.ep !== ep.id) { say("Play the episode first, then tap Mark ad when an ad starts."); return; }
    setMarking({ epId: ep.id, s: Math.max(0, Math.floor(a.currentTime) - 3) });
    if (a.paused) toggle();
  };
  const endMark = () => {
    const m = markingRef.current, a = cur.current, it = items[active]; if (!m || !a || !it?.ep) return;
    const e = Math.max(m.s + 3, Math.floor(a.currentTime));
    setMarking(null);
    setDraft({ ep: it.ep, showId: it.show.id, s: m.s, e, label: "" });
  };
  const markFromLines = (s: number, e: number) => { const it = items[active]; if (!it?.ep) return; setSheet(null); setDraft({ ep: it.ep, showId: it.show.id, s: Math.floor(s), e: Math.ceil(e), label: "" }); };
  const saveDraft = () => { if (draft) void saveMark(draft); };
  const saveMark = async (d: NonNullable<typeof draft>, quiet = false) => {
    const D = cur.current?.duration;
    const dur = D && Number.isFinite(D) ? D : d.ep.secs;
    const local: PlayAd = { key: `l:${d.ep.id}:${d.s}:${d.e}`, s: d.s, e: d.e, label: d.label || "Ad break", kind: "user", sure: true };
    setDraft(null);
    try {
      // Playing through the server: the mark is kept in show time, so it fits everyone's copy.
      const play = cur.current?.dataset.ep === d.ep.id ? cur.current?.dataset.sid : undefined;
      const b = await api(`/api/earshot/ads/${d.ep.id}/mark`, { method: "POST", body: { showId: d.showId, s: d.s, e: d.e, dur, label: d.label, play } });
      if (Array.isArray(b?.ads)) serverAds.current.set(d.ep.id, b.ads);
      if (play) { localAds.current.set(d.ep.id, [...(localAds.current.get(d.ep.id) ?? []), local]); pollPlay(d.ep.id, true); }
      setAdsTick((x) => x + 1);
      if (!quiet) say(play ? "Thanks! This ad will be skipped for everyone who plays this episode." : "Thanks! This ad will be skipped for everyone with this version of the episode.");
    } catch (e: any) {
      localAds.current.set(d.ep.id, [...(localAds.current.get(d.ep.id) ?? []), local]);
      setAdsTick((x) => x + 1);
      say(e?.status === 503 ? "Saved for you. Sharing marks with everyone isn't switched on yet." : e?.message || "That didn't save. Try again.");
    }
  };

  // ---------------- "That's an ad": one tap skips it, and it's saved for everyone ----------------
  // The ad's start and end come from the transcript around now when there is one (the first
  // ad-sounding line just before, until the show is back); otherwise it's the next 30 seconds.
  // Each further tap means "still an ad": 30 seconds more. Saved 8 seconds after the last tap,
  // unless Undo; Edit opens the usual mark sheet to fix the times or name the sponsor.
  const [tapAd, setTapAd] = useState<{ ep: PodEpisode; showId: string; s: number; e: number; n: number; saved: number } | null>(null);
  const tapRef = useRef(tapAd); tapRef.current = tapAd;
  const thatsAnAd = () => {
    const a = cur.current, it = items[active], ep = activeEp;
    if (!a || !ep || !it || a.dataset.ep !== ep.id) { say("Play the episode first, then tap Ad when an ad starts."); return; }
    const t = a.currentTime, prev = tapRef.current;
    if (prev && prev.ep.id === ep.id) {
      const e = Math.min(Math.max(prev.e, Math.floor(t)) + 30, Math.floor((a.duration && Number.isFinite(a.duration) ? a.duration : ep.secs) || prev.e + 30));
      const more = Math.max(0, e - Math.max(prev.e, t));
      setTapAd({ ...prev, e, n: prev.n + 1, saved: prev.saved + more }); seekTo(e); addSaved(more, false);
      return;
    }
    const g = guessAdAround(txs.current.get(ep.id)?.segments ?? [], t);
    const saved = Math.max(0, g.e - t);
    setTapAd({ ep, showId: it.show.id, s: g.s, e: g.e, n: 1, saved });
    seekTo(g.e); addSaved(saved, false);
    if (a.paused) toggle();
  };
  useEffect(() => {
    if (!tapAd) return;
    const d = tapAd;
    const timer = setTimeout(() => { setTapAd(null); void saveMark({ ep: d.ep, showId: d.showId, s: d.s, e: d.e, label: "" }, true); }, 8000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tapAd]);
  const undoTap = () => { const d = tapRef.current; if (!d) return; setTapAd(null); addSaved(-d.saved, false); seekTo(Math.max(d.s, d.e - d.saved - 1)); };
  const editTap = () => { const d = tapRef.current; if (!d) return; setTapAd(null); setDraft({ ep: d.ep, showId: d.showId, s: d.s, e: d.e, label: "" }); };
  // The shows someone follows, so their new episodes are checked for ads before they play (once a day is plenty).
  const followIds = es.follows.map((f) => f.id).slice(0, 60).join(",");
  useEffect(() => {
    if (!followIds) return;
    const t = setTimeout(() => { api("/api/earshot/precheck/follows", { method: "POST", body: { ids: followIds.split(",") } }).catch(() => {}); }, 20_000);
    return () => clearTimeout(t);
  }, [followIds, api]);

  // ---------------- actions ----------------
  const isFollowing = (id: string) => es.follows.some((f) => f.id === id);
  /** Follows the person who made an Open Mic episode (a person on Social, not an Apple show). */
  const followCreator = (it: Item) => {
    const m = it.mic; if (!m) return;
    const on = !m.followed;
    const set = (v: boolean) => setItems((list) => list.map((x) => (x.mic?.handle === m.handle ? { ...x, mic: { ...x.mic!, followed: v } } : x)));
    set(on);
    api("/api/earshot/social/follow", { method: "POST", body: { handle: m.handle, on } }).then(() => say(on ? `Following @${m.handle}.` : `Unfollowed @${m.handle}.`))
      .catch((e) => { set(!on); say(/profile/i.test(e?.message || "") ? "Make your profile in Social first, then follow creators." : e.message); });
  };
  const toggleFollow = (show: PodShow) => {
    if (isFollowing(show.id)) { update((e) => ({ ...e, follows: e.follows.filter((f) => f.id !== show.id) })); signal(show.genre, "unfollow"); say(`Unfollowed ${show.name}.`); }
    else { update((e) => ({ ...e, follows: [{ id: show.id, name: show.name, author: show.author, art: show.art, genre: show.genre, at: nowIso() }, ...e.follows].slice(0, EARSHOT_LIMITS.follows) })); signal(show.genre, "follow"); say(`Following ${show.name}.`); }
  };
  const toggleLike = (ep: PodEpisode, genre: string) => {
    const on = !(counts[ep.id]?.liked);
    setCounts((c) => ({ ...c, [ep.id]: { ...(c[ep.id] ?? { likes: 0, comments: 0, shares: 0, liked: false }), liked: on, likes: Math.max(0, (c[ep.id]?.likes ?? 0) + (on ? 1 : -1)) } }));
    update((e) => ({ ...e, liked: on ? [savedOf(ep), ...e.liked.filter((x) => x.id !== ep.id)].slice(0, 300) : e.liked.filter((x) => x.id !== ep.id) }));
    signal(genre, on ? "like" : "unlike");
    api("/api/earshot/like", { method: "POST", body: { episodeId: ep.id, on } }).catch((e) => say(e.message));
  };
  const toggleSave = (ep: PodEpisode, genre: string) => {
    const on = !es.saved.some((x) => x.id === ep.id);
    update((e) => ({ ...e, saved: on ? [savedOf(ep), ...e.saved].slice(0, 300) : e.saved.filter((x) => x.id !== ep.id) }));
    if (on) { signal(genre, "save"); say("Saved to your Library."); }
    // Bookmarks show on your social profile (when you have one).
    if (!student) api("/api/earshot/social/bookmark", { method: "POST", body: { episode: postEpisodeOf(ep), on } }).catch(() => {});
  };
  const share = async (ep: PodEpisode, genre: string, show?: PodShow) => {
    const link = show && shareLink ? shareLink(show, ep) : ep.link;
    const text = shareText({ ...ep, link });
    let done = false;
    try { if (navigator.share) { await navigator.share({ title: ep.title, text: `“${ep.title}” from ${ep.show}`, url: link || undefined }); done = true; } } catch (e: any) { if (e?.name === "AbortError") return; }
    if (!done) { try { await navigator.clipboard.writeText(text); say("Link copied. Paste it anywhere to share."); done = true; } catch { say(text); } }
    if (done) {
      setCounts((c) => ({ ...c, [ep.id]: { ...(c[ep.id] ?? { likes: 0, comments: 0, shares: 0, liked: false }), shares: (c[ep.id]?.shares ?? 0) + 1 } }));
      signal(genre, "share");
      api("/api/earshot/share", { method: "POST", body: { episodeId: ep.id } }).catch(() => {});
    }
  };
  /** from: start at that moment (a clip's place in its episode). */
  const playNow = (show: PodShow, ep: PodEpisode, from?: number) => {
    unlock();
    if (typeof from === "number" && from > 0) saveSpot(ep, Math.max(15, from));
    setSheet(null); setGenreMode(null);
    const item: Item = { key: `${show.id}-${Math.random().toString(36).slice(2, 7)}`, show, why: "You picked this", ep, state: "ready" };
    // From another feed (Following, a genre), the pick starts For You fresh; in For You it slots in next.
    const switching = mode !== "foryou";
    const at = !switching && itemsRef.current.length ? activeRef.current + 1 : 0;
    if (switching) { picked.current = true; pausePlayer(); itemsRef.current = []; setActive(0); activeRef.current = 0; prevActive.current = -1; }
    if (tab !== "foryou") setTab("foryou");
    setItems((list) => { const next = switching ? [] : [...list]; next.splice(at, 0, item); return next; });
    setTimeout(() => goTo(at), 120);
  };
  /** Plays a list back to back: the chosen episode now, the rest right after it in the feed. */
  const playList = (list: Item[], fresh = false, quiet = false) => {
    if (!list.length) return;
    keepSpot();
    if (!fresh) radio.current = null;
    unlock();
    // Quiet (the live station moving on by itself): whatever page or sheet is open stays open.
    if (!quiet) setSheet(null);
    setGenreMode(null);
    const switching = fresh || mode !== "foryou";
    const at = !switching && itemsRef.current.length ? activeRef.current + 1 : 0;
    if (switching) { picked.current = mode !== "foryou"; pausePlayer(); itemsRef.current = []; setActive(0); activeRef.current = 0; prevActive.current = -1; if (feedRef.current) feedRef.current.scrollTop = 0; }
    if (tab !== "foryou" && !quiet) setTab("foryou");
    setItems((cur) => { const next = switching ? [] : [...cur]; next.splice(at, 0, ...list); return next; });
    list.filter((x) => x.state === "loading").forEach(fill);
    setTimeout(() => goTo(at), 120);
  };
  const playFrom = (show: PodShow, list: PodEpisode[], i: number) => playList(list.slice(i, i + 30).map((ep, k) => ({ key: `${show.id}-${ep.id}-${Math.random().toString(36).slice(2, 6)}`, show, why: k === 0 ? "You picked this" : `Up next · ${show.name}`, ep, state: "ready" as const })));
  /** A subject playlist (Explore → Browse by subject): episodes from many shows, back to back. */
  const playEpisodes = (list: PodEpisode[], i: number, title: string) => playList(list.slice(i, i + 40).map((ep, k) => {
    const show: PodShow = { id: ep.showId, name: ep.show, author: ep.author, art: ep.art, genre: "culture", appleGenre: "", link: ep.link, episodes: 0, explicit: ep.explicit, latest: ep.date };
    return { key: `t-${ep.id}-${Math.random().toString(36).slice(2, 6)}`, show, why: k === 0 ? `From ${title}` : `Up next · ${title}`, ep, state: "ready" as const };
  }));
  /** Saves a subject playlist to the listener's own playlists (replacing it if they saved it before). */
  const saveTopic = (topic: Topic, list: PodEpisode[]) => {
    const id = `t-${topic.id}`.slice(0, 24);
    const cur = esRef.current.modes;
    if (!cur.some((m) => m.id === id) && cur.length >= EARSHOT_LIMITS.modes) { say(`You have ${EARSHOT_LIMITS.modes} playlists, the most there can be. Delete one in Library first.`); return; }
    const episodes = list.slice(0, EARSHOT_LIMITS.modeEpisodes).map(savedOf);
    update((e) => ({ ...e, modes: e.modes.some((m) => m.id === id) ? e.modes.map((m) => (m.id === id ? { ...m, episodes } : m)) : [...e.modes, { id, name: topic.name.slice(0, 30), icon: "📚", episodes }] }));
    say(`Saved "${topic.name}" to your playlists in Library.`);
  };
  const playSaved = (list: SavedEpisode[], i: number, why: string) => playList(list.slice(i, i + 60).map((s) => {
    const show: PodShow = { id: s.showId, name: s.show, author: "", art: s.art, genre: "culture", appleGenre: "", link: "", episodes: 0, explicit: false, latest: "" };
    return s.audio ? { key: `m-${s.id}-${Math.random().toString(36).slice(2, 6)}`, show, why, ep: episodeOf(s), state: "ready" as const } : { key: `m-${s.id}-${Math.random().toString(36).slice(2, 6)}`, show, why, ep: null, state: "loading" as const, want: s.id };
  }));
  /** A preview's audio: through the server when it can, and when the show itself starts in this copy
   *  (after the pre-roll ads stitched in ahead of it), or 0 when there are none or it can't tell. */
  const previewSource = (ep: PodEpisode) => {
    const via = viaServer(ep);
    const src = via ? sessionSrc(ep, via) : ep.audio;
    const showStart = () => new Promise<number>((resolve) => {
      const known = () => api(`/api/earshot/ads/${ep.id}`).then((b) => {
        const pre = alignAds(Array.isArray(b?.ads) ? b.ads : [], ep.secs || 0).find((a) => a.s < 2 && a.kind !== "intro" && a.e - a.s <= 300);
        resolve(pre ? pre.e : 0);
      }).catch(() => resolve(0));
      if (!via) { void known(); return; }
      const until = Date.now() + 6000;
      const look = () => {
        const p = plays.current.get(ep.id), a = p && p.sid === via ? p.ads : null;
        if (a?.ready) return resolve(a.startAt ?? 0);
        if (Date.now() > until) return void known();
        setTimeout(look, 400);
      };
      look();
    });
    return { src, showStart };
  };
  const openRead = () => { const ep = items[active]?.ep; if (!ep) return; setSheet({ kind: "read" }); wantTx(ep, cur.current?.dataset.ep === ep.id ? cur.current.currentTime : 0); };

  // Podster Live News Radio: one station for everyone (server/newsStation.ts). The server says which
  // bulletin is on air and since when; this plays that one from the point it has reached, so every
  // phone hears the same moment. Stop and Listen live again rejoins wherever the station is now.
  const radioItem = (ep: PodEpisode, why: string, live: { startsAt: number; secs: number }): Item => {
    const show: PodShow = { id: ep.showId, name: ep.show, author: ep.author, art: ep.art, genre: "news", appleGenre: "", link: ep.link, episodes: 0, explicit: ep.explicit, latest: ep.date };
    return { key: `nr-${ep.id}-${live.startsAt}`, show, why, ep, state: "ready", live };
  };
  /** The station's clock (the server's), from this phone's. */
  const liveClock = () => Date.now() + (radio.current?.offset ?? 0);
  /** Where in this bulletin the station is now, in seconds (0 if it hasn't started yet). */
  const liveAt = (live: { startsAt: number; secs: number }) => Math.max(0, Math.min(live.secs - 2, (liveClock() - live.startsAt) / 1000));
  const liveOf = (epId: string) => itemsRef.current.find((x) => x.live && x.ep?.id === epId)?.live ?? null;
  type StationSlot = { ep: PodEpisode; startsAt: number; secs: number };
  const fetchStation = async (): Promise<{ slots: StationSlot[]; offset: number }> => {
    const t0 = Date.now();
    const b = await api(`/api/earshot/now/station`);
    const t1 = Date.now();
    return { slots: Array.isArray(b?.slots) ? b.slots.filter((x: any) => x?.ep?.id && Number.isFinite(x.startsAt) && x.secs > 0) : [], offset: Number(b?.now) ? Number(b.now) - (t0 + t1) / 2 : 0 };
  };
  const slotItems = (slots: StationSlot[], now: number) => slots.map((x) => radioItem(x.ep, x.startsAt <= now ? `${NEWS_RADIO_NAME} · On air` : `Up next · ${NEWS_RADIO_NAME}`, { startsAt: x.startsAt, secs: x.secs }));
  /** Tune in (or back in) to whatever is on air now. Just after a bulletin finished early (ads
   *  skipped), the next one starts from its beginning instead of replaying the end of that one. */
  const tuneIn = async (justFinished = "") => {
    try {
      const { slots, offset } = await fetchStation();
      if (!slots.length) { say("The news station is starting. Try again in a minute."); return; }
      radio.current = { offset, finished: justFinished };
      const now = Date.now() + offset;
      const list = justFinished && slots[0]?.ep.id === justFinished && slots[1] ? slots.slice(1) : slots;
      playList(slotItems(list, now), true, !!justFinished);
      // The same spot in the list as before (the top): start it here, since the list changing alone doesn't.
      setTimeout(() => {
        const it = itemsRef.current[activeRef.current];
        if (it?.live && (cur.current?.dataset.ep !== it.ep?.id || cur.current?.paused)) activate(activeRef.current, unlockedRef.current);
      }, 400);
    } catch (e: any) { say(e?.message || "News Radio didn't start. Try again."); }
  };
  const startNewsRadio = () => tuneIn();
  /** Off the air: the station stops and the feed goes back to podcasts. */
  const leaveStation = () => {
    pausePlayer(); radio.current = null;
    itemsRef.current = []; setItems([]); setActive(0); activeRef.current = 0; prevActive.current = -1;
    if (feedRef.current) feedRef.current.scrollTop = 0;
    extend(6);
  };
  // Keeps what's coming up current (a bulletin that just came out goes on next for everyone).
  useEffect(() => {
    const t = setInterval(async () => {
      if (!radio.current) return;
      // Picking something else turns the station off.
      if (!itemsRef.current[activeRef.current]?.live) { radio.current = null; return; }
      try {
        const { slots, offset } = await fetchStation();
        if (!radio.current || !slots.length) return;
        radio.current.offset = offset;
        const on = itemsRef.current[activeRef.current];
        const after = slots.filter((x) => x.startsAt > (on?.live?.startsAt ?? 0));
        if (!after.length) return;
        setItems((list) => { const keep = list.slice(0, activeRef.current + 1); return [...keep, ...slotItems(after, Date.now() + offset)]; });
      } catch { /* tries again next round */ }
    }, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A Pod Mode opened from the Podster home page plays back to back.
  const modeStarted = useRef(false);
  useEffect(() => {
    if (!playMode || modeStarted.current) return;
    modeStarted.current = true;
    if (playMode.id === "__drive") { setSheet({ kind: "drive" }); return; }
    if (playMode.id === NEWS_RADIO_ID) { void startNewsRadio(); return; }
    const m = esRef.current.modes.find((x) => x.id === playMode.id);
    if (!m?.episodes.length) return;
    const mix = <T,>(l: T[]) => { const x = l.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
    const order = playMode.order ?? (playMode.shuffle ? "shuffle" : "in");
    if (order === "shuffle") playSaved(mix(m.episodes), 0, m.name);
    else if (order === "shows") {
      // Shuffle the shows, but each show's episodes play in the order they're listed.
      const groups = new Map<string, SavedEpisode[]>();
      for (const ep of m.episodes) groups.set(ep.showId, [...(groups.get(ep.showId) ?? []), ep]);
      playSaved(mix(Array.from(groups.values())).flat(), 0, m.name);
    } else playSaved(m.episodes, Math.min(playMode.index, m.episodes.length - 1), m.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playMode]);

  // A shared link opens its episode first (it plays on the first tap, as browsers require).
  const started = useRef(false);
  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    // Picked from a show's list: the episodes after it in that list play next, in order (a series
    // goes episode 1, 2, 3…), before the feed's own picks.
    const after = (start.next ?? []).filter((e) => e.id !== start.episodeId && e.audio).slice(0, 40);
    const put = (show: PodShow, ep: PodEpisode, why: string) => {
      const queued: Item[] = after.map((e) => ({ key: `start-next-${e.id}`, show, why: `Up next · ${show.name}`, ep: e, state: "ready" as const }));
      const taken = new Set([ep.id, ...after.map((e) => e.id)]);
      setItems((list) => [{ key: `start-${ep.id}`, show, why, ep, state: "ready" }, ...queued, ...list.filter((x) => !(x.ep && taken.has(x.ep.id)) && x.key !== `start-${ep.id}` && !x.key.startsWith("start-next-"))]);
      if (feedRef.current) feedRef.current.scrollTop = 0;
    };
    // The episode that was tapped goes first straight away, before the feed's own first pick can
    // start playing (a brand-new news episode may not be in the show's saved list yet either).
    const given = start.ep && start.ep.id === start.episodeId && start.ep.audio ? start.ep : null;
    const why = given ? "You picked this" : "Shared with you";
    if (given) put({ id: given.showId, name: given.show, author: given.author || "", art: given.art, genre: "", appleGenre: "", link: "", episodes: 0, explicit: given.explicit, latest: given.date }, given, why);
    loadEpisodes(start.showId).then(({ show, episodes }) => {
      const ep = episodes.find((e) => e.id === start.episodeId) ?? (given ? null : episodes[0]);
      // The show's full details once they're here (the same episode stays put).
      if (show && ep) put(show, given ? { ...ep, ...given } : ep, why);
      else if (show && given) setItems((list) => list.map((x) => (x.key === `start-${given.id}` ? { ...x, show } : x)));
    }).catch(() => {});
  }, [start, loadEpisodes]);

  // Podster fills the whole screen, top to bottom edge, like its home page (fixed to all four sides:
  // 100dvh came out 62 px short on the iPhone home screen, leaving a gap under the bottom bars).
  // Podscroll used to fill exactly the visible screen (100dvh). It used to size itself to the whole screen on
  // the iPhone home screen, which ran past what iOS shows and hid the bottom of every tab there.
  // iPhone home screen: iOS only paints the page in the top part of the screen and fills the strip
  // below it (about the clock bar's height) with the page's color. So that color follows the cover:
  // its average, darkened like the bottom of the card, from a tiny copy the server hands over.
  const toneArt = [items[active]?.ep?.art, items[active]?.show.art].find((a) => a && /mzstatic\.com/.test(a)) || "";
  useEffect(() => {
    if (!standalone || !mediaUrl || !visible) return;
    const root = document.documentElement.style;
    const meta = document.querySelector('meta[name="theme-color"]');
    const paint = (c: string) => { root.background = c; meta?.setAttribute("content", c); };
    const pageTab = !(tab === "foryou" || tab === "following");
    if (pageTab || !toneArt) { paint(pageTab && day ? "#ffffff" : pageTab && onHome ? (tab === "social" ? "#000000" : "#0f0f0f") : "#120e14"); return; }
    let live = true;
    void artTone(mediaUrl(`/api/earshot/art?u=${encodeURIComponent(toneArt)}`)).then((c) => { if (live && c) paint(c); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standalone, toneArt, tab, day, visible]);
  // Hidden behind the home page: the episodes loaded ahead stop downloading, so the home page's
  // covers and lists get the phone's connection (only what's playing keeps loading).
  useEffect(() => {
    if (visible) { players.current.forEach((a) => { if (a.getAttribute("src")) a.preload = "auto"; }); return; }
    players.current.forEach((a) => {
      if (a === cur.current && !a.paused) return;
      a.preload = "none";
      if (a !== cur.current && a.getAttribute("src") && a.readyState < 3) { try { a.pause(); a.removeAttribute("src"); a.load(); delete a.dataset.ep; delete a.dataset.sid; delete a.dataset.clean; } catch { /* fine */ } }
    });
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another Podster player started (an audiobook, the radio): this one pauses.
  useEffect(() => onOtherSound("pod", () => cur.current?.pause()), []);
  // What's playing, for the mini bar on Podster's other pages, and a way to pause it from there.
  const nowEp = items[active]?.ep, nowShow = items[active]?.show;
  useEffect(() => {
    const started = playing || (!!cur.current && cur.current.dataset.ep === nowEp?.id && cur.current.currentTime > 0);
    onNowPlaying?.(nowEp && nowShow && started ? { title: nowEp.title, show: nowShow.name, art: nowEp.art || nowShow.art, playing, live: !!items[active]?.live } : null);
  }, [nowEp?.id, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  if (control) control.current = { toggle: () => toggle(), pause: () => cur.current?.pause() };
  // Once per visit from the home screen: the screen's real measurements, to the server log.
  const shellRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!standalone || (navigator as Navigator & { standalone?: boolean }).standalone !== true) return;
    const t = setTimeout(() => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0";
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe); const safe = [parseFloat(cs.paddingTop), parseFloat(cs.paddingBottom)]; probe.remove();
      const rect = (el: Element | null) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
      const at = (y: number) => { const el = document.elementFromPoint(innerWidth / 2, y) as HTMLElement | null; return el ? `${el.tagName.toLowerCase()} ${String(el.className || "").slice(0, 80)}` : null; };
      api("/api/earshot/screen", { method: "POST", body: {
        v: 1, ua: navigator.userAgent.slice(0, 160), inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight], screen: [screen.width, screen.height],
        vv: visualViewport ? [Math.round(visualViewport.height), Math.round(visualViewport.offsetTop)] : null, doc: document.documentElement.clientHeight, body: document.body.clientHeight,
        safe, shell: rect(shellRef.current), feed: rect(feedRef.current),
        card: rect(document.querySelector(`article[data-i="${activeRef.current}"]`)), bottom: at(innerHeight - 3), dpr: devicePixelRatio,
      } }).catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standalone]);
  const chooseSleep = (v: number | "end" | null) => { setSleepAt(v); say(v === null ? "Sleep timer off." : v === "end" ? "Stopping at the end of this episode." : `Stopping in ${Math.round((v - Date.now()) / 60000)} minutes.`); };
  // The 1× button on the Podscroll player steps through the speeds, as in Apple Podcasts.
  const cycleSpeed = () => {
    const at = (SPEEDS as readonly number[]).indexOf(es.settings.speed);
    const next = SPEEDS[(at + 1) % SPEEDS.length];
    update((e) => ({ ...e, settings: { ...e.settings, speed: next } }));
  };

  // ---------------- layout ----------------
  // In a hub on a phone the feed fits between where it starts and the bottom bar, so all of it shows: the cover, the
  // words, the progress and the buttons down the side (the owner, Dec 26, 2026: "I can't see the whole podcast"). It
  // used to be 84% of the screen wherever it started, so on a phone its bottom sat behind the bar.
  const [fitH, setFitH] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (standalone || full) { setFitH(null); return; }
    const measure = () => {
      const el = shellRef.current;
      // The bar at the bottom of a hub: any look's, and the plain floating one, which has no look name on it.
      const bar = document.querySelector<HTMLElement>('[data-phone-bar], nav[data-duo-chrome][data-testid$="tab-bar"]');
      if (!el || !bar || getComputedStyle(bar).display === "none") { setFitH(null); return; }
      if (!el.getClientRects().length) return; // hidden for now: measured when it shows
      // Where the feed starts on its page, with the page scrolled to its top.
      let top = el.getBoundingClientRect().top + window.scrollY;
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) top += n.scrollTop;
      const room = Math.round(bar.getBoundingClientRect().top - top - 12);
      setFitH(room >= 380 ? room : 380);
    };
    measure();
    const again = window.setTimeout(measure, 400);
    window.addEventListener("resize", measure);
    return () => { window.clearTimeout(again); window.removeEventListener("resize", measure); };
    // Measured again when the feed is shown: while it's hidden it has no place on the page.
  }, [standalone, full, tab, visible]);
  const shell = standalone ? "fixed inset-0" : full ? "fixed inset-0 z-[60]" : fitH ? "relative rounded-3xl" : "relative h-[min(84dvh,880px)] min-h-[560px] rounded-3xl";
  const TAB_NAMES: Record<Tab, string> = { foryou: "For You", following: "Following", openmic: "Open Mic", social: "Social", explore: "Explore", library: "Library" };
  const allTabs: [Tab, string][] = student ? [["foryou", "For You"], ["following", "Following"], ["explore", "Explore"], ["library", "Library"]] : [["foryou", "For You"], ["following", "Following"], ["openmic", "Open Mic"], ["social", "Social"], ["explore", "Explore"], ["library", "Library"]];
  const tabs: [Tab, string][] = !onHome ? allTabs : tab === "foryou" || tab === "following" ? [["foryou", "For You"], ["following", "Following"]] : [[tab, TAB_NAMES[tab]]];
  const spots = tab === "library" || tab === "explore" ? readSpots() : {};

  // On Podscroll the frame covers the whole screen, under the status bar and home indicator, so the
  // cover art fills it edge to edge. What sits on top steps clear of those itself: the tab bar, the
  // other tabs (pad), the notices and the sheets.
  // Room for the iPhone's notch and home bar. With the mini player showing, the mini player takes the
  // home bar's room itself (counting it twice left a gap between the page's bottom bar and it).
  // Full screen covers the whole phone, the strip behind the clock too, so it keeps clear of the clock and battery
  // like the home-screen app does (the owner, Dec 27, 2026: the top buttons sat under the clock).
  const edge = !!standalone || full;
  const pad = (n: ReactNode) => edge ? <div className={`box-border h-full pt-[var(--sat,env(safe-area-inset-top,0px))] ${mini || tab === "social" ? "" : "pb-[env(safe-area-inset-bottom,0px)]"}`} style={{ ["--ps-safe-b" as string]: mini ? "0px" : "env(safe-area-inset-bottom, 0px)" }}>{n}</div> : n;
  // Social, Explore and Library are white pages; the player and its sheets stay dark.
  const page = tab === "openmic" || tab === "social" || tab === "explore" || tab === "library";
  const light = page && day;
  // What's playing stays reachable from the other tabs: a mini player along the bottom.
  const nowItem = items[active];
  const mini = page && !previews && !!nowItem?.ep && cur.current?.dataset.ep === nowItem.ep.id && (playing || time > 0);
  // On the iPhone home screen the app is drawn a clock-bar short of the bottom edge and iOS fills
  // the strip below with the page's own color: so that color is whatever the bottom of the screen
  // shows (the now-playing bar's color while it's there), and the strip looks like part of it.
  useEffect(() => {
    if (!standalone || !visible || !page) return;
    const c = mini ? (day ? "#ffffff" : "#141015") : day ? "#ffffff" : tab === "social" ? "#000000" : site ? "#0f0f0f" : "#120e14";
    document.documentElement.style.background = c;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c);
  });
  const miniPad = mini ? (standalone ? "pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))]" : "pb-14") : "";
  // Podster: Open Mic, Social and Library opened from the site's home page wear the site's look
  // (its top bar, type and white or near-black page) instead of the player's own.
  const site = !!onHome && page;
  const siteFont = site ? { fontFamily: "Roboto, Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" } : undefined;
  const lit = (n: ReactNode) => day
    ? <div className={`ps-light h-full ${miniPad}`} style={siteFont}><style>{LIGHT_CSS}</style>{pad(n)}</div>
    : <div className={`h-full ${site ? "bg-[#0f0f0f]" : "bg-[#120e14]"} ${miniPad}`} style={siteFont}>{pad(n)}</div>;
  const chip = light ? "bg-black/[.05] text-[#0f1419]" : "bg-black/45";
  const below = edge ? "top-[calc(4rem+var(--sat,env(safe-area-inset-top,0px)))]" : "top-16";
  return <div ref={shellRef} style={!standalone && !full && fitH ? { height: fitH } : undefined} className={`${shell} flex flex-col overflow-hidden ${light ? "bg-white" : standalone && !page ? "bg-transparent" : site ? "bg-[#0f0f0f]" : "bg-[#120e14]"} text-white ${edge ? "shadow-2xl" : "shadow-md"}`}>
    {site
      ? <header className={`absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 ${standalone ? "pt-[var(--sat,env(safe-area-inset-top,0px))]" : ""} ${light ? "bg-white text-[#0f0f0f]" : "bg-[#0f0f0f] text-[#f1f1f1]"}`} style={siteFont}>
        <div className="flex h-14 w-full items-center gap-2">
          <button type="button" onClick={onHome} className={`inline-flex h-10 flex-none items-center gap-1 rounded-full pl-2 pr-4 text-sm font-medium ${light ? "hover:bg-[#f2f2f2]" : "hover:bg-[#272727]"}`}><ChevronLeft size={20} />Home</button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{TAB_NAMES[tab]}</h1>
          {tab !== "social" && <>
            <button type="button" aria-label="Fit my drive" title="Fit my drive" onClick={() => setSheet({ kind: "drive" })} className={`grid h-10 w-10 flex-none place-items-center rounded-full ${light ? "hover:bg-[#f2f2f2]" : "hover:bg-[#272727]"}`}><Car size={19} /></button>
            <button type="button" aria-label="Settings" onClick={() => setSheet({ kind: "settings" })} className={`grid h-10 w-10 flex-none place-items-center rounded-full ${light ? "hover:bg-[#f2f2f2]" : "hover:bg-[#272727]"}`}><Settings2 size={19} /></button>
          </>}
        </div>
      </header>
      : <header className={`absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 ${edge ? "pt-[calc(var(--sat,env(safe-area-inset-top,0px))+0.5rem)]" : "pt-3"}`}>
      <div className="flex min-w-0 items-center gap-2">
      {onHome && <button type="button" aria-label="Back to home" onClick={onHome} className={`grid h-8 w-8 flex-none place-items-center rounded-full ${chip} backdrop-blur ${light ? "" : "text-white"}`}><ChevronLeft size={18} /></button>}
      {genreMode && tab === "foryou"
        ? <span className="flex items-center gap-2 rounded-full bg-black/55 py-1.5 pl-3 pr-1.5 text-sm font-bold backdrop-blur">{GENRE[genreMode]?.name}<button type="button" aria-label="Back to For You" onClick={() => setGenreMode(null)} className="grid h-7 w-7 place-items-center rounded-full bg-white/15"><X size={14} /></button></span>
        : <nav className={`flex min-w-0 gap-1 overflow-x-auto rounded-full ${chip} p-1 backdrop-blur [scrollbar-width:none]`} aria-label="Sections">
          {tabs.map(([t, label]) => <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t} className={`flex-none rounded-full px-3 py-1 text-[13px] font-semibold ${tab === t ? (light ? "bg-[#0f1419] text-white" : "bg-white text-[#120e14]") : light ? "text-[#536471]" : "text-white/75"}`}>{label}</button>)}
        </nav>}
      </div>
      <div className="flex flex-none gap-1.5">
        {!student && <LiveChip live={live} light={light} onClick={() => setTab("openmic")} />}
        {sleepAt !== null && <span className={`flex items-center gap-1 rounded-full ${chip} px-2.5 text-xs font-bold backdrop-blur`}><Moon size={14} />{sleepAt === "end" ? "End" : `${Math.max(1, Math.ceil(((sleepAt as number) - Date.now()) / 60000))}m`}</span>}
        {tab !== "social" && <>
          <button type="button" aria-label="Fit my drive" title="Fit my drive" onClick={() => setSheet({ kind: "drive" })} className={`grid h-8 w-8 place-items-center rounded-full ${chip} backdrop-blur`}><Car size={16} /></button>
          <button type="button" aria-label="Settings" onClick={() => setSheet({ kind: "settings" })} className={`grid h-8 w-8 place-items-center rounded-full ${chip} backdrop-blur`}><Settings2 size={16} /></button>
        </>}
        {!standalone && <button type="button" aria-label={full ? "Exit full screen" : "Full screen"} onClick={() => setFull((f) => !f)} className={`grid h-8 w-8 place-items-center rounded-full ${chip} backdrop-blur`}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>}
      </div>
    </header>}

    {(tab === "foryou" || tab === "following") && <div ref={feedRef} tabIndex={-1}
      onKeyDown={(e) => { if (onAir) { if (e.key === " ") { e.preventDefault(); toggle(); } return; } if (e.key === "ArrowDown") { e.preventDefault(); goTo(active + 1); } else if (e.key === "ArrowUp") { e.preventDefault(); goTo(active - 1); } else if (e.key === " ") { e.preventDefault(); toggle(); } }}
      className={`h-full snap-y snap-mandatory overscroll-contain [scrollbar-width:none] focus:outline-none ${onAir ? "touch-none overflow-hidden" : "overflow-y-scroll"}`}>
      {!items.length && <FeedEmpty tab={tab} error={loadError} state={loadState} hasFollows={es.follows.length > 0} onExplore={() => (onHome ? onHome() : setTab("explore"))} onRetry={() => { episodesCache.current.clear(); setRetry((r) => r + 1); }} />}
      {items.map((it, i) => <Card key={it.key} slim={!edge} i={i} item={it} active={i === active} playing={playing && i === active} time={i === active ? time : 0} dur={i === active ? dur : it.ep?.secs ?? 0}
        counts={it.ep ? counts[it.ep.id] : undefined} commentsOn={commentsOn} following={it.mic ? it.mic.followed : isFollowing(it.show.id)} saved={!!it.ep && (es.saved.some((x) => x.id === it.ep!.id) || es.modes.some((m) => m.episodes.some((x) => x.id === it.ep!.id)))} notes={es.settings.notes} full={es.settings.fullCover} unlocked={unlocked}
        apple={!!standalone} chapters={(i === active && txFor(it.ep)?.chapters) || NONE_CHAPTERS} lines={(i === active && txFor(it.ep)?.segments) || NONE_LINES} speed={es.settings.speed} onSpeed={cycleSpeed} sleepOn={sleepAt !== null} onSleep={() => setSheet({ kind: "sleep" })}
        ad={i === active ? adOffer : null} onSkipAd={takeOffer} onNotAd={refuseOffer} onTapStart={unlock}
        adMarks={i === active && adsOn ? activeAds : []} marking={i === active && !!marking} onMark={thatsAnAd}
        onToggle={toggle} onSeek={(t) => seekTo(t, true)} onBack={() => seekBy(-15)} onFwd={() => seekBy(30)} onRead={openRead}
        onAsk={() => it.ep && openAsk(it.ep)} onCatchUp={i === active && it.ep && catchUpWorthIt(time, lastHeardAt.current.get(it.ep.id)) ? () => it.ep && void openCatchUp(it.ep) : undefined}
        onLike={() => it.ep && toggleLike(it.ep, it.show.genre)} onDoubleLike={() => it.ep && !counts[it.ep.id]?.liked && toggleLike(it.ep, it.show.genre)}
        onSave={() => it.ep && setSheet({ kind: "addto", ep: it.ep, genre: it.show.genre })} onShare={() => it.ep && setSheet({ kind: "share", ep: it.ep, genre: it.show.genre, show: it.show })} onFollow={() => (it.mic ? followCreator(it) : toggleFollow(it.show))}
        onComments={() => it.ep && setSheet({ kind: "comments", ep: it.ep })} onShow={() => { if (it.mic) return openCreator(it.mic.handle); setSheet({ kind: "show", show: it.show }); signal(it.show.genre, "open"); }}
        onProfile={() => { if (it.mic) return openCreator(it.mic.handle); setSheet({ kind: "show", show: it.show }); signal(it.show.genre, "open"); }}
        onInfo={() => { setSheet({ kind: "info", show: it.show }); signal(it.show.genre, "open"); }} onNext={() => goTo(i + 1)} />)}
    </div>}

    {onAir && tab === "foryou" && items[active]?.ep && <LiveNews ep={items[active].ep!} next={items.slice(active + 1).map((x) => x.ep).filter((x): x is PodEpisode => !!x)} playing={playing} unlocked={unlocked}
      onToggle={() => { if (playing) pausePlayer(); else { unlock(); void tuneIn(); } }}
      onMinimize={() => { if (onHome) onHome(); else setTab("explore"); }}
      onLeave={() => { leaveStation(); if (onHome) onHome(); else setTab("explore"); }} />}
    {netWait && activeEp && cur.current?.dataset.ep === activeEp.id && <div className={`pointer-events-none absolute inset-x-3 ${below} z-[27] flex justify-center`} data-testid="pod-net-wait"><div role="status" aria-live="polite" className="flex items-center gap-2 rounded-full bg-black/65 px-3.5 py-1.5 text-[13px] font-medium text-white ring-1 ring-white/10 backdrop-blur-xl"><Loader2 size={13} className="animate-spin" />{netWait === "offline" ? "Waiting for a signal… it'll pick up right where it stopped." : "Buffering…"}</div></div>}
    {holding && activeEp?.id === holding && <div className={`pointer-events-none absolute inset-x-3 ${below} z-[26] flex justify-center`}><div role="status" className="flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-1.5 text-[13px] font-medium text-white ring-1 ring-white/10 backdrop-blur-xl"><Loader2 size={13} className="animate-spin" />Skipping the ads at the start…</div></div>}
    {tapAd && activeEp && tapAd.ep.id === activeEp.id && <div className={`pointer-events-none absolute inset-x-3 ${below} z-[26] flex justify-center`}>
      <div key={tapAd.n} role="status" className="pointer-events-auto relative flex max-w-full items-center gap-1.5 overflow-hidden rounded-full bg-[#ffd23f] py-1.5 pl-3.5 pr-1.5 text-[13px] font-semibold text-[#120e14] shadow-xl" data-testid="tap-ad-toast">
        <SkipForward size={14} className="flex-none" />
        <span className="min-w-0 truncate">Ad skipped · {clock(tapAd.s)}–{clock(tapAd.e)}</span>
        <button type="button" onClick={thatsAnAd} aria-label="Still an ad: skip 30 more seconds" className="flex-none rounded-full bg-black/10 px-2.5 py-1 text-xs font-bold hover:bg-black/20">+30s</button>
        <button type="button" onClick={editTap} className="flex-none rounded-full bg-black/10 px-2.5 py-1 text-xs font-bold hover:bg-black/20">Edit</button>
        <button type="button" onClick={undoTap} className="flex-none rounded-full bg-[#120e14] px-2.5 py-1 text-xs font-bold text-white">Undo</button>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-black/30" style={{ animation: "esDrain 8s linear forwards" }} />
      </div>
    </div>}
    {skipped && <div className={`pointer-events-none absolute inset-x-3 ${below} z-[25] flex justify-center`}>
      <style>{"@keyframes esPill{from{opacity:0;transform:translateY(-8px) scale(.96)}to{opacity:1;transform:none}}@keyframes esDrain{from{transform:scaleX(1)}to{transform:scaleX(0)}}"}</style>
      <div key={skipped.ad.key} role="status" className="pointer-events-auto relative flex max-w-full items-center gap-2.5 overflow-hidden rounded-full bg-black/45 py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium text-white shadow-lg ring-1 ring-white/10 backdrop-blur-xl" style={{ animation: "esPill .35s cubic-bezier(.2,.8,.2,1)" }}>
        <SkipForward size={13} className="flex-none opacity-70" />
        <span className="min-w-0 truncate">Ad skipped{skipped.ad.label && !/^(ad break|pre-roll)$/i.test(skipped.ad.label) ? ` · ${skipped.ad.label}` : ""}<span className="text-white/55"> · {clock(skipped.ad.e - skipped.ad.s)} back</span></span>
        <button type="button" onClick={undoSkip} className="flex-none rounded-full bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25">Undo</button>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-white/40" style={{ animation: "esDrain 6s linear forwards" }} />
      </div>
    </div>}

    {marking && activeEp && marking.epId === activeEp.id && <div role="status" className={`absolute inset-x-3 ${below} z-[26] mx-auto flex max-w-md flex-col gap-2 rounded-2xl bg-[#ffd23f] p-3 text-[#120e14] shadow-xl`}>
      <div className="flex items-center justify-between gap-2 text-sm font-semibold"><span className="flex items-center gap-1.5"><Megaphone size={16} />Marking an ad · from {clock(marking.s)}</span>
        <span className="flex gap-1"><button type="button" aria-label="Ad started 5 seconds earlier" onClick={() => setMarking((m) => (m ? { ...m, s: Math.max(0, m.s - 5) } : m))} className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-semibold">−5s</button><button type="button" aria-label="Ad started 5 seconds later" onClick={() => setMarking((m) => (m ? { ...m, s: m.s + 5 } : m))} className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-semibold">+5s</button></span></div>
      <p className="text-xs font-semibold">Listen (or jump ahead) until the show comes back, then tap “Ad's over”.</p>
      <div className="flex gap-2"><button type="button" onClick={() => seekBy(15)} className="flex-1 rounded-full bg-black/10 py-2 text-xs font-semibold">Jump 15s</button><button type="button" onClick={endMark} className="flex-1 rounded-full bg-[#120e14] py-2 text-xs font-semibold text-white">Ad's over</button><button type="button" onClick={() => setMarking(null)} className="rounded-full bg-black/10 px-3 py-2 text-xs font-semibold">Cancel</button></div>
    </div>}

    {tab === "explore" && lit(<Explore api={api} ex={ex} student={student} pools={pools.current} poolTick={poolTick} spots={spots} onPlayEpisode={playNow} onPreviews={setPreviews} onPlayEpisodes={playEpisodes} onSaveTopic={saveTopic}
      onGenre={(g) => { setGenreMode(g); setTab("foryou"); }} onShow={(show) => setSheet({ kind: "show", show })} onEpisode={playNow}
      onResume={(id, s) => loadEpisodes(s.showId).then(({ show, episodes }) => { const ep = episodes.find((e) => e.id === id); if (show && ep) playNow(show, ep); else say("That episode isn't available anymore."); }).catch((e) => say(e.message))} />)}
    {tab === "explore" && previews && <Previews picks={previews} source={previewSource} episodes={(id) => loadEpisodes(id).then((b) => b.episodes)} onClose={() => setPreviews(null)} onPlay={(s, e, at) => { setPreviews(null); playNow(s, e, at); }} onShow={(show) => setSheet({ kind: "show", show })} onHush={() => players.current.forEach((a) => a.pause())} />}
    {tab === "openmic" && !student && lit(<OpenMic api={api} say={say} creator={creator} live={live} onCreate={() => create("create")} onStudio={() => create("studio")} onJoinLive={joinLive} onPerson={openCreator}
      night={!day} onPlay={(show, ep, at) => { sourceOf.current.set(ep.id, "openmic"); playNow(show, ep, at); }} />)}
    {tab === "social" && !student && <div className={`h-full ${miniPad}`}>{pad(<SocialApp api={api} say={say} night={!day} theme={theme} onThemeChange={setTheme} onSignIn={socialSignIn} onHush={() => players.current.forEach((a) => a.pause())} onCreate={() => create("create")} openPerson={socialPerson} onPersonOpened={() => setSocialPerson(null)}
      onPlay={(show, ep, at) => { if (OWN_EPISODE.test(ep.id) && !sourceOf.current.has(ep.id)) sourceOf.current.set(ep.id, "social"); playNow(show, ep, at); }} />)}</div>}
    {tab === "library" && lit(<Library es={es} update={update} onEditInterests={onEditInterests} onMode={(m) => setSheet({ kind: "mode", id: m.id })} onPlayDownloads={(list, i) => playSaved(list, i, "Downloaded")} say={say} onOpen={(s) => loadEpisodes(s.showId).then(({ show, episodes }) => { const ep = episodes.find((e) => e.id === s.id); if (show && ep) playNow(show, ep); else say("That episode isn't available anymore."); }).catch((e) => say(e.message))} />)}

    {mini && nowItem?.ep && <MiniPlayer ep={nowItem.ep} art={nowItem.ep.art || nowItem.show.art} playing={playing} pct={dur ? (time / dur) * 100 : 0} light={day} standalone={!!standalone}
      onOpen={() => setTab(lastFeed.current)} onToggle={toggle} />}

    <div className={day ? "ps-light contents" : "contents"}>{day && <style>{LIGHT_CSS + LIGHT_SHEETS_CSS}</style>}
    {sheet?.kind === "comments" && <Comments ep={sheet.ep} now={cur.current?.dataset.ep === sheet.ep.id ? cur.current.currentTime : null} onJump={(t) => { setSheet(null); unlock(); seekTo(t); if (cur.current?.paused) toggle(); }} api={api} say={say} nickname={nickname} setNickname={setNickname} onClose={() => setSheet(null)} onPosted={() => { timed.reload(); setCounts((c) => ({ ...c, [sheet.ep.id]: { ...(c[sheet.ep.id] ?? { likes: 0, comments: 0, shares: 0, liked: false }), comments: (c[sheet.ep.id]?.comments ?? 0) + 1 } })); const it = items.find((x) => x.ep?.id === sheet.ep.id); if (it) signal(it.show.genre, "comment"); }} />}
    {sheet?.kind === "show" && <ShowPage show={sheet.show} load={loadArchive} hideTeasers={es.settings.hideTeasers} following={isFollowing(sheet.show.id)} adFree={es.adFree.includes(sheet.show.id)} onAdFree={(on) => update((e) => ({ ...e, adFree: on ? [sheet.show.id, ...e.adFree.filter((x) => x !== sheet.show.id)].slice(0, 300) : e.adFree.filter((x) => x !== sheet.show.id) }))} onFollow={toggleFollow} onPlayFrom={playFrom} onClose={() => setSheet(null)} onGenre={(g) => { setSheet(null); setGenreMode(g); setTab("foryou"); }} spots={readSpots()} onAddTo={(ep) => setSheet({ kind: "addto", ep, genre: sheet.show.genre })}
      nowId={activeEp?.id} nowPlaying={playing} heard={es.heard} onNowPlaying={() => setSheet(null)} />}
    {sheet?.kind === "info" && <InfoSheet show={sheet.show} api={api} ex={ex} onClose={() => setSheet(null)} onShow={(show) => setSheet({ kind: "show", show })} onEpisodes={() => setSheet({ kind: "show", show: sheet.show })} />}
    {sheet?.kind === "share" && <ShareSheet api={api} say={say} ep={sheet.ep} social={!student} onLink={() => share(sheet.ep, sheet.genre, sheet.show)} onClose={() => setSheet(null)}
      onClip={(window as any).__PODPLUS__ !== true && cur.current?.dataset.ep === sheet.ep.id ? () => setSheet({ kind: "clip", ep: sheet.ep, time: cur.current?.currentTime ?? 0 }) : undefined} />}
    {sheet?.kind === "clip" && <ClipMaker api={api} say={say} ep={sheet.ep} time={sheet.time} lines={txFor(sheet.ep)?.segments ?? []} sid={cur.current?.dataset.ep === sheet.ep.id ? cur.current?.dataset.sid : undefined}
      onPreview={(s, e) => previewClip(s, e)} onClose={() => setSheet(null)} />}
    {sheet?.kind === "addto" && <AddToSheet es={es} ep={sheet.ep} saved={es.saved.some((x) => x.id === sheet.ep.id)} onSave={() => toggleSave(sheet.ep, sheet.genre)} update={update} say={say} onClose={() => setSheet(null)} toSaved={savedOf} />}
    {sheet?.kind === "mode" && (() => { const m = es.modes.find((x) => x.id === sheet.id); return m ? <ModeView mode={m} update={update} onPlay={(list, i) => playSaved(list, i, m.name)} onClose={() => setSheet(null)} /> : null; })()}
    {sheet?.kind === "settings" && <SettingsSheet es={es} student={student} update={update} onClose={() => setSheet(null)} sleepAt={sleepAt} setSleep={chooseSleep} apple={!!standalone} theme={theme}
      account={standalone && creator?.signIn ? { email: creator.email, onSignIn: () => { setSheet(null); setMaker("signin"); },
        onSignOut: () => { void api("/api/earshot/account/signout", { method: "POST" }).catch(() => {}); onSession?.(null); setSheet(null); setTimeout(reloadCreator, 300); say("Signed out."); } } : undefined} />}
    {sheet?.kind === "ask" && <AskSheet ep={sheet.ep} api={api} play={playSid(sheet.ep)} onJump={(t) => { unlock(); seekTo(t); if (cur.current?.paused) toggle(); }} onClose={() => setSheet(null)} />}
    {sheet?.kind === "catchup" && <CatchUpSheet ep={sheet.ep} api={api} upTo={sheet.upTo} play={playSid(sheet.ep)} earlier={sheet.earlier} onClose={() => setSheet(null)}
      onResume={() => { setSheet(null); unlock(); if (cur.current?.dataset.ep === sheet.ep.id) { if (cur.current.paused) toggle(); } else { const show: PodShow = { id: sheet.ep.showId, name: sheet.ep.show, author: sheet.ep.author, art: sheet.ep.art, genre: "culture", appleGenre: "", link: sheet.ep.link, episodes: 0, explicit: sheet.ep.explicit, latest: sheet.ep.date }; playNow(show, sheet.ep, sheet.upTo); } }} />}
    {sheet?.kind === "drive" && <DriveSheet es={es} speed={es.settings.speed} onClose={() => setSheet(null)} onPlay={(list, title) => { playSaved(list, 0, title); say(`${title}: ${list.length} episode${list.length === 1 ? "" : "s"}, back to back.`); }} />}
    {moment && sheet === null && <div className={`pointer-events-none absolute inset-x-3 ${standalone ? "bottom-[calc(13rem+env(safe-area-inset-bottom,0px))]" : "bottom-44"} z-[24] flex justify-center`}>
      <MomentBubble c={moment} onOpen={() => { const ep = items[active]?.ep; setMoment(null); if (ep) setSheet({ kind: "comments", ep }); }} onClose={() => { hiddenMoments.current.add(moment.id); setMoment(null); }} />
    </div>}
    {sheet?.kind === "sleep" && <SleepSheet sleepAt={sleepAt} onPick={(v) => { chooseSleep(v); setSheet(null); }} onClose={() => setSheet(null)} />}
    {draft && <MarkSheet draft={draft} shared={adsShared} onChange={setDraft} onPreview={(t) => { unlock(); seekTo(t); if (cur.current?.paused) toggle(); }} onSave={saveDraft} onClose={() => setDraft(null)} />}
    </div>
    {sheet?.kind === "read" && activeEp && <ReadAlong ep={activeEp} art={activeEp.art || items[active]?.show.art || ""} tx={txFor(activeEp)} time={time} dur={dur} playing={playing} onMarkRange={markFromLines}
      onSeek={(t) => { unlock(); seekTo(t); if (cur.current?.paused) toggle(); }} onToggle={toggle} onBack={() => seekBy(-15)} onFwd={() => seekBy(30)} onClose={() => setSheet(null)}
      onMore={() => { const x = txFor(activeEp); if (x) loadTx(activeEp, Math.max(-1, ...Array.from(x.chunks as Set<number>)) + 1); }} />}

    {/* Creating: sign in (Podster), a profile, the Create menu, a new episode, going live, Studio, a LivePod */}
    {socialAsk && <SignInSheet api={api} say={say} why="Sign in with your email to post photos and videos." onClose={() => { socialAsk(false); setSocialAsk(null); }}
      onDone={(token, email) => { onSession?.(token, email); say(`Signed in as ${email}.`); const done = socialAsk; setSocialAsk(null); setTimeout(() => { reloadCreator(); done(true); }, 400); }} />}
    {maker === "signin" && <SignInSheet api={api} say={say} why="Sign in with your email to publish episodes, go live and see your Studio." onClose={() => { afterSignIn.current = null; setMaker(null); }}
      onDone={(token, email) => { onSession?.(token, email); say(`Signed in as ${email}.`); const next = afterSignIn.current; afterSignIn.current = null; setMaker(null); setTimeout(() => { reloadCreator(); if (next) setMaker(next === "golive" || next === "upload" ? "create" : next); }, 350); }} />}
    {maker === "profile" && <ProfileEditor api={api} say={say} initial={creator?.profile ?? null} avatars={[]} onClose={() => setMaker(null)} onSaved={() => { reloadCreator(); const next = afterSignIn.current; afterSignIn.current = null; setMaker(next ?? null); }} />}
    {maker === "create" && <CreateSheet live={!!creator?.live} onClose={() => setMaker(null)} onEpisode={() => create("upload")} onLive={() => create("golive")} onStudio={() => create("studio")} />}
    {maker === "upload" && <UploadSheet api={api} say={say} onClose={() => setMaker(null)} onDone={() => { setMaker(null); micPool.current = []; setTab("openmic"); }} />}
    {maker === "golive" && <GoLiveSheet api={api} say={say} onClose={() => setMaker(null)} onStarted={(id, ticket) => { setMaker(null); pausePlayer(); setLiveRoom({ id, ticket }); reloadCreator(); }} />}
    {maker === "studio" && <Studio api={api} say={say} email={creator?.email ?? null} onClose={() => setMaker(null)} onCreate={() => setMaker("create")}
      onSignOut={creator?.signIn ? () => { void api("/api/earshot/account/signout", { method: "POST" }).catch(() => {}); onSession?.(null); setMaker(null); setTimeout(reloadCreator, 300); say("Signed out."); } : undefined} />}
    {liveRoom && <LiveRoom key={liveRoom.id} api={api} say={say} roomId={liveRoom.id} ticket={liveRoom.ticket} wsBase={liveBase || location.origin.replace(/^http/, "ws")}
      onClose={() => { setLiveRoom(null); reloadCreator(); api("/api/earshot/creators/live").then((b) => setLive(b.live || [])).catch(() => {}); }}
      onPerson={(h) => { setLiveRoom(null); openCreator(h); }} />}
  </div>;
}

function FeedEmpty({ tab, error, state, hasFollows, onExplore, onRetry }: { tab: Tab; error: string; state: "loading" | "ready" | "slow"; hasFollows: boolean; onExplore: () => void; onRetry: () => void }) {
  const retryBtn = <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-full px-5 font-semibold bg-white text-[#111013]">Try again</button>;
  if (tab === "foryou" && state === "ready" && !error) return <Centered><p className="text-lg font-semibold">Nothing to play yet</p><p className="max-w-xs text-sm text-white/60">Podcasts for your genres are still being gathered. Try again in a moment, or browse genres in Explore.</p>{retryBtn}<button type="button" onClick={onExplore} className="min-h-11 rounded-full bg-white/10 px-5 font-bold">Explore</button></Centered>;
  if (state === "slow" && !error) return <Centered><Loader2 className="animate-spin" size={36} style={{ color: ACCENT }} /><p className="text-sm font-bold text-white/70">Still tuning in… this is taking longer than usual.</p>{retryBtn}</Centered>;
  if (tab === "following" && !hasFollows) return <Centered><p className="text-xl font-semibold">Nothing here yet</p><p className="max-w-xs text-sm text-white/60">Tap the + on any podcast to follow it. New episodes from shows you follow show up here.</p><button type="button" onClick={onExplore} className="mt-2 min-h-11 rounded-full px-5 font-semibold bg-white text-[#111013]">Find shows</button></Centered>;
  if (error) return <Centered><p className="text-lg font-semibold">Couldn't load podcasts</p><p className="max-w-xs text-sm text-white/60">{error}</p>{retryBtn}</Centered>;
  return <Centered><Loader2 className="animate-spin" size={36} style={{ color: ACCENT }} /><p className="text-sm font-bold text-white/70">Tuning in to real podcasts…</p></Centered>;
}
const Centered = ({ children }: { children: ReactNode }) => <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">{children}</div>;

// ===========================================================================
// One card in the feed. A column: cover, then notes (which shrink first), then the details,
// so nothing can overlap however short the screen is.
// ===========================================================================
type CardProps = {
  /** The avatar: tapping it opens the show (or, for an Open Mic episode, its creator's profile). */
  onProfile: () => void;
  /** In a hub, not full screen: a slimmer card (the owner, Dec 27, 2026: "ugly and fat"). */
  slim?: boolean;
  i: number; item: Item; active: boolean; playing: boolean; time: number; dur: number; counts?: Counts; commentsOn: boolean; following: boolean; saved: boolean; notes: boolean; full: boolean; unlocked: boolean;
  ad: PlayAd | null; onSkipAd: () => void; onNotAd: () => void; onTapStart: () => void; onRead: () => void;
  /** Ask the episode, and (when worth it) Catch me up. */
  onAsk: () => void; onCatchUp?: () => void;
  adMarks: PlayAd[]; marking: boolean; onMark: () => void;
  /** Podscroll's Apple Podcasts-style card: edge-to-edge art, speed and sleep in the controls row. */
  apple: boolean; speed: number; onSpeed: () => void; sleepOn: boolean; onSleep: () => void;
  /** What the scrubber can show about a moment: chapter names and the transcript lines loaded so far. */
  chapters: Chapter[]; lines: TxSegment[];
  onToggle: () => void; onSeek: (t: number) => void; onBack: () => void; onFwd: () => void; onLike: () => void; onDoubleLike: () => void; onSave: () => void; onShare: () => void; onFollow: () => void; onComments: () => void; onShow: () => void; onInfo: () => void; onNext: () => void;
};
/** The cover's motion while playing: a slow pan and zoom across the art, a gentle breath, a light
 *  sweep now and then, and a glow that swells. All still for reduced motion and when paused. */
const COVER_MOTION = `@keyframes esDrift{0%{transform:scale(1.06) translate(0,0)}33%{transform:scale(1.2) translate(-4%,-3%)}66%{transform:scale(1.14) translate(3.5%,-1.5%)}100%{transform:scale(1.22) translate(-1.5%,3.5%)}}
@keyframes esBreathe{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}
@keyframes esSheen{0%,72%{transform:translateX(-130%) skewX(-18deg);opacity:0}78%{opacity:1}92%,100%{transform:translateX(230%) skewX(-18deg);opacity:0}}
@keyframes esGlow{0%,100%{opacity:.5;transform:scale(.94)}50%{opacity:.85;transform:scale(1.08)}}
@keyframes esSpin{to{transform:rotate(360deg) scale(1.4)}}
@media (prefers-reduced-motion:reduce){.es-m{animation:none!important}}`;
/** Podscroll's cover fades out at the bottom; where it doesn't reach the screen's edges (tablets,
 *  computers) it fades at the sides too, so it always melts into the art-colored backdrop. */
const APPLE_ART = `.ps-art{-webkit-mask-image:linear-gradient(180deg,#000 66%,transparent);mask-image:linear-gradient(180deg,#000 66%,transparent)}
@media (min-aspect-ratio:5/8){.ps-art{-webkit-mask-image:linear-gradient(180deg,#000 66%,transparent),linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);mask-image:linear-gradient(180deg,#000 66%,transparent),linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);-webkit-mask-composite:source-in;mask-composite:intersect}}`;
/** The cover: almost the whole width, plain, lit by its own colors, alive while it plays. */
function Cover({ art, alt, eager, playing, children }: { art: string; alt: string; eager: boolean; playing: boolean; children?: ReactNode }) {
  const big = hiRes(art, 1200);
  const run = (a: string) => (playing ? a : "none");
  // As big as the screen allows, and never so big that the words and buttons under it go past the card's bottom
  // (19rem: the space above it and everything below it).
  return <div className="relative aspect-square w-[min(calc(100vw-1.5rem),60svh,680px,calc(100cqh-19rem))] max-w-full">
    <style>{COVER_MOTION}</style>
    <img src={big} alt="" aria-hidden referrerPolicy="no-referrer" className="es-m pointer-events-none absolute inset-[4%] h-[92%] w-[92%] rounded-[28px] object-cover blur-[60px]" style={{ animation: run("esGlow 7s ease-in-out infinite"), opacity: playing ? undefined : 0.3, transition: "opacity 1s" }} />
    <div className="es-m relative h-full w-full" style={{ animation: run("esBreathe 6s ease-in-out infinite") }}>
      <div className={`relative h-full w-full overflow-hidden rounded-[22px] shadow-[0_40px_80px_-30px_rgba(0,0,0,.95)] transition-transform duration-700 ease-out ${playing ? "scale-100" : "scale-[.92]"}`}>
        <img src={big} onError={artFallback(art)} alt={alt} referrerPolicy="no-referrer" loading={eager ? "eager" : "lazy"} decoding="async" className="es-m h-full w-full bg-white/5 object-cover" style={{ animation: run("esDrift 36s ease-in-out infinite alternate"), transform: playing ? undefined : "scale(1.06)", transition: "transform 1.4s ease-out" }} />
        <span aria-hidden className="es-m pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" style={{ animation: run("esSheen 9s ease-in-out infinite"), opacity: 0 }} />
      </div>
    </div>
    {children}
  </div>;
}
/** On a For You card: this episode comes from Open Mic (made by someone on Podster). */
const MicTag = ({ newVoice }: { newVoice: boolean }) => <p className="mb-1.5 flex items-center gap-1.5">
  <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#111013]" style={{ background: "#ff8a3d" }}><Mic size={11} strokeWidth={2.5} />Open Mic</span>
  {newVoice && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider">New voice</span>}
</p>;
function Card(p: CardProps) {
  const { item, counts: c } = p; const ep = item.ep; const art = ep?.art || item.show.art;
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [scrubbing, setScrubbing] = useState(false);
  const lastTap = useRef(0); const tapT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTap = (e: ReactMouseEvent<HTMLButtonElement>) => {
    p.onTapStart();
    const now = Date.now(); const r = e.currentTarget.getBoundingClientRect();
    if (now - lastTap.current < 300) {
      if (tapT.current) clearTimeout(tapT.current); lastTap.current = 0;
      const id = now; setHearts((h) => [...h, { id, x: e.clientX - r.left, y: e.clientY - r.top }]); setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 800);
      p.onDoubleLike(); return;
    }
    lastTap.current = now; tapT.current = setTimeout(p.onToggle, 260);
  };
  const pct = p.dur ? Math.min(100, (p.time / p.dur) * 100) : 0;
  const overArt = <>
    {!p.playing && ep && (p.unlocked && p.active
      ? null
      : <span className="absolute bottom-[18%] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/50 px-4 py-2 text-sm font-medium backdrop-blur-md"><Play size={14} fill="currentColor" />Tap to listen</span>)}
    {item.state === "loading" && <span className="absolute inset-0 grid place-items-center bg-black/30"><Loader2 className="animate-spin" /></span>}
    {item.state === "none" && <span className="pointer-events-auto absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl bg-black/80 p-3 text-center text-sm">No playable episodes right now.<button type="button" onClick={p.onNext} className="mt-2 block w-full rounded-full bg-white/15 py-1.5 font-bold">Next podcast</button></span>}
  </>;
  const rail = (tight: boolean) => <>
    <Avatar item={item} following={p.following} onProfile={p.onProfile} onFollow={p.onFollow} className={tight ? "mb-2.5" : "mb-1.5"} />
    <Act label="Like" n={c?.likes} on={!!c?.liked} onClick={p.onLike} disabled={!ep}><Heart size={26} strokeWidth={1.5} className={c?.liked ? "fill-rose-500 text-rose-500" : ""} /></Act>
    {p.commentsOn && <Act label="Comments" n={c?.comments} onClick={p.onComments} disabled={!ep}><MessageCircle size={25} strokeWidth={1.5} /></Act>}
    <Act label="Episodes" onClick={p.onShow}><ListVideo size={25} strokeWidth={1.5} /></Act>
    <Act label={p.saved ? "Saved" : "Save"} on={p.saved} onClick={p.onSave} disabled={!ep}><Bookmark size={25} strokeWidth={1.5} className={p.saved ? "fill-current" : ""} /></Act>
    <Act label="Share" n={c?.shares} onClick={p.onShare} disabled={!ep}><Share2 size={24} strokeWidth={1.5} /></Act>
    {!item.mic && <Act label="About this podcast" onClick={p.onInfo}><Info size={25} strokeWidth={1.5} /></Act>}
  </>;

  if (p.apple) {
    const when = ep?.date && Number.isFinite(Date.parse(ep.date)) ? new Date(ep.date).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(new Date(ep.date).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }) : "";
    const meta = [when, ep ? durationWords(ep.secs) : ""].filter(Boolean).join(" · ");
    return <article data-i={p.i} className="relative h-full snap-start overflow-hidden [scroll-snap-stop:always]" aria-label={ep ? `${ep.title}, ${item.show.name}` : item.show.name}>
      <style>{APPLE_ART}</style>
      <style>{COVER_MOTION}</style>
      {/* Behind everything, the art blurred and darkened, so the whole page takes on its colors. It
          turns slowly while playing. */}
      <div aria-hidden className="absolute inset-0 overflow-hidden bg-[#0e0d10]">
        <div className="es-m absolute -inset-[35%] bg-cover bg-center opacity-90 blur-3xl" style={{ backgroundImage: `url("${hiRes(art, 300)}")`, animation: p.playing ? "esSpin 80s linear infinite" : "none" }} />
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/55" />
      </div>
      {/* The art itself, edge to edge at the top, fading into that backdrop. While it plays it drifts
          (a slow pan and zoom) with a light sweep now and then; paused, it settles. */}
      <div className="ps-art absolute inset-x-0 top-0 mx-auto aspect-square w-full max-w-[62svh] overflow-hidden">
        <img src={hiRes(art, 1200)} onError={artFallback(art)} alt={`${item.show.name} cover art`} referrerPolicy="no-referrer" loading={p.i < 3 ? "eager" : "lazy"} decoding="async" className="es-m h-full w-full bg-white/5 object-cover" style={{ animation: p.playing ? "esDrift 40s ease-in-out infinite alternate" : "none", transform: p.playing ? undefined : "scale(1.06)", transition: "transform 1.4s ease-out" }} />
        <span aria-hidden className="es-m pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" style={{ animation: p.playing ? "esSheen 11s ease-in-out infinite" : "none", opacity: 0 }} />
        <div className="absolute inset-x-0 top-0 h-[calc(7rem+var(--sat,env(safe-area-inset-top,0px)))] bg-gradient-to-b from-black/45 to-transparent" />
      </div>
      <button type="button" onClick={onTap} aria-label={p.playing ? "Pause. Double tap to like." : "Play. Double tap to like."} className="absolute inset-0 z-[1] cursor-pointer" />
      {hearts.map((h) => <Heart key={h.id} className="pointer-events-none absolute z-[5] -ml-12 -mt-12 h-24 w-24 animate-ping fill-rose-500 text-rose-500" style={{ left: h.x, top: h.y, animationIterationCount: 1 }} />)}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[2] mx-auto aspect-square w-full max-w-[62svh]">{overArt}</div>

      <div className="pointer-events-none relative z-[2] mx-auto flex h-full w-full max-w-[560px] flex-col justify-end px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* Title on the left, the side buttons on the right, both just above the scrubber. */}
        <div className="flex items-end gap-2">
          <div className={`min-w-0 flex-1 pb-1 transition-opacity duration-200 ${scrubbing ? "opacity-30" : ""}`}>
            {item.mic && <MicTag newVoice={item.mic.newVoice} />}
            {meta && <p className="truncate text-[13px] text-white/55">{meta}</p>}
            <h2 className="mt-0.5 line-clamp-2 text-[21px] font-bold leading-tight tracking-tight">{ep?.title ?? "Loading the newest episode…"}</h2>
            <button type="button" onClick={p.onShow} className="pointer-events-auto mt-0.5 block max-w-full truncate text-left text-[17px] text-white/60 hover:text-white/85">{item.show.name}</button>
            {ep && p.active && p.ad && <div className="pointer-events-auto mt-2.5 flex">
              <span className="flex items-center overflow-hidden rounded-full bg-white/15 text-xs font-semibold text-white ring-1 ring-white/15 backdrop-blur-md">
                <button type="button" onClick={p.onSkipAd} className="flex items-center gap-1.5 py-1.5 pl-3 pr-2"><SkipForward size={13} />{p.ad.kind === "intro" ? "Skip intro" : p.ad.kind === "crowd" ? "Listeners skip this · Skip" : p.ad.sure ? `Skip ad${p.ad.label && !/^(ad break|pre-roll)$/i.test(p.ad.label) ? ` · ${p.ad.label}` : ""}` : "Possible ad · Skip"}</button>
                <button type="button" onClick={p.onNotAd} aria-label="Not an ad" title="Not an ad" className="border-l border-white/15 px-2 py-1.5 text-white/70 hover:text-white"><ThumbsDown size={12} /></button>
              </span>
            </div>}
          </div>
          <div className={`pointer-events-auto -mr-4 flex w-14 flex-none flex-col items-center transition-opacity duration-200 ${scrubbing ? "opacity-20" : ""}`}>{rail(true)}</div>
        </div>

        {ep && <div className="pointer-events-auto mt-4 flex flex-col">
          <Scrubber time={p.time} dur={p.dur} active={p.active} ads={p.adMarks} chapters={p.chapters} lines={p.lines} onSeek={p.onSeek} onScrubbing={setScrubbing}
            middle={p.unlocked && p.active && !p.marking ? <button type="button" onClick={p.onMark} aria-label="That's an ad: skip it" title="That's an ad: skip it" data-testid="thats-an-ad" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#ffd23f] px-3 text-xs font-bold text-[#120e14] shadow active:scale-95"><Megaphone size={14} strokeWidth={2} />Ad? Skip</button> : null} />
          <div className="mt-3 flex items-center justify-between">
            <button type="button" onClick={p.onSpeed} aria-label={`Playback speed ${p.speed}×. Tap to change.`} className="grid h-12 w-12 place-items-center rounded-full text-[17px] font-semibold text-white/80">{p.speed}×</button>
            <button type="button" onClick={p.onBack} aria-label="Back 15 seconds" className="relative grid h-14 w-14 place-items-center rounded-full text-white"><RotateCcw size={36} strokeWidth={1.7} /><span className="absolute pt-0.5 text-[11px] font-bold">15</span></button>
            <button type="button" onClick={(e) => { e.stopPropagation(); p.onTapStart(); p.onToggle(); }} aria-label={p.playing ? "Pause" : "Play"} className="grid h-20 w-20 place-items-center rounded-full text-white transition active:scale-90">{p.playing ? <Pause size={50} fill="currentColor" strokeWidth={0} /> : <Play size={50} fill="currentColor" strokeWidth={0} className="ml-1.5" />}</button>
            <button type="button" onClick={p.onFwd} aria-label="Forward 30 seconds" className="relative grid h-14 w-14 place-items-center rounded-full text-white"><RotateCw size={36} strokeWidth={1.7} /><span className="absolute pt-0.5 text-[11px] font-bold">30</span></button>
            <button type="button" onClick={p.onSleep} aria-label={p.sleepOn ? "Sleep timer on. Change it." : "Sleep timer"} aria-pressed={p.sleepOn} className={`grid h-12 w-12 place-items-center rounded-full ${p.sleepOn ? "text-white" : "text-white/80"}`}><Moon size={24} strokeWidth={1.7} className={p.sleepOn ? "fill-current" : ""} /></button>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-0.5">
            <button type="button" onClick={p.onRead} disabled={!p.active} aria-label="Read along" className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30"><ReadIcon size={17} />Read along</button>
            <button type="button" onClick={p.onAsk} disabled={!p.active} aria-label="Ask this episode" className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30"><Sparkles size={16} />Ask</button>
            {p.onCatchUp && <button type="button" onClick={p.onCatchUp} disabled={!p.active} aria-label="Catch me up" className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30"><Clock3 size={16} />Catch me up</button>}
          </div>
        </div>}
      </div>
    </article>;
  }

  // The card is a size container: its cover fits the card's own height (Cover below), so in a hub, where the card is
  // shorter than the screen, the title, progress and play buttons all still show (the owner, Dec 26, 2026).
  return <article data-i={p.i} className="relative h-full snap-start overflow-hidden [container-type:size] [scroll-snap-stop:always]" aria-label={ep ? `${ep.title}, ${item.show.name}` : item.show.name}>
    {p.full ? <>
      {/* Full screen: the art itself fills the page, drifting while it plays. */}
      <div className="absolute inset-0 overflow-hidden">
        <img src={hiRes(art, 1200)} onError={artFallback(art)} alt="" aria-hidden referrerPolicy="no-referrer" loading={p.i < 3 ? "eager" : "lazy"} className="es-m h-full w-full object-cover" style={{ animation: p.playing ? "esDrift 40s ease-in-out infinite alternate" : "none", transform: p.playing ? undefined : "scale(1.06)", transition: "transform 1.4s ease-out" }} />
        <span aria-hidden className="es-m pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" style={{ animation: p.playing ? "esSheen 11s ease-in-out infinite" : "none", opacity: 0 }} />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent via-40% to-[#0e0d10]" />
      <style>{COVER_MOTION}</style>
    </> : <>
      <div className="es-m absolute -inset-[35%] bg-cover bg-center opacity-50 blur-3xl" style={{ backgroundImage: `url("${hiRes(art, 300)}")`, animation: p.playing ? "esSpin 80s linear infinite" : "none" }} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-[#0e0d10]/70 to-[#0e0d10]" />
    </>}
    <button type="button" onClick={onTap} aria-label={p.playing ? "Pause. Double tap to like." : "Play. Double tap to like."} className="absolute inset-0 z-[1] cursor-pointer" />
    {hearts.map((h) => <Heart key={h.id} className="pointer-events-none absolute z-[5] -ml-12 -mt-12 h-24 w-24 animate-ping fill-rose-500 text-rose-500" style={{ left: h.x, top: h.y, animationIterationCount: 1 }} />)}

    <div className={`pointer-events-none relative z-[2] flex h-full flex-col ${p.slim ? "pt-14" : "pt-16"}`}>
      {/* The cover and its words sit in the middle of the room above the title, not stuck to the top with a big gap
          under them (the owner, Dec 31, 2026: "why is the cover art so far up and that huge gap"). */}
      <div className="flex min-h-0 w-full flex-1 flex-col justify-center" data-testid="podcast-middle">
      <div className="flex flex-none justify-center px-3">
        {p.full ? <div className="relative aspect-square w-[min(calc(100vw-1.5rem),60svh,680px)]">
          {!p.playing && ep && (p.unlocked && p.active
            ? null
            : <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/50 px-4 py-2 text-sm font-medium backdrop-blur-md"><Play size={14} fill="currentColor" />Tap to listen</span>)}
          {item.state === "loading" && <span className="absolute inset-0 grid place-items-center rounded-[26px] bg-black/40"><Loader2 className="animate-spin" /></span>}
          {item.state === "none" && <span className="pointer-events-auto absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl bg-black/80 p-3 text-center text-sm">No playable episodes right now.<button type="button" onClick={p.onNext} className="mt-2 block w-full rounded-full bg-white/15 py-1.5 font-bold">Next podcast</button></span>}
        </div> : <Cover art={art} alt={`${item.show.name} cover art`} eager={p.i < 3} playing={p.playing}>
          {!p.playing && ep && (p.unlocked && p.active
            ? null
            : <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/50 px-4 py-2 text-sm font-medium backdrop-blur-md"><Play size={14} fill="currentColor" />Tap to listen</span>)}
          {item.state === "loading" && <span className="absolute inset-0 grid place-items-center rounded-[26px] bg-black/40"><Loader2 className="animate-spin" /></span>}
          {item.state === "none" && <span className="pointer-events-auto absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl bg-black/80 p-3 text-center text-sm">No playable episodes right now.<button type="button" onClick={p.onNext} className="mt-2 block w-full rounded-full bg-white/15 py-1.5 font-bold">Next podcast</button></span>}
        </Cover>}
      </div>

      {p.notes && ep?.about && <div className={`w-full flex-none overflow-hidden pt-4 ${p.slim ? "pl-5 pr-14" : "pl-6 pr-[4.75rem]"}`}>
        <p className="line-clamp-3 text-[13px] leading-relaxed text-white/40">{ep.about}</p>
      </div>}
      </div>

      <div className={`flex w-full flex-none flex-col ${p.slim ? "pb-4 pl-5 pr-14" : "pb-6 pl-6 pr-[4.75rem]"}`}>
        {item.mic && <MicTag newVoice={item.mic.newVoice} />}
        <button type="button" onClick={p.onShow} className="pointer-events-auto w-fit max-w-full truncate text-left text-[13px] text-white/50 hover:text-white/80">{item.show.name}</button>
        <h2 className={`mt-1 line-clamp-2 font-semibold leading-snug tracking-tight ${p.slim ? "text-[16px]" : "text-[19px]"}`}>{ep?.title ?? "Loading the newest episode…"}</h2>
        {ep && p.active && p.ad && <div className="pointer-events-auto mt-2.5 flex">
          <span className="flex items-center overflow-hidden rounded-full bg-white/15 text-xs font-semibold text-white ring-1 ring-white/15 backdrop-blur-md">
            <button type="button" onClick={p.onSkipAd} className="flex items-center gap-1.5 py-1.5 pl-3 pr-2"><SkipForward size={13} />{p.ad.kind === "intro" ? "Skip intro" : p.ad.kind === "crowd" ? "Listeners skip this · Skip" : p.ad.sure ? `Skip ad${p.ad.label && !/^(ad break|pre-roll)$/i.test(p.ad.label) ? ` · ${p.ad.label}` : ""}` : "Possible ad · Skip"}</button>
            <button type="button" onClick={p.onNotAd} aria-label="Not an ad" title="Not an ad" className="border-l border-white/15 px-2 py-1.5 text-white/70 hover:text-white"><ThumbsDown size={12} /></button>
          </span>
        </div>}
        {ep && <div className={`pointer-events-auto flex flex-col ${p.slim ? "mt-3" : "mt-4"}`}>
          <Scrubber time={p.time} dur={p.dur} active={p.active} ads={p.adMarks} chapters={p.chapters} lines={p.lines} onSeek={p.onSeek} onScrubbing={setScrubbing} middle={null} />
          <div className="mt-2 flex items-center justify-between">
            {p.unlocked && p.active && !p.marking ? <button type="button" onClick={p.onMark} aria-label="That's an ad: skip it" title="That's an ad: skip it" data-testid="thats-an-ad" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#ffd23f] px-3 text-xs font-bold text-[#120e14] shadow active:scale-95"><Megaphone size={15} strokeWidth={2} />Ad? Skip</button> : <span className="w-10" />}
            <div className={`flex items-center ${p.slim ? "gap-4" : "gap-6"}`}>
              <button type="button" onClick={p.onBack} aria-label="Back 15 seconds" className={`grid place-items-center rounded-full text-white/85 ${p.slim ? "h-10 w-10" : "h-11 w-11"}`}><RotateCcw size={p.slim ? 21 : 24} strokeWidth={1.6} /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); p.onTapStart(); p.onToggle(); }} aria-label={p.playing ? "Pause" : "Play"} className={`grid place-items-center rounded-full bg-white text-[#0e0d10] transition active:scale-95 ${p.slim ? "h-12 w-12" : "h-16 w-16"}`}>{p.playing ? <Pause size={p.slim ? 21 : 26} fill="currentColor" strokeWidth={0} /> : <Play size={26} fill="currentColor" strokeWidth={0} className="ml-1" />}</button>
              <button type="button" onClick={p.onFwd} aria-label="Forward 30 seconds" className={`grid place-items-center rounded-full text-white/85 ${p.slim ? "h-10 w-10" : "h-11 w-11"}`}><RotateCw size={p.slim ? 21 : 24} strokeWidth={1.6} /></button>
            </div>
            <button type="button" onClick={p.onRead} disabled={!p.active} aria-label="Read along" title="Read along" className="grid h-10 w-10 place-items-center rounded-full text-white/70 hover:text-white disabled:opacity-30"><ReadIcon size={20} /></button>
          </div>
        </div>}
      </div>
    </div>

    {/* In a hub the side buttons are icons only (their names stay for VoiceOver), closer together. */}
    <div className={`absolute z-[3] flex flex-col items-center ${p.slim ? "bottom-4 right-1 w-12 gap-1.5 [&_.act-name]:hidden" : "bottom-6 right-1.5 w-16 gap-3.5"}`}>
      <Avatar item={item} following={p.following} onProfile={p.onProfile} onFollow={p.onFollow} className="mb-1.5" />
      <Act label="Like" n={c?.likes} on={!!c?.liked} onClick={p.onLike} disabled={!ep}><Heart size={26} strokeWidth={1.5} className={c?.liked ? "fill-rose-500 text-rose-500" : ""} /></Act>
      {p.commentsOn && <Act label="Comments" n={c?.comments} onClick={p.onComments} disabled={!ep}><MessageCircle size={25} strokeWidth={1.5} /></Act>}
      <Act label="Ask this episode" onClick={p.onAsk} disabled={!ep || !p.active}><Sparkles size={24} strokeWidth={1.5} /></Act>
      {p.onCatchUp && <Act label="Catch me up" onClick={p.onCatchUp} disabled={!p.active}><Clock3 size={24} strokeWidth={1.5} /></Act>}
      <Act label="Episodes" onClick={p.onShow}><ListVideo size={25} strokeWidth={1.5} /></Act>
      <Act label={p.saved ? "Saved" : "Save"} on={p.saved} onClick={p.onSave} disabled={!ep}><Bookmark size={25} strokeWidth={1.5} className={p.saved ? "fill-current" : ""} /></Act>
      <Act label="Share" n={c?.shares} onClick={p.onShare} disabled={!ep}><Share2 size={24} strokeWidth={1.5} /></Act>
    {!item.mic && <Act label="About this podcast" onClick={p.onInfo}><Info size={25} strokeWidth={1.5} /></Act>}
    </div>
  </article>;
}
/** A cover's average color, darkened to match the bottom of the card (see the theme color above). */
const tones = new Map<string, Promise<string | null>>();
function artTone(src: string): Promise<string | null> {
  let p = tones.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const c = document.createElement("canvas"); c.width = c.height = 16;
          const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, 16, 16);
          const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gr = 0, b = 0;
          for (let k = 0; k < d.length; k += 4) { r += d[k]; gr += d[k + 1]; b += d[k + 2]; }
          const n = d.length / 4, f = (v: number) => Math.round((v / n) * 0.42 + 5);
          resolve(`rgb(${f(r)}, ${f(gr)}, ${f(b)})`);
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    tones.set(src, p);
  }
  return p;
}
/** When the big copy of a cover won't load (some shows' art is smaller than asked for), use the art as given. */
const artFallback = (art: string) => (e: { currentTarget: HTMLImageElement }) => { if (art && e.currentTarget.src !== art) e.currentTarget.src = art; };

const NONE_CHAPTERS: Chapter[] = [];
const NONE_LINES: TxSegment[] = [];
/** How much slower the scrub goes as the finger slides up away from the bar, and what it's called. */
// Slower scrubbing only after a clear slide up (a thumb drifts upward on its own while dragging).
const SCRUB_RATES: [number, number, string][] = [[220, 0.1, "Fine scrubbing"], [160, 0.25, "Quarter-speed scrubbing"], [100, 0.5, "Half-speed scrubbing"], [0, 1, ""]];
const rateAt = (lift: number) => SCRUB_RATES.find(([d]) => lift >= d)!;
const signedClock = (secs: number) => `${secs < 0 ? "−" : "+"}${clock(Math.abs(secs))}`;

/**
 * Podscroll's scrubber. Like Apple Podcasts: grab anywhere on the bar, it swells under the finger,
 * the times follow along, and the audio only jumps when the finger lifts. Sliding the finger up off
 * the bar scrubs slower (half, quarter, then fine). Podscroll's own part is the card that rides above
 * the finger: where you'll land, how far that is from where you were, and what's happening there:
 * the words being said (from the transcript), the chapter, or an ad. A tick stays on the bar where
 * you started, and the phone gives a small tap as the finger crosses into an ad or a new chapter.
 */
function Scrubber({ time, dur, active, ads, chapters, lines, onSeek, onScrubbing, middle }: {
  time: number; dur: number; active: boolean; ads: PlayAd[]; chapters: Chapter[]; lines: TxSegment[];
  onSeek: (t: number) => void; onScrubbing: (on: boolean) => void; middle: ReactNode;
}) {
  const track = useRef<HTMLDivElement | null>(null);
  // The drag: where it began, the point the current speed is measured from, and the landing spot.
  const drag = useRef<{ id: number; from: number; y0: number; x0: number; base: number; rate: number; zone: string } | null>(null);
  const [at, setAtState] = useState<number | null>(null);
  // The latest spot under the finger (the state can lag a frame behind the lift).
  const atRef = useRef<number | null>(null);
  const setAt = (v: number | null) => { atRef.current = v; setAtState(v); };
  // After letting go: show where it's going until the audio gets there (no jump back to the old time).
  const [landing, setLanding] = useState<{ t: number; until: number } | null>(null);
  useEffect(() => { if (landing && (Math.abs(time - landing.t) < 2 || Date.now() > landing.until)) setLanding(null); }, [time, landing]);
  useEffect(() => { if (!landing) return; const id = setTimeout(() => setLanding(null), Math.max(0, landing.until - Date.now())); return () => clearTimeout(id); }, [landing]);
  const [rate, setRate] = useState(1);
  const live = at !== null;
  const shown = live ? at : landing ? landing.t : time;
  const pct = (t: number) => (dur ? Math.min(100, Math.max(0, (t / dur) * 100)) : 0);
  const clamp = (t: number) => Math.min(Math.max(0, dur - 1), Math.max(0, t));
  const timeAtX = (x: number) => { const r = track.current!.getBoundingClientRect(); return clamp(((x - r.left) / r.width) * dur); };
  const adAt = (t: number) => ads.find((a) => t >= a.s && t < a.e && a.e - a.s < dur * 0.6);
  const chapterAt = (t: number) => { let c: Chapter | undefined; for (const ch of chapters) { if (ch.s <= t) c = ch; else break; } return c; };
  const lineAt = (t: number) => lines.find((l) => t >= l.s && t < l.e) ?? lines.find((l) => Math.abs(l.s - t) < 8);
  const zoneOf = (t: number) => { const a = adAt(t); return a ? `ad:${a.key}` : `ch:${chapterAt(t)?.s ?? -1}`; };

  const end = (seek: boolean) => {
    const d = drag.current; drag.current = null;
    const target = atRef.current;
    if (d && seek && target !== null) { setLanding({ t: target, until: Date.now() + 4000 }); onSeek(target); }
    setAt(null); setRate(1); onScrubbing(false);
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || !dur || drag.current) return;
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = timeAtX(e.clientX);
    drag.current = { id: e.pointerId, from: time, y0: e.clientY, x0: e.clientX, base: t, rate: 1, zone: zoneOf(t) };
    setAt(t); onScrubbing(true);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return;
    const r = track.current!.getBoundingClientRect();
    const [, nextRate] = rateAt(d.y0 - e.clientY);
    // Changing speed starts measuring again from here, so the landing spot never jumps.
    if (nextRate !== d.rate) { d.base = clamp(d.base + ((e.clientX - d.x0) / r.width) * dur * d.rate); d.x0 = e.clientX; d.rate = nextRate; setRate(nextRate); }
    const t = clamp(d.base + ((e.clientX - d.x0) / r.width) * dur * d.rate);
    const zone = zoneOf(t);
    if (zone !== d.zone) { d.zone = zone; try { navigator.vibrate?.(8); } catch { /* no haptics here */ } }
    setAt(t);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? 10 : e.key === "ArrowLeft" ? -10 : e.key === "Home" ? -time : e.key === "End" ? dur - time - 1 : 0;
    if (!step || !active || !dur) return;
    e.preventDefault(); onSeek(clamp(time + step));
  };

  const ad = live ? adAt(at) : undefined;
  const chapter = live ? chapterAt(at) : undefined;
  const line = live ? lineAt(at) : undefined;
  const label = rate < 1 ? SCRUB_RATES.find(([, r]) => r === rate)?.[2] ?? "" : "";
  const delta = live ? at - (drag.current?.from ?? time) : 0;
  const from = drag.current?.from ?? time;

  return <div className="flex flex-col">
    <div ref={track} role="slider" tabIndex={active ? 0 : -1} aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.floor(dur)} aria-valuenow={Math.floor(shown)} aria-valuetext={`${clock(shown)} of ${clock(dur)}`} aria-disabled={!active}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onLostPointerCapture={() => drag.current && end(true)} onKeyDown={onKey}
      className="relative h-11 w-full cursor-pointer touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-full">
      {/* The bar: thin at rest, swelling while you scrub. */}
      <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-white/20 transition-[height,background-color] duration-200 ease-out ${live ? "h-[14px] bg-white/25" : "h-[5px]"}`}>
        <div className={`absolute inset-y-0 left-0 ${live ? "bg-white" : "bg-white/75"}`} style={{ width: `${pct(shown)}%` }} />
        {dur > 0 && ads.filter((a) => a.e - a.s < dur * 0.6).map((a) => <div key={a.key} title={a.label} className="absolute inset-y-0" style={{ left: `${pct(a.s)}%`, width: `${Math.max(0.6, pct(a.e) - pct(a.s))}%`, background: a.kind === "intro" ? "rgba(255,255,255,.3)" : a.sure ? "rgba(255,200,60,.9)" : "rgba(255,200,60,.45)" }} />)}
        {dur > 0 && chapters.length > 1 && chapters.slice(1).map((c) => <div key={c.s} className="absolute inset-y-0 w-[2px] bg-black/50" style={{ left: `${pct(c.s)}%` }} />)}
      </div>
      {/* Where you were when you grabbed it. */}
      {live && <div aria-hidden className="pointer-events-none absolute top-1/2 h-[22px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60 shadow-[0_0_0_2px_rgba(0,0,0,.35)]" style={{ left: `${pct(from)}%` }} />}

      {/* The card above the finger. */}
      {live && <div aria-hidden className="pointer-events-none absolute bottom-[calc(100%+14px)] z-10 w-[min(17rem,calc(100vw-3rem))] -translate-x-1/2 animate-[psRise_.18s_ease-out] rounded-2xl bg-black/80 p-3 shadow-[0_12px_40px_-12px_rgba(0,0,0,.9)] ring-1 ring-white/10 backdrop-blur-xl"
        style={{ left: `clamp(8.5rem, ${pct(at)}%, calc(100% - 8.5rem))` }}>
        <style>{"@keyframes psRise{from{opacity:0;transform:translate(-50%,6px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}"}</style>
        <div className="flex items-baseline justify-between gap-3">
          <b className="text-[26px] font-bold leading-none tabular-nums tracking-tight">{clock(at)}</b>
          {Math.abs(delta) >= 1 && <span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${delta < 0 ? "bg-white/15 text-white/85" : "bg-white text-[#0e0d10]"}`}>{signedClock(delta)}</span>}
        </div>
        {ad ? <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#ffd666]"><Megaphone size={12} />{ad.kind === "intro" ? "Intro" : ad.label && !/^(ad break|pre-roll)$/i.test(ad.label) ? `Ad · ${ad.label}` : "Ad"}</p>
          : chapter ? <p className="mt-2 truncate text-xs font-semibold text-white/70">{chapter.title}</p> : null}
        {line && !ad && <p className="mt-1.5 line-clamp-2 text-[13px] italic leading-snug text-white/80">“{line.t.trim()}”</p>}
        <p className="mt-2 text-[10px] font-medium uppercase tracking-[.12em] text-white/40">{label || "Slide up to scrub slower"}</p>
      </div>}
    </div>
    <div className="mt-0.5 grid grid-cols-[1fr_auto_1fr] items-center text-[12px] tabular-nums text-white/45">
      <span className={live ? "text-white" : ""}>{clock(shown)}</span>
      {middle ?? <span className="h-8" />}
      <span className={`text-right ${live ? "text-white" : ""}`}>-{clock(Math.max(0, dur - shown))}</span>
    </div>
  </div>;
}

/** One side action: a thin icon over a small quiet label (or its count). */
/** What's playing, along the bottom of Explore, Library, Social and Open Mic. Tap it to go back to the player. */
function MiniPlayer({ ep, art, playing, pct, light, standalone, onOpen, onToggle }: { ep: PodEpisode; art: string; playing: boolean; pct: number; light: boolean; standalone: boolean; onOpen: () => void; onToggle: () => void }) {
  // A flat bar across the bottom, down to the screen's edge (the same as the home page's).
  return <div className={`absolute inset-x-0 bottom-0 z-[24] border-t backdrop-blur-xl ${light ? "border-black/[.08] bg-white/95 text-[#0f1419]" : "border-white/[.08] bg-[#141015]/95 text-white"} ${standalone ? "pb-[env(safe-area-inset-bottom,0px)]" : ""}`}>
    <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${light ? "bg-black/[.06]" : "bg-white/10"}`}><span className="block h-full" style={{ width: `${Math.min(100, pct)}%`, background: ACCENT }} /></span>
    <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-3">
      <button type="button" onClick={onOpen} aria-label={`Now playing: ${ep.title}. Open the player.`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <img src={hiRes(art, 120)} alt="" referrerPolicy="no-referrer" className="h-10 w-10 flex-none rounded-md object-cover" />
        <span className="min-w-0"><b className="block truncate text-[14px] font-semibold leading-tight">{ep.title}</b><span className={`block truncate text-[12px] ${light ? "text-[#536471]" : "text-white/60"}`}>{ep.show}</span></span>
      </button>
      <button type="button" onClick={onToggle} aria-label={playing ? "Pause" : "Play"} className="grid h-10 w-10 flex-none place-items-center rounded-full">{playing ? <Pause size={22} fill="currentColor" strokeWidth={0} /> : <Play size={22} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</button>
    </div>
  </div>;
}

/** The show's (or creator's) avatar on a card. The picture opens the show's page, or for an Open Mic
 *  episode the creator's profile; the + under it follows (it disappears once you follow). */
function Avatar({ item, following, onProfile, onFollow, className = "" }: { item: Item; following: boolean; onProfile: () => void; onFollow: () => void; className?: string }) {
  const who = item.mic ? `@${item.mic.handle}` : item.show.name;
  return <div className={`relative ${className}`}>
    <button type="button" onClick={onProfile} aria-label={item.mic ? `Open ${who}'s profile` : `Open ${who}`} className="block rounded-full transition active:scale-95">
      <img src={item.show.art} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full object-cover ring-1 ring-white/30" />
    </button>
    {!following && <button type="button" onClick={onFollow} aria-label={`Follow ${who}`} className="absolute -bottom-2.5 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full">
      <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-white text-[#0e0d10] shadow"><Plus size={12} strokeWidth={2.5} /></span>
    </button>}
  </div>;
}
/** Read along's button: a speech bubble with lines, like a lyrics button. */
const ReadIcon = ({ size = 18 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 12z" /><path d="M8.5 10h7M8.5 13.5h4.5" /></svg>;

function Act({ children, label, n, on, onClick, disabled }: { children: ReactNode; label: string; n?: number; on?: boolean; onClick: () => void; disabled?: boolean }) {
  const shown = typeof n === "number" && n > 0 ? compact(n) : ["Like", "Comments", "Share"].includes(label) ? "" : label;
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={on} className="flex min-h-11 w-14 flex-col items-center justify-center gap-1 text-white/85 transition hover:text-white active:scale-95 disabled:opacity-30">
    <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,.45)]">{children}</span>
    {shown && <span className={`text-[10px] font-medium tabular-nums text-white/55 ${typeof n === "number" && n > 0 ? "" : "act-name"}`}>{shown}</span>}
  </button>;
}

// ===========================================================================
// Read along: the words fill the screen like song lyrics. The line being said is bright and fills in
// word by word as it's spoken; lines already said fade back, lines to come wait dimmer. It follows
// along by itself until you scroll; tap any line to jump there. Search, chapters and marking an ad
// by its lines are a tap away at the top.
// ===========================================================================
function ReadAlong({ ep, art, tx, time, dur, playing, onSeek, onToggle, onBack, onFwd, onClose, onMore, onMarkRange }: {
  ep: PodEpisode; art: string; tx?: Tx; time: number; dur: number; playing: boolean;
  onSeek: (t: number) => void; onToggle: () => void; onBack: () => void; onFwd: () => void; onClose: () => void; onMore: () => void; onMarkRange: (s: number, e: number) => void;
}) {
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [marking, setMarking] = useState(false);
  const [first, setFirst] = useState<number | null>(null);
  const [following, setFollowing] = useState(true);
  const listRef = useRef<HTMLDivElement | null>(null);
  const programmatic = useRef(0);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const segs = tx?.segments ?? [];
  const ads = tx?.ads ?? [];
  const nowIdx = segs.findIndex((s, i) => time >= s.s && (i === segs.length - 1 || time < segs[i + 1].s));
  const term = q.trim().toLowerCase();
  const shown = term ? segs.map((s, i) => ({ s, i })).filter((x) => x.s.t.toLowerCase().includes(term)) : segs.map((s, i) => ({ s, i }));
  // Keep the line being said about a third of the way down, until the listener scrolls themselves.
  useEffect(() => {
    if (term || !following || nowIdx < 0) return;
    const box = listRef.current, el = box?.querySelector(`[data-seg="${nowIdx}"]`) as HTMLElement | null;
    if (!box || !el) return;
    programmatic.current = Date.now();
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight * 0.32), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [nowIdx, term, following]);
  const loading = !!tx && tx.loading.size > 0;
  const lastEnd = segs.length ? segs[segs.length - 1].e : 0;
  const hl = (t: string) => {
    if (!term) return t;
    const parts = t.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
    return parts.map((x, k) => (x.toLowerCase() === term ? <mark key={k} className="rounded bg-[#ff8a3d] px-0.5 text-[#120e14]">{x}</mark> : x));
  };
  /** The line being said, its words lit as far as the voice has got (by their share of the line). */
  const liveWords = (s: TxSegment) => {
    const words = s.t.split(/(\s+)/);
    const total = s.t.length || 1, f = Math.max(0, Math.min(1, (time - s.s) / Math.max(0.5, s.e - s.s)));
    let at = 0;
    return words.map((w, k) => { at += w.length; return <span key={k} className="transition-colors duration-200" style={{ color: at / total <= f + 0.02 ? "#fff" : "rgba(255,255,255,.38)" }}>{w}</span>; });
  };
  const pct = dur ? Math.min(100, (time / dur) * 100) : 0;
  const pick = (i: number, s: TxSegment) => {
    if (!marking) { setFollowing(true); return onSeek(s.s); }
    if (first === null) return setFirst(i);
    const a = Math.min(first, i), b = Math.max(first, i);
    setMarking(false); setFirst(null);
    onMarkRange(segs[a].s, segs[b].e);
  };

  return <div role="dialog" aria-modal="true" aria-label={`Read along: ${ep.title}`} className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#0e0d10] text-white">
    <div aria-hidden className="absolute -inset-[30%] bg-cover bg-center opacity-80 blur-3xl" style={{ backgroundImage: `url("${hiRes(art, 300)}")` }} />
    <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/70" />

    <header className="relative z-[1] flex items-center gap-3 px-4 pb-2 pt-[calc(var(--sat,env(safe-area-inset-top,0px))+0.75rem)]">
      <button type="button" onClick={onClose} aria-label="Close read along" className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/10 backdrop-blur"><ChevronDown size={22} /></button>
      <img src={hiRes(art, 120)} alt="" referrerPolicy="no-referrer" className="h-10 w-10 flex-none rounded-lg object-cover" />
      <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold leading-tight">{ep.title}</p><p className="truncate text-[12px] text-white/60">{ep.show}</p></div>
      {!!segs.length && <button type="button" onClick={() => { setSearching((v) => !v); setQ(""); }} aria-label="Search this episode" aria-pressed={searching} className={`grid h-10 w-10 flex-none place-items-center rounded-full backdrop-blur ${searching ? "bg-white text-[#120e14]" : "bg-white/10"}`}><Search size={18} /></button>}
      {!!segs.length && <button type="button" onClick={() => { setMarking((m) => !m); setFirst(null); }} aria-label="Mark an ad by its lines" aria-pressed={marking} className={`grid h-10 w-10 flex-none place-items-center rounded-full backdrop-blur ${marking ? "bg-[#ffd23f] text-[#120e14]" : "bg-white/10"}`}><Megaphone size={17} /></button>}
    </header>
    {(searching || marking || !!tx?.chapters.length) && <div className="relative z-[1] px-4">
      {searching && <div className="relative mt-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/45" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this episode" aria-label="Search words in this episode" className="min-h-10 w-full rounded-xl border border-white/15 bg-black/30 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-white/40" /></div>}
      {marking && <p className="mt-2 rounded-xl bg-[#ffd23f]/20 px-3 py-2 text-xs font-semibold text-[#ffd23f]">{first === null ? "Tap the first line of the ad." : "Now tap the last line of the ad."}</p>}
      {!!tx?.chapters.length && !searching && <div className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{tx.chapters.map((c) => <button key={c.s} type="button" onClick={() => { setFollowing(true); onSeek(c.s); }} className="flex-none rounded-full bg-white/10 px-3 py-1 text-xs font-bold backdrop-blur"><span className="tabular-nums text-white/55">{clock(c.s)}</span> {c.title}</button>)}</div>}
    </div>}

    <div ref={listRef} onScroll={() => { if (Date.now() - programmatic.current > 900) setFollowing(false); }}
      className="relative z-[1] min-h-0 flex-1 overflow-y-auto px-6 [mask-image:linear-gradient(180deg,transparent,#000_8%,#000_86%,transparent)] [scrollbar-width:none]">
      {!tx || (loading && !segs.length) ? <div className="grid h-full place-items-center gap-2 text-center text-sm text-white/65"><span className="flex flex-col items-center gap-3"><Loader2 className="animate-spin" />Getting the words… this can take up to a minute the first time.</span></div>
        : !segs.length ? <div className="grid h-full place-items-center text-center text-[15px] text-white/70"><p className="max-w-xs">{tx.reason || "There's no transcript for this episode yet."}</p></div>
        : <>
          <div className="h-[22vh]" aria-hidden />
          {shown.length === 0 && <p className="py-8 text-center text-sm text-white/60">No lines mention “{q.trim()}” yet.</p>}
          <ol className="flex flex-col gap-1">{shown.map(({ s, i }) => {
            const inAd = ads.some((a) => s.s >= a.s - 0.5 && s.s < a.e);
            const now = i === nowIdx && !term, past = i < nowIdx;
            const picked = marking && first === i;
            return <li key={s.s} data-seg={i}>
              <button type="button" onClick={() => pick(i, s)} className={`w-full rounded-2xl px-2 py-2 text-left transition-all duration-500 ${picked ? "bg-[#ffd23f]/25 ring-1 ring-[#ffd23f]" : "hover:bg-white/[.06]"}`}>
                {inAd && <span className="mb-1 inline-block rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/75">Ad</span>}
                <span className={`block font-bold leading-[1.22] tracking-tight ${term ? "text-[19px] text-white/90" : inAd ? "text-[20px] italic text-white/30" : now ? "text-[27px]" : past ? "text-[24px] text-white/45" : "text-[24px] text-white/30"}`}
                  style={!term && !now ? { filter: Math.abs(i - nowIdx) > 2 ? "blur(.6px)" : undefined } : undefined}>
                  {term ? hl(s.t) : now && !inAd ? liveWords(s) : s.t}
                </span>
                {term && <span className="mt-0.5 block text-[11px] tabular-nums text-white/45">{clock(s.s)}</span>}
              </button>
            </li>;
          })}</ol>
          {tx.more && !term && <div className="py-6 text-center">{loading ? <span className="inline-flex items-center gap-2 text-xs text-white/60"><Loader2 size={14} className="animate-spin" />Writing the next part…</span> : <button type="button" onClick={onMore} className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold backdrop-blur">Load more (from {clock(lastEnd)})</button>}</div>}
          <div className="h-[30vh]" aria-hidden />
        </>}
      {!following && !term && nowIdx >= 0 && <button type="button" onClick={() => setFollowing(true)} className="sticky bottom-3 mx-auto mb-3 flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#120e14] shadow-xl">Back to now</button>}
    </div>

    <footer className="relative z-[1] px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
      <button type="button" aria-label="Seek" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(((e.clientX - r.left) / r.width) * dur); }} className="block h-4 w-full">
        <span className="relative block h-1 w-full overflow-hidden rounded-full bg-white/20"><span className="absolute inset-y-0 left-0 rounded-full bg-white" style={{ width: `${pct}%` }} /></span>
      </button>
      <div className="flex justify-between text-[11px] tabular-nums text-white/55"><span>{clock(time)}</span><span>-{clock(Math.max(0, dur - time))}</span></div>
      <div className="mt-1 flex items-center justify-center gap-8">
        <button type="button" onClick={onBack} aria-label="Back 15 seconds" className="relative grid h-12 w-12 place-items-center"><RotateCcw size={28} strokeWidth={1.7} /><span className="absolute pt-0.5 text-[9px] font-bold">15</span></button>
        <button type="button" onClick={onToggle} aria-label={playing ? "Pause" : "Play"} className="grid h-16 w-16 place-items-center rounded-full bg-white text-[#0e0d10] transition active:scale-95">{playing ? <Pause size={28} fill="currentColor" strokeWidth={0} /> : <Play size={28} fill="currentColor" strokeWidth={0} className="ml-1" />}</button>
        <button type="button" onClick={onFwd} aria-label="Forward 30 seconds" className="relative grid h-12 w-12 place-items-center"><RotateCw size={28} strokeWidth={1.7} /><span className="absolute pt-0.5 text-[9px] font-bold">30</span></button>
      </div>
      {!!segs.length && <p className="mt-1 text-center text-[10.5px] text-white/45">{tx?.source === "publisher" ? "Transcript from the podcast's publisher." : "Written by AI, so it may have mistakes."}</p>}
    </footer>
  </div>;
}

// ===========================================================================
// Confirming a marked ad (fine-tune the edges, name the sponsor, share)
// ===========================================================================
type Draft = { ep: PodEpisode; showId: string; s: number; e: number; label: string };
function MarkSheet({ draft, shared, onChange, onPreview, onSave, onClose }: { draft: Draft; shared: boolean; onChange: (d: Draft) => void; onPreview: (t: number) => void; onSave: () => void; onClose: () => void }) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const len = draft.e - draft.s;
  const Nudge = ({ edge }: { edge: "s" | "e" }) => <div className="flex items-center gap-1">
    {[-5, -1, 1, 5].map((d) => <button key={d} type="button" onClick={() => { const v = Math.max(0, draft[edge] + d); if (edge === "s" ? v < draft.e - 3 : v > draft.s + 3) set({ [edge]: v } as Partial<Draft>); }} aria-label={`${edge === "s" ? "Start" : "End"} ${d > 0 ? "later" : "earlier"} by ${Math.abs(d)} seconds`} className="grid h-8 min-w-9 place-items-center rounded-full bg-white/10 px-2 text-xs font-semibold">{d > 0 ? <span className="flex items-center"><Plus size={11} />{d}s</span> : <span className="flex items-center"><Minus size={11} />{-d}s</span>}</button>)}
    <button type="button" onClick={() => onPreview(edge === "s" ? Math.max(0, draft.s - 3) : Math.max(0, draft.e - 2))} className="ml-1 grid h-8 place-items-center rounded-full bg-white/10 px-2.5 text-xs font-bold"><Play size={12} fill="currentColor" /></button>
  </div>;
  return <Sheet title="Mark this ad" onClose={onClose}>
    <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4">
      <p className="text-sm text-white/70">From <b className="tabular-nums text-white">{clock(draft.s)}</b> to <b className="tabular-nums text-white">{clock(draft.e)}</b> ({clock(len)}). Tap ▶ to hear an edge, and nudge it until it's right.</p>
      <div className="flex flex-col gap-2"><span className="text-xs font-semibold uppercase tracking-widest text-white/45">Ad starts</span><Nudge edge="s" /></div>
      <div className="flex flex-col gap-2"><span className="text-xs font-semibold uppercase tracking-widest text-white/45">Show comes back</span><Nudge edge="e" /></div>
      <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-widest text-white/45">Sponsor (optional)
        <input value={draft.label} onChange={(e) => set({ label: e.target.value.slice(0, 60) })} placeholder="e.g. Sponsor name" className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm font-medium normal-case tracking-normal text-white outline-none placeholder:text-white/30 focus:border-[#ffd23f]" />
      </label>
      {len > 300 && <p className="text-xs text-[#ffd23f]">That's over 5 minutes. Make sure it's one ad break, not part of the show.</p>}
      <p className="text-xs text-white/45">{shared ? "It'll be skipped for everyone listening to this same version of the episode, and the show learns its sponsors and how its ads start." : "Sharing marks with everyone isn't switched on yet, so this is saved for you."}</p>
      <div className="flex gap-2"><button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-full bg-white/10 font-bold">Cancel</button><button type="button" onClick={onSave} className="min-h-11 flex-[2] rounded-full bg-[#ffd23f] font-semibold text-[#120e14]">{shared ? "Save & share" : "Save"}</button></div>
    </div>
  </Sheet>;
}

// ===========================================================================
// Sheets
// ===========================================================================
function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="absolute inset-0 z-30 flex flex-col justify-end">
    <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/55" />
    <div role="dialog" aria-modal="true" aria-label={title} className={`relative flex flex-col rounded-t-3xl bg-[#1d1720] pb-[env(safe-area-inset-bottom,0px)] shadow-2xl ${tall ? "h-[85%]" : "max-h-[80%]"}`}>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><h3 className="text-base font-semibold">{title}</h3><button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><X size={18} /></button></div>
      {children}
    </div>
  </div>;
}

function Comments({ ep, api, say, onClose, onPosted, nickname, setNickname, now, onJump }: { ep: PodEpisode; api: PlayerProps["api"]; say: (m: string) => void; onClose: () => void; onPosted: () => void; nickname?: string; setNickname?: (n: string) => void;
  /** Where this episode is playing (null: not playing), so a comment can be pinned to that moment. */
  now: number | null; onJump: (t: number) => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  // Pinned to the moment by default while it's playing; the moment is the one when the sheet opened.
  const [pinAt] = useState(() => (now !== null && now >= 1 ? Math.floor(now) : null));
  const [pin, setPin] = useState(pinAt !== null);
  const [order, setOrder] = useState<"new" | "time">("new");
  const [admin, setAdmin] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(() => api(`/api/earshot/comments/${ep.id}`).then((b) => { setList(b.comments || []); setAdmin(!!b.admin); setErr(""); }).catch((e) => { setErr(e.message); setList([]); }), [api, ep.id]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  const post = async (e: FormEvent) => {
    e.preventDefault(); const body = text.trim(); if (!body || busy) return;
    setBusy(true);
    try { const b = await api("/api/earshot/comments", { method: "POST", body: { episodeId: ep.id, showId: ep.showId, body, ...(pin && pinAt !== null ? { t: pinAt } : {}), ...(setNickname ? { name: nickname || "" } : {}) } }); setList((l) => [b.comment, ...(l || [])]); setText(""); onPosted(); }
    catch (e: any) { say(e.message); } finally { setBusy(false); }
  };
  const remove = async (id: string) => { if (confirm !== id) { setConfirm(id); setTimeout(() => setConfirm((c) => (c === id ? null : c)), 3000); return; } try { await api(`/api/earshot/comments/${id}`, { method: "DELETE" }); setList((l) => (l || []).filter((c) => c.id !== id)); } catch (e: any) { say(e.message); } };
  const report = async (id: string) => { try { await api(`/api/earshot/comments/${id}/report`, { method: "POST", body: {} }); setList((l) => (l || []).filter((c) => c.id !== id)); say("Reported. Thanks for keeping it kind."); } catch (e: any) { say(e.message); } };
  return <Sheet title={list ? `${list.length} comment${list.length === 1 ? "" : "s"}` : "Comments"} onClose={onClose} tall>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <div className="mb-3 flex items-center justify-between gap-2"><p className="line-clamp-1 min-w-0 text-xs text-white/50">On “{ep.title}”</p>
        {!!list?.some((c) => typeof c.t === "number") && <div className="flex flex-none rounded-full bg-white/10 p-0.5">{([["new", "Newest"], ["time", "By moment"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={order === v} onClick={() => setOrder(v)} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${order === v ? "bg-white text-[#120e14]" : "text-white/70"}`}>{l}</button>)}</div>}
      </div>
      {!list && <div className="grid place-items-center py-10"><Loader2 className="animate-spin" /></div>}
      {err && <p className="py-6 text-center text-sm text-white/65">{err}</p>}
      {list && !err && !list.length && <p className="py-10 text-center text-sm text-white/60"><b className="text-white">No comments yet.</b><br />Say what you thought of this one.</p>}
      <ul className="flex flex-col gap-4">{(order === "time" ? (list || []).slice().sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9)) : list || []).map((c) => <li key={c.id} className="grid grid-cols-[36px_1fr_auto] items-start gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-sm font-semibold text-white/70">{(c.mine ? "Y" : c.author[0] || "A").toUpperCase()}</span>
        <div className="min-w-0"><p className="text-xs font-bold text-white/60">{c.mine ? "You" : c.author} <span className="font-medium text-white/40">· {agoWords(c.at)}</span></p><p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed">{typeof c.t === "number" && <button type="button" onClick={() => onJump(c.t!)} aria-label={`Play from ${clock(c.t)}`} className="mr-1.5 inline-flex items-center gap-1 rounded-md bg-[#ff8a3d]/20 px-1.5 py-px align-[1px] text-xs font-bold tabular-nums text-[#ffb27d]"><Play size={9} fill="currentColor" strokeWidth={0} />{clock(c.t)}</button>}{c.body}</p></div>
        {c.mine || admin
          ? <button type="button" onClick={() => remove(c.id)} aria-label="Delete comment" className={`flex items-center gap-1 p-1 text-xs font-bold ${confirm === c.id ? "text-rose-400" : "text-white/40"}`}><Trash2 size={14} />{confirm === c.id ? "Delete?" : ""}</button>
          : <button type="button" onClick={() => report(c.id)} aria-label="Report comment" className="p-1 text-white/35 hover:text-white/70"><Flag size={14} /></button>}
      </li>)}</ul>
    </div>
    {setNickname && <label className="flex items-center gap-2 border-t border-white/10 px-4 pt-2.5 text-xs text-white/55">Posting as<input value={nickname || ""} onChange={(e) => setNickname(e.target.value.slice(0, 24))} maxLength={24} placeholder="Your first name" aria-label="Your name for comments" className="min-w-0 flex-1 border-b border-dashed border-white/20 bg-transparent py-1 text-sm text-white outline-none placeholder:text-white/30" /></label>}
    <form onSubmit={post} className="flex items-center gap-2 border-t border-white/10 p-3">
      {pinAt !== null && <button type="button" onClick={() => setPin((v) => !v)} aria-pressed={pin} title={pin ? "Pinned to this moment. Tap to make it about the whole episode." : "About the whole episode. Tap to pin it to this moment."} className={`min-h-11 flex-none rounded-full px-3 text-xs font-bold tabular-nums ${pin ? "bg-[#ff8a3d] text-[#111013]" : "bg-white/10 text-white/55 line-through"}`}>{clock(pinAt)}</button>}
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={280} placeholder={pin && pinAt !== null ? "Say something about this moment" : "Add a comment"} aria-label="Write a comment" className="min-h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#ff8a3d]" />
      <button type="submit" disabled={!text.trim() || busy} className="min-h-11 rounded-full px-4 text-sm font-semibold bg-white text-[#111013] disabled:opacity-40">{busy ? <Loader2 size={16} className="animate-spin" /> : "Post"}</button>
    </form>
  </Sheet>;
}

/** The sleep timer, opened from the moon on Podscroll's controls row. */
function SleepSheet({ sleepAt, onPick, onClose }: { sleepAt: number | "end" | null; onPick: (v: number | "end" | null) => void; onClose: () => void }) {
  const options: [number | "end" | null, string][] = [[5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], ["end", "End of episode"], [null, "Off"]];
  const now = sleepAt === null ? "Off" : sleepAt === "end" ? "Stops at the end of this episode" : `Stops in ${Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000))} min`;
  return <Sheet title="Sleep timer" onClose={onClose}>
    <p className="px-4 pt-3 text-xs text-white/55">{now}</p>
    <div className="flex flex-col overflow-y-auto px-2 pb-4 pt-1">{options.map(([v, l]) => {
      const on = v === null ? sleepAt === null : v === "end" && sleepAt === "end";
      return <button key={l} type="button" onClick={() => onPick(typeof v === "number" ? Date.now() + v * 60000 : v)} aria-pressed={on} className="flex min-h-12 items-center justify-between rounded-xl px-3 text-left text-[15px] hover:bg-white/5">{l}{on && <Check size={18} />}</button>;
    })}</div>
  </Sheet>;
}

function SettingsSheet({ es, student, update, onClose, sleepAt, setSleep, apple, theme, account }: { es: EarshotData; student: boolean; update: PlayerProps["update"]; onClose: () => void; sleepAt: number | "end" | null; setSleep: (v: number | "end" | null) => void; apple?: boolean; theme: Theme;
  /** Podster: who is signed in, with sign in / sign out. */
  account?: { email: string | null; onSignIn: () => void; onSignOut: () => void } }) {
  const set = (patch: Partial<EarshotData["settings"]>) => update((e) => ({ ...e, settings: { ...e.settings, ...patch } }));
  const Row = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => <div className="flex items-center justify-between gap-3 border-b border-white/10 py-3.5 last:border-0"><div><b className="block text-sm">{title}</b>{sub && <span className="block text-xs text-white/55">{sub}</span>}</div>{children}</div>;
  const Switch = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className={`relative h-7 w-12 flex-none rounded-full transition ${on ? "" : "bg-white/15"}`} style={on ? { background: ACCENT } : undefined}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${on ? "left-6" : "left-1"}`} /></button>;
  const Seg = <T extends number>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) => <div className="flex flex-none rounded-full bg-white/10 p-0.5">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${value === v ? "bg-white text-[#120e14]" : "text-white/70"}`}>{l}</button>)}</div>;
  return <Sheet title="Settings" onClose={onClose}>
    <div className="overflow-y-auto px-4 pb-4">
      {account && <Row title="Account" sub={account.email ? `Signed in as ${account.email}` : "Not signed in"}>
        {account.email
          ? <button type="button" onClick={account.onSignOut} className="flex-none rounded-full bg-white/10 px-4 py-2 text-xs font-semibold">Sign out</button>
          : <button type="button" onClick={account.onSignIn} className="flex-none rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#120e14]">Sign in</button>}
      </Row>}
      <Row title="Appearance" sub={theme === "system" ? "Follows your phone or computer" : theme === "light" ? "Day: light pages" : "Night: dark pages"}>
        <div className="flex flex-none rounded-full bg-white/10 p-0.5">{([["light", "Day"], ["dark", "Night"], ["system", "Auto"]] as [Theme, string][]).map(([v, l]) => <button key={v} type="button" aria-pressed={theme === v} onClick={() => setTheme(v)} className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${theme === v ? "bg-white text-[#120e14]" : "text-white/70"}`}>{l}</button>)}</div>
      </Row>
      {apple && es.settings.adMode !== "auto"
        ? <Row title="Skip ads" sub="Podster is free to listen, with ads. Todo Super App Unlimited skips them for you."><span className="flex-none rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80">Todo Super App Unlimited</span></Row>
        : apple
        ? <Row title="No ads" sub={`Always on. Ads stitched into an episode are cut out, and the rest are skipped the moment they start. Undo any skip${savedWords(adSavedSecs()) ? ` · ${savedWords(adSavedSecs())} of ads skipped so far` : ""}`}>
          <span className="flex-none rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80">On</span>
        </Row>
        : <Row title="Smart ad skip" sub={es.settings.adMode === "auto" ? `Skips ads it's sure about, and asks about the rest. Undo any skip${savedWords(adSavedSecs()) ? ` · ${savedWords(adSavedSecs())} of ads skipped so far` : ""}` : es.settings.adMode === "ask" ? "Shows a Skip button during ads; you decide" : "Ads play normally"}>
        <div className="flex flex-none rounded-full bg-white/10 p-0.5">{([["auto", "Auto"], ["ask", "Ask"], ["off", "Off"]] as [AdMode, string][]).map(([v, l]) => <button key={v} type="button" aria-pressed={es.settings.adMode === v} onClick={() => set({ adMode: v })} className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${es.settings.adMode === v ? "bg-white text-[#120e14]" : "text-white/70"}`}>{l}</button>)}</div>
      </Row>}
      <Row title="Sleep timer" sub={sleepAt === null ? "Off" : sleepAt === "end" ? "Stops at the end of this episode" : `Stops in ${Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000))} min`}>
        <div className="flex flex-none flex-wrap justify-end gap-1">{([[15, "15m"], [30, "30m"], [60, "1h"], ["end", "End"], [null, "Off"]] as [number | "end" | null, string][]).map(([v, l]) =>
          <button key={l} type="button" onClick={() => setSleep(typeof v === "number" ? Date.now() + v * 60000 : v)} aria-pressed={v === null ? sleepAt === null : v === "end" ? sleepAt === "end" : false} className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${(v === null && sleepAt === null) || (v === "end" && sleepAt === "end") ? "bg-white text-[#120e14]" : "bg-white/10 text-white/75"}`}>{l}</button>)}</div>
      </Row>
      <Row title="Voice boost" sub={es.settings.voiceBoost ? "Clearer voices, quieter loud parts. Works on most episodes; a few play as they are" : "Clearer voices and quieter loud parts, great in the car"}><Switch on={es.settings.voiceBoost} label="Voice boost" onClick={() => set({ voiceBoost: !es.settings.voiceBoost })} /></Row>
      <Row title="Hours back counter" sub={(() => { const t = sumKinds(readHoursBack().total); return `Shows the time skipped ads, intros and a faster speed gave back${t >= 60 ? ` · ${hoursWords(t)} so far` : ""}`; })()}><Switch on={es.settings.hoursBack} label="Hours back counter" onClick={() => set({ hoursBack: !es.settings.hoursBack })} /></Row>
      {!student && <Row title="Comments as you listen" sub="Pop up listeners' comments at the moment they're about"><Switch on={es.settings.liveComments} label="Comments as you listen" onClick={() => set({ liveComments: !es.settings.liveComments })} /></Row>}
      <Row title="Speed"><Seg value={es.settings.speed} options={SPEEDS.map((s) => [s, `${s}×`] as [number, string])} onPick={(v) => set({ speed: v })} /></Row>
      <Row title="Skip the intro" sub="Jump past theme music, recaps, teasers and the standard welcome to where the episode starts"><Switch on={es.settings.skipIntro} label="Skip the intro" onClick={() => set({ skipIntro: !es.settings.skipIntro })} /></Row>
      <Row title="Swipe for me after" sub="Move to the next podcast by itself"><Seg value={es.settings.advance} options={[[60, "1 min"], [180, "3 min"], [0, "The end"]]} onPick={(v) => set({ advance: v as 0 | 60 | 180 })} /></Row>
      <Row title="Hide trailers and previews" sub="Leave out trailers, sneak peeks, other shows' promos and anything under 3 minutes"><Switch on={es.settings.hideTeasers} label="Hide trailers and previews" onClick={() => set({ hideTeasers: !es.settings.hideTeasers })} /></Row>
      {/* Podscroll's cover is always edge to edge with no notes under it, so these two don't apply there. */}
      {!apple && <Row title="Full-screen cover" sub="The artwork fills the whole screen while you listen"><Switch on={es.settings.fullCover} label="Full-screen cover" onClick={() => set({ fullCover: !es.settings.fullCover })} /></Row>}
      {!apple && <Row title="Episode notes" sub="Show each episode's description under the cover"><Switch on={es.settings.notes} label="Episode notes" onClick={() => set({ notes: !es.settings.notes })} /></Row>}
      {!student && <Row title="Explicit podcasts" sub="Off by default. Turn on to include shows marked explicit"><Switch on={es.settings.explicit} label="Explicit podcasts" onClick={() => set({ explicit: !es.settings.explicit })} /></Row>}
    </div>
  </Sheet>;
}

// ===========================================================================
// Explore
// ===========================================================================
function Explore({ api, ex, student, pools, poolTick, spots, onGenre, onShow, onEpisode, onResume, onPlayEpisode, onPreviews, onPlayEpisodes, onSaveTopic }: { onPlayEpisodes: (list: PodEpisode[], i: number, title: string) => void; onSaveTopic: (topic: Topic, list: PodEpisode[]) => void; onPreviews: (p: PreviewPick[]) => void; api: PlayerProps["api"]; ex: string; student: boolean; pools: Map<string, PoolShow[]>; poolTick: number; spots: Record<string, Spot>; onGenre: (g: string) => void; onShow: (s: PodShow) => void; onEpisode: (s: PodShow, e: PodEpisode) => void; onResume: (id: string, s: Spot) => void; onPlayEpisode: (s: PodShow, e: PodEpisode) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ shows: PodShow[]; episodes: PodEpisode[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const term = q.trim(); if (term.length < 2) { setRes(null); setErr(""); return; }
    setBusy(true);
    const t = setTimeout(() => { api(`/api/earshot/search?q=${encodeURIComponent(term)}${ex}`).then((b) => { setRes({ shows: b.shows || [], episodes: b.episodes || [] }); setErr(""); }).catch((e) => setErr(e.message)).finally(() => setBusy(false)); }, 450);
    return () => clearTimeout(t);
  }, [q, api, ex]);
  const popular = useMemo(() => { const out: PodShow[] = []; const seen = new Set<string>(); pools.forEach((list) => list.slice(0, 5).forEach((p) => { if (!seen.has(p.show.id)) { seen.add(p.show.id); out.push(p.show); } })); return out.slice(0, 18); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [pools, poolTick]);
  const resume = Object.entries(spots).sort((a, b) => b[1].at - a[1].at).slice(0, 12);
  const genres = GENRES.filter((g) => !student || g.kidSafe);
  const spooky = useMemo(() => [...(pools.get("horror") ?? []), ...(pools.get("truecrime") ?? [])].map((p) => p.show).slice(0, 12), [pools, poolTick]);
  const picks = useMemo(() => previewPicks(pools), [pools, poolTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const asShow = (e: PodEpisode): PodShow => ({ id: e.showId, name: e.show, author: e.author, art: e.art, genre: "culture", appleGenre: "", link: e.link, episodes: 0, explicit: e.explicit, latest: e.date });
  const [subject, setSubject] = useState<string | null>(null);
  if (subject) return <div className="h-full overflow-y-auto px-4 pb-8 pt-16">
    <SubjectView subjectId={subject} api={api} ex={ex} onBack={() => setSubject(null)} onShow={onShow} onPlay={onPlayEpisodes} onSave={onSaveTopic} />
  </div>;
  return <div className="h-full overflow-y-auto px-4 pb-8 pt-16">
    <div className="relative"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any podcast, host or topic" aria-label="Search podcasts" className="min-h-12 w-full rounded-2xl border border-white/10 bg-white/5 pl-10 pr-3 text-base text-white outline-none placeholder:text-white/35 focus:border-[#ff8a3d]" /></div>
    {q.trim().length < 2 && <AiFinder api={api} ex={ex} onShow={onShow} onPlay={onPlayEpisode} />}
    {q.trim().length >= 2 ? <div className="mt-4 flex flex-col gap-1">
      {busy && !res && <div className="grid place-items-center py-8"><Loader2 className="animate-spin" /></div>}
      {err && <p className="py-6 text-center text-sm text-white/60">{err}</p>}
      {res && !res.shows.length && !res.episodes.length && <p className="py-6 text-center text-sm text-white/60">Nothing found for “{q.trim()}”. Try a show's name, a host, or a topic like history or cooking.</p>}
      {!!res?.shows.length && <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-white/40">Shows</p>}
      {res?.shows.map((s) => <Row key={s.id} art={s.art} title={s.name} sub={`${s.author}${GENRE[s.genre] ? ` · ${GENRE[s.genre].name}` : ""}`} onClick={() => onShow(s)} />)}
      {!!res?.episodes.length && <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-white/40">Episodes</p>}
      {res?.episodes.map((e) => <Row key={e.id} art={e.art} title={e.title} sub={`${e.show}${e.secs ? ` · ${durationWords(e.secs)}` : ""}`} onClick={() => onEpisode(asShow(e), e)} />)}
    </div> : <>
      {picks.length >= 3 && <PreviewCard picks={picks} onOpen={() => onPreviews(picks)} />}
      <SubjectGrid student={student} onOpen={(s) => setSubject(s.id)} />
      {!!resume.length && <Shelf title="Continue listening">{resume.map(([id, s]) => <Tile key={id} art={s.art} title={s.title} sub={`${s.show} · ${clock(s.t)} in`} onClick={() => onResume(id, s)} />)}</Shelf>}
      {!!popular.length && <Shelf title="Popular in your genres">{popular.map((s) => <Tile key={s.id} art={s.art} title={s.name} sub={s.author} onClick={() => onShow(s)} />)}</Shelf>}
      {!student && !!spooky.length && <Shelf title="Spooky season">{spooky.map((s) => <Tile key={s.id} art={s.art} title={s.name} sub={s.author} onClick={() => onShow(s)} />)}</Shelf>}
      <h3 className="mt-6 text-lg font-semibold">Browse all genres</h3>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{genres.map((g) => <button key={g.id} type="button" onClick={() => onGenre(g.id)} className="flex h-14 items-center gap-2.5 rounded-xl bg-white/[.03] px-3.5 text-left text-sm font-medium leading-tight text-white/85 ring-1 ring-white/[.06]"><span className="h-2 w-2 flex-none rounded-full" style={{ background: g.color }} />{g.name}</button>)}</div>
    </>}
  </div>;
}
const Row = ({ art, title, sub, onClick }: { art: string; title: string; sub: string; onClick: () => void }) => <button type="button" onClick={onClick} className="grid grid-cols-[52px_1fr] items-center gap-3 rounded-xl p-2 text-left hover:bg-white/5"><img src={art} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-[52px] w-[52px] rounded-lg object-cover" /><span className="min-w-0"><b className="block truncate text-sm">{title}</b><span className="block truncate text-xs text-white/55">{sub}</span></span></button>;
const Shelf = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-6"><h3 className="text-lg font-semibold">{title}</h3><div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{children}</div></section>;
const Tile = ({ art, title, sub, onClick }: { art: string; title: string; sub: string; onClick: () => void }) => <button type="button" onClick={onClick} className="w-32 flex-none text-left"><img src={art} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-32 rounded-xl object-cover" /><b className="mt-1.5 line-clamp-2 text-sm leading-tight">{title}</b><span className="line-clamp-1 text-xs text-white/55">{sub}</span></button>;

// ===========================================================================
// Library
// ===========================================================================
function Library({ es, update, onEditInterests, onOpen, onMode, onPlayDownloads, say }: { es: EarshotData; update: PlayerProps["update"]; onEditInterests: () => void; onOpen: (s: SavedEpisode) => void; onMode: (m: PodMode) => void; onPlayDownloads: (list: SavedEpisode[], i: number) => void; say: (m: string) => void }) {
  const offline = useOfflineAudio();
  const [which, setWhich] = useState<"liked" | "saved" | "following" | "downloads">("liked");
  const downloaded = offline ? offline.episodes().map((d) => d.ep) : [];
  const [asking, setAsking] = useState(false);
  const ranked = GENRES.map((g) => [g, tasteOf(es, g.id)] as const).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = Math.max(1, ranked[0]?.[1] ?? 1);
  const eps = which === "liked" ? es.liked : es.saved;
  return <div className="h-full overflow-y-auto px-4 pb-8 pt-16">
    <div className="flex items-center justify-between gap-3"><h3 className="text-2xl font-semibold">Library</h3><button type="button" onClick={onEditInterests} className="min-h-9 rounded-full bg-white/10 px-4 text-sm font-bold">Edit interests</button></div>
    <ModesHub es={es} onOpen={onMode} />
    {es.settings.hoursBack && <div className="mt-6"><HoursBackCard onHide={() => update((e) => ({ ...e, settings: { ...e.settings, hoursBack: false } }))} /></div>}
    <div className="mt-6 grid grid-cols-3 gap-2">{([["Heard", es.heard.length], ["Liked", es.liked.length], ["Following", es.follows.length]] as const).map(([l, n]) => <div key={l} className="rounded-xl bg-white/[.03] p-3 ring-1 ring-white/[.06]"><b className="block text-xl font-semibold tabular-nums">{n}</b><span className="text-[11px] text-white/40">{l}</span></div>)}</div>
    <h4 className="mt-6 text-sm font-semibold">What your feed has learned</h4>
    <div className="mt-2 flex flex-col gap-2">{ranked.map(([g, v]) => <div key={g.id} className="grid grid-cols-[120px_1fr_32px] items-center gap-2 text-xs"><span className="truncate">{g.name}</span><span className="h-2 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full" style={{ width: `${Math.max(3, (Math.max(0, v) / max) * 100)}%`, background: g.color }} /></span><span className="text-right tabular-nums text-white/45">{Math.round((Math.max(0, v) / max) * 100)}</span></div>)}</div>
    <p className="mt-2 text-xs leading-relaxed text-white/45">Likes, follows, shares and listening raise a genre; quick skips lower it. About one in seven picks is something new on purpose.</p>
    <div className="mt-6 flex flex-wrap gap-1.5">{(offline ? (["liked", "saved", "following", "downloads"] as const) : (["liked", "saved", "following"] as const)).map((w) => <button key={w} type="button" aria-pressed={which === w} onClick={() => setWhich(w)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${which === w ? "bg-white text-[#120e14]" : "bg-white/10 text-white/70"}`}>{w}</button>)}</div>
    {which === "downloads" && offline ? <div className="mt-3">
      {downloaded.length ? <div className="flex flex-col divide-y divide-white/[.06]">{downloaded.map((e, i) => <div key={e.id} className="flex items-center gap-3 py-2">
        <button type="button" onClick={() => onPlayDownloads(downloaded, i)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><img src={e.art} alt="" referrerPolicy="no-referrer" className="h-12 w-12 flex-none rounded-lg object-cover" /><span className="min-w-0"><b className="line-clamp-2 text-sm leading-tight">{e.title}</b><span className="line-clamp-1 text-xs text-white/50">{e.show}</span></span></button>
        <button type="button" aria-label={`Remove download: ${e.title}`} onClick={() => void offline.remove(episodeKey(e.id)).then(() => say("Download removed."))} className="grid h-10 w-10 flex-none place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"><Trash2 size={17} /></button>
      </div>)}</div>
        : <p className="flex flex-col items-center gap-2 py-6 text-center text-sm text-white/55"><Download size={20} />Tap Save on an episode, then Download, to listen without a connection.</p>}
    </div> : <><div className="mt-3 grid grid-cols-3 gap-3">
      {which === "following" ? es.follows.map((s) => <div key={s.id} className="text-left"><img src={s.art} alt="" referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl object-cover" /><b className="mt-1 line-clamp-2 text-xs">{s.name}</b></div>)
        : eps.map((e) => <button key={e.id} type="button" onClick={() => onOpen(e)} className="text-left"><img src={e.art} alt="" referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl object-cover" /><b className="mt-1 line-clamp-2 text-xs leading-tight">{e.title}</b><span className="line-clamp-1 text-[11px] text-white/50">{e.show}</span></button>)}
    </div>
    {((which === "following" && !es.follows.length) || (which !== "following" && !eps.length)) && <p className="py-6 text-center text-sm text-white/55">{which === "liked" ? "Double-tap an episode to like it." : which === "saved" ? "Tap the bookmark to save an episode for later." : "Tap + on a podcast to follow it."}</p>}</>}
    <div className="mt-8">{asking
      ? <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/5 p-3 text-sm"><span className="flex-1">Clear what the feed has learned? Likes, saves and follows stay.</span><button type="button" onClick={() => { update((e) => ({ ...e, taste: Object.fromEntries(e.genres.map((g) => [g, 3])), skipped: [] })); setAsking(false); }} className="rounded-full px-4 py-1.5 font-semibold bg-white text-[#111013]">Reset</button><button type="button" onClick={() => setAsking(false)} className="rounded-full bg-white/10 px-4 py-1.5 font-bold">Cancel</button></div>
      : <button type="button" onClick={() => setAsking(true)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold">Reset recommendations</button>}</div>
  </div>;
}

// ---- Podster Live News Radio, on air: looks and plays like a live news stream. One button (listen or
// stop), no seek bar, no skipping, no swiping; the next bulletin comes on by itself. ----
function PodMark({ size = 30 }: { size?: number }) {
  return <svg width={size} height={size * 0.7} viewBox="0 0 30 21" aria-hidden="true"><rect width="30" height="21" rx="6" fill="#ff6a1f" /><rect x="8" y="7.5" width="2.4" height="6" rx="1.2" fill="#fff" /><rect x="12.2" y="4.5" width="2.4" height="12" rx="1.2" fill="#fff" /><rect x="16.4" y="6.5" width="2.4" height="8" rx="1.2" fill="#fff" /><rect x="20.6" y="8.5" width="2.4" height="4" rx="1.2" fill="#fff" /></svg>;
}
function LiveNews({ ep, next, playing, unlocked, onToggle, onMinimize, onLeave }: { ep: PodEpisode; next: PodEpisode[]; playing: boolean; unlocked: boolean; onToggle: () => void; onMinimize: () => void; onLeave: () => void }) {
  const [clockNow, setClockNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setClockNow(new Date()), 15_000); return () => clearInterval(t); }, []);
  const time = clockNow.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const ago = (() => { const m = Math.round((Date.now() - (Date.parse(ep.date) || Date.now())) / 60000); return m < 2 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`; })();
  const ticker = [ep, ...next].slice(0, 8).map((e) => `${e.show}: ${e.title}`);
  const stop = (e: { stopPropagation: () => void }) => { e.stopPropagation(); };
  return <section role="region" aria-label="Podster Live News Radio, live" data-testid="pod-live-news"
    onWheel={stop}
    className="absolute inset-0 z-[30] flex touch-none select-none flex-col overflow-hidden bg-[#08080c] text-white" style={{ overscrollBehavior: "none" }}>
    <style>{"@keyframes ln-pulse{0%,100%{opacity:1}50%{opacity:.35}}@keyframes ln-bar{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}@keyframes ln-tick{from{transform:translateX(0)}to{transform:translateX(-50%)}}"}</style>
    {ep.art && <img src={ep.art} alt="" aria-hidden referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-3xl" />}
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/80" />
    <header className="relative z-[1] flex items-center justify-between gap-3 px-4 pt-[max(var(--sat,env(safe-area-inset-top,0px)),14px)]">
      <span className="flex min-w-0 items-center gap-2"><PodMark /><span className="truncate text-[17px] font-bold tracking-[-0.03em]">Podster <span className="font-semibold text-white/70">Live News</span></span></span>
      <span className="flex flex-none items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-md bg-[#e5172f] px-2 py-1 text-[12px] font-extrabold tracking-[.12em]" data-testid="pod-live-badge"><span className="h-2 w-2 rounded-full bg-white" style={{ animation: "ln-pulse 1.4s ease-in-out infinite" }} />LIVE</span>
        <button type="button" onClick={onMinimize} aria-label="Keep listening and go back" data-testid="pod-live-minimize" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 backdrop-blur"><ChevronDown size={20} /></button>
      </span>
    </header>

    <div className="relative z-[1] flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="relative">
        {ep.art ? <img src={ep.art} alt="" referrerPolicy="no-referrer" className="h-52 w-52 rounded-3xl object-cover shadow-2xl ring-1 ring-white/10 sm:h-60 sm:w-60" /> : <div className="grid h-52 w-52 place-items-center rounded-3xl bg-white/5"><PodMark size={80} /></div>}
        <span className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[.16em] ring-1 ring-white/10">
          <span className="flex h-3 items-end gap-[2px]" aria-hidden>{[0, 1, 2, 3].map((k) => <span key={k} className="h-full w-[3px] origin-bottom rounded-sm bg-[#ff6a1f]" style={{ animation: playing ? `ln-bar ${0.6 + k * 0.13}s ease-in-out ${k * 0.1}s infinite` : "none", transform: playing ? undefined : "scaleY(.3)" }} />)}</span>
          {playing ? "On air" : "Stopped"}
        </span>
      </div>
      <p className="mt-8 text-[13px] font-semibold uppercase tracking-[.14em] text-[#ff8a4c]">{ep.show}</p>
      <h2 className="mt-1.5 line-clamp-3 max-w-md text-[22px] font-bold leading-tight tracking-[-0.02em]" data-testid="pod-live-title">{ep.title}</h2>
      <p className="mt-2 text-[13px] text-white/55">Bulletin from {ago} · {time}</p>
      <button type="button" onClick={onToggle} aria-label={playing ? "Stop" : "Listen live"} data-testid="pod-live-toggle"
        className={`mt-8 flex h-16 items-center gap-3 rounded-full px-8 text-[17px] font-bold shadow-xl ${playing ? "bg-white/12 ring-1 ring-white/20" : "bg-[#e5172f]"}`}>
        {playing ? <><Pause size={22} fill="currentColor" strokeWidth={0} />Stop</> : <><Play size={22} fill="currentColor" strokeWidth={0} />{unlocked ? "Listen live" : "Tap to listen live"}</>}
      </button>
      {next[0] && <p className="mt-5 max-w-sm truncate text-[13px] text-white/50">Up next: <span className="text-white/75">{next[0].show}</span></p>}
      <p className="mt-2 text-[12px] text-white/40">Everyone on Podster hears the same news, live.</p>
      <button type="button" onClick={onLeave} data-testid="pod-live-off" className="mt-3 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white/55 underline-offset-2 hover:underline">Turn off Live News</button>
    </div>

    <div className="relative z-[1] flex items-stretch overflow-hidden border-t border-white/10 bg-[#e5172f] pb-[env(safe-area-inset-bottom)] text-[13px] font-semibold" aria-hidden>
      <span className="flex flex-none items-center bg-black px-3 py-2.5 text-[11px] font-extrabold tracking-[.14em]">HEADLINES</span>
      <div className="min-w-0 flex-1 overflow-hidden py-2.5">
        <div className="flex w-max whitespace-nowrap" style={{ animation: `ln-tick ${Math.max(30, ticker.join("").length / 4)}s linear infinite` }}>
          {[0, 1].map((k) => <span key={k} className="flex">{ticker.map((t, i) => <span key={i} className="px-4">{t}<span className="pl-4 text-white/60">•</span></span>)}</span>)}
        </div>
      </div>
    </div>
  </section>;
}
