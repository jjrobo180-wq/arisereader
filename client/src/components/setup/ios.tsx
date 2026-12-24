// The pieces Todo Super App's first run is built from (the owner approved "prototype 2", Dec 24, 2026: Apple-style
// screens, "Apple quality, perfection"). One look everywhere it shows: welcome and sign-up (pages/NativeSignIn.tsx),
// setup (components/DuoSetup.tsx), the tour (components/AppWalkthrough.tsx), the Unlimited screen
// (components/UnlimitedScreen.tsx) and the plugin-limit sheet (hub-pieces/TodoPlan.tsx).
//  - SF system font, black text, secondary #6e6e73, grouped background #f2f2f7, hairline separators.
//  - The accent is the app icon's purple (#6d3df5); buttons are 50px tall, 14px corners, 17px semibold, Title Case.
//  - Every tap can be felt (lib/haptics.ts): the screens use tapFeel, Continue is "medium", finishing is "success".
import type { CSSProperties, ReactNode } from "react";

export const IOS = {
  font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif",
  accent: "#6d3df5",
  accentDown: "#5a2de0",
  soft: "#6e6e73",
  grouped: "#f2f2f7",
  sep: "inset 0 -0.5px 0 rgba(60,60,67,.22)",
  icon: "/app-icons/todo-1024.png",
} as const;

/** Day mode, whatever the hub looks like (pop-ups read these variables). */
export const IOS_PAGE: CSSProperties = {
  fontFamily: IOS.font, colorScheme: "light", color: "#000000", WebkitFontSmoothing: "antialiased",
  ["--an-card" as string]: "#ffffff", ["--an-ink" as string]: "#000000", ["--an-bg" as string]: "#ffffff", ["--an-accent" as string]: IOS.accent,
} as CSSProperties;

/** The motion every first-run screen shares: things rise in, ticks pop, the check draws itself. Nothing moves for
 *  people who ask their iPhone for less motion. */
export const IOS_CSS = `
@keyframes ios-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes ios-rise{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
@keyframes ios-drop{from{opacity:0;transform:translateY(-14px) scale(.98)}to{opacity:1;transform:none}}
@keyframes ios-tick{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.15);opacity:1}100%{transform:none}}
@keyframes ios-pop{0%{transform:scale(.5);opacity:0}65%{transform:scale(1.08);opacity:1}100%{transform:none}}
@keyframes ios-draw{from{stroke-dashoffset:26}to{stroke-dashoffset:0}}
@keyframes ios-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes ios-fade{from{opacity:0}to{opacity:1}}
.ios-in{animation:ios-in .7s cubic-bezier(.2,.8,.2,1) both}
.ios-rise{animation:ios-rise .9s cubic-bezier(.2,.8,.2,1) both}
.ios-drop{animation:ios-drop .6s cubic-bezier(.2,.8,.2,1) both}
.ios-tick{animation:ios-tick .3s cubic-bezier(.32,.72,0,1) both}
.ios-pop{animation:ios-pop .55s cubic-bezier(.32,.72,0,1) both}
.ios-draw{stroke-dasharray:26;animation:ios-draw .45s .3s cubic-bezier(.32,.72,0,1) both}
.ios-sheet{animation:ios-sheet .5s cubic-bezier(.32,.72,0,1) both}
.ios-fade{animation:ios-fade .3s ease both}
.ios-press{transition:transform .18s cubic-bezier(.32,.72,0,1),opacity .18s,background-color .2s}
.ios-press:active{transform:scale(.97);opacity:.85}
.ios-row{transition:background-color .15s}
.ios-row:active{background-color:#e5e5ea}
.ios-sw{transition:background-color .25s ease}
.ios-knob{transition:transform .3s cubic-bezier(.32,.72,0,1)}
.duo-scroll{scrollbar-width:none}.duo-scroll::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion:reduce){.ios-in,.ios-rise,.ios-drop,.ios-tick,.ios-pop,.ios-draw,.ios-sheet,.ios-fade{animation:none}}
`;

/** The purple Continue at the thumb (or a gray, still one when there's nothing to continue with yet). */
export function IosButton({ children, onClick, off = false, busy = false, haptic = "medium", testId, kind = "accent", className = "", label }: {
  children: ReactNode; onClick: () => void;
  /** Can't be used yet: it looks gray and a tap gives a warning (it still gets the tap, so it can be felt). */ off?: boolean;
  busy?: boolean; haptic?: "medium" | "success" | "light" | "none"; testId?: string;
  kind?: "accent" | "black" | "gray"; className?: string; label?: string;
}) {
  const bg = off ? "#e5e5ea" : kind === "black" ? "#000000" : kind === "gray" ? IOS.grouped : IOS.accent;
  const ink = off ? "#8e8e93" : kind === "gray" ? "#000000" : "#ffffff";
  return <button type="button" onClick={() => { if (!off && !busy) onClick(); }} aria-disabled={off || busy || undefined} aria-label={label} data-haptic={haptic} data-testid={testId}
    className={`ios-press flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] text-[17px] font-semibold tracking-[-.01em] ${className}`} style={{ background: bg, color: ink }}>
    {busy ? <Spinner /> : children}
  </button>;
}

/** The plain purple text button under the main one ("Not Now", "Edit Routine"). */
export function IosTextButton({ children, onClick, testId, haptic = "light" }: { children: ReactNode; onClick: () => void; testId?: string; haptic?: "light" | "none" }) {
  return <button type="button" onClick={onClick} data-haptic={haptic} data-testid={testId} className="ios-press flex h-11 w-full items-center justify-center text-[17px]" style={{ color: IOS.accent }}>{children}</button>;
}

export function Spinner({ light = true }: { light?: boolean }) {
  return <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke={light ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.15)"} strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke={light ? "#fff" : IOS.accent} strokeWidth="3" strokeLinecap="round" /></svg>;
}

/** The back chevron, top left, in the accent colour. Without onBack the row keeps its height (screens line up). */
export function IosNav({ onBack, right }: { onBack?: () => void; right?: ReactNode }) {
  return <div className="flex h-11 shrink-0 items-center justify-between px-2">
    {onBack ? <button type="button" onClick={onBack} aria-label="Back" data-haptic="light" data-testid="setup-back" className="ios-press grid h-11 w-11 place-items-center" style={{ color: IOS.accent }}>
      <svg width="13" height="22" viewBox="0 0 13 22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 2L2 11l9 9" /></svg>
    </button> : <span className="h-11 w-11" />}
    {right}
  </div>;
}

/** A screen's big centred title and its one grey line. */
export function IosTitle({ title, sub, size = 30, className = "" }: { title: ReactNode; sub?: ReactNode; size?: number; className?: string }) {
  return <div className={`text-center ${className}`}>
    <h1 className="m-0 font-bold leading-[1.2] tracking-[-.015em] [text-wrap:balance]" style={{ fontSize: size }}>{title}</h1>
    {sub && <p className="mx-auto mt-2 max-w-[20rem] text-[17px] leading-[1.4] [text-wrap:balance]" style={{ color: IOS.soft }}>{sub}</p>}
  </div>;
}

/** A small coloured tile with a white symbol, like iPhone Settings' rows. */
export function SymbolTile({ tint, path, size = 30, glyph = 18, edge, fill = "none", stroke = "#ffffff" }: { tint: string; path: string; size?: number; glyph?: number; edge?: string; fill?: string; stroke?: string }) {
  return <span aria-hidden="true" className="grid shrink-0 place-items-center" style={{ width: size, height: size, borderRadius: size * 0.27, background: tint, boxShadow: edge }}>
    <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
  </span>;
}

/** iPhone's switch: green when on, the knob springs across. */
export function IosSwitch({ on, onClick, label, testId, busy }: { on: boolean; onClick: () => void; label: string; testId?: string; busy?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} data-testid={testId} data-haptic={on ? "light" : "medium"}
    className="ios-sw flex h-[31px] w-[51px] shrink-0 rounded-[16px] p-[2px]" style={{ background: on ? "#34c759" : "#e9e9eb", opacity: busy ? 0.6 : 1 }}>
    <span className="ios-knob h-[27px] w-[27px] rounded-[14px] bg-white" style={{ boxShadow: "0 3px 8px rgba(0,0,0,.15), 0 0 0 0.5px rgba(0,0,0,.04)", transform: on ? "translateX(20px)" : "none" }} />
  </button>;
}

/** The small round close button (top right of a sheet or a full-screen offer). */
export function IosClose({ onClick, testId, className = "" }: { onClick: () => void; testId?: string; className?: string }) {
  return <button type="button" onClick={onClick} aria-label="Close" data-haptic="light" data-testid={testId} className={`ios-press grid h-[30px] w-[30px] place-items-center rounded-[15px] ${className}`} style={{ background: "rgba(118,118,128,.16)", color: "#3c3c43" }}>
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
  </button>;
}

/** The purple checkmark a picked row gets. */
export const Tick = ({ size = 18, color = IOS.accent }: { size?: number; color?: string }) =>
  <svg className="ios-tick shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L20 7" /></svg>;

/** A soft tint of a colour on white (for a plugin card's picture). */
export function softTint(hex: string, amount = 0.12): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#f1edfd";
  const v = parseInt(m[1], 16), mix = (c: number) => Math.round(255 - (255 - c) * amount);
  return `rgb(${mix((v >> 16) & 255)}, ${mix((v >> 8) & 255)}, ${mix(v & 255)})`;
}

/** "07:30" → "7:30 AM". */
export function clock(t: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || "");
  if (!m) return t;
  const h = Number(m[1]) % 24;
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
