// Themes made on the server (the owner, Dec 29, 2026: "update and create new themes for arisetodo without users having
// to do an update"). A theme is data: colors, a font from the app's own list, corners and shadows, and optionally the
// designs of one of the app's built-in looks to borrow. No code, no outside fonts or pictures, so it reaches every hub
// and phone with no build, like Templates (shared/hubTemplates.ts) and the Plugin Store layout (shared/storeLayout.ts).
// The server keeps them in the `hub_themes` setting (server/hubTemplates.ts); the app turns each into a HubTheme
// (shared/appThemes.ts setServerThemes) whose look colors the whole hub.
import { NOTES_THEMES, type NotesTheme, type NotesThemeId } from "./notesThemes";
import { mix } from "./protoLooks";

/** The shapes Home can take (client/src/components/teacher-hub/HubHomeEdit.tsx draws each). Any theme, built in or
 *  made on the server, can use any of them. Six were added Dec 29, 2026 so server themes have more to pick from. */
export const HOME_LAYOUTS = [
  { id: "cards", label: "Cards", detail: "Soft cards in a wide grid." },
  { id: "tiles", label: "Tiles", detail: "Flat color squares, like a start screen." },
  { id: "terminal", label: "Stacked panels", detail: "One column of boxy panels." },
  { id: "list", label: "List", detail: "Rows with an icon and an arrow, like Settings." },
  { id: "bento", label: "Bento", detail: "Rounded tiles of mixed sizes." },
  { id: "columns", label: "Two columns", detail: "A tight two-column dashboard." },
  { id: "magazine", label: "Magazine", detail: "Big headline cards." },
  { id: "icons", label: "App icons", detail: "Rounded icons with names, like a phone's home screen." },
  { id: "pills", label: "Pills", detail: "Round chips you tap." },
] as const;
export type HomeLayoutId = (typeof HOME_LAYOUTS)[number]["id"];
export const isHomeLayout = (v: unknown): v is HomeLayoutId => HOME_LAYOUTS.some((l) => l.id === v);

export const SERVER_THEME_ID = /^s-[a-z0-9][a-z0-9-]{0,38}$/;
export const MAX_SERVER_THEMES = 60;
export const THEME_FONTS = {
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", -apple-system, system-ui, sans-serif',
  serif: 'ui-serif, "New York", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
} as const;
export type ThemeFont = keyof typeof THEME_FONTS;
export type ThemeColors = { bg: string; card: string; line: string; ink: string; muted: string; accent: string; onAccent: string };
export const COLOR_KEYS: (keyof ThemeColors)[] = ["bg", "card", "line", "ink", "muted", "accent", "onAccent"];

/** One theme as the server keeps it. */
export type ServerTheme = {
  id: string; name: string; tagline: string; dark: boolean;
  colors: ThemeColors;
  /** The colors at night, for a light theme (optional: a dark theme has none). */
  night?: ThemeColors;
  font: ThemeFont; heading: ThemeFont;
  /** Corner roundness in pixels, 0 to 28. */
  radius: number;
  hardShadow: boolean;
  /** Borrow the designs (Home, lists, headings) of one of the built-in looks, in these colors. */
  base?: NotesThemeId;
  homeLayout: HomeLayoutId;
  /** Hidden themes stay for whoever picked them, but aren't offered. */
  hidden: boolean;
  updated: number;
};

const HEX = /^#[0-9a-f]{6}$/i;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const color = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : d);

function cleanColors(raw: any, d: ThemeColors): ThemeColors {
  const out = {} as ThemeColors;
  for (const k of COLOR_KEYS) out[k] = color(raw?.[k], d[k]);
  return out;
}
export const LIGHT: ThemeColors = { bg: "#f6f7fc", card: "#ffffff", line: "#e2e5f0", ink: "#14131f", muted: "#5f6275", accent: "#6a55dc", onAccent: "#ffffff" };
export const DARK: ThemeColors = { bg: "#111217", card: "#1b1c24", line: "#2d2f3a", ink: "#f3f3f7", muted: "#b4b6c4", accent: "#8b7bff", onAccent: "#ffffff" };

/** A theme from the admin or the setting, made safe: only colors (#rrggbb), names, and choices from fixed lists. */
export function cleanServerTheme(raw: any): ServerTheme | null {
  if (!raw || typeof raw !== "object") return null;
  const name = text(raw.name, 30);
  let id = typeof raw.id === "string" ? raw.id.toLowerCase() : "";
  if (!id && name) id = `s-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30)}`;
  if (!SERVER_THEME_ID.test(id) || !name) return null;
  const dark = raw.dark === true;
  const colors = cleanColors(raw.colors, dark ? DARK : LIGHT);
  const font: ThemeFont = raw.font in THEME_FONTS ? raw.font : "system";
  const heading: ThemeFont = raw.heading in THEME_FONTS ? raw.heading : font;
  const r = Number(raw.radius);
  const base = NOTES_THEMES.some((t) => t.id === raw.base && t.id !== "classic") ? (raw.base as NotesThemeId) : undefined;
  return {
    id, name, tagline: text(raw.tagline, 80) || "A theme by Arise.", dark, colors,
    ...(!dark && raw.night && typeof raw.night === "object" ? { night: cleanColors(raw.night, DARK) } : {}),
    font, heading, radius: Number.isFinite(r) ? Math.max(0, Math.min(28, Math.round(r))) : 14, hardShadow: raw.hardShadow === true,
    ...(base ? { base } : {}),
    homeLayout: isHomeLayout(raw.homeLayout) ? raw.homeLayout : "cards",
    hidden: raw.hidden === true, updated: Number.isFinite(raw.updated) ? raw.updated : 0,
  };
}

export function cleanServerThemes(raw: unknown): ServerTheme[] {
  const out: ServerTheme[] = [], seen = new Set<string>();
  for (const r of Array.isArray(raw) ? raw : []) {
    const t = cleanServerTheme(r);
    if (t && !seen.has(t.id) && out.length < MAX_SERVER_THEMES) { seen.add(t.id); out.push(t); }
  }
  return out;
}

/** The theme as an Arise look: every color the app's looks use, worked out from the seven picked. */
export function lookOf(t: ServerTheme): NotesTheme {
  const base = t.base ? NOTES_THEMES.find((x) => x.id === t.base) : undefined;
  const c = t.colors;
  const filled = (k: ThemeColors) => ({
    bg: k.bg, card: k.card, line: k.line, ink: k.ink, muted: k.muted, faint: mix(k.muted, k.bg, 0.25),
    accent: k.accent, accentInk: k.accent, accentSoft: mix(k.accent, k.bg, 0.82), onAccent: k.onAccent,
  });
  return {
    ...(base ?? {}),
    // Borrowed designs keep the built-in look's id (its own styles); otherwise the theme's own (only its colors).
    id: (base?.id ?? t.id) as NotesThemeId, label: t.name, blurb: t.tagline, dark: t.dark,
    ...filled(c), record: "#e5484d", onRecord: "#ffffff",
    font: THEME_FONTS[t.font], display: THEME_FONTS[t.heading], fontUrl: undefined, radius: t.radius, hardShadow: t.hardShadow,
    ...(t.night ? { night: filled(t.night) } : { night: undefined }),
  };
}

/** A ready-to-use starting point for the theme maker. */
export const blankTheme = (): ServerTheme => ({ id: "", name: "", tagline: "", dark: false, colors: { ...LIGHT }, font: "system", heading: "system", radius: 14, hardShadow: false, homeLayout: "cards", hidden: false, updated: 0 });
