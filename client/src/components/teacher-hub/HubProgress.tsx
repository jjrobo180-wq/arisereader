// Arise WorkHub: IEP goal progress monitoring and service-minute tracking (push-in, pull-out and the rest).
// The rules are in shared/hubProgress.ts.
import { StudentTodosPage } from "./StudentTodos";
import { ItemConnections } from "./HubLinks";
import { GoalQuizResults } from "./HubGoalQuiz";
import { useEffect, useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { Clock, Pencil, Plus, Trash2, Users } from "lucide-react";
import { DAY_NAMES, GOAL_AREAS, SERVICE_KINDS, WEEK_DAYS, cleanDayGuide, countedPlan, goalProgress, guideDays, meetingDays, optionalDays, planFields, planText, sessionLog, weekStart, withPoint, type GoalStatus, type WeekDay } from "@shared/hubProgress";
import { friendlyDate } from "@shared/hubDates";
import type { Goal, ServiceLog, ServicePlan, Workspace } from "@shared/teacherHub";
import { Empty, Field, GhostButton, Labeled, PrimaryButton, Select, TextArea } from "./ui";
import { HubModal } from "./HubModal";
import { BlocksModal, MinutesWeekView, type LogStart } from "./HubMinutesWeek";
import { NOT_MET_REASONS, blockLogs, notMetLogs, setPlanBlock, updateLog, type MinutesItem } from "@shared/hubMinutesWeek";
import { blockName, cleanPart, cleanTeacher, placeText, schoolBlocks } from "@shared/hubBlocks";
import { BulkMinutesModal, ClassFields, MinutesPick, knownTeachers, type BulkStart } from "./HubMinutesBulk";
import { PUSH_IN, knownName, minuteNames, savedText, schoolDay, withPlans, type BulkResult } from "@shared/hubMinutesBulk";
import { MINUTE_SUBJECTS, cleanSubject } from "@shared/hubSubjects";
import { addToClass, createClass, deleteClass, editClass, restorePlans, type ClassGroup } from "@shared/hubClassMinutes";
import { AddToClassModal, ClassFormModal, DeleteClassModal, type ClassForm } from "./HubClassMinutes";
import { ClassBoard } from "./HubClassBoard";
import { MinutesStats, NotesAfterLog } from "./HubMinutesDay";
import { completion, withNotes, type Colleague } from "@shared/hubMinutesDay";
import { minutesWeek, startFresh, undoFresh } from "@shared/hubMinutesWeek";
import { API_BASE } from "@/lib/queryClient";
import { ChevronDown, Eye } from "lucide-react";

type Setter = Dispatch<SetStateAction<Workspace>>;
type Props = { workspace: Workspace; setWorkspace: Setter; remove: (key: keyof Workspace, id: string) => void; makeId: () => string; today: string };

const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const chipCls = (on: boolean) => `inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${on ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;
const STATUS: Record<GoalStatus, { word: string; cls: string; ring: string; dot: string }> = {
  met: { word: "Goal met", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", ring: "#10b981", dot: "bg-emerald-500" },
  "on track": { word: "On track", cls: "bg-teal-50 text-teal-700 ring-teal-200", ring: "#14b8a6", dot: "bg-teal-500" },
  close: { word: "Close", cls: "bg-amber-50 text-amber-700 ring-amber-200", ring: "#f59e0b", dot: "bg-amber-500" },
  behind: { word: "Behind", cls: "bg-rose-50 text-rose-700 ring-rose-200", ring: "#f43f5e", dot: "bg-rose-500" },
  "no data": { word: "No data yet", cls: "bg-slate-50 text-slate-500 ring-slate-200", ring: "#cbd5e1", dot: "bg-slate-300" },
};
/** Each goal area has its own soft colour (Dec 3, 2026), so a page of goals reads at a glance. */
const AREA_TONE: Record<string, string> = {
  Reading: "bg-sky-50 text-sky-700", Writing: "bg-violet-50 text-violet-700", Math: "bg-indigo-50 text-indigo-700",
  Behavior: "bg-orange-50 text-orange-700", "Social skills": "bg-pink-50 text-pink-700", Communication: "bg-cyan-50 text-cyan-700",
  "Self-help": "bg-lime-50 text-lime-700",
};
const areaTone = (area: string) => AREA_TONE[area] || "bg-slate-100 text-slate-600";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const AVATARS = ["from-violet-500 to-indigo-500", "from-teal-500 to-emerald-500", "from-amber-500 to-orange-500", "from-pink-500 to-rose-500", "from-sky-500 to-blue-500", "from-fuchsia-500 to-purple-500"];
const avatarOf = (name: string) => AVATARS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARS.length];

/** How far along, as a ring. */
function Ring({ percent, color, label }: { percent: number; color: string; label: string }) {
  const r = 30, c = 2 * Math.PI * r;
  return <div className="relative h-[76px] w-[76px] shrink-0" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
    <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
      <circle cx="38" cy="38" r={r} fill="none" stroke="#f1f5f9" strokeWidth="8" />
      <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, percent)) / 100)} style={{ transition: "stroke-dashoffset .6s ease" }} />
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-[15px] font-bold tabular-nums text-slate-900">{percent}%</span>
  </div>;
}

/** The readings over time: a soft area under the line, the target as a dashed line, the latest point ringed. */
function Spark({ goal, color }: { goal: Goal; color: string }) {
  const pts = [...goal.points].sort((a, b) => a.date.localeCompare(b.date));
  if (!pts.length) return <div className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">The trend shows here after the first data point.</div>;
  const values = [...pts.map((p) => p.value), goal.target, goal.baseline];
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const W = 300, H = 96;
  const y = (v: number) => H - 10 - ((v - lo) / span) * (H - 22);
  const x = (i: number) => (pts.length === 1 ? W / 2 : 10 + (i / (pts.length - 1)) * (W - 20));
  const line = pts.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const id = `g-${goal.id}`;
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full overflow-visible" role="img" aria-label={`Trend: ${pts.map((p) => p.value).join(", ")}; goal ${goal.target}`}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.28" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <line x1="0" x2={W} y1={y(goal.target)} y2={y(goal.target)} stroke="#94a3b8" strokeDasharray="5 5" strokeWidth="1.2" />
      <text x={W} y={y(goal.target) - 5} textAnchor="end" className="fill-slate-400 text-[10px] font-semibold">Goal {goal.target}</text>
      {pts.length > 1 && <polygon points={`${x(0)},${H} ${line} ${x(pts.length - 1)},${H}`} fill={`url(#${id})`} />}
      {pts.length > 1 && <polyline fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={line} />}
      {pts.map((p, i) => <circle key={p.id} cx={x(i)} cy={y(p.value)} r={p === last ? 5 : 3} fill={p === last ? "#fff" : color} stroke={color} strokeWidth={p === last ? 3 : 0}><title>{`${p.date}: ${p.value}${p.note ? ` · ${p.note}` : ""}`}</title></circle>)}
    </svg>
  );
}

type GoalDraft = { id: string | null; student: string; area: string; text: string; baseline: string; target: string; unit: string; direction: "up" | "down"; startDate: string; targetDate: string };

/** "Start fresh": the percentages and missed days count only from a day you pick (today, or the first real day). */
function FreshStart({ today, onStart, undo, onUndo }: { today: string; onStart: (from: string) => void; undo: null | (() => void); onUndo: () => void }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(today);
  if (undo) return <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200/70" data-testid="minutes-fresh-done"><span>Counting starts fresh.</span><button type="button" onClick={onUndo} className="min-h-9 rounded-lg px-2 font-semibold text-slate-900 hover:bg-slate-100">Undo</button></div>;
  if (!open) return <div className="flex justify-end"><button type="button" onClick={() => setOpen(true)} className="min-h-9 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800" data-testid="minutes-fresh">Start counting fresh…</button></div>;
  return <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/70" data-testid="minutes-fresh-panel">
    <p className="text-sm font-semibold text-slate-900">Start counting fresh</p>
    <p className="mt-0.5 text-xs leading-5 text-slate-500">Testing, a late start, a new caseload: pick the day your minutes really begin. Days before it stop counting as missed and drop out of the percentages. Sessions you logged are kept.</p>
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <label className="text-xs text-slate-500">Count from <input type="date" value={from} max={today} onChange={(e) => e.target.value && setFrom(e.target.value)} className="ml-1 min-h-9 rounded-lg border border-slate-200 px-2 text-sm text-slate-900" aria-label="Count from" /></label>
      <span className="flex-1" />
      <button type="button" onClick={() => setOpen(false)} className="min-h-9 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
      <button type="button" onClick={() => { setOpen(false); onStart(from); }} className="min-h-9 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800" data-testid="minutes-fresh-go">Start fresh</button>
    </div>
  </div>;
}

export function GoalsTab({ workspace, setWorkspace, remove, makeId, today }: Props) {
  // A link to a goal (shared/hubLinks.ts) opens Goals on that student's goals.
  const [student, setStudent] = useState(() => { try { const id = sessionStorage.getItem("arise-goal-focus"); return (id && workspace.goals.find((g) => g.id === id)?.student) || ""; } catch { return ""; } });
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const [adding, setAdding] = useState<{ goalId: string; date: string; value: string; note: string } | null>(null);
  const goals = useMemo(() => workspace.goals.filter((g) => !student || g.student === student), [workspace.goals, student]);
  const names = workspace.students.map((s) => s.name);
  const blank = (): GoalDraft => ({ id: null, student, area: "Reading", text: "", baseline: "0", target: "", unit: "%", direction: "up", startDate: today, targetDate: "" });

  function saveGoal(e: FormEvent) {
    e.preventDefault();
    if (!draft || !draft.student || !draft.text.trim()) return;
    const base = num(draft.baseline), target = num(draft.target);
    if (base === null || target === null) return;
    const fields = { student: draft.student, area: draft.area, text: draft.text.trim(), baseline: base, target, unit: draft.unit.trim(), direction: (target < base ? "down" : "up") as "up" | "down", startDate: draft.startDate, targetDate: draft.targetDate };
    setWorkspace((p) => ({ ...p, goals: draft.id ? p.goals.map((g) => (g.id === draft.id ? { ...g, ...fields } : g)) : [...p.goals, { id: makeId(), ...fields, points: [] }] }));
    setDraft(null);
  }
  function savePoint(e: FormEvent) {
    e.preventDefault();
    const value = adding ? num(adding.value) : null;
    if (!adding || value === null) return;
    setWorkspace((p) => ({ ...p, goals: p.goals.map((g) => (g.id === adding.goalId ? withPoint(g, { id: makeId(), date: adding.date || today, value, note: adding.note.trim() }) : g)) }));
    setAdding(null);
  }
  const editing = adding ? workspace.goals.find((g) => g.id === adding.goalId) : undefined;

  // The whole caseload at a glance: how many goals, and how many on track, behind, or waiting for data.
  const all = useMemo(() => workspace.goals.map((g) => goalProgress(g, today).status), [workspace.goals, today]);
  const count = (...st: GoalStatus[]) => all.filter((x) => st.includes(x)).length;
  const withGoals = names.filter((n) => workspace.goals.some((g) => g.student === n));
  const openEdit = (g: Goal) => setDraft({ id: g.id, student: g.student, area: g.area, text: g.text, baseline: String(g.baseline), target: String(g.target), unit: g.unit, direction: g.direction, startDate: g.startDate, targetDate: g.targetDate });

  return (
    <>
      <section className="overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-900 p-6 text-white shadow-[0_20px_60px_-30px_rgba(76,29,149,.7)] sm:p-8" data-testid="goals-hero">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-200/80">Progress monitoring</p>
            <h2 className="mt-1 text-[28px] font-semibold tracking-tight sm:text-[32px]">IEP goals</h2>
            <p className="mt-1 max-w-xl text-sm text-indigo-100/80">Add a data point each time you check progress. The trend shows whether each student is on track for their target date.</p>
          </div>
          <button type="button" onClick={() => setDraft(blank())} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-violet-50" data-testid="goal-new"><Plus className="h-4 w-4" /> New IEP goal</button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["Goals", workspace.goals.length, "text-white"], ["On track or met", count("on track", "met"), "text-emerald-300"], ["Behind or close", count("behind", "close"), "text-amber-300"], ["Need data", count("no data"), "text-slate-300"]] as const).map(([label, n, tone]) => (
            <div key={label} className="rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-white/10 backdrop-blur">
              <div className={`text-2xl font-semibold tabular-nums ${tone}`}>{n}</div>
              <div className="text-xs text-indigo-100/70">{label}</div>
            </div>
          ))}
        </div>
      </section>

      {names.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Show goals for" data-testid="goal-students">
          {["", ...(withGoals.length ? withGoals : names)].map((n) => {
            const on = student === n;
            const k = n ? workspace.goals.filter((g) => g.student === n).length : workspace.goals.length;
            return <button key={n || "all"} type="button" aria-pressed={on} onClick={() => setStudent(n)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-3.5 text-sm font-semibold transition ${on ? "bg-slate-950 text-white shadow-sm" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300"}`}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white ${n ? `bg-gradient-to-br ${avatarOf(n)}` : on ? "bg-white/20" : "bg-slate-800"}`}>{n ? initials(n) : <Users className="h-3.5 w-3.5" />}</span>
              {n || "All students"}<span className={`tabular-nums ${on ? "text-white/60" : "text-slate-400"}`}>{k}</span>
            </button>;
          })}
        </div>
      )}

      {goals.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3" data-testid="goal-cards">
          {goals.map((g) => {
            const pr = goalProgress(g, today);
            const st = STATUS[pr.status];
            const last = g.points.length ? g.points[g.points.length - 1] : null;
            return (
              <article key={g.id} className="group flex min-w-0 flex-col rounded-[24px] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-20px_rgba(15,23,42,.25)] ring-1 ring-slate-200/70 transition hover:shadow-[0_1px_2px_rgba(15,23,42,.04),0_20px_40px_-20px_rgba(15,23,42,.35)]" data-testid="goal-card">
                <header className="flex items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white ${avatarOf(g.student)}`}>{initials(g.student)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-slate-950">{g.student}</p>
                    <span className={`mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${areaTone(g.area)}`}>{g.area}</span>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.cls}`}><span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />{st.word}</span>
                </header>

                <p className="mt-4 break-words text-[15px] font-medium leading-6 text-slate-800">{g.text}</p>

                <div className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-50/80 p-3">
                  <Ring percent={pr.percent} color={st.ring} label={`${g.student} progress on goal`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5"><span className="text-[28px] font-semibold leading-none tabular-nums text-slate-950">{pr.latest ?? "—"}</span><span className="truncate text-sm text-slate-500">{g.unit}</span></div>
                    <p className="mt-1 text-xs text-slate-500">from {g.baseline} toward <span className="font-semibold text-slate-700">{g.target}{g.unit === "%" ? "%" : ""}</span></p>
                    {pr.expected !== null && pr.status !== "met" && pr.status !== "no data" && <p className="mt-0.5 text-xs text-slate-400">Expected by now: {Math.round(pr.expected * 100)}%</p>}
                  </div>
                </div>

                <div className="mt-4"><Spark goal={g} color={st.ring === "#cbd5e1" ? "#6366f1" : st.ring} /></div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-500">
                  <span className="rounded-full bg-slate-100 px-2 py-1">Started {friendlyDate(g.startDate, today) || g.startDate}</span>
                  {g.targetDate && <span className="rounded-full bg-slate-100 px-2 py-1">Target {friendlyDate(g.targetDate, today)}</span>}
                  <span className="rounded-full bg-slate-100 px-2 py-1">{last ? `Checked ${friendlyDate(last.date, today)}` : "Not checked yet"}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-1">{g.points.length} {g.points.length === 1 ? "data point" : "data points"}</span>
                </div>

                <GoalQuizResults goal={g} />
                <ItemConnections kind="goal" id={g.id} text={`${g.student} ${g.area} ${g.text}`} setWorkspace={(u) => setWorkspace((p) => u(p))} focusKey="arise-goal-focus" />

                <div className="mt-auto flex gap-2 pt-4">
                  <button type="button" onClick={() => setAdding({ goalId: g.id, date: today, value: "", note: "" })} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800" data-testid="goal-add-data"><Plus className="h-4 w-4" /> Add data</button>
                  <button type="button" onClick={() => openEdit(g)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50" aria-label={`Edit ${g.student}'s goal`}><Pencil className="h-4 w-4" /> Edit</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
        <p className="text-base font-semibold text-slate-900">{names.length ? "No goals yet" : "Add your students first"}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{names.length ? "Tap New IEP goal to start tracking one. Each data point you add builds the trend line." : "Add your students on the Caseload tab, then add their goals here."}</p>
        {names.length > 0 && <button type="button" onClick={() => setDraft(blank())} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> New IEP goal</button>}
      </div>}

      {draft && (
        <HubModal title={draft.id ? "Edit goal" : "New goal"} onClose={() => setDraft(null)}
          footer={<div className="flex flex-wrap gap-2"><PrimaryButton onClick={() => (document.getElementById("goal-form") as HTMLFormElement | null)?.requestSubmit()}>Save goal</PrimaryButton><GhostButton onClick={() => setDraft(null)}>Cancel</GhostButton>{draft.id && <button type="button" onClick={() => { remove("goals", draft.id!); setDraft(null); }} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Delete</button>}</div>}>
          <form id="goal-form" onSubmit={saveGoal} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Labeled label="Student"><Select value={draft.student} onChange={(e) => setDraft({ ...draft, student: e.target.value })} required><option value="">Choose student</option>{[...new Set([...names, draft.student].filter(Boolean))].map((n) => <option key={n}>{n}</option>)}</Select></Labeled>
            <Labeled label="Area"><Select value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })}>{GOAL_AREAS.map((a) => <option key={a}>{a}</option>)}</Select></Labeled>
            <Labeled label="Goal" className="sm:col-span-2"><TextArea value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="By June, Jordan will read 60 words per minute…" required maxLength={600} /></Labeled>
            <Labeled label="Starting point"><Field type="number" inputMode="decimal" step="any" value={draft.baseline} onChange={(e) => setDraft({ ...draft, baseline: e.target.value })} required /></Labeled>
            <Labeled label="Target"><Field type="number" inputMode="decimal" step="any" value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} required /></Labeled>
            <Labeled label="Measured in" className="sm:col-span-2"><Field value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="%, words per minute, out of 4 trials…" maxLength={30} /></Labeled>
            <Labeled label="Start date"><Field type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} /></Labeled>
            <Labeled label="Target date"><Field type="date" value={draft.targetDate} onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })} /></Labeled>
            <p className="text-xs text-slate-500 sm:col-span-2">Lower is better? Set the target below the starting point (like 10 outbursts a week down to 2) and it is tracked that way.</p>
          </form>
        </HubModal>
      )}

      {adding && editing && (
        <HubModal title={`Add data · ${editing.student}`} onClose={() => setAdding(null)} size="sm"
          footer={<div className="flex gap-2"><PrimaryButton onClick={() => (document.getElementById("point-form") as HTMLFormElement | null)?.requestSubmit()} disabled={num(adding.value) === null}>Save</PrimaryButton><GhostButton onClick={() => setAdding(null)}>Cancel</GhostButton></div>}>
          <form id="point-form" onSubmit={savePoint} className="grid grid-cols-1 gap-3">
            <p className="text-sm text-slate-600">{editing.text}</p>
            <Labeled label={`Score${editing.unit ? ` (${editing.unit})` : ""}`}><Field data-autofocus type="number" inputMode="decimal" step="any" value={adding.value} onChange={(e) => setAdding({ ...adding, value: e.target.value })} required /></Labeled>
            <Labeled label="Date"><Field type="date" value={adding.date} onChange={(e) => setAdding({ ...adding, date: e.target.value })} /></Labeled>
            <Labeled label="Note (optional)"><Field value={adding.note} onChange={(e) => setAdding({ ...adding, note: e.target.value })} maxLength={200} /></Labeled>
            {editing.points.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Earlier data</div>
                <ul className="space-y-1">{[...editing.points].reverse().slice(0, 8).map((p) => (
                  <li key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1 text-sm"><span className="flex-1">{friendlyDate(p.date, today)} · <strong>{p.value}</strong>{p.note ? ` · ${p.note}` : ""}</span>
                    <button type="button" aria-label={`Delete the ${p.date} score`} className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => setWorkspace((w) => ({ ...w, goals: w.goals.map((g) => (g.id === editing.id ? { ...g, points: g.points.filter((x) => x.id !== p.id) } : g)) }))}><Trash2 className="h-4 w-4" /></button></li>
                ))}</ul>
              </div>
            )}
          </form>
        </HubModal>
      )}
    </>
  );
}

/** A session being logged, or (with an id) a logged one being changed. */
type LogDraft = {
  id?: string | null; student: string; date: string; kind: string; minutes: string;
  /** A note about the session, or why it did not happen. */
  note: string;
  /** The block it is in ("" for its plan's block). */
  block: string;
  /** The session did not happen. */
  notMet: boolean;
  /** The subject ("" for its service's subject). */
  subject: string;
  /** "Did not meet" for this student only, or for everyone still waiting in the block or on the day. */
  scope: "one" | "block" | "day";
  others?: LogStart["others"];
};
/**
 * Two ways to look at the minutes. Main: the day's classes; tap one to mark each student's minutes, how they did, a note
 * for each and a note for the class, and to add or take out students. Quick log: the week as a grid, one tap a block.
 */
type MinutesLook = "main" | "quick" | "todos";
const LOOKS: [MinutesLook, string][] = [["main", "Main"], ["quick", "Quick log"], ["todos", "Student to-dos"]];
const readLook = (): MinutesLook => { try { const v = localStorage.getItem("arise-hub-minutes-look"); return v === "quick" || v === "todos" ? v : "main"; } catch { return "main"; } };
/** Another case manager's minutes are only looked at: the Quick log works on them (the Main view writes class notes). */
const VIEW_ONLY_LOOKS: MinutesLook[] = ["quick"];
/** A plan being set: counted by the day (a day guide) or by the week. */
type PlanDraft = { /** A name is being typed, for a student who is not on the list. */ other?: boolean; id: string | null; student: string; kind: string; mode: "days" | "week"; perWeek: string; days: WeekDay[]; perDay: string; /** The block this service is in ("" for none). */ block: string; /** The half of the block ("" for the whole block), and whose class is pushed in to. */ part: string; teacher: string; /** The subject ("" for none). */ subject: string };

/** The choice in a list of students that opens a box to type a name that is not on the list. */
const OTHER_NAME = "__another_name__";

export function MinutesTab({ workspace: own, setWorkspace: setOwn, remove: removeOwn, makeId, today, token = null }: Props & { /** For reading a screenshot into the students to tick. */ token?: string | null }) {
  // ── Another case manager's minutes, view only ──
  const [colleagues, setColleagues] = useState<Colleague[] | null>(null);
  const [colleagueState, setColleagueState] = useState<"" | "loading" | "error">("");
  const [viewing, setViewing] = useState<number | null>(null);
  const [whoOpen, setWhoOpen] = useState(false);
  const colleague = viewing === null ? null : colleagues?.find((c) => c.id === viewing) ?? null;
  const readOnly = !!colleague;
  const workspace: Workspace = colleague ? { ...own, services: colleague.minutes.services, serviceLogs: colleague.minutes.serviceLogs, minuteBlocks: colleague.minutes.minuteBlocks, minuteOptionalDays: colleague.minutes.minuteOptionalDays } : own;
  // Nothing is ever written while someone else's minutes are on screen.
  const setWorkspace: Setter = readOnly ? () => {} : setOwn;
  const remove: Props["remove"] = readOnly ? () => {} : removeOwn;
  async function loadColleagues() {
    if (colleagues || colleagueState === "loading" || !token) return;
    setColleagueState("loading");
    try {
      const res = await fetch(`${API_BASE}/api/teacher-hub/colleagues/minutes`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setColleagues(Array.isArray(data?.colleagues) ? data.colleagues : []);
      setColleagueState("");
    } catch { setColleagueState("error"); }
  }
  const [editing, setEditing] = useState(false);
  /** Sessions just logged with one tap, so a note can be added to them right away. */
  const [justLogged, setJustLogged] = useState<string[]>([]);
  const [noting, setNoting] = useState(false);
  useEffect(() => { if (!justLogged.length || noting) return; const t = setTimeout(() => setJustLogged([]), 15000); return () => clearTimeout(t); }, [justLogged, noting]);
  const [log, setLog] = useState<LogDraft | null>(null);
  /** The pop-up for several students at once: minutes for one day, or the minutes they need every week. */
  const [bulk, setBulk] = useState<BulkStart | null>(null);
  /** What the last save for several students did, shown for a few seconds. */
  const [saved, setSaved] = useState("");
  const [freshUndo, setFreshUndo] = useState<null | (() => void)>(null);
  /** The plans a deleted class had, so the delete can be taken back while the message shows. */
  const [undoPlans, setUndoPlans] = useState<ServicePlan[] | null>(null);
  const [classAdd, setClassAdd] = useState<string | null>(null);
  const [classDelete, setClassDelete] = useState<string | null>(null);
  /** The class form: "" for a new class, a key to change that class, null when closed. */
  const [classForm, setClassForm] = useState<string | null>(null);
  function saveClassForm(form: ClassForm, group: ClassGroup | null) {
    if (group) {
      setWorkspace((w) => ({ ...w, services: editClass(w.services, group, form) }));
      setSaved("Class changed.");
    } else {
      setWorkspace((w) => ({ ...w, services: createClass(w.services, form.names, { ...form, minutesPerWeek: Number(form.perWeek) || 0 }, makeId, weekStart(today)) }));
      setSaved(`Class added with ${form.names.length} ${form.names.length === 1 ? "student" : "students"}.`);
    }
    setUndoPlans(null);
    setClassForm(null);
  }
  useEffect(() => { if (!saved) return; const timer = setTimeout(() => { setSaved(""); setUndoPlans(null); }, undoPlans ? 15000 : 7000); return () => clearTimeout(timer); }, [saved, undoPlans]);
  const [plan, setPlan] = useState<PlanDraft | null>(null);
  const [lookChosen, setLookState] = useState<MinutesLook>(readLook);
  const look: MinutesLook = readOnly && !VIEW_ONLY_LOOKS.includes(lookChosen) ? "quick" : lookChosen;
  const [settingBlocks, setSettingBlocks] = useState(false);
  const blocks = useMemo(() => schoolBlocks(workspace), [workspace.minuteBlocks]);
  const setLook = (v: MinutesLook) => { setLookState(v); try { localStorage.setItem("arise-hub-minutes-look", v); } catch { /* the choice just isn't remembered */ } };
  // A student does not have to be on the caseload to be given minutes: a name can be typed, and is on the list from then on.
  const names = useMemo(() => minuteNames(workspace), [workspace.students, workspace.services, workspace.serviceLogs]);
  /** The optional days (Wednesday unless the teacher chose others): nothing is due on them, and they are not days to pick. */
  const optional = useMemo(() => optionalDays(workspace), [workspace.minuteOptionalDays]);
  const meeting = meetingDays(optional);
  // Each plan as it counts: an optional day asks for nothing.
  const plans = workspace.services.map((p) => countedPlan(p, optional)).sort((a, b) => a.student.localeCompare(b.student) || a.kind.localeCompare(b.kind));
  const statsWeek = useMemo(() => minutesWeek(workspace.services, workspace.serviceLogs, blocks, today, today, optional), [workspace.services, workspace.serviceLogs, blocks, today, optional]);
  const stats = useMemo(() => completion(statsWeek, today, workspace.services, workspace.serviceLogs, today, optional), [statsWeek, workspace.services, workspace.serviceLogs, today, optional]);

  const logReady = log && !log.notMet ? sessionLog({ ...log, date: log.date || today }) : null;
  /** "Did not meet": a record for the student in the pop-up, or for everyone still waiting in the block or on the day that was tapped. */
  const notMet = !log || !log.notMet ? [] : notMetLogs(
    !log.id && log.others && log.scope !== "one" ? log.others[log.scope] : [{ student: log.student, kind: log.kind, date: log.date || today, block: log.block, state: "today" }],
    log.note,
  );
  const canSaveLog = !!log && (log.notMet ? notMet.length > 0 : !!logReady);
  function saveLog(e: FormEvent) {
    e.preventDefault();
    if (!log || !canSaveLog) return;
    const id = log.id;
    if (log.notMet) {
      // Nobody is marked twice for the same day.
      setWorkspace((w) => ({ ...w, serviceLogs: id ? updateLog(w.serviceLogs, id, notMet[0]) : [...w.serviceLogs, ...notMet.filter((made) => !w.serviceLogs.some((l) => l.notMet && l.student === made.student && l.kind === made.kind && l.date === made.date)).map((made) => ({ id: makeId(), ...made }))] }));
    } else if (logReady) {
      const session = { ...logReady, ...(log.block ? { block: log.block } : {}), ...(cleanSubject(log.subject) ? { subject: cleanSubject(log.subject) } : {}) };
      setWorkspace((w) => ({ ...w, serviceLogs: id ? updateLog(w.serviceLogs, id, session) : [...w.serviceLogs, { id: makeId(), ...session }] }));
    }
    setLog(null);
  }
  /** From the block grid: one tap logs the block's students as given, each with the usual time. */
  function logItems(items: MinutesItem[]) {
    const sessions = blockLogs(items).map((session) => ({ id: makeId(), ...session }));
    if (!sessions.length || readOnly) return;
    setWorkspace((w) => ({ ...w, serviceLogs: [...w.serviceLogs, ...sessions] }));
    setJustLogged(sessions.map((x) => x.id));
  }
  /** Take back sessions marked by mistake (one, a block, or everything just logged). */
  function unlog(ids: string[]) {
    if (!ids.length || readOnly) return;
    setWorkspace((w) => ({ ...w, serviceLogs: w.serviceLogs.filter((l) => !ids.includes(l.id)) }));
    setJustLogged((j) => j.filter((x) => !ids.includes(x)));
    setSaved(ids.length === 1 ? "Undone." : `${ids.length} marks undone.`);
  }
  /** From the block grid: the log pop-up for the student that was tapped, to type other minutes or to say they did not meet. */
  function logFrom(from: LogStart) {
    setLog({ ...newLog(), date: from.date, block: from.block || "", student: from.student || "", kind: from.kind || "Push-in", minutes: from.minutes ? String(from.minutes) : "", notMet: !!from.notMet, others: from.others });
  }
  /** From the pop-up for several students: a session for each one ticked, or each one's required minutes. */
  function saveBulk(result: BulkResult) {
    const made = result.logs.map((session) => ({ id: makeId(), ...session }));
    if (made.length) setJustLogged(made.map((x) => x.id));
    setWorkspace((w) => ({
      ...w,
      serviceLogs: made.length ? [...w.serviceLogs, ...made] : w.serviceLogs,
      services: result.plans.length ? withPlans(w.services, result.plans, makeId, today, optional) : w.services,
    }));
    setUndoPlans(null);
    setSaved(savedText(result));
    setBulk(null);
  }
  function addStudentsToClass(group: ClassGroup, names: string[]) {
    setWorkspace((w) => ({ ...w, services: addToClass(w.services, group, names, makeId, weekStart(today)) }));
    setUndoPlans(null);
    setSaved(`${names.length} ${names.length === 1 ? "student" : "students"} added to ${[group.title, group.label].filter(Boolean).join(" · ")}.`);
    setClassAdd(null);
  }
  function removeClass(group: ClassGroup, removeMinutes: boolean) {
    const ids = new Set(group.students.map((s) => s.planId));
    setUndoPlans(workspace.services.filter((p) => ids.has(p.id)));
    setWorkspace((w) => ({ ...w, services: deleteClass(w.services, group, removeMinutes) }));
    setSaved(`${[group.title, group.label].filter(Boolean).join(" · ")} deleted.`);
    setClassDelete(null);
  }
  /**
   * Add in the block grid. For a student that was tapped: the log pop-up. For a block on a meeting day: the pop-up that puts
   * several students in it every week. On an optional day (or a weekend) nobody is put there every week: it logs the minutes you gave.
   */
  function addFrom(from: LogStart) {
    if (from.student) return logFrom(from);
    const days = schoolDay(from.date, optional);
    setBulk({ mode: days.length ? "plan" : "log", date: from.date, block: from.block || "", days });
  }
  /** A logged session opened to be changed. */
  function editLog(logId: string) {
    const l = workspace.serviceLogs.find((x) => x.id === logId);
    if (l) setLog({ ...newLog(), id: l.id, student: l.student, date: l.date, kind: l.kind, minutes: l.notMet ? "" : String(l.minutes), note: l.note || "", block: l.block && blocks.some((b) => b.id === l.block) ? l.block : "", notMet: !!l.notMet, subject: cleanSubject(l.subject) });
  }
  const planReady = plan && !(plan.mode === "days" && !plan.days.length) ? planFields({ student: knownName(plan.student, names), kind: plan.kind, perWeek: plan.perWeek, days: plan.mode === "days" ? plan.days : [], perDay: plan.perDay }) : null;
  function editPlan(p: ServicePlan) {
    const guide = cleanDayGuide(p.days), days = guideDays(p);
    setPlan({ id: p.id, student: p.student, kind: p.kind, mode: days.length ? "days" : "week", perWeek: String(p.minutesPerWeek || ""), days, perDay: days.length ? String(guide[days[0]]) : "", block: p.block && blocks.some((b) => b.id === p.block) ? p.block : "", part: cleanPart(p.part) || "", teacher: cleanTeacher(p.teacher), subject: cleanSubject(p.subject) });
  }
  /** Where the plan being set is, as it will be saved: a half needs a block, and a class is for push-in. */
  const planPlace = plan ? { ...(plan.block ? { block: plan.block } : {}), ...(plan.block && cleanPart(plan.part) ? { part: cleanPart(plan.part) } : {}), ...(plan.kind === PUSH_IN && cleanTeacher(plan.teacher) ? { teacher: cleanTeacher(plan.teacher) } : {}) } : {};
  function savePlan(e: FormEvent) {
    e.preventDefault();
    if (!plan || !planReady) return;
    const fields = { ...planReady, ...planPlace, ...(cleanSubject(plan.subject) ? { subject: cleanSubject(plan.subject) } : {}) };
    // Written out whole, so a plan changed from a day guide to a weekly number does not keep its old days.
    setWorkspace((w) => ({
      ...w,
      services: plan.id
        ? w.services.map((s) => (s.id === plan.id ? { id: s.id, ...fields, since: s.since || weekStart(today) } : s))
        : [...w.services.filter((s) => !(s.student === fields.student && s.kind === fields.kind)), { id: makeId(), ...fields, since: weekStart(today) }],
    }));
    setPlan(null);
  }
  const newPlan = (): PlanDraft => ({ id: null, student: "", kind: "Push-in", mode: "days", perWeek: "", days: [], perDay: "", block: "", part: "", teacher: "", subject: "" });
  const newLog = (): LogDraft => ({ student: "", date: today, kind: "Push-in", minutes: "", note: "", block: "", notMet: false, scope: "one", subject: "" });

  return (
    <>
      <section className="grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="minutes-page">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-[26px] font-semibold tracking-tight text-slate-950">Service Minutes Log</h2>
          <div className="relative">
            <button type="button" onClick={() => { setWhoOpen((o) => !o); void loadColleagues(); }} aria-expanded={whoOpen} className="inline-flex min-h-10 max-w-[11rem] items-center gap-1 rounded-full bg-slate-100 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-200" data-testid="minutes-who">
              <span className="truncate">{colleague ? colleague.name : "My students"}</span><ChevronDown className="h-4 w-4 shrink-0" />
            </button>
            {whoOpen && (
              <div className="absolute right-0 z-30 mt-1 w-64 overflow-hidden rounded-2xl bg-white py-1 shadow-xl ring-1 ring-slate-200" role="menu" data-testid="minutes-who-menu">
                <button type="button" role="menuitem" onClick={() => { setViewing(null); setWhoOpen(false); }} className={`block w-full px-4 py-2.5 text-left text-sm ${viewing === null ? "font-semibold text-slate-950" : "text-slate-700"} hover:bg-slate-50`}>My students</button>
                <div className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Other case managers</div>
                {colleagueState === "loading" && <p className="px-4 py-2 text-sm text-slate-500">Loading…</p>}
                {colleagueState === "error" && <button type="button" onClick={() => { setColleagueState(""); void loadColleagues(); }} className="block w-full px-4 py-2 text-left text-sm text-red-700">Couldn't load. Try again</button>}
                {colleagues?.map((c) => <button key={c.id} type="button" role="menuitem" onClick={() => { setViewing(c.id); setWhoOpen(false); setEditing(false); }} className={`block w-full truncate px-4 py-2.5 text-left text-sm ${viewing === c.id ? "font-semibold text-slate-950" : "text-slate-700"} hover:bg-slate-50`}>{c.name} <span className="text-slate-400">· {new Set(c.minutes.services.map((p) => p.student)).size}</span></button>)}
                {colleagues && !colleagues.length && <p className="px-4 py-2 text-xs leading-5 text-slate-500">No one at your school has shared their minutes yet. Each case manager turns it on under Edit on their Minutes page.</p>}
              </div>
            )}
          </div>
          {!readOnly && <button type="button" onClick={() => setEditing((e) => !e)} aria-pressed={editing} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${editing ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`} data-testid="minutes-edit">{editing ? "Done" : <><Pencil className="h-3.5 w-3.5" /> Edit</>}</button>}
        </div>
        {colleague && <p className="flex items-center gap-2 rounded-2xl bg-slate-100 px-3 py-2 text-sm text-slate-700" data-testid="minutes-view-only"><Eye className="h-4 w-4 shrink-0" /> {colleague.name}'s students · view only</p>}

        <div role="tablist" aria-label="How to look at the minutes" className="flex gap-1 rounded-2xl bg-slate-100 p-1" data-testid="minutes-look">
          {LOOKS.filter(([key]) => !readOnly || VIEW_ONLY_LOOKS.includes(key)).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={look === key} onClick={() => setLook(key)} className={`min-h-11 flex-1 whitespace-nowrap rounded-xl px-3 text-sm font-bold transition ${look === key ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{label}</button>
          ))}
        </div>

        {look === "quick" && <MinutesStats {...stats} />}
        {look === "quick" && !readOnly && plans.length > 0 && <FreshStart today={today} onStart={(from) => {
          let before: Record<string, string | undefined> = {};
          setWorkspace((w) => { const r = startFresh(w.services, from); before = r.before; return { ...w, services: r.plans }; });
          setFreshUndo(() => () => setWorkspace((w) => ({ ...w, services: undoFresh(w.services, before) })));
          setSaved(`Counting from ${from === today ? "today" : from}. Earlier days no longer count as missed.`);
        }} undo={freshUndo} onUndo={() => { freshUndo?.(); setFreshUndo(null); setSaved("Back to how it was."); }} />}

        {editing && !readOnly && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200/70" data-testid="minutes-edit-panel">
            <div className="flex flex-wrap gap-2">
              <GhostButton onClick={() => setPlan(newPlan())}><Plus className="h-4 w-4" /> Set required minutes</GhostButton>
              <span data-testid="minutes-several"><GhostButton onClick={() => setBulk({ mode: "plan", date: today, block: "" })}><Users className="h-4 w-4" /> Add several students</GhostButton></span>
              <GhostButton onClick={() => setBulk({ mode: "log", date: today, block: "" })}><Clock className="h-4 w-4" /> Log for several</GhostButton>
              <GhostButton onClick={() => setSettingBlocks(true)}>Blocks and days</GhostButton>
            </div>
            <label className="flex items-start gap-3 rounded-xl px-1 py-1 text-sm text-slate-700">
              <input type="checkbox" checked={own.minutesShared === true} onChange={(e) => setOwn((w) => ({ ...w, minutesShared: e.target.checked }))} className="mt-0.5 h-5 w-5 shrink-0 accent-slate-900" data-testid="minutes-share" />
              <span><span className="font-semibold text-slate-900">Let case managers at my school see my minutes</span><span className="block text-xs text-slate-500">View only. They see your students' required minutes, sessions and notes from the last 10 weeks. Turn it off any time.</span></span>
            </label>
            <p className="px-1 text-xs text-slate-500">In Edit, tap the pencil on a student to change their days and minutes. Tap any logged session to change or remove it. Set the minutes each student's IEP requires and the block they are in, then log what you deliver. A session on any other day counts toward the week and is never expected again.</p>
          </div>
        )}
        {saved && <p className="rounded-2xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900" role="status" data-testid="minutes-saved">{saved}{undoPlans && <button type="button" className="ml-2 min-h-9 font-bold underline" data-testid="class-delete-undo" onClick={() => { const back = undoPlans; setWorkspace((w) => ({ ...w, services: restorePlans(w.services, back) })); setUndoPlans(null); setSaved("Class put back."); }}>Undo</button>}</p>}
        {justLogged.length > 0 && !readOnly && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-2.5 text-sm text-white" role="status" data-testid="minutes-just-logged">
            <span className="min-w-0 flex-1">Logged {justLogged.length === 1 ? (own.serviceLogs.find((l) => l.id === justLogged[0])?.student ?? "1") : `${justLogged.length} students`}</span>
            <button type="button" onClick={() => unlog(justLogged)} className="min-h-9 rounded-full bg-white/15 px-3 font-semibold hover:bg-white/25" data-testid="minutes-undo-logged">Undo</button>
            <button type="button" onClick={() => setNoting(true)} className="min-h-9 rounded-full bg-white/15 px-3 font-semibold hover:bg-white/25" data-testid="minutes-add-note">Add a note</button>
            <button type="button" onClick={() => setJustLogged([])} aria-label="Dismiss" className="min-h-9 px-1 text-white/70">✕</button>
          </div>
        )}
      </section>

      {look === "todos" && <StudentTodosPage workspace={workspace} setWorkspace={setWorkspace} makeId={makeId} today={today} />}
      {look === "main" && <ClassBoard workspace={workspace} setWorkspace={setWorkspace} makeId={makeId} today={today} token={token} say={setSaved}
        onOther={logFrom} onEditLog={editLog} onAddStudents={setClassAdd} onDeleteClass={setClassDelete} onEditClass={(k) => setClassForm(k ?? "")} onSetup={() => setEditing(true)}
        onEditPlan={(planId) => { const p = plans.find((x) => x.id === planId); if (p) editPlan(p); }} />}
      {noting && <NotesAfterLog logs={own.serviceLogs.filter((l) => justLogged.includes(l.id))} onClose={() => { setNoting(false); setJustLogged([]); }} onSave={(notes, shared) => { setOwn((w) => ({ ...w, serviceLogs: withNotes(w.serviceLogs, notes, shared) })); setNoting(false); setJustLogged([]); setSaved("Notes saved."); }} />}
      {classForm !== null && <ClassFormModal workspace={workspace} today={today} groupKey={classForm || null} onSave={saveClassForm} onClose={() => setClassForm(null)} />}
      {classAdd && <AddToClassModal workspace={workspace} today={today} groupKey={classAdd} onSave={addStudentsToClass} onClose={() => setClassAdd(null)} />}
      {classDelete && <DeleteClassModal workspace={workspace} today={today} groupKey={classDelete} onDelete={removeClass} onClose={() => setClassDelete(null)} />}
      {look === "quick" && <MinutesWeekView workspace={workspace} today={today} readOnly={readOnly} onLog={logItems} onEdit={editLog} onUndo={unlog} onAdd={addFrom} onPlan={(planId) => { const p = plans.find((x) => x.id === planId); if (p) editPlan(p); }} onBlocks={() => setSettingBlocks(true)} onMove={(planId, block) => setWorkspace((w) => ({ ...w, services: setPlanBlock(w.services, planId, block) }))} />}
      {look === "quick" && !plans.length && <Empty>No required minutes set yet. Tap Edit, then “Set required minutes” to add a student's push-in or pull-out time and block, or “Add several students” to set a whole block at once (you can tick them from a screenshot). They show up in that block on the days they are due.</Empty>}
      {bulk && <BulkMinutesModal workspace={workspace} today={today} token={token} start={bulk} onSave={saveBulk} onClose={() => setBulk(null)} />}
      {settingBlocks && <BlocksModal blocks={blocks} optional={optional} makeId={makeId} onClose={() => setSettingBlocks(false)} onSave={(next, days) => { setWorkspace((w) => ({ ...w, minuteBlocks: next, minuteOptionalDays: days })); setSettingBlocks(false); }} />}

      {log && (() => {
        const everyone = !log.id && log.notMet && log.scope !== "one";
        const typed = (NOT_MET_REASONS as readonly string[]).includes(log.note) ? "" : log.note;
        const inBlock = log.others?.block.length || 0, onDay = log.others?.day.length || 0;
        return (
        <HubModal title={log.id ? "Change session" : log.notMet ? "Did not meet" : "Log minutes"} size="sm" onClose={() => setLog(null)}
          footer={<div className="flex flex-wrap gap-2"><PrimaryButton onClick={() => (document.getElementById("log-form") as HTMLFormElement | null)?.requestSubmit()} disabled={!canSaveLog}>{log.notMet && notMet.length > 1 ? `Save for ${notMet.length} students` : "Save"}</PrimaryButton><GhostButton onClick={() => setLog(null)}>Cancel</GhostButton>{log.id && <button type="button" onClick={() => { remove("serviceLogs", log.id!); setLog(null); }} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50" data-testid="log-remove"><Trash2 className="h-4 w-4" /> Remove</button>}</div>}>
          <form id="log-form" onSubmit={saveLog} className="grid grid-cols-1 gap-3" data-testid="log-form">
            <div role="tablist" aria-label="Did you meet" className="flex gap-1 rounded-2xl bg-slate-100 p-1" data-testid="log-met">
              {([[false, "Met"], [true, "Did not meet"]] as const).map(([value, label]) => (
                <button key={label} type="button" role="tab" aria-selected={log.notMet === value} onClick={() => setLog({ ...log, notMet: value })} className={`min-h-11 flex-1 rounded-xl px-2 text-sm font-semibold ${log.notMet === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>{label}</button>
              ))}
            </div>
            {log.notMet && !log.id && (inBlock > 1 || onDay > 1) && (
              <div>
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Who</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Who did not meet" data-testid="log-who">
                  <button type="button" aria-pressed={log.scope === "one"} className={chipCls(log.scope === "one")} onClick={() => setLog({ ...log, scope: "one" })}>Just {log.student}</button>
                  {inBlock > 1 && <button type="button" aria-pressed={log.scope === "block"} className={chipCls(log.scope === "block")} onClick={() => setLog({ ...log, scope: "block" })}>Everyone in {blockName(blocks, log.block) || "this block"} ({inBlock})</button>}
                  {onDay > inBlock && <button type="button" aria-pressed={log.scope === "day"} className={chipCls(log.scope === "day")} onClick={() => setLog({ ...log, scope: "day" })}>Everyone this day ({onDay})</button>}
                </div>
              </div>
            )}
            {!everyone && <Labeled label="Student"><Select value={log.student} onChange={(e) => setLog({ ...log, student: e.target.value })} required aria-label="Student"><option value="">Choose student</option>{[...new Set([...names, log.student].filter(Boolean))].map((n) => <option key={n}>{n}</option>)}</Select></Labeled>}
            {!everyone && <Labeled label="Kind"><Select value={log.kind} onChange={(e) => setLog({ ...log, kind: e.target.value })} aria-label="Kind">{SERVICE_KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Labeled>}
            {!everyone && !log.notMet && <Labeled label="Subject"><Select value={log.subject} onChange={(e) => setLog({ ...log, subject: e.target.value })} aria-label="Subject"><option value="">{log.id ? "Same as the service" : "The service's subject"}</option>{MINUTE_SUBJECTS.map((x) => <option key={x}>{x}</option>)}</Select></Labeled>}
            {!everyone && <Labeled label="Block"><Select value={log.block} onChange={(e) => setLog({ ...log, block: e.target.value })} aria-label="Block"><option value="">{log.id ? "No block of its own" : "The student's usual block"}</option>{blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Labeled>}
            {log.notMet ? (
              <div>
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Why</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Why" data-testid="log-why">
                  {NOT_MET_REASONS.map((reason) => <button key={reason} type="button" aria-pressed={log.note === reason} className={chipCls(log.note === reason)} onClick={() => setLog({ ...log, note: log.note === reason ? "" : reason })}>{reason}</button>)}
                </div>
                <div className="mt-2"><Field value={typed} onChange={(e) => setLog({ ...log, note: e.target.value })} maxLength={200} placeholder="Another reason" aria-label="Another reason" /></div>
              </div>
            ) : <MinutesPick value={log.minutes} onChange={(minutes) => setLog({ ...log, minutes })} />}
            {!everyone && <Labeled label="Date"><Field type="date" value={log.date} onChange={(e) => setLog({ ...log, date: e.target.value })} aria-label="Date" /></Labeled>}
            {!log.notMet && <Labeled label="Note (optional)"><Field value={log.note} onChange={(e) => setLog({ ...log, note: e.target.value })} maxLength={200} aria-label="Note" /></Labeled>}
            {log.notMet && <p className="text-xs text-slate-500">No minutes are counted. The day shows “Did not meet” with the reason, and is not asked for again.</p>}
          </form>
        </HubModal>
        );
      })()}

      {plan && (
        <HubModal title={plan.id ? "Change required minutes" : "Required minutes"} size="sm" onClose={() => setPlan(null)}
          footer={<div className="flex flex-wrap gap-2"><PrimaryButton onClick={() => (document.getElementById("plan-form") as HTMLFormElement | null)?.requestSubmit()} disabled={!planReady}>Save</PrimaryButton><GhostButton onClick={() => setPlan(null)}>Cancel</GhostButton>{plan.id && <button type="button" onClick={() => { remove("services", plan.id!); setPlan(null); }} className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Remove</button>}</div>}>
          <form id="plan-form" onSubmit={savePlan} className="grid grid-cols-1 gap-3" data-testid="plan-form">
            <Labeled label="Student"><Select value={plan.other ? OTHER_NAME : plan.student} onChange={(e) => setPlan(e.target.value === OTHER_NAME ? { ...plan, other: true, student: "" } : { ...plan, other: false, student: e.target.value })} required aria-label="Student"><option value="">Choose student</option>{[...new Set([...names, plan.other ? "" : plan.student].filter(Boolean))].map((n) => <option key={n}>{n}</option>)}<option value={OTHER_NAME}>Another name…</option></Select></Labeled>
            {plan.other && <Labeled label="Student's name"><Field value={plan.student} onChange={(e) => setPlan({ ...plan, student: e.target.value })} maxLength={80} autoCapitalize="words" placeholder="Type the name" aria-label="Student's name" data-testid="plan-other-name" /></Labeled>}
            <Labeled label="Kind"><Select value={plan.kind} onChange={(e) => setPlan({ ...plan, kind: e.target.value })} aria-label="Kind">{SERVICE_KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Labeled>
            <Labeled label="Subject"><Field list="plan-subjects" value={plan.subject} maxLength={40} onChange={(e) => setPlan({ ...plan, subject: e.target.value })} placeholder="Reading, Science, anything" aria-label="Subject" data-testid="plan-subject" /><datalist id="plan-subjects">{MINUTE_SUBJECTS.map((x) => <option key={x} value={x} />)}</datalist></Labeled>
            <Labeled label="Block"><Select value={plan.block} onChange={(e) => setPlan({ ...plan, block: e.target.value })} aria-label="Block"><option value="">No block</option>{blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Labeled>
            <ClassFields hasBlock={!!plan.block} pushIn={plan.kind === PUSH_IN} part={plan.part} teacher={plan.teacher} known={knownTeachers(workspace)} onChange={(changes) => setPlan({ ...plan, ...changes })} />
            <div role="tablist" aria-label="How the minutes are counted" className="flex gap-1 rounded-2xl bg-slate-100 p-1" data-testid="plan-mode">
              {([["days", "By the day"], ["week", "By the week"]] as const).map(([mode, label]) => (
                <button key={mode} type="button" role="tab" aria-selected={plan.mode === mode} onClick={() => setPlan({ ...plan, mode })} className={`min-h-11 flex-1 rounded-xl px-2 text-sm font-semibold ${plan.mode === mode ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>{label}</button>
              ))}
            </div>
            {plan.mode === "days" ? (
              <>
                <div>
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Days</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Days">
                    {meeting.map((d) => { const on = plan.days.includes(d); return <button key={d} type="button" aria-pressed={on} aria-label={DAY_NAMES[d]} className={chipCls(on)} onClick={() => setPlan({ ...plan, days: on ? plan.days.filter((x) => x !== d) : WEEK_DAYS.filter((x) => x === d || plan.days.includes(x)) })}>{d}</button>; })}
                  </div>
                </div>
                <Labeled label="Minutes on each of those days"><Field type="number" inputMode="numeric" min="1" max="600" value={plan.perDay} onChange={(e) => setPlan({ ...plan, perDay: e.target.value })} aria-label="Minutes each day" /></Labeled>
                <p className="-mt-1 text-xs text-slate-500" data-testid="plan-summary">{planReady?.days ? `${planText(planReady, placeText(blocks, planPlace))}. That is ${planReady.minutesPerWeek} min a week. ` : "Pick the days, then type the minutes. "}A session on any other day still counts, and is never expected.{optional.length ? ` ${optional.map((d) => DAY_NAMES[d]).join(" and ")} ${optional.length > 1 ? "are" : "is"} optional, so ${optional.length > 1 ? "they are" : "it is"} not a day to pick.` : ""}</p>
              </>
            ) : (
              <Labeled label="Minutes each week"><Field data-autofocus type="number" inputMode="numeric" min="1" max="3000" value={plan.perWeek} onChange={(e) => setPlan({ ...plan, perWeek: e.target.value })} aria-label="Minutes each week" /></Labeled>
            )}
          </form>
        </HubModal>
      )}
    </>
  );
}
