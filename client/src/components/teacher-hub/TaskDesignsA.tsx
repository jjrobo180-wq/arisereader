// The Tasks design (shared/taskDesigns.ts): Simple list, the only one since Dec 13, 2026. It works on a phone and a computer.
import { useState, type ReactNode } from "react";
import { friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { dayGroups } from "@shared/taskDesigns";
import { AddRow, Check2, DesignTools, DetailBody, Sheet, tileTok, tok, isLate, type DesignProps } from "./TaskDesignParts";

const open = (xs: Task[]) => xs.filter((t) => !t.archived && !t.done);
const inList = (p: DesignProps) => (t: Task) => p.listId === "all" || (t.listId || "") === p.listId;
const byDue = (a: Task, b: Task) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`);

/** The open to-do's detail, kept by id so it follows edits. */
function useOpen(p: DesignProps) {
  const [id, setId] = useState<string | null>(null);
  const task = id ? p.tasks.find((t) => t.id === id) || null : null;
  return { id, task, show: setId, close: () => setId(null) };
}

// ─── 1 · Simple list ─────────────────────────────────────────────────────────

export function QuietList({ p }: { p: DesignProps }) {
  const k = p.tile ? tileTok(p.night) : tok("quiet", p.night);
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
  return <div className="rounded-[20px] bg-white px-[18px] pb-6 pt-5 lg:px-10 lg:pt-7" style={{ fontFamily: k.font, color: k.ink, ...(p.tile ? { background: k.bg, borderRadius: 0 } : {}) }} data-testid="design-quietList">
    <div className="mx-auto max-w-[680px]">
      <div className="flex items-center gap-2"><h2 className="m-0 flex-1 text-[32px] font-bold tracking-[-0.01em] lg:text-[40px]">Tasks</h2><DesignTools p={p} k={k} /></div>
      <div className="mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">{views.map((x) => <button key={x.v} type="button" onClick={() => p.setView(x.v)} aria-pressed={view === x.v}
        className="min-h-[30px] shrink-0 rounded-full px-3 text-[13px]" style={view === x.v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised, color: k.ink }}>{x.label}</button>)}</div>
      {view !== "completed" && <AddRow p={p} k={k} highlight placeholder={`+ ${p.quickPlaceholder}`} className="mt-3.5 rounded-[10px] px-3 py-2.5" style={{ border: "1px dashed var(--tdc-dcdce0,#dcdce0)" }} inputClass="min-h-6 text-[14px] placeholder:text-[color:#6b6a66]" />}
      <div className="mt-1">
        {view === "today" && <>{group("Late", g.overdue, k.late)}{group("Today", g.today, k.muted, true)}
          {!g.overdue.length && !g.today.length && <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>{p.empty}</p>}{group("Done today", g.doneToday)}</>}
        {view === "upcoming" && (upcoming.length ? byDay(upcoming) : <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>Nothing scheduled ahead yet.</p>)}
        {view === "all" && <>{group("Late", g.overdue, k.late)}{group("Today", g.today, k.muted, true)}{group("Upcoming", upcoming)}{group("No date", g.someday)}{group("Done today", g.doneToday)}</>}
        {view === "completed" && (mine.filter((t) => t.done).length ? group("Done", mine.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 60)) : <p className="py-10 text-center text-[14px]" style={{ color: k.muted }}>Finished to-dos show here.</p>)}
      </div>
    </div>
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}
