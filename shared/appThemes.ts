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
   *  can mix flat colors, gradients-as-background-image classes read these, etc. */
  vars: Record<string, string>;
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

export const HUB_THEMES: HubTheme[] = [
  {
    id: "classic", name: "Classic", tagline: "The hub as it's always looked.",
    swatch: ["#292446", "#f7f8ff", "#7566e8"],
    vars: {}, radius: "normal", shadow: "soft", font: "system",
  },
  {
    id: "tile", name: "Tile", tagline: "Bold flat color blocks, live tile style.",
    swatch: ["#00a2e8", "#ffffff", "#f2600c"],
    vars: {
      "--hub-bg": "#0a0a0a", "--hub-surface": "#00a2e8", "--hub-surface-2": "#1a1a1a",
      "--hub-border": "#000000", "--hub-text": "#ffffff", "--hub-text-soft": "#d6e9f7",
      "--hub-accent": "#f2600c", "--hub-accent-foreground": "#ffffff",
    },
    radius: "sharp", shadow: "none", font: "system", homeLayout: "tiles",
  },
  {
    id: "crt", name: "Old Computer", tagline: "Green phosphor text on a black CRT screen.",
    swatch: ["#000000", "#33ff33", "#003300"],
    vars: {
      "--hub-bg": "#0a0f0a", "--hub-surface": "#0d140d", "--hub-surface-2": "#0a100a",
      "--hub-border": "#1f4d1f", "--hub-text": "#33ff33", "--hub-text-soft": "#1f9e1f",
      "--hub-accent": "#33ff33", "--hub-accent-foreground": "#001400",
      "--hub-scanlines": "1",
    },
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
