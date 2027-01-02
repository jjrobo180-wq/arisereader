// The Arise App Store: browse and add apps to Arise WorkHub or Arise LifeHub.
// The catalog and the rules for adding live in shared/pluginStore.ts; the hub that opens the store
// says what is added and saves the change itself, so it syncs like every other change in the hub.
//
// Built phone first. Nothing in it is wider than the screen (rows wrap their words instead of
// pushing the page sideways), the list scrolls on its own without dragging the page behind it, and
// buttons keep their width when Add turns into Added, so tapping one never moves anything else.
// Its colours come from one palette, in day or night, so the hub's night mode can't half-darken it.
import { trackStep } from "@/lib/userSteps";
import { isNativeApp } from "@/lib/nativeApp";
import { inAppBack, isHubSwitch, replaceHub } from "@/lib/inAppBack";
import { markNew, markUsed } from "@/lib/newPlugins";
import "./pluginStore.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Clapperboard as ClapperboardTile, Hammer as HammerTile, Users as UsersTile, Swords as SwordsTile, Disc3 as Disc3Tile, CircleCheckBig as CheckinTile } from "lucide-react";
import CreatorShelf, { CreatorComingSoon } from "./CreatorShelf";
import MadeByPeople from "./MadeByPeople";
import { CREATOR_STORE_OPEN, FOUNDERS_SPECIAL, PRICE_MAX_CENTS, PRICE_MIN_PAID_CENTS, priceLabel } from "@shared/creatorStore";
import { findInStore, liveLayout, rowStatus, storeFront, type DiscoverCollection } from "@shared/storeDiscover";
import { editedPlugins, editedSections, layoutCollections, nudge, shelfName, type StoreLayout } from "@shared/storeLayout";
import { EditBar, EditTitle, MonthPicks, PickPlugin, PosterSheet, ToolBtn, Tools } from "./StoreEdit";
import { ArrowDown as ArrowDownEd, ArrowLeft as ArrowLeftEd, ArrowRight as ArrowRightEd, ArrowUp as ArrowUpEd, CalendarRange as CalendarEd, Eye as EyeEd, EyeOff as EyeOffEd, Pencil as PencilEd, RefreshCw as SwapEd, Trash2 as TrashEd } from "lucide-react";
import { HISTORY_CATEGORY } from "@shared/warList";
import { CornerButton, Empty, FilterRow, Hero, Lines, PageBanner, Part, Poster, PosterGrid, PosterPage, PosterRow, ROW_POSTER, STORE_MODE_KEY, StoreTabs, grayBtn, readStoreMode, storeModeFor, storeModeValue, type StoreMode, posterColors, posterIcon, posterType, storeRing, whiteBtn } from "./StorePosters";
import { saveStoreLayout, useStoreLayout } from "@/lib/storeLayout";
import StoreLayoutEditor from "./StoreLayoutEditor";
import { MINI_OPEN_EVENT, takePendingMini, useMiniApps } from "@/lib/miniApps";
import { webPluginAsPlugin, webPluginId } from "@shared/pluginStore";
import { SuperBoundary } from "@/components/super-apps/SuperBoundary";
import { Rocket, ShieldAlert, MessagesSquare, FileCheck, Lightbulb as LightbulbCoach, Podcast as PodcastTile3, BadgeCheck as BadgeCheckTile4, AudioLines as AudioLinesTile } from "lucide-react";
import { Gamepad2 as Gamepad2Tile, Package as PackageTile, Store as StoreTile } from "lucide-react";
import { ARCADE_NAME, GAME_SHELVES } from "@shared/arcade/hubArcade";
import { Music as MusicTile5, Radio as RadioTile5 } from "lucide-react";
import { Images as ImagesTile, Camera as CameraTile } from "lucide-react";
import { ClipboardList as ClipboardListTile7, FileStack as FileStackTile7, ScanLine as ScanLineTile7, BookMarked as BookMarkedTile7, CalendarCheck as CalendarCheckTile7, CigaretteOff as CigaretteOffTile7 } from "lucide-react";
import { BookCopy as BookCopyTile, FileClock as FileClockTile, FileText as FileTextTile, Presentation as PresentationTile, Palette as PaletteTile, QrCode as QrCodeTile, Table as TableTile, Contact as ContactTile } from "lucide-react";
import {
  Apple, ArrowUpRight, BellRing, BookOpenCheck, Briefcase, Calculator, CalendarDays, CalendarPlus, CalendarRange, Check, CheckSquare, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardCheck, Clock, Droplets, Forward, GraduationCap, Handshake, HeartPulse, History, Hourglass, Landmark, Mail, MessageCircle, Newspaper, NotebookPen, Pill, Plane,
  Plus, Puzzle, Quote, Search, ShoppingBag, ShoppingCart, Smile, SmilePlus, Sparkles, StickyNote, Sun, SunMoon, Moon as MoonMode, Target, Timer, TrendingUp, Users, Vote, Wallet, Wind, X, Shuffle, HeartHandshake, BookOpenText, Link2, Trophy, FileSignature, type LucideIcon,
} from "lucide-react";
import { ArrowLeftRight as ArrowLeftRightTile, BookOpen as BookOpenTile, Cake as CakeTile, Car as CarTile, ChefHat as ChefHatTile, CloudSun as CloudSunTile, CreditCard as CreditCardTile, Flower2 as Flower2Tile, Gift as GiftTile, Heart as HeartTile, Mountain as MountainTile, PawPrint as PawPrintTile, Phone as PhoneTile, PiggyBank as PiggyBankTile, Repeat as RepeatTile, Tv as TvTile, UtensilsCrossed as UtensilsCrossedTile, Wrench as WrenchTile } from "lucide-react";
import { Coins as CoinsTile2, Dumbbell as DumbbellTile2, Gauge as GaugeTile2, Globe as GlobeTile2, Hammer as HammerTile2, HandCoins as HandCoinsTile2, ListChecks as ListChecksTile2, Moon as MoonTile2, ShieldCheck as ShieldCheckTile2, Star as StarTile2, Stethoscope as StethoscopeTile2, Utensils as UtensilsTile2 } from "lucide-react";
import { BarChart3 as BarChart3Fit, CalendarHeart as CalendarHeartFit, Footprints as FootprintsFit, MapPin as MapPinFit, PersonStanding as PersonStandingFit, Route as RouteFit, ScanFace as ScanFaceFit, UserCheck as UserCheckFit, Zap as ZapFit } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { TemplateCards } from "@/components/templates/HubTables";
import { useTemplateCatalog } from "@/components/templates/templateCatalog";
import type { HubTemplateDef } from "@shared/hubTemplates";
import { appHref } from "@/lib/hubs";
import HubMark from "@/components/HubMark";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import PluginShots from "./PluginShots";
import NotesKitApp from "@/components/plugin-kit/NotesKitApp";
import { KIT_ICONS } from "@/components/plugin-kit/kitIcons";
import { kitDef, type KitRecord } from "@shared/pluginKit";
import type { Note } from "@shared/notesApp";
import {
  familyShareable, packsFor, MINI_SHELVES, PREMIUM_SHELVES, connectionNeeds, isAddable, isConnection, pluginsFor, searchPlugins, templatePlugins, OPEN_STORE_KEY, type HubTemplate, type Plugin, type PluginHub, type PluginTier,
  PLUGIN_COUNT_LABEL,
} from "@shared/pluginStore";
import { builtInName, hubHash, useHubSpace, useHubSpaces } from "@/lib/hubSpaces";
import { subHubsOf } from "@shared/hubSpaces";
import { CLOSE_STORE_EVENT } from "@/components/family-hub/PhoneTabBar";
import { lockPageScroll } from "@/lib/scrollLock";

/** In the iPhone app, a description never talks about the app "coming soon": that's this app. */
const nativeBlurb = (text: string) => text.replace(/\s*The full browser, with every site, comes with the Todo Super App iPhone app, coming soon to the App Store\./, "");

export const ICONS: Record<string, LucideIcon> = {
  ClipboardList: ClipboardListTile7, FileStack: FileStackTile7, ScanLine: ScanLineTile7, BookMarked: BookMarkedTile7, CalendarCheck: CalendarCheckTile7, CigaretteOff: CigaretteOffTile7,
  Clapperboard: ClapperboardTile,
  Swords: SwordsTile,
  Disc3: Disc3Tile,
  Music: MusicTile5, Radio: RadioTile5, // Arise Music and Arise Radio (Dec 12, 2026)
  CircleCheckBig: CheckinTile,
  Gamepad2: Gamepad2Tile, // Arise Arcade (Dec 15, 2026)
  ShieldAlert, MessagesSquare, FileCheck, Lightbulb: LightbulbCoach,
  AudioLines: AudioLinesTile, Podcast: PodcastTile3, Rocket, Apple, BellRing, BookOpenCheck, Briefcase, Calculator, CalendarDays, CalendarPlus, CalendarRange, CheckSquare, ClipboardCheck, Clock, Droplets, Forward,
  GraduationCap, Handshake, HeartPulse, Landmark, Mail, MessageCircle, Newspaper, Pill, Plane, Smile, SmilePlus, Sparkles, StickyNote, Target, Timer,
  Users, Vote, Wallet, NotebookPen, Hourglass, ShoppingCart, Wind, Quote, History, TrendingUp, Shuffle, HeartHandshake, BookOpenText, Link2, Sun, Trophy, FileSignature,
  Images: ImagesTile, // Arise Memories
  Camera: CameraTile, // Family Photos
  ArrowLeftRight: ArrowLeftRightTile, BookOpen: BookOpenTile, Cake: CakeTile, Car: CarTile, ChefHat: ChefHatTile, CloudSun: CloudSunTile, CreditCard: CreditCardTile, Flower2: Flower2Tile, Gift: GiftTile, Heart: HeartTile, Mountain: MountainTile, PawPrint: PawPrintTile, Phone: PhoneTile, PiggyBank: PiggyBankTile, Repeat: RepeatTile, Tv: TvTile, UtensilsCrossed: UtensilsCrossedTile, Wrench: WrenchTile,
  Table: TableTile, FileText: FileTextTile, Presentation: PresentationTile, Palette: PaletteTile, FileClock: FileClockTile, FileUser: ContactTile, BookCopy: BookCopyTile, QrCode: QrCodeTile,
  BarChart3: BarChart3Fit, CalendarHeart: CalendarHeartFit, Footprints: FootprintsFit, MapPin: MapPinFit, PersonStanding: PersonStandingFit, Route: RouteFit, ScanFace: ScanFaceFit, UserCheck: UserCheckFit, Zap: ZapFit,
  BadgeCheck: BadgeCheckTile4, Coins: CoinsTile2, Dumbbell: DumbbellTile2, Gauge: GaugeTile2, Globe: GlobeTile2, Hammer: HammerTile2, HandCoins: HandCoinsTile2, ListChecks: ListChecksTile2, Moon: MoonTile2, ShieldCheck: ShieldCheckTile2, Star: StarTile2, Stethoscope: StethoscopeTile2, Utensils: UtensilsTile2,
};

/** The store's name, as people see it everywhere. */
export const STORE_NAME = "Plugin Store";


/**
 * Scrolls to a connection's setup box once the hub has drawn it (the tab or section opens first),
 * opens it if it folds, and outlines it for a moment so it's easy to spot.
 */
export function goToSetup(selector: string, tries = 40) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) { if (tries > 0) window.setTimeout(() => goToSetup(selector, tries - 1), 100); return; }
  if (el instanceof HTMLDetailsElement) el.open = true;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const before = { outline: el.style.outline, offset: el.style.outlineOffset, radius: el.style.borderRadius, transition: el.style.transition };
  el.style.transition = "outline-color .4s";
  el.style.outline = "3px solid #7c6be6";
  el.style.outlineOffset = "4px";
  if (!el.style.borderRadius) el.style.borderRadius = "1rem";
  window.setTimeout(() => { el.style.outline = before.outline; el.style.outlineOffset = before.offset; el.style.borderRadius = before.radius; el.style.transition = before.transition; }, 2600);
}

const HUB_NAME: Record<PluginHub, string> = { work: "WorkHub", life: "LifeHub" };
/** Each hub's own colour, used when the hub doesn't hand the store one. */
const HUB_ACCENT: Record<PluginHub, string> = { work: "#0f766e", life: "#6a55dc" };

// ── Colours ──────────────────────────────────────────────────────────────────

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** `a` blended toward `b` by t (0 = a, 1 = b). */
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (hex: string) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = rgb(hex); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/** WCAG contrast between two colours. */
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** The colour nearest `color` (moving toward `toward`) that reads at `need`:1 on `ground`. */
function readable(color: string, ground: string, toward: string, need = 4.6) {
  for (let t = 0; t <= 1.0001; t += 0.05) { const c = mix(color, toward, t); if (contrast(c, ground) >= need) return c; }
  return toward;
}

export type StorePalette = {
  bg: string; surface: string; raised: string; line: string; text: string; sub: string; faint: string;
  chipOn: string; chipOnText: string; accent: string; onAccent: string; accentSoft: string; accentText: string;
  /** A second accent, further round the hue wheel, for the hero's two-colour gradient. */
  accent2: string;
};

/** The store's colours for a hub, in day or night. Every text colour reads at 4.5:1 or better on the ground it sits on. */
export function storePalette(hub: PluginHub, night: boolean, accentIn?: string): StorePalette {
  const accent = /^#[0-9a-f]{6}$/i.test(accentIn || "") ? accentIn!.toLowerCase() : HUB_ACCENT[hub];
  const base = night
    ? hub === "work"
      ? { bg: "#191919", surface: "#202020", raised: "#2c2c2c", line: "#2f2f2f", text: "#f1f5f9", sub: "#c9c9c6", faint: "#a3a29e", chipOn: "#f1f5f9", chipOnText: "#191919" }
      : { bg: "#191919", surface: "#202020", raised: "#2c2c2c", line: "#2f2f2f", text: "#ededeb", sub: "#c9c9c6", faint: "#a3a29e", chipOn: "#ededeb", chipOnText: "#191919" }
    : { bg: "#f6f6fa", surface: "#ffffff", raised: "#f1f1f6", line: "#e6e6ee", text: "#131220", sub: "#4f4c60", faint: "#6a6778", chipOn: "#131220", chipOnText: "#ffffff" };
  // A solid button keeps the accent; its words are white, or near-black for a pale accent.
  const onAccent = contrast("#ffffff", accent) >= 4.5 ? "#ffffff" : "#111111";
  const accentSoft = night ? mix(base.surface, accent, 0.3) : mix("#ffffff", accent, 0.12);
  const accentText = readable(accent, night ? accentSoft : accentSoft, night ? "#ffffff" : "#000000");
  // A second hue, shifted warm-to-cool from the accent, for the hero gradient's far edge.
  const accent2 = mix(accent, night ? "#ff7ad1" : "#ff8fc7", 0.35);
  return { ...base, accent, onAccent, accentSoft, accentText, accent2 };
}

type AppAccess = Partial<Record<"history" | "math" | "social", boolean>>;

export type PluginStoreProps = {
  hub: PluginHub;
  /** Back out of the store to the hub's Home (the quiet store's Home button, Dec 3, 2026). Without it, Home just closes. */
  onHome?: () => void;
  /** Open straight on one app's page (search's "In the Plugin Store" results). */
  initialOpen?: string;
  /** Who shared the plugin it opens on (a share notification, shared/sharedStoreLink.ts): the plugin's page says so,
   *  and that adding it is how to see what they shared (the owner, Dec 12, 2026). */
  sharedBy?: string;
  /** Open on the Connections tab (⋯ / You → Connections), or Arise Arcade (the Games page's "Get more games"). */
  /** templates and market: the full-screen quick launch widgets' Templates and Store buttons (Dec 20, 2026). */
  initialSection?: "connections" | "arcade" | "templates" | "market";
  /** Teachers (and admins) have both hubs and see the teacher-only apps. */
  teacher: boolean;
  /** Teacher-only apps and teacher wording (defaults to `teacher`). False for someone who didn't sign up as a teacher. */
  teacherApps?: boolean;
  /** The Arise learning apps: only for teachers and parents who came from Arise Reader. */
  arise?: boolean;
  isInstalled: (p: Plugin) => boolean;
  /** Adds or removes a tab or section app. The hub saves it. */
  onToggle: (p: Plugin, on: boolean) => void;
  /** Opens the app's tab or section in the hub (and closes the store). */
  onOpen: (p: Plugin) => void;
  onClose: () => void;
  /** WorkHub's Plugin Kit apps open inside the store, with their records kept in the hub. */
  kit?: { records: KitRecord[]; setRecords: (update: (all: KitRecord[]) => KitRecord[]) => void; today: string; makeId: () => string };
  /** Installed Notes-app plugins (see shared/notesApp.ts) open inside the store, keyed by plugin id
   *  so each install (LifeHub Notes in WorkHub, Work Notes in LifeHub) keeps its own separate notes. */
  notesApp?: { notes: Record<string, Note[]>; setNotes: (id: string, update: (all: Note[]) => Note[]) => void; makeId: () => string };
  /** The hub is in night mode. */
  night?: boolean;
  /** The hub's accent colour (a hex), for buttons and selected chips. */
  accent?: string;
  /** Templates (shared/hubTemplates.ts): the hub makes its own copy of the one picked and opens it. */
  onUseTemplate?: (t: HubTemplateDef) => void;
};

const TIER_NAME: Record<PluginTier, string> = { premium: "Premium plugins", mini: "Mini plugins", game: "Games" };
/** Each category's color and picture on its poster. */
const SHELF_LOOK: Record<string, { color: string; icon: LucideIcon }> = {
  "Family": { color: "#d97706", icon: Users }, "Everyday tools": { color: "#2563eb", icon: CheckSquare },
  "Health & wellness": { color: "#16a34a", icon: HeartPulse }, "Kitchen": { color: "#ea580c", icon: ChefHatTile }, "Money & home": { color: "#059669", icon: Wallet },
  "School & study": { color: "#7c3aed", icon: GraduationCap }, "Work & planning": { color: "#0f9d8f", icon: Briefcase }, "Checklists": { color: "#64748b", icon: ClipboardCheck },
  "Fun & inspiration": { color: "#db2777", icon: Sparkles }, "Teaching": { color: "#4f46e5", icon: BookOpenCheck }, "For teachers": { color: "#4f46e5", icon: BookOpenCheck },
};
/** Free plugins listed on the Premium shelf too. */
const ON_PREMIUM_SHELF = ["life-fit-workouts"];

export default function PluginStore({ hub, teacher, teacherApps, arise, isInstalled, onToggle, onOpen, onClose, kit, notesApp, night = false, accent, initialOpen, sharedBy, initialSection, familySpace = false, onUseTemplate, onHome }: PluginStoreProps & { /** Opened from FamilyHub (which uses LifeHub's plugins). */ familySpace?: boolean }) {
  const { token, user } = useAuth();
  // Where new users stop (shared/userSteps.ts): they found the Plugin Store.
  useEffect(() => { trackStep(user?.id, "store"); }, [user?.id]);
  /** "Marketplace": plugins others make and sell. Everyone but students (server/creatorStore.ts). */
  /** Admins can open Marketplace before it opens to everyone (shared/creatorStore.ts CREATOR_STORE_OPEN). */
  const [creatorPreview, setCreatorPreview] = useState(false);
  /** A Plugin Maker plugin picked in "Made with Plugin Maker": the Marketplace opens on its page. */
  const [marketOpen, setMarketOpen] = useState<string | undefined>(undefined);
  const creators = !!token && !!user && user.role !== "student";
  const pal = useMemo(() => storePalette(hub, night, accent), [hub, night, accent]);
  /** Day (white) or Dark (black), the owner, Dec 31, 2026. Picked in the store's menu and kept on this device; with
   *  nothing picked it follows the hub's night mode. */
  const [modeTick, setModeTick] = useState(0);
  // Read again whenever the hub's light/dark changes: a pick made in the other light/dark no longer holds.
  const modePick = useMemo(() => readStoreMode(night), [night, modeTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const storeMode = storeModeFor(modePick, night);
  const pickMode = (m: StoreMode | null) => { try { if (m) localStorage.setItem(STORE_MODE_KEY, storeModeValue(m, night)); else localStorage.removeItem(STORE_MODE_KEY); } catch { /* private mode: this visit only */ } setModeTick((x) => x + 1); };
  /** The hub's own colors, for a plugin being used from the store. */
  const vars = {
    "--s-bg": pal.bg, "--s-surface": pal.surface, "--s-raised": pal.raised, "--s-line": pal.line, "--s-text": pal.text, "--s-sub": pal.sub, "--s-faint": pal.faint,
    "--s-chip-on": pal.chipOn, "--s-chip-on-text": pal.chipOnText, "--s-accent": pal.accent, "--s-on-accent": pal.onAccent, "--s-accent-soft": pal.accentSoft, "--s-accent-text": pal.accentText,
    colorScheme: night ? "dark" : "light",
  } as CSSProperties;
  /** The page open in the store: "home", "games", "premium", "categories", "added", "packs", "templates", "market",
   *  "connections", or one category, "shelf:Family". The ones before it wait underneath, so Back goes to them. */
  const [pages, setPages] = useState<string[]>(() => (initialSection === "market" ? ["market"] : initialSection === "templates" ? ["templates"] : initialSection === "connections" ? ["connections"] : initialSection === "arcade" ? ["games"] : ["home"]));
  const page = pages[pages.length - 1];
  const pagesRef = useRef(pages); pagesRef.current = pages;
  const tplCatalog = useTemplateCatalog();
  const tplHub = familySpace ? "family" as const : hub;
  const [query, setQuery] = useState("");
  const queryRef = useRef(query);
  queryRef.current = query;
  const [openId, setOpenId] = useState<string | null>(initialOpen ?? null);
  const [openTemplateId, setOpenTemplateId] = useState<string | null>(null);
  const [apps, setApps] = useState<AppAccess | null>(null);
  const [note, setNote] = useState("");
  // A WorkHub kit app being used, shown over the store.
  const [running, setRunning] = useState<string | null>(null);
  const runningRef = useRef(running);
  runningRef.current = running;
  // A link to another plugin while the store is already open (a shared plugin, a notification, a widget): the store
  // moves to that plugin's page, leaving the one being used (the audit, Dec 25, 2026: it stayed on the old one).
  const firstOpen = useRef(initialOpen);
  useEffect(() => {
    if (!initialOpen || initialOpen === firstOpen.current) return;
    firstOpen.current = initialOpen;
    setRunning(null); setOpenId(initialOpen);
  }, [initialOpen]);
  const openPlugin = (p: Plugin) => { markUsed(p.id); if (p.target.kind === "kit" && kit) { setRunning(p.target.id); setOpenId(null); } else if (p.target.kind === "notesApp" && notesApp) { setRunning(p.target.id); setOpenId(null); } else onOpen(p); };
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  // The hub redraws often (clocks, saving), so the latest close and open-detail live in refs
  // and the effects below run once, not on every redraw.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const openIdRef = useRef(openId);
  openIdRef.current = openId;
  const openTemplateIdRef = useRef(openTemplateId);
  openTemplateIdRef.current = openTemplateId;

  // Everything, retired plugins included (they show only under Added, so they can still be removed).
  // FamilyHub shows only what makes sense to share (familyShareable), plus anything already added there, so it can be removed.
  // Plugins by Arise from the server (shared/webPlugins.ts) sit on their own shelves with the rest (Dec 29, 2026).
  const webApps = useMiniApps();
  const all = useMemo(() => [...pluginsFor(hub, { teacher: teacherApps ?? teacher, arise: arise ?? teacher, includeRetired: true }).filter((p) => !familySpace || familyShareable(p) || isInstalled(p)),
    ...webApps.filter((a) => a.hubs.includes(familySpace ? "family" : hub)).map((a) => webPluginAsPlugin(a, hub))], [hub, teacher, teacherApps, arise, familySpace, webApps]);
  // A link to one (arisetodo.com/mini-apps/<id>, a universal link) opens its page in the store.
  useEffect(() => {
    const show = (id: string | null) => { if (id && all.some((p) => p.id === webPluginId(hub, id))) { setOpenId(webPluginId(hub, id)); return true; } return false; };
    let pending: string | null = null; try { pending = sessionStorage.getItem("arise-mini-pending"); } catch { /* private mode */ }
    if (show(pending)) takePendingMini();
    const on = (e: Event) => { if (show(String((e as CustomEvent).detail))) takePendingMini(); };
    window.addEventListener(MINI_OPEN_EVENT, on); return () => window.removeEventListener(MINI_OPEN_EVENT, on);
  }, [all, hub]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── Edit the store (the admin, Jan 1, 2027): the store draws itself from the draft while it's being edited ──
  const shop = useStoreLayout();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StoreLayout>({});
  const [draftStart, setDraftStart] = useState("");
  const view = useMemo<StoreLayout>(() => (editing ? draft : liveLayout(shop) as StoreLayout), [editing, draft, shop]);
  /** The shelves a plugin can be moved to: only those of its own kind. */
  const shelfChoices = (p: Plugin): readonly string[] => (p.tier === "premium" ? PREMIUM_SHELVES : p.tier === "game" ? GAME_SHELVES : MINI_SHELVES[hub]);
  /** What's on offer: everything but the retired plugins, as the admin set them up (shared/storeLayout.ts). */
  const live = useMemo(() => editedPlugins(all.filter((p) => !p.retired && !isConnection(p)), view, { shelvesOf: shelfChoices, keepHidden: editing }), [all, view, editing, hub]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Arise Arcade's games, each its own plugin (Dec 16, 2026): the store's Arcade section. */
  const gamePlugins = useMemo(() => live.filter((p) => p.tier === "game"), [live]);
  const gameCount = gamePlugins.length;
  /** The History plugins (shared/warList.ts): a category of their own, with its own place in the store. */
  const historyPlugins = useMemo(() => live.filter((p) => p.category === HISTORY_CATEGORY), [live]);
  const connections = useMemo(() => all.filter((p) => !p.retired && isConnection(p)), [all]);
  const premiumCount = live.filter((p) => p.tier === "premium").length;
  const miniCount = live.filter((p) => p.tier === "mini").length;
  /** The running plugin's definition: either a Kit plugin, or a Notes-app install (by its store id).
   *  Must stay below `all`: read above it, opening a Kit or Notes app threw a ReferenceError. */
  const runningNotesApp = running ? all.find((p) => p.id === running && p.target.kind === "notesApp") : null;
  const open = all.find((p) => p.id === openId) ?? null;
  // Plugin packs: ready-made sets of this hub's plugins (Teacher essentials, Family, Couples...), each
  // resolved from what this person is offered, so a pack never shows a plugin they can't add.
  const templates = useMemo(() => packsFor(hub, { teacher: teacherApps ?? teacher }).filter((t) => !familySpace || templatePlugins(t, all).length >= 2), [hub, teacher, teacherApps, familySpace, all]);
  const openTemplate = templates.find((t) => t.id === openTemplateId) ?? null;

  // Whether the Arise apps are already included, so the card can say Open rather than See plans.
  useEffect(() => {
    if (!token) return;
    let gone = false;
    fetch(`${API_BASE}/api/addons`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!gone && d?.apps) setApps({ history: !!d.apps.history?.access, math: !!d.apps.math?.access, social: !!d.apps.social?.access }); })
      .catch(() => { /* the cards just say Open */ });
    return () => { gone = true; };
  }, [token]);


  // Going back. The store takes one step in the browser's history while it's open, so the browser's or
  // Android's Back closes it instead of leaving the hub. Back (that, Escape, the top-left button, or a swipe
  // in from the left edge in the iPhone app) closes what's on top first: a running app, then a detail, then
  // the store itself.
  const step = useRef<string | null>(null);
  const ownStepOnTop = () => !!step.current && (window.history.state as { ariseStore?: string } | null)?.ariseStore === step.current;
  /** Going between the store's pages. Each keeps its place: Back returns to where you were on it. */
  const places = useRef<Record<string, number>>({});
  const popPage = () => setPages((x) => (x.length > 1 ? x.slice(0, -1) : x));
  const turnTo = (next: (x: string[]) => string[]) => { places.current[page] = listRef.current?.scrollTop ?? 0; setQuery(""); setPages(next); };
  const openPage = (id: string) => { delete places.current[id]; if (id !== "market") setMarketOpen(undefined); turnTo((x) => (x[x.length - 1] === id ? x : [...x, id])); };
  const goTab = (id: string) => { places.current = {}; setMarketOpen(undefined); turnTo(() => [id]); listRef.current?.scrollTo({ top: 0 }); };
  /** Closes the store; when its history step is on top, through Back, so the step goes too. */
  const close = () => { if (ownStepOnTop()) inAppBack(); else onCloseRef.current(); };
  // On a phone the bottom bar stays over the store: Home, Tasks or a plugin picked from the Plugins menu closes it.
  useEffect(() => { const f = () => onCloseRef.current(); window.addEventListener(CLOSE_STORE_EVENT, f); return () => window.removeEventListener(CLOSE_STORE_EVENT, f); }, []);
  const goBack = () => { if (runningRef.current) setRunning(null); else if (openIdRef.current) setOpenId(null); else if (openTemplateIdRef.current) setOpenTemplateId(null); else if (pagesRef.current.length > 1) popPage(); else close(); };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try { window.history.pushState({ ...(window.history.state ?? {}), ariseStore: id }, ""); step.current = id; } catch { /* Back leaves the hub, as before */ }
    const onPop = (e: PopStateEvent) => {
      if (isHubSwitch()) return; // going to another hub, not Back: stay open until that hub draws its own store
      const id = step.current;
      if (!id || (e.state as { ariseStore?: string } | null)?.ariseStore === id) return; // a step taken after the store's went, not the store's
      const layer = !!(runningRef.current || openIdRef.current || openTemplateIdRef.current || pagesRef.current.length > 1);
      if (runningRef.current) setRunning(null); else if (openIdRef.current) setOpenId(null); else if (openTemplateIdRef.current) setOpenTemplateId(null); else if (pagesRef.current.length > 1) popPage(); else { step.current = null; onCloseRef.current(); }
      // Only the top layer closed: the store keeps a step of its own for the next Back.
      if (layer) { try { window.history.pushState({ ...(window.history.state ?? {}), ariseStore: id }, ""); } catch { step.current = null; } }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // The iPhone app has no Back button: a swipe in from the left edge goes back, like every iPhone app.
  useEffect(() => {
    if (!isNativeApp()) return;
    let start: { x: number; y: number } | null = null;
    const down = (e: TouchEvent) => { const t = e.touches[0]; start = t && t.clientX < 28 ? { x: t.clientX, y: t.clientY } : null; };
    const up = (e: TouchEvent) => {
      const s = start; start = null;
      const t = e.changedTouches[0];
      if (s && t && t.clientX - s.x > 70 && Math.abs(t.clientY - s.y) < 60) goBackRef.current();
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    return () => { window.removeEventListener("touchstart", down); window.removeEventListener("touchend", up); };
  }, []);

  // The page behind is held still, iPhone included: fixing the body in place is the only thing Safari
  // respects, so the hub can't slide under the store.
  useEffect(() => {
    // Escape clears the search first, then goes back.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return; e.stopPropagation();
      if (queryRef.current && !runningRef.current && !openIdRef.current) { setQuery(""); return; }
      goBackRef.current();
    };
    window.addEventListener("keydown", key, true);
    // The shared lock pins the page where it is and puts it back, scroll position too, whatever closes first.
    const release = lockPageScroll({ fixed: true });
    // Focus goes to the store itself (not its close button), so no focus ring shows on opening.
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", key, true);
      release();
    };
  }, []);

  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(""), 2400); return () => clearTimeout(t); }, [note]);
  // A new page starts at the top; going back returns to the same place on the page before.
  useLayoutEffect(() => { listRef.current?.scrollTo({ top: places.current[page] ?? 0 }); }, [page]);

  const installedCount = all.filter((p) => isAddable(p) && isInstalled(p) && !isConnection(p)).length;
  const premiumList = useMemo(() => {
    const order = (p: Plugin) => PREMIUM_SHELVES.indexOf(p.shelf || "");
    const paid = live.filter((p) => p.tier === "premium").map((p, i) => ({ p, i })).sort((a, b) => order(a.p) - order(b.p) || a.i - b.i).map((x) => x.p);
    // Free plugins shown with the Premium ones (still free to add): Workouts (the owner, Dec 28, 2026).
    return [...live.filter((p) => ON_PREMIUM_SHELF.includes(p.id)), ...paid];
  }, [live]);

  // The hub can refuse an add (the free plan's plugins are used up: it opens the upgrade box instead),
  // so "added" is only said once the plugin really is in the hub.
  const installedNow = useRef(isInstalled); installedNow.current = isInstalled;
  const toggle = (p: Plugin, on: boolean) => {
    onToggle(p, on);
    if (!on) { markUsed(p.id); setNote(`${p.name} was removed. Nothing in it was deleted: add it back any time.`); return; }
    // Adding keeps you in the store (Dec 13, 2026): it shows "New" in the menu until it's first opened.
    setTimeout(() => { if (installedNow.current(p)) { markNew(p); setNote(`${p.name} was added to your ${HUB_NAME[hub]}. Tap Open when you want it.`); } }, 60);
  };

  /** A pack's plugins, as this person is offered them. */
  const packOf = (t: HubTemplate) => templatePlugins(t, live);
  /** The pack being added right now (its plugins go in one at a time). */
  const [packBusy, setPackBusy] = useState<string | null>(null);
  /** Adds (or removes) every plugin in a pack, each exactly as toggle() would on its own. Adds go one at
   *  a time, each after the last has really landed, so the free plan's limit is checked against what's
   *  already in: when the hub refuses one (it opens the upgrade box instead), the rest wait. */
  const toggleTemplate = (t: HubTemplate, on: boolean) => {
    const list = packOf(t);
    if (!on) {
      for (const p of list) if (installedNow.current(p)) onToggle(p, false);
      setNote(`${t.name} was removed. Nothing in it was deleted: add it back any time.`);
      return;
    }
    if (packBusy) return;
    const todo = list.filter((p) => !installedNow.current(p));
    if (!todo.length) return;
    setPackBusy(t.id);
    const finish = () => {
      setPackBusy(null);
      const n = list.filter((p) => installedNow.current(p)).length;
      setNote(n === list.length ? `${t.name}: all ${n} plugins are in your ${HUB_NAME[hub]}.` : `${t.name}: ${n} of ${list.length} plugins are in your ${HUB_NAME[hub]}. Tap Add the rest when there's room.`);
    };
    const step = (i: number) => {
      if (i >= todo.length) { finish(); return; }
      onToggle(todo[i], true);
      // The hub saves on its next redraw; give it a few tries before taking a no as a no.
      const check = (tries: number) => setTimeout(() => {
        if (installedNow.current(todo[i])) step(i + 1);
        else if (tries > 0) check(tries - 1);
        else finish();
      }, 70);
      check(4);
    };
    step(0);
  };

  /** Work, Life and Family: the store opens again in the hub switched to. */
  const here: "work" | "life" | "family" = familySpace ? "family" : hub;
  /** Sub-hubs (Dec 2, 2026): which hub or sub-hub plugins are added to. Picking one opens the store again inside it,
   *  so Add puts the plugin in that sub-hub's own menu. */
  const inSpace = useHubSpace();
  const { spaces: allSpaces, looks: hubLooks } = useHubSpaces();
  const subRoot: string = inSpace ? (inSpace.parent || inSpace.id) : here;
  const subKids = subHubsOf(allSpaces, subRoot);
  const subRootBuilt = subRoot === "work" || subRoot === "life" || subRoot === "family";
  const subRootName = subRootBuilt ? builtInName(hubLooks, subRoot as "work" | "life" | "family") : allSpaces.find((x) => x.id === subRoot)?.name || "Hub";
  const subRootHref = subRootBuilt ? (subRoot === "work" ? "#/workhub" : subRoot === "life" ? "#/lifehub" : "#/familyhub") : hubHash(subRoot);
  const subOpenId = inSpace ? inSpace.id : subRoot;
  // The store stays on screen until the other hub draws its own store (Dec 12, 2026): replaceHub keeps this store and
  // this hub from closing or jumping Home on the "Back" the address change causes.
  const openStoreIn = (href: string) => { try { sessionStorage.setItem(OPEN_STORE_KEY, "1"); } catch { /* it just opens the hub */ } replaceHub(href); };
  const switchHub = (to: "work" | "life" | "family") => {
    try { sessionStorage.setItem(OPEN_STORE_KEY, "1"); } catch { /* the other hub just opens normally */ }
    replaceHub(to === "work" ? "#/workhub" : to === "life" ? "#/lifehub" : "#/familyhub");
  };

  // ── Movie posters (design 22, the owner, Dec 29, 2026) ─────────────────────────────────────────────────────────────
  // One store, the same everywhere: every hub, every look, phone and computer, day and night. How things look is in
  // StorePosters.tsx; what they are and what they do is here.
  const [wide, setWide] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 1024px)");
    if (!mq) return;
    const on = () => setWide(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  // The hub's own menu stays beside the store on a computer, and its bottom bar over it on a phone. Watched, not read
  // once: after a hub switch the store reopens before the hub has loaded its layout.
  const readLook = (k: "quietLook" | "phoneLook") => (typeof document === "undefined" ? "" : document.querySelector<HTMLElement>(k === "quietLook" ? "[data-quiet-look]" : "[data-phone-look]")?.dataset[k] || "");
  const [quietLook, setQuietLook] = useState(() => readLook("quietLook"));
  const [phoneLook, setPhoneLook] = useState(() => readLook("phoneLook"));
  useEffect(() => {
    const check = () => { setQuietLook(readLook("quietLook")); setPhoneLook(readLook("phoneLook")); };
    check();
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-quiet-look", "data-phone-look"], childList: true });
    return () => watch.disconnect();
  }, []);
  const phoneStore = !wide && !!phoneLook;
  /** Where the hub's side menu ends, so the store sits beside it. */
  const [hubMenuRight, setHubMenuRight] = useState(0);
  useLayoutEffect(() => {
    if (!wide || !quietLook) { setHubMenuRight(0); return; }
    // With the menu hidden (its own "Hide the menu" button), the store widens to the slim Menu strip left in its place.
    const measure = () => setHubMenuRight(Math.round(document.querySelector<HTMLElement>("aside[data-quiet-menu]")?.getBoundingClientRect().right
      || document.querySelector<HTMLElement>(".hub-menu-rail")?.getBoundingClientRect().right || 0));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [wide, quietLook]);

  const iconOf = (p: Plugin): LucideIcon => posterIcon(p, ICONS[p.icon] ?? KIT_ICONS[p.icon] ?? Puzzle);
  /** The shelves for a tier that have something on them, in order. */
  const shelvesOf = (t: PluginTier) => (t === "premium" ? PREMIUM_SHELVES : t === "game" ? GAME_SHELVES : MINI_SHELVES[hub]).filter((s) => live.some((p) => p.tier === t && p.shelf === s));
  const onShelf = (t: PluginTier, s: string) => live.filter((p) => p.tier === t && p.shelf === s);

  // ── Every section of the store ──
  type Section = { page: string; name: string; count: string; color: string; icon: LucideIcon };
  const sectionsBuilt: Section[] = [
    ...(premiumCount > 0 ? [{ page: "premium", name: TIER_NAME.premium, count: String(premiumList.length), color: "#c98a12", icon: StarTile2 }] : []),
    ...(gameCount > 0 ? [{ page: "games", name: ARCADE_NAME, count: String(gameCount), color: "#6d5df0", icon: Gamepad2Tile }] : []),
    ...(historyPlugins.length > 0 ? [{ page: "history", name: HISTORY_CATEGORY, count: String(historyPlugins.length), color: "#c8463b", icon: SwordsTile }] : []),
    ...shelvesOf("mini").map((s) => ({ page: `shelf:${s}`, name: s, count: String(onShelf("mini", s).length), ...(SHELF_LOOK[s] ?? { color: "#475569", icon: Puzzle }) })),
    ...(templates.length > 0 ? [{ page: "packs", name: "Packs", count: String(templates.length), color: "#0e90a8", icon: PackageTile }] : []),
    ...(onUseTemplate ? [{ page: "templates", name: "Templates", count: String(tplCatalog.length), color: "#d81b60", icon: TableTile }] : []),
    ...(creators ? [{ page: "market", name: "Marketplace", count: "", color: "#c2562d", icon: StoreTile }] : []),
    ...(connections.length > 0 ? [{ page: "connections", name: "Connections", count: String(connections.length), color: "#0891b2", icon: Link2 }] : []),
  ];
  const sectionsEd = editedSections(sectionsBuilt, view, true);
  const sections = editing ? sectionsEd : sectionsEd.filter((s) => !s.hidden);
  const sectionOf = (id: string) => sectionsEd.find((s) => s.page === id);

  // ── Buttons ──
  /** The round button on a poster: adds the plugin; once added it's a check that opens its page. Setup and the Arise
   *  learning apps have none: the poster opens their page, which has the button. */
  const corner = (p: Plugin) => {
    if (!isAddable(p)) return null;
    const on = isInstalled(p);
    return <CornerButton on={on} label={on ? `${p.name} is added. Open details` : `Add ${p.name}`} onClick={() => (on ? setOpenId(p.id) : toggle(p, true))} testId={`plugin-${on ? "added" : "add"}-${p.id}`} />;
  };
  /** The big buttons on a plugin's own page. */
  const actions = (p: Plugin): ReactNode => {
    const t = p.target;
    if (t.kind === "app") return (apps?.[t.app] ?? true)
      ? <a href={t.href} className={whiteBtn}>Open<ArrowUpRight className="h-5 w-5" aria-hidden /></a>
      : <a href={appHref("/billing")} className={whiteBtn}>See plans</a>;
    if (t.kind === "connection") {
      const need = connectionNeeds(p);
      if (need && !isInstalled(need)) return <button type="button" className={whiteBtn} onClick={() => toggle(need, true)}><Plus className="h-5 w-5 shrink-0" aria-hidden />Add {need.name}</button>;
      return <button type="button" className={whiteBtn} onClick={() => { onOpen(p); if (p.anchor) goToSetup(p.anchor); }} data-testid="plugin-start-setup">Start setup<ArrowUpRight className="h-5 w-5" aria-hidden /></button>;
    }
    return isInstalled(p)
      ? <><button type="button" className={whiteBtn} onClick={() => openPlugin(p)} aria-label={`Open ${p.name}`} data-testid="plugin-open">Open<ArrowUpRight className="h-5 w-5" aria-hidden /></button>
          <button type="button" className={grayBtn} onClick={() => toggle(p, false)} aria-label={`Remove ${p.name}`} data-testid={`plugin-added-${p.id}`}>Remove</button></>
      : <button type="button" className={whiteBtn} onClick={() => toggle(p, true)} aria-label={`Add ${p.name}`} data-testid={`plugin-add-${p.id}`}><Plus className="h-5 w-5" aria-hidden />Add</button>;
  };
  const heroAction = (p: Plugin) => isInstalled(p)
    ? <button type="button" className={grayBtn} onClick={() => setOpenId(p.id)} aria-label={`${p.name} is added. Open details`} data-testid={`plugin-added-${p.id}`}><Check className="h-5 w-5" strokeWidth={3} aria-hidden />Added</button>
    : <button type="button" className={whiteBtn} onClick={() => toggle(p, true)} aria-label={`Add ${p.name}`} data-testid={`plugin-add-${p.id}`}><Plus className="h-5 w-5" aria-hidden />Add</button>;

  // ── Editing ──
  const [picking, setPicking] = useState<null | { title: string; pick: (id: string) => void }>(null);
  const [posterOpen, setPosterOpen] = useState<string | null>(null);
  const [monthsOpen, setMonthsOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const change = (f: (l: StoreLayout) => StoreLayout) => setDraft((l) => f(l));
  const startEdit = () => {
    const l = liveLayout(shop) as StoreLayout;
    const d: StoreLayout = { ...l, rows: l.rows ?? 24, collections: layoutCollections(l).map((c) => ({ ...c, ids: [...c.ids] })), at: Date.now() };
    setDraft(d); setDraftStart(JSON.stringify(d)); setEditing(true); setOpenId(null); setQuery("");
  };
  const saveEdits = async () => {
    if (!token) return;
    setSaving(true);
    try {
      const { at: _at, ...rest } = draft;
      await saveStoreLayout(token, { ...rest, collections: (rest.collections ?? []).filter((c) => c.title.trim() && c.ids.length) });
      setEditing(false); setNote("Saved. Everyone sees the new store the next time it opens.");
    } catch (e: any) { setNote(e?.message || "That didn't save. Try again."); } finally { setSaving(false); }
  };
  const cols: DiscoverCollection[] = draft.collections ?? [];
  const setCols = (f: (cs: DiscoverCollection[]) => DiscoverCollection[]) => change((l) => ({ ...l, collections: f(l.collections ?? []) }));
  const setCol = (i: number, patch: Partial<DiscoverCollection>) => setCols((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const moveIn = <T,>(xs: T[], i: number, d: -1 | 1) => { const a = [...xs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };
  const rename = (key: string, name: string) => change((l) => { const names = { ...(l.names ?? {}) }; if (name.trim()) names[key] = name; else delete names[key]; return { ...l, names }; });
  const nameOfKey = (key: string) => view.names?.[key] ?? "";
  const toggleIn = (list: readonly string[] | undefined, id: string) => (list ?? []).includes(id) ? (list ?? []).filter((x) => x !== id) : [...(list ?? []), id];
  /** A plugin one place left or right on its shelf. */
  const nudgePoster = (p: Plugin, by: -1 | 1) => { const shelf = p.shelf || ""; const ids = live.filter((x) => x.shelf === shelf && x.tier === p.tier).map((x) => x.id); change((l) => ({ ...l, order: { ...(l.order ?? {}), [shelf]: nudge(ids, p.id, by) } })); };
  const sectionNudge = (page: string, by: -1 | 1) => change((l) => ({ ...l, sections: nudge(sectionsEd.map((x) => x.page), page, by) }));
  const pickList = live.filter((p) => isAddable(p)).map((p) => ({ id: p.id, name: p.name, tagline: p.tagline, color: p.color }));
  const isHidden = (p: Plugin) => !!(p as Plugin & { storeHidden?: boolean }).storeHidden;
  /** The buttons on a poster while editing: move it, change it, hide it. */
  const posterTools = (p: Plugin, onShelf = true) => <Tools>
    {onShelf && <><ToolBtn label={`Move ${p.name} left`} onClick={() => nudgePoster(p, -1)}><ArrowLeftEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
    <ToolBtn label={`Move ${p.name} right`} onClick={() => nudgePoster(p, 1)}><ArrowRightEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn></>}
    <ToolBtn label={`Change ${p.name}`} onClick={() => setPosterOpen(p.id)}><PencilEd className="h-4 w-4" strokeWidth={2.6} /></ToolBtn>
    <ToolBtn label={isHidden(p) ? `Show ${p.name} in the store` : `Hide ${p.name} from the store`} on={isHidden(p)} onClick={() => change((l) => ({ ...l, hidden: toggleIn(l.hidden, p.id) }))}>{isHidden(p) ? <EyeOffEd className="h-4 w-4" strokeWidth={2.6} /> : <EyeEd className="h-4 w-4" strokeWidth={2.6} />}</ToolBtn>
  </Tools>;
  const editSheets = editing && <>
    {picking && <PickPlugin all={pickList} title={picking.title} onClose={() => setPicking(null)} onPick={(p) => { picking.pick(p.id); setPicking(null); }} />}
    {posterOpen && (() => {
      const p = live.find((x) => x.id === posterOpen); const base = all.find((x) => x.id === posterOpen);
      if (!p || !base) return null;
      return <PosterSheet key={p.id} name={p.name} tagline={p.tagline} color={p.color} shelf={p.shelf} shelves={shelfChoices(p)} shelfLabel={(x) => shelfName(x, view)} hidden={isHidden(p)}
        changed={!!(view.plugins?.[p.id] || view.shelfOf?.[p.id] || view.hidden?.includes(p.id))} onClose={() => setPosterOpen(null)}
        onSave={(v) => { change((l) => {
          const plugins = { ...(l.plugins ?? {}) }, shelfOf = { ...(l.shelfOf ?? {}) };
          delete plugins[p.id]; delete shelfOf[p.id];
          let hidden = (l.hidden ?? []).filter((x) => x !== p.id);
          if (v) {
            const e = { ...(v.name.trim() && v.name.trim() !== base.name ? { name: v.name.trim() } : {}), ...(v.tagline.trim() && v.tagline.trim() !== base.tagline ? { tagline: v.tagline.trim() } : {}), ...(v.color.toLowerCase() !== base.color.toLowerCase() ? { color: v.color.toLowerCase() } : {}) };
            if (Object.keys(e).length) plugins[p.id] = e;
            if (v.shelf && v.shelf !== base.shelf) shelfOf[p.id] = v.shelf;
            if (v.hidden) hidden = [...hidden, p.id];
          }
          return { ...l, plugins, shelfOf, hidden };
        }); setPosterOpen(null); }} />;
    })()}
  </>;

  // ── Posters ──
  /** A plugin in a row to swipe. */
  const rowPoster = (p: Plugin) => <li key={p.id} className="shrink-0 snap-start"><Poster name={p.name} color={p.color} icon={iconOf(p)} onOpen={() => setOpenId(p.id)} corner={corner(p)} max={wide ? 44 : 33} className={ROW_POSTER} testId={`plugin-${p.id}`} /></li>;
  /** A plugin in a grid: its poster, then one line about it. */
  const gridPoster = (p: Plugin) => <li key={p.id} className={`relative min-w-0 ${editing && isHidden(p) ? "opacity-45" : ""}`}><Poster name={p.name} color={p.color} icon={iconOf(p)} onOpen={() => setOpenId(p.id)} corner={editing ? undefined : corner(p)} note={editing && isHidden(p) ? "Hidden" : p.tier === "premium" && page !== "premium" ? "Premium" : undefined} max={wide ? 46 : 38} className="aspect-[2/3]" testId={`plugin-${p.id}`} />
    {editing && posterTools(p, !az && !q)}
    <p className="mt-2 line-clamp-2 text-[15px] leading-snug text-[var(--st-sub)] lg:text-[17px]">{p.tagline}</p></li>;

  // ── The pages ──
  const [show, setShow] = useState<"all" | "new" | "added">("all");
  const [az, setAz] = useState(false);
  useEffect(() => { setShow("all"); }, [page]);
  const q = query.trim();
  const front = useMemo(() => storeFront(live.filter((p) => isAddable(p)), new Date().getMonth(), view), [live, view]);
  const [editLayout, setEditLayout] = useState(false);
  const seeAllOf: Record<string, string> = { games: "games", home: "shelf:Money & home", good: "shelf:Health & wellness", work: "premium", office: "premium" };

  const month = new Date().getMonth();
  /** A row on Home while editing: its name to type over, its months, and its posters with buttons to move them. */
  const editRow = (c: DiscoverCollection, i: number) => {
    const items = c.ids.map((id) => ({ id, p: findInStore<Plugin>(live, id) }));
    const st = rowStatus(live, c, month);
    return <section key={`${c.id}-${i}`} className={`rounded-3xl border-2 border-dashed border-[var(--st-line)] p-3 lg:p-5 ${st.on ? "" : "opacity-75"}`} data-testid="store-edit-row">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <EditTitle value={c.title} onChange={(v) => setCol(i, { title: v })} label="Row name" className="h-12 flex-1 text-[28px] lg:text-[36px]" />
        <ToolBtn label="Move this row up" disabled={i === 0} onClick={() => setCols((cs) => moveIn(cs, i, -1))}><ArrowUpEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
        <ToolBtn label="Move this row down" disabled={i === cols.length - 1} onClick={() => setCols((cs) => moveIn(cs, i, 1))}><ArrowDownEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
        <ToolBtn label="Months it shows" on={monthsOpen === i} onClick={() => setMonthsOpen(monthsOpen === i ? null : i)}><CalendarEd className="h-4 w-4" strokeWidth={2.6} /></ToolBtn>
        <ToolBtn label="Remove this row" onClick={() => setCols((cs) => cs.filter((_, j) => j !== i))}><TrashEd className="h-4 w-4" strokeWidth={2.6} /></ToolBtn>
      </div>
      <p className={`mb-2 text-[13.5px] font-semibold ${st.on ? "text-[#1f9d55]" : "text-[var(--st-sub)]"}`}>{st.text}</p>
      {monthsOpen === i && <div className="mb-3"><MonthPicks months={c.months} onChange={(m) => setCol(i, { months: m })} /></div>}
      <ul className={`flex snap-x gap-2.5 overflow-x-auto [scrollbar-width:none] lg:gap-3.5`}>
        {items.map(({ id, p }, k) => <li key={id} className={`relative shrink-0 ${ROW_POSTER}`}>
          {p ? <Poster name={p.name} color={p.color} icon={iconOf(p)} onOpen={() => setPosterOpen(p.id)} max={wide ? 44 : 33} className="h-full w-full" />
            : <div className="grid h-full w-full place-items-center bg-[var(--st-field)] p-3 text-center text-[13px] text-[var(--st-sub)]">{id}<br />not in this hub</div>}
          <Tools>
            <ToolBtn label="Move left" disabled={k === 0} onClick={() => setCol(i, { ids: moveIn([...c.ids], k, -1) })}><ArrowLeftEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
            <ToolBtn label="Move right" disabled={k === c.ids.length - 1} onClick={() => setCol(i, { ids: moveIn([...c.ids], k, 1) })}><ArrowRightEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
            <ToolBtn label="Take it out of this row" onClick={() => setCol(i, { ids: c.ids.filter((x) => x !== id) })}><X className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
          </Tools>
        </li>)}
        <li className={`shrink-0 ${ROW_POSTER}`}><button type="button" onClick={() => setPicking({ title: "Add to this row", pick: (id) => setCol(i, { ids: [...c.ids.filter((x) => x !== id), id].slice(0, 30) }) })}
          className={`flex h-full w-full flex-col items-center justify-center gap-2 border-2 border-dashed border-[var(--st-line)] text-[16px] font-bold text-[var(--st-text)] ${storeRing}`} data-testid="store-edit-row-add"><Plus className="h-8 w-8" strokeWidth={2.6} aria-hidden />Add a plugin</button></li>
      </ul>
    </section>;
  };

  const home = () => <div className="space-y-8 lg:space-y-14" data-testid="store-home">
    {front.hero && <div className="relative">
      <Hero name={front.hero.name} color={front.hero.color} icon={iconOf(front.hero)} line={front.hero.tagline} action={editing ? <span /> : heroAction(front.hero)} onOpen={() => (editing ? setPosterOpen(front.hero!.id) : setOpenId(front.hero!.id))} wide={wide} />
      {editing && <Tools className="right-0 top-3 lg:right-3">
        <button type="button" onClick={() => setPicking({ title: "The big poster", pick: (id) => change((l) => ({ ...l, top: id })) })} className={`inline-flex h-11 items-center gap-2 rounded-full bg-black/75 px-4 text-[15px] font-bold text-white shadow-md ${storeRing}`} data-testid="store-edit-hero"><SwapEd className="h-4 w-4" strokeWidth={2.6} aria-hidden />Change the big poster</button>
        <ToolBtn label={`Change ${front.hero.name}`} onClick={() => setPosterOpen(front.hero!.id)}><PencilEd className="h-4 w-4" strokeWidth={2.6} /></ToolBtn>
      </Tools>}
    </div>}
    {editing ? <>
      {cols.map(editRow)}
      <button type="button" onClick={() => setCols((cs) => [...cs, { id: `row-${Date.now().toString(36)}`, eyebrow: "Collection", title: "New row", blurb: "", ids: [] }])} className={grayBtn} data-testid="store-edit-add-row"><Plus className="h-5 w-5" aria-hidden />Add a row</button>
    </> : front.rows.map((r) => { const to = sectionOf(seeAllOf[r.id] ?? ""); return <PosterRow key={r.id} id={r.id} title={r.title} wide={wide} seeAll={to ? () => openPage(to.page) : undefined}>{r.items.map(rowPoster)}</PosterRow>; })}
    {creators && <MadeByPeople token={token} wide={wide} pinned={shop.pinned} onAll={() => openPage("market")} onOpen={(id) => { setMarketOpen(id); openPage("market"); }} />}
    <section aria-labelledby="sp-all" data-testid="store-all-categories">
      <h2 id="sp-all" className="store-poster-type mb-1 text-[30px] text-[var(--st-text)] lg:text-[38px]">All categories</h2>
      {editing ? <ul className="space-y-2" data-testid="store-edit-categories">{sections.map((s, i) => <li key={s.page} className={`flex items-center gap-2 ${s.hidden ? "opacity-45" : ""}`}>
        <EditTitle value={nameOfKey(s.page) || s.name} onChange={(v) => rename(s.page, v)} label={`Name of ${s.name}`} className="h-14 flex-1 text-[30px]" />
        <ToolBtn label={`Move ${s.name} up`} disabled={i === 0} onClick={() => sectionNudge(s.page, -1)}><ArrowUpEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
        <ToolBtn label={`Move ${s.name} down`} disabled={i === sections.length - 1} onClick={() => sectionNudge(s.page, 1)}><ArrowDownEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
        <ToolBtn label={s.hidden ? `Show ${s.name}` : `Hide ${s.name}`} on={s.hidden} onClick={() => change((l) => ({ ...l, hiddenSections: toggleIn(l.hiddenSections, s.page) }))}>{s.hidden ? <EyeOffEd className="h-4 w-4" strokeWidth={2.6} /> : <EyeEd className="h-4 w-4" strokeWidth={2.6} />}</ToolBtn>
        <ToolBtn label={`Open ${s.name}`} onClick={() => openPage(s.page)}><ChevronRight className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
      </li>)}</ul>
      : <ul className="lg:grid lg:grid-cols-3 lg:gap-x-14">{sections.map((s) => <li key={s.page}><button type="button" onClick={() => openPage(s.page)} className={`store-poster-type flex min-h-[54px] w-full items-center justify-between gap-3 text-left text-[38px] text-[var(--st-text)] lg:min-h-[68px] lg:text-[46px] ${storeRing}`}>
        <span className="min-w-0">{s.name}</span><span className="shrink-0 text-[26px] text-[var(--st-muted)] lg:text-[32px]">{s.count}</span></button></li>)}</ul>}
    </section>
    {creators && CREATOR_STORE_OPEN && <button type="button" onClick={() => openPage("market")} className={`flex w-full items-center justify-between gap-4 bg-[var(--st-surface)] px-5 py-5 text-left lg:px-8 ${storeRing}`} data-testid="store-sell">
      <span className="min-w-0"><span className="store-poster-type block text-[30px] text-[var(--st-text)] lg:text-[40px]">Sell your templates</span><span className="mt-1 block text-[15.5px] text-[var(--st-sub)] lg:text-[19px]">{FOUNDERS_SPECIAL ? "Founders special: no Arise fee, limited time" : `Free, or ${priceLabel(PRICE_MIN_PAID_CENTS)} to ${priceLabel(PRICE_MAX_CENTS)}, paid through Stripe`}</span></span>
      <ChevronRight className="h-7 w-7 shrink-0" strokeWidth={2.6} aria-hidden /></button>}
    {user?.isAdmin && token && !editing && <button type="button" onClick={startEdit} className={grayBtn} data-testid="store-edit-layout"><PencilEd className="h-5 w-5" aria-hidden />Edit the store</button>}
  </div>;

  const categories = () => <div data-testid="store-categories">
    <h1 className="store-poster-type mb-4 text-[52px] text-[var(--st-text)] lg:mb-7 lg:text-[92px]" data-testid="store-page-title">Categories</h1>
    <PosterGrid>{sections.map((s) => <li key={s.page} className={`relative ${s.hidden ? "opacity-45" : ""}`}>{editing && <Tools>
      <ToolBtn label={`Move ${s.name} left`} onClick={() => sectionNudge(s.page, -1)}><ArrowLeftEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
      <ToolBtn label={`Move ${s.name} right`} onClick={() => sectionNudge(s.page, 1)}><ArrowRightEd className="h-4 w-4" strokeWidth={2.8} /></ToolBtn>
      <ToolBtn label={s.hidden ? `Show ${s.name}` : `Hide ${s.name}`} on={s.hidden} onClick={() => change((l) => ({ ...l, hiddenSections: toggleIn(l.hiddenSections, s.page) }))}>{s.hidden ? <EyeOffEd className="h-4 w-4" strokeWidth={2.6} /> : <EyeEd className="h-4 w-4" strokeWidth={2.6} />}</ToolBtn>
    </Tools>}<Poster name={s.name} color={s.color} icon={s.icon} note={s.page === "market" ? "Buy and sell" : `${s.count} ${s.page === "games" ? "games" : s.page === "packs" ? "packs" : s.page === "templates" ? "templates" : s.page === "connections" ? "to connect" : s.count === "1" ? "plugin" : "plugins"}`} onOpen={() => openPage(s.page)} max={wide ? 48 : 38} className="aspect-[4/5]" testId="store-category" /></li>)}</PosterGrid>
  </div>;

  /** A page of plugins: a banner, the filters, then every poster, under its shelf's name where there are several. */
  const listing = (s: Section, groups: { title?: string; shelf?: string; items: Plugin[] }[], empty = { title: "Nothing here yet", line: "Check back soon." }) => {
    const all = groups.flatMap((g) => g.items);
    const keep = (p: Plugin) => show === "all" || (show === "added") === isInstalled(p);
    const byName = (l: Plugin[]) => (az ? [...l].sort((a, b) => a.name.localeCompare(b.name)) : l);
    const groupsNow = (az ? [{ items: byName(all) }] : groups).map((g: { title?: string; shelf?: string; items: Plugin[] }) => ({ ...g, items: g.items.filter(keep) })).filter((g) => g.items.length);
    const mine = page === "added";
    return <div className="space-y-6 lg:space-y-9" data-testid="store-listing">
      <PageBanner name={s.name} color={s.color} icon={s.icon} wide={wide} line={`${all.length} ${page === "games" ? "games" : page === "connections" ? "to connect" : all.length === 1 ? "plugin" : "plugins"}${mine ? ` in your ${HUB_NAME[hub]}` : ""}`} />
      {editing && !mine && <div className="flex flex-wrap items-center gap-2" data-testid="store-edit-category">
        <EditTitle value={nameOfKey(s.page) || s.name} onChange={(v) => rename(s.page, v)} label="This category's name" className="h-14 flex-1 text-[30px]" />
        <ToolBtn label={sectionsEd.find((x) => x.page === s.page)?.hidden ? "Show this category" : "Hide this category"} on={!!sectionsEd.find((x) => x.page === s.page)?.hidden} onClick={() => change((l) => ({ ...l, hiddenSections: toggleIn(l.hiddenSections, s.page) }))}>{sectionsEd.find((x) => x.page === s.page)?.hidden ? <EyeOffEd className="h-4 w-4" strokeWidth={2.6} /> : <EyeEd className="h-4 w-4" strokeWidth={2.6} />}</ToolBtn>
      </div>}
      {page === "premium" && <p className="max-w-3xl text-[17px] leading-snug text-[var(--st-body)] lg:text-[22px]" data-testid="premium-widgets-line"><b className="text-[var(--st-text)]">Every premium plugin comes with premium widgets</b>, for your iPhone's Home Screen and for Home in your {HUB_NAME[hub]}.</p>}
      {page !== "connections" && all.length > 1 && <FilterRow items={[...(mine ? [{ label: "My order", on: !az, go: () => setAz(false) }] : [
        { label: "All", on: show === "all", go: () => setShow("all") }, { label: "Not added", on: show === "new", go: () => setShow("new") }, { label: "Added", on: show === "added", go: () => setShow("added") }]), { label: "A to Z", on: az, go: () => setAz(mine ? true : !az) }]} />}
      {groupsNow.length ? groupsNow.map((g, i) => <section key={g.shelf ?? g.title ?? i}>{g.title && (editing && g.shelf
        ? <EditTitle value={nameOfKey(g.shelf) || g.title} onChange={(v) => rename(g.shelf!, v)} label={`Name of ${g.title}`} className="mb-3 h-14 w-full text-[32px] lg:mb-5 lg:text-[44px]" />
        : <h2 className="store-poster-type mb-3 text-[32px] text-[var(--st-text)] lg:mb-5 lg:text-[44px]" data-testid="store-group">{g.title}</h2>)}<PosterGrid testId="store-grid">{g.items.map(gridPoster)}</PosterGrid></section>)
        : <Empty title={all.length ? (show === "new" ? "You have them all" : "None added yet") : empty.title} line={all.length ? "Tap All to see everything here." : empty.line} />}
    </div>;
  };

  /** A pack: a wide poster with every plugin in it added in one tap. */
  const packCard = (t: HubTemplate) => {
    const plugins = packOf(t), have = plugins.filter((p) => isInstalled(p)).length, c = posterColors(t.color), Icon = ICONS[t.icon] ?? KIT_ICONS[t.icon] ?? Puzzle;
    return <li key={t.id} className="relative" data-testid={`template-${t.id}`}>
      <button type="button" onClick={() => setOpenTemplateId(t.id)} aria-label={`${t.name}, ${plugins.length} plugins`} className={`relative flex h-[230px] w-full flex-col justify-start overflow-hidden p-5 text-left text-white lg:h-[300px] lg:p-7 ${storeRing}`} style={{ background: c.ground, containerType: "inline-size" }}>
        <Icon aria-hidden strokeWidth={2.4} className="absolute -bottom-12 -right-10 h-[230px] w-[230px] lg:h-[310px] lg:w-[310px]" style={{ color: c.art }} />
        <span aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(to right, ${c.ground} 25%, transparent 85%)` }} />
        <span className="store-poster-type relative max-w-[80%]" style={{ fontSize: posterType(t.name, wide ? 64 : 50) }}>{t.name}</span>
        <span className="relative mt-2 line-clamp-2 max-w-[70%] text-[16px] leading-snug lg:text-[19px]">{t.tagline}</span>
      </button>
      <span className="absolute bottom-5 left-5 flex items-center gap-3 lg:bottom-7 lg:left-7">{packButton(t, plugins.length, have)}</span>
    </li>;
  };
  const packButton = (t: HubTemplate, total: number, have: number) => have === total
    ? <button type="button" onClick={() => toggleTemplate(t, false)} className={grayBtn} data-testid={`template-remove-${t.id}`}>Remove all</button>
    : <button type="button" onClick={() => toggleTemplate(t, true)} disabled={!!packBusy} aria-busy={packBusy === t.id} className={whiteBtn} data-testid={`template-add-${t.id}`}>{packBusy === t.id ? "Adding…" : <><Plus className="h-5 w-5" aria-hidden />{have ? `Add the rest (${total - have})` : `Add all ${total}`}</>}</button>;
  const packsPage = (s: Section) => {
    const jobs = templates.filter((t) => t.industry), rest = templates.filter((t) => !t.industry);
    const grid = (l: HubTemplate[]) => <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-3.5">{l.map(packCard)}</ul>;
    return <div className="space-y-6 lg:space-y-9" data-testid="store-packs"><PageBanner name={s.name} color={s.color} icon={s.icon} wide={wide} line="Everything for one part of life, added in one tap." />
      {rest.length > 0 && grid(rest)}{jobs.length > 0 && <section data-testid="plugin-bundles-by-job"><h2 className="store-poster-type mb-3 text-[32px] text-[var(--st-text)] lg:mb-5 lg:text-[44px]">By job</h2>{grid(jobs)}</section>}</div>;
  };
  const marketPage = (s: Section) => <div className="store-market space-y-6 lg:space-y-9" data-testid="store-market-page">
    <PageBanner name={s.name} color={s.color} icon={s.icon} wide={wide} line="Plugins and templates made by people like you." />
    {!CREATOR_STORE_OPEN && !creatorPreview
      ? <CreatorComingSoon isAdmin={!!user?.isAdmin} onPreview={() => setCreatorPreview(true)} />
      : <SuperBoundary name="Marketplace"><CreatorShelf key={marketOpen ?? "home"} token={token} isAdmin={!!user?.isAdmin} say={setNote} today={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} openId={marketOpen} /></SuperBoundary>}
  </div>;
  const results = () => {
    const found = searchPlugins([...live, ...connections], query);
    return <div data-testid="store-results"><h1 className="store-poster-type mb-4 text-[44px] text-[var(--st-text)] lg:mb-7 lg:text-[76px]" data-testid="plugin-results-title">{found.length ? `${found.length} ${found.length === 1 ? "result" : "results"}` : "No match"}</h1>
      {found.length ? <PosterGrid testId="store-grid">{found.map(gridPoster)}</PosterGrid> : <p className="text-[17px] text-[var(--st-sub)]" aria-live="polite">Nothing is called “{q}”. Try another word, like games, meals or money.</p>}</div>;
  };
  const body = () => {
    if (q && page !== "templates") return results();
    if (page === "home") return home();
    if (page === "categories") return categories();
    if (page === "added") return listing({ page, name: "Added", count: "", color: "#16a34a", icon: Check }, [{ items: all.filter((p) => isAddable(p) && isInstalled(p) && !isConnection(p)) }], { title: "Nothing added yet", line: "Tap the plus on any poster to add it." });
    const s = sectionOf(page);
    if (!s) return home();
    if (page === "premium") return listing(s, shelvesOf("premium").map((x) => ({ title: shelfName(x, view), shelf: x, items: premiumList.filter((p) => (ON_PREMIUM_SHELF.includes(p.id) && !view.shelfOf?.[p.id] ? "Health trackers" : p.shelf) === x) })));
    if (page === "games") return listing(s, shelvesOf("game").map((x) => ({ title: shelfName(x, view), shelf: x, items: onShelf("game", x) })));
    if (page === "history") return listing(s, [{ items: historyPlugins }]);
    if (page === "connections") return listing(s, [{ items: connections }]);
    if (page === "packs") return packsPage(s);
    if (page === "templates" && onUseTemplate) return <div className="space-y-6 lg:space-y-9" data-testid="plugin-templates"><PageBanner name={s.name} color={s.color} icon={s.icon} wide={wide} line="Tables that do the math. Pick one and it's yours to change." /><TemplateCards hub={tplHub} query={query} tone="store" onUse={onUseTemplate} /></div>;
    if (page === "market") return marketPage(s);
    return listing(s, [{ items: onShelf("mini", page.slice(6)) }]);
  };

  // ── The top of the store ──
  const [searchOn, setSearchOn] = useState(false);
  const [hubsOn, setHubsOn] = useState(false);
  const hubChoices: ("work" | "life" | "family")[] = teacher || familySpace || hub === "life" ? ["work", "life", "family"] : [here];
  const hubLong = (h: "work" | "life" | "family") => h === "family" ? "FamilyHub" : HUB_NAME[h];
  const whereName = inSpace ? inSpace.name : hubLong(here);
  const canPickHub = hubChoices.length > 1 || subKids.length > 0;
  /** Where plugins go: the hubs, then the open hub's sub-hubs, so a plugin can be added to another hub on the spot. */
  const hubMenu = <>
    <button type="button" aria-label="Close" tabIndex={-1} onClick={() => setHubsOn(false)} className="fixed inset-0 z-[1] cursor-default bg-black/50" />
    <div role="menu" aria-label={canPickHub ? "Add plugins to, and the look" : "The store's look"} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setHubsOn(false); } }} className="absolute right-0 top-[52px] z-[2] w-72 overflow-hidden bg-[var(--st-menu)] py-2 text-[var(--st-text)] shadow-[0_18px_50px_var(--st-shadow)] ring-1 ring-[var(--st-line)]" data-testid="store-hubs">
      {canPickHub && <><p className="store-poster-type px-5 pb-1 pt-2 text-[22px]">Add plugins to</p>
      {hubChoices.map((h) => <button key={h} type="button" role="menuitemradio" aria-checked={h === here} onClick={h === here ? () => setHubsOn(false) : () => switchHub(h)} data-testid={`plugin-store-hub-${h}`}
        className={`flex h-12 w-full items-center gap-3 px-5 text-left text-[17px] active:bg-[var(--st-press)] ${h === here ? "font-bold" : ""}`}><HubMark tone={h} className="h-6 w-6 shrink-0" /><span className="min-w-0 flex-1 truncate">{hubLong(h)}</span>{h === here && !subKids.length && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}</button>)}
      {subKids.length > 0 && <div className="border-t border-[var(--st-line)] pt-1" data-testid="plugin-store-subhubs">
        {[{ id: subRoot, name: `All of ${subRootName}`, href: subRootHref, color: "" }, ...subKids.map((k) => ({ id: k.id, name: k.name, href: hubHash(k.id), color: k.color }))].map((t) => { const on = t.id === subOpenId;
          return <button key={t.id} type="button" role="menuitemradio" aria-checked={on} onClick={on ? () => setHubsOn(false) : () => openStoreIn(t.href)} data-testid={`plugin-store-subhub-${t.id}`} className={`flex h-11 w-full items-center gap-3 pl-[56px] pr-5 text-left text-[16px] active:bg-[var(--st-press)] ${on ? "font-bold" : ""}`}>
            {t.color && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />}<span className="min-w-0 flex-1 truncate">{t.name}</span>{on && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}</button>; })}
      </div>}</>}
      <div className={canPickHub ? "mt-1 border-t border-[var(--st-line)] pt-1" : ""} role="group" aria-label="Look" data-testid="store-modes">
        <p className="store-poster-type px-5 pb-1 pt-2 text-[22px]">Look</p>
        {([[null, "Same as the hub", SunMoon], ["day", "Day", Sun], ["dark", "Dark", MoonMode]] as const).map(([m, label, Icon]) => { const on = modePick === m;
          return <button key={label} type="button" role="menuitemradio" aria-checked={on} onClick={() => { pickMode(m); setHubsOn(false); }} data-testid={`store-mode-${m ?? "hub"}`}
            className={`flex h-12 w-full items-center gap-3 px-5 text-left text-[17px] active:bg-[var(--st-press)] ${on ? "font-bold" : ""}`}><Icon className="h-6 w-6 shrink-0" strokeWidth={2.2} aria-hidden /><span className="min-w-0 flex-1 truncate">{label}</span>{on && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}</button>; })}
      </div>
    </div>
  </>;
  const hubButton = <span className="relative" data-testid="store-where">
    <button type="button" onClick={() => setHubsOn((o) => !o)} aria-haspopup="menu" aria-expanded={hubsOn} aria-label={`Adding to ${whereName}. ${canPickHub ? "Change hub, Day or Dark" : "Day or Dark"}`}
      className={`inline-flex h-11 items-center gap-2 rounded-full bg-[var(--st-field)] pl-2.5 text-[15px] font-semibold text-[var(--st-text)] lg:h-14 lg:pl-4 lg:text-[19px] pr-2.5 lg:pr-4 ${storeRing}`} data-testid="store-hub-btn"><HubMark tone={here} className="h-[22px] w-[22px] shrink-0 lg:h-7 lg:w-7" /><span className="max-w-[92px] truncate lg:max-w-[220px]">{whereName}</span><ChevronDown className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2.6} aria-hidden /></button>
    {hubsOn && hubMenu}</span>;
  const tabs = ([["home", "Home"], ["games", "Games"], ["premium", "Premium"], ["categories", "Categories"], ["added", "Added"]] as const).filter(([id]) => (id !== "games" || gameCount > 0) && (id !== "premium" || premiumCount > 0))
    .map(([id, label]) => ({ id, label: id === "added" && wide ? `${label} ${installedCount}` : label, on: !q && (page === id || (id === "categories" && !["home", "games", "premium", "added"].includes(page))), go: () => goTab(id) }));
  const searchBox = <label className="relative block w-full">
    <span className="sr-only">Search plugins</span><Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--st-sub)]" strokeWidth={2.4} aria-hidden />
    <input autoFocus={!wide} value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
      placeholder={page === "templates" ? "Search templates" : "Search plugins"} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      className={`h-11 w-full rounded-full border-0 pl-12 pr-12 text-[17px] font-medium outline-none lg:h-14 lg:text-[19px] ${storeRing}`} data-testid="plugin-search" />
    {(query || !wide) && <button type="button" onClick={() => { setQuery(""); if (!query) setSearchOn(false); }} aria-label={query ? "Clear search" : "Close search"} className={`absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-[var(--st-text)] ${storeRing}`} data-testid="plugin-search-clear"><X className="h-5 w-5" strokeWidth={2.4} aria-hidden /></button>}
  </label>;
  const backLabel = pages.length > 1 ? "Back" : `Back to ${hubLong(here)}`;
  const backBtn = <button ref={closeRef} type="button" onClick={() => (q ? setQuery("") : goBack())} aria-label={backLabel} title={backLabel} className={`-ml-2.5 grid h-12 w-10 shrink-0 place-items-center rounded-full text-[var(--st-text)] lg:w-12 ${storeRing}`} data-testid="plugin-store-close"><ChevronLeft className="h-8 w-8 lg:h-10 lg:w-10" strokeWidth={2.6} aria-hidden /></button>;
  /** How large the store is drawn on a computer, so it isn't huge and more fits (Dec 20, 2026). */
  const DESK_ZOOM = 0.78;
  /** A bit smaller on a phone too, so more fits on each screen (the owner, Dec 30, 2026: "zoom out a bit on the plugin store"). */
  const PHONE_ZOOM = 0.88;
  const header = wide
    ? <div className="mx-auto flex max-w-[1700px] items-center gap-x-8 px-12 pb-3 pt-4" style={{ zoom: DESK_ZOOM }} data-testid="plugin-store-bar">
        <div className="flex items-center gap-2">{backBtn}<p className="store-poster-type whitespace-nowrap text-[44px] text-[var(--st-text)]">{STORE_NAME}</p></div>
        <StoreTabs tabs={tabs} wide />
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3"><div className="min-w-[180px] max-w-[340px] flex-1">{searchBox}</div>{hubButton}</div>
      </div>
    : <div className="px-5" data-testid="plugin-store-bar">
        <div className="flex h-[54px] items-center gap-1">{searchOn || q ? <>{backBtn}{searchBox}</> : <>{backBtn}<p className="store-poster-type min-w-0 flex-1 whitespace-nowrap text-[30px] text-[var(--st-text)]">{STORE_NAME}</p>
          <button type="button" onClick={() => setSearchOn(true)} aria-label="Search plugins" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--st-text)] ${storeRing}`} data-testid="store-search-btn"><Search className="h-6 w-6" strokeWidth={2.5} aria-hidden /></button>{hubButton}</>}</div>
        <StoreTabs tabs={tabs} wide={false} />
      </div>;

  /** More posters from the same shelf, at the foot of a plugin's page. */
  const more = open ? live.filter((p) => p.id !== open.id && p.shelf === open.shelf && p.tier === open.tier && !isHidden(p)).slice(0, 12) : [];
  const running_ = running && ((kit && kitDef(running)) || (notesApp && runningNotesApp));

  // Rendered on the page itself, outside the hub, so the hub's theme can't repaint it.
  return createPortal(<div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-[80] flex flex-col bg-[var(--st-page)] text-[var(--st-text)] outline-none" data-phone-store={phoneStore ? "" : undefined}
    style={{ colorScheme: storeMode === "day" ? "light" : "dark", ...(hubMenuRight ? { left: hubMenuRight } : {}) }} role="dialog" aria-modal="true" aria-label={`Arise ${STORE_NAME} for ${HUB_NAME[hub]}`} data-testid="plugin-store" data-plugin-store data-store-mode={storeMode}>
    {/* 8px between the clock and the store's top row: in the iPhone's browser engine (WebKit) the LifeHub button's top
        met the strip behind the clock, a second tone across it (the iPhone screen check, Jan 2, 2027). */}
    <header className="relative z-10 shrink-0 bg-[var(--st-page)] pt-[calc(var(--sat,env(safe-area-inset-top,0px))+8px)]"><div style={wide ? undefined : { zoom: PHONE_ZOOM }}>{header}</div></header>
    <main ref={listRef} className="min-h-0 flex-1 bg-[var(--st-page)] overflow-y-auto overflow-x-hidden overscroll-contain [-webkit-overflow-scrolling:touch]" style={{ zoom: wide ? DESK_ZOOM : PHONE_ZOOM }}>
      <div className={wide ? `mx-auto max-w-[1700px] px-12 pt-4 ${editing ? "pb-48" : "pb-20"}` : `px-5 pt-5 ${editing ? "pb-[calc(env(safe-area-inset-bottom,0px)+16rem)]" : "pb-[calc(env(safe-area-inset-bottom,0px)+7rem)]"}`}>{body()}</div>
    </main>

    {editLayout && token && <StoreLayoutEditor token={token} layout={view} all={live.map((p) => ({ id: p.id, name: p.name, tagline: p.tagline }))} onClose={() => setEditLayout(false)} onSaved={() => setEditing(false)} say={setNote} />}
    {editSheets}
    {editing && !open && <EditBar busy={saving} rows={draft.rows ?? 24} setRows={(n) => change((l) => ({ ...l, rows: n }))} changed={JSON.stringify(draft) !== draftStart}
      onCancel={() => { setEditing(false); setNote("Nothing was changed."); }} onReset={() => { const d: StoreLayout = { rows: 24, collections: layoutCollections({}).map((c) => ({ ...c, ids: [...c.ids] })), at: Date.now() }; setDraft(d); setNote("Back to the built-in layout. Save for everyone to keep it."); }}
      onSave={() => void saveEdits()} onList={() => setEditLayout(true)} />}

    {/* A plugin being used keeps the hub's own colors, day or night: it isn't part of the store's look. */}
    {running_ && <div className="fixed inset-0 z-[87] flex flex-col bg-[var(--s-bg)] text-[var(--s-text)]" style={vars} role="dialog" aria-modal="true" aria-label={kitDef(running)?.name || runningNotesApp?.name} data-testid="kit-running">
      <div className="shrink-0 border-b border-[var(--s-line)] bg-[var(--s-surface)] pt-[var(--sat,env(safe-area-inset-top,0px))]"><div className="mx-auto flex h-14 max-w-[1100px] items-center gap-2 px-3 sm:px-6">
        <button type="button" onClick={() => setRunning(null)} aria-label={`Back to the ${STORE_NAME}`} className="-ml-1 inline-flex h-11 items-center gap-0.5 rounded-full pl-1 pr-3 text-[17px] font-semibold text-[var(--s-accent-text)] hover:bg-[var(--s-raised)] active:opacity-60" data-testid="kit-back"><ChevronLeft className="h-7 w-7 shrink-0" strokeWidth={2.2} aria-hidden />{STORE_NAME}</button>
        <span className="ml-auto text-xs font-bold uppercase tracking-[.14em] text-[var(--s-faint)]">{HUB_NAME[hub]} app</span>
      </div></div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"><div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
        {kit && kitDef(running) && <KitPlugin key={running} def={kitDef(running)!} records={kit.records} setRecords={kit.setRecords} today={kit.today} makeId={kit.makeId} say={setNote} />}
        {notesApp && runningNotesApp && <NotesKitApp key={running} name={runningNotesApp.name} blurb={runningNotesApp.description} notes={notesApp.notes[running] ?? []} setNotes={(update) => notesApp.setNotes(running, update)} makeId={notesApp.makeId} say={setNote} />}
      </div></div>
    </div>}
    {note && <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(var(--sat,env(safe-area-inset-top,0px))+.75rem)] z-[90] flex justify-center px-4"><p className="max-w-md store-primary px-5 py-3.5 text-[15.5px] font-semibold shadow-xl">{note}</p></div>}

    {open && <PosterPage key={open.id} name={open.name} color={open.color} icon={iconOf(open)} wide={wide} line={open.tagline} onClose={() => setOpenId(null)} actions={actions(open)} testId="plugin-detail" actionsTestId="plugin-detail-actions"
      kicker={<span data-testid="plugin-detail-kind">{open.tier ? TIER_NAME[open.tier].replace(/s$/, "") : "Connection"}{open.shelf ? `, in ${shelfName(open.shelf, view)}` : ""}{open.recommendedFor ? `. Made for ${HUB_NAME[open.recommendedFor]}, works here too` : ""}</span>}>
      {sharedBy && open.id === initialOpen && <p role="note" className="bg-[var(--st-menu)] px-5 py-4 text-[16px] leading-snug lg:text-[20px]" data-testid="plugin-detail-shared">
        <b>{sharedBy}</b> shared {open.name} with you. {isInstalled(open)
          ? <>It's already in your {HUB_NAME[hub]}. Open Linked profiles to see what {sharedBy} shared.</>
          : <>You don't have it yet, so we brought you here to add it. Add {open.name} to your {HUB_NAME[hub]}, then open Linked profiles to see their data.</>}</p>}
      <p className="text-[17px] leading-relaxed text-[var(--st-body)] lg:text-[22px]">{isNativeApp() ? nativeBlurb(open.description) : open.description}</p>
      {open.features.length > 0 && <Part title="What you get"><Lines items={open.features} /></Part>}
      {open.tier === "premium" && !open.retired && <Part title="Premium widgets included" testId="plugin-widget"><p className="text-[17px] leading-relaxed text-[var(--st-body)] lg:text-[22px]">{open.name} comes with its own widget. On your iPhone, touch and hold the Home Screen, tap Edit, then Add Widget. In your {HUB_NAME[hub]}, add it from Widgets on Home.</p></Part>}
      <Part title="Look inside"><PluginShots plugin={open} icon={(() => { const I = ICONS[open.icon] ?? KIT_ICONS[open.icon] ?? Puzzle; return <I strokeWidth={2.2} />; })()} /></Part>
      {open.target.kind === "connection" && open.steps && <Part title="How to set it up" testId="plugin-setup-steps"><Lines numbered items={(isNativeApp() && open.appSteps) || open.steps} />
        {open.needsNote && <p className="mt-3 text-[15px] text-[var(--st-sub)] lg:text-[19px]">{(isNativeApp() && open.appNote) || open.needsNote}</p>}
        {(() => { const need = connectionNeeds(open); return need && !isInstalled(need) ? <p className="mt-3 text-[15px] text-[var(--st-sub)] lg:text-[19px]">This connects inside {need.name}. Add {need.name} first, then start setup.</p> : null; })()}</Part>}
      {open.retired && <p className="text-[15px] leading-snug text-[var(--st-sub)] lg:text-[19px]" data-testid="plugin-retired-note">No longer offered: each of its tools is now its own Mini plugin. You can keep it, or remove it and add just the tools you use.</p>}
      {isAddable(open) && isInstalled(open) && <p className="text-[15px] leading-snug text-[var(--st-sub)] lg:text-[19px]">Removing it only hides it from your menu. Everything in it is kept, and adding it back brings it all back.</p>}
      {open.target.kind === "app" && <p className="text-[15px] leading-snug text-[var(--st-sub)] lg:text-[19px]">A paid Arise add-on with its own page. {apps && !apps[open.target.app] ? "Your plans page shows the free trial and prices." : "It's included for you."}</p>}
      {more.length > 1 && <PosterRow id="more" title={`More in ${shelfName(open.shelf || "", view)}`} wide={wide}>{more.map(rowPoster)}</PosterRow>}
    </PosterPage>}

    {openTemplate && !open && (() => {
      const plugins = packOf(openTemplate), have = plugins.filter((p) => isInstalled(p)).length;
      return <PosterPage name={openTemplate.name} color={openTemplate.color} icon={ICONS[openTemplate.icon] ?? KIT_ICONS[openTemplate.icon] ?? Puzzle} wide={wide} line={openTemplate.tagline} kicker={`Pack of ${plugins.length} plugins, made by Arise${have ? `. You have ${have}` : ""}`} onClose={() => setOpenTemplateId(null)} actions={packButton(openTemplate, plugins.length, have)} testId="template-detail">
        <p className="text-[17px] leading-relaxed text-[var(--st-body)] lg:text-[22px]">{openTemplate.description}</p>
        <Part title="In this pack"><PosterGrid>{plugins.map(gridPoster)}</PosterGrid></Part>
        <p className="text-[15px] leading-snug text-[var(--st-sub)] lg:text-[19px]">Each one is a normal plugin: remove any you don't want. Remove all only hides them; nothing in them is deleted.</p>
      </PosterPage>;
    })()}
  </div>, document.body);
}
