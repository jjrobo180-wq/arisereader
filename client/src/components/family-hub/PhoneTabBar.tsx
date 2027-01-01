// Todo Super App on a phone: a floating tab bar along the bottom (Home, Tasks, Add, Apps, You), the same
// shape as the one in Podster. Apps opens the full app drawer (PhoneMenu); You opens a sheet with the
// account and every setting. On a computer (lg and up) the sidebar is used instead, so this hides.
import { WALLPAPERS, wallpaperOf } from "@shared/launcher";
import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { openAi } from "@/lib/duoLinks";
import { CheckSquare, ChevronRight, Home, Layers, LayoutGrid, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { settingsSheetGroups, sheetSwitch } from "./settingsSheet";
import "./settingsSheet.css";
import { PHONE_ACCENT, type PhoneLook } from "@shared/hubLayout";
import { useAiOff } from "@/lib/aiOff";
import { initialsOf } from "@shared/spotlight";
import { haptic } from "@/lib/haptics";

/** Opens the app drawer in PhoneMenu from anywhere. */
export const OPEN_APPS_EVENT = "arise:open-apps";
/** Opens Arise Intelligence (components/LifeAssistant.tsx listens; the same name as its OPEN_AI). */
export const OPEN_AI_EVENT = "arise-ai-open";
/** Closes the Plugin Store (components/plugin-store/PluginStore.tsx listens): on a phone the bar stays over it. */
export const CLOSE_STORE_EVENT = "arise:close-store";
const closeStore = () => window.dispatchEvent(new Event(CLOSE_STORE_EVENT));
/** How many plugins the switcher has (hub-pieces/PluginSwitcher.tsx sends it), for the number on Recents. */
export const RECENT_COUNT_EVENT = "arise:recent-count";
declare global { interface Window { __ariseRecentCount?: number } }
function useRecentCount() {
  const [n, setN] = useState(() => (typeof window !== "undefined" && window.__ariseRecentCount) || 0);
  useEffect(() => {
    const on = (e: Event) => setN(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener(RECENT_COUNT_EVENT, on);
    return () => window.removeEventListener(RECENT_COUNT_EVENT, on);
  }, []);
  return n;
}

export type TabSheetItem = { id: string; label: string; detail?: string; icon: ReactNode; onClick: () => void; danger?: boolean; /** On or off, for the settings that switch. */ on?: boolean };

/** Every look draws the same floating black bar (Dec 31, 2026). */
const FLOATING_BAR = true;
/** The + on the black bar: a look whose accent is black (Simple) keeps the app's purple, so the + still shows. */
const barAccent = (look: PhoneLook) => (PHONE_ACCENT[look] === "#111111" ? "#7968e5" : PHONE_ACCENT[look]);

export function PhoneTabBar({ home, tasks, addOpen, onHome, onTasks, onAdd, name, you, groups, status, youOpen, setYouOpen, raise = false, hub = "life", ai = true, look = null, night = false, pluginsOpen = false, store = false, onStore, onPlugins, lookNow, onPickLook, calendar = false, notes = false, onCalendar, onNotes, onSearch, wallpaper, onWallpaper, onSwitcher }: {
  home: boolean; tasks: boolean; addOpen: boolean;
  onHome: () => void; onTasks: () => void; onAdd: () => void;
  /** The signed-in person's name, for the You tab's initial and the sheet's heading. */ name: string;
  /** What the You sheet holds. */ you: TabSheetItem[];
  /** The same items in their groups (Notifications, Settings, Help & account), shown with their headings: the
   *  You sheet is the phone's only settings menu, the ⋯ button isn't in the top bar there (Dec 2, 2026). */
  groups?: { title: string; items: TabSheetItem[] }[];
  /** Whether everything is saved, as the ⋯ menu said it. */ status?: ReactNode;
  youOpen: boolean; setYouOpen: (open: boolean) => void;
  /** Sits a little higher, e.g. while something else is pinned to the bottom. */ raise?: boolean;
  /** LifeHub (Todo Super App, purple, sidebar from lg) or WorkHub (teal, sidebar from md). */ hub?: "life" | "work";
  /** Shows the Arise Intelligence tab (in every hub; a hub without it adds it when it's tapped). */ ai?: boolean;
  /** The phone look (shared/hubLayout.ts PhoneLook, Dec 3, 2026): Plugins opens that look's menu (PhoneLookMenu)
   *  instead of the app drawer, the + takes the look's color, and Mac Finder and Night have their own You menus. */
  look?: PhoneLook | null; pluginsOpen?: boolean; onPlugins?: () => void;
  /** The Plugin Store, on every bar in every look and hub (the owner, Dec 31, 2026: "for all the menus on all the themes
   *  on all hubs … add plugin store to the menu"): whether it's open, and opening it. */
  store?: boolean; onStore?: () => void;
  /** Opens the plugin switcher (hub-pieces/PluginSwitcher.tsx): swipe up on the bar, or hold Plugins. */
  onSwitcher?: () => void;
  /** Night mode: Lilac keeps its own menu at night (Dec 8, 2026) and takes Night's dark You sheet. */ night?: boolean;
  /** Night's You sheet picks the look: which one is on, and picking another. */
  lookNow?: "quiet" | "finder" | "lilac" | "night" | "other"; onPickLook?: (id: "quiet" | "finder" | "lilac" | "night") => void;
  /** White's tab bar (look "simple") has Calendar and Notes tabs: whether each is the page on screen, and opening it.
   *  A hub without one leaves it out, and that tab isn't shown. */
  calendar?: boolean; notes?: boolean; onCalendar?: () => void; onNotes?: () => void;
  /** Arise OS's dock has Search. */ onSearch?: () => void;
  /** Arise OS's background, and picking another (the settings sheet shows the choices). */ wallpaper?: string; onWallpaper?: (id: string) => void;
}) {
  const aiOff = useAiOff(); // AI off (lib/aiOff.ts): no AI tab
  const recentCount = useRecentCount();
  const work = hub === "work";
  const id = (x: string) => `${work ? "hub" : "life"}-${x}`;
  const phoneOnly = work ? "md:hidden" : "lg:hidden";
  useEffect(() => {
    if (!youOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setYouOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [youOpen, setYouOpen]);
  const initial = (name.trim()[0] || "Y").toUpperCase();
  // Marquee keeps the full settings sheet, by day and at night (the grouped cards, settingsSheet.css); its bar is the lighter
  // black at night so it shows on the black page.
  const darkYou = look === "night" || (night && look === "lilac") || (night && look === "spotlight");
  const liftBar = darkYou || (night && look === "marquee");
  // Home and Tasks close the Plugins menu and the You sheet if one is open (the owner, Dec 6, 2026).
  // The plugin switcher, like the iPhone's (Dec 30, 2026): swipe up on the bar, or hold the Plugins tab, to open it.
  // The tap a swipe or a hold ends with does nothing else.
  const gest = useRef<{ x: number; y: number; id: number; hold: ReturnType<typeof setTimeout> | null; done: boolean } | null>(null);
  const swallow = useRef(false);
  const fire = () => { const g = gest.current; if (!g || g.done || !onSwitcher) return; g.done = true; swallow.current = true; if (g.hold) clearTimeout(g.hold); haptic("medium"); onSwitcher(); };
  const switchGesture = onSwitcher ? {
    onPointerDown: (e: RPointerEvent) => {
      const onApps = !!(e.target as Element).closest?.('[data-testid$="tab-apps"]');
      gest.current = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false, hold: onApps ? setTimeout(fire, 480) : null };
    },
    onPointerMove: (e: RPointerEvent) => {
      const g = gest.current; if (!g || g.id !== e.pointerId || g.done) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (g.hold && Math.hypot(dx, dy) > 10) { clearTimeout(g.hold); g.hold = null; }
      if (dy < -42 && Math.abs(dy) > Math.abs(dx) * 1.3) fire();
    },
    onPointerUp: () => { const g = gest.current; if (g?.hold) clearTimeout(g.hold); gest.current = null; },
    onPointerCancel: () => { const g = gest.current; if (g?.hold) clearTimeout(g.hold); gest.current = null; },
    onClickCapture: (e: RMouseEvent) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } },
    onContextMenu: (e: RMouseEvent) => { if ((e.target as Element).closest?.('[data-testid$="tab-apps"]')) e.preventDefault(); },
  } : {};
  const shut = () => { if (pluginsOpen && onPlugins) onPlugins(); if (youOpen) setYouOpen(false); };
  // The bar's spots (the owner, Jan 1, 2027, canvas "Tab bar with app switcher", the pick "Recents tab, smaller
  // buttons"): seven even spots, the + in the middle one, small icons and words so nothing is squished.
  const tab = (active: boolean) => `relative flex h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-full text-[10.5px] font-semibold leading-none transition active:scale-90 ${active ? "text-white" : "text-white/60"}`;
  // Spotlight (the canvas "Spotlight theme", Dec 25, 2026): a flat bar across the bottom, white by day and near-black
  // at night, six even spots with a round black + in the middle and no word under it, and you as initials.
  // Marquee (Dec 29, 2026) has the same flat bar, in its own colors and poster type (marquee.css).
  // Marquee uses the floating black bar (the owner, Dec 30, 2026: "I want this as the bar at the bottom").
  const spot = look === "spotlight";
  const initials = initialsOf(name);
  const sIcon = (d: ReactNode) => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
  const spotBar = <nav aria-label={work ? "WorkHub" : "Todo Super App"} data-testid={id("tab-bar")} data-duo-chrome="" data-phone-bar="spotlight" data-spot-night={night ? "" : undefined}
    className={`spot-bar ${look && (pluginsOpen || youOpen) ? "z-[61]" : "z-[45]"} ${phoneOnly}`}>
    <button type="button" onClick={() => { closeStore(); shut(); onHome(); }} aria-current={home && !pluginsOpen ? "page" : undefined} data-testid={id("tab-home")}>{sIcon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />)}Home</button>
    <button type="button" onClick={() => { closeStore(); shut(); onTasks(); }} aria-current={tasks && !pluginsOpen ? "page" : undefined} data-testid={id("tab-tasks")}>{sIcon(<><rect x="4" y="4" width="16" height="16" rx="1.5" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>)}Tasks</button>
    <button type="button" onClick={onAdd} aria-label="Quick add" aria-haspopup="menu" aria-expanded={addOpen} data-add-toggle data-testid={id("tab-add")} className="spot-bar-add">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className={addOpen ? "rotate-45" : ""}><path d="M12 5v14M5 12h14" /></svg>
    </button>
    <button type="button" onClick={() => (onPlugins ? onPlugins() : window.dispatchEvent(new Event(OPEN_APPS_EVENT)))} aria-expanded={pluginsOpen} aria-current={pluginsOpen ? "page" : undefined} data-testid={id("tab-apps")}>{sIcon(<><rect x="4" y="4" width="6.5" height="6.5" rx="0.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="0.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="0.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="0.8" /></>)}Plugins</button>
    {onStore && <button type="button" onClick={() => { shut(); onStore(); }} aria-current={store ? "page" : undefined} data-testid={id("tab-store")}>{sIcon(<><path d="M5.5 7.5h13l-1 12.5h-11z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>)}Store</button>}
    {ai && !aiOff ? <button type="button" onClick={() => openAi()} aria-label="Arise Intelligence" data-testid={id("tab-ai")}>{sIcon(<path d="M12 3l2 5.5L19.5 10 14 12l-2 6-2-6-5.5-2L10 8.5z" />)}AI</button> : <span aria-hidden />}
    <button type="button" onClick={() => { if (!youOpen) closeStore(); setYouOpen(!youOpen); }} aria-haspopup="dialog" aria-expanded={youOpen} aria-current={youOpen ? "page" : undefined} data-testid={id("tab-you")}>
      <span className="spot-bar-me" aria-hidden>{initials}</span>You
    </button>
  </nav>;
  // White (look "simple", the owner, Dec 29, 2026, canvas "Minimal themes" (for the To Do app), menu 2): a plain white
  // bar that is always there, with a word under every button: Home, To-dos, Calendar, Notes and More. More opens one
  // white sheet with the plugins, AI and every setting; a round black + above the bar adds something.
  const simple = look === "simple";
  const shutAll = () => { closeStore(); shut(); };
  const simpleBar = <>
    <nav aria-label={work ? "WorkHub" : "Todo Super App"} data-testid={id("tab-bar")} data-duo-chrome="" data-phone-bar="simple"
      className={`simple-bar ${pluginsOpen || youOpen ? "z-[61]" : "z-[45]"} ${phoneOnly}`}>
      <button type="button" onClick={() => { shutAll(); onHome(); }} aria-current={home && !pluginsOpen && !youOpen ? "page" : undefined} data-testid={id("tab-home")}>{sIcon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />)}Home</button>
      <button type="button" onClick={() => { shutAll(); onTasks(); }} aria-current={tasks && !pluginsOpen && !youOpen ? "page" : undefined} data-testid={id("tab-tasks")}>{sIcon(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 3 3 5-6" /></>)}To-dos</button>
      {onCalendar && <button type="button" onClick={() => { shutAll(); onCalendar(); }} aria-current={calendar && !pluginsOpen && !youOpen ? "page" : undefined} data-testid={id("tab-calendar")}>{sIcon(<><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></>)}Calendar</button>}
      {/* Plugins, right on the bar (the owner, Dec 29, 2026: "make the plugin button visible instead of the user having
          to go to settings then plugins"). Notes is the first square in it. */}
      <button type="button" onClick={() => { if (youOpen) setYouOpen(false); closeStore(); if (onPlugins) onPlugins(); else window.dispatchEvent(new Event(OPEN_APPS_EVENT)); }} aria-expanded={pluginsOpen} aria-current={pluginsOpen ? "page" : undefined} data-testid={id("tab-apps")}>{sIcon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></>)}Plugins</button>
      {onStore && <button type="button" onClick={() => { shut(); onStore(); }} aria-current={store ? "page" : undefined} data-testid={id("tab-store")}>{sIcon(<><path d="M5.5 7.5h13l-1 12.5h-11z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>)}Store</button>}
      <button type="button" onClick={() => { if (pluginsOpen && onPlugins) onPlugins(); if (!youOpen) closeStore(); setYouOpen(!youOpen); }} aria-haspopup="dialog" aria-expanded={youOpen} aria-current={youOpen ? "page" : undefined} data-testid={id("tab-more")}>{sIcon(<><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>)}More</button>
    </nav>
    {/* Hidden while the plugins or More are open, so it never sits on top of them. */}
    {!pluginsOpen && !youOpen && <button type="button" onClick={onAdd} aria-label="Add" aria-haspopup="menu" aria-expanded={addOpen} data-add-toggle data-testid={id("tab-add")}
      className={`simple-add z-[45] ${phoneOnly}`}>
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className={addOpen ? "rotate-45" : ""}><path d="M12 5v14M5 12h14" /></svg>
    </button>}
  </>;
  // White's More sheet: the plugins and AI first, then the same settings the You sheet has.
  const moreFirst: { title: string; items: TabSheetItem[] }[] = simple ? [{ title: "", items: [
    ...(onPlugins ? [{ id: "plugins", label: "All my plugins", detail: "Everything you added, A to Z", icon: sIcon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></>), onClick: onPlugins }] : []),
    ...(ai && !aiOff ? [{ id: "ai", label: "Ask AI", detail: "Arise Intelligence", icon: sIcon(<path d="M12 3l2 5.5L19.5 10 14 12l-2 6-2-6-5.5-2L10 8.5z" />), onClick: () => openAi() }] : []),
  ] }] : [];
  const sheetGroups = simple ? [...moreFirst, ...(groups ?? [{ title: "Settings", items: you }])] : groups;
  // Launcher (look "launcher", Dec 29, 2026): a dock like a phone's, five squares on frosted glass: Home, Search, a
  // purple + to add, Ask AI and the App Library. You and the settings are in the App Library's top corner.
  const launcher = look === "launcher";
  const launcherDock = <nav aria-label={work ? "WorkHub" : "Todo Super App"} data-testid={id("tab-bar")} data-duo-chrome="" data-phone-bar="launcher"
    className={`launch-dock ${pluginsOpen || youOpen ? "z-[61]" : "z-[45]"} ${phoneOnly}`}>
    <button type="button" onClick={() => { shutAll(); onHome(); }} aria-label="Home" aria-current={home && !pluginsOpen ? "page" : undefined} data-testid={id("tab-home")}>{sIcon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />)}</button>
    {onSearch && <button type="button" onClick={() => { shutAll(); onSearch(); }} aria-label="Search" data-testid={id("tab-search")}>{sIcon(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>)}</button>}
    <button type="button" onClick={onAdd} aria-label="Quick add" aria-haspopup="menu" aria-expanded={addOpen} data-add-toggle data-testid={id("tab-add")} className="launch-dock-add">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className={addOpen ? "rotate-45" : ""}><path d="M12 5v14M5 12h14" /></svg></button>
    {ai && !aiOff && <button type="button" onClick={() => openAi()} aria-label="Arise Intelligence" data-testid={id("tab-ai")}>{sIcon(<path d="M12 3l2 5.5L19.5 10 14 12l-2 6-2-6-5.5-2L10 8.5z" />)}</button>}
    <button type="button" onClick={() => (onPlugins ? onPlugins() : window.dispatchEvent(new Event(OPEN_APPS_EVENT)))} aria-label="App Library" aria-expanded={pluginsOpen} aria-current={pluginsOpen ? "page" : undefined} data-testid={id("tab-apps")}>{sIcon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></>)}</button>
    {onStore && <button type="button" onClick={() => { shut(); onStore(); }} aria-label="Plugin Store" aria-current={store ? "page" : undefined} data-testid={id("tab-store")}>{sIcon(<><path d="M5.5 7.5h13l-1 12.5h-11z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>)}</button>}
    <button type="button" onClick={() => { if (pluginsOpen && onPlugins) onPlugins(); if (!youOpen) closeStore(); setYouOpen(!youOpen); }} aria-label="Settings" aria-haspopup="dialog" aria-expanded={youOpen} aria-current={youOpen ? "page" : undefined} data-testid={id("tab-settings")}>{sIcon(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>)}</button>
  </nav>;
  return <>
    <div style={{ display: "contents" }} {...switchGesture} data-testid={id("tab-gesture")}>
    {/* Spotlight, Simple and Arise OS use the floating black bar too, like Marquee (the owner, Dec 31, 2026: "Add to
        spotlight theme, simple theme, arise os theme, tile theme"). Their own bars are kept below for the record. */}
    {/* Home · Tasks · Plugins · + · Recents · AI · You (Jan 1, 2027). The Plugin Store is pinned at the top of Plugins;
        Marquee has no Plugins (below), so its Store keeps that spot. A spot whose button a hub or look hasn't (AI off)
        stays empty, so the + is always in the middle. */}
    {FLOATING_BAR || !(launcher || simple || spot) ? <nav aria-label={work ? "WorkHub" : "Todo Super App"} data-testid={id("tab-bar")} data-duo-chrome=""
      data-phone-bar={look ?? undefined} data-bar-layout="even"
      className={`fixed inset-x-[18px] ${look && (pluginsOpen || youOpen) ? "z-[61]" : "z-[45]"} mx-auto grid h-16 max-w-md grid-cols-7 items-center rounded-full ${liftBar ? "bg-[#2c2c2e]" : "bg-[#1c1c1e]"} px-2 shadow-[0_12px_32px_#00000055] ring-1 ring-white/10 ${phoneOnly} ${raise ? "bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)]" : "bottom-[max(0.75rem,env(safe-area-inset-bottom))]"}`}>
      <button type="button" onClick={() => { closeStore(); shut(); onHome(); }} aria-current={home && !pluginsOpen ? "page" : undefined} className={tab(home && !pluginsOpen)} data-testid={id("tab-home")}><Home className="h-[21px] w-[21px]" />Home</button>
      <button type="button" onClick={() => { closeStore(); shut(); onTasks(); }} aria-current={tasks && !pluginsOpen ? "page" : undefined} className={tab(tasks && !pluginsOpen)} data-testid={id("tab-tasks")}><CheckSquare className="h-[21px] w-[21px]" />Tasks</button>
      {/* Marquee has no plugin drawer: its Home already lists every plugin (the owner, Dec 30, 2026: "take away the
          app drawer since the Home Screen for this theme already lists the plugins"). Hold Plugins for the switcher. */}
      {look !== "marquee" ? <button type="button" onClick={() => (look && onPlugins ? onPlugins() : window.dispatchEvent(new Event(OPEN_APPS_EVENT)))} aria-expanded={look ? pluginsOpen : undefined}
        className={tab(pluginsOpen)} data-testid={id("tab-apps")}><LayoutGrid className="h-[21px] w-[21px]" />Plugins</button>
        : onStore ? <button type="button" onClick={() => { shut(); onStore(); }} aria-current={store ? "page" : undefined} className={tab(store)} data-testid={id("tab-store")}><ShoppingBag className="h-[21px] w-[21px]" />Store</button>
        : <span aria-hidden />}
      <div className="flex justify-center">
        <button type="button" onClick={onAdd} aria-label="Quick add" aria-haspopup="menu" aria-expanded={addOpen} data-add-toggle data-testid={id("tab-add")}
          className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full ${look ? "" : "bg-[#7968e5] text-white"} shadow-md transition active:scale-90`}
          style={look ? (addOpen ? { background: "#ffffff", color: "#1c1c1e" } : { background: barAccent(look), color: "#ffffff" }) : undefined}>
          <Plus className={`h-[21px] w-[21px] transition-transform ${addOpen ? "rotate-45" : ""}`} strokeWidth={2.6} />
        </button>
      </div>
      {/* Recents: the plugin switcher (hub-pieces/PluginSwitcher.tsx), with how many plugins it holds. */}
      {onSwitcher ? <button type="button" onClick={() => { shut(); haptic("light"); onSwitcher(); }} aria-label={recentCount ? `Recents, ${recentCount} open` : "Recents"} className={tab(false)} data-testid={id("tab-recents")}>
        <span className="relative inline-flex"><Layers className="h-[21px] w-[21px]" />
          {recentCount > 0 && <span className="absolute -top-1 left-1/2 ml-1 inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-white px-1 text-[9.5px] font-bold text-[#111111]" aria-hidden data-testid={id("tab-recents-count")}>{recentCount > 9 ? "9+" : recentCount}</span>}</span>Recents</button>
        : <span aria-hidden />}
      {ai && !aiOff ? <button type="button" onClick={() => openAi()} aria-label="Arise Intelligence" className={tab(false)} data-testid={id("tab-ai")}><Sparkles className="h-[21px] w-[21px]" />AI</button> : <span aria-hidden />}
      <button type="button" onClick={() => { if (!youOpen) closeStore(); setYouOpen(look ? !youOpen : true); /* the Plugin Store closes first: You opened under it (Dec 20, 2026) */ }} aria-haspopup="dialog" aria-expanded={youOpen} className={tab(youOpen)} data-testid={id("tab-you")}>
        <span className={`inline-flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white text-[11px] font-black text-[#1c1c1e] ${look && youOpen ? "ring-2 ring-white/40" : ""}`}>{initial}</span>You
      </button>
    </nav> : launcher ? launcherDock : simple ? simpleBar : spotBar}
    </div>
    {youOpen && look === "finder" && <div className={`fixed inset-0 z-[60] ${phoneOnly}`} data-testid={id("you-sheet")}>
      <div className="absolute inset-0" onClick={() => setYouOpen(false)} aria-hidden />
      <div role="menu" aria-label="You" className="plm-you-finder" data-testid="phone-you-finder">
        <div className="plm-you-head"><span className="plm-you-avatar">{initial}</span><span className="min-w-0"><span className="block truncate font-semibold">{name || "You"}</span><span className="block text-xs text-[#6e6e73]">{status ?? "Account and settings"}</span></span></div>
        {(groups ?? [{ title: "", items: you }]).map((g, gi) => <div key={g.title || gi} className="plm-you-group">
          {g.items.map((item) => <button key={item.id} type="button" role="menuitem" onClick={() => { setYouOpen(false); item.onClick(); }} data-testid={id(`you-${item.id}`)} className={item.danger ? "plm-you-danger" : ""}>{item.label}</button>)}
        </div>)}
      </div>
    </div>}
    {youOpen && darkYou && <div className={`fixed inset-0 z-[60] ${phoneOnly}`} data-testid={id("you-sheet")}>
      <div className="absolute inset-0 bg-black/45" onClick={() => setYouOpen(false)} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="You" className="plm-you-night" data-testid="phone-you-night">
        <div className="plm-you-grab" aria-hidden />
        <div className="plm-you-head"><span className="plm-you-avatar">{initial}</span><span className="min-w-0"><span className="block truncate text-base font-semibold">{name || "You"}</span><span className="block text-[13px] text-[#9b9a97]">{status ?? "Account and settings"}</span></span></div>
        {/* No Look row here (the owner, Dec 5, 2026): the looks are picked in Customize, so it only said it twice. */}
        {(groups ?? [{ title: "Settings", items: you }]).map((g, gi) => <div key={g.title || gi}>
          {g.title && <p className="plm-you-label">{g.title}</p>}
          {g.items.map((item) => <button key={item.id} type="button" onClick={() => { setYouOpen(false); item.onClick(); }} data-testid={id(`you-${item.id}`)} className={`plm-you-row ${item.danger ? "plm-you-danger" : ""}`}>{item.label}</button>)}
        </div>)}
      </div>
    </div>}
    {youOpen && look !== "finder" && !darkYou && <div className={`fixed inset-0 z-[490] ${phoneOnly}`} data-testid={id("you-sheet")}>
      <div className="absolute inset-0 bg-slate-950/35" onClick={() => setYouOpen(false)} aria-hidden />
      {/* The settings sheet, grouped cards (the owner, Dec 31, 2026: "I like 2"): settingsSheet.ts and .css. */}
      <div role="dialog" aria-modal="true" aria-label={simple ? "More" : "Settings"} data-simple-more={simple ? "" : undefined} data-night={night ? "" : undefined} className="set-sheet" data-testid={id("settings-sheet")}>
        <div className="set-grab" aria-hidden />
        <div className="set-top"><span aria-hidden /><h2 className="set-title">{simple ? "More" : "Settings"}</h2>
          <button type="button" onClick={() => setYouOpen(false)} className="set-done" data-testid={id("you-done")}>Done</button></div>
        <div className="set-card set-me">
          <span className="set-avatar" aria-hidden>{initial}</span>
          <span className="min-w-0"><span className="set-name">{name || "You"}</span><span className="set-status" data-testid={id("you-status")}>{status ?? "Account and settings"}</span></span>
        </div>
        {/* Arise OS: pick the background, right here (the owner, Dec 29, 2026: "allow users to change backgrounds"). */}
        {launcher && onWallpaper && <div className="launch-walls" data-testid={id("wallpapers")}>
          <p>Background</p>
          <div className="launch-walls-row">{WALLPAPERS.map((w) => <button key={w.id} type="button" className="launch-wall-pick" aria-pressed={wallpaperOf(wallpaper).id === w.id} onClick={() => { haptic("selection"); onWallpaper(w.id); }} data-testid={id(`wallpaper-${w.id}`)}>
            <span style={{ background: w.base, ...({ "--wall-a": w.a, "--wall-b": w.b } as Record<string, string>) }} aria-hidden /><span>{w.name}</span></button>)}</div>
        </div>}
        {settingsSheetGroups(sheetGroups ?? [{ title: "", items: you }]).map((g, gi) => <section key={g.title || gi} className="set-group">
          {g.title && <h3 className="set-label">{g.title}</h3>}
          <ul className="set-card">
          {g.items.map((item) => { const sw = sheetSwitch(item); return <li key={item.id}>
            <button type="button" role={sw ? "switch" : undefined} aria-checked={sw ? sw.on : undefined} onClick={() => { if (!sw?.stay) setYouOpen(false); item.onClick(); }} data-testid={id(`you-${item.id}`)}
              className={`set-row ${item.danger ? "set-danger" : ""}`}>
              <span className="set-icon" aria-hidden>{item.icon}</span>
              <span className="set-line"><span className="set-text">{sw ? sw.label : item.label}</span>
                {sw ? <span className="set-switch" data-on={sw.on ? "" : undefined} aria-hidden><span /></span> : !item.danger && <ChevronRight className="set-chev" strokeWidth={2.6} aria-hidden />}</span>
            </button>
          </li>; })}
          </ul>
        </section>)}
      </div>
    </div>}
  </>;
}
