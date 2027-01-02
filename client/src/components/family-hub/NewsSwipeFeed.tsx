// Combined News Swipe Feed (Prototype 01 "Reels" + Prototype 02 "Paper") with Both Sides / Ground News coverage.
// Users toggle freely between full-bleed Reels and split Photo + Paper card mode (persisted on device).
// Both modes share the exact same top tabs: Breaking | For you | Blindspots | Local (never hidden on either mode).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown, ArrowUp, Bookmark, BookmarkCheck, ExternalLink, EyeOff, MapPin,
  Maximize2, Minimize2, Newspaper, RefreshCw, Scale, Share2, X,
} from "lucide-react";
import { ago } from "@shared/dailyReads";
import {
  SIDE_COLOR, SIDE_LABEL, addBiasRead, biasSplit, readBiasCounts,
  type BiasCounts, type BiasSide, type ClusterEntry, type NewsCluster,
} from "@shared/newsBias";
import { lockPageScroll } from "@/lib/scrollLock";
import "./newsSwipe.css";

export type SwipeStyle = "reels" | "paper";
export type SwipeTabId = "breaking" | "top" | "blindspots" | "local";

const STYLE_KEY = "arise-news-swipe-style";
const readStyle = (): SwipeStyle => {
  try { return localStorage.getItem(STYLE_KEY) === "paper" ? "paper" : "reels"; } catch { return "reels"; }
};
const saveStyle = (s: SwipeStyle) => { try { localStorage.setItem(STYLE_KEY, s); } catch { /* private mode */ } };

const tintSoft = (hex: string) => {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "rgba(225,29,72,0.34)";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},0.34)`;
};

function initials(name: string) {
  const parts = name.replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "N";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function BiasBar({ l, c, r, large = false, className = "" }: { l: number; c: number; r: number; large?: boolean; className?: string }) {
  return (
    <div className={`nsf-bias-bar ${large ? "nsf-bias-bar-lg" : ""} ${className}`} role="img" aria-label={`Left ${l}%, Center ${c}%, Right ${r}%`}>
      {l > 0 && <div style={{ width: `${l}%`, background: "var(--nsf-bias-l, #2563eb)" }} />}
      {c > 0 && <div style={{ width: `${c}%`, background: "var(--nsf-bias-c, #6b7280)" }} />}
      {r > 0 && <div style={{ width: `${r}%`, background: "var(--nsf-bias-r, #dc2626)" }} />}
    </div>
  );
}

/** Optional real RSS photo with graceful fallback onto a crisp editorial typography backdrop. */
function StoryBackdrop({ cluster, color, mode }: { cluster: NewsCluster; color: string; mode: SwipeStyle }) {
  const [failed, setFailed] = useState(false);
  const url = cluster.lead.image;
  useEffect(() => { setFailed(false); }, [url]);
  const hasPhoto = Boolean(url && !failed);
  const canvasClass = mode === "reels" ? "nsf-reels-canvas" : "nsf-paper-canvas";

  return (
    <div className={`absolute inset-0 overflow-hidden ${canvasClass}`} style={{ ["--nsf-tint-soft" as string]: tintSoft(color) }}>
      {hasPhoto ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="pointer-events-none flex h-full w-full flex-col justify-between p-5 select-none">
          <div />
          <div className="flex items-center justify-end pr-2 opacity-[0.11]">
            <span className="font-black tracking-tighter text-white" style={{ fontSize: mode === "reels" ? 132 : 88, lineHeight: 0.9 }}>
              {initials(cluster.lead.source)}
            </span>
          </div>
          <div />
        </div>
      )}
      {mode === "reels" ? (
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.58) 0%, rgba(0,0,0,.14) 26%, rgba(0,0,0,.22) 48%, rgba(0,0,0,.88) 80%, rgba(0,0,0,.97) 100%)" }} />
      ) : (
        <div className="absolute inset-x-0 bottom-0 h-20" style={{ background: "linear-gradient(transparent, rgba(0,0,0,.64))" }} />
      )}
    </div>
  );
}

/** Shared 3-Sides Comparison bottom sheet / modal (used by Reels, Paper, and Live timeline). */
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
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const release = lockPageScroll();
    return () => { window.removeEventListener("keydown", onKey); release(); };
  }, [onClose]);

  const sheet = (
    <div
      className="nsf-sheet fixed inset-0 z-[920] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compare coverage across outlets"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={{ background: "var(--nsf-bg)", color: "var(--nsf-text)", borderColor: "var(--nsf-line)" }}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: "var(--nsf-line)" }}>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {cluster.breaking && <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white"><span className="h-1.5 w-1.5 rounded-full bg-white" />Breaking</span>}
              <span className="uppercase tracking-wider" style={{ color: "var(--nsf-sub)" }}>
                {cluster.topic}{cluster.lead.published ? ` · ${ago(cluster.lead.published)}` : ""}
              </span>
              {cluster.blindspot ? (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10.5px] font-extrabold text-zinc-950">{cluster.blindspot}</span>
              ) : cluster.singleSource ? (
                <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold" style={{ background: "var(--nsf-raised)", color: "var(--nsf-sub)" }}>Single source</span>
              ) : (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">Multi-source</span>
              )}
            </div>
            <h2 className="text-[17px] font-extrabold leading-snug tracking-tight" style={{ color: "var(--nsf-ink)" }}>{cluster.lead.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition hover:opacity-80"
            style={{ borderColor: "var(--nsf-line)", color: "var(--nsf-ink)" }}
          >
            <X size={17} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2 rounded-2xl border p-3.5" style={{ borderColor: "var(--nsf-line)", background: "var(--nsf-raised)" }}>
            <div className="flex items-center justify-between text-xs font-bold">
              <span style={{ color: "var(--nsf-ink)" }}>{cluster.outlets} {cluster.outlets === 1 ? "outlet" : "outlets"} reporting</span>
              <span style={{ color: "var(--nsf-sub)" }}>Factuality: {cluster.factuality}</span>
            </div>
            <BiasBar l={cluster.l} c={cluster.c} r={cluster.r} large />
            <div className="flex justify-between text-xs font-bold tabular-nums">
              <span style={{ color: "var(--nsf-bias-l)" }}>Left {cluster.l}% ({cluster.counts.L})</span>
              <span style={{ color: "var(--nsf-bias-c)" }}>Center {cluster.c}% ({cluster.counts.C})</span>
              <span style={{ color: "var(--nsf-bias-r)" }}>Right {cluster.r}% ({cluster.counts.R})</span>
            </div>
            {cluster.singleSource && (
              <p className="pt-0.5 text-[11px] leading-snug" style={{ color: "var(--nsf-sub)" }}>
                Only one outlet in this feed matched so far. Showing that outlet's bias rating — no extra perspectives fabricated.
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            {(["L", "C", "R"] as BiasSide[]).map((side) => {
              const entries = cluster.sides[side] ?? [];
              const accent = SIDE_COLOR[side];
              if (!entries.length) {
                return (
                  <div
                    key={side}
                    className="rounded-xl border border-dashed px-3.5 py-2.5 text-xs"
                    style={{ borderColor: "var(--nsf-line)", borderLeftWidth: 4, borderLeftColor: accent, color: "var(--nsf-sub)" }}
                  >
                    <strong style={{ color: "var(--nsf-ink)" }}>{SIDE_LABEL[side]}:</strong> No {SIDE_LABEL[side].toLowerCase()}-leaning outlet found for this story in the current feed.
                  </div>
                );
              }
              return entries.map((e) => (
                <a
                  key={e.link}
                  href={e.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onOpenArticle(e)}
                  className="block rounded-xl border p-3.5 transition hover:opacity-90"
                  style={{ borderColor: "var(--nsf-line)", borderLeftWidth: 4, borderLeftColor: accent, background: "var(--nsf-bg)" }}
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <span style={{ color: "var(--nsf-ink)" }}>
                      {e.source} · <span style={{ color: accent }}>{e.known ? e.meta.lean : "Unrated outlet"}</span>
                    </span>
                    <span style={{ color: "var(--nsf-sub)" }}>
                      {e.meta.factuality !== "Unknown" ? `${e.meta.factuality} · ` : ""}{e.meta.owner}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold leading-snug" style={{ color: "var(--nsf-ink)" }}>{e.title}</span>
                    <ExternalLink size={14} className="mt-0.5 shrink-0 opacity-60" />
                  </div>
                </a>
              ));
            })}
          </div>
        </div>

        <div className="flex gap-2 border-t px-5 py-3.5" style={{ borderColor: "var(--nsf-line)", paddingBottom: "max(0.875rem, var(--sab, env(safe-area-inset-bottom)))" }}>
          <button
            type="button"
            onClick={onSave}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold"
            style={{ borderColor: "var(--nsf-line)", background: "var(--nsf-raised)", color: "var(--nsf-ink)" }}
          >
            {saved ? <><BookmarkCheck size={16} />Saved</> : <><Bookmark size={16} />Save</>}
          </button>
          <button
            type="button"
            onClick={() => onShare(cluster.lead.title, cluster.lead.link)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-bold"
            style={{ borderColor: "var(--nsf-line)", background: "var(--nsf-raised)", color: "var(--nsf-ink)" }}
          >
            <Share2 size={15} />Share
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-1 items-center justify-center rounded-xl text-sm font-bold"
            style={{ background: "var(--nsf-ink)", color: "var(--nsf-bg)" }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
}

type Props = {
  clusters: NewsCluster[];
  rawCount: number;
  blindspotCount: number;
  activeTab: SwipeTabId;
  onSelectTab: (tab: SwipeTabId) => void;
  place: string;
  onSavePlace: (next: string) => void;
  busy: boolean;
  error: string;
  onRefresh: () => void;
  color: string;
  isSaved: (link: string) => boolean;
  onToggleSave: (entry: ClusterEntry, topic: string) => void;
  onMute: (source: string) => void;
  onOpen: (id: string) => void;
  onShare: (title: string, url: string) => void;
  readIdFor: (link: string) => string;
};

export default function NewsSwipeFeed({
  clusters, blindspotCount, activeTab, onSelectTab, place, onSavePlace,
  busy, error, onRefresh, color, isSaved, onToggleSave, onMute, onOpen, onShare, readIdFor,
}: Props) {
  const [style, setStyle] = useState<SwipeStyle>(() => readStyle());
  const [expanded, setExpanded] = useState(false);
  const [index, setIndex] = useState(0);
  const [lensMap, setLensMap] = useState<Record<string, BiasSide>>({});
  const [placeInput, setPlaceInput] = useState(place);
  const [modalCluster, setModalCluster] = useState<NewsCluster | null>(null);
  const [biasCounts, setBiasCounts] = useState<BiasCounts>(() => readBiasCounts());

  const scrollerRef = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<number | null>(null);
  const touching = useRef(false);
  const correcting = useRef(false);
  const lastIndex = useRef(-1);

  useEffect(() => { setPlaceInput(place); }, [place]);

  const pickStyle = (next: SwipeStyle) => {
    setStyle(next);
    saveStyle(next);
    // Keep current story aligned when toggling between Reels and Paper.
    window.requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (el && el.clientHeight > 0) el.scrollTo({ top: index * el.clientHeight, behavior: "auto" });
    });
  };

  const resetScroll = useCallback(() => {
    setIndex(0);
    lastIndex.current = 0;
    const el = scrollerRef.current;
    if (el) el.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => { resetScroll(); }, [activeTab, resetScroll]);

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
    if (i !== lastIndex.current) {
      lastIndex.current = i;
      setIndex(i);
    }
  }, [clusters.length]);

  const scheduleSettle = useCallback((delay = 140) => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      if (!touching.current) commit(true);
    }, delay);
  }, [commit]);

  const goTo = useCallback((i: number) => {
    const el = scrollerRef.current;
    if (!el || !clusters.length) return;
    const next = Math.max(0, Math.min(clusters.length - 1, i));
    setIndex(next);
    lastIndex.current = next;
    el.scrollTo({ top: next * el.clientHeight, behavior: "smooth" });
  }, [clusters.length]);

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
  }, [commit, scheduleSettle, clusters.length, style, expanded]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalCluster) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "Escape" && expanded) { setExpanded(false); return; }
      if (!expanded) {
        const r = scrollerRef.current?.getBoundingClientRect();
        if (!r || r.bottom < 80 || r.top > window.innerHeight - 80) return;
      }
      if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); goTo(index + 1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); goTo(index - 1); }
    };
    window.addEventListener("keydown", onKey);
    if (!expanded) return () => window.removeEventListener("keydown", onKey);
    const release = lockPageScroll({ fixed: true });
    return () => { window.removeEventListener("keydown", onKey); release(); };
  }, [expanded, goTo, index, modalCluster]);

  const recordOpen = (entry: ClusterEntry) => {
    onOpen(readIdFor(entry.link));
    setBiasCounts((prev) => addBiasRead(entry.meta.side, prev));
  };

  const split = useMemo(() => biasSplit(biasCounts), [biasCounts]);
  const localLabel = place ? place.split(",")[0].trim() : "Local";
  const needsPlace = activeTab === "local" && !place.trim();
  const isReels = style === "reels";

  const tabs: Array<{ id: SwipeTabId; label: string; count?: number; dot?: boolean }> = [
    { id: "breaking", label: "Breaking", dot: true },
    { id: "top", label: "For you" },
    { id: "blindspots", label: "Blindspots", count: blindspotCount > 0 ? blindspotCount : undefined },
    { id: "local", label: localLabel },
  ];

  // Shared top bar rendered identically for BOTH Reels (01) and Paper (02).
  const topControls = (
    <div
      className={`z-30 flex flex-col gap-2 px-3 pb-2.5 ${expanded ? "pt-[max(0.75rem,var(--sat,env(safe-area-inset-top)))]" : "pt-3"} ${isReels ? "nsf-full-top absolute inset-x-0 top-0" : "nsf-paper-top shrink-0 border-b"}`}
    >
      {/* Row 1: Style Toggle (Reels vs Paper) + Balance + Fullscreen */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`inline-flex rounded-full p-0.5 text-[11.5px] font-bold ${isReels ? "bg-black/45 text-white/80 backdrop-blur-md ring-1 ring-white/20" : "ring-1"}`}
          style={isReels ? undefined : { background: "var(--nsf-pill-bg)", borderColor: "var(--nsf-line)", color: "var(--nsf-pill-ink)" }}
          role="group"
          aria-label="Swipe feed style"
          data-testid="news-swipe-style-toggle"
        >
          <button
            type="button"
            onClick={() => pickStyle("reels")}
            aria-pressed={isReels}
            data-testid="news-style-reels"
            className={`min-h-8 rounded-full px-3 transition ${isReels ? "bg-white text-zinc-950 shadow-sm" : ""}`}
          >
            Reels
          </button>
          <button
            type="button"
            onClick={() => pickStyle("paper")}
            aria-pressed={!isReels}
            data-testid="news-style-paper"
            className={`min-h-8 rounded-full px-3 transition ${!isReels ? "shadow-sm" : ""}`}
            style={!isReels ? { background: "var(--nsf-pill-on-bg)", color: "var(--nsf-pill-on-ink)" } : undefined}
          >
            Paper
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {split.total > 0 && (
            <span
              className={`hidden rounded-full px-2.5 py-1 text-[10.5px] font-bold tabular-nums sm:inline-flex ${isReels ? "bg-black/45 text-white/90 backdrop-blur-md ring-1 ring-white/15" : ""}`}
              style={isReels ? undefined : { background: "var(--nsf-pill-bg)", color: "var(--nsf-sub)" }}
              title="Your personal reading balance on this device"
            >
              You: {split.l}L · {split.c}C · {split.r}R
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh headlines"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${isReels ? "bg-black/45 text-white backdrop-blur-md ring-1 ring-white/20 hover:bg-black/65" : "hover:opacity-80"}`}
            style={isReels ? undefined : { background: "var(--nsf-pill-bg)", color: "var(--nsf-ink)" }}
          >
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Exit full screen" : "Open full screen"}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${isReels ? "bg-black/45 text-white backdrop-blur-md ring-1 ring-white/20 hover:bg-black/65" : "hover:opacity-80"}`}
            style={isReels ? undefined : { background: "var(--nsf-pill-bg)", color: "var(--nsf-ink)" }}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* Row 2: Shared Topic Tabs — ALWAYS visible on BOTH Reels and Paper */}
      <div className="nsf-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Swipe feed sections" data-testid="news-swipe-tabs">
        {tabs.map((t) => {
          const on = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              data-testid={`news-swipe-tab-${t.id}`}
              onClick={() => onSelectTab(t.id)}
              className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
                isReels
                  ? on
                    ? "bg-white text-zinc-950 shadow"
                    : "bg-black/45 text-white/90 backdrop-blur-md ring-1 ring-white/15 hover:bg-black/65"
                  : on
                    ? "shadow-sm"
                    : "ring-1"
              }`}
              style={!isReels ? (on
                ? { background: "var(--nsf-pill-on-bg)", color: "var(--nsf-pill-on-ink)" }
                : { background: "var(--nsf-pill-bg)", color: "var(--nsf-pill-ink)", borderColor: "var(--nsf-line)" }) : undefined}
            >
              {t.dot && <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-red-600" : "bg-red-500"} ${t.id === "breaking" ? "animate-pulse motion-reduce:animate-none" : ""}`} />}
              {t.id === "local" && <MapPin size={12} />}
              <span>{t.label}</span>
              {typeof t.count === "number" && (
                <span className={`rounded-full px-1.5 text-[10px] font-extrabold tabular-nums ${on ? "bg-amber-400 text-zinc-950" : "bg-amber-500/20 text-amber-500"}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  // Pick headline entry for Paper inline L / C / R framing toggle.
  const activeEntryFor = (cluster: NewsCluster): { side: BiasSide; entry: ClusterEntry } => {
    const chosen = lensMap[cluster.id];
    if (chosen && cluster.sides[chosen]?.length) return { side: chosen, entry: cluster.sides[chosen]![0] };
    const fallbackOrder: BiasSide[] = ["C", "L", "R"];
    for (const s of fallbackOrder) {
      if (cluster.sides[s]?.length) return { side: s, entry: cluster.sides[s]![0] };
    }
    return { side: cluster.lead.meta.side, entry: cluster.lead };
  };

  const renderReelsSlide = (s: NewsCluster, i: number) => {
    const saved = isSaved(s.lead.link);
    return (
      <section key={s.id} className="nsf-slide bg-black text-white" data-testid="news-slide-reels">
        <StoryBackdrop cluster={s} color={s.breaking ? "#dc2626" : color} mode="reels" />

        {/* Right Floating Rail */}
        <div className={`absolute right-3 z-20 flex flex-col items-center gap-3 text-[11px] font-bold ${expanded ? "bottom-[max(5.2rem,calc(var(--sab,env(safe-area-inset-bottom))+4.2rem))]" : "bottom-20"}`}>
          <button type="button" onClick={() => setModalCluster(s)} className="flex flex-col items-center gap-1" aria-label="Compare 3 sides">
            <span className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
              <Scale size={18} />
            </span>
            <span>{s.outlets > 1 ? `${s.outlets} Sides` : "Bias"}</span>
          </button>
          <button type="button" onClick={() => onToggleSave(s.lead, s.topic)} className="flex flex-col items-center gap-1" aria-label={saved ? "Saved" : "Save story"}>
            <span className={`grid h-11 w-11 place-items-center rounded-full border border-white/25 backdrop-blur-md ${saved ? "bg-white text-zinc-950" : "bg-white/15 text-white"}`}>
              {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
            </span>
            <span>{saved ? "Saved" : "Save"}</span>
          </button>
          <button type="button" onClick={() => onShare(s.lead.title, s.lead.link)} className="flex flex-col items-center gap-1" aria-label="Share story">
            <span className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
              <Share2 size={17} />
            </span>
            <span>Share</span>
          </button>
          {s.lead.source && (
            <button type="button" onClick={() => onMute(s.lead.source)} className="flex flex-col items-center gap-1" aria-label={`Hide ${s.lead.source}`}>
              <span className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md">
                <EyeOff size={15} />
              </span>
              <span>Hide</span>
            </button>
          )}
          {i < clusters.length - 1 && (
            <button type="button" onClick={() => goTo(i + 1)} className="flex flex-col items-center gap-1" aria-label="Next story">
              <span className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-white/15 backdrop-blur-md">
                <ArrowDown size={16} />
              </span>
            </button>
          )}
        </div>

        {/* Bottom Editorial Overlay */}
        <div className={`absolute left-4 right-[74px] z-20 space-y-2.5 ${expanded ? "bottom-[max(1.5rem,var(--sab,env(safe-area-inset-bottom)))]" : "bottom-5"}`}>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            {s.breaking && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />Breaking
              </span>
            )}
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 backdrop-blur-md">{s.lead.source}</span>
            <span className="text-white/80">
              {s.lead.published ? ago(s.lead.published) : s.topic} · {s.outlets} {s.outlets === 1 ? "source" : "outlets"}
            </span>
            {s.blindspot && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10.5px] font-extrabold text-zinc-950">{s.blindspot}</span>}
          </div>

          <button type="button" onClick={() => setModalCluster(s)} className="block w-full text-left">
            <h2 className="text-[22px] font-extrabold leading-[1.18] tracking-tight text-white drop-shadow sm:text-[26px]">{s.lead.title}</h2>
          </button>

          <div className="space-y-1.5 pt-1">
            <BiasBar l={s.l} c={s.c} r={s.r} large />
            <div className="flex justify-between text-[11px] font-bold tabular-nums text-white/90">
              <span style={{ color: "#93c5fd" }}>Left {s.l}%</span>
              <span style={{ color: "#d4d4d8" }}>Center {s.c}%</span>
              <span style={{ color: "#fca5a5" }}>Right {s.r}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5 text-[11px] text-white/65">
            <a
              href={s.lead.link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => recordOpen(s.lead)}
              className="inline-flex items-center gap-1 font-bold text-white/90 underline-offset-2 hover:underline"
            >
              Read on {s.lead.source} <ExternalLink size={12} />
            </a>
            <span className="tabular-nums">{i + 1} / {clusters.length}</span>
          </div>
        </div>
      </section>
    );
  };

  const renderPaperSlide = (s: NewsCluster, i: number) => {
    const active = activeEntryFor(s);
    const saved = isSaved(active.entry.link);
    return (
      <section key={s.id} className="nsf-slide flex flex-col" style={{ background: "var(--nsf-bg)", color: "var(--nsf-text)" }} data-testid="news-slide-paper">
        {/* Top ~40% Visual Header */}
        <div className="relative h-[38%] shrink-0 overflow-hidden bg-zinc-950">
          <StoryBackdrop cluster={s} color={s.breaking ? "#dc2626" : color} mode="paper" />
          <div className="absolute inset-x-3.5 bottom-3 flex items-center justify-between gap-2 text-[11px] font-bold text-white">
            <div className="flex flex-wrap items-center gap-1.5">
              {s.breaking && (
                <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />Breaking
                </span>
              )}
              <span className="rounded-md bg-black/55 px-2 py-0.5 backdrop-blur">
                {s.topic}{s.lead.published ? ` · ${ago(s.lead.published)}` : ""}
              </span>
            </div>
            {s.blindspot ? (
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10.5px] font-extrabold text-zinc-950">{s.blindspot}</span>
            ) : (
              <span className="rounded-md bg-black/50 px-2 py-0.5 text-white/90 backdrop-blur">
                {s.outlets} {s.outlets === 1 ? "source" : "sources"}
              </span>
            )}
          </div>
        </div>

        {/* Bottom ~62% Crisp Paper Card */}
        <div className={`flex min-h-0 flex-1 flex-col justify-between p-4 ${expanded ? "pb-[max(1.25rem,var(--sab,env(safe-area-inset-bottom)))]" : ""}`}>
          <div className="min-h-0 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--nsf-sub)" }}>
              <span className="font-bold" style={{ color: "var(--nsf-ink)" }}>
                {active.entry.source} · {active.entry.known ? active.entry.meta.lean : "Unrated outlet"}
              </span>
              <span>{active.entry.meta.factuality !== "Unknown" ? `Factuality: ${active.entry.meta.factuality}` : "Local / independent"}</span>
            </div>

            {/* Inline Left / Center / Right Framing Switcher */}
            <div className="grid grid-cols-3 gap-1 rounded-xl p-0.5 text-[11.5px] font-bold" style={{ background: "var(--nsf-raised)" }}>
              {(["L", "C", "R"] as BiasSide[]).map((k) => {
                const count = s.sides[k]?.length || 0;
                const pct = k === "L" ? s.l : k === "C" ? s.c : s.r;
                const selected = active.side === k;
                const bg = k === "L" ? "var(--nsf-bias-l)" : k === "C" ? "var(--nsf-bias-c)" : "var(--nsf-bias-r)";
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={!count}
                    onClick={() => {
                      setLensMap((m) => ({ ...m, [s.id]: k }));
                      setBiasCounts((prev) => addBiasRead(k, prev));
                    }}
                    className={`min-h-8 rounded-lg px-1 tabular-nums transition ${!count ? "cursor-not-allowed opacity-40" : ""}`}
                    style={selected ? { background: bg, color: "#fff" } : { color: "var(--nsf-sub)" }}
                  >
                    {SIDE_LABEL[k]} {pct}%
                  </button>
                );
              })}
            </div>

            <button type="button" onClick={() => setModalCluster(s)} className="block w-full text-left">
              <h2 className="nsf-clamp-3 text-[19px] font-extrabold leading-snug tracking-tight sm:text-[22px]" style={{ color: "var(--nsf-ink)" }}>
                {active.entry.title}
              </h2>
            </button>

            <p className="text-xs leading-relaxed" style={{ color: "var(--nsf-sub)" }}>
              {s.singleSource
                ? `Only ${active.entry.source} matched this headline so far. Tap Compare to inspect its bias & ownership.`
                : `Covered by ${s.outlets} outlets (${s.counts.L} Left · ${s.counts.C} Center · ${s.counts.R} Right). Tap a lens above to compare wording.`}
            </p>
          </div>

          <div className="space-y-2.5 border-t pt-2.5" style={{ borderColor: "var(--nsf-line)" }}>
            <BiasBar l={s.l} c={s.c} r={s.r} />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalCluster(s)}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition hover:opacity-90"
                style={{ background: "var(--nsf-ink)", color: "var(--nsf-bg)" }}
              >
                <Scale size={14} />{s.outlets > 1 ? `Compare ${s.outlets} sides` : "Bias & source info"}
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(active.entry, s.topic)}
                className="flex h-10 items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold"
                style={{ background: "var(--nsf-raised)", color: "var(--nsf-ink)" }}
                aria-label={saved ? "Saved" : "Save"}
              >
                {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                <span className="hidden sm:inline">{saved ? "Saved" : "Save"}</span>
              </button>
              <button
                type="button"
                onClick={() => onShare(active.entry.title, active.entry.link)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ background: "var(--nsf-raised)", color: "var(--nsf-ink)" }}
                aria-label="Share"
              >
                <Share2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => goTo(i + 1)}
                disabled={i >= clusters.length - 1}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-35"
                style={{ background: "var(--nsf-raised)", color: "var(--nsf-ink)" }}
                aria-label="Next story"
              >
                <ArrowDown size={15} />
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--nsf-sub)" }}>
              <a
                href={active.entry.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordOpen(active.entry)}
                className="inline-flex items-center gap-1 font-bold hover:underline"
                style={{ color: "var(--nsf-ink)" }}
              >
                Open article <ExternalLink size={11} />
              </a>
              <span className="tabular-nums">{i + 1} / {clusters.length}</span>
            </div>
          </div>
        </div>
      </section>
    );
  };

  // Empty / loading / local town prompt states keep topControls (Style Toggle + ALL 4 tabs) visible!
  const emptyBody = (() => {
    if (needsPlace) {
      return (
        <div className={`flex h-full flex-col items-center justify-center px-6 text-center ${isReels ? "pt-24 text-white" : ""}`}>
          <div className={`mb-3 grid h-14 w-14 place-items-center rounded-2xl ${isReels ? "bg-white/15" : ""}`} style={!isReels ? { background: "var(--nsf-raised)", color: "var(--nsf-ink)" } : undefined}>
            <MapPin size={24} />
          </div>
          <h3 className="text-lg font-extrabold">Add your town for Local news</h3>
          <p className={`mt-1 max-w-xs text-sm ${isReels ? "text-white/75" : ""}`} style={!isReels ? { color: "var(--nsf-sub)" } : undefined}>
            Your local headlines will show up right here in both Reels and Paper mode.
          </p>
          <form
            onSubmit={(e) => { e.preventDefault(); const v = placeInput.trim().slice(0, 60); if (v) onSavePlace(v); }}
            className="mt-4 flex w-full max-w-xs gap-2"
          >
            <input
              value={placeInput}
              onChange={(e) => setPlaceInput(e.target.value)}
              placeholder="Denver, CO"
              aria-label="Your town or city"
              className="min-h-11 flex-1 rounded-xl border border-black/15 bg-white px-3.5 text-sm font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-violet-500"
            />
            <button type="submit" className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700">Show</button>
          </form>
        </div>
      );
    }
    if (error) {
      return (
        <div className={`flex h-full flex-col items-center justify-center px-6 text-center ${isReels ? "pt-24 text-white" : ""}`}>
          <Newspaper size={28} className="mb-3 opacity-60" />
          <h3 className="text-lg font-extrabold">No news right now</h3>
          <p className="mt-1 max-w-xs text-sm opacity-75">{error}</p>
          <button type="button" onClick={onRefresh} className="mt-4 min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white">Try again</button>
        </div>
      );
    }
    if (busy && !clusters.length) {
      return (
        <div className={`flex h-full flex-col items-center justify-center gap-3 px-6 ${isReels ? "pt-24 text-white" : ""}`}>
          <RefreshCw size={22} className="animate-spin opacity-75" />
          <p className="text-sm font-semibold opacity-80">
            {activeTab === "breaking" ? "Loading breaking news…" : activeTab === "local" ? `Loading ${localLabel} news…` : "Getting headlines…"}
          </p>
        </div>
      );
    }
    return (
      <div className={`flex h-full flex-col items-center justify-center px-6 text-center ${isReels ? "pt-24 text-white" : ""}`}>
        <Newspaper size={28} className="mb-3 opacity-60" />
        <h3 className="text-lg font-extrabold">No stories here yet</h3>
        <p className="mt-1 max-w-xs text-sm opacity-75">Switch tabs above or refresh for the latest headlines.</p>
      </div>
    );
  })();

  const frame = (
    <div
      className={`nsf-root flex flex-col overflow-hidden ${
        expanded
          ? "fixed inset-0 z-[480]"
          : "relative h-[calc(100dvh-16rem)] min-h-[540px] max-h-[760px] rounded-[2rem] shadow-[0_18px_50px_#17152b22] ring-1 ring-black/10"
      }`}
      style={{ background: isReels ? "#09090c" : "var(--nsf-bg)" }}
      data-testid="news-swipe-feed"
      data-style={style}
    >
      {topControls}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {needsPlace || error || (busy && !clusters.length) || !clusters.length ? (
          emptyBody
        ) : (
          <div
            ref={scrollerRef}
            onScroll={() => scheduleSettle(140)}
            className="nsf-scroller"
            role="region"
            aria-label={`Swipe news feed (${isReels ? "Reels" : "Paper"})`}
          >
            {clusters.map((s, i) => (isReels ? renderReelsSlide(s, i) : renderPaperSlide(s, i)))}
          </div>
        )}
      </div>

      {/* Desktop quick step controls inline below Reels / Paper when not expanded */}
      {!expanded && clusters.length > 1 && (
        <div
          className={`flex items-center justify-between border-t px-4 py-2 text-xs font-bold ${isReels ? "border-white/10 bg-[#0d0d11] text-white/80" : ""}`}
          style={isReels ? undefined : { borderColor: "var(--nsf-line)", background: "var(--nsf-card)", color: "var(--nsf-sub)" }}
        >
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 disabled:opacity-35 hover:opacity-100">
            <ArrowUp size={13} />Prev
          </button>
          <span className="tabular-nums">
            {index + 1} / {clusters.length} · {isReels ? "Full-bleed Reels" : "Photo + Paper"}
          </span>
          <button type="button" onClick={() => goTo(index + 1)} disabled={index >= clusters.length - 1} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 disabled:opacity-35 hover:opacity-100">
            Next<ArrowDown size={13} />
          </button>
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
    </div>
  );

  return expanded && typeof document !== "undefined" ? createPortal(frame, document.body) : frame;
}
