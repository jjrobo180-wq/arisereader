// The switch in the top bar between Arise WorkHub, LifeHub and FamilyHub (the one the whole family shares).
// Both use the same sign-in, so switching never asks to log in again.
// Night colours are set inline: the hubs' night stylesheets remap slate classes, which made
// the active pill's dark text turn light (invisible on its light background).
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { inDuoPane } from "@/lib/useAriseDuo";
import { replaceHub } from "@/lib/inAppBack";

/** Switches hubs in place: the switch is not a step in the browser's history, so Back never flips Work and Life. */
export function switchHub(hash: "#/workhub" | "#/lifehub" | "#/familyhub" | "#/businesshub" | `#/hub/${string}`, e?: MouseEvent) {
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; // a new tab or window: leave it be
  e?.preventDefault();
  if (window.location.hash === hash) return;
  // On one side of the split screen, the split screen changes what that side shows (so it's kept, and the
  // other side stays as it is). The Business Hub opens in place, like your own hubs (the split screen knows the three).
  if (hash === "#/businesshub") { replaceHub(hash); return; }
  if (inDuoPane() && !hash.startsWith("#/hub/")) {
    const msg: DuoSwitchMessage = { type: DUO_SWITCH_MESSAGE, hub: hash.slice(2) as DuoSwitchMessage["hub"] };
    try { window.parent.postMessage(msg, window.location.origin); return; } catch { /* go on in this side */ }
  }
  replaceHub(hash);
}
/** A side of the split screen asking to show another hub (pages/DuoSplit.tsx). */
export const DUO_SWITCH_MESSAGE = "arise-duo-switch-hub";
export type DuoSwitchMessage = { type: typeof DUO_SWITCH_MESSAGE; hub: "workhub" | "lifehub" | "familyhub" };
import HubMark from "@/components/HubMark";
import { ChevronRight, MoreHorizontal, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { HubSpace } from "@shared/hubSpaces";
import { HUBS_OPEN_EVENT, HubsSheetHost, builtInName, hubHash, useHubSpaces } from "@/lib/hubSpaces";
import { subHubsOf, topHubs } from "@shared/hubSpaces";
import { useBusinessMe } from "@/lib/business";

/** Which hub is showing: WorkHub ("hub"), LifeHub ("todo"), FamilyHub ("family"), the Business Hub ("business") or one
 *  of your own ("space:<id>"). */
export type HubSwitchCurrent = "hub" | "todo" | "family" | "business" | `space:${string}`;

export default function HubSwitch({ current, night, list = false }: { current: HubSwitchCurrent; night?: boolean; /** One row per hub, for the quiet side menu on a computer. */ list?: boolean }) {
  // Your names and colours for the three hubs, your own hubs, and their sub-hubs (Dec 2, 2026: lib/hubSpaces.tsx).
  const { spaces, looks, menu, api } = useHubSpaces();
  // The Business Hub is there only for business accounts and the people they invited (lib/business.ts).
  const { me: business } = useBusinessMe();
  // The site admin sees it before starting a company too (canStart is only true for them then; the owner, Dec 13, 2026).
  const hasBusiness = current === "business" || (business?.workspaces?.length ?? 0) > 0 || business?.canStart === true;
  const { user } = useAuth();
  const me = Number(user?.id || 0);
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
  // Each sub-hub has a ⋯ menu (edit, share, move, archive, delete) and can be dragged into a new order (the owner,
  // Dec 3, 2026). The order and the archive are kept on the account (lib/hubSpaces.tsx setMenu).
  const [drag, setDrag] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState<string[]>([]);
  const ordered = (kids: HubSpace[]) => { const at = (id: string) => { const i = menu.order.indexOf(id); return i < 0 ? 1e6 : i; }; return [...kids].sort((a, b) => at(a.id) - at(b.id)); };
  const saveOrder = (ids: string[]) => { void api.setMenu({ ...menu, order: [...ids, ...menu.order.filter((x) => !ids.includes(x))] }).catch(() => {}); };
  const moveTo = (root: string, from: string, to: string) => {
    const ids = ordered(subHubsOf(spaces, root)).map((k) => k.id).filter((x) => x !== from);
    ids.splice(Math.max(0, ids.indexOf(to)), 0, from);
    saveOrder(ids);
  };
  const moveBy = (root: string, id: string, by: -1 | 1) => {
    const ids = ordered(subHubsOf(spaces, root)).filter((k) => !menu.archived.includes(k.id)).map((k) => k.id);
    const i = ids.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    saveOrder(ids);
  };
  const archive = (id: string, on: boolean) => { setMenuFor(null); void api.setMenu({ ...menu, archived: on ? [...menu.archived.filter((x) => x !== id), id] : menu.archived.filter((x) => x !== id) }).catch(() => {}); };
  const manage = (id: string) => { setMenuFor(null); window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { manage: id } })); };
  const removeSub = async (k: HubSpace, parentHref: string) => {
    setMenuFor(null);
    const owner = k.ownerId === me;
    if (!window.confirm(owner ? `Delete ${k.name}? Everything in it is deleted for everyone in it.` : `Leave ${k.name}? You can join again with its code.`)) return;
    try { if (owner) await api.remove(k.id); else await api.leave(k.id); if (openId === k.id) window.location.replace(parentHref); }
    catch (e) { window.alert((e as Error)?.message || "That didn't work. Try again."); }
  };
  const subRow = (root: string, k: HubSpace, parentHref: string, archived: boolean) => <div key={k.id} className="quiet-sub-item" data-dragging={drag === k.id ? "true" : undefined}
    draggable={!archived} onDragStart={(e) => { setDrag(k.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDrag(null)}
    onDragOver={drag && drag !== k.id ? (e) => e.preventDefault() : undefined} onDrop={drag && drag !== k.id ? (e) => { e.preventDefault(); moveTo(root, drag, k.id); setDrag(null); } : undefined}>
    <a href={hubHash(k.id)} onClick={(e) => switchHub(hubHash(k.id) as `#/hub/${string}`, e)} aria-current={openId === k.id ? "page" : undefined} className="quiet-row quiet-sub" title={`${k.name} (a sub-hub)`} data-testid={`sub-hub-${k.id}`}>
      <span aria-hidden className="quiet-sub-dot" style={{ background: k.color }} /><span className="truncate">{k.name}</span></a>
    <button type="button" onClick={() => setMenuFor(menuFor === k.id ? null : k.id)} aria-haspopup="menu" aria-expanded={menuFor === k.id} aria-label={`${k.name} options`} title="Options" className="quiet-sub-more" data-testid={`sub-hub-more-${k.id}`}><MoreHorizontal className="h-4 w-4" /></button>
    {menuFor === k.id && <>
      <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-[70] cursor-default" onClick={() => setMenuFor(null)} />
      <div role="menu" aria-label={`${k.name} options`} className="quiet-sub-menu" data-testid={`sub-hub-menu-${k.id}`}>
        <button type="button" role="menuitem" onClick={() => manage(k.id)}>Edit name and color</button>
        <button type="button" role="menuitem" onClick={() => manage(k.id)}>Share</button>
        {!archived && <><button type="button" role="menuitem" onClick={() => { setMenuFor(null); moveBy(root, k.id, -1); }}>Move up</button>
        <button type="button" role="menuitem" onClick={() => { setMenuFor(null); moveBy(root, k.id, 1); }}>Move down</button></>}
        <button type="button" role="menuitem" onClick={() => archive(k.id, !archived)} data-testid={`sub-hub-archive-${k.id}`}>{archived ? "Unarchive" : "Archive"}</button>
        <button type="button" role="menuitem" className="quiet-danger" onClick={() => void removeSub(k, parentHref)}>{k.ownerId === me ? "Delete" : "Leave"}</button>
      </div>
    </>}
  </div>;
  const withSubs = (root: string, name: string, row: ReactNode, parentHref: string = hubHash(root)): ReactNode => {
    if (!list) return row;
    const all = ordered(subHubsOf(spaces, root)), open = isOpen(root);
    const kids = all.filter((k) => !menu.archived.includes(k.id)), gone = all.filter((k) => menu.archived.includes(k.id));
    const seeGone = showArchived.includes(root);
    return <div key={`g-${root}`} className="quiet-hub" data-testid={`hub-group-${root}`}>
      <div className="quiet-hub-row">{row}
        {(all.length > 0 || root === hereRoot) && <button type="button" onClick={() => toggle(root)} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${name}'s sub-hubs`} title={`${name}'s sub-hubs`} className="quiet-hub-toggle" data-testid={`hub-subs-${root}`}>
          <ChevronRight className={`h-3.5 w-3.5 transition ${open ? "rotate-90" : ""}`} /></button>}
      </div>
      {open && kids.map((k) => subRow(root, k, parentHref, false))}
      {open && gone.length > 0 && <button type="button" onClick={() => setShowArchived((x) => (seeGone ? x.filter((y) => y !== root) : [...x, root]))} aria-expanded={seeGone} className="quiet-row quiet-sub quiet-archived-toggle" data-testid={`sub-hub-archived-${root}`}>
        <span>{seeGone ? "Hide archived" : `Archived (${gone.length})`}</span></button>}
      {open && seeGone && gone.map((k) => subRow(root, k, parentHref, true))}
      {open && root === hereRoot && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { inside: true } }))} className="quiet-row quiet-sub" data-testid="sub-hub-add"><Plus className="h-3.5 w-3.5" /><span>New sub-hub</span></button>}
    </div>;
  };
  const builtIn = (hub: "work" | "life" | "family", cur: HubSwitchCurrent, href: "#/workhub" | "#/lifehub" | "#/familyhub", tone: "work" | "life" | "family", testId?: string) => {
    const on = current === cur || (!list && inside === hub), look = looks[hub];
    return withSubs(hub, builtInName(looks, hub), <a key={hub} href={href} onClick={(e) => switchHub(href, e)} aria-current={on ? "page" : undefined} className={item(on)} style={style(on)} title={`Arise To Do — ${builtInName(looks, hub)}`} data-testid={testId}>
      <HubMark tone={tone} accent={look?.color || undefined} className="h-[15px] w-[15px] shrink-0" /><span className={list ? "truncate" : "hidden sm:inline"}>{builtInName(looks, hub)}</span></a>, href);
  };
  const own = (id: string, name: string, color: string, sub = false) => {
    const on = openId === id || (!list && inside === id);
    return withSubs(id, name, <a key={id} href={hubHash(id)} onClick={(e) => switchHub(hubHash(id) as `#/hub/${string}`, e)} aria-current={on ? "page" : undefined} className={item(on)} style={style(on)} title={sub ? `${name} (a sub-hub)` : name} data-testid={`hub-switch-${id}`}>
      <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[5px] text-[9px] font-black text-white" style={{ background: color }}>{name.slice(0, 1).toUpperCase()}</span>
      <span className={list ? "truncate" : sub ? "hidden max-w-[8rem] truncate md:inline" : "hidden max-w-[8rem] truncate sm:inline"}>{name}</span></a>);
  };
  // At night the pill is charcoal like the rest of the night look, not navy (Dec 13, 2026).
  return <nav aria-label="Switch app" className={list ? "flex flex-col gap-px" : `inline-flex max-w-[calc(100vw-9rem)] shrink-0 items-center gap-0.5 overflow-x-auto rounded-xl p-1 ring-1 [scrollbar-width:none] ${night ? "" : "bg-slate-100 ring-slate-200"}`}
    style={night && !list ? ({ background: "#262626", "--tw-ring-color": "#333333" } as CSSProperties) : undefined} data-testid={list ? "hub-todo-switch-list" : "hub-todo-switch"}>
    {builtIn("work", "hub", "#/workhub", "work")}
    {builtIn("life", "todo", "#/lifehub", "life")}
    {builtIn("family", "family", "#/familyhub", "family", "hub-switch-family")}
    {hasBusiness && <a key="business" href="#/businesshub" onClick={(e) => switchHub("#/businesshub", e)} aria-current={current === "business" ? "page" : undefined} className={item(current === "business")} style={style(current === "business")} title="Arise Business Hub" data-testid="hub-switch-business">
      <HubMark tone="business" className="h-[15px] w-[15px] shrink-0" /><span className={list ? "truncate" : "hidden sm:inline"}>Business Hub</span></a>}
    {topHubs(spaces).map((x) => own(x.id, x.name, x.color))}
    <button type="button" onClick={() => window.dispatchEvent(new Event(HUBS_OPEN_EVENT))} aria-label="New hub, or manage hubs" title="New hub, or manage hubs"
      className={list ? "quiet-row" : `inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-lg ${night ? "text-slate-300 hover:bg-white/10" : "text-slate-500 hover:bg-white hover:text-slate-900"}`} data-testid="hub-switch-add"><Plus className="h-4 w-4" />{list && <span>New hub</span>}</button>
    <HubsSheetHost />
  </nav>;
}
