// Small pieces of the goal plugins (GoalKitApp.tsx): their own black-and-white sheet, icons, bars, the progress chart,
// the habit grid and the Life Wheel. No emoji, no color.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GOAL_KIND_INFO, addDays, daysBetween, habitGrid, shortDay, type GoalEntry, type GoalItem } from "@shared/goalKits";

export const Icon = ({ d, size = 18, w = 2.2 }: { d: string; size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{d.split("|").map((p, i) => <path key={i} d={p} />)}</svg>
);
export const I = {
  close: "M6 6l12 12|M18 6L6 18", back: "M15 6l-6 6 6 6", plus: "M12 5v14|M5 12h14", check: "M5 12.5l4.5 4.5L19 7.5", more: "M5 12h.01|M12 12h.01|M19 12h.01",
  left: "M15 6l-6 6 6 6", right: "M9 6l6 6-6 6", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", search: "M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z|M16 16l5 5",
  trash: "M4 7h16|M10 11v6|M14 11v6|M6 7l1 13h10l1-13|M9 7V4h6v3",
};

/** A sheet over the plugin: full height under the clock on a phone, a card on a computer. Escape or the shade closes it. */
export function GkSheet({ title, onClose, children, testId }: { title: string; onClose: () => void; children: ReactNode; testId?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    panel.current?.focus();
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return <div className="gk-shade" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid={testId}>
    <div ref={panel} className="gk-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className="gk-panel-head"><span><button type="button" onClick={onClose} data-testid="gk-sheet-cancel">Cancel</button></span><h2>{title}</h2><span /></div>
      <div className="gk-panel-body"><div className="gk-sheet">{children}</div></div>
    </div>
  </div>;
}

export function useGkToast() {
  const [text, setText] = useState("");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const say = (m: string) => { setText(m); if (t.current) clearTimeout(t.current); t.current = setTimeout(() => setText(""), 3200); };
  return { say, node: text ? <div className="gk-toast" role="status" aria-live="polite" data-testid="gk-toast">{text}</div> : null };
}

/** A thin black bar on grey; `mark` is where it should be by today. */
export const Bar = ({ value, mark, big }: { value: number; mark?: number; big?: boolean }) => (
  <div className={`gk-bar ${big ? "gk-bar-big" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    {mark !== undefined && mark > 0 && mark < 1 && <i style={{ left: `calc(${mark * 100}% - 1px)` }} title="Where it should be by today" />}
  </div>
);

/** The readings over time (or the running total), with the target as a dashed line. */
export function Chart({ entries, target, start, running, label }: { entries: readonly GoalEntry[]; target?: number; start?: number; running?: boolean; label: string }) {
  if (entries.length < 2 && !(running && entries.length)) return null;
  let total = start ?? 0;
  const pts = entries.map((e) => { total = running ? total + e.value : e.value; return { d: e.date, v: total }; });
  if (running) pts.unshift({ d: addDays(entries[0].date, -1), v: start ?? 0 });
  const W = 320, H = 140, L = 4, R = 4, T = 12, B = 18;
  const first = pts[0].d, last = pts[pts.length - 1].d;
  const span = Math.max(1, daysBetween(first, last));
  const vals = pts.map((p) => p.v).concat(target !== undefined && target !== 0 ? [target] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const x = (d: string) => L + (daysBetween(first, d) / span) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  return <svg className="gk-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
    <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="currentColor" strokeOpacity=".15" />
    {target !== undefined && target !== 0 && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="currentColor" strokeOpacity=".45" strokeDasharray="3 4" />}
    <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    {pts.length <= 40 && pts.map((p, i) => <circle key={i} cx={x(p.d)} cy={y(p.v)} r="2.6" fill="currentColor" />)}
    <text x={L} y={H - 4}>{shortDay(first)}</text>
    <text x={W - R} y={H - 4} textAnchor="end">{shortDay(last)}</text>
  </svg>;
}

/** The last 12 weeks, Monday at the top, oldest on the left. */
export function HabitGrid({ g, today, onToggle }: { g: GoalItem; today: string; onToggle?: (date: string) => void }) {
  const weeks = habitGrid(g, today, 12);
  return <div>
    <div className="gk-grid" role={onToggle ? "group" : "img"} aria-label={`The last 12 weeks: done on ${weeks.flat().filter((c) => c.done).length} days`}>
      {weeks.flat().map((c) => onToggle && !c.future
        ? <button type="button" key={c.date} className={`gk-cell ${c.done ? "on" : ""} ${c.date === today ? "today" : ""}`} aria-pressed={c.done} aria-label={shortDay(c.date)} title={shortDay(c.date)} onClick={() => onToggle(c.date)} />
        : <span key={c.date} className={`gk-cell ${c.done ? "on" : ""} ${c.future ? "future" : ""} ${c.date === today ? "today" : ""}`} title={shortDay(c.date)} />)}
    </div>
    <div className="gk-grid-days"><span>{shortDay(weeks[0][0].date)}</span><span>Today</span></div>
  </div>;
}

/** Eight parts of life on a wheel: the filled shape is the latest rating, the outline the one before. */
export function Wheel({ scores, before }: { scores: Record<string, number>; before?: Record<string, number> | null }) {
  const areas = GOAL_KIND_INFO.wheel.areas;
  const C = 180, R = 112;
  const at = (i: number, r: number) => { const a = -Math.PI / 2 + (i / areas.length) * Math.PI * 2; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
  const shape = (s: Record<string, number>) => areas.map((a, i) => at(i, (R * (s[a] || 0)) / 10).map((n) => n.toFixed(1)).join(",")).join(" ");
  return <svg className="gk-wheel" viewBox="-70 -6 500 372" role="img" aria-label={`Life Wheel: ${areas.map((a) => `${a} ${scores[a] || "not rated"}`).join(", ")}`}>
    {[2, 4, 6, 8, 10].map((n) => <polygon key={n} points={areas.map((_, i) => at(i, (R * n) / 10).join(",")).join(" ")} fill="none" stroke="currentColor" strokeOpacity={n === 10 ? 0.3 : 0.12} />)}
    {areas.map((_, i) => { const [x, y] = at(i, R); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="currentColor" strokeOpacity=".12" />; })}
    {before && <polygon points={shape(before)} fill="none" stroke="currentColor" strokeOpacity=".45" strokeDasharray="3 4" strokeWidth="1.5" />}
    <polygon points={shape(scores)} fill="currentColor" fillOpacity=".14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    {areas.map((a, i) => { const [x, y] = at(i, R + 16); return <text key={a} x={x} y={y + (y < C - 20 ? -2 : y > C + 20 ? 14 : 5)} textAnchor={Math.abs(x - C) < 8 ? "middle" : x > C ? "start" : "end"}>{a} {scores[a] || "–"}</text>; })}
  </svg>;
}
