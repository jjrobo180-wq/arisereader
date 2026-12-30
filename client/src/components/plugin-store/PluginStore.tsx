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
import { Fragment, Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Clapperboard as ClapperboardTile, Hammer as HammerTile, Users as UsersTile, Swords as SwordsTile, Disc3 as Disc3Tile, CircleCheckBig as CheckinTile } from "lucide-react";
import CreatorShelf, { CreatorComingSoon } from "./CreatorShelf";
import MadeByPeople from "./MadeByPeople";
import MarketPromo from "./MarketPromo";
import { CREATOR_STORE_OPEN, FOUNDERS_SPECIAL, PRICE_MAX_CENTS, PRICE_MIN_PAID_CENTS, priceLabel } from "@shared/creatorStore";
import { collectionTone, discoverCollections, discoverRows, findInStore, frontTop, posterFront } from "@shared/storeDiscover";
import StorePosters from "./StorePosters";
import StoreFronts, { type FrontSection } from "./StoreFronts";
import { FRONT_LOOKS, frontTheme, isFront, lookOf, type StoreFront } from "./frontLooks";
import { layoutCollections } from "@shared/storeLayout";
import { useStoreLayout } from "@/lib/storeLayout";
import StoreLayoutEditor from "./StoreLayoutEditor";
import { MINI_OPEN_EVENT, takePendingMini, useMiniApps } from "@/lib/miniApps";
import { webPluginAsPlugin, webPluginId } from "@shared/pluginStore";
import { SuperBoundary } from "@/components/super-apps/SuperBoundary";
import { Rocket, ShieldAlert, MessagesSquare, FileCheck, Lightbulb as LightbulbCoach, Podcast as PodcastTile3, BadgeCheck as BadgeCheckTile4, AudioLines as AudioLinesTile } from "lucide-react";
import { LayoutGrid, PanelLeft, Gamepad2 as Gamepad2Tile } from "lucide-react";
import { Tag as TagStrip, ChevronRight as ChevronRightStrip } from "lucide-react";
import { ARCADE_NAME, GAME_SHELVES, GAMES_GROUP } from "@shared/arcade/hubArcade";
/** Arise Arcade's games (Dec 15, 2026), loaded when the section opens: their cover art is heavy. */
const ArcadeShelf = lazy(() => import("@/components/arcade-hub/ArcadeShelf"));
import { Music as MusicTile5, Radio as RadioTile5 } from "lucide-react";
import { Images as ImagesTile, Camera as CameraTile } from "lucide-react";
import { ClipboardList as ClipboardListTile7, FileStack as FileStackTile7, ScanLine as ScanLineTile7, BookMarked as BookMarkedTile7, CalendarCheck as CalendarCheckTile7, CigaretteOff as CigaretteOffTile7 } from "lucide-react";
import { BookCopy as BookCopyTile, FileClock as FileClockTile, FileText as FileTextTile, Presentation as PresentationTile, Palette as PaletteTile, QrCode as QrCodeTile, Table as TableTile, Contact as ContactTile } from "lucide-react";
import {
  Apple, ArrowUpRight, BellRing, BookOpenCheck, Briefcase, Calculator, CalendarDays, CalendarPlus, CalendarRange, Check, CheckSquare, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardCheck, Clock, Droplets, Forward, GraduationCap, Handshake, HeartPulse, History, Hourglass, Landmark, Mail, MessageCircle, Newspaper, NotebookPen, Pill, Plane,
  Plus, Puzzle, Quote, Search, ShoppingBag, ShoppingCart, Smile, SmilePlus, Sparkles, StickyNote, Sun, Target, Timer, TrendingUp, Users, Vote, Wallet, Wind, X, Shuffle, HeartHandshake, BookOpenText, Link2, Trophy, FileSignature, type LucideIcon,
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
/** How the store looks on a computer: "today" (prototype 1) or "sidebar" (prototype 2). Kept on the device. */
export type StoreLayout = "today" | "sidebar";
export const LAYOUT_KEY = "arise-store-layout";
/** The store's front page, while the owner tries several (frontLooks.ts). Kept on the device. */
export const FRONT_KEY = "arise-store-front";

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

function Tile({ p, size = "md" }: { p: Plugin; size?: "md" | "lg" | "xl" }) {
  const Icon = ICONS[p.icon] ?? KIT_ICONS[p.icon] ?? Puzzle;
  const box = size === "xl" ? "h-20 w-20 rounded-[1.35rem]" : size === "lg" ? "h-16 w-16 rounded-[1.1rem]" : "h-14 w-14 rounded-[0.95rem] lg:h-11 lg:w-11 lg:rounded-[0.8rem]";
  return <span
    className={`relative flex shrink-0 items-center justify-center text-white ${box}`}
    style={{
      background: `linear-gradient(160deg, ${mix(p.color, "#ffffff", 0.16)}, ${p.color} 60%, ${mix(p.color, "#000000", 0.12)})`,
      boxShadow: `inset 0 0 0 0.5px rgba(0,0,0,.08), inset 0 1px 0 rgba(255,255,255,.25)`,
    }}
    aria-hidden
  >
    <Icon className={`relative ${size === "xl" ? "h-10 w-10" : size === "lg" ? "h-8 w-8" : "h-7 w-7 lg:h-[22px] lg:w-[22px]"}`} strokeWidth={1.9} />
  </span>;
}

/** How many apps a shelf shows before "See all". */
const PER_CATEGORY = 6;
const TIER_NAME: Record<PluginTier, string> = { premium: "Premium plugins", mini: "Mini plugins", game: "Games" };
const TIER_BLURB: Record<PluginTier, string> = {
  premium: "Full apps of their own: documents, spreadsheets, files, Cooked, Podster and more.",
  mini: "Small tools that each do one job, like a grade calculator, gift dates or a chore chart.",
  game: "Board, card, word and brain games, each its own plugin. Play the computer or someone you know.",
};

/** Discover's top card (Dec 28, 2026). */
const DISCOVER_TOP = "life-fit-workouts";
/** Free plugins listed on the Premium shelf too. */
const ON_PREMIUM_SHELF = ["life-fit-workouts"];

export default function PluginStore({ hub, teacher, teacherApps, arise, isInstalled, onToggle, onOpen, onClose, kit, notesApp, night: hubNight = false, accent, initialOpen, sharedBy, initialSection, familySpace = false, onUseTemplate, onHome }: PluginStoreProps & { /** Opened from FamilyHub (which uses LifeHub's plugins). */ familySpace?: boolean }) {
  const { token, user } = useAuth();
  // Where new users stop (shared/userSteps.ts): they found the Plugin Store.
  useEffect(() => { trackStep(user?.id, "store"); }, [user?.id]);
  /** "Marketplace": plugins others make and sell. Everyone but students (server/creatorStore.ts). */
  /** Admins can open Marketplace before it opens to everyone (shared/creatorStore.ts CREATOR_STORE_OPEN). */
  const [creatorPreview, setCreatorPreview] = useState(false);
  /** A Plugin Maker plugin picked in "Made with Plugin Maker": the Marketplace opens on its page. */
  const [marketOpen, setMarketOpen] = useState<string | undefined>(undefined);
  const creators = !!token && !!user && user.role !== "student";
  /** The store's front page (frontLooks.ts): the owner is trying eleven before choosing (Dec 29, 2026), so a switch at the
   *  top changes it for everyone, kept on the device. */
  const [front, setFront] = useState<StoreFront>(() => { try { const v = localStorage.getItem(FRONT_KEY); return isFront(v) ? v : "cards"; } catch { return "cards"; } });
  const pickFront = (f: StoreFront) => { setFront(f); try { localStorage.setItem(FRONT_KEY, f); } catch { /* not kept */ } };
  /** A look wears its own colors all the way through the store; a dark one is dark by day too. */
  const theme = frontTheme(front, hubNight);
  const night = theme ? theme.dark : hubNight;
  const pal = useMemo(() => storePalette(hub, night, accent), [hub, night, accent]);
  const themeVars: Record<string, string> = theme ? { "--f-bg": theme.bg, "--f-surface": theme.surface, "--f-raised": theme.raised, "--f-line": theme.line, "--f-text": theme.text, "--f-sub": theme.sub, "--f-font": `${lookOf(front).font ? `'Store ${lookOf(front).font}', ` : ""}'Barlow', Arial, sans-serif` } : {};
  const vars = {
    "--s-bg": pal.bg, "--s-surface": pal.surface, "--s-raised": pal.raised, "--s-line": pal.line, "--s-text": pal.text, "--s-sub": pal.sub, "--s-faint": pal.faint,
    "--s-chip-on": pal.chipOn, "--s-chip-on-text": pal.chipOnText, "--s-accent": pal.accent, "--s-on-accent": pal.onAccent, "--s-accent-soft": pal.accentSoft, "--s-accent-text": pal.accentText,
    colorScheme: night ? "dark" : "light",
    ...themeVars,
  } as CSSProperties;
  const [view, setView] = useState<"discover" | "installed" | "templates" | "creators">(initialSection === "market" ? "creators" : "discover");
  const [category, setCategory] = useState<string | null>(null);
  /** Premium plugins, Mini plugins, or both. */
  const [tier, setTier] = useState<"all" | PluginTier>("all");
  /** Templates (Notion-style tables with formulas), the gallery's third kind (Dec 1, 2026). */
  const [tplOn, setTplOn] = useState(initialSection === "templates");
  /** Connections: Google, calendars, email, Apple (Dec 2, 2026), in their own tab, not among the plugins. */
  const [connOn, setConnOn] = useState(initialSection === "connections");
  /** Arise Arcade (Dec 15, 2026): the games, in a section of their own like Templates and Connections. */
  const [arcOn, setArcOn] = useState(initialSection === "arcade");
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
  /** What's on offer: everything but the retired plugins. */
  const live = useMemo(() => all.filter((p) => !p.retired && !isConnection(p)), [all]);
  /** Arise Arcade's games, each its own plugin (Dec 16, 2026): the store's Arcade section. */
  const gamePlugins = useMemo(() => live.filter((p) => p.tier === "game"), [live]);
  const gameCount = gamePlugins.length;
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
  /** Closes the store; when its history step is on top, through Back, so the step goes too. */
  const close = () => { if (ownStepOnTop()) inAppBack(); else onCloseRef.current(); };
  // On a phone the bottom bar stays over the store: Home, Tasks or a plugin picked from the Plugins menu closes it.
  useEffect(() => { const f = () => onCloseRef.current(); window.addEventListener(CLOSE_STORE_EVENT, f); return () => window.removeEventListener(CLOSE_STORE_EVENT, f); }, []);
  const goBack = () => { if (runningRef.current) setRunning(null); else if (openIdRef.current) setOpenId(null); else if (openTemplateIdRef.current) setOpenTemplateId(null); else close(); };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try { window.history.pushState({ ...(window.history.state ?? {}), ariseStore: id }, ""); step.current = id; } catch { /* Back leaves the hub, as before */ }
    const onPop = (e: PopStateEvent) => {
      if (isHubSwitch()) return; // going to another hub, not Back: stay open until that hub draws its own store
      const id = step.current;
      if (!id || (e.state as { ariseStore?: string } | null)?.ariseStore === id) return; // a step taken after the store's went, not the store's
      const layer = !!(runningRef.current || openIdRef.current || openTemplateIdRef.current);
      if (runningRef.current) setRunning(null); else if (openIdRef.current) setOpenId(null); else if (openTemplateIdRef.current) setOpenTemplateId(null); else { step.current = null; onCloseRef.current(); }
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
  // Changing what's shown starts the list at the top.
  useEffect(() => { listRef.current?.scrollTo({ top: 0 }); }, [view, category, tier]);

  const shown = useMemo(() => {
    let list = searchPlugins(view === "installed" ? all : live, query);
    if (view === "installed") list = list.filter((p) => isAddable(p) && isInstalled(p) && !isConnection(p));
    if (tier !== "all") list = list.filter((p) => p.tier === tier);
    if (category) list = list.filter((p) => p.shelf === category);
    return list;
  }, [all, live, query, view, tier, category, isInstalled]);

  const installedCount = all.filter((p) => isAddable(p) && isInstalled(p) && !isConnection(p)).length;
  const browsing = view === "discover" && !category && !query.trim();
  // The Plugin of the day: a featured one not added yet, worked out once when the store opens, so it
  // never changes the moment it's added.
  const [spotlight] = useState(() => live.filter((p) => p.featured).map((p, i) => ({ p, i, on: isAddable(p) && isInstalled(p) ? 1 : 0 }))
    .sort((a, b) => a.on - b.on || a.i - b.i)[0]?.p);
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

  const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--s-bg)]";
  /** A card with an Add button inside it: the card opens the details with a click, and its name is the button for
   *  keyboards and screen readers. (A card that was itself a button held the Add button inside it, so a screen reader
   *  read the whole card as "Add …" and the two could not be told apart.) */
  const openName = (id: string, name: string, className: string) =>
    <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(id); }} className={`${className} min-w-0 max-w-full rounded-md text-left ${ring}`}>{name}</button>;
  const solid = "bg-[var(--s-accent)] text-[var(--s-on-accent)] shadow-[0_4px_12px_-4px_var(--s-accent)]";
  const solidBtn = solid;
  const soft = "bg-[var(--s-accent-soft)] text-[var(--s-accent-text)]";
  const quiet = "bg-[var(--s-raised)] text-[var(--s-text)]";
  const quietBtn = quiet;
  /** The row button, like the App Store's Get: a soft pill in the hub's colour, never a loud block. */
  const getPill = "bg-[var(--s-raised)] text-[var(--s-accent-text)]";

  /** The button on a row or the detail sheet. Row buttons keep one width, so Add → Added moves nothing. */
  const action = (p: Plugin, big?: boolean, onColor?: boolean) => {
    const size = big ? "min-h-12 px-5 text-[15px]" : "h-8 w-[4.75rem] px-2 text-[13px]";
    const base = `inline-flex shrink-0 items-center justify-center gap-1 rounded-full font-bold transition-all active:scale-[.96] active:opacity-80 ${ring} ${size}`;
    const t = p.target;
    // On a coloured card (the Plugin of the day) every button is white with dark words, like the App Store's.
    const solid = onColor ? "bg-white text-[#111111] shadow-[0_6px_16px_-8px_rgba(0,0,0,.45)]" : solidBtn;
    const quiet = onColor ? "bg-white/20 text-white" : quietBtn;
    if (t.kind === "app") {
      const has = apps?.[t.app] ?? true;
      return has
        ? <a href={t.href} className={`${base} ${quiet}`} onClick={(e) => e.stopPropagation()}>Open{big && <ArrowUpRight className="h-4 w-4" />}</a>
        : <a href={appHref("/billing")} className={`${base} ${solid}`} onClick={(e) => e.stopPropagation()}>{big ? "See plans" : "Plans"}</a>;
    }
    if (t.kind === "connection") {
      const need = connectionNeeds(p);
      if (need && !isInstalled(need)) {
        return <button type="button" className={`${base} ${solid} ${big ? "" : "!w-auto max-w-[9rem]"}`} onClick={(e) => { e.stopPropagation(); toggle(need, true); }}><Plus className="h-4 w-4 shrink-0" /><span className="truncate">Add {need.name}</span></button>;
      }
      // Set up explains the steps first; the popup's own button then goes to the place to do them.
      if (big) return <button type="button" className={`${base} ${solid}`} onClick={(e) => { e.stopPropagation(); onOpen(p); if (p.anchor) goToSetup(p.anchor); }} data-testid="plugin-start-setup">Start setup <ArrowUpRight className="h-4 w-4" /></button>;
      return <button type="button" className={`${base} ${quiet}`} onClick={(e) => { e.stopPropagation(); setOpenId(p.id); }} data-testid={`plugin-setup-${p.id}`}>Set up</button>;
    }
    const on = isInstalled(p);
    return on
      ? <button type="button" className={`${base} ${big ? quiet : soft}`} onClick={(e) => { e.stopPropagation(); if (big) toggle(p, false); else setOpenId(p.id); }} aria-label={big ? `Remove ${p.name}` : `${p.name} is added. Open details`} data-testid={`plugin-added-${p.id}`}>
          {big ? "Remove" : <><Check className="h-3.5 w-3.5" strokeWidth={3} />Added</>}
        </button>
      : <button type="button" className={`${base} ${big ? solid : getPill}`} onClick={(e) => { e.stopPropagation(); toggle(p, true); }} data-testid={`plugin-add-${p.id}`}>{big && <Plus className="h-4 w-4" />}Add</button>;
  };

  /** A template's icon-and-colour badge, same look as a plugin's Tile. */
  const templateTile = (t: HubTemplate) => {
    const Icon = ICONS[t.icon] ?? KIT_ICONS[t.icon] ?? Puzzle;
    return <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-[1rem] text-white"
      style={{ background: `linear-gradient(150deg, ${mix(t.color, "#ffffff", 0.22)}, ${t.color} 55%, ${mix(t.color, "#000000", 0.18)})`, boxShadow: `0 1px 2px rgba(0,0,0,.18), 0 6px 14px -6px ${t.color}99, inset 0 1px 0 rgba(255,255,255,.35)` }} aria-hidden>
      <span className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-b from-white/25 via-transparent to-transparent" />
      <Icon className="relative h-6 w-6 drop-shadow-sm" strokeWidth={2.1} />
    </span>;
  };

  /** A hub template as a card: its apps, how many are already added, and one button to add (or remove) them all. */
  const templateCard = (t: HubTemplate) => {
    const plugins = packOf(t);
    const have = plugins.filter((p) => isInstalled(p)).length;
    const everyOne = have === plugins.length;
    return <div role="button" tabIndex={0} onClick={() => setOpenTemplateId(t.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenTemplateId(t.id); } }}
      className={`group flex h-full min-w-0 cursor-pointer flex-col gap-3 rounded-[1.4rem] border border-[var(--s-line)] bg-[var(--s-surface)] p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,.04)] transition-all hover:-translate-y-0.5 hover:border-[var(--s-accent)]/30 hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,.35)] ${ring}`}
      data-testid={`template-${t.id}`}>
      <div className="flex items-start gap-3">
        {templateTile(t)}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold leading-tight text-[var(--s-text)]">{t.name}</span>
          <span className="mt-0.5 line-clamp-2 break-words text-[13px] leading-snug text-[var(--s-sub)]">{t.tagline}</span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--s-faint)]">{have} of {plugins.length} added</span>
        {everyOne
          ? <button type="button" className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-3.5 text-[13px] font-bold transition-all active:scale-[.96] ${quiet} ${ring}`} onClick={(e) => { e.stopPropagation(); toggleTemplate(t, false); }} data-testid={`template-remove-${t.id}`}>Remove all</button>
          : <button type="button" className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-3.5 text-[13px] font-bold transition-all active:scale-[.96] ${solid} ${ring}`} onClick={(e) => { e.stopPropagation(); toggleTemplate(t, true); }} disabled={!!packBusy} aria-busy={packBusy === t.id} data-testid={`template-add-${t.id}`}>{packBusy === t.id ? "Adding…" : <><Plus className="h-4 w-4" />{have ? "Add the rest" : "Add all"}</>}</button>}
      </div>
    </div>;
  };

  /** One app as a row, like the App Store: icon, name, one line about it, and the button on the right.
   *  The whole row opens its details. A hairline under the words (not the icon) separates rows. */
  const row = (p: Plugin) => rowOf(p, false);
  /** `badge`: say Premium beside the name, for lists that mix free and Premium plugins. */
  const rowOf = (p: Plugin, badge: boolean) => (
    <li key={p.id} className="group/li min-w-0">
      <div onClick={() => setOpenId(p.id)}
        className="group flex min-w-0 cursor-pointer items-center gap-3.5 rounded-2xl py-2 text-left transition-colors active:bg-[var(--s-raised)]"
        data-testid={`plugin-${p.id}`}>
        <Tile p={p} />
        <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-[var(--s-line)] py-1.5 group-last/li:border-transparent">
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
              {openName(p.id, p.name, "min-w-0 break-words text-[16px] font-semibold leading-tight text-[var(--s-text)] lg:text-[15px]")}
              {p.tier === "premium" && (badge || (tier === "all" && !browsing)) && <span className="shrink-0 rounded-md bg-[var(--s-accent-soft)] px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[var(--s-accent-text)]" data-testid="plugin-premium-badge">Premium</span>}
              {p.recommendedFor && <span title={`Recommended for Arise ${HUB_NAME[p.recommendedFor]}`} className="shrink-0 rounded-md bg-[var(--s-raised)] px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[var(--s-faint)]">{HUB_NAME[p.recommendedFor]}</span>}
            </span>
            <span className="mt-0.5 line-clamp-2 break-words text-[13px] leading-snug text-[var(--s-sub)]">{p.tagline}</span>
          </span>
          {action(p)}
        </span>
      </div>
    </li>
  );
  /** Rows fill the width evenly: one column on a phone, two on a tablet, three on a computer. */
  const rows = (list: Plugin[]) => <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{list.map(row)}</ul>;

  /** The Plugin of the day: a wide card in the app's own colour. The label, icon, words and button all
   *  share one left edge, and the card's height comes from its padding, so nothing is ever clipped. */
  const spotlightCard = (p: Plugin) => {
    const deep = mix(p.color, "#000000", 0.42);
    return <div onClick={() => setOpenId(p.id)}
      className="group relative flex w-full cursor-pointer flex-col overflow-hidden rounded-[1.5rem] p-5 text-left text-white shadow-[0_18px_40px_-24px_rgba(0,0,0,.55)] sm:p-7"
      style={{ background: `linear-gradient(145deg, ${mix(p.color, "#ffffff", 0.12)}, ${p.color} 45%, ${deep})` }}
      data-testid="plugin-spotlight">
      <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <span className="relative text-[11px] font-bold uppercase tracking-[.14em] text-white/75">Plugin of the day</span>
      <span className="relative mt-4 flex items-center gap-4">
        <span className="rounded-[1.5rem] bg-white/15 p-1 shadow-[0_10px_24px_-12px_rgba(0,0,0,.5)]"><Tile p={p} size="xl" /></span>
        <span className="min-w-0 flex-1">
          {openName(p.id, p.name, "line-clamp-2 block text-[22px] font-bold leading-tight tracking-tight sm:text-[28px]")}
          <span className="mt-1 line-clamp-2 block text-[15px] leading-snug text-white/85">{p.tagline}</span>
        </span>
      </span>
      <span className="relative mt-5 flex" onClick={(e) => e.stopPropagation()}>{action(p, true, true)}</span>
    </div>;
  };

  /** A featured app as a card in the side-scrolling rail: same height, same edges, button on the same line. */
  const railCard = (p: Plugin) => (
    <div key={p.id} onClick={() => setOpenId(p.id)}
      className={`group relative flex h-full w-[10.5rem] shrink-0 cursor-pointer snap-start flex-col overflow-hidden rounded-[1.35rem] bg-[var(--s-surface)] p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,.05),0_10px_24px_-16px_rgba(0,0,0,.35)] ring-1 ring-[var(--s-line)] transition-transform active:scale-[.98] sm:w-[11.5rem] ${ring}`}
      data-testid={`plugin-rail-${p.id}`}>
      <span className="pointer-events-none absolute inset-x-0 top-0 h-[3.4rem]" style={{ background: `linear-gradient(135deg, ${mix(p.color, "#ffffff", 0.55)}, ${mix(p.color, "#ffffff", 0.78)})` }} aria-hidden />
      <span className="relative"><Tile p={p} /></span>
      <span className="mt-3 block">{openName(p.id, p.name, "block truncate text-[15px] font-semibold leading-tight text-[var(--s-text)]")}</span>
      <span className="mt-1 line-clamp-2 min-h-[2.5em] text-[12.5px] leading-snug text-[var(--s-sub)]">{p.tagline}</span>
      <span className="mt-3" onClick={(e) => e.stopPropagation()}>{action(p)}</span>
    </div>
  );
  /** Scrolls sideways edge to edge on a phone; its first card lines up with everything above it. */
  const posterRail = (list: Plugin[]) => <ul className="-mx-5 flex items-stretch gap-3 overflow-x-auto overscroll-x-contain px-5 pb-2 pt-1 [scroll-padding-inline:1.25rem] [scrollbar-width:none] snap-x snap-mandatory sm:-mx-8 sm:px-8 sm:[scroll-padding-inline:2rem] lg:mx-0 lg:px-0 lg:[scroll-padding-inline:0] [&::-webkit-scrollbar]:hidden">
    {list.map((p) => <li key={p.id} className="flex shrink-0">{railCard(p)}</li>)}
  </ul>;

  /** The shelves for a tier that have something on them, in order. */
  const shelvesOf = (t: PluginTier) => (t === "premium" ? PREMIUM_SHELVES : t === "game" ? GAME_SHELVES : MINI_SHELVES[hub]).filter((s) => live.some((p) => p.tier === t && p.shelf === s));
  const chipShelves = tier === "all" ? [] : shelvesOf(tier);
  const pickTier = (t: "all" | PluginTier) => { setTier(t); setCategory(null); setView("discover"); setTplOn(false); setConnOn(false); setArcOn(false); };
  /** One shelf: its name, the first few (or all) of its apps, and See all. */
  const shelf = (t: PluginTier, s: string, limit = PER_CATEGORY) => {
    const inShelf = live.filter((p) => p.tier === t && p.shelf === s);
    return <section key={`${t}-${s}`} aria-labelledby={`ps-${t}-${s}`} className="border-t border-[var(--s-line)] pt-5" data-testid="plugin-shelf" data-tier={t}>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 id={`ps-${t}-${s}`} className={`min-w-0 truncate ${heading}`}>{s}<span className="ml-2 text-[15px] font-medium text-[var(--s-faint)]">{inShelf.length}</span></h2>
        {inShelf.length > (limit === PER_CATEGORY ? 12 : limit) && <button type="button" onClick={() => { setTier(t); setView("discover"); setCategory(s); }} className={`-mr-2 inline-flex h-9 shrink-0 items-center rounded-full px-2 text-[15px] font-medium text-[var(--s-accent-text)] ${ring}`}>See all</button>}
      </div>
      {limit === PER_CATEGORY ? pagedRows(inShelf.slice(0, 12)) : rows(inShelf.slice(0, limit))}
    </section>;
  };
  /** A tier's heading: its name, how many, one line on what's in it, and See all. */
  const tierHead = (t: PluginTier, more: boolean) => <div className="flex items-end justify-between gap-3" data-testid={`plugin-tier-${t}`}>
    <div className="min-w-0">
      <h2 className="text-[26px] font-bold leading-tight tracking-[-.015em] text-[var(--s-text)] lg:text-[21px]">{TIER_NAME[t]}<span className="ml-2 text-[15px] font-medium text-[var(--s-faint)]">{t === "premium" ? premiumCount : t === "game" ? gameCount : miniCount}</span></h2>
      <p className="mt-0.5 text-sm text-[var(--s-sub)]">{TIER_BLURB[t]}</p>
    </div>
    {more && <button type="button" onClick={() => pickTier(t)} className={`-mr-2 inline-flex h-9 shrink-0 items-center rounded-full px-2 text-[15px] font-medium text-[var(--s-accent-text)] ${ring}`}>See all</button>}
  </div>;
  /** Every shelf as a big tile in its own colour, with how many apps and three of their icons: the quickest way to
   *  see how the gallery is grouped and jump straight to one group (Dec 2, 2026). */
  const SHELF_LOOK: Record<string, { color: string; icon: LucideIcon }> = {
    "Family": { color: "#d97706", icon: Users }, "Everyday tools": { color: "#2563eb", icon: CheckSquare }, "Connections": { color: "#0891b2", icon: Link2 },
    "Health & wellness": { color: "#16a34a", icon: HeartPulse }, "Kitchen": { color: "#ea580c", icon: ChefHatTile }, "Money & home": { color: "#059669", icon: Wallet },
    "School & study": { color: "#7c3aed", icon: GraduationCap }, "Work & planning": { color: "#0f766e", icon: Briefcase }, "Checklists": { color: "#475569", icon: ClipboardCheck },
    "Fun & inspiration": { color: "#db2777", icon: Sparkles }, "Teaching": { color: "#4f46e5", icon: BookOpenCheck }, "For teachers": { color: "#4f46e5", icon: BookOpenCheck },
  };
  const categoryTile = (s: string) => {
    const inShelf = live.filter((p) => p.tier === "mini" && p.shelf === s);
    const look = SHELF_LOOK[s] ?? { color: pal.accent, icon: Puzzle };
    const Icon = look.icon;
    return <button key={s} type="button" onClick={() => { setTier("mini"); setView("discover"); setCategory(s); }}
      className={`group relative flex min-h-[7.25rem] w-full flex-col lg:min-h-[5.75rem] justify-between overflow-hidden rounded-[1.35rem] p-3.5 text-left text-white shadow-[0_10px_24px_-16px_rgba(0,0,0,.55)] transition-transform active:scale-[.98] ${ring}`}
      style={{ background: `linear-gradient(150deg, ${mix(look.color, "#ffffff", 0.14)}, ${look.color} 55%, ${mix(look.color, "#000000", 0.28)})` }} data-testid="plugin-category-tile">
      <Icon className="pointer-events-none absolute -right-3 -top-3 h-20 w-20 text-white/15" strokeWidth={1.6} aria-hidden />
      <span className="relative block text-[16px] font-extrabold leading-tight lg:text-[15px]">{s}</span>
      <span className="relative flex items-end justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-white/80">{inShelf.length} plugins</span>
        <span className="flex -space-x-2">{inShelf.slice(0, 3).map((p) => { const I = ICONS[p.icon] ?? KIT_ICONS[p.icon] ?? Puzzle; return <span key={p.id} className="grid h-7 w-7 place-items-center rounded-[0.6rem] text-white ring-2 ring-white/40" style={{ background: p.color }}><I className="h-4 w-4" /></span>; })}</span>
      </span>
    </button>;
  };
  /** A shelf, App Store style: columns of three rows that scroll sideways, so every group takes the same short height. */
  const pagedRows = (list: Plugin[]) => {
    const cols: Plugin[][] = [];
    for (let i = 0; i < list.length; i += 3) cols.push(list.slice(i, i + 3));
    return <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-5 pb-1 [scroll-padding-inline:1.25rem] [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-x-8 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden" data-testid="plugin-shelf-pages">
      {cols.map((c, i) => <ul key={i} className="w-[86%] shrink-0 snap-start sm:w-[46%] lg:w-auto">{c.map(row)}</ul>)}
    </div>;
  };
  const chip = (on: boolean) => `inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors ${ring} ${on ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)]"}`;
  const heading = "text-[22px] font-bold leading-tight tracking-[-.01em] text-[var(--s-text)] lg:text-[19px]";

  // ── Two ways to see the store on a computer (Dec 3, 2026) ──────────────────────
  // "Today" (prototype 1): the magazine-style home. "Sidebar" (prototype 2): shelves listed down the left, plugins as a
  // grid of cards on the right. A switch in the header flips between them; the choice is kept on this device.
  // Phones always get the phone layout.
  const [wide, setWide] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 1024px)");
    if (!mq) return;
    const on = () => setWide(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const [layout, setLayoutState] = useState<StoreLayout>(() => { try { return localStorage.getItem(LAYOUT_KEY) === "sidebar" ? "sidebar" : "today"; } catch { return "today"; } });
  const setLayout = (l: StoreLayout) => { setLayoutState(l); try { localStorage.setItem(LAYOUT_KEY, l); } catch { /* this visit only */ } };
  const sidebarOn = wide && layout === "sidebar";
  // ── The quiet store (the owner, Dec 3, 2026) ─────────────────────────────────────────────────────────────────
  // With a quiet menu style on (Quiet, Mac Finder…), the store on a computer matches it: the main page is design 9
  // (Today, the Plugin of the day, Getting started, then shelves of cards) and every other page is design 1 (a title
  // and a grid of cards). Two ways out to the hub, switched in the header and kept on this device: "menu" keeps the
  // hub's own side menu beside the store (its categories move into the page as chips), "strip" is a narrow strip with
  // Home and the hubs, then the store's categories.
  // Watched, not read once: after a hub or sub-hub switch the page reloads and the store reopens before the hub has
  // loaded its layout, so the look shows up a moment later.
  const readQuietLook = () => (typeof document === "undefined" ? "" : document.querySelector<HTMLElement>("[data-quiet-look]")?.dataset.quietLook || "");
  // On a phone the hub carries its phone look instead (shared/hubLayout.ts PhoneLook).
  const readPhoneLook = () => (typeof document === "undefined" ? "" : document.querySelector<HTMLElement>("[data-phone-look]")?.dataset.phoneLook || "");
  const [quietLook, setQuietLook] = useState(readQuietLook);
  const [phoneLook, setPhoneLook] = useState(readPhoneLook);
  useEffect(() => {
    const check = () => { setQuietLook(readQuietLook()); setPhoneLook(readPhoneLook()); };
    check();
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-quiet-look", "data-phone-look"], childList: true });
    return () => watch.disconnect();
  }, []);
  // The quiet store on a phone (the owner picked prototype 3, "Hubs strip", Dec 4, 2026): the computer's hubs strip
  // down the left (Home, the hubs, the open hub's sub-hubs as dots, so you pick where plugins go), Today beside it,
  // the store's sections as chips, and the bottom bar kept on top.
  const phoneStore = !wide && !!phoneLook;
  const quietStore = (wide && !!quietLook) || phoneStore;
  const storeLook = phoneStore ? (phoneLook === "night" ? "quiet" : phoneLook) : quietLook;
  // Spotlight on a phone (the canvas "Spotlight theme", Plugin Store screen): a dark header with Back, the title, a big
  // line and search always open; the sections as pills, the plugin of the day as a dark "Pick of the week" card, and
  // plugins in one white card.
  const spotStore = phoneStore && storeLook === "spotlight";
  // The quiet store's way back to the hub is the hub's own side menu beside it on a computer, and Back on a phone. The
  // "Hubs strip" (Home and the hubs down the far left) is gone on both (the owner, Dec 12, 2026: "get rid of the hub
  // strip"); the hub and sub-hub switches in the header pick where plugins go instead.
  const qNav = "menu" as const;
  /** Where the hub's side menu ends, so the store sits beside it ("menu"). */
  const [hubMenuRight, setHubMenuRight] = useState(0);
  useLayoutEffect(() => {
    if (!quietStore || phoneStore) { setHubMenuRight(0); return; }
    // With the menu hidden (its own "Hide the menu" button), the store widens to the slim Menu strip left in its place.
    const measure = () => setHubMenuRight(Math.round(document.querySelector<HTMLElement>("aside[data-quiet-menu]")?.getBoundingClientRect().right
      || document.querySelector<HTMLElement>(".hub-menu-rail")?.getBoundingClientRect().right || 0));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [quietStore, phoneStore, quietLook]);
  /** In the sidebar layout: show everything, only what isn't added yet, or only what's added; and A–Z or the store's order. */
  const [sbShow, setSbShow] = useState<"all" | "new" | "added">("all");
  const [sbAz, setSbAz] = useState(false);
  useEffect(() => { setSbShow("all"); }, [category, tier, view, tplOn, connOn]);

  // ── "Today", the computer's home (prototype 1, Dec 3, 2026) ─────────────────
  /** Today's two other picks and the list of picks: featured plugins other than the Plugin of the day, the Premium ones first. */
  const todayPicks = useMemo(() => {
    const feat = live.filter((p) => p.featured && p.id !== spotlight?.id && isAddable(p));
    return [...feat.filter((p) => p.tier === "premium"), ...feat.filter((p) => p.tier !== "premium")];
  }, [live, spotlight]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Small plugins people add first: featured Mini plugins, then the rest, as one-tap chips. Worked out once, so a chip stays put once added. */
  const [quickAdds] = useState(() => {
    const minis = live.filter((p) => p.tier === "mini" && isAddable(p) && !isConnection(p) && p.target.kind !== "app");
    const fresh = (p: Plugin) => !isInstalled(p);
    return [...minis.filter((p) => p.featured && fresh(p)), ...minis.filter((p) => !p.featured && fresh(p))].slice(0, 10);
  });
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  /** The Plugin of the day, large, in a deep shade of its own colour. */
  const todayHero = (p: Plugin) => {
    const deep = mix(p.color, "#000000", 0.62), glow = mix(p.color, "#ffffff", 0.35);
    return <div onClick={() => setOpenId(p.id)}
      className="relative flex min-h-[16.5rem] cursor-pointer flex-col justify-between overflow-hidden rounded-[1.5rem] p-7 text-left text-white" style={{ background: deep }} data-testid="today-hero">
      <span className="pointer-events-none absolute -right-14 -top-14 h-[17rem] w-[17rem] rounded-full opacity-25" style={{ background: glow }} aria-hidden />
      <span className="pointer-events-none absolute right-12 top-11" aria-hidden><Tile p={p} size="lg" /></span>
      <span className="relative text-[12px] font-extrabold uppercase tracking-[.16em]" style={{ color: mix(p.color, "#ffffff", 0.6) }}>Plugin of the day</span>
      <span className="relative max-w-[34rem]">
        <span className="block pr-24 text-[36px] font-extrabold leading-none tracking-[-.02em]">{p.name}</span>
        <span className="mt-2.5 line-clamp-2 text-[15.5px] leading-snug text-white/85">{p.description || p.tagline}</span>
        <span className="mt-5 flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
          {action(p, true, true)}
          <button type="button" onClick={() => setOpenId(p.id)} className={`inline-flex min-h-11 items-center rounded-full border border-white/35 px-5 text-[14px] font-semibold text-white hover:bg-white/10 ${ring}`}>See inside</button>
        </span>
      </span>
    </div>;
  };
  /** One of the two picks beside the Plugin of the day. */
  const todayStory = (p: Plugin) => <div key={p.id} role="button" tabIndex={0} onClick={() => setOpenId(p.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenId(p.id); } }}
    className={`flex min-h-0 cursor-pointer items-end gap-4 rounded-[1.25rem] p-5 text-left text-white ${ring}`} style={{ background: mix(p.color, "#000000", 0.28) }} data-testid="today-story">
    <span className="min-w-0 flex-1">
      <span className="block text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: mix(p.color, "#ffffff", 0.65) }}>{p.tier === "premium" ? "Premium plugin" : "Picked by Arise"}{p.shelf ? ` · ${p.shelf}` : ""}</span>
      <span className="mt-1 block truncate text-[21px] font-extrabold leading-tight">{p.name}</span>
      <span className="mt-0.5 line-clamp-2 text-[14px] text-white/85">{p.tagline}</span>
    </span>
    <span className="rounded-[1rem] bg-white/15 p-1"><Tile p={p} /></span>
  </div>;
  const todaySection = (p: Plugin) => {
    const [a, b, ...rest] = todayPicks;
    return <section aria-labelledby="ps-today" className="space-y-5" data-testid="plugin-today">
      <div className="flex items-baseline gap-4">
        <p className="text-[12.5px] font-bold uppercase tracking-[.12em] text-[var(--s-faint)]">{todayLabel}</p>
        <h2 id="ps-today" className="text-[30px] font-extrabold leading-none tracking-[-.02em] text-[var(--s-text)]">Today</h2>
      </div>
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-4">
        {todayHero(p)}
        {a && <div className="grid grid-rows-2 gap-4">{todayStory(a)}{b ? todayStory(b) : null}</div>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_20rem] gap-4">
        {rest.length > 0 && <div className="rounded-[1.4rem] border border-[var(--s-line)] bg-[var(--s-surface)] px-6 py-5" data-testid="today-picks">
          <h3 className="text-[18px] font-bold text-[var(--s-text)]">Picked by Arise</h3>
          <ul className="mt-1 grid grid-cols-2 gap-x-8">{rest.slice(0, 6).map(row)}</ul>
        </div>}
        {quickAdds.length > 0 && <div className="rounded-[1.4rem] border border-[var(--s-line)] bg-[var(--s-surface)] px-6 py-5" data-testid="today-quick">
          <h3 className="text-[18px] font-bold text-[var(--s-text)]">One-tap adds</h3>
          <p className="mt-0.5 text-[14px] text-[var(--s-sub)]">Small things people add first. Tap one to add it.</p>
          <div className="mt-3 flex flex-wrap gap-2">{quickAdds.map((q) => {
            const on = isInstalled(q), Icon = ICONS[q.icon] ?? KIT_ICONS[q.icon] ?? Puzzle;
            return <button key={q.id} type="button" onClick={() => (on ? setOpenId(q.id) : toggle(q, true))} aria-label={on ? `${q.name} is added. Open details` : `Add ${q.name}`}
              className={`inline-flex h-9 items-center gap-2 rounded-full py-1 pl-1.5 pr-3 text-[13.5px] font-semibold transition-colors ${ring} ${on ? "bg-[var(--s-accent-soft)] text-[var(--s-accent-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)] hover:bg-[var(--s-line)]"}`} data-testid={`today-quick-${q.id}`}>
              <span className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: q.color }}>{on ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" />}</span>{q.name}
            </button>;
          })}</div>
        </div>}
      </div>
    </section>;
  };

  // ── "Discover", the phone's home (the owner picked design 1 of 5, Dec 19, 2026) ──────────────────────────────
  // A magazine-style front page: the Plugin of the day, a card for selling on Arise, this month's collections
  // (shared/storeDiscover.ts), a Premium spotlight and the Arcade. The shelves follow below as before.
  const [discoverMonth] = useState(() => new Date().getMonth());
  const premiumPick = useMemo(() => live.find((p) => p.tier === "premium" && p.shelf === "Super apps" && p.id !== spotlight?.id) ?? null, [live, spotlight]);
  /** The phone's top card: Workouts (the owner, Dec 28, 2026, in place of Arise Email), or Arise Email, or the Super app
   *  pick where a hub has neither. */
  // The top card and the Discover rows: as the admin set them on the server (shared/storeLayout.ts), else the built-in ones.
  const shop = useStoreLayout();
  const topPick = useMemo(() => (shop.top ? findInStore(live, shop.top) : undefined) ?? live.find((p) => p.id === DISCOVER_TOP) ?? live.find((p) => p.name === "Arise Email") ?? premiumPick, [live, premiumPick, shop.top]);
  const collections = useMemo(() => discoverCollections(live.filter((p) => isAddable(p)), discoverMonth, shop.rows ?? discoverRows(discoverMonth), layoutCollections(shop)), [live, discoverMonth, shop]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editLayout, setEditLayout] = useState(false);
  const sellOn = creators && CREATOR_STORE_OPEN;
  const ARCADE_TONES = ["#1f2937", "#7c3aed", "#0e7490", "#be123c"];
  const eyebrow = "text-[11.5px] font-extrabold uppercase tracking-[.12em]";
  const discoverPhone = (p: Plugin | null | undefined) => <section aria-labelledby="ps-discover" className="space-y-6" data-testid="plugin-discover">
    <div>
      <p className={`${eyebrow} text-[var(--s-faint)]`}>{todayLabel}</p>
      <h2 id="ps-discover" className="mt-1 text-[32px] font-extrabold leading-none tracking-[-.02em] text-[var(--s-text)]">Discover</h2>
    </div>

    {/* "Picked collections" (the owner picked design 15 of 20, Dec 29, 2026): the collections come first, each a soft
        colored card, then every section of the store. The black top card shows only when the admin picks one in
        "Edit the store". */}
    {/* The top card: the black Super app card, with Arise Mail (the owner, Dec 19, 2026: in place of the Plugin of
        the day, "keep the same black color", only the plugin changed to Arise Email). */}
    {shop.top && topPick && <div onClick={() => pickTier("premium")} className="relative cursor-pointer overflow-hidden rounded-[1.4rem] bg-[#141318] p-5 text-white" data-testid="discover-premium">
      <span className="pointer-events-none absolute -right-20 -top-12 h-44 w-44 rounded-full border-[22px] opacity-90" style={{ borderColor: topPick.color }} aria-hidden />
      <span className="pointer-events-none absolute -right-1 top-6 h-14 w-14 rounded-full" style={{ background: mix(topPick.color, "#ffffff", 0.45) }} aria-hidden />
      <span className={`relative ${eyebrow}`} style={{ color: mix(topPick.color, "#ffffff", 0.5) }}>{topPick.tier === "premium" ? "Super app" : "Featured"}</span>
      <span className="relative mt-1.5 block max-w-[14rem] text-[24px] font-extrabold leading-[1.15]">{topPick.name}</span>
      <span className="relative mt-2 line-clamp-2 max-w-[15rem] text-[14px] leading-relaxed text-[#cfcbd8]">{topPick.tagline}</span>
      <span className="relative mt-4 flex gap-2">
        <button type="button" onClick={(e) => { e.stopPropagation(); pickTier("premium"); }} className={`inline-flex min-h-10 items-center rounded-full bg-white px-4 text-[14px] font-extrabold text-[#141318] ${ring}`}>See Premium</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(topPick.id); }} className={`inline-flex min-h-10 items-center rounded-full bg-white/15 px-4 text-[14px] font-bold text-white ${ring}`}>Details</button>
      </span>
    </div>}

    {pickedCollections()}
    {browseAll()}

    {/* Selling on Arise, as one thin row (the owner picked design 8, "Icon row", Dec 19, 2026: "more professional,
        thinner like a strip"). The whole row opens the seller page, which has the full details. */}
    {sellOn && <button type="button" onClick={() => goSide({ view: "creators" })}
      className={`flex w-full items-center gap-3 rounded-[0.9rem] bg-[var(--s-raised)] py-3 pl-3 pr-3.5 text-left text-[var(--s-text)] transition-colors hover:bg-[var(--s-line)] ${ring}`} data-testid="discover-sell">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1c1b1f] text-[#f5c36b]" aria-hidden><TagStrip className="h-[22px] w-[22px]" /></span>
      <span className="min-w-0 flex-1" data-testid="discover-sell-open">
        <span className="block truncate text-[15.5px] font-bold leading-tight">Sell your templates</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-[var(--s-sub)]">{FOUNDERS_SPECIAL ? "Founders special: no Arise fee, limited time" : `Free, or ${priceLabel(PRICE_MIN_PAID_CENTS).replace("$0.", "")}${PRICE_MIN_PAID_CENTS < 100 ? "¢" : ""} to ${priceLabel(PRICE_MAX_CENTS).replace(".00", "")}, paid through Stripe`}</span>
      </span>
      <ChevronRightStrip className="h-4 w-4 shrink-0 text-[var(--s-sub)]" aria-hidden />
    </button>}
  </section>;
  // ── Discover on a computer (the owner picked design 1 of 5, Dec 20, 2026: "matches the mobile version") ─────────
  // The phone's Discover, spread wide: the Plugin of the day beside the card for selling on Arise, this month's
  // collections side by side, the Premium spotlight, a Categories section (every shelf as a tile; the owner asked for
  // it) and the Arcade. Every look and hub on a computer opens on it.
  const discoverDesktop = (p: Plugin | null | undefined) => <section aria-labelledby="ps-discover-desk" className="space-y-6 pb-10" data-testid="plugin-discover-desktop">
    <div>
      <p className={`${eyebrow} text-[var(--s-faint)]`}>{todayLabel}</p>
      <h2 id="ps-discover-desk" className="mt-1 text-[40px] font-extrabold leading-none tracking-[-.02em] text-[var(--s-text)]">Discover</h2>
    </div>
    {pickedCollections()}
    <div className="grid grid-cols-3 gap-5">
      {p && <div onClick={() => setOpenId(p.id)} className={`${topPick ? "col-span-2" : "col-span-3"} flex cursor-pointer flex-col overflow-hidden rounded-[1.4rem] bg-[var(--s-surface)] shadow-[0_14px_34px_-20px_rgba(0,0,0,.5)] ring-1 ring-[var(--s-line)]`} data-testid="plugin-spotlight-desk">
        <div className="relative flex-1 overflow-hidden px-7 pb-8 pt-7 text-white" style={{ background: mix(p.color, "#000000", 0.55) }}>
          <span className="pointer-events-none absolute -right-12 -top-14 h-64 w-64 rounded-full opacity-30" style={{ background: mix(p.color, "#ffffff", 0.3) }} aria-hidden />
          <span className="pointer-events-none absolute right-10 top-10 rounded-[1.6rem] bg-white/15 p-1.5" aria-hidden><Tile p={p} size="lg" /></span>
          <span className={`relative ${eyebrow}`} style={{ color: mix(p.color, "#ffffff", 0.65) }}>Plugin of the day</span>
          <span className="relative mt-2.5 line-clamp-3 block max-w-[32rem] pr-28 text-[34px] font-extrabold leading-[1.08] tracking-[-.01em]">{p.tagline || p.name}</span>
        </div>
        <div className="flex items-center gap-3.5 px-5 py-3.5">
          <Tile p={p} />
          <span className="min-w-0 flex-1">
            {openName(p.id, p.name, "block truncate text-[18px] font-bold leading-tight text-[var(--s-text)]")}
            <span className="block truncate text-[14.5px] text-[var(--s-sub)]">{p.shelf || p.tagline}</span>
          </span>
          <span onClick={(e) => e.stopPropagation()}>{action(p)}</span>
        </div>
      </div>}
      {topPick && <div onClick={() => setOpenId(topPick.id)} className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[1.4rem] bg-[#141318] p-6 text-white" data-testid="discover-premium-desk">
        <span className="pointer-events-none absolute -right-14 -top-16 h-52 w-52 rounded-full border-[26px] opacity-90" style={{ borderColor: topPick.color }} aria-hidden />
        <span className="relative block">
          <span className={eyebrow} style={{ color: mix(topPick.color, "#ffffff", 0.5) }}>Super app</span>
          <span className="mt-1.5 block max-w-[13rem] text-[28px] font-extrabold leading-tight">{topPick.name}</span>
          <span className="mt-2 line-clamp-3 block max-w-[17rem] text-[15px] leading-relaxed text-[#cfcbd8]">{topPick.tagline}</span>
        </span>
        <span className="relative mt-5 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
          {action(topPick)}
          <button type="button" onClick={() => goSide({ tier: "premium" })} className={`inline-flex min-h-10 items-center rounded-full bg-white/15 px-4 text-[14px] font-bold text-white ${ring}`}>See Premium</button>
        </span>
      </div>}
    </div>

    {/* Selling on Arise as one thin row, like the phone (design 8, "Icon row", Dec 19, 2026). */}
    {sellOn && <button type="button" onClick={() => goSide({ view: "creators" })}
      className={`flex w-full items-center gap-3.5 rounded-[0.9rem] bg-[var(--s-raised)] px-4 py-3.5 text-left text-[var(--s-text)] transition-colors hover:bg-[var(--s-line)] ${ring}`} data-testid="discover-sell-desk">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#1c1b1f] text-[#f5c36b]" aria-hidden><TagStrip className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold leading-tight">Sell your templates</span>
        <span className="mt-0.5 block text-[14px] text-[var(--s-sub)]">{FOUNDERS_SPECIAL ? "Founders special: no Arise fee, limited time" : `Free, or ${priceLabel(PRICE_MIN_PAID_CENTS).replace("$0.", "")}${PRICE_MIN_PAID_CENTS < 100 ? "¢" : ""} to ${priceLabel(PRICE_MAX_CENTS).replace(".00", "")}`}</span>
      </span>
      <ChevronRightStrip className="h-5 w-5 shrink-0 text-[var(--s-sub)]" aria-hidden />
    </button>}

    <section aria-labelledby="ps-cats-desk" data-testid="discover-categories">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 id="ps-cats-desk" className="text-[26px] font-extrabold text-[var(--s-text)]">Categories</h3>
        <span className="text-[14px] text-[var(--s-faint)]">{shelvesOf("mini").length} shelves</span>
      </div>
      <div className="grid grid-cols-4 gap-3.5 xl:grid-cols-6">{shelvesOf("mini").map(categoryTile)}</div>
    </section>

    {gameCount > 0 && <section aria-labelledby="ps-arc-desk" data-testid="discover-arcade-desk">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 id="ps-arc-desk" className="text-[26px] font-extrabold text-[var(--s-text)]">{ARCADE_NAME}</h3>
        <button type="button" onClick={() => goSide({ arcade: true })} className={`rounded-full px-2 text-[16px] font-semibold text-[var(--s-accent-text)] ${ring}`}>See all</button>
      </div>
      <div className="grid grid-cols-4 gap-3.5">{GAME_SHELVES.slice(0, 4).map((g, i) =>
        <button key={g} type="button" onClick={() => goSide({ arcade: true })} className={`flex h-32 flex-col justify-between rounded-[1.1rem] p-4 text-left text-white ${ring}`} style={{ background: ARCADE_TONES[i % ARCADE_TONES.length] }}>
          <Gamepad2Tile className="h-7 w-7" aria-hidden /><span className="text-[18px] font-extrabold leading-tight">{g}</span>
        </button>)}
      </div>
    </section>}
  </section>;
  /** The picked collections: big soft-colored cards, one under the other on a phone, side by side on a computer. The
   *  color is mixed into the store's own card color, so it's right in light and dark and in every look. */
  function pickedCollections() {
    if (!collections.length) return null;
    return <div className={wide ? "grid grid-cols-2 items-start gap-5 xl:grid-cols-3" : "space-y-4"} data-testid="discover-collections">
      {collections.map((x, i) => <section key={x.c.id} aria-labelledby={`ps-col-${x.c.id}`} className="rounded-[1.6rem] px-4 pb-2 pt-5"
        style={{ background: `color-mix(in srgb, ${collectionTone(x.c.id, i)} ${night ? 20 : 13}%, var(--s-surface))`, "--s-sub": "color-mix(in srgb, var(--s-text) 80%, transparent)" } as CSSProperties} data-testid={`discover-collection-${x.c.id}`}>
        <h3 id={`ps-col-${x.c.id}`} className="text-[28px] font-extrabold leading-[1.1] tracking-[-.02em] text-[var(--s-text)]">{x.c.title}</h3>
        {x.c.blurb && <p className="mt-1 text-[15px] leading-snug text-[var(--s-text)]">{x.c.blurb}</p>}
        <ul className="mt-2">{x.items.map((p) => rowOf(p, true))}</ul>
      </section>)}
    </div>;
  }
  /** The switch between the front pages, in the same place on each: a row to swipe, the open one kept in view. */
  function frontSwitch() {
    return <div role="group" aria-label="Store look" className={`flex gap-1.5 overflow-x-auto [scrollbar-width:none] ${wide ? "flex-wrap" : "-mx-5 px-5"}`} data-testid="store-front-switch">
      {FRONT_LOOKS.map((l) => <button key={l.id} type="button" onClick={() => pickFront(l.id)} aria-pressed={front === l.id} data-testid={`store-front-${l.id}`}
        ref={(el) => { if (el && front === l.id && !wide) { const box = el.parentElement!; const x = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2; if (Math.abs(box.scrollLeft - x) > 4 && !box.dataset.at?.startsWith(front)) { box.dataset.at = front; box.scrollLeft = x; } } }}
        className={`inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[15px] font-semibold ${ring} ${front === l.id ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)]"}`}><span className="font-medium opacity-80">{l.no}</span>{l.label}</button>)}
    </div>;
  }
  /** The open look's front page, or null for Cards, which each layout draws its own way. */
  function frontPage() {
    if (front === "cards") return null;
    if (front === "posters") return posters();
    const list = live.filter((p) => isAddable(p));
    const icons: Record<string, { icon: LucideIcon; color: string }> = { [TIER_NAME.premium]: { icon: StarTile2, color: "#a16207" }, [ARCADE_NAME]: { icon: Gamepad2Tile, color: "#5b4bd6" }, Packs: { icon: Puzzle, color: "#0e7490" }, Templates: { icon: TableTile, color: "#be185d" }, Marketplace: { icon: UsersTile, color: "#37352f" }, Connections: { icon: Link2, color: "#0369a1" }, ...SHELF_LOOK };
    const few = (name: string) => name === TIER_NAME.premium ? list.filter((p) => p.tier === "premium").slice(0, 3) : name === ARCADE_NAME ? list.filter((p) => p.tier === "game").slice(0, 3) : list.filter((p) => p.tier === "mini" && p.shelf === name).slice(0, 3);
    const sections: FrontSection[] = storeSections().map(([name, count, go]) => ({ name, count, go, few: few(name), ...(icons[name] ?? { icon: Puzzle, color: "#475569" }) }));
    return <StoreFronts key={front} look={front} top={frontTop(list, front)} rows={posterFront(list).rows} sections={sections} iconOf={(p) => ICONS[p.icon] ?? KIT_ICONS[p.icon] ?? Puzzle}
      action={(p) => action(p)} onOpen={setOpenId} wide={wide} night={night} ring={ring} />;
  }
  /** "Movie posters": the hero, the poster rows and every section (StorePosters.tsx). */
  function posters() {
    const f = posterFront(live.filter((p) => isAddable(p)));
    const more: Record<string, () => void> = { games: () => goSide({ arcade: true }), home: () => goSide({ tier: "mini", category: "Money & home" }), good: () => goSide({ tier: "mini", category: "Health & wellness" }), work: () => goSide({ tier: "premium" }) };
    return <StorePosters hero={f.hero} rows={f.rows.map((x) => ({ ...x, seeAll: more[x.id] }))} sections={storeSections().map(([name, count, go]) => ({ name, count, go }))}
      iconOf={(p) => ICONS[p.icon] ?? KIT_ICONS[p.icon] ?? Puzzle} action={(p) => action(p, true, true)} onOpen={setOpenId} wide={wide} ring={ring} />;
  }
  /** Every section of the store: its name, how many it has, and the way there. */
  function storeSections(): [string, string, () => void][] {
    return [
      ...(premiumCount > 0 ? [[TIER_NAME.premium, String(premiumCount), () => goSide({ tier: "premium" })] as [string, string, () => void]] : []),
      ...(gameCount > 0 ? [[ARCADE_NAME, String(gameCount), () => goSide({ arcade: true })] as [string, string, () => void]] : []),
      ...shelvesOf("mini").map((sh): [string, string, () => void] => [sh, String(live.filter((p) => p.tier === "mini" && p.shelf === sh).length), () => goSide({ tier: "mini", category: sh })]),
      ...(templates.length > 0 ? [["Packs", String(templates.length), () => goSide({ view: "templates" })] as [string, string, () => void]] : []),
      ...(onUseTemplate ? [["Templates", String(tplCatalog.length), () => goSide({ tpl: true })] as [string, string, () => void]] : []),
      ...(creators ? [["Marketplace", "", () => goSide({ view: "creators" })] as [string, string, () => void]] : []),
      ...(connections.length > 0 ? [["Connections", String(connections.length), () => goSide({ conn: true })] as [string, string, () => void]] : []),
    ];
  }
  /** Every section in two plain columns, each with how many it has. */
  function browseAll() {
    const all = storeSections();
    return <section aria-labelledby="ps-browse-all" data-testid="discover-browse-all">
      <h3 id="ps-browse-all" className="text-[22px] font-extrabold text-[var(--s-text)]">Browse all</h3>
      <ul className="mt-1 grid grid-cols-2 gap-x-5">{all.map(([name, count, go]) => <li key={name} className="min-w-0">
        <button type="button" onClick={go} className={`flex min-h-12 w-full items-center justify-between gap-2 border-b border-[var(--s-line)] py-2 text-left text-[15.5px] font-medium leading-tight text-[var(--s-text)] ${ring}`}>
          <span className="min-w-0 break-words">{name}</span><span className="shrink-0 text-[14px] text-[var(--s-sub)]">{count}</span>
        </button></li>)}</ul>
    </section>;
  }

  // ── The sidebar layout (prototype 2, Dec 3, 2026) ──────────────────────────────
  /** One plugin as a card in the grid: icon and button on top, then its name and one line about it. */
  const gridCard = (p: Plugin) => <li key={p.id} className="min-w-0">
    <div onClick={() => setOpenId(p.id)}
      className="flex h-full cursor-pointer flex-col gap-3 rounded-[1.1rem] border border-[var(--s-line)] bg-[var(--s-surface)] p-4 text-left transition-shadow hover:shadow-[0_10px_24px_-16px_rgba(0,0,0,.35)]" data-testid={`plugin-card-${p.id}`}>
      <span className="flex min-w-0 items-start justify-between gap-2"><Tile p={p} /><span className="shrink-0" onClick={(e) => e.stopPropagation()}>{action(p)}</span></span>
      <span className="min-w-0">
        {/* The whole name, always (the owner, Dec 24, 2026): it wraps, and Premium goes under it when there's no room. */}
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">{openName(p.id, p.name, "min-w-0 break-words text-[15.5px] font-bold leading-tight text-[var(--s-text)]")}
          {p.tier === "premium" && <span className="shrink-0 rounded-md bg-[var(--s-accent-soft)] px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[var(--s-accent-text)]">Premium</span>}</span>
        <span className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-[var(--s-sub)]">{p.tagline}</span>
      </span>
    </div>
  </li>;
  /** Where the left list goes when one of its rows is clicked. */
  const goSide = (to: { tier?: "all" | PluginTier; category?: string | null; view?: typeof view; tpl?: boolean; conn?: boolean; arcade?: boolean }) => {
    setTier(to.tier ?? "all"); setCategory(to.category ?? null); setView(to.view ?? "discover"); setTplOn(!!to.tpl); setConnOn(!!to.conn); setArcOn(!!to.arcade); setQuery(""); setMarketOpen(undefined);
  };
  /** "Made with Plugin Maker": approved plugins people built, right in the store (MadeByPeople.tsx). */
  const madeRow = () => <>{creators ? <MadeByPeople token={token} ring={ring} pinned={shop.pinned} onOpen={(id) => { goSide({ view: "creators" }); setMarketOpen(id); }} /> : null}</>;
  const sideSel = arcOn ? "arcade" : connOn ? "conn" : tplOn ? "tpl" : view === "templates" ? "packs" : view === "installed" ? "added" : view === "creators" ? "creators" : category ? `shelf:${category}` : tier === "premium" ? "premium" : tier === "mini" ? "mini" : "discover";
  /** Marketplace (CreatorShelf): what people make and sell, and selling your own. In every layout of the store: the
   *  chips above, the side list and the quiet store's chips and Today (the owner, Dec 10, 2026: it wasn't in the
   *  side list, so it looked missing). */
  const marketBody = () => !CREATOR_STORE_OPEN && !creatorPreview
    ? <CreatorComingSoon isAdmin={!!user?.isAdmin} onPreview={() => setCreatorPreview(true)} />
    : <SuperBoundary name="Marketplace"><CreatorShelf key={marketOpen ?? "home"} token={token} isAdmin={!!user?.isAdmin} say={setNote} today={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} openId={marketOpen} /></SuperBoundary>;
  const sideItem = (key: string, label: string, count: number | null, go: () => void) => {
    const on = !query.trim() && sideSel === key;
    return <li key={key}><button type="button" onClick={go} aria-current={on ? "page" : undefined}
      className={`flex w-full items-center justify-between gap-2 rounded-[0.7rem] px-3 py-2 text-left text-[14.5px] transition-colors ${ring} ${on ? "bg-[var(--s-accent-soft)] font-bold text-[var(--s-accent-text)]" : "font-medium text-[var(--s-text)] hover:bg-[var(--s-raised)]"}`} data-testid={`store-side-${key}`}>
      <span className="truncate">{label}</span>{count !== null && <span className="shrink-0 text-[12.5px] font-semibold opacity-70">{count}</span>}
    </button></li>;
  };
  const sidebarView = (part: "all" | "nav" | "main" = "all") => {
    const q = query.trim();
    const featured = [...(spotlight ? [spotlight] : []), ...todayPicks].filter((p, i, a) => a.indexOf(p) === i);
    const base: Plugin[] = q ? shown : sideSel === "premium" ? premiumList : sideSel === "discover" ? featured : shown;
    let list = sbShow === "new" ? base.filter((p) => !isInstalled(p)) : sbShow === "added" ? base.filter((p) => isInstalled(p)) : base;
    if (sbAz) list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    const title = q ? "Results" : sideSel === "discover" ? "Picked by Arise" : sideSel === "premium" ? TIER_NAME.premium : sideSel === "mini" ? TIER_NAME.mini : sideSel === "added" ? `Added to your ${HUB_NAME[hub]}` : sideSel === "tpl" ? "Templates" : sideSel === "conn" ? "Connections" : sideSel === "packs" ? "Packs" : sideSel === "creators" ? "Marketplace" : sideSel === "arcade" ? ARCADE_NAME : category ?? "";
    const eyebrow = q ? `“${q}”` : sideSel.startsWith("shelf:") ? TIER_NAME.mini : sideSel === "discover" ? "Discover" : STORE_NAME;
    const pill = (on: boolean) => `inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors ${ring} ${on ? "bg-[var(--s-chip-on)] text-[var(--s-chip-on-text)]" : "bg-[var(--s-raised)] text-[var(--s-text)]"}`;
    const gridKind = !["tpl", "conn", "packs", "creators", "arcade"].includes(sideSel) || !!q;
    const sideNav = <>
        <ul className="space-y-0.5">
          {sideItem("discover", "Discover", null, () => goSide({}))}
          {sideItem("premium", TIER_NAME.premium, premiumCount, () => goSide({ tier: "premium" }))}
          {gameCount > 0 && sideItem("arcade", ARCADE_NAME, gameCount, () => goSide({ arcade: true }))}
          {creators && sideItem("creators", "Marketplace", null, () => goSide({ view: "creators" }))}
          {onUseTemplate && sideItem("tpl", "Templates", tplCatalog.length, () => goSide({ tpl: true }))}
          {templates.length > 0 && sideItem("packs", "Packs", templates.length, () => goSide({ view: "templates" }))}
          {connections.length > 0 && sideItem("conn", "Connections", connections.length, () => goSide({ conn: true }))}
        </ul>
        <div>
          <p className="mb-1.5 px-3 text-[11.5px] font-extrabold uppercase tracking-[.12em] text-[var(--s-faint)]">{TIER_NAME.mini}</p>
          <ul className="space-y-0.5">{shelvesOf("mini").map((sh) => sideItem(`shelf:${sh}`, sh, live.filter((p) => p.tier === "mini" && p.shelf === sh).length, () => goSide({ tier: "mini", category: sh })))}</ul>
        </div>
        <ul>{sideItem("added", `Added to ${HUB_NAME[hub]}`, installedCount, () => goSide({ view: "installed" }))}</ul>
      </>;
    const sideMain = <div className="min-w-0 flex-1 space-y-5 pb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0"><p className="text-[13px] font-semibold text-[var(--s-faint)]">{eyebrow}</p>
            <h2 className="text-[30px] font-extrabold leading-tight tracking-[-.02em] text-[var(--s-text)]" data-testid="store-sidebar-title">{title}</h2></div>
          {gridKind && <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            <button type="button" onClick={() => setSbShow("all")} aria-pressed={sbShow === "all"} className={pill(sbShow === "all")}>All {base.length}</button>
            <button type="button" onClick={() => setSbShow("new")} aria-pressed={sbShow === "new"} className={pill(sbShow === "new")}>Not added</button>
            <button type="button" onClick={() => setSbShow("added")} aria-pressed={sbShow === "added"} className={pill(sbShow === "added")}>Added</button>
            <button type="button" onClick={() => setSbAz((v) => !v)} aria-pressed={sbAz} className={pill(sbAz)}>A–Z</button>
          </div>}
        </div>
        {!q && sideSel === "discover" && madeRow()}
        {q || gridKind
          ? (list.length ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4" data-testid="store-grid">{list.map(gridCard)}</ul>
            : <p className="rounded-[1.2rem] bg-[var(--s-surface)] p-10 text-center text-[15px] font-semibold text-[var(--s-sub)] ring-1 ring-[var(--s-line)]">{sideSel === "added" && !q ? "Nothing added here yet." : "Nothing matches that."}</p>)
          : sideSel === "tpl" && onUseTemplate ? <TemplateCards hub={tplHub} query={query} tone="store" onUse={onUseTemplate} />
          : sideSel === "conn" ? rows(connections)
          : sideSel === "packs" ? <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">{templates.map((t) => <li key={t.id}>{templateCard(t)}</li>)}</ul>
          : sideSel === "creators" && creators ? marketBody()
          : sideSel === "arcade" ? arcadeSection()
          : null}
      </div>;
    if (part === "nav") return sideNav;
    if (part === "main") return sideMain;
    return <div className="flex items-start gap-8" data-testid="store-sidebar-layout">
      <aside className="sticky top-0 w-[15rem] shrink-0 space-y-5 pb-6" aria-label="Store sections">{sideNav}</aside>
      {sideMain}
    </div>;
  };

  // ── Arise Arcade's section (Dec 15, 2026): the plugin to add, then every game; a game opens Arise Arcade on it ──
  /** Arise Arcade: every game, each its own plugin with its own Add button (Dec 16, 2026). Added games sit under
   *  Games in the hub's menu. Tapping a game opens its page here, like any plugin. */
  const arcadeSection = () => gameCount === 0 ? null : <div className="space-y-6" data-testid="store-arcade">
    {/* No Arise Arcade header card above the games (the owner, Dec 20, 2026: "get rid of this"). */}
    <Suspense fallback={<p className="py-10 text-center text-[14px] font-semibold text-[var(--s-sub)]">Loading the games…</p>}>
      <ArcadeShelf plugins={gamePlugins} query={query} ring={ring} action={(p) => action(p)} onOpen={(p) => setOpenId(p.id)} />
    </Suspense>
  </div>;

  // ── The quiet store's pages (design 9 home, design 1 everywhere else) and its two ways back out ──────────────
  // ── The phone store: "B · Big title" (the owner picked it, Dec 17, 2026) ──────────────────────────────────────
  // White and thin, so plugins show on the first screen: Back, a search button and the hub button on one line; the big
  // title with where plugins go beside it; the sections as plain words. Work, Life, Family and the sub-hubs moved into
  // the hub button's menu, search opens from its button, and the date, the counts and the dark Marketplace card are gone.
  const [phoneSearch, setPhoneSearch] = useState(false);
  const [phoneHubs, setPhoneHubs] = useState(false);
  const hubChoices: ("work" | "life" | "family")[] = teacher || familySpace || hub === "life" ? ["work", "life", "family"] : [here];
  const hubLong = (h: "work" | "life" | "family") => h === "family" ? "FamilyHub" : HUB_NAME[h];
  const whereName = inSpace ? inSpace.name : hubLong(here);
  /** Where plugins go: the hubs, then the open hub's sub-hubs. The phone's hub button and the computer's "Adding to"
   *  open it, so a plugin can be added to another hub on the spot (the owner, Dec 20, 2026). */
  const hubMenu = (done: () => void, where: string) => <>
    <div role="menu" aria-label="Add plugins to" onKeyDown={(e) => { if (e.key === "Escape") done(); }}
      className={`${where} z-[2] w-64 overflow-hidden rounded-2xl bg-[var(--s-surface)] py-1.5 shadow-[0_12px_40px_rgba(0,0,0,.18)] ring-1 ring-[var(--s-line)]`} data-testid="phone-store-hubs">
      <p className="px-4 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-[.06em] text-[var(--s-faint)]">Add plugins to</p>
      {hubChoices.map((h) => <button key={h} type="button" role="menuitemradio" aria-checked={h === here} onClick={h === here ? () => done() : () => switchHub(h)} data-testid={`plugin-store-hub-${h}`}
        className={`flex h-11 w-full items-center gap-2.5 px-4 text-left text-[16px] text-[var(--s-text)] active:bg-[var(--s-raised)] ${h === here ? "font-semibold" : ""}`}>
        <HubMark tone={h} className="h-[22px] w-[22px] shrink-0" /><span className="min-w-0 flex-1 truncate">{hubLong(h)}</span>{h === here && !subKids.length && <Check className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden />}
      </button>)}
      {subKids.length > 0 && <div className="border-t border-[var(--s-line)] pt-1" data-testid="plugin-store-subhubs">
        {[{ id: subRoot, name: `All of ${subRootName}`, href: subRootHref, color: "" }, ...subKids.map((k) => ({ id: k.id, name: k.name, href: hubHash(k.id), color: k.color }))].map((t) => {
          const on = t.id === subOpenId;
          return <button key={t.id} type="button" role="menuitemradio" aria-checked={on} onClick={on ? () => done() : () => openStoreIn(t.href)} data-testid={`plugin-store-subhub-${t.id}`}
            className={`flex h-10 w-full items-center gap-2.5 pl-[46px] pr-4 text-left text-[15px] text-[var(--s-text)] active:bg-[var(--s-raised)] ${on ? "font-semibold" : ""}`}>
            {t.color && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color }} />}<span className="min-w-0 flex-1 truncate">{t.name}</span>{on && <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden />}
          </button>;
        })}
      </div>}
    </div>
  </>;
  const [deskHubs, setDeskHubs] = useState(false);
  /** How large the store is drawn on a computer: smaller than the phone's sizes, so more fits (Dec 20, 2026). */
  const DESK_ZOOM = 0.78;
  /** The computer's header (design 1, Dec 20, 2026): Back, search and the hub on top, then the big title with "Adding to"
   *  (which opens the hub list), then the store's sections as words, the open one underlined, like the phone. */
  const deskHeader = () => <div className="mx-auto max-w-[1600px] px-12 pt-4" style={{ zoom: DESK_ZOOM }} data-testid="plugin-store-bar">
    <div className="flex h-12 items-center justify-between gap-4">
      <button ref={closeRef} type="button" onClick={close} aria-label={`Back to ${hubLong(here)}`} title={`Back to ${hubLong(here)}`}
        className={`-ml-2 inline-flex h-11 items-center rounded-full pr-3 text-[18px] font-medium text-[var(--s-text)] hover:bg-[var(--s-raised)] ${ring}`} data-testid="plugin-store-close">
        <ChevronLeft className="h-6 w-6 shrink-0" strokeWidth={2.2} aria-hidden />Back
      </button>
      <label className="relative block w-[320px] max-w-[40%]">
        <span className="sr-only">Search apps</span>
        <Search className="pointer-events-none absolute left-3.5 top-[0.7rem] h-[18px] w-[18px] text-[var(--s-faint)]" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" spellCheck={false}
          placeholder={`Search ${PLUGIN_COUNT_LABEL} apps and plugins`} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={`h-10 w-full rounded-xl border-0 !bg-[var(--s-raised)] pl-10 pr-10 text-[15px] !text-[var(--s-text)] outline-none placeholder:text-[var(--s-faint)] ${ring}`} data-testid="plugin-search" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className={`absolute right-1 top-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--s-faint)] hover:bg-[var(--s-line)] ${ring}`} data-testid="plugin-search-clear"><X className="h-4 w-4" /></button>}
      </label>
    </div>
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pt-3">
      <h1 className="text-[52px] font-extrabold leading-none tracking-[-.02em] text-[var(--s-text)]">{STORE_NAME}</h1>
      <span className="relative pb-1" data-testid="desk-store-where">
        {(hubChoices.length > 1 || subKids.length > 0)
          ? <button type="button" onClick={() => setDeskHubs((o) => !o)} aria-haspopup="menu" aria-expanded={deskHubs} aria-label={`Adding to ${whereName}. Change hub`}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--s-line)] py-1 pl-2 pr-3 text-[16px] text-[var(--s-sub)] hover:bg-[var(--s-raised)] ${ring}`} data-testid="desk-store-hub-btn">
              <HubMark tone={here} className="h-[22px] w-[22px] shrink-0" />Adding to <b className="font-semibold text-[var(--s-text)]">{whereName}</b><ChevronDown className="h-4 w-4 text-[var(--s-faint)]" strokeWidth={2.4} aria-hidden />
            </button>
          : <span className="text-[16px] text-[var(--s-sub)]">Adding to <b className="font-semibold text-[var(--s-text)]">{whereName}</b></span>}
        {deskHubs && <>
          <button type="button" aria-label="Close" tabIndex={-1} onClick={() => setDeskHubs(false)} className="fixed inset-0 z-[1] cursor-default bg-black/10" />
          {hubMenu(() => setDeskHubs(false), "absolute right-0 top-12")}
        </>}
      </span>
    </div>
    <div className="pt-5">{quietChips()}</div>
  </div>;
  const phoneHeader = () => <div className="px-5 pb-2" data-testid="plugin-store-bar">
    <div className="flex h-11 items-center justify-between">
      <button ref={closeRef} type="button" onClick={close} aria-label={`Back to ${hubLong(here)}`} title={`Back to ${hubLong(here)}`}
        className={`-ml-2 inline-flex h-11 items-center rounded-full pr-2 text-[17px] font-medium text-[var(--s-text)] active:opacity-60 ${ring}`} data-testid="plugin-store-close">
        <ChevronLeft className="h-6 w-6 shrink-0" strokeWidth={2.2} aria-hidden />Back
      </button>
      <span className="relative -mr-1.5 flex items-center gap-0.5">
        <button type="button" onClick={() => setPhoneSearch((o) => !o)} aria-label="Search plugins" aria-expanded={phoneSearch || !!query}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--s-text)] active:bg-[var(--s-raised)] ${ring}`} data-testid="phone-store-search-btn"><Search className="h-[21px] w-[21px]" strokeWidth={2.1} aria-hidden /></button>
        {(hubChoices.length > 1 || subKids.length > 0) && <button type="button" onClick={() => setPhoneHubs((o) => !o)} aria-haspopup="menu" aria-expanded={phoneHubs} aria-label={`Adding to ${whereName}. Change hub`}
          className={`inline-flex h-10 items-center gap-1 rounded-full px-1.5 active:bg-[var(--s-raised)] ${ring}`} data-testid="phone-store-hub-btn">
          <HubMark tone={here} className="h-[22px] w-[22px] shrink-0" /><ChevronDown className="h-4 w-4 text-[var(--s-faint)]" strokeWidth={2.4} aria-hidden />
        </button>}
        {phoneHubs && <>
          <button type="button" aria-label="Close" tabIndex={-1} onClick={() => setPhoneHubs(false)} className="fixed inset-0 z-[1] cursor-default bg-black/10" />
          {hubMenu(() => setPhoneHubs(false), "absolute right-0 top-11")}
        </>}
      </span>
    </div>
    <div className="flex items-baseline justify-between gap-3 pt-1">
      <h1 className="shrink-0 text-[30px] font-bold leading-tight tracking-[-.02em] text-[var(--s-text)]">{STORE_NAME}</h1>
      <span className="min-w-0 truncate text-[13.5px] text-[var(--s-sub)]" data-testid="phone-store-where">Adding to <b className="font-semibold text-[var(--s-text)]">{whereName}</b></span>
    </div>
    {(phoneSearch || !!query) && <div className="flex items-center gap-2 pt-2">
      <label className="relative block min-w-0 flex-1">
        <span className="sr-only">Search apps</span>
        <Search className="pointer-events-none absolute left-3 top-[0.7rem] h-[18px] w-[18px] text-[var(--s-faint)]" aria-hidden />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          placeholder={`Search ${PLUGIN_COUNT_LABEL} apps and plugins`} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={`h-10 w-full rounded-xl border-0 !bg-[var(--s-raised)] pl-10 pr-3 text-base !text-[var(--s-text)] outline-none placeholder:text-[var(--s-faint)] ${ring}`} data-testid="plugin-search" />
      </label>
      <button type="button" onClick={() => { setQuery(""); setPhoneSearch(false); }} className={`h-10 shrink-0 rounded-md px-1 text-[16px] text-[var(--s-text)] ${ring}`}>Cancel</button>
    </div>}
    <div className="pt-1.5">{quietChips()}</div>
  </div>;
  const spotHeader = () => <div className="spot-store-head" data-testid="plugin-store-bar">
    <section className="spot-band">
      <div className="spot-row">
        <button ref={closeRef} type="button" onClick={close} className="spot-round" aria-label={`Back to ${hubLong(here)}`} data-testid="plugin-store-close">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <p className="spot-screen">{STORE_NAME}</p>
        {(hubChoices.length > 1 || subKids.length > 0) && <span className="relative">
          <button type="button" onClick={() => setPhoneHubs((o) => !o)} aria-haspopup="menu" aria-expanded={phoneHubs} aria-label={`Adding to ${whereName}. Change hub`} className="spot-pill spot-pill-store" data-testid="phone-store-hub-btn">
            <span className="max-w-[8.5rem] truncate">{whereName}</span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {phoneHubs && <>
            <button type="button" aria-label="Close" tabIndex={-1} onClick={() => setPhoneHubs(false)} className="fixed inset-0 z-[1] cursor-default bg-black/10" />
            {hubMenu(() => setPhoneHubs(false), "absolute right-0 top-11")}
          </>}
        </span>}
      </div>
      <h1 className="spot-store-title">{PLUGIN_COUNT_LABEL} plugins. Add what you need.</h1>
      <label className="spot-store-search">
        <Search className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          aria-label="Search plugins" placeholder="Search plugins" onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} data-testid="plugin-search" />
        {!!query && <button type="button" onClick={() => setQuery("")} className="shrink-0 text-[15px] text-[#e4e4e7]">Cancel</button>}
      </label>
    </section>
    <div className="spot-store-chips">{quietChips()}</div>
  </div>;
  /** Spotlight's Today: the plugin of the day as a dark card, then the first plugins in one white card. */
  const spotDiscover = (p: Plugin | null | undefined, getting: Plugin[]) => <>
    {p && <div onClick={() => setOpenId(p.id)} className="spot-pick" data-testid="spot-store-pick">
      <p className="spot-pick-eyebrow">Pick of the week</p>
      <p className="spot-pick-name">{p.name}</p>
      <p className="spot-pick-line">{p.tagline || p.description}</p>
      <span className="spot-pick-act" onClick={(e) => e.stopPropagation()}>{action(p, true, true)}</span>
    </div>}
    {getting.length > 0 && <div className="spot-store-list" data-testid="quiet-store-getting-started">{rows(getting)}</div>}
  </>;
  /** The phone's home: the picked collections, every section, then plugins people made. */
  const phoneHome = (getting: Plugin[]) => {
    if (front !== "cards") return <div className="space-y-4" data-testid="phone-store-home">{frontSwitch()}{frontPage()}{madeRow()}</div>;
    return <div className="space-y-7" data-testid="phone-store-home">
      {frontSwitch()}
      {spotStore ? <>{spotDiscover(spotlight, (getting.length ? getting : todayPicks).slice(0, 6))}{pickedCollections()}{browseAll()}</> : discoverPhone(spotlight)}
      {madeRow()}
      {creators && !sellOn && <button type="button" onClick={() => goSide({ view: "creators" })} data-testid="phone-store-market"
        className={`flex w-full items-center gap-3.5 border-y border-[var(--s-line)] py-3.5 text-left ${ring}`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[0.95rem] border border-[var(--s-line)] text-[var(--s-text)]"><UsersTile className="h-6 w-6" strokeWidth={1.9} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold text-[var(--s-text)]">Marketplace</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[var(--s-sub)]">Templates made by people like you: Google Sheets, Excel, docs and more, checked by Arise.</span></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-[var(--s-faint)]" aria-hidden />
      </button>}
    </div>;
  };
  const quietHome = () => {
    const getting = (quickAdds.length ? quickAdds : todayPicks).slice(0, 4);
    const sec = (title: string, list: Plugin[], seeAll?: () => void) => list.length > 0 && <section className="space-y-3">
      <div className="flex items-baseline justify-between"><h3 className="text-[16px] font-bold text-[var(--s-text)]">{title}</h3>
        {seeAll && <button type="button" onClick={seeAll} className={`text-[13px] text-[var(--s-sub)] hover:text-[var(--s-text)] ${ring}`}>See all</button>}</div>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{list.map(gridCard)}</ul>
    </section>;
    if (phoneStore) return phoneHome(getting);
    return <div className="space-y-7" data-testid="quiet-store-home">
      <div><p className="text-[14px] text-[var(--s-sub)]">{todayLabel}</p><h2 className="mt-1 text-[34px] font-bold leading-tight tracking-[-.015em] text-[var(--s-text)]">Today</h2></div>
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {creators && CREATOR_STORE_OPEN && <MarketPromo onOpen={() => goSide({ view: "creators" })} ring={ring} />}
        {!(creators && CREATOR_STORE_OPEN) && spotlight && <div onClick={() => setOpenId(spotlight.id)}
          className="flex cursor-pointer flex-col items-start gap-3 rounded-[14px] bg-[#37352f] p-5 text-left text-white lg:min-h-[180px] lg:flex-row lg:items-end lg:gap-4 lg:p-6" data-testid="quiet-store-hero">
          <span className="min-w-0 flex-1"><span className="block text-[12px] uppercase tracking-[.12em] text-white/80">Plugin of the day</span>
            <span className="mt-1.5 block">{openName(spotlight.id, spotlight.name, "block text-[24px] font-bold leading-tight lg:text-[30px]")}</span>
            <span className="mt-1 line-clamp-2 text-[15px] text-white/85">{spotlight.tagline || spotlight.description}</span></span>
          <span onClick={(e) => e.stopPropagation()}>{action(spotlight, true, true)}</span>
        </div>}
        {getting.length > 0 && <div className="flex flex-col gap-2.5 rounded-[14px] border border-[var(--s-line)] p-4" data-testid="quiet-store-getting-started">
          <p className="font-bold text-[var(--s-text)]">Getting started</p>
          {getting.map((p) => <div key={p.id} className="flex items-center gap-2.5">
            <button type="button" onClick={() => setOpenId(p.id)} className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${ring}`}><Tile p={p} /><span className="truncate text-[14px] text-[var(--s-text)]">{p.name}</span></button>
            <span className="shrink-0">{action(p)}</span>
          </div>)}
        </div>}
      </div>
      {creators && <button type="button" onClick={() => goSide({ view: "creators" })} data-testid="quiet-store-market"
        className={`flex w-full items-center gap-4 rounded-[14px] border border-[var(--s-line)] p-4 text-left hover:bg-[var(--s-raised)] ${ring}`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#37352f] text-white"><UsersTile className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold text-[var(--s-text)]">Marketplace</span>
          <span className="block text-[14px] text-[var(--s-sub)]">Templates, files and custom GPTs people make and sell: Google Sheets, Excel, docs, pictures and more. Sell yours with no Arise fees during the founders special.</span></span>
        <span className="hidden shrink-0 rounded-full bg-[var(--s-raised)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--s-text)] sm:inline">Open</span>
      </button>}
      {sec("Picked by Arise", todayPicks.slice(0, 8))}
      {sec(TIER_NAME.premium, premiumList.slice(0, 4), () => goSide({ tier: "premium" }))}
    </div>;
  };
  /** "menu": the store's sections as chips in the page (the hub's side menu is beside the store). */
  const quietChips = () => {
    const c = (key: string, label: string, go: () => void) => { const on = !query.trim() && sideSel === key;
      // On a phone the sections are plain words, the open one dark (the owner picked "B · Big title", Dec 17, 2026).
      if (phoneStore) return <button key={key} type="button" onClick={go} aria-pressed={on} className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md text-[16px] transition-colors ${ring} ${on ? "font-semibold text-[var(--s-text)]" : "font-medium text-[var(--s-faint)]"}`}>{label}</button>;
      // On a computer the same words, larger, the open one underlined (design 1, Dec 20, 2026).
      if (wide) return <button key={key} type="button" onClick={go} aria-pressed={on} className={`-mb-px inline-flex h-11 shrink-0 items-center whitespace-nowrap border-b-[3px] text-[19px] transition-colors ${ring} ${on ? "border-[var(--s-text)] font-bold text-[var(--s-text)]" : "border-transparent font-medium text-[var(--s-faint)] hover:text-[var(--s-text)]"}`}>{label}</button>;
      return <button key={key} type="button" onClick={go} aria-pressed={on} className={`inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] transition-colors ${ring} ${on ? "bg-[#37352f] text-white" : "bg-[#f1f1ef] text-[#37352f] hover:bg-[#ebebea]"}`}>{label}</button>; };
    return <nav aria-label="Store sections" className={`-mx-5 flex overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 ${phoneStore ? "gap-5" : wide ? "gap-x-7 border-b border-[var(--s-line)]" : "gap-1.5"}`} data-testid="quiet-store-chips">
      {c("discover", phoneStore || wide ? "Discover" : "Today", () => goSide({}))}
      {c("premium", TIER_NAME.premium, () => goSide({ tier: "premium" }))}
      {gameCount > 0 && c("arcade", ARCADE_NAME, () => goSide({ arcade: true }))}
      {creators && c("creators", "Marketplace", () => goSide({ view: "creators" }))}
      {onUseTemplate && c("tpl", "Templates", () => goSide({ tpl: true }))}
      {templates.length > 0 && c("packs", "Packs", () => goSide({ view: "templates" }))}
      {connections.length > 0 && c("conn", "Connections", () => goSide({ conn: true }))}
      {!wide && shelvesOf("mini").map((sh) => c(`shelf:${sh}`, sh, () => goSide({ tier: "mini", category: sh })))}
      {wide && sideSel.startsWith("shelf:") && c(sideSel, sideSel.slice(6), () => undefined)}
      {c("added", `Added · ${installedCount}`, () => goSide({ view: "installed" }))}
    </nav>;
  };
  const quietBody = () => {
    const body = !query.trim() && sideSel === "discover" ? quietHome() : sidebarView("main");
    if (phoneStore) return <div className="pb-[calc(env(safe-area-inset-bottom,0px)+7rem)]" data-testid="phone-store-body">{body}</div>;
    return <div className="space-y-6 pb-6">{quietChips()}{body}</div>;
  };

  // Rendered on the page itself, outside the hub, so the hub's theme (a dark look, night mode) can't
  // repaint its own light and night colors (that left dark words on dark boxes).
  return createPortal(<div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-[80] flex flex-col bg-[var(--s-bg)] text-[var(--s-text)] outline-none" data-quiet-store={quietStore ? storeLook : undefined} data-phone-store={phoneStore ? "" : undefined} data-quiet-night={quietStore && night ? "" : undefined}
    style={quietStore ? { ...vars, ...(hubMenuRight ? { left: hubMenuRight } : {}) } : vars} role="dialog" aria-modal="true" aria-label={`Arise ${STORE_NAME} for ${HUB_NAME[hub]}`} data-testid="plugin-store" data-store-front={theme ? front : undefined} data-plugin-store>
    {/* A plain header like the App Store's: a large title on the page colour, then search. */}
    <header className={`shrink-0 pt-[var(--sat,env(safe-area-inset-top,0px))] ${spotStore ? "relative z-10 bg-[#18181b]" : phoneStore ? "relative z-10 bg-[var(--s-bg)]" : "border-b border-[var(--s-line)] bg-[var(--s-bg)]/95 backdrop-blur-xl"}`}>
      {spotStore ? spotHeader() : phoneStore ? phoneHeader() : wide ? deskHeader() : <div className="mx-auto max-w-[1100px] px-5 sm:px-8 lg:flex lg:max-w-[1280px] lg:flex-wrap lg:items-center lg:gap-x-5 lg:gap-y-2 lg:px-12 lg:py-3" data-testid="plugin-store-bar">
        {/* Back to the hub, top left like every iPhone screen, always below the clock (pt above uses --sat). */}
        <div className="flex h-14 items-center gap-2 lg:contents">
          <button ref={closeRef} type="button" onClick={close} aria-label={`Back to ${familySpace ? "FamilyHub" : HUB_NAME[hub]}`} title={`Back to ${familySpace ? "FamilyHub" : HUB_NAME[hub]}`}
            className={`-ml-2.5 inline-flex h-11 min-w-0 shrink items-center gap-0.5 rounded-full pl-1 pr-3 text-[17px] font-semibold lg:order-1 lg:h-9 lg:shrink-0 lg:text-[15px] text-[var(--s-accent-text)] transition-colors hover:bg-[var(--s-raised)] active:opacity-60 ${ring}`} data-testid="plugin-store-close">
            <ChevronLeft className="h-7 w-7 shrink-0" strokeWidth={2.2} aria-hidden />{/* On a phone the hub's name is said once, in "Adding to" just below (the owner, Dec 5, 2026), so this is just Back. */}<span className="truncate">{phoneStore ? "Back" : familySpace ? "FamilyHub" : HUB_NAME[hub]}</span>
          </button>
          {(teacher || familySpace || hub === "life") && <nav aria-label="Which hub" className={`ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--s-raised)] p-0.5 lg:order-[8] ${sidebarOn ? "lg:ml-0" : "lg:ml-auto"}`}>
            {(["work", "life", "family"] as const).map((h) => <button key={h} type="button" onClick={h === here ? undefined : () => switchHub(h)} aria-current={h === here ? "page" : undefined} aria-label={h === "family" ? "FamilyHub" : HUB_NAME[h]} data-testid={`plugin-store-hub-${h}`}
              className={`inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-semibold transition-colors ${ring} ${h === here ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-sm" : "text-[var(--s-sub)]"}`}>
              <HubMark tone={h} className="h-4 w-4 shrink-0" />{h === "family" ? "Family" : h === "work" ? "Work" : "Life"}
            </button>)}
          </nav>}
        </div>
        {subKids.length > 0 && <div className="mb-2 lg:order-[9] lg:mb-0" data-testid="plugin-store-subhubs">
          <nav aria-label="Add plugins to" title={`Plugins you add go into ${inSpace ? inSpace.name : `all of ${subRootName}`}`} className="flex min-w-0 items-end gap-5 overflow-x-auto border-b border-[var(--s-line)] [scrollbar-width:none] lg:gap-4 lg:border-b-0">
            {[{ id: subRoot, name: "All", href: subRootHref, color: "" }, ...subKids.map((k) => ({ id: k.id, name: k.name, href: hubHash(k.id), color: k.color }))].map((t) => {
              const on = t.id === subOpenId;
              return <button key={t.id} type="button" onClick={on ? undefined : () => openStoreIn(t.href)} aria-current={on ? "page" : undefined} aria-label={t.color ? t.name : `All of ${subRootName}`} data-testid={`plugin-store-subhub-${t.id}`}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 border-b-[3px] px-0.5 text-[14px] transition-colors lg:h-8 lg:text-[13px] ${ring} ${on ? "border-[var(--s-accent)] font-extrabold text-[var(--s-text)]" : "border-transparent font-semibold text-[var(--s-sub)] hover:text-[var(--s-text)]"}`}>
                {t.color && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: t.color }} />}{t.name}
              </button>;
            })}
          </nav>
          <p className={`pt-2 text-[12.5px] font-medium text-[var(--s-faint)] lg:hidden ${phoneStore ? "hidden" : ""}`}>Plugins you add go into <b className="text-[var(--s-sub)]">{inSpace ? inSpace.name : `all of ${subRootName}`}</b>.</p>
        </div>}
        {/* On a computer the title, the tabs and search share one row (the "Today" design, prototype 1, Dec 3, 2026). */}
        <div className="lg:contents" data-testid="plugin-store-toprow">
        <div className="flex items-end justify-between gap-3 pb-3 lg:order-2 lg:shrink-0 lg:pb-0">
          <h1 className="shrink-0 whitespace-nowrap text-[32px] font-bold leading-none tracking-[-.02em] text-[var(--s-text)] sm:text-[36px] lg:text-[22px]">{STORE_NAME}</h1>
          <span className="pb-1 text-right text-[13px] font-medium leading-tight text-[var(--s-faint)] lg:hidden" data-testid="store-app-count">{premiumCount} premium · {miniCount.toLocaleString()} mini<span className="block">{gameCount} games</span></span>
        </div>
        <label className="relative block pb-3 lg:order-4 lg:ml-auto lg:min-w-[170px] lg:max-w-[320px] lg:flex-1 lg:pb-0">
          <span className="sr-only">Search apps</span>
          <Search className="pointer-events-none absolute left-3 top-[1.1rem] h-[18px] w-[18px] text-[var(--s-faint)] lg:top-[0.6rem]" />
          {/* 16px text, so an iPhone doesn't zoom the page when the box is tapped. In the store's own colors, day and night: the
              hub's night rule for every text box (.todo-night input) made it a navy box on the store's grey (Dec 12, 2026). */}
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            placeholder={tier === "all" ? `Search ${PLUGIN_COUNT_LABEL} apps and plugins` : `Search ${tier === "premium" ? premiumCount : tier === "game" ? gameCount : miniCount} ${TIER_NAME[tier].toLowerCase()}`}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className={`h-11 w-full rounded-xl border-0 !bg-[var(--s-raised)] pl-10 pr-11 text-base lg:h-9 lg:rounded-full lg:text-[14px] !text-[var(--s-text)] outline-none placeholder:text-[var(--s-faint)] ${ring}`}
            data-testid="plugin-search" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className={`absolute right-1.5 top-1.5 lg:top-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--s-faint)] hover:bg-[var(--s-line)] ${ring}`} data-testid="plugin-search-clear"><X className="h-4 w-4" /></button>}
        </label>
        {/* Premium plugins and Mini plugins: one gallery, shown together or apart. */}
        <div className={`flex gap-0.5 overflow-x-auto rounded-2xl bg-[var(--s-raised)] p-1 [scrollbar-width:none] sm:gap-1 lg:order-3 lg:min-w-0 lg:rounded-full lg:p-0.5 ${phoneStore ? "hidden" : sidebarOn || quietStore ? "lg:hidden" : ""}`} role="group" aria-label="Kind of plugin" data-testid="plugin-tiers">
          {(["all", "premium", "mini"] as const).map((t) => <button key={t} type="button" onClick={() => pickTier(t)} aria-pressed={!tplOn && !connOn && !arcOn && tier === t}
            className={`h-10 min-w-0 flex-auto whitespace-nowrap rounded-xl px-1.5 text-[13px] font-bold transition-colors sm:px-2.5 sm:text-[14px] lg:h-8 lg:rounded-full lg:px-3.5 lg:text-[14px] ${ring} ${!tplOn && !connOn && !arcOn && tier === t ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_1px_4px_rgba(0,0,0,.12)]" : "text-[var(--s-sub)]"}`} data-testid={`plugin-tier-btn-${t}`}>
            {t === "all" ? "Discover" : t === "premium" ? "Premium" : "Mini"}
          </button>)}
          {onUseTemplate && <button type="button" onClick={() => { setTplOn(true); setConnOn(false); setArcOn(false); setCategory(null); setView("discover"); }} aria-pressed={tplOn}
            className={`h-10 min-w-0 flex-auto whitespace-nowrap rounded-xl px-1.5 text-[13px] font-bold transition-colors sm:px-2.5 sm:text-[14px] lg:h-8 lg:rounded-full lg:px-3.5 lg:text-[14px] ${ring} ${tplOn ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_1px_4px_rgba(0,0,0,.12)]" : "text-[var(--s-sub)]"}`} data-testid="plugin-tier-btn-templates">
            Templates
          </button>}
          {gameCount > 0 && <button type="button" onClick={() => { setArcOn(true); setTplOn(false); setConnOn(false); setCategory(null); setView("discover"); }} aria-pressed={arcOn}
            className={`h-10 min-w-0 flex-auto whitespace-nowrap rounded-xl px-1.5 text-[13px] font-bold transition-colors sm:px-2.5 sm:text-[14px] lg:h-8 lg:rounded-full lg:px-3.5 lg:text-[14px] ${ring} ${arcOn ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_1px_4px_rgba(0,0,0,.12)]" : "text-[var(--s-sub)]"}`} data-testid="plugin-tier-btn-arcade">
            Arcade
          </button>}
          {connections.length > 0 && <button type="button" onClick={() => { setConnOn(true); setTplOn(false); setArcOn(false); setCategory(null); setView("discover"); }} aria-pressed={connOn}
            className={`h-10 min-w-0 flex-auto whitespace-nowrap rounded-xl px-1.5 text-[13px] font-bold transition-colors sm:px-2.5 sm:text-[14px] lg:h-8 lg:rounded-full lg:px-3.5 lg:text-[14px] ${ring} ${connOn ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_1px_4px_rgba(0,0,0,.12)]" : "text-[var(--s-sub)]"}`} data-testid="plugin-tier-btn-connections" aria-label="Connections">
            <span className="sm:hidden">Connect</span><span className="hidden sm:inline">Connections</span>
          </button>}
        </div>
        </div>
        {/* Today or Sidebar: the two ways to see the store on a computer. */}
        {wide && !quietStore && <div role="group" aria-label="Store layout" className="hidden shrink-0 items-center gap-0.5 rounded-full bg-[var(--s-raised)] p-0.5 lg:order-[5] lg:inline-flex" data-testid="store-layout-switch">
          {(["today", "sidebar"] as const).map((l) => <button key={l} type="button" onClick={() => setLayout(l)} aria-pressed={layout === l} title={l === "today" ? "Today: the magazine-style home" : "Sidebar: shelves on the left, a grid of plugins"}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors ${ring} ${layout === l ? "bg-[var(--s-surface)] text-[var(--s-text)] shadow-sm" : "text-[var(--s-sub)]"}`} data-testid={`store-layout-${l}`}>
            {l === "today" ? <LayoutGrid className="h-4 w-4" aria-hidden /> : <PanelLeft className="h-4 w-4" aria-hidden />}{l === "today" ? "Today" : "Sidebar"}
          </button>)}
        </div>}
        <div aria-hidden className={`hidden lg:order-[6] lg:h-0 lg:basis-full ${sidebarOn || quietStore ? "" : "lg:block"}`} />
        {/* The chips scroll sideways; they start on the same edge as the title. */}
        {sidebarOn || quietStore ? null : connOn ? <p className="py-3 text-[14px] text-[var(--s-sub)] lg:order-[7] lg:py-0 lg:text-[13px]">Connect the apps you already use: Google, your calendars, email and your iPhone. They aren't plugins in your menu; find them here or under ⋯ → Connections.</p>
        : arcOn ? <p className="py-3 text-[14px] text-[var(--s-sub)] lg:order-[7] lg:py-0 lg:text-[13px]">Games for a break, each its own plugin: add the ones you like and they go under {GAMES_GROUP} in your menu. Play the computer or challenge someone you know in Arise.</p>
        : tplOn ? <p className="py-3 text-[14px] text-[var(--s-sub)] lg:order-[7] lg:py-0 lg:text-[13px]">Tables with formulas. Pick one and you get your own copy to change any way you like.</p>
        : <div className="-mx-5 flex gap-2 overflow-x-auto overscroll-x-contain px-5 py-3 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden lg:order-[7] lg:py-0" role="group" aria-label="Show" data-testid="plugin-chips">
          <button type="button" onClick={() => { setView("discover"); setCategory(null); }} aria-pressed={view === "discover" && !category} className={chip(view === "discover" && !category)}>{tier === "all" ? "Home" : "Everything"}</button>
          {templates.length > 0 && <button type="button" onClick={() => { setView("templates"); setCategory(null); }} aria-pressed={view === "templates"} className={chip(view === "templates")} data-testid="plugin-store-templates">Packs</button>}
          <button type="button" onClick={() => { setView("installed"); setCategory(null); }} aria-pressed={view === "installed"} className={chip(view === "installed")} data-testid="plugin-store-added">Added · {installedCount}</button>
          {creators && <button type="button" onClick={() => { setView("creators"); setCategory(null); }} aria-pressed={view === "creators"} className={chip(view === "creators")} data-testid="plugin-store-creators">Marketplace{!CREATOR_STORE_OPEN && <span className="ml-1.5 rounded-full bg-[var(--s-accent-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--s-accent-text)]">Soon</span>}</button>}
          {chipShelves.map((c) => <button key={c} type="button" onClick={() => { setView("discover"); setCategory(c === category ? null : c); }} aria-pressed={category === c} className={chip(category === c)} data-testid="plugin-shelf-chip">{c}</button>)}
        </div>}
      </div>}
    </header>

    {/* On a computer the whole store is drawn at DESK_ZOOM, so it isn't huge and more fits on a row (the owner, Dec 20,
        2026: "everything is HUGE on the desktop version"). */}
    <main ref={listRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [-webkit-overflow-scrolling:touch]" style={wide ? { zoom: DESK_ZOOM } : undefined} data-desk-zoom={wide ? DESK_ZOOM : undefined}>
      <div className="mx-auto max-w-[1100px] px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-5 sm:px-8 lg:max-w-[1280px] lg:px-12 lg:pt-5" style={wide ? { maxWidth: 1600 } : undefined}>
        {wide ? <div className="mx-auto max-w-[1504px]" data-testid="desk-store-body">{!query.trim() && sideSel === "discover" ? <div className="space-y-6">{frontSwitch()}{frontPage() ?? discoverDesktop(spotlight)}</div> : sidebarView("main")}</div>
        : quietStore ? quietBody() : sidebarOn ? sidebarView() : <div className="space-y-9 lg:space-y-7">
          {arcOn ? <section aria-label={ARCADE_NAME} data-testid="plugin-arcade">{arcadeSection()}</section>
          : connOn ? <section aria-label="Connections" data-testid="plugin-connections">{rows(searchPlugins(connections, query))}</section>
          : tplOn && onUseTemplate ? <section aria-label="Templates" data-testid="plugin-templates"><TemplateCards hub={tplHub} query={query} tone="store" onUse={onUseTemplate} /></section> : <>
          {/* On a computer, home opens on "Today" (prototype 1, Dec 3, 2026): the Plugin of the day large, two more
              picks beside it, a list of Arise's picks and small plugins added in one tap. Phones keep the card below. */}
          {/* The admin changes the top card, the rows and the pinned Plugin Maker plugins for everyone (shared/storeLayout.ts). */}
          {user?.isAdmin && token && browsing && tier === "all" && view === "discover" && <div className="flex justify-end">
            <button type="button" onClick={() => setEditLayout(true)} className={`inline-flex h-9 items-center rounded-full bg-[var(--s-raised)] px-4 text-[13.5px] font-semibold text-[var(--s-text)] ${ring}`} data-testid="store-edit-layout">Edit the store</button>
          </div>}
          {editLayout && token && <StoreLayoutEditor token={token} layout={shop} all={live.map((p) => ({ id: p.id, name: p.name, tagline: p.tagline }))} onClose={() => setEditLayout(false)} say={setNote} />}
          {browsing && tier === "all" && view === "discover" && spotlight && <div className="hidden lg:block">{todaySection(spotlight)}</div>}
          {browsing && tier === "all" && view === "discover" && <div className="space-y-4 lg:hidden">{frontSwitch()}{frontPage() ?? discoverPhone(spotlight)}</div>}

          {view === "creators" && creators && !CREATOR_STORE_OPEN && !creatorPreview && <CreatorComingSoon isAdmin={!!user?.isAdmin} onPreview={() => setCreatorPreview(true)} />}
          {view === "creators" && creators && (CREATOR_STORE_OPEN || creatorPreview) && marketBody()}

          {/* How the gallery is grouped, at a glance: a tile for each group. */}
          {view === "discover" && browsing && tier === "all" && <section aria-labelledby="ps-cats" data-testid="plugin-categories" className="hidden lg:block">
            <h2 id="ps-cats" className={`mb-3 ${heading}`}>Browse by category</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{shelvesOf("mini").map(categoryTile)}</div>
          </section>}

          {view === "discover" && browsing && tier === "all" && madeRow()}
          {/* Marketplace: plugins others make (and the way to make and sell your own). */}
          {view === "discover" && browsing && tier === "all" && creators && <section aria-labelledby="ps-creators" data-testid="plugin-creators-row" className={sellOn ? "hidden lg:block" : undefined}>
            <button type="button" onClick={() => { setView("creators"); setCategory(null); setMarketOpen(undefined); }} className={`flex w-full items-center gap-4 rounded-2xl border border-[var(--s-line)] p-4 text-left ${ring}`} style={{ background: "linear-gradient(135deg, var(--s-accent-soft), var(--s-surface))" }}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[0.95rem] bg-[var(--s-accent)] text-[var(--s-on-accent)]"><UsersTile className="h-7 w-7" /></span>
              <span className="min-w-0 flex-1"><span id="ps-creators" className="block text-[17px] font-bold text-[var(--s-text)]">Marketplace</span><span className="block text-[14px] text-[var(--s-sub)]">{CREATOR_STORE_OPEN ? "Templates and plugins people make and sell, checked by Arise. Sell your own." : "Make your own plugin and sell it to everyone on Arise."}</span></span>
              {CREATOR_STORE_OPEN ? <span className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--s-surface)] px-3 py-1.5 text-[13px] font-bold text-[var(--s-accent-text)] sm:inline-flex"><HammerTile className="h-4 w-4" />Sell yours</span>
                : <span className="shrink-0 rounded-full bg-[var(--s-accent)] px-3 py-1.5 text-[12px] font-bold uppercase tracking-wide text-[var(--s-on-accent)]" data-testid="plugin-creators-soon">Coming soon</span>}
            </button>
          </section>}

          {view === "templates" && <section aria-live="polite" className="space-y-8">
            {templates.some((t) => t.industry) && <div data-testid="plugin-bundles-by-job">
              <h2 className={`mb-1 ${heading}`}>Bundles by job</h2>
              <p className="mb-4 max-w-md text-sm text-[var(--s-sub)]">Pick your line of work and add everything it needs in one tap. Remove any you don't need afterward.</p>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{templates.filter((t) => t.industry).map((t) => <li key={t.id}>{templateCard(t)}</li>)}</ul>
            </div>}
            {templates.some((t) => !t.industry) && <div>
              <h2 className={`mb-1 ${heading}`}>Plugin packs</h2>
              <p className="mb-4 max-w-md text-sm text-[var(--s-sub)]">Everything for one part of life or work in a single tap. Open a pack to see what's in it, then add them all.</p>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{templates.filter((t) => !t.industry).map((t) => <li key={t.id}>{templateCard(t)}</li>)}</ul>
            </div>}
          </section>}

          {/* Packs first: the quickest way to set a hub up. */}
          {view === "discover" && browsing && tier === "all" && templates.length > 0 && <section aria-labelledby="ps-packs" data-testid="plugin-packs-row">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div><h2 id="ps-packs" className={heading}>Bundles & packs</h2><p className="mt-0.5 text-sm text-[var(--s-sub)]">Everything for your job, added in one tap.</p></div>
              <button type="button" onClick={() => { setView("templates"); setCategory(null); }} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold text-[var(--s-accent-text)] ${ring}`} data-testid="plugin-packs-all">See all {templates.length}</button>
            </div>
            <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-5 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">{templates.map((t) => <li key={t.id} className="w-[18rem] shrink-0 snap-start">{templateCard(t)}</li>)}</ul>
          </section>}

          {/* Browsing everything: Premium plugins first, as a row of cards, then the Mini plugins shelf by shelf. */}
          {view !== "templates" && browsing && tier === "all" && <>
            <section className="space-y-3" aria-label={TIER_NAME.premium}>
              {tierHead("premium", true)}
              {posterRail(premiumList)}
            </section>
            {onUseTemplate && <section className="space-y-3" aria-label="Templates" data-testid="plugin-tier-templates">
              <div className="flex items-end justify-between gap-3"><div className="min-w-0">
                <h2 className="text-[26px] font-bold leading-tight tracking-[-.015em] text-[var(--s-text)] lg:text-[21px]">Templates<span className="ml-2 text-[15px] font-medium text-[var(--s-faint)]">{tplCatalog.length}</span></h2>
                <p className="mt-0.5 text-sm text-[var(--s-sub)]">Tables with formulas: budgets, trackers and planners that do the math.</p></div>
                <button type="button" onClick={() => { setTplOn(true); setCategory(null); }} className={`-mr-2 inline-flex h-9 shrink-0 items-center rounded-full px-2 text-[15px] font-medium text-[var(--s-accent-text)] ${ring}`}>See all</button></div>
              <TemplateCards hub={tplHub} tone="store" limit={4} onUse={onUseTemplate} />
            </section>}
            <section className="space-y-6" aria-label={TIER_NAME.mini}>
              {tierHead("mini", true)}
              {shelvesOf("mini").map((s) => shelf("mini", s))}
            </section>
          </>}
          {view !== "templates" && browsing && tier !== "all" && <section className="space-y-6" aria-label={TIER_NAME[tier]}>
            {tierHead(tier, false)}
            {shelvesOf(tier).map((s) => shelf(tier, s, tier === "premium" ? 99 : PER_CATEGORY))}
          </section>}

          {view !== "templates" && view !== "creators" && !browsing && <section aria-live="polite" className="space-y-7">
            <h2 className={heading} data-testid="plugin-results-title">
              {view === "installed" ? `Added to your ${HUB_NAME[hub]}` : category ?? (query.trim() ? "Results" : tier === "all" ? "Everything" : TIER_NAME[tier])}
              <span className="ml-2 text-[15px] font-medium text-[var(--s-faint)]">{shown.length}{query.trim() ? ` · “${query.trim()}”` : ""}</span>
            </h2>
            {shown.length
              // Results come in two groups, Premium plugins then Mini plugins, best match first in each.
              ? (["premium", "mini", "game"] as const).map((t) => {
                  const group = shown.filter((p) => p.tier === t);
                  if (!group.length) return null;
                  return <div key={t} data-testid={`plugin-results-${t}`}>
                    {(tier === "all" || view === "installed") && !category && <h3 className="mb-1 text-[13px] font-bold uppercase tracking-[.12em] text-[var(--s-faint)]">{TIER_NAME[t]} · {group.length}</h3>}
                    {rows(group)}
                  </div>;
                })
              : <div className="mt-3 rounded-[1.4rem] bg-[var(--s-surface)] p-10 text-center ring-1 ring-[var(--s-line)]">
                  <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--s-raised)] text-[var(--s-accent-text)]"><Search className="h-5 w-5" /></span>
                  <p className="text-[15px] font-semibold text-[var(--s-text)]">{view === "installed" ? "Nothing added here yet." : `No ${tier === "all" ? "plugins" : TIER_NAME[tier].toLowerCase()} match that.`}</p>
                  <p className="mt-1 text-sm text-[var(--s-sub)]">{view === "installed" ? "Tap Browse to add your first one." : tier !== "all" && query.trim() ? "Try All, or another word." : "Try another word."}</p>
                  {view !== "installed" && tier !== "all" && query.trim() && <button type="button" onClick={() => pickTier("all")} className={`mt-4 inline-flex h-10 items-center rounded-full px-4 text-sm font-bold ${soft} ${ring}`} data-testid="plugin-search-all">Search everything</button>}
                </div>}
          </section>}
          </>}
        </div>}
      </div>
    </main>

    {running && ((kit && kitDef(running)) || (notesApp && runningNotesApp)) && <div className="fixed inset-0 z-[87] flex flex-col bg-[var(--s-bg)]" role="dialog" aria-modal="true" aria-label={kitDef(running)?.name || runningNotesApp?.name} data-testid="kit-running">
      <div className="shrink-0 border-b border-[var(--s-line)] bg-[var(--s-surface)] pt-[var(--sat,env(safe-area-inset-top,0px))]"><div className="mx-auto flex h-14 max-w-[1100px] items-center gap-2 px-3 sm:px-6">
        <button type="button" onClick={() => setRunning(null)} aria-label={`Back to the ${STORE_NAME}`} className={`-ml-1 inline-flex h-11 items-center gap-0.5 rounded-full pl-1 pr-3 text-[17px] font-semibold text-[var(--s-accent-text)] hover:bg-[var(--s-raised)] active:opacity-60 ${ring}`} data-testid="kit-back"><ChevronLeft className="h-7 w-7 shrink-0" strokeWidth={2.2} aria-hidden />{STORE_NAME}</button>
        <span className="ml-auto text-xs font-bold uppercase tracking-[.14em] text-[var(--s-faint)]">{HUB_NAME[hub]} app</span>
      </div></div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"><div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
        {kit && kitDef(running) && <KitPlugin key={running} def={kitDef(running)!} records={kit.records} setRecords={kit.setRecords} today={kit.today} makeId={kit.makeId} say={setNote} />}
        {notesApp && runningNotesApp && <NotesKitApp key={running} name={runningNotesApp.name} blurb={runningNotesApp.description} notes={notesApp.notes[running] ?? []} setNotes={(update) => notesApp.setNotes(running, update)} makeId={notesApp.makeId} say={setNote} />}
      </div></div>
    </div>}
    {note && <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(var(--sat,env(safe-area-inset-top,0px))+.75rem)] z-[90] flex justify-center px-4"><p className="max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-xl" style={{ background: night ? "#f8fafc" : "#15141d", color: night ? "#15141d" : "#ffffff" }}>{note}</p></div>}

    {open && <div className="fixed inset-0 kb-sheet z-[85] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpenId(null)}>
      <div role="dialog" aria-modal="true" aria-label={open.name} onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[1.75rem] bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_30px_80px_-20px_rgba(0,0,0,.55)] sm:rounded-[1.75rem]" data-testid="plugin-detail">
        <div className="relative h-28 overflow-hidden" style={{ background: `linear-gradient(135deg, ${mix(open.color, "#ffffff", 0.18)}, ${open.color} 55%, ${mix(open.color, "#000000", 0.25)})` }}>
          <span className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_120%_at_90%_-10%,rgba(255,255,255,.35),transparent_60%)]" aria-hidden />
          <span className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-white/60 sm:hidden" aria-hidden />
          <button type="button" onClick={() => setOpenId(null)} aria-label="Close" className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="h-5 w-5" /></button>
        </div>
        <div className="-mt-11 space-y-5 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
          <span className="inline-block rounded-[1.5rem] bg-[var(--s-surface)] p-1.5 shadow-[0_8px_20px_-8px_rgba(0,0,0,.35)]"><Tile p={open} size="lg" /></span>
          {sharedBy && open.id === initialOpen && <p role="note" className="rounded-2xl bg-[var(--s-raised)] px-4 py-3 text-[14px] leading-snug text-[var(--s-text)]" data-testid="plugin-detail-shared">
            <b>{sharedBy}</b> shared {open.name} with you. {isInstalled(open)
              ? <>It's already in your {HUB_NAME[hub]}. Open Linked profiles to see what {sharedBy} shared.</>
              : <>You don't have it yet, so we brought you here to add it. Add {open.name} to your {HUB_NAME[hub]} below, then open Linked profiles to see their data.</>}
          </p>}
          <div>
            <h3 className="text-2xl font-black tracking-tight text-[var(--s-text)]">{open.name}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[.14em] text-[var(--s-faint)]" data-testid="plugin-detail-kind">{open.tier ? TIER_NAME[open.tier].replace(/s$/, "") : open.category}{open.shelf && <><span aria-hidden className="text-[var(--s-line)]">•</span>{open.shelf}</>}</p>
            {open.recommendedFor && <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${soft}`} data-testid="plugin-recommended-for">
              <Sparkles className="h-3.5 w-3.5" /> Recommended for Arise {HUB_NAME[open.recommendedFor]} — works here too
            </p>}
            <p className="mt-3 text-[15px] leading-6 text-[var(--s-sub)]">{isNativeApp() ? nativeBlurb(open.description) : open.description}</p>
          </div>
          <PluginShots plugin={open} icon={(() => { const I = ICONS[open.icon] ?? KIT_ICONS[open.icon] ?? Puzzle; return <I strokeWidth={2.2} />; })()} />
          <ul className="space-y-2 rounded-2xl bg-[var(--s-raised)] p-4">{open.features.map((f) => <li key={f} className="flex items-start gap-2 text-[15px] text-[var(--s-text)]"><span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${soft}`}><Check className="h-3.5 w-3.5" /></span>{f}</li>)}</ul>
          {open.target.kind === "connection" && <div className="rounded-2xl border border-[var(--s-line)] p-4" data-testid="plugin-setup-steps">
            <p className="text-[15px] font-black">How to set it up</p>
            {open.steps && <ol className="mt-3 space-y-2.5">{((isNativeApp() && open.appSteps) || open.steps).map((step, i) => <li key={i} className="flex gap-3 text-sm leading-5">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${soft}`}>{i + 1}</span><span>{step}</span>
            </li>)}</ol>}
            {open.needsNote && <p className="mt-3 text-xs text-[var(--s-sub)]">{(isNativeApp() && open.appNote) || open.needsNote}</p>}
            {(() => { const need = connectionNeeds(open); return need && !isInstalled(need)
              ? <p className={`mt-3 rounded-xl p-3 text-xs ${soft}`}>This connects inside {need.name}. Add {need.name} first, then start setup.</p>
              : null; })()}
          </div>}
          {open.retired && <p className="rounded-xl bg-[var(--s-raised)] p-3 text-xs text-[var(--s-sub)]" data-testid="plugin-retired-note">No longer offered: each of its tools is now its own Mini plugin. You can keep it, or remove it and add just the tools you use.</p>}
          {isAddable(open) && isInstalled(open) && <p className="rounded-xl bg-[var(--s-raised)] p-3 text-xs text-[var(--s-sub)]">Removing it only hides it from your menu. Everything in it is kept, and adding it back brings it all back.</p>}
          {open.target.kind === "app" && <p className="rounded-xl bg-[var(--s-raised)] p-3 text-xs text-[var(--s-sub)]">A paid Arise add-on with its own page. {apps && !apps[open.target.app] ? "Your plans page shows the free trial and prices." : "It's included for you."}</p>}
          {/* Add stays in view at the bottom of the sheet, clear of the phone's bar and Home line (the owner, Dec 13, 2026). */}
          <div className="sticky bottom-0 z-10 -mx-5 -mb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-wrap gap-2 border-t border-[var(--s-line)] bg-[var(--s-surface)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:-mx-6 sm:px-6" data-testid="plugin-detail-actions">
            {action(open, true)}
            {isAddable(open) && isInstalled(open) && <button type="button" onClick={() => openPlugin(open)} className={`inline-flex min-h-12 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold ${solid} ${ring}`} data-testid="plugin-open">Open {open.name} <ArrowUpRight className="h-4 w-4" /></button>}
          </div>
        </div>
      </div>
    </div>}

    {openTemplate && (() => {
      const plugins = packOf(openTemplate);
      const have = plugins.filter((p) => isInstalled(p)).length;
      return <div className="fixed inset-0 kb-sheet z-[85] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpenTemplateId(null)}>
        <div role="dialog" aria-modal="true" aria-label={openTemplate.name} onClick={(e) => e.stopPropagation()}
          className="max-h-[88dvh] w-full max-w-lg overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[1.75rem] bg-[var(--s-surface)] text-[var(--s-text)] shadow-[0_30px_80px_-20px_rgba(0,0,0,.55)] sm:rounded-[1.75rem]" data-testid="template-detail">
          <div className="relative h-28 overflow-hidden" style={{ background: `linear-gradient(135deg, ${mix(openTemplate.color, "#ffffff", 0.18)}, ${openTemplate.color} 55%, ${mix(openTemplate.color, "#000000", 0.25)})` }}>
            <span className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_120%_at_90%_-10%,rgba(255,255,255,.35),transparent_60%)]" aria-hidden />
            <span className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-white/60 sm:hidden" aria-hidden />
            <button type="button" onClick={() => setOpenTemplateId(null)} aria-label="Close" className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="h-5 w-5" /></button>
          </div>
          <div className="-mt-11 space-y-5 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
            <span className="inline-block rounded-[1.5rem] bg-[var(--s-surface)] p-1.5 shadow-[0_8px_20px_-8px_rgba(0,0,0,.35)]">{templateTile(openTemplate)}</span>
            <div>
              <h3 className="text-2xl font-black tracking-tight text-[var(--s-text)]">{openTemplate.name}</h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[.14em] text-[var(--s-faint)]">Plugin pack · {plugins.length} plugins<span aria-hidden className="text-[var(--s-line)]">•</span>Made by Arise</p>
              <p className="mt-3 text-[15px] leading-6 text-[var(--s-sub)]">{openTemplate.description}</p>
            </div>
            <ul className="space-y-2 rounded-2xl bg-[var(--s-raised)] p-4">{plugins.map((p) => <li key={p.id} className="flex items-center gap-2.5 text-[15px] text-[var(--s-text)]">
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${isInstalled(p) ? soft : quiet}`}>{isInstalled(p) && <Check className="h-3.5 w-3.5" />}</span>{p.name}
            </li>)}</ul>
            <p className="rounded-xl bg-[var(--s-raised)] p-3 text-xs text-[var(--s-sub)]">Add all puts every plugin above in your menu in one tap. Each one is a normal plugin afterward: remove any you don't want, the same as always. Remove all only hides them; nothing in them is deleted.</p>
            <div className="flex flex-wrap gap-2 border-t border-[var(--s-line)] pt-5">
              {have === plugins.length
                ? <button type="button" onClick={() => toggleTemplate(openTemplate, false)} className={`inline-flex min-h-12 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold ${quiet} ${ring}`} data-testid="template-remove">Remove all</button>
                : <button type="button" onClick={() => toggleTemplate(openTemplate, true)} disabled={!!packBusy} aria-busy={packBusy === openTemplate.id} className={`inline-flex min-h-12 items-center gap-1.5 rounded-full px-5 text-[15px] font-bold disabled:opacity-70 ${solid} ${ring}`} data-testid="template-add">{packBusy === openTemplate.id ? "Adding…" : <><Plus className="h-4 w-4" />{have ? `Add the rest (${plugins.length - have})` : `Add all ${plugins.length}`}</>}</button>}
            </div>
          </div>
        </div>
      </div>;
    })()}
  </div>, document.body);
}
