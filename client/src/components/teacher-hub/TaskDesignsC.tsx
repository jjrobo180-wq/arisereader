// Tasks designs 11–14 (shared/taskDesigns.ts), built from their prototypes: 11 List and details, 12 Focus timer,
// 13 Compact, 14 Sticky notes. Each works on a phone and a computer.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { addDays, friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { CARD_COLORS, cardColor, focusQueue, nextStep, shortId, statusOf } from "@shared/taskDesigns";
import { AddDetails, draftFields, type AddDraft } from "./TaskAddDetails";
import { AddRow, Check2, DesignTools, DetailBody, PopMenu, Sheet, TOKENS, tok, addFromText, isLate, useHoldMenu, useKeys, type DesignProps, type MenuItem, type Tokens } from "./TaskDesignParts";

const open = (xs: Task[]) => xs.filter((t) => !t.archived && !t.done);
const inList = (p: DesignProps) => (t: Task) => p.listId === "all" || (t.listId || "") === p.listId;
const byDue = (a: Task, b: Task) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`);
const hm = (t: Task) => (t.dueTime ? clock12(t.dueTime).replace(/ ?[AP]M$/, "") : "");
const wd = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });
const md = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const wmd = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const read = <X,>(key: string, fallback: X): X => { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as X) : fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };
const daysLate = (iso: string, today: string) => Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${iso}T12:00:00`).getTime()) / 86_400_000);
const newId = () => Math.random().toString(36).slice(2, 10);

// ─── 11 · List and details ───────────────────────────────────────────────────

type SplitView = "today" | "upcoming" | "done" | string;
function SplitDetail({ p, t, k, phone, back, backLabel }: { p: DesignProps; t: Task; k: Tokens; phone: boolean; back: () => void; backLabel: string }) {
  const [title, setTitle] = useState(t.title);
  const [notes, setNotes] = useState(t.notes || "");
  const [step, setStep] = useState("");
  const [moving, setMoving] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => { setTitle(t.title); setNotes(t.notes || ""); }, [t.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const late = isLate(t, p.today);
  const list = p.lists.find((l) => l.id === t.listId);
  const steps = t.steps || [];
  const setSteps = (next: NonNullable<Task["steps"]>) => p.act.patch(t.id, { steps: next.length ? next : undefined });
  const addStep = (e: FormEvent) => { e.preventDefault(); const v = step.trim(); if (!v) return; setSteps([...steps, { id: newId(), title: v.slice(0, 200), done: false }]); setStep(""); };
  const rowCls = phone ? "flex min-h-12 items-center border-b px-3.5 text-[15px] last:border-b-0" : "flex min-h-10 items-center border-b px-3.5 text-[14px] last:border-b-0";
  const lab = phone ? "flex-1" : "w-[120px] shrink-0";
  const field = { background: "transparent", color: late ? k.late : k.ink, colorScheme: "light" as const };
  const moveItems: MenuItem[] = [{ label: "No list", run: () => p.act.patch(t.id, { listId: undefined }), on: !t.listId }, ...p.lists.map((l) => ({ label: l.name, run: () => p.act.patch(t.id, { listId: l.id }), on: t.listId === l.id }))];
  return <div data-testid="split-detail" style={{ color: k.ink }}>
    {phone ? <div className="flex items-center"><button type="button" onClick={back} className="min-h-10 flex-1 text-left text-[16px]" style={{ color: k.accent }}>‹ {backLabel}</button><button type="button" onClick={back} className="min-h-10 text-[16px] font-semibold" style={{ color: k.accent }}>Done</button></div>
      : <div className="flex justify-end gap-2 text-[13px]">
        <button type="button" onClick={() => p.act.patch(t.id, { dueDate: addDays(p.today, 1) })} className="min-h-8 rounded-md px-3" style={{ background: "var(--tdc-eeeef1,#eeeef1)" }}>Tomorrow</button>
        <button type="button" onClick={(e) => setMoving({ x: e.clientX - 120, y: e.clientY + 14 })} className="min-h-8 rounded-md px-3" style={{ background: "var(--tdc-eeeef1,#eeeef1)" }}>Move</button>
        <button type="button" onClick={() => p.toggle(t)} className="min-h-8 rounded-md px-3 font-semibold text-white" style={{ background: k.accent }}>{t.done ? "Not done" : "Mark done"}</button></div>}
    <textarea value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => { const v = title.trim(); if (v && v !== t.title) p.act.patch(t.id, { title: v.slice(0, 200) }); else setTitle(t.title); }} rows={2} aria-label="To-do"
      className={`mb-3.5 mt-4 w-full resize-none bg-transparent font-bold leading-[1.25] outline-none lg:mb-4 lg:mt-5 ${phone ? "text-[24px]" : "text-[26px]"}`} style={{ color: k.ink, textDecoration: t.done ? "line-through" : undefined }} />
    <div className="rounded-[12px] lg:rounded-[10px]" style={{ background: phone ? "var(--tdc-f2f2f7,#f2f2f7)" : "var(--tdc-f5f5f7,#f5f5f7)", borderColor: k.line }}>
      <div className={rowCls} style={{ borderColor: k.line }}><span className={lab} style={{ color: k.muted }}>Due</span>
        <label className="relative cursor-pointer" style={{ color: late ? k.late : t.dueDate ? k.ink : k.muted }}>{t.dueDate ? (phone ? wmd(t.dueDate) : `${new Date(`${t.dueDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}${late ? ` · ${daysLate(t.dueDate, p.today)} day${daysLate(t.dueDate, p.today) === 1 ? "" : "s"} late` : ""}`) : "None"}
          <input type="date" value={t.dueDate} onChange={(e) => p.act.patch(t.id, { dueDate: e.target.value })} aria-label="Due date" className="absolute inset-0 cursor-pointer opacity-0" style={field} /></label></div>
      <div className={rowCls} style={{ borderColor: k.line }}><span className={lab} style={{ color: k.muted }}>Priority</span><button type="button" onClick={() => p.act.patch(t.id, { priority: t.priority === "high" ? undefined : "high" })} className="min-h-8">{t.priority === "high" ? "High" : "Normal"}</button></div>
      <div className={rowCls} style={{ borderColor: k.line }}><span className={lab} style={{ color: k.muted }}>List</span>
        <label className="relative">{list?.name || "None"}{phone ? " ›" : ""}<select value={t.listId || ""} onChange={(e) => p.act.patch(t.id, { listId: e.target.value || undefined })} aria-label="List" className="absolute inset-0 cursor-pointer opacity-0"><option value="">None</option>{p.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
      {!phone && <div className={rowCls} style={{ borderColor: k.line }}><span className={lab} style={{ color: k.muted }}>Time</span>
        <input type="time" value={t.dueTime || ""} onChange={(e) => p.act.patch(t.id, { dueTime: e.target.value || undefined })} aria-label="Time" className="min-h-8 bg-transparent outline-none" /></div>}
    </div>
    <p className={`mb-1.5 font-bold ${phone ? "mx-1 mt-[18px] text-[13px]" : "mt-5 text-[11px]"}`} style={{ color: k.muted }}>STEPS{steps.length && !phone ? ` · ${steps.filter((s) => s.done).length} OF ${steps.length}` : ""}</p>
    <ul className={phone ? "overflow-hidden rounded-[12px]" : ""} style={phone ? { background: "var(--tdc-f2f2f7,#f2f2f7)" } : undefined}>{steps.map((s) => <li key={s.id} className={`flex items-center gap-2.5 ${phone ? "min-h-12 border-b px-3.5 text-[15px] last:border-b-0" : "min-h-9 text-[14px]"}`} style={{ borderColor: k.line }}>
      <label className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center"><input type="checkbox" checked={s.done} onChange={() => setSteps(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} aria-label={`Step done: ${s.title}`} className="absolute inset-0 cursor-pointer opacity-0" />
        <span aria-hidden="true" className="rounded-full" style={{ width: phone ? 20 : 16, height: phone ? 20 : 16, ...(s.done ? { background: k.accent } : { border: "1.5px solid var(--tdc-c7c7cc,#c7c7cc)" }) }} /></label>
      <span className="flex-1" style={s.done ? { color: "#8e8e93", textDecoration: "line-through" } : undefined}>{s.title}</span>
      <button type="button" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))} aria-label={`Remove step ${s.title}`} className="h-8 w-8 text-[16px]" style={{ color: "var(--tdc-c7c7cc,#c7c7cc)" }}>×</button></li>)}</ul>
    <form onSubmit={addStep}><input value={step} onChange={(e) => setStep(e.target.value)} placeholder="+ Add a step" aria-label="Add a step" className={`min-h-10 w-full bg-transparent outline-none placeholder:text-[color:#0a84ff] ${phone ? "px-1 text-[15px]" : "text-[14px]"}`} /></form>
    <p className={`mb-1.5 font-bold ${phone ? "mx-1 mt-3 text-[13px]" : "mt-5 text-[11px]"}`} style={{ color: k.muted }}>NOTES</p>
    <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== (t.notes || "")) p.act.patch(t.id, { notes: notes.slice(0, 2000) }); }} rows={3} placeholder="Add a note…" aria-label="Notes" className="w-full resize-y rounded-[10px] px-3.5 py-3 text-[14px] outline-none placeholder:text-[color:#8e8e93]" style={{ background: phone ? "var(--tdc-f2f2f7,#f2f2f7)" : "var(--tdc-f5f5f7,#f5f5f7)" }} />
    {phone && <div className="mt-[18px] flex gap-2"><button type="button" onClick={() => { p.toggle(t); back(); }} className="min-h-12 flex-1 rounded-[12px] text-[15px] font-semibold text-white" style={{ background: k.accent }}>{t.done ? "Not done" : "Mark done"}</button>
      <button type="button" onClick={() => { p.act.patch(t.id, { dueDate: addDays(p.today, 1) }); back(); }} className="min-h-12 flex-1 rounded-[12px] text-[15px] font-semibold" style={{ background: "var(--tdc-f2f2f7,#f2f2f7)", color: k.accent }}>Tomorrow</button></div>}
    <div className="mt-3 flex justify-between text-[13px]"><button type="button" onClick={() => p.edit(t.id)} className="min-h-10" style={{ color: k.muted }}>More: repeat, links…</button><button type="button" onClick={() => { p.act.remove(t.id); back(); }} className="min-h-10" style={{ color: k.late }}>Delete</button></div>
    <PopMenu at={moving} onClose={() => setMoving(null)} k={k} label="Move to list" finder items={moveItems} />
  </div>;
}

export function Split({ p }: { p: DesignProps }) {
  const k = p.night ? tok("finder", true) : { ...TOKENS.finder, bg: "var(--tdc-ffffff,#ffffff)" };
  const [view, setView] = useState<SplitView>("today");
  const [sel, setSel] = useState<string | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const live = p.tasks.filter((t) => !t.archived);
  const undone = open(live);
  const counts = { today: undone.filter((t) => t.dueDate && t.dueDate <= p.today).length, upcoming: undone.filter((t) => t.dueDate > p.today).length };
  const rows = useMemo(() => {
    if (view === "today") return [...undone.filter((t) => t.dueDate && t.dueDate < p.today).sort(byDue), ...live.filter((t) => t.dueDate === p.today && (!t.done || (t.doneAt || "").slice(0, 10) === p.today)).sort(byDue)];
    if (view === "upcoming") return undone.filter((t) => t.dueDate > p.today).sort(byDue);
    if (view === "done") return live.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 80);
    return undone.filter((t) => t.listId === view).sort(byDue);
  }, [live, undone, view, p.today]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = (sel && live.find((t) => t.id === sel)) || null;
  useEffect(() => { if (!sel || !rows.some((t) => t.id === sel)) setSel(rows[0]?.id ?? null); }, [view, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d: number) => { const i = rows.findIndex((t) => t.id === sel); const n = rows[Math.max(0, Math.min(rows.length - 1, (i < 0 ? 0 : i) + d))]; if (n) { setSel(n.id); document.querySelector(`[data-split-row="${n.id}"]`)?.scrollIntoView({ block: "nearest" }); } };
  useKeys({ ArrowDown: () => step(1), ArrowUp: () => step(-1), j: () => step(1), k: () => step(-1), d: () => cur && p.toggle(cur) }, typeof window !== "undefined" && window.innerWidth >= 1024);
  const viewName = view === "today" ? "Today" : view === "upcoming" ? "Upcoming" : view === "done" ? "Done" : p.lists.find((l) => l.id === view)?.name || "Tasks";
  const side = (v: SplitView, label: string, n?: number, color?: string) => <button key={v} type="button" onClick={() => { setView(v); setPhoneOpen(false); }} aria-pressed={view === v} className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[14px]"
    style={view === v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : undefined}>{color && <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: view === v ? "var(--tdc-ffffff,#ffffff)" : color }} />}<span className="flex-1">{label}</span>{n != null && n > 0 && <span style={{ color: view === v ? "var(--tdc-ffffff,#ffffff)" : "#8e8e93" }}>{n}</span>}</button>;
  const list = (phone: boolean) => <div>
    <div className={`flex items-center ${phone ? "px-0.5 pb-2.5" : "px-4 pb-2.5"}`}><h2 className={`m-0 flex-1 font-bold ${phone ? "text-[32px]" : "text-[22px]"}`}>{viewName}</h2>
      {!phone && <button type="button" onClick={() => setAdding((v) => !v)} aria-label="New to-do" className="h-8 w-8 text-[22px]" style={{ color: k.accent }}>+</button>}</div>
    {phone && <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">{(["today", "upcoming", "done"] as const).map((v) => <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className="min-h-8 shrink-0 rounded-full px-3 text-[13px] capitalize" style={view === v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: "var(--tdc-eeeef1,#eeeef1)" }}>{v}</button>)}
      {p.lists.map((l) => <button key={l.id} type="button" onClick={() => setView(l.id)} aria-pressed={view === l.id} className="min-h-8 shrink-0 rounded-full px-3 text-[13px]" style={view === l.id ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: "var(--tdc-eeeef1,#eeeef1)" }}>{l.name}</button>)}</div>}
    {(adding || phone) && <AddRow p={p} k={k} autoFocus={adding && !phone} onAdded={(id) => { setAdding(false); if (id && !phone) setSel(id); }} extra={view === "today" ? { dueDate: p.today } : p.lists.some((l) => l.id === view) ? { listId: view } : {}} placeholder="+ New to-do" className={phone ? "mb-1 px-0.5" : "border-b px-4"} style={phone ? undefined : { borderColor: "var(--tdc-f2f2f4,#f2f2f4)" }} inputClass={`min-h-10 ${phone ? "text-[15px] placeholder:text-[color:#0a84ff]" : "text-[14px]"}`} />}
    <ul className={`text-[14px] ${phone ? "overflow-hidden rounded-[12px] bg-white text-[15px]" : ""}`} style={phone ? { border: "1px solid var(--tdc-e5e5ea,#e5e5ea)" } : undefined}>{rows.map((t) => {
      const on = !phone && t.id === sel; const l = isLate(t, p.today);
      const sub = t.done ? `Done ${t.doneAt ? friendlyDate(t.doneAt.slice(0, 10), p.today) : ""}` : l ? `${wmd(t.dueDate)}${t.priority === "high" ? " · High" : ""}` : t.dueDate === p.today ? `${t.dueTime ? clock12(t.dueTime) : "Today"}${t.priority === "high" ? " · High" : ""}` : t.dueDate ? `${wmd(t.dueDate)}${t.priority === "high" ? " · High" : ""}` : t.priority === "high" ? "High" : "";
      return <li key={t.id} data-split-row={t.id} className="flex items-start gap-2.5 border-b px-4 py-2.5" style={on ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)", borderColor: k.accent } : { borderColor: "var(--tdc-f2f2f4,#f2f2f4)" }} data-testid="task-row" data-task-id={t.id}>
        <Check2 task={t} toggle={p.toggle} k={k} size={18} color={on ? "var(--tdc-ffffff,#ffffff)" : "var(--tdc-c7c7cc,#c7c7cc)"} />
        <button type="button" onClick={() => { setSel(t.id); if (phone) setPhoneOpen(true); }} className="min-w-0 flex-1 text-left" aria-current={on || undefined}>
          <span className="block" style={t.done ? { textDecoration: "line-through", opacity: 0.7 } : undefined}>{t.title}</span>
          {sub && <span className="mt-0.5 block text-[12px]" style={{ color: on ? "rgba(255,255,255,.85)" : l ? k.late : "#8e8e93" }}>{sub}</span>}</button></li>; })}
      {!rows.length && <li className="px-4 py-6 text-center" style={{ color: k.muted }}>{view === "done" ? "Nothing done yet." : "Nothing here."}</li>}</ul>
  </div>;
  return <div className="overflow-hidden rounded-[20px]" style={{ background: "var(--tdc-ffffff,#ffffff)", fontFamily: k.font, color: k.ink }} data-testid="design-split">
    {/* Computer: three panes */}
    <div className="hidden min-h-[640px] lg:flex">
      <aside className="w-[200px] shrink-0 border-r px-2.5 py-4" style={{ background: "var(--tdc-f6f6f8,#f6f6f8)", borderColor: "var(--tdc-e5e5ea,#e5e5ea)" }}>
        <div className="mb-2 flex justify-end"><DesignTools p={p} k={k} /></div>
        <p className="m-0 px-2 py-1 text-[11px] font-bold" style={{ color: k.muted }}>Tasks</p>
        {side("today", "Today", counts.today)}{side("upcoming", "Upcoming", counts.upcoming)}{side("done", "Done")}
        <p className="m-0 mt-2 px-2 py-1 text-[11px] font-bold" style={{ color: k.muted }}>Lists</p>
        {p.lists.map((l) => side(l.id, l.name, undone.filter((t) => t.listId === l.id).length, l.color))}
      </aside>
      <section className="w-[380px] shrink-0 overflow-y-auto border-r pt-4" style={{ borderColor: "var(--tdc-e5e5ea,#e5e5ea)", maxHeight: "calc(100dvh - 140px)" }}>{list(false)}</section>
      <section className="min-w-0 flex-1 overflow-y-auto px-7 py-[22px]" style={{ maxHeight: "calc(100dvh - 140px)" }}>{cur ? <SplitDetail p={p} t={cur} k={k} phone={false} back={() => setSel(null)} backLabel={viewName} />
        : <p className="mt-24 text-center text-[14px]" style={{ color: k.muted }}>Pick a to-do to see it here.<br /><span className="text-[12px]">↑ ↓ move · D done</span></p>}</section>
    </div>
    {/* Phone: the list, then the to-do full screen */}
    <div className="px-4 pb-6 pt-5 lg:hidden">
      {phoneOpen && cur ? <SplitDetail p={p} t={cur} k={k} phone back={() => setPhoneOpen(false)} backLabel={viewName} /> : <><div className="mb-1 flex justify-end"><DesignTools p={p} k={k} /></div>{list(true)}</>}
    </div>
  </div>;
}

// ─── 12 · Focus timer (white like the others, the owner, Dec 5, 2026) ────────

const FOCUS_SECONDS = 25 * 60;
type Timer = { id: string; left: number; running: boolean; at: number };
export function Focus({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const [mode, setMode] = useState<"focus" | "list">("focus");
  const [skip, setSkip] = useState<string[]>([]);
  const [showNext, setShowNext] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const spentKey = `task-focus-${p.hubKey}-${p.today}`;
  const [spent, setSpent] = useState<Record<string, number>>(() => read(spentKey, {}));
  const base = useMemo(() => focusQueue(p.tasks, p.today, p.listId), [p.tasks, p.today, p.listId]);
  const queue = useMemo(() => [...base.filter((t) => !skip.includes(t.id)), ...skip.map((id) => base.find((t) => t.id === id)).filter((t): t is Task => !!t)], [base, skip]);
  const cur = queue[0] || null;
  const [timer, setTimer] = useState<Timer | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { if (!timer?.running) return; const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, [timer?.running]);
  const leftNow = timer && timer.id === cur?.id ? Math.max(0, timer.left - (timer.running ? (Date.now() - timer.at) / 1000 : 0)) : FOCUS_SECONDS;
  useEffect(() => { if (timer?.running && leftNow <= 0) { navigator.vibrate?.([80, 60, 80]); setTimer({ ...timer, left: 0, running: false }); } }, [leftNow <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const record = (id: string) => { if (!timer || timer.id !== id) return; const used = Math.round(FOCUS_SECONDS - leftNow); if (used > 0) { const next = { ...spent, [id]: (spent[id] || 0) + used }; setSpent(next); write(spentKey, next); } };
  const startPause = () => { if (!cur) return; if (!timer || timer.id !== cur.id) setTimer({ id: cur.id, left: FOCUS_SECONDS, running: true, at: Date.now() }); else if (timer.running) setTimer({ ...timer, left: leftNow, running: false }); else setTimer({ ...timer, left: leftNow || FOCUS_SECONDS, running: true, at: Date.now() }); };
  const done = () => { if (!cur) return; record(cur.id); setTimer(null); p.toggle(cur); };
  const later = () => { if (!cur) return; record(cur.id); setTimer(null); setSkip((s) => [...s.filter((x) => x !== cur.id), cur.id]); };
  const doneToday = p.tasks.filter((t) => !t.archived && t.done && (t.doneAt || "").slice(0, 10) === p.today).filter(inList(p));
  const total = doneToday.reduce((n, t) => n + (spent[t.id] || 0), 0);
  const dur = (s: number) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const pct = Math.round(((FOCUS_SECONDS - leftNow) / FOCUS_SECONDS) * 100);
  const running = !!timer && timer.id === cur?.id && timer.running;
  const started = !!timer && timer.id === cur?.id;
  const ring = (size: number, inner: number, big: number) => <div className="mx-auto grid place-items-center rounded-full" style={{ width: size, height: size, background: `conic-gradient(${k.accent} 0 ${started ? pct : 0}%, ${k.raised} ${started ? pct : 0}% 100%)` }} role="timer" aria-label={`${mmss(leftNow)} left of 25 minutes`}>
    <span className="grid place-items-center rounded-full" style={{ width: inner, height: inner, background: k.bg }}><span><b className="block font-bold tracking-[-0.02em]" style={{ fontSize: big }}>{mmss(leftNow)}</b><span className="text-[13px]" style={{ color: k.muted }}>of 25 minutes</span></span></span></div>;
  const meta = (t: Task) => { const l = isLate(t, p.today); return [l ? "Late" : t.dueDate === p.today ? (t.dueTime ? `Today · ${clock12(t.dueTime)}` : "Today") : "", l ? wmd(t.dueDate) : "", t.priority === "high" ? "High" : ""].filter(Boolean).join(" · "); };
  const buttons = (phone: boolean) => <div className={`flex gap-2.5 ${phone ? "mt-7 w-full" : ""}`}>
    <button type="button" onClick={done} className={`rounded-[12px] font-bold ${phone ? "min-h-[52px] flex-1 rounded-[14px]" : "min-h-12 px-[26px]"}`} style={{ background: k.ink, color: "var(--tdc-ffffff,#ffffff)" }}>Done</button>
    <button type="button" onClick={startPause} className={`rounded-[12px] font-semibold ${phone ? "min-h-[52px] flex-1 rounded-[14px]" : "min-h-12 px-[22px]"}`} style={{ background: k.raised }} data-testid="focus-start">{running ? "Pause" : started && leftNow > 0 ? "Resume" : started ? "Again" : "Start"}</button>
    <button type="button" onClick={later} className={`rounded-[12px] font-semibold ${phone ? "min-h-[52px] flex-1 rounded-[14px]" : "min-h-12 px-[22px]"}`} style={{ background: k.raised }}>Later</button></div>;
  const allToday = base.length + doneToday.length;
  const head = <div className="flex items-center gap-2 text-[13px]" style={{ color: k.muted }}><span className="hidden flex-1 lg:inline">Focus</span><span className="flex-1 lg:hidden">{cur ? `Focus · ${doneToday.length + 1} of ${allToday}` : "Focus"}</span>
    <span className="hidden gap-2 lg:inline-flex">{(["list", "focus"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className="min-h-8 rounded-md px-3 capitalize" style={mode === m ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)", fontWeight: 600 } : { background: k.raised, color: k.ink }}>{m}</button>)}</span>
    <button type="button" onClick={() => setMode(mode === "focus" ? "list" : "focus")} className="min-h-10 text-[14px] font-semibold lg:hidden" style={{ color: k.accent }}>{mode === "focus" ? "List" : "Focus"}</button><DesignTools p={p} k={k} /></div>;
  const det = detail ? p.tasks.find((t) => t.id === detail) : null;
  const listMode = <div className="mx-auto mt-4 max-w-[640px]">
    <AddRow p={p} k={k} extra={{ dueDate: p.today }} placeholder="+ Add a to-do for today" className="mb-3 rounded-[10px] px-3" style={{ background: k.raised }} inputClass="min-h-11 text-[14px] placeholder:text-[color:#9b9a97]" />
    {queue.map((t) => <div key={t.id} className="flex items-center gap-3 border-b py-2.5" style={{ borderColor: k.line }} data-testid="task-row"><Check2 task={t} toggle={p.toggle} k={k} />
      <button type="button" onClick={() => setDetail(t.id)} className="min-w-0 flex-1 text-left text-[15px]">{t.title}<span className="block text-[12px]" style={{ color: isLate(t, p.today) ? k.late : k.muted }}>{meta(t)}</span></button>
      <button type="button" onClick={() => { setTimer(null); setSkip(queue.filter((x) => x.id !== t.id).map((x) => x.id)); setMode("focus"); }} className="min-h-9 rounded-md px-3 text-[13px] font-semibold" style={{ background: k.raised }}>Focus</button></div>)}
    {!queue.length && <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>Nothing late or due today.</p>}
  </div>;
  return <div className="rounded-[20px] px-6 pb-8 pt-6 lg:px-8 lg:pt-[26px]" style={{ background: k.bg, color: k.ink, fontFamily: k.font, colorScheme: "light" }} data-testid="design-focus">
    {head}
    {mode === "list" ? listMode : <div className="lg:flex lg:gap-6">
      <section className="flex min-h-[520px] flex-1 flex-col items-center justify-center gap-[18px] text-center">
        {cur ? <>
          <div className="mt-8 lg:mt-0"><div className="lg:hidden">{ring(190, 168, 42)}</div><div className="hidden lg:block">{ring(210, 186, 46)}</div></div>
          <p className="m-0 text-[13px]" style={{ color: isLate(cur, p.today) ? k.late : k.muted }}>{meta(cur)}</p>
          <button type="button" onClick={() => setDetail(cur.id)} className="m-0 max-w-[560px] text-[26px] font-bold leading-[1.2] lg:text-[34px]">{cur.title}</button>
          {nextStep(cur) && <p className="m-0 text-[14px] lg:text-[15px]" style={{ color: k.muted }}>Next step: {nextStep(cur)!.title}</p>}
          {buttons(false)}
          {queue[1] && <button type="button" onClick={() => setShowNext((v) => !v)} className="mt-3 text-[13px] lg:hidden" style={{ color: k.muted }}>Up next: {queue[1].title}</button>}
          {showNext && <ul className="w-full text-left lg:hidden">{queue.slice(1, 10).map((t) => <li key={t.id} className="border-b py-2 text-[14px]" style={{ borderColor: k.line }}>{t.title}</li>)}</ul>}
        </> : <><p className="m-0 text-[22px] font-bold">Nothing left to focus on</p><p className="m-0 text-[14px]" style={{ color: k.muted }}>{doneToday.length ? `${doneToday.length} done today${total ? ` · ${dur(total)}` : ""}.` : "Nothing late or due today."}</p>
          <AddRow p={p} k={k} extra={{ dueDate: p.today }} placeholder="+ Add a to-do for today" className="w-full max-w-[420px] rounded-[10px] px-3" style={{ background: k.raised }} inputClass="min-h-11 text-[14px] placeholder:text-[color:#9b9a97]" /></>}
      </section>
      <aside className="hidden w-[280px] shrink-0 flex-col gap-3 lg:flex">
        <div className="rounded-[14px] p-3.5" style={{ background: k.panel }}><p className="m-0 mb-2 text-[12px] font-semibold" style={{ color: k.muted }}>Up next · {Math.max(0, queue.length - 1)}</p>
          {queue.slice(1, 8).map((t, i, xs) => <button key={t.id} type="button" onClick={() => setDetail(t.id)} className="block w-full py-2 text-left text-[14px]" style={{ borderBottom: i < xs.length - 1 ? `1px solid ${k.line}` : undefined }}>{t.title}</button>)}
          {queue.length <= 1 && <p className="m-0 py-2 text-[14px]" style={{ color: k.muted }}>Nothing else</p>}</div>
        <div className="rounded-[14px] p-3.5" style={{ background: k.panel }}><p className="m-0 mb-2 text-[12px] font-semibold" style={{ color: k.muted }}>Done today · {doneToday.length}{total ? ` · ${dur(total)}` : ""}</p>
          {doneToday.slice(0, 8).map((t) => <button key={t.id} type="button" onClick={() => p.toggle(t)} title="Not done" className="block w-full py-1.5 text-left text-[14px] line-through" style={{ color: k.muted }}>{t.title}</button>)}
          {!doneToday.length && <p className="m-0 py-1.5 text-[14px]" style={{ color: k.muted }}>Nothing yet</p>}</div>
      </aside>
    </div>}
    <Sheet open={!!det} onClose={() => setDetail(null)} k={k} label="To-do">{det && <DetailBody p={p} task={det} k={k} onDone={() => setDetail(null)} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 13 · Compact ────────────────────────────────────────────────────────────

type CStatus = "open" | "all" | "done";
type CDue = "any" | "late" | "today" | "week";
export function Compact({ p }: { p: DesignProps }) {
  // Dark in night mode, light in day mode (Dec 5, 2026).
  const k = p.night ? TOKENS.night : { ...TOKENS.quiet, accent: "#5e4fd6", late: "#d1453b" };
  const c = p.night
    ? { text: "#e3e3e1", title: "#ffffff", line: "#2a2a2a", row: "#232323", band: "#1f1f1f", sel: "#232336", faint: "#77767a", chip: "#333333", chipOn: "#ffffff", todo: "#555", doing: "#ffd166", high: "#ff8a80", done: "#7968e5", newInk: "#191919" }
    : { text: "var(--tdc-37352f,#37352f)", title: "var(--tdc-1f1f1f,#1f1f1f)", line: "var(--tdc-ececeb,#ececeb)", row: "var(--tdc-f0f0ee,#f0f0ee)", band: "var(--tdc-f7f7f5,#f7f7f5)", sel: "var(--tdc-f1efff,#f1efff)", faint: "#9b9a97", chip: "var(--tdc-dedede,#dedede)", chipOn: "#5e4fd6", todo: "#b4b4b0", doing: "#d99a00", high: "#d1453b", done: "#5e4fd6", newInk: "var(--tdc-ffffff,#ffffff)" };
  const [status, setStatus] = useState<CStatus>("open");
  const [hiOnly, setHiOnly] = useState(false);
  const [due, setDue] = useState<CDue>("any");
  const [find, setFind] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const addRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const week = addDays(p.today, 7);
  const shown = mine.filter((t) => (status === "open" ? !t.done : status === "done" ? t.done : true))
    .filter((t) => !hiOnly || t.priority === "high")
    .filter((t) => (due === "late" ? isLate(t, p.today) : due === "today" ? !!t.dueDate && t.dueDate <= p.today : due === "week" ? !!t.dueDate && t.dueDate <= week : true))
    .filter((t) => !find || `${t.title} ${t.notes || ""} ${shortId(t.id)}`.toLowerCase().includes(find.toLowerCase()));
  const hi = (t: Task) => (t.priority === "high" ? 0 : 1);
  const groups = [
    { name: "Doing", tasks: shown.filter((t) => statusOf(t) === "doing").sort(byDue) },
    { name: "To do", tasks: shown.filter((t) => statusOf(t) === "todo").sort((a, b) => hi(a) - hi(b) || byDue(a, b)) },
    { name: "Done", tasks: shown.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 50) },
  ];
  const flat = groups.flatMap((g) => g.tasks);
  const cur = sel ? flat.find((t) => t.id === sel) : undefined;
  const move = (d: number) => { const i = flat.findIndex((t) => t.id === sel); const n = flat[Math.max(0, Math.min(flat.length - 1, i < 0 ? 0 : i + d))]; if (n) { setSel(n.id); document.querySelector(`[data-compact-row="${n.id}"]`)?.scrollIntoView({ block: "nearest" }); } };
  const cycle = (t: Task) => { const s = statusOf(t); if (s === "todo") p.act.patch(t.id, { status: "doing" }); else if (s === "doing") { p.act.patch(t.id, { status: undefined }); p.toggle(t); } else p.toggle(t); };
  useKeys({
    ArrowDown: () => move(1), ArrowUp: () => move(-1), j: () => move(1), k: () => move(-1),
    d: () => cur && p.toggle(cur), t: () => cur && p.act.patch(cur.id, { dueDate: addDays(p.today, 1) }), e: () => cur && setDetail(cur.id), Enter: () => cur && setDetail(cur.id),
    s: () => cur && cycle(cur), c: () => (addRef.current?.querySelector("input") as HTMLInputElement | null)?.focus(),
    "mod+k": () => { setFind((f) => f ?? ""); setTimeout(() => findRef.current?.focus(), 0); }, "/": () => { setFind((f) => f ?? ""); setTimeout(() => findRef.current?.focus(), 0); },
  });
  const icon = (t: Task) => { const s = statusOf(t); return <button type="button" onClick={(e) => { e.stopPropagation(); cycle(t); }} aria-label={`${s === "todo" ? "Start" : s === "doing" ? "Finish" : "Reopen"}: ${t.title}`} className="inline-flex h-8 w-6 items-center justify-center"
    style={{ color: s === "done" ? c.done : s === "doing" ? c.doing : t.priority === "high" ? c.high : c.todo }}>{s === "done" ? "✓" : s === "doing" ? "◐" : t.priority === "high" ? "!!" : "○"}</button>; };
  const dueTxt = (t: Task) => (t.dueDate ? (t.dueDate === p.today ? "Today" : isLate(t, p.today) ? md(t.dueDate) : t.dueDate <= addDays(p.today, 6) ? wd(t.dueDate) : md(t.dueDate)) : "");
  const chip = (label: string, on: boolean, run: () => void) => <button type="button" onClick={run} aria-pressed={on} className="min-h-8 shrink-0 rounded-md border px-2.5 text-[12px] lg:text-[13px]" style={{ borderColor: on ? k.accent : c.chip, color: on ? c.chipOn : k.ink }}>{label}</button>;
  const cycleList = () => { const ids = ["all", ...p.lists.map((l) => l.id)]; p.setList(ids[(ids.indexOf(p.listId) + 1) % ids.length]); };
  const filters = <>
    {chip(status === "open" ? (typeof window !== "undefined" && window.innerWidth < 1024 ? "Open" : "Status: open") : `Status: ${status}`, status !== "open", () => setStatus(status === "open" ? "all" : status === "all" ? "done" : "open"))}
    {chip(hiOnly ? "Priority: high" : "Priority", hiOnly, () => setHiOnly((v) => !v))}
    {chip(p.listId === "all" ? "List" : `List: ${p.listName}`, p.listId !== "all", cycleList)}
    {chip(due === "any" ? "Due" : `Due: ${due === "week" ? "this week" : due}`, due !== "any", () => setDue(due === "any" ? "late" : due === "late" ? "today" : due === "today" ? "week" : "any"))}</>;
  const det = detail ? p.tasks.find((t) => t.id === detail) : null;
  return <div className="overflow-hidden rounded-[20px]" style={{ "--cmp-faint": c.faint, background: k.bg, color: c.text, fontFamily: k.font, colorScheme: p.night ? "dark" : "light" } as CSSProperties} data-testid="design-compact" data-compact-night={p.night ? "1" : "0"}>
    <div className="flex items-center gap-2 px-4 pb-2.5 pt-5 lg:border-b lg:px-[18px] lg:py-3" style={{ borderColor: c.line }}>
      <b className="flex-1 text-[28px] lg:text-[14px]" style={{ color: c.title }}>Tasks</b>
      <span className="hidden items-center gap-2 lg:inline-flex">{filters}
        <button type="button" onClick={() => (addRef.current?.querySelector("input") as HTMLInputElement | null)?.focus()} className="min-h-8 rounded-md px-2.5 text-[13px] font-semibold" style={{ background: k.accent, color: c.newInk }}>New · C</button></span>
      <DesignTools p={p} k={k} />
    </div>
    <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] lg:hidden">{filters}</div>
    {find !== null && <div className="flex items-center gap-2 border-b px-4 py-2 lg:px-[18px]" style={{ borderColor: c.line }}><input ref={findRef} value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setFind(null); if (e.key === "Enter" && flat[0]) { setSel(flat[0].id); (e.target as HTMLInputElement).blur(); } }} placeholder="Find a to-do or T-number…" aria-label="Find" className="min-h-9 flex-1 bg-transparent text-[14px] outline-none" /><button type="button" onClick={() => setFind(null)} className="min-h-9 text-[13px]" style={{ color: k.muted }}>Close</button></div>}
    <div ref={addRef}><AddRow p={p} k={k} placeholder="New to-do… (C)" className="border-b px-4 lg:px-[18px]" style={{ borderColor: c.row }} inputClass="min-h-10 text-[13px] placeholder:text-[color:var(--cmp-faint)]" /></div>
    <div className="text-[14px] lg:text-[13px]">{groups.map((g) => g.tasks.length > 0 && <section key={g.name} aria-label={g.name}>
      <p className="m-0 px-4 py-[7px] text-[12px] font-semibold lg:px-[18px] lg:py-2 lg:text-[13px]" style={{ background: c.band, color: k.muted }}>{g.name} · {g.tasks.length}</p>
      {g.tasks.map((t) => { const on = t.id === sel; const list = p.lists.find((l) => l.id === t.listId); return <div key={t.id} data-compact-row={t.id} onClick={() => setSel(t.id)} onDoubleClick={() => setDetail(t.id)}
        className="grid cursor-default grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-x-2 border-b px-4 py-1 lg:h-9 lg:grid-cols-[26px_50px_minmax(0,1fr)_100px_90px_28px] lg:px-[18px] lg:py-0"
        style={{ borderColor: c.row, background: on ? c.sel : undefined, boxShadow: on ? `inset 2px 0 0 ${k.accent}` : undefined }} data-testid="task-row" data-task-id={t.id}>
        {icon(t)}<span className="hidden lg:inline" style={{ color: c.faint }}>{shortId(t.id)}</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); setSel(t.id); if (window.innerWidth < 1024) setDetail(t.id); }} className="min-h-9 truncate text-left" style={t.done ? { color: c.faint, textDecoration: "line-through" } : undefined}>{t.title}</button>
        <span className="hidden truncate lg:inline" style={{ color: k.muted }}>{list?.name || ""}</span>
        <span className="text-[12px] lg:text-[13px]" style={{ color: isLate(t, p.today) ? k.late : k.muted }}>{dueTxt(t)}</span>
        <span className="hidden lg:inline">{t.student && <span title={t.student} className="grid h-5 w-5 place-items-center rounded-full text-[10px] text-white" style={{ background: c.done }}>{t.student.slice(0, 1).toUpperCase()}</span>}</span>
      </div>; })}</section>)}
      {!flat.length && <p className="px-4 py-10 text-center" style={{ color: k.muted }}>{find ? "Nothing matches." : p.empty}</p>}
    </div>
    <p className="m-0 hidden gap-[18px] border-t px-[18px] py-2.5 text-[13px] lg:flex" style={{ borderColor: c.line, color: c.faint }}><span>↑↓ move</span><span>D done</span><span>S start</span><span>T tomorrow</span><span>E edit</span><span>⌘K find anything</span></p>
    <Sheet open={!!det} onClose={() => setDetail(null)} k={k} label="To-do">{det && <DetailBody p={p} task={det} k={k} onDone={() => setDetail(null)} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 14 · Sticky notes ───────────────────────────────────────────────────────

export function Notes({ p }: { p: DesignProps }) {
  const k = tok("lilac", p.night);
  const hold = useHoldMenu();
  const [detail, setDetail] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const [draft, setDraft] = useState<AddDraft>({});
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [line, setLine] = useState("");
  const [cols, setCols] = useState(4);
  useEffect(() => { const f = () => setCols(window.innerWidth >= 1024 ? 4 : 2); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const cards = open(p.tasks.filter(inList(p))).sort((a, b) => (isLate(b, p.today) ? 1 : 0) - (isLate(a, p.today) ? 1 : 0) || (a.priority === "high" ? -1 : 0) - (b.priority === "high" ? -1 : 0) || byDue(a, b));
  const legend = p.lists.slice(0, 4).map((l, i) => ({ name: l.name, color: CARD_COLORS[1 + (i % 4)] }));
  const take = (e?: FormEvent) => { e?.preventDefault(); const tt = title.trim(); const extraLine = line.trim(); const steps = [...lines, ...(extraLine ? [extraLine] : [])].filter(Boolean).map((s) => ({ id: newId(), title: s.slice(0, 200), done: false }));
    if (tt) { const id = addFromText(p, tt, draftFields(draft, p.today)); const all = [...(draft.steps || []), ...steps]; if (id && steps.length) p.act.patch(id, { steps: all }); } setTitle(""); setLines([]); setLine(""); setDraft({}); setTaking(false); };
  const toggleStep = (t: Task, sid: string) => p.act.patch(t.id, { steps: (t.steps || []).map((s) => (s.id === sid ? { ...s, done: !s.done } : s)) });
  const card = (t: Task) => { const l = isLate(t, p.today); const label = [l ? "LATE" : "", t.priority === "high" ? "HIGH" : ""].filter(Boolean).join(" · ");
    return <div key={t.id} {...hold.bind(t.id)} className="rounded-[14px] p-3 lg:rounded-[16px] lg:p-3.5" style={{ background: cardColor(t, p.lists, p.today) }} data-testid="task-row" data-task-id={t.id}>
      {label && <p className="m-0 text-[11px] font-bold lg:text-[12px]" style={{ color: "#b42318" }}>{label}</p>}
      <button type="button" onClick={() => setDetail(t.id)} className={`block w-full text-left text-[14px] font-semibold leading-[1.3] lg:text-[15px] ${label ? "mt-1 lg:mt-1.5" : ""}`}>{t.title}</button>
      {(t.steps || []).length > 0 && <ul className="mt-2 lg:mt-2.5">{(t.steps || []).slice(0, 8).map((s) => <li key={s.id}><label className="flex min-h-7 cursor-pointer items-center gap-1.5 text-[12px] lg:text-[13px]" style={s.done ? { color: "#6b5f8c", textDecoration: "line-through" } : undefined}>
        <input type="checkbox" checked={s.done} onChange={() => toggleStep(t, s.id)} className="sr-only" /><span aria-hidden="true">{s.done ? "☑" : "☐"}</span>{s.title}</label></li>)}</ul>}
      {!l && t.dueDate && <p className="m-0 mt-1 text-[12px] lg:mt-1.5" style={{ color: k.muted }}>{t.dueDate === p.today ? (t.dueTime ? (cols > 2 ? `Today · ${clock12(t.dueTime)}` : hm(t)) : "Today") : t.dueDate <= addDays(p.today, 6) ? wd(t.dueDate) : md(t.dueDate)}</p>}
    </div>; };
  const columns = Array.from({ length: cols }, (_, c) => cards.filter((_, i) => i % cols === c));
  const newCard = <button type="button" onClick={() => setTaking(true)} className="w-full rounded-[16px] p-3.5 text-center text-[14px] font-semibold" style={{ background: k.panel, border: "1.5px dashed var(--tdc-b9aef0,#b9aef0)", color: k.accent }}>+ New card</button>;
  const menuTask = hold.menu ? p.tasks.find((t) => t.id === hold.menu!.id) : null;
  const menuItems: MenuItem[] = menuTask ? [
    ...["Red", "Blue", "Green", "Yellow", "Purple", "Gray"].map((name, i) => ({ label: `${name} card`, run: () => p.act.patch(menuTask.id, { color: CARD_COLORS[i] }), on: menuTask.color === CARD_COLORS[i] })),
    { label: "List color", run: () => p.act.patch(menuTask.id, { color: undefined }), on: !menuTask.color },
    ...p.lists.map((l, i) => ({ label: `Move to ${l.name}`, run: () => p.act.patch(menuTask.id, { listId: l.id }), sep: i === 0, on: menuTask.listId === l.id })),
    { label: "Done", run: () => p.toggle(menuTask), sep: true }, { label: "Tomorrow", run: () => p.act.patch(menuTask.id, { dueDate: addDays(p.today, 1) }) }, { label: "Delete", run: () => p.act.remove(menuTask.id), danger: true },
  ] : [];
  const det = detail ? p.tasks.find((t) => t.id === detail) : null;
  return <div className="rounded-[26px] p-2.5 lg:p-3.5" style={{ background: k.bg, fontFamily: k.font, color: k.ink }} data-testid="design-cards">
    <div className="rounded-[22px] bg-white px-3.5 pb-5 pt-[18px] shadow-[0_10px_40px_rgba(42,31,90,.10)] lg:px-7 lg:pt-6">
      <div className="flex items-center gap-2.5"><h2 className="m-0 flex-1 px-0.5 text-[30px] font-bold lg:text-[32px]">Tasks</h2>
        <span className="hidden gap-1.5 text-[12px] lg:flex">{legend.map((x) => <span key={x.name} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: x.color }} />{x.name}</span>)}</span><DesignTools p={p} k={k} /></div>
      <form onSubmit={take} className="mx-auto mb-3 mt-3 w-full rounded-[14px] px-3.5 py-1 shadow-[0_2px_10px_rgba(42,31,90,.12)] lg:mb-4 lg:mt-4 lg:w-[520px] lg:px-4" data-testid="notes-take"
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node) && !title.trim() && !lines.length) setTaking(false); }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} onFocus={() => setTaking(true)} placeholder="Take a to-do…" aria-label="Take a to-do" data-testid="tasks-quick-add" className="min-h-10 w-full bg-transparent text-[14px] outline-none placeholder:text-[color:#8a83a8] lg:text-[15px]" />
        {taking && <>
          {lines.map((x, i) => <p key={i} className="m-0 flex items-center gap-1.5 py-1 text-[13px]"><span aria-hidden="true">☐</span><span className="flex-1">{x}</span><button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={`Remove ${x}`} className="h-7 w-7" style={{ color: k.muted }}>×</button></p>)}
          <input value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (line.trim()) { setLines([...lines, line.trim()]); setLine(""); } } }} placeholder="☐ Add a checklist item" aria-label="Checklist item" className="min-h-9 w-full bg-transparent text-[13px] outline-none placeholder:text-[color:#8a83a8]" />
          <AddDetails p={p} k={k} draft={draft} setDraft={setDraft} />
          <div className="flex justify-end gap-2 pb-2 pt-1"><button type="button" onClick={() => { setTitle(""); setLines([]); setLine(""); setDraft({}); setTaking(false); }} className="min-h-9 rounded-full px-3.5 text-[13px] font-semibold" style={{ background: k.raised }}>Cancel</button><button type="submit" className="min-h-9 rounded-full px-3.5 text-[13px] font-semibold text-white" style={{ background: k.accent }}>Add</button></div></>}
      </form>
      <div className="grid items-start gap-2 lg:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {columns.map((xs, c) => <div key={c} className="flex flex-col gap-2 lg:gap-3">{xs.map(card)}{c === (cards.length % cols) && newCard}</div>)}
      </div>
      {!cards.length && <p className="py-6 text-center text-[14px]" style={{ color: k.muted }}>{p.empty}</p>}
      <p className="m-0 mt-3 text-[12px]" style={{ color: k.muted }}>Hold a card (or right-click) to recolor or move it.</p>
    </div>
    <PopMenu at={hold.menu} onClose={() => hold.setMenu(null)} k={k} label="Card" items={menuItems} />
    <Sheet open={!!det} onClose={() => setDetail(null)} k={k} label="To-do">{det && <DetailBody p={p} task={det} k={k} onDone={() => setDetail(null)} actions="lilac" />}</Sheet>
  </div>;
}
