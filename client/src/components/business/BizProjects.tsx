// The Business Hub's Projects (Dec 12, 2026): each project has stages (To do → Done, or a starting point like Client
// jobs), and each task is its own item, so many people can move cards at once. Four views of the same tasks: board,
// list, timeline and calendar. Tasks take the project's sharing; assigning someone puts it in their inbox.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Circle, CheckCircle2, FolderKanban, GanttChart, KanbanSquare, List, Loader2, MessageSquare, Plus, Share2, Trash2 } from "lucide-react";
import { atLeast } from "@shared/business/access";
import { can, type BizActor } from "@shared/business/roles";
import { PROJECT_STARTS, cleanProjectFields, stagesFrom, type BizStage, type BizTaskFields } from "@shared/business/projects";
import type { BizItemCard, BizItemView } from "@shared/business/items";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import ShareSheet from "./BizShare";
import BizComments from "./BizComments";
import { Avatar, Btn, Choice, FONT, Group, Row, Sheet, TextField, useBiz } from "./ui";

type View = "board" | "list" | "timeline" | "calendar";
const VIEWS: { id: View; label: string; icon: typeof List }[] = [
  { id: "board", label: "Board", icon: KanbanSquare }, { id: "list", label: "List", icon: List },
  { id: "timeline", label: "Timeline", icon: GanttChart }, { id: "calendar", label: "Calendar", icon: CalendarDays },
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const fieldsOf = (t: BizItemCard): BizTaskFields => ({ stage: "s1", assignees: [], start: null, due: null, priority: null, notes: "", ...(t.fields as Partial<BizTaskFields>) });
const stagesOfProject = (p: BizItemCard | undefined): BizStage[] => cleanProjectFields(p?.fields ?? {}).stages;

export default function BizProjects() {
  const { ws, api, run, userId, pendingOpen, clearPending } = useBiz();
  const me: BizActor = { userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms, status: "active" };
  const [items, setItems] = useState<BizItemCard[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const load = useCallback(() => api.items(ws.id).then((r) => { setItems(r.items.filter((i) => i.kind === "project" || i.kind === "task")); setErr(""); }, (e) => setErr(e?.message || "Projects didn't load.")), [api, ws.id]);
  useEffect(() => { void load(); }, [load]);
  // Opened from the inbox or search: a task opens its project.
  useEffect(() => {
    if (!pendingOpen || !items) return;
    const hit = items.find((i) => i.id === pendingOpen);
    if (hit) { setOpen(hit.kind === "task" ? hit.parentId : hit.id); clearPending(); }
  }, [pendingOpen, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const projects = (items ?? []).filter((i) => i.kind === "project");
  const tasksOf = (pid: string) => (items ?? []).filter((i) => i.kind === "task" && i.parentId === pid);
  const make = (name: string, start: string) => void run(() => api.newItem(ws.id, { kind: "project", title: name, fields: { stages: stagesFrom(PROJECT_STARTS.find((s) => s.id === start)?.stages ?? PROJECT_STARTS[0].stages) } }), `${name} is ready`).then((r) => { if (r?.item) { setMaking(false); void load(); setOpen(r.item.id); } });
  const canStart = can(me, "projects.create");
  return <div className="biz-page">
    <div className="mb-4 flex items-center justify-between gap-3 px-1">
      <h1 className="text-[28px] font-bold tracking-[-.02em]">Projects</h1>
      {canStart && <Btn onClick={() => setMaking(true)} testId="biz-project-new" className="h-10 px-4 text-[15px]"><Plus className="h-[18px] w-[18px]" />New project</Btn>}
    </div>
    {err && <div className="py-12 text-center"><p className="text-[16px] font-semibold">{err}</p><Btn kind="plain" className="mt-3" onClick={() => void load()}>Try again</Btn></div>}
    {!items && !err && <div className="flex justify-center py-16 text-[#8d92a3]"><Loader2 className="h-7 w-7 animate-spin" /></div>}
    {items && !projects.length && <div className="rounded-[18px] bg-white px-6 py-10 text-center ring-1 ring-black/[.04]">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#f3eefe] text-[#7c3aed]"><FolderKanban className="h-7 w-7" /></span>
      <p className="mt-3 text-[17px] font-semibold">{ws.me.role === "guest" ? "No projects shared with you yet" : "No projects yet"}</p>
      <p className="mx-auto mt-1 max-w-[21rem] text-[14px] leading-snug text-[#7a8094]">{canStart ? "A job for a client, a launch, hiring, office requests: every task in one place, on a board, a list, a timeline or a calendar." : "Projects shared with you show up here."}</p>
      {canStart && <Btn className="mt-4" onClick={() => setMaking(true)}><Plus className="h-[18px] w-[18px]" />Start a project</Btn>}
    </div>}
    {projects.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{projects.map((p) => {
      const tasks = tasksOf(p.id), stages = stagesOfProject(p), done = tasks.filter((t) => stages.find((s) => s.id === fieldsOf(t).stage)?.done).length;
      const next = tasks.map((t) => fieldsOf(t)).filter((f) => f.due && !stages.find((s) => s.id === f.stage)?.done).map((f) => f.due!).sort()[0];
      return <button key={p.id} type="button" data-haptic="light" onClick={() => setOpen(p.id)} className="rounded-[18px] bg-white p-4 text-left ring-1 ring-black/[.04] transition active:scale-[.99]" data-testid={`biz-project-${p.id}`}>
        <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-[10px] bg-[#f3eefe] text-[#7c3aed]"><FolderKanban className="h-[18px] w-[18px]" /></span><span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{p.title}</span></div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#eef0f5]"><div className="h-full rounded-full bg-[#16a34a]" style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} /></div>
        <p className="mt-2 text-[13px] text-[#7a8094]">{tasks.length ? `${done} of ${tasks.length} done` : "No tasks yet"}{next ? ` · next due ${dayLabel(next)}` : ""}</p>
      </button>; })}</div>}
    {making && <NewProject onMake={make} onClose={() => setMaking(false)} />}
    {open && items && projects.find((p) => p.id === open) && <ProjectScreen key={open} project={projects.find((p) => p.id === open)!} tasks={tasksOf(open)} reload={load}
      setTask={(t) => setItems((all) => (all ?? []).map((x) => (x.id === t.id ? t : x)))} onClose={() => { setOpen(null); void load(); }} />}
  </div>;
}

function NewProject({ onMake, onClose }: { onMake: (name: string, start: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [start, setStart] = useState("simple");
  return <Sheet title="New project" onClose={onClose} testId="biz-project-make" footer={<Btn className="w-full" disabled={!name.trim()} onClick={() => onMake(name.trim(), start)} testId="biz-project-make-go">Start project</Btn>}>
    <Group><TextField label="Name" value={name} onChange={setName} placeholder="e.g. Smith kitchen, Spring sale" autoFocus maxLength={120} testId="biz-project-name" /></Group>
    <Group title="Start from" note="You can rename the stages later."><Choice value={start} onPick={setStart} options={PROJECT_STARTS.map((s) => ({ id: s.id, label: s.name, detail: s.stages.join(" → ") }))} /></Group>
  </Sheet>;
}

function ProjectScreen({ project, tasks, reload, setTask, onClose }: { project: BizItemCard; tasks: BizItemCard[]; reload: () => void; setTask: (t: BizItemCard) => void; onClose: () => void }) {
  const { ws, api, run, toast } = useBiz();
  useEffect(() => lockPageScroll({ fixed: true }), []);
  const key = `arise-biz-view:${project.id}`;
  const [view, setView] = useState<View>(() => { try { const v = localStorage.getItem(key) as View | null; return v && VIEWS.some((x) => x.id === v) ? v : "board"; } catch { return "board"; } });
  const pick = (v: View) => { setView(v); try { localStorage.setItem(key, v); } catch { /* fine */ } };
  const [task, setOpenTask] = useState<string | null>(null);
  const [full, setFull] = useState<BizItemView | null>(null);
  const [sharing, setSharing] = useState(false);
  const [talking, setTalking] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const stages = stagesOfProject(project);
  const edit = atLeast(project.level, "edit");
  useEffect(() => { api.item(ws.id, project.id).then((r) => setFull(r.item), () => {}); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (title: string, fields: Partial<BizTaskFields> = {}) => { if (!title.trim()) return; void run(() => api.newItem(ws.id, { kind: "task", title: title.trim(), parentId: project.id, fields })).then((r) => { if (r) reload(); }); };
  // Moves and edits show at once, then become what the server saved.
  const change = (t: BizItemCard, fields: Partial<BizTaskFields>) => {
    setTask({ ...t, fields: { ...fieldsOf(t), ...fields } });
    api.saveItem(ws.id, t.id, { fields }).then((r) => setTask(r.item), (e) => { toast(e?.message || "That didn't save.", true); reload(); });
  };
  const finish = (t: BizItemCard) => { const f = fieldsOf(t); const done = stages.find((s) => s.id === f.stage)?.done; haptic(done ? "light" : "success"); change(t, { stage: done ? stages[0].id : (stages.find((s) => s.done) ?? stages[stages.length - 1]).id }); };
  const open = task ? tasks.find((t) => t.id === task) : undefined;
  const people = (ids: number[]) => <span className="flex -space-x-1.5">{ids.slice(0, 3).map((u) => <span key={u} className="rounded-full ring-2 ring-white"><Avatar id={u} name={ws.people.find((p) => p.userId === u)?.name || "?"} size={22} /></span>)}</span>;
  const due = (f: BizTaskFields, done: boolean) => f.due ? <span className={`text-[12px] font-semibold ${!done && f.due < today() ? "text-[#c81e2c]" : "text-[#7a8094]"}`}>{dayLabel(f.due)}</span> : null;

  const card = (t: BizItemCard) => { const f = fieldsOf(t), done = !!stages.find((s) => s.id === f.stage)?.done;
    return <div key={t.id} draggable={edit} onDragStart={() => setDrag(t.id)} onDragEnd={() => setDrag(null)} role="button" tabIndex={0} onClick={() => setOpenTask(t.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpenTask(t.id); }}
      className={`cursor-pointer rounded-[12px] bg-white p-3 shadow-[0_1px_2px_rgba(15,18,34,.06)] ring-1 ring-black/[.05] transition active:scale-[.99] ${drag === t.id ? "opacity-50" : ""}`} data-testid={`biz-task-${t.id}`}>
      <p className={`text-[15px] leading-snug ${done ? "text-[#9aa0b1] line-through" : ""}`}>{t.title}</p>
      {(f.assignees.length > 0 || f.due || f.priority === "high") && <div className="mt-2 flex items-center gap-2">{people(f.assignees)}{f.priority === "high" && <span className="rounded-full bg-[#fdecee] px-1.5 py-px text-[11px] font-bold text-[#c81e2c]">High</span>}<span className="ml-auto">{due(f, done)}</span></div>}
    </div>; };

  const board = <div className="flex h-full gap-3 overflow-x-auto px-4 pb-4 pt-3 [scrollbar-width:thin]">{stages.map((s) => { const list = tasks.filter((t) => fieldsOf(t).stage === s.id);
    return <div key={s.id} className="flex w-[78vw] max-w-[290px] shrink-0 flex-col rounded-[16px] bg-[#eceef3] p-2" onDragOver={edit ? (e) => e.preventDefault() : undefined}
      onDrop={edit ? () => { const t = tasks.find((x) => x.id === drag); if (t && fieldsOf(t).stage !== s.id) { haptic("medium"); change(t, { stage: s.id }); } setDrag(null); } : undefined} data-testid={`biz-stage-${s.id}`}>
      <div className="flex items-center gap-2 px-1.5 pb-2 pt-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /><span className="text-[14px] font-semibold">{s.name}</span><span className="text-[13px] text-[#8d92a3]">{list.length}</span></div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{list.map(card)}</div>
      {edit && <QuickAdd onAdd={(title) => add(title, { stage: s.id })} />}
    </div>; })}</div>;

  const listView = <div className="mx-auto max-w-3xl px-4 pb-8 pt-3">{edit && <div className="mb-3 rounded-[14px] bg-white ring-1 ring-black/[.04]"><QuickAdd onAdd={(title) => add(title)} big /></div>}
    {stages.map((s) => { const list = tasks.filter((t) => fieldsOf(t).stage === s.id); if (!list.length) return null;
      return <Group key={s.id} title={`${s.name} · ${list.length}`}>{list.map((t) => { const f = fieldsOf(t), done = !!s.done;
        return <Row key={t.id} onClick={() => setOpenTask(t.id)} arrow={false}
          icon={<button type="button" aria-label={done ? `Mark ${t.title} not done` : `Mark ${t.title} done`} disabled={!edit} onClick={(e) => { e.stopPropagation(); finish(t); }} className="shrink-0 text-[#9aa0b1] disabled:opacity-50">{done ? <CheckCircle2 className="h-6 w-6 text-[#16a34a]" /> : <Circle className="h-6 w-6" />}</button>}
          title={<span className={done ? "text-[#9aa0b1] line-through" : ""}>{t.title}</span>} right={<span className="flex items-center gap-2">{people(f.assignees)}{due(f, done)}</span>} />; })}</Group>; })}
    {!tasks.length && <p className="py-10 text-center text-[14px] text-[#7a8094]">No tasks yet.</p>}
  </div>;

  return createPortal(<div className="fixed inset-0 z-[9000] flex flex-col bg-[#f4f5f9] text-[#0f1222]" style={{ fontFamily: FONT }} role="dialog" aria-modal="true" aria-label={project.title} data-testid="biz-project-screen">
    <div className="shrink-0 border-b border-black/[.06] bg-white pt-[var(--sat,env(safe-area-inset-top,0px))]">
      <div className="flex h-12 items-center gap-1 px-2">
        <button type="button" data-haptic="light" onClick={onClose} className="flex h-11 items-center pr-1 text-[17px] text-[#2f5bea]" data-testid="biz-project-back"><ChevronLeft className="h-7 w-7" strokeWidth={2.2} />Back</button>
        <h2 className="min-w-0 flex-1 truncate px-1 text-center text-[17px] font-semibold">{project.title}</h2>
        {full && <button type="button" data-haptic="light" onClick={() => setTalking(true)} aria-label="Comments" className="grid h-10 w-10 place-items-center rounded-full text-[#4b5267] active:bg-black/5"><MessageSquare className="h-5 w-5" /></button>}
        {full && edit && ws.me.role !== "guest" && <button type="button" data-haptic="light" onClick={() => setSharing(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-[#eef1fb] px-3 text-[14px] font-semibold text-[#2f5bea]" data-testid="biz-project-share"><Share2 className="h-4 w-4" />Share</button>}
      </div>
      <div role="tablist" aria-label="View" className="mx-auto flex max-w-md gap-1 px-3 pb-2">{VIEWS.map((v) => <button key={v.id} type="button" role="tab" aria-selected={view === v.id} data-haptic="selection" onClick={() => pick(v.id)}
        className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-[13.5px] font-semibold ${view === v.id ? "bg-[#0f1222] text-white" : "text-[#4b5267]"}`} data-testid={`biz-view-${v.id}`}><v.icon className="h-4 w-4" /><span className="hidden min-[380px]:inline">{v.label}</span></button>)}</div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
      {view === "board" && board}
      {view === "list" && listView}
      {view === "timeline" && <Timeline tasks={tasks} stages={stages} onOpen={setOpenTask} />}
      {view === "calendar" && <MonthCalendar tasks={tasks} stages={stages} onOpen={setOpenTask} onAdd={edit ? (day) => { const title = window.prompt(`New task due ${dayLabel(day)}`); if (title) add(title, { due: day }); } : undefined} />}
    </div>
    {open && <TaskSheet t={open} stages={stages} edit={edit} change={change} setTask={setTask} onClose={() => setOpenTask(null)} onGone={() => { setOpenTask(null); reload(); }} />}
    {sharing && full && <ShareSheet item={full} onItem={setFull} onClose={() => setSharing(false)} />}
    {talking && full && <BizComments item={full} onClose={() => setTalking(false)} onCount={() => {}} onShare={() => { setTalking(false); setSharing(true); }} />}
  </div>, document.body);
}

function QuickAdd({ onAdd, big = false }: { onAdd: (title: string) => void; big?: boolean }) {
  const [t, setT] = useState("");
  return <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onAdd(t); setT(""); } }} className={`flex items-center gap-2 ${big ? "px-4" : "mt-2 rounded-[10px] px-1.5"}`}>
    <Plus className="h-4 w-4 shrink-0 text-[#8d92a3]" />
    <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Add a task" aria-label="Add a task" maxLength={120} className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#8d92a3] ${big ? "h-[52px] text-[17px]" : "h-10 text-[15px]"}`} data-testid="biz-task-add" />
  </form>;
}

/** Tasks with dates as bars across the days, from the earliest start to the latest due date. */
function Timeline({ tasks, stages, onOpen }: { tasks: BizItemCard[]; stages: BizStage[]; onOpen: (id: string) => void }) {
  const dated = tasks.map((t) => ({ t, f: fieldsOf(t) })).filter((x) => x.f.due || x.f.start);
  const loose = tasks.filter((t) => !fieldsOf(t).due && !fieldsOf(t).start);
  const DAY = 86_400_000, W = 30;
  const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const days = useMemo(() => {
    if (!dated.length) return [] as string[];
    const all = dated.flatMap((x) => [x.f.start, x.f.due].filter(Boolean) as string[]).concat(today());
    const from = Math.min(...all.map(ms)) - 2 * DAY, to = Math.max(...all.map(ms)) + 5 * DAY;
    const out: string[] = []; for (let t = from; t <= to && out.length < 400; t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
  }, [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dated.length) return <p className="px-6 py-16 text-center text-[14px] leading-snug text-[#7a8094]">Give tasks a start or due date and they line up here, across the days.</p>;
  const x = (d: string) => (ms(d) - ms(days[0])) / DAY * W;
  return <div className="px-2 py-3"><div className="overflow-x-auto rounded-[14px] bg-white ring-1 ring-black/[.04]"><div style={{ width: days.length * W + 170 }}>
    <div className="flex border-b border-black/[.06]"><div className="sticky left-0 z-10 w-[170px] shrink-0 bg-white" />{days.map((d) => <div key={d} className={`shrink-0 py-1.5 text-center text-[10.5px] ${d === today() ? "font-bold text-[#2f5bea]" : "text-[#8d92a3]"}`} style={{ width: W }}>{new Date(`${d}T12:00:00`).getDate() === 1 || d === days[0] ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short" }) : ""}<br />{new Date(`${d}T12:00:00`).getDate()}</div>)}</div>
    {dated.map(({ t, f }) => { const a = f.start || f.due!, b = f.due || f.start!; const s = stages.find((st) => st.id === f.stage);
      return <div key={t.id} className="relative flex h-11 items-center border-b border-black/[.04]">
        <button type="button" onClick={() => onOpen(t.id)} className="sticky left-0 z-10 w-[170px] shrink-0 truncate bg-white px-3 text-left text-[14px]">{t.title}</button>
        <div className="relative h-full flex-1"><button type="button" onClick={() => onOpen(t.id)} aria-label={t.title} className="absolute top-2.5 h-6 rounded-full" style={{ left: x(a), width: Math.max(W - 6, x(b) - x(a) + W - 6), background: s?.color || "#2f5bea", opacity: s?.done ? 0.45 : 0.9 }} /></div>
      </div>; })}
  </div></div>
    {loose.length > 0 && <p className="mt-3 px-2 text-[13px] text-[#7a8094]">{loose.length} {loose.length === 1 ? "task has" : "tasks have"} no dates yet.</p>}
  </div>;
}

/** A month with each task on its due date. */
function MonthCalendar({ tasks, stages, onOpen, onAdd }: { tasks: BizItemCard[]; stages: BizStage[]; onOpen: (id: string) => void; onAdd?: (day: string) => void }) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const first = new Date(`${month}-01T12:00:00`);
  const startPad = first.getDay(), daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(startPad).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => { const d = new Date(first.getFullYear(), first.getMonth() + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  const on = (d: string) => tasks.filter((t) => fieldsOf(t).due === d);
  return <div className="mx-auto max-w-3xl px-3 py-3">
    <div className="mb-2 flex items-center justify-between px-1"><button type="button" data-haptic="light" onClick={() => shift(-1)} aria-label="Last month" className="grid h-9 w-9 place-items-center rounded-full active:bg-black/5"><ChevronLeft className="h-5 w-5" /></button>
      <p className="text-[17px] font-semibold">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
      <button type="button" data-haptic="light" onClick={() => shift(1)} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-full active:bg-black/5"><ChevronRight className="h-5 w-5" /></button></div>
    <div className="grid grid-cols-7 overflow-hidden rounded-[14px] bg-white ring-1 ring-black/[.04]">
      {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i} className="border-b border-black/[.05] py-1.5 text-center text-[11px] font-semibold text-[#8d92a3]">{d}</div>)}
      {cells.map((d, i) => <div key={i} className={`min-h-[76px] border-b border-r border-black/[.04] p-1 ${d ? "" : "bg-[#fafbfc]"}`} onDoubleClick={d && onAdd ? () => onAdd(d) : undefined}>
        {d && <><p className={`mb-0.5 text-[12px] ${d === today() ? "grid h-5 w-5 place-items-center rounded-full bg-[#2f5bea] font-bold text-white" : "text-[#4b5267]"}`}>{Number(d.slice(8))}</p>
          {on(d).slice(0, 3).map((t) => { const s = stages.find((st) => st.id === fieldsOf(t).stage); return <button key={t.id} type="button" onClick={() => onOpen(t.id)} className="mb-0.5 block w-full truncate rounded-[5px] px-1 text-left text-[11px] text-white" style={{ background: s?.color || "#2f5bea", opacity: s?.done ? 0.5 : 1 }}>{t.title}</button>; })}
          {on(d).length > 3 && <p className="text-[10.5px] text-[#8d92a3]">+{on(d).length - 3}</p>}</>}
      </div>)}
    </div>
    {onAdd && <p className="mt-2 text-center text-[12px] text-[#8d92a3]">Double-click a day to add a task due then.</p>}
  </div>;
}

/** One task: title, stage, who's on it, dates, priority, notes, comments, trash. */
function TaskSheet({ t, stages, edit, change, setTask, onClose, onGone }: { t: BizItemCard; stages: BizStage[]; edit: boolean; change: (t: BizItemCard, f: Partial<BizTaskFields>) => void; setTask: (t: BizItemCard) => void; onClose: () => void; onGone: () => void }) {
  const { ws, api, run, toast } = useBiz();
  const f = fieldsOf(t);
  const [title, setTitle] = useState(t.title);
  const [notes, setNotes] = useState(f.notes);
  const [full, setFull] = useState<BizItemView | null>(null);
  const [talking, setTalking] = useState(false);
  const [picking, setPicking] = useState(false);
  const saveTitle = () => { if (title.trim() && title.trim() !== t.title) api.saveItem(ws.id, t.id, { title: title.trim() }).then((r) => setTask(r.item), (e) => toast(e?.message || "That didn't save.", true)); };
  const name = (u: number) => ws.people.find((p) => p.userId === u)?.name || "Someone";
  const label = (s: ReactNode) => <p className="mb-1.5 mt-5 px-1 text-[12.5px] font-semibold uppercase tracking-[.04em] text-[#7a8094]">{s}</p>;
  return <Sheet title="Task" onClose={() => { saveTitle(); if (notes !== f.notes) change(t, { notes }); onClose(); }} testId="biz-task-sheet">
    {edit ? <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} maxLength={120} aria-label="Task" className="mt-1 w-full rounded-[12px] bg-white px-3 py-3 text-[19px] font-semibold outline-none ring-1 ring-black/[.05]" data-testid="biz-task-title" />
      : <p className="mt-1 px-1 text-[19px] font-semibold">{t.title}</p>}
    {label("Stage")}
    <div className="flex flex-wrap gap-1.5">{stages.map((s) => <button key={s.id} type="button" disabled={!edit} data-haptic="selection" onClick={() => change(t, { stage: s.id })}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold ring-1 transition disabled:opacity-60 ${f.stage === s.id ? "text-white ring-transparent" : "bg-white text-[#30364a] ring-black/[.08]"}`} style={f.stage === s.id ? { background: s.color } : undefined} data-testid={`biz-task-stage-${s.id}`}>{s.name}</button>)}</div>
    {label("Assigned to")}
    <div className="flex flex-wrap items-center gap-1.5">{f.assignees.map((u) => <span key={u} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white pl-1 pr-3 text-[14px] ring-1 ring-black/[.06]"><Avatar id={u} name={name(u)} size={26} />{name(u)}</span>)}
      {edit && <button type="button" data-haptic="light" onClick={() => setPicking(true)} className="inline-flex h-9 items-center gap-1 rounded-full bg-[#eef1fb] px-3 text-[14px] font-semibold text-[#2f5bea]" data-testid="biz-task-assign"><Plus className="h-4 w-4" />{f.assignees.length ? "Change" : "Assign"}</button>}
      {!edit && !f.assignees.length && <span className="text-[14px] text-[#8d92a3]">Nobody yet</span>}</div>
    {label("Dates")}
    <div className="overflow-hidden rounded-[14px] bg-white ring-1 ring-black/[.04]">
      {(["start", "due"] as const).map((k, i) => <label key={k} className={`flex min-h-[50px] items-center justify-between gap-3 px-4 ${i ? "border-t border-black/[.06]" : ""}`}><span className="text-[16px]">{k === "start" ? "Starts" : "Due"}</span>
        <input type="date" value={f[k] ?? ""} disabled={!edit} onChange={(e) => change(t, { [k]: e.target.value || null } as Partial<BizTaskFields>)} className="h-9 rounded-lg bg-[#eef0f5] px-2 text-[15px] disabled:opacity-60" data-testid={`biz-task-${k}`} /></label>)}
    </div>
    {label("Priority")}
    <div className="flex gap-1.5">{([null, "low", "medium", "high"] as const).map((p) => <button key={p ?? "none"} type="button" disabled={!edit} data-haptic="selection" onClick={() => change(t, { priority: p })}
      className={`h-9 flex-1 rounded-[10px] text-[14px] font-semibold disabled:opacity-60 ${f.priority === p ? (p === "high" ? "bg-[#c81e2c] text-white" : "bg-[#0f1222] text-white") : "bg-white text-[#4b5267] ring-1 ring-black/[.06]"}`}>{p ? p[0].toUpperCase() + p.slice(1) : "None"}</button>)}</div>
    {label("Notes")}
    <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== f.notes) change(t, { notes }); }} readOnly={!edit} rows={4} maxLength={5000} placeholder={edit ? "Details, addresses, what's needed…" : ""} aria-label="Notes"
      className="w-full resize-none rounded-[14px] bg-white px-3.5 py-3 text-[16px] leading-snug outline-none ring-1 ring-black/[.05] focus:ring-2 focus:ring-[#2f5bea]" data-testid="biz-task-notes" />
    <Group>
      <Row icon={<MessageSquare className="h-5 w-5 text-[#4b5267]" />} title="Comments" onClick={() => void (full ? setTalking(true) : api.item(ws.id, t.id).then((r) => { setFull(r.item); setTalking(true); }, () => {}))} testId="biz-task-comments" />
      {t.level === "full" && <Row danger arrow={false} icon={<Trash2 className="h-5 w-5 text-[#d92d3a]" />} title="Move to trash" onClick={() => void run(() => api.trashItem(ws.id, t.id), "Task moved to trash").then((r) => { if (r) onGone(); })} testId="biz-task-trash" />}
    </Group>
    {picking && <Sheet title="Assign to" onClose={() => setPicking(false)}>
      <Group note="People who can't open this project aren't told until it's shared with them.">{ws.people.map((p) => { const on = f.assignees.includes(p.userId);
        return <Row key={p.userId} icon={<Avatar id={p.userId} name={p.name} />} title={p.name} detail={p.title || undefined} arrow={false}
          onClick={() => change(t, { assignees: on ? f.assignees.filter((u) => u !== p.userId) : [...f.assignees, p.userId] })}
          right={on ? <CheckCircle2 className="h-6 w-6 text-[#2f5bea]" /> : <Circle className="h-6 w-6 text-[#c1c5d1]" />} testId={`biz-assign-${p.userId}`} />; })}</Group>
    </Sheet>}
    {talking && full && <BizComments item={full} onClose={() => setTalking(false)} onCount={() => {}} onShare={() => setTalking(false)} />}
  </Sheet>;
}
