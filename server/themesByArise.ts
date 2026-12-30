// Themes Claude adds for the owner (Dec 29, 2026): a theme here is live for everyone once this is deployed, with no
// app update. The admin can change or hide any of them in the app (Customize › Theme › Make or change themes); the
// admin's version wins. See shared/serverThemes.ts for what a theme can hold.
import type { ServerTheme } from "../shared/serverThemes";

export const THEMES_BY_ARISE: ServerTheme[] = [
  {
    id: "s-midnight-gold", name: "Midnight Gold", tagline: "Deep purple night with warm gold.", dark: true,
    colors: { bg: "#140f24", card: "#1f1836", line: "#342a55", ink: "#f6f0ff", muted: "#c5b9e6", accent: "#f2c14e", onAccent: "#1a1300" },
    font: "system", heading: "serif", radius: 16, hardShadow: false, homeLayout: "cards", hidden: false, updated: 0,
  },
  {
    id: "s-ocean-mist", name: "Ocean Mist", tagline: "Soft sea glass and deep teal.", dark: false,
    colors: { bg: "#eef6f5", card: "#ffffff", line: "#d3e6e3", ink: "#0f2a2c", muted: "#4b6b6d", accent: "#0f766e", onAccent: "#ffffff" },
    night: { bg: "#0b1a1b", card: "#122729", line: "#1f3d40", ink: "#e6f4f2", muted: "#9cc3bf", accent: "#2dd4bf", onAccent: "#04211e" },
    font: "rounded", heading: "rounded", radius: 20, hardShadow: false, homeLayout: "cards", hidden: false, updated: 0,
  },
  // Three that show off the Home layouts added Dec 29, 2026.
  {
    id: "s-paper-magazine", name: "Paper Magazine", tagline: "Newsprint with big headline cards.", dark: false,
    colors: { bg: "#f4f0e8", card: "#fffdf8", line: "#d9d2c3", ink: "#1b1a17", muted: "#5f5a50", accent: "#b3261e", onAccent: "#ffffff" },
    night: { bg: "#17150f", card: "#211e16", line: "#3a3527", ink: "#f3eee2", muted: "#bdb5a2", accent: "#ef5b4f", onAccent: "#1a0705" },
    font: "serif", heading: "serif", radius: 4, hardShadow: false, homeLayout: "magazine", hidden: false, updated: 0,
  },
  {
    id: "s-candy-bento", name: "Candy Bento", tagline: "Playful pastel tiles of all sizes.", dark: false,
    colors: { bg: "#fff4f8", card: "#ffffff", line: "#f6d5e3", ink: "#3b1530", muted: "#8a5a78", accent: "#ec4899", onAccent: "#ffffff" },
    night: { bg: "#1d0f18", card: "#2a1523", line: "#46243a", ink: "#ffe8f3", muted: "#e0a9c6", accent: "#f472b6", onAccent: "#2a0718" },
    font: "rounded", heading: "rounded", radius: 24, hardShadow: false, homeLayout: "bento", hidden: false, updated: 0,
  },
  {
    id: "s-graphite-list", name: "Graphite List", tagline: "Clean dark rows, like Settings at night.", dark: true,
    colors: { bg: "#0e0f11", card: "#1a1c20", line: "#2b2e34", ink: "#f2f3f5", muted: "#a2a7b0", accent: "#3b82f6", onAccent: "#ffffff" },
    font: "system", heading: "system", radius: 12, hardShadow: false, homeLayout: "list", hidden: false, updated: 0,
  },
];
