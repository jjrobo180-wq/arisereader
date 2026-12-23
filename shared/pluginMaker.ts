// Plugin Maker (the owner, Dec 22, 2026: prototypes 3 and 2, "Start from a template" to begin and "Studio" to edit):
// a plugin in the Plugin Store that lets anyone build their own plugin on a phone or a computer, from one of the
// templates here or from nothing. A plugin is made of blocks (a list, a table, a checklist, a tracker, a timer, a chart
// and more), with a look (colors, type, corners), a layout (one column, two, tabs or a dashboard) and actions (its
// buttons). Then they can set a price and send it to Arise; once the admin approves it, it's in the Plugin Store
// ("Made by @name"), sold and checked through the Marketplace's own pipeline (shared/creatorStore.ts, kind "maker").
//
// A made plugin is data, never code (App Store guideline 2.5.2, and "Templates are data, not code" in CLAUDE.md): this
// file says what each block can hold and cleans it, and one set of screens draws every block
// (client/src/components/plugin-maker). A new kind of block needs an app build; a new plugin never does.
// No emoji anywhere (the owner, Dec 22, 2026): icons are drawn ones (lucide names, kitIcons.ts).

import { cleanTable, newTid, type HubTemplateDef, type TableDoc, type TRow } from "./hubTemplates";

export const MAKER_VERSION = 1;

// ——— Blocks ——————————————————————————————————————————————————————————————————————————————————————————————————————
export const BLOCK_TYPES = [
  "stats", "list", "table", "board", "checklist", "tracker", "counter", "goal", "timer", "countdown",
  "calendar", "chart", "cards", "quiz", "notes", "form", "photos", "calculator", "links",
  // Page blocks (Dec 22, 2026: "Notion type templates", merged into Plugin Maker): text in every style, toggles,
  // callouts, dividers, pictures, pages inside pages and databases (the Notion-style tables of shared/hubTemplates.ts).
  "text", "toggle", "callout", "divider", "image", "page", "database",
  // The hub's own plugins on a page (step 3): its real to-dos and calendar, live.
  "todos", "agenda",
  // Plugs (Dec 22, 2026: the AI Plugin Maker's pieces, shared/plugs.ts): a clock, a stopwatch, dice and a picker.
  "clock", "stopwatch", "dice", "picker",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export type BlockGroup = "Page" | "Keep" | "Track" | "Show" | "Do";
/** Blocks that can send a daily reminder. */
export const REMINDABLE: readonly BlockType[] = ["list", "table", "board", "calendar", "checklist", "tracker", "goal", "timer", "countdown", "form", "notes", "quiz", "cards"];
/** What each block is, for the library: its name, one line, its icon, its group. */
export const BLOCK_INFO: Record<BlockType, { name: string; line: string; icon: string; group: BlockGroup }> = {
  stats: { name: "Big numbers", line: "Counts and totals at the top", icon: "Hash", group: "Show" },
  list: { name: "List", line: "Things to keep, with your own fields", icon: "ListChecks", group: "Keep" },
  table: { name: "Table", line: "Rows and columns, like a sheet", icon: "Grid2X2", group: "Keep" },
  board: { name: "Board", line: "Cards in columns you move along", icon: "LayoutGrid", group: "Keep" },
  checklist: { name: "Checklist", line: "Steps to tick off, and start over", icon: "CheckSquare", group: "Do" },
  tracker: { name: "Tracker", line: "One number a day, a goal and a streak", icon: "TrendingUp", group: "Track" },
  counter: { name: "Counter", line: "Tap plus or minus to count things", icon: "Target", group: "Track" },
  goal: { name: "Goal", line: "Fill a ring toward a target", icon: "Medal", group: "Track" },
  timer: { name: "Timer", line: "Count down, with a log of each time", icon: "Timer", group: "Do" },
  countdown: { name: "Countdown", line: "Days left until the big day", icon: "Hourglass", group: "Show" },
  calendar: { name: "Calendar", line: "Things on a month, by date", icon: "CalendarDays", group: "Keep" },
  chart: { name: "Chart", line: "Bars from a tracker or a list", icon: "BarChart3", group: "Show" },
  cards: { name: "Cards", line: "Ideas or tips, one at a time", icon: "Lightbulb", group: "Show" },
  quiz: { name: "Quiz", line: "Questions with a score", icon: "HelpCircle", group: "Do" },
  notes: { name: "Notes", line: "A place to write", icon: "NotebookPen", group: "Keep" },
  form: { name: "Form", line: "Fill it in, and every answer is kept", icon: "ClipboardList", group: "Keep" },
  photos: { name: "Photos", line: "Pictures with a caption", icon: "Image", group: "Keep" },
  calculator: { name: "Calculator", line: "Your own math, from boxes you fill in", icon: "Calculator", group: "Do" },
  links: { name: "Links", line: "Buttons that open web pages (not for sale)", icon: "Link2", group: "Do" },
  text: { name: "Text", line: "Words, headings, lists and to-dos", icon: "Type", group: "Page" },
  toggle: { name: "Toggle", line: "A line that opens to show more", icon: "ChevronRight", group: "Page" },
  callout: { name: "Callout", line: "A note that stands out, with an icon", icon: "Lightbulb", group: "Page" },
  divider: { name: "Divider", line: "A line between parts", icon: "Minus", group: "Page" },
  image: { name: "Picture", line: "A picture with a caption", icon: "Image", group: "Page" },
  page: { name: "Page", line: "A page inside this page", icon: "FileText", group: "Page" },
  todos: { name: "My to-dos", line: "Your real to-dos from this hub: tick and add", icon: "ListTodo", group: "Page" },
  agenda: { name: "My calendar", line: "What's coming up on this hub's calendar", icon: "CalendarDays", group: "Page" },
  database: { name: "Database", line: "A table with views, formulas and totals", icon: "Table", group: "Page" },
  clock: { name: "Clock", line: "The time here or anywhere in the world", icon: "Clock", group: "Show" },
  stopwatch: { name: "Stopwatch", line: "Count up, with laps", icon: "Timer", group: "Do" },
  dice: { name: "Dice", line: "Roll one or more dice", icon: "Dices", group: "Do" },
  picker: { name: "Picker", line: "Spin to pick one at random", icon: "Shuffle", group: "Do" },
};
export const BLOCK_GROUPS: readonly BlockGroup[] = ["Page", "Keep", "Track", "Do", "Show"];
/** The blocks that only make sense on a page: everywhere else they still show, one under another. */
export const PAGE_BLOCKS: readonly BlockType[] = ["text", "toggle", "callout", "divider", "image", "page", "database", "todos", "agenda"];
/** What a hub block shows: to-dos due today, this week or all open ones; the calendar for today, a week or a month. */
export const TODO_SCOPES = { today: "Today and late", week: "Next 7 days", all: "Everything open" } as const;
export const AGENDA_SCOPES = { today: "Today", week: "Next 7 days", month: "Next 30 days" } as const;

/** How a text block looks: a paragraph, a heading, a list item, a to-do or a quote. */
export const TEXT_STYLES = ["p", "h1", "h2", "h3", "bullet", "number", "todo", "quote"] as const;
export type TextStyle = (typeof TEXT_STYLES)[number];
export const TEXT_STYLE_INFO: Record<TextStyle, { name: string; line: string; mark: string }> = {
  p: { name: "Text", line: "Just start writing", mark: "Aa" },
  h1: { name: "Heading 1", line: "A big title", mark: "H1" },
  h2: { name: "Heading 2", line: "A section title", mark: "H2" },
  h3: { name: "Heading 3", line: "A small title", mark: "H3" },
  bullet: { name: "Bulleted list", line: "A simple list", mark: "•" },
  number: { name: "Numbered list", line: "A list that counts", mark: "1." },
  todo: { name: "To-do", line: "A box to tick", mark: "[ ]" },
  quote: { name: "Quote", line: "Words set apart", mark: "\u201c" },
};
export const CALLOUT_TONES = ["accent", "gray", "yellow", "green", "blue", "red"] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];
/** A page's cover: none, or a band of color made from its theme. */
export const COVERS = { none: "None", accent: "Theme", dawn: "Dawn", ocean: "Ocean", forest: "Forest", dusk: "Dusk", paper: "Paper" } as const;
export type Cover = keyof typeof COVERS;
export const PAGE_LIMITS = { top: 150, total: 400, depth: 3, images: 6, text: 4000, dbColumns: 20, dbSampleRows: 100 };

export const FIELD_TYPES = ["text", "number", "money", "date", "choice", "check", "phone", "rating", "days"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const FIELD_LABEL: Record<FieldType, string> = { text: "Text", number: "Number", money: "Money", date: "Date", choice: "Choice", check: "Yes / no", phone: "Phone", rating: "Stars", days: "Every … days" };
/** A field of a list, table, board, calendar or form. `key` is f0…f11. */
export type MField = { key: string; label: string; type: FieldType; options?: string[] };

/** What a row's button does: tick it done, put today in a date field, add 1 to a number field. */
export type RowAction = { label: string; kind: "done" | "today" | "plus" ; field?: string };
/** A stat: how many rows a block has, how many are due or done, a field's total, or a tracker's streak or today. */
export type StatDef = { label: string; of: string; what: "count" | "due" | "done" | "open" | "sum" | "streak" | "today" | "total"; field?: string };
export type Question = { q: string; choices: string[]; answer: number };
export type LinkDef = { label: string; url: string };
export type CalcInput = { key: string; label: string; unit?: string };

export type Block = {
  id: string;
  type: BlockType;
  title: string;
  /** In two columns or the dashboard: the whole width. */
  wide?: boolean;
  // list, table, board, calendar, form, photos
  fields?: MField[];
  /** A board's columns, or a list's stages. */
  statuses?: string[];
  /** A due date from two fields: "every N days" and "last done" (a plant's watering, a pet's flea pill). */
  due?: { every: string; last: string };
  /** The date field a calendar shows things on. */
  dateField?: string;
  rowAction?: RowAction;
  /** The number field a list adds up at the bottom. */
  sumField?: string;
  // checklist
  items?: string[];
  // tracker, counter, goal
  unit?: string;
  goal?: number;
  step?: number;
  /** A tracker where less is better (screen time). */
  lower?: boolean;
  /** Counter: one or more named counts. */
  counters?: string[];
  // timer
  minutes?: number[];
  // countdown
  events?: { label: string; date: string }[];
  // chart, stats
  source?: string;
  sourceField?: string;
  stats?: StatDef[];
  // cards, quiz
  cards?: { t: string; a?: string }[];
  questions?: Question[];
  // notes, form
  prompt?: string;
  // calculator
  inputs?: CalcInput[];
  formula?: string;
  resultLabel?: string;
  resultUnit?: string;
  // links
  links?: LinkDef[];
  /** A notification each day at this time ("09:00", the phone's own time), when there's something to say:
   *  rows due, a goal not met yet, items left, a day coming up (see dueMakerReminders). */
  remind?: { time: string };
  // page blocks
  /** On a page: sits beside the block before it (up to three side by side), as Notion's columns. */
  beside?: boolean;
  /** text, toggle (what it opens to), callout */
  text?: string;
  style?: TextStyle;
  /** callout: its drawn icon and its color */
  icon?: string;
  tone?: CalloutTone;
  /** image: a small picture (a data address the page made smaller) and its caption */
  img?: string;
  caption?: string;
  /** page: the blocks of the page inside */
  blocks?: Block[];
  /** database: its columns, views, totals and the rows it starts with (what people add is kept as records) */
  db?: TableDoc;
  /** todos and agenda: which of the hub's to-dos or days it shows */
  scope?: string;
  // plugs
  /** In the free layout: where it sits on a 12-column grid (x, w in columns; y, h in rows of 20 pixels). */
  pos?: PlugPos;
  /** On a page, in a row of columns: how wide it is next to the others (1 is an even share; dragged between columns). */
  grow?: number;
  /** On a page: its own size, dragged from its edges or set in its settings: w is how wide (20 to 100 percent of its
   *  place), h how tall at least (40 to 1600 pixels). Missing means it fits what's in it. */
  box?: { w?: number; h?: number };
  /** Its own look: color, background, words' color, type, size and corners (over the plugin's theme). */
  look?: PlugLook;
  /** clock: a place's time zone (IANA, like "Asia/Tokyo"), and how it shows */
  zone?: string;
  clockStyle?: "digital" | "big" | "date";
  /** dice: how many sides, and how many dice */
  sides?: number;
  count?: number;
};
export type PlugPos = { x: number; y: number; w: number; h: number };
export const PLUG_FONTS = { sans: "Sans", rounded: "Rounded", serif: "Serif", mono: "Mono", display: "Display" } as const;
export const PLUG_SIZES = { s: "Small", m: "Medium", l: "Large", xl: "Extra large" } as const;
export type PlugLook = { color?: string; bg?: string; ink?: string; font?: keyof typeof PLUG_FONTS; size?: keyof typeof PLUG_SIZES; corners?: "square" | "soft" | "round"; border?: boolean };
export const GRID_COLS = 12;
export const GRID_ROW = 20;

// ——— Looks and layouts ————————————————————————————————————————————————————————————————————————————————————————————
export const THEMES = [
  { id: "violet", name: "Arise", accent: "#6e5ae0", soft: "#f1eefe", tint: "#f8f7fd" },
  { id: "garden", name: "Garden", accent: "#15803d", soft: "#dcfce7", tint: "#f4fbf6" },
  { id: "ocean", name: "Ocean", accent: "#0e7490", soft: "#cffafe", tint: "#f2fafc" },
  { id: "sky", name: "Sky", accent: "#2563eb", soft: "#dbeafe", tint: "#f5f8fe" },
  { id: "sunset", name: "Sunset", accent: "#ea580c", soft: "#ffedd5", tint: "#fef8f3" },
  { id: "berry", name: "Berry", accent: "#be185d", soft: "#fce7f3", tint: "#fdf5f9" },
  { id: "gold", name: "Gold", accent: "#a16207", soft: "#fef3c7", tint: "#fdfaf1" },
  { id: "slate", name: "Slate", accent: "#334155", soft: "#e2e8f0", tint: "#f8fafc" },
  { id: "night", name: "Night", accent: "#a78bfa", soft: "#2e2750", tint: "#17152b", dark: true },
  { id: "paper", name: "Paper", accent: "#37352f", soft: "#f1f1ef", tint: "#f7f7f5" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
export const FONTS = { sans: "Sans", rounded: "Rounded", serif: "Serif", mono: "Mono" } as const;
export const CORNERS = { square: "Square", soft: "Soft", round: "Round" } as const;
export const SURFACES = { white: "White", tint: "Tinted", dark: "Dark" } as const;
export const LAYOUTS = { free: "Free (move and size anything)", page: "Page", stack: "One column", two: "Two columns", tabs: "Tabs", grid: "Dashboard" } as const;
export type Theme = { id: ThemeId; accent: string; font: keyof typeof FONTS; corners: keyof typeof CORNERS; surface: keyof typeof SURFACES; banner: boolean };
export type Layout = keyof typeof LAYOUTS;

/** A button across the top of the plugin. */
export type QuickAction = { label: string; icon: string; kind: "add" | "reset" | "random" | "share" | "open" ; block: string };
export const ACTION_INFO: Record<QuickAction["kind"], { label: string; line: string; needs: BlockType[] }> = {
  add: { label: "Add", line: "Opens the box to add to a list, table, board, calendar or photos", needs: ["list", "table", "board", "calendar", "photos", "form"] },
  reset: { label: "Start over", line: "Clears a checklist's ticks, a counter or today's tracker", needs: ["checklist", "counter", "tracker"] },
  random: { label: "Pick one", line: "Picks one row or card at random", needs: ["list", "table", "board", "cards", "photos"] },
  share: { label: "Share", line: "Shares a summary of the plugin as text", needs: [] },
  open: { label: "Go to", line: "Jumps to a block (in Tabs, opens its tab)", needs: [] },
};

export type MakerSpec = {
  v: number;
  id: string;
  name: string;
  tagline: string;
  icon: string;
  category: string;
  theme: Theme;
  layout: Layout;
  blocks: Block[];
  actions: QuickAction[];
  /** The template it started from, if any. */
  from?: string;
  /** A page's cover band and how wide it reads (layout "page"). */
  cover?: Cover;
  wide?: boolean;
  createdAt: number;
  updatedAt: number;
};

/** Icons a maker can pick for their plugin (lucide names the app draws). */
export const MAKER_ICONS = [
  "Sprout", "Flower2", "Trees", "PawPrint", "Home", "House", "ChefHat", "Utensils", "Coffee", "GlassWater", "Apple", "Carrot", "Dumbbell", "Footprints", "HeartPulse", "Heart",
  "Brain", "Moon", "Sun", "BookOpen", "GraduationCap", "Backpack", "Pencil", "NotebookPen", "Briefcase", "BriefcaseBusiness", "ClipboardList", "ListChecks", "CalendarDays", "Timer",
  "Hourglass", "Target", "Medal", "Trophy", "Star", "Sparkles", "Lightbulb", "PiggyBank", "Wallet", "Receipt", "CreditCard", "ShoppingCart", "Gift", "Cake", "PartyPopper",
  "Plane", "Luggage", "Car", "MapPinned", "Camera", "Music", "Film", "Gamepad2", "Dices", "Palette", "Baby", "Users", "Smile", "Rocket", "Wrench", "Calculator",
] as const;
export const MAKER_CATEGORIES = ["Home", "Health", "Money", "School", "Work", "Family", "Food", "Fun", "Hobbies", "Travel"] as const;

// ——— Cleaning ————————————————————————————————————————————————————————————————————————————————————————————————————
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const longTxt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").slice(0, max) : "");
const strs = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => txt(x, max)).filter(Boolean).slice(0, n) : []);
const num = (v: unknown, lo: number, hi: number): number | undefined => { const n = Number(v); return Number.isFinite(n) && v !== "" && v !== null ? Math.min(hi, Math.max(lo, Math.round(n * 100) / 100)) : undefined; };
const color = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Emoji and other pictures-as-letters are taken out of everything a plugin says (the owner: no emoji). */
export const noEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]/gu, "").replace(/\s{2,}/g, " ").trim();
const t = (v: unknown, max: number) => noEmoji(txt(v, max * 2)).slice(0, max);
const ts = (v: unknown, n: number, max: number) => strs(v, n, max * 2).map((s) => noEmoji(s).slice(0, max)).filter(Boolean);
const cleanUrl = (v: unknown) => { const s = typeof v === "string" ? v.trim() : ""; try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return s && /^https?:$/.test(u.protocol) && u.hostname.includes(".") && s.length <= 300 ? u.toString() : ""; } catch { return ""; } };
export const FIELD_KEYS = Array.from({ length: 12 }, (_, i) => `f${i}`);
const fieldKey = (v: unknown) => (typeof v === "string" && FIELD_KEYS.includes(v) ? v : "");

function cleanFields(v: unknown): MField[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: MField[] = [];
  for (const f of v) {
    const label = t(f?.label, 30);
    if (!label) continue;
    let key = fieldKey(f?.key);
    if (!key || seen.has(key)) key = FIELD_KEYS.find((k) => !seen.has(k)) ?? "";
    if (!key) break;
    seen.add(key);
    const type: FieldType = (FIELD_TYPES as readonly string[]).includes(f?.type) ? f.type : "text";
    out.push({ key, label, type, ...(type === "choice" ? { options: ts(f?.options, 12, 24) } : {}) });
  }
  return out;
}
const keyIn = (fields: MField[] | undefined, k: unknown, types?: FieldType[]) => { const f = fields?.find((x) => x.key === k); return f && (!types || types.includes(f.type)) ? f.key : undefined; };

/** While cleaning a whole page: how deep we are, ids already used, and how many blocks and pictures so far. */
type CleanCtx = { seen: Set<string>; count: number; images: number; total: number };
const newCtx = (total: number): CleanCtx => ({ seen: new Set(), count: 0, images: 0, total });
const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
/** Words a page keeps: line breaks stay, nothing else that isn't text. */
const pageTxt = (v: unknown, max: number) => longTxt(v, max * 2).replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]/gu, "").replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").slice(0, max);

/** A list of blocks made safe, as cleanSpec and a page block need it: each id once across the whole page. */
function cleanBlockList(raw: unknown, limit: number, ctx: CleanCtx, depth = 0): Block[] {
  const out: Block[] = [];
  for (const [i, x] of (Array.isArray(raw) ? raw : []).entries()) {
    if (out.length >= limit || ctx.count >= ctx.total) break;
    const b = cleanBlock(x, i, ctx, depth);
    if (!b) continue;
    if (ctx.seen.has(b.id)) b.id = `${b.id.slice(0, 11)}${Math.random().toString(36).slice(2, 7)}`;
    ctx.seen.add(b.id);
    ctx.count++;
    out.push(b);
  }
  if (out[0]?.beside) delete out[0].beside;
  // At most three side by side.
  let run = 1;
  for (let i = 1; i < out.length; i++) { if (out[i].beside) { run++; if (run > 3) { delete out[i].beside; run = 1; } } else run = 1; }
  return out;
}

/** One block made safe. Anything a block doesn't use is dropped. */
export function cleanBlock(raw: any, i = 0, ctx: CleanCtx = newCtx(PAGE_LIMITS.total), depth = 0): Block | null {
  const type: BlockType | undefined = (BLOCK_TYPES as readonly string[]).includes(raw?.type) ? raw.type : undefined;
  if (!type) return null;
  if (type === "page" && depth >= PAGE_LIMITS.depth) return null;
  const id = typeof raw?.id === "string" && /^[a-z0-9]{3,16}$/.test(raw.id) ? raw.id : `b${i}${Math.random().toString(36).slice(2, 7)}`;
  const untitled = ["text", "toggle", "callout", "divider", "image"].includes(type);
  const b: Block = { id, type, title: t(raw?.title, type === "toggle" ? 120 : 40) || (untitled ? "" : BLOCK_INFO[type].name) };
  if (raw?.wide === true) b.wide = true;
  if (raw?.beside === true) b.beside = true;
  if (type === "text") {
    b.text = pageTxt(raw?.text, PAGE_LIMITS.text);
    b.style = (TEXT_STYLES as readonly string[]).includes(raw?.style) ? raw.style : "p";
  }
  if (type === "toggle") { b.text = pageTxt(raw?.text, PAGE_LIMITS.text); if (!b.title) b.title = "Toggle"; }
  if (type === "callout") {
    b.text = pageTxt(raw?.text, PAGE_LIMITS.text);
    b.icon = (MAKER_ICONS as readonly string[]).includes(raw?.icon) ? raw.icon : "Lightbulb";
    b.tone = (CALLOUT_TONES as readonly string[]).includes(raw?.tone) ? raw.tone : "accent";
  }
  if (type === "image") {
    if (typeof raw?.img === "string" && raw.img.length <= PHOTO_MAX && IMG_RE.test(raw.img) && ctx.images < PAGE_LIMITS.images) { b.img = raw.img; ctx.images++; }
    const cap = t(raw?.caption, 140); if (cap) b.caption = cap;
  }
  if (type === "page") {
    b.icon = (MAKER_ICONS as readonly string[]).includes(raw?.icon) ? raw.icon : "FileText";
    b.blocks = cleanBlockList(raw?.blocks, PAGE_LIMITS.top, ctx, depth + 1);
    if (!b.title) b.title = "Untitled";
  }
  if (type === "todos") b.scope = raw?.scope in TODO_SCOPES ? raw.scope : "today";
  if (type === "agenda") b.scope = raw?.scope in AGENDA_SCOPES ? raw.scope : "week";
  if (type === "database") {
    const doc = cleanTable({ ...(raw?.db && typeof raw.db === "object" ? raw.db : {}), id, name: b.title, columns: Array.isArray(raw?.db?.columns) ? raw.db.columns.slice(0, PAGE_LIMITS.dbColumns) : [] });
    const cols = doc?.columns.length ? doc : cleanTable({ id, name: b.title, columns: [{ id: "c-name", name: "Name", type: "text" }, { id: "c-notes", name: "Notes", type: "text" }] })!;
    b.db = { ...cols, rows: cols.rows.slice(0, PAGE_LIMITS.dbSampleRows), name: b.title, createdAt: 1, updatedAt: 1 };
  }
  if (["list", "table", "board", "calendar", "form", "photos"].includes(type)) {
    b.fields = cleanFields(raw?.fields);
    if (!b.fields.length && type !== "photos") b.fields = [{ key: "f0", label: "Name", type: "text" }];
    const statuses = ts(raw?.statuses, 8, 24);
    if (statuses.length) b.statuses = statuses;
    if (type === "board" && !b.statuses) b.statuses = ["To do", "Doing", "Done"];
    const every = keyIn(b.fields, raw?.due?.every, ["days", "number"]); const last = keyIn(b.fields, raw?.due?.last, ["date"]);
    if (every && last) b.due = { every, last };
    const df = keyIn(b.fields, raw?.dateField, ["date"]);
    if (df) b.dateField = df;
    else if (type === "calendar") {
      let date = b.fields.find((f) => f.type === "date");
      const free = FIELD_KEYS.find((k) => !b.fields!.some((f) => f.key === k));
      if (!date && free) { date = { key: free, label: "Date", type: "date" }; b.fields.push(date); }
      if (date) b.dateField = date.key;
    }
    const sum = keyIn(b.fields, raw?.sumField, ["number", "money"]);
    if (sum) b.sumField = sum;
    const ra = raw?.rowAction;
    if (ra && ["done", "today", "plus"].includes(ra.kind)) {
      const field = ra.kind === "today" ? keyIn(b.fields, ra.field, ["date"]) : ra.kind === "plus" ? keyIn(b.fields, ra.field, ["number"]) : undefined;
      if (ra.kind === "done" || field) b.rowAction = { label: t(ra.label, 16) || (ra.kind === "done" ? "Done" : ra.kind === "today" ? "Did it" : "+1"), kind: ra.kind, ...(field ? { field } : {}) };
    }
  }
  if (type === "checklist") b.items = ts(raw?.items, 100, 120);
  if (type === "tracker" || type === "counter" || type === "goal") {
    b.unit = t(raw?.unit, 20) || (type === "goal" ? "dollars" : "times");
    const goal = num(raw?.goal, 0, 1e7); if (goal) b.goal = goal;
    b.step = num(raw?.step, 0.01, 1e5) ?? 1;
    if (raw?.lower === true && type === "tracker") b.lower = true;
    if (type === "counter") { b.counters = ts(raw?.counters, 8, 24); if (!b.counters.length) b.counters = [b.title]; }
    if (type === "goal" && !b.goal) b.goal = 100;
  }
  if (type === "timer") { const m = (Array.isArray(raw?.minutes) ? raw.minutes : []).map((x: unknown) => num(x, 1, 600)).filter((x: number | undefined): x is number => !!x).slice(0, 6); b.minutes = m.length ? m : [5, 15, 25]; }
  if (type === "countdown") b.events = (Array.isArray(raw?.events) ? raw.events : []).map((e: any) => ({ label: t(e?.label, 40), date: isDay(e?.date) ? e.date : "" })).filter((e: any) => e.label && e.date).slice(0, 12);
  if (type === "chart" || type === "stats") {
    if (typeof raw?.source === "string") b.source = raw.source.slice(0, 16);
    if (typeof raw?.sourceField === "string") b.sourceField = fieldKey(raw.sourceField) || undefined;
    if (type === "stats") b.stats = (Array.isArray(raw?.stats) ? raw.stats : []).map((s: any) => ({ label: t(s?.label, 24), of: typeof s?.of === "string" ? s.of.slice(0, 16) : "", what: ["count", "due", "done", "open", "sum", "streak", "today", "total"].includes(s?.what) ? s.what : "count", ...(fieldKey(s?.field) ? { field: fieldKey(s?.field) } : {}) })).filter((s: StatDef) => s.label).slice(0, 4);
  }
  if (type === "cards") b.cards = (Array.isArray(raw?.cards) ? raw.cards : []).map((c: any) => ({ t: t(c?.t, 240), ...(t(c?.a, 240) ? { a: t(c?.a, 240) } : {}) })).filter((c: any) => c.t).slice(0, 200);
  if (type === "quiz") b.questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((q: any) => { const choices = ts(q?.choices, 4, 80); const a = Math.round(Number(q?.answer)); return { q: t(q?.q, 200), choices, answer: a >= 0 && a < choices.length ? a : 0 }; }).filter((q: Question) => q.q && q.choices.length >= 2).slice(0, 50);
  if (type === "notes" || type === "form") { const p = t(raw?.prompt, 120); if (p) b.prompt = p; }
  if (type === "calculator") {
    const seen = new Set<string>();
    b.inputs = (Array.isArray(raw?.inputs) ? raw.inputs : []).map((x: any) => ({ key: typeof x?.key === "string" && /^[a-z]$/.test(x.key) ? x.key : "", label: t(x?.label, 30), ...(t(x?.unit, 12) ? { unit: t(x?.unit, 12) } : {}) }))
      .filter((x: CalcInput) => x.key && x.label && !seen.has(x.key) && seen.add(x.key)).slice(0, 8);
    b.formula = typeof raw?.formula === "string" ? raw.formula.replace(/[^a-z0-9+\-*/().,^%\s]/gi, "").slice(0, 120) : "";
    b.resultLabel = t(raw?.resultLabel, 30) || "Result";
    if (t(raw?.resultUnit, 12)) b.resultUnit = t(raw?.resultUnit, 12);
  }
  if (typeof raw?.remind?.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.remind.time) && REMINDABLE.includes(type)) b.remind = { time: raw.remind.time };
  if (type === "links") b.links = (Array.isArray(raw?.links) ? raw.links : []).map((l: any) => ({ label: t(l?.label, 30), url: cleanUrl(l?.url) })).filter((l: LinkDef) => l.label && l.url).slice(0, 12);
  if (type === "picker") { b.items = ts(raw?.items, 40, 60); if (b.items.length < 2) b.items = ["Yes", "No"]; }
  if (type === "dice") { b.sides = Math.min(100, Math.max(2, Math.round(Number(raw?.sides) || 6))); b.count = Math.min(6, Math.max(1, Math.round(Number(raw?.count) || 1))); }
  if (type === "clock") {
    const z = typeof raw?.zone === "string" ? raw.zone.slice(0, 40) : "";
    try { if (z) { new Intl.DateTimeFormat("en-US", { timeZone: z }); b.zone = z; } } catch { /* the phone's own time */ }
    b.clockStyle = raw?.clockStyle === "big" || raw?.clockStyle === "date" ? raw.clockStyle : "digital";
  }
  const pos = cleanPos(raw?.pos);
  if (pos) b.pos = pos;
  const grow = Number(raw?.grow);
  if (Number.isFinite(grow) && grow > 0 && Math.abs(grow - 1) > 0.01) b.grow = Math.round(Math.min(4, Math.max(0.25, grow)) * 100) / 100;
  const box = cleanBox(raw?.box);
  if (box) b.box = box;
  const look = cleanLook(raw?.look);
  if (look) b.look = look;
  return b;
}

/** Where a plug sits, kept on the grid. */
export function cleanPos(v: any): PlugPos | null {
  if (!v || typeof v !== "object") return null;
  const n = (x: unknown, lo: number, hi: number, d: number) => { const k = Math.round(Number(x)); return Number.isFinite(k) ? Math.min(hi, Math.max(lo, k)) : d; };
  const x = n(v.x, 0, GRID_COLS - 1, 0);
  return { x, y: n(v.y, 0, 600, 0), w: n(v.w, 1, GRID_COLS - x, Math.min(6, GRID_COLS - x)), h: n(v.h, 2, 80, 8) };
}
/** A block's own size on a page: whole numbers in range, or nothing. */
export function cleanBox(v: any): { w?: number; h?: number } | null {
  if (!v || typeof v !== "object") return null;
  const out: { w?: number; h?: number } = {};
  const w = Math.round(Number(v.w)), h = Math.round(Number(v.h));
  if (Number.isFinite(w) && w >= 20 && w < 100) out.w = w;
  if (Number.isFinite(h) && h >= 40) out.h = Math.min(1600, h);
  return Object.keys(out).length ? out : null;
}
/** A plug's own look: only real colors and the choices offered. */
export function cleanLook(v: any): PlugLook | null {
  if (!v || typeof v !== "object") return null;
  const hex = (c: unknown) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : undefined);
  const look: PlugLook = {};
  const color = hex(v.color), bg = hex(v.bg), ink = hex(v.ink);
  if (color) look.color = color; if (bg) look.bg = bg; if (ink) look.ink = ink;
  if (v.font in PLUG_FONTS) look.font = v.font;
  if (v.size in PLUG_SIZES) look.size = v.size;
  if (v.corners === "square" || v.corners === "soft" || v.corners === "round") look.corners = v.corners;
  if (typeof v.border === "boolean") look.border = v.border;
  return Object.keys(look).length ? look : null;
}
/** The first free spot for a plug of this size: the top-most row it fits in, left to right. */
export function placePlug(blocks: Pick<Block, "pos">[], w: number, h: number): PlugPos {
  w = Math.min(GRID_COLS, Math.max(1, w));
  const taken = (x: number, y: number) => blocks.some((b) => b.pos && x < b.pos.x + b.pos.w && x + w > b.pos.x && y < b.pos.y + b.pos.h && y + h > b.pos.y);
  for (let y = 0; y < 600; y++) for (let x = 0; x + w <= GRID_COLS; x++) if (!taken(x, y)) return { x, y, w, h };
  return { x: 0, y: Math.max(0, ...blocks.map((b) => (b.pos ? b.pos.y + b.pos.h : 0))), w, h };
}
/** After a plug is moved or sized: anything it now covers moves down below it, and so on, so nothing overlaps. */
export function settle(blocks: Block[], movedId: string): Block[] {
  const out = blocks.map((b) => ({ ...b, ...(b.pos ? { pos: { ...b.pos } } : {}) }));
  const hit = (a: PlugPos, b: PlugPos) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const queue = [movedId];
  for (let guard = 0; queue.length && guard < 500; guard++) {
    const next = queue.shift();
    const m = out.find((b) => b.id === next);
    if (!m?.pos) continue;
    for (const o of out) if (o.id !== m.id && o.pos && hit(m.pos, o.pos)) { o.pos.y = m.pos.y + m.pos.h; queue.push(o.id); }
  }
  return out;
}
/** A plug's size when it has none: wide for lists and tables, half for most, a third for small ones. */
export function defaultSize(type: BlockType): { w: number; h: number } {
  if (["table", "board", "database", "calendar", "photos", "divider"].includes(type)) return { w: 12, h: type === "divider" ? 2 : 16 };
  if (["list", "checklist", "quiz", "form", "notes", "chart", "stats", "callout", "text"].includes(type)) return { w: 6, h: type === "stats" || type === "text" ? 5 : 12 };
  return { w: 4, h: 10 };
}

const THEME_IDS = THEMES.map((x) => x.id) as string[];
export function cleanTheme(raw: any): Theme {
  const id = (THEME_IDS.includes(raw?.id) ? raw.id : "violet") as ThemeId;
  const preset = THEMES.find((x) => x.id === id)!;
  return {
    id, accent: color(raw?.accent, preset.accent),
    font: raw?.font in FONTS ? raw.font : "sans", corners: raw?.corners in CORNERS ? raw.corners : "soft",
    surface: raw?.surface in SURFACES ? raw.surface : "dark" in preset && preset.dark ? "dark" : "white", banner: raw?.banner === true,
  };
}

/** A whole plugin made safe: at most 24 blocks and 4 buttons, every reference pointing at a real block. */
export function cleanSpec(raw: any): MakerSpec {
  const page = raw?.layout === "page";
  const free = raw?.layout === "free";
  const blocks = cleanBlockList(raw?.blocks, page ? PAGE_LIMITS.top : free ? 60 : 24, newCtx(PAGE_LIMITS.total));
  if (!page) for (const b of blocks) { delete b.beside; delete b.grow; delete b.box; }
  if (!free) for (const b of blocks) delete b.pos;
  // On the free layout every plug has a place; one without gets the first free spot.
  if (free) { const placed: Block[] = []; for (const b of blocks) { if (b.blocks) delete b.blocks; if (!b.pos) { const d = defaultSize(b.type); b.pos = placePlug(placed, d.w, d.h); } placed.push(b); } }
  const flat = allBlocks(blocks);
  // A chart or stat points at a block that's still there.
  for (const b of flat) {
    if (b.type === "chart" && !flat.some((x) => x.id === b.source)) delete b.source;
    if (b.type === "stats") b.stats = (b.stats ?? []).filter((s) => flat.some((x) => x.id === s.of));
  }
  const now = Date.now();
  const actions: QuickAction[] = (Array.isArray(raw?.actions) ? raw.actions : []).map((a: any) => ({
    label: t(a?.label, 18), icon: (MAKER_ICONS as readonly string[]).includes(a?.icon) || ["Plus", "RotateCcw", "Shuffle", "Send", "ArrowRight"].includes(a?.icon) ? a.icon : "Plus",
    kind: (["add", "reset", "random", "share", "open"] as const).includes(a?.kind) ? a.kind : "add", block: typeof a?.block === "string" ? a.block.slice(0, 16) : "",
  })).filter((a: QuickAction) => a.label && (a.kind === "share" || flat.some((b) => b.id === a.block && (a.kind === "open" || ACTION_INFO[a.kind].needs.includes(b.type))))).slice(0, 4);
  return {
    v: MAKER_VERSION,
    id: typeof raw?.id === "string" && /^m-[a-z0-9]{6,16}$/.test(raw.id) ? raw.id : `m-${Math.random().toString(36).slice(2, 10)}`,
    name: t(raw?.name, 40) || "My plugin", tagline: t(raw?.tagline, 80),
    icon: (MAKER_ICONS as readonly string[]).includes(raw?.icon) ? raw.icon : "Sparkles",
    category: (MAKER_CATEGORIES as readonly string[]).includes(raw?.category) ? raw.category : "Home",
    theme: cleanTheme(raw?.theme), layout: raw?.layout in LAYOUTS ? raw.layout : "stack", blocks, actions,
    ...(typeof raw?.from === "string" && /^[a-z0-9-]{2,30}$/.test(raw.from) ? { from: raw.from } : {}),
    ...(page && raw?.cover in COVERS && raw.cover !== "none" ? { cover: raw.cover as Cover } : {}),
    ...(page && raw?.wide === true ? { wide: true } : {}),
    createdAt: Number.isFinite(Number(raw?.createdAt)) && Number(raw.createdAt) > 0 ? Number(raw.createdAt) : now,
    updatedAt: Number.isFinite(Number(raw?.updatedAt)) && Number(raw.updatedAt) > 0 ? Number(raw.updatedAt) : now,
  };
}

/** What a plugin needs before it can be sold, in plain words ("" items are fine). */
export function makerProblems(s: MakerSpec): string[] {
  const out: string[] = [];
  if (s.name.length < 3) out.push("a name");
  const flat = allBlocks(s.blocks);
  if (!s.blocks.length) out.push("at least one block");
  if (flat.some((b) => b.type === "links")) out.push("no Links block (a plugin for sale keeps everything inside it)");
  for (const b of flat) {
    if (b.type === "checklist" && !(b.items?.length)) out.push(`items in "${b.title}"`);
    if (b.type === "cards" && (b.cards?.length ?? 0) < 3) out.push(`at least 3 cards in "${b.title}"`);
    if (b.type === "quiz" && !(b.questions?.length)) out.push(`a question in "${b.title}"`);
    if (b.type === "calculator" && (!b.inputs?.length || calc(b.formula ?? "", Object.fromEntries((b.inputs ?? []).map((x) => [x.key, 1]))) === null)) out.push(`boxes and working math in "${b.title}"`);
  }
  return [...new Set(out)];
}

/** Every word in a plugin, for the review and the no-web-address check. */
export const makerText = (s: MakerSpec) => [s.name, s.tagline, ...allBlocks(s.blocks).flatMap((b) => [b.title, b.text ?? "", b.caption ?? "", ...(b.db ? [...b.db.columns.map((c) => c.name), ...b.db.rows.flatMap((r) => Object.values(r.cells).map(String))] : []), b.prompt ?? "", b.unit ?? "", ...(b.items ?? []), ...(b.fields ?? []).map((f) => f.label), ...(b.statuses ?? []), ...(b.cards ?? []).flatMap((c) => [c.t, c.a ?? ""]), ...(b.questions ?? []).flatMap((q) => [q.q, ...q.choices]), ...(b.counters ?? []), ...(b.events ?? []).map((e) => e.label)])].join(" ");

// ——— What people keep in a plugin ——————————————————————————————————————————————————————————————————————————————————
/** One saved thing: a row of a list, a day of a tracker, a tick, a note, a photo. `b` is its block; `d` a day. */
export type MakerRecord = { id: string; b: string; d?: string; v: Record<string, string | number | boolean>; img?: string; at: number };
export const MAKER_RECORDS_MAX = 5000;
export const PHOTO_MAX = 90_000;
export function cleanRecords(v: unknown, max = MAKER_RECORDS_MAX): MakerRecord[] {
  if (!Array.isArray(v)) return [];
  const out: MakerRecord[] = [];
  const seen = new Set<string>();
  let photos = 0;
  for (const r of v.slice(-max)) {
    if (!r || typeof r !== "object") continue;
    const id = typeof r.id === "string" ? r.id.slice(0, 40) : "";
    const b = typeof r.b === "string" ? r.b.slice(0, 16) : "";
    if (!id || !b || seen.has(id)) continue;
    seen.add(id);
    const vals: MakerRecord["v"] = {};
    if (r.v && typeof r.v === "object" && !Array.isArray(r.v)) for (const [k, val] of Object.entries(r.v).slice(0, 20)) {
      if (!/^[a-z][a-zA-Z0-9]{0,15}$/.test(k)) continue;
      if (typeof val === "string") vals[k] = val.slice(0, k === "text" ? 20000 : 2000);
      else if (typeof val === "number" && Number.isFinite(val)) vals[k] = Math.max(-1e12, Math.min(1e12, val));
      else if (typeof val === "boolean") vals[k] = val;
    }
    const rec: MakerRecord = { id, b, v: vals, at: Number.isFinite(Number(r.at)) ? Number(r.at) : 0 };
    if (isDay(r.d)) rec.d = r.d;
    if (typeof r.img === "string" && r.img.length <= PHOTO_MAX && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(r.img) && photos < 300) { rec.img = r.img; photos++; }
    out.push(rec);
  }
  return out;
}

// ——— Working things out ——————————————————————————————————————————————————————————————————————————————————————————
const DAY = 86_400_000;
export const dayAdd = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
/** When a row is due next, from "every N days" and "last done": its day and how many days from today (negative: late). */
export function dueOf(b: Block, r: MakerRecord, today: string): { day: string; inDays: number } | null {
  if (!b.due) return null;
  const every = Number(r.v[b.due.every]); const last = r.v[b.due.last];
  if (!(every > 0) || !isDay(last)) return null;
  const day = dayAdd(last, every);
  return { day, inDays: daysBetween(today, day) };
}
export const dueLabel = (n: number) => (n < -1 ? `${-n} days late` : n === -1 ? "1 day late" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : `in ${n} days`);
/** A tracker's number on a day. */
export const dayValue = (recs: MakerRecord[], b: string, day: string) => recs.filter((r) => r.b === b && r.d === day).reduce((n, r) => n + (Number(r.v.n) || 0), 0);
/** Days in a row that met the goal (or had anything, with no goal), counting back from today (or yesterday). */
export function streak(recs: MakerRecord[], b: Block, today: string): number {
  const met = (day: string) => { const v = dayValue(recs, b.id, day); return b.goal ? (b.lower ? v > 0 && v <= b.goal : v >= b.goal) : v > 0; };
  let day = met(today) ? today : dayAdd(today, -1);
  let n = 0;
  while (n < 3650 && met(day)) { n++; day = dayAdd(day, -1); }
  return n;
}
/** A stat's number. */
export function statValue(s: StatDef, blocks: Block[], recs: MakerRecord[], today: string): number {
  const b = blocks.find((x) => x.id === s.of);
  if (!b) return 0;
  const rows = recs.filter((r) => r.b === b.id && !r.d);
  if (s.what === "count") return b.type === "checklist" ? b.items?.length ?? 0 : rows.length;
  if (s.what === "done") return b.type === "checklist" ? recs.filter((r) => r.b === b.id && r.v.tick === true).length : rows.filter((r) => r.v.done === true).length;
  if (s.what === "open") return rows.filter((r) => r.v.done !== true).length;
  if (s.what === "due") return rows.filter((r) => { const d = dueOf(b, r, today); return d ? d.inDays <= 0 : false; }).length;
  if (s.what === "sum") return Math.round(rows.reduce((n, r) => n + (Number(r.v[s.field ?? b.sumField ?? ""]) || 0), 0) * 100) / 100;
  if (s.what === "streak") return streak(recs, b, today);
  if (s.what === "today") return b.type === "counter" ? recs.filter((r) => r.b === b.id).reduce((n, r) => n + (Number(r.v.n) || 0), 0) : dayValue(recs, b.id, today);
  if (s.what === "total") return Math.round(recs.filter((r) => r.b === b.id).reduce((n, r) => n + (Number(r.v.n) || 0), 0) * 100) / 100;
  return 0;
}
/** What a chart shows: the last 7 days of a tracker (or of a list's rows by the day they were added), or a list's
 *  number field added up by its choice field. */
export function chartBars(b: Block, blocks: Block[], recs: MakerRecord[], today: string): { label: string; value: number }[] {
  const src = blocks.find((x) => x.id === b.source);
  if (!src) return [];
  const days = Array.from({ length: 7 }, (_, i) => dayAdd(today, i - 6));
  const wk = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  if (src.type === "tracker" || src.type === "counter" || src.type === "goal") return days.map((d) => ({ label: d === today ? "Today" : wk(d), value: src.type === "tracker" ? dayValue(recs, src.id, d) : recs.filter((r) => r.b === src.id && r.d === d).reduce((n, r) => n + (Number(r.v.n) || 0), 0) }));
  const rows = recs.filter((r) => r.b === src.id && !r.d);
  const choice = src.fields?.find((f) => f.type === "choice");
  const numF = src.fields?.find((f) => f.key === b.sourceField) ?? src.fields?.find((f) => f.type === "number" || f.type === "money");
  if (choice) {
    const groups = new Map<string, number>();
    for (const r of rows) { const k = String(r.v[choice.key] || "Other"); groups.set(k, (groups.get(k) ?? 0) + (numF ? Number(r.v[numF.key]) || 0 : 1)); }
    return [...groups].slice(0, 8).map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 }));
  }
  return days.map((d) => ({ label: d === today ? "Today" : wk(d), value: rows.filter((r) => new Date(r.at).toISOString().slice(0, 10) === d).reduce((n, r) => n + (numF ? Number(r.v[numF.key]) || 0 : 1), 0) }));
}

/** A calculator's math, with the boxes as letters: + - * / ^ %, brackets, and round, min, max, sqrt, abs.
 *  Worked out by a small reader here, never run as code. null when it can't be worked out. */
export function calc(formula: string, vars: Record<string, number>): number | null {
  const src = formula.replace(/\s+/g, "").toLowerCase();
  if (!src) return null;
  let i = 0;
  const peek = () => src[i];
  const FN: Record<string, (...a: number[]) => number> = { round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, min: Math.min, max: Math.max, sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil };
  const atom = (): number => {
    if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") throw 0; i++; return v; }
    if (peek() === "-") { i++; return -atom(); }
    const m = /^(\d+(?:\.\d+)?|\.\d+)/.exec(src.slice(i));
    if (m) { i += m[0].length; return Number(m[0]); }
    const w = /^[a-z]+/.exec(src.slice(i));
    if (!w) throw 0;
    i += w[0].length;
    if (FN[w[0]] && peek() === "(") {
      i++; const args = [expr()];
      while (peek() === ",") { i++; args.push(expr()); }
      if (peek() !== ")") throw 0; i++;
      return FN[w[0]](...args);
    }
    if (w[0].length === 1 && w[0] in vars) return vars[w[0]];
    if (w[0].length === 1) return 0;
    throw 0;
  };
  const pow = (): number => { let v = atom(); while (peek() === "^") { i++; v = v ** atom(); } return v; };
  const term = (): number => {
    let v = pow();
    while (peek() === "*" || peek() === "/" || peek() === "%") { const op = src[i++]; const r = pow(); v = op === "*" ? v * r : op === "/" ? (r === 0 ? NaN : v / r) : v % r; }
    return v;
  };
  const expr = (): number => { let v = term(); while (peek() === "+" || peek() === "-") { const op = src[i++]; const r = term(); v = op === "+" ? v + r : v - r; } return v; };
  try { const v = expr(); return i === src.length && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null; } catch { return null; }
}

// ——— Templates ———————————————————————————————————————————————————————————————————————————————————————————————————
const F = (key: string, label: string, type: FieldType = "text", options?: string[]): MField => ({ key, label, type, ...(options ? { options } : {}) });
const th = (id: ThemeId, extra: Partial<Theme> = {}): Theme => ({ id, accent: THEMES.find((x) => x.id === id)!.accent, font: "sans", corners: "soft", surface: id === "night" ? "dark" : "white", banner: false, ...extra });
type Tpl = Omit<MakerSpec, "v" | "id" | "createdAt" | "updatedAt" | "from"> & { tid: string; line: string };

/** Ready-made plugins to start from (Start from a template). Each is an ordinary plugin: change anything. */
export const MAKER_TEMPLATES: readonly Tpl[] = [
  { tid: "plant-care", line: "A list with watering dates and a tracker", name: "Plant Care", tagline: "Water, feed and repot on time", icon: "Sprout", category: "Home", theme: th("garden"), layout: "stack",
    blocks: [
      { id: "stats", type: "stats", title: "At a glance", stats: [{ label: "Plants", of: "plants", what: "count" }, { label: "Need water", of: "plants", what: "due" }, { label: "Streak", of: "water", what: "streak" }] },
      { id: "plants", type: "list", title: "My plants", fields: [F("f0", "Plant"), F("f1", "Room", "choice", ["Living room", "Kitchen", "Bedroom", "Bathroom", "Office", "Outside"]), F("f2", "Water every", "days"), F("f3", "Last watered", "date")], due: { every: "f2", last: "f3" }, rowAction: { label: "Water", kind: "today", field: "f3" }, remind: { time: "09:00" } },
      { id: "water", type: "tracker", title: "Waterings", unit: "plants", goal: 1, step: 1 },
    ], actions: [{ label: "Add a plant", icon: "Plus", kind: "add", block: "plants" }] },
  { tid: "savings-jar", line: "A goal ring and a list of deposits", name: "Savings Jar", tagline: "Watch your savings fill up", icon: "PiggyBank", category: "Money", theme: th("ocean", { corners: "round" }), layout: "two",
    blocks: [
      { id: "jar", type: "goal", title: "Vacation fund", unit: "dollars", goal: 1500, step: 25, wide: true },
      { id: "adds", type: "list", title: "Money in", fields: [F("f0", "What"), F("f1", "Amount", "money"), F("f2", "Date", "date")], sumField: "f1" },
      { id: "chart", type: "chart", title: "This week", source: "jar" },
    ], actions: [{ label: "Add money", icon: "Plus", kind: "add", block: "adds" }] },
  { tid: "workout-streak", line: "A tracker, a timer and a log", name: "Workout Streak", tagline: "Move every day and keep the streak", icon: "Dumbbell", category: "Health", theme: th("sunset"), layout: "grid",
    blocks: [
      { id: "stats", type: "stats", title: "This week", stats: [{ label: "Streak", of: "mins", what: "streak" }, { label: "Today", of: "mins", what: "today" }, { label: "Workouts", of: "log", what: "count" }], wide: true },
      { id: "mins", type: "tracker", title: "Minutes moved", unit: "minutes", goal: 30, step: 5 },
      { id: "timer", type: "timer", title: "Workout timer", minutes: [10, 20, 30, 45] },
      { id: "log", type: "table", title: "Workouts", fields: [F("f0", "Workout", "choice", ["Walk", "Run", "Bike", "Strength", "Yoga", "Swim", "Other"]), F("f1", "Minutes", "number"), F("f2", "Date", "date"), F("f3", "How it felt", "rating")], sumField: "f1", wide: true },
    ], actions: [{ label: "Log a workout", icon: "Plus", kind: "add", block: "log" }] },
  { tid: "recipe-box", line: "Recipes with photos and a shopping list", name: "Recipe Box", tagline: "Family recipes, all in one place", icon: "ChefHat", category: "Food", theme: th("berry", { font: "serif" }), layout: "tabs",
    blocks: [
      { id: "recipes", type: "photos", title: "Recipes", fields: [F("f0", "Recipe"), F("f1", "Time (minutes)", "number"), F("f2", "Kind", "choice", ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack"])] },
      { id: "shop", type: "checklist", title: "Shopping list", items: ["Eggs", "Milk", "Flour", "Butter"] },
      { id: "notes", type: "notes", title: "Notes", prompt: "Swaps, family tips, who loves what" },
    ], actions: [{ label: "Add a recipe", icon: "Plus", kind: "add", block: "recipes" }, { label: "Dinner idea", icon: "Shuffle", kind: "random", block: "recipes" }] },
  { tid: "reading-log", line: "Pages a day, books read and a chart", name: "Reading Log", tagline: "Read a little every day", icon: "BookOpen", category: "School", theme: th("violet"), layout: "two",
    blocks: [
      { id: "pages", type: "tracker", title: "Pages today", unit: "pages", goal: 20, step: 5 },
      { id: "stats", type: "stats", title: "So far", stats: [{ label: "Books", of: "books", what: "count" }, { label: "Finished", of: "books", what: "done" }, { label: "Streak", of: "pages", what: "streak" }] },
      { id: "books", type: "list", title: "Books", fields: [F("f0", "Title"), F("f1", "Author"), F("f2", "Rating", "rating")], rowAction: { label: "Finished", kind: "done" }, wide: true },
      { id: "chart", type: "chart", title: "Pages this week", source: "pages", wide: true },
    ], actions: [{ label: "Add a book", icon: "Plus", kind: "add", block: "books" }] },
  { tid: "chore-chart", line: "A board of chores and a checklist", name: "Chore Chart", tagline: "Who does what, and when it's done", icon: "House", category: "Family", theme: th("gold"), layout: "stack",
    blocks: [
      { id: "daily", type: "checklist", title: "Every day", items: ["Make beds", "Dishes", "Feed the pets", "Tidy up"] },
      { id: "board", type: "board", title: "This week's chores", fields: [F("f0", "Chore"), F("f1", "Who", "choice", ["Mom", "Dad", "Kids", "Everyone"])], statuses: ["To do", "Doing", "Done"] },
      { id: "points", type: "counter", title: "Points", counters: ["Kid 1", "Kid 2"], unit: "points" },
    ], actions: [{ label: "New day", icon: "RotateCcw", kind: "reset", block: "daily" }, { label: "Add a chore", icon: "Plus", kind: "add", block: "board" }] },
  { tid: "study-timer", line: "A focus timer, a quiz and cards", name: "Study Timer", tagline: "Focus, then quiz yourself", icon: "GraduationCap", category: "School", theme: th("sky"), layout: "tabs",
    blocks: [
      { id: "focus", type: "timer", title: "Focus", minutes: [15, 25, 45] },
      { id: "quiz", type: "quiz", title: "Quick quiz", questions: [{ q: "What is 7 x 8?", choices: ["54", "56", "64"], answer: 1 }, { q: "Which is a noun?", choices: ["Run", "Happy", "Table"], answer: 2 }] },
      { id: "cards", type: "cards", title: "Flashcards", cards: [{ t: "Photosynthesis", a: "How plants make food from light" }, { t: "Mitosis", a: "A cell splitting into two" }, { t: "Gravity", a: "The pull between things with mass" }] },
    ], actions: [] },
  { tid: "client-tracker", line: "A table of clients and an hours counter", name: "Client Tracker", tagline: "Clients, jobs and what they owe", icon: "BriefcaseBusiness", category: "Work", theme: th("slate"), layout: "stack",
    blocks: [
      { id: "stats", type: "stats", title: "Business", stats: [{ label: "Clients", of: "clients", what: "count" }, { label: "Owed", of: "clients", what: "sum", field: "f3" }, { label: "Active", of: "clients", what: "open" }] },
      { id: "clients", type: "table", title: "Clients", fields: [F("f0", "Name"), F("f1", "Phone", "phone"), F("f2", "Job"), F("f3", "Owes", "money"), F("f4", "Next visit", "date")], sumField: "f3", rowAction: { label: "Paid", kind: "done" } },
      { id: "cal", type: "calendar", title: "Visits", fields: [F("f0", "Client"), F("f1", "Date", "date")], dateField: "f1" },
    ], actions: [{ label: "Add a client", icon: "Plus", kind: "add", block: "clients" }] },
  { tid: "habit-tracker", line: "Three trackers with streaks", name: "Habit Tracker", tagline: "Small habits, every day", icon: "Target", category: "Health", theme: th("violet", { corners: "round" }), layout: "grid",
    blocks: [
      { id: "water", type: "tracker", title: "Water", unit: "glasses", goal: 8, step: 1 },
      { id: "steps", type: "tracker", title: "Walk", unit: "minutes", goal: 20, step: 5 },
      { id: "screen", type: "tracker", title: "Screen time", unit: "hours", goal: 2, step: 0.5, lower: true },
      { id: "stats", type: "stats", title: "Streaks", stats: [{ label: "Water", of: "water", what: "streak" }, { label: "Walk", of: "steps", what: "streak" }, { label: "Screen", of: "screen", what: "streak" }], wide: true },
    ], actions: [] },
  { tid: "trip-planner", line: "A countdown, a packing list and plans", name: "Trip Planner", tagline: "Count down, pack and plan", icon: "Plane", category: "Travel", theme: th("sky", { banner: true }), layout: "two",
    blocks: [
      { id: "count", type: "countdown", title: "Leaving in", events: [{ label: "Trip day", date: "2027-06-15" }] },
      { id: "pack", type: "checklist", title: "Packing", items: ["Passport", "Chargers", "Toothbrush", "Sunscreen", "Snacks"] },
      { id: "plans", type: "calendar", title: "Plans", fields: [F("f0", "What"), F("f1", "Day", "date"), F("f2", "Cost", "money")], dateField: "f1", sumField: "f2", wide: true },
    ], actions: [{ label: "Add a plan", icon: "Plus", kind: "add", block: "plans" }] },
  { tid: "pet-care", line: "Pets, care dates and a vet log", name: "Pet Care", tagline: "Meds, food and vet visits", icon: "PawPrint", category: "Family", theme: th("sunset", { font: "rounded" }), layout: "stack",
    blocks: [
      { id: "care", type: "list", title: "Care", fields: [F("f0", "What"), F("f1", "Pet"), F("f2", "Every", "days"), F("f3", "Last done", "date")], due: { every: "f2", last: "f3" }, rowAction: { label: "Done", kind: "today", field: "f3" } },
      { id: "vet", type: "form", title: "Vet visits", fields: [F("f0", "Pet"), F("f1", "Date", "date"), F("f2", "Why"), F("f3", "Cost", "money")], prompt: "Log a vet visit" },
      { id: "walks", type: "counter", title: "Walks today", counters: ["Walks"], unit: "walks" },
    ], actions: [{ label: "Add care", icon: "Plus", kind: "add", block: "care" }] },
  { tid: "bill-tracker", line: "Bills with due days and a total", name: "Bill Tracker", tagline: "Never miss a payment", icon: "Receipt", category: "Money", theme: th("slate", { corners: "square" }), layout: "stack",
    blocks: [
      { id: "stats", type: "stats", title: "This month", stats: [{ label: "Bills", of: "bills", what: "count" }, { label: "Due now", of: "bills", what: "due" }, { label: "Total", of: "bills", what: "sum", field: "f1" }] },
      { id: "bills", type: "list", title: "Bills", fields: [F("f0", "Bill"), F("f1", "Amount", "money"), F("f2", "Every", "days"), F("f3", "Last paid", "date")], due: { every: "f2", last: "f3" }, sumField: "f1", rowAction: { label: "Paid", kind: "today", field: "f3" }, remind: { time: "09:00" } },
      { id: "chart", type: "chart", title: "By bill", source: "bills", sourceField: "f1" },
    ], actions: [{ label: "Add a bill", icon: "Plus", kind: "add", block: "bills" }] },
  { tid: "gift-list", line: "People, ideas and a budget", name: "Gift List", tagline: "Ideas for everyone, on budget", icon: "Gift", category: "Family", theme: th("berry"), layout: "stack",
    blocks: [
      { id: "budget", type: "goal", title: "Budget used", unit: "dollars", goal: 500, step: 10 },
      { id: "gifts", type: "board", title: "Gifts", fields: [F("f0", "Gift"), F("f1", "For"), F("f2", "Price", "money")], statuses: ["Idea", "Bought", "Wrapped"], sumField: "f2" },
      { id: "count", type: "countdown", title: "Big day", events: [{ label: "Holidays", date: "2027-12-25" }] },
    ], actions: [{ label: "Add a gift", icon: "Plus", kind: "add", block: "gifts" }] },
  { tid: "mood-journal", line: "A daily check-in and notes", name: "Mood Journal", tagline: "How you feel, day by day", icon: "Smile", category: "Health", theme: th("night", { font: "serif" }), layout: "stack",
    blocks: [
      { id: "mood", type: "form", title: "Check in", fields: [F("f0", "Mood", "choice", ["Great", "Good", "Okay", "Low", "Rough"]), F("f1", "Energy", "rating"), F("f2", "Why")], prompt: "How are you today?" },
      { id: "chart", type: "chart", title: "Moods", source: "mood" },
      { id: "journal", type: "notes", title: "Journal", prompt: "What's on your mind?" },
    ], actions: [] },
  { tid: "class-quiz", line: "A quiz and a points counter for a class", name: "Class Quiz", tagline: "Review questions and team points", icon: "Trophy", category: "School", theme: th("violet", { banner: true }), layout: "two",
    blocks: [
      { id: "quiz", type: "quiz", title: "Review", questions: [{ q: "The capital of France?", choices: ["Paris", "Rome", "Madrid"], answer: 0 }, { q: "8 + 5 =", choices: ["12", "13", "14"], answer: 1 }, { q: "Water freezes at", choices: ["0 C", "10 C", "100 C"], answer: 0 }] },
      { id: "teams", type: "counter", title: "Team points", counters: ["Team A", "Team B", "Team C"], unit: "points" },
    ], actions: [{ label: "New game", icon: "RotateCcw", kind: "reset", block: "teams" }] },
  { tid: "job-hunt", line: "A board of applications", name: "Job Hunt", tagline: "Every application, one board", icon: "Briefcase", category: "Work", theme: th("ocean"), layout: "stack",
    blocks: [
      { id: "stats", type: "stats", title: "Progress", stats: [{ label: "Applied", of: "jobs", what: "count" }, { label: "Open", of: "jobs", what: "open" }] },
      { id: "jobs", type: "board", title: "Applications", fields: [F("f0", "Company"), F("f1", "Job"), F("f2", "Applied", "date")], statuses: ["Applied", "Interview", "Offer", "No"] },
    ], actions: [{ label: "Add a job", icon: "Plus", kind: "add", block: "jobs" }] },
  { tid: "tip-split", line: "A calculator", name: "Tip and Split", tagline: "What everyone owes", icon: "Calculator", category: "Money", theme: th("garden", { corners: "round" }), layout: "stack",
    blocks: [{ id: "calc", type: "calculator", title: "Split the bill", inputs: [{ key: "b", label: "Bill", unit: "$" }, { key: "t", label: "Tip", unit: "%" }, { key: "p", label: "People" }], formula: "round(b * (1 + t / 100) / max(p, 1), 2)", resultLabel: "Each pays", resultUnit: "$" }], actions: [] },
  { tid: "party-plan", line: "A countdown, guests and a to-do list", name: "Party Plan", tagline: "Guests, food and the big day", icon: "PartyPopper", category: "Fun", theme: th("berry", { font: "rounded", banner: true }), layout: "two",
    blocks: [
      { id: "count", type: "countdown", title: "Party in", events: [{ label: "Party", date: "2027-03-20" }] },
      { id: "guests", type: "list", title: "Guests", fields: [F("f0", "Name"), F("f1", "Coming", "choice", ["Yes", "Maybe", "No"]), F("f2", "How many", "number")], sumField: "f2" },
      { id: "todo", type: "checklist", title: "To do", items: ["Invites", "Cake", "Decorations", "Music"], wide: true },
    ], actions: [{ label: "Add a guest", icon: "Plus", kind: "add", block: "guests" }] },
  // Pages (Dec 22, 2026): Notion-style, with headings, to-dos, toggles, columns and databases beside the plugin blocks.
  { tid: "weekly-planner", line: "A page: this week's focus, two lists side by side, dates and notes", name: "Weekly Planner", tagline: "Plan the week on one page", icon: "CalendarDays", category: "Work", theme: th("sky"), layout: "page", cover: "ocean",
    blocks: [
      { id: "focus", type: "callout", title: "", icon: "Target", tone: "blue", text: "This week's focus: write the one thing that matters most." },
      { id: "must", type: "checklist", title: "Must do", items: ["Plan Monday's big task", "Pay the bills", "Call back"] },
      { id: "nice", type: "checklist", title: "Nice to do", items: ["Clear the inbox", "Tidy the desk", "Something fun"], beside: true },
      { id: "t1", type: "text", title: "", style: "todo", text: "Book next week's time off" },
      { id: "d1", type: "divider", title: "" },
      { id: "cal", type: "calendar", title: "Dates this week", fields: [F("f0", "What"), F("f1", "Date", "date")], dateField: "f1" },
      { id: "notes", type: "toggle", title: "Notes and ideas", text: "Anything that comes up during the week goes here." },
    ], actions: [] },
  { tid: "my-day", line: "A page: today's to-dos and calendar from your hub, and notes", name: "My Day", tagline: "Everything for today on one page", icon: "Sun", category: "Home", theme: th("sunset"), layout: "page", cover: "dawn",
    blocks: [
      { id: "todos", type: "todos", title: "To do today", scope: "today" },
      { id: "agenda", type: "agenda", title: "On the calendar", scope: "today", beside: true },
      { id: "win", type: "callout", title: "", icon: "Star", tone: "yellow", text: "One win for today:" },
      { id: "notes", type: "text", title: "", style: "h3", text: "Notes" },
      { id: "n1", type: "text", title: "", style: "p", text: "" },
    ], actions: [] },
  { tid: "meeting-notes", line: "A page: agenda, notes, decisions and next steps", name: "Meeting Notes", tagline: "Every meeting on one tidy page", icon: "ClipboardList", category: "Work", theme: th("slate"), layout: "page", cover: "paper",
    blocks: [
      { id: "h1", type: "text", title: "", style: "h2", text: "Agenda" },
      { id: "a1", type: "text", title: "", style: "number", text: "Where we are" },
      { id: "a2", type: "text", title: "", style: "number", text: "What's next" },
      { id: "h2", type: "text", title: "", style: "h2", text: "Notes" },
      { id: "n1", type: "text", title: "", style: "p", text: "" },
      { id: "dec", type: "callout", title: "", icon: "Star", tone: "yellow", text: "Decisions: write what was agreed." },
      { id: "h3", type: "text", title: "", style: "h2", text: "Next steps" },
      { id: "s1", type: "text", title: "", style: "todo", text: "Send the notes to everyone" },
    ], actions: [] },
  { tid: "reading-list", line: "A page with a database: books by status, with stars", name: "Reading List", tagline: "Books to read, reading and read", icon: "BookOpen", category: "Hobbies", theme: th("berry"), layout: "page", cover: "dusk",
    blocks: [
      { id: "intro", type: "text", title: "", style: "p", text: "Every book you want to read, are reading or finished, with what you thought." },
      { id: "books", type: "database", title: "Books", db: { columns: [{ id: "c-title", name: "Title", type: "text" }, { id: "c-author", name: "Author", type: "text" },
        { id: "c-status", name: "Status", type: "select", options: [{ name: "Want to read", color: "#64748b" }, { name: "Reading", color: "#2563eb" }, { name: "Read", color: "#16a34a" }] }, { id: "c-stars", name: "Stars", type: "number" }, { id: "c-done", name: "Finished", type: "date" }],
        rows: [{ id: "r1", cells: { "c-title": "The first book", "c-author": "An author", "c-status": "Reading" } }, { id: "r2", cells: { "c-title": "A book I loved", "c-author": "Someone", "c-status": "Read", "c-stars": 5 } }],
        views: [{ id: "v-board", name: "Board", kind: "board", groupBy: "c-status" }, { id: "v-table", name: "Table", kind: "table" }], viewId: "v-board", summaries: [] } as unknown as TableDoc },
    ], actions: [] },
];
export const TEMPLATE_CATEGORIES = ["All", ...MAKER_CATEGORIES] as const;

/** A new plugin from a template (or blank). */
export function fromTemplate(tid: string | null, now = Date.now()): MakerSpec {
  const tpl = tid ? MAKER_TEMPLATES.find((x) => x.tid === tid) : undefined;
  if (!tpl) return cleanSpec({ name: "My plugin", tagline: "", icon: "Sparkles", theme: th("violet"), layout: "stack", blocks: [], actions: [], createdAt: now, updatedAt: now });
  const { tid: _t, line: _l, ...rest } = tpl;
  return cleanSpec({ ...JSON.parse(JSON.stringify(rest)), from: tpl.tid, createdAt: now, updatedAt: now });
}

/** A new block of a kind, ready to use. */
export function newBlock(type: BlockType, existing: Block[]): Block {
  const id = `${type.slice(0, 5)}${Math.random().toString(36).slice(2, 7)}`;
  const firstList = existing.find((b) => ["list", "table", "board"].includes(b.type));
  const firstTrack = existing.find((b) => ["tracker", "counter", "goal"].includes(b.type));
  const base: any = { id, type, title: BLOCK_INFO[type].name };
  if (type === "list" || type === "table") base.fields = [F("f0", "Name"), F("f1", "Notes")];
  if (type === "board") { base.fields = [F("f0", "Card")]; base.statuses = ["To do", "Doing", "Done"]; }
  if (type === "calendar") { base.fields = [F("f0", "What"), F("f1", "Date", "date")]; base.dateField = "f1"; }
  if (type === "form") base.fields = [F("f0", "Answer")];
  if (type === "photos") base.fields = [F("f0", "Caption")];
  if (type === "checklist") base.items = ["First step", "Second step", "Third step"];
  if (type === "tracker") { base.unit = "times"; base.goal = 5; }
  if (type === "counter") base.counters = ["Count"];
  if (type === "goal") { base.unit = "dollars"; base.goal = 100; base.step = 10; }
  if (type === "countdown") base.events = [{ label: "The big day", date: dayAdd(new Date().toISOString().slice(0, 10), 30) }];
  if (type === "cards") base.cards = [{ t: "First idea" }, { t: "Second idea" }, { t: "Third idea" }];
  if (type === "quiz") base.questions = [{ q: "Your first question?", choices: ["Yes", "No"], answer: 0 }];
  if (type === "calculator") { base.inputs = [{ key: "a", label: "First number" }, { key: "b", label: "Second number" }]; base.formula = "a + b"; }
  if (type === "links") base.links = [];
  if (type === "chart") base.source = (firstTrack ?? firstList)?.id;
  if (type === "stats") base.stats = [...(firstList ? [{ label: "Items", of: firstList.id, what: "count" }] : []), ...(firstTrack ? [{ label: "Streak", of: firstTrack.id, what: "streak" }] : [])];
  if (type === "text") { base.title = ""; base.style = "p"; base.text = ""; }
  if (type === "toggle") { base.title = "Toggle"; base.text = ""; }
  if (type === "callout") { base.title = ""; base.text = "Something worth noticing."; }
  if (type === "divider" || type === "image") base.title = "";
  if (type === "todos") { base.title = "To-dos"; base.scope = "today"; }
  if (type === "agenda") { base.title = "Coming up"; base.scope = "week"; }
  if (type === "page") { base.title = "Untitled"; base.blocks = [{ id: `text${Math.random().toString(36).slice(2, 7)}`, type: "text", style: "p", text: "" }]; }
  if (type === "database") { base.title = "Database"; base.db = { columns: [{ id: "c-name", name: "Name", type: "text" }, { id: "c-status", name: "Status", type: "select", options: [{ name: "To do", color: "#64748b" }, { name: "Doing", color: "#2563eb" }, { name: "Done", color: "#16a34a" }] }, { id: "c-date", name: "Date", type: "date" }],
    views: [{ id: "v-table", name: "Table", kind: "table" }, { id: "v-board", name: "Board", kind: "board", groupBy: "c-status" }], viewId: "v-table", summaries: [], rows: [] }; }
  return cleanBlock(base)!;
}

/** The hub's to-dos a "My to-dos" block shows: open ones in its scope, late first then by day (no day last), and
 *  the ones ticked today so a tick doesn't make one vanish. */
export function todosFor<T extends { id: string; done: boolean; dueDate: string; completedAt?: string }>(tasks: readonly T[], scope: string | undefined, today: string, max = 40): T[] {
  const until = scope === "week" ? dayAdd(today, 6) : scope === "all" ? "9999-12-31" : today;
  const doneToday = (t: T) => t.done && (t.completedAt ?? "").slice(0, 10) === today;
  return tasks.filter((t) => doneToday(t) || (!t.done && (scope === "all" ? true : !!t.dueDate && t.dueDate <= until)))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")).slice(0, max);
}
/** The days a "My calendar" block covers. */
export const agendaRange = (scope: string | undefined, today: string): [string, string] => [today, scope === "today" ? today : dayAdd(today, scope === "month" ? 29 : 6)];

/** A text block of a style, for Enter and the slash menu. */
export function newText(style: TextStyle = "p", text = ""): Block {
  return { id: `text${Math.random().toString(36).slice(2, 9)}`, type: "text", title: "", style, text };
}

// ——— Pages: blocks inside blocks, moved around ————————————————————————————————————————————————————————————————————
/** Every block, those inside pages too, in reading order. */
export function allBlocks(blocks: readonly Block[]): Block[] {
  const out: Block[] = [];
  const walk = (list: readonly Block[]) => { for (const b of list) { out.push(b); if (b.blocks) walk(b.blocks); } };
  walk(blocks);
  return out;
}
/** The blocks of the page at a path of page block ids ([] is the top). null when the path is gone. */
export function blocksAt(blocks: Block[], path: readonly string[]): Block[] | null {
  let cur = blocks;
  for (const id of path) { const p = cur.find((b) => b.id === id && b.type === "page"); if (!p) return null; cur = p.blocks ?? []; }
  return cur;
}
/** The same tree with the page at a path changed. */
export function withBlocksAt(blocks: Block[], path: readonly string[], change: (list: Block[]) => Block[]): Block[] {
  if (!path.length) return change(blocks);
  return blocks.map((b) => (b.id === path[0] && b.type === "page" ? { ...b, blocks: withBlocksAt(b.blocks ?? [], path.slice(1), change) } : b));
}
/** The same tree with one block (found anywhere, inside pages too) changed. */
export function replaceBlock(blocks: Block[], next: Block): Block[] {
  return blocks.map((b) => (b.id === next.id ? next : b.blocks ? { ...b, blocks: replaceBlock(b.blocks, next) } : b));
}
/** A copy of a block, and of every block inside it, each with a new id. */
export function copyBlock(b: Block): Block {
  const c: Block = JSON.parse(JSON.stringify(b));
  const fresh = (x: Block) => { x.id = `${x.type.slice(0, 5)}${Math.random().toString(36).slice(2, 9)}`; x.blocks?.forEach(fresh); };
  fresh(c);
  return c;
}
/** A blank page: one line to start typing on. */
export function blankPage(now = Date.now()): MakerSpec {
  return cleanSpec({ name: "Untitled page", tagline: "", icon: "FileText", theme: th("violet"), layout: "page", blocks: [newText("p")], actions: [], createdAt: now, updatedAt: now });
}
/** The page titles along a path, for its breadcrumb. */
export const pathTitles = (blocks: Block[], path: readonly string[]) => path.map((_, i) => { const list = blocksAt(blocks, path.slice(0, i)); return list?.find((b) => b.id === path[i])?.title ?? ""; });

/** A page's blocks in rows: a block marked beside joins the row before it (up to three). */
export function pageRows(blocks: readonly Block[]): Block[][] {
  const rows: Block[][] = [];
  for (const b of blocks) { const last = rows[rows.length - 1]; if (b.beside && last && last.length < 3) last.push(b); else rows.push([b]); }
  return rows;
}

/** Puts a new block under another (under its whole row of columns), or at the top when afterId is null. */
export function insertAfter(list: Block[], afterId: string | null, block: Block): Block[] {
  const { beside: _b, ...fresh } = block;
  if (!afterId) return tidy([fresh as Block, ...list]);
  const row = pageRows(list).find((r) => r.some((b) => b.id === afterId));
  const at = row ? list.findIndex((b) => b.id === row[row.length - 1].id) + 1 : list.length;
  const next = [...list];
  next.splice(at, 0, fresh as Block);
  return tidy(next);
}

/** Drag and drop: moves a block before or after another, or beside it as a new column. */
export function moveBlock(list: Block[], id: string, targetId: string, where: "before" | "after" | "beside" | "left"): Block[] {
  if (id === targetId) return list;
  const from = list.findIndex((b) => b.id === id);
  if (from < 0 || !list.some((b) => b.id === targetId)) return list;
  const moving = { ...list[from] };
  const rest = list.filter((b) => b.id !== id);
  // The block after the moved one takes its place in its row.
  if (!moving.beside && rest[from] && rest[from].beside && list[from + 1]?.id === rest[from].id) rest[from] = { ...rest[from], beside: false };
  delete moving.beside;
  let at = rest.findIndex((b) => b.id === targetId);
  if (where === "left") {
    // A new column on the target's left: it takes the target's place in the row, and the target sits beside it.
    const row = pageRows(rest).find((r) => r.some((b) => b.id === targetId))!;
    if (row.length >= 3) where = "before";
    else { const tb = rest[at]; rest[at] = { ...tb, beside: true }; rest.splice(at, 0, tb.beside ? { ...moving, beside: true } : moving); return tidy(rest); }
  }
  if (where === "beside") {
    const row = pageRows(rest).find((r) => r.some((b) => b.id === targetId))!;
    if (row.length >= 3) { where = "after"; }
    else { at = rest.findIndex((b) => b.id === row[row.length - 1].id); rest.splice(at + 1, 0, { ...moving, beside: true }); return tidy(rest); }
  }
  if (where === "after") {
    // After a whole row, so the row isn't split.
    const row = pageRows(rest).find((r) => r.some((b) => b.id === targetId))!;
    at = rest.findIndex((b) => b.id === row[row.length - 1].id) + 1;
  } else {
    const row = pageRows(rest).find((r) => r.some((b) => b.id === targetId))!;
    at = rest.findIndex((b) => b.id === row[0].id);
  }
  rest.splice(at, 0, moving);
  return tidy(rest);
}
/** No empty "beside" marks, none on the first block, and rows of at most three. */
function tidy(list: Block[]): Block[] {
  let run = 0;
  return list.map((b, i) => {
    if (b.beside && i > 0 && run < 3) { run++; return b; }
    run = 1;
    if (b.beside === undefined) return b;
    const { beside: _b, ...rest } = b; return rest as Block;
  });
}
/** Takes a block out of a page; the one beside it moves into its place in the row. */
export function removeBlock(list: Block[], id: string): Block[] {
  const i = list.findIndex((b) => b.id === id);
  if (i < 0) return list;
  const next = list.filter((b) => b.id !== id);
  if (!list[i].beside && next[i]?.beside) next[i] = { ...next[i], beside: false };
  return tidy(next);
}

/** A plugin made on the free grid, as a page: top to bottom, and plugs that sat side by side as columns (up to three),
 *  as wide as they were next to each other. Nothing in it is lost. */
export function freeToPage(spec: MakerSpec): MakerSpec {
  const list = spec.blocks.map((b, i) => ({ b, i, p: b.pos ?? { x: 0, y: 10_000 + i, w: 12, h: 4 } })).sort((a, z) => a.p.y - z.p.y || a.p.x - z.p.x);
  const rows: (typeof list)[] = [];
  for (const it of list) {
    const row = rows[rows.length - 1];
    const top = row?.[0].p;
    if (row && top && row.length < 3 && it.p.y < top.y + Math.max(2, Math.min(...row.map((r) => r.p.h))) / 2 && !row.some((r) => it.p.x < r.p.x + r.p.w && it.p.x + it.p.w > r.p.x)) row.push(it);
    else rows.push([it]);
  }
  const blocks: Block[] = [];
  for (const row of rows) {
    row.sort((a, z) => a.p.x - z.p.x);
    const avg = row.reduce((n, r) => n + r.p.w, 0) / row.length;
    row.forEach((r, j) => {
      const { pos: _p, beside: _s, grow: _g, ...rest } = r.b;
      const grow = row.length > 1 ? Math.round((r.p.w / avg) * 100) / 100 : 1;
      blocks.push({ ...rest, ...(j ? { beside: true } : {}), ...(Math.abs(grow - 1) > 0.01 ? { grow } : {}) } as Block);
    });
  }
  return cleanSpec({ ...spec, layout: "page", blocks });
}

/** The slash menu: every kind of block (and every text style) whose name has the words typed after "/". */
export type SlashItem = { key: string; name: string; line: string; type: BlockType; style?: TextStyle; group: BlockGroup };
export const SLASH_ITEMS: readonly SlashItem[] = [
  ...TEXT_STYLES.map((style): SlashItem => ({ key: `text-${style}`, name: TEXT_STYLE_INFO[style].name, line: TEXT_STYLE_INFO[style].line, type: "text", style, group: "Page" })),
  ...BLOCK_TYPES.filter((x) => x !== "text").map((type): SlashItem => ({ key: type, name: BLOCK_INFO[type].name, line: BLOCK_INFO[type].line, type, group: BLOCK_INFO[type].group })),
];
export function slashMatches(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SLASH_ITEMS];
  const words = q.split(/\s+/);
  return SLASH_ITEMS.filter((x) => { const hay = `${x.name} ${x.line} ${x.type}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)));
}
/** A block turned into another kind from the slash menu: it keeps its place, and a text block keeps its words. */
export function turnInto(b: Block, item: SlashItem, existing: Block[]): Block {
  if (item.type === "text") return { ...b, type: "text", style: item.style ?? "p", text: b.type === "text" ? (b.text ?? "").replace(/^\/\S*\s?/, "") : "", title: "" };
  const fresh = newBlock(item.type, existing);
  return { ...fresh, id: b.id, ...(b.beside ? { beside: true } : {}) };
}

// ——— Databases: the rows people keep are records, so they're saved for a plugin from the store too ————————————————
/** Shows that a database's starting rows were copied into records (once, so deleting them all sticks). */
export const dbSeedId = (blockId: string) => `seed-${blockId}`;
/** A database's rows: the records kept for it, or (never touched yet) the rows it starts with. */
export function dbRows(b: Block, recs: readonly MakerRecord[]): TRow[] {
  const mine = recs.filter((r) => r.b === b.id);
  if (!mine.some((r) => r.id === dbSeedId(b.id))) return b.db?.rows ?? [];
  const out: TRow[] = [];
  for (const r of mine) {
    if (r.id === dbSeedId(b.id) || typeof r.v.text !== "string") continue;
    try { const cells = JSON.parse(r.v.text); if (cells && typeof cells === "object" && !Array.isArray(cells)) out.push({ id: r.id, cells }); } catch { /* a broken row is skipped */ }
  }
  return out;
}
/** The database as one table to show and change (TableView), its rows from records. */
export function dbDoc(b: Block, recs: readonly MakerRecord[]): TableDoc {
  const doc = b.db!;
  return cleanTable({ ...doc, id: b.id, name: b.title, rows: dbRows(b, recs) }) ?? { ...doc, rows: [] };
}
/** After a change in the table: its rows back into records (in order), anything else of the plugin's untouched. */
export function dbRecords(b: Block, rows: readonly TRow[], recs: readonly MakerRecord[], now = Date.now()): MakerRecord[] {
  const others = recs.filter((r) => r.b !== b.id);
  const seed: MakerRecord = { id: dbSeedId(b.id), b: b.id, v: { seed: true }, at: 0 };
  return [...others, seed, ...rows.map((r, i) => ({ id: /^[\w-]{1,40}$/.test(r.id) && r.id !== seed.id ? r.id : newTid("r"), b: b.id, v: { text: JSON.stringify(r.cells).slice(0, 20000) }, at: now + i }))];
}

/** A page made from one of the Templates (the Notion-style tables): a cover, a line about it, and its database. */
export function pageFromTableTemplate(t: HubTemplateDef, now = Date.now()): MakerSpec {
  const theme = THEMES.reduce((best, x) => (hexGap(x.accent, t.color) < hexGap(best.accent, t.color) ? x : best), THEMES[0] as (typeof THEMES)[number]);
  return cleanSpec({
    name: t.name.slice(0, 40), tagline: t.tagline, icon: (MAKER_ICONS as readonly string[]).includes(t.icon) ? t.icon : "Sparkles", category: "Home",
    theme: { id: theme.id, accent: theme.accent, font: "sans", corners: "soft", surface: theme.id === "night" ? "dark" : "white", banner: false },
    layout: "page", cover: "accent", from: `t-${t.id}`.slice(0, 30).toLowerCase().replace(/[^a-z0-9-]/g, "-"),
    blocks: [
      ...(t.description || t.tagline ? [{ id: "intro", type: "text", style: "p", text: t.description || t.tagline }] : []),
      { id: "db", type: "database", title: t.name, db: { columns: t.columns, rows: t.rows, views: t.views, viewId: t.views[0]?.id, summaries: t.summaries, rules: t.rules } },
    ],
    actions: [], createdAt: now, updatedAt: now,
  });
}
const hexGap = (a: string, b: string) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); const [x, y] = [p(a), p(b)]; return x.reduce((n, v, i) => n + (v - y[i]) ** 2, 0); };

// ——— Saved in the person's account (app data "plugin-maker") —————————————————————————————————————————————————————————
/** Their plugins, what they keep in each, and which they've sent to the store (local id → Marketplace id). */
export type MakerStore = { plugins: MakerSpec[]; records: Record<string, MakerRecord[]>; listed: Record<string, string> };
export function cleanMakerStore(raw: any): MakerStore {
  const plugins = (Array.isArray(raw?.plugins) ? raw.plugins : []).slice(0, 100).map(cleanSpec);
  const ids = new Set(plugins.map((p: MakerSpec) => p.id));
  const records: Record<string, MakerRecord[]> = {};
  if (raw?.records && typeof raw.records === "object") for (const [k, v] of Object.entries(raw.records)) if (ids.has(k)) records[k] = cleanRecords(v);
  const listed: Record<string, string> = {};
  if (raw?.listed && typeof raw.listed === "object") for (const [k, v] of Object.entries(raw.listed)) if (ids.has(k) && typeof v === "string" && /^u-[a-z0-9]{8,16}$/.test(v)) listed[k] = v;
  return { plugins, records, listed };
}

/** A summary of a plugin as text, for its Share button. */
export function shareText(s: MakerSpec, recs: MakerRecord[], today: string): string {
  const lines = [s.name];
  for (const b of s.blocks) {
    if (b.type === "stats") lines.push(...(b.stats ?? []).map((x) => `${x.label}: ${statValue(x, allBlocks(s.blocks), recs, today)}`));
    if (b.type === "text" && b.text) lines.push(b.style === "todo" ? `[${recs.some((r) => r.b === b.id && r.v.tick === true) ? "x" : " "}] ${b.text}` : b.text);
    if (["list", "table", "board", "calendar"].includes(b.type)) { const rows = recs.filter((r) => r.b === b.id && !r.d); if (rows.length) lines.push(`${b.title}: ${rows.slice(0, 12).map((r) => String(r.v[b.fields?.[0]?.key ?? "f0"] ?? "")).filter(Boolean).join(", ")}`); }
    if (b.type === "tracker") lines.push(`${b.title} today: ${dayValue(recs, b.id, today)} ${b.unit ?? ""}`.trim());
  }
  return lines.join("\n");
}

// ——— Reminders ———————————————————————————————————————————————————————————————————————————————————————————————————
/** How long after its time a reminder can still go out (the server checks every minute). */
export const MAKER_REMIND_WINDOW = 30;
export type MakerReminder = { key: string; title: string; body: string; url: string };
/** Where a reminder opens: the plugin, inside LifeHub (AriseTodo.tsx hands the id to Plugin Maker). */
export const makerUrl = (pluginId: string) => `/#/lifehub?go=pro&app=plugin-maker&maker=${encodeURIComponent(pluginId)}`;
const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
const names = (list: string[], max = 3) => (list.length <= max ? list.join(", ").replace(/, ([^,]*)$/, " and $1") : `${list.slice(0, max).join(", ")} and ${list.length - max} more`);
const fmtN = (n: number) => String(Math.round(n * 100) / 100);
const sentence = (t: string) => t.replace(/\s+\./g, ".").replace(/\s{2,}/g, " ").trim();

/** What one block would say today, or "" when there's nothing to say (everything done, nothing due). */
export function reminderText(b: Block, recs: MakerRecord[], today: string): string {
  const rows = recs.filter((r) => r.b === b.id && !r.d);
  const first = (r: MakerRecord) => String(r.v[b.fields?.[0]?.key ?? "f0"] ?? "").trim();
  if (b.type === "list" || b.type === "table" || b.type === "board") {
    if (b.due) {
      const due = rows.filter((r) => { const d = dueOf(b, r, today); return !!d && d.inDays <= 0; }).map(first).filter(Boolean);
      return due.length ? `${names(due)}: ${(b.rowAction?.label || "due").toLowerCase()} today.` : "";
    }
    if (b.type === "board") { const last = b.statuses?.[b.statuses.length - 1]; const open = rows.filter((r) => (r.v.s || b.statuses?.[0]) !== last); return open.length ? `${open.length} on ${b.title} not ${String(last || "done").toLowerCase()} yet.` : ""; }
    const open = rows.filter((r) => r.v.done !== true);
    return b.rowAction?.kind === "done" && open.length ? `${open.length} left on ${b.title}.` : "";
  }
  if (b.type === "calendar") { const on = rows.filter((r) => r.v[b.dateField ?? ""] === today).map(first).filter(Boolean); return on.length ? `Today: ${names(on)}.` : ""; }
  if (b.type === "checklist") {
    const own = recs.filter((r) => r.b === b.id && typeof r.v.label === "string");
    const total = (b.items?.length ?? 0) + own.length;
    const done = recs.filter((r) => r.b === b.id && r.v.tick === true).length;
    return total > done ? `${total - done} left on ${b.title}.` : "";
  }
  if (b.type === "tracker") {
    const v = dayValue(recs, b.id, today);
    if (b.lower) return "";
    if (b.goal) return v < b.goal ? sentence(`${fmtN(v)} of ${fmtN(b.goal)} ${b.unit ?? ""} so far today.`) : "";
    return v > 0 ? "" : `Nothing in ${b.title} today yet.`;
  }
  if (b.type === "goal") { const total = recs.filter((r) => r.b === b.id).reduce((n, r) => n + (Number(r.v.n) || 0), 0); return b.goal && total < b.goal ? sentence(`${Math.round((total / b.goal) * 100)}% of the way to ${fmtN(b.goal)} ${b.unit ?? ""}.`) : ""; }
  if (b.type === "countdown") {
    const own = recs.filter((r) => r.b === b.id).map((r) => ({ label: String(r.v.label ?? ""), date: String(r.v.date ?? "") }));
    const soon = [...(b.events ?? []), ...own].map((e) => ({ ...e, left: isDay(e.date) ? daysBetween(today, e.date) : -1 })).filter((e) => e.label && (e.left === 0 || e.left === 1 || e.left === 7));
    return soon.map((e) => (e.left === 0 ? `Today: ${e.label}.` : e.left === 1 ? `Tomorrow: ${e.label}.` : `${e.label} is a week away.`)).join(" ");
  }
  if (b.type === "form") return recs.some((r) => r.b === b.id && r.d === today) ? "" : b.prompt || `Time to fill in ${b.title}.`;
  if (b.type === "timer") return recs.some((r) => r.b === b.id && r.d === today) ? "" : `Time for ${b.title}.`;
  if (b.type === "notes") return b.prompt || `A moment for ${b.title}.`;
  if (b.type === "quiz") return `Ready for ${b.title}?`;
  if (b.type === "cards") return `Today's card in ${b.title} is waiting.`;
  return "";
}

/** A day and the minutes past midnight at a place. */
function localNow(nowMs: number, timeZone: string): { date: string; minutes: number } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(nowMs));
    const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
    return { date: `${g("year")}-${g("month")}-${g("day")}`, minutes: Number(g("hour")) * 60 + Number(g("minute")) };
  } catch { return null; }
}

/** The reminders due now for one person's plugins, at their local time. Each goes out once a day, at most 5 at once. */
export function dueMakerReminders(raw: unknown, nowMs: number, timeZone: string, sent: Record<string, unknown> = {}): MakerReminder[] {
  const now = localNow(nowMs, timeZone);
  if (!now) return [];
  const store = cleanMakerStore(raw);
  const out: MakerReminder[] = [];
  for (const s of store.plugins) for (const b of s.blocks) {
    if (!b.remind) continue;
    const at = toMin(b.remind.time);
    if (now.minutes < at || now.minutes >= at + MAKER_REMIND_WINDOW) continue;
    const key = `mk:${s.id}:${b.id}:${now.date}`;
    if (sent[key]) continue;
    const body = reminderText(b, store.records[s.id] ?? [], now.date);
    if (body) out.push({ key, title: `${s.name} · ${b.title}`, body, url: makerUrl(s.id) });
  }
  return out.slice(0, 5);
}
/** Whether anything in someone's plugins sends reminders (the server only keeps reading those). */
export const hasMakerReminders = (raw: unknown) => cleanMakerStore(raw).plugins.some((p) => p.blocks.some((b) => !!b.remind));
