// Kindle Fridge Screen (the owner, Jan 1, 2027: "a kindle plugin where users can change the layout of their kindle,
// leave note, etc"): what the Kindle pages at arisetodo.com/kindle (server/kindle.ts) show, set from the phone and saved
// to the account as the premium plugin's data ("kindle", /api/app-data/kindle). The Kindle's own Settings page (time
// zone, text size) still wins on that Kindle when something is chosen there; these are the defaults for every Kindle.
// Pure, so it's tested.

export type KindleLayout = "widgets" | "list" | "calendar" | "split" | "week" | "photo" | "dashboard";
export const KINDLE_LAYOUTS: { id: KindleLayout; name: string; about: string }[] = [
  { id: "widgets", name: "Widgets", about: "Boxes side by side: the date, what's next, shopping and dinner" },
  { id: "list", name: "Big list", about: "Everything one under the other, in bigger type" },
  { id: "calendar", name: "Calendar first", about: "Today and the next days on top, then everything else" },
  { id: "split", name: "Split", about: "Two columns: pick which boxes go left and right, or FamilyHub beside LifeHub" },
  { id: "week", name: "Week board", about: "The whole week across the top, like a paper wall calendar" },
  { id: "photo", name: "Photo frame", about: "The photo of the week big, with the date and what's next" },
  { id: "dashboard", name: "Dashboard", about: "Lots of small boxes, two across, to see everything at once" },
];
/** Boxes the Kindle can show. The first eight were there from the start; the rest came Jan 2, 2027 (the owner: "do all
 *  ... all 25 features and build it into the plugin so users can easily toggle on and off"). Each is off until it's
 *  switched on, so a Kindle already on the fridge looks the same. WorkHub's Kindle shows only WORK_CARDS. */
export type KindleCard = "date" | "next" | "todo" | "grocery" | "dinner" | "chores" | "countdowns" | "birthdays"
  | "bills" | "stars" | "polls" | "trip" | "goals" | "meals" | "hubnotes" | "weather" | "habits"
  | "water" | "history" | "quote" | "headlines" | "readlater" | "recipe" | "word"
  | "wifi" | "emergency" | "chart" | "board" | "timers" | "photo" | "trash" | "potty";
export type KindleGroup = "day" | "family" | "home" | "daily" | "kitchen";
export const KINDLE_GROUPS: { id: KindleGroup; name: string }[] = [
  { id: "day", name: "Your day" }, { id: "family", name: "Family" }, { id: "home", name: "Around the house" },
  { id: "daily", name: "Something new each day" }, { id: "kitchen", name: "Reading and cooking" },
];
export const KINDLE_CARDS: { id: KindleCard; name: string; about: string; group: KindleGroup }[] = [
  { id: "date", name: "Date", about: "Today's date, or the time, big", group: "day" },
  { id: "next", name: "Up next", about: "What's next on the calendar", group: "day" },
  { id: "todo", name: "To do", about: "What's due today, to check off", group: "day" },
  { id: "grocery", name: "Shopping list", about: "What's left to buy", group: "home" },
  { id: "dinner", name: "Dinner tonight", about: "Tonight's meal, or tomorrow's plans", group: "kitchen" },
  { id: "chores", name: "Chores", about: "Today's chores, who has each, and its points", group: "family" },
  { id: "countdowns", name: "Countdowns", about: "Days to go", group: "day" },
  { id: "birthdays", name: "Birthdays", about: "Birthdays coming up", group: "family" },
  { id: "bills", name: "Bills due", about: "Due this week, and how many are paid this month", group: "home" },
  { id: "stars", name: "Star chart", about: "Each kid's stars", group: "family" },
  { id: "polls", name: "Family polls", about: "What's winning, and who hasn't voted", group: "family" },
  { id: "trip", name: "Next trip", about: "Days to go and how much is packed", group: "family" },
  { id: "goals", name: "Family goals", about: "Each goal with how far along it is", group: "family" },
  { id: "meals", name: "Meals this week", about: "The whole week's meals", group: "kitchen" },
  { id: "hubnotes", name: "Pinned hub notes", about: "Notes pinned in the hub (never locked ones)", group: "home" },
  { id: "weather", name: "Weather", about: "Today's weather, the high and the low", group: "day" },
  { id: "habits", name: "Habits and routines", about: "Check them off on the Kindle", group: "day" },
  { id: "water", name: "Water", about: "Today's water, your streak and your pet", group: "day" },
  { id: "history", name: "Today in history", about: "One thing that happened on this day", group: "daily" },
  { id: "quote", name: "Quote of the day", about: "From Famous Quotes & Life Lessons", group: "daily" },
  { id: "headlines", name: "Headlines", about: "Five top stories, words only", group: "daily" },
  { id: "readlater", name: "Read Later", about: "Your saved articles, to read on the Kindle", group: "kitchen" },
  { id: "recipe", name: "Cooking mode", about: "Tonight's recipe, one big step at a time", group: "kitchen" },
  { id: "word", name: "Word of the day", about: "A word and what it means", group: "daily" },
  { id: "wifi", name: "Guest Wi-Fi", about: "The network, the password and a code to scan", group: "home" },
  { id: "emergency", name: "Emergency info", about: "Doctor, poison control, the vet and the address", group: "home" },
  { id: "chart", name: "Chore chart", about: "The week across, people down, checks as they're done", group: "family" },
  { id: "board", name: "Message board", about: "Notes the family leaves from their phones, with their names", group: "family" },
  { id: "timers", name: "Timers", about: "Timers started from your phone, counting down", group: "day" },
  { id: "photo", name: "Photo of the week", about: "From Family Photos", group: "family" },
  { id: "trash", name: "Trash and recycling", about: "\u201cRecycling goes out tomorrow\u201d", group: "home" },
  // Potty Training on the fridge (the owner, Jan 2, 2027): next try, today's wins, log buttons and a sit timer.
  { id: "potty", name: "Potty training", about: "Next try, today's wins, log Pee, Poop, Tried or Accident, and a sit timer", group: "family" },
];
/** Box sizes: small boxes sit two across in Widgets and Split; large ones have bigger type. */
export type CardSize = "s" | "m" | "l";
export const SMALL_FIRST: readonly KindleCard[] = ["date", "next", "grocery", "dinner", "weather", "water", "trash", "timers", "word", "trip", "wifi"];
export type KindleLook = {
  /** What the date box shows big: the day of the month, the time, or the hub's name with the date. */
  header: "date" | "clock" | "hub";
  corners: "round" | "square";
  /** Extra bold type and borders, for older Kindles with paler screens. */
  contrast: "normal" | "bold";
  /** What the fridge screen shows in the night hours. */
  nightShows: "clock" | "tomorrow" | "blank";
  /** Split: the boxes marked left and right, or FamilyHub's day beside LifeHub's. */
  splitBy: "columns" | "hubs";
};
export type KindleWifi = { name: string; password: string; security: "WPA" | "WEP" | "nopass"; hidden: boolean };
export type KindleEmergency = { address: string; doctor: string; vet: string; poison: string; lines: { label: string; value: string }[] };
/** Pickup days, 0 Sunday to 6 Saturday. Recycling every week or every other week, counted from a day it went out. */
export type KindleTrash = { trash: number[]; recycle: number[]; recycleEvery: 1 | 2; recycleFrom: string };
export type KindleTimer = { id: string; label: string; ends: string };
export const MAX_TIMERS = 6;
export const POISON_CONTROL = "1-800-222-1222";
/** What WorkHub's Kindle may show: to-dos and the calendar, never anything about a student (server/kindle.ts). */
export const WORK_CARDS: readonly KindleCard[] = ["date", "next", "todo"];
/** The time zones a Kindle can be set to (server/kindle.ts Settings uses the same list). */
export const KINDLE_ZONES: [string, string][] = [
  ["America/New_York", "Eastern"], ["America/Chicago", "Central"], ["America/Denver", "Mountain"], ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"], ["America/Anchorage", "Alaska"], ["Pacific/Honolulu", "Hawaii"], ["America/Puerto_Rico", "Puerto Rico"],
  ["Europe/London", "London"], ["Europe/Paris", "Central Europe"], ["Asia/Kolkata", "India"], ["Asia/Manila", "Philippines"], ["Australia/Sydney", "Sydney"],
];
export const KINDLE_REFRESH = [5, 10, 15, 30, 60] as const;
export const KINDLE_SIZES = ["Small", "Normal", "Large", "Extra large"] as const;

export type NoteHub = "all" | "life" | "family" | "work";
export type KindleNote = { id: string; text: string; by: string; at: string; pinned: boolean; /** The last day it shows (YYYY-MM-DD), or "" until it's taken down. */ until: string; hub: NoteHub };
export type KindleSettings = {
  layout: KindleLayout;
  /** size: how big the box is; col: its column in the Split layout (0 left, 1 right). */
  cards: { id: KindleCard; on: boolean; size: CardSize; col: 0 | 1 }[];
  look: KindleLook;
  wifi: KindleWifi;
  emergency: KindleEmergency;
  trash: KindleTrash;
  timers: KindleTimer[];
  /** 0-3, or -1 for the Kindle's own choice. */
  size: number;
  /** A time zone name from server/kindle.ts ZONES, or "" for the Kindle's own. */
  zone: string;
  refresh: (typeof KINDLE_REFRESH)[number];
  night: { on: boolean; from: string; to: string };
  notes: KindleNote[];
  /** Keeping the Kindle awake (the owner, Jan 2, 2027): wakeLock asks the newer Kindle browser to keep the screen on;
   *  tapZone is a blank square an auto-tapper can press every so often without touching a real button. */
  awake: KindleAwake;
};
export type TapZoneAt = "bottom-left" | "bottom-right" | "top-right";
export type KindleAwake = { wakeLock: boolean; tapZone: boolean; tapAt: TapZoneAt };
export const TAP_ZONE_PLACES: [TapZoneAt, string][] = [["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"], ["top-right", "Top right"]];

export const MAX_NOTES = 20;
const DEFAULT_ON: readonly KindleCard[] = ["date", "next", "todo", "grocery", "dinner", "chores"];
const RIGHT_FIRST: readonly KindleCard[] = ["grocery", "dinner", "chores", "meals", "recipe", "wifi", "emergency", "trash", "board", "hubnotes", "bills"];
export const defaultCard = (id: KindleCard) => ({ id, on: DEFAULT_ON.includes(id), size: (SMALL_FIRST.includes(id) ? "s" : "m") as CardSize, col: (RIGHT_FIRST.includes(id) ? 1 : 0) as 0 | 1 });
export const defaultKindle = (): KindleSettings => ({
  layout: "widgets", cards: KINDLE_CARDS.map((c) => defaultCard(c.id)), size: -1, zone: "", refresh: 10,
  night: { on: false, from: "22:00", to: "06:00" }, notes: [],
  awake: { wakeLock: true, tapZone: false, tapAt: "bottom-right" },
  look: { header: "date", corners: "round", contrast: "normal", nightShows: "clock", splitBy: "columns" },
  wifi: { name: "", password: "", security: "WPA", hidden: false },
  emergency: { address: "", doctor: "", vet: "", poison: POISON_CONTROL, lines: [] },
  trash: { trash: [], recycle: [], recycleEvery: 1, recycleFrom: "" },
  timers: [],
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const hhmm = (v: unknown, or: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : or);
const dayOr = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

/** Whatever was saved, made safe: every card once, in the saved order, then any new ones. */
export function cleanKindle(raw: unknown): KindleSettings {
  const d = defaultKindle();
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, any>) : {};
  const ids = new Set(KINDLE_CARDS.map((c) => c.id));
  const seen = new Set<string>();
  const cards: KindleSettings["cards"] = [];
  for (const c of Array.isArray(r.cards) ? r.cards : []) {
    const id = c && typeof c === "object" ? c.id : undefined;
    if (typeof id === "string" && ids.has(id as KindleCard) && !seen.has(id)) {
      seen.add(id);
      const base = defaultCard(id as KindleCard);
      cards.push({ id: id as KindleCard, on: c.on !== false, size: c.size === "s" || c.size === "m" || c.size === "l" ? c.size : base.size, col: c.col === 0 || c.col === 1 ? c.col : base.col });
    }
  }
  for (const c of d.cards) if (!seen.has(c.id)) cards.push(c);
  const lk = r.look && typeof r.look === "object" ? r.look : {};
  const pick = <T extends string>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
  const w = r.wifi && typeof r.wifi === "object" ? r.wifi : {}, em = r.emergency && typeof r.emergency === "object" ? r.emergency : {}, tr = r.trash && typeof r.trash === "object" ? r.trash : {};
  const days = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) as number[])].sort();
  const now = Date.now();
  const timers: KindleTimer[] = (Array.isArray(r.timers) ? r.timers : []).map((t: any) => t && typeof t === "object" && typeof t.ends === "string" && !Number.isNaN(Date.parse(t.ends))
    ? { id: str(t.id, 40) || Math.random().toString(36).slice(2, 10), label: str(t.label, 60) || "Timer", ends: new Date(t.ends).toISOString() } : null)
    // A timer that ended more than an hour ago is gone.
    .filter((t: KindleTimer | null): t is KindleTimer => !!t && Date.parse(t.ends) > now - 3600_000).slice(0, MAX_TIMERS);
  const notes: KindleNote[] = (Array.isArray(r.notes) ? r.notes : []).map((n: any): KindleNote | null => {
    if (!n || typeof n !== "object") return null;
    const text = str(n.text, 280);
    if (!text) return null;
    return { id: str(n.id, 40) || Math.random().toString(36).slice(2, 10), text, by: str(n.by, 40), at: typeof n.at === "string" && !Number.isNaN(Date.parse(n.at)) ? n.at : new Date(0).toISOString(),
      pinned: n.pinned === true, until: dayOr(n.until), hub: (["all", "life", "family", "work"] as const).includes(n.hub) ? n.hub : "all" };
  }).filter((n: KindleNote | null): n is KindleNote => !!n).slice(0, MAX_NOTES);
  return {
    layout: KINDLE_LAYOUTS.some((l) => l.id === r.layout) ? r.layout : d.layout,
    cards,
    size: Number.isInteger(r.size) && r.size >= -1 && r.size <= 3 ? r.size : d.size,
    zone: KINDLE_ZONES.some(([id]) => id === r.zone) ? r.zone : "",
    refresh: (KINDLE_REFRESH as readonly number[]).includes(r.refresh) ? r.refresh : d.refresh,
    night: { on: r.night?.on === true, from: hhmm(r.night?.from, d.night.from), to: hhmm(r.night?.to, d.night.to) },
    notes,
    look: {
      header: pick(lk.header, ["date", "clock", "hub"] as const, d.look.header), corners: pick(lk.corners, ["round", "square"] as const, d.look.corners),
      contrast: pick(lk.contrast, ["normal", "bold"] as const, d.look.contrast), nightShows: pick(lk.nightShows, ["clock", "tomorrow", "blank"] as const, d.look.nightShows),
      splitBy: pick(lk.splitBy, ["columns", "hubs"] as const, d.look.splitBy),
    },
    wifi: { name: str(w.name, 32), password: str(w.password, 63), security: pick(w.security, ["WPA", "WEP", "nopass"] as const, "WPA"), hidden: w.hidden === true },
    emergency: {
      address: str(em.address, 120), doctor: str(em.doctor, 80), vet: str(em.vet, 80), poison: typeof em.poison === "string" ? str(em.poison, 40) : POISON_CONTROL,
      lines: (Array.isArray(em.lines) ? em.lines : []).map((l: any) => ({ label: str(l?.label, 30), value: str(l?.value, 80) })).filter((l: { label: string; value: string }) => l.label || l.value).slice(0, 4),
    },
    trash: { trash: days(tr.trash), recycle: days(tr.recycle), recycleEvery: tr.recycleEvery === 2 ? 2 : 1, recycleFrom: dayOr(tr.recycleFrom) },
    timers,
    awake: {
      wakeLock: r.awake?.wakeLock !== false, tapZone: r.awake?.tapZone === true,
      tapAt: pick(r.awake?.tapAt, ["bottom-left", "bottom-right", "top-right"] as const, d.awake.tapAt),
    },
  };
}

/** The cards a hub's Kindle shows, in order. */
export function cardsFor(s: KindleSettings, hub: "life" | "family" | "work"): KindleCard[] {
  return s.cards.filter((c) => c.on && (hub !== "work" || WORK_CARDS.includes(c.id))).map((c) => c.id);
}

/** The notes that show now on this hub's Kindle: not past their last day, pinned first, then newest. A note for
 *  every hub doesn't go to WorkHub's Kindle (it shows to-dos and the calendar only); one left for WorkHub does. */
export function notesFor(s: KindleSettings, hub: "life" | "family" | "work", day: string): KindleNote[] {
  return s.notes.filter((n) => (!n.until || n.until >= day) && (n.hub === hub || (n.hub === "all" && hub !== "work")))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));
}

/** "22:00" from "10:00 PM" (the Kindle's clock words) or "22:00". */
export function to24(t: string): string {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(t.trim());
  if (!m) return "";
  let h = Number(m[1]) % (m[3] ? 12 : 24);
  if (m[3] && m[3].toUpperCase() === "PM") h += 12;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** Whether it's the night hours, when the fridge screen is a quiet clock. `time` as the Kindle says it ("10:15 PM"). */
export function isNight(s: KindleSettings, time: string): boolean {
  if (!s.night.on) return false;
  const t = to24(time);
  if (!t) return false;
  const { from, to } = s.night;
  return from <= to ? t >= from && t < to : t >= from || t < to;
}

/** A new note, first in the list (the oldest go when there are too many). */
export function addNote(s: KindleSettings, n: Omit<KindleNote, "id" | "at"> & { id?: string; at?: string }): KindleSettings {
  const note: KindleNote = { id: n.id || Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), at: n.at || new Date().toISOString(), text: str(n.text, 280), by: str(n.by, 40), pinned: !!n.pinned, until: dayOr(n.until), hub: n.hub };
  if (!note.text) return s;
  return { ...s, notes: [note, ...s.notes].slice(0, MAX_NOTES) };
}

/** Moves a card up (-1) or down (+1). */
export function moveCard(s: KindleSettings, id: KindleCard, by: -1 | 1): KindleSettings {
  const i = s.cards.findIndex((c) => c.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= s.cards.length) return s;
  const cards = [...s.cards];
  [cards[i], cards[j]] = [cards[j], cards[i]];
  return { ...s, cards };
}

/** A card's settings (size, column), or its defaults. */
export const cardOf = (s: KindleSettings, id: KindleCard) => s.cards.find((c) => c.id === id) ?? defaultCard(id);

/** Changes one card. */
export const setCard = (s: KindleSettings, id: KindleCard, change: Partial<{ on: boolean; size: CardSize; col: 0 | 1 }>): KindleSettings =>
  ({ ...s, cards: s.cards.map((c) => (c.id === id ? { ...c, ...change } : c)) });

const DAY_MS = 86_400_000;
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** Whether recycling goes out on `day`: its weekday, and for every other week, an even number of weeks from recycleFrom. */
export function recyclingOn(t: KindleTrash, day: string): boolean {
  if (!t.recycle.includes(weekday(day))) return false;
  if (t.recycleEvery === 1 || !t.recycleFrom) return true;
  const weeks = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${t.recycleFrom}T12:00:00Z`)) / (7 * DAY_MS));
  return Math.abs(weeks) % 2 === 0;
}
/** What goes out today or tomorrow: "Trash and recycling go out tomorrow", or "" when neither does. */
export function trashWords(t: KindleTrash, day: string): { when: "today" | "tomorrow"; words: string } | null {
  for (const [when, d] of [["today", day], ["tomorrow", plusDays(day, 1)]] as const) {
    const trash = t.trash.includes(weekday(d)), recycle = recyclingOn(t, d);
    if (trash || recycle) return { when, words: `${trash && recycle ? "Trash and recycling go" : trash ? "Trash goes" : "Recycling goes"} out ${when}` };
  }
  return null;
}
/** The next pickup after today and tomorrow, as a weekday ("Next: trash Monday"), for when nothing is due soon. */
export function nextPickup(t: KindleTrash, day: string): string {
  for (let i = 2; i <= 14; i++) {
    const d = plusDays(day, i), trash = t.trash.includes(weekday(d)), recycle = recyclingOn(t, d);
    if (trash || recycle) return `${trash && recycle ? "Trash and recycling" : trash ? "Trash" : "Recycling"} ${new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`;
  }
  return "";
}

/** Timers still running or just done, soonest first: minutes left (0 once it's done). */
export function timersNow(s: KindleSettings, now: number): { id: string; label: string; minutes: number; done: boolean }[] {
  return s.timers.map((t) => ({ id: t.id, label: t.label, left: Date.parse(t.ends) - now }))
    .filter((t) => t.left > -3600_000).sort((a, b) => a.left - b.left)
    .map((t) => ({ id: t.id, label: t.label, minutes: Math.max(0, Math.ceil(t.left / 60_000)), done: t.left <= 0 }));
}
/** A new timer, ending `minutes` from now. */
export function addTimer(s: KindleSettings, label: string, minutes: number, now: number): KindleSettings {
  const m = Math.max(1, Math.min(24 * 60, Math.round(minutes)));
  const t: KindleTimer = { id: Math.random().toString(36).slice(2, 10), label: str(label, 60) || "Timer", ends: new Date(now + m * 60_000).toISOString() };
  return { ...s, timers: [...s.timers.filter((x) => Date.parse(x.ends) > now - 3600_000), t].slice(-MAX_TIMERS) };
}

/** What a phone's camera reads from a Wi-Fi code (the format every phone knows). */
export function wifiCode(w: KindleWifi): string {
  const e = (v: string) => v.replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:${w.security};S:${e(w.name)};${w.security === "nopass" ? "" : `P:${e(w.password)};`}${w.hidden ? "H:true;" : ""};`;
}

/** Moves a box that's showing up or down past the next one that's showing (the ones switched off don't count). */
export function moveShown(s: KindleSettings, id: KindleCard, by: -1 | 1): KindleSettings {
  const i = s.cards.findIndex((c) => c.id === id);
  if (i < 0) return s;
  let j = i + by;
  while (j >= 0 && j < s.cards.length && !s.cards[j].on) j += by;
  if (j < 0 || j >= s.cards.length) return s;
  const cards = [...s.cards];
  [cards[i], cards[j]] = [cards[j], cards[i]];
  return { ...s, cards };
}
/** Switches a box on (it goes after the last one showing) or off. */
export function showCard(s: KindleSettings, id: KindleCard, on: boolean): KindleSettings {
  const c = s.cards.find((x) => x.id === id);
  if (!c || c.on === on) return s;
  if (!on) return setCard(s, id, { on: false });
  const rest = s.cards.filter((x) => x.id !== id), last = rest.map((x) => x.on).lastIndexOf(true);
  return { ...s, cards: [...rest.slice(0, last + 1), { ...c, on: true }, ...rest.slice(last + 1)] };
}
