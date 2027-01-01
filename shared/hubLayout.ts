// Arise WorkHub: how a teacher arranges the Hub, chosen in Customize. Saved in the workspace, so it follows
// them to every device: where the menu sits on a phone, how it closes, and what Home shows in what order
// (including the picture box).
import { cleanHomeGrid, type HomeGrid } from "./homeGrid";
import { DEFAULT_HUB_THEME, isHubThemeId, isServerThemeId, type HubThemeId } from "./appThemes";
import { cleanShortcut, type HubShortcut } from "./hubShortcut";

/** Where the menu sits on a phone. On a computer it is always the sidebar on the left. */
/** "drawer" is an app drawer: a button at the bottom opens every section as app icons, like Android. */
/** "tabs" is the floating tab bar along the bottom (Home, Tasks, Add, Apps, You), the phone default in both hubs. */
export type MenuSide = "left" | "right" | "top" | "bottom" | "drawer" | "tabs";
/** How the phone menu closes: a Hide button (and a tab to bring it back), never, or by itself after a section is picked. */
export type MenuClose = "button" | "always" | "auto";

export const MENU_SIDES: { id: MenuSide; label: string }[] = [
  { id: "left", label: "Left side" }, { id: "right", label: "Right side" }, { id: "top", label: "Top" }, { id: "bottom", label: "Bottom" }, { id: "drawer", label: "App drawer" }, { id: "tabs", label: "Tab bar" },
];
export const MENU_CLOSES: { id: MenuClose; label: string; detail: string }[] = [
  { id: "button", label: "Hide button", detail: "Tap Hide to tuck it away, and the small tab to bring it back." },
  { id: "auto", label: "Closes after I pick", detail: "It tucks away by itself once you pick a section." },
  { id: "always", label: "Always open", detail: "It stays on screen and never hides." },
];

/** The parts of Home, in the order they start in. */
export const HOME_SECTIONS = [
  { id: "day", label: "Today's greeting" },
  { id: "widgets", label: "Widgets" },
  { id: "stat-tasks", label: "To-dos open" },
  { id: "stat-events", label: "Events today" },
  { id: "stat-people", label: "Students or notes" },
  { id: "stat-goals", label: "Meetings or goals" },
  { id: "picture", label: "Picture box" },
  { id: "agenda", label: "Today's agenda" },
  { id: "add", label: "Add things fast" },
  { id: "calendar", label: "Your calendar" },
  { id: "meetings", label: "Upcoming meetings" },
  { id: "todo", label: "To do" },
  { id: "profile", label: "Workspace profile" },
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number]["id"];

/** How big a part of Home is, like an iPhone widget: small is half the width, medium is the full width but short, large is the full width at its own height. */
export type HomeSize = "small" | "medium" | "large";
export const HOME_SIZES: { id: HomeSize; short: string; label: string }[] = [
  { id: "small", short: "S", label: "Small" }, { id: "medium", short: "M", label: "Medium" }, { id: "large", short: "L", label: "Large" },
];

/** Where the menu sits on a computer. */
export type DeskSide = "left" | "right" | "compact" | "top" | "drawer";
export const DESK_SIDES: { id: DeskSide; label: string; detail: string }[] = [
  { id: "left", label: "Sidebar left", detail: "Names and icons down the left." },
  { id: "right", label: "Sidebar right", detail: "The same sidebar on the right." },
  { id: "compact", label: "Icons only", detail: "A slim strip of icons for more room." },
  { id: "top", label: "Top bar", detail: "Sections across the top." },
  { id: "drawer", label: "App drawer", detail: "No menu, just a button that opens every section as app icons." },
];

/** A folder in the menu: a name and the sections (menu items) inside it, like a folder of apps on a phone. */
export type MenuFolder = { id: string; name: string; items: string[] };
export const FOLDER_LIMIT = 12;

/** Saved folders made safe: named, each item in one folder only. */
export function cleanFolders(raw: unknown): MenuFolder[] {
  const seen = new Set<string>(), ids = new Set<string>(), out: MenuFolder[] = [];
  for (const f of Array.isArray(raw) ? raw.slice(0, FOLDER_LIMIT) : []) {
    if (!f || typeof f !== "object") continue;
    const name = String((f as any).name ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 30);
    let id = String((f as any).id ?? "").slice(0, 40) || `f${out.length + 1}`;
    if (!name || ids.has(id)) continue;
    ids.add(id);
    const items = (Array.isArray((f as any).items) ? (f as any).items : []).filter((x: unknown): x is string => typeof x === "string" && !!x && x.length <= 60 && !seen.has(x)).slice(0, 40);
    items.forEach((x: string) => seen.add(x));
    out.push({ id, name, items });
  }
  return out;
}

/** A saved list of app ids made safe: strings, no repeats, not too many. */
export function cleanIds(raw: unknown, max: number): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(raw) ? raw : []) if (typeof x === "string" && x && x.length <= 80 && !out.includes(x)) { out.push(x); if (out.length >= max) break; }
  return out;
}

/** The app drawer as the person arranged it: removed apps left out, the rest in their saved order. An app
 *  that isn't in the saved order (just installed) goes at the end, like a new app on an iPhone. */
export function arrangeDrawer<T extends { id: string }>(items: T[], order: readonly string[] = [], hidden: readonly string[] = []): T[] {
  return items
    .filter((i) => !hidden.includes(i.id))
    .map((item, n) => ({ item, at: order.includes(item.id) ? order.indexOf(item.id) : order.length + n }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.item);
}

/** A drawer key ("folder:<id>" for a folder, else the app's id) moved onto another's place. */
export function moveKey(keys: readonly string[], from: string, onto: string): string[] {
  const i = keys.indexOf(from), j = keys.indexOf(onto);
  if (i < 0 || j < 0 || i === j) return [...keys];
  const next = keys.filter((k) => k !== from);
  next.splice(j, 0, from);
  return next;
}

/** The saved drawer order after a drag: the tiles' new order (a folder brings its apps along), then the rest as they were. */
export function orderFromKeys(keys: readonly string[], folders: readonly MenuFolder[], previous: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const k of keys) {
    const ids = k.startsWith("folder:") ? folders.find((f) => `folder:${f.id}` === k)?.items ?? [] : [k];
    for (const id of ids) if (!out.includes(id)) out.push(id);
  }
  for (const id of previous) if (!out.includes(id)) out.push(id);
  return out.slice(0, 200);
}

export type MenuEntry<T> = { kind: "item"; item: T } | { kind: "folder"; folder: MenuFolder; items: T[] };
/** The menu with folders: each folder sits where its first section was, holding its sections.
 *  A folder with nothing in it yet (just made in Customize) has no section to sit next to, so it
 *  shows at the end instead of disappearing — otherwise making a new folder looks like it did nothing. */
export function foldMenu<T extends { id: string }>(items: T[], folders: MenuFolder[]): MenuEntry<T>[] {
  const out: MenuEntry<T>[] = [], placed = new Set<string>();
  for (const item of items) {
    const f = folders.find((x) => x.items.includes(item.id));
    if (!f) { out.push({ kind: "item", item }); continue; }
    if (placed.has(f.id)) continue;
    placed.add(f.id);
    out.push({ kind: "folder", folder: f, items: items.filter((i) => f.items.includes(i.id)) });
  }
  for (const f of folders) if (!placed.has(f.id)) out.push({ kind: "folder", folder: f, items: [] });
  return out;
}

/** What every hub's layout has: where the phone menu sits, how it closes, and Home's parts in order, hidden and sized. */
export type AnyLayout = {
  /** When the theme, menu or night mode was last picked (any device): the newest choice wins everywhere. */
  lookAt?: string;
  /** Night mode, kept with the account so the phone and the computer agree. */
  night?: boolean;
  menuSide: MenuSide;
  /** Where the menu sits on a computer. */
  deskSide: DeskSide;
  /** Folders the person made in the menu. */
  folders: MenuFolder[];
  /** The app drawer's order, set by holding an app and dragging it (ids; an app not listed goes at the end). */
  drawerOrder?: string[];
  /** Home's plugin tiles arranged by hand, with folders (shared/homeGrid.ts; Marquee's Home, Jan 1, 2027). */
  homeGrid?: HomeGrid;
  /** The Tile look's Home: every tile in the order the person dragged them to (shared/tileOrder.ts; Jan 1, 2027). */
  tileOrder?: string[];
  /** Apps taken off the app drawer with its ✕ (they can be put back while arranging). */
  drawerHidden?: string[];
  /** What the + button's quick menu shows, in order (set with its Edit button). Not set: the hub's usual items. */
  quickAdd?: string[];
  menuClose: MenuClose;
  /** Every part of Home, in the person's order. Besides the hub's built-in parts, this can hold a
   *  pinned app's id (see pinId/unpinId below) for an installed app pinned to Home. */
  home: string[];
  /** The parts of Home that are hidden. */
  homeHidden: string[];
  /** Each part's size. A part not listed is large. */
  homeSize: Partial<Record<string, HomeSize>>;
  /** The hub's visual theme (see shared/appThemes.ts), chosen in Customize. */
  theme: HubThemeId;
  /** What the ⚡ button in the header opens (shared/hubShortcut.ts). Not set until the person picks something. */
  shortcut?: HubShortcut;
  /** 2 once the floating tab bar became the phone default (see cleanAnyLayout). */
  menuV?: 2;
  /** The computer menu's style (Dec 3, 2026): "quiet" (design #19, the default for everyone) or "classic" (the menu
   *  before it, with the top bar). Not set means quiet. */
  menuLook?: MenuLook;
  /** The menu's plugins in order of use (the owner, Dec 4, 2026): "recent" (last opened first) or "used" (opened
   *  most first), then the rest as usual. Not set: as usual (A–Z in the quiet menus, your order in Classic). */
  menuSort?: MenuSort;
  /** How Side hubs shows each hub on a phone (the owner, Dec 5, 2026): a letter in a square or a circle, or its name. */
  sideMark?: SideMark;
  /** The menu's starred plugins (Pinned), in the order starred (Dec 13, 2026). Saved with the hub, so stars are the
   *  same on every device and in the iPhone app, and don't disappear when a browser clears its storage. */
  menuPins?: string[];
  /** LifeHub's and FamilyHub's accent colour (Dec 11, 2026, like WorkHub's, which keeps its own with the workspace):
   *  a six-digit hex, or not set for the usual purple. */
  accent?: string;
  /** The Lilac panel's background colour (the owner, Dec 13, 2026: "bring back lilac" and let people change it): a
   *  six-digit hex, or not set for lilac. Shared between the hubs like the look itself (client/src/lib/sharedLook.ts). */
  lilacBg?: string;
  /** Arise OS's background (Dec 29, 2026): one of shared/launcher.ts's WALLPAPERS, or not set for Midnight. */
  wallpaper?: string;
};

export type MenuSort = "set" | "recent" | "used";
/** Where every hub's menu order starts (the owner, Dec 6, 2026). */
export const DEFAULT_MENU_SORT: MenuSort = "used";
export const MENU_SORTS: { id: MenuSort; label: string; detail: string }[] = [
  { id: "set", label: "A to Z", detail: "The usual order: A–Z, or the order you set in the Classic menu." },
  { id: "recent", label: "Most recent", detail: "The plugins you opened last come first." },
  { id: "used", label: "Most used", detail: "The plugins you open most come first. Every hub starts on this." },
];
/** How often and when each plugin was last opened from this hub's menu, kept on the device (by the plugin's name). */
export type MenuUse = Record<string, { n: number; at: number }>;
/** The use with one more opening of `key` at `now` (the 150 most recent kept). */
export function noteUse(use: MenuUse, key: string, now: number): MenuUse {
  const k = key.trim().toLowerCase();
  if (!k) return use;
  const next: MenuUse = { ...use, [k]: { n: (use[k]?.n ?? 0) + 1, at: now } };
  const keys = Object.keys(next);
  if (keys.length <= 150) return next;
  return Object.fromEntries(keys.sort((a, b) => next[b].at - next[a].at).slice(0, 150).map((x) => [x, next[x]]));
}
/** Items in the menu's order: under "recent" or "used", the opened ones first (last opened, or most opened, first),
 *  then the never-opened ones in their usual order. `items` come in their usual order; the sort keeps it for ties. */
export function sortByUse<T>(items: readonly T[], nameOf: (item: T) => string, use: MenuUse, sort: MenuSort | undefined): T[] {
  if (!sort || sort === "set") return [...items];
  const of = (t: T) => use[nameOf(t).trim().toLowerCase()];
  return items.map((item, i) => ({ item, i, u: of(item) })).sort((a, b) => {
    if (!a.u || !b.u) return a.u ? -1 : b.u ? 1 : a.i - b.i;
    if (sort === "used" && a.u.n !== b.u.n) return b.u.n - a.u.n;
    return b.u.at - a.u.at || a.i - b.i;
  }).map((x) => x.item);
}

// The owner added six more styles on Dec 3, 2026 (prototypes Q11, Q15, Q16, Q18, Q19, Q05). Every style but Classic
// is the quiet layout; quiet-menu.css gives each its look ([data-quiet-look]).
export type MenuLook = "quiet" | "finder" | "ipad" | "lilac" | "right" | "rail" | "side" | "list" | "spotlight" | "simple" | "launcher" | "marquee" | "classic";
// The owner kept only Quiet, Lilac panel, Spaces rail and Simple list (with Original, Tile and Desktop below) on Dec 6, 2026:
// Mac Finder, iPad and Menu on the right are gone, and a layout still on one goes back to Quiet. Side hubs came back
// the same day (the owner asked where it went). Simple list went on Dec 8, 2026 (the owner: it was the same as Quiet);
// a layout on it goes back to Quiet. Side hubs shows its strip of hubs on a computer too since then (it was Quiet there).
export const MENU_LOOKS: { id: MenuLook; label: string; detail: string }[] = [
  // Quiet was taken away (the owner, Jan 1, 2027: "Get rid of quiet theme"): a layout still on it, or on no look at all,
  // is on Original (Classic) now, and so is everyone new (they picked Original). The other looks keep the Quiet menu's
  // layout underneath ([data-quiet-look]), so "quiet" stays a MenuLook for them.
  { id: "lilac", label: "Lilac panel", detail: "The page floats as a white panel on soft lilac, or a colour you pick." },
  { id: "rail", label: "Spaces rail", detail: "Your spaces in a narrow strip beside the menu." },
  { id: "side", label: "Side hubs", detail: "Your hubs down the left side as letters in circles, or their names, beside the Quiet menu." },
  // Spotlight (the owner, Dec 25, 2026: "a new theme users can pick", then "Apple like and feel professional yet nice
  // looking" with a menu that opens like Lilac's): a dark band with a big hello on top of Home, soft white cards on a
  // light gray page, and a dark menu the page slides aside to show (canvas "Spotlight theme").
  { id: "spotlight", label: "Spotlight", detail: "A dark band with a big hello on Home, soft white cards, and a dark menu the page slides aside to show." },
  // White (the owner, Dec 29, 2026: "simple nothing crazy minimalist theme with basic colors", for people who aren't
  // tech savvy; canvas "Minimal themes" (for the To Do app), White with menu 2): a plain white page, black buttons, thin
  // gray lines, and on a phone a tab bar that is always there with words under every button (Home, To-dos, Calendar,
  // Notes, More).
  { id: "simple", label: "Simple", detail: "Plain white with black buttons, and the menu always at the bottom with a word under every button." },
  // Launcher (the owner, Dec 29, 2026: "a funner theme that sells the super app idea", theme 3 of the canvas "Fun
  // super app themes"): on a phone, Home is a Home Screen of plugins on a dark wallpaper with a dock, and the plugin
  // menu is an App Library of folders. On a computer it keeps the Quiet menu.
  { id: "launcher", label: "Arise OS", detail: "Your plugins as apps on a phone's Home Screen, with a dock, an App Library of folders and wallpapers to pick from." },
  // Marquee (the owner, Dec 29, 2026: "make a theme for arise todo that looks like this", the Plugin Store's Added page,
  // then "this would be a dark mode so … ship a day mode as well"; the poster theme canvas): bold poster
  // type, a big hello, and every plugin as a deep color poster with a big icon. Near-black at night, paper white by day.
  { id: "marquee", label: "Marquee", detail: "Bold poster type and every plugin as a color poster with a big icon, like the Plugin Store. Black at night, white by day." },
  { id: "classic", label: "Classic", detail: "The menu as it was: a top bar with the hub switch and buttons, and colored tiles in the side menu." },
];
/** Side hubs' choice of how each hub shows down the side of a phone (prototypes 11, 12 and 14, Dec 5, 2026). */
export type SideMark = "circle" | "words" | "store"; // Square taken away (the owner, Dec 5, 2026)
// "store": the Plugin Store's own side menu (Home on top, plain letters, sub-hubs as small circles), chosen for the
// whole app (the owner, Dec 5, 2026).
export const SIDE_MARKS: { id: SideMark; label: string }[] = [{ id: "circle", label: "Colored circles" }, { id: "words", label: "Names" }, { id: "store", label: "Plain letters" }]; // names people understand (the owner, Dec 5, 2026)
export const setSideMark = <L extends AnyLayout>(layout: L, sideMark: SideMark): L => ({ ...layout, sideMark });
/** The only themes people can pick besides the menu styles: Classic (shown as Original), Desktop and Tile (Board Columns
 *  went on Dec 6, 2026). Every other theme is hidden, and a layout still on one goes back to the default (Quiet). */
export const SHOWN_THEMES: readonly string[] = ["classic", "desktop", "tile"];
/** Whether a layout uses the quiet menu on a computer: one of the quiet styles (Lilac, Spotlight, Marquee…). No look
 *  at all is Original now that Quiet is gone (Jan 1, 2027). */
export const quietMenu = (layout: { menuLook?: MenuLook }): boolean => !!layout.menuLook && layout.menuLook !== "classic" && layout.menuLook !== "quiet";

/** A pinned app on Home is kept in `home`/`homeHidden`/`homeSize` under this id, so it never collides
 *  with a built-in part's id (which never has a colon) and can be told apart from one at a glance. */
export const pinId = (pluginId: string): string => `pin:${pluginId}`;
export const isPinId = (id: string): boolean => id.startsWith("pin:");
export const unpinId = (id: string): string => id.slice("pin:".length);
/** One widget from the Widgets board, placed on Home as its own part. Kept in `home` under this id so each
 *  widget remembers its own place. A saved id for a widget that no longer exists is simply skipped on Home. */
export const widgetHomeId = (widgetId: string): string => `w:${widgetId}`;
export const isWidgetHomeId = (id: string): boolean => /^w:[A-Za-z0-9_-]{1,64}$/.test(id);
export const widgetIdOf = (id: string): string => id.slice(2);

/** WorkHub's layout. */
export type HubLayout = AnyLayout & { home: HomeSection[]; homeHidden: HomeSection[]; homeSize: Partial<Record<HomeSection, HomeSize>> };

export const DEFAULT_LAYOUT: HubLayout = { menuLook: "classic", menuSide: "tabs", deskSide: "left", folders: [], menuClose: "button", home: HOME_SECTIONS.map((s) => s.id), homeHidden: ["picture", "widgets"], homeSize: {}, theme: DEFAULT_HUB_THEME };

/**
 * A saved layout made safe for a hub whose Home has these parts (in their usual order): known choices only, every part
 * once (a part added later goes back right after the part it follows by default), and sizes only for real parts.
 * `pinnable` is every installed app's id that may be pinned to Home right now (Kit plugins, Notes apps): a saved
 * pin for an app that isn't installed any more is dropped, the same way an unknown built-in part would be.
 */
export function cleanAnyLayout<Id extends string>(raw: unknown, parts: readonly Id[], defaults: { menuSide: MenuSide; menuClose: MenuClose; homeHidden: Id[] }, pinnable: readonly string[] = []) {
  const r: any = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const isPinned = (x: unknown): x is string => typeof x === "string" && isPinId(x) && pinnable.includes(unpinId(x));
  const isPart = (x: unknown): x is Id => typeof x === "string" && ((parts as readonly string[]).includes(x) || isPinned(x) || isWidgetHomeId(x));
  // When the tab bar became the phone default, a layout still on the old default side rail moved to it once;
  // a menu picked in Customize after that (menuV 2) is kept, the side rail included.
  const oldDefault = defaults.menuSide === "tabs" && r.menuV !== 2 && (r.menuSide === undefined || r.menuSide === "left");
  const menuSide: MenuSide = oldDefault ? "tabs" : MENU_SIDES.some((s) => s.id === r.menuSide) ? r.menuSide : defaults.menuSide;
  const menuClose: MenuClose = MENU_CLOSES.some((c) => c.id === r.menuClose) ? r.menuClose : defaults.menuClose;
  const home: Id[] = [];
  for (const x of Array.isArray(r.home) ? r.home : []) if (isPart(x) && !home.includes(x)) home.push(x);
  parts.forEach((id, i) => {
    if (home.includes(id)) return;
    const before = i ? parts[i - 1] : null;
    home.splice(before ? home.indexOf(before) + 1 : 0, 0, id);
  });
  // A pinned app not already placed (newly installed, or pinned elsewhere and not yet saved here) goes
  // at the end, hidden, so pinning never happens until the app is actually added through the "Add to Home" tray.
  for (const id of pinnable.map(pinId)) if (!home.includes(id as Id)) home.push(id as Id);
  const homeHidden: Id[] = Array.isArray(r.homeHidden) ? [...new Set((r.homeHidden as unknown[]).filter(isPart))] : [...defaults.homeHidden];
  // A part that is new since this layout was saved starts the way it does on a new layout: hidden if it starts hidden there.
  if (Array.isArray(r.home) && Array.isArray(r.homeHidden)) {
    for (const id of defaults.homeHidden) if (!(r.home as unknown[]).includes(id) && !homeHidden.includes(id)) homeHidden.push(id);
  }
  // A pinned app starts hidden too, until it's added from the tray, same as a built-in part that starts hidden.
  for (const id of pinnable.map(pinId)) if (!homeHidden.includes(id as Id) && !(Array.isArray(r.home) && (r.home as unknown[]).includes(id))) homeHidden.push(id as Id);
  const homeSize: Partial<Record<Id, HomeSize>> = {};
  if (r.homeSize && typeof r.homeSize === "object") for (const [k, v] of Object.entries(r.homeSize)) if (isPart(k) && HOME_SIZES.some((z) => z.id === v)) homeSize[k] = v as HomeSize;
  const deskSide: DeskSide = DESK_SIDES.some((s) => s.id === r.deskSide) ? r.deskSide : "left";
  const lookPicked: MenuLook | null = MENU_LOOKS.some((m) => m.id === r.menuLook) ? r.menuLook : null;
  // A hidden theme (not in SHOWN_THEMES) goes back to the default: the Quiet menu.
  const menuLookRaw: MenuLook | null = lookPicked === "classic" && isHubThemeId(r.theme) && !SHOWN_THEMES.includes(r.theme) && !isServerThemeId(r.theme) ? null : lookPicked;
  // A menu style is a theme of its own and never mixes with another (the owner, Dec 3, 2026): while a quiet style is on
  // (everyone's default), the colors are Classic's; picking any other theme turns the menu back to Classic.
  const theme: HubThemeId = (menuLookRaw ?? "classic") !== "classic" ? DEFAULT_HUB_THEME : isHubThemeId(r.theme) && (SHOWN_THEMES.includes(r.theme) || isServerThemeId(r.theme) || menuLookRaw === "classic") ? r.theme : DEFAULT_HUB_THEME;
  const shortcut = cleanShortcut(r.shortcut);
  const lookAt = typeof r.lookAt === "string" && r.lookAt.length <= 40 && !Number.isNaN(Date.parse(r.lookAt)) ? r.lookAt : "";
  const tileOrder = cleanIds(r.tileOrder, 300);
  const drawerOrder = cleanIds(r.drawerOrder, 200), drawerHidden = cleanIds(r.drawerHidden, 200), quickAdd = Array.isArray(r.quickAdd) ? cleanIds(r.quickAdd, 24) : null;
  const menuLook: MenuLook = menuLookRaw ?? "classic";
  // Every hub, current and new, starts on Most used for everyone (the owner, Dec 6, 2026); A to Z or Most recent, once
  // picked, is kept. Each hub keeps its own (it isn't one of the looks shared between hubs, client/src/lib/sharedLook.ts).
  const menuSort: MenuSort = r.menuSort === "recent" || r.menuSort === "used" || r.menuSort === "set" ? r.menuSort : DEFAULT_MENU_SORT;
  const sideMark: SideMark | null = SIDE_MARKS.some((m) => m.id === r.sideMark) ? r.sideMark : null;
  return { ...(menuLook ? { menuLook } : {}), menuSort, ...(sideMark ? { sideMark } : {}), menuSide, deskSide, folders: cleanFolders(r.folders), ...(drawerOrder.length ? { drawerOrder } : {}), ...(cleanHomeGrid(r.homeGrid) ? { homeGrid: cleanHomeGrid(r.homeGrid)! } : {}), ...(drawerHidden.length ? { drawerHidden } : {}), ...(tileOrder.length ? { tileOrder } : {}), ...(quickAdd ? { quickAdd } : {}), menuClose, home, homeHidden, homeSize, theme, ...(shortcut ? { shortcut } : {}), menuV: 2 as const,
    ...(lookAt ? { lookAt } : {}), ...(typeof r.night === "boolean" ? { night: r.night } : {}),
    ...(typeof r.accent === "string" && /^#[0-9a-f]{6}$/i.test(r.accent) ? { accent: r.accent.toLowerCase() } : {}),
    ...(typeof r.lilacBg === "string" && /^#[0-9a-f]{6}$/i.test(r.lilacBg) ? { lilacBg: r.lilacBg.toLowerCase() } : {}),
    ...(typeof r.wallpaper === "string" && /^[a-z]{2,20}$/.test(r.wallpaper) ? { wallpaper: r.wallpaper } : {}),
    ...(Array.isArray(r.menuPins) ? { menuPins: cleanIds(r.menuPins, 20) } : {}) };
}

/** WorkHub's saved layout made safe. `pinnable`: installed Kit-plugin/Notes-app ids (see pinId) that may be pinned to Home. */
export const cleanLayout = (raw: unknown, pinnable: readonly string[] = []): HubLayout => cleanAnyLayout(splitStats(raw, WORK_STATS), HOME_SECTIONS.map((s) => s.id), DEFAULT_LAYOUT, pinnable);
/** WorkHub's four quick counts, each its own card on Home (they were the one "stats" part until Dec 13, 2026). */
export const WORK_STATS = ["stat-tasks", "stat-events", "stat-people", "stat-goals"] as const;

/** A saved layout from before the quick counts were split (Dec 13, 2026): the one "stats" part becomes its four
 *  counts, in its place, hidden if it was hidden. Anything else is left as it is. */
export function splitStats(raw: unknown, stats: readonly string[]): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const r: any = raw;
  const swap = (list: unknown) => (Array.isArray(list) ? list.flatMap((x) => (x === "stats" ? stats.filter((s) => !list.includes(s)) : [x])) : list);
  if (!(Array.isArray(r.home) && r.home.includes("stats")) && !(Array.isArray(r.homeHidden) && r.homeHidden.includes("stats"))) return raw;
  const homeSize = r.homeSize && typeof r.homeSize === "object" ? { ...r.homeSize } : r.homeSize;
  if (homeSize && "stats" in homeSize) delete homeSize.stats;
  return { ...r, home: swap(r.home), homeHidden: swap(r.homeHidden), ...(homeSize ? { homeSize } : {}) };
}

/** The parts of Home that show, in order. */
export const homeShown = <L extends AnyLayout>(layout: L): L["home"] => layout.home.filter((s) => !layout.homeHidden.includes(s));

/** The order with one part moved up (-1) or down (+1). */
export function moveSection<L extends AnyLayout>(layout: L, id: string, by: -1 | 1): L {
  const home = [...layout.home];
  const at = home.indexOf(id), to = at + by;
  if (at < 0 || to < 0 || to >= home.length) return layout;
  [home[at], home[to]] = [home[to], home[at]];
  return { ...layout, home };
}

/** The layout with a part of Home shown or hidden. */
export const showSection = <L extends AnyLayout>(layout: L, id: string, on: boolean): L =>
  ({ ...layout, homeHidden: on ? layout.homeHidden.filter((x) => x !== id) : [...new Set([...layout.homeHidden, id])] });

/** A part's size (large unless it was changed). */
export const sizeOf = (layout: AnyLayout, id: string): HomeSize => layout.homeSize[id] || "large";
/** The layout with a part resized. */
export const resizeSection = <L extends AnyLayout>(layout: L, id: string, size: HomeSize): L => ({ ...layout, homeSize: { ...layout.homeSize, [id]: size } });

/** The layout with a new visual theme chosen (see shared/appThemes.ts). */
/** Picks a theme. The menu styles are themes too, and only one is ever on: a color theme brings back the Classic menu. */
export const setTheme = <L extends AnyLayout>(layout: L, theme: HubThemeId): L => ({ ...layout, theme, menuLook: "classic" });
/** Picks a menu style (Quiet, Mac Finder…), which replaces whatever theme was on. */
export const setMenuLook = <L extends AnyLayout>(layout: L, menuLook: MenuLook): L => ({ ...layout, theme: DEFAULT_HUB_THEME, menuLook });

// ─── The phone's look (the owner, Dec 3, 2026: "build each of those exactly") ─────────────────────────────────────
// The six phone prototypes (canvas "Quiet themes on phone"), each the phone side of a computer menu style, with the
// floating bottom bar kept. What differs is how the menus open: Quiet slides its menu up as a sheet, Mac Finder slides
// a sidebar in from the left, iPad opens a half sheet that pulls up to full, Lilac slides the page aside to show the
// menu behind it, Spaces rail opens a drawer with the hubs strip, and Night (night mode on) fills the screen.
export type PhoneLook = "quiet" | "finder" | "ipad" | "lilac" | "rail" | "side" | "spotlight" | "simple" | "launcher" | "marquee" | "night";
/** The phone look for a menu style and night mode: Classic and the older themes keep the phone as it was (null). */
export function phoneLookOf(menuLook: MenuLook | undefined, night: boolean): PhoneLook | null {
  if (menuLook === "classic") return null;
  if (menuLook === "side") return "side"; // its own night colors; its menu opens Night's way at night
  // Lilac keeps its slide-aside menu at night, in its night colors (the owner, Dec 8, 2026: in dark mode it pulled up
  // the Night menu instead). The other styles open the Night menu at night.
  // Spotlight keeps its own menu at night too, in its night colors.
  // Launcher is dark already: it keeps its own look at night.
  // Marquee has its own night colors (they are the prototype; day is its light twin).
  // Simple keeps its own menu and plugin grid at night too, in black (the owner, Jan 1, 2027: "in dark mode it switches
  // the menu look and the plugin drawer"; simple.css has its night colors).
  if (night) return menuLook === "lilac" || menuLook === "spotlight" || menuLook === "launcher" || menuLook === "marquee" || menuLook === "simple" ? menuLook : "night";
  if (menuLook === "finder" || menuLook === "ipad" || menuLook === "lilac" || menuLook === "rail" || menuLook === "spotlight" || menuLook === "simple" || menuLook === "launcher" || menuLook === "marquee") return menuLook;
  return "quiet"; // Quiet (and Menu on the right and Simple list, which went back to it)
}
/** The + button's color on the bottom bar in each look (Mac Finder and iPad use Apple's blue). */
export const PHONE_ACCENT: Record<PhoneLook, string> = { quiet: "#7968e5", finder: "#0a84ff", ipad: "#007aff", lilac: "#7968e5", rail: "#7968e5", side: "#7968e5", spotlight: "#7968e5", simple: "#111111", launcher: "#7c4dff", marquee: "#7968e5", night: "#7968e5" };
/** The swatches in Night's You sheet and what picking each one sets. */
export const PHONE_LOOK_SWATCHES: { id: "quiet" | "finder" | "lilac" | "spotlight" | "night"; label: string }[] = [
  { id: "quiet", label: "Quiet" }, { id: "finder", label: "Finder" }, { id: "lilac", label: "Lilac" }, { id: "spotlight", label: "Spotlight" }, { id: "night", label: "Night" },
];
/** Menu items A–Z (the iPad sheet pulled up to full), matched against a search. */
export function phoneMenuAZ<T extends { label: string }>(items: readonly T[], query = ""): T[] {
  const q = query.trim().toLowerCase();
  return items.filter((i) => !q || i.label.toLowerCase().includes(q)).sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
}

/**
 * The looks setup's "Pick your look" offers: exactly what Customize › Look offers (MENU_LOOKS without Classic, then
 * SHOWN_THEMES), each with a real screenshot in client/public/setup-looks/<id>.jpg (script/setupLookShots.mjs).
 * The owner, Dec 11, 2026: only looks that can still be picked, shown as they really look.
 */
export type SetupLook = { id: string; label: string; tagline: string; kind: "menu" | "theme" };
const SETUP_TAGLINES: Record<string, string> = {
  quiet: "Soft gray, with everything in one menu.", lilac: "Your page floats on soft lilac.",
  rail: "Your spaces in a strip beside the menu.", side: "Your hubs down the side, one tap away.",
  spotlight: "A big hello up top, soft cards below.",
  simple: "Plain white, with the menu always at the bottom.",
  launcher: "Your plugins as apps, like a phone.",
  marquee: "Bold poster type and color posters, dark or light.",
  classic: "The hub as it first looked.", desktop: "Windows and a dock, like a computer.", tile: "Bold, flat blocks of color.",
};
const THEME_LABELS: Record<string, string> = { classic: "Original", desktop: "Desktop", tile: "Tile" };
export const SETUP_LOOKS: SetupLook[] = [
  ...MENU_LOOKS.filter((m) => m.id !== "classic").map((m): SetupLook => ({ id: m.id, label: m.label, tagline: SETUP_TAGLINES[m.id] ?? m.detail, kind: "menu" })),
  ...SHOWN_THEMES.map((id): SetupLook => ({ id, label: THEME_LABELS[id] ?? id, tagline: SETUP_TAGLINES[id] ?? "", kind: "theme" })),
];
/** Is this setup look the one the layout is on now? */
export const onSetupLook = (layout: { menuLook?: MenuLook; theme?: string }, look: SetupLook): boolean =>
  look.kind === "menu" ? quietMenu(layout) && (layout.menuLook ?? "quiet") === look.id : !quietMenu(layout) && (layout.theme || "classic") === look.id;

// ─── Lilac panel's background (the owner, Dec 13, 2026) ─────────────────────────────────────────────────────────
// "Bring back lilac": the Lilac panel is lilac again (it had gone gray on Dec 12 and 13), and people can pick another
// background. Whatever they pick is turned into a soft day colour and a deep night one of the same hue, with text dark
// or light enough to read on it, so no pick can make the menu hard to read. Arise Mail and Messages show the plain
// gray instead while they're open (client/src/lib/lilacColor.ts), so nobody mistakes the colour for something there.
export const LILAC_DEFAULT = "#e7e1fb";
export const LILAC_SWATCHES: { id: string; label: string; hex: string }[] = [
  { id: "lilac", label: "Lilac", hex: LILAC_DEFAULT }, { id: "sky", label: "Sky", hex: "#dbe9fb" }, { id: "mint", label: "Mint", hex: "#d9f2e6" },
  { id: "peach", label: "Peach", hex: "#fde4d3" }, { id: "rose", label: "Rose", hex: "#fbe0ea" }, { id: "sand", label: "Sand", hex: "#f1ead8" },
  { id: "gray", label: "Gray", hex: "#ebebea" },
];
export type LilacPalette = { bg: string; ink: string; muted: string; hover: string; night: string; nightActive: string; nightInk: string; nightMuted: string };
const LILAC_ORIGINAL: LilacPalette = { bg: "#e7e1fb", ink: "#2a1f5a", muted: "#5d5385", hover: "#dcd4f7", night: "#17132a", nightActive: "#332c55", nightInk: "#ece8ff", nightMuted: "#a9a1d0" };
function hexToHsl(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16), r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r, g, b].map((n) => Math.round((n + m) * 255).toString(16).padStart(2, "0")).join("");
}
/** A hex's relative luminance (WCAG). */
export function luminance(hex: string): number {
  const v = parseInt(hex.slice(1), 16);
  const ch = (n: number) => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((v >> 16) & 255) + 0.7152 * ch((v >> 8) & 255) + 0.0722 * ch(v & 255);
}
export const contrast = (a: string, b: string): number => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The colours of the Lilac panel for a picked background: lilac's own for lilac (or nothing picked), and for any other
 *  pick a soft day colour and a deep night colour of its hue, with readable text on each. */
export function lilacPalette(pick?: string | null): LilacPalette {
  const hex = typeof pick === "string" && /^#[0-9a-f]{6}$/i.test(pick) ? pick.toLowerCase() : LILAC_DEFAULT;
  if (hex === LILAC_DEFAULT) return { ...LILAC_ORIGINAL };
  const [h, s0, l0] = hexToHsl(hex);
  const s = Math.min(s0, 0.7), bgL = Math.min(0.96, Math.max(0.9, l0));
  return {
    bg: hslToHex(h, s, bgL), ink: hslToHex(h, Math.min(s, 0.5), 0.2), muted: hslToHex(h, Math.min(s, 0.25), 0.32), hover: hslToHex(h, s, bgL - 0.04),
    night: hslToHex(h, Math.min(s, 0.42), 0.11), nightActive: hslToHex(h, Math.min(s, 0.3), 0.24), nightInk: hslToHex(h, Math.min(s, 0.6), 0.94), nightMuted: hslToHex(h, Math.min(s, 0.25), 0.72),
  };
}
// Kept even when it's lilac again, so the other hub (and the copy this device keeps for it) follows back to lilac.
export const setLilacBg = <L extends AnyLayout>(layout: L, hex: string): L => ({ ...layout, lilacBg: hex.toLowerCase() });
