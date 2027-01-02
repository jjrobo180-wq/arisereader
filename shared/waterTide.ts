// Arise Water · Tide — themes, Waterllama-style companion shapes, drink hydration ratios,
// and user customization preferences. Pure data + helpers (no browser imports), tested in tests/water-tide.test.ts.

export type WaterThemeId =
  | "ocean"
  | "glacier"
  | "lagoon"
  | "sunset"
  | "matcha"
  | "berry"
  | "lavender"
  | "citrus"
  | "slate"
  | "midnight";

export type WaterTheme = {
  id: WaterThemeId;
  name: string;
  /** Wave surface highlight gradient stop */
  top: string;
  /** Primary body gradient stop */
  mid: string;
  /** Deep underwater gradient stop */
  deep: string;
  /** Translucent back wave fill */
  back: string;
  /** Surface crest foam stroke */
  foam: string;
  /** UI accent (pills, active swatches) */
  accent: string;
  /** Soft glow behind companion shape */
  glow: string;
  /** Day mode sky backdrop */
  skyDay: [string, string];
  /** Night mode sky backdrop */
  skyNight: [string, string];
};

export const WATER_THEMES: readonly WaterTheme[] = [
  { id: "ocean", name: "Ocean", top: "#38bdf8", mid: "#1d8cf8", deep: "#103da8", back: "rgba(56,189,248,0.42)", foam: "rgba(255,255,255,0.68)", accent: "#0ea5e9", glow: "rgba(56,189,248,0.38)", skyDay: ["#f9fdff", "#e8f5ff"], skyNight: ["#071222", "#040912"] },
  { id: "glacier", name: "Glacier", top: "#7dd3fc", mid: "#38bdf8", deep: "#0369a1", back: "rgba(125,211,252,0.45)", foam: "rgba(255,255,255,0.8)", accent: "#0284c7", glow: "rgba(125,211,252,0.42)", skyDay: ["#f5fbff", "#dff2fe"], skyNight: ["#06131f", "#030910"] },
  { id: "lagoon", name: "Lagoon", top: "#2dd4bf", mid: "#06b6d4", deep: "#0f766e", back: "rgba(45,212,191,0.42)", foam: "rgba(230,255,250,0.72)", accent: "#0d9488", glow: "rgba(45,212,191,0.4)", skyDay: ["#f4fffd", "#dcfbf6"], skyNight: ["#041817", "#020b0c"] },
  { id: "sunset", name: "Sunset", top: "#fda4af", mid: "#fb7185", deep: "#9f1239", back: "rgba(253,164,175,0.42)", foam: "rgba(255,241,242,0.76)", accent: "#e11d48", glow: "rgba(251,113,133,0.4)", skyDay: ["#fff9fa", "#ffe8ec"], skyNight: ["#1a0910", "#0b0408"] },
  { id: "matcha", name: "Matcha", top: "#86efac", mid: "#22c55e", deep: "#166534", back: "rgba(134,239,172,0.4)", foam: "rgba(240,253,244,0.75)", accent: "#16a34a", glow: "rgba(74,222,128,0.38)", skyDay: ["#f6fef8", "#e3f9e9"], skyNight: ["#05170c", "#030b06"] },
  { id: "berry", name: "Berry", top: "#f0abfc", mid: "#c026d3", deep: "#581c87", back: "rgba(240,171,252,0.4)", foam: "rgba(253,244,255,0.75)", accent: "#a21caf", glow: "rgba(217,70,239,0.38)", skyDay: ["#fdf8ff", "#f5e6fe"], skyNight: ["#17071d", "#09030c"] },
  { id: "lavender", name: "Lavender", top: "#a5b4fc", mid: "#6366f1", deep: "#312e81", back: "rgba(165,180,252,0.44)", foam: "rgba(238,242,255,0.75)", accent: "#4f46e5", glow: "rgba(129,140,248,0.4)", skyDay: ["#f8f9ff", "#e9ecff"], skyNight: ["#0a0c1f", "#04050f"] },
  { id: "citrus", name: "Citrus", top: "#fde047", mid: "#f59e0b", deep: "#b45309", back: "rgba(253,224,71,0.42)", foam: "rgba(255,251,235,0.78)", accent: "#d97706", glow: "rgba(251,191,36,0.4)", skyDay: ["#fffef4", "#fef3c7"], skyNight: ["#1a1204", "#0c0802"] },
  { id: "slate", name: "Minimal", top: "#94a3b8", mid: "#475569", deep: "#0f172a", back: "rgba(148,163,184,0.38)", foam: "rgba(255,255,255,0.68)", accent: "#334155", glow: "rgba(148,163,184,0.32)", skyDay: ["#fafbfc", "#eef1f5"], skyNight: ["#0d1016", "#06080b"] },
  { id: "midnight", name: "Abyss", top: "#22d3ee", mid: "#2563eb", deep: "#0b1444", back: "rgba(34,211,238,0.35)", foam: "rgba(224,242,254,0.75)", accent: "#06b6d4", glow: "rgba(34,211,238,0.42)", skyDay: ["#f3fbff", "#e0f0ff"], skyNight: ["#030712", "#010308"] },
];

export const WATER_THEME_BY_ID = new Map<string, WaterTheme>(WATER_THEMES.map((t) => [t.id, t]));
export const waterThemeOf = (id?: string): WaterTheme => WATER_THEME_BY_ID.get(id || "") ?? WATER_THEMES[0];

export type WaterShapeId = "ocean" | "llama" | "whale" | "bear" | "cat" | "drop" | "flask" | "tumbler" | "cloud";
export type WaterShapeMeta = { id: WaterShapeId; name: string; tag: string };

export const WATER_SHAPES: readonly WaterShapeMeta[] = [
  { id: "ocean", name: "Full Tide", tag: "Full screen" },
  { id: "llama", name: "Llama", tag: "Companion" },
  { id: "whale", name: "Whale", tag: "Companion" },
  { id: "bear", name: "Bear", tag: "Companion" },
  { id: "cat", name: "Cat", tag: "Companion" },
  { id: "drop", name: "Droplet", tag: "Sculptural" },
  { id: "flask", name: "Flask", tag: "Bottle" },
  { id: "tumbler", name: "Tumbler", tag: "Bottle" },
  { id: "cloud", name: "Cloud", tag: "Calm" },
];

export type DrinkId = "water" | "sparkling" | "electrolytes" | "tea" | "milk" | "coconut" | "coffee" | "juice" | "smoothie" | "sports";
export type DrinkType = {
  id: DrinkId;
  name: string;
  short: string;
  /** Hydration multiplier (1.0 = plain water, 1.2 = electrolytes, 0.8 = coffee). */
  ratio: number;
  /** Subtle tint applied to the splash flash & chip dot */
  tint: string;
  /** Short friendly label for hydration % */
  badge: string;
};

export const DRINK_TYPES: readonly DrinkType[] = [
  { id: "water", name: "Water", short: "Water", ratio: 1.0, tint: "#38bdf8", badge: "100%" },
  { id: "sparkling", name: "Sparkling", short: "Fizz", ratio: 1.0, tint: "#7dd3fc", badge: "100%" },
  { id: "electrolytes", name: "Electrolytes", short: "Electro", ratio: 1.2, tint: "#2dd4bf", badge: "120%" },
  { id: "coconut", name: "Coconut water", short: "Coco", ratio: 1.1, tint: "#a7f3d0", badge: "110%" },
  { id: "milk", name: "Milk", short: "Milk", ratio: 1.15, tint: "#f1f5f9", badge: "115%" },
  { id: "sports", name: "Sports drink", short: "Sports", ratio: 1.1, tint: "#22d3ee", badge: "110%" },
  { id: "tea", name: "Herbal tea", short: "Tea", ratio: 0.95, tint: "#86efac", badge: "95%" },
  { id: "smoothie", name: "Smoothie", short: "Smoothie", ratio: 0.95, tint: "#f472b6", badge: "95%" },
  { id: "juice", name: "Juice", short: "Juice", ratio: 0.9, tint: "#fb923c", badge: "90%" },
  { id: "coffee", name: "Coffee", short: "Coffee", ratio: 0.8, tint: "#a16207", badge: "80%" },
];

export const DRINK_BY_ID = new Map<string, DrinkType>(DRINK_TYPES.map((d) => [d.id, d]));
export const drinkOf = (id?: string): DrinkType => DRINK_BY_ID.get(id || "") ?? DRINK_TYPES[0];

/** Effective hydration volume in ml after applying the drink's hydration ratio. */
export const effectiveMl = (rawMl: number, drinkId?: string): number =>
  Math.max(0, Math.round(rawMl * drinkOf(drinkId).ratio));

export type WaterPrefs = {
  themeId: WaterThemeId;
  shapeId: WaterShapeId;
  haptics: boolean;
  sound: boolean;
  waves: boolean;
  useRatio: boolean;
  reminderHours: number; // 0 = off, 1, 2, 3, 4
  drinks: DrinkId[];
};

export const DEFAULT_WATER_PREFS: WaterPrefs = {
  themeId: "ocean",
  shapeId: "ocean",
  haptics: true,
  sound: true,
  waves: true,
  useRatio: true,
  reminderHours: 0,
  drinks: ["water", "electrolytes", "tea", "coffee", "sparkling"],
};

export function cleanWaterPrefs(raw: unknown): WaterPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_WATER_PREFS, drinks: [...DEFAULT_WATER_PREFS.drinks] };
  const r = raw as Record<string, unknown>;
  const themeId = WATER_THEME_BY_ID.has(String(r.themeId)) ? (r.themeId as WaterThemeId) : DEFAULT_WATER_PREFS.themeId;
  const shapeId = WATER_SHAPES.some((s) => s.id === r.shapeId) ? (r.shapeId as WaterShapeId) : DEFAULT_WATER_PREFS.shapeId;
  const reminderHours = [0, 1, 2, 3, 4].includes(Number(r.reminderHours)) ? Number(r.reminderHours) : 0;
  const rawDrinks = Array.isArray(r.drinks) ? r.drinks.filter((id): id is DrinkId => DRINK_BY_ID.has(String(id))) : [];
  const drinks = rawDrinks.length ? Array.from(new Set(["water" as DrinkId, ...rawDrinks])).slice(0, 6) : [...DEFAULT_WATER_PREFS.drinks];
  return {
    themeId,
    shapeId,
    haptics: r.haptics !== false,
    sound: r.sound !== false,
    waves: r.waves !== false,
    useRatio: r.useRatio !== false,
    reminderHours,
    drinks,
  };
}

export type WaterLogEntry = {
  id: string;
  at: number;
  rawMl: number;
  ml: number;
  drinkId: DrinkId;
  label: string;
};

export function cleanWaterLog(raw: unknown): WaterLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => {
      const drinkId = DRINK_BY_ID.has(String(x.drinkId)) ? (x.drinkId as DrinkId) : "water";
      const rawMl = Math.max(0, Math.round(Number(x.rawMl) || Number(x.ml) || 0));
      const ml = Math.max(0, Math.round(Number(x.ml) || (rawMl > 0 ? effectiveMl(rawMl, drinkId) : 0)));
      return {
        id: String(x.id || `${x.at}-${rawMl}`),
        at: Number(x.at) || Date.now(),
        rawMl,
        ml,
        drinkId,
        label: String(x.label || drinkOf(drinkId).name).slice(0, 48),
      };
    })
    .filter((x) => x.ml > 0 && x.rawMl > 0)
    .slice(0, 40);
}
