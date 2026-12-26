// A sheet that behaves like an iPhone app's, not a web pop-up: it slides up from the bottom and fills the
// phone (a centred card on a computer), with Cancel on the left, the title in the middle and Done on the right,
// a grey page of grouped white rows like iOS Settings, and a grab bar that pulls it down to close.
// It closes with Escape, keeps focus inside, stops the page behind from scrolling and sits above the keyboard.
// Used by a to-do's details (teacher-hub/HubTaskEdit.tsx), the daily check-in settings, and (with `legacy`) every
// shared pop-up frame (HubModal, the Family Hub's Modal, the plugin kits' Sheet and Modal, Office's Dialog,
// Quiet's sheet): one sheet everywhere, so no pop-up looks like a web page or jumps when the keyboard comes up.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight } from "lucide-react";
import { lockPageScroll } from "@/lib/scrollLock";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function NativeSheet({ title, onClose, onDone, doneLabel = "Done", doneDisabled = false, cancelLabel = "Cancel", children, testId, label, zClass = "z-[75]",
  footer, legacy = false, inPlace = false, rootClass = "", rootAttrs, wide = false, closeOnShade = true }: {
  title: ReactNode;
  /** Cancel, Escape and pulling the sheet down. Left out: a sheet that has to be answered (no Cancel). */
  onClose?: () => void;
  /** Done (left out: the sheet has only a Done that closes it). */
  onDone?: () => void;
  /** "": no Done (the sheet's own buttons are in it). */
  doneLabel?: string;
  doneDisabled?: boolean;
  /** Left out (""): no Cancel, only Done. */
  cancelLabel?: string;
  children: ReactNode;
  testId?: string;
  label?: string;
  /** How high it sits: a to-do's sheet goes above the page's sticky-note tab and the hub's menu tab (z-[700]). */
  zClass?: string;
  /** Kept at the bottom, above the keyboard, while the rest scrolls (the main button). */
  footer?: ReactNode;
  /** A pop-up written as a plain form (labels over boxes): its boxes, labels and buttons are drawn the iPhone way (.ios-form). */
  legacy?: boolean;
  /** Drawn where it is instead of at the end of the page, so it keeps the colours its app sets on a parent. */
  inPlace?: boolean;
  rootClass?: string;
  rootAttrs?: Record<string, string>;
  /** Wider on a computer. */
  wide?: boolean;
  closeOnShade?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const close = () => closeRef.current?.();
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);

  useEffect(() => lockPageScroll(), []);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const beforeOutside = before && !panel.current?.contains(before) ? before : null;
    // The box that types goes live once the sheet has slid up: focused while still below the screen, the iPhone
    // scrolled the page to reach it and the keyboard came up mid-slide, which made the sheet jump (Dec 25, 2026).
    // A box React already focused (autoFocus) waits for the slide too.
    const auto = document.activeElement instanceof HTMLElement && panel.current?.contains(document.activeElement) && document.activeElement.matches("input, textarea, select") ? document.activeElement : null;
    const first = panel.current?.querySelector<HTMLElement>("[data-autofocus]") || auto;
    panel.current?.focus({ preventScroll: true });
    let done = false;
    const typeHere = () => { if (done) return; done = true; if (first && document.contains(first)) first.focus({ preventScroll: true }); };
    const el = panel.current;
    const onEnd = (e: AnimationEvent) => { if (e.target === el) typeHere(); };
    el?.addEventListener("animationend", onEnd);
    const timer = window.setTimeout(typeHere, 380);
    return () => { done = true; window.clearTimeout(timer); el?.removeEventListener("animationend", onEnd); if (beforeOutside && document.contains(beforeOutside)) beforeOutside.focus({ preventScroll: true }); };
  }, []);

  function onKeyDown(event: ReactKeyboardEvent) {
    if (event.key === "Escape") { if (!closeRef.current) return; event.stopPropagation(); close(); return; }
    if (event.key !== "Tab" || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  // Pulling the grab bar or the top bar down: past 120 px closes, less springs back.
  const down = (y: number) => { if (onClose) start.current = y; };
  const move = (y: number) => { if (start.current !== null) setDrag(Math.max(0, y - start.current)); };
  const up = () => { if (start.current === null) return; start.current = null; if (drag > 120) close(); else setDrag(0); };
  const done = () => { if (!doneDisabled) (onDone ?? close)(); };

  if (typeof document === "undefined") return null;
  const sheet = (
    <div className={`fixed inset-0 kb-sheet ${zClass} flex items-end justify-center sm:items-center sm:p-6 ${rootClass}`} data-testid={testId} {...rootAttrs}>
      <div className="arise-sheet-shade absolute inset-0 bg-black/40" onMouseDown={() => { if (closeOnShade) close(); }} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label || (typeof title === "string" ? title : undefined)} tabIndex={-1} onKeyDown={onKeyDown}
        className={`arise-sheet relative flex h-[calc(100dvh-max(0.75rem,var(--sat,env(safe-area-inset-top,0px))))] w-full flex-col overflow-hidden rounded-t-[14px] bg-[#f2f2f7] text-slate-900 shadow-2xl outline-none dark:bg-[#1c1c1e] dark:text-white sm:h-auto sm:max-h-[88dvh] ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} sm:rounded-[18px]`}
        style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : { transition: "transform .2s ease" }}>
        <div className="shrink-0 touch-none select-none" onPointerDown={(e) => down(e.clientY)} onPointerMove={(e) => move(e.clientY)} onPointerUp={up} onPointerCancel={up}>
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true"><span className="h-[5px] w-9 rounded-full bg-black/20 dark:bg-white/25" /></div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2 pb-2 pt-1.5 sm:pt-3">
            <span>{cancelLabel && onClose && <button type="button" onClick={close} className="min-h-11 rounded-lg px-2.5 text-[17px] text-[#6e5ae0] active:opacity-50" data-testid="sheet-cancel">{cancelLabel}</button>}</span>
            <h2 className="max-w-[55vw] truncate text-center text-[17px] font-semibold">{title}</h2>
            <span className="text-right">{doneLabel && <button type="button" onClick={done} disabled={doneDisabled} className="min-h-11 rounded-lg px-2.5 text-[17px] font-semibold text-[#6e5ae0] active:opacity-50 disabled:text-slate-400" data-testid="sheet-done">{doneLabel}</button>}</span>
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 ${footer ? "pb-4" : "pb-[max(1.5rem,var(--sab-live))] kb-pad-anim"} ${legacy ? "ios-form" : ""}`}>{children}</div>
        {footer && <div className={`shrink-0 border-t border-black/[.06] bg-[#f2f2f7]/95 px-4 pt-3 pb-[max(0.75rem,var(--sab-live))] kb-pad-anim dark:border-white/10 dark:bg-[#1c1c1e]/95 ${legacy ? "ios-form ios-form-footer" : ""}`}>{footer}</div>}
      </div>
    </div>
  );
  return inPlace ? sheet : createPortal(sheet, document.body);
}

/** A white rounded group of rows with thin lines between them, with an optional small caption above and note below. */
export function SheetGroup({ caption, note, children, className = "" }: { caption?: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mt-6 first:mt-3 ${className}`}>
      {caption && <h3 className="mb-1.5 px-4 text-[13px] uppercase tracking-wide text-slate-500 dark:text-white/50">{caption}</h3>}
      <div className="divide-y divide-black/[.07] overflow-hidden rounded-[12px] bg-white dark:divide-white/10 dark:bg-[#2c2c2e]">{children}</div>
      {note && <p className="mt-1.5 px-4 text-[13px] leading-snug text-slate-500 dark:text-white/50">{note}</p>}
    </section>
  );
}

/** One row: a coloured icon tile, the label (and a smaller line under it), and what sits on the right. */
export function SheetRow({ icon, color = "#8e8e93", label, sub, right, onClick, testId, children }: {
  icon?: ReactNode; color?: string; label: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; testId?: string;
  /** More under the row, inside the same cell (a date picker, chips). */
  children?: ReactNode;
}) {
  const body = (
    <span className="flex min-h-[44px] w-full items-center gap-3 py-1.5 pl-4 pr-3">
      {icon && <span className="grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[7px] text-white [&>svg]:h-[17px] [&>svg]:w-[17px]" style={{ background: color }}>{icon}</span>}
      <span className="min-w-0 flex-1 text-left"><span className="block text-[17px] leading-snug">{label}</span>{sub && <span className="block text-[13px] leading-snug text-[#6e5ae0]">{sub}</span>}</span>
      {right}
      {onClick && !right && <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 dark:text-white/30" />}
    </span>
  );
  return (
    <div data-testid={testId}>
      {onClick ? <button type="button" onClick={onClick} className="block w-full active:bg-black/5">{body}</button> : body}
      {children && <div className="pb-3 pl-4 pr-3">{children}</div>}
    </div>
  );
}

/** An iPhone-style on/off switch (a real checkbox underneath, for keyboards and screen readers). */
export function SheetSwitch({ on, onChange, label, disabled = false, testId }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean; testId?: string }) {
  return (
    <label className={`relative inline-flex h-[31px] w-[51px] shrink-0 cursor-pointer items-center rounded-full transition-colors ${on ? "bg-[#34c759]" : "bg-[#e9e9eb] dark:bg-[#39393d]"} ${disabled ? "opacity-40" : ""}`}>
      <input type="checkbox" role="switch" className="absolute inset-0 cursor-pointer opacity-0" checked={on} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
      <span className={`pointer-events-none absolute left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15),0_1px_1px_rgba(0,0,0,.16)] transition-transform ${on ? "translate-x-[20px]" : ""}`} />
    </label>
  );
}
