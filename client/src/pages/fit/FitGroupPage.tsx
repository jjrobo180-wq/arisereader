// One Health & Fitness tab inside Todo Super App (Nov 25, 2026): a calm row of the tab's parts at the top, then the
// part that's open. Parts with a page of their own show here; the tools (camera, sleep sounds, coach...) open over
// it, marked with an arrow. Which tabs and parts show is set in Edit (FitTabsEditor.tsx); shared/fitGroups.ts.
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, CalendarRange, ShoppingCart, type LucideIcon } from "lucide-react";
import { INLINE_PARTS, type FitGroup, type FitPart, type FitPartId } from "@shared/fitGroups";
import { MEAL_PREP_NAME } from "@shared/mealPrepPlus";
import { APP_ICONS } from "./FitApps";
import { C, FitPlainCtx, InDuoCtx } from "./fitUi";

const EXTRA_ICONS: Record<string, LucideIcon> = { CalendarRange, ShoppingCart };
const iconOf = (name: string): LucideIcon | null => APP_ICONS[name] ?? EXTRA_ICONS[name] ?? null;

export function FitGroupPage({ group, parts, current, onPick, onTool, render, waiting }: {
  group: FitGroup; parts: FitPart[]; current: FitPartId; onPick: (id: FitPartId) => void; onTool: (id: FitPartId) => void; render: (id: FitPartId) => ReactNode;
  /** A red dot on a part with something still to track today (shared/pluginDots.ts). */
  waiting?: (id: FitPartId) => boolean;
}) {
  const pages = parts.filter((p) => INLINE_PARTS.has(p.id));
  const tools = parts.filter((p) => !INLINE_PARTS.has(p.id));
  const open = pages.some((p) => p.id === current) ? current : pages[0]?.id;
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [open]);
  // Workouts in a hub (Dec 7, 2026): the new look's underlined tab row, like Calendar and Para Team.
  const plain = useContext(FitPlainCtx);
  // Sleep Score inside Todo Super App has its own tabs in the To Do look, with Sounds and Pillow tracking under Tonight
  // (QuietSleep.tsx), so the old chip row above it goes (the owner, Dec 13, 2026).
  const duo = useContext(InDuoCtx);
  // Meal Prep & Grocery List has Plan, Recipes, Grocery and Prep Day in its own sheet (MealPrepIos.tsx, Dec 31, 2026).
  const ownTabs = duo && (open === "sleep" || group.label === MEAL_PREP_NAME || group.label === "Breathing & Meditation" || group.label === "Running & Trails" || group.label === "HIIT & Intervals");
  const chip = (p: FitPart, tool: boolean) => {
    const I = iconOf(p.icon), on = !tool && p.id === open;
    if (plain) return <button key={p.id} type="button" role={tool ? undefined : "tab"} aria-selected={tool ? undefined : on} title={p.detail}
      onClick={() => (tool ? onTool(p.id) : onPick(p.id))} data-testid={`fit-part-${p.id}`}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-1 text-[14px] font-semibold"
      style={on ? { borderColor: C.lime, color: C.text } : { borderColor: "transparent", color: C.dim }}>
      {p.label}{tool && <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />}
      {waiting?.(p.id) && <span className="h-2 w-2 rounded-full bg-[#ff3b30]" aria-label="Something to track" data-testid={`fit-dot-${p.id}`} />}
    </button>;
    return <button key={p.id} type="button" role={tool ? undefined : "tab"} aria-selected={tool ? undefined : on} title={p.detail}
      onClick={() => (tool ? onTool(p.id) : onPick(p.id))} data-testid={`fit-part-${p.id}`}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold transition active:scale-[0.97]"
      style={on ? { background: C.text, color: C.bg } : { background: C.card2, color: C.dim }}>
      {I && <I className="h-4 w-4" />}{p.label}{tool && <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />}
      {waiting?.(p.id) && <span className="h-2 w-2 rounded-full bg-[#ff3b30]" aria-label="Something to track" data-testid={`fit-dot-${p.id}`} />}
    </button>;
  };
  return <section data-testid={`fit-group-${group.id}`}>
    {parts.length > 1 && pages.length > 0 && !ownTabs && <div ref={row} role="tablist" aria-label={group.label} className={plain ? "no-scrollbar mb-5 flex gap-6 overflow-x-auto" : "no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-0.5"} style={plain ? { borderBottom: `1px solid ${C.line}` } : undefined}>
      {pages.map((p) => chip(p, false))}
      {tools.length > 0 && pages.length > 0 && <span aria-hidden className="mx-1 my-2 w-px shrink-0" style={{ background: C.line }} />}
      {tools.map((p) => chip(p, true))}
    </div>}
    {open ? <div key={open} className="fit-in">{render(open)}</div>
      // Only tools here (Form Check & Gym Machines): each one as a card that says what it does, not an empty page
      // that pointed at tabs that were not there (the owner's audit, Dec 13, 2026).
      : tools.length ? <div className="grid gap-2" data-testid="fit-tool-cards">{tools.map((p) => { const I = iconOf(p.icon); return <button key={p.id} type="button" onClick={() => onTool(p.id)} data-testid={`fit-tool-${p.id}`}
          className="flex min-h-16 w-full items-center gap-3 rounded-[16px] p-4 text-left transition active:scale-[0.99]" style={{ background: C.card, boxShadow: `0 0 0 1px ${C.line}` }}>
          {I && <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: C.card2 }}><I className="h-5 w-5" style={{ color: C.lime }} /></span>}
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold" style={{ color: C.text }}>{p.label}</span>{p.detail && <span className="mt-0.5 block text-[13px] leading-snug" style={{ color: C.dim }}>{p.detail}</span>}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
        </button>; })}</div>
      : <p className="py-10 text-center text-[14px]" style={{ color: C.dim }}>Nothing here yet.</p>}
  </section>;
}
