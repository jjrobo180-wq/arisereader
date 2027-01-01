// Kindle Fridge Screen (the owner, Jan 1, 2027: "a kindle plugin where users can change the layout of their kindle,
// leave note, etc"): what the Kindle pages at arisetodo.com/kindle (server/kindle.ts) show, set from the phone and saved
// to the account as the premium plugin's data ("kindle", /api/app-data/kindle). The Kindle's own Settings page (time
// zone, text size) still wins on that Kindle when something is chosen there; these are the defaults for every Kindle.
// Pure, so it's tested.

export type KindleLayout = "widgets" | "list" | "calendar";
export const KINDLE_LAYOUTS: { id: KindleLayout; name: string; about: string }[] = [
  { id: "widgets", name: "Widgets", about: "Boxes side by side: the date, what's next, shopping and dinner" },
  { id: "list", name: "Big list", about: "Everything one under the other, in bigger type" },
  { id: "calendar", name: "Calendar first", about: "Today and the next days on top, then everything else" },
];
export type KindleCard = "date" | "next" | "todo" | "grocery" | "dinner" | "chores" | "countdowns" | "birthdays";
export const KINDLE_CARDS: { id: KindleCard; name: string }[] = [
  { id: "date", name: "Date" }, { id: "next", name: "Up next" }, { id: "todo", name: "To do" }, { id: "grocery", name: "Shopping list" },
  { id: "dinner", name: "Dinner tonight" }, { id: "chores", name: "Chores" }, { id: "countdowns", name: "Countdowns" }, { id: "birthdays", name: "Birthdays" },
];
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
  cards: { id: KindleCard; on: boolean }[];
  /** 0-3, or -1 for the Kindle's own choice. */
  size: number;
  /** A time zone name from server/kindle.ts ZONES, or "" for the Kindle's own. */
  zone: string;
  refresh: (typeof KINDLE_REFRESH)[number];
  night: { on: boolean; from: string; to: string };
  notes: KindleNote[];
};

export const MAX_NOTES = 20;
const DEFAULT_ON: Record<KindleCard, boolean> = { date: true, next: true, todo: true, grocery: true, dinner: true, chores: true, countdowns: false, birthdays: false };
export const defaultKindle = (): KindleSettings => ({
  layout: "widgets", cards: KINDLE_CARDS.map((c) => ({ id: c.id, on: DEFAULT_ON[c.id] })), size: -1, zone: "", refresh: 10,
  night: { on: false, from: "22:00", to: "06:00" }, notes: [],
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
    if (typeof id === "string" && ids.has(id as KindleCard) && !seen.has(id)) { seen.add(id); cards.push({ id: id as KindleCard, on: c.on !== false }); }
  }
  for (const c of d.cards) if (!seen.has(c.id)) cards.push(c);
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
