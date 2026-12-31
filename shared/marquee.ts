// Marquee (the owner, Dec 29, 2026: "make a theme for arise todo that looks like this", a screenshot of the Plugin
// Store's Added page, then "add this as a theme looking exactly like what the prototype is … this would be a dark mode
// so … ship a day mode as well"; the poster theme canvas). Bold poster type (Bebas Neue) over Barlow, deep
// color tiles with big line icons, white pills on near-black at night and black pills on paper white by day.
// What Home shows is worked out here, so it's tested (components/marquee/MarqueeHome.tsx draws it; marquee.css).
import { tasksLeft, type SpotTaskLike } from "./spotlight";

/** The poster tiles' colors, as the Plugin Store's posters: a deep ground and a brighter line for the big icon. */
export const MARQUEE_TILES: readonly { bg: string; ink: string }[] = [
  { bg: "#0f2340", ink: "#3d6fb8" }, // blue
  { bg: "#262158", ink: "#6a5bf0" }, // indigo
  { bg: "#16323d", ink: "#3f8fa8" }, // teal
  { bg: "#4a1f2a", ink: "#d4566a" }, // red
  { bg: "#3f1447", ink: "#b030c8" }, // purple
  { bg: "#1c3a20", ink: "#4caf50" }, // green
  { bg: "#19344f", ink: "#46a2e0" }, // sky
  { bg: "#3a2a12", ink: "#d99a2b" }, // amber
];
/** A plugin's tile color, from its id, so it keeps its color wherever it moves. */
export const marqueeTileFor = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return marqueeTile(Math.abs(h)); };
export const marqueeTile = (i: number) => MARQUEE_TILES[((i % MARQUEE_TILES.length) + MARQUEE_TILES.length) % MARQUEE_TILES.length];

/** "Good morning", "Good afternoon" or "Good evening", for the hour (0–23). */
export const marqueeHello = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

const clock = (t?: string) => {
  if (!t || !/^\d{1,2}:\d{2}/.test(t)) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const dayOf = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Today on Marquee's Home: the to-dos left (due today or late, the soonest first), how many were checked off today,
 *  and the banner's words ("3 left", or "All done" once nothing is left). */
export function marqueeToday(tasks: SpotTaskLike[], today: string): { left: SpotTaskLike[]; done: number; total: number; banner: string; line: string } {
  const left = tasksLeft(tasks, today);
  const done = tasks.filter((t) => t.done && !t.archived && dayOf(t.doneAt) === today).length;
  const total = left.length + done;
  return {
    left, done, total,
    banner: left.length ? `${left.length} left` : "All done",
    line: total === 0 ? "Nothing due today. Add something to lock in." : left.length ? `${done} of ${total} done today. Lock in.` : `${total} of ${total} done today. Locked in.`,
  };
}

/** When a to-do on Home is due, in a few words: "Overdue", "6:30 PM" or "Today". */
export const marqueeWhen = (t: Pick<SpotTaskLike, "dueDate" | "dueTime">, today: string) =>
  t.dueDate && t.dueDate < today ? "Overdue" : clock(t.dueTime) || "Today";

/** The short line under a plugin's name on its Home tile: Tasks says what's left today, anything with new things says
 *  how many; the rest show their name alone (nothing made up). */
export function marqueeTileLine(item: { id: string; badge?: number }, leftToday: number): string {
  if (item.id === "tasks" || item.id === "todo" || item.id === "work-tasks") return leftToday ? `${leftToday} to do today` : "All done today";
  return item.badge ? `${item.badge} new` : "";
}

/** Marquee's colors for the screens it draws itself (Tasks, the Calendar), night and day: the same as marquee.css. */
export const MARQUEE_TASK_TOKENS = {
  night: { bg: "#0b0b0d", ink: "#ffffff", sub: "#a9a9b2", card: "#16161a", pill: "#232328", on: "#ffffff", onInk: "#0b0b0d", line: "#232328", check: "#5b5b66", late: "#f2788a", go: "#4caf50", field: "#1b1b20" },
  day: { bg: "#ffffff", ink: "#0b0b0d", sub: "#55555e", card: "#f2f2f4", pill: "#ededf0", on: "#0b0b0d", onInk: "#ffffff", line: "#e6e6ea", check: "#8a8a94", late: "#c2283f", go: "#1f7a2c", field: "#f2f2f4" },
} as const;

// The Calendar's Day view in Marquee (client/src/components/family-hub/MarqueeCalendarDay.tsx).
const mqFromIso = (d: string) => new Date(`${d}T12:00:00`);
const mqPlusDays = (d: string, n: number) => { const x = mqFromIso(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

/** The big word for the day: Today, Tomorrow, Yesterday or the weekday. */
export function marqueeDayName(date: string, today: string) {
  if (date === today) return "Today";
  if (date === mqPlusDays(today, 1)) return "Tomorrow";
  if (date === mqPlusDays(today, -1)) return "Yesterday";
  return mqFromIso(date).toLocaleDateString("en-US", { weekday: "long" });
}
/** The seven days, Sunday first, of the week the day is in. */
export const marqueeWeek = (date: string) => { const start = mqPlusDays(date, -mqFromIso(date).getDay()); return Array.from({ length: 7 }, (_, i) => mqPlusDays(start, i)); };

