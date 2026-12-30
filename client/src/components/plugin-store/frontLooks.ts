// The Plugin Store's front pages the owner is trying before choosing one (Dec 29, 2026). "Cards" is the built-in one
// (Picked collections); the rest are drawn by StorePosters.tsx and StoreFronts.tsx. Each number is the prototype's.
export type FrontTheme = { dark: boolean; bg: string; surface: string; raised: string; line: string; text: string; sub: string };
export type FrontLook = { id: string; no: number; label: string; font?: string; day?: FrontTheme };

const light = (bg: string, surface: string, raised: string, line: string, text: string, sub: string): FrontTheme => ({ dark: false, bg, surface, raised, line, text, sub });
const dark = (bg: string, surface: string, raised: string, line: string, text: string, sub: string): FrontTheme => ({ dark: true, bg, surface, raised, line, text, sub });
/** What the light looks wear when the hub is in night mode. */
export const NIGHT: FrontTheme = dark("#0e0e11", "#1b1b20", "#28282f", "#36363e", "#ffffff", "#c4c4cd");

export const FRONT_LOOKS = [
  { id: "cards", no: 15, label: "Cards" },
  { id: "posters", no: 22, label: "Posters", day: dark("#0b0b0d", "#1b1b20", "#26262b", "#34343a", "#ffffff", "#b9b9c1") },
  { id: "covers", no: 36, label: "Wide covers", font: "Outfit", day: dark("#0e1428", "#1c2444", "#1c2444", "#2d3760", "#ffffff", "#b4bcd9") },
  { id: "billboards", no: 39, label: "Billboards", font: "Syne", day: light("#ffffff", "#ffffff", "#f0f0f0", "#dddddd", "#000000", "#555555") },
  { id: "midnight", no: 40, label: "Midnight cards", font: "Manrope", day: dark("#07070b", "#1b1b24", "#1b1b24", "#34343f", "#ffffff", "#c9c9d4") },
  { id: "daylight", no: 41, label: "Daylight posters", font: "Oswald", day: light("#ffffff", "#ffffff", "#f1f1f1", "#e2e2e2", "#1b1b1b", "#555555") },
  { id: "mosaic", no: 42, label: "Mosaic", font: "Bricolage Grotesque", day: light("#ececf0", "#ffffff", "#ffffff", "#e3e3e9", "#15151a", "#55555f") },
  { id: "deck", no: 43, label: "Card deck", font: "DM Sans", day: light("#f6f5f2", "#ffffff", "#ffffff", "#dddbd5", "#111111", "#5c5c5c") },
  { id: "thumbs", no: 45, label: "Thumbnail list", font: "Saira", day: dark("#14171d", "#252a33", "#252a33", "#363c48", "#ffffff", "#b2b8c4") },
  { id: "blue", no: 51, label: "One blue", font: "Plus Jakarta Sans", day: light("#ffffff", "#ffffff", "#eef3ff", "#e2e7f0", "#0b1430", "#5b6475") },
  { id: "bands", no: 54, label: "Category covers", font: "Figtree", day: light("#ffffff", "#ffffff", "#edeef2", "#e3e5ea", "#111827", "#596072") },
] as const satisfies readonly FrontLook[];
export type StoreFront = (typeof FRONT_LOOKS)[number]["id"];

export const isFront = (v: unknown): v is StoreFront => FRONT_LOOKS.some((l) => l.id === v);
export const lookOf = (id: StoreFront): FrontLook => FRONT_LOOKS.find((l) => l.id === id)!;
/** The colors a front page wears: its own, or by night the night ones when its own are light. None for Cards. */
export const frontTheme = (id: StoreFront, hubNight: boolean): FrontTheme | null => {
  const day = lookOf(id).day;
  return !day ? null : hubNight && !day.dark ? NIGHT : day;
};

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const toward = (hex: string, to: 0 | 255, amount: number) => `#${rgb(hex).map((v) => Math.round(v + (to - v) * amount).toString(16).padStart(2, "0")).join("")}`;
/** A plugin's color for a front page: `deep` for a dark ground, `solid` for a ground white words read on, `tint` for a
 *  soft ground with `ink` words on it, and `glow`, a pale version for pictures on `solid`. */
export function shades(color: string, night = false) {
  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : "#475569";
  const [r, g, b] = rgb(hex), light = r * 0.3 + g * 0.59 + b * 0.11;
  return {
    color: hex, deep: toward(hex, 0, 0.66), solid: toward(hex, 0, light > 150 ? 0.42 : light > 105 ? 0.26 : 0.08), glow: toward(hex, 255, 0.84),
    tint: night ? toward(hex, 0, 0.68) : toward(hex, 255, 0.84), ink: night ? toward(hex, 255, 0.62) : toward(hex, 0, light > 150 ? 0.6 : 0.42), pale: toward(hex, 255, 0.45),
  };
}
