// A full-screen feed you swipe up through, one card per screen (the way short-video apps work). Used by the
// Chores quick session and the self-help feed. Cards snap into place; arrow keys and the wheel move one card on
// a computer; `next()` moves on after a button tap.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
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
  const goTo = useCallback((i: number, instant?: boolean) => {
    const el = box.current;
    if (el) el.scrollTo({ top: Math.max(0, i) * el.clientHeight, behavior: instant ? "auto" : "smooth" });
  }, []);
  const current = () => { const el = box.current; return el ? Math.round(el.scrollTop / Math.max(1, el.clientHeight)) : 0; };
  useImperativeHandle(ref, () => ({ next: () => goTo(current() + 1), goTo }), [goTo]);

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

  const scrolled = () => {
    const i = current();
    if (i !== last.current) {
      last.current = i;
      onIndex?.(i);
      if (i >= pages.length - 3) onNearEnd?.();
    }
  };
  useEffect(() => { scrolled(); }); // the first card, and after cards are added

  if (inline) return <div className="relative h-full w-full overflow-hidden bg-[#0d0b1a] text-white" role="region" aria-label={label} data-testid="swipe-feed-inline">
    <div ref={box} onScroll={scrolled} className="h-full w-full snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {pages.map((p, i) => <section key={i} className="relative h-full w-full snap-start snap-always overflow-hidden">{p}</section>)}
    </div>
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 pt-4">
      <div className="pointer-events-auto min-w-0 flex-1">{top}</div>
      {corner && <div className="pointer-events-auto shrink-0">{corner}</div>}
    </div>
  </div>;
  return <div className="fixed inset-0 z-[450] bg-[#0d0b1a] text-white" role="dialog" aria-modal="true" aria-label={label}>
    <div ref={box} onScroll={scrolled} className="h-full w-full snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {pages.map((p, i) => <section key={i} className="relative h-[100dvh] w-full snap-start snap-always overflow-hidden">{p}</section>)}
    </div>
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 pt-[max(1rem,var(--sat,env(safe-area-inset-top)))]">
      <button type="button" onClick={() => onClose?.()} aria-label="Close" className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur"><X size={22} /></button>
      <div className="pointer-events-auto min-w-0">{top}</div>
    </div>
  </div>;
});
