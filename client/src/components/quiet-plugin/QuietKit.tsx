// The pieces the plugins in Todo Super App's new look are built from (qp.css): a page head, underlined tabs, buttons,
// chips, cards, rows, checks, fields, sheets, rings and bars. Plain React, no state of their own beyond what each
// piece needs, so every plugin (Accountability, Chores, Sleep Score, Arise Local, Arise Design) looks the same.
import { NativeSheet } from "@/components/NativeSheet";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import "./qp.css";
import { lum, qpSurfaces, rgbOf, type RGB } from "./qpSurfaces";

export function QpPage({ children, className = "", testId, style }: { children: ReactNode; className?: string; testId?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ key: string; style: CSSProperties | null }>({ key: "", style: null });
  // What the page behind the plugin is, looked at again whenever the hub's look, theme or night mode changes.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => {
      let page: RGB | null = null;
      for (let n = el.parentElement; n && !page; n = n.parentElement) page = rgbOf(getComputedStyle(n).backgroundColor);
      const nightCss = lum(rgbOf(getComputedStyle(el).color) ?? [0, 0, 0]) > 150 && !el.style.getPropertyValue("--q-text");
      const key = `${page?.join(",") ?? ""}/${nightCss}`;
      setFit((f) => (f.key === key ? f : { key, style: qpSurfaces(page, nightCss) }));
    };
    look();
    const hub = el.closest("[data-phone-look], [data-quiet-page], [data-hub-theme]") || document.documentElement;
    const watch = new MutationObserver(look);
    watch.observe(hub, { attributes: true, attributeFilter: ["class", "style", "data-phone-look", "data-phone-night", "data-quiet-look", "data-quiet-night"] });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-hub-theme", "data-hub-night"] });
    return () => watch.disconnect();
  }, []);
  return <div ref={ref} className={`qp ${className}`} data-testid={testId} style={fit.style || style ? { ...fit.style, ...style } : undefined}>{children}</div>;
}

export function QpHead({ trail, title, sub, actions }: { trail?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return <header className="qp-head">
    <div className="qp-head-main">{trail && <p className="qp-trail">{trail}</p>}<h1 className="qp-title">{title}</h1>{sub && <p className="qp-sub">{sub}</p>}</div>
    {actions && <div className="qp-actions">{actions}</div>}
  </header>;
}

export function QpTabs<T extends string>({ value, tabs, onChange, label = "Pages" }: { value: T; tabs: { id: T; label: ReactNode; count?: number; testId?: string }[]; onChange: (id: T) => void; label?: string }) {
  return <div className="qp-tabs" role="tablist" aria-label={label}>
    {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className="qp-tab" onClick={() => onChange(t.id)} data-testid={t.testId}>{t.label}{t.count ? <span className="qp-count">{t.count}</span> : null}</button>)}
  </div>;
}

type BtnKind = "main" | "accent" | "plain" | "danger" | "";
export function QpButton({ children, onClick, kind = "", big, wide, disabled, type = "button", testId, label, title }: { children: ReactNode; onClick?: () => void; kind?: BtnKind; big?: boolean; wide?: boolean; disabled?: boolean; type?: "button" | "submit"; testId?: string; label?: string; title?: string }) {
  return <button type={type} onClick={onClick} disabled={disabled} aria-label={label} title={title} data-testid={testId}
    className={`qp-btn ${kind ? `is-${kind}` : ""} ${big ? "is-big" : ""} ${wide ? "is-wide" : ""}`}>{children}</button>;
}
export function QpIconButton({ children, onClick, label, testId }: { children: ReactNode; onClick: () => void; label: string; testId?: string }) {
  return <button type="button" className="qp-icon-btn" onClick={onClick} aria-label={label} title={label} data-testid={testId}>{children}</button>;
}

export function QpChips<T extends string | number>({ value, options, onChange, scroll, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; scroll?: boolean; label?: string }) {
  return <div className={`qp-chips ${scroll ? "is-scroll" : ""}`} role="group" aria-label={label}>
    {options.map(([v, text]) => <button key={String(v)} type="button" className="qp-chip" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
  </div>;
}

export function QpSection({ title, end, children, testId }: { title?: ReactNode; end?: ReactNode; children: ReactNode; testId?: string }) {
  return <section className="qp-section" data-testid={testId}>{(title || end) && <p className="qp-label">{title}<span className="qp-grow" />{end}</p>}{children}</section>;
}

export function QpCard({ children, raised, tight, className = "", testId, style }: { children: ReactNode; raised?: boolean; tight?: boolean; className?: string; testId?: string; style?: CSSProperties }) {
  return <div className={`qp-card ${raised ? "is-raised" : ""} ${tight ? "is-tight" : ""} ${className}`} data-testid={testId} style={style}>{children}</div>;
}

export function QpRow({ title, sub, start, end, done, onClick, testId, tags }: { title: ReactNode; sub?: ReactNode; start?: ReactNode; end?: ReactNode; done?: boolean; onClick?: () => void; testId?: string; tags?: ReactNode }) {
  const body = <>
    {start}
    <span className="qp-row-main"><span className={`qp-row-title ${done ? "is-done" : ""}`}>{title}</span>{sub && <span className="qp-row-sub">{sub}</span>}{tags && <span className="qp-tags">{tags}</span>}</span>
    {end !== undefined && <span className="qp-row-end">{end}</span>}
  </>;
  // A row with a check (or other button) at the start can't itself be a button.
  return onClick && !start ? <button type="button" className="qp-row" onClick={onClick} data-testid={testId}>{body}</button>
    : <div className={`qp-row ${onClick ? "is-hover" : ""}`} data-testid={testId} onClick={onClick ? (e) => { if (!(e.target as HTMLElement).closest("button,a,input,label")) onClick(); } : undefined}>{body}</div>;
}

export function QpTag({ children, tone = "" }: { children: ReactNode; tone?: "" | "ok" | "warn" | "bad" | "accent" }) {
  return <span className={`qp-tag ${tone ? `is-${tone}` : ""}`}>{children}</span>;
}

export function QpStat({ label, value, note, testId }: { label: ReactNode; value: ReactNode; note?: ReactNode; testId?: string }) {
  return <div className="qp-stat" data-testid={testId}><span className="qp-stat-label">{label}</span><span className="qp-stat-value">{value}</span>{note && <span className="qp-stat-note">{note}</span>}</div>;
}

export function QpBar({ value, tone = "", label }: { value: number; tone?: "" | "ok" | "warn" | "bad" | "accent"; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return <div className={`qp-bar ${tone ? `is-${tone}` : ""}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: `${pct}%` }} /></div>;
}

export function QpCheck({ on, onClick, label, round, big, testId }: { on: boolean; onClick: () => void; label: string; round?: boolean; big?: boolean; testId?: string }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={onClick} data-testid={testId}
    className={`qp-check ${round ? "is-round" : ""} ${big ? "is-big" : ""} ${on ? "is-on" : ""}`}><Check size={big ? 17 : 14} strokeWidth={3} /></button>;
}

export function QpSwitch({ on, onChange, label, testId }: { on: boolean; onChange: (v: boolean) => void; label: string; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="qp-switch" onClick={() => onChange(!on)} data-testid={testId} />;
}

export function QpField({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label className="qp-form-row"><span>{label}</span>{children}</label>;
}

export function QpEmpty({ title, children, action }: { title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return <div className="qp-empty">{title && <b>{title}</b>}{children}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>;
}

export function QpSheet({ title, onClose, children, wide, testId }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; testId?: string }) {
  // The iPhone's own sheet (components/NativeSheet.tsx), the same everywhere (Dec 25, 2026); "qp" keeps its colours.
  return <NativeSheet title={title} label={typeof title === "string" ? title : undefined} onClose={onClose} doneLabel="" legacy inPlace wide={wide} testId={testId} zClass="z-[520]"><div className="qp" style={{ background: "transparent", padding: 0, borderRadius: 0 }}>{children}</div></NativeSheet>;
}

/** "3/5" in a thin ring. */
export function QpRing({ value, total, size = 56, color = "var(--q-strong)", text }: { value: number; total: number; size?: number; color?: string; text?: string }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, pct = total ? Math.min(1, value / total) : 0;
  return <svg className="qp-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={text ?? `${value} of ${total}`}>
    <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--q-sunk)" strokeWidth={4} fill="none" />
    <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .5s ease" }} />
    <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size * 0.24} fontWeight={600} fill="var(--q-strong)">{text ?? (total ? `${value}/${total}` : "–")}</text>
  </svg>;
}

const AVATAR = ["#2383e2", "#448361", "#cb912f", "#d44c47", "#9065b0", "#337ea9", "#c14c8a", "#787774"];
export const qpColor = (i: number) => AVATAR[Math.abs(i) % AVATAR.length];
export function QpAvatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  return <span className="qp-avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden>{(name || "?").trim().charAt(0).toUpperCase()}</span>;
}

/** Seven bars, oldest first: each a share from 0 to 1; the last one is today. */
export function QpWeek({ days, label }: { days: { label: string; value: number; today?: boolean }[]; label: string }) {
  return <div className="qp-week" role="img" aria-label={label}>
    {days.map((d, i) => <div key={i} className={d.today ? "is-today" : ""}><i><b style={{ height: `${Math.round(Math.max(0, Math.min(1, d.value)) * 100)}%` }} /></i><span>{d.label}</span></div>)}
  </div>;
}
