// Arise LifeHub: the menu on a phone, placed the way the family chose in Customize, with the same choices as
// WorkHub: a strip down the left or right side (scrolls up and down), a bar across the top or bottom, or an
// app drawer (a round button that opens every section as app icons, with search). It can close with a Hide
// button, by itself once a section is picked, or never. On a computer (lg and up) the sidebar is used instead.
import { plainName } from "@shared/plainNames";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Folder, LayoutGrid, Pencil, Plus, Search, X } from "lucide-react";
import { arrangeDrawer, foldMenu, type MenuClose, type MenuFolder, type MenuSide } from "@shared/hubLayout";
import { inDuoPane } from "@/lib/useAriseDuo";
import { OPEN_APPS_EVENT } from "./PhoneTabBar";
import { lockPageScroll } from "@/lib/scrollLock";
import { AppDrawerGrid } from "./AppDrawerGrid";
import { MenuTile } from "@/components/MenuTile";

export type PhoneMenuItem = { id: string; label: string; icon: ReactNode; active: boolean; badge?: number; color?: string; onClick: () => void;
  /** Takes it out of the hub (the phone menu asks first: swipe the row left, or Edit). Left out: it can't be removed. */
  onRemove?: () => void;
  /** What removing it means, when it isn't "everything saved in it stays" (a template table goes with its rows). */
  removeNote?: string };

const KEY = "arise-life-rail";

/** Whether the phone menu is showing, remembered on this device, and what the page must leave room for. */
export function usePhoneMenu(side: MenuSide, close: MenuClose) {
  // In a pane of the Todo Super App split screen the menu starts tucked away, and opening it there
  // doesn't change how it starts everywhere else.
  const pane = inDuoPane();
  const [rail, setRailState] = useState(() => { if (pane) return false; try { return localStorage.getItem(KEY) !== "closed"; } catch { return true; } });
  const setRail = (open: boolean) => { setRailState(open); if (pane) return; try { localStorage.setItem(KEY, open ? "open" : "closed"); } catch { /* not remembered */ } };
  const open = side !== "drawer" && side !== "tabs" && ((close === "always" && !pane) || rail);
  /** Room the page leaves for the menu on a phone (nothing on a computer). */
  const pad = side === "drawer" ? "" : side === "tabs" ? "max-lg:pb-28" : side === "left" ? (open ? "max-lg:pl-[80px]" : "max-lg:pl-9") : side === "right" ? (open ? "max-lg:pr-[80px]" : "max-lg:pr-9")
    : side === "top" ? (open ? "max-lg:pt-[76px]" : "max-lg:pt-6") : open ? "max-lg:pb-[92px]" : "";
  /** On a phone the menu may close by itself once a section is picked. */
  const afterPick = () => { if (close === "auto" && typeof window !== "undefined" && window.innerWidth < 1024) setRail(false); };
  return { open, setRail, pad, afterPick };
}

/** The phone menu itself. `top` is how far below the top of the screen it starts (under the header). */
export function PhoneMenu({ items: rawItems, side, close, open, setRail, afterPick, top = 65, folders = [], deskDrawer = false, hideLauncher = false, hideTab = false, onFolders, drawerOrder, drawerHidden, onArrange }: {
  /** Saves folders made right in the drawer (press and hold an app, then tap another to group them). */ onFolders?: (next: MenuFolder[]) => void;
  /** The drawer's order and removed apps (hold an app until they jiggle, then drag, or tap ✕), and saving them. */
  drawerOrder?: string[]; drawerHidden?: string[]; onArrange?: (order: string[], hidden: string[]) => void;
  items: PhoneMenuItem[]; side: MenuSide; close: MenuClose; open: boolean; setRail: (open: boolean) => void; afterPick: () => void; top?: number;
  /** Menu folders from Customize. */ folders?: MenuFolder[];
  /** The app drawer is also the menu on a computer. */ deskDrawer?: boolean;
  /** Leaves out the round button that opens the drawer (Home's start screen already shows every app). */ hideLauncher?: boolean;
  /** Leaves out the little "show menu" tab on the screen's edge (a look's own dock already has every button; the tab covered the page). */ hideTab?: boolean;
}) {
  // The same plain names as the Plugin Store (shared/plainNames.ts).
  const items = rawItems.map((it) => (plainName(it.label) === it.label ? it : { ...it, label: plainName(it.label) }));
  const [openFolders, setOpenFolders] = useState<string[]>([]);
  const toggleFolder = (id: string) => setOpenFolders((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const [apps, setApps] = useState(false);
  const [query, setQuery] = useState("");
  /** Inside the full app grid, tapping a folder drills into its own grid; a back button returns to the top level. */
  const [gridFolder, setGridFolder] = useState<string | null>(null);
  const swipe = useRef<number | null>(null);
  // The tab bar's Apps button opens this drawer.
  useEffect(() => {
    const show = () => setApps(true);
    window.addEventListener(OPEN_APPS_EVENT, show);
    return () => window.removeEventListener(OPEN_APPS_EVENT, show);
  }, []);
  useEffect(() => {
    if (!apps) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setApps(false); };
    const unlock = lockPageScroll();
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); unlock(); setQuery(""); setGridFolder(null); };
  }, [apps]);
  const pick = (item: PhoneMenuItem) => { item.onClick(); afterPick(); };
  const across = side === "top" || side === "bottom";
  const canHide = close !== "always";
  // The side menu uses the app drawer's order and removed apps, and is arranged the same way: hold an app (or tap
  // Edit at the end) to move apps up and down, remove them, or put them back.
  const fixedId = (id: string) => id === "home" || id === "app-store";
  const railItems = arrangeDrawer(items, drawerOrder ?? [], drawerHidden ?? []);
  const removedItems = items.filter((i) => (drawerHidden ?? []).includes(i.id));
  const [editing, setEditing] = useState(false);
  const holdTimer = useRef<number | null>(null), held = useRef(false);
  const hold = { onTouchStart: () => { held.current = false; if (onArrange) holdTimer.current = window.setTimeout(() => { held.current = true; setEditing(true); }, 550); },
    onTouchEnd: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); }, onTouchMove: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); },
    onContextMenu: (e: { preventDefault: () => void }) => { if (onArrange) { e.preventDefault(); setEditing(true); } } };
  const save = (shown: string[], hidden: string[]) => onArrange?.([...shown, ...(drawerOrder ?? []).filter((id) => !shown.includes(id))], hidden);
  const shownIds = railItems.map((i) => i.id);
  const moveBy = (id: string, by: -1 | 1) => { const i = shownIds.indexOf(id), j = i + by; if (i < 0 || j < 0 || j >= shownIds.length || fixedId(shownIds[j])) return; const next = [...shownIds]; [next[i], next[j]] = [next[j], next[i]]; save(next, drawerHidden ?? []); };
  const remove = (id: string) => save(shownIds.filter((x) => x !== id), [...(drawerHidden ?? []), id]);
  const putBack = (id: string) => save([...shownIds, id], (drawerHidden ?? []).filter((x) => x !== id));
  const badge = (n?: number) => (n ? <span className="absolute right-1 top-0.5 min-w-[16px] rounded-full bg-rose-600 px-1 text-[9px] font-bold leading-4 text-white">{n > 99 ? "99+" : n}</span> : null);

  const onPhone = side === "drawer" || side === "tabs";
  const searching = query.trim().length > 0;
  const openFolder = gridFolder ? folders.find((f) => f.id === gridFolder) : null;
  // The grid itself (search, folders, arranging): AppDrawerGrid.
  const drawer = !(onPhone || deskDrawer) ? null : <>
      {!apps && !hideLauncher && side !== "tabs" && <button type="button" onClick={() => setApps(true)} aria-label="Open all sections" data-testid="life-apps-open" data-duo-chrome=""
        onTouchStart={(e) => { swipe.current = e.touches[0].clientY; }} onTouchMove={(e) => { if (swipe.current !== null && swipe.current - e.touches[0].clientY > 30) { swipe.current = null; setApps(true); } }}
        className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-40 h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-[#292446] text-white shadow-xl transition active:scale-90 ${onPhone ? "inline-flex" : "hidden"} ${deskDrawer ? "lg:inline-flex" : "lg:hidden"}`}><LayoutGrid className="h-6 w-6" /></button>}
      <div className={`fixed inset-0 z-[480] ${onPhone ? "" : "max-lg:hidden"} ${deskDrawer ? "" : "lg:hidden"} ${apps ? "" : "pointer-events-none"}`} aria-hidden={!apps}>
        <div className={`absolute inset-0 bg-slate-950/30 transition-opacity duration-200 ${apps ? "opacity-100" : "opacity-0"}`} onClick={() => setApps(false)} />
        <div role="dialog" aria-modal="true" aria-label="All sections" data-testid="life-apps"
          className={`absolute inset-x-0 bottom-0 top-[max(2.5rem,var(--sat,env(safe-area-inset-top,0px)))] mx-auto flex max-w-3xl flex-col rounded-t-[2rem] lg:top-20 bg-white shadow-2xl transition-transform duration-300 ease-out ${apps ? "translate-y-0" : "translate-y-full"}`}
          onTouchStart={(e) => { swipe.current = e.touches[0].clientY; }}
          onTouchEnd={(e) => { const from = swipe.current; swipe.current = null; const list = document.getElementById("life-apps-list"); if (from !== null && e.changedTouches[0].clientY - from > 90 && (!list || list.scrollTop <= 0)) setApps(false); }}>
          <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" aria-hidden />
          <div className="flex items-center gap-2 px-4 pb-3 pt-3">
            {openFolder && !searching && <button type="button" onClick={() => setGridFolder(null)} aria-label="Back to all sections" tabIndex={apps ? 0 : -1} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" data-testid="life-apps-back"><ArrowLeft className="h-5 w-5" /></button>}
            <label className="flex min-h-11 flex-1 items-center gap-2 rounded-2xl bg-slate-100 px-3"><Search className="h-4 w-4 shrink-0 text-slate-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={openFolder ? `Search ${openFolder.name}` : "Search"} aria-label="Search sections" tabIndex={apps ? 0 : -1} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-500" /></label>
            <button type="button" onClick={() => setApps(false)} aria-label="Close" tabIndex={apps ? 0 : -1} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>
          <AppDrawerGrid items={items.map((i) => ({ id: i.id, label: i.label, icon: i.icon, onClick: i.onClick, active: i.active, badge: i.badge, background: i.color, fixed: i.id === "home" || i.id === "app-store" }))}
            folders={folders} onFolders={onFolders} order={drawerOrder} hidden={drawerHidden} onArrange={onArrange} open={apps} onClose={() => setApps(false)}
            query={query} gridFolder={gridFolder} setGridFolder={setGridFolder} prefix="life" base="#292446" activeBg="#7968e5" listId="life-apps-list" />
        </div>
      </div>
    </>;
  if (onPhone) return drawer;

  const place = side === "top" ? `inset-x-0 border-b px-2 py-1.5 ${open ? "translate-y-0" : "-translate-y-[150%]"}`
    : side === "bottom" ? `inset-x-0 bottom-0 border-t px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${open ? "translate-y-0" : "translate-y-full"}`
    : `bottom-0 w-[72px] pb-[max(0.5rem,env(safe-area-inset-bottom))] ${side === "right" ? "right-0 border-l" : "left-0 border-r"} ${open ? "translate-x-0" : side === "right" ? "translate-x-full" : "-translate-x-full"}`;
  const hideIcon = side === "top" ? <ChevronUp className="h-5 w-5" /> : side === "bottom" ? <ChevronDown className="h-5 w-5" /> : side === "right" ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />;
  const showIcon = side === "top" ? <ChevronDown className="h-5 w-5" /> : side === "bottom" ? <ChevronUp className="h-5 w-5" /> : side === "right" ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />;
  const tabPlace = side === "top" ? "left-1/2 h-7 w-14 -translate-x-1/2 rounded-b-xl border-t-0" : side === "bottom" ? "bottom-0 left-1/2 h-7 w-14 -translate-x-1/2 rounded-t-xl border-b-0 pb-[env(safe-area-inset-bottom)]"
    : side === "right" ? "right-0 h-14 w-7 rounded-l-xl border-r-0" : "left-0 h-14 w-7 rounded-r-xl border-l-0";

  return <>
    {drawer}
    {!open && !hideTab && <button type="button" onClick={() => setRail(true)} aria-label="Show menu" data-testid="life-rail-show" data-duo-chrome=""
      className={`fixed z-30 inline-flex items-center justify-center border border-slate-200 bg-white text-slate-600 shadow-md lg:hidden ${tabPlace}`} style={side === "bottom" ? undefined : { top: side === "top" ? top : top + 12 }}>{showIcon}</button>}
    <nav aria-label="LifeHub menu" aria-hidden={open ? undefined : true} data-testid="life-phone-menu" data-duo-chrome=""
      className={`fixed z-30 border-slate-200 bg-white transition-transform duration-200 lg:hidden ${place}`} style={side === "bottom" ? undefined : { top }}>
      <div className={`flex ${across ? "snap-x gap-1 overflow-x-auto" : "h-full touch-pan-y flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1.5"} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
        {canHide && <button type="button" onClick={() => setRail(false)} aria-label="Hide menu" tabIndex={open ? 0 : -1} data-testid="life-rail-hide"
          className={`flex min-h-11 ${across ? "min-w-11 px-2" : "w-full"} shrink-0 flex-col items-center justify-center rounded-xl text-[10px] font-semibold text-slate-500 hover:bg-slate-100`}>{hideIcon}Hide</button>}
        {foldMenu(railItems, folders).flatMap((entry) => entry.kind === "item" ? [entry.item] : [
          <button key={`folder-${entry.folder.id}`} type="button" onClick={() => toggleFolder(entry.folder.id)} aria-expanded={openFolders.includes(entry.folder.id) || entry.items.some((i) => i.active)} tabIndex={open ? 0 : -1}
            className={`relative flex min-h-[52px] ${across ? "min-w-[64px] snap-start" : "w-full"} shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[10px] font-semibold ${entry.items.some((i) => i.active) ? "text-slate-900" : "text-slate-500"}`}>
            <span className="[&_svg]:h-5 [&_svg]:w-5"><Folder /></span><span className={`${across ? "w-[72px]" : "w-[66px]"} line-clamp-2 break-words text-center leading-[1.15]`}>{entry.folder.name}</span>
          </button>,
          ...(openFolders.includes(entry.folder.id) || entry.items.some((i) => i.active) ? entry.items : [])]).map((item) => !("onClick" in item) ? item : <button key={item.id} type="button" onClick={() => { if (held.current) { held.current = false; return; } pick(item); }} {...hold} aria-current={item.active ? "page" : undefined} tabIndex={open ? 0 : -1} data-testid={`life-menu-${item.id}`}
          className={`relative flex min-h-[52px] ${across ? "min-w-[64px] snap-start" : "w-full"} shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[10px] font-semibold transition ${item.active ? "bg-[#292446] text-white" : "text-slate-500 hover:text-slate-900"}`}>
          <MenuTile id={item.id} color={item.color}>{item.icon}</MenuTile>
          <span className={`${across ? "w-[72px]" : "w-[66px]"} line-clamp-2 break-words text-center leading-[1.15]`}>{item.label}</span>
          {badge(item.badge)}
        </button>)}
        {onArrange && <button type="button" onClick={() => setEditing(true)} aria-label="Edit the menu" tabIndex={open ? 0 : -1} data-testid="life-rail-edit"
          className={`flex min-h-[52px] ${across ? "min-w-[64px] snap-start" : "w-full"} shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100`}><Pencil className="h-5 w-5" />Edit</button>}
      </div>
    </nav>
    {editing && onArrange && <div className="fixed inset-0 kb-sheet z-[490] flex items-end justify-center bg-slate-950/40 lg:hidden" onClick={() => setEditing(false)}>
      <div role="dialog" aria-modal="true" aria-label="Edit the menu" data-testid="life-rail-editor" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="flex items-center gap-2 px-5 pb-2 pt-4"><h2 className="flex-1 text-lg font-extrabold text-slate-900">Edit the menu</h2>
          <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-xl px-4 text-sm font-bold text-white bg-[#292446]">Done</button></div>
        <p className="px-5 pb-2 text-sm text-slate-500">Move apps up and down, or remove them. The app drawer uses the same order.</p>
        <ul className="flex-1 overflow-y-auto overscroll-contain px-3">
          {railItems.map((item, n) => <li key={item.id} className="flex min-h-14 items-center gap-2 rounded-2xl px-2">
            <MenuTile id={item.id} color={item.color} size="lg">{item.icon}</MenuTile>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{item.label}</span>
            {!fixedId(item.id) && <>
              <button type="button" onClick={() => moveBy(item.id, -1)} disabled={n === 0 || fixedId(railItems[n - 1]?.id)} aria-label={`Move ${item.label} up`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => moveBy(item.id, 1)} disabled={n === railItems.length - 1} aria-label={`Move ${item.label} down`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" onClick={() => remove(item.id)} aria-label={`Remove ${item.label} from the menu`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50"><X className="h-4 w-4" /></button>
            </>}
          </li>)}
          {removedItems.length > 0 && <li className="px-2 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Removed</li>}
          {removedItems.map((item) => <li key={item.id} className="flex min-h-14 items-center gap-2 rounded-2xl px-2 opacity-70">
            <MenuTile id={item.id} color={item.color} size="lg">{item.icon}</MenuTile>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{item.label}</span>
            <button type="button" onClick={() => putBack(item.id)} aria-label={`Put ${item.label} back`} className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"><Plus className="h-4 w-4" />Put back</button>
          </li>)}
        </ul>
      </div>
    </div>}
  </>;
}
