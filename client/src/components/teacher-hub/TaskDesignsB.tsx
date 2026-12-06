// Tasks designs 6–10 (shared/taskDesigns.ts), built from their prototypes: 6 Morning, afternoon, evening, 7 Priority
// boxes, 8 Table, 9 Week planner, 10 By list. Each works on a phone and a computer.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { addDays, friendlyDate } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { QUADS, QUAD_INFO, moveToQuad, quadGroups, schoolWeek, statusOf, listGroups, weekPlan, type Quad, type TaskStatus } from "@shared/taskDesigns";
import { AddRow, Check2, DesignTools, DetailBody, DragGhost, PopMenu, Sheet, TOKENS, tok, isLate, taskMenu, useDatePick, useDrag, useHoldMenu, type DesignProps, type MenuItem, type Tokens } from "./TaskDesignParts";

const open = (xs: Task[]) => xs.filter((t) => !t.archived && !t.done);
const inList = (p: DesignProps) => (t: Task) => p.listId === "all" || (t.listId || "") === p.listId;
const byDue = (a: Task, b: Task) => `${a.dueDate || "9999"}${a.dueTime || "99"}`.localeCompare(`${b.dueDate || "9999"}${b.dueTime || "99"}`);
const hm = (t: Task) => (t.dueTime ? clock12(t.dueTime).replace(/ ?[AP]M$/, "") : "");
const wd = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });
const md = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function useOpen(p: DesignProps) {
  const [id, setId] = useState<string | null>(null);
  const task = id ? p.tasks.find((t) => t.id === id) || null : null;
  return { task, show: setId, close: () => setId(null) };
}
const Empty = ({ k, children }: { k: Tokens; children: ReactNode }) => <p className="py-8 text-center text-[14px]" style={{ color: k.muted }}>{children}</p>;

// ─── 6 · Morning, afternoon, evening ──────────────────────────────────────────────

export function QuietDay({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const det = useOpen(p);
  const [tab, setTab] = useState<"today" | "upcoming" | "someday">("today");
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const todays = mine.filter((t) => t.dueDate === p.today && (!t.done || (t.doneAt || "").slice(0, 10) === p.today)).sort(byDue);
  const late = open(mine).filter((t) => t.dueDate && t.dueDate < p.today).sort(byDue);
  const part = (lo: string, hi: string) => todays.filter((t) => t.dueTime && t.dueTime >= lo && t.dueTime < hi);
  const parts: { name: string; color?: string; tasks: Task[] }[] = [
    { name: "Morning", tasks: part("00:00", "12:00") }, { name: "Afternoon", tasks: part("12:00", "17:00") },
    { name: "This evening", color: "#4b3fc8", tasks: part("17:00", "24:00") }, { name: "Any time", tasks: todays.filter((t) => !t.dueTime) },
  ];
  const upcoming = open(mine).filter((t) => t.dueDate > p.today).sort(byDue);
  const someday = open(mine).filter((t) => !t.dueDate);
  const left = late.length + todays.filter((t) => !t.done).length, doneN = todays.filter((t) => t.done).length;
  const d = new Date(`${p.today}T12:00:00`);
  const row = (t: Task, right: ReactNode = null) => {
    const l = isLate(t, p.today);
    return <li key={t.id} className="flex items-center gap-3 border-b py-2.5 text-[14px] lg:py-2" style={{ borderColor: k.line }} data-testid="task-row" data-task-id={t.id}>
      <Check2 task={t} toggle={p.toggle} k={k} size={17} color={l ? k.late : undefined} />
      <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left" style={t.done ? { color: "#9b9a97", textDecoration: "line-through" } : undefined}>{t.title}</button>
      {right}</li>;
  };
  const head = (name: string, n: number, color?: string, first = false) => <p className={`mb-1 text-[12px] font-semibold lg:text-[13px] ${first ? "mt-1" : "mt-[18px]"}`} style={{ color: color || k.ink }}>{name}<span className="lg:hidden"> · {n}</span></p>;
  const time = (t: Task) => (t.dueTime ? <span className="text-[12px]" style={{ color: t.done ? "#9b9a97" : k.muted }}>{hm(t)}</span> : null);
  const tabBtn = (v: typeof tab, label: string) => <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v} className="min-h-8 rounded-md px-3 text-[13px]" style={tab === v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised, color: k.ink }}>{label}</button>;
  return <div className="rounded-[20px] bg-white px-[18px] pb-6 pt-5 lg:px-10 lg:pt-7" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-quietDay">
    <div className="mx-auto max-w-[640px]">
      <div className="td-tools-row flex items-center gap-2"><span className="flex-1" /><DesignTools p={p} k={k} /></div>
      <div className="mb-1 mt-2.5 flex flex-wrap items-end gap-2 lg:mt-3.5 lg:gap-3">
        <h2 className="m-0 flex-1 text-[32px] font-bold tracking-[-0.02em] lg:text-[40px]">{tab === "today" ? "Today" : tab === "upcoming" ? "Upcoming" : "Someday"}</h2>
        {(["today", "upcoming", "someday"] as const).filter((v) => v !== tab).map((v) => tabBtn(v, v === "today" ? "Today" : v === "upcoming" ? "Upcoming" : "Someday"))}
      </div>
      <p className="m-0 mb-3 text-[13px] lg:mb-4 lg:text-[14px]" style={{ color: k.muted }}>
        {tab === "today" ? <><span className="lg:hidden">{d.toLocaleDateString("en-US", { weekday: "long" })}</span><span className="hidden lg:inline">{d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span> · {left} to do · {doneN} done</>
          : tab === "upcoming" ? `${upcoming.length} coming up` : `${someday.length} with no date`}</p>
      <AddRow p={p} k={k} extra={tab === "today" ? { dueDate: p.today } : {}} placeholder="+ New to-do" className="mb-[18px] rounded-lg border px-2.5 py-[7px]" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }} inputClass="min-h-7 text-[14px] placeholder:text-[color:#9b9a97]" />
      {tab === "today" && <>
        {late.length > 0 && <section aria-label="Late">{head("Late", late.length, k.late, true)}<ul>{late.map((t) => row(t, <span className="hidden text-[12px] lg:inline" style={{ color: k.late }}>{md(t.dueDate)}{t.priority === "high" ? " · High" : ""}</span>))}</ul></section>}
        {parts.map((g) => g.tasks.length > 0 && <section key={g.name} aria-label={g.name}>{head(g.name, g.tasks.length, g.color)}<ul>{g.tasks.map((t) => row(t, time(t)))}</ul></section>)}
        {!left && !doneN && <Empty k={k}>{p.empty}</Empty>}
      </>}
      {tab === "upcoming" && (upcoming.length ? [...new Set(upcoming.map((t) => t.dueDate))].map((day, i) => <section key={day} aria-label={friendlyDate(day, p.today)}>{head(friendlyDate(day, p.today), upcoming.filter((t) => t.dueDate === day).length, undefined, i === 0)}<ul>{upcoming.filter((t) => t.dueDate === day).map((t) => row(t, time(t)))}</ul></section>) : <Empty k={k}>Nothing scheduled ahead yet.</Empty>)}
      {tab === "someday" && (someday.length ? <ul>{someday.map((t) => row(t))}</ul> : <Empty k={k}>Everything has a day.</Empty>)}
    </div>
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 7 · Priority boxes ──────────────────────────────────────────────────────

const QUAD_LOOK: Record<Quad, { bg: string; ink: string }> = { now: { bg: "var(--tdc-fff1f0,#fff1f0)", ink: "#d70015" }, plan: { bg: "var(--tdc-eef5ff,#eef5ff)", ink: "#0a62c4" }, hand: { bg: "var(--tdc-fff7e6,#fff7e6)", ink: "#a05a00" }, later: { bg: "var(--tdc-f2f2f4,#f2f2f4)", ink: "var(--tdc-3a3a3c,#3a3a3c)" } };
export function Matrix({ p }: { p: DesignProps }) {
  const k = tok("finder", p.night);
  const det = useOpen(p);
  const hold = useHoldMenu();
  const datePick = useDatePick((id, date) => p.act.patch(id, { dueDate: date }));
  const [mode, setMode] = useState<"list" | "matrix" | "board">("matrix");
  const [pick, setPick] = useState<Quad>("now");
  const [adding, setAdding] = useState(false);
  const g = quadGroups(p.tasks, p.today, p.listId);
  const move = (id: string, q: string) => { if ((QUADS as readonly string[]).includes(q)) p.act.patch(id, moveToQuad(q as Quad)); };
  const { drag, grab } = useDrag(move, 280, (id, x, y) => hold.setMenu({ id, x, y }));
  const meta = (t: Task) => { const l = isLate(t, p.today); return t.dueDate ? <span className="shrink-0 text-[12px]" style={{ color: l ? k.late : "#8e8e93" }}>{l ? md(t.dueDate) : t.dueDate === p.today ? hm(t) || "Today" : t.dueDate <= addDays(p.today, 6) ? wd(t.dueDate) : md(t.dueDate)}</span> : null; };
  const rows = (xs: Task[], big = false) => <ul className="overflow-hidden rounded-[10px] bg-white lg:rounded-[10px]" style={{ fontSize: big ? 15 : 14 }}>{xs.map((t) => <li key={t.id} {...grab(t.id, t.title)} className={`flex items-center border-b last:border-b-0 data-[dragging]:opacity-40 ${big ? "gap-3 px-3.5 py-3" : "gap-2.5 px-3 py-2.5"}`} style={{ borderColor: big ? k.line : "var(--tdc-f2f2f4,#f2f2f4)", touchAction: "pan-y", userSelect: "none" }} data-testid="task-row" data-task-id={t.id}>
    <Check2 task={t} toggle={p.toggle} k={k} size={big ? 22 : 18} color="var(--tdc-c7c7cc,#c7c7cc)" />
    <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left">{t.title}</button>{meta(t)}</li>)}
    {!xs.length && <li className="px-3 py-3 text-[13px]" style={{ color: "#8e8e93" }}>{drag ? "Drop here" : "Nothing here"}</li>}</ul>;
  const box = (q: Quad, tall = false) => <section key={q} aria-label={QUAD_INFO[q].name} data-drop={q} className={`rounded-[12px] p-3.5 ${tall ? "min-h-[220px]" : ""}`} style={{ background: QUAD_LOOK[q].bg, outline: drag?.over === q ? `2px dashed ${QUAD_LOOK[q].ink}` : undefined }}>
    <p className="m-0 mb-2 text-[13px] font-bold" style={{ color: QUAD_LOOK[q].ink }}>{QUAD_INFO[q].name} <span className="font-normal" style={{ color: k.muted }}>· {QUAD_INFO[q].detail} · {g[q].length}</span></p>{rows(g[q])}</section>;
  const seg = <span className="inline-flex rounded-lg p-0.5 text-[12px]" style={{ background: "var(--tdc-eeeef1,#eeeef1)" }}>{(["list", "matrix", "board"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className="min-h-7 rounded-md px-3 capitalize" style={mode === m ? { background: "var(--tdc-ffffff,#ffffff)", boxShadow: "0 1px 2px rgba(0,0,0,.1)", fontWeight: 600 } : undefined}>{m}</button>)}</span>;
  const menuTask = hold.menu ? p.tasks.find((t) => t.id === hold.menu!.id) : null;
  const menuItems: MenuItem[] = menuTask ? [...QUADS.filter((q) => q !== (menuTask.quad || "")).map((q, i) => ({ label: `Move to ${QUAD_INFO[q].name}`, run: () => move(menuTask.id, q), on: false, sep: i === 0 && false })), ...taskMenu(p, menuTask, () => datePick.pick(menuTask.id)).map((m, i) => (i === 0 ? { ...m, sep: true } : m))] : [];
  return <div className="rounded-[20px] bg-[#f2f2f7] px-4 pb-6 pt-5 lg:bg-white lg:px-7 lg:pt-[22px]" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-matrix">
    <div className="flex items-center gap-2.5"><h2 className="m-0 flex-1 px-0.5 text-[32px] font-bold lg:text-[26px]">Tasks</h2><span className="hidden lg:inline-flex">{seg}</span>
      <button type="button" onClick={() => setAdding((v) => !v)} className="hidden min-h-8 rounded-md px-3 text-[13px] font-semibold text-white lg:inline-block" style={{ background: k.accent }}>+ New</button><DesignTools p={p} k={k} /></div>
    {adding && <AddRow p={p} k={k} autoFocus extra={{ ...(mode === "matrix" ? {} : {}) }} onAdded={() => setAdding(false)} placeholder="New to-do (“friday !high”)" className="mt-3 hidden rounded-[10px] border px-3 lg:block" style={{ borderColor: k.line, background: "var(--tdc-ffffff,#ffffff)" }} inputClass="min-h-10 text-[14px]" />}
    {/* Computer */}
    <div className="mt-3.5 hidden lg:block">
      {mode === "matrix" && <div className="grid grid-cols-2 gap-3">{QUADS.map((q) => box(q, true))}</div>}
      {mode === "board" && <div className="grid grid-cols-4 gap-3">{QUADS.map((q) => box(q, true))}</div>}
      {mode === "list" && QUADS.map((q) => g[q].length > 0 && <section key={q} aria-label={QUAD_INFO[q].name} data-drop={q}><p className="mb-1.5 mt-4 px-1 text-[13px] font-bold" style={{ color: QUAD_LOOK[q].ink }}>{QUAD_INFO[q].name.toUpperCase()}</p>{rows(g[q], true)}</section>)}
    </div>
    {/* Phone */}
    <div className="lg:hidden">
      <div className="mt-3 grid grid-cols-2 gap-2.5">{QUADS.map((q) => <button key={q} type="button" data-drop={q} onClick={() => setPick(q)} aria-pressed={pick === q} className="rounded-[12px] bg-white p-3 text-left"
        style={{ boxShadow: pick === q || drag?.over === q ? `inset 0 0 0 2px ${QUAD_LOOK[q].ink}` : undefined }} data-testid={`matrix-tile-${q}`}>
        <b className="text-[22px]" style={{ color: QUAD_LOOK[q].ink }}>{g[q].length}</b><span className="mt-1 block text-[14px] font-semibold">{QUAD_INFO[q].name}</span></button>)}</div>
      <p className="mx-1 mb-1.5 mt-5 text-[13px] font-bold" style={{ color: QUAD_LOOK[pick].ink }}>{QUAD_INFO[pick].name.toUpperCase()}</p>
      {rows(g[pick], true)}
      <AddRow p={p} k={k} extra={moveToQuad(pick)} placeholder="+ New to-do" className="mx-1 mt-3" inputClass="min-h-10 text-[15px] placeholder:text-[color:#0a84ff]" />
      <p className="mx-1 mt-2 text-[12px]" style={{ color: "#8e8e93" }}>Hold a to-do and drag it onto a box.</p>
    </div>
    <DragGhost drag={drag} k={k} />
    <PopMenu at={hold.menu} onClose={() => hold.setMenu(null)} k={k} label="To-do options" finder items={menuItems} />
    {datePick.node}
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="finder" />}</Sheet>
  </div>;
}

// ─── 8 · Table ───────────────────────────────────────────────────────────────

const STATUS_LOOK: Record<TaskStatus, { name: string; bg: string; ink: string }> = { todo: { name: "To do", bg: "var(--tdc-f1f1ef,#f1f1ef)", ink: "var(--tdc-37352f,#37352f)" }, doing: { name: "Doing", bg: "var(--tdc-fdecc8,#fdecc8)", ink: "#8a5a00" }, done: { name: "Done", bg: "var(--tdc-dbeddb,#dbeddb)", ink: "#1c3829" } };
type Filter = "open" | "all" | "done";
type Sort = "due" | "priority" | "name" | "list";
const FILTER_NAME: Record<Filter, string> = { open: "not done", all: "all", done: "done" };
export function QuietTable({ p }: { p: DesignProps }) {
  const k = tok("quiet", p.night);
  const det = useOpen(p);
  const [tab, setTab] = useState<"table" | "board" | "calendar">("table");
  const [filter, setFilter] = useState<Filter>("open");
  const [sort, setSort] = useState<Sort>("due");
  const [adding, setAdding] = useState(false);
  const [month, setMonth] = useState(0);
  const mine = p.tasks.filter((t) => !t.archived).filter(inList(p));
  const listName = (t: Task) => p.lists.find((l) => l.id === t.listId)?.name || "";
  const rows = useMemo(() => {
    const xs = mine.filter((t) => (filter === "open" ? !t.done : filter === "done" ? t.done : true));
    const cmp: Record<Sort, (a: Task, b: Task) => number> = {
      due: byDue, priority: (a, b) => (a.priority === "high" ? 0 : 1) - (b.priority === "high" ? 0 : 1) || byDue(a, b),
      name: (a, b) => a.title.localeCompare(b.title), list: (a, b) => listName(a).localeCompare(listName(b)) || byDue(a, b),
    };
    return [...xs].sort(cmp[sort]).slice(0, 300);
  }, [mine, filter, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const setStatus = (t: Task, s: string) => {
    if (s === "done") { if (!t.done) p.toggle(t); return; }
    if (t.done) p.toggle(t);
    p.act.patch(t.id, { status: s === "doing" ? "doing" : undefined });
  };
  const { drag, grab } = useDrag((id, to) => { const t = p.tasks.find((x) => x.id === id); if (!t) return; if (to.startsWith("day:")) p.act.patch(id, { dueDate: to.slice(4) }); else setStatus(t, to); });
  const due = (t: Task) => (t.dueDate ? (t.dueDate === p.today ? "Today" : isLate(t, p.today) ? md(t.dueDate) : `${wd(t.dueDate)}, ${md(t.dueDate)}`) : "");
  const pill = (bg: string, ink: string, text: string) => <span className="rounded px-1.5 py-px" style={{ background: bg, color: ink }}>{text}</span>;
  const cycle = <X,>(xs: readonly X[], x: X) => xs[(xs.indexOf(x) + 1) % xs.length];
  const grid = "grid grid-cols-[32px_minmax(0,1fr)_110px_90px_120px_110px] items-center";
  const cell = "px-2 py-[9px]";
  const tabs = <div className="mt-3.5 hidden items-center gap-1 border-b text-[14px] lg:flex" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }}>
    {(["table", "board", "calendar"] as const).map((v) => <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v} className="min-h-9 px-2.5 capitalize" style={tab === v ? { borderBottom: "2px solid var(--tdc-37352f,#37352f)", fontWeight: 600 } : { color: k.muted, borderBottom: "2px solid transparent" }}>{v}</button>)}
    <span className="flex-1" />
    <button type="button" onClick={() => setFilter(cycle(["open", "all", "done"] as const, filter))} className="min-h-8 rounded px-2 text-[13px] hover:bg-[#f1f1ef]" style={{ color: k.muted }}>Filter: {FILTER_NAME[filter]}</button>
    <button type="button" onClick={() => setSort(cycle(["due", "priority", "name", "list"] as const, sort))} className="min-h-8 rounded px-2 text-[13px] hover:bg-[#f1f1ef]" style={{ color: k.muted }}>Sort: {sort}</button>
    <button type="button" onClick={() => setAdding(true)} className="ml-1.5 min-h-8 rounded-md px-3 text-[13px] font-semibold text-white" style={{ background: "#2383e2" }}>New</button>
  </div>;
  const newRow = (cls: string) => <AddRow p={p} k={k} autoFocus={adding} onAdded={() => setAdding(false)} placeholder="+ New" className={cls} inputClass="min-h-9 text-[14px] placeholder:text-[color:#9b9a97]" />;
  const table = <div className="hidden text-[14px] lg:block">
    <div className={`${grid} border-b text-[13px]`} style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)", color: k.muted }}><span /><span className={cell}>Name</span><span className={cell}>Due</span><span className={cell}>Priority</span><span className={cell}>List</span><span className={cell}>Status</span></div>
    {adding && newRow("border-b px-2 py-0.5")}
    {rows.map((t) => { const s = statusOf(t); return <div key={t.id} className={`${grid} group border-b hover:bg-[#fafaf9]`} style={{ borderColor: k.line }} data-testid="task-row" data-task-id={t.id}>
      <span className="pl-1"><Check2 task={t} toggle={p.toggle} k={k} size={15} square /></span>
      <button type="button" onClick={() => det.show(t.id)} className={`${cell} truncate text-left`} style={t.done ? { color: "#9b9a97", textDecoration: "line-through" } : undefined}>{t.title}</button>
      <label className={`${cell} relative cursor-pointer`} style={{ color: isLate(t, p.today) ? k.late : undefined }}>{due(t) || <span style={{ color: "var(--tdc-c7c6c3,#c7c6c3)" }}>Empty</span>}
        <input type="date" value={t.dueDate} onChange={(e) => p.act.patch(t.id, { dueDate: e.target.value })} aria-label={`Due: ${t.title}`} className="absolute inset-0 cursor-pointer opacity-0" /></label>
      <span className={cell}><button type="button" onClick={() => p.act.patch(t.id, { priority: t.priority === "high" ? undefined : "high" })} aria-label={`Priority: ${t.priority === "high" ? "High" : "Normal"}`} className="min-h-6">{t.priority === "high" ? pill("var(--tdc-fbe4e2,#fbe4e2)", "#b42318", "High") : <span className="opacity-0 group-hover:opacity-60">Normal</span>}</button></span>
      <span className={cell}><select value={t.listId || ""} onChange={(e) => p.act.patch(t.id, { listId: e.target.value || undefined })} aria-label={`List: ${t.title}`} className="w-full appearance-none truncate bg-transparent outline-none"><option value="">—</option>{p.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></span>
      <span className={`${cell} relative`}>{pill(STATUS_LOOK[s].bg, STATUS_LOOK[s].ink, STATUS_LOOK[s].name)}
        <select value={s} onChange={(e) => setStatus(t, e.target.value)} aria-label={`Status: ${t.title}`} className="absolute inset-0 cursor-pointer opacity-0">{(["todo", "doing", "done"] as const).map((x) => <option key={x} value={x}>{STATUS_LOOK[x].name}</option>)}</select></span>
    </div>; })}
    {newRow("px-2")}
    <p className="m-0 mt-1 px-2 text-[12px]" style={{ color: "#9b9a97" }}>Count {rows.length}</p>
  </div>;
  const phoneCards = <div className="lg:hidden">
    {rows.map((t) => { const s = statusOf(t); return <div key={t.id} className="border-b py-3" style={{ borderColor: k.line }} data-testid="task-row" data-task-id={t.id}>
      <div className="flex items-start gap-2.5 text-[15px]"><Check2 task={t} toggle={p.toggle} k={k} size={17} square /><button type="button" onClick={() => det.show(t.id)} className="flex-1 text-left" style={t.done ? { color: "#9b9a97", textDecoration: "line-through" } : undefined}>{t.title}</button></div>
      <p className="m-0 ml-[34px] mt-1.5 flex flex-wrap gap-1.5 text-[12px]">{t.dueDate && <span style={{ color: isLate(t, p.today) ? k.late : undefined }}>{due(t)}</span>}{t.priority === "high" && pill("var(--tdc-fbe4e2,#fbe4e2)", "#b42318", "High")}{s !== "todo" && pill(STATUS_LOOK[s].bg, STATUS_LOOK[s].ink, STATUS_LOOK[s].name)}{listName(t) && pill("var(--tdc-f1f1ef,#f1f1ef)", k.ink, listName(t))}</p>
    </div>; })}
    {!rows.length && <Empty k={k}>Nothing matches.</Empty>}
    {newRow("py-1.5")}
  </div>;
  const board = <div className="flex snap-x gap-3 overflow-x-auto pb-1 lg:grid lg:grid-cols-3 lg:overflow-visible">{(["todo", "doing", "done"] as const).map((s) => {
    const xs = (s === "done" ? mine.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 15) : mine.filter((t) => statusOf(t) === s).sort(byDue));
    return <section key={s} data-drop={s} aria-label={STATUS_LOOK[s].name} className="flex w-[260px] shrink-0 snap-start flex-col gap-1.5 rounded-lg p-2 lg:w-auto" style={{ background: drag?.over === s ? "var(--tdc-f1f1ef,#f1f1ef)" : "var(--tdc-f7f7f5,#f7f7f5)" }}>
      <p className="m-0 mb-1 px-1 text-[13px]">{pill(STATUS_LOOK[s].bg, STATUS_LOOK[s].ink, STATUS_LOOK[s].name)} <span style={{ color: k.muted }}>{xs.length}</span></p>
      {xs.map((t) => <div key={t.id} {...grab(t.id, t.title)} className="rounded-md bg-white p-2.5 text-[14px] shadow-[0_1px_2px_rgba(15,15,15,.1)] data-[dragging]:opacity-40" data-testid="task-row"><button type="button" onClick={() => det.show(t.id)} className="block w-full text-left">{t.title}</button>
        {(t.dueDate || t.priority === "high") && <p className="m-0 mt-1.5 flex gap-1.5 text-[12px]">{t.dueDate && <span style={{ color: isLate(t, p.today) ? k.late : k.muted }}>{due(t)}</span>}{t.priority === "high" && pill("var(--tdc-fbe4e2,#fbe4e2)", "#b42318", "High")}</p>}</div>)}
      {s === "todo" && newRow("px-1")}
    </section>; })}</div>;
  const cal = (() => {
    const first = new Date(`${p.today.slice(0, 7)}-01T12:00:00`); first.setMonth(first.getMonth() + month);
    const start = addDays(`${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`, -first.getDay());
    const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    const m = first.getMonth();
    return <div>
      <div className="mb-2 flex items-center gap-2 text-[14px]"><b className="flex-1">{first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>
        <button type="button" onClick={() => setMonth((x) => x - 1)} className="min-h-8 rounded px-2 hover:bg-[#f1f1ef]" aria-label="Month before">‹</button><button type="button" onClick={() => setMonth(0)} className="min-h-8 rounded px-2 hover:bg-[#f1f1ef]">Today</button><button type="button" onClick={() => setMonth((x) => x + 1)} className="min-h-8 rounded px-2 hover:bg-[#f1f1ef]" aria-label="Next month">›</button></div>
      <div className="grid grid-cols-7 border-l border-t text-[12px]" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)" }}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x) => <span key={x} className="border-b border-r px-1.5 py-1" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)", color: k.muted }}>{x}</span>)}
        {cells.map((d) => { const xs = mine.filter((t) => t.dueDate === d && !t.done); const dd = new Date(`${d}T12:00:00`);
          return <div key={d} data-drop={`day:${d}`} className="min-h-[64px] border-b border-r p-1 lg:min-h-[96px]" style={{ borderColor: "var(--tdc-e9e9e7,#e9e9e7)", background: drag?.over === `day:${d}` ? "var(--tdc-f1f1ef,#f1f1ef)" : dd.getMonth() !== m ? "var(--tdc-fbfbfa,#fbfbfa)" : undefined }}>
            <span className="inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-[12px]" style={d === p.today ? { background: "#eb5757", color: "var(--tdc-ffffff,#ffffff)" } : { color: dd.getMonth() !== m ? "#b9b8b3" : k.muted }}>{dd.getDate()}</span>
            {xs.slice(0, 3).map((t) => <button key={t.id} type="button" {...grab(t.id, t.title)} onClick={() => det.show(t.id)} className="mt-0.5 block w-full truncate rounded bg-white px-1 py-0.5 text-left text-[11px] shadow-[0_1px_2px_rgba(15,15,15,.12)] lg:text-[12px]" style={{ color: isLate(t, p.today) ? k.late : k.ink }}>{t.title}</button>)}
            {xs.length > 3 && <span className="block px-1 text-[11px]" style={{ color: k.muted }}>+{xs.length - 3}</span>}</div>; })}</div>
    </div>;
  })();
  return <div className="rounded-[20px] bg-white px-[18px] pb-6 pt-5 lg:px-10 lg:pt-[26px]" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-table">
    <div className="td-tools-row flex items-center gap-2"><span className="flex-1" /><DesignTools p={p} k={k} /></div>
    <h2 className="m-0 mb-2.5 mt-2.5 text-[32px] font-bold tracking-[-0.02em] lg:mb-0 lg:mt-3 lg:text-[40px]">Tasks</h2>
    {tabs}
    <div className="mb-2 flex gap-1.5 text-[13px] lg:hidden">
      {(["table", "board"] as const).map((v) => <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v} className="min-h-8 rounded-md px-2.5 capitalize" style={tab === v ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised }}>{v}</button>)}
      <button type="button" onClick={() => setFilter(cycle(["open", "all", "done"] as const, filter))} className="min-h-8 rounded-md px-2.5" style={{ background: filter !== "open" ? "var(--tdc-e3e2df,#e3e2df)" : k.raised }}>{filter === "open" ? "Filter" : `Filter: ${FILTER_NAME[filter]}`}</button>
      <button type="button" onClick={() => setSort(cycle(["due", "priority", "name", "list"] as const, sort))} className="min-h-8 rounded-md px-2.5" style={{ background: sort !== "due" ? "var(--tdc-e3e2df,#e3e2df)" : k.raised }}>{sort === "due" ? "Sort" : `Sort: ${sort}`}</button>
    </div>
    <div className="lg:mt-0">{tab === "table" ? <>{table}{phoneCards}</> : tab === "board" ? <div className="mt-3">{board}</div> : <div className="mt-4">{cal}</div>}</div>
    <DragGhost drag={drag} k={k} />
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="quiet" />}</Sheet>
  </div>;
}

// ─── 9 · Week planner ────────────────────────────────────────────────────────

export function IpadWeek({ p }: { p: DesignProps }) {
  const k = tok("ipad", p.night);
  const det = useOpen(p);
  const hold = useHoldMenu();
  const [week, setWeek] = useState(0);
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState<Record<string, boolean>>({});
  const days = schoolWeek(p.today, week);
  const [day, setDay] = useState(() => (days.includes(p.today) ? p.today : days[0]));
  useEffect(() => { setDay(days.includes(p.today) ? p.today : days[0]); }, [week]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = weekPlan(p.tasks, days, p.listId);
  const { drag, grab } = useDrag((id, to) => p.act.patch(id, { dueDate: to === "none" ? "" : to }), 280, (id, x, y) => hold.setMenu({ id, x, y }));
  const range = `${md(days[0])} – ${new Date(`${days[0]}T12:00:00`).getMonth() === new Date(`${days[4]}T12:00:00`).getMonth() ? new Date(`${days[4]}T12:00:00`).getDate() : md(days[4])}`;
  const weekName = week === 0 ? "This week" : week === 1 ? "Next week" : week === -1 ? "Last week" : range;
  const card = (t: Task) => <div key={t.id} {...grab(t.id, t.title)} className="rounded-[10px] bg-white p-2.5 text-[14px] data-[dragging]:opacity-40" data-testid="task-row" data-task-id={t.id}>
    <button type="button" onClick={() => det.show(t.id)} className="block w-full text-left" style={t.done ? { textDecoration: "line-through", color: k.muted } : undefined}>{t.title}</button>
    {(t.dueTime || t.priority === "high") && <span className="block text-[12px]" style={{ color: "#8e8e93" }}>{hm(t)}{t.dueTime && t.priority === "high" ? " · " : ""}{t.priority === "high" ? "High" : ""}</span>}</div>;
  const menuTask = hold.menu ? p.tasks.find((t) => t.id === hold.menu!.id) : null;
  const menuItems: MenuItem[] = menuTask ? [...days.map((d) => ({ label: `${new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })} ${new Date(`${d}T12:00:00`).getDate()}`, run: () => p.act.patch(menuTask.id, { dueDate: d }), on: menuTask.dueDate === d })), { label: "No date", run: () => p.act.patch(menuTask.id, { dueDate: "" }), sep: true }, { label: menuTask.priority === "high" ? "Not high" : "Flag as high", run: () => p.act.patch(menuTask.id, { priority: menuTask.priority === "high" ? undefined : "high" }) }, { label: "Delete", run: () => p.act.remove(menuTask.id), danger: true }] : [];
  const sel = plan.days.find((d) => d.day === day) || plan.days[0];
  const showAll = !!more[`p-${day}`];
  return <div className="rounded-[20px] bg-[#f2f2f7] px-4 pb-6 pt-5 lg:bg-white lg:px-6 lg:pt-6" style={{ fontFamily: k.font, color: k.ink }} data-testid="design-week">
    <div className="flex items-center gap-2.5">
      <h2 className="m-0 flex-1 whitespace-nowrap px-0.5 text-[32px] font-bold lg:text-[30px]"><span className="lg:hidden">{weekName}</span><span className="hidden lg:inline">{range}</span></h2>
      <button type="button" onClick={() => setWeek((w) => w - 1)} className="hidden min-h-10 text-[15px] lg:inline" style={{ color: k.accent }} aria-label="Week before">‹ {weekName}</button>
      <button type="button" onClick={() => setWeek((w) => w + 1)} className="hidden min-h-10 px-1 text-[15px] lg:inline" style={{ color: k.accent }} aria-label="Next week">›</button>
      <button type="button" onClick={() => setAdding((v) => !v)} className="hidden min-h-8 rounded-full px-3.5 text-[14px] font-semibold text-white lg:inline-block" style={{ background: k.accent }}>+ New</button>
      <DesignTools p={p} k={k} />
    </div>
    {adding && <AddRow p={p} k={k} autoFocus onAdded={() => setAdding(false)} placeholder="New to-do (“wed 3pm call Isaiah's mom”)" className="mt-3 hidden rounded-[10px] px-3 lg:block" style={{ background: k.bg }} inputClass="min-h-10 text-[14px]" />}
    {/* Computer: five days side by side */}
    <div className="mt-3.5 hidden grid-cols-5 gap-2.5 lg:grid">{plan.days.map((d) => {
      const dd = new Date(`${d.day}T12:00:00`); const over = drag?.over === d.day; const open5 = more[d.day] ? d.tasks : d.tasks.slice(0, 4);
      return <section key={d.day} data-drop={d.day} aria-label={dd.toLocaleDateString("en-US", { weekday: "long" })} className="flex min-h-[420px] flex-col gap-2 rounded-[14px] p-2.5" style={{ background: d.busy ? "var(--tdc-fff4e0,#fff4e0)" : k.bg, outline: d.day === p.today ? `2px solid ${k.accent}` : undefined, outlineOffset: -2 }}>
        <p className="m-0 mx-0.5 text-[13px]" style={{ color: d.busy ? "#a05a00" : "#6e6e73" }}><b style={{ color: d.busy ? undefined : k.ink }}>{dd.toLocaleDateString("en-US", { weekday: "short" })}</b> {dd.getDate()} · {d.tasks.length}{d.busy ? " · busy" : ""}</p>
        {open5.map(card)}
        {d.tasks.length > 4 && <button type="button" onClick={() => setMore((m) => ({ ...m, [d.day]: !m[d.day] }))} className="mx-0.5 text-left text-[13px]" style={{ color: d.busy ? "#a05a00" : k.accent }}>{more[d.day] ? "Show less" : `+ ${d.tasks.length - 4} more`}</button>}
        {over && <div className="rounded-[10px] border-2 border-dashed p-2.5 text-[14px]" style={{ borderColor: k.accent, color: k.accent, background: "var(--tdc-eef5ff,#eef5ff)" }}>Drop here</div>}
        {!d.tasks.length && !over && <p className="m-0 mx-0.5 my-1.5 text-[13px]" style={{ color: "#8e8e93" }}>Nothing yet</p>}
        <AddRow p={p} k={k} extra={{ dueDate: d.day }} placeholder="+ Add" className="mt-auto" inputClass="min-h-8 text-[13px] placeholder:text-[color:#007aff]" />
      </section>; })}</div>
    <div data-drop="none" className="mb-2 mt-3 hidden flex-wrap items-center gap-2.5 rounded-[14px] px-3.5 py-3 lg:flex" style={{ background: drag?.over === "none" ? "var(--tdc-e5e5ea,#e5e5ea)" : k.bg }} data-testid="week-tray">
      <b className="text-[13px]" style={{ color: "#6e6e73" }}>NO DATE · {plan.noDate.length}</b>
      {plan.noDate.slice(0, 20).map((t) => <span key={t.id} {...grab(t.id, t.title)} className="rounded-[10px] bg-white px-3 py-2 text-[14px] data-[dragging]:opacity-40" data-testid="task-row"><button type="button" onClick={() => det.show(t.id)}>{t.title}</button></span>)}
      {!plan.noDate.length && <span className="text-[13px]" style={{ color: "#8e8e93" }}>{drag ? "Drop here to take the date off" : "Everything has a day"}</span>}
    </div>
    {/* Phone: the days as chips */}
    <div className="lg:hidden">
      <div className="mt-2 flex items-center text-[15px]" style={{ color: k.accent }}><button type="button" onClick={() => setWeek((w) => w - 1)} className="min-h-9 pr-3" aria-label="Week before">‹ Before</button><span className="flex-1" />
        {week !== 0 && <button type="button" onClick={() => setWeek(0)} className="min-h-9 px-3">This week</button>}<button type="button" onClick={() => setWeek((w) => w + 1)} className="min-h-9 pl-3" aria-label="Next week">Next ›</button></div>
      <div className="mt-1 grid grid-cols-5 gap-1.5 text-center text-[13px]">{plan.days.map((d) => <button key={d.day} type="button" data-drop={d.day} onClick={() => setDay(d.day)} aria-pressed={d.day === day} className="rounded-[12px] py-2"
        style={d.day === day ? { background: k.accent, color: "var(--tdc-ffffff,#ffffff)" } : { background: drag?.over === d.day ? "var(--tdc-eef5ff,#eef5ff)" : "var(--tdc-ffffff,#ffffff)", color: d.busy ? "#a05a00" : k.ink }}>{wd(d.day)}<b className="block text-[17px]">{d.tasks.length}</b></button>)}</div>
      <p className="mx-1 mb-1.5 mt-[18px] text-[13px] font-bold" style={{ color: "#6e6e73" }}>{new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toUpperCase()}</p>
      <ul className="overflow-hidden rounded-[12px] bg-white text-[15px]">{(showAll ? sel.tasks : sel.tasks.slice(0, 4)).map((t) => <li key={t.id} {...grab(t.id, t.title)} className="flex items-center gap-3 border-b px-3.5 py-3 last:border-b-0 data-[dragging]:opacity-40" style={{ borderColor: "var(--tdc-e5e5ea,#e5e5ea)" }} data-testid="task-row" data-task-id={t.id}>
        <Check2 task={t} toggle={p.toggle} k={k} size={22} color="var(--tdc-c7c7cc,#c7c7cc)" /><button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left">{t.title}</button>{t.dueTime && <span className="text-[14px]" style={{ color: "#8e8e93" }}>{hm(t)}</span>}</li>)}
        {!sel.tasks.length && <li className="px-3.5 py-3" style={{ color: "#8e8e93" }}>Nothing yet</li>}</ul>
      {sel.tasks.length > 4 && <button type="button" onClick={() => setMore((m) => ({ ...m, [`p-${day}`]: !showAll }))} className="mx-1 mt-3 min-h-9 text-[15px]" style={{ color: k.accent }}>{showAll ? "Show less" : `Show ${sel.tasks.length - 4} more`}</button>}
      <AddRow p={p} k={k} extra={{ dueDate: day }} placeholder="+ New to-do" className="mx-1 mt-1" inputClass="min-h-10 text-[15px] placeholder:text-[color:#007aff]" />
      {plan.noDate.length > 0 && <><p className="mx-1 mb-1.5 mt-5 text-[13px] font-bold" style={{ color: "#6e6e73" }}>NO DATE · {plan.noDate.length}</p>
        <ul className="overflow-hidden rounded-[12px] bg-white text-[15px]">{plan.noDate.slice(0, 12).map((t) => <li key={t.id} {...grab(t.id, t.title)} className="flex items-center gap-3 border-b px-3.5 py-3 last:border-b-0" style={{ borderColor: "var(--tdc-e5e5ea,#e5e5ea)" }} data-testid="task-row">
          <Check2 task={t} toggle={p.toggle} k={k} size={22} color="var(--tdc-c7c7cc,#c7c7cc)" /><button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left">{t.title}</button></li>)}</ul>
        <p className="mx-1 mt-2 text-[12px]" style={{ color: "#8e8e93" }}>Hold one and drag it onto a day, or hold for a menu.</p></>}
    </div>
    <DragGhost drag={drag} k={k} />
    <PopMenu at={hold.menu} onClose={() => hold.setMenu(null)} k={k} label="Plan for" finder items={menuItems} />
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="finder" />}</Sheet>
  </div>;
}

// ─── 10 · By list (the owner, Dec 5, 2026: to-dos, not students) ─────────────

export function Caseload({ p }: { p: DesignProps }) {
  const k = tok("lilac", p.night);
  const det = useOpen(p);
  const [mode, setMode] = useState<"by" | "list">("by");
  const [pick, setPick] = useState<string>("*");
  const [adding, setAdding] = useState(false);
  const g = listGroups(p.tasks, p.lists, p.listId);
  const total = g.lists.reduce((n, l) => n + l.tasks.length, 0) + g.none.length;
  const { drag, grab } = useDrag((id, to) => p.act.patch(id, { listId: to === "-" ? undefined : to }));
  const sub = (xs: Task[]) => { const late = xs.filter((t) => isLate(t, p.today)).length; const next = xs.find((t) => t.dueDate && t.dueDate >= p.today);
    if (late) return <p className="m-0 text-[12px]" style={{ color: k.late }}>{xs.length} to do · {late} late</p>;
    return <p className="m-0 text-[12px]" style={{ color: k.muted }}>{xs.length ? `${xs.length} to do${next ? ` · next due ${next.dueDate === p.today ? "today" : wd(next.dueDate)}` : ""}` : "Nothing to do"}</p>; };
  const row = (t: Task, phone = false) => <li key={t.id} {...grab(t.id, t.title)} className={`mb-1.5 flex items-center gap-2 data-[dragging]:opacity-40 ${phone ? "rounded-[14px] px-3 py-[11px]" : "rounded-[10px] bg-white px-2.5 py-[9px]"}`} style={phone ? { background: k.panel } : undefined} data-testid="task-row" data-task-id={t.id}>
    <Check2 task={t} toggle={p.toggle} k={k} size={phone ? 18 : 16} color={isLate(t, p.today) ? "var(--tdc-e4a3a0,#e4a3a0)" : "var(--tdc-b9aef0,#b9aef0)"} />
    <button type="button" onClick={() => det.show(t.id)} className="min-w-0 flex-1 text-left text-[14px]">{t.title}</button>
    {t.dueDate && <span className="shrink-0 text-[12px]" style={{ color: isLate(t, p.today) ? k.late : k.muted }}>{t.dueDate === p.today ? hm(t) || "Today" : isLate(t, p.today) ? md(t.dueDate) : wd(t.dueDate)}</span>}</li>;
  const dot = (color: string, size: number) => <span aria-hidden="true" className="shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />;
  const listCard = (l: { id: string; name: string; color: string; tasks: Task[] }) => <section key={l.id} data-drop={l.id} aria-label={l.name} className="rounded-[18px] p-3.5" style={{ background: drag?.over === l.id ? "var(--tdc-ece6fd,#ece6fd)" : k.panel, outline: drag?.over === l.id ? "2px dashed var(--tdc-b9aef0,#b9aef0)" : undefined }}>
    <div className="mb-2.5 flex items-center gap-2.5">{dot(l.color, 12)}<div className="min-w-0 flex-1"><b className="text-[15px]">{l.name}</b>{sub(l.tasks)}</div></div>
    <ul>{l.tasks.map((t) => row(t))}</ul>
    <AddRow p={p} k={k} extra={{ listId: l.id }} placeholder={`+ Add to ${l.name}`} className="px-1" inputClass="min-h-8 text-[13px] font-semibold placeholder:text-[color:#5b4bc4]" />
  </section>;
  const addForm = <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const name = String(f.get("n") || "").trim(); if (!name) return; p.act.addList(name); e.currentTarget.reset(); setAdding(false); }}
    className="flex flex-wrap gap-2 rounded-[18px] p-3" style={{ background: k.panel }} data-testid="caseload-new">
    <input name="n" autoFocus maxLength={60} placeholder="New list name" aria-label="New list name" className="min-h-10 min-w-[180px] flex-1 rounded-[10px] bg-white px-3 text-[14px] outline-none" />
    <button type="submit" className="min-h-10 rounded-full px-4 text-[13px] font-semibold text-white" style={{ background: k.accent }}>Add list</button></form>;
  const picked = pick === "*" ? null : pick === "-" ? { id: "-", name: "No list", color: "#94a3b8", tasks: g.none } : g.lists.find((l) => l.id === pick) || null;
  return <div className="rounded-[26px] p-2.5 lg:p-3.5" style={{ background: k.bg, fontFamily: k.font, color: k.ink }} data-testid="design-caseload">
    <div className="rounded-[22px] bg-white px-4 pb-5 pt-[18px] shadow-[0_10px_40px_rgba(42,31,90,.10)] lg:px-7 lg:pt-6">
      <div className="td-tools-row mb-1 flex items-center gap-2 lg:hidden"><span className="flex-1" /><DesignTools p={p} k={k} /></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1"><h2 className="m-0 mt-1.5 text-[30px] font-bold lg:text-[32px]">{mode === "by" ? "By list" : "Tasks"}</h2></div>
        <span className="hidden gap-2 lg:inline-flex">{(["list", "by"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className="min-h-8 rounded-full px-3 text-[13px]" style={mode === m ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised }}>{m === "list" ? "All in one" : "By list"}</button>)}</span>
        <button type="button" onClick={() => setAdding((v) => !v)} className="min-h-8 rounded-full px-3.5 text-[13px] font-semibold text-white" style={{ background: k.accent }}>+ New list</button>
        <span className="hidden lg:inline-flex"><DesignTools p={p} k={k} /></span>
      </div>
      {adding && <div className="mt-3">{addForm}</div>}
      {/* Computer */}
      <div className="mt-3.5 hidden lg:block">
        {mode === "by" ? <>
          {g.lists.length > 0 ? <div className="grid grid-cols-3 items-start gap-3">{g.lists.map(listCard)}</div>
            : <p className="m-0 rounded-[18px] p-4 text-[14px]" style={{ background: k.panel, color: k.muted }}>You have no lists yet. Make one with + New list.</p>}
          {g.none.length > 0 && <section data-drop="-" aria-label="No list" className="mt-3 rounded-[18px] p-3.5" style={{ background: drag?.over === "-" ? "var(--tdc-ece6fd,#ece6fd)" : k.panel }}>
            <p className="m-0 mb-2 text-[14px] font-bold">No list · {g.none.length}</p><ul className="grid grid-cols-2 gap-x-1.5">{g.none.map((t) => row(t))}</ul>
            <AddRow p={p} k={k} placeholder="+ Add a to-do" className="px-1" inputClass="min-h-8 text-[13px] font-semibold placeholder:text-[color:#5b4bc4]" /></section>}
          {g.lists.length > 0 && <p className="m-0 mt-2 text-[12px]" style={{ color: k.muted }}>Drag a to-do onto another list to move it.</p>}
        </> : <ul>{[...g.lists.flatMap((l) => l.tasks), ...g.none].sort(byDue).map((t) => { const l = p.lists.find((x) => x.id === t.listId); return <li key={t.id} className="mb-1.5 flex items-center gap-2.5 rounded-[14px] px-3 py-2.5" style={{ background: k.panel }} data-testid="task-row">
            <Check2 task={t} toggle={p.toggle} k={k} color="var(--tdc-b9aef0,#b9aef0)" /><button type="button" onClick={() => det.show(t.id)} className="flex-1 text-left text-[14px]">{t.title}</button>
            {l && <span className="inline-flex items-center gap-1.5 text-[12px]" style={{ color: k.muted }}>{dot(l.color, 8)}{l.name}</span>}</li>; })}</ul>}
        {!total && g.lists.length > 0 && <Empty k={k}>{p.empty}</Empty>}
      </div>
      {/* Phone */}
      <div className="lg:hidden">
        <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 pt-1.5 [scrollbar-width:none]">
          <button type="button" onClick={() => setPick("*")} aria-pressed={pick === "*"} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold" style={pick === "*" ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised }}>All · {total}</button>
          {g.lists.map((l) => <button key={l.id} type="button" data-drop={l.id} onClick={() => setPick(l.id)} aria-pressed={pick === l.id} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
            style={pick === l.id || drag?.over === l.id ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised }}>{dot(l.color, 8)}<span className="max-w-32 truncate">{l.name}</span> · {l.tasks.length}</button>)}
          {g.none.length > 0 && <button type="button" data-drop="-" onClick={() => setPick("-")} aria-pressed={pick === "-"} className="flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-[13px] font-semibold" style={pick === "-" ? { background: k.ink, color: "var(--tdc-ffffff,#ffffff)" } : { background: k.raised, color: k.muted }}>No list · {g.none.length}</button>}
        </div>
        {picked ? <><p className="mb-2 mt-[18px] flex items-center gap-2 text-[13px] font-bold">{dot(picked.color, 10)}{picked.name} · {picked.tasks.length} to do</p><ul>{picked.tasks.map((t) => row(t, true))}</ul>
            <AddRow p={p} k={k} extra={pick !== "-" ? { listId: pick } : {}} placeholder="+ Add a to-do" className="px-1" inputClass="min-h-10 text-[14px] font-semibold placeholder:text-[color:#5b4bc4]" /></>
          : <>{g.lists.map((l) => <section key={l.id} aria-label={l.name}><p className="mb-2 mt-[18px] flex items-center gap-2 text-[13px] font-bold">{dot(l.color, 10)}{l.name} · {l.tasks.length} to do</p><ul>{l.tasks.map((t) => row(t, true))}</ul>
              <AddRow p={p} k={k} extra={{ listId: l.id }} placeholder={`+ Add to ${l.name}`} className="px-1" inputClass="min-h-10 text-[14px] font-semibold placeholder:text-[color:#5b4bc4]" /></section>)}
            {g.none.length > 0 && <section><p className="mb-2 mt-[18px] text-[13px] font-bold">No list · {g.none.length}</p><ul>{g.none.map((t) => row(t, true))}</ul></section>}
            {!g.lists.length && !g.none.length && <><Empty k={k}>{p.empty}</Empty><AddRow p={p} k={k} placeholder="+ Add a to-do" className="px-1" inputClass="min-h-10 text-[14px] font-semibold placeholder:text-[color:#5b4bc4]" /></>}</>}
      </div>
    </div>
    <DragGhost drag={drag} k={k} />
    <Sheet open={!!det.task} onClose={det.close} k={k} label="To-do">{det.task && <DetailBody p={p} task={det.task} k={k} onDone={det.close} actions="lilac" />}</Sheet>
  </div>;
}
