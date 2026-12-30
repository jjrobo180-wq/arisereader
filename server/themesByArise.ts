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
];
