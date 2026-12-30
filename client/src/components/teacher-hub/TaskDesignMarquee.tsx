// Tasks in the Marquee look (the owner, Dec 30, 2026: "the theme needs to actually change the todo / calendar"; canvas
// "Arise To Do poster theme", boards "Tasks · night" and "Tasks · day"). The same to-dos, views, add row, Arise and
// detail sheet as Simple list (TaskDesignsA.tsx), drawn the Marquee way: a huge poster-type title with the count left
// today, pill tabs, a round add field, poster-type headings, gray rows with a round check and the time big on the right.
// Black at night, white by day. Every hub draws it, through HubTasks.
import { useState, type ReactNode } from "react";
import { friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { dayGroups } from "@shared/taskDesigns";
import { MARQUEE_TASK_TOKENS } from "@shared/marquee";
import { AddRow, Check2, DesignTools, DetailBody, Sheet, isLate, type DesignProps, type Tokens } from "./TaskDesignParts";

const openOnes = (xs: Task[]) => xs.filter((t) => !t.archived && !t.done);
const inList = (p: DesignProps) => (t: Task) => p.listId === "all" || (t.listId || "") === p.listId;
const byDue = (a: Task, b: Task) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`);

export function MarqueeList({ p }: { p: DesignProps }) {
  const m = MARQUEE_TASK_TOKENS[p.night ? "night" : "day"];
  const k: Tokens = { bg: m.bg, card: m.card, ink: m.ink, muted: m.sub, line: m.line, raised: m.pill, panel: m.card, late: m.late, accent: m.go, accentInk: "#0b0b0d", font: "'Barlow', Arial, Helvetica, sans-serif", dark: p.night };
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? p.tasks.find((t) => t.id === openId) || null : null;
  const g = dayGroups(p.tasks, p.today, p.listId);
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const upcoming = openOnes(mine).filter((t) => t.dueDate > p.today).sort(byDue);
  const left = g.overdue.length + g.today.length;
  const views: { v: "today" | "upcoming" | "all" | "completed"; label: string }[] = [{ v: "today", label: `Today · ${left}` }, { v: "upcoming", label: "Upcoming" }, { v: "all", label: "All" }, { v: "completed", label: "Done" }];
  const view = (["today", "upcoming", "all", "completed"] as const).includes(p.view as "today") ? p.view : "today";
  const row = (t: Task, showTime: boolean) => {
    const late = isLate(t, p.today);
    const sub = !t.done && (late || (t.dueDate && view !== "today")) ? `${t.dueDate ? friendlyDate(t.dueDate, p.today) : ""}${t.dueTime && !showTime ? ` · ${clock12(t.dueTime)}` : ""}` : "";
    return <li key={t.id} className="mqt-row" data-testid="task-row" data-task-id={t.id}>
      <Check2 task={t} toggle={p.toggle} k={k} size={26} color={t.done ? undefined : late ? m.late : m.check} />
      <button type="button" onClick={() => setOpenId(t.id)} className="mqt-row-main" aria-label={`Open ${t.title}`}>
        <span className="mqt-row-title" style={{ color: t.done ? m.sub : m.ink, textDecoration: t.done ? "line-through" : undefined }}>{t.title}</span>
        {(sub || (t.priority === "high" && !t.done)) && <span className="mqt-row-sub" style={{ color: late ? m.late : m.sub }}>{sub}{t.priority === "high" && !t.done ? <>{sub ? " · " : ""}<b>High</b></> : null}</span>}
      </button>
      {showTime && t.dueTime && <span className="mqt-time">{clock12(t.dueTime).replace(/ ?[AP]M$/, "")}</span>}
    </li>;
  };
  const group = (title: string, xs: Task[], color: string = m.ink, timeRight = false): ReactNode => xs.length > 0 && <section aria-label={title} className="mqt-group">
    <h3 className="mqt-h" style={{ color }}>{title} · {xs.length}</h3>
    <ul className="mqt-list">{xs.map((t) => row(t, timeRight))}</ul></section>;
  const byDay = (xs: Task[]) => [...new Set(xs.map((t) => t.dueDate))].map((d) => <div key={d}>{group(friendlyDate(d, p.today), xs.filter((t) => t.dueDate === d), m.ink, true)}</div>);
  const empty = (text: string) => <div className="mqt-empty"><p className="mqt-empty-big">Wide open</p><p className="mqt-empty-line">{text}</p></div>;
  return <div className="mqt" data-mq-night={p.night ? "" : undefined} data-testid="design-marquee">
    <div className="mx-auto max-w-[680px]">
      <div className="mqt-tools"><DesignTools p={p} k={k} /></div>
      <div className="mqt-titlerow"><h2 className="mqt-title">Tasks</h2>{view !== "completed" && <p className="mqt-count" data-testid="marquee-tasks-left">{left === 0 ? "All done" : `${left} today`}</p>}</div>
      <div className="mqt-tabs">{views.map((x) => <button key={x.v} type="button" onClick={() => p.setView(x.v)} aria-pressed={view === x.v}>{x.label}</button>)}</div>
      {view !== "completed" && <AddRow p={p} k={k} highlight placeholder={p.quickPlaceholder} className="mqt-add" inputClass="mqt-add-input" />}
      <div>
        {view === "today" && <>{group("Late", g.overdue, m.late)}{group("Today", g.today, m.ink, true)}
          {!g.overdue.length && !g.today.length && empty(p.empty)}{group("Done today", g.doneToday, m.sub)}</>}
        {view === "upcoming" && (upcoming.length ? byDay(upcoming) : empty("Nothing scheduled ahead yet."))}
        {view === "all" && <>{group("Late", g.overdue, m.late)}{group("Today", g.today, m.ink, true)}{group("Upcoming", upcoming)}{group("No date", g.someday)}{group("Done today", g.doneToday, m.sub)}</>}
        {view === "completed" && (mine.some((t) => t.done) ? group("Done", mine.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 60), m.sub) : empty("Finished to-dos show here."))}
      </div>
    </div>
    <Sheet open={!!opened} onClose={() => setOpenId(null)} k={k} label="To-do">{opened && <DetailBody p={p} task={opened} k={k} onDone={() => setOpenId(null)} actions="quiet" />}</Sheet>
  </div>;
}
