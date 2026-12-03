// The switch in the top bar between Arise WorkHub, LifeHub and FamilyHub (the one the whole family shares).
// Both use the same sign-in, so switching never asks to log in again.
// Night colours are set inline: the hubs' night stylesheets remap slate classes, which made
// the active pill's dark text turn light (invisible on its light background).
import type { CSSProperties, MouseEvent } from "react";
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
import { Plus } from "lucide-react";
import { HUBS_OPEN_EVENT, HubsSheetHost, builtInName, hubHash, useHubSpaces } from "@/lib/hubSpaces";
import { subHubsOf, topHubs } from "@shared/hubSpaces";

/** Which hub is showing: WorkHub ("hub"), LifeHub ("todo"), FamilyHub ("family") or one of your own ("space:<id>"). */
export type HubSwitchCurrent = "hub" | "todo" | "family" | `space:${string}`;

export default function HubSwitch({ current, night }: { current: HubSwitchCurrent; night?: boolean }) {
  // Your names and colours for the three hubs, your own hubs, and their sub-hubs (Dec 2, 2026: lib/hubSpaces.tsx).
  const { spaces, looks } = useHubSpaces();
  const item = (on: boolean, color?: string) => `inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition sm:px-3 ${night
    ? on ? "" : "hover:bg-white/10"
    : on ? (color ? "text-white" : "bg-slate-900 text-white") : "text-slate-500 hover:text-slate-900"}`;
  const style = (on: boolean, color?: string): CSSProperties | undefined => night ? (on ? { background: color || "#e2e8f0", color: color ? "#fff" : "#0f172a" } : { color: "#cbd5e1" }) : on && color ? { background: color } : undefined;
  const openId = current.startsWith("space:") ? current.slice(6) : "";
  const openSpace = spaces.find((x) => x.id === openId);
  // The hub whose sub-hubs show: the one open, or the one the open sub-hub is in.
  const family = openSpace?.parent ?? (current === "hub" ? "work" : current === "todo" ? "life" : current === "family" ? "family" : openId);
  const subs = family ? subHubsOf(spaces, family) : [];
  const builtIn = (hub: "work" | "life" | "family", cur: HubSwitchCurrent, href: "#/workhub" | "#/lifehub" | "#/familyhub", tone: "work" | "life" | "family", testId?: string) => {
    const on = current === cur, look = looks[hub];
    return <a href={href} onClick={(e) => switchHub(href, e)} aria-current={on ? "page" : undefined} className={item(on, look?.color)} style={style(on, look?.color)} title={`Arise To Do — ${builtInName(looks, hub)}`} data-testid={testId}>
      <HubMark tone={tone} className="h-[15px] w-[15px] shrink-0" /><span className="hidden sm:inline">{builtInName(looks, hub)}</span></a>;
  };
  const own = (id: string, name: string, color: string, sub = false) => {
    const on = openId === id;
    return <a key={id} href={hubHash(id)} onClick={(e) => switchHub(hubHash(id) as `#/hub/${string}`, e)} aria-current={on ? "page" : undefined} className={item(on, color)} style={style(on, color)} title={sub ? `${name} (a sub-hub)` : name} data-testid={`hub-switch-${id}`}>
      <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[5px] text-[9px] font-black text-white" style={{ background: on ? "rgba(255,255,255,.25)" : color }}>{name.slice(0, 1).toUpperCase()}</span>
      <span className={sub ? "hidden max-w-[8rem] truncate md:inline" : "hidden max-w-[8rem] truncate sm:inline"}>{name}</span></a>;
  };
  return <nav aria-label="Switch app" className={`inline-flex max-w-[calc(100vw-9rem)] shrink-0 items-center gap-0.5 overflow-x-auto rounded-xl p-1 ring-1 [scrollbar-width:none] ${night ? "" : "bg-slate-100 ring-slate-200"}`}
    style={night ? ({ background: "#1e293b", "--tw-ring-color": "#334155" } as CSSProperties) : undefined} data-testid="hub-todo-switch">
    {builtIn("work", "hub", "#/workhub", "work")}
    {builtIn("life", "todo", "#/lifehub", "life")}
    {builtIn("family", "family", "#/familyhub", "family", "hub-switch-family")}
    {topHubs(spaces).map((x) => own(x.id, x.name, x.color))}
    {subs.length > 0 && <span className={`mx-0.5 h-5 w-px ${night ? "bg-white/20" : "bg-slate-300"}`} aria-hidden />}
    {subs.map((x) => own(x.id, x.name, x.color, true))}
    <button type="button" onClick={() => window.dispatchEvent(new Event(HUBS_OPEN_EVENT))} aria-label="New hub, or manage hubs" title="New hub, or manage hubs"
      className={`inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg ${night ? "text-slate-300 hover:bg-white/10" : "text-slate-500 hover:bg-white hover:text-slate-900"}`} data-testid="hub-switch-add"><Plus className="h-4 w-4" /></button>
    <HubsSheetHost />
  </nav>;
}
