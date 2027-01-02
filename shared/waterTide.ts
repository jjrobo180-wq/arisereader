// Arise Water — what's kept about the Water screen: the one setting that stays (haptics), and today's pours (for
// History and Undo). Pure data + helpers (no browser imports), tested in tests/water-tide.test.ts.
// Jan 2, 2027 (the owner: "get rid of the customize tide it will just be water with water animals - simplify the menu
// and get rid of stupid settings that aren't useful ... get rid of the liquid theme"): the color themes, companion
// shapes, quick-drink editor, sound, wave switch and hydration ratios are gone. Water is always the ocean with the pet.
// Older saved settings (with a theme, a shape or the rest) still read: whatever isn't kept is dropped.
// The reminders are Health & Fitness's real water reminders (shared/fitReminders.ts), switched on from Water's settings.

export type DrinkId = "water" | "sparkling" | "electrolytes" | "tea" | "milk" | "coconut" | "coffee" | "juice" | "smoothie" | "sports";
export type DrinkType = { id: DrinkId; name: string };

/** Drinks older pours may name (they read back in History). New pours are all water. */
export const DRINK_TYPES: readonly DrinkType[] = [
  { id: "water", name: "Water" },
  { id: "sparkling", name: "Sparkling" },
  { id: "electrolytes", name: "Electrolytes" },
  { id: "coconut", name: "Coconut water" },
  { id: "milk", name: "Milk" },
  { id: "sports", name: "Sports drink" },
  { id: "tea", name: "Tea" },
  { id: "smoothie", name: "Smoothie" },
  { id: "juice", name: "Juice" },
  { id: "coffee", name: "Coffee" },
];
export const DRINK_BY_ID = new Map<string, DrinkType>(DRINK_TYPES.map((d) => [d.id, d]));
export const drinkOf = (id?: string): DrinkType => DRINK_BY_ID.get(id || "") ?? DRINK_TYPES[0];

export type WaterPrefs = { haptics: boolean };
export const DEFAULT_WATER_PREFS: WaterPrefs = { haptics: true };

/** Saved settings, made safe. Older saves (themeId, shapeId, sound, waves, useRatio, reminderHours, drinks) still
 *  read; only haptics is kept. */
export function cleanWaterPrefs(raw: unknown): WaterPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_WATER_PREFS };
  return { haptics: (raw as Record<string, unknown>).haptics !== false };
}

export type WaterLogEntry = { id: string; at: number; ml: number; drinkId: DrinkId; label: string };

export function cleanWaterLog(raw: unknown): WaterLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => {
      const drinkId = DRINK_BY_ID.has(String(x.drinkId)) ? (x.drinkId as DrinkId) : "water";
      const ml = Math.max(0, Math.round(Number(x.ml) || Number(x.rawMl) || 0));
      return { id: String(x.id || `${x.at}-${ml}`), at: Number(x.at) || Date.now(), ml, drinkId, label: String(x.label || drinkOf(drinkId).name).slice(0, 48) };
    })
    .filter((x) => x.ml > 0)
    .slice(0, 40);
}

/* ───────────────────────── undo, delete, and a drink someone forgot to log ───────────────────────── */
// The owner, Jan 2, 2027: "WHERE IS THE DELETE AND OR UNDO BUTTON IF SOMEONE FORGOT TO TRACK!!!". Every pour can be
// undone from the main screen (the newest of today's), deleted from History on any of the last days, and a drink that
// wasn't logged can be added at the time it happened, today or yesterday (it counts for that day's total, streak and
// the pet's health, which are all worked out from the day totals).

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n: number) => String(n).padStart(2, "0");
/** The local day key (YYYY-MM-DD) of a moment. */
export const dayOf = (ms: number): string => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
/** A local day key moved by `n` days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + n, 12).getTime());
}
/** The last `n` days, today first. */
export const recentDays = (today: string, n = 7): string[] => Array.from({ length: Math.max(1, n) }, (_, i) => addDays(today, -i));

/** A day's pours, newest first, with a new one put in its place by time. At most 40 are kept. */
export function withEntry(list: readonly WaterLogEntry[], entry: WaterLogEntry): WaterLogEntry[] {
  return [...list.filter((x) => x.id !== entry.id), entry].sort((a, b) => b.at - a.at).slice(0, 40);
}
/** A day's pours without one. */
export const withoutEntry = (list: readonly WaterLogEntry[], id: string): WaterLogEntry[] => list.filter((x) => x.id !== id);
/** The pour Undo takes back: today's newest, or null when there is none. */
export const lastEntry = (list: readonly WaterLogEntry[]): WaterLogEntry | null => (list.length ? [...list].sort((a, b) => b.at - a.at)[0] : null);

/** What the day's total holds beyond its logged pours (water added before pours were logged, or by another device):
 *  shown in History as its own line, so it can be deleted too. */
export function unloggedMl(totalMl: number, list: readonly WaterLogEntry[]): number {
  const rest = Math.round(totalMl - list.reduce((s, x) => s + x.ml, 0));
  return rest >= 15 ? rest : 0; // less than half an ounce is only rounding
}

/** The moment for a forgotten drink on `day` at "HH:MM" (24-hour). A time later than now on today is moved back to
 *  now; a day after today, a bad day or a bad time gives null. */
export function forgotAt(day: string, hhmm: string, now: number = Date.now()): number | null {
  if (!DAY_RE.test(day)) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  const [y, mo, d] = day.split("-").map(Number);
  const at = new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
  const today = dayOf(now);
  if (day > today) return null;
  return day === today ? Math.min(at, now) : at;
}

/** A pour for a drink someone forgot: `ml` (1 ml to 5 liters) at `at`. null when the amount is no good. */
export function forgotEntry(ml: number, at: number, label = "Added later"): WaterLogEntry | null {
  const amount = Math.round(Number(ml));
  if (!Number.isFinite(amount) || amount < 1 || amount > 5000 || !Number.isFinite(at)) return null;
  return { id: `${at}-${Math.random().toString(36).slice(2, 7)}`, at, ml: amount, drinkId: "water", label: label.slice(0, 48) };
}

/** The default time offered for a forgotten drink: an hour ago today (not before midnight), or 6 pm yesterday. */
export function forgotDefaultTime(which: "today" | "yesterday", now: number = Date.now()): string {
  if (which === "yesterday") return "18:00";
  const d = new Date(Math.max(new Date(now).setHours(0, 0, 0, 0), now - 3600_000));
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** The big number and the line under it must stay readable wherever the water is: the line is a solid white pill
 *  with dark words at every level, and the number is dark above the water and white (with a shadow) in it. */
export const STATUS_PILL = { bg: "rgba(255,255,255,0.94)", ink: "#0f2a3d", chip: "#1f7fb4", chipInk: "#ffffff" } as const;

/** Room kept between the hub's menu bar and anything of Water's above it (sheets and buttons), in points. */
export const BAR_GAP = 16;
/** The hub's floating menu bar when it can't be measured (PhoneTabBar.tsx: 64 points tall, at least 12 from the
 *  bottom or the safe area): how far from the bottom of the screen it reaches. */
export const assumedBarRoom = (safeBottom: number): number => Math.max(12, Math.round(safeBottom)) + 64;
