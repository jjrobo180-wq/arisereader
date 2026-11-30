// App Store-style screenshots for every plugin in the Plugin Gallery (components/plugin-store/PluginShots.tsx draws
// them): 3 to 5 tall cards, each a short headline over a phone showing that part of the plugin. Made from the
// plugin's own name, tagline, description and features, so every plugin has them and they always match it.
import type { Plugin } from "./pluginStore";

export type ShotLayout = "cover" | "list" | "stats" | "chart" | "calendar" | "cards";
export type Shot = { caption: string; layout: ShotLayout; title: string; lines: string[] };

const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const short = (s: string, n: number) => { const t = clean(s); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/[\s,;:.-]+\S*$/, "")}…`; };

/** The things the plugin does, as short lines: its features, then pieces of its description. */
export function shotLines(p: Pick<Plugin, "features" | "description" | "tagline">): string[] {
  const bits = clean(p.description)
    .replace(/\([^)]*\)/g, "")
    .split(/(?<=[.!?])\s+|,\s+(?:and\s+)?|;\s+|:\s+/)
    .map((s) => s.replace(/^(and|or|then|plus)\s+/i, "").replace(/[.!?]+$/, "").trim())
    .filter((s) => s.length >= 8 && s.length <= 70);
  const out: string[] = [];
  for (const s of [...p.features, ...bits, p.tagline]) { const t = short(s, 54); if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t); }
  return out;
}

/** The plugin's screenshots: a cover, then one per feature (up to 4 more), each with a different look. */
export function pluginShots(p: Pick<Plugin, "id" | "name" | "tagline" | "features" | "description" | "category">): Shot[] {
  const lines = shotLines(p);
  const looks: ShotLayout[] = ["list", "stats", "chart", "calendar", "cards"];
  const start = hash(p.id) % looks.length;
  const shots: Shot[] = [{ caption: short(p.tagline || p.name, 48), layout: "cover", title: p.name, lines: lines.slice(0, 3) }];
  p.features.filter((f, i, all) => all.findIndex((g) => short(g, 48).toLowerCase() === short(f, 48).toLowerCase()) === i && short(f, 48).toLowerCase() !== shots[0].caption.toLowerCase()).slice(0, 4).forEach((f, i) => {
    const others = lines.filter((l) => l.toLowerCase() !== short(f, 54).toLowerCase());
    // Each screen leads with its own feature, then the plugin's other parts, so no two read the same.
    const rotated = others.slice(i % Math.max(1, others.length)).concat(others.slice(0, i % Math.max(1, others.length)));
    shots.push({ caption: short(f, 48), layout: looks[(start + i) % looks.length], title: short(f, 30), lines: rotated.slice(0, 5) });
  });
  if (shots.length < 3) shots.push({ caption: `Right inside Arise`, layout: "cards", title: p.name, lines: lines.slice(0, 4) });
  return shots;
}
