// One look for every app tile in the app drawer (components/family-hub/AppDrawerGrid.tsx), in every hub.
import { PLUGINS } from "./pluginStore";

/** Every app in the drawer looks the same (Dec 2, 2026): a tile in its own colour with a white symbol, the way the
 *  Plugin Store shows it. Built-in pages had no colour and showed as plain dark squares beside coloured plugins. */
const BUILT_IN: Record<string, string> = {
  home: "#6a55dc", notifications: "#e11d48", settings: "#64748b", tasks: "#2563eb", calendar: "#dc2626", notes: "#ca8a04",
  goals: "#ea580c", habits: "#16a34a", lifescore: "#7c3aed", safety: "#0f766e", sports: "#ea580c", links: "#0891b2", journal: "#9333ea", focus: "#0d9488", money: "#16a34a",
  grocery: "#22c55e", meals: "#f97316", chores: "#d97706", "app-store": "#6a55dc", search: "#475569", plan: "#2563eb", students: "#0f766e",
  family: "#d97706", school: "#4f46e5", work: "#0f766e", tools: "#475569", arise: "#6d28d9",
  // Search's own entries (components/HubSearch.tsx), so every app there is a colored tile too (Dec 12, 2026).
  customize: "#475569", passcode: "#334155", brief: "#f59e0b",
};
const PALETTE = ["#6a55dc", "#2563eb", "#0891b2", "#0d9488", "#16a34a", "#ca8a04", "#ea580c", "#e11d48", "#db2777", "#9333ea", "#4f46e5", "#475569"];
/** The plugin store's colour for a section or tab, by its id. */
let catalogColors: Map<string, string> | null = null;
const catalogColor = (id: string) => {
  if (!catalogColors) {
    catalogColors = new Map();
    for (const p of PLUGINS) {
      const t = p.target as { kind: string; section?: string; tab?: string; id?: string };
      for (const k of [t.section, t.tab, t.id, p.id]) if (k && !catalogColors.has(k)) catalogColors.set(k, p.color);
    }
  }
  const key = id.replace(/^(kit-|learning-|notes-app-|sheets-app-|office-app-|group:)/, "").replace(/^(fit|tables|pro|tab):/, "");
  return catalogColors.get(id) ?? catalogColors.get(key);
};
const isHex = (c?: string) => !!c && /^#[0-9a-f]{6}$/i.test(c);
const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16), to = amt > 0 ? 255 : 0, a = Math.abs(amt);
  const ch = (v: number) => Math.round(v + (to - v) * a).toString(16).padStart(2, "0");
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
};
/** One tile's colour: the app's own, else its plugin's, else the built-in page's, else one picked from its name. */
export function tileColor(item: { id: string; background?: string }): string {
  if (item.background && !isHex(item.background)) return item.background;
  const hex = isHex(item.background) ? item.background! : catalogColor(item.id) ?? BUILT_IN[item.id] ?? PALETTE[[...item.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
  return `linear-gradient(160deg, ${shade(hex, 0.16)}, ${hex} 58%, ${shade(hex, -0.14)})`;
}

