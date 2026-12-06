// Tasks designs 1–5 (shared/taskDesigns.ts), built from their prototypes: 1 Simple list, 2 Today's progress,
// 3 Lists overview, 4 To do, Doing, Done, 5 Day timeline. Each works on a phone and a computer.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlarmClock, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Inbox, List as ListIcon, Search } from "lucide-react";
import { addDays, dueState, friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { dayGroups } from "@shared/taskDesigns";
import { focusQueue, nextStep, ringOf, schoolWeek, statusOf, timeline, weekDots, weekPlan, type TaskStatus } from "@shared/taskDesigns";
import { AddRow, Check2, DesignTools, DetailBody, DragGhost, PopMenu, Sheet, TOKENS, tok, isLate, taskMenu, useDatePick, useDrag, useHoldMenu, when, type DesignProps, type Tokens } from "./TaskDesignParts";

const open = (xs: Task[]) => xs.filter((t) => !t.archived && !t.done);
const inList = (p: DesignProps) => (t: Task) => p.listId === "all" || (t.listId || "") === p.listId;
const doneToday = (p: DesignProps) => p.tasks.filter((t) => !t.archived && t.done && (t.doneAt || "").slice(0, 10) === p.today).filter(inList(p));
const byDue = (a: Task, b: Task) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`);

/** The open to-do's detail, kept by id so it follows edits. */
function useOpen(p: DesignProps) {
  const [id, setId] = useState<string | null>(null);
  const task = id ? p.tasks.find((t) => t.id === id) || null : null;
  return { id, task, show: setId, close: () => setId(null) };
}

// ─── 1 · Simple list ─────────────────────────────────────────────────────────

export function QuietList({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const det = useOpen(p);
  const g = dayGroups(p.tasks, p.today, p.listId);
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const upcoming = open(mine).filter((t) => t.dueDate > p.today).sort(byDue);
  const views: { v: "today" | "upcoming" | "all" | "completed"; label: string }[] = [{ v: "today", label: `Today · ${g.overdue.length + g.today.length}` }, { v: "upcoming", label: "Upcoming" }, { v: "all", label: "All" }, { v: "completed", label: "Done" }];
  const view = (["today", "upcoming", "all", "completed"] as const).includes(p.view as "today") ? p.view : "today";
  const row = (t: Task, right?: ReactNode) => {
    const late = isLate(t, p.today);
    return <li key={t.id} className="flex gap-3 border-b py-2.5" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }} data-testid="task-row" data-task-id={t.id}>
      <Check2 task={t} toggle={p.toggle} k={k} square color={late ? k.late : undefined} />
      <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left text-[14px] leading-[1.35]" aria-label={`Open ${t.title}`} style={{ color: t.done ? "#9b9a97" : k.ink, textDecoration: t.done ? "line-through" : undefined }}>
        {t.title}
        {(late || (t.dueDate && view !== "today") || t.priority === "high") && !t.done && <span className="mt-[3px] block text-[12px]" style={{ color: late ? k.late : k.muted }}>{t.dueDate ? friendlyDate(t.dueDate, p.today) : ""}{t.dueTime && view !== "today" ? ` · ${clock12(t.dueTime)}` : ""}{t.priority === "high" ? <>{t.dueDate ? " · " : ""}<b className="font-semibold">High</b></> : null}</span>}
      </button>{right}
    </li>;
  };
  const group = (title: string, xs: Task[], color = k.muted, timeRight = false) => xs.length > 0 && <section aria-label={title}>
    <p className="mb-0.5 mt-3.5 text-[12px] font-semibold" style={{ color }}>{title} · {xs.length}</p>
    <ul>{xs.map((t) => row(t, timeRight && t.dueTime ? <span className="shrink-0 pt-0.5 text-[12px]" style={{ color: k.muted }}>{clock12(t.dueTime).replace(/ ?[AP]M$/, "")}</span> : undefined))}</ul></section>;
  const byDay = (xs: Task[]) => { const days = [...new Set(xs.map((t) => t.dueDate))]; return days.map((d) => group(friendlyDate(d, p.today), xs.filter((t) => t.dueDate === d), k.muted, true)); };
  return <div className="rounded-[20px] bg-white px-[18px] pb-6 pt-5 lg:px-10 lg:pt-7" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-quietList">
    <div className="mx-auto max-w-[680px]">
      <div className="flex items-center gap-2"><h2 className="m-0 flex-1 text-[32px] font-bold tracking-[-0.01em] lg:text-[40px]">Tasks</h2><DesignTools p={p} k={k} /></div>
      <div className="mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">{views.map((x) => <button key={x.v} type="button" onClick={() => p.setView(x.v)} aria-pressed={view === x.v}
        className="min-h-[30px] shrink-0 rounded-full px-3 text-[13px]" style={view === x.v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised, color: k.ink }}>{x.label}</button>)}</div>
      {view !== "completed" && <AddRow p={p} k={k} highlight placeholder={`+ ${p.quickPlaceholder}`} className="mt-3.5 rounded-[10px] px-3 py-2.5" style={{ border: "1px dashed var(--tdc-dcdce0,#dcdce0)" }} inputClass="min-h-6 text-[14px] placeholder:text-[color:#6b6a66]" />}
      <div className="mt-1">
        {view === "today" && <>{group("Late", g.overdue, k.late)}{group("Today", [...g.today, ...g.doneToday.filter((t) => t.dueDate === p.today)], k.muted, true)}
          {!g.overdue.length && !g.today.length && <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>{p.empty}</p>}</>}
        {view === "upcoming" && (upcoming.length ? byDay(upcoming) : <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>Nothing scheduled ahead yet.</p>)}
        {view === "all" && <>{group("Late", g.overdue, k.late)}{group("Today", g.today, k.muted, true)}{group("Upcoming", upcoming)}{group("No date", g.someday)}</>}
        {view === "completed" && (mine.filter((t) => t.done).length ? group("Done", mine.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 60)) : <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>Finished to-dos show here.</p>)}
      </div>
    </div>
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 2 · Today's progress ────────────────────────────────────────────────────

/** A row you can swipe: right to finish it, left to move it to tomorrow. */
function SwipeRow({ children, onRight, onLeft, k }: { children: ReactNode; onRight: () => void; onLeft: () => void; k: Tokens }) {
  const [dx, setDx] = useState(0);
  const s = useRef<{ x: number; y: number; on: boolean; id: number } | null>(null);
  const down = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest("input,label")) return; s.current = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId }; };
  const move = (e: React.PointerEvent) => {
    const c = s.current; if (!c) return;
    const x = e.clientX - c.x, y = e.clientY - c.y;
    if (!c.on) { if (Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.4) { c.on = true; (e.currentTarget as HTMLElement).setPointerCapture?.(c.id); } else if (Math.abs(y) > 12) { s.current = null; return; } else return; }
    setDx(Math.max(-150, Math.min(150, x)));
  };
  const up = () => { const c = s.current; s.current = null; if (c?.on) { if (dx > 90) onRight(); else if (dx < -90) onLeft(); } setDx(0); };
  return <div className="relative -mx-[18px] overflow-hidden lg:mx-0" data-testid="swipe-row">
    {dx > 0 && <div className="absolute inset-0 flex items-center pl-[22px] text-[13px] font-semibold text-white" style={{ background: "var(--tdc-37352f,#37352f)" }}>Done</div>}
    {dx < 0 && <div className="absolute inset-0 flex items-center justify-end pr-[22px] text-[13px] font-semibold text-white" style={{ background: "#b45309" }}>Tomorrow</div>}
    <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="relative bg-white px-[18px] lg:px-0"
      style={{ transform: `translateX(${dx}px)`, transition: s.current?.on ? "none" : "transform .18s ease", touchAction: "pan-y", boxShadow: dx ? (dx > 0 ? "-6px 0 14px rgba(0,0,0,.08)" : "6px 0 14px rgba(0,0,0,.08)") : undefined, color: k.ink }}>{children}</div>
  </div>;
}

export function Ring({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const det = useOpen(p);
  const [showDone, setShowDone] = useState(false);
  const r = ringOf(p.tasks, p.today, p.listId);
  const g = dayGroups(p.tasks, p.today, p.listId);
  const done = doneToday(p);
  const tomorrow = open(p.tasks.filter(inList(p))).filter((t) => t.dueDate === addDays(p.today, 1)).sort(byDue);
  const d = new Date(`${p.today}T12:00:00`);
  const allDone = r.total > 0 && r.left === 0;
  const later = (t: Task) => { const was = t.dueDate; p.act.patch(t.id, { dueDate: addDays(p.today, 1) }); p.toast(`Moved to tomorrow · ${t.title}`, [{ label: "Undo", run: () => p.act.patch(t.id, { dueDate: was }) }]); };
  const line = (t: Task, late = false) => <SwipeRow key={t.id} k={k} onRight={() => !t.done && p.toggle(t)} onLeft={() => later(t)}>
    <div className="flex items-center gap-3 border-b py-[11px]" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }} data-testid="task-row" data-task-id={t.id}>
      <Check2 task={t} toggle={p.toggle} k={k} size={20} color={late ? k.late : undefined} />
      <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left text-[14px] leading-[1.35]" style={{ color: t.done ? "#9b9a97" : k.ink, textDecoration: t.done ? "line-through" : undefined }}>{t.title}</button>
      {t.priority === "high" && !t.done && <span className="text-[11px] font-semibold" style={{ color: "#b42318" }}>HIGH</span>}
      {t.dueTime && <span className="text-[12px]" style={{ color: t.done ? "#9b9a97" : k.muted }}>{clock12(t.dueTime).replace(/ ?[AP]M$/, "")}</span>}
    </div></SwipeRow>;
  return <div className="rounded-[20px] bg-white px-[18px] pb-6 pt-5 lg:px-10 lg:pt-7" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-ring">
    <div className="mx-auto max-w-[640px]">
      <div className="flex items-center gap-2">
        <label className="relative"><span className="sr-only">List</span><select value={p.listId} onChange={(e) => p.setList(e.target.value)} className="min-h-[30px] appearance-none rounded-lg pl-3 pr-7 text-[13px] outline-none" style={{ background: k.raised, color: k.ink }}>
          <option value="all">All lists</option>{p.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1.5 text-[11px]">▾</span></label>
        <span className="flex-1" /><DesignTools p={p} k={k} />
      </div>
      <div className="mt-4 flex items-center gap-4 rounded-[14px] border p-4" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }} data-testid="ring-card">
        <div className="flex-1"><p className="m-0 text-[13px]" style={{ color: k.muted }}>{d.toLocaleDateString("en-US", { weekday: "long" })}</p>
          <p className="m-0 mt-0.5 text-[40px] font-bold leading-none tracking-[-0.03em]">{d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>
          <p className="m-0 mt-2 text-[13px]" style={{ color: k.muted }}>{r.total ? `${r.done} of ${r.total} done` : "Nothing due today"}{r.late ? ` · ${r.late} late` : ""}</p></div>
        <div role="progressbar" aria-valuenow={r.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Today's to-dos done" className="grid h-[74px] w-[74px] place-items-center rounded-full"
          style={{ background: allDone ? "var(--tdc-37352f,#37352f)" : `conic-gradient(var(--tdc-37352f,#37352f) 0 ${r.pct}%, var(--tdc-ebebea,#ebebea) ${r.pct}% 100%)` }}>
          {allDone ? <span className="text-[15px] font-bold text-white">100%</span> : <span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-white text-[15px] font-bold">{r.pct}%</span>}</div>
      </div>
      {!allDone && <AddRow p={p} k={k} extra={{ dueDate: p.today }} placeholder={`+ ${p.quickPlaceholder}`} className="mt-3.5 rounded-lg px-3 py-2.5" style={{ background: k.panel }} inputClass="min-h-6 text-[14px] placeholder:text-[color:#6b6a66]" />}
      {allDone ? <>
        <div className="pb-9 pt-12 text-center"><p className="m-0 text-[20px] font-bold">Nothing left for today</p><p className="m-0 mt-1.5 text-[14px]" style={{ color: k.muted }}>{r.done} done.{tomorrow.length ? ` Tomorrow has ${tomorrow.length}.` : ""}</p></div>
        {tomorrow.length > 0 && <><p className="mb-0.5 text-[12px] font-semibold" style={{ color: k.muted }}>Tomorrow · {tomorrow.length}</p><div>{tomorrow.map((t) => line(t))}</div></>}
        <button type="button" onClick={() => setShowDone((v) => !v)} className="mt-4 min-h-10 text-[13px]" style={{ color: k.muted }}>{showDone ? "Hide" : "Show"} {r.done} done today ›</button>
        {showDone && <div>{done.map((t) => line(t))}</div>}
      </> : <>
        {g.overdue.length > 0 && <><div className="mb-0.5 mt-4 flex items-center"><p className="m-0 flex-1 text-[12px] font-semibold" style={{ color: k.late }}>Late · {g.overdue.length}</p>
          <button type="button" onClick={() => { const was = g.overdue.map((t) => [t.id, t.dueDate] as const); was.forEach(([id]) => p.act.patch(id, { dueDate: p.today })); p.toast(`Moved ${was.length} to today`, [{ label: "Undo", run: () => was.forEach(([id, d0]) => p.act.patch(id, { dueDate: d0 })) }]); }} className="min-h-8 text-[12px]" style={{ color: k.muted }} data-testid="ring-move-late">Move all to today</button></div>
          <div>{g.overdue.map((t) => line(t, true))}</div></>}
        <p className="mb-0.5 mt-4 text-[12px] font-semibold" style={{ color: k.muted }}>Today · {g.today.length}</p>
        <div>{[...g.today, ...done.filter((t) => t.dueDate === p.today)].sort(byDue).map((t) => line(t))}</div>
        {!g.today.length && !g.overdue.length && <p className="py-8 text-center text-[14px]" style={{ color: k.muted }}>{p.empty}</p>}
        <p className="mt-3 text-center text-[12px]" style={{ color: "#9b9a97" }}>Swipe right to finish · left for tomorrow</p>
      </>}
    </div>
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 3 · Lists overview ──────────────────────────────────────────────────────

type FPage = "today" | "late" | "upcoming" | "all" | string;
export function FinderLists({ p }: { p: DesignProps }) {
  const k = tok("finder", p.night);
  const det = useOpen(p);
  const hold = useHoldMenu();
  const datePick = useDatePick((id, date) => p.act.patch(id, { dueDate: date }));
  const [page, setPage] = useState<FPage | null>(null);
  const [q, setQ] = useState("");
  const [newList, setNewList] = useState<string | null>(null);
  const live = p.tasks.filter((t) => !t.archived);
  const undone = open(live);
  const late = undone.filter((t) => dueState(t.dueDate, p.today) === "overdue").sort(byDue);
  const tod = undone.filter((t) => t.dueDate === p.today).sort(byDue);
  const up = undone.filter((t) => t.dueDate > p.today).sort(byDue);
  const shown = page ?? "today";
  // Each tile's own symbol in its color, like Reminders on a Mac (plain dots read as unfinished, Dec 5, 2026).
  const tiles: { id: FPage; name: string; n: number; color: string; Icon: typeof Search }[] = [
    { id: "today", name: "Today", n: tod.length + late.length, color: "#0a84ff", Icon: CalendarDays }, { id: "late", name: "Late", n: late.length, color: "#ff3b30", Icon: AlarmClock },
    { id: "upcoming", name: "Upcoming", n: up.length, color: "#ff9500", Icon: CalendarClock }, { id: "all", name: "All", n: undone.length, color: "#5e5ce6", Icon: Inbox },
  ];
  const titleOf = (id: FPage) => tiles.find((t) => t.id === id)?.name || p.lists.find((l) => l.id === id)?.name || "Tasks";
  const sections = (id: FPage): { title: string; color: string; tasks: Task[] }[] => {
    if (q.trim()) { const s = q.trim().toLowerCase(); return [{ title: "RESULTS", color: k.muted, tasks: undone.filter((t) => `${t.title} ${t.notes || ""}`.toLowerCase().includes(s)) }]; }
    if (id === "today") return [{ title: "LATE", color: k.late, tasks: late }, { title: "TODAY", color: k.muted, tasks: [...tod, ...doneToday({ ...p, listId: "all" }).filter((t) => t.dueDate === p.today)] }];
    if (id === "late") return [{ title: "LATE", color: k.late, tasks: late }];
    if (id === "upcoming") return [...new Set(up.map((t) => t.dueDate))].map((d) => ({ title: friendlyDate(d, p.today).toUpperCase(), color: k.muted, tasks: up.filter((t) => t.dueDate === d) }));
    if (id === "all") return [{ title: "ALL", color: k.muted, tasks: [...undone].sort(byDue) }];
    return [{ title: "", color: k.muted, tasks: undone.filter((t) => t.listId === id).sort(byDue) }];
  };
  const listView = (id: FPage, phone: boolean) => <div>
    {phone && <button type="button" onClick={() => { setPage(null); setQ(""); }} className="min-h-10 text-[16px]" style={{ color: k.accent }}>‹ Tasks</button>}
    <h2 className="m-0 mb-3.5 mt-2 px-0.5 text-[32px] font-bold"><span style={{ color: k.accent }}>{q.trim() ? "Search" : titleOf(id)}</span></h2>
    {sections(id).map((s, i) => s.tasks.length > 0 && <section key={i} aria-label={s.title || titleOf(id)}>
      {s.title && <p className="mb-1.5 mt-4 px-1 text-[13px] font-bold" style={{ color: s.color }}>{s.title}</p>}
      <ul className="overflow-hidden rounded-[12px] bg-white">{s.tasks.map((t) => {
        const l = isLate(t, p.today);
        return <li key={t.id} {...hold.bind(t.id)} className="flex gap-3 border-b px-3.5 py-3 text-[15px] last:border-b-0" style={{ borderColor: k.line }} data-testid="task-row" data-task-id={t.id}>
          <Check2 task={t} toggle={p.toggle} k={k} size={22} color="var(--tdc-c7c7cc,#c7c7cc)" />
          <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left" style={{ color: t.done ? "#8e8e93" : k.ink }}>{t.title}
            {(l || (t.dueDate && id !== "today")) && !t.done && <span className="block text-[13px]" style={{ color: l ? k.late : "#8e8e93" }}>{friendlyDate(t.dueDate, p.today)}{t.priority === "high" ? " · !!!" : ""}</span>}</button>
          {t.dueTime && id === "today" && !l && <span className="text-[14px]" style={{ color: "#8e8e93" }}>{clock12(t.dueTime).replace(/ ?[AP]M$/, "")}</span>}
        </li>;
      })}</ul></section>)}
    {sections(id).every((s) => !s.tasks.length) && <p className="px-1 py-8 text-center text-[15px]" style={{ color: k.muted }}>Nothing here.</p>}
    <AddRow p={p} k={k} placeholder="+ New to-do" extra={p.lists.some((l) => l.id === id) ? { listId: id } : id === "today" ? { dueDate: p.today } : {}} className="mt-3 px-1" inputClass="min-h-10 text-[15px] placeholder:text-[color:#0a84ff]" />
  </div>;
  const home = <div>
    <div className="flex items-center gap-2"><h2 className="m-0 mb-3 flex-1 px-0.5 text-[32px] font-bold">Tasks</h2><DesignTools p={p} k={k} /></div>
    <label className="mb-3.5 flex items-center gap-2 rounded-[10px] px-3 text-[15px]" style={{ background: "var(--tdc-e3e3e8,#e3e3e8)", color: "#8e8e93" }}><Search className="h-4 w-4" aria-hidden="true" />
      <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value) setPage((x) => x ?? "all"); }} placeholder="Search" aria-label="Search to-dos" className="min-h-[38px] flex-1 bg-transparent outline-none" style={{ color: k.ink }} /></label>
    <div className="grid grid-cols-2 gap-2.5">{tiles.map((t) => <button key={t.id} type="button" onClick={() => { setPage(t.id); setQ(""); }} aria-pressed={shown === t.id && !!page}
      className="rounded-[12px] bg-white p-3 text-left shadow-[0_1px_2px_rgba(0,0,0,.04)]" style={shown === t.id && page ? { boxShadow: `inset 0 0 0 2px ${t.color}` } : undefined} data-testid={`finder-tile-${t.id}`}>
      <span className="flex items-start justify-between"><span className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ background: t.color }}><t.Icon className="h-[17px] w-[17px]" strokeWidth={2.2} /></span><b className="text-[24px] font-bold leading-none tracking-[-0.01em]">{t.n}</b></span>
      <span className="mt-2.5 block text-[14px] font-semibold" style={{ color: k.muted }}>{t.name}</span></button>)}</div>
    <p className="mb-1.5 mt-5 px-1 text-[13px] font-bold" style={{ color: k.muted }}>MY LISTS</p>
    <ul className="overflow-hidden rounded-[12px] bg-white">{p.lists.map((l) => <li key={l.id}><button type="button" onClick={() => { setPage(l.id); setQ(""); }} className="flex w-full items-center gap-3 border-b px-3.5 py-3 text-left text-[16px]" style={{ borderColor: k.line, background: shown === l.id ? "var(--tdc-eef5ff,#eef5ff)" : undefined }}>
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white" style={{ background: l.color }}><ListIcon className="h-[15px] w-[15px]" strokeWidth={2.4} /></span><span className="flex-1">{l.name}</span><span style={{ color: "#8e8e93" }}>{undone.filter((t) => t.listId === l.id).length} ›</span></button></li>)}
      {!p.lists.length && <li className="px-3.5 py-3 text-[15px]" style={{ color: k.muted }}>No lists yet</li>}</ul>
    {newList === null ? <button type="button" onClick={() => setNewList("")} className="mt-3 min-h-10 px-1 text-[15px]" style={{ color: k.accent }}>+ New list</button>
      : <form onSubmit={(e) => { e.preventDefault(); if (newList.trim()) { const id = p.act.addList(newList.trim()); setPage(id); } setNewList(null); }} className="mt-3 flex gap-2"><input autoFocus value={newList} onChange={(e) => setNewList(e.target.value)} onBlur={() => !newList.trim() && setNewList(null)} placeholder="List name" aria-label="New list name" className="min-h-10 flex-1 rounded-[10px] bg-white px-3 text-[15px] outline-none" /><button type="submit" className="rounded-[10px] px-3 text-[15px] font-semibold text-white" style={{ background: k.accent }}>Add</button></form>}
  </div>;
  const menuTask = hold.menu ? p.tasks.find((t) => t.id === hold.menu!.id) : null;
  return <div className="rounded-[20px] px-4 pb-6 pt-5 lg:p-6" style={{ background: k.bg, fontFamily: k.font, color: k.ink }} data-testid="design-finderLists">
    <div className="lg:hidden">{page === null && !q ? home : listView(shown, true)}</div>
    <div className="hidden gap-6 lg:grid lg:grid-cols-[300px_minmax(0,1fr)]"><div>{home}</div><div className="min-w-0">{listView(shown, false)}</div></div>
    <PopMenu at={hold.menu} onClose={() => hold.setMenu(null)} k={k} label="To-do options" finder items={menuTask ? taskMenu(p, menuTask, () => datePick.pick(menuTask.id)) : []} />
    {datePick.node}
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="finder" />}</Sheet>
  </div>;
}

// ─── 4 · To do, Doing, Done ──────────────────────────────────────────────────

const COLS: { id: TaskStatus; name: string }[] = [{ id: "todo", name: "To do" }, { id: "doing", name: "Doing" }, { id: "done", name: "Done" }];
export function LilacBoard({ p }: { p: DesignProps }) {
  const k = tok("lilac", p.night);
  const det = useOpen(p);
  const [card, setCard] = useState<string | null>(null);
  const [mode, setMode] = useState<"board" | "list" | "today">("board");
  const [moving, setMoving] = useState<{ x: number; y: number } | null>(null);
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const cols = COLS.map((c) => ({ ...c, tasks: (c.id === "done" ? mine.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 12) : mine.filter((t) => statusOf(t) === c.id).sort(byDue)) }));
  const moveTo = (id: string, to: string) => {
    const t = p.tasks.find((x) => x.id === id); if (!t || statusOf(t) === to) return;
    if (to === "done") { if (!t.done) p.toggle(t); return; }
    if (t.done) p.toggle(t);
    p.act.patch(id, { status: to === "doing" ? "doing" : undefined });
  };
  const { drag, grab } = useDrag(moveTo);
  const meta = (t: Task) => {
    const l = isLate(t, p.today);
    return <p className="m-0 mt-2 flex flex-wrap gap-1.5 text-[12px]" style={{ color: l ? k.late : k.muted }}>{l ? <span>Late · {friendlyDate(t.dueDate, p.today)}</span> : t.dueDate ? <span>{when(t, p.today)}</span> : null}{t.priority === "high" && !t.done && <span className="rounded px-1.5" style={{ background: "var(--tdc-fbe4e2,#fbe4e2)", color: k.late }}>High</span>}{(t.steps?.length ?? 0) > 0 && <span>{t.steps!.filter((s) => s.done).length}/{t.steps!.length} steps</span>}</p>;
  };
  const cardEl = (t: Task) => <div key={t.id} {...grab(t.id, t.title)} className="rounded-[14px] bg-white p-3 shadow-[0_1px_4px_rgba(42,31,90,.08)] data-[dragging]:opacity-40" data-testid="task-row" data-task-id={t.id}>
    <button type="button" onClick={() => setCard(t.id)} className="block w-full text-left text-[14px] leading-[1.35]" style={{ color: t.done ? k.muted : k.ink, textDecoration: t.done ? "line-through" : undefined }}>{t.title}</button>{meta(t)}</div>;
  const cur = card ? p.tasks.find((t) => t.id === card) : null;
  const curList = cur ? p.lists.find((l) => l.id === cur.listId) : null;
  return <div className="rounded-[26px] p-2.5 lg:p-3.5" style={{ background: k.bg, fontFamily: k.font, color: k.ink }} data-testid="design-lilacBoard">
    <div className="rounded-[22px] bg-white pb-5 pl-4 pt-[18px] lg:px-6 lg:pt-6">
      <div className="flex items-center gap-2 pr-4 lg:pr-0"><h2 className="m-0 flex-1 text-[30px] font-bold">Tasks</h2><DesignTools p={p} k={k} /></div>
      <div className="mb-3.5 mt-3 flex gap-1.5">{(["board", "list", "today"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className="min-h-[30px] rounded-full px-3 text-[13px] capitalize" style={mode === m ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised, color: k.ink }}>{m}</button>)}</div>
      {mode === "board" ? <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 pr-4 [scrollbar-width:none] lg:grid lg:grid-cols-3 lg:overflow-visible lg:pr-0">
        {cols.map((c) => <section key={c.id} aria-label={c.name} data-drop={c.id} className="flex w-[272px] shrink-0 snap-start flex-col gap-2 rounded-[18px] p-3 lg:w-auto"
          style={{ background: drag && drag.over === c.id ? "var(--tdc-f1edfd,#f1edfd)" : k.panel, outline: drag && drag.over === c.id ? "2px dashed var(--tdc-b9aef0,#b9aef0)" : undefined }}>
          <p className="m-0 mx-0.5 mb-0.5 text-[13px] font-bold">{c.name} <span className="font-normal" style={{ color: k.muted }}>· {c.tasks.length}</span></p>
          {c.tasks.map(cardEl)}
          {c.id === "todo" && <AddRow p={p} k={k} placeholder="+ Add a card" className="px-1" inputClass="min-h-9 text-[13px] font-semibold placeholder:text-[color:#5b4bc4]" />}
          {!c.tasks.length && c.id !== "todo" && <p className="m-0 px-1 py-3 text-[13px]" style={{ color: k.muted }}>{drag ? "Drop here" : c.id === "doing" ? "Drag a card here while you work on it" : "Nothing done yet"}</p>}
        </section>)}
      </div> : <ul className="pr-4 lg:pr-0">{(mode === "today" ? dayGroups(p.tasks, p.today, p.listId) : null) ? [...dayGroups(p.tasks, p.today, p.listId).overdue, ...dayGroups(p.tasks, p.today, p.listId).today].map((t) => <li key={t.id} className="mb-1.5 flex gap-2.5 rounded-[14px] p-3" style={{ background: k.panel }} data-testid="task-row"><Check2 task={t} toggle={p.toggle} k={k} color="var(--tdc-b9aef0,#b9aef0)" /><button type="button" onClick={() => setCard(t.id)} className="flex-1 text-left text-[14px]">{t.title}{meta(t)}</button></li>)
        : open(mine).sort(byDue).map((t) => <li key={t.id} className="mb-1.5 flex gap-2.5 rounded-[14px] p-3" style={{ background: k.panel }} data-testid="task-row"><Check2 task={t} toggle={p.toggle} k={k} color="var(--tdc-b9aef0,#b9aef0)" /><button type="button" onClick={() => setCard(t.id)} className="flex-1 text-left text-[14px]">{t.title}{meta(t)}</button></li>)}
        {mode === "list" && <AddRow p={p} k={k} placeholder="+ Add a to-do" className="px-1" inputClass="min-h-10 text-[14px] font-semibold placeholder:text-[color:#5b4bc4]" />}</ul>}
      {mode === "board" && <p className="m-0 mt-2 pr-4 text-[12px] lg:pr-0" style={{ color: k.muted }}>Hold a card and drag it to another column.</p>}
    </div>
    <DragGhost drag={drag} k={k} />
    {cur && <div className="fixed inset-0 z-[70]" style={{ fontFamily: k.font }}>
      <div className="absolute inset-0 bg-[rgba(42,31,90,.18)]" onClick={() => setCard(null)} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Card" className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] rounded-[26px] p-[18px] shadow-[0_18px_44px_rgba(42,31,90,.25)] lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-[420px] lg:-translate-x-1/2 lg:-translate-y-1/2" style={{ background: k.bg, color: k.ink }} data-testid="lilac-card">
        <p className="m-0 text-[12px]" style={{ color: k.muted }}>{COLS.find((c) => c.id === statusOf(cur))?.name}{curList ? ` · ${curList.name}` : ""}</p>
        <h3 className="m-0 mb-3.5 mt-1.5 text-[20px] font-bold leading-[1.3]">{cur.title}</h3>
        <div className="rounded-[16px] bg-white px-3.5 py-1 text-[14px]">
          <p className="m-0 flex border-b py-2.5" style={{ borderColor: k.line }}><span className="flex-1" style={{ color: k.muted }}>Due</span><span style={{ color: isLate(cur, p.today) ? k.late : k.ink }}>{cur.dueDate ? `${friendlyDate(cur.dueDate, p.today)}${isLate(cur, p.today) ? " · late" : ""}` : "No date"}</span></p>
          <p className="m-0 flex border-b py-2.5" style={{ borderColor: k.line }}><span className="flex-1" style={{ color: k.muted }}>Priority</span><span>{cur.priority === "high" ? "High" : "Normal"}</span></p>
          <p className="m-0 flex py-2.5"><span className="flex-1" style={{ color: k.muted }}>Steps</span><span>{cur.steps?.length ? `${cur.steps.filter((s) => s.done).length} of ${cur.steps.length}` : "None"}</span></p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => { p.toggle(cur); setCard(null); }} className="min-h-12 rounded-[16px] text-[13px] font-semibold text-white" style={{ background: "#5b4bc4" }}>{cur.done ? "Not done" : "Done"}</button>
          <button type="button" onClick={() => { p.act.patch(cur.id, { dueDate: addDays(p.today, 1) }); setCard(null); }} className="min-h-12 rounded-[16px] bg-white text-[13px] font-semibold">Tomorrow</button>
          <button type="button" onClick={(e) => setMoving({ x: e.clientX, y: e.clientY })} className="min-h-12 rounded-[16px] bg-white text-[13px] font-semibold">Move</button>
        </div>
        <button type="button" onClick={() => { const id = cur.id; setCard(null); det.show(id); }} className="mt-2 min-h-10 w-full text-[13px] font-semibold" style={{ color: k.accent }}>All details</button>
      </div>
      <PopMenu at={moving} onClose={() => setMoving(null)} k={k} label="Move to" items={[
        ...COLS.filter((c) => c.id !== statusOf(cur)).map((c) => ({ label: `To ${c.name}`, run: () => { moveTo(cur.id, c.id); setCard(null); } })),
        ...p.lists.map((l, i) => ({ label: `To the list ${l.name}`, run: () => p.act.patch(cur.id, { listId: l.id }), sep: i === 0, on: cur.listId === l.id })),
      ]} />
    </div>}
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="lilac" />}</Sheet>
  </div>;
}

// ─── 5 · Day timeline (white like the others, Dec 5, 2026) ────────────────────────────────────────────────

export function NightAgenda({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const det = useOpen(p);
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState(p.today);
  const [focus, setFocus] = useState<number | null>(null);
  const [untimed, setUntimed] = useState(false);
  const days = schoolWeek(p.today, week);
  useEffect(() => { if (!days.includes(day)) setDay(week === 0 && days.includes(p.today) ? p.today : days[0]); }, [week]); // eslint-disable-line react-hooks/exhaustive-deps
  const dots = weekDots(p.tasks, days, p.today, p.listId);
  const plan = weekPlan(p.tasks, days, p.listId);
  const tl = timeline(p.tasks, day, p.listId);
  const lateN = open(p.tasks.filter(inList(p))).filter((t) => t.dueDate && t.dueDate < p.today && t.dueDate >= schoolWeek(p.today)[0]).length;
  const allLate = open(p.tasks.filter(inList(p))).filter((t) => t.dueDate && t.dueDate < p.today);
  const queue = useMemo(() => focusQueue(p.tasks, p.today, p.listId), [p.tasks, p.today, p.listId]);
  const sx = useRef<number | null>(null);
  const month = new Date(`${days[0]}T12:00:00`).toLocaleDateString("en-US", { month: "long" });
  const colorOf = (t: Task) => (t.done ? "var(--tdc-d3d2ce,#d3d2ce)" : p.lists.find((l) => l.id === t.listId)?.color || k.accent);
  if (focus !== null) {
    const t = queue[Math.min(focus, queue.length - 1)];
    return <div className="flex min-h-[560px] flex-col rounded-[20px] px-6 pb-8 pt-6" style={{ background: k.bg, color: k.ink, fontFamily: k.font }} data-testid="design-nightAgenda-focus">
      <div className="flex items-center"><p className="m-0 flex-1 text-[13px]" style={{ color: k.muted }}>{t ? `Focus · ${Math.min(focus, queue.length - 1) + 1} of ${queue.length}` : "Focus"}</p><button type="button" onClick={() => setFocus(null)} className="min-h-10 text-[14px] font-semibold" style={{ color: k.accent }}>Close</button></div>
      <div className="mt-3 h-1 rounded-full" style={{ background: k.raised }}><div className="h-1 rounded-full" style={{ width: `${queue.length ? (Math.min(focus, queue.length) / queue.length) * 100 : 100}%`, background: k.accent }} /></div>
      {t ? <><div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center py-10">
          <p className="m-0 text-[13px]" style={{ color: isLate(t, p.today) ? k.late : k.muted }}>{isLate(t, p.today) ? `Late · ${friendlyDate(t.dueDate, p.today)}` : when(t, p.today) || "Today"}{t.priority === "high" ? " · High" : ""}</p>
          <h2 className="m-0 mt-2.5 text-[30px] font-bold leading-[1.2]">{t.title}</h2>
          {nextStep(t) && <p className="m-0 mt-3.5 text-[14px]" style={{ color: k.muted }}>Next step: {nextStep(t)!.title}</p>}
        </div>
        <div className="mx-auto flex w-full max-w-[560px] gap-2.5"><button type="button" onClick={() => p.toggle(t)} className="min-h-[52px] flex-1 rounded-[14px] text-[15px] font-bold" style={{ background: k.ink, color: "var(--tdc-ffffff,#ffffff)" }}>Done</button>
          <button type="button" onClick={() => setFocus((f) => (f ?? 0) + 1)} className="min-h-[52px] flex-1 rounded-[14px] text-[15px] font-semibold" style={{ background: k.raised }}>Later</button></div></>
        : <div className="flex flex-1 flex-col items-center justify-center text-center"><p className="m-0 text-[20px] font-bold">Nothing left to focus on</p><p className="m-0 mt-1.5 text-[14px]" style={{ color: k.muted }}>Late and today's to-dos are done.</p></div>}
    </div>;
  }
  return <div className="rounded-[20px] px-[18px] pb-6 pt-5 lg:px-8 lg:pt-7" style={{ background: k.bg, color: k.ink, fontFamily: k.font, colorScheme: "light" }} data-testid="design-nightAgenda">
    <div className="flex items-center gap-2"><h2 className="m-0 flex-1 text-[30px] font-bold">{week === 0 ? month : week === 1 ? "Next week" : `${shortDay(days[0])} – ${shortDay(days[4])}`}</h2>
      <button type="button" onClick={() => setFocus(0)} className="min-h-10 rounded-full px-3.5 text-[13px] font-semibold" style={{ background: k.raised }} data-testid="agenda-focus">Focus</button><DesignTools p={p} k={k} /></div>
    <div className="mt-3.5 flex items-center gap-1.5">
      <button type="button" onClick={() => setWeek((w) => w - 1)} aria-label="Week before" className="hidden h-10 w-8 items-center justify-center rounded-lg lg:inline-flex" style={{ color: k.muted }}><ChevronLeft className="h-5 w-5" /></button>
      <div className="grid flex-1 grid-cols-5 gap-1.5 text-center" onTouchStart={(e) => { sx.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (sx.current != null) { const dx = e.changedTouches[0].clientX - sx.current; if (dx < -50) setWeek((w) => w + 1); if (dx > 50) setWeek((w) => w - 1); } sx.current = null; }} data-testid="agenda-strip">
        {days.map((d, i) => { const on = d === day && week === 0 || (week !== 0 && false); const dd = new Date(`${d}T12:00:00`);
          return <button key={d} type="button" onClick={() => { setDay(d); if (week !== 0) setWeek(0); }} aria-pressed={on} className="rounded-[12px] py-2" style={on ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : undefined}>
            <span className="block text-[11px]" style={{ color: on ? "var(--tdc-ffffff,#ffffff)" : k.muted }}>{dd.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <span className="my-1 block text-[17px] font-semibold">{dd.getDate()}</span>
            <span aria-hidden="true" className="inline-block h-[5px] w-[5px] rounded-full" style={{ background: dots[i] === "late" ? k.late : dots[i] === "some" ? (on ? "var(--tdc-ffffff,#ffffff)" : k.muted) : "var(--tdc-d9d8d4,#d9d8d4)" }} /></button>; })}
      </div>
      <button type="button" onClick={() => setWeek((w) => w + 1)} aria-label="Next week" className="hidden h-10 w-8 items-center justify-center rounded-lg lg:inline-flex" style={{ color: k.muted }}><ChevronRight className="h-5 w-5" /></button>
    </div>
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
      {week === 0 ? <div>
        {allLate.length > 0 && <p className="m-0 mb-2 mt-4 flex items-center rounded-[10px] px-3 py-2.5 text-[13px]" style={{ background: "var(--tdc-fbeeed,#fbeeed)", color: k.late }}><span className="flex-1">{lateN || allLate.length} late{lateN ? " from this week" : ""}</span>
          <button type="button" onClick={() => { const was = allLate.map((t) => [t.id, t.dueDate] as const); was.forEach(([id]) => p.act.patch(id, { dueDate: p.today })); p.toast(`Moved ${was.length} to today`, [{ label: "Undo", run: () => was.forEach(([id, d0]) => p.act.patch(id, { dueDate: d0 })) }]); }} className="min-h-8 font-bold">Move to today</button></p>}
        {tl.timed.map((t) => <div key={t.id} className="flex gap-3 py-2.5" data-testid="task-row" data-task-id={t.id}><span className="w-11 shrink-0 pt-0.5 text-[12px]" style={{ color: k.muted }}>{clock12(t.dueTime!).replace(/ ?[AP]M$/, "")}</span>
          <div className="flex flex-1 items-start gap-2.5 py-0.5 pl-3" style={{ borderLeft: `2px solid ${colorOf(t)}` }}>
            <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left"><span className="block text-[15px]" style={t.done ? { color: k.muted, textDecoration: "line-through" } : undefined}>{t.title}</span>
              {!t.done && p.lists.find((l) => l.id === t.listId) && <span className="mt-[3px] block text-[12px]" style={{ color: k.muted }}>{p.lists.find((l) => l.id === t.listId)!.name}</span>}</button>
            <Check2 task={t} toggle={p.toggle} k={k} /></div></div>)}
        <div className="flex gap-3 py-2.5"><span className="w-11 shrink-0 pt-0.5 text-[12px]" style={{ color: k.muted }}>Any</span>
          <div className="flex-1 py-0.5 pl-3" style={{ borderLeft: "2px solid var(--tdc-d3d2ce,#d3d2ce)" }}><button type="button" onClick={() => setUntimed((v) => !v)} className="text-left text-[15px]">{tl.untimed.length ? `${tl.untimed.length} ${tl.timed.length ? "more " : ""}with no time ${untimed ? "⌄" : "›"}` : "Nothing else today"}</button>
            {untimed && <ul className="mt-2">{tl.untimed.map((t) => <li key={t.id} className="flex items-center gap-2.5 border-b py-2 text-[14px]" style={{ borderColor: k.line }} data-testid="task-row"><Check2 task={t} toggle={p.toggle} k={k} /><button type="button" onClick={() => det.show(t.id)} className="flex-1 text-left">{t.title}</button></li>)}</ul>}</div></div>
        <AddRow p={p} k={k} extra={{ dueDate: day }} placeholder={`+ Add to ${friendlyDate(day, p.today)} (“9:35 science notes”)`} className="mt-2 rounded-[10px] px-3" style={{ background: k.raised }} inputClass="min-h-11 text-[14px] placeholder:text-[color:#9b9a97]" />
      </div> : <WeekList p={p} k={k} plan={plan} open={det.show} />}
      <div className="hidden lg:block">{week === 0 && <><p className="m-0 mb-1 mt-5 text-[12px] font-semibold" style={{ color: k.muted }}>Next week</p><WeekList p={p} k={k} plan={weekPlan(p.tasks, schoolWeek(p.today, 1), p.listId)} open={det.show} compact /></>}</div>
    </div>
    <p className="m-0 mt-4 text-center text-[12px] lg:hidden" style={{ color: k.muted }}>Swipe the days for next week</p>
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function WeekList({ p, k, plan, open: show, compact = false }: { p: DesignProps; k: Tokens; plan: ReturnType<typeof weekPlan>; open: (id: string) => void; compact?: boolean }) {
  return <div className={compact ? "" : "mt-4"}>{plan.days.map((d, i) => <div key={d.day} className="border-t py-3" style={{ borderColor: k.line, borderBottom: i === 4 ? `1px solid ${k.line}` : undefined }} data-testid="agenda-day">
    <div className="flex"><b className="flex-1 text-[15px]">{new Date(`${d.day}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</b><span className="text-[13px]" style={{ color: d.busy ? "#b7791f" : k.muted }}>{d.tasks.length}</span></div>
    {d.busy && <div className="mt-2 h-1.5 rounded-full" style={{ background: k.raised }}><div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, d.tasks.length * 12.5)}%`, background: "#e0a526" }} /></div>}
    {d.tasks.length ? <p className="m-0 mt-2 text-[14px]" style={{ color: k.ink }}>{d.tasks.slice(0, 3).map((t, j) => <span key={t.id}>{j > 0 && " · "}<button type="button" onClick={() => show(t.id)} className="text-left">{t.title}</button></span>)}{d.tasks.length > 3 ? ` · ${d.tasks.length - 3} more` : ""}</p>
      : <p className="m-0 mt-2 text-[14px]" style={{ color: k.muted }}>Nothing yet</p>}
  </div>)}</div>;
}
