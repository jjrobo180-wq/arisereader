// The switch in the top bar between Arise WorkHub, LifeHub and FamilyHub (the one the whole family shares).
// Both use the same sign-in, so switching never asks to log in again.
// Night colours are set inline: the hubs' night stylesheets remap slate classes, which made
// the active pill's dark text turn light (invisible on its light background).
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { inDuoPane } from "@/lib/useAriseDuo";

/** Switches hubs in place: the switch is not a step in the browser's history, so Back never flips Work and Life. */
export function switchHub(hash: "#/workhub" | "#/lifehub" | "#/familyhub" | `#/hub/${string}`, e?: MouseEvent) {
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; // a new tab or window: leave it be
  e?.preventDefault();
  if (window.location.hash === hash) return;
  // On one side of the split screen, the split screen changes what that side shows (so it's kept, and the
  // other side stays as it is).
  if (inDuoPane() && !hash.startsWith("#/hub/")) {
    const msg: DuoSwitchMessage = { type: DUO_SWITCH_MESSAGE, hub: hash.slice(2) as DuoSwitchMessage["hub"] };
    try { window.parent.postMessage(msg, window.location.origin); return; } catch { /* go on in this side */ }
  }
  window.location.replace(hash);
}
/** A side of the split screen asking to show another hub (pages/DuoSplit.tsx). */
export const DUO_SWITCH_MESSAGE = "arise-duo-switch-hub";
export type DuoSwitchMessage = { type: typeof DUO_SWITCH_MESSAGE; hub: "workhub" | "lifehub" | "familyhub" };
import HubMark from "@/components/HubMark";
import { ChevronRight, Plus } from "lucide-react";
import { HUBS_OPEN_EVENT, HubsSheetHost, builtInName, hubHash, useHubSpaces } from "@/lib/hubSpaces";
import { subHubsOf, topHubs } from "@shared/hubSpaces";

/** Which hub is showing: WorkHub ("hub"), LifeHub ("todo"), FamilyHub ("family") or one of your own ("space:<id>"). */
export type HubSwitchCurrent = "hub" | "todo" | "family" | `space:${string}`;

export default function HubSwitch({ current, night, list = false }: { current: HubSwitchCurrent; night?: boolean; /** One row per hub, for the quiet side menu on a computer. */ list?: boolean }) {
  // Your names and colours for the three hubs, your own hubs, and their sub-hubs (Dec 2, 2026: lib/hubSpaces.tsx).
  const { spaces, looks } = useHubSpaces();
  // A hub's colour is only on its icon (Dec 3, 2026); the open one is lit the same way for every hub.
  const item = (on: boolean) => list ? `quiet-row${on ? " quiet-on" : ""}` : `inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-bold transition sm:px-3 ${night
    ? on ? "" : "hover:bg-white/10"
    : on ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"}`;
  const style = (on: boolean): CSSProperties | undefined => list ? undefined : night ? (on ? { background: "#e2e8f0", color: "#0f172a" } : { color: "#cbd5e1" }) : undefined;
  const openId = current.startsWith("space:") ? current.slice(6) : "";
  const openSpace = spaces.find((x) => x.id === openId);
  // In the top bar's switch sub-hubs aren't listed (Dec 2, 2026): they're tabs in the banner under it (HubBanner), and
  // in a sub-hub the hub it's inside stays lit. The quiet side menu lists them (below).
  const inside = openSpace?.parent ?? null;
  // In the quiet side menu (list) the sub-hubs are in the menu, under the hub they belong to, opened with its arrow
  // (the owner, Dec 3, 2026). The hub you're in (or the one your sub-hub is inside) starts open.
  const builtInOf: Record<string, string> = { hub: "work", todo: "life", family: "family" };
  const hereRoot = inside ?? (openId || builtInOf[current] || "");
  const [opened, setOpened] = useState<string[]>([]);
  const [shut, setShut] = useState<string[]>([]);
  const isOpen = (root: string) => opened.includes(root) || (root === hereRoot && !shut.includes(root));
  const toggle = (root: string) => { if (isOpen(root)) { setOpened((x) => x.filter((y) => y !== root)); setShut((x) => [...x, root]); } else { setShut((x) => x.filter((y) => y !== root)); setOpened((x) => [...x, root]); } };
  const withSubs = (root: string, name: string, row: ReactNode): ReactNode => {
    if (!list) return row;
    const kids = subHubsOf(spaces, root), open = isOpen(root);
    return <div key={`g-${root}`} className="quiet-hub" data-testid={`hub-group-${root}`}>
      <div className="quiet-hub-row">{row}
        {(kids.length > 0 || root === hereRoot) && <button type="button" onClick={() => toggle(root)} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${name}'s sub-hubs`} title={`${name}'s sub-hubs`} className="quiet-hub-toggle" data-testid={`hub-subs-${root}`}>
          <ChevronRight className={`h-3.5 w-3.5 transition ${open ? "rotate-90" : ""}`} /></button>}
      </div>
      {open && kids.map((k) => <a key={k.id} href={hubHash(k.id)} onClick={(e) => switchHub(hubHash(k.id) as `#/hub/${string}`, e)} aria-current={openId === k.id ? "page" : undefined} className="quiet-row quiet-sub" title={`${k.name} (a sub-hub of ${name})`} data-testid={`sub-hub-${k.id}`}>
        <span aria-hidden className="quiet-sub-dot" style={{ background: k.color }} /><span className="truncate">{k.name}</span></a>)}
      {open && root === hereRoot && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { inside: true } }))} className="quiet-row quiet-sub" data-testid="sub-hub-add"><Plus className="h-3.5 w-3.5" /><span>New sub-hub</span></button>}
    </div>;
  };
  const builtIn = (hub: "work" | "life" | "family", cur: HubSwitchCurrent, href: "#/workhub" | "#/lifehub" | "#/familyhub", tone: "work" | "life" | "family", testId?: string) => {
    const on = current === cur || (!list && inside === hub), look = looks[hub];
    return withSubs(hub, builtInName(looks, hub), <a href={href} onClick={(e) => switchHub(href, e)} aria-current={on ? "page" : undefined} className={item(on)} style={style(on)} title={`Arise To Do — ${builtInName(looks, hub)}`} data-testid={testId}>
      <HubMark tone={tone} accent={look?.color || undefined} className="h-[15px] w-[15px] shrink-0" /><span className={list ? "truncate" : "hidden sm:inline"}>{builtInName(looks, hub)}</span></a>);
  };
  const own = (id: string, name: string, color: string, sub = false) => {
    const on = openId === id || (!list && inside === id);
    return withSubs(id, name, <a key={id} href={hubHash(id)} onClick={(e) => switchHub(hubHash(id) as `#/hub/${string}`, e)} aria-current={on ? "page" : undefined} className={item(on)} style={style(on)} title={sub ? `${name} (a sub-hub)` : name} data-testid={`hub-switch-${id}`}>
      <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[5px] text-[9px] font-black text-white" style={{ background: color }}>{name.slice(0, 1).toUpperCase()}</span>
      <span className={list ? "truncate" : sub ? "hidden max-w-[8rem] truncate md:inline" : "hidden max-w-[8rem] truncate sm:inline"}>{name}</span></a>);
  };
  return <nav aria-label="Switch app" className={list ? "flex flex-col gap-px" : `inline-flex max-w-[calc(100vw-9rem)] shrink-0 items-center gap-0.5 overflow-x-auto rounded-xl p-1 ring-1 [scrollbar-width:none] ${night ? "" : "bg-slate-100 ring-slate-200"}`}
    style={night && !list ? ({ background: "#1e293b", "--tw-ring-color": "#334155" } as CSSProperties) : undefined} data-testid={list ? "hub-todo-switch-list" : "hub-todo-switch"}>
    {builtIn("work", "hub", "#/workhub", "work")}
    {builtIn("life", "todo", "#/lifehub", "life")}
    {builtIn("family", "family", "#/familyhub", "family", "hub-switch-family")}
    {topHubs(spaces).map((x) => own(x.id, x.name, x.color))}
    <button type="button" onClick={() => window.dispatchEvent(new Event(HUBS_OPEN_EVENT))} aria-label="New hub, or manage hubs" title="New hub, or manage hubs"
      className={list ? "quiet-row" : `inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg ${night ? "text-slate-300 hover:bg-white/10" : "text-slate-500 hover:bg-white hover:text-slate-900"}`} data-testid="hub-switch-add"><Plus className="h-4 w-4" />{list && <span>New hub</span>}</button>
    <HubsSheetHost />
  </nav>;
}
