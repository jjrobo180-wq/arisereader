// The iOS kit: the parts the owner's picked plugin layouts are built from (the canvas "Plugin prototypes: 5 layouts
// each", Dec 31, 2026: "apple QUALITY (NOT THEMED) but minimalistic"). Each plugin passes its own accent; the page
// follows the hub's day and night. The hub's own banner and menu stay around it, so a plugin's sections are tabs under
// its title and its main action floats just above the menu (IosFloat), as on the canvas.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { lum, rgbOf } from "@/components/quiet-plugin/qpSurfaces";
import "./ios.css";

/** Is the hub around this element in night mode? */
function nightAround(el: HTMLElement): boolean {
  if (el.closest("[data-phone-night], .todo-night, .hub-night") || document.documentElement.getAttribute("data-hub-night") === "1") return true;
  for (let n = el.parentElement; n; n = n.parentElement) {
    const bg = rgbOf(getComputedStyle(n).backgroundColor);
    if (bg) return lum(bg) < 60;
  }
  return false;
}

export type Accent = { day: string; night: string; onDay?: string; onNight?: string };

export function IosPage({ accent, children, testId, className = "", style }: { accent: Accent; children: ReactNode; testId?: string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [night, setNight] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => setNight(nightAround(el));
    look();
    const hub = el.closest("[data-phone-look], [data-quiet-page], [data-hub-theme]") || document.documentElement;
    const watch = new MutationObserver(look);
    watch.observe(hub, { attributes: true, attributeFilter: ["class", "style", "data-phone-look", "data-phone-night", "data-quiet-night"] });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-hub-theme", "data-hub-night"] });
    return () => watch.disconnect();
  }, []);
  const vars = { "--ios-a-day": accent.day, "--ios-a-night": accent.night, "--ios-ona-day": accent.onDay ?? "#ffffff", "--ios-ona-night": accent.onNight ?? "#ffffff", ...style } as CSSProperties;
  return <div ref={ref} className={`ios ${night ? "is-night" : ""} ${className}`} style={vars} data-testid={testId} data-cg-skip="">{children}</div>;
}

export function IosLarge({ title, sub, actions, long }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; long?: boolean }) {
  return <header className={`ios-large ${long ? "is-long" : ""}`}><div style={{ minWidth: 0 }}><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className="ios-actions">{actions}</div>}</header>;
}

export function IosCircle({ label, onClick, children, testId }: { label: string; onClick?: () => void; children: ReactNode; testId?: string }) {
  return <button type="button" className="ios-circle" onClick={onClick} aria-label={label} title={label} data-testid={testId}>{children}</button>;
}

export function IosNav({ title, left, onLeft, back, right }: { title: ReactNode; left?: ReactNode; onLeft?: () => void; back?: boolean; right?: ReactNode }) {
  return <div className="ios-nav">
    <div className="ios-nav-left">{left && <button type="button" onClick={onLeft} style={{ display: "flex", alignItems: "center", color: "var(--a)" }}>{back && <ChevronLeft size={24} strokeWidth={2.4} />}{left}</button>}</div>
    <div className="ios-nav-title">{title}</div>
    <div className="ios-nav-right">{right}</div>
  </div>;
}

export function IosTabs<T extends string>({ value, tabs, onChange, label }: { value: T; tabs: { id: T; label: ReactNode; testId?: string }[]; onChange: (id: T) => void; label: string }) {
  return <div className="ios-tabs" role="tablist" aria-label={label}>
    {tabs.map((t) => <button key={t.id} type="button" role="tab" className="ios-tab" aria-selected={t.id === value} onClick={() => onChange(t.id)} data-testid={t.testId}>{t.label}</button>)}
  </div>;
}

export function IosSeg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return <div className="ios-seg" role="group" aria-label={label}>
    {options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}
  </div>;
}

export function IosChips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return <div className="ios-chips" role="group" aria-label={label}>
    {options.map(([v, t]) => <button key={v} type="button" className="ios-pill" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}
  </div>;
}

export function IosHeader({ children, action, onAction }: { children: ReactNode; action?: ReactNode; onAction?: () => void }) {
  return <div className="ios-header"><span>{children}</span>{action && <button type="button" onClick={onAction}>{action}</button>}</div>;
}

export function IosSection({ title, action, onAction }: { title: ReactNode; action?: ReactNode; onAction?: () => void }) {
  return <div className="ios-section"><h2>{title}</h2>{action && <button type="button" onClick={onAction}>{action}</button>}</div>;
}

export function IosGroup({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className="ios-group" style={style}>{children}</div>;
}

export function IosRow({ title, sub, end, lead, onClick, chev = !!onClick, testId, height, wrap }: {
  title: ReactNode; sub?: ReactNode; end?: ReactNode; lead?: ReactNode; onClick?: () => void; chev?: boolean; testId?: string; height?: number;
  /** The second line may run to more lines instead of being cut off. */ wrap?: boolean;
}) {
  const body = <>
    {lead && <span style={{ display: "flex", flex: "none" }}>{lead}</span>}
    <span className="ios-row-body" style={height ? { minHeight: height } : undefined}>
      <span className="ios-row-text"><span className="ios-row-title" style={{ display: "block" }}>{title}</span>{sub && <span className="ios-row-sub" style={{ display: "block" }}>{sub}</span>}</span>
      {end !== undefined && <span className="ios-row-end">{end}</span>}
      {chev && <ChevronRight size={15} strokeWidth={2.6} className="ios-chev" />}
    </span>
  </>;
  return onClick
    ? <button type="button" className={`ios-row ${sub ? "has-sub" : ""} ${wrap ? "is-wrap" : ""}`} onClick={onClick} data-testid={testId}>{body}</button>
    : <div className={`ios-row ${sub ? "has-sub" : ""} ${wrap ? "is-wrap" : ""}`} data-testid={testId}>{body}</div>;
}

export function IosTile({ color, size = 29, radius, children }: { color: string; size?: number; radius?: number; children: ReactNode }) {
  return <span className="ios-tile" style={{ width: size, height: size, borderRadius: radius ?? size * .24, background: color }}>{children}</span>;
}

export function IosAvatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return <span className="ios-avatar" style={{ width: size, height: size, background: color, fontSize: size * .4 }} aria-hidden>{(name.trim()[0] || "?").toUpperCase()}</span>;
}

export function IosCard({ children, tight, style, testId, onClick }: { children: ReactNode; tight?: boolean; style?: CSSProperties; testId?: string; onClick?: () => void }) {
  return onClick
    ? <button type="button" className={`ios-card ${tight ? "is-tight" : ""}`} style={{ textAlign: "left", width: "100%", ...style }} onClick={onClick} data-testid={testId}>{children}</button>
    : <div className={`ios-card ${tight ? "is-tight" : ""}`} style={style} data-testid={testId}>{children}</div>;
}

export function IosStat({ label, value, unit, size = 34, color, testId }: { label?: ReactNode; value: ReactNode; unit?: ReactNode; size?: number; color?: string; testId?: string }) {
  return <div data-testid={testId}>{label && <div className="ios-stat-label">{label}</div>}<div className="ios-stat" style={{ fontSize: size, color }}>{value}{unit && <small>{unit}</small>}</div></div>;
}

export function IosMeter({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
  const p = Math.max(0, Math.min(1, value || 0));
  return <div className="ios-meter" style={{ height, borderRadius: height / 2 }} role="meter" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
    <span style={{ width: `${p * 100}%`, background: color }} /></div>;
}

export function IosRing({ value, size = 120, stroke = 12, color = "var(--a)", track = "var(--fill)", children, label }: {
  value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode; label?: string;
}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, value || 0));
  return <div style={{ position: "relative", width: size, height: size, flex: "none" }} role={label ? "img" : undefined} aria-label={label}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />}
    </svg>
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{children}</div>
  </div>;
}

export function IosBars({ values, labels, height = 110, hi, goal, gap = 8, label }: { values: number[]; labels?: string[]; height?: number; hi?: number; goal?: number; gap?: number; label?: string }) {
  const mx = Math.max(1, ...values, goal || 0);
  return <div className="ios-bars" style={{ gap }} role="img" aria-label={label}>
    {goal ? <span className="ios-goal" style={{ bottom: Math.round(goal / mx * (height - 4)) + (labels ? 18 : 0) }} /> : null}
    {values.map((v, i) => <div key={i} className="ios-bar">
      <div className="ios-bar-track" style={{ height }}><div className={`ios-bar-fill ${hi === undefined || hi === i ? "is-hi" : ""}`} style={{ height: Math.max(3, Math.round(v / mx * (height - 4))) }} /></div>
      {labels && <span className="ios-bar-label">{labels[i]}</span>}
    </div>)}
  </div>;
}

export function IosLine({ values, width = 326, height = 90, label }: { values: number[]; width?: number; height?: number; label?: string }) {
  if (values.length < 2) return null;
  const mn = Math.min(...values), mx = Math.max(...values), sp = mx - mn || 1;
  const pts = values.map((v, i) => [i * width / (values.length - 1), height - 6 - (v - mn) / sp * (height - 12)]);
  const d = "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
  const [lx, ly] = pts[pts.length - 1];
  return <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={label} style={{ display: "block", overflow: "visible" }}>
    <path d={`${d} L${width} ${height} L0 ${height} Z`} fill="var(--a)" opacity=".12" />
    <path d={d} fill="none" stroke="var(--a)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    <circle cx={lx} cy={ly} r="4.5" fill="var(--a)" stroke="var(--card)" strokeWidth="2" />
  </svg>;
}

export function IosButton({ children, onClick, kind = "fill", disabled, testId, style }: { children: ReactNode; onClick?: () => void; kind?: "fill" | "tint" | "gray"; disabled?: boolean; testId?: string; style?: CSSProperties }) {
  return <button type="button" className={`ios-btn ${kind !== "fill" ? `is-${kind}` : ""}`} onClick={onClick} disabled={disabled} data-testid={testId} style={style}>{children}</button>;
}

export function IosPill({ children, onClick, kind = "gray", testId, label }: { children: ReactNode; onClick?: () => void; kind?: "gray" | "tint" | "fill"; testId?: string; label?: string }) {
  return <button type="button" className={`ios-pill ${kind !== "gray" ? `is-${kind}` : ""}`} onClick={onClick} data-testid={testId} aria-label={label}>{children}</button>;
}

export function IosCheck({ on, onClick, label, size = 24 }: { on: boolean; onClick?: () => void; label: string; size?: number }) {
  return <button type="button" className={`ios-check ${on ? "is-on" : ""}`} style={{ width: size, height: size }} onClick={onClick} aria-pressed={on} aria-label={label}>
    {on && <svg width={size * .6} height={size * .6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>}
  </button>;
}

/** The iOS switch, green when on. */
export function IosSwitch({ on, onChange, label, disabled, testId }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`ios-switch ${on ? "is-on" : ""}`} onClick={() => onChange(!on)} data-testid={testId}><span /></button>;
}

/** A hero with a sheet pulled up over its foot (Find My's layout). */
export function IosHero({ height, children, style }: { height: number; children: ReactNode; style?: CSSProperties }) {
  return <div className="ios-hero" style={{ height, ...style }}>{children}</div>;
}
export function IosSheet({ children, testId }: { children: ReactNode; testId?: string }) {
  return <section className="ios-sheet" data-testid={testId}><div className="ios-grabber" aria-hidden />{children}</section>;
}

/** The plugin's main action, floating just above the hub's menu. */
export function IosFloat({ children, onClick, testId }: { children: ReactNode; onClick: () => void; testId?: string }) {
  return <div className="ios-float"><button type="button" onClick={onClick} data-testid={testId}>{children}</button></div>;
}
export function IosFab({ children, onClick, label, testId }: { children: ReactNode; onClick: () => void; label: string; testId?: string }) {
  return <button type="button" className="ios-fab" onClick={onClick} aria-label={label} title={label} data-testid={testId}>{children}</button>;
}

export function IosEmpty({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return <div className="ios-empty"><b>{title}</b>{children}{action && <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>{action}</div>}</div>;
}
