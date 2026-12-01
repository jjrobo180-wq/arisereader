// Arise WorkHub: one student's whole picture. Opened from the Caseload: everything the Hub holds
// for that student in one place, each part with a way to jump to the tab where it is kept.
import { levelLabel } from "@shared/levelWorksheets";
import { cleanHelpLogs, logsFor, whatWorks, whatWorksSentence } from "@shared/hubCoach";
import { useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ArrowLeft, Plus, Sparkles } from "lucide-react";
import { ConnectedPanel, useHubLinks } from "./HubLinks";
import { MakeGoalQuiz, StudentQuizzes } from "./HubGoalQuiz";
import { goalQuizzes } from "@shared/hubLinks";
import { pmStatus } from "@shared/hubIep";
import { friendlyDate } from "@shared/hubDates";
import { dueWords, studentProfile, type ProfileDate } from "@shared/hubStudentProfile";
import { planText } from "@shared/hubProgress";
import { placeText, schoolBlocks } from "@shared/hubBlocks";
import { sessionBlockName } from "@shared/hubMinutesWeek";
import { cleanSubject, logSubject } from "@shared/hubSubjects";
import { clock12, type HubTab, type Workspace } from "@shared/teacherHub";
import { Card, Empty, GhostButton, PrimaryButton, Select } from "./ui";
import { BEHAVIOR_LABEL, CHECK_LABEL, MATERIAL_LABEL, PARTICIPATION_LABEL, type LessonCheck } from "@shared/lessonPlanner";
import { printHtml, worksheetHtml } from "@/lib/lessonExport";
import { CHECK_RESULT_LABEL, STATUS_LABEL, nextCheckDay, planWords } from "@shared/hubIncidents";
import { FEELING_FACE } from "@shared/hubOneOnOne";
import { MAKEUP_STATUS_LABEL } from "@shared/hubMakeups";
import { NoteCard, NoteModal } from "./HubNotes";
import { StudentTeamSummary } from "./HubStudentTeam";
import HubRetakes from "./HubRetakes";

type SetWorkspace = Dispatch<SetStateAction<Workspace>>;
const FIRST = 5;
const STATUS_LOOK: Record<string, string> = { met: "bg-emerald-100 text-emerald-800", "on track": "bg-teal-50 text-teal-800", close: "bg-amber-100 text-amber-800", behind: "bg-red-100 text-red-700", "no data": "bg-slate-100 text-slate-600" };

/** A part of the profile: its name, how many, a way to its tab, and its rows (the first few, then "Show all"). */
function Part({ title, count, tab, tabLabel, onOpenTab, right, children }: { title: string; count?: number; tab?: HubTab; tabLabel?: string; onOpenTab: (tab: HubTab) => void; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white shadow-sm" aria-label={title} data-testid="profile-part">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-100 px-4 py-3 sm:px-5">
        <h3 className="font-semibold text-slate-900">{title}{count !== undefined && <span className="ml-2 text-sm font-medium text-slate-500">{count}</span>}</h3>
        <div className="flex items-center gap-2">
          {right}
          {tab && <button type="button" onClick={() => onOpenTab(tab)} className="min-h-10 text-sm font-medium text-teal-800 underline decoration-teal-200 underline-offset-4">Open {tabLabel}</button>}
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** A list that shows its first rows and offers the rest. */
function Rows<T>({ rows, empty, render }: { rows: T[]; empty: string; render: (row: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <>
      <ul className="space-y-2">{(all ? rows : rows.slice(0, FIRST)).map(render)}</ul>
      {rows.length > FIRST && <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-10 text-sm font-medium text-slate-600 underline decoration-slate-300 underline-offset-4">{all ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </>
  );
}

const row = "rounded-xl bg-slate-50 px-3 py-2 text-sm";
const CHECK_LOOK: Record<LessonCheck, string> = { mastered: "bg-emerald-100 text-emerald-800", good: "bg-sky-100 text-sky-800", reteach: "bg-amber-100 text-amber-900", absent: "bg-slate-200 text-slate-700" };
const tag = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

/** How a student did, as small tags: the mark, participation, behavior and a score. */
function MarkTags({ status, participation, behavior, score }: { status?: LessonCheck; participation?: keyof typeof PARTICIPATION_LABEL; behavior?: keyof typeof BEHAVIOR_LABEL; score?: string }) {
  if (!status && !participation && !behavior && !score) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {status && <span className={`${tag} ${CHECK_LOOK[status]}`}>{CHECK_LABEL[status]}</span>}
      {score && <span className={`${tag} bg-white text-slate-700 ring-1 ring-slate-200`}>{score}</span>}
      {participation && <span className={`${tag} bg-white text-slate-700 ring-1 ring-slate-200`}>Participation: {PARTICIPATION_LABEL[participation]}</span>}
      {behavior && <span className={`${tag} bg-white text-slate-700 ring-1 ring-slate-200`}>Behavior: {BEHAVIOR_LABEL[behavior]}</span>}
    </span>
  );
}

function DateFact({ label, when, today }: { label: string; when: ProfileDate; today: string }) {
  const late = when.days !== null && when.days < 0, soon = when.days !== null && when.days >= 0 && when.days <= 30;
  return (
    <div className={`rounded-xl p-3 ${late ? "bg-red-50" : soon ? "bg-amber-50" : "bg-slate-50"}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 font-semibold text-slate-900">{when.date ? friendlyDate(when.date, today) : "Not set"}</div>
      {when.date && <div className={`text-xs ${late ? "font-semibold text-red-700" : soon ? "font-semibold text-amber-800" : "text-slate-500"}`}>{dueWords(when)}</div>}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 break-words font-semibold text-slate-900">{value || "—"}</div></div>;
}

export default function StudentProfileView({ workspace, setWorkspace, studentId, today, makeId, onBack, onPick, onOpenTab, onEdit }: {
  workspace: Workspace; setWorkspace: SetWorkspace; studentId: string; today: string; makeId: () => string;
  onBack: () => void; onPick: (studentId: string) => void; onOpenTab: (tab: HubTab) => void; onEdit: (studentId: string) => void;
}) {
  const profile = useMemo(() => studentProfile(workspace, studentId, today), [workspace, studentId, today]);
  const blocks = useMemo(() => schoolBlocks(workspace), [workspace.minuteBlocks]);
  const [noting, setNoting] = useState(false);
  const [quizzing, setQuizzing] = useState(false);
  /** What the Missing work & retakes tracker just did (it has no toast here). */
  const [said, setSaidState] = useState("");
  const setSaid = (t: string) => { setSaidState(t); window.setTimeout(() => setSaidState((x) => (x === t ? "" : x)), 5000); };
  const links = useHubLinks();
  if (!profile) return <Card title="Student profile"><Empty>That student is no longer on your caseload.</Empty><div className="mt-3"><GhostButton onClick={onBack}><ArrowLeft className="h-4 w-4" /> Back to caseload</GhostButton></div></Card>;
  const { student: s } = profile;
  const a = profile.attendance.counts;
  const day = (date: string) => (date ? friendlyDate(date.slice(0, 10), today) : "No date");
  return (
    <div className="space-y-4" data-testid="student-profile">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <GhostButton onClick={onBack}><ArrowLeft className="h-4 w-4" /> Caseload</GhostButton>
          <Select value={s.id} onChange={(e) => onPick(e.target.value)} aria-label="Switch student" className="!w-auto max-w-full">{workspace.students.map((x) => <option key={x.id} value={x.id}>{x.name}{x.supplementary ? " (supplementary)" : ""}</option>)}</Select>
        </div>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 break-words text-2xl font-bold text-slate-950">{s.name}{s.supplementary && <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-sky-700 ring-1 ring-sky-200" data-testid="profile-supplementary">Supplementary</span>}</h2>
            <p className="text-sm text-slate-500">{profile.records ? `${profile.records} ${profile.records === 1 ? "record" : "records"} across your Hub` : "Nothing recorded for this student yet."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={() => setNoting(true)}><Plus className="h-4 w-4" /> Add a note</PrimaryButton>
            {links?.readDocument && <GhostButton onClick={() => links.readDocument!(s.name)}><Sparkles className="h-4 w-4" /> Read a document with AI</GhostButton>}
            <GhostButton onClick={() => onEdit(s.id)}>Edit details</GhostButton>
            <GhostButton onClick={() => setWorkspace((w) => ({ ...w, students: w.students.map((x) => { if (x.id !== s.id) return x; const { supplementary: _sup, ...rest } = x; return s.supplementary ? rest : { ...rest, supplementary: true }; }) }))} data-testid="profile-toggle-supplementary">
              {s.supplementary ? "Move to my caseload" : "Make supplementary"}
            </GhostButton>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Fact label="Grade" value={s.grade} />
          <Fact label="Reading level" value={s.readingLevel && levelLabel(s.readingLevel)} />
          <Fact label="Math level" value={s.mathLevel && levelLabel(s.mathLevel)} />
          <Fact label="Behavior points" value={profile.behavior.entries.length ? String(profile.behavior.total) : ""} />
          {!s.supplementary && <DateFact label="IEP deadline" when={profile.iep} today={today} />}
          {!s.supplementary && <DateFact label="Reevaluation deadline" when={profile.reeval} today={today} />}
          <Fact label="Grade average" value={profile.grades.average === null ? "" : `${profile.grades.average}%`} />
          <Fact label="Attendance" value={profile.attendance.entries.length ? `${a.Present} present · ${a.Absent} absent · ${a.Tardy} tardy` : ""} />
          {s.disability1 && <Fact label="Disability 1" value={s.disability1} />}
          {s.disability2 && <Fact label="Disability 2" value={s.disability2} />}
        </div>
        {profile.goals.length > 0 && (() => {
          const st = profile.goals.map((x) => pmStatus(x.goal, today));
          const late = st.filter((x) => x.state === "overdue").length, soon = st.filter((x) => x.state === "due soon").length;
          const next = st.filter((x) => x.state !== "met").map((x) => x.next).sort()[0];
          const ok = late === 0;
          return <div className={`mt-3 flex items-center gap-3 rounded-xl p-3 text-sm ${ok ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`} data-testid="profile-pm-check">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${ok ? "bg-emerald-600" : "bg-amber-600"}`} aria-hidden>{ok ? "✓" : "!"}</span>
            <span className="min-w-0"><b className="block">{ok ? "Progress checks are up to date" : `${late} progress check${late === 1 ? "" : "s"} overdue`}</b>
              <span className="text-xs">{soon ? `${soon} due soon. ` : ""}{next ? `Next check ${friendlyDate(next, today)}.` : "Every goal is met."}</span></span>
          </div>;
        })()}
        <StudentTeamSummary workspace={workspace} student={s.name} emails />
        {s.accommodations && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">Accommodations</div><p className="mt-1 whitespace-pre-wrap break-words text-slate-800">{s.accommodations}</p></div>}
        {s.notes && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">Quick notes</div><p className="mt-1 whitespace-pre-wrap break-words text-slate-800">{s.notes}</p></div>}
      </Card>

      {links && <ConnectedPanel workspace={workspace} kind="student" id={s.id} onOpen={links.openLink} title={`Everything connected to ${s.name.split(" ")[0]}`} />}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Coach's help tracker: what gets this student going (shared/hubCoach.ts). */}
        {(() => { const helps = logsFor(cleanHelpLogs((workspace as any).helpLogs), s.name); const ranked = whatWorks(helps, s.name).slice(0, 4); return (
          <Part title="What works" count={helps.length} tab="coach" tabLabel="Coach" onOpenTab={onOpenTab}>
            {helps.length ? <div className="space-y-2" data-testid="profile-what-works">
              <p className="text-sm text-slate-800">{whatWorksSentence(helps, s.name)}</p>
              <ul className="space-y-1">{ranked.map((w) => <li key={w.strategy} className="flex items-center justify-between gap-2 text-xs text-slate-600"><span>{w.label}</span><span className="tabular-nums">{w.worked} of {w.tries} worked</span></li>)}</ul>
            </div> : <p className="text-sm text-slate-500">Nothing logged yet. In Coach, tap what you tried with {s.name.split(" ")[0]} and whether it worked.</p>}
          </Part>); })()}

        {/* Missing work & retakes: the whole tracker for this student, right here (shared/hubRetakes.ts). */}
        <Part title="Missing work & retakes" count={Array.isArray((workspace as any).retakes) ? (workspace as any).retakes.filter((x: any) => x?.stage !== "final" && String(x?.student || "").trim().toLowerCase() === s.name.trim().toLowerCase()).length : 0} tab="retakes" tabLabel="Missing work & retakes" onOpenTab={onOpenTab}>
          <div className="p-3 sm:p-4" data-testid="profile-retakes"><HubRetakes workspace={workspace} setWorkspace={setWorkspace} today={today} makeId={makeId} say={(t) => setSaid(t)} onlyStudent={s.name} />
            {said && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900" role="status">{said}</p>}</div>
        </Part>

        <Part title="Makeup tests" count={profile.makeups.length} tab="makeups" tabLabel="Makeup tests" onOpenTab={onOpenTab}>
          <Rows rows={profile.makeups} empty="No makeup tests." render={(m) => (
            <li key={m.id} className={row} data-testid="profile-makeup">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{m.test}{m.subject ? ` · ${m.subject}` : ""}</span><span className="text-xs font-semibold text-slate-700">{m.date ? day(m.date) : "No day yet"} · {MAKEUP_STATUS_LABEL[m.status]}</span></div>
              {(() => { const k = Object.keys(m.scores).find((n) => n.trim().toLowerCase() === s.name.trim().toLowerCase()); return k ? <p className="mt-1 text-xs text-slate-700">Score: {m.scores[k]}</p> : null; })()}
              {m.notes && <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs text-slate-600">{m.notes}</p>}
            </li>
          )} />
        </Part>

        <Part title="1-on-1 meetings" count={profile.oneOnOnes.length} tab="oneonone" tabLabel="1-on-1 meetings" onOpenTab={onOpenTab}>
          <Rows rows={profile.oneOnOnes} empty="No 1-on-1 meetings yet." render={(m) => (
            <li key={m.id} className={row} data-testid="profile-oneonone">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{m.focus}{m.feeling ? ` ${FEELING_FACE[m.feeling]}` : ""}</span><span className="text-xs font-semibold text-slate-700">{day(m.date)} · {m.status === "done" ? "Done" : m.status === "missed" ? "Missed" : "Scheduled"}</span></div>
              {m.notes && <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-700">{m.notes}</p>}
              {m.nextSteps.length > 0 && <p className="mt-1 text-xs text-slate-500">Next steps: {m.nextSteps.map((s) => `${s.done ? "✓ " : ""}${s.text}`).join("; ")}</p>}
            </li>
          )} />
        </Part>

        <Part title="Incident reports" count={profile.incidents.length} tab="incidents" tabLabel="Incident reports" onOpenTab={onOpenTab}>
          <Rows rows={profile.incidents} empty="No incident reports." render={(i) => {
            const next = nextCheckDay(i, today), last = [...i.checkIns].sort((a, b) => b.date.localeCompare(a.date))[0];
            return (
              <li key={i.id} className={row} data-testid="profile-incident">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{i.type}{i.where ? ` · ${i.where}` : ""}</span><span className="text-xs font-semibold text-slate-700">{day(i.date)} · {STATUS_LABEL[i.status]}</span></div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-700">{i.summary}</p>
                {planWords(i) && i.status !== "closed" && <p className="mt-1 text-xs text-violet-800">{planWords(i)}{next ? ` · next ${next === today ? "today" : day(next)}` : ""}</p>}
                {i.notes.length > 0 && <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs text-slate-700">Latest note: {i.notes[i.notes.length - 1].text}</p>}
                <p className="mt-1 text-xs text-slate-500">{i.checkIns.length} {i.checkIns.length === 1 ? "check-in" : "check-ins"}{last ? ` · last ${day(last.date)} with ${last.with}: ${CHECK_RESULT_LABEL[last.result]}${last.note ? ` (${last.note})` : ""}` : ""}</p>
              </li>
            );
          }} />
        </Part>

        <Part title="Class notes (Minutes)" count={profile.classNotes.length} tab="minutes" tabLabel="Minutes" onOpenTab={onOpenTab}>
          <Rows rows={profile.classNotes} empty="No class notes for this student yet." render={({ note, entry }) => (
            <li key={note.id} className={row} data-testid="profile-class-note">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{note.title || note.subject || "Class note"}</span><span className="text-xs font-semibold text-slate-700">{day(note.date)}{note.teacher ? ` · ${note.teacher}` : ""}</span></div>
              <div className="mt-1"><MarkTags status={entry.status} participation={entry.participation} behavior={entry.behavior} /></div>
              {entry.note && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700">{entry.note}</p>}
              {entry.support && <p className="mt-1 break-words text-xs text-slate-500">Help given: {entry.support}</p>}
              {note.taught && <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs text-slate-500">Taught: {note.taught}</p>}
            </li>
          )} />
        </Part>

        <Part title="Lessons" count={profile.lessons.length} tab="lessons" tabLabel="Lessons" onOpenTab={onOpenTab}>
          <Rows rows={profile.lessons} empty="Not in any lessons yet." render={({ lesson, mark, className }) => (
            <li key={lesson.id} className={row} data-testid="profile-lesson">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{lesson.title || "Lesson"}</span><span className="text-xs font-semibold text-slate-700">{lesson.date ? day(lesson.date) : "No date"}{className ? ` · ${className}` : ""}</span></div>
              {mark && <div className="mt-1"><MarkTags status={mark.status} participation={mark.participation} behavior={mark.behavior} score={mark.score} /></div>}
              {mark?.note && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700">{mark.note}</p>}
              {lesson.objective && <p className="mt-1 line-clamp-2 break-words text-xs text-slate-500">{lesson.objective}</p>}
            </li>
          )} />
        </Part>

        <Part title="Worksheets & files" count={profile.files.length} tab="lessons" tabLabel="Lessons" onOpenTab={onOpenTab}>
          <Rows rows={profile.files} empty="No worksheets or files yet." render={({ material: m, from, date, given }) => (
            <li key={m.id} className={`${row} flex flex-wrap items-center justify-between gap-2`} data-testid="profile-file">
              <span className="min-w-0 break-words">
                <span className="font-medium text-slate-900">{m.name}</span>
                <span className="block text-xs text-slate-500">{MATERIAL_LABEL[m.kind] || "File"} · {from}{date ? ` · ${day(date)}` : ""}{given ? ` · given to ${s.name.split(/\s+/)[0]}` : ""}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                {m.worksheet && <button type="button" onClick={() => printHtml(worksheetHtml(m.worksheet!, { answers: m.kind === "answerKey" }))} className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Print</button>}
                {m.url && <a href={m.url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Open</a>}
              </span>
            </li>
          )} />
        </Part>

        <Part title="Goal quizzes" count={goalQuizzes(workspace).filter((q) => q.student.trim().toLowerCase() === s.name.trim().toLowerCase()).length} onOpenTab={onOpenTab}>
          <StudentQuizzes student={s.name} onMake={() => setQuizzing(true)} setWorkspace={(u) => setWorkspace((p) => u(p))} makeId={makeId} />
        </Part>

        <Part title="IEP goals" count={profile.goals.length} tab="goals" tabLabel="Goals" onOpenTab={onOpenTab}>
          <Rows rows={profile.goals} empty="No goals yet." render={({ goal, latest, percent, status }) => (
            <li key={goal.id} className={row}>
              <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{goal.area}: {goal.text}</span><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_LOOK[status] || STATUS_LOOK["no data"]}`}>{status}</span></div>
              <div className="mt-1 text-xs text-slate-500">Start {goal.baseline}{goal.unit ? ` ${goal.unit}` : ""} · Now {latest === null ? "no data" : `${latest}${goal.unit ? ` ${goal.unit}` : ""}`} · Goal {goal.target}{goal.unit ? ` ${goal.unit}` : ""}{goal.targetDate ? ` by ${day(goal.targetDate)}` : ""}</div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden><div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></div>
            </li>
          )} />
        </Part>

        <Part title="Service minutes" count={profile.services.length} tab="minutes" tabLabel="Minutes" onOpenTab={onOpenTab}>
          {profile.subjects.length > 0 && (
            <div className="mb-3" data-testid="profile-subjects">
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Minutes by subject</div>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {profile.subjects.map((x) => {
                  const pct = x.required ? Math.min(100, Math.round((x.thisWeek / x.required) * 100)) : 0;
                  return (
                    <li key={x.subject} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                      <div className="flex items-baseline justify-between gap-2"><span className="font-semibold text-slate-900">{x.subject}</span><span className="text-xs font-semibold text-slate-700">{x.required ? `${x.thisWeek} of ${x.required} min` : `${x.thisWeek} min`} this week</span></div>
                      {x.required > 0 && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden><div className={`h-full rounded-full ${x.thisWeek >= x.required ? "bg-emerald-600" : "bg-teal-600"}`} style={{ width: `${pct}%` }} /></div>}
                      <div className="mt-1 text-xs text-slate-500">{x.total} min in all · {x.sessions} {x.sessions === 1 ? "session" : "sessions"}{x.notMet ? ` · ${x.notMet} missed` : ""}{x.owed ? ` · ${x.owed} min to make up` : ""}</div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <Rows rows={profile.services} empty="No services set up." render={({ plan, status }) => (
            <li key={plan.id} className={row}>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-slate-900">{[cleanSubject(plan.subject), plan.kind].filter(Boolean).join(" · ")} <span className="text-xs font-normal text-slate-500">· {planText(plan, placeText(blocks, plan))}</span></span><span className="text-xs font-semibold text-slate-700">{status.thisWeek} of {status.required} min this week</span></div>
              {(status.remaining > 0 || status.owed > 0) && <div className="mt-1 text-xs text-slate-500">{status.remaining > 0 ? `${status.remaining} min left this week` : "This week is done"}{status.owed > 0 ? ` · ${status.owed} min to make up` : ""}</div>}
            </li>
          )} />
          {profile.serviceLogs.length > 0 && <div className="mt-3"><div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Sessions logged</div><Rows rows={profile.serviceLogs} empty="" render={(l) => <li key={l.id} className={row}><span className="font-medium text-slate-900">{day(l.date)}</span>{sessionBlockName(l, workspace.services, blocks) ? ` · ${sessionBlockName(l, workspace.services, blocks)}` : ""} · {[logSubject(l, workspace.services), l.kind].filter(Boolean).join(" · ")} · {l.notMet ? "did not meet" : `${l.minutes} min`}{l.note ? <span className="text-slate-500"> · {l.note}</span> : null}</li>} /></div>}
        </Part>

        <Part title="Meetings" count={profile.meetings.upcoming.length + profile.meetings.past.length} tab="iep" tabLabel="IEP & meetings" onOpenTab={onOpenTab}>
          <Rows rows={[...profile.meetings.upcoming, ...profile.meetings.past]} empty="No meetings yet." render={(m) => (
            <li key={m.id} className={row}>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-slate-900">{m.type}</span><span className="text-xs font-semibold text-slate-700">{day(m.date)}{m.time ? ` · ${clock12(m.time)}` : ""}{m.done ? " · done" : ""}</span></div>
              {m.notes && <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-500">{m.notes}</p>}
            </li>
          )} />
          {profile.guides.length > 0 && <div className="mt-3 space-y-1">{profile.guides.map(({ guide, done, total }) => <button key={guide.id} type="button" onClick={() => onOpenTab("iep")} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 text-left text-sm"><span className="font-medium text-slate-900">{guide.kind} checklist</span><span className="text-xs font-semibold text-slate-600">{done} of {total} steps</span></button>)}</div>}
        </Part>

        <Part title="Notes" count={profile.notes.length} tab="notes" tabLabel="Notes" onOpenTab={onOpenTab}>
          {profile.notes.length ? <NotesList notes={profile.notes} /> : <p className="text-sm text-slate-500">No notes yet. Add a note puts one here.</p>}
        </Part>

        <Part title="Parent contact" count={profile.parentLogs.length} tab="parents" tabLabel="Parents" onOpenTab={onOpenTab}>
          <Rows rows={profile.parentLogs} empty="No contact logged." render={(p) => (
            <li key={p.id} className={row}>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-slate-900">{p.guardian || "Parent or guardian"}</span><span className="text-xs font-semibold text-slate-700">{day(p.date)}{p.status ? ` · ${p.status}` : ""}</span></div>
              {p.message && <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-600">{p.message}</p>}
            </li>
          )} />
        </Part>

        <Part title="Behavior" count={profile.behavior.entries.length} tab="behavior" tabLabel="Behavior" onOpenTab={onOpenTab} right={profile.behavior.entries.length ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{profile.behavior.total} {Math.abs(profile.behavior.total) === 1 ? "point" : "points"}</span> : undefined}>
          <Rows rows={profile.behavior.entries} empty="No behavior points yet." render={(b) => <li key={b.id} className={row}><span className={`font-semibold ${b.points < 0 ? "text-red-700" : "text-teal-800"}`}>{b.points > 0 ? `+${b.points}` : b.points}</span> · <span className="font-medium text-slate-900">{day(b.date)}</span>{b.reason ? <span className="text-slate-600"> · {b.reason}</span> : null}</li>} />
        </Part>

        <Part title="Attendance" count={profile.attendance.entries.length} tab="attendance" tabLabel="Attendance" onOpenTab={onOpenTab}>
          {profile.attendance.entries.length > 0 && <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">{(["Present", "Absent", "Tardy", "Excused"] as const).map((k) => <span key={k} className={`rounded-full px-2.5 py-1 ${k === "Absent" && a[k] ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-700"}`}>{a[k]} {k.toLowerCase()}</span>)}</div>}
          <Rows rows={profile.attendance.entries} empty="No attendance taken." render={(x) => <li key={x.id} className={row}><span className="font-medium text-slate-900">{day(x.date)}</span> · {x.status}{x.className ? <span className="text-slate-500"> · {x.className}</span> : null}</li>} />
        </Part>

        <Part title="Grades" count={profile.grades.rows.length} tab="gradebook" tabLabel="Gradebook" onOpenTab={onOpenTab} right={profile.grades.average !== null ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{profile.grades.average}% average</span> : undefined}>
          <Rows rows={profile.grades.rows} empty="No scores entered." render={(g) => (
            <li key={g.id} className={`${row} flex flex-wrap items-center justify-between gap-2`}>
              <span className="min-w-0 break-words"><span className="font-medium text-slate-900">{g.assignment?.title || "Assignment"}</span>{g.assignment?.category ? <span className="text-slate-500"> · {g.assignment.category}</span> : null}</span>
              <span className={`shrink-0 text-xs font-semibold ${g.missing ? "text-red-700" : "text-slate-700"}`}>{g.missing ? "Missing" : g.excused ? "Excused" : g.score === null ? "No score" : `${g.score}${g.assignment ? ` / ${g.assignment.points}` : ""}`}</span>
            </li>
          )} />
        </Part>

        <Part title="Schedule" count={profile.schedule.length} tab="schedules" tabLabel="Schedules" onOpenTab={onOpenTab}>
          <Rows rows={profile.schedule} empty="No schedule entered." render={(c) => <li key={c.id} className={row}><span className="font-medium text-slate-900">{c.day}</span> · {c.start ? clock12(c.start) : ""}{c.end ? ` – ${clock12(c.end)}` : ""}{c.label ? <span className="text-slate-600"> · {c.label}</span> : null}</li>} />
        </Part>

        <Part title="IEP drafts" count={profile.iepDrafts.length} tab="iep" tabLabel="IEP & meetings" onOpenTab={onOpenTab}>
          <Rows rows={profile.iepDrafts} empty="No IEP drafts yet." render={(d) => <li key={d.id} className={row}><span className="font-medium text-slate-900">IEP draft</span> · <span className="text-slate-600">updated {day(String(d.updatedAt || d.createdAt).slice(0, 10))}</span></li>} />
        </Part>

        <Part title="To-dos" count={profile.tasks.length} tab="tasks" tabLabel="Tasks" onOpenTab={onOpenTab}>
          <Rows rows={profile.tasks} empty="No to-dos about this student." render={(t) => <li key={t.id} className={`${row} flex flex-wrap items-center justify-between gap-2`}><span className={`min-w-0 break-words font-medium ${t.done ? "text-slate-400 line-through" : "text-slate-900"}`}>{t.title}</span><span className="shrink-0 text-xs font-semibold text-slate-600">{t.done ? "Done" : t.dueDate ? `Due ${day(t.dueDate)}` : ""}</span></li>} />
        </Part>

        <Part title="Calendar" count={profile.events.length} tab="calendar" tabLabel="Calendar" onOpenTab={onOpenTab}>
          <Rows rows={profile.events} empty="No calendar events about this student." render={(e) => <li key={e.id} className={row}><span className="font-medium text-slate-900">{e.title}</span> · <span className="text-slate-600">{day(e.date)}{e.start ? ` · ${clock12(e.start)}` : ""}</span></li>} />
        </Part>

        <Part title="Emails" count={profile.emails.length} tab="email" tabLabel="Email" onOpenTab={onOpenTab}>
          <Rows rows={profile.emails} empty="No saved emails name this student." render={(e) => <li key={e.id} className={row}><div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-medium text-slate-900">{e.subject || "(no subject)"}</span><span className="text-xs font-semibold text-slate-700">{day(String(e.date).slice(0, 10))}</span></div>{e.from && <p className="mt-0.5 text-xs text-slate-500">From {e.from}</p>}</li>} />
        </Part>

        <Part title="A.R.I.S.E. reading" count={profile.reading.length} tab="arise" tabLabel="A.R.I.S.E." onOpenTab={onOpenTab}>
          <Rows rows={profile.reading} empty="No reading records yet." render={(r) => <li key={r.id} className={`${row} flex flex-wrap items-center justify-between gap-2`}><span className="min-w-0 break-words font-medium text-slate-900">{r.book || "Book"}</span><span className="shrink-0 text-xs font-semibold text-slate-700">{day(r.date)}{r.score ? ` · score ${r.score}` : ""}{r.points ? ` · ${r.points} pts` : ""}</span></li>} />
        </Part>
      </div>
      {quizzing && <MakeGoalQuiz student={s.name} grade={s.grade} goals={profile.goals.map((x) => x.goal)} token={links?.token ?? null} setWorkspace={(u) => setWorkspace((p) => u(p))} onClose={() => setQuizzing(false)} onDone={() => setQuizzing(false)} />}
      {noting && <NoteModal student={s.name} students={workspace.students.map((x) => x.name)} setWorkspace={setWorkspace} makeId={makeId} onClose={() => setNoting(false)} />}
    </div>
  );
}

function NotesList({ notes }: { notes: Parameters<typeof NoteCard>[0]["note"][] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="space-y-3">{(all ? notes : notes.slice(0, 3)).map((n) => <NoteCard key={n.id} note={n} />)}</div>
      {notes.length > 3 && <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-10 text-sm font-medium text-slate-600 underline decoration-slate-300 underline-offset-4">{all ? "Show fewer" : `Show all ${notes.length}`}</button>}
    </>
  );
}
