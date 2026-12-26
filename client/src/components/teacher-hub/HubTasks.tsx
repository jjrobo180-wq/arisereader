// WorkHub's Tasks screen: views and coloured lists down the side, numbers across the top, progress and what's
// next beside the list. LifeHub uses this same screen (pages/AriseTodo.tsx) over its own to-dos (shared/hubSwap.ts).
import { openHubEmail } from "@/components/teacher-hub/HubInbox";
import { FOCUS_TASK_EVENT, scrollToTask, takePendingFocus } from "@/lib/taskFocus";
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Archive, ArchiveRestore, Check, Link2, Mail, Pencil, Sparkles, Trash2, Flag, Repeat } from "lucide-react";
import { dueState, friendlyDate, type DueState } from "@shared/hubDates";
import { repeatLabel, TASK_LIST_COLORS, TASK_VIEWS, archiveTask, cleanTaskLists, saveTask, viewCounts, type TaskView } from "@shared/hubTasks";
import { resolveLink, type HubLink } from "@shared/hubLinks";
import { useSavedChoice } from "@/lib/useSavedChoice";
import { clock12, type Task, type Workspace } from "@shared/teacherHub";
import { type ToastAction } from "@/components/teacher-hub/HubToast";
import { TaskModal, taskChecker } from "@/components/teacher-hub/HubTaskEdit";
import { PinButton } from "@/components/teacher-hub/HubPins";
import { AriseAsks } from "@/components/teacher-hub/AriseAsks";
import { openAsk, startTaskAsk } from "@/lib/ariseAsks";
import { parseTaskAsk, type AriseAsk } from "@shared/ariseAsks";
import { DesignTail, TaskDesignView, type DesignProps } from "@/components/teacher-hub/TaskDesigns";
import { DEFAULT_TASK_DESIGN, TASK_DESIGNS, type TaskDesign } from "@shared/taskDesigns";
import { CheckinSheet } from "@/components/daily/DailyCheckins";
import HubImport from "@/components/teacher-hub/HubImport";
import { useAuth } from "@/context/AuthContext";
import { cleanHubImport, mergeHubImport } from "@shared/teacherHub";
import { checkinIdOf, checkinTasks, isCheckinTask } from "@shared/checkinTasks";
import { RiseCard } from "@/components/daily/Rise";
import type { DailyApi } from "@/components/daily/useDailyCheckins";
import { TaggedYou } from "@/components/teacher-hub/TaskTags";
import SharedSection from "@/components/collab/SharedSection";
import SpotlightTasks from "@/components/spotlight/SpotlightTasks";
import { usePhoneLook } from "@/lib/usePhoneLook";
import type { SpotFilter } from "@shared/spotlight";

/** "Julian Sikora + 2 more" for a to-do's links (the things still there). */
function linkSummary(workspace: Workspace, links: HubLink[]): string {
  const names = links.map((l) => resolveLink(workspace, l)?.label).filter(Boolean) as string[];
  if (!names.length) return "Linked";
  return names.length > 1 ? `${names[0].slice(0, 28)} + ${names.length - 1} more` : names[0].slice(0, 40);
}

const TODAY = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
type SectionProps = {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  remove: <K extends keyof Workspace>(key: K, rowId: string) => void;
};

export function TaskRow({ plain = false, task, today, workspace, setWorkspace, makeId, onToggle, onEdit, onDelete, list, onArchive, ariseAsk }: { plain?: boolean; task: Task; today: string; workspace: Workspace; setWorkspace: SectionProps["setWorkspace"]; makeId: () => string; onToggle: (task: Task) => void; onEdit: (task: Task) => void; onDelete: (task: Task) => void; list?: { name: string; color: string }; onArchive?: (task: Task, archived: boolean) => void; /** The "@arise" ask this to-do was made from (Todo Super App). */ ariseAsk?: AriseAsk }) {
  const email = task.emailId ? workspace.emails.find((e) => e.id === task.emailId) : undefined;
  return (
    <li className="group flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1 rounded-2xl border border-[#ececf3] bg-white p-3 transition hover:border-violet-200 hover:bg-[#fcfbff] sm:gap-y-2 sm:p-4" data-testid="task-row" data-task-id={task.id}>
      <label className={`relative mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 transition ${task.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-violet-500"}`}>
        <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Done: ${task.title}`} checked={task.done} onChange={() => onToggle(task)} />
        <Check className="h-[15px] w-[15px]" />
      </label>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`} data-testid="task-edit">
        <div className={task.done ? "text-sm font-bold text-slate-400 line-through [overflow-wrap:anywhere] sm:text-base" : "text-sm font-bold text-slate-800 [overflow-wrap:anywhere] sm:text-base"}>{email?.unread && !task.done && <NewChip />}{task.priority === "high" && <Flag className="mr-1 inline h-4 w-4 text-red-500" aria-label="Important" />}{task.title}</div>
        {email?.message && !task.done ? (
          <>
            <p className="mt-0.5 text-xs font-medium text-slate-600 [overflow-wrap:anywhere]" data-testid="task-email-from">{[email.from && `From ${email.from}`, email.sent && `Sent ${email.sent}`].filter(Boolean).join(" · ")}</p>
            <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-xs text-slate-500 [overflow-wrap:anywhere] sm:line-clamp-3" data-testid="task-email-message">{email.message.replace(/<https?:\/\/[^\s<>]+>/g, "").replace(/\n{2,}/g, "\n").trim()}</p>
          </>
        ) : task.notes && <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-xs text-slate-500 [overflow-wrap:anywhere]" data-testid="task-notes">{task.notes}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          {list && <span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-500"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: list.color }} />{list.name}</span>}
          {task.student && <span className="rounded-lg bg-teal-50 px-2 py-1 text-teal-800" data-testid="task-student">For {task.student}</span>}
          {task.priority === "high" && !task.done && <span className="rounded-lg bg-orange-50 px-2 py-1 text-orange-600">High priority</span>}
          {!task.done && <DueChip date={task.dueDate} time={task.dueTime} today={today} />}
          {task.done && task.dueDate && <span>Was due {friendlyDate(task.dueDate, today)}{task.dueTime ? ` · ${clock12(task.dueTime)}` : ""}</span>}
          {!task.dueDate && !task.done && <span>No due date</span>}
          {task.recurring && <span className="inline-flex items-center gap-1"><Repeat className="h-3.5 w-3.5" />{repeatLabel(task.recurring)}</span>}
          {task.emailId && <span className="inline-flex items-center gap-1" data-testid="task-from-email"><Mail className="h-3.5 w-3.5" />From an email</span>}
          {(task.links?.length ?? 0) > 0 && <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2 py-1 text-teal-800" data-testid="task-links"><Link2 className="h-3.5 w-3.5" />{linkSummary(workspace, task.links!)}</span>}
          {task.lastDone && <span>Last done {friendlyDate(task.lastDone, today)}</span>}
          <span className="inline-flex items-center gap-1 font-medium text-teal-700"><Pencil className="h-3.5 w-3.5" />Edit</span>
        </div>
      </button>
      {/* Always on its own line under the to-do: beside the title it squeezed the words into a thin column. */}
      {ariseAsk && <div className="order-last basis-full pl-9"><button type="button" onClick={() => openAsk(ariseAsk.id)} data-testid="task-arise-chip"
        className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${ariseAsk.status === "done" ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : ariseAsk.status === "failed" ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : "bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
        <Sparkles className="h-3.5 w-3.5" />{ariseAsk.status === "done" ? `Arise made it · Open${ariseAsk.seen ? "" : " (new)"}` : ariseAsk.status === "failed" ? "Arise couldn't make it · Try again" : ariseAsk.status === "scheduled" ? `Arise · ${ariseAsk.when.replace(/^Made /, "")}` : "Arise is making it…"}
      </button></div>}
      {/* On a phone these sit on their own line under the to-do, so the words get the full width. */}
      <div className={email ? "flex basis-full items-center gap-3 pl-9 sm:contents" : "contents"}>
        {email && (
          <div className="min-w-0 sm:order-last sm:basis-full sm:pl-9">
            <button type="button" onClick={() => openHubEmail(email.id)} aria-label={`Open the email: ${email.subject || task.title}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 text-sm font-semibold text-teal-800 hover:bg-teal-100" data-testid="task-open-email"><Mail className="h-4 w-4" />Open the email</button>
          </div>
        )}
        <span className="ml-auto sm:hidden" aria-hidden="true" />
        {!plain && <PinButton workspace={workspace} setWorkspace={setWorkspace} kind="task" refId={task.id} title={task.title} makeId={makeId} />}
        {onArchive && <button type="button" aria-label={task.archived ? `Restore ${task.title} from archive` : `Archive ${task.title}`} title={task.archived ? "Restore" : "Archive"} className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-violet-50 hover:text-violet-700" onClick={() => onArchive(task, !task.archived)}>{task.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button>}
        <button type="button" aria-label={`Delete ${task.title}`} className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => onDelete(task)}><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>
  );
}

/** Marks a forwarded email that hasn't been opened yet. */
export function NewChip() {
  return <span className="mr-1.5 inline-flex items-center rounded-full bg-teal-600 px-2 py-0.5 align-middle text-[11px] font-bold uppercase tracking-wide text-white" data-testid="email-new">New</span>;
}

const DUE_STYLE: Record<DueState, string> = { none: "bg-slate-100 text-slate-500", overdue: "bg-red-100 text-red-700", today: "bg-amber-100 text-amber-800", soon: "bg-sky-100 text-sky-800", later: "bg-slate-100 text-slate-600" };

function DueChip({ date, time, today }: { date: string; time?: string; today: string }) {
  if (!date) return null;
  const state = dueState(date, today);
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${DUE_STYLE[state]}`}>{state === "overdue" ? "Overdue · " : ""}{friendlyDate(date, today)}{time ? ` · ${clock12(time)}` : ""}</span>;
}

/** A to-do with some fields changed; a field set to undefined is taken off (no Doing, no box, no color…). */
export function patchTask(t: Task, fields: Partial<Task>): Task {
  const out = { ...t, ...fields } as Record<string, unknown>;
  for (const [key, v] of Object.entries(fields)) if (v === undefined) delete out[key];
  return out as Task;
}

export function Tasks({ workspace, setWorkspace, remove, makeId, toast, controls, plain = false, arise, extra, daily, riseCard = false, onBack }: SectionProps & {
  /** Spotlight's Back button (to Home). */
  onBack?: () => void;
  /** The Daily Check-in plugin is added (off until someone adds it, Nov 30, 2026): its card shows at the top of Today. */
  riseCard?: boolean;
  /** LifeHub: the daily check-ins (components/daily/), rows of the list next to the to-dos. */
  daily?: DailyApi;
  /** LifeHub: today's goals from other apps (Cooked's food, water, sleep…), shown above the list. */
  extra?: ReactNode;
  makeId: () => string; toast: (text: string, actions?: ToastAction[]) => void;
  /** LifeHub keeps the view and list itself (Home and the calendar jump here), so it passes them in. */
  controls?: { view: TaskView; setView: (v: TaskView) => void; list: string; setList: (id: string) => void };
  /** LifeHub's to-dos have no emails or pins, so those are left out. */
  plain?: boolean;
  /** Todo Super App: "@arise" to-dos go to Arise's AI, and the Arise tab lists every ask (lib/ariseAsks.ts). */
  arise?: { asks: AriseAsk[]; loaded: boolean; open: string | null; people: string[]; hub?: "work" | "life" };
}) {
  // Laid out like LifeHub's to-do lists: views (All, Today, Upcoming, Completed, Archived) and the
  // teacher's own coloured lists down the side, numbers across the top, progress and what's next
  // beside the list. The view, the list and the sort picked are remembered until changed.
  const today = TODAY();
  const lists = cleanTaskLists(workspace.taskLists);
  const [savedView, setSavedView] = useSavedChoice<TaskView>("hub-tasks-view", "all", TASK_VIEWS);
  const [savedList, setSavedList] = useSavedChoice<string>("hub-tasks-list", "all");
  const view = controls ? controls.view : savedView;
  const setView = controls ? controls.setView : setSavedView;
  const listPick = controls ? controls.list : savedList;
  const setListPick = controls ? controls.setList : setSavedList;
  const listId = listPick === "all" || lists.some((l) => l.id === listPick) ? listPick : "all";
  // How the page looks: one of the designs (TaskDesigns.tsx), switched from Customize, the only ways Tasks looks
  // now (the owner, Dec 5, 2026: the older looks and Quiet bells taken away). Every account, in every hub and sub-hub,
  // starts on Simple list: the "-v3" keys moved everyone onto it once. A design picked after that is kept with the
  // account (lib/accountPrefs.ts), so every computer, iPad and phone shows it.
  const [design] = useSavedChoice<TaskDesign>(plain ? "life-tasks-look-v3" : "hub-tasks-look-v3", DEFAULT_TASK_DESIGN, TASK_DESIGNS);
  const [search, setSearch] = useState("");
  // A widget tap on one to-do (lib/taskFocus.ts): show the view and list it's in, then scroll to it and light it up.
  const tasksNow = useRef(workspace.tasks); tasksNow.current = workspace.tasks;
  useEffect(() => {
    const show = (id: string) => {
      if (!id) return;
      const t = tasksNow.current.find((x) => x.id === id);
      if (t) { setView(t.archived ? "archived" : t.done ? "completed" : "all"); setListPick("all"); setSearch(""); }
      scrollToTask(id);
    };
    show(takePendingFocus());
    const on = (e: Event) => { takePendingFocus(); show(String((e as CustomEvent).detail || "")); };
    window.addEventListener(FOCUS_TASK_EVENT, on);
    return () => window.removeEventListener(FOCUS_TASK_EVENT, on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** The to-do open in the pop-up: `id: null` is a new one. */
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const views = viewCounts(workspace.tasks, listId, today);
  const listName = listId === "all" ? "Everything" : lists.find((l) => l.id === listId)?.name || "Everything";
  // The Arise tab (Todo Super App): every "@arise" ask. A notification or a to-do's chip opens it on one ask.
  const [aiTab, setAiTab] = useState(false);
  // open is "" for the list itself, an ask id for one ask, and null when nothing asked for it.
  useEffect(() => { if (arise && arise.open !== null) setAiTab(true); }, [arise?.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const newAsks = arise ? arise.asks.filter((a) => a.status === "done" && !a.seen).length : 0;
  /** Sends an "@arise" to-do to Arise and adds its to-do once Arise has it. False when it isn't one. */
  function sendAsk(text: string, extra: { listId?: string; priority?: boolean; existingId?: string } = {}): boolean {
    if (!arise || !parseTaskAsk(text)) return false;
    const id = extra.existingId || makeId();
    const started = startTaskAsk(text, id, arise.people, arise.hub);
    if (!started) return false;
    toast(started.task ? "Sending to Arise…" : "Asking Arise…");
    started.sent.then((a) => {
      const t = started.task;
      // A question is answered in the Arise tab; it isn't a to-do.
      if (!t) openAsk(a.id); // the answer opens right here, filling in when it's ready
      else if (extra.existingId) setWorkspace((p) => ({ ...p, tasks: p.tasks.map((x) => (x.id === id ? { ...x, title: t.title, dueDate: t.due, dueTime: t.dueTime || undefined, notes: t.notes, ...(extra.priority ? { priority: "high" as const } : {}), ...(extra.listId ? { listId: extra.listId } : {}) } : x)) })); // editing a task: it becomes what Arise is making
      else setWorkspace((p) => ({ ...p, tasks: [...p.tasks, { id, title: t.title, dueDate: t.due, ...(t.dueTime ? { dueTime: t.dueTime } : {}), recurring: "", done: false, notes: t.notes, ...(extra.priority ? { priority: "high" as const } : {}), ...(extra.listId ? { listId: extra.listId } : {}) }] }));
      toast(!t ? "Arise is looking into it. The answer will be in the Arise tab in a moment." : a.status === "scheduled" ? `Arise will make it ${a.when.replace(/^Made /, "")} and let you know.` : "Arise is on it. You'll get a notification when it's ready.", [{ label: "See it", run: () => openAsk(a.id) }]);
    }).catch((err: Error) => toast(err.message || "Arise couldn't take that. Try again."));
    return true;
  }

  const archive = (task: Task, on: boolean) => {
    setWorkspace((p) => ({ ...p, tasks: archiveTask(p.tasks, task.id, on) }));
    toast(on ? `Archived "${task.title}".` : `Brought back "${task.title}".`, [{ label: "Undo", run: () => setWorkspace((p) => ({ ...p, tasks: archiveTask(p.tasks, task.id, !on) })) }]);
  };
  const toggle = taskChecker(() => workspace.tasks, setWorkspace, toast);
  const emptyText = search ? "No matching tasks. Try another search." : view === "today" ? "No tasks due today or overdue. Enjoy the breathing room." : view === "upcoming" ? "Nothing scheduled ahead yet." : view === "completed" ? "Finished tasks will appear here." : view === "archived" ? "Nothing archived." : "A fresh start. Add your first to-do above.";
  const quickPlaceholder = arise ? "Add a to-do, or type @arise" : `Add a to-do${listId !== "all" ? ` to ${listName}` : ""}`;
  /** What a design can change, through the hub's own saving (setWorkspace), in every hub. */
  const designActs: DesignProps["act"] = {
    patch: (id, fields) => setWorkspace((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? patchTask(t, fields) : t)) })),
    create: (fields) => { const id = makeId(); setWorkspace((p) => ({ ...p, tasks: [...p.tasks, patchTask({ id, title: "", dueDate: "", recurring: "", done: false }, fields)] })); return id; },
    remove: (id) => remove("tasks", id),
    archive: (id) => { const t = workspace.tasks.find((x) => x.id === id); if (t) archive(t, true); },
    addList: (name) => { const list = { id: makeId(), name: name.slice(0, 60), color: TASK_LIST_COLORS[lists.length % TASK_LIST_COLORS.length] }; setWorkspace((p) => ({ ...p, taskLists: [...cleanTaskLists(p.taskLists), list] })); return list.id; },
  };
  // Fill with AI (the owner, Dec 5, 2026), in every hub's Tasks: a paste, a photo or a file read into to-dos, checked
  // before they're added (HubImport, `only: "tasks"`).
  const { token } = useAuth();
  const [filling, setFilling] = useState(false);
  const fillTasks = (items: import("@shared/teacherHub").HubImportItems) => {
    const safe = cleanHubImport(items, today);
    const n = safe.tasks.length;
    // The new to-dos go on the list picked now, if one is.
    setWorkspace((p) => { const had = new Set(p.tasks.map((t) => t.id)); const next = mergeHubImport(p, safe, makeId, null).workspace;
      return listId === "all" ? next : { ...next, tasks: next.tasks.map((t) => (had.has(t.id) ? t : { ...t, listId })) }; });
    setFilling(false);
    toast(n ? `Added ${n} ${n === 1 ? "to-do" : "to-dos"}.` : "Nothing was added.");
  };
  // Check-in rows in the designs are not to-dos: changing, deleting or tucking one away does nothing to it.
  const [checkinOpen, setCheckinOpen] = useState<string | null>(null);
  const checkinSafeActs: typeof designActs = { ...designActs,
    patch: (id, fields) => { if (!isCheckinTask(id)) designActs.patch(id, fields); },
    remove: (id) => { if (!isCheckinTask(id)) designActs.remove(id); },
    archive: (id) => { if (!isCheckinTask(id)) designActs.archive(id); } };
  // Customize is gone: Simple list is the only design (the owner, Dec 13, 2026).
  const lookMenu = (_dark = false) => null;
  // Spotlight on a phone (components/spotlight/SpotlightTasks.tsx): its own dark header and list cards, in every hub.
  const spotlight = usePhoneLook() === "spotlight";
  const [spotFilter, setSpotFilter] = useSavedChoice<SpotFilter>(plain ? "life-spot-filter" : "hub-spot-filter", "today", ["today", "upcoming", "shared", "done"]);
  const spotAdd = (title: string) => {
    if (sendAsk(title, listId !== "all" ? { listId } : {})) return;
    const id = makeId();
    setWorkspace((p) => ({ ...p, tasks: [...p.tasks, { id, title: title.slice(0, 200), dueDate: spotFilter === "today" ? today : "", recurring: "", done: false, ...(listId !== "all" ? { listId } : {}) }] }));
  };
  const shared = <SharedSection kind="list"
    seeds={lists.map((l) => ({ id: l.id, title: l.name,
      data: () => ({ tasks: workspace.tasks.filter((t) => t.listId === l.id).map((t) => ({ id: t.id, title: t.title, done: t.done, due: t.dueDate || "", assignee: null, notes: t.notes || "", doneBy: null })) }),
      moved: () => setWorkspace((p) => ({ ...p, tasks: p.tasks.filter((t) => t.listId !== l.id), taskLists: cleanTaskLists(p.taskLists).filter((x) => x.id !== l.id) })) }))}
    onKeep={(title, data) => { const listId = makeId(); setWorkspace((p) => ({ ...p, taskLists: [...cleanTaskLists(p.taskLists), { id: listId, name: title.slice(0, 60), color: TASK_LIST_COLORS[cleanTaskLists(p.taskLists).length % TASK_LIST_COLORS.length] }],
      tasks: [...data.tasks.map((t) => ({ id: makeId(), title: t.title, dueDate: t.due, recurring: "", done: t.done, listId, ...(t.notes ? { notes: t.notes } : {}) })), ...p.tasks] })); }} />;
  if (spotlight && !(aiTab && arise)) return (
    <div data-testid="hub-todo">
      <SpotlightTasks tasks={workspace.tasks} lists={lists} today={today} listId={listId} setList={setListPick} filter={spotFilter} setFilter={setSpotFilter} search={search}
        toggle={(t) => toggle(t as Task)} edit={(id) => setEditing({ id })} add={spotAdd} placeholder={arise ? "Add a task, or type @arise" : "Add a task…"} onBack={onBack}>
        {spotFilter === "today" && riseCard && daily && <RiseCard d={daily} />}
        {(spotFilter === "shared" || spotFilter === "today") && <TaggedYou design={design} view={spotFilter === "today" ? "today" : "all"} today={today} search={search} toast={(t) => toast(t)} />}
        {spotFilter === "shared" && shared}
        {spotFilter === "today" && extra && <div>{extra}</div>}
      </SpotlightTasks>
      {daily && checkinOpen && <CheckinSheet d={daily} id={checkinOpen} onClose={() => setCheckinOpen(null)} />}
      {editing && <TaskModal task={editing.id ? workspace.tasks.find((t) => t.id === editing.id) || null : null} startTitle="" today={today} lists={lists} startList={listId === "all" ? "" : listId}
        onSave={(fields) => {
          const [y, m, d] = (fields.dueDate || "").split("-").map(Number);
          const text = fields.dueDate && !/\b(by|before|on|due)\b/i.test(fields.title) ? `${fields.title} by ${m}/${d}/${y}` : fields.title;
          if (sendAsk(text, { listId: fields.listId, priority: fields.priority, ...(editing.id ? { existingId: editing.id } : {}) })) { setEditing(null); return; }
          setWorkspace((p) => ({ ...p, tasks: saveTask(p.tasks, editing.id, fields, makeId) }));
        }} onClose={() => setEditing(null)} onDelete={editing.id ? () => remove("tasks", editing.id!) : undefined} />}
    </div>
  );
  return (
    <div className="space-y-3" data-testid="hub-todo">
    {aiTab && arise ? <AriseAsks asks={arise.asks} loaded={arise.loaded} open={arise.open} say={(t) => toast(t)} onBack={() => { setAiTab(false); openAsk(null); }} />
    : <>
      {daily && riseCard && (view === "all" || view === "today") && !search.trim() && <RiseCard d={daily} />}
      <TaskDesignView p={{ design, tasks: daily?.settings.on ? [...workspace.tasks, ...checkinTasks(daily.items, today)] : workspace.tasks, lists, today, listId, setList: setListPick, listName, view, setView, views, search, setSearch,
        toggle: (t) => { if (!isCheckinTask(t.id)) return toggle(t); const c = daily?.items.find((x) => x.id === checkinIdOf(t.id)); if (c && daily!.toggle(c) === "open") setCheckinOpen(c.id); },
        edit: (id) => (isCheckinTask(id) ? setCheckinOpen(checkinIdOf(id)) : setEditing({ id })),
        people: [...(plain ? [] : workspace.students.map((x) => x.name)), ...(arise?.people || [])], act: checkinSafeActs, submitAsk: (text) => sendAsk(text, listId !== "all" ? { listId } : {}), quickPlaceholder, newAsks, onArise: arise ? () => { setAiTab(true); openAsk(null); } : undefined,
        customize: lookMenu, fill: () => setFilling(true), hubKey: arise?.hub ?? (plain ? "life" : "work"), toast, empty: emptyText }} />
      {/* To-dos other people tagged you on (shared/taskTags.ts), on the design's own surface. */}
      <TaggedYou design={design} view={view} today={today} search={search} toast={(t) => toast(t)} />
      {/* Lists shared with people or a team (shared/collab.ts): "Share this" moves one of my lists into a shared copy. */}
      {(view === "all" || view === "today") && !search.trim() && <SharedSection kind="list"
        seeds={lists.map((l) => ({ id: l.id, title: l.name,
          data: () => ({ tasks: workspace.tasks.filter((t) => t.listId === l.id).map((t) => ({ id: t.id, title: t.title, done: t.done, due: t.dueDate || "", assignee: null, notes: t.notes || "", doneBy: null })) }),
          moved: () => setWorkspace((p) => ({ ...p, tasks: p.tasks.filter((t) => t.listId !== l.id), taskLists: cleanTaskLists(p.taskLists).filter((x) => x.id !== l.id) })) }))}
        onKeep={(title, data) => { const listId = makeId(); setWorkspace((p) => ({ ...p, taskLists: [...cleanTaskLists(p.taskLists), { id: listId, name: title.slice(0, 60), color: TASK_LIST_COLORS[cleanTaskLists(p.taskLists).length % TASK_LIST_COLORS.length] }],
          tasks: [...data.tasks.map((t) => ({ id: makeId(), title: t.title, dueDate: t.due, recurring: "", done: t.done, listId, ...(t.notes ? { notes: t.notes } : {}) })), ...p.tasks] })); }} />}
      {filling && <HubImport token={token} students={plain ? [] : workspace.students.map((x) => x.name)} only="tasks" onAdd={fillTasks} onClose={() => setFilling(false)} />}
      {daily && checkinOpen && <CheckinSheet d={daily} id={checkinOpen} onClose={() => setCheckinOpen(null)} />}
      {(view === "all" || view === "today") && extra && <DesignTail design={design}><div>{extra}</div></DesignTail>}
    </>}
      {editing && <TaskModal task={editing.id ? workspace.tasks.find((t) => t.id === editing.id) || null : null} startTitle="" today={today} lists={lists} startList={listId === "all" ? "" : listId}
        onSave={(fields) => {
          // An "@arise" to-do from the pop-up (new, or an existing to-do being edited): its due date, if one was picked, is the "by" day.
          const [y, m, d] = (fields.dueDate || "").split("-").map(Number);
          const text = fields.dueDate && !/\b(by|before|on|due)\b/i.test(fields.title) ? `${fields.title} by ${m}/${d}/${y}` : fields.title;
          if (sendAsk(text, { listId: fields.listId, priority: fields.priority, ...(editing.id ? { existingId: editing.id } : {}) })) { setEditing(null); return; }
          setWorkspace((p) => ({ ...p, tasks: saveTask(p.tasks, editing.id, fields, makeId) }));
        }} onClose={() => setEditing(null)} onDelete={editing.id ? () => remove("tasks", editing.id!) : undefined} />}
    </div>
  );
}
