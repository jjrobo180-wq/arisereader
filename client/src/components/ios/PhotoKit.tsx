// The photo-first look's parts (photo.css; the owner's picks, Jan 1, 2027: Running A, Food Diary A, Mobility A, in the
// Recipes plugin's style). A plugin's page is an IosPage with className "ph" and calls usePhotoLook(), so every sheet
// and page it opens (Add food, a routine, the trail map) takes the same look. The pictures are drawn (a trail, a
// plate, a stretch), each in a soft palette picked by its name, so every card has one.
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Search } from "lucide-react";
import "./photo.css";

/** While a photo-first plugin is open, the pages and sheets it opens take its look (html[data-ph-look]). */
export function usePhotoLook() {
  useEffect(() => {
    const el = document.documentElement;
    const n = Number(el.dataset.phLook || 0) + 1;
    el.dataset.phLook = String(n);
    return () => { const m = Number(el.dataset.phLook || 1) - 1; if (m > 0) el.dataset.phLook = String(m); else delete el.dataset.phLook; };
  }, []);
}

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** The Recipes plugin's soft tints, and a deeper ink for each. */
export const TINTS: [string, string][] = [["#fbecdd", "#8a4b14"], ["#e7f3f8", "#1f5d79"], ["#edf3ec", "#2f6b3f"], ["#fbf3db", "#8a6a14"], ["#f6f3f9", "#5b3f87"], ["#fdebec", "#a33a3f"], ["#eeeae4", "#5a4e3c"], ["#e3eeeb", "#2f5f57"]];
export const tintOf = (s: string) => TINTS[hash(s) % TINTS.length];

const SCENES = [
  { sky: "#d8eef2", far: "#9cc3bf", near: "#5e8f73" }, { sky: "#f4e5cf", far: "#d2b48c", near: "#8d7a4f" },
  { sky: "#e3e6f4", far: "#a4abcf", near: "#5b6796" }, { sky: "#cfe3ef", far: "#8fa9b8", near: "#5f7f6a" },
  { sky: "#f3e3e6", far: "#d3a9b1", near: "#8a5a66" }, { sky: "#e9efdc", far: "#b5c79a", near: "#6e8a4c" },
];
/** A trail: hills, a path and the sun. `big` for a hero. */
export function TrailArt({ name, big }: { name: string; big?: boolean }) {
  const c = SCENES[hash(name) % SCENES.length];
  if (!big) return <svg viewBox="0 0 158 119" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="158" height="119" fill={c.sky} /><path d="M0 70 L40 38 L70 60 L110 26 L158 66 L158 119 L0 119 Z" fill={c.far} /><path d="M0 92 L50 66 L100 88 L158 72 L158 119 L0 119 Z" fill={c.near} /></svg>;
  return <svg viewBox="0 0 354 212" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="354" height="212" fill={c.sky} /><circle cx="270" cy="52" r="22" fill="#fff4d6" />
    <path d="M0 130 L60 70 L110 112 L170 46 L240 118 L300 76 L354 120 L354 212 L0 212 Z" fill={c.far} />
    <path d="M0 150 L80 104 L150 140 L220 96 L290 140 L354 118 L354 212 L0 212 Z" fill={c.near} />
    <path d="M0 176 L354 150 L354 212 L0 212 Z" fill={c.near} opacity=".75" />
    <path d="M150 212 C170 190 200 178 240 170" stroke="#e8d9b5" strokeWidth="7" fill="none" strokeLinecap="round" />
  </svg>;
}

const FOODS = [["#e0a95a", "#a5582f", "#d94b4b"], ["#e9c46a", "#6a994e", "#bc4749"], ["#f4f1de", "#c1121f", "#5a189a"], ["#f4a261", "#f1faee", "#2a9d8f"], ["#d9a05b", "#6a994e", "#e76f51"]];
/** A plate of food from above. `big` for a hero. */
export function PlateArt({ name, big }: { name: string; big?: boolean }) {
  const [a, b, c] = FOODS[hash(name) % FOODS.length];
  const [bg] = tintOf(name);
  if (!big) return <svg viewBox="0 0 158 119" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="158" height="119" fill={bg} /><circle cx="79" cy="60" r="44" fill="#ffffff" /><circle cx="66" cy="52" r="16" fill={a} /><circle cx="92" cy="66" r="14" fill={b} /><circle cx="84" cy="44" r="9" fill={c} /></svg>;
  return <svg viewBox="0 0 354 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="354" height="220" fill="#efe3cf" /><circle cx="232" cy="92" r="92" fill="#ffffff" /><circle cx="232" cy="92" r="74" fill="#f7f4ee" />
    <ellipse cx="212" cy="82" rx="44" ry="30" fill={a} /><ellipse cx="212" cy="76" rx="38" ry="22" fill={a} opacity=".8" />
    <rect x="236" y="96" width="62" height="16" rx="8" fill={b} transform="rotate(-18 267 104)" />
    <circle cx="268" cy="62" r="9" fill={c} /><circle cx="282" cy="74" r="8" fill="#5d7bd6" /><circle cx="262" cy="50" r="6" fill="#5d7bd6" />
  </svg>;
}

const POSES: Record<string, { body: string; hx: number; hy: number }> = {
  reach: { body: "M80 100 L79 62 M79 62 L62 30 M79 62 L98 28 M80 100 L66 116 M80 100 L94 116", hx: 79, hy: 46 },
  fold: { body: "M60 104 L70 64 M70 64 L104 76 M104 76 L112 104 M70 64 L92 100", hx: 110, hy: 82 },
  lunge: { body: "M78 74 L80 40 M78 74 L54 104 M78 74 L110 88 L112 106 M80 40 L64 60", hx: 81, hy: 26 },
  sit: { body: "M50 104 L108 104 M66 104 L70 64 M70 64 L48 86 M70 64 L94 84", hx: 70, hy: 46 },
};
/** Someone stretching. Uses a real photograph when `src` is given (falling back to the soft tinted pose). */
export function StretchArt({ name, pose = "reach", big, src, pos }: { name: string; pose?: keyof typeof POSES; big?: boolean; src?: string; pos?: string }) {
  const [bg, ink] = tintOf(name);
  const p = POSES[pose] ?? POSES.reach;
  if (src) return <img src={src} alt="" loading={big ? "eager" : "lazy"} decoding="async" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: pos || "50% 35%", display: "block", background: bg }} />;
  if (!big) return <svg viewBox="0 0 158 119" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="158" height="119" fill={bg} /><g fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"><path d={p.body} /></g><circle cx={p.hx} cy={p.hy} r="9" fill={ink} /></svg>;
  return <svg viewBox="0 0 354 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="354" height="230" fill="#e3eeeb" />
    <rect x="40" y="150" width="200" height="10" rx="5" fill="#b9cbc6" /><rect x="60" y="160" width="8" height="70" fill="#b9cbc6" /><rect x="212" y="160" width="8" height="70" fill="#b9cbc6" />
    <g fill="none" stroke="#2f5f57" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"><path d="M272 150 L268 92" /><path d="M268 92 L240 48 M268 92 L300 44" /><path d="M272 150 L252 196 M272 150 L296 198" /></g>
    <circle cx="268" cy="70" r="15" fill="#2f5f57" />
  </svg>;
}

export function PhSearch({ value, onChange, placeholder, label, testId, onFocus }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; testId?: string; onFocus?: () => void }) {
  return <label className="ph-search"><Search size={16} aria-hidden="true" /><input value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} placeholder={placeholder} aria-label={label} data-testid={testId} /></label>;
}
export function PhChips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div className="ph-chips" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" className="ph-chip" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
/** The big picture card with its words on a dark fade (Recipes' recipe of the day). */
export function PhHero({ art, kicker, title, line, height = 212, big, onClick, testId, label }: { art: ReactNode; kicker: string; title: ReactNode; line?: ReactNode; height?: number; big?: boolean; onClick?: () => void; testId?: string; label?: string }) {
  const body = <>{art}<span className="ph-hero-text"><small>{kicker}</small><b className={big ? "is-big" : ""}>{title}</b>{line && <span>{line}</span>}</span></>;
  const style: CSSProperties = { height };
  return onClick ? <button type="button" className="ph-hero" style={style} onClick={onClick} data-testid={testId} aria-label={label}>{body}</button>
    : <div className="ph-hero" style={style} data-testid={testId} role="img" aria-label={label}>{body}</div>;
}
export function PhHead({ title, action, onAction, testId }: { title: ReactNode; action?: string; onAction?: () => void; testId?: string }) {
  return <div className="ph-head" data-testid={testId}><h2>{title}</h2>{action && onAction && <button type="button" onClick={onAction}>{action}</button>}</div>;
}
export function PhRow({ children, testId }: { children: ReactNode; testId?: string }) {
  return <div className="ph-row" data-testid={testId}>{children}</div>;
}
export function PhCard({ art, title, meta, badge, onClick, testId }: { art: ReactNode; title: ReactNode; meta?: ReactNode; badge?: string; onClick?: () => void; testId?: string }) {
  return <button type="button" className="ph-card" onClick={onClick} data-testid={testId}>
    <span className="ph-card-pic">{art}{badge && <span className="ph-badge">{badge}</span>}</span><b>{title}</b>{meta && <span>{meta}</span>}</button>;
}
/** One line of a hairline list: an optional picture, the words, and what sits at the end. */
export function PhLine({ lead, title, sub, end, quiet, onClick, testId, tall }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; quiet?: boolean; onClick?: () => void; testId?: string; tall?: boolean }) {
  const body = <>{lead}<span className="ph-line-main"><span>{title}</span>{sub && <small>{sub}</small>}</span>{end !== undefined && <span className={`ph-line-end ${quiet ? "is-quiet" : ""}`}>{end}</span>}</>;
  return onClick ? <button type="button" className={`ph-line ${tall || sub ? "is-tall" : ""}`} onClick={onClick} data-testid={testId}>{body}</button>
    : <div className={`ph-line ${tall || sub ? "is-tall" : ""}`} data-testid={testId}>{body}</div>;
}
/** A soft square with a letter, in place of a photo (Recipes' tile). */
export function PhThumb({ name, children }: { name: string; children?: ReactNode }) {
  const [bg, ink] = tintOf(name);
  return <span className="ph-thumb" aria-hidden="true" style={{ background: bg, color: ink }}>{children ?? name.replace(/^[^A-Za-z0-9]+/, "").slice(0, 1).toUpperCase()}</span>;
}
