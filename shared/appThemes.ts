// Arise WorkHub & LifeHub: visual themes, chosen in Customize alongside layout (menu side, folders,
// Home). This is a look for the hub itself — colors, surfaces and a little personality — separate
// from the "Make it yours" layout choices in hubLayout.ts/lifeLayout.ts.
//
// A theme is a small set of CSS custom-property overrides applied on the hub's own root element
// (via a data attribute, see useHubTheme in the client), never on the whole document, so switching
// a hub's theme never touches the Reader site's own colors or any other hub's.

import { NOTES_THEMES, type NotesTheme } from "./notesThemes";
import { SERVER_THEME_ID, lookOf, type HomeLayoutId, type ServerTheme } from "./serverThemes";

export type HubThemeId =
  /** A theme made on the server (shared/serverThemes.ts): "s-" and its name. */
  | `s-${string}`
  | "classic" | "tile" | "crt" | "feed"
  | "studio" | "margin" | "bloom" | "timeline" | "console" | "swiss" | "cassette" | "frost" | "grove" | "gazette" | "punch" | "chatline" | "deck" | "tide" | "vinyl" | "hush" | "aurora" | "atelier" | "blueprint" | "arcade" | "typewriter" | "darkroom" | "zen" | "cockpit" | "pocket" | "glass" | "desktop" | "millennium" | "workstation" | "retro" | "monolith" | "ink" | "neon" | "orbit" | "spinner" | "bubbles" | "lava" | "marbles" | "synth" | "jelly" | "orrery" | "dial" | "ferro" | "slots" | `x-${string}`;

export type HubTheme = {
  id: HubThemeId;
  name: string;
  tagline: string;
  /** A tiny swatch for the picker: the few colors that read as "this theme" at a glance. */
  swatch: string[];
  /** CSS custom properties set on the hub root. Values are raw CSS (not HSL triples) so a theme
   *  can mix flat colors, gradients-as-background-image classes read these, etc. For a theme with
   *  `nightVars` these are its day colors. */
  vars: Record<string, string>;
  /** The theme's colors in night mode (Tile and Old Computer, Jan 1, 2027): by day `vars`, at night these, following
   *  the app's Day / Night / Automatic switch like every other look (pages/hubThemes.css). A theme without them has
   *  one set of colors. See hubThemeVars. */
  nightVars?: Record<string, string>;
  /** A few structural tweaks a theme can ask for, read by the hub shell. */
  radius?: "sharp" | "normal" | "round";
  shadow?: "none" | "soft" | "hard";
  font?: "system" | "mono" | "rounded";
  /** Which Home layout shape this theme uses (read by HomeParts, components/teacher-hub/
   *  HubHomeEdit.tsx) — not just color, an actually different grid/tile structure:
   *    "cards"    - today's layout: a wide responsive grid, soft rounded cards. The default.
   *    "tiles"    - Windows-Phone-style: a dense grid of uniform solid-color square tiles, no
   *                 small/medium/large size mixing, name pinned to the tile's bottom-left corner.
   *    "terminal" - CRT-style: a single-column stacked list of boxy bordered panels, bracketed
   *                 labels, no tile pictures.
   *  Adding a new structural variant means adding its id here and teaching HomeParts to render
   *  it — the layout logic itself (drag, reorder, resize, hide) never changes per variant. */
  homeLayout?: HomeLayoutId;
  /** The Arise Notes look this theme shares its colors, type and designs with (hub-looks.css, HubLookHero). */
  look?: NotesTheme;
};

/** One mode's colors of a theme that is not a look: the page, its cards, the raised/hover step, lines, words, softer
 *  words, the faintest words, the accent as words (`accentText`), the accent as a fill and the words on it. */
export type ThemePalette = { bg: string; surface: string; surface2: string; border: string; text: string; soft: string; faint: string; accentText: string; accent: string; onAccent: string };
const paletteVars = (p: ThemePalette): Record<string, string> => ({
  "--hub-bg": p.bg, "--hub-surface": p.surface, "--hub-surface-2": p.surface2, "--hub-border": p.border,
  "--hub-text": p.text, "--hub-text-soft": p.soft, "--hub-accent": p.accent, "--hub-accent-foreground": p.onAccent,
});
// The palettes of Tile and Old Computer, by day and at night (the owner, Jan 1, 2027: "The themes Tile and Old Computer
// are dark-only themes by design. Make a day mode with lighter elements and backgrounds etc., and then use the dark
// version as night mode"). pages/hubThemes.css paints the hubs with exactly these; tests/tile-crt-day-night.test.ts
// checks every word color against the page and the cards (WCAG AA, 4.5:1).
/** Tile by day: Windows Phone's light theme. A white page, light grey cards, near-black words, the same blue and
 *  orange, a shade deeper where they are words or have words on them. */
export const TILE_DAY: ThemePalette = { bg: "#ffffff", surface: "#f2f2f2", surface2: "#e6e6e6", border: "#e0e0e0", text: "#111111", soft: "#2f5f80", faint: "#4f6b80", accentText: "#005f8f", accent: "#c84f0a", onAccent: "#ffffff" };
/** Tile at night: the black start screen it always had. */
export const TILE_NIGHT: ThemePalette = { bg: "#0a0a0a", surface: "#141414", surface2: "#1f1f1f", border: "#000000", text: "#ffffff", soft: "#9fcbe8", faint: "#7fa7c2", accentText: "#00a2e8", accent: "#f2600c", onAccent: "#ffffff" };
/** Old Computer by day: a beige terminal, like an old computer's case and its printout. Dark phosphor-green words on
 *  paper, olive lines, a dark green screen for the accent. */
export const CRT_DAY: ThemePalette = { bg: "#efe8d2", surface: "#f7f2e2", surface2: "#e6dcc0", border: "#6f8a5f", text: "#1a4a17", soft: "#2f6a2a", faint: "#3f6e38", accentText: "#1f5e1f", accent: "#1f5e1f", onAccent: "#f7f2e2" };
/** Old Computer at night: green phosphor on a black CRT, as it always was. */
export const CRT_NIGHT: ThemePalette = { bg: "#0a0f0a", surface: "#0d140d", surface2: "#0f1f0f", border: "#1f4d1f", text: "#33ff33", soft: "#1f9e1f", faint: "#1a8a1a", accentText: "#33ff33", accent: "#33ff33", onAccent: "#001400" };

export const HUB_THEMES: HubTheme[] = [
  {
    id: "classic", name: "Classic", tagline: "The hub as it's always looked.",
    swatch: ["#292446", "#f7f8ff", "#7566e8"],
    vars: {}, radius: "normal", shadow: "soft", font: "system",
  },
  {
    id: "tile", name: "Tile", tagline: "Bold flat color blocks, live tile style. Light by day, black at night.",
    swatch: ["#00a2e8", "#ffffff", "#f2600c"],
    vars: paletteVars(TILE_DAY), nightVars: paletteVars(TILE_NIGHT),
    radius: "sharp", shadow: "none", font: "system", homeLayout: "tiles",
  },
  {
    id: "crt", name: "Old Computer", tagline: "A terminal: green on beige by day, green phosphor on black at night.",
    swatch: ["#000000", "#33ff33", "#003300"],
    vars: { ...paletteVars(CRT_DAY), "--hub-scanlines": "1" }, nightVars: { ...paletteVars(CRT_NIGHT), "--hub-scanlines": "1" },
    radius: "sharp", shadow: "hard", font: "mono", homeLayout: "terminal",
  },
  // Arise Feed as a theme (Nov 29, 2026; it was a plugin): Home is the full-screen swipe feed of your day and the
  // world, and everything else (menu, plugins, Plugin Store, Arise Intelligence, tracking, settings) works as usual.
  {
    id: "feed", name: "Arise Feed", tagline: "Home is a swipe feed of your whole day. Everything else stays.",
    swatch: ["#16161d", "#f8fafc", "#a78bfa"],
    vars: { "--hub-accent": "#7c3aed", "--hub-accent-foreground": "#ffffff" },
    radius: "round", shadow: "soft", font: "system", homeLayout: "cards",
  },
  // The same looks people can pick in Arise Notes.
  ...NOTES_THEMES.filter((t) => t.id !== "classic").map((t): HubTheme => ({
    id: t.id as HubThemeId, name: t.label, tagline: t.blurb, swatch: [t.bg, t.accent, t.record], vars: {}, look: t,
    radius: t.radius === 0 ? "sharp" : t.radius > 20 ? "round" : "normal", shadow: t.hardShadow ? "hard" : "soft",
    font: t.id === "console" ? "mono" : "system", homeLayout: t.id === "console" ? "terminal" : "cards",
  })),
];

export const DEFAULT_HUB_THEME: HubThemeId = "classic";

// Themes from the server (shared/serverThemes.ts), set when the app gets them (client/src/lib/serverThemes.ts) and on
// the server from its own setting. They're looked up with the built-in ones everywhere.
let SERVER_THEMES: (HubTheme & { hidden?: boolean })[] = [];
export function serverThemeAsHub(t: ServerTheme): HubTheme & { hidden?: boolean } {
  const look = lookOf(t);
  return { id: t.id as HubThemeId, name: t.name, tagline: t.tagline, swatch: [t.colors.bg, t.colors.card, t.colors.accent],
    vars: { "--hub-bg": t.colors.bg, "--hub-surface": t.colors.card, "--hub-surface-2": t.colors.bg, "--hub-border": t.colors.line, "--hub-text": t.colors.ink, "--hub-text-soft": t.colors.muted, "--hub-accent": t.colors.accent, "--hub-accent-foreground": t.colors.onAccent },
    radius: t.radius === 0 ? "sharp" : t.radius > 20 ? "round" : "normal", shadow: t.hardShadow ? "hard" : "soft", font: t.font === "mono" ? "mono" : t.font === "rounded" ? "rounded" : "system",
    homeLayout: t.homeLayout, look, hidden: t.hidden };
}
export function setServerThemes(list: ServerTheme[]): void { SERVER_THEMES = list.map(serverThemeAsHub); }
/** Server themes offered in Customize (hidden ones stay for whoever already has them). */
export const serverThemes = (): HubTheme[] => SERVER_THEMES.filter((t) => !t.hidden);
/** A server theme's id, known here yet or not: a hub keeps it while the list is still on its way. */
export const isServerThemeId = (v: unknown): v is HubThemeId => typeof v === "string" && SERVER_THEME_ID.test(v);
export const isHubThemeId = (v: unknown): v is HubThemeId => HUB_THEMES.some((t) => t.id === v) || isServerThemeId(v);
export const hubThemeOf = (id: unknown): HubTheme => HUB_THEMES.find((t) => t.id === id) ?? SERVER_THEMES.find((t) => t.id === id) ?? HUB_THEMES[0];
/** A theme's colors for the mode the app is in: its night ones at night when it has them, else its one set. */
export const hubThemeVars = (t: HubTheme, night: boolean): Record<string, string> => (night && t.nightVars ? t.nightVars : t.vars);
/** Whether a theme changes with the app's day/night switch on its own colors (not a look, which has nightLook). */
export const hasDayAndNight = (t: HubTheme): boolean => !!t.nightVars;
