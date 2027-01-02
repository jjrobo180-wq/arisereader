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
