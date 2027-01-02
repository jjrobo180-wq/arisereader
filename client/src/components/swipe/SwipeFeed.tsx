// A full-screen feed you swipe up through, one card per screen (the way short-video apps work). Used by the
// Chores quick session and the self-help feed. Cards snap into place; arrow keys and the wheel move one card on
// a computer; `next()` moves on after a button tap.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { lockPageScroll } from "@/lib/scrollLock";

export type SwipeFeedHandle = { next: () => void; goTo: (i: number, instant?: boolean) => void };

type Props = {
  pages: ReactNode[];
  onIndex?: (i: number) => void;
  /** Closes a full-screen feed (an ✕ at the top). Not used inline. */
  onClose?: () => void;
  /** In the page instead of over it (the Arise Feed theme's Home): the app's menu, header and buttons stay. */
  inline?: boolean;
  /** Shown at the top right over every card, inline (the theme's Edit button). */
  corner?: ReactNode;
  /** Shown at the top over every card (a timer, a counter…). */
  top?: ReactNode;
  label: string;
  /** Called when the person nears the end, so more cards can be added. */
  onNearEnd?: () => void;
};

export const SwipeFeed = forwardRef<SwipeFeedHandle, Props>(function SwipeFeed({ pages, onIndex, onClose, top, label, onNearEnd, inline, corner }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef(-1);
  const settleTimer = useRef<number | null>(null);
  const touching = useRef(false);
  const correcting = useRef(false);
  const cbRef = useRef({ onIndex, onNearEnd, len: pages.length });
  cbRef.current = { onIndex, onNearEnd, len: pages.length };

  const current = () => {
    const el = box.current;
    if (!el || el.clientHeight <= 0) return 0;
    return Math.max(0, Math.min(Math.max(0, cbRef.current.len - 1), Math.round(el.scrollTop / el.clientHeight)));
  };

  const goTo = useCallback((i: number, instant?: boolean) => {
    const el = box.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(Math.max(0, cbRef.current.len - 1), i));
    el.scrollTo({ top: clamped * el.clientHeight, behavior: instant ? "auto" : "smooth" });
  }, []);

  useImperativeHandle(ref, () => ({ next: () => goTo(current() + 1), goTo }), [goTo]);

  const commit = useCallback((forceSnap = false) => {
    const el = box.current;
    if (!el || el.clientHeight <= 0 || cbRef.current.len === 0) return;
    const h = el.clientHeight;
    const i = Math.max(0, Math.min(cbRef.current.len - 1, Math.round(el.scrollTop / h)));
    // iOS WKWebView can pause scroll-snap midway when heavy media mounts; finish the snap once the finger is off.
    if (forceSnap && !touching.current && !correcting.current) {
      const target = i * h;
      if (Math.abs(el.scrollTop - target) > 2) {
        correcting.current = true;
        el.scrollTo({ top: target, behavior: "smooth" });
        window.setTimeout(() => { correcting.current = false; }, 280);
      }
    }
    if (i !== last.current) {
      last.current = i;
      cbRef.current.onIndex?.(i);
      if (i >= cbRef.current.len - 3) cbRef.current.onNearEnd?.();
    }
  }, []);

  const scheduleSettle = useCallback((delay = 140) => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      if (!touching.current) commit(true);
    }, delay);
  }, [commit]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Typing in a card (a journal line, a food search) keeps its keys: space types a space.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      // Inline, the arrow keys move the feed only while it's in view (the rest of the page keeps them otherwise).
      if (inline) { const r = box.current?.getBoundingClientRect(); if (!r || r.bottom < 80 || r.top > window.innerHeight - 80) return; }
      if (e.key === "Escape") { if (!inline) onClose?.(); }
      else if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); goTo(current() + 1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); goTo(current() - 1); }
    };
    window.addEventListener("keydown", key);
    if (inline) return () => window.removeEventListener("keydown", key);
    // The shared lock (lib/scrollLock.ts): a sheet opened over the feed can't leave the page locked after both close.
    const release = lockPageScroll({ fixed: true });
    return () => { window.removeEventListener("keydown", key); release(); };
  }, [goTo, onClose, inline]);

  useEffect(() => {
    const el = box.current;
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
  }, [commit, scheduleSettle]);

  // Report the first card once when pages arrive (never on every render mid-swipe).
  useEffect(() => {
    if (pages.length > 0 && last.current === -1) commit(false);
    else if (pages.length > 0 && last.current >= pages.length - 3) cbRef.current.onNearEnd?.();
  }, [pages.length, commit]);

  const scrollerStyle = { WebkitOverflowScrolling: "touch" as const, touchAction: "pan-y" as const };
  const slideStyle = { scrollSnapAlign: "start" as const, scrollSnapStop: "always" as const };
  const scrollerClass = "flex h-full w-full flex-col snap-y snap-mandatory overflow-y-scroll overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
  const slideClass = "relative h-full min-h-full max-h-full w-full shrink-0 snap-start snap-always overflow-hidden";

  if (inline) return <div className="relative h-full w-full overflow-hidden bg-[#0d0b1a] text-white" role="region" aria-label={label} data-testid="swipe-feed-inline">
    <div ref={box} onScroll={() => scheduleSettle(140)} className={scrollerClass} style={scrollerStyle}>
      {pages.map((p, i) => <section key={i} className={slideClass} style={slideStyle}>{p}</section>)}
    </div>
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 px-4 pt-4">
      <div className="pointer-events-auto min-w-0 flex-1">{top}</div>
      {corner && <div className="pointer-events-auto shrink-0">{corner}</div>}
    </div>
  </div>;
  // Full screen: on the page itself (a plugin page around it can be moved or sized, which made "fixed" the plugin's
  // box), and each card exactly as tall as the feed, which is what a swipe moves by. Cards sized by the screen
  // (100dvh) came out a little shorter than the feed in the iPhone app, so the next card showed under this one and
  // the feed drifted as you swiped (the owner, Jan 1, 2027: "shows multiple things on one page").
  const full = <div className="fixed inset-0 z-[450] bg-[#0d0b1a] text-white" data-clock-clear="" role="dialog" aria-modal="true" aria-label={label} data-testid="swipe-feed">
    <div ref={box} onScroll={() => scheduleSettle(140)} className={scrollerClass} style={scrollerStyle}>
      {pages.map((p, i) => <section key={i} className={slideClass} style={slideStyle}>{p}</section>)}
    </div>
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 px-4 pt-[max(1rem,var(--sat,env(safe-area-inset-top)))]">
      <button type="button" onClick={() => onClose?.()} aria-label="Close" className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur"><X size={22} /></button>
      <div className="pointer-events-auto min-w-0">{top}</div>
    </div>
  </div>;
  return typeof document !== "undefined" ? createPortal(full, document.body) : full;
});
