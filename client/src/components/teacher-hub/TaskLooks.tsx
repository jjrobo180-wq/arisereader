// "Customize" on the Tasks page: the designs (shared/taskDesigns.ts, the only ways Tasks looks since the owner's
// pick on Dec 5, 2026), in one small menu, so the page stays uncluttered. The pick is kept with the account.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, SlidersHorizontal } from "lucide-react";
import { TASK_DESIGNS, TASK_DESIGN_INFO, type TaskDesign } from "@shared/taskDesigns";

/** "Customize": one small button that opens the designs in a menu. The menu is placed in the page's themed wrapper
 *  (so dark mode still applies), not inside the button's box, and kept fully on screen: never past either edge, never
 *  under the tab bar, and it scrolls when the screen is short. */
const THEME_DOT: Record<string, string> = { quiet: "#37352f", finder: "#0a84ff", ipad: "#007aff", lilac: "#7968e5", night: "#191919" };
export function LookMenu({ look, setLook, dark = false }: { look: TaskDesign; setLook: (l: TaskDesign) => void; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth, vh = window.innerHeight, gap = 12;
    const width = Math.min(304, vw - gap * 2);
    const left = Math.max(gap, Math.min(r.right - width, vw - width - gap));
    const bottomSpace = vw < 1024 ? 104 : gap; // the phone's tab bar
    const want = 460;
    const top = Math.max(gap + 8, Math.min(r.bottom + 8, vh - bottomSpace - want));
    setPos({ left, top, width, maxH: Math.max(200, vh - top - bottomSpace) });
  };
  useEffect(() => {
    if (!open) return;
    place();
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !menu.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", place);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); window.removeEventListener("resize", place); };
  }, [open]);
  return (
    <div ref={box} className="relative shrink-0" data-testid="task-look-switcher">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" data-testid="task-look-customize"
        className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-bold ${dark ? "bg-white/10 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:text-slate-900"}`}>
        <SlidersHorizontal className="h-4 w-4" /><span>Customize</span>
      </button>
      {open && pos && createPortal(
        <div ref={menu} role="menu" aria-label="How Tasks looks" style={{ position: "fixed", left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxH }}
          className="z-[600] overflow-y-auto overscroll-contain rounded-2xl bg-white p-1.5 text-slate-900 shadow-[0_16px_40px_#1d1b3333] ring-1 ring-slate-200">
          <p className="px-3 pb-1 pt-2 text-[12px] font-extrabold uppercase tracking-[.12em] text-slate-500">How Tasks looks</p>
          {TASK_DESIGNS.map((d) => (
            <button key={d} type="button" role="menuitemradio" aria-checked={look === d} onClick={() => { setLook(d); setOpen(false); }} data-testid={`task-look-${d}`}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${look === d ? "bg-[#f4f2ff]" : "hover:bg-slate-50"}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold text-white" style={{ background: look === d ? "#6e5ae0" : THEME_DOT[TASK_DESIGN_INFO[d].theme], boxShadow: TASK_DESIGN_INFO[d].theme === "night" ? "inset 0 0 0 1px #444" : undefined }}>{TASK_DESIGN_INFO[d].n}</span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{TASK_DESIGN_INFO[d].name}</span><span className="block text-[12px] leading-snug text-slate-500">{TASK_DESIGN_INFO[d].blurb}</span></span>
              {look === d && <Check className="h-4 w-4 shrink-0 text-[#6e5ae0]" />}
            </button>
          ))}
        </div>, (box.current?.closest(".hub-look, .hub-night") as HTMLElement | null) ?? document.body)}
    </div>
  );
}
