// Arise's look: bold condensed headings (Barlow Condensed), one blaze-orange accent, and motion
// on everything (screens slide in, rings and bars fill, the hero card shines). Two modes: Light, the
// default (clean white cards on soft gray), and Dark (graphite, or true black); "Auto" follows the
// iPhone. Nine color themes (Ember, the original orange, and Volt, Ocean, Aqua, Berry, Violet, Gold,
// Crimson, Mono) change the accent and the glow in both modes. Every color is a CSS variable, so a
// change repaints the whole app at once. Shared by Arise and Personal Training.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, Moon, Smartphone, Sun, X } from "lucide-react";
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";
import { lockPageScroll } from "@/lib/scrollLock";
import { DRAG_START, dragOffset, shouldDismiss } from "@shared/sheetDrag";
import { LAYOUTS, LAYOUT_IDS, PALETTES, PALETTE_IDS, mix, paletteTokens, type LayoutId, type PaletteId } from "./fitThemes";
export { LAYOUTS, LAYOUT_IDS, PALETTES, PALETTE_IDS, paletteTokens, type LayoutId, type PaletteId };

const TOKENS = {
  light: {
    bg: "#f2f2f4", glow: "radial-gradient(130% 40% at 50% -8%, #ffe2d3 0%, #f2f2f4 62%)",
    card: "#ffffff", "card-bg": "#ffffff", "card-shadow": "0 1px 2px rgba(17,24,39,.05), 0 8px 24px rgba(17,24,39,.06)",
    card2: "#ececf0", line: "rgba(17,19,24,.08)", text: "#111318", dim: "#6b717c", steel: "#3e444d",
    accent: "#ff5a1f", amber: "#f59e0b", blue: "#2f80ed", pink: "#e5484d", red: "#e5484d", green: "#16a34a",
    track: "rgba(17,19,24,.08)", nav: "rgba(255,255,255,.94)", "nav-border": "rgba(17,19,24,.07)", "nav-shadow": "0 10px 30px rgba(17,24,39,.12)",
    "ember-soft": "#fff1ea", body: "#e6e7eb", muscle: "#cfd2d8", gap: "#ffffff", tint: "rgba(255,90,31,.10)",
  },
  dark: {
    bg: "#15171b", glow: "radial-gradient(120% 55% at 50% -12%, #3b2415 0%, #15171b 60%)",
    card: "#202329", "card-bg": "linear-gradient(180deg, #262a30, #202329)", "card-shadow": "inset 0 1px 0 rgba(255,255,255,.07), 0 6px 18px rgba(0,0,0,.18)",
    card2: "#2b2f36", line: "rgba(255,255,255,.09)", text: "#f6f5f2", dim: "#a6acb5", steel: "#d6d6de",
    accent: "#ff5a1f", amber: "#ffb020", blue: "#4d9fff", pink: "#ef5a6e", red: "#ff5c5c", green: "#34d399",
    track: "rgba(255,255,255,.09)", nav: "rgba(32,35,41,.94)", "nav-border": "rgba(255,255,255,.06)", "nav-shadow": "inset 0 1px 0 rgba(255,255,255,.06), 0 12px 32px rgba(0,0,0,.6)",
    "ember-soft": "#2e1d14", body: "#2a2e35", muscle: "#3d424a", gap: "#202329", tint: "rgba(255,90,31,.16)",
  },
} as const;
const v = (k: keyof typeof TOKENS.light) => `var(--fit-${k})`;
const vars = (t: Record<string, string>) => Object.entries(t).map(([k, x]) => `--fit-${k}:${x}`).join(";");
// The colors are always defined (Light by default); the page's color scheme is only set while Cooked
// is showing, so the rest of the site keeps its own once you leave.
const BASE_CSS = `:root{${vars(TOKENS.light)}}[data-fit-theme="light"]{color-scheme:light}[data-fit-theme="dark"]{${vars(TOKENS.dark)};color-scheme:dark}`;

// ——— Layouts: type, shape and surfaces (fitThemes.ts), set on the page while Arise shows ————————————
const RADII = [6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24];
/** Tailwind's rounded-[Npx] corners, scaled by the layout (Athletic keeps them as they are). */
const ROUND_CSS = RADII.map((n) => `[data-fit-layout] .rounded-\\[${n}px\\]{border-radius:calc(${n}px * var(--fit-rk))}`).join("");
const glowFor = (bg: string, plain: boolean) => plain ? `linear-gradient(${bg}, ${bg})` : `radial-gradient(130% 42% at 50% -8%, color-mix(in srgb, var(--fit-accent) 16%, ${bg}) 0%, ${bg} 64%)`;
const LAYOUT_CSS = `:root{--fit-display:${LAYOUTS.athletic.display};--fit-font:${LAYOUTS.athletic.body};--fit-display-w:800;--fit-display-case:uppercase;--fit-display-ls:.01em;--fit-rk:1;--fit-btn-font:var(--fit-display);--fit-btn-case:uppercase;--fit-btn-size:18px;--fit-num:var(--fit-display)}`
  + LAYOUT_IDS.filter((id) => id !== "athletic").map((id) => { const L = LAYOUTS[id], plain = id === "zen" || id === "pro" || id === "proplus";
    const head = `[data-fit-layout="${id}"]{--fit-display:${L.display};--fit-font:${L.body};--fit-display-w:${L.weight};--fit-display-case:${L.upper ? "uppercase" : "none"};--fit-display-ls:${L.tracking};--fit-rk:${L.round};--fit-btn-font:var(--fit-font);--fit-btn-case:none;--fit-btn-size:16px;--fit-num:${id === "pro" || id === "proplus" ? "'JetBrains Mono', ui-monospace, monospace" : "var(--fit-display)"}}`;
    const mode = (m: "light" | "dark") => { const b = L[m]; return Object.keys(b).length ? `[data-fit-layout="${id}"][data-fit-theme="${m}"]{${vars(b as Record<string, string>)}${b.bg ? `;--fit-glow:${glowFor(b.bg, plain)}` : ""}}` : ""; };
    return head + mode("light") + mode("dark"); }).join("")
  + ROUND_CSS;

// ——— Inside Todo Super App ——————————————————————————————————————————————————————————————————————————
// Cooked and Personal Training are also plugins inside Todo Super App (shared/superApps.ts). There they wear To Do's
// look, over whatever was picked in the app itself: To Do's page color, white cards with a hairline edge,
// its violet and its Barlow type, in To Do's Day or Night (pages/todoNight.css). Set on the page only
// while one of them is showing (useDuoLook), so the Cooked apps keep their own look everywhere else.
const DUO_TOKENS = {
  light: {
    bg: "#f6f7fc", glow: "linear-gradient(#f6f7fc, #f6f7fc)", card: "#ffffff", "card-bg": "#ffffff", "card-shadow": "0 0 0 1px #e7e8f0, 0 8px 28px rgba(23,21,43,.04)",
    card2: "#f1f2f8", line: "#e7e8f0", text: "#232139", dim: "#64748b", steel: "#475569", track: "#eceef5",
    accent: "#6e5ae0", "on-accent": "#ffffff", "accent-rgb": "110,90,224", "accent-deep": "#4b3bb0", "accent-hi": "#8f80ee", "ember-soft": "#f1effd", tint: "rgba(110,90,224,.10)", "glow-tint": "#ece9fd",
    nav: "rgba(255,255,255,.96)", "nav-border": "#e7e8f0", "nav-shadow": "0 10px 30px rgba(23,21,43,.10)", body: "#e9eaf2", muscle: "#d4d6e2", gap: "#ffffff",
  },
  dark: {
    bg: "#191919", glow: "linear-gradient(#191919, #191919)", card: "#202020", "card-bg": "#202020", "card-shadow": "0 0 0 1px #2f2f2f",
    card2: "#262626", line: "#2f2f2f", text: "#ededeb", dim: "#9b9a97", steel: "#c9c9c6", track: "rgba(255,255,255,.09)",
    accent: "#a99cf5", "on-accent": "#16132a", "accent-rgb": "169,156,245", "accent-deep": "#6e5ae0", "accent-hi": "#c6bdfa", "ember-soft": "#2c2c2c", tint: "rgba(169,156,245,.16)", "glow-tint": "#2c2c2c",
    nav: "rgba(32,32,32,.96)", "nav-border": "#2f2f2f", "nav-shadow": "0 12px 32px rgba(0,0,0,.5)", body: "#2c2c2c", muscle: "#3a3a3a", gap: "#202020",
  },
} as const;
/** To Do's type: Barlow throughout, headings heavy but not shouting (no capitals, no condensed face). */
const DUO_TYPE = {
  display: "'Barlow', Arial, Helvetica, sans-serif", font: "'Barlow', Arial, Helvetica, sans-serif", "display-w": "800", "display-case": "none", "display-ls": "-.01em",
  rk: "1", "btn-font": "var(--fit-font)", "btn-case": "none", "btn-size": "16px", num: "'Barlow', Arial, Helvetica, sans-serif",
};
/** Workouts in a hub (Dec 7, 2026): its screens open in the page; only the newest shows, and the page hides under it.
 *  A full-screen layer (the live workout, its report) lies in the page's flow instead of over everything. And the
 *  plain hub look: the hub's Inter type, white cards with a hairline, no cover art (FitPlainCtx). */
const PAGES_CSS = `[data-fit-subpages]:empty{display:none}[data-fit-subpages]>[data-fit-subpage]:not(:last-child){display:none}`
  + `[data-fit-pages]:has(>[data-fit-subpages]>[data-fit-subpage])>[data-fit-pagebody]{display:none}`
  + `[data-fit-subpages]>[data-fit-subpage]>.fixed.inset-0{position:relative!important;inset:auto!important;z-index:auto!important;min-height:70vh;padding-top:0!important;background:transparent!important}`
  + `[data-fit-subpages]>[data-fit-subpage]>.fixed.inset-0>.absolute.inset-0{display:none}`
  + `[data-fit-workouts]{--fit-font:'Inter',system-ui,sans-serif;--fit-display:'Inter',system-ui,sans-serif;--fit-num:'Inter',system-ui,sans-serif;--fit-display-w:700;--fit-display-case:none;--fit-display-ls:-.01em;--fit-btn-font:'Inter',system-ui,sans-serif;--fit-btn-case:none;--fit-btn-size:15px;font-family:'Inter',system-ui,sans-serif}`
  + `html[data-fit-duo="light"] [data-fit-workouts]{--fit-bg:#ffffff;--fit-glow:linear-gradient(#fff,#fff);--fit-card:#ffffff;--fit-card-bg:#ffffff;--fit-card-shadow:0 0 0 1px #ebebea;--fit-card2:#f7f7f5;--fit-line:#ebebea;--fit-text:#191919;--fit-dim:#787774;--fit-steel:#55534e;--fit-track:#efefed}`
  + `html[data-fit-duo="dark"] [data-fit-workouts]{--fit-card-shadow:0 0 0 1px var(--fit-line)}`
  + `[data-fit-workouts] .rounded-\\[1\\.5rem\\]{border-radius:14px}`
  // The plain look's labels: no wide-spaced capitals in lilac (a level, a program's goal) and quieter big numbers.
  + `[data-fit-workouts] .tracking-\\[\\.14em\\],[data-fit-workouts] .tracking-\\[\\.16em\\]{letter-spacing:.02em!important;text-transform:none!important}`
  // Settings and Edit tabs as a page (FitSettingsFrame.tsx): hairline groups, the icons in lilac, the hub's sizes.
  + `.fit-native-plain section>div.divide-y{box-shadow:0 0 0 1px var(--fit-line);background:var(--fit-card)!important}`
  + `.fit-native-plain .rounded-\\[7px\\]{background:var(--fit-tint)!important;color:var(--fit-accent)!important}`
  + `.fit-native-plain .text-\\[17px\\]{font-size:15px!important}.fit-native-plain h3{font-size:12px!important;font-weight:600;letter-spacing:.06em;color:var(--fit-dim)!important;padding-left:2px!important}`;
/** Wins over every Cooked theme and layout (they set the same variables on the same element). */
const important = (t: Record<string, string>) => Object.entries(t).map(([k, x]) => `--fit-${k}:${x} !important`).join(";");
export const DUO_CSS = `html[data-fit-duo="light"]{${important({ ...DUO_TOKENS.light, ...DUO_TYPE })}}html[data-fit-duo="dark"]{${important({ ...DUO_TOKENS.dark, ...DUO_TYPE })}}`
  // Sideways rows of chips and days scroll by swipe without a gray scrollbar under them, as on the phone (the owner's audit, Dec 13, 2026).
  + `html[data-fit-duo] [data-fit-embed] .overflow-x-auto{scrollbar-width:none}html[data-fit-duo] [data-fit-embed] .overflow-x-auto::-webkit-scrollbar{display:none}`
  // In the phone's plain (Lilac) look the fitness pages take the same charcoal and grays as the page around them,
  // at night and by day, not their own navy-violet (the owner's audit, Dec 13, 2026). Kept here, not in the startup CSS.
  + `html:has([data-phone-look="lilac"][data-phone-night])[data-fit-duo="dark"]{--fit-bg:#191919!important;--fit-glow:linear-gradient(#191919,#191919)!important;--fit-card:#202020!important;--fit-card-bg:#202020!important;--fit-card-shadow:0 0 0 1px #2f2f2f!important;--fit-card2:#2c2c2c!important;--fit-line:#2f2f2f!important;--fit-text:#e3e3e1!important;--fit-dim:#9b9a97!important;--fit-steel:#d4d4d2!important;--fit-ember-soft:#2a2a2a!important;--fit-glow-tint:#2a2a2a!important;--fit-tint:#2a2a2a!important;--fit-nav:rgba(32,32,32,.96)!important;--fit-nav-border:#2f2f2f!important;--fit-body:#2a2a2a!important;--fit-muscle:#3a3a3a!important;--fit-gap:#202020!important;}html:has([data-phone-look="lilac"]:not([data-phone-night]))[data-fit-duo="light"]{--fit-bg:#ffffff!important;--fit-glow:linear-gradient(#ffffff,#ffffff)!important;--fit-card-shadow:0 0 0 1px #e9e9e7!important;--fit-card2:#f1f1ef!important;--fit-line:#e9e9e7!important;--fit-text:#37352f!important;--fit-dim:#787774!important;--fit-steel:#55534e!important;--fit-track:#efefed!important;--fit-body:#e9e9e7!important;--fit-muscle:#d6d6d3!important;--fit-tint:#f1f1ef!important;--fit-ember-soft:#f1f1ef!important;--fit-glow-tint:#f1f1ef!important;}`
  // To Do is calm: no shine sweeping across cards, nothing popping, wiggling or sliding in. Rings and bars still fill.
  + `html[data-fit-duo] .fit-shine::after{display:none!important}html[data-fit-duo] .fit-in,html[data-fit-duo] .fit-slide,html[data-fit-duo] .fit-pop,html[data-fit-duo] .fit-wiggle,html[data-fit-duo] .fit-pulse{animation:none!important}`
  // To Do's shapes: rounder cards and boxes, its text fields (white with a hairline edge).
  + `html[data-fit-duo] [data-fit-embed] .rounded-\\[14px\\],html[data-fit-duo] [data-fit-embed] .rounded-\\[16px\\],html[data-fit-duo] [data-fit-embed] .rounded-\\[18px\\],html[data-fit-duo] [data-fit-embed] .rounded-\\[20px\\],html[data-fit-duo] [data-fit-duo-modal] .rounded-\\[14px\\]{border-radius:1.25rem}`
  + `html[data-fit-duo] [data-fit-embed] .rounded-\\[10px\\],html[data-fit-duo] [data-fit-embed] .rounded-\\[12px\\],html[data-fit-duo] [data-fit-duo-modal] .rounded-\\[10px\\],html[data-fit-duo] [data-fit-duo-modal] .rounded-\\[12px\\]{border-radius:.75rem}`
  + `html[data-fit-duo] [data-fit-embed] input.h-12,html[data-fit-duo] [data-fit-duo-modal] input.h-12,html[data-fit-duo] [data-fit-embed] select.h-12,html[data-fit-duo] [data-fit-duo-modal] select.h-12{height:2.75rem;font-size:15px;background:var(--fit-card)!important;box-shadow:inset 0 0 0 1px var(--fit-line)}`;
/** True inside Todo Super App (Cooked and Personal Training as plugins): pieces draw in To Do's own way. Given by the To Do wrapper. */
export const InDuoCtx = createContext(false);
/** The app's name as the person sees it: "Todo Super App" inside To Do, "Cooked" in the Arise app. */
export function AppName() { return <>{useContext(InDuoCtx) ? "Todo Super App" : "Cooked"}</>; }
/** Workouts in a hub (the owner, Dec 7, 2026: "access everything without pop up"): where its screens open, in the page
 *  itself instead of over it. A sheet or full-screen layer goes into this box, which takes the page's place until it
 *  closes (FitApp.tsx); null everywhere else, so every other screen keeps its sheets. */
export const FitPagesCtx = createContext<HTMLElement | null>(null);
/** The plain hub look for Workouts (Dec 7, 2026): no cover art, plain cards, the hub's type and lilac. */
export const FitPlainCtx = createContext(false);
/** The tracker's own name when it opens as its own app (Water, Steps…): its heading is already at the top, so a
 *  screen of the same name doesn't say it a second time (the owner's audit, Dec 13, 2026). */
export const FitTitleCtx = createContext("");
/** Opens Health & Fitness's settings from a tracker that draws its own title (Mobility & Stretching, Jan 2, 2027): the
 *  hub's heading with its settings button is gone there, so the tracker's own heading carries the button. */
export const FitSettingsCtx = createContext<(() => void) | null>(null);
/** The app's name where people read it: "Arise Health & Fitness" inside Todo Super App (Nov 24, 2026), "Cooked" in the
 *  Arise app itself. `short` is for sentences ("Health & Fitness"). */
export function useFitBrand(): { name: string; short: string; duo: boolean } {
  const duo = useContext(InDuoCtx);
  return duo ? { name: "Arise Health & Fitness", short: "Health & Fitness", duo } : { name: "Cooked", short: "Cooked", duo };
}
/** To Do's Day or Night while Cooked or Personal Training shows inside it; null on their own. */
let duoLook: "light" | "dark" | null = null;
export const inDuo = () => duoLook !== null;

// The color themes (accents per mode, worked-out glows) live in fitThemes.ts.
/** Dark's true-black version (for OLED screens): black behind, near-black cards. */
const BLACK = { bg: "#000000", card: "#0e0f11", "card-bg": "linear-gradient(180deg, #15161a, #0e0f11)", card2: "#1a1c20", gap: "#0e0f11", body: "#1c1e22", muscle: "#2e3238",
  nav: "rgba(14,15,17,.94)", "card-shadow": "inset 0 1px 0 rgba(255,255,255,.06), 0 6px 18px rgba(0,0,0,.4)" };
export const THEME_CSS = BASE_CSS + PALETTE_IDS.map((id) =>
  `[data-fit-theme="light"][data-fit-palette="${id}"]{${vars(paletteTokens(id, "light"))}}` +
  `[data-fit-theme="dark"][data-fit-palette="${id}"]{${vars(paletteTokens(id, "dark"))}}` +
  `[data-fit-theme="dark"][data-fit-black="1"][data-fit-palette="${id}"]{${vars({ ...BLACK, ...paletteTokens(id, "dark", true) })}}`).join("")
  // Before a theme is set (or on pages without one), Ember's extras are the defaults.
  + `:root{${vars(paletteTokens("ember", "light"))}}[data-fit-theme="dark"]{${vars(paletteTokens("ember", "dark"))}}`
  + LAYOUT_CSS + DUO_CSS + PAGES_CSS;

// "lime" is the accent's old name (it was lime green); every screen uses it, so it keeps the name.
export const C = { bg: v("bg"), card: v("card"), card2: v("card2"), line: v("line"), text: v("text"), dim: v("dim"), lime: v("accent"), orange: v("amber"), blue: v("blue"), pink: v("pink"), red: v("red"), steel: v("steel"), green: v("green"), track: v("track"), emberSoft: v("ember-soft"), tint: v("tint"), body: v("body"), muscle: v("muscle"), gap: v("gap"), nav: v("nav"), navBorder: v("nav-border"), navShadow: v("nav-shadow"), ink: "var(--fit-on-accent)", deep: "var(--fit-accent-deep)", hi: "var(--fit-accent-hi)" };
/** The accent, see-through: accentA(.2). */
export const accentA = (a: number) => `rgba(var(--fit-accent-rgb),${a})`;
/** The glow behind every screen (soft peach in Light, ember in Dark). */
export const glowBg = v("glow");
export const font = { fontFamily: "var(--fit-font)" };
/** Headings: heavy, condensed, upper case. */
export const display: React.CSSProperties = { fontFamily: "var(--fit-display)", fontWeight: "var(--fit-display-w)" as React.CSSProperties["fontWeight"], textTransform: "var(--fit-display-case)" as React.CSSProperties["textTransform"], letterSpacing: "var(--fit-display-ls)" };
/** Big numbers: the heading face, or mono in Pro. */
export const numFont: React.CSSProperties = { ...display, fontFamily: "var(--fit-num)" };

// ——— Theme ——————————————————————————————————————————————————————————————————————————————————————
export type ThemeChoice = "light" | "dark" | "auto";
const THEME_KEY = "arise-fit-theme";
export const themeChoice = (): ThemeChoice => { try { const x = localStorage.getItem(THEME_KEY); return x === "dark" || x === "auto" ? x : "light"; } catch { return "light"; } };
const systemDark = () => { try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } };
export const resolvedTheme = (c: ThemeChoice = themeChoice()): "light" | "dark" => (c === "auto" ? (systemDark() ? "dark" : "light") : c);
/** iPhone builds with the status bar plugin get dark clock text on Light; older builds can't change it. */
const statusBarAdjustable = () => hasNativePlugin(/statusbar/i);
function ensureStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (!document.getElementById("arise-fit-theme")) { const st = document.createElement("style"); st.id = "arise-fit-theme"; st.textContent = THEME_CSS; document.head.appendChild(st); }
  if (!document.getElementById("arise-fit-motion")) { const st = document.createElement("style"); st.id = "arise-fit-motion"; st.textContent = FIT_CSS; document.head.appendChild(st); }
}
export function applyTheme() {
  if (typeof document === "undefined" || !document.documentElement) return;
  ensureStyles();
  // Inside To Do, To Do's Day or Night decides (and To Do looks after the clock's color itself).
  const t = duoLook ?? resolvedTheme();
  document.documentElement.setAttribute("data-fit-theme", t);
  document.documentElement.setAttribute("data-fit-palette", paletteChoice());
  document.documentElement.setAttribute("data-fit-black", !duoLook && trueBlack() ? "1" : "0");
  if (duoLook) document.documentElement.setAttribute("data-fit-duo", duoLook); else document.documentElement.removeAttribute("data-fit-duo");
  if (layoutsOn) { const l = layoutChoice(); document.documentElement.setAttribute("data-fit-layout", duoLook ? "duo" : l); if (!duoLook) loadFonts(LAYOUTS[l].fonts); }
  if (statusBarAdjustable() && !duoLook) void nativeCall(/statusbar/i, "StatusBar", "setStyle", { style: t === "light" ? "LIGHT" : "DARK" }).catch(() => {});
  try { window.dispatchEvent(new Event("fit-theme")); } catch { /* old browser */ }
}
export function setThemeChoice(c: ThemeChoice) { try { localStorage.setItem(THEME_KEY, c); } catch { /* private mode */ } applyTheme(); }
const PALETTE_KEY = "arise-fit-palette", BLACK_KEY = "arise-fit-black";
export const paletteChoice = (): PaletteId => { try { const x = localStorage.getItem(PALETTE_KEY) as PaletteId | null; return x && x in PALETTES ? x : "ember"; } catch { return "ember"; } };
const LAYOUT_KEY = "arise-fit-layout";
/** Layouts are Arise's (Personal Training shares these styles but keeps its own look). */
let layoutsOn = false;
export const layoutChoice = (): LayoutId => { try { const x = localStorage.getItem(LAYOUT_KEY) as LayoutId | null; return x && x in LAYOUTS ? x : "athletic"; } catch { return "athletic"; } };
/** A new layout also brings the color theme it was drawn with (the color can be changed after). */
export function setLayout(l: LayoutId) { try { localStorage.setItem(LAYOUT_KEY, l); localStorage.setItem(PALETTE_KEY, LAYOUTS[l].palette); } catch { /* private mode */ } applyTheme(); }
function loadFonts(href: string) {
  if (typeof document === "undefined" || document.querySelector(`link[data-fit-fonts="${CSS.escape(href)}"]`)) return;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.setAttribute("data-fit-fonts", href); document.head.appendChild(l);
}
/** Cooked turns its layouts on while it's showing (and off when you leave). */
export function useFitLayout(): LayoutId {
  const [, tick] = useState(0);
  useEffect(() => {
    layoutsOn = true; applyTheme();
    const on = () => tick((n) => n + 1); window.addEventListener("fit-theme", on);
    return () => { window.removeEventListener("fit-theme", on); layoutsOn = false; document.documentElement.removeAttribute("data-fit-layout"); };
  }, []);
  return layoutChoice();
}
export const trueBlack = (): boolean => { try { return localStorage.getItem(BLACK_KEY) === "1"; } catch { return false; } };
export function setPalette(p: PaletteId) { try { localStorage.setItem(PALETTE_KEY, p); } catch { /* private mode */ } applyTheme(); }
export function setTrueBlack(on: boolean) { try { localStorage.setItem(BLACK_KEY, on ? "1" : "0"); } catch { /* private mode */ } applyTheme(); }
/** The accent showing now as #rrggbb, for things that can't take a CSS variable (map lines, canvas). */
export const accentNow = () => duoLook ? DUO_TOKENS[duoLook].accent : PALETTES[paletteChoice()][resolvedTheme()][0];
/** Cooked or Personal Training inside Todo Super App: To Do's look on the page while it shows (null: their own). */
export function useDuoLook(mode: "light" | "dark" | null) {
  useEffect(() => {
    if (!mode) return;
    duoLook = mode; applyTheme();
    return () => {
      duoLook = null;
      if (typeof document === "undefined") return;
      document.documentElement.removeAttribute("data-fit-duo");
      // Still showing a Cooked screen (rare: one plugin swapped for the other): its own theme comes back.
      if (themeUsers > 0) applyTheme();
    };
  }, [mode]);
}
/** The theme chosen and the one showing, kept current when either changes. */
export function useFitTheme(): [ThemeChoice, "light" | "dark", (c: ThemeChoice) => void] {
  const [, tick] = useState(0);
  useEffect(() => {
    const on = () => tick((n) => n + 1);
    window.addEventListener("fit-theme", on);
    let mq: MediaQueryList | null = null; try { mq = matchMedia("(prefers-color-scheme: dark)"); } catch { /* none */ }
    const sys = () => { if (themeChoice() === "auto") applyTheme(); };
    mq?.addEventListener?.("change", sys);
    return () => { window.removeEventListener("fit-theme", on); mq?.removeEventListener?.("change", sys); };
  }, []);
  return [themeChoice(), resolvedTheme(), setThemeChoice];
}
/** Appearance: Light, Dark or Auto; a color theme; and true black for Dark (Settings in Arise,
 * Business in Personal Training). Each choice previews in its own colors. */
export function ThemePicker({ testId = "fit-theme" }: { testId?: string }) {
  const [choice, shown, setChoice] = useFitTheme();
  const pal = paletteChoice(), black = trueBlack();
  const opts: [ThemeChoice, string, typeof Sun][] = [["light", "Light", Sun], ["dark", "Dark", Moon], ["auto", "Auto", Smartphone]];
  return <>
    {/* Light / Dark / Auto: one segmented control. */}
    <div className="flex rounded-[14px] p-1" style={{ background: C.card2 }} role="radiogroup" aria-label="Appearance" data-testid={testId}>
      {opts.map(([id, label, Icon]) => <button key={id} type="button" role="radio" aria-checked={choice === id} onClick={() => { setChoice(id); haptic("light"); }}
        className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[11px] text-[14px] font-semibold transition-colors"
        style={choice === id ? { background: C.card, color: C.text, boxShadow: v("card-shadow") } : { color: C.dim }}><Icon className="h-4 w-4" />{label}</button>)}
    </div>
    <p className="mt-2 px-1 text-[12px]" style={{ color: C.dim }}>Auto follows your iPhone's light or dark setting.</p>
    <p className="mb-2.5 mt-5 px-1 text-[13px] font-semibold" style={{ color: C.dim }}>Color</p>
    {/* Colors: a round swatch over its name, three to a row, so every name fits. */}
    <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Color theme" data-testid={`${testId}-colors`}>{PALETTE_IDS.map((id) => {
      const [a, on] = PALETTES[id][shown]; const sel = id === pal;
      return <button key={id} type="button" role="radio" aria-checked={sel} onClick={() => { setPalette(id); haptic("light"); }}
        className="flex flex-col items-center gap-2 rounded-[16px] px-2 pb-3 pt-3.5 transition-transform active:scale-[.97]"
        style={{ background: C.card, boxShadow: sel ? `inset 0 0 0 2px ${a}` : `inset 0 0 0 1px ${C.line}` }}>
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full" style={{ background: `linear-gradient(145deg, ${mix(a, "#ffffff", 0.22)}, ${a} 55%, ${mix(a, "#000000", 0.35)})`, color: on, boxShadow: `0 6px 14px -6px ${a}` }}>{sel && <Check className="h-5 w-5" strokeWidth={3} />}</span>
        <span className="w-full truncate text-center text-[13px] font-semibold leading-none">{PALETTES[id].name}</span></button>; })}</div>
    <button type="button" role="switch" aria-checked={black} onClick={() => { setTrueBlack(!black); haptic("light"); }} className="mt-3 flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left" style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.line}` }}>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">True black in Dark</span><span className="block text-[12px] leading-snug" style={{ color: C.dim }}>Pure black behind everything. Easier on battery on iPhone OLED screens.</span></span>
      <span aria-hidden className="relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors duration-200" style={{ background: black ? C.lime : C.card2 }}><span className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-all duration-200" style={{ left: black ? 23 : 3 }} /></span></button>
  </>;
}

/** On iPhone builds that can't change the clock's color, a dark band behind it keeps it readable on Light. */
export function StatusShade() {
  const [, shown] = useFitTheme();
  if (!isNativeApp() || statusBarAdjustable() || shown !== "light") return null;
  return <Layer><div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[300]" style={{ height: "var(--sat,env(safe-area-inset-top,0px))", background: "#111318" }} /></Layer>;
}

/** A light tap on iPhone (set checked, workout started, tab changed). Nothing elsewhere. */
export function haptic(kind: "light" | "medium" | "heavy" | "success" = "light") {
  if (!isNativeApp() || !hasNativePlugin(/haptics/i)) return;
  const call = kind === "success" ? nativeCall(/haptics/i, "Haptics", "notification", { type: "SUCCESS" }) : nativeCall(/haptics/i, "Haptics", "impact", { style: kind.toUpperCase() });
  void call.catch(() => {});
}

/** The app's motion: entrances, fills, the shine, the scan line. Turned off for Reduce Motion. */
export const FIT_CSS = `
.fit-in{animation:fitIn .45s cubic-bezier(.2,.9,.2,1) backwards}
@keyframes fitIn{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.fit-slide{animation:fitSlide .4s cubic-bezier(.2,.9,.2,1) backwards}
@keyframes fitSlide{from{opacity:0;transform:translateX(60px)}to{opacity:1;transform:none}}
.fit-sheet{animation:fitSheet .38s cubic-bezier(.2,.9,.2,1) backwards}
@keyframes fitSheet{from{opacity:.4;transform:translateX(100%)}to{opacity:1;transform:none}}
/* The bottom sheet inside To Do: slides up from the bottom of the phone (or fades in on a computer) over a fading scrim. */
.fit-duo-scrim{animation:fitDuoScrim .22s ease-out backwards}
@keyframes fitDuoScrim{from{opacity:0}to{opacity:1}}
.fit-duo-sheet{animation:fitDuoSheet .36s cubic-bezier(.32,.72,0,1) backwards}
@keyframes fitDuoSheet{from{transform:translateY(100%)}to{transform:none}}
@media (min-width:640px){.fit-duo-sheet{animation-name:fitDuoPop;animation-duration:.22s}}
@keyframes fitDuoPop{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
.fit-pop{animation:fitPop .6s cubic-bezier(.2,1.6,.4,1) backwards}
@keyframes fitPop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
.fit-tick{animation:fitTick .35s cubic-bezier(.2,1.6,.4,1) backwards}
@keyframes fitTick{from{transform:scale(.6)}to{transform:scale(1)}}
.fit-bar{animation:fitBar 1.1s cubic-bezier(.2,.9,.2,1) backwards;transform-origin:left}
@keyframes fitBar{from{transform:scaleX(0)}}
.fit-shine{position:relative;overflow:hidden}
.fit-shine::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.14) 50%,transparent 65%);animation:fitShine 2.8s ease-in-out infinite}
@keyframes fitShine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.fit-pulse{animation:fitPulse 1.6s ease-in-out infinite}
@keyframes fitPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
.fit-scan{animation:fitScan 1.1s ease-in-out infinite alternate}
@keyframes fitScan{from{top:8%}to{top:88%}}
.fit-up{animation:fitUp .35s cubic-bezier(.2,.9,.2,1) backwards}
@keyframes fitUp{from{transform:translateY(110%)}to{transform:none}}
.fit-wiggle{animation:fitWiggle .32s ease-in-out infinite alternate}
@keyframes fitWiggle{from{transform:rotate(-1.6deg)}to{transform:rotate(1.6deg)}}
.fit-route{stroke-dasharray:4000;stroke-dashoffset:4000;animation:fitRoute 1.8s ease-out .2s forwards}
@keyframes fitRoute{to{stroke-dashoffset:0}}
@media (prefers-reduced-motion: reduce){.fit-duo-scrim,.fit-duo-sheet,.fit-in,.fit-slide,.fit-sheet,.fit-pop,.fit-tick,.fit-bar,.fit-pulse,.fit-up,.fit-route,.fit-wiggle{animation:none!important;stroke-dashoffset:0}.fit-shine::after,.fit-scan{animation:none!important}}
`;
/** A staggered entrance: item k starts a little after item k-1. */
export const stagger = (k: number, step = 0.06, from = 0) => ({ animationDelay: `${(from + k * step).toFixed(2)}s` });

// The theme and motion styles go in before anything draws, so there's no flash of the wrong colors.
if (typeof document !== "undefined") applyTheme();

/** Loads the app's two typefaces, its theme and its motion styles once (the system face stands in until the fonts arrive, or offline). */
let themeUsers = 0;
export function useFitFonts() {
  useEffect(() => {
    themeUsers++;
    applyTheme();
    if (!document.getElementById("arise-fit-fonts")) {
      const l = document.createElement("link");
      l.id = "arise-fit-fonts"; l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800;900&family=Barlow:wght@400;500;600;700&display=swap";
      document.head.appendChild(l);
    }
    // Leaving Cooked on the website hands the page back to the site's own theme.
    return () => { if (--themeUsers === 0) { const r = document.documentElement; r.removeAttribute("data-fit-theme"); r.removeAttribute("data-fit-palette"); r.removeAttribute("data-fit-black"); r.removeAttribute("data-fit-duo"); } };
  }, []);
}

/** White with a soft shadow in Light; charcoal lit from the top in Dark. */
export const cardStyle: React.CSSProperties = { background: v("card-bg"), boxShadow: v("card-shadow") };

export function Card({ children, className = "", onClick, testId, style }: { children: ReactNode; className?: string; onClick?: () => void; testId?: string; style?: React.CSSProperties }) {
  const duo = useContext(InDuoCtx);
  const cls = `fit-in ${duo ? "rounded-[1.5rem] p-4 sm:p-5" : "rounded-[14px] p-4"} ${onClick ? "text-left w-full active:scale-[.98] transition-transform" : ""} ${className}`;
  return onClick
    ? <button type="button" onClick={onClick} className={cls} style={{ ...cardStyle, ...style }} data-testid={testId}>{children}</button>
    : <div className={cls} style={{ ...cardStyle, ...style }} data-testid={testId}>{children}</div>;
}

export function Title({ children, right }: { children: ReactNode; right?: ReactNode }) {
  if (useContext(InDuoCtx)) return <div className="mb-2 mt-6 flex items-center justify-between px-1"><h2 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[.12em]" style={{ color: C.dim }}>{children}</h2>{right}</div>;
  return <div className="mb-3 mt-8 flex items-center justify-between px-1"><h2 className="flex items-center gap-2 text-[13px] tracking-[.16em]" style={{ ...display, color: C.dim }}>{children}</h2>{right}</div>;
}

export function Btn({ children, onClick, kind = "primary", className = "", disabled, testId, type = "button", form }: { children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "soft" | "danger"; className?: string; disabled?: boolean; testId?: string; type?: "button" | "submit"; /** The id of the form a submit button sends, when the button sits outside it (in a sheet's pinned footer). */ form?: string }) {
  const st = kind === "primary" ? { background: C.lime, color: "var(--fit-on-accent)" } : kind === "soft" ? { background: C.card2, color: C.text } : kind === "danger" ? { background: "rgba(255,77,77,.14)", color: C.red } : { background: "transparent", color: C.lime };
  // To Do's buttons: sentence case, its type, a little smaller and softer.
  if (useContext(InDuoCtx)) return <button type={type} form={form} onClick={onClick} disabled={disabled} data-testid={testId} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition active:scale-[.98] disabled:opacity-40 ${className}`}
    style={{ ...st, ...(kind === "soft" ? { boxShadow: `inset 0 0 0 1px ${C.line}`, background: C.card } : {}) }}>{children}</button>;
  return <button type={type} form={form} onClick={onClick} disabled={disabled} data-testid={testId} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] px-5 tracking-[.04em] transition active:scale-[.97] disabled:opacity-40 ${className}`} style={{ ...st, fontFamily: "var(--fit-btn-font)", fontSize: "var(--fit-btn-size)", textTransform: "var(--fit-btn-case)" as React.CSSProperties["textTransform"], fontWeight: 800 }}>{children}</button>;
}

/** A ring that fills as a number approaches its goal. */
export function Ring({ value, goal, size = 128, stroke = 12, color = C.lime, glow, children }: { value: number; goal: number; size?: number; stroke?: number; color?: string; glow?: boolean; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, f = goal > 0 ? Math.min(1, value / goal) : 0;
  // Starts empty and sweeps to its value when it first appears.
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true))); return () => cancelAnimationFrame(t); }, []);
  return <div className="relative grid place-items-center" style={{ width: size, height: size }}>
    <svg width={size} height={size} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: C.track }} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={shown ? c * (1 - f) : c} style={{ stroke: value > goal ? C.orange : color, transition: "stroke-dashoffset 1.4s cubic-bezier(.2,.9,.2,1)", ...(glow ? { filter: "drop-shadow(0 0 8px rgba(var(--fit-accent-rgb),.45))" } : {}) }} />
    </svg>
    <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
  </div>;
}

export function Bar({ label, value, goal, color, unit = "g", delay = 0 }: { label: string; value: number; goal: number; color: string; unit?: string; delay?: number }) {
  return <div className="min-w-0 flex-1">
    <div className="flex items-baseline justify-between text-[12px]"><span style={{ color: C.dim }}>{label}</span><span className="font-semibold tabular-nums">{Math.round(value)}<span style={{ color: C.dim }}>/{goal}{unit}</span></span></div>
    <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: C.track }}><div className="fit-bar h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, goal ? (value / goal) * 100 : 0)}%`, background: color, animationDelay: `${delay}s` }} /></div>
  </div>;
}

/** A small line chart (newest on the right). */
export function Spark({ points, height = 90, color = C.lime, label }: { points: { x: string; y: number }[]; height?: number; color?: string; label?: (y: number) => string }) {
  if (points.length < 2) return <p className="py-6 text-center text-[13px]" style={{ color: C.dim }}>Log a few more to see a chart.</p>;
  const w = 320, h = height, ys = points.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 8) + 4, h - 10 - ((p.y - lo) / span) * (h - 26)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return <div>
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={`Latest ${label ? label(last.y) : last.y}`}>
      <defs><linearGradient id="fitspark" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: color, stopOpacity: 0.3 }} /><stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} /></linearGradient></defs>
      <path d={`${d} L${xy[xy.length - 1][0]},${h} L${xy[0][0]},${h} Z`} fill="url(#fitspark)" />
      <path d={d} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: color }} />
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="4" style={{ fill: color }} />
    </svg>
    <div className="mt-1 flex justify-between text-[11px]" style={{ color: C.dim }}><span>{points[0].x}</span><span>{last.x}</span></div>
  </div>;
}

/** Columns, e.g. volume per week. */
export function Columns({ items, color = C.lime }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return <div className="flex h-28 items-end gap-1.5">{items.map((i) => <div key={i.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
    <div className="w-full rounded-t-[6px] transition-[height] duration-700" style={{ height: `${Math.max(3, (i.value / max) * 92)}px`, background: i.value ? color : C.track }} />
    <span className="truncate text-[10px]" style={{ color: C.dim }}>{i.label}</span>
  </div>)}</div>;
}

/** A sheet that slides up over the screen (full height on phones). */
/** Full-screen layers (sheets, the live workout, the run tracker) go straight onto the page body.
 *  Rendered inside the scrolling page, a moving parent (any animation with a transform) traps a
 *  "fixed" screen inside it: it opened partway down the list, with the screen behind showing at its
 *  sides. On the body nothing can. */
export function Layer({ children }: { children: ReactNode }) {
  const host = useContext(FitPagesCtx);
  // In Workouts' page (FitPagesCtx): in the page, as the newest page, never over it.
  if (host) return createPortal(<div data-fit-subpage="">{children}</div>, host);
  if (typeof document === "undefined" || !document.body) return <>{children}</>;
  return createPortal(children, document.body);
}

/** Swipe-down-to-close for the bottom sheet: the box follows a finger that drags the handle or the title bar
 *  (shared/sheetDrag.ts decides when it lets go), then flies off or springs back. Phones only. */
function useSheetDrag(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; id: number; on: boolean } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const phone = () => typeof matchMedia === "function" && !matchMedia("(min-width: 640px)").matches;
  const finish = (e: React.PointerEvent, cancelled: boolean) => {
    const d = drag.current; drag.current = null;
    const b = box.current;
    if (!d || !d.on || !b) return;
    const dy = e.clientY - d.y;
    if (!cancelled && shouldDismiss(dy, e.timeStamp - d.t, b.offsetHeight)) {
      b.style.transition = "transform .2s cubic-bezier(.4,0,1,1)";
      b.style.transform = `translateY(${b.offsetHeight}px)`;
      window.setTimeout(() => closeRef.current(), 190);
    } else {
      b.style.transition = "transform .28s cubic-bezier(.2,.9,.2,1)";
      b.style.transform = "";
    }
  };
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.pointerType === "mouse" && e.button !== 0) || !phone()) return;
      drag.current = { y: e.clientY, t: e.timeStamp, id: e.pointerId, on: false };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || !box.current) return;
      const dy = e.clientY - d.y;
      if (!d.on) {
        if (Math.abs(dy) < DRAG_START) return;
        d.on = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* an old browser: the drag still works while the finger stays on the bar */ }
        box.current.style.transition = "none";
      }
      box.current.style.transform = `translateY(${dragOffset(dy)}px)`;
    },
    onPointerUp: (e: React.PointerEvent) => finish(e, false),
    onPointerCancel: (e: React.PointerEvent) => finish(e, true),
  };
  return { box, handlers };
}

/** A screen that slides in from the right over the app (full height on phones). With `inline`, the
 *  same content is drawn as a tab instead: a big heading, no close button.
 *
 *  Inside To Do it is an iPhone-style bottom sheet instead: a grab handle you can swipe down, a pinned title
 *  bar, optional pinned `top` (a search box and its tabs) and `footer` (the main button) so only the list
 *  or form between them scrolls, and it rests on top of the keyboard instead of behind it (.kb-sheet,
 *  lib/keyboardInset.ts). `tall` gives it a steady height for long lists so it doesn't jump as they change.
 *  Anywhere else `top` and `footer` just sit before and after the content, as they always did. */
export function Sheet({ title, onClose, children, testId, right, inline, top, footer, tall }: { title: string; onClose: () => void; children: ReactNode; testId?: string; right?: ReactNode; inline?: boolean; top?: ReactNode; footer?: ReactNode; tall?: boolean }) {
  useEffect(() => { if (inline) return; const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [onClose, inline]);
  const duo = useContext(InDuoCtx);
  const pages = useContext(FitPagesCtx);
  // Inside a tracker opened as its own app, its name (or the tab picked under it) already says which screen this is.
  const sameTitle = !!useContext(FitTitleCtx);
  // The page behind a bottom sheet stays put while the sheet is open (it used to scroll along under your finger).
  useEffect(() => (duo && !inline && !pages ? lockPageScroll({ fixed: true }) : undefined), [duo, inline, pages]);
  const sheet = useSheetDrag(onClose);
  const plainFooter = footer ? <div className="mt-6">{footer}</div> : null;
  // On its own (not inside To Do) a screen's main button sticks to the bottom of what scrolls, as it did before.
  const stuckFooter = footer ? <div className="sticky bottom-0 mt-6 pb-2 pt-3" style={{ background: C.bg }}>{footer}</div> : null;
  if (inline) return <div data-testid={testId}>
    {duo ? (sameTitle ? (right ? <div className="mb-3 flex justify-end px-1">{right}</div> : null) : <div className="mb-3 flex items-end justify-between gap-3 px-1"><h2 className="text-xl font-bold" style={{ color: C.text }}>{title}</h2>{right}</div>)
      : <div className="mb-3 flex items-end justify-between px-1"><h1 className="text-[46px] leading-[.95]" style={display}>{title}</h1>{right}</div>}
    {top}{children}{plainFooter}
  </div>;
  // Workouts in a hub: a page of its own in the page, with Back, its title and its buttons (no pop-up).
  if (pages) return <Layer><section aria-label={title} data-testid={testId} data-fit-page="">
    <div className="flex min-h-11 items-center justify-between gap-3">
      <button type="button" onClick={onClose} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[14px] font-medium hover:bg-black/5" style={{ color: C.dim }} data-testid="fit-page-back"><ArrowLeft className="h-4 w-4" />Back</button>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
    <h2 className="mb-4 mt-1 text-[26px] font-bold leading-tight tracking-[-0.02em]" style={{ color: C.text }}>{title}</h2>
    {top}{children}{plainFooter}
  </section></Layer>;
  // Inside To Do: To Do's own box (from the bottom on a phone, centered on a computer) over a dimmed page,
  // not a screen sliding over everything, so the menu and the app stay where they were.
  if (duo) return <Layer><div className="kb-sheet fit-duo-scrim fixed inset-0 z-[80] flex items-end justify-center bg-[#16152a]/65 backdrop-blur-sm sm:items-center sm:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={sheet.box} role="dialog" aria-modal="true" aria-label={title} data-testid={testId} data-fit-duo-modal data-sheet-tall={tall ? "" : undefined}
      className={`fit-duo-sheet flex w-full min-w-0 flex-col overflow-hidden rounded-t-[1.5rem] sm:max-w-2xl sm:rounded-[1.5rem] ${tall ? "h-[92dvh] sm:h-[42rem] sm:max-h-[90dvh]" : "sm:max-h-[90dvh]"}`}
      style={{ background: C.bg, color: C.text, ...font, boxShadow: "0 24px 60px rgba(0,0,0,.25)", maxHeight: "calc(100dvh - var(--sat,env(safe-area-inset-top,0px)) - 10px)" }}>
      <div data-sheet-bar className="shrink-0 touch-none select-none" {...sheet.handlers}>
        <div aria-hidden className="mx-auto mt-2 h-[5px] w-10 rounded-full sm:hidden" style={{ background: C.dim, opacity: 0.4 }} />
        <div className="flex items-center gap-3 px-5 pb-3 pt-2 sm:pt-5">
          <h2 className="min-w-0 flex-1 truncate text-xl font-black">{title}</h2>
          {right}
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: C.card2, color: C.dim }}><X className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
      {top && <div data-sheet-top className="shrink-0 px-5 pb-3" style={{ boxShadow: `0 1px 0 ${C.line}` }}>{top}</div>}
      <div data-sheet-body data-sheet-pad className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(20px,env(safe-area-inset-bottom))]">{children}</div>
      {footer && <div data-sheet-foot data-sheet-pad className="shrink-0 px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3" style={{ background: C.bg, boxShadow: `0 -1px 0 ${C.line}` }}>{footer}</div>}
    </div>
  </div></Layer>;
  return <Layer><div className="fit-sheet fixed inset-0 z-[80] flex flex-col" style={{ background: glowBg, backgroundColor: C.bg, color: C.text, ...font }} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
    <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(10px,var(--sat,env(safe-area-inset-top,0px)))]">
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full" style={{ background: C.card, boxShadow: v("card-shadow") }}><X className="h-5 w-5" /></button>
      <h1 className="min-w-0 flex-1 truncate text-center text-[22px]" style={display}>{title}</h1>
      <div className="flex min-w-11 justify-end">{right}</div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(24px,env(safe-area-inset-bottom))]">{top}{children}{stuckFooter}</div>
  </div></Layer>;
}

export function Chips<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  if (useContext(InDuoCtx)) return <div role="group" aria-label={label} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
    {items.map((i) => <button key={i.id} type="button" onClick={() => onChange(i.id)} aria-pressed={value === i.id}
      className="min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold transition-colors" style={value === i.id ? { background: C.text, color: C.bg } : { background: C.card, color: C.dim, boxShadow: `inset 0 0 0 1px ${C.line}` }}>{i.label}</button>)}
  </div>;
  return <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
    {items.map((i) => <button key={i.id} type="button" onClick={() => onChange(i.id)} aria-pressed={value === i.id}
      className="h-9 shrink-0 whitespace-nowrap rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors duration-200" style={value === i.id ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.line}` }}>{i.label}</button>)}
  </div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-[13px] font-semibold" style={{ color: C.dim }}>{label}</span>{children}</label>;
}
/** 17px text: iPhone doesn't zoom when it's tapped. */
export const inputCls = "h-12 w-full min-w-0 rounded-[12px] px-3 text-[17px] outline-none focus:ring-2";
export const inputStyle = { background: C.card2, color: C.text, "--tw-ring-color": C.lime } as React.CSSProperties;

export const fmtNum = (n: number) => (Math.round(n) >= 10000 ? `${(n / 1000).toFixed(1)}k` : Math.round(n).toLocaleString());
export const fmtDur = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

/** Whether this person counts food in Arise Points (true) or calories (false); food lists read it to show the right number. */
export const PointsModeCtx = createContext(false);
export const usePointsMode = () => useContext(PointsModeCtx);
