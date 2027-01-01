// Potty Training's own look: porcelain ground, bedtime-navy ink, duck-yellow as the one bold
// accent, and a colour for each thing you log (pee blue, poop brown, food green, drink teal,
// accident coral, sleep indigo). Headings in Plus Jakarta Sans, text in DM Sans (both already
// loaded by the site).
import { useMemo, type ReactNode } from "react";
import { randInt } from "../kit";

// Inside the plugin's iOS page (PottyApp's IosPage, the owner's pick of Dec 31, 2026, and Jan 1, 2027: "I need all
// the areas in the plugin to be fixed to the updated theme") the neutrals and the accent are the iOS kit's own, day
// and night (components/ios/ios.css); outside it (the child's full-screen pages, printing) the old colours stand in.
export const C = {
  ink: "var(--label, #1F2544)", inkSoft: "var(--sec, #4A5070)", muted: "var(--sec, #6B7290)", line: "var(--sep, #E3E8F1)", ground: "var(--fill, #F4F7FB)", card: "var(--card, #FFFFFF)",
  duck: "var(--a, #FFC83D)", duckDeep: "var(--a, #B7860B)", duckSoft: "var(--atint, #FFF4D1)",
  pee: "#3D8BFD", poop: "#9A6B47", food: "#43A047", drink: "#17A2B8", accident: "#E26D5A", sleep: "#5B5FC7", good: "#22A06B",
  night: "#1B2140",
};
/** The old colours as plain hex, for the child's full-screen pages and anything drawn outside the iOS page. */
export const RAW = { ink: "#1F2544", muted: "#6B7290", duck: "#FFC83D", duckSoft: "#FFF4D1", line: "#E3E8F1" };
export const FONT_HEAD = "'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif";
export const FONT_BODY = "'DM Sans', system-ui, sans-serif";

/** Scoped styles: fonts, focus rings, the few animations (all off for reduced motion). */
export const PottyStyles = () => <style>{`
.potty-app { font-family: ${FONT_BODY}; color: ${C.ink}; }
.potty-app h1, .potty-app h2, .potty-app h3, .potty-app .ph { font-family: ${FONT_HEAD}; letter-spacing: -0.01em; }
/* Phones: grid columns shrink to the screen instead of growing to their longest line, and a long word wraps rather than pushing past the edge. */
.potty-app .grid > * { min-width: 0; }
.potty-app { overflow-wrap: break-word; }
.potty-app :focus-visible { outline: 3px solid ${RAW.duck}; outline-offset: 2px; border-radius: 10px; }
@keyframes pt-fall { 0% { transform: translateY(-10vh) rotate(0) } 100% { transform: translateY(110vh) rotate(720deg) } }
@keyframes pt-rise { 0% { transform: translateY(0); opacity: .9 } 100% { transform: translateY(-70vh); opacity: 0 } }
@keyframes pt-pop { 0% { transform: scale(.4); opacity: 0 } 70% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1) } }
@keyframes pt-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-8%) } }
@keyframes pt-pulse { 0%, 100% { opacity: .55 } 50% { opacity: 1 } }
.pt-pop { animation: pt-pop .5s ease-out both } .pt-bob { animation: pt-bob 2.4s ease-in-out infinite } .pt-pulse { animation: pt-pulse 2.2s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .potty-app *, .potty-kid * { animation: none !important; transition: none !important } }
@media print { .potty-noprint { display: none !important } }
/* In the iOS page: the system font, iOS weights and sizes, and the kit's surfaces in place of white, day and night. */
.ios .potty-app { color: var(--label); }
.ios .potty-app, .ios .potty-app h1, .ios .potty-app h2, .ios .potty-app h3, .ios .potty-app .ph { font-family: inherit; letter-spacing: normal; }
.ios .potty-app .font-extrabold { font-weight: 700; }
.ios .potty-app h2.text-lg, .ios .potty-app h2 { font-size: 20px; line-height: 25px; }
.ios .potty-app .bg-white { background: var(--card) !important; }
.ios .potty-app :focus-visible { outline-color: var(--a); }
.ios .potty-app select, .ios .potty-app input, .ios .potty-app textarea { color: var(--label); }
.ios .potty-app input[type="checkbox"] { accent-color: var(--a); }
/* Sweep: the old big rounded, outlined cards and their dividers, in the kit's shape and lines. */
.ios .potty-app [class*="rounded-[22px]"], .ios .potty-app [class*="rounded-[20px]"], .ios .potty-app .rounded-3xl { border-radius: 14px; }
.ios .potty-app [class*="divide-[#E3E8F1]"] > * + * { border-color: var(--sep) !important; }
.ios .potty-app [style*="inset 0 0 0 1.5px"] { box-shadow: none !important; }
.ios .potty-app .shadow-sm, .ios .potty-app .shadow, .ios .potty-app .shadow-md, .ios .potty-app .shadow-lg { box-shadow: none !important; }
.pt-foot { margin: 0; padding: 8px 20px 0; font-size: 13px; line-height: 1.45; color: var(--sec); overflow-wrap: break-word; }
/* The old dark blocks, now kit cards: their see-through white words and fills become the kit's. */
.pt-night { color: var(--label, #1c1c1e); }
.pt-night [class*="text-white/"], .pt-night .text-white { color: var(--sec, #6e6e73) !important; }
.pt-night h2, .pt-night h3, .pt-night b, .pt-night .ph { color: var(--label, #1c1c1e); }
.pt-night [class*="bg-white/"] { background: var(--fill, rgba(120,120,128,.12)) !important; }
.pt-night .h-px[class*="bg-white/"] { background: var(--sep, rgba(60,60,67,.29)) !important; }
/* The child's full-screen pages: big and bright for a child, in the new look, day or night as the plugin is. */
/* Jan 1, 2027: the plugin's plain page (white by day, black by night), its accent and its pills; no glow, no emoji. */
.pt-kidscreen { --ptk-bg: #ffffff; --ptk-ink: #1c1c1e; --ptk-sub: #6e6e73; --ptk-tile: #ffffff; --ptk-soft: rgba(120,120,128,.12); --ptk-a: #A15C00; --ptk-ona: #ffffff; }
.pt-kidscreen.pt-kidnight { --ptk-bg: #000000; --ptk-ink: #ffffff; --ptk-sub: #98989d; --ptk-tile: #1c1c1e; --ptk-soft: rgba(120,120,128,.24); --ptk-a: #FF9F0A; --ptk-ona: #000000; }
.pt-toast { position: fixed; left: 50%; bottom: calc(110px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 950; max-width: calc(100% - 32px); padding: 12px 18px; border-radius: 22px; background: rgba(28,28,30,.92); color: #fff; font: 600 15px -apple-system, system-ui, sans-serif; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,.18); }
.pt-kidpage { display: flex; flex-direction: column; align-items: center; width: 100%; max-width: 520px; padding: 0 20px; text-align: center; }
.pt-title { margin: 22px 0 0; font-size: 34px; line-height: 41px; font-weight: 700; letter-spacing: -.02em; }
.pt-line { margin: 6px 0 0; font-size: 17px; }
.pt-mark { width: 88px; height: 88px; border-radius: 44px; display: grid; place-items: center; background: color-mix(in srgb, var(--ptk-a) 14%, transparent); color: var(--ptk-a); }
.pt-choices { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; width: 100%; margin-top: 28px; }
.pt-choice { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 50px; padding: 0 20px; border-radius: 25px; font-size: 17px; font-weight: 600; flex: 1 1 40%; }
.pt-choice.pt-wide { flex-basis: 100%; }
.pt-video { width: 100%; aspect-ratio: 16 / 9; border-radius: 20px; overflow: hidden; background: #000; margin-bottom: 20px; }
.pt-video iframe { width: 100%; height: 100%; border: 0; }
.pt-kidscreen { color: var(--ptk-ink) !important; font-family: -apple-system, system-ui, sans-serif; }
.pt-kidscreen > button[aria-label="Close"] { background: var(--ptk-soft) !important; color: var(--ptk-ink); }
.pt-kidscreen .potty-kid { font-family: -apple-system, system-ui, sans-serif !important; color: var(--ptk-ink); }
.pt-kidscreen .pt-tile { background: var(--ptk-tile) !important; color: var(--ptk-ink) !important; box-shadow: 0 6px 18px rgba(0,0,0,.08); }
.pt-kidscreen .pt-soft { background: var(--ptk-soft) !important; color: var(--ptk-ink) !important; }
.pt-kidscreen .pt-main { background: var(--ptk-a) !important; color: var(--ptk-ona) !important; }
.pt-kidscreen .pt-sub { color: var(--ptk-sub) !important; opacity: 1 !important; }
.pt-kidscreen .pt-accent { color: var(--ptk-a) !important; }
.pt-kidscreen .pt-bubble { border-color: var(--ptk-a) !important; background: transparent !important; opacity: .35; }
`}</style>;

/** A section with a heading and optional action — the default container (not every section is a card). */
export function Section({ title, sub, action, children, className = "" }: { title?: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`min-w-0 ${className}`}>
    {(title || action) && <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div className="min-w-0">{title && <h2 className="text-lg font-extrabold">{title}</h2>}{sub && <p className="text-[15px]" style={{ color: C.muted }}>{sub}</p>}</div>{action}</div>}
    {children}
  </section>;
}
/** A raised panel for things that are one unit (a chart, a form, a stage). */
export function Panel({ children, className = "", tone, pad = true }: { children: ReactNode; className?: string; tone?: "duck" | "night" | "soft"; pad?: boolean }) {
  // An iOS grouped card: the kit's card colour, rounded, no border or shadow.
  // "night" was the old dark block; it's the kit's plain card now, with its white-on-dark words turned to the kit's own
  // (the owner, Jan 1, 2027: "You didn't change the entire look"; .pt-night in PottyStyles).
  const bg = tone === "duck" ? C.duckSoft : tone === "soft" ? C.ground : C.card;
  return <div className={`rounded-[14px] ${pad ? "p-4" : ""} ${tone === "night" ? "pt-night" : ""} ${className}`} style={{ background: bg }}>{children}</div>;
}
export function Btn2({ children, onClick, kind = "plain", disabled, className = "", title, type = "button", big }: { children: ReactNode; onClick?: () => void; kind?: "duck" | "ink" | "plain" | "soft" | "danger" | "ghost"; disabled?: boolean; className?: string; title?: string; type?: "button" | "submit"; big?: boolean }) {
  // iOS buttons: the accent filled for the main one, tinted or gray for the rest, red text for removing.
  const s: Record<string, { bg: string; fg: string }> = {
    duck: { bg: "var(--a, #FFC83D)", fg: "var(--ona, #1F2544)" }, ink: { bg: "var(--a, #1F2544)", fg: "var(--ona, #fff)" }, plain: { bg: "var(--fill, #fff)", fg: "var(--label, #1F2544)" },
    soft: { bg: "var(--atint, #EEF2F8)", fg: "var(--a, #1F2544)" }, danger: { bg: "var(--fill, #FDECEA)", fg: "var(--red, #B4402E)" }, ghost: { bg: "transparent", fg: "var(--a, #4A5070)" },
  };
  const t = s[kind];
  return <button type={type} title={title} aria-label={title} disabled={disabled} onClick={onClick}
    className={`inline-flex items-center justify-center gap-1.5 font-semibold transition active:opacity-70 disabled:opacity-40 ${big ? "min-h-[50px] rounded-[14px] px-6 text-[17px]" : "min-h-9 rounded-full px-4 text-[15px]"} ${className}`}
    style={{ background: t.bg, color: t.fg }}>{plain(children)}</button>;
}
export const field = "h-11 w-full rounded-[10px] border-0 px-3.5 text-[17px] outline-none";
export const fieldStyle = { background: "var(--fill, #fff)", color: "var(--label, #1F2544)", boxShadow: "none" } as const;
export function Label({ text, children, hint, className = "" }: { text: string; children: ReactNode; hint?: string; className?: string }) {
  return <label className={`block ${className}`}><span className="mb-1.5 block text-[13px] font-normal uppercase tracking-[.02em]" style={{ color: C.muted }}>{text}</span>{children}{hint && <span className="mt-1.5 block text-[13px]" style={{ color: C.muted }}>{hint}</span>}</label>;
}
export function Chip({ on, children, onClick, color = C.ink }: { on?: boolean; children: ReactNode; onClick?: () => void; color?: string }) {
  // An iOS pill: gray, and the accent when picked (a kind's own colour is kept for its dot in the log, not here).
  void color;
  return <button type="button" onClick={onClick} aria-pressed={on} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium transition"
    style={on ? { background: "var(--a, #1F2544)", color: "var(--ona, #fff)" } : { background: "var(--fill, #fff)", color: "var(--label, #4A5070)" }}>{plain(children)}</button>;
}
export function Dot({ color, size = 10 }: { color: string; size?: number }) { return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />; }
export function Meter({ value, max, color = C.ink, className = "" }: { value: number; max: number; color?: string; className?: string }) {
  const p = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return <div className={`h-2 overflow-hidden rounded-full ${className}`} style={{ background: "var(--fill, #E8ECF4)" }}><div className="h-full rounded-full transition-all" style={{ width: `${p * 100}%`, background: color }} /></div>;
}
export function Note({ tone = "info", children }: { tone?: "info" | "warn" | "doctor" | "tip"; children: ReactNode }) {
  const m = { info: ["var(--fill, #EEF2F8)", "var(--label, #4A5070)"], tip: ["var(--atint, #FFF4D1)", "var(--label, #6B5205)"], warn: ["var(--fill, #FFF1E6)", "var(--orange, #9A4A12)"], doctor: ["var(--fill, #FDECEA)", "var(--red, #9F2F1F)"] }[tone];
  return <div className="rounded-[12px] px-4 py-3 text-[15px] leading-relaxed" style={{ background: m[0], color: m[1] }}>{children}</div>;
}
export function Empty2({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  // The iOS empty state: a plain title and a line under it (no emoji).
  void icon;
  return <div className="flex flex-col items-center px-6 py-10 text-center">
    <p className="ph text-[20px] font-semibold">{title}</p><p className="mt-1 max-w-md text-[15px]" style={{ color: C.muted }}>{text}</p>{action && <div className="mt-4">{action}</div>}
  </div>;
}

export function Confetti({ n = 70 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({ i, left: randInt(100), delay: Math.random() * 1.2, dur: 2.4 + Math.random() * 1.8, color: [C.duck, C.pee, C.accident, C.good, C.sleep, "#FF8FB1"][i % 6], size: 7 + randInt(8), round: i % 3 === 0 })), [n]);
  return <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">{bits.map((b) => <span key={b.i} className="absolute top-0" style={{ left: `${b.left}%`, width: b.size, height: b.round ? b.size : b.size * 0.55, borderRadius: b.round ? 999 : 2, background: b.color, animation: `pt-fall ${b.dur}s linear ${b.delay}s infinite` }} />)}</div>;
}

/** The plugin no longer speaks (the owner, Jan 1, 2027: "get rid of the ai voice"). Kept so the guides' buttons
 *  that used to read aloud still work as plain buttons. */
export function say(_text: string, _on?: boolean) { /* no voice */ }
export function hush() { /* no voice */ }
export function notify(title: string, body: string) {
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(title, { body }); } catch { /* none */ }
}
/** Words without the emoji in front ("🏠 Home" → "Home"): the plugin's buttons and pills are plain words, as on the
 *  iPhone. Emoji inside what a family writes (names, notes) are left alone. */
const LEAD_EMOJI = new RegExp("^(?:[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}][\\u{FE0F}\\u{200D}\\p{Extended_Pictographic}\\u{1F3FB}-\\u{1F3FF}]*\\s*)+", "u");
export function stripEmoji(t: string): string { return t.replace(LEAD_EMOJI, ""); }
export function plain(children: ReactNode): ReactNode {
  if (typeof children === "string") return stripEmoji(children);
  if (Array.isArray(children)) { let first = true; return children.map((c) => { if (first && typeof c === "string") { first = false; const t = stripEmoji(c); return t; } if (c !== null && c !== false && c !== undefined && c !== "") first = false; return c; }); }
  return children;
}
export const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
