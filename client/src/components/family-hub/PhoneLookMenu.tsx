// The phone's menu in each look (shared/hubLayout.ts PhoneLook): the six phone prototypes the owner had built exactly
// on Dec 3, 2026 (canvas "Quiet themes on phone"), each the phone side of a computer menu style. The bottom bar
// (PhoneTabBar) stays; its Plugins button opens this, which is the same menu as the computer's quiet side menu (the
// hub, Search, Ask AI, Inbox, the hubs and every plugin), opened the look's own way:
//   Quiet   the menu slides up as a sheet (drag it down to close)
//   Finder  a Mac Finder sidebar slides in from the left (swipe left to close)
//   iPad    a half sheet with the hubs and favourites, pulled up to full height with search and every plugin A–Z
//   Lilac   the page slides right and shrinks, showing the lilac menu behind it (tap the page to close)
//   Spotlight  the same slide, softer: the page shrinks a little, rounds its corners and slides right over a dark
//          menu whose rows fade in one after another (the owner, Dec 25, 2026: "like lilac does … don't over do it")
//   Rail    a drawer with the hubs strip beside the menu; tapping another hub opens that hub with its menu open
//   Night   the menu fills the screen with search on top, the bar still showing
// Every hub has it: LifeHub, FamilyHub and hubs of your own (pages/AriseTodo.tsx) and WorkHub (pages/TeacherHub.tsx).
import { Fragment, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Home as HomeIcon, Lightbulb, Plus, Search, Sparkles } from "lucide-react";
import HubSwitch, { switchHub, type HubSwitchCurrent } from "@/components/HubSwitch";
import { openAi } from "@/lib/duoLinks";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import { HUBS_OPEN_EVENT, HubsSheetHost, MirrorMark, builtInName, hubHash, useHubSpaces } from "@/lib/hubSpaces";
import { subHubsOf, topHubs } from "@shared/hubSpaces";
import { phoneMenuAZ, type PhoneLook, type SideMark } from "@shared/hubLayout";
import { groupMenu, splitMenuEssentials } from "@shared/menuGroups";
import { REMOVE_WIDTH as REMOVE_W, swipeDirection, swipeEnd, swipeOffset } from "@shared/menuSwipe";
import { PinStar, useOpenMenuGroups, usePinnedPlugins } from "./MenuGroupHead";
import type { PhoneMenuItem } from "./PhoneMenu";
import { CLOSE_STORE_EVENT } from "./PhoneTabBar";
import "@/spotlight.css"; // Spotlight, on a phone and a computer
import "@/simple.css"; // White, on a phone and a computer
import "@/launcher.css"; // Launcher, on a phone
import "@/marquee-drawer.css"; // Marquee's drawer, on a phone
import { marqueeTileFor } from "@shared/marquee";
import { MARQUEE_DRAWER_VIEWS, readMarqueeView, type MarqueeView } from "@shared/marqueeDrawer";
import { folderPreview, launcherColor, launcherFolders, wallpaperVars } from "@shared/launcher";
import { inOrder, useHoldToMove } from "@/lib/holdToMove";

const REOPEN = "arise-phone-menu-reopen";
const MQ_VIEW_KEY = "arise-marquee-drawer";

/** Marquee's drawer: Shelves or Grid, the person's pick, kept on this device (the owner, Dec 30, 2026: "3 & 4 that the
 *  user can easily switch"). */
function useMarqueeView(): [MarqueeView, (v: MarqueeView) => void] {
  const [view, setView] = useState<MarqueeView>(() => { try { return readMarqueeView(localStorage.getItem(MQ_VIEW_KEY)); } catch { return "shelves"; } });
  return [view, (v) => { setView(v); try { localStorage.setItem(MQ_VIEW_KEY, v); } catch { /* not kept */ } }];
}

/** Whether the look's menu is open. Opening another hub from the rail's strip opens that hub with its menu open. */
export function usePhoneLookMenu() {
  const take = () => { try { if (sessionStorage.getItem(REOPEN)) { sessionStorage.removeItem(REOPEN); return true; } } catch { /* not kept */ } return false; };
  const [open, setOpen] = useState(take);
  useEffect(() => { const f = () => { if (take()) setOpen(true); }; window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  return [open, setOpen] as const;
}

const HUB_COLORS: Record<"work" | "life" | "family", string> = { work: "#4b3fc8", life: "#0f766e", family: "#c2338a" };
type HubChip = { id: string; name: string; href: string; color: string; on: boolean; mirror?: boolean; subs: { id: string; name: string; href: string; color: string; on: boolean; mirror?: boolean }[] };

/** The hubs (WorkHub, LifeHub, FamilyHub and your own), for the iPad and Night chips and the rail on the page. */
export function useHubChips(current: HubSwitchCurrent): HubChip[] {
  const { spaces, looks, menu } = useHubSpaces();
  const openId = current.startsWith("space:") ? current.slice(6) : "";
  const inside = spaces.find((s) => s.id === openId)?.parent ?? null;
  const subs = (root: string) => subHubsOf(spaces, root).filter((k) => !menu.archived.includes(k.id)).map((k) => ({ id: k.id, name: k.name, href: hubHash(k.id), color: k.color, on: openId === k.id, mirror: !!k.mirror }));
  const built: ["work" | "life" | "family", HubSwitchCurrent, string][] = [["work", "hub", "#/workhub"], ["life", "todo", "#/lifehub"], ["family", "family", "#/familyhub"]];
  return [
    ...built.map(([hub, cur, href]) => ({ id: hub, name: builtInName(looks, hub), href, color: looks[hub]?.color || HUB_COLORS[hub], on: current === cur || inside === hub, subs: subs(hub) })),
    ...topHubs(spaces).map((s) => ({ id: s.id, name: s.name, href: hubHash(s.id), color: s.color, on: openId === s.id || inside === s.id, subs: subs(s.id) })),
  ];
}
const go = (href: string, e?: MouseEvent) => switchHub(href as "#/workhub", e);

/** The hub you're in, at the top of the page on a phone (the owner picked prototype 2, Dec 6, 2026): a quiet line in the
 *  page's own font, "[L] LifeHub ⌄", in place of the row of letter buttons. Tapping it opens a small menu of the hubs
 *  (and their sub-hubs) with a check on this one, and New hub; one tap opens a hub. */
export function PhoneRailStrip({ current, className = "" }: { current: HubSwitchCurrent; className?: string }) {
  const hubs = useHubChips(current);
  const [open, setOpen] = useState(false);
  const here = hubs.find((h) => h.on) ?? hubs[0];
  const sub = here?.subs.find((k) => k.on);
  if (!here) return null;
  const mark = (name: string, color: string, size = 18) => <span aria-hidden className="grid shrink-0 place-items-center rounded-[5px] font-extrabold text-white" style={{ width: size, height: size, fontSize: size * 0.55, background: color, color: inkOn(color) }}>{name.slice(0, 1).toUpperCase()}</span>;
  return <div className={`plm-railstrip plm-hubline ${className}`} data-testid="phone-rail-strip">
    <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`You're in ${sub?.name ?? here.name}. Switch hub`} data-testid="phone-hub-line">
      {mark(here.name, here.color, 16)}<span className="truncate">{sub ? `${here.name} / ${sub.name}` : here.name}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : undefined }}><path d="m6 9 6 6 6-6" /></svg>
    </button>
    {open && <>
      <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-[80] cursor-default" onClick={() => setOpen(false)} />
      <div role="menu" aria-label="Switch hub" data-light-island className="plm-hubmenu" data-testid="phone-hub-menu">
        <div className="plm-hubmenu-label">Switch hub</div>
        {hubs.map((h) => <Fragment key={h.id}>
          <a role="menuitem" href={h.href} onClick={(e) => { setOpen(false); go(h.href, e); }} aria-current={h.on && !sub ? "page" : undefined} data-testid={`phone-rail-${h.id}`}>
            {mark(h.name, h.color)}<span className="min-w-0 flex-1 truncate">{h.name}</span>{h.on && !sub && <span className="plm-hubmenu-check" aria-hidden>✓</span>}
          </a>
          {h.on && h.subs.map((k) => <a key={k.id} role="menuitem" href={k.href} onClick={(e) => { setOpen(false); go(k.href, e); }} aria-current={k.on ? "page" : undefined} className="plm-hubmenu-sub" data-testid={`phone-rail-${k.id}`}>
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: k.color }} /><span className="min-w-0 flex-1 truncate">{k.name}</span>{k.mirror && <MirrorMark className="shrink-0" />}{k.on && <span className="plm-hubmenu-check" aria-hidden>✓</span>}
          </a>)}
        </Fragment>)}
        <div className="plm-hubmenu-line" />
        <button type="button" role="menuitem" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { inside: true } })); }} data-testid="phone-hub-new-sub"><Plus size={16} aria-hidden /><span>New sub-hub</span></button>
        <button type="button" role="menuitem" onClick={() => { setOpen(false); window.dispatchEvent(new Event(HUBS_OPEN_EVENT)); }} data-testid="phone-hub-new"><Plus size={16} aria-hidden /><span>New hub</span></button>
      </div>
    </>}
  </div>;
}

/** Dark letters on a light hub color, white on a dark one, so the letter can always be read. */
const inkOn = (hex: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return "#ffffff"; const n = parseInt(m[1], 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#1d1a33" : "#ffffff"; };

/** Side hubs (the owner, Dec 5, 2026; prototypes 11, 12 and 14): the hubs always down the left side of a phone, each a
 *  letter in a circle, or its name, under a Home button, with its sub-hubs under it and + to add one. One tap opens a hub. */
export function PhoneSideRail({ current, mark, night = false, onHome, onHide }: { current: HubSwitchCurrent; mark: SideMark; night?: boolean;
  /** Hides the strip (components/HubMenuToggle.tsx): the button at its bottom. */ onHide?: () => void;
  /** The Home button at the top of every style (Circle and Words too, Dec 5, 2026): the hub's Home. */ onHome?: () => void }) {
  const hubs = useHubChips(current);
  const add = (inside: boolean, label: string) => <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(HUBS_OPEN_EVENT, { detail: { inside } }))}
    aria-label={label} title={label} className="plm-side-add" data-testid={inside ? "side-sub-add" : "side-hub-add"}><Plus className="h-[18px] w-[18px]" /></button>;
  const item = (h: { id: string; name: string; href: string; color: string; on: boolean }, sub: boolean) =>
    <a key={h.id} href={h.href} onClick={(e) => go(h.href, e)} aria-label={h.name} title={h.name} aria-current={h.on ? "page" : undefined}
      className={`plm-side-item${sub ? " plm-side-sub" : ""}`} style={{ "--hub": h.color, "--hub-ink": inkOn(h.color) } as CSSProperties} data-testid={`side-hub-${h.id}`}>
      {mark === "words" ? <><span className="plm-side-dot" aria-hidden /><span className="plm-side-name">{h.name}</span></> : <span className="plm-side-mark" aria-hidden>{h.name.trim().slice(0, 1).toUpperCase()}</span>}
    </a>;
  return <nav aria-label="Hubs" className={`plm-side plm-side-${mark}`} data-night={night ? "" : undefined} data-testid="phone-side-rail">
    {onHome && <><button type="button" onClick={onHome} className="plm-side-home" data-testid="side-home"><HomeIcon className="h-5 w-5" aria-hidden />Home</button>
      <span className="plm-side-rule" aria-hidden /></>}
    {hubs.map((h) => <Fragment key={h.id}>
      {item(h, false)}
      {h.subs.map((k) => item(k, true))}
      {h.on && add(true, `New sub-hub in ${h.name}`)}
    </Fragment>)}
    {add(false, "New hub, or manage hubs")}
    {/* No hide button: on a phone nothing would bring the strip back (Dec 7, 2026). */}
    <HubsSheetHost />
  </nav>;
}

const DOTS = ["#4b3fc8", "#0f766e", "#c2338a", "#2563eb", "#dc2626", "#b45309", "#0d9488", "#7c3aed", "#ea580c", "#0284c7"];
// Each plugin keeps its own dot colour, whatever its place in the list (the list reorders by use; Dec 13, 2026).
const dot = (item: PhoneMenuItem, _i?: number) => item.color || DOTS[[...item.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % DOTS.length];

/** Drag a sheet down to close it (and up to pull it to full), or swipe a drawer back to the left. */
function useSwipe({ down, up, left }: { down?: () => void; up?: () => void; left?: () => void }) {
  const at = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { at.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: TouchEvent) => {
      const s = at.current; at.current = null; if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
      if (left && dx < -60 && Math.abs(dx) > Math.abs(dy)) left();
      else if (down && dy > 70 && Math.abs(dy) > Math.abs(dx)) down();
      else if (up && dy < -40 && Math.abs(dy) > Math.abs(dx)) up();
    },
  };
}

/** A plugin's row that can be taken out of the hub (the owner, Dec 26, 2026: "users can delete plugins on this screen
 *  on mobile"), the iPhone's way: swipe it left for a red Remove (all the way across asks at once), or Edit puts a red
 *  minus beside it that does the same. A tap on an open row closes it; scrolling up and down still scrolls. */
function SwipeRow({ rowKey, open, onOpen, onAsk, editing, label, children }: {
  rowKey: string; open: boolean; onOpen: (key: string | null) => void; onAsk: () => void; editing: boolean; label: string; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; base: number; dir: "h" | "v" | null; w: number } | null>(null);
  const last = useRef(0);
  const moved = useRef(false);
  const [drag, setDrag] = useState<number | null>(null);
  const offset = drag ?? (open ? -REMOVE_W : 0);
  const start = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, base: open ? -REMOVE_W : 0, dir: null, w: box.current?.offsetWidth || 240 };
    last.current = open ? -REMOVE_W : 0; moved.current = false;
  };
  const move = (e: TouchEvent) => {
    const s = touch.current; if (!s) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.dir) { const d = swipeDirection(dx, dy); if (!d) return; s.dir = d === "across" ? "h" : "v"; }
    if (s.dir !== "h") return;
    moved.current = true;
    e.stopPropagation();
    last.current = swipeOffset(s.base, dx, s.w);
    setDrag(last.current);
  };
  const end = (e: TouchEvent) => {
    const s = touch.current; touch.current = null;
    if (!s || s.dir !== "h") return;
    // Not the drawer's own swipe-left-to-close too.
    e.stopPropagation();
    // Only the tap this swipe itself might end in is ignored, not the next one (Remove).
    window.setTimeout(() => { moved.current = false; }, 350);
    const then = swipeEnd(last.current, s.w);
    setDrag(null);
    if (then === "ask") { onOpen(null); haptic("warning"); onAsk(); return; }
    if (then === "open") { if (!open) haptic("selection"); onOpen(rowKey); } else onOpen(null);
  };
  return <div ref={box} className="plm-swipe" onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={() => { touch.current = null; setDrag(null); }}
    onClickCapture={(e) => {
      if (moved.current) { moved.current = false; e.preventDefault(); e.stopPropagation(); return; }
      if (open && !(e.target as HTMLElement).closest(".plm-swipe-act")) { e.preventDefault(); e.stopPropagation(); onOpen(null); }
    }} data-open={open ? "" : undefined} data-testid="phone-look-swipe">
    {offset < 0 && <button type="button" className="plm-swipe-act" style={{ width: -offset }} tabIndex={open ? 0 : -1}
      onClick={(e) => { e.stopPropagation(); onOpen(null); onAsk(); }} aria-label={`Remove ${label}`} data-testid="phone-look-remove">Remove</button>}
    <div className={`plm-swipe-body${drag === null ? " plm-swipe-settle" : ""}`} style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
      {editing && <button type="button" className="plm-minus" aria-label={`Remove ${label}`} aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); haptic("selection"); onOpen(open ? null : rowKey); }} data-testid="phone-look-minus"><span aria-hidden /></button>}
      {children}
    </div>
  </div>;
}

/** "Remove “Chores”?", the iPhone's own way: a sheet from the bottom with the red choice and Cancel under it. */
export function RemoveAsk({ item, dark, onCancel, onRemove }: { item: PhoneMenuItem; dark: boolean; onCancel: () => void; onRemove: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus({ preventScroll: true });
    // Escape closes this, not the whole menu under it.
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onCancel]);
  return createPortal(<div className={`plm-ask${dark ? " plm-ask-dark" : ""}`} data-testid="phone-look-remove-ask">
    <div className="plm-ask-shade" onClick={onCancel} aria-hidden />
    <div role="alertdialog" aria-modal="true" aria-labelledby="plm-ask-title" aria-describedby="plm-ask-note" className="plm-ask-sheet">
      <div className="plm-ask-card">
        <div className="plm-ask-words">
          <p id="plm-ask-title" className="plm-ask-title">Remove “{item.label}”?</p>
          <p id="plm-ask-note" className="plm-ask-note">{item.removeNote || "Everything saved in it stays. Add it back any time from the Plugin Store."}</p>
        </div>
        <button type="button" className="plm-ask-btn plm-ask-red" onClick={onRemove} data-testid="phone-look-remove-yes">Remove Plugin</button>
      </div>
      <button ref={cancel} type="button" className="plm-ask-btn plm-ask-cancel" onClick={onCancel} data-testid="phone-look-remove-cancel">Cancel</button>
    </div>
  </div>, document.body);
}

/** The Plugin Store's id in each hub's list: LifeHub and FamilyHub ("app-store"), WorkHub ("store"). */
const STORE_IDS = new Set(["app-store", "store"]);

export function PhoneLookMenu({ look, open, onClose, items, onPick, byUse = false, hubName, owner, current, canSwitch, onSearch, inbox, onStore, onLook, onSettings, initials = "", order, onArrange, wallpaper }: {
  /** Spotlight's foot: Look (the hub's looks) and Settings (the You sheet), and its avatar's letters. */
  onLook?: () => void; onSettings?: () => void; initials?: string;
  /** Simple's grid: the order the person moved the plugins into (the hub's drawerOrder), and saving a new one. */
  order?: readonly string[]; onArrange?: (keys: string[]) => void;
  /** Arise OS's background, so the App Library matches Home. */ wallpaper?: string;
  look: PhoneLook; open: boolean; onClose: () => void;
  /** Counts the opening (lib/menuUse.ts), for the menu's "Most recent" and "Most used" orders. */ onPick?: (item: PhoneMenuItem) => void;
  /** The items come ordered by use: iPad's full sheet keeps that order (A–Z only while searching). */ byUse?: boolean;
  /** The hub's menu: Home and every plugin, the same list as the app drawer. */ items: PhoneMenuItem[];
  hubName: string; /** The person's first name ("Jermaine's WorkHub"). */ owner: string;
  current: HubSwitchCurrent; /** Whether this person has more than one hub to switch between. */ canSwitch: boolean;
  onSearch: () => void; /** The Inbox row (the notification bell, drawn with the class given). */ inbox: (className: string) => ReactNode;
  /** Opens the Plugin Store. It's pinned for good right under the Inbox row in every look, never folded into a group
   *  (the owner, Dec 11, 2026: "the plugin store gets lost easily"). */ onStore?: () => void;
}) {
  const [full, setFull] = useState(false);
  const [query, setQuery] = useState("");
  // Closing animates too, however it was closed (the page, the bar's Plugins button, a pick): the menu stays drawn
  // while it slides or fades away, then goes (the owner, Dec 5, 2026: opening was smooth, closing snapped).
  const [shown, setShown] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) { setShown(true); setClosing(false); return; }
    if (!shown) return;
    setClosing(true);
    const t = window.setTimeout(() => { setShown(false); setClosing(false); }, look === "lilac" ? 380 : look === "spotlight" ? 400 : 260);
    return () => window.clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lilac moves the real page aside and back (the owner, Dec 5, 2026: a drawing of the page slid instead, and the real
  // page swapped in at the end, so its title jumped). "lift" holds the page above the lilac while the menu is drawn;
  // "on" slides it aside while the menu is open, and taking it off slides it back (quiet-menu.css).
  // Spotlight moves the real page the same way, with its own classes (plm-spot-lift, plm-spot-on).
  useEffect(() => {
    if (look !== "lilac" && look !== "spotlight") return;
    const html = document.documentElement;
    if (look === "lilac") {
      html.classList.toggle("plm-lilac-lift", shown);
      html.classList.toggle("plm-lilac-on", open && shown);
      return;
    }
    // Spotlight shrinks the page about the middle of the screen, wherever the page is scrolled to.
    if (shown && !html.classList.contains("plm-spot-lift")) {
      const main = document.querySelector<HTMLElement>('[data-phone-look="spotlight"] main[data-tour]');
      if (main) html.style.setProperty("--plm-spot-oy", `${Math.round(window.innerHeight / 2 - main.getBoundingClientRect().top)}px`);
    }
    html.classList.toggle("plm-spot-lift", shown);
    html.classList.toggle("plm-spot-on", open && shown);
  }, [look, open, shown]);
  useEffect(() => () => { document.documentElement.classList.remove("plm-lilac-lift", "plm-lilac-on", "plm-spot-lift", "plm-spot-on"); }, [look]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const unlock = lockPageScroll();
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); unlock(); setFull(false); setQuery(""); };
  }, [open, onClose]);
  const sheet = useSwipe({ down: () => (full ? setFull(false) : onClose()), up: () => setFull(true) });
  const drawer = useSwipe({ left: onClose });
  const hubs = useHubChips(current);
  const [openGroups, toggleGroup] = useOpenMenuGroups();
  const [pins, togglePinned] = usePinnedPlugins(current);
  const [hubsOpen, setHubsOpen] = useState(false); // the hub drop-down under the hub's name
  // Removing plugins: Edit's red minuses, the one row slid open, and the plugin being asked about.
  const [editing, setEditing] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [asking, setAsking] = useState<PhoneMenuItem | null>(null);
  const [openFolder, setOpenFolder] = useState<string | null>(null); // Launcher's App Library: the folder that's open
  const [mqView, setMqView] = useMarqueeView(); // Marquee: Shelves or Grid
  const [mqTab, setMqTab] = useState("all"); // Marquee's Grid: the chip picked
  useEffect(() => { if (!open) { setEditing(false); setOpenRow(null); setAsking(null); setOpenFolder(null); setMqTab("all"); } }, [open]);
  // Simple's grid: hold a plugin to move it (lib/holdToMove.ts). Holding also shows the red minuses, like an iPhone.
  const gridAll = look === "simple" ? (() => {
    const top = items.find((i) => i.id === "home"); const tips = items.find((i) => i.id === "arise-tips");
    const rest = items.filter((i) => i.id !== "home" && i.id !== "arise-tips" && !((onStore ?? items.find((x) => STORE_IDS.has(x.id))?.onClick) && STORE_IDS.has(i.id)));
    const split = splitMenuEssentials(rest, (x) => x.id);
    return inOrder([...(top ? [top] : []), ...split.essentials, ...split.rest, ...(tips ? [tips] : [])], (x) => x.id, order);
  })() : [];
  const hold = useHoldToMove(gridAll.map((x) => x.id), onArrange, open && look === "simple");
  useEffect(() => { if (hold.moving) setEditing(true); }, [hold.moving]);
  if (!shown) return null;

  const pick = (item: PhoneMenuItem) => { onPick?.(item); onClose(); window.dispatchEvent(new Event(CLOSE_STORE_EVENT)); item.onClick(); };
  const search = () => { onClose(); onSearch(); };
  const home = items.find((i) => i.id === "home");
  // The Plugin Store has its own pinned row (below), so it isn't listed again among the plugins.
  const storeItem = items.find((i) => STORE_IDS.has(i.id));
  const openStore = onStore ?? storeItem?.onClick;
  // Arise Tips sits up top, under the Plugin Store, for everyone until they remove it (the owner, Dec 20, 2026).
  const tipsItem = items.find((i) => i.id === "arise-tips");
  const plugins = items.filter((i) => i.id !== "home" && i.id !== "arise-tips" && !(openStore && STORE_IDS.has(i.id)));
  const row = (item: PhoneMenuItem, i: number, cls = "quiet-row") => <button key={item.id} type="button" className={cls} aria-current={item.active ? "page" : undefined} onClick={() => pick(item)} data-testid={`phone-look-item-${item.id}`}>
    <span aria-hidden style={{ background: dot(item, i) }} /><span className="truncate">{item.label}</span>{!!item.badge && <span className="plm-badge">{item.badge}</span>}
  </button>;
  const ws = <div className="quiet-ws"><span className="quiet-ws-mark" aria-hidden>{hubName.slice(0, 1).toUpperCase()}</span><span className="truncate">{owner && <span className="quiet-ws-owner">{owner}’s </span>}{hubName}</span></div>;
  const searchRow = <button type="button" onClick={search} className="quiet-row plm-search" data-testid="phone-look-search"><Search className="h-4 w-4 shrink-0" />Search</button>;
  const aiRow = <button type="button" onClick={() => { onClose(); openAi(); }} className="quiet-row" data-testid="phone-look-ai"><Sparkles className="h-4 w-4 shrink-0" />Ask AI</button>;
  const hubList = canSwitch && <><div className="quiet-label quiet-spaces-label">Hubs</div><HubSwitch current={current} list /></>;
  // The hubs live under the hub's name (the owner, Dec 20, 2026: "to clean up the menu"): tap the name and a drop-down
  // opens to switch hubs, add a hub or a sub-hub, rename or delete one; the menu itself no longer lists them.
  const hubTitle = (cls: string, node: ReactNode = hubName) => <>
    <button type="button" className={`${cls} plm-hub-title`} aria-expanded={hubsOpen} onClick={() => setHubsOpen((v) => !v)} data-testid="phone-look-hub-title">
      <span className="truncate">{node}</span><ChevronDown className={`plm-hub-chev h-4 w-4 shrink-0 transition-transform ${hubsOpen ? "rotate-180" : ""}`} aria-hidden /></button>
    {hubsOpen && <div className="plm-hub-drop" data-testid="phone-look-hub-drop"><HubSwitch current={current} list /></div>}
  </>;
  const label = (text: string) => <div className="quiet-label">{text}</div>;
  /** A row that can be removed gets the swipe and Edit's minus; the others keep their place in Edit. */
  const removable = (item: PhoneMenuItem, inner: ReactNode, where: string) => {
    if (!item.onRemove) return editing
      ? <div key={`${where}:${item.id}`} className="plm-swipe-body"><span className="plm-minus plm-minus-none" aria-hidden />{inner}</div>
      : <Fragment key={`${where}:${item.id}`}>{inner}</Fragment>;
    const key = `${where}:${item.id}`;
    return <SwipeRow key={key} rowKey={key} open={openRow === key} onOpen={setOpenRow} onAsk={() => setAsking(item)} editing={editing} label={item.label}>{inner}</SwipeRow>;
  };
  const canEdit = items.some((i) => !!i.onRemove);
  /** The plugins' heading with Edit (Done while editing) at its end. */
  const pluginsLabel = (text: string, cls = "quiet-label") => <div className={`${cls} plm-label-row`}><span>{text}</span>
    {canEdit && <button type="button" className="plm-edit" aria-pressed={editing} onClick={() => { haptic("selection"); setEditing((v) => !v); setOpenRow(null); }} data-testid="phone-look-edit">{editing ? "Done" : "Edit"}</button>}</div>;
  const dark = look === "night" || look === "spotlight" || (typeof document !== "undefined" && !!document.querySelector("[data-phone-night]"));
  const ask = asking && <RemoveAsk item={asking} dark={dark} onCancel={() => setAsking(null)}
    onRemove={() => { const it = asking; setAsking(null); setOpenRow(null); haptic("success"); it.onRemove?.(); }} />;
  /** The plugins in groups (Health & fitness, Money…), each folded under its name until tapped (Dec 7, 2026). */
  /** A plugin row with its star, to put it in Pinned or take it out. */
  const starred = (item: PhoneMenuItem, node: ReactNode, where = "list") => {
    const inner = <div className="plm-pinrow">{node}<PinStar on={pins.includes(item.id)} label={item.label} onToggle={() => togglePinned(item.id)} className="plm-star" /></div>;
    return removable(item, inner, where);
  };
  const grouped = (list: PhoneMenuItem[], draw: (item: PhoneMenuItem, i: number) => ReactNode, headClass = "plm-group") => {
    // Tasks, Calendar and Notes in their own section on top, always open (Dec 12, 2026); not repeated below.
    const { essentials, rest } = splitMenuEssentials(list, (x) => x.id);
    const pinned = pins.map((id) => list.find((x) => x.id === id)).filter((x): x is PhoneMenuItem => !!x);
    return <>
      {/* Pinned: the starred plugins, on top and always open (20 at most), above Essentials (the owner, Dec 20, 2026). */}
      {pinned.length > 0 && <div className={`${headClass} plm-pinned-head`} data-testid="phone-look-pinned">Pinned</div>}
      {pinned.map((item) => starred(item, draw(item, list.indexOf(item)), "pinned"))}
      {essentials.length > 0 && <div className={`${headClass} plm-pinned-head`} data-testid="phone-look-essentials">Essentials</div>}
      {essentials.map((item) => <Fragment key={`ess-${item.id}`}>{starred(item, draw(item, list.indexOf(item)), "ess")}</Fragment>)}
      {groupMenu(rest, (x) => x.id, (x) => x.label).map(({ group, items: inGroup }) => {
      const on = openGroups.has(group) || inGroup.some((x) => x.active);
      return <Fragment key={group}>
        <button type="button" className={headClass} aria-expanded={on} onClick={() => toggleGroup(group)} data-testid={`phone-look-group-${group}`}>
          <span className="truncate">{group}</span><span className="plm-group-count">{inGroup.length}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ transform: on ? "rotate(90deg)" : undefined }}><path d="m9 6 6 6-6 6" /></svg>
        </button>
        {on && inGroup.map((item) => starred(item, draw(item, list.indexOf(item))))}
      </Fragment>;
    })}
    </>;
  };
  const testId = `phone-look-${look}`;
  /** The Plugin Store, pinned beside the Inbox (the notification button) in every look. */
  // The Store as a purple "Get More Plugins" row, the same in every look (the owner, Dec 28, 2026: "1 & 4 make it
  // exact like the prototype"): people didn't find the Store behind the tab bar's Plugins.
  const store = (_cls?: string, _icon?: boolean) => openStore ? <button type="button" className="plm-more" onClick={() => { haptic("selection"); onClose(); window.dispatchEvent(new Event(CLOSE_STORE_EVENT)); openStore(); }} data-testid="phone-look-store">
    <span className="plm-more-icon" aria-hidden><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><path d="M16.75 13.5v6.5M13.5 16.75h6.5" /></svg></span>
    <span className="plm-more-text"><span className="plm-more-title">Get More Plugins</span><span className="plm-more-sub">Browse the Plugin Store</span></span>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 5 7 7-7 7" /></svg></button> : null;
  /** The notification button with the Plugin Store pinned right under it. */
  const tips = (cls: string, icon = true) => tipsItem ? <button type="button" className={cls} aria-current={tipsItem.active ? "page" : undefined} onClick={() => pick(tipsItem)} data-testid="phone-look-tips">
    {icon && <Lightbulb className="h-4 w-4 shrink-0" aria-hidden />}{tipsItem.label}</button> : null;
  const inboxAndStore = (cls: string, icon = true) => <>{inbox(cls)}{store(cls, icon)}{tips(cls, icon)}</>;

  // Launcher (look "launcher", the owner, Dec 29, 2026, theme 3 of the canvas "Fun super app themes"): an App Library
  // like an iPhone's, on the same dark wallpaper as its Home. Plugins sort themselves into folders (Essentials, then the
  // menu's groups); a folder opens to its icons, with Edit for the red minuses. Recently used, Search and the bell on
  // top, you (settings) beside the title, and Get more for the Plugin Store.
  if (look === "launcher") {
    const { essentials, rest } = splitMenuEssentials(plugins, (x) => x.id);
    const folders = launcherFolders([...(home ? [home] : []), ...essentials, ...(tipsItem ? [tipsItem] : [])], groupMenu(rest, (x) => x.id, (x) => x.label));
    const icon = (item: PhoneMenuItem, i: number, size = "") => <span className={`plm-lb-icon${size}`} style={{ background: item.color || launcherColor(i) }} aria-hidden>{item.id === "home" ? <HomeIcon /> : item.icon}</span>;
    const app = (item: PhoneMenuItem, i: number) => <div key={item.id} className="plm-lb-cell">
      <button type="button" className="plm-lb-app" aria-current={item.active ? "page" : undefined} onClick={() => (editing ? undefined : pick(item))} aria-disabled={editing || undefined} data-testid={`phone-look-item-${item.id}`}>
        {icon(item, i)}<span className="plm-lb-name">{item.label}</span>{!!item.badge && <span className="plm-lb-badge">{item.badge}</span>}
      </button>
      {editing && item.onRemove && <button type="button" className="plm-sg-minus" aria-label={`Remove ${item.label}`} onClick={() => { haptic("selection"); setAsking(item); }} data-testid={`phone-look-remove-${item.id}`}><span aria-hidden /></button>}
    </div>;
    const inFolder = folders.find((f) => f.name === openFolder) ?? null;
    const recent = plugins.slice(0, 4);
    return <div className={`plm plm-launcher${closing ? " plm-closing" : ""}`} data-quiet-look="launcher" data-testid={testId} style={wallpaperVars(wallpaper) as CSSProperties}>
      <div role="dialog" aria-modal="true" aria-label="App Library" className="plm-panel plm-lb-panel" data-cg-skip="">
        <div className="plm-lb-wall" aria-hidden><span className="launch-glow launch-glow-a" /><span className="launch-glow launch-glow-b" /></div>
        <div className="plm-lb-head">
          <h2 className="plm-lb-title">App Library</h2>
          {onSettings && <button type="button" className="plm-lb-me" aria-label="You and settings" onClick={() => { onClose(); onSettings(); }} data-testid="phone-look-you">{initials || "Me"}</button>}
          <button type="button" className="plm-lb-close" aria-label="Close" onClick={onClose} data-testid="phone-look-close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        {hubTitle("plm-lb-hub", ws)}
        <div className="plm-lb-top">
          <button type="button" onClick={search} className="plm-lb-search" data-testid="phone-look-search"><Search aria-hidden />Find a plugin</button>
          {inbox("plm-lb-inbox")}
        </div>
        <p className="plm-lb-hint">Your plugins sort themselves into folders. Tap a folder to open it.</p>
        <div className="plm-lb-folders">
          {folders.map((f) => { const { icons, more } = folderPreview(f.items);
            return <button key={f.name} type="button" className="plm-lb-folder" onClick={() => { haptic("selection"); setOpenFolder(f.name); }} data-testid={`phone-look-folder-${f.name}`}>
              <span className="plm-lb-box" aria-hidden>{icons.map((it) => <Fragment key={it.id}>{icon(it, plugins.indexOf(it), " plm-lb-mini")}</Fragment>)}{more > 0 && <span className="plm-lb-icon plm-lb-mini plm-lb-more">+{more}</span>}</span>
              <span className="plm-lb-fname">{f.name}</span>
            </button>; })}
          {openStore && <button type="button" className="plm-lb-folder" onClick={() => { haptic("selection"); onClose(); window.dispatchEvent(new Event(CLOSE_STORE_EVENT)); openStore(); }} data-testid="phone-look-store">
            <span className="plm-lb-box plm-lb-get" aria-hidden><Plus /></span><span className="plm-lb-fname">Get more</span></button>}
        </div>
        {recent.length > 0 && <><p className="plm-lb-label">{byUse ? "Recently used" : "Quick open"}</p><div className="plm-lb-grid">{recent.map((it) => app(it, plugins.indexOf(it)))}</div></>}
        {inFolder && <div className="plm-lb-open" data-testid="phone-look-folder-open">
          <div className="plm-lb-open-shade" onClick={() => { setOpenFolder(null); setEditing(false); }} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label={inFolder.name} className="plm-lb-open-card">
            <div className="plm-lb-open-head"><h3>{inFolder.name}</h3>
              {inFolder.items.some((x) => !!x.onRemove) && <button type="button" className="plm-lb-edit" aria-pressed={editing} onClick={() => { haptic("selection"); setEditing((v) => !v); }} data-testid="phone-look-edit">{editing ? "Done" : "Edit"}</button>}
              <button type="button" className="plm-lb-close" aria-label="Close folder" onClick={() => { setOpenFolder(null); setEditing(false); }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>
            <div className="plm-lb-grid">{inFolder.items.map((it) => app(it, plugins.indexOf(it)))}</div>
          </div>
        </div>}
      </div>
      {ask}
    </div>;
  }

  // Marquee (the owner, Dec 30, 2026: "3 & 4 that the user can easily switch", canvas "Arise To Do poster theme", drawers
  // 3 and 4): every plugin as a color poster with its big icon. Shelves puts each group in a row of posters that swipes
  // sideways; Grid puts them in squares four across, with chips to show one group. The switch on top flips between them.
  if (look === "marquee") {
    const { essentials, rest } = splitMenuEssentials(plugins, (x) => x.id);
    const pinned = pins.map((id) => plugins.find((x) => x.id === id)).filter((x): x is PhoneMenuItem => !!x);
    const groups = groupMenu(rest, (x) => x.id, (x) => x.label);
    const first = [...(home ? [home] : []), ...essentials, ...(tipsItem ? [tipsItem] : [])];
    const minus = (item: PhoneMenuItem) => editing && item.onRemove ? <button type="button" className="plm-sg-minus" aria-label={`Remove ${item.label}`} onClick={() => { haptic("selection"); setAsking(item); }} data-testid={`phone-look-remove-${item.id}`}><span aria-hidden /></button> : null;
    const art = (item: PhoneMenuItem) => item.id === "home" ? <HomeIcon /> : item.icon;
    const poster = (item: PhoneMenuItem) => { const t = marqueeTileFor(item.id);
      return <div key={item.id} className="mqd-cell">
        <button type="button" className="mqd-poster" style={{ background: t.bg }} aria-current={item.active ? "page" : undefined} onClick={() => (editing ? undefined : pick(item))} aria-disabled={editing || undefined} data-testid={`phone-look-item-${item.id}`}>
          <span className="mqd-poster-art" style={{ color: t.ink }} aria-hidden>{art(item)}</span>
          {!!item.badge && <span className="mqd-poster-badge">{item.badge}</span>}
          <span className="mqd-poster-name" data-long={item.label.split(" ").some((w) => w.length > 9) || item.label.length > 18 ? "" : undefined}>{item.label}</span>
        </button>{minus(item)}</div>; };
    const square = (item: PhoneMenuItem) => { const t = marqueeTileFor(item.id);
      return <div key={item.id} className="mqd-cell">
        <button type="button" className="mqd-app" aria-current={item.active ? "page" : undefined} onClick={() => (editing ? undefined : pick(item))} aria-disabled={editing || undefined} data-testid={`phone-look-item-${item.id}`}>
          <span className="mqd-app-icon" style={{ background: t.bg, color: t.ink }} aria-hidden>{art(item)}{!!item.badge && <span className="mqd-app-badge">{item.badge}</span>}</span>
          <span className="mqd-app-name" data-long={item.label.split(" ").some((w) => w.length > 9) ? "" : undefined}>{item.label}</span>
        </button>{minus(item)}</div>; };
    // Add plugins sits at the top, by the close button (the owner, Dec 30, 2026: "add add plugin button to the top").
    const storeBtn = openStore && <button type="button" className="mqd-addplug" onClick={() => { haptic("selection"); onClose(); window.dispatchEvent(new Event(CLOSE_STORE_EVENT)); openStore(); }} data-testid="phone-look-store"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>Add plugins</button>;
    const shelves = [
      ...(pinned.length ? [{ name: "Pinned", items: pinned, note: "" }] : []),
      { name: "Essentials", items: first, note: "" },
      ...groups.map((g) => ({ name: g.group, items: g.items, note: `${g.items.length} ${g.items.length === 1 ? "plugin" : "plugins"}` })),
    ];
    const chips = [{ id: "all", label: "All", items: [...pinned, ...first, ...rest.filter((x) => !pinned.includes(x))] }, ...(pinned.length ? [{ id: "pinned", label: "Pinned", items: pinned }] : []),
      { id: "ess", label: "Essentials", items: first }, ...groups.map((g) => ({ id: `g:${g.group}`, label: `${g.group} · ${g.items.length}`, items: g.items }))];
    const chip = chips.find((c) => c.id === mqTab) ?? chips[0];
    const gridItems = chip.id === "all" ? chip.items.filter((x, i, l) => l.indexOf(x) === i) : chip.items;
    return <div className={`plm plm-mq${closing ? " plm-closing" : ""}`} data-mq-night={dark ? "" : undefined} data-testid={testId}>
      <div role="dialog" aria-modal="true" aria-label="Plugins" className="plm-panel mqd-panel" data-cg-skip="">
        <div className="mqd-head">
          {hubTitle("mqd-hub", ws)}
          {storeBtn}
          <button type="button" className="mqd-round" aria-label="Close" onClick={onClose} data-testid="phone-look-close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        <div className="mqd-titlerow">
          <h2 className="mqd-title">Plugins</h2>
          <span className="mqd-flex" aria-hidden />
          <div className="mqd-switch" role="group" aria-label="Show plugins as" data-testid="marquee-drawer-switch">
            {MARQUEE_DRAWER_VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={mqView === v.id} onClick={() => { haptic("selection"); setMqView(v.id); }} data-testid={`marquee-drawer-${v.id}`}>{v.label}</button>)}
          </div>
          {canEdit && <button type="button" className="mqd-edit" aria-pressed={editing} onClick={() => { haptic("selection"); setEditing((v) => !v); }} data-testid="phone-look-edit">{editing ? "Done" : "Edit"}</button>}
        </div>
        <button type="button" onClick={search} className="mqd-search" data-testid="phone-look-search"><Search aria-hidden />Search plugins</button>
        <div className="mqd-quick">
          <button type="button" className="mqd-quick-btn" onClick={() => { onClose(); openAi(); }} data-testid="phone-look-ai"><Sparkles aria-hidden />Ask AI</button>
          {inbox("mqd-quick-btn")}
        </div>
        {mqView === "shelves"
          ? <div data-testid="marquee-drawer-shelves">{shelves.map((sh) => <section key={sh.name} className="mqd-shelf" data-testid={`phone-look-group-${sh.name}`}>
              <div className="mqd-shelf-head"><h3 className="mqd-h">{sh.name}</h3>{sh.note && <span className="mqd-note">{sh.note}</span>}</div>
              <div className="mqd-row">{sh.items.map(poster)}</div>
            </section>)}</div>
          : <div data-testid="marquee-drawer-grid">
              <div className="mqd-chips">{chips.map((c) => <button key={c.id} type="button" aria-pressed={chip.id === c.id} onClick={() => { haptic("selection"); setMqTab(c.id); }} data-testid={`marquee-chip-${c.id}`}>{c.label}</button>)}</div>
              <h3 className="mqd-h mqd-grid-h">{chip.id === "all" ? "Everything" : chip.label.replace(/ · \d+$/, "")}</h3>
              <div className="mqd-grid">{gridItems.map(square)}</div>
            </div>}
      </div>
      {ask}
    </div>;
  }

  // White (look "simple"): every plugin as a big square button with its name under it, like an iPhone's Home Screen
  // (the owner, Dec 29, 2026: "change plugin menu to 1", the app grid on the canvas "Minimal themes" (for the To Do app)).
  // Search and Notifications on top, Edit for the red minuses that remove a plugin, Add more for the Plugin Store.
  if (look === "simple") {
    const byId = new Map(gridAll.map((x) => [x.id, x]));
    const tiles = hold.order.map((k) => byId.get(k)).filter((x): x is PhoneMenuItem => !!x);
    const done = () => { setEditing(false); hold.setMoving(false); };
    const tile = (item: PhoneMenuItem) => <div key={item.id} className={`plm-sg-cell${hold.dragKey === item.id ? " plm-sg-drag" : ""}`}>
      <button type="button" {...hold.pressProps(item.id)} className="plm-sg-tile" aria-current={item.active ? "page" : undefined} onClick={() => { if (hold.swallow() || editing) return; pick(item); }} aria-disabled={editing || undefined} data-testid={`phone-look-item-${item.id}`}>
        <span className="plm-sg-icon" aria-hidden>{item.id === "home" ? <HomeIcon /> : item.icon}</span>
        <span className="plm-sg-name">{item.label}</span>
        {!!item.badge && <span className="plm-sg-badge">{item.badge}</span>}
      </button>
      {editing && item.onRemove && <button type="button" className="plm-sg-minus" aria-label={`Remove ${item.label}`} onClick={() => { haptic("selection"); setAsking(item); }} data-testid={`phone-look-remove-${item.id}`}><span aria-hidden /></button>}
    </div>;
    return <div className={`plm plm-simple-grid${closing ? " plm-closing" : ""}`} data-quiet-look="simple" data-testid={testId}>
      <div className="plm-dim" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Plugins" className="plm-panel plm-sg-panel">
        <div className="plm-sg-head">
          <h2 className="plm-sg-title">Plugins</h2>
          {(canEdit || hold.can) && <button type="button" className="plm-sg-edit" aria-pressed={editing} onClick={() => { haptic("selection"); if (editing) done(); else { setEditing(true); hold.setMoving(true); } }} data-testid="phone-look-edit">{editing ? "Done" : "Edit"}</button>}
          <button type="button" className="plm-sg-close" aria-label="Close" onClick={onClose} data-testid="phone-look-close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        {hubTitle("plm-sg-hub", ws)}
        <div className="plm-sg-top">
          <button type="button" onClick={search} className="plm-sg-search" data-testid="phone-look-search"><Search aria-hidden />Search</button>
          {inbox("plm-sg-inbox")}
        </div>
        {/* At the top, under Search (the owner, Dec 29, 2026: "Add more plugin button to THE TOP instead of at the bottom"). */}
        {openStore && <button type="button" className="plm-sg-add" onClick={() => { haptic("selection"); onClose(); window.dispatchEvent(new Event(CLOSE_STORE_EVENT)); openStore(); }} data-testid="phone-look-store"><Plus aria-hidden />Add more plugins</button>}
        <p className="plm-sg-hint">{editing ? (hold.can ? "Drag a plugin to move it. Tap the red minus to remove one." : "Tap the red minus to remove a plugin.") : hold.can ? "Tap one to open it. Hold one to move it." : "Tap one to open it."}</p>
        <div className={`plm-sg-grid${editing ? " plm-sg-moving" : ""}`}>{tiles.map(tile)}</div>
      </div>
      {ask}
    </div>;
  }

  if (look === "quiet") return <div className={`plm plm-quiet${closing ? " plm-closing" : ""}`} data-quiet-look={look} data-testid={testId}>
    <div className="plm-dim" onClick={onClose} aria-hidden />
    <aside data-quiet-menu="phone" role="dialog" aria-modal="true" aria-label="Menu" className="plm-panel">
      <div className="plm-grabzone" {...sheet}><span className="plm-grab" /></div>
      {hubTitle("plm-ws-title", ws)}{searchRow}{aiRow}{inboxAndStore("quiet-row")}{pluginsLabel("Plugins")}
      {home && row(home, 0)}
      {grouped(plugins, (item, i) => row(item, i + 1))}
    </aside>
    {ask}
  </div>;

  if (look === "finder") return <div className={`plm plm-finder${closing ? " plm-closing" : ""}`} data-quiet-look="finder" data-testid={testId}>
    <div className="plm-dim" onClick={onClose} aria-hidden />
    <aside data-quiet-menu="phone" role="dialog" aria-modal="true" aria-label="Menu" className="plm-panel" {...drawer}>
      {searchRow}{label("Favorites")}
      {home && row(home, 0)}{aiRow}{inboxAndStore("quiet-row")}{hubList}{pluginsLabel("Plugins")}
      {grouped(plugins, (item, i) => row(item, i + 1))}
    </aside>
    {ask}
  </div>;

  if (look === "ipad") {
    const list = byUse && !query.trim() ? plugins : phoneMenuAZ(plugins, query);
    return <div className={`plm plm-ipad ${full ? "plm-full" : ""}${closing ? " plm-closing" : ""}`} data-quiet-look="ipad" data-testid={testId}>
      <div className="plm-dim" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Menu" className="plm-panel" data-testid={full ? "phone-look-ipad-full" : "phone-look-ipad-half"}>
        <div {...sheet}>
          <button type="button" className="plm-grabzone" onClick={() => setFull((v) => !v)} aria-label={full ? "Make the menu smaller" : "Show every plugin"} data-testid="phone-look-ipad-pull"><span className="plm-grab" /></button>
          <div className="plm-ipad-head"><h2>{hubName}</h2>{full && <button type="button" onClick={onClose} className="plm-done">Done</button>}</div>
        </div>
        {!full && <>
          {canSwitch && <div className="plm-chips">{hubs.map((h) => <a key={h.id} href={h.href} onClick={(e) => go(h.href, e)} aria-current={h.on ? "page" : undefined}>{h.name}</a>)}</div>}
          {home && <button type="button" className="plm-irow" aria-current={home.active ? "page" : undefined} onClick={() => pick(home)} data-testid="phone-look-item-home">{home.label}</button>}
          {inboxAndStore("plm-irow", false)}
          {plugins.slice(0, 3).map((item) => <button key={item.id} type="button" className="plm-irow" aria-current={item.active ? "page" : undefined} onClick={() => pick(item)} data-testid={`phone-look-item-${item.id}`}>{item.label}{!!item.badge && <span className="plm-count">{item.badge}</span>}</button>)}
        </>}
        {full && <>
          <label className="plm-isearch"><Search className="h-4 w-4 shrink-0" aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plugins" aria-label="Search plugins" data-testid="phone-look-ipad-search" /></label>
          {pluginsLabel("ALL PLUGINS", "plm-ilabel")}
          {(() => { const tile = (item: PhoneMenuItem) => <button key={item.id} type="button" className="plm-irow plm-irow-tile" aria-current={item.active ? "page" : undefined} onClick={() => pick(item)} data-testid={`phone-look-item-${item.id}`}>
            <span aria-hidden style={{ background: dot(item, plugins.indexOf(item)) }} />{item.label}{!!item.badge && <span className="plm-count">{item.badge}</span>}</button>;
            return query.trim() ? list.map(tile) : grouped(list, tile, "plm-group plm-group-ipad"); })()}
          {list.length === 0 && <p className="plm-empty">No plugin called “{query}”.</p>}
        </>}
      </div>
      {ask}
    </div>;
  }

  if (look === "lilac") return <div className={`plm plm-lilac${closing ? " plm-closing" : ""}`} data-quiet-look="lilac" data-testid={testId}>
    <aside data-quiet-menu="phone" aria-label="Menu" className="plm-panel">
      {hubTitle("plm-lilac-title")}
      {home && row(home, 0)}{searchRow}{aiRow}{inboxAndStore("quiet-row")}{pluginsLabel("Plugins")}
      {grouped(plugins, (item, i) => row(item, i + 1))}
    </aside>
    {/* The page itself sits here, slid aside (taps go through it to this): tapping it closes the menu. */}
    <button type="button" className="plm-lilac-page" onClick={onClose} aria-label="Back to the page" data-testid="phone-look-lilac-page" />
    {ask}
  </div>;

  // Spotlight (the canvas "Spotlight theme", Menu screen): the dark menu behind the page; each row fades in a moment
  // after the one above it (--i). You and the hub on top, Life / Family / Work, the essentials with their icons, your
  // plugins as colored squares, the Plugin Store, and Look and Settings at the foot.
  if (look === "spotlight") {
    let n = 0;
    const step = (node: ReactNode, cls = "") => <div className={`plm-spot-step ${cls}`} style={{ "--i": n++ } as CSSProperties}>{node}</div>;
    const ESS: Record<string, ReactNode> = {
      home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
      tasks: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
      calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
      notes: <><path d="M6 3h9l4 4v14H6z" /><path d="M9 12h7M9 16h5" /></>,
    };
    const ic = (d: ReactNode) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
    const ess = ["tasks", "calendar", "notes"].map((id) => items.find((i) => i.id === id)).filter((x): x is PhoneMenuItem => !!x);
    const rest = plugins.filter((i) => !ess.includes(i));
    const bigRow = (item: PhoneMenuItem, d: ReactNode) => <button key={item.id} type="button" className="plm-spot-row" aria-current={item.active ? "page" : undefined} onClick={() => pick(item)} data-testid={`phone-look-item-${item.id}`}>
      {ic(d)}<span className="min-w-0 flex-1 truncate">{item.label}</span>{!!item.badge && <span className="plm-spot-count">{item.badge}</span>}</button>;
    const seg = hubs.filter((h) => ["life", "family", "work"].includes(h.id));
    const segOrder = ["life", "family", "work"];
    const hubLine = `${hubName} · ${plugins.length} plugin${plugins.length === 1 ? "" : "s"}`;
    return <div className={`plm plm-spot${closing ? " plm-closing" : ""}`} data-quiet-look="spotlight" data-testid={testId}>
      <aside data-quiet-menu="phone" aria-label="Menu" className="plm-panel">
        {step(<div className="plm-spot-me"><span className="plm-spot-avatar" aria-hidden>{initials || (owner || hubName).slice(0, 1).toUpperCase()}</span>
          <button type="button" className="min-w-0 flex-1 text-left" aria-expanded={hubsOpen} onClick={() => setHubsOpen((v) => !v)} data-testid="phone-look-hub-title">
            <span className="plm-spot-name">{owner || hubName}</span><span className="plm-spot-sub">{hubLine}</span></button>
          {hubsOpen && <div className="plm-hub-drop plm-spot-drop" data-testid="phone-look-hub-drop"><HubSwitch current={current} list /></div>}</div>)}
        {canSwitch && seg.length > 1 && step(<div role="group" aria-label="Hubs" className="plm-spot-seg" data-testid="phone-look-hub-seg">
          {[...seg].sort((x, y) => segOrder.indexOf(x.id) - segOrder.indexOf(y.id)).map((h) => <a key={h.id} href={h.href} onClick={(e) => { onClose(); go(h.href, e); }} aria-current={h.on ? "page" : undefined}>{h.name.replace(/^Arise\s+/i, "").replace(/Hub$/i, "") || h.name}</a>)}
        </div>)}
        {/* Everything Lilac's menu has (the owner, Dec 26, 2026): Search, Notifications, a star to pin, Pinned on top, the
            plugins in their categories, and removing one (swipe it left, or Edit). */}
        {step(<>{home && bigRow(home, ESS.home)}
          <button type="button" className="plm-spot-row" onClick={search} data-testid="phone-look-search">{ic(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>)}<span className="flex-1">Search</span></button>
          {ess.map((item) => starred(item, bigRow(item, ESS[item.id]), "ess"))}
          <button type="button" className="plm-spot-row" onClick={() => { onClose(); openAi(); }} data-testid="phone-look-ai">{ic(<path d="M12 3l2 5.5L19.5 10 14 12l-2 6-2-6-5.5-2L10 8.5z" />)}<span className="flex-1">Ask AI</span></button>
          {inbox("plm-spot-row plm-spot-inbox")}</>)}
        {openStore && step(store())}
        {step(pluginsLabel("Your plugins", "plm-spot-label"))}
        {step(<>{grouped(rest, (item) => <button key={item.id} type="button" className="plm-spot-plugin" aria-current={item.active ? "page" : undefined} onClick={() => pick(item)} data-testid={`phone-look-item-${item.id}`}>
          <span aria-hidden className="plm-spot-sq" style={{ background: dot(item) }} /><span className="min-w-0 flex-1 truncate">{item.label}</span>{!!item.badge && <span className="plm-spot-count">{item.badge}</span>}</button>, "plm-group plm-spot-group")}
          {tipsItem && <button type="button" className="plm-spot-plugin" aria-current={tipsItem.active ? "page" : undefined} onClick={() => pick(tipsItem)} data-testid="phone-look-tips"><span aria-hidden className="plm-spot-sq" style={{ background: "#eab308" }} />{tipsItem.label}</button>}</>, "plm-spot-plugins")}
        {step(<div className="plm-spot-foot">
          {onLook && <button type="button" className="plm-spot-plugin" onClick={() => { onClose(); onLook(); }} data-testid="phone-look-look"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" /></svg>Look</button>}
          {onSettings && <button type="button" className="plm-spot-plugin" onClick={() => { onClose(); onSettings(); }} data-testid="phone-look-settings"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></svg>Settings</button>}
        </div>)}
      </aside>
      {/* The page itself sits here, slid aside: tapping it closes the menu. */}
      <button type="button" className="plm-spot-page" onClick={onClose} aria-label="Back to the page" data-testid="phone-look-spotlight-page" />
      {ask}
    </div>;
  }

  if (look === "rail") return <div className={`plm plm-rail${closing ? " plm-closing" : ""}`} data-quiet-look="rail" data-testid={testId}>
    <div className="plm-dim" onClick={onClose} aria-hidden />
    {/* Tapping another hub in the strip opens that hub with this menu open (usePhoneLookMenu). */}
    <aside data-quiet-menu="phone" role="dialog" aria-modal="true" aria-label="Menu" className="plm-panel" {...drawer}
      onClickCapture={(e) => { const a = (e.target as HTMLElement).closest("a[href^='#/']"); if (a && a.closest("nav[aria-label='Switch app']") && a.getAttribute("aria-current") !== "page") try { sessionStorage.setItem(REOPEN, "1"); } catch { /* not kept */ } }}>
      {hubTitle("plm-rail-title")}
      {home && row(home, 0)}{searchRow}{inboxAndStore("quiet-row")}{aiRow}{pluginsLabel("Plugins")}
      {grouped(plugins, (item, i) => row(item, i + 1))}
    </aside>
    {ask}
  </div>;

  // Night
  const found = phoneMenuAZ(plugins, query);
  return <div className={`plm plm-night${closing ? " plm-closing" : ""}`} data-testid={testId}>
    <div role="dialog" aria-modal="true" aria-label="Menu" className="plm-panel">
      <label className="plm-nsearch"><Search className="h-4 w-4 shrink-0" aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${hubName}`} aria-label={`Search ${hubName}`} data-testid="phone-look-night-search" /></label>
      {canSwitch && <div className="plm-nchips">{hubs.map((h) => <a key={h.id} href={h.href} onClick={(e) => go(h.href, e)} aria-current={h.on ? "page" : undefined} style={h.on ? { background: h.color } : undefined}>{h.name}</a>)}</div>}
      {!query && <>
        <p className="plm-nlabel">Go to</p>
        {home && <button type="button" className="plm-nrow" aria-current={home.active ? "page" : undefined} onClick={() => pick(home)} data-testid="phone-look-item-home">{home.label}</button>}
        {inboxAndStore("plm-nrow", false)}
        <button type="button" className="plm-nrow" onClick={() => { onClose(); openAi(); }} data-testid="phone-look-ai">Ask AI</button>
        <button type="button" className="plm-nrow" onClick={search} data-testid="phone-look-search">Search everything</button>
      </>}
      {pluginsLabel("Plugins", "plm-nlabel")}
      {query ? found.map((item, i) => row(item, i + 1, "plm-nrow plm-nrow-dot")) : grouped(plugins, (item, i) => row(item, i + 1, "plm-nrow plm-nrow-dot"), "plm-group plm-group-night")}
      {query && found.length === 0 && <p className="plm-empty">No plugin called “{query}”.</p>}
    </div>
    {ask}
  </div>;
}
