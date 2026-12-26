import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle, BarChart3, Bell, BookPlus, Brain, CheckCircle2, ChevronRight, Eye, FileSearch, Gift,
  ChevronLeft, GraduationCap, MessageSquare, PartyPopper, RefreshCw, School, Settings, ShieldCheck, TrendingUp, UserPlus, Users, X,
  Palmtree,
} from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { onNotificationsRefresh, relativeTime, sessionToken } from "@/lib/notifications";
import { notifSkin, notifWords, quietLookNow } from "@/components/notifSkins";
import "@/components/notifSkins.css";
import { CONNECT_INVITE_URL, type FeedCategory, type FeedItem, type FeedResponse } from "@shared/notifications";
import { addDismissals, cleanKeys, dismissedKeys, isLocalKey, parseDismissals, type Dismissal } from "@shared/notificationDismiss";

/** The kind of thing an item links to; each page decides where that goes. */
export type ActionableType = string;

export type NotificationCounts = { actionCount: number; updateCount: number; unreadCount: number; inboxUnread: number };

const POLL_MS = 20_000;

const CATEGORY_STYLE: Record<FeedCategory, { icon: typeof Bell; tone: string }> = {
  teacher: { icon: GraduationCap, tone: "bg-amber-500/15 text-amber-300" },
  parent: { icon: ShieldCheck, tone: "bg-cyan-500/15 text-cyan-300" },
  student: { icon: Users, tone: "bg-blue-500/15 text-blue-300" },
  unlisted: { icon: School, tone: "bg-fuchsia-500/15 text-fuchsia-300" },
  ai_quiz: { icon: Brain, tone: "bg-violet-500/15 text-violet-300" },
  request: { icon: BookPlus, tone: "bg-orange-500/15 text-orange-300" },
  review: { icon: FileSearch, tone: "bg-orange-500/15 text-orange-300" },
  club: { icon: PartyPopper, tone: "bg-amber-500/15 text-amber-300" },
  grade_change: { icon: TrendingUp, tone: "bg-amber-500/15 text-amber-300" },
  eye_gaze: { icon: Eye, tone: "bg-sky-500/15 text-sky-300" },
  reward: { icon: Gift, tone: "bg-pink-500/15 text-pink-300" },
  message: { icon: MessageSquare, tone: "bg-emerald-500/15 text-emerald-300" },
  report: { icon: AlertTriangle, tone: "bg-red-500/15 text-red-300" },
  signup: { icon: UserPlus, tone: "bg-blue-500/15 text-blue-300" },
  quiz: { icon: CheckCircle2, tone: "bg-emerald-500/15 text-emerald-300" },
  assessment: { icon: BarChart3, tone: "bg-violet-500/15 text-violet-300" },
  success: { icon: CheckCircle2, tone: "bg-emerald-500/15 text-emerald-300" },
  info: { icon: Bell, tone: "bg-slate-500/15 text-slate-300" },
  quiz_ready: { icon: Brain, tone: "bg-emerald-500/15 text-emerald-300" },
};

/** A quiz a student asked for is approved: the bell opens it itself, on every page (shared/readyQuizzes.ts). */
const quizLink = (target?: { type: string; id: number }) =>
  target?.type === "quiz" ? `/quiz/${target.id}` : target?.type === "custom_quiz" ? `/custom-quiz/${target.id}` : null;

const EMPTY: FeedResponse = { type: "student", items: [], actionCount: 0, updateCount: 0, unreadCount: 0 };

// LifeHub's and WorkHub's items ("life:…", "work:…") are made from the person's own data. Clearing one saves its key
// twice: in this browser (so it is gone at once, even offline) and on the account (so it is gone on their other
// devices too). Both lists are only ever added to, so a cleared item never comes back by accident; it comes back
// only if its key changes, e.g. a task moved to a new date.
const cacheName = (userId: unknown) => `arise-bell-cleared:${userId ?? "anon"}`;
const readCache = (name: string): Dismissal[] => {
  try { return parseDismissals(window.localStorage.getItem(name)); } catch { return []; }
};
const writeCache = (name: string, list: Dismissal[]) => {
  try { window.localStorage.setItem(name, JSON.stringify(list)); } catch { /* private window or full: the account copy still works */ }
};

export function NotificationBell({
  refreshKey = 0,
  onNavigate,
  onCounts,
  extraItems,
  triggerClassName,
  onSettings,
  paused,
  label,
}: {
  refreshKey?: number;
  /** Opens what an item is about. Return false when this hub has nowhere to take it: the bell then shows the whole
   *  notification itself, so a tap always opens something (the owner, Dec 12, 2026: "most notifications don't open"). */
  onNavigate?: (type: ActionableType, id: number) => void | boolean;
  onCounts?: (counts: NotificationCounts) => void;
  /** More items for this hub, listed with the account's own (see shared/lifeAlerts.ts). */
  extraItems?: FeedItem[];
  /** Replaces the bell button's look, for a header that has its own style. */
  triggerClassName?: string;
  /** A word beside the bell ("Notifications", in the quiet side menu), with the count at the end of the row instead of a badge. */
  label?: string;
  /** Adds a "Notification settings" row at the bottom of the dropdown. */
  onSettings?: () => void;
  /** Vacation mode (shared/hubNotify.ts): no badge and nothing listed while it's on, only a note with a way back
   *  (and a way to look anyway). Nov 25, 2026. */
  paused?: { note: string; onResume: () => void };
}) {
  const { token, user } = useAuth();
  const [, navigate] = useLocation();
  const cache = cacheName(user?.id);
  const [feed, setFeed] = useState<FeedResponse>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // A notification with nowhere to go, opened in the panel itself: its whole title and message.
  const [detail, setDetail] = useState<FeedItem | null>(null);
  // Items already read or dismissed here, hidden at once while the server catches up.
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  // Cleared "life:" / "work:" items: this browser's copy, joined by the account's copy on every load.
  const [cleared, setCleared] = useState<Dismissal[]>(() => readCache(cache));
  const clearedRef = useRef(cleared);
  clearedRef.current = cleared;
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const updateCleared = useCallback((update: (list: Dismissal[]) => Dismissal[]) => {
    const next = update(clearedRef.current);
    if (next === clearedRef.current) return next;
    clearedRef.current = next;
    writeCache(cacheRef.current, next);
    setCleared(next);
    return next;
  }, []);
  const clearedKeys = useMemo(() => new Set(dismissedKeys(cleared)), [cleared]);

  // A different person signed in on this browser, or another tab cleared something: read that copy.
  useEffect(() => {
    setCleared(readCache(cache));
    clearedRef.current = readCache(cache);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== cache) return;
      const merged = readCache(cache);
      clearedRef.current = merged;
      setCleared(merged);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [cache]);
  const [actionError, setActionError] = useState("");
  const [position, setPosition] = useState<{ top: number; right: number; left?: number; mobile: boolean }>({ top: 64, right: 16, mobile: true });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const onCountsRef = useRef(onCounts);
  onCountsRef.current = onCounts;

  const authToken = useCallback(() => token || sessionToken(), [token]);

  const load = useCallback(async () => {
    const auth = authToken();
    if (!auth) return;
    const mine = ++sequence.current;
    try {
      const res = await fetch(`${API_BASE}/api/notifications`, { headers: { Authorization: `Bearer ${auth}` }, cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (mine !== sequence.current) return;
      const next: FeedResponse = Array.isArray(data?.items) ? data : EMPTY;
      setFeed(next);
      setFailed(false);
      setLoaded(true);
      // Cleared items: add the account's list to this browser's, and tell the account about any it has not heard of.
      const fromAccount = cleanKeys(next.dismissedLocal);
      const known = new Set(dismissedKeys(clearedRef.current));
      const fresh = fromAccount.filter((key) => !known.has(key));
      if (fresh.length) updateCleared((list) => addDismissals(list, fresh));
      const accountHas = new Set(fromAccount);
      const missing = dismissedKeys(clearedRef.current).filter((key) => !accountHas.has(key)).slice(-100);
      if (missing.length && Array.isArray(data?.dismissedLocal)) {
        void fetch(`${API_BASE}/api/notifications/mark-seen`, {
          method: "POST",
          headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
          body: JSON.stringify({ local: missing }),
        }).catch(() => { /* tried again on the next check */ });
      }
      // Forget hidden keys the server no longer sends.
      setHidden((current) => {
        if (!current.size) return current;
        const live = new Set(next.items.map((item) => item.key));
        const kept = new Set(Array.from(current).filter((key) => live.has(key) || isLocalKey(key)));
        return kept.size === current.size ? current : kept;
      });
    } catch {
      if (mine === sequence.current) { setFailed(true); setLoaded(true); }
    }
  }, [authToken, updateCleared]);

  // Check now, every 20 seconds while the page is visible, whenever it comes back into view,
  // and whenever another part of the page says something changed.
  useEffect(() => {
    void load();
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const interval = window.setInterval(tick, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    const stop = onNotificationsRefresh(() => void load());
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
      stop();
    };
  }, [load]);

  useEffect(() => { if (refreshKey > 0) void load(); }, [refreshKey, load]);

  const items = useMemo(() => [...(extraItems ?? []), ...feed.items].filter((item) => !hidden.has(item.key) && !clearedKeys.has(item.key)), [extraItems, feed.items, hidden, clearedKeys]);
  const actions = items.filter((item) => item.kind === "action");
  const updates = items.filter((item) => item.kind === "update");
  const [peek, setPeek] = useState(false);
  const quiet = !!paused && !peek;
  const badge = paused ? 0 : actions.length + updates.length;

  useEffect(() => {
    onCountsRef.current?.({ actionCount: actions.length, updateCount: updates.length, unreadCount: badge, inboxUnread: feed.inboxUnread || 0 });
  }, [actions.length, updates.length, badge, feed.inboxUnread]);

  // Place the panel under the bell; full width on a phone.
  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    const mobile = window.innerWidth < 640;
    // In the quiet side menu (label) the bell is on the left edge: the panel opens beside the menu, not under it.
    if (label && rect && !mobile) {
      setPosition({ top: Math.max(8, Math.min(Math.round(rect.top), window.innerHeight - 660)), right: 0, left: Math.round(rect.right + 10), mobile });
      return;
    }
    setPosition({ top: Math.round((rect?.bottom ?? 56) + 8), right: Math.max(8, Math.round(window.innerWidth - (rect?.right ?? window.innerWidth - 16))), mobile });
  }, [label]);
  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);

  /** Reads or dismisses items: hidden at once, then saved; account items show again if saving fails, this-hub items stay cleared. */
  const markSeen = async (keys: string[], all = false) => {
    const auth = authToken();
    if (!auth || (!keys.length && !all)) return false;
    setActionError("");
    const local = cleanKeys(keys.filter(isLocalKey));
    // A "life:" / "work:" key too odd to save is still hidden for this visit.
    const mine = keys.filter((key) => !isLocalKey(key));
    const oddOnes = keys.filter((key) => isLocalKey(key) && !local.includes(key));
    // "life:" / "work:" items: saved in this browser first, so nothing can bring them back, whatever happens next.
    if (local.length) updateCleared((list) => addDismissals(list, local));
    setHidden((current) => new Set([...Array.from(current), ...mine, ...oddOnes]));
    if (!all && !mine.length && !local.length) return true;
    try {
      const body: Record<string, unknown> = all ? { all: true } : mine.length ? { keys: mine } : {};
      if (local.length) body.local = local;
      const res = await fetch(`${API_BASE}/api/notifications/mark-seen`, {
        method: "POST",
        headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(String(res.status));
      void load();
      return true;
    } catch {
      // The browser copy already hides the "life:" / "work:" items and the next check passes them on to the account.
      if (!all && !mine.length) return true;
      setHidden((current) => new Set(Array.from(current).filter((key) => !mine.includes(key))));
      setActionError("That didn't save. Check your connection and try again.");
      return false;
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    setDetail(null);
    if (next) { setActionError(""); void load(); }
  };

  // The hub opens it; when it can't (no link, or nowhere in this hub for it), the notification opens here instead.
  const goTo = (item: FeedItem) => {
    if (item.target && onNavigate && onNavigate(item.target.type, item.target.id) !== false) { setDetail(null); setOpen(false); return; }
    setDetail(item);
  };
  const openItem = (item: FeedItem) => {
    // Opening a task keeps it in the list until the task itself is done.
    if (item.kind === "action") { goTo(item); return; }
    void markSeen([item.key]);
    // Connect is its own page outside this app, so it opens with a full page load (same sign-in).
    if (item.target?.type === "connect") { setOpen(false); window.location.assign(CONNECT_INVITE_URL); return; }
    const quiz = quizLink(item.target);
    if (quiz) { setOpen(false); navigate(quiz); return; }
    goTo(item);
  };

  const clearAll = async () => {
    const keys = items.map((item) => item.key);
    if (await markSeen(keys, true)) setOpen(false);
  };

  // Dressed for the hub's theme (notifSkins.ts / notifSkins.css), read each time the panel shows.
  const skin = open ? notifSkin() : "";
  const words = notifWords(skin);

  const renderItem = (item: FeedItem) => {
    const style = CATEGORY_STYLE[item.category] || CATEGORY_STYLE.info;
    const Icon = style.icon;
    const linked = true;
    return (
      <li key={item.key} className="nf-row group flex items-stretch" data-cat={item.category} data-kind={item.kind}>
        <button
          type="button"
          onClick={() => openItem(item)}
          className="nf-main flex min-w-0 flex-1 items-start gap-3 px-3 py-3 text-left transition focus-visible:outline-none"
        >
          <span className={`nf-icon mt-0.5 grid grid-cols-1 h-9 w-9 shrink-0 place-items-center ${skin ? "" : style.tone}`}><Icon className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start gap-2">
              <span className="nf-title min-w-0 flex-1 text-[13px] font-bold leading-snug [overflow-wrap:anywhere]">{item.title}</span>
              <span className="nf-time shrink-0 pt-0.5 text-[11px] font-semibold">{relativeTime(item.createdAt)}</span>
            </span>
            {item.body && <span className="nf-body mt-0.5 line-clamp-2 block text-xs leading-5 [overflow-wrap:anywhere]">{item.body}</span>}
            {quizLink(item.target) && (
              <span className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-black text-emerald-300">Take the quiz <ChevronRight className="h-3 w-3" /></span>
            )}
            {item.target?.type === "connect" && (
              <span className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] font-black text-sky-300">Open A.R.I.S.E. Connect <ChevronRight className="h-3 w-3" /></span>
            )}
            {item.kind === "action" && linked && (
              <span className="nf-open mt-1 inline-flex items-center gap-0.5 text-[11px] font-bold">{words.open} <ChevronRight className="h-3 w-3" /></span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => void markSeen([item.key])}
          className="nf-x grid grid-cols-1 w-11 shrink-0 place-items-center transition"
          aria-label={item.kind === "action" ? `Dismiss: ${item.title}` : `Mark as read: ${item.title}`}
          title={item.kind === "action" ? "Dismiss" : "Mark as read"}
        >
          <X className="h-4 w-4" />
        </button>
      </li>
    );
  };

  const section = (label: string, list: FeedItem[], dot: string, extra?: ReactNode) => (
    <section aria-label={label}>
      <div className="nf-sec sticky top-0 z-10 flex items-center gap-2 px-3 py-2">
        <span className={`nf-dot h-2 w-2 ${skin ? "" : dot}`} data-sec={dot.includes("fuchsia") ? "needs" : "upd"} />
        <span className="nf-label text-[11px] font-black uppercase tracking-[.14em]">{label}</span>
        <span className="nf-count text-[11px] font-bold">· {list.length}</span>
        <span className="ml-auto">{extra}</span>
      </div>
      <ul>{list.map(renderItem)}</ul>
    </section>
  );

  const panel = open ? (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Notifications"
      style={position.mobile ? { top: position.top, left: 8, right: 8 } : position.left !== undefined ? { top: position.top, left: position.left, width: 420 } : { top: position.top, right: position.right, width: 420 }}
      className="hub-notif fixed z-[10000] flex max-h-[min(78vh,640px)] flex-col overflow-hidden"
      data-skin={skin || "plain"}
      data-quiet-look={skin === "quiet" ? quietLookNow() : undefined}
      data-quiet-night={skin === "quiet" && typeof document !== "undefined" && document.querySelector("[data-quiet-night]") ? "" : undefined}
    >
      <div className="nf-head flex shrink-0 items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="nf-h text-sm font-black">{words.title}</p>
          <p className="nf-sub mt-0.5 text-xs">
            {quiet ? "Paused while you're on vacation" : !loaded ? "Checking…" : actions.length + updates.length === 0 ? "Nothing new" : [actions.length && `${actions.length} need${actions.length === 1 ? "s" : ""} you`, updates.length && `${updates.length} update${updates.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => void load()} className="nf-btn grid grid-cols-1 h-8 w-8 place-items-center" aria-label="Check for new notifications" title="Check now">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          {items.length > 0 && (
            <button type="button" onClick={() => void clearAll()} className="nf-btn px-2 py-1.5 text-xs font-bold">{words.clear}</button>
          )}
          {/* Notification settings straight from the top, without scrolling to the bottom (Dec 13, 2026). */}
          {onSettings && (
            <button type="button" onClick={() => { setOpen(false); onSettings(); }} className="nf-btn grid grid-cols-1 h-8 w-8 place-items-center" aria-label="Notification settings" title="Notification settings" data-testid="notif-settings-top">
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {(failed || actionError) && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-200">
          <span>{actionError || "Couldn't check for notifications."}</span>
          <button type="button" onClick={() => { setActionError(""); void load(); }} className="shrink-0 font-bold underline">Retry</button>
        </div>
      )}

      <div className="nf-list flex-1 overflow-y-auto overscroll-contain">
        {quiet ? (
          <div className="px-5 py-10 text-center" data-testid="notification-bell-paused">
            <div className="nf-icon nf-empty-icon mx-auto grid grid-cols-1 h-12 w-12 place-items-center"><Palmtree className="h-6 w-6" /></div>
            <p className="nf-h mt-3 text-sm font-black">On vacation</p>
            <p className="nf-sub mt-1 text-xs">{paused!.note}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => { paused!.onResume(); setOpen(false); }} className="nf-btn px-3 py-1.5 text-xs font-bold">I'm back</button>
              {items.length > 0 && <button type="button" onClick={() => setPeek(true)} className="nf-btn px-3 py-1.5 text-xs font-bold">Show them anyway ({items.length})</button>}
            </div>
          </div>
        ) : detail ? (
          <div className="px-4 py-4" data-testid="notification-detail">
            <button type="button" onClick={() => setDetail(null)} className="nf-btn inline-flex items-center gap-1 px-2 py-1.5 text-xs font-bold"><ChevronLeft className="h-3.5 w-3.5" /> All notifications</button>
            <p className="nf-h mt-3 text-[15px] font-black leading-snug [overflow-wrap:anywhere]">{detail.title}</p>
            <p className="nf-time mt-1 text-[11px] font-semibold">{relativeTime(detail.createdAt)}</p>
            {detail.body ? <p className="nf-body mt-3 whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{detail.body}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => { void markSeen([detail.key]); setDetail(null); }} className="nf-btn px-3 py-1.5 text-xs font-bold">{detail.kind === "action" ? "Dismiss" : "Done"}</button>
            </div>
          </div>
        ) : !loaded ? (
          <p className="nf-sub py-10 text-center text-sm">Checking notifications…</p>
        ) : items.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <div className="nf-icon nf-empty-icon mx-auto grid grid-cols-1 h-12 w-12 place-items-center"><CheckCircle2 className="h-6 w-6" /></div>
            <p className="nf-h mt-3 text-sm font-black">{words.empty}</p>
            {words.emptySub && <p className="nf-sub mt-1 text-xs">{words.emptySub}</p>}
          </div>
        ) : (
          <>
            {actions.length > 0 && section(words.needs, actions, "bg-fuchsia-400")}
            {updates.length > 0 && section(words.updates, updates, "bg-cyan-400", (
              <button type="button" onClick={() => void markSeen(updates.map((u) => u.key))} className="nf-btn text-[11px] font-bold">{words.markRead}</button>
            ))}
          </>
        )}
      </div>

      {onSettings && (
        <button type="button" onClick={() => { setOpen(false); onSettings(); }} className="nf-foot nf-settings flex min-h-11 shrink-0 items-center justify-between gap-2 px-4 text-left text-xs font-bold" data-testid="notification-settings-link">
          {words.settings} <ChevronRight className="h-4 w-4" />
        </button>
      )}
      {actions.length > 0 && (
        <p className="nf-foot nf-hint shrink-0 px-4 py-2 text-[11px] leading-4">
          {words.hint}
        </p>
      )}
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        data-testid="notification-bell"
        className={triggerClassName ?? "relative grid grid-cols-1 h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-muted"}
        // A labelled row ("Notifications") is read by the name it shows, so voice control and screen readers agree with the screen.
        aria-label={`${label || "Notifications"}${badge ? `, ${badge} new` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className={label ? "h-4 w-4 shrink-0" : triggerClassName ? "h-[17px] w-[17px]" : "h-5 w-5 text-foreground"} />
        {label && <span className="truncate">{label}</span>}
        {label && badge > 0 && <span className="ml-auto text-[12px] font-normal text-[#6b6a66]">{badge > 99 ? "99+" : badge}</span>}
        {!label && badge > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-black leading-none text-white ring-2 ring-background">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </button>
      {panel && typeof document !== "undefined" ? createPortal(panel, document.body) : null}
    </>
  );
}
