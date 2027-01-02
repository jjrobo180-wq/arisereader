// News as one full-screen swipe page (the owner, Jan 1, 2027: "I want a full swipe page, not the other stuff ... make
// sure to add the menu bar"; the approved prototype, work/newsproto). Opening News shows the stories edge to edge, one
// per screen, with the hub's own menu bar (Home, Tasks, Store, +, Recents, AI, You) still on top of them, as everywhere
// else in the app. Over the story float "News" and the date, the Reels | Paper switch (remembered on the device, and
// the same story stays on screen when it's switched) and ••• (the other ways to read, topics, alerts, refresh and
// search: News.tsx draws that sheet). Under them the tabs Breaking, For you, Blindspots and Local.
// Reels: the whole screen is the story. Paper: the photo on top and the story on a white sheet, with a Left / Center /
// Right switch that shows how each side headlines it. Both: the Left / Center / Right bar, Compare all 3 sides, Save,
// Share, Hide (the outlet, with Undo) and Next. Pictures come from lib/newsPhotos.ts, asked for the story on screen and
// the next few; until one comes (or when there's none) a dark backdrop in the story's color with a simple line drawing.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, BookOpen, Bookmark, BookmarkCheck, ExternalLink, EyeOff, MapPin, MoreHorizontal, Newspaper, Podcast, RefreshCw, Scale, Share2, X } from "lucide-react";
import { StoryMoreSheet, StoryPodcastsSheet, prefetchStoryPods } from "./NewsStorySheets";
import { ago } from "@shared/dailyReads";
import { SIDE_LABEL, addBiasRead, type BiasSide, type ClusterEntry, type NewsCluster } from "@shared/newsBias";
import { bingAtOwnSize, type NewsPhoto } from "@shared/newsStoryPhotos";
import { useNewsPhotos } from "@/lib/newsPhotos";
import { setNewsTrimToken, useTrimmedPhoto } from "@/lib/newsPhotoTrim";
import { lockPageScroll } from "@/lib/scrollLock";
import { glyphFor } from "./newsGlyphs";
import "./newsSwipe.css";

export type SwipeStyle = "reels" | "paper";
export type SwipeTabId = "breaking" | "top" | "blindspots" | "local";

const STYLE_KEY = "arise-news-swipe-style";
const HINT_KEY = "arise-news-swipe-hint";
const readStyle = (): SwipeStyle => {
  try { return localStorage.getItem(STYLE_KEY) === "paper" ? "paper" : "reels"; } catch { return "reels"; }
};
const saveStyle = (s: SwipeStyle) => { try { localStorage.setItem(STYLE_KEY, s); } catch { /* private mode */ } };

/** The bar at the bottom of a hub: any look's, and the plain floating one (the same test as the podcast feed's). */
const BAR = '[data-phone-bar], nav[data-duo-chrome][data-testid$="tab-bar"]';
/** How many stories after the one on screen get their picture asked for. */
const PHOTOS_AHEAD = 3;
/** How many of a story's outlets are asked for a picture. */
const PHOTO_OUTLETS = 3;
/** The story's lead and up to two more outlets telling it (one entry each), the lead first. */
export function photoEntries(c: NewsCluster): ClusterEntry[] {
  const out: ClusterEntry[] = [];
  for (const e of [c.lead, ...(c.all ?? [])]) {
    if (!e?.link || out.some((o) => o.link === e.link || (!!o.source && o.source === e.source))) continue;
    out.push(e);
    if (out.length >= PHOTO_OUTLETS) break;
  }
  return out;
}
/** A search engine's small copy of a photo (Bing News's), not the publisher's own. */
export const isThumbnail = (src: string) => /^https:\/\/([a-z0-9-]+\.)*bing\.(com|net)\/th\b/i.test(src) || /^https:\/\/tse\d*\.mm\.bing\.net\//i.test(src);
/** 3 a publisher's own photo, 2 a thumbnail of it, 1 a free photo of the subject, 0 none. */
export const photoRank = (p: NewsPhoto | null | undefined) => (!p ? 0 : p.kind === "article" ? (isThumbnail(p.src) ? 2 : 3) : 1);
/** Narrower than this (in the picture's own pixels) a photo would look soft spread over the whole screen: it's shown
 *  framed at a size it's sharp at, over a blurred copy of itself. */
const SHARP_WIDTH = 720;

export function BiasBar({ l, c, r, large = false, className = "" }: { l: number; c: number; r: number; large?: boolean; className?: string }) {
  return (
    <div className={`nsf-bias-bar ${large ? "nsf-bias-bar-lg" : ""} ${className}`} role="img" aria-label={`Left ${l}%, Center ${c}%, Right ${r}%`}>
      {l > 0 && <i style={{ width: `${l}%`, background: "var(--nsf-bias-l, #3b6cf6)" }} />}
      {c > 0 && <i style={{ width: `${c}%`, background: "var(--nsf-bias-c, #7b8190)" }} />}
      {r > 0 && <i style={{ width: `${r}%`, background: "var(--nsf-bias-r, #d64545)" }} />}
    </div>
  );
}

/** The story's picture: the backdrop first, the feed's own picture while the lookup runs, then the looked-up one
 *  (fading in). A picture that won't load is dropped, and the one under it shows. */
function StoryPicture({ cluster, photo, className = "" }: { cluster: NewsCluster; photo: NewsPhoto | null | undefined; className?: string }) {
  const g = glyphFor(cluster.lead.title, cluster.topic);
  const own = cluster.lead.image || "";
  const found = photo?.src ? bingAtOwnSize(photo.src) : "";
  const [bad, setBad] = useState<Record<string, true>>({});
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  const [small, setSmall] = useState<Record<string, boolean>>({});
  const showOwn = !!own && !bad[own] && own !== found;
  const showFound = !!found && !bad[found];
  const anyLoaded = (showFound && loaded[found]) || (showOwn && loaded[own]);
  const took = (src: string) => (img: HTMLImageElement) => {
    const w = img.naturalWidth || 0;
    setSmall((m) => (m[src] === (w > 0 && w < SHARP_WIDTH) ? m : { ...m, [src]: w > 0 && w < SHARP_WIDTH }));
    setLoaded((m) => ({ ...m, [src]: true }));
  };
  return (
    <div className={`nsf-pic ${className}`} style={{ background: `radial-gradient(120% 80% at 30% 20%, ${g.tint[0]}, ${g.tint[1]})` }}>
      {!anyLoaded && (
        <svg className="nsf-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={g.d} /></svg>
      )}
      {showOwn && <TrimmedImg src={own} loaded={!!loaded[own]} framed={!!small[own]} onLoad={took(own)} onError={() => setBad((m) => ({ ...m, [own]: true }))} />}
      {showFound && <TrimmedImg src={found} loaded={!!loaded[found]} framed={!!small[found]} onLoad={took(found)} onError={() => setBad((m) => ({ ...m, [found]: true }))} />}
    </div>
  );
}

/** A story's photo without the plain bands some pictures come with (lib/newsPhotoTrim.ts), so it fills the screen
 *  edge to edge. It fades in once it's settled. A small one is framed at a size it's sharp at, over a blurred copy of
 *  itself, rather than stretched soft across the screen. */
function TrimmedImg({ src, loaded, framed, onLoad, onError }: { src: string; loaded: boolean; framed: boolean; onLoad: (img: HTMLImageElement) => void; onError: () => void }) {
  const shown = useTrimmedPhoto(src);
  const on = loaded && shown.ready ? "is-in" : "";
  if (!framed) return <img src={shown.src} alt="" decoding="async" referrerPolicy="no-referrer" className={on} onLoad={(e) => onLoad(e.currentTarget)} onError={onError} />;
  return <>
    <img src={shown.src} alt="" decoding="async" referrerPolicy="no-referrer" className={`nsf-pic-blur ${on}`} aria-hidden="true" />
    <img src={shown.src} alt="" decoding="async" referrerPolicy="no-referrer" className={`nsf-pic-framed ${on}`} onLoad={(e) => onLoad(e.currentTarget)} onError={onError} />
  </>;
}

/** Compare all 3 sides: how the left, the center and the right headline the story (Reels, Paper and Live). */
export function StorySidesSheet({
  cluster, saved, onSave, onClose, onOpenArticle, onShare,
}: {
  cluster: NewsCluster;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
  onOpenArticle: (entry: ClusterEntry) => void;
  onShare: (title: string, url: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    const release = lockPageScroll();
    return () => { window.removeEventListener("keydown", onKey, true); release(); };
  }, [onClose]);
  const pct: Record<BiasSide, number> = { L: cluster.l, C: cluster.c, R: cluster.r };

  const sheet = (
    <div className="nsf-sheet-wrap" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="news-sides-sheet">
      <section className="nsf-sheet" role="dialog" aria-modal="true" aria-labelledby="nsf-sides-title">
        <div className="nsf-grab" aria-hidden />
        <button type="button" onClick={onClose} aria-label="Close" className="nsf-close"><X size={16} /></button>
        <h2 id="nsf-sides-title">Compare all 3 sides</h2>
        <p className="nsf-sub">
          {cluster.outlets} {cluster.outlets === 1 ? "outlet is" : "outlets are"} covering this story{cluster.factuality !== "Unknown" ? ` · Factuality: ${cluster.factuality}` : ""}.
          {cluster.blindspot ? ` ${cluster.blindspot}.` : ""}
        </p>
        <p className="nsf-sheet-lead">{cluster.lead.title}</p>
        <BiasBar l={cluster.l} c={cluster.c} r={cluster.r} large />
        {cluster.singleSource && <p className="nsf-sub nsf-tight">Only one outlet in this feed has it so far. This is that outlet's rating; no other sides are made up.</p>}
        {(["L", "C", "R"] as BiasSide[]).map((side) => {
          const entries = cluster.sides[side] ?? [];
          return (
            <div key={side} className={`nsf-side nsf-side-${side}`}>
              <h3><span>{SIDE_LABEL[side]}</span><span>{pct[side]}% of coverage</span></h3>
              {entries.length ? entries.map((e) => (
                <a key={e.link} href={e.link} target="_blank" rel="noopener noreferrer" onClick={() => onOpenArticle(e)}>
                  <p>{e.title} <ExternalLink size={12} className="nsf-inline-icon" /></p>
                  <small>{e.source} · {e.known ? e.meta.lean : "Unrated outlet"}{e.meta.factuality !== "Unknown" ? ` · ${e.meta.factuality}` : ""}{e.meta.owner && e.meta.owner !== "Unknown" ? ` · ${e.meta.owner}` : ""}</small>
                </a>
              )) : <p className="nsf-none">No {SIDE_LABEL[side].toLowerCase()} outlets yet.</p>}
            </div>
          );
        })}
        <div className="nsf-sheet-btns">
          <button type="button" onClick={onSave} aria-pressed={saved}>{saved ? <><BookmarkCheck size={16} />Saved</> : <><Bookmark size={16} />Save</>}</button>
          <button type="button" onClick={() => onShare(cluster.lead.title, cluster.lead.link)}><Share2 size={15} />Share</button>
          <button type="button" className="nsf-go" onClick={onClose}>Done</button>
        </div>
      </section>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
}

/** Full screen under the hub's menu bar on a phone; in the page, filling the window's height, beside a computer's
 *  sidebar (where there's no bar and the sidebar has to stay). `bar` is the room the bar takes at the bottom, in the
 *  feed's own points (a phone look draws the page at .88, quiet-menu.css). */
function useFit(ref: RefObject<HTMLElement | null>) {
  const [fit, setFit] = useState(() => ({ screen: typeof window === "undefined" || window.innerWidth < 1024, bar: -1, height: 0 }));
  const measure = useCallback(() => {
    const bar = document.querySelector<HTMLElement>(BAR);
    const barShown = !!bar && getComputedStyle(bar).display !== "none" && bar.getClientRects().length > 0;
    const screen = barShown || window.innerWidth < 768;
    const el = ref.current;
    let scale = 1, height = 0, room = 0;
    if (el) {
      const r = el.getBoundingClientRect();
      if (screen) { if (el.clientWidth > 0 && window.innerWidth > 0) scale = el.clientWidth / window.innerWidth; }
      else if (r.width > 0 && el.clientWidth > 0) scale = el.clientWidth / r.width;
      if (!screen) height = Math.max(520, Math.round((window.innerHeight - Math.max(0, r.top + window.scrollY) - 16) * scale));
    }
    if (barShown && bar) room = Math.max(0, Math.round((window.innerHeight - bar.getBoundingClientRect().top) * scale));
    setFit((f) => (f.screen === screen && f.bar === room && f.height === height ? f : { screen, bar: room, height }));
  }, [ref]);
  useLayoutEffect(() => {
    measure();
    const again = window.setTimeout(measure, 400);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.clearTimeout(again); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, [measure, fit.screen]);
  return fit;
}

const blindNote = (c: NewsCluster) =>
  c.blindspot === "Blindspot for the Left" ? `Blindspot for the left: ${c.r}% of the coverage is from the right.`
    : c.blindspot === "Blindspot for the Right" ? `Blindspot for the right: ${c.l}% of the coverage is from the left.` : "";
/** A short summary, when the feed gives one with the story. */
const summaryOf = (e: ClusterEntry) => ((e as ClusterEntry & { summary?: string }).summary || "").trim();

type Props = {
  clusters: NewsCluster[];
  blindspotCount: number;
  activeTab: SwipeTabId;
  onSelectTab: (tab: SwipeTabId) => void;
  /** A followed word, a search or another topic picked in ••• (shown after Local, with a way back to For you). */
  extraTab?: { label: string } | null;
  onClearExtra?: () => void;
  place: string;
  onSavePlace: (next: string) => void;
  busy: boolean;
  error: string;
  /** When the feed was last fetched, for Breaking's "Updated x min ago". */
  updatedAt: string;
  /** New stories the quiet refresh found, and showing them. */
  fresh: number;
  onShowNew: () => void;
  onRefresh: () => void;
  /** Opens the ••• sheet (News.tsx). */
  onMenu: () => void;
  /** Whether the ••• sheet is open (the arrow keys leave the stories alone then). */
  menuOpen?: boolean;
  /** The signed-in token, for the picture lookup. */
  token: string | null | undefined;
  isSaved: (link: string) => boolean;
  onToggleSave: (entry: ClusterEntry, topic: string) => void;
  onMute: (source: string) => void;
  onUnmute: (source: string) => void;
  onOpen: (id: string) => void;
  onShare: (title: string, url: string) => void;
  readIdFor: (link: string) => string;
};

export default function NewsSwipeFeed({
  clusters, blindspotCount, activeTab, onSelectTab, extraTab, onClearExtra, place, onSavePlace, busy, error, updatedAt,
  fresh, onShowNew, onRefresh, onMenu, menuOpen = false, token, isSaved, onToggleSave, onMute, onUnmute, onOpen, onShare, readIdFor,
}: Props) {
  const [style, setStyle] = useState<SwipeStyle>(() => readStyle());
  const [index, setIndex] = useState(0);
  const [lensMap, setLensMap] = useState<Record<string, BiasSide>>({});
  const [placeInput, setPlaceInput] = useState(place);
  const [modalCluster, setModalCluster] = useState<NewsCluster | null>(null);
  /** Read more and Podcasts (NewsStorySheets.tsx), for one story. */
  const [moreCluster, setMoreCluster] = useState<NewsCluster | null>(null);
  const [podsCluster, setPodsCluster] = useState<NewsCluster | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  const [hint, setHint] = useState(() => { try { return !localStorage.getItem(HINT_KEY); } catch { return false; } });
  const [now, setNow] = useState(() => Date.now());

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<number | null>(null);
  const touching = useRef(false);
  const correcting = useRef(false);
  const lastIndex = useRef(0);
  const indexRef = useRef(0);
  indexRef.current = index;
  const fit = useFit(rootRef);

  useEffect(() => { setPlaceInput(place); }, [place]);
  // "Updated x min ago" counts up.
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(t); }, []);
  // On a phone the feed is the screen: the hub behind it holds still.
  useEffect(() => (fit.screen ? lockPageScroll({ fixed: true }) : undefined), [fit.screen]);

  const say = (text: string, undo?: () => void) => setToast({ text, undo, n: Date.now() });
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), toast.undo ? 4200 : 2600); return () => window.clearTimeout(t); }, [toast]);

  const scrollToIndex = useCallback((i: number, smooth: boolean) => {
    const el = scrollerRef.current;
    if (el && el.clientHeight > 0) el.scrollTo({ top: i * el.clientHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // Reels ⇄ Paper keeps the story that's on screen.
  const pickStyle = (next: SwipeStyle) => {
    if (next === style) return;
    setStyle(next);
    saveStyle(next);
    const keep = indexRef.current;
    window.requestAnimationFrame(() => scrollToIndex(keep, false));
  };

  // A new tab starts at its first story.
  useEffect(() => { setIndex(0); lastIndex.current = 0; scrollToIndex(0, false); }, [activeTab, extraTab?.label, scrollToIndex]);
  // Fewer stories (an outlet hidden): stay on the same spot, or the last one.
  useEffect(() => {
    if (!clusters.length) return;
    if (indexRef.current > clusters.length - 1) { const last = clusters.length - 1; setIndex(last); lastIndex.current = last; scrollToIndex(last, false); }
  }, [clusters.length, scrollToIndex]);

  const commit = useCallback((forceSnap = false) => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight <= 0 || clusters.length === 0) return;
    const h = el.clientHeight;
    const i = Math.max(0, Math.min(clusters.length - 1, Math.round(el.scrollTop / h)));
    if (forceSnap && !touching.current && !correcting.current) {
      const target = i * h;
      if (Math.abs(el.scrollTop - target) > 2) {
        correcting.current = true;
        el.scrollTo({ top: target, behavior: "smooth" });
        window.setTimeout(() => { correcting.current = false; }, 280);
      }
    }
    if (i !== lastIndex.current) { lastIndex.current = i; setIndex(i); }
  }, [clusters.length]);

  const scheduleSettle = useCallback((delay = 140) => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => { settleTimer.current = null; if (!touching.current) commit(true); }, delay);
  }, [commit]);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (el && el.clientHeight > 0) {
      const i = Math.max(0, Math.min(clusters.length - 1, Math.round(el.scrollTop / el.clientHeight)));
      if (i !== lastIndex.current) { lastIndex.current = i; setIndex(i); }
      if (hint && el.scrollTop > 20) { setHint(false); try { localStorage.setItem(HINT_KEY, "1"); } catch { /* private mode */ } }
    }
    scheduleSettle(140);
  };

  const goTo = useCallback((i: number) => {
    if (!clusters.length) return;
    const next = Math.max(0, Math.min(clusters.length - 1, i));
    setIndex(next); lastIndex.current = next;
    scrollToIndex(next, true);
  }, [clusters.length, scrollToIndex]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onEnd = () => { if (!touching.current) commit(true); };
    const onTouchStart = () => { touching.current = true; correcting.current = false; if (settleTimer.current !== null) { window.clearTimeout(settleTimer.current); settleTimer.current = null; } };
    const onTouchEnd = () => { touching.current = false; scheduleSettle(160); };
    el.addEventListener("scrollend", onEnd);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("scrollend", onEnd);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    };
  }, [commit, scheduleSettle, clusters.length, style]);

  // The arrow keys on a computer: up and down a story (not while typing, or while a sheet is open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalCluster || moreCluster || podsCluster || menuOpen || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!fit.screen) {
        const r = rootRef.current?.getBoundingClientRect();
        if (!r || r.bottom < 80 || r.top > window.innerHeight - 80) return;
      }
      if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); goTo(indexRef.current + 1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); goTo(indexRef.current - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, modalCluster, moreCluster, podsCluster, menuOpen, fit.screen]);

  // Pictures: the story on screen, the one before it and the next few (not the whole feed at once). Kept once found,
  // so a story scrolled past keeps its picture.
  // Each story's picture is asked for from up to three of the outlets telling it, so a publisher's own full-size
  // photo is used when the lead's site only gave a small thumbnail, or none (the owner, Jan 2, 2027: "Some news shows
  // no pictures others show horrible quality").
  const wanted = useMemo(() => clusters.slice(Math.max(0, index - 1), index + 1 + PHOTOS_AHEAD).flatMap((c) => photoEntries(c).map((e) => ({ link: e.link, title: e.title, source: e.source }))), [clusters, index]);
  const wantedKey = wanted.map((w) => w.link).join("\n");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const photoItems = useMemo(() => wanted, [wantedKey]);
  const looked = useNewsPhotos(token, photoItems);
  useEffect(() => { setNewsTrimToken(token); }, [token]);
  // The podcasts about the story on screen, asked for once it has stayed there a moment, so the Podcasts button opens
  // with them ready (the owner, Jan 2, 2027: "It takes forever to get the podcast about this story").
  const onScreen = clusters[index]?.lead;
  useEffect(() => {
    if (!onScreen?.title) return;
    const t = window.setTimeout(() => prefetchStoryPods(onScreen.title, onScreen.source || "", token), 1200);
    return () => window.clearTimeout(t);
  }, [onScreen?.title, onScreen?.source, token]);
  const [photos, setPhotos] = useState<Record<string, NewsPhoto | null>>({});
  useEffect(() => {
    const add: Record<string, NewsPhoto | null> = {};
    for (const [k, v] of Object.entries(looked || {})) if (v !== undefined && photos[k] !== v) add[k] = v;
    if (Object.keys(add).length) setPhotos((p) => ({ ...p, ...add }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [looked]);
  /** The best picture any of the story's outlets has: a publisher's own full-size photo first, then a thumbnail, then a
   *  free photo; undefined while the best one may still be coming, null when none has any. */
  const photoOf = (c: NewsCluster): NewsPhoto | null | undefined => {
    let best: NewsPhoto | null = null, waiting = false;
    for (const e of photoEntries(c)) {
      const p = e.link in photos ? photos[e.link] : looked?.[e.link];
      if (p === undefined) { waiting = true; continue; }
      if (p && photoRank(p) > photoRank(best)) best = p;
    }
    if (best && photoRank(best) === 3) return best;
    return waiting ? best ?? undefined : best;
  };

  const recordOpen = (entry: ClusterEntry) => { onOpen(readIdFor(entry.link)); addBiasRead(entry.meta.side); };
  const hide = (source: string) => {
    if (!source) return;
    onMute(source);
    say(`Hiding ${source}`, () => { onUnmute(source); });
  };
  const share = (title: string, url: string) => onShare(title, url);
  const save = (entry: ClusterEntry, c: NewsCluster) => {
    const was = isSaved(entry.link);
    onToggleSave(entry, c.topic);
    say(was ? "Removed from saved" : "Saved to your reading list");
  };

  const localLabel = place ? place.split(",")[0].trim() : "Local";
  const needsPlace = activeTab === "local" && !extraTab && !place.trim();
  const isReels = style === "reels";
  const dateLine = new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const updated = updatedAt ? ago(updatedAt, now) : "";

  const tabs: Array<{ id: SwipeTabId; label: string; count?: number; dot?: boolean }> = [
    { id: "breaking", label: "Breaking", dot: true },
    { id: "top", label: "For you" },
    { id: "blindspots", label: "Blindspots", count: blindspotCount > 0 ? blindspotCount : undefined },
    { id: "local", label: localLabel },
  ];

  const badgeOf = (c: NewsCluster) =>
    (activeTab === "breaking" && !extraTab) || c.breaking ? <span className="nsf-badge nsf-b-break"><i className="nsf-dot" aria-hidden />BREAKING</span>
      : c.blindspot ? <span className="nsf-badge nsf-b-blind">BLINDSPOT</span>
        : (activeTab === "local" && !extraTab && place) ? <span className="nsf-badge nsf-b-local">{localLabel}</span> : null;
  const kindOf = (c: NewsCluster) =>
    (activeTab === "breaking" && !extraTab) || c.breaking ? <><i className="nsf-dot" aria-hidden />Breaking</> : c.blindspot ? "Blindspot" : activeTab === "local" && !extraTab && place ? localLabel : extraTab ? extraTab.label : "For you";

  // The Paper switch: which side's headline shows (the lead's side first).
  const lensFor = (c: NewsCluster): BiasSide => {
    const chosen = lensMap[c.id];
    if (chosen) return chosen;
    if (c.sides[c.lead.meta.side]?.length) return c.lead.meta.side;
    return (["C", "L", "R"] as BiasSide[]).find((s) => c.sides[s]?.length) ?? "C";
  };

  const credit = (p: NewsPhoto | null | undefined) => (p?.credit ? <span className="nsf-credit">Photo: {p.credit}</span> : null);
  const biasLabels = (c: NewsCluster) => (
    <div className="nsf-lab"><span className="l">Left {c.l}%</span><span className="c">Center {c.c}%</span><span className="r">Right {c.r}%</span></div>
  );

  /** Read more and Podcasts, under the story (Reels and Paper). */
  const storyButtons = (c: NewsCluster) => (
    <div className="nsf-more-row">
      <button type="button" onClick={() => setMoreCluster(c)} data-testid="news-read-more"><BookOpen size={17} aria-hidden />Read more</button>
      <button type="button" onClick={() => setPodsCluster(c)} data-testid="news-podcasts"><Podcast size={17} aria-hidden />Podcasts</button>
    </div>
  );

  const renderReels = (c: NewsCluster, i: number) => {
    const saved = isSaved(c.lead.link);
    const photo = photoOf(c);
    const sum = summaryOf(c.lead);
    const note = blindNote(c);
    return (
      <article key={c.id} className="nsf-card" aria-label={`Story ${i + 1} of ${clusters.length}`} data-testid="news-slide-reels">
        <StoryPicture cluster={c} photo={photo} className="nsf-pic-full" />
        <div className="nsf-fade" aria-hidden />
        <div className="nsf-body">
          <div className="nsf-meta">
            {badgeOf(c)}
            {c.lead.source && <span className="nsf-chip">{c.lead.source}</span>}
            <span>{c.lead.published ? ago(c.lead.published, now) : c.topic} · {c.outlets} {c.outlets === 1 ? "outlet" : "outlets"}</span>
          </div>
          <h2 className="nsf-hl"><button type="button" onClick={() => setModalCluster(c)}>{c.lead.title}</button></h2>
          {sum && <p className="nsf-sum">{sum}</p>}
          {note && <p className="nsf-blind">{note}</p>}
          <div className="nsf-bias"><BiasBar l={c.l} c={c.c} r={c.r} />{biasLabels(c)}</div>
          {storyButtons(c)}
          <div className="nsf-foot">
            <a href={c.lead.link} target="_blank" rel="noopener noreferrer" onClick={() => recordOpen(c.lead)} className="nsf-out">Read on {c.lead.source || "the site"}<ExternalLink size={13} aria-hidden /></a>
            <span className="nsf-count">{i + 1} / {clusters.length}</span>
          </div>
          {credit(photo)}
        </div>
        <div className="nsf-rail">
          <button type="button" className="nsf-act" onClick={() => setModalCluster(c)} aria-label="Compare all 3 sides"><span className="nsf-c"><Scale size={22} /></span>3 Sides</button>
          <button type="button" className="nsf-act" onClick={() => save(c.lead, c)} aria-pressed={saved} aria-label={saved ? "Saved" : "Save story"}><span className="nsf-c">{saved ? <BookmarkCheck size={22} /> : <Bookmark size={22} />}</span>{saved ? "Saved" : "Save"}</button>
          <button type="button" className="nsf-act" onClick={() => share(c.lead.title, c.lead.link)} aria-label="Share story"><span className="nsf-c"><Share2 size={21} /></span>Share</button>
          {c.lead.source && <button type="button" className="nsf-act" onClick={() => hide(c.lead.source)} aria-label={`Hide ${c.lead.source}`}><span className="nsf-c"><EyeOff size={21} /></span>Hide</button>}
          <button type="button" className="nsf-act" onClick={() => goTo(i + 1)} disabled={i >= clusters.length - 1} aria-label="Next story"><span className="nsf-c"><ArrowDown size={22} /></span></button>
        </div>
      </article>
    );
  };

  const renderPaper = (c: NewsCluster, i: number) => {
    const lens = lensFor(c);
    const entry = c.sides[lens]?.[0] ?? null;
    const shown = entry ?? c.lead;
    const saved = isSaved(shown.link);
    const photo = photoOf(c);
    const sum = summaryOf(shown) || summaryOf(c.lead);
    const note = blindNote(c);
    const pct: Record<BiasSide, number> = { L: c.l, C: c.c, R: c.r };
    return (
      <article key={c.id} className="nsf-card nsf-paper" aria-label={`Story ${i + 1} of ${clusters.length}`} data-testid="news-slide-paper">
        <StoryPicture cluster={c} photo={photo} className="nsf-pic-top" />
        <div className="nsf-pmeta"><span>{kindOf(c)}{c.lead.published ? ` · ${ago(c.lead.published, now)}` : ""}</span><span>{c.outlets} {c.outlets === 1 ? "source" : "sources"}</span></div>
        <div className="nsf-psheet" data-light-island="">
          <div className="nsf-srow"><b>{shown.source} · {shown.known ? shown.meta.lean : "Unrated outlet"}</b>{shown.meta.factuality !== "Unknown" && <span>Factuality: {shown.meta.factuality}</span>}</div>
          <div className="nsf-seg" role="group" aria-label="See the headline from">
            {(["L", "C", "R"] as BiasSide[]).map((k) => (
              <button key={k} type="button" className={`nsf-seg-${k}`} aria-pressed={lens === k}
                onClick={() => { setLensMap((m) => ({ ...m, [c.id]: k })); if (c.sides[k]?.length) addBiasRead(k); }}>
                {SIDE_LABEL[k]} {pct[k]}%
              </button>
            ))}
          </div>
          <div className="nsf-pmid">
            {entry ? <>
              <h2 className="nsf-hl"><button type="button" onClick={() => setModalCluster(c)}>{entry.title}</button></h2>
              <p className="nsf-side-note">How {SIDE_LABEL[lens].toLowerCase()} outlets headline it{c.outlets > 1 ? ` · ${entry.source}` : ""}</p>
            </> : <>
              <h2 className="nsf-hl nsf-hl-none">No {SIDE_LABEL[lens].toLowerCase()} outlets yet</h2>
              <p className="nsf-side-note">None of the {SIDE_LABEL[lens].toLowerCase()}-leaning outlets in this feed has this story. Try the other sides.</p>
            </>}
            {sum && <p className="nsf-sum">{sum}</p>}
            {note && <p className="nsf-blind">{note}</p>}
          </div>
          <div className="nsf-bias"><BiasBar l={c.l} c={c.c} r={c.r} />{biasLabels(c)}</div>
          <div className="nsf-pbtns">
            <button type="button" className="nsf-go" onClick={() => setModalCluster(c)}>Compare all 3 sides</button>
            <button type="button" onClick={() => save(shown, c)} aria-pressed={saved}>{saved ? "Saved" : "Save"}</button>
            <button type="button" onClick={() => goTo(i + 1)} disabled={i >= clusters.length - 1} aria-label="Next story"><ArrowDown size={18} /></button>
          </div>
          {storyButtons(c)}
          <div className="nsf-foot">
            <a href={shown.link} target="_blank" rel="noopener noreferrer" onClick={() => recordOpen(shown)} className="nsf-out">{photo?.credit ? `Photo: ${photo.credit}` : <>Read on {shown.source || "the site"}<ExternalLink size={13} aria-hidden /></>}</a>
            <span className="nsf-count">{i + 1} / {clusters.length}</span>
          </div>
        </div>
      </article>
    );
  };

  // Nothing to swipe yet: the town to ask for, an error, loading or all caught up (the top bar and tabs stay).
  const emptyBody = (() => {
    if (needsPlace) {
      return (
        <div className="nsf-empty" data-testid="news-needs-place">
          <span className="nsf-empty-icon"><MapPin size={26} /></span>
          <h2>Where are you?</h2>
          <p>Type your town or city to see its news.</p>
          <form onSubmit={(e) => { e.preventDefault(); const v = placeInput.trim().slice(0, 60); if (v) onSavePlace(v); }} className="nsf-place">
            <input value={placeInput} onChange={(e) => setPlaceInput(e.target.value)} placeholder="Denver, CO" aria-label="Your town or city" enterKeyHint="go" />
            <button type="submit">Show</button>
          </form>
        </div>
      );
    }
    if (error) {
      return (
        <div className="nsf-empty">
          <span className="nsf-empty-icon"><Newspaper size={26} /></span>
          <h2>No news right now</h2>
          <p>{error}</p>
          <button type="button" className="nsf-empty-btn" onClick={onRefresh}>Try again</button>
        </div>
      );
    }
    if (busy && !clusters.length) {
      return (
        <div className="nsf-empty" aria-busy="true">
          <RefreshCw size={24} className="nsf-spin" />
          <p>{activeTab === "breaking" ? "Getting breaking news…" : activeTab === "local" ? `Getting ${localLabel} news…` : "Getting the news…"}</p>
        </div>
      );
    }
    return (
      <div className="nsf-empty">
        <h2>You're all caught up</h2>
        <p>New stories show up here as they break.</p>
        <button type="button" className="nsf-empty-btn" onClick={onRefresh}>Refresh</button>
      </div>
    );
  })();

  // The top bar: the same for Reels and Paper, floating over the story.
  const topControls = (
    <header className="nsf-top">
      <div className="nsf-row">
        <div className="nsf-brand"><b>News</b><span>{dateLine}</span></div>
        <div className="nsf-mode" role="group" aria-label="Story style" data-testid="news-swipe-style-toggle">
          <button type="button" onClick={() => pickStyle("reels")} aria-pressed={isReels} data-testid="news-style-reels">Reels</button>
          <button type="button" onClick={() => pickStyle("paper")} aria-pressed={!isReels} data-testid="news-style-paper">Paper</button>
        </div>
        <button type="button" className="nsf-ib" onClick={onMenu} aria-label="More: other ways to read, topics, alerts and search" aria-haspopup="dialog" data-testid="news-more">
          <MoreHorizontal size={20} />
        </button>
      </div>
      <div className="nsf-tabs" role="tablist" aria-label="News sections" data-testid="news-swipe-tabs">
        {tabs.map((t) => {
          const on = !extraTab && activeTab === t.id;
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on} className="nsf-tab" data-testid={`news-swipe-tab-${t.id}`} onClick={() => onSelectTab(t.id)}>
              {t.dot && <span className="nsf-dot" aria-hidden />}
              {t.id === "local" && <MapPin size={15} aria-hidden />}
              <span>{t.label}</span>
              {typeof t.count === "number" && <span className="nsf-n">{t.count}</span>}
            </button>
          );
        })}
        {extraTab && (
          <span className="nsf-tab nsf-tab-extra" role="tab" aria-selected="true">
            <span>{extraTab.label}</span>
            {onClearExtra && <button type="button" onClick={onClearExtra} aria-label={`Close ${extraTab.label}`}><X size={14} /></button>}
          </span>
        )}
      </div>
      {activeTab === "breaking" && !extraTab && (
        <div className="nsf-live" data-testid="news-live-line">
          <b>LIVE</b>
          <span>{updated ? `Updated ${updated}` : busy ? "Updating…" : "Updated just now"}{clusters.length ? ` · following ${clusters.length} ${clusters.length === 1 ? "story" : "stories"}` : ""}</span>
        </div>
      )}
    </header>
  );

  const hasStories = !needsPlace && !error && clusters.length > 0;
  const frameStyle = {
    ...(fit.bar >= 0 ? { ["--nsf-bar" as string]: `${fit.bar}px` } : {}),
    ...(!fit.screen && fit.height ? { height: fit.height } : {}),
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`nsf-root ${fit.screen ? "nsf-screen" : "nsf-docked"}`}
      style={frameStyle}
      data-testid="news-swipe-feed"
      data-clock-clear={fit.screen ? "" : undefined}
      data-style={style}
    >
      {topControls}
      {hasStories ? (
        <div ref={scrollerRef} onScroll={onScroll} className="nsf-feed" role="region" aria-label={`News stories (${isReels ? "Reels" : "Paper"})`} aria-live="polite">
          {clusters.map((c, i) => (isReels ? renderReels(c, i) : renderPaper(c, i)))}
        </div>
      ) : <div className="nsf-feed nsf-feed-empty">{emptyBody}</div>}

      {fresh > 0 && hasStories && (
        <button type="button" className="nsf-newpill" data-testid="news-new-stories" onClick={() => { onShowNew(); setIndex(0); lastIndex.current = 0; window.requestAnimationFrame(() => scrollToIndex(0, true)); }}>
          <ArrowUp size={15} />{fresh} new {fresh === 1 ? "story" : "stories"}
        </button>
      )}
      {hint && hasStories && clusters.length > 1 && <div className="nsf-hint" aria-hidden>Swipe up for the next story</div>}
      {toast && (
        <div key={toast.n} className="nsf-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}
        </div>
      )}

      {modalCluster && (
        <StorySidesSheet
          cluster={modalCluster}
          saved={isSaved(modalCluster.lead.link)}
          onSave={() => onToggleSave(modalCluster.lead, modalCluster.topic)}
          onClose={() => setModalCluster(null)}
          onOpenArticle={recordOpen}
          onShare={onShare}
        />
      )}
      {moreCluster && (
        <StoryMoreSheet
          cluster={moreCluster}
          photoSrc={photoOf(moreCluster)?.src}
          token={token}
          saved={isSaved(moreCluster.lead.link)}
          onSave={() => save(moreCluster.lead, moreCluster)}
          onShare={onShare}
          onOpenArticle={recordOpen}
          onPodcasts={() => { const c = moreCluster; setMoreCluster(null); setPodsCluster(c); }}
          onClose={() => setMoreCluster(null)}
        />
      )}
      {podsCluster && <StoryPodcastsSheet cluster={podsCluster} token={token} onClose={() => setPodsCluster(null)} />}
    </div>
  );
}
