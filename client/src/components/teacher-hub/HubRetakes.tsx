// Arise WorkHub: Missing work & retakes (shared/hubRetakes.ts). Each assignment a student is missing or did badly on,
// from start to finish: ask the teacher (an email with parents and advisory cc'd), record the answer, pull the student
// at a time from their own schedule (at most two at once, on the calendar and to-dos), mark how it went, and send the
// family a last email. The page, and each student's profile (onlyStudent).
import { useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import {
  CalendarCheck, CalendarPlus, Check, ChevronDown, ClipboardPaste, Clock, Copy, ExternalLink, FileUp, Loader2, Mail, MessageSquareReply,
  Pencil, Plus, RotateCcw, Sparkles, Trash2, Users, X,
} from "lucide-react";
import {
  EMAIL_TONES, GIVEN_WAYS, MAX_PER_PULL, OUTCOME_LABEL, STAGE_LABEL, STEPS, STEP_OF, WORK_TYPES, cleanTone,
  applyOutcomes, askEmail, cleanContacts, cleanPulls, cleanRetakes, cleanRow, clock12, emailText, emailWho, fillFromSchedule, mailtoOf, nameKey,
  personName, pullStudents, pullTitle, rowStudent, slotWords, suggestPulls, updateEmail,
  type Email, type EmailTone, type Problem, type Pull, type PullOutcome, type RetakeContacts, type RetakeItem, type Stage,
} from "@shared/hubRetakes";
import { UPLOAD_ACCEPT, UPLOAD_LIMITS, type UploadedFile } from "@shared/uploads";
import type { HubEvent, Task, Workspace } from "@shared/teacherHub";
import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";
import { useAuth } from "@/context/AuthContext";
import { HubModal } from "./HubModal";
import { AiPolish, type Draft } from "./AiPolish";
import { DEFAULT_PARTS, gatherWeek, isEmptyWeek, weekOf, writeUpdate } from "@shared/parentUpdate";

type Props = { workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>>; today: string; makeId: () => string; say: (text: string) => void; onlyStudent?: string };
type Row = { key: string; student: string; course: string; teacher: string; block: string; assignment: string; type: string; grade: string; problem: Problem; given: string };

const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const dark = `${btn} bg-slate-950 text-white hover:bg-slate-800`;
const light = `${btn} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`;
const violet = `${btn} bg-violet-600 text-white hover:bg-violet-700`;
const field = "block min-h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const label = "mb-1 block text-xs font-semibold text-slate-500";
const STAGE_LOOK: Record<Stage, string> = {
  ask: "bg-amber-50 text-amber-900 ring-amber-200", waiting: "bg-sky-50 text-sky-900 ring-sky-200", can: "bg-violet-50 text-violet-900 ring-violet-200",
  scheduled: "bg-indigo-50 text-indigo-900 ring-indigo-200", done: "bg-emerald-50 text-emerald-900 ring-emerald-200", "turned-in": "bg-teal-50 text-teal-900 ring-teal-200",
  graded: "bg-emerald-50 text-emerald-900 ring-emerald-200", no: "bg-rose-50 text-rose-900 ring-rose-200", final: "bg-slate-100 text-slate-600 ring-slate-200",
};
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const first = (n: string) => n.trim().split(/\s+/)[0] || n;
const nowClock = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fileBase64 = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("read failed")); r.readAsDataURL(file); });
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("bad image")); i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}
async function copyText(t: string) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }

export default function HubRetakes({ workspace, setWorkspace, today, makeId, say, onlyStudent }: Props) {
  const { token } = useAuth();
  const all = useMemo(() => cleanRetakes((workspace as any).retakes), [(workspace as any).retakes]);
  const pulls = useMemo(() => cleanPulls((workspace as any).retakePulls), [(workspace as any).retakePulls]);
  const contacts = useMemo(() => cleanContacts((workspace as any).retakeContacts), [(workspace as any).retakeContacts]);
  const who = useMemo(() => emailWho(contacts, workspace.spedContacts || [], workspace.guides || [], workspace.schedules), [contacts, workspace.spedContacts, workspace.guides, workspace.schedules]);
  const items = onlyStudent ? all.filter((i) => nameKey(i.student) === nameKey(onlyStudent)) : all;
  const roster = useMemo(() => [...new Set([...workspace.students.map((s) => s.name), ...workspace.schedules.map((s) => s.student)].filter(Boolean))].sort((a, b) => a.localeCompare(b)), [workspace.students, workspace.schedules]);
  const sender = workspace.profile.senderName || "";

  const [adding, setAdding] = useState(false);
  const [mail, setMail] = useState<null | { kind: "ask"; student: string; teacher: string } | { kind: "update"; pullId: string; student: string }>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const [planning, setPlanning] = useState<string[] | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<"open" | "finished">("open");

  // ─── Saving ───
  const now = () => new Date().toISOString();
  const saveItems = (fn: (all: RetakeItem[]) => RetakeItem[]) => setWorkspace((w) => ({ ...w, retakes: fn(cleanRetakes((w as any).retakes)) } as Workspace));
  const savePulls = (fn: (all: Pull[]) => Pull[]) => setWorkspace((w) => ({ ...w, retakePulls: fn(cleanPulls((w as any).retakePulls)) } as Workspace));
  const setItem = (id: string, change: Partial<RetakeItem>) => saveItems((list) => list.map((i) => (i.id === id ? { ...i, ...change, updatedAt: now() } : i)));
  const saveContacts = (fn: (c: RetakeContacts) => RetakeContacts) => setWorkspace((w) => ({ ...w, retakeContacts: fn(cleanContacts((w as any).retakeContacts)) } as Workspace));

  const openItems = items.filter((i) => i.stage !== "final");
  const shown = view === "open" ? openItems : items.filter((i) => i.stage === "final");
  const students = [...new Set(shown.map((i) => i.student))].sort((a, b) => a.localeCompare(b));
  const myPulls = pulls.filter((p) => p.items.some((x) => items.some((i) => i.id === x.itemId))).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const pullOf = (id: string) => myPulls.find((p) => p.items.some((x) => x.itemId === id && !x.outcome));
  const openPulls = myPulls.filter((p) => p.items.some((x) => !x.outcome) || pullStudents(items.filter((i) => p.items.some((x) => x.itemId === i.id))).some((s) => !p.updated.includes(s)));
  const steps = [0, 1, 2, 3].map((n) => openItems.filter((i) => STEP_OF[i.stage] === n).length);

  return (
    <div className="space-y-5" data-testid="hub-retakes">
      {/* Where everything is, and the two ways in. */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setAdding(true)} className={dark} data-testid="retakes-add"><Plus className="h-4 w-4" />Add missing work</button>
        <button type="button" onClick={() => setPlanning([])} className={light} data-testid="retakes-plan" disabled={!openItems.some((i) => i.stage === "can")}><CalendarPlus className="h-4 w-4" />Plan a pull</button>
        <div className="ml-auto flex rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="tablist">
          {(["open", "finished"] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`min-h-9 rounded-lg px-3 ${view === v ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}>{v === "open" ? `Open (${openItems.length})` : `Finished (${items.length - openItems.length})`}</button>)}
        </div>
      </div>

      {view === "open" && openItems.length > 0 && !onlyStudent && <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Where things are">
        {STEPS.map((s, n) => <li key={s} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500"><span className="grid h-5 w-5 place-items-center rounded-full bg-slate-900 text-[11px] text-white">{n + 1}</span>{s}</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-950">{steps[n]}</p>
          <p className="text-xs text-slate-500">{["to email the teacher", "waiting on an answer", "to pull or pulled", "to wrap up"][n]}</p>
        </li>)}
      </ol>}

      {view === "open" && openPulls.length > 0 && <section aria-label="Pulls">
        <h3 className="mb-2 text-sm font-bold text-slate-900">Pulls</h3>
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">{openPulls.map((p) => {
          const its = items.filter((i) => p.items.some((x) => x.itemId === i.id));
          const recorded = p.items.every((x) => x.outcome);
          const due = p.date < today || (p.date === today && (p.end || p.start) <= nowClock());
          return <article key={p.id} className="rounded-2xl bg-white p-4 ring-1 ring-indigo-200" data-testid="retake-pull">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white"><Clock className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-950">{slotWords(p)}</p>
                <p className="text-sm text-slate-600">{pullStudents(its).join(" & ")}{p.during ? ` · during ${p.during}` : ""}{p.where ? ` · ${p.where}` : ""}</p>
                <ul className="mt-1.5 space-y-0.5 text-sm text-slate-700">{its.map((i) => { const o = p.items.find((x) => x.itemId === i.id)?.outcome; return <li key={i.id} className="flex items-start gap-1.5">{o === "submitted" ? <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />}<span className="min-w-0">{pullStudents(its).length > 1 && <b className="font-semibold">{first(i.student)}: </b>}{i.assignment} <span className="text-slate-400">· {i.course}</span>{o && <span className={`block text-xs font-semibold ${o === "submitted" ? "text-emerald-700" : "text-slate-500"}`}>{OUTCOME_LABEL[o as Exclude<PullOutcome, "">]}</span>}</span></li>; })}</ul>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {!recorded && <button type="button" onClick={() => setRecording(p.id)} className={due ? violet : light} data-testid="pull-record"><CalendarCheck className="h-4 w-4" />How did it go?</button>}
              {recorded && pullStudents(its).filter((s) => !p.updated.includes(s)).map((s) => <button key={s} type="button" onClick={() => setMail({ kind: "update", pullId: p.id, student: s })} className={violet} data-testid="pull-email-family"><Mail className="h-4 w-4" />Email {first(s)}'s family</button>)}
              {recorded && (() => { const left = its.filter((i) => i.stage === "can" && p.items.some((x) => x.itemId === i.id && x.outcome !== "submitted")); return left.length ? <button type="button" onClick={() => setPlanning(left.map((i) => i.id))} className={light} data-testid="pull-again"><CalendarPlus className="h-4 w-4" />Schedule another pull</button> : null; })()}
              {!recorded && <button type="button" onClick={() => { savePulls((l) => l.filter((x) => x.id !== p.id)); saveItems((l) => l.map((i) => (p.items.some((x) => x.itemId === i.id) && i.stage === "scheduled" ? { ...i, stage: "can" } : i))); setWorkspace((w) => ({ ...w, events: w.events.filter((e) => e.id !== p.eventId), tasks: w.tasks.filter((t) => t.id !== p.taskId) })); say("Pull canceled. It's off your calendar and to-dos."); }} className={`${btn} text-slate-500 hover:bg-slate-100`}>Cancel pull</button>}
            </div>
          </article>;
        })}</div>
      </section>}

      {!shown.length ? <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
        <p className="text-base font-bold text-slate-900">{view === "open" ? (onlyStudent ? `Nothing missing for ${first(onlyStudent)}.` : "No missing work or retakes yet.") : "Nothing finished yet."}</p>
        {view === "open" && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Paste or upload missing assignments and bad grades, and each one is tracked from the first email to the teacher until it's done.</p>}
        {view === "open" && <button type="button" onClick={() => setAdding(true)} className={`${dark} mt-4`}><Plus className="h-4 w-4" />Add missing work</button>}
      </div> : <div className="space-y-4">{students.map((st) => {
        const mine = shown.filter((i) => i.student === st).sort((a, b) => STEP_OF[a.stage] - STEP_OF[b.stage] || a.course.localeCompare(b.course));
        const teachers = [...new Set(mine.filter((i) => i.stage === "ask").map((i) => i.teacher))];
        return <section key={st} className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200" data-testid="retake-student">
          {!onlyStudent && <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
            <h3 className="min-w-0 flex-1 text-base font-extrabold text-slate-950">{st} <span className="text-sm font-semibold text-slate-400">{mine.length}</span></h3>
            {teachers.length > 0 && <span className="text-xs font-semibold text-amber-800">{teachers.length} teacher{teachers.length === 1 ? "" : "s"} to email</span>}
          </header>}
          <ul className="divide-y divide-slate-100">{mine.map((i) => <ItemRow key={i.id} i={i} today={today} open={open === i.id} onToggle={() => setOpen(open === i.id ? null : i.id)} pull={pullOf(i.id)} history={myPulls.filter((p) => p.items.some((x) => x.itemId === i.id))}
            onAsk={() => setMail({ kind: "ask", student: i.student, teacher: i.teacher })} onAnswer={() => setAnswering(i.id)} onPlan={() => setPlanning([i.id])}
            onRecord={(pid) => setRecording(pid)} onFinish={() => setItem(i.id, { stage: "final", closedOn: today })} onReopen={() => setItem(i.id, { stage: i.deadline || i.access ? "can" : "waiting", closedOn: undefined })}
            onChange={(c) => setItem(i.id, c)} onDelete={() => { saveItems((l) => l.filter((x) => x.id !== i.id)); setOpen(null); say(`${i.assignment} removed.`); }} />)}</ul>
        </section>;
      })}</div>}

      {adding && <AddWork token={token} roster={roster} onlyStudent={onlyStudent} schedules={workspace.schedules} onClose={() => setAdding(false)}
        onAdd={(rows) => { const at = now(); saveItems((l) => [...rows.map((r): RetakeItem => ({ id: makeId(), ...r, notes: "", stage: "ask", createdAt: at, updatedAt: at })), ...l]); setAdding(false); const n = new Set(rows.map((r) => r.student)).size; say(`${rows.length} added${n === 1 ? ` to ${rows[0].student}'s profile` : ` for ${n} students`}. Next: email the teacher.`); }} />}

      {mail?.kind === "ask" && (() => {
        const group = items.filter((i) => i.student === mail.student && nameKey(i.teacher) === nameKey(mail.teacher) && (i.stage === "ask" || i.stage === "waiting"));
        return <EmailWriter title={`Email ${mail.teacher ? personName(mail.teacher) : "the teacher"}`} make={(tone) => askEmail(mail.student, group, who, sender, tone)} sender={sender}
          fields={[
            { role: "to", label: "Teacher", value: who.teacherEmail(mail.teacher), hint: mail.teacher ? personName(mail.teacher) : "", save: (v) => saveContacts((c) => ({ ...c, teachers: { ...c.teachers, [nameKey(mail.teacher)]: v } })) },
            { role: "cc", label: "Parents", value: who.parents(mail.student).emails.join(", "), hint: who.parents(mail.student).names, save: (v) => saveContacts((c) => ({ ...c, students: { ...c.students, [nameKey(mail.student)]: { ...c.students[nameKey(mail.student)], parents: v } } })) },
            { role: "cc", label: "Advisory", value: who.advisory(mail.student).email, hint: who.advisory(mail.student).name, save: (v) => saveContacts((c) => ({ ...c, students: { ...c.students, [nameKey(mail.student)]: { ...c.students[nameKey(mail.student)], advisory: v } } })) },
          ]}
          about={group} onSender={(v) => setWorkspace((w) => ({ ...w, profile: { ...w.profile, senderName: v } }))}
          sentLabel="I sent it" onSent={() => { saveItems((l) => l.map((i) => (group.some((g) => g.id === i.id) && i.stage === "ask" ? { ...i, stage: "waiting", askedOn: today, updatedAt: now() } : i))); setMail(null); say("Marked as asked. When the teacher answers, tap Record the answer."); }}
          onClose={() => setMail(null)} />;
      })()}

      {mail?.kind === "update" && (() => {
        const p = pulls.find((x) => x.id === mail.pullId);
        if (!p) return null;
        // This pull's work, and the student's other open work (to ask the teachers about in the same email).
        const its = all.filter((i) => p.items.some((x) => x.itemId === i.id) || nameKey(i.student) === nameKey(mail.student));
        // This week's parent update for the same student (Parents tab), so both can go in one email.
        const wk = weekOf(today), w: any = workspace;
        const facts = gatherWeek(mail.student, wk.from, wk.to, { pushInNotes: w.pushInNotes, lessons: w.lessons, serviceLogs: w.serviceLogs, behavior: w.behavior, attendance: w.attendance, assignments: w.assignments, gradeScores: w.gradeScores, gradePlans: w.gradePlans });
        const upd = !isEmptyWeek(facts) ? writeUpdate(facts, { format: "email", parts: (() => { try { return { ...DEFAULT_PARTS, ...JSON.parse(localStorage.getItem("arise-hub-parent-update-parts") || "{}") }; } catch { return DEFAULT_PARTS; } })(), teacher: w.profile?.senderName || "", role: w.profile?.role || "", guardian: "" }) : null;
        const weekly: Draft | null = upd ? { label: "this week's parent update", subject: upd.subject || "", body: upd.body } : null;
        return <UpdateWriter weekly={weekly} student={mail.student} pull={p} items={its} who={who} sender={sender}
          saveParents={(v) => saveContacts((c) => ({ ...c, students: { ...c.students, [nameKey(mail.student)]: { ...c.students[nameKey(mail.student)], parents: v } } }))}
          saveAdvisory={(v) => saveContacts((c) => ({ ...c, students: { ...c.students, [nameKey(mail.student)]: { ...c.students[nameKey(mail.student)], advisory: v } } }))}
          onSender={(v) => setWorkspace((w) => ({ ...w, profile: { ...w.profile, senderName: v } }))}
          onSent={() => { savePulls((l) => l.map((x) => (x.id === p.id ? { ...x, updated: [...new Set([...x.updated, mail.student])] } : x))); setMail(null); say(`${first(mail.student)}'s family is up to date.`); }}
          onClose={() => setMail(null)} />;
      })()}

      {answering && (() => { const i = all.find((x) => x.id === answering); return i ? <AnswerPanel i={i} onClose={() => setAnswering(null)} onSave={(c) => { setItem(i.id, c); setAnswering(null); say(c.stage === "can" ? "Saved. Next: plan a pull." : "Saved."); }} /> : null; })()}

      {planning && <PullPlanner items={openItems} preset={planning} schedules={workspace.schedules} events={workspace.events} pulls={pulls} today={today}
        where={String((workspace as any).retakeWhere || "")} onClose={() => setPlanning(null)}
        onSave={(p, opts) => {
          const its = all.filter((i) => p.items.some((x) => x.itemId === i.id));
          const title = pullTitle(its);
          const eventId = opts.calendar ? makeId() : undefined, taskId = opts.todo ? makeId() : undefined;
          const pull: Pull = { ...p, id: makeId(), ...(eventId ? { eventId } : {}), ...(taskId ? { taskId } : {}), updated: [], createdAt: now() };
          const notes = its.map((i) => `${i.student}: ${i.assignment} (${i.course}${i.teacher ? `, ${personName(i.teacher)}` : ""})${i.access ? ` — ${i.access}` : ""}`).join("\n");
          setWorkspace((w) => ({
            ...w,
            retakePulls: [...cleanPulls((w as any).retakePulls), pull], retakeWhere: p.where || (w as any).retakeWhere,
            retakes: cleanRetakes((w as any).retakes).map((i) => (p.items.some((x) => x.itemId === i.id) ? { ...i, stage: "scheduled" as Stage, updatedAt: now() } : i)),
            events: eventId ? [...w.events, { id: eventId, title, date: p.date, start: p.start, end: p.end, location: p.where, notes, students: pullStudents(its) } as HubEvent] : w.events,
            tasks: taskId ? [{ id: taskId, title, dueDate: p.date, ...(p.start ? { dueTime: p.start } : {}), recurring: "", done: false, notes } as Task, ...w.tasks] : w.tasks,
          } as Workspace));
          setPlanning(null);
          say(`Pull set for ${slotWords(p)}${opts.calendar || opts.todo ? `, on your ${[opts.calendar && "calendar", opts.todo && "to-do list"].filter(Boolean).join(" and ")}` : ""}.`);
        }} />}

      {recording && (() => { const p = pulls.find((x) => x.id === recording); return p ? <OutcomeRecorder pull={p} items={all.filter((i) => p.items.some((x) => x.itemId === i.id))} onClose={() => setRecording(null)}
        onSave={(next) => {
          setWorkspace((w) => ({
            ...w,
            retakePulls: cleanPulls((w as any).retakePulls).map((x) => (x.id === next.id ? next : x)),
            retakes: applyOutcomes(cleanRetakes((w as any).retakes), next, now()),
            events: w.events.map((e) => (e.id === next.eventId ? { ...e, done: true } : e)),
            tasks: w.tasks.map((t) => (t.id === next.taskId ? { ...t, done: true, doneAt: now() } : t)),
          } as Workspace));
          setRecording(null);
          const again = next.items.filter((x) => x.outcome !== "submitted").length;
          say(again ? `Saved. ${again} still need${again === 1 ? "s" : ""} another pull. Email the family next.` : "Saved: all submitted. Email the family next.");
        }} /> : null; })()}
    </div>
  );
}

// ─── One assignment ─────────────────────────────────────────────────────────

function Stepper({ stage }: { stage: Stage }) {
  const at = STEP_OF[stage], done = stage === "final";
  return <span className="flex items-center gap-1" aria-label={`Step ${at + 1} of 4: ${STEPS[at]}`}>{STEPS.map((s, n) => <span key={s} title={s} className={`h-1.5 w-5 rounded-full ${done || n < at ? "bg-emerald-500" : n === at ? "bg-violet-600" : "bg-slate-200"}`} />)}</span>;
}

function ItemRow({ i, today, open, onToggle, pull, history, onAsk, onAnswer, onPlan, onRecord, onFinish, onReopen, onChange, onDelete }: {
  i: RetakeItem; today: string; open: boolean; onToggle: () => void; pull?: Pull; history: Pull[]; onAsk: () => void; onAnswer: () => void; onPlan: () => void; onRecord: (pullId: string) => void;
  onFinish: () => void; onReopen: () => void; onChange: (c: Partial<RetakeItem>) => void; onDelete: () => void;
}) {
  const late = i.deadline && i.deadline < today && (i.stage === "can" || i.stage === "scheduled");
  const next: ReactNode = (() => {
    switch (i.stage) {
      case "ask": return <button type="button" onClick={onAsk} className={violet} data-testid="item-ask"><Mail className="h-4 w-4" />Email teacher</button>;
      case "waiting": return <button type="button" onClick={onAnswer} className={violet} data-testid="item-answer"><MessageSquareReply className="h-4 w-4" />Record the answer</button>;
      case "can": return <button type="button" onClick={onPlan} className={violet} data-testid="item-plan"><CalendarPlus className="h-4 w-4" />Schedule a pull</button>;
      case "scheduled": return pull ? <button type="button" onClick={() => onRecord(pull.id)} className={light}><CalendarCheck className="h-4 w-4" />{slotWords(pull)}</button> : null;
      case "final": return null;
      default: return <button type="button" onClick={onFinish} className={light} data-testid="item-finish"><Check className="h-4 w-4" />Mark finished</button>;
    }
  })();
  return <li className={i.stage === "final" ? "bg-slate-50/60" : ""} data-testid="retake-item">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 basis-64 items-start gap-3 text-left">
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        <span className="min-w-0">
          <span className="block break-words text-[15px] font-bold leading-snug text-slate-950">{i.assignment}</span>
          <span className="mt-0.5 block text-xs text-slate-500">{[i.course, i.teacher && personName(i.teacher), i.block].filter(Boolean).join(" · ")}</span>
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${i.problem === "missing" ? "bg-amber-100 text-amber-900" : "bg-rose-100 text-rose-800"}`}>{i.problem === "missing" ? "Missing" : `Low${i.grade ? ` · ${i.grade}` : ""}`}</span>
            {i.type && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{i.type}</span>}
            {i.given && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{i.given}</span>}
            {i.deadline && i.stage !== "final" && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${late ? "bg-rose-600 text-white" : "bg-violet-100 text-violet-800"}`}>{late ? "Past due " : "Due "}{shortDay(i.deadline)}</span>}
          </span>
        </span>
      </button>
      <div className="flex w-full flex-wrap items-center gap-2 pl-7 sm:w-auto sm:flex-nowrap sm:justify-end sm:pl-0">
        <span className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-1"><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${STAGE_LOOK[i.stage]}`}>{i.stage === "final" && i.closedOn ? `Finished ${shortDay(i.closedOn)}` : STAGE_LABEL[i.stage]}</span><Stepper stage={i.stage} /></span>
        {next && <div className="w-full whitespace-nowrap sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">{next}</div>}
      </div>
    </div>
    {open && <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5" data-testid="retake-item-open">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Info title="The work" lines={[["Problem", i.problem === "missing" ? `Missing${i.grade && !/^m/i.test(i.grade) ? ` (${i.grade})` : ""}` : `Low grade${i.grade ? ` (${i.grade})` : ""}`], ["Type", i.type || "—"], ["How it was given", i.given || "—"], ["Block", i.block || "—"]]} />
        <Info title="The teacher's answer" lines={[["Asked", i.askedOn ? shortDay(i.askedOn) : "Not yet"], ["Deadline", i.deadline ? shortDay(i.deadline) : "—"], ["How to get it", i.access || "—"], ...(i.newGrade ? [["New grade", i.newGrade] as [string, string]] : []), ...(i.answer ? [["Notes", i.answer] as [string, string]] : [])]} />
        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Notes</p>
          <textarea defaultValue={i.notes} onBlur={(e) => e.target.value !== i.notes && onChange({ notes: e.target.value })} rows={3} placeholder="Anything to remember" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
      </div>
      {history.length > 0 && <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Pulls</p>
        <ul className="mt-1.5 space-y-1 text-sm">{history.map((p) => { const o = p.items.find((x) => x.itemId === i.id)!; return <li key={p.id} className="flex flex-wrap gap-x-2"><span className="font-semibold text-slate-800">{slotWords(p)}</span>{p.during && <span className="text-slate-500">during {p.during}</span>}<span className={o.outcome === "submitted" ? "font-semibold text-emerald-700" : o.outcome ? "font-semibold text-slate-700" : "text-indigo-700"}>{o.outcome ? OUTCOME_LABEL[o.outcome as Exclude<PullOutcome, "">] : "Coming up"}</span>{o.note && <span className="w-full text-slate-600">{o.note}</span>}</li>; })}</ul></div>}
      <div className="mt-3 flex flex-wrap gap-2">
        {i.stage !== "final" && i.stage !== "ask" && i.stage !== "waiting" && <button type="button" onClick={onAnswer} className={light}><Pencil className="h-4 w-4" />Change the answer</button>}
        {(i.stage === "ask") && <button type="button" onClick={onAnswer} className={light}><MessageSquareReply className="h-4 w-4" />Record an answer without emailing</button>}
        {i.stage === "waiting" && <button type="button" onClick={onAsk} className={light}><Mail className="h-4 w-4" />See the email again</button>}
        {i.stage !== "final" && i.stage !== "done" && i.stage !== "graded" && i.stage !== "no" && i.stage !== "turned-in" && <button type="button" onClick={onFinish} className={light}><Check className="h-4 w-4" />Mark finished</button>}
        {i.stage === "final" && <button type="button" onClick={onReopen} className={light}><RotateCcw className="h-4 w-4" />Reopen</button>}
        <button type="button" onClick={onDelete} className={`${btn} ml-auto text-slate-500 hover:bg-rose-50 hover:text-rose-700`}><Trash2 className="h-4 w-4" />Remove</button>
      </div>
    </div>}
  </li>;
}
function Info({ title, lines }: { title: string; lines: [string, string][] }) {
  return <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</p>
    <dl className="mt-1.5 space-y-1 text-sm">{lines.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-32 shrink-0 text-slate-500">{k}</dt><dd className="min-w-0 flex-1 whitespace-pre-wrap break-words font-medium text-slate-800">{v}</dd></div>)}</dl></div>;
}

// ─── Adding: paste, upload or type ──────────────────────────────────────────

function AddWork({ token, roster, onlyStudent, schedules, onClose, onAdd }: { token: string | null; roster: string[]; onlyStudent?: string; schedules: Workspace["schedules"]; onClose: () => void; onAdd: (rows: Omit<Row, "key">[]) => void }) {
  const [student, setStudent] = useState(onlyStudent || "");
  const [how, setHow] = useState<"paste" | "type">("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [photos, setPhotos] = useState<{ name: string; data: string }[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blank = (): Row => ({ key: Math.random().toString(36).slice(2), student, course: "", teacher: "", block: "", assignment: "", type: "", grade: "", problem: "missing", given: "" });
  const [draft, setDraft] = useState<Row>(blank);
  const several = !student;
  const fill = (r: Row): Row => (r.student ? fillFromSchedule(r, schedules) : r);

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const f = [...files], p = [...photos];
    for (const file of [...list]) {
      if (/\.(png|jpe?g|webp|heic)$/i.test(file.name) || file.type.startsWith("image/")) {
        if (p.length >= UPLOAD_LIMITS.photos) { setError(`Up to ${UPLOAD_LIMITS.photos} photos at a time.`); continue; }
        try { p.push({ name: file.name, data: await shrinkPhoto(file) }); } catch { setError(`“${file.name}” couldn’t be opened. Try a screenshot.`); }
      } else {
        if (f.length >= UPLOAD_LIMITS.files) { setError(`Up to ${UPLOAD_LIMITS.files} files at a time.`); continue; }
        if (file.size > UPLOAD_LIMITS.fileBytes) { setError(`“${file.name}” is too big.`); continue; }
        if (f.reduce((s, x) => s + x.data.length * 0.75, 0) + file.size > UPLOAD_LIMITS.totalBytes) { setError(`All the files together can be up to ${Math.round(UPLOAD_LIMITS.totalBytes / 1_000_000)} MB.`); continue; }
        try { f.push({ name: file.name, data: await fileBase64(file) }); } catch { setError(`“${file.name}” couldn’t be read.`); }
      }
    }
    setFiles(f); setPhotos(p);
  }
  async function read() {
    setBusy(true); setError("");
    try {
      const ready = await pdfsForAi(files, Math.max(0, UPLOAD_LIMITS.photos - photos.length)).catch(() => ({ files, images: [] as string[] }));
      const res = await fetch(`${API_BASE}/api/teacher-hub/grade-plans/ai`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ mode: "retakes", student, text, files: ready.files, images: [...photos.map((x) => x.data), ...ready.images] }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "That couldn't be read right now. Try again.");
      const found: Row[] = (data.rows || []).map((r: any) => fill({ ...blank(), ...cleanRow(r)!, key: Math.random().toString(36).slice(2), student: rowStudent(String(r.student || ""), roster, student) }));
      if (!found.length) throw new Error("No missing or low work was found in that. Check it, or type it in instead.");
      setRows((rs) => [...rs, ...found]); setText(""); setFiles([]); setPhotos([]);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const edit = (key: string, c: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...c } : r)));
  const ready = rows.filter((r) => r.assignment.trim() && r.student.trim());
  const people = new Set(ready.map((r) => r.student)).size;

  return <HubModal title="Add missing work & bad grades" label="Missing work & retakes" size="lg" onClose={onClose} footer={
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-500">{rows.length ? `${ready.length} ready to add` : "Nothing added yet"}</p>
      <div className="flex gap-2"><button type="button" onClick={onClose} className={light}>Cancel</button>
        <button type="button" disabled={!ready.length} onClick={() => onAdd(ready.map(({ key: _k, ...r }) => ({ ...r, student: r.student.trim() })))} className={dark} data-testid="retakes-add-save"><Check className="h-4 w-4" />Add {ready.length || ""} {people > 1 ? `for ${people} students` : student ? `to ${first(student)}'s profile` : ""}</button></div>
    </div>}>
    <div className="space-y-4">
      {!onlyStudent && <label className="block"><span className={label}>Student</span>
        <select value={student} onChange={(e) => { setStudent(e.target.value); setRows((rs) => rs.map((r) => fill({ ...r, student: e.target.value || r.student }))); setDraft((d) => ({ ...d, student: e.target.value })); }} className={field} data-testid="retakes-add-student">
          <option value="">Several students (names come from what I paste)</option>
          {roster.map((n) => <option key={n} value={n}>{n}</option>)}
        </select></label>}

      <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="tablist">
        {([["paste", <ClipboardPaste key="p" className="h-4 w-4" />, "Paste or upload"], ["type", <Pencil key="t" className="h-4 w-4" />, "Type it in"]] as const).map(([v, icon, l]) => <button key={v} type="button" role="tab" aria-selected={how === v} onClick={() => setHow(v)} className={`inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg ${how === v ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}>{icon}{l}</button>)}
      </div>

      {how === "paste" ? <div className="space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={"Paste from the gradebook or a missing-work list, for example:\nMath 7 · Isaac · Per 1 · Unit 3 Test · Summative · 42% · paper\nEnglish 7 · Kast · Per 2 · Narrative essay · missing · Google Classroom"} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" data-testid="retakes-paste" />
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${light} cursor-pointer`}><FileUp className="h-4 w-4" />Upload a file or photo<input type="file" multiple accept={`${UPLOAD_ACCEPT},image/*`} className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} /></label>
          {[...files.map((f, n) => ({ k: `f${n}`, name: f.name, drop: () => setFiles(files.filter((_, j) => j !== n)) })), ...photos.map((p, n) => ({ k: `p${n}`, name: p.name, drop: () => setPhotos(photos.filter((_, j) => j !== n)) }))].map((x) =>
            <span key={x.k} className="inline-flex max-w-[14rem] items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-semibold text-slate-700"><span className="truncate">{x.name}</span><button type="button" onClick={x.drop} aria-label={`Remove ${x.name}`} className="grid h-6 w-6 place-items-center rounded-full hover:bg-slate-200"><X className="h-3.5 w-3.5" /></button></span>)}
          <button type="button" onClick={() => void read()} disabled={busy || (!text.trim() && !files.length && !photos.length)} className={`${violet} ml-auto`} data-testid="retakes-read">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? "Reading…" : "Read it"}</button>
        </div>
      </div> : <form className="grid grid-cols-2 gap-2 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); if (!draft.assignment.trim() || !(draft.student || student)) { setError(!draft.assignment.trim() ? "Type the assignment's name." : "Pick the student."); return; } setError(""); setRows((rs) => [...rs, fill({ ...draft, student: draft.student || student })]); setDraft({ ...blank(), course: draft.course, teacher: draft.teacher, block: draft.block, given: draft.given }); }}>
        {several && <label className="col-span-2 sm:col-span-4"><span className={label}>Student</span><select value={draft.student} onChange={(e) => setDraft({ ...draft, student: e.target.value })} className={field}><option value="">Pick a student</option>{roster.map((n) => <option key={n}>{n}</option>)}</select></label>}
        <label className="col-span-2"><span className={label}>Assignment</span><input value={draft.assignment} onChange={(e) => setDraft({ ...draft, assignment: e.target.value })} placeholder="Unit 3 Test" className={field} data-testid="retakes-type-assignment" /></label>
        <label><span className={label}>Class</span><input value={draft.course} onChange={(e) => setDraft({ ...draft, course: e.target.value })} placeholder="Math 7" className={field} /></label>
        <label><span className={label}>Teacher</span><input value={draft.teacher} onChange={(e) => setDraft({ ...draft, teacher: e.target.value })} placeholder="From their schedule" className={field} /></label>
        <label><span className={label}>Block</span><input value={draft.block} onChange={(e) => setDraft({ ...draft, block: e.target.value })} placeholder="From their schedule" className={field} /></label>
        <label><span className={label}>Type</span><select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} className={field}><option value="">Pick</option>{WORK_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label><span className={label}>Missing or low?</span><select value={draft.problem} onChange={(e) => setDraft({ ...draft, problem: e.target.value as Problem })} className={field}><option value="missing">Missing</option><option value="low">Low grade</option></select></label>
        <label><span className={label}>Grade</span><input value={draft.grade} onChange={(e) => setDraft({ ...draft, grade: e.target.value })} placeholder={draft.problem === "missing" ? "M or 0" : "42%"} className={field} /></label>
        <label className="col-span-2 sm:col-span-3"><span className={label}>How it was given</span><input list="retake-given" value={draft.given} onChange={(e) => setDraft({ ...draft, given: e.target.value })} placeholder="Paper, online, Google Classroom…" className={field} /></label>
        <div className="flex items-end"><button type="submit" className={`${light} w-full`} data-testid="retakes-type-add"><Plus className="h-4 w-4" />Add to the list</button></div>
      </form>}
      <datalist id="retake-given">{GIVEN_WAYS.map((g) => <option key={g} value={g} />)}</datalist>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}

      {rows.length > 0 && <div data-testid="retakes-review">
        <p className="mb-2 text-sm font-bold text-slate-900">Check each one, fix anything that's off, then add them.</p>
        <ul className="space-y-2">{rows.map((r) => <li key={r.key} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200" data-testid="retakes-review-row">
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-4">
              {several && <F l="Student" wide><input aria-label="Student" list="retake-roster" value={r.student} onChange={(e) => edit(r.key, { student: e.target.value })} placeholder="Student" className={`${field} ${roster.includes(r.student) ? "" : "border-amber-300 bg-amber-50"}`} /></F>}
              <F l="Assignment" wide><input aria-label="Assignment" value={r.assignment} onChange={(e) => edit(r.key, { assignment: e.target.value })} placeholder="Assignment" className={`${field} font-semibold`} /></F>
              <F l="Class"><input aria-label="Class" value={r.course} onChange={(e) => edit(r.key, { course: e.target.value })} placeholder="Math 7" className={field} /></F>
              <F l="Teacher" span2><input aria-label="Teacher" value={r.teacher} onChange={(e) => edit(r.key, { teacher: e.target.value })} placeholder="Teacher" className={field} /></F>
              <F l="Block"><input aria-label="Block" value={r.block} onChange={(e) => edit(r.key, { block: e.target.value })} placeholder="Per 1" className={field} /></F>
              <F l="Type"><select aria-label="Type" value={r.type} onChange={(e) => edit(r.key, { type: e.target.value })} className={field}><option value="">Pick</option>{WORK_TYPES.map((t) => <option key={t}>{t}</option>)}{r.type && !(WORK_TYPES as readonly string[]).includes(r.type) && <option>{r.type}</option>}</select></F>
              <F l="Missing or low"><select aria-label="Missing or low" value={r.problem} onChange={(e) => edit(r.key, { problem: e.target.value as Problem })} className={`${field} font-semibold ${r.problem === "missing" ? "text-amber-900" : "text-rose-800"}`}><option value="missing">Missing</option><option value="low">Low grade</option></select></F>
              <F l="Grade"><input aria-label="Grade" value={r.grade} onChange={(e) => edit(r.key, { grade: e.target.value })} placeholder={r.problem === "missing" ? "M" : "42%"} className={field} /></F>
              <F l="How it was given"><input aria-label="How it was given" list="retake-given" value={r.given} onChange={(e) => edit(r.key, { given: e.target.value })} placeholder="Paper" className={field} /></F>
            </div>
            <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Remove this one" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        </li>)}</ul>
        <datalist id="retake-roster">{roster.map((n) => <option key={n} value={n} />)}</datalist>
      </div>}
    </div>
  </HubModal>;
}

/** A small label over a field in the review list. */
function F({ l, wide, span2, children }: { l: string; wide?: boolean; span2?: boolean; children: ReactNode }) {
  return <label className={`block min-w-0 ${wide ? "col-span-2 sm:col-span-4" : span2 ? "col-span-2" : ""}`}><span className="mb-0.5 block text-[11px] font-semibold text-slate-500">{l}</span>{children}</label>;
}

// ─── Emails ─────────────────────────────────────────────────────────────────

type Who = { role: "to" | "cc"; label: string; value: string; hint: string; save: (v: string) => void; optional?: boolean; suggest?: string };
function CopyBtn({ text, label: l }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" onClick={async () => { if (await copyText(text)) { setDone(true); setTimeout(() => setDone(false), 1500); } }} aria-label={`Copy ${l}`} title={`Copy ${l}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">{done ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}</button>;
}
/** The tone last picked for these emails, kept on this device. */
const TONE_KEY = "hub-retake-email-tone";
const readTone = (): EmailTone => { try { return cleanTone(localStorage.getItem(TONE_KEY)); } catch { return "warm"; } };
function EmailWriter({ title, make, fields, sender, onSender, about, sentLabel, onSent, onClose, alsoLabel, ai }: {
  title: string; make: (tone: EmailTone, also: boolean) => Email; fields: Who[]; sender: string; onSender: (v: string) => void; about?: RetakeItem[]; sentLabel: string; onSent: () => void; onClose: () => void;
  /** A family email: the AI can shorten and humanize it, or merge in the week's parent update (Dec 5, 2026). */ ai?: { student: string; other: Draft | null };
  /** An extra the email can carry (the update can also ask teachers about other open work). */ alsoLabel?: string;
}) {
  const [tone, setToneState] = useState<EmailTone>(readTone);
  const [also, setAlso] = useState(false);
  const [vals, setVals] = useState(() => fields.map((f) => f.value));
  const [subject, setSubject] = useState(() => make(tone, also).subject);
  const [body, setBody] = useState(() => make(tone, also).body);
  // A new tone (or the extra) writes the email again, in the new words.
  const redo = (t: EmailTone, a: boolean) => { const e = make(t, a); setSubject(e.subject); setBody(e.body); };
  const pickTone = (t: EmailTone) => { setToneState(t); try { localStorage.setItem(TONE_KEY, t); } catch { /* this time only */ } redo(t, also); };
  const toggleAlso = () => {
    const a = !also; setAlso(a); redo(tone, a);
    // Asking the teachers means they're on the email: their addresses go in Cc.
    if (a) setVals(vals.map((v, j) => (fields[j].suggest && !v.trim() ? fields[j].suggest! : v)));
  };
  const [me, setMe] = useState(sender);
  const [copied, setCopied] = useState(false);
  const split = (s: string) => s.split(/[\s,;]+/).filter((x) => /@/.test(x));
  const to = fields.flatMap((f, n) => (f.role === "to" ? split(vals[n]) : [])), cc = fields.flatMap((f, n) => (f.role === "cc" ? split(vals[n]) : []));
  const full: Email = { to, cc, subject, body: me && !sender && !body.trim().endsWith(me) ? `${body.trim()}\n${me}` : body };
  const keep = () => { fields.forEach((f, n) => { if (vals[n] !== f.value) f.save(vals[n].trim()); }); if (me.trim() && me !== sender) onSender(me.trim()); };
  const missing = fields.filter((f, n) => !f.optional && !split(vals[n]).length);
  return <HubModal title={title} label="Email" size="lg" onClose={() => { keep(); onClose(); }} footer={
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={async () => { keep(); if (await copyText(emailText(full))) { setCopied(true); setTimeout(() => setCopied(false), 1800); } }} className={light} data-testid="email-copy-all">{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy the whole email"}</button>
      <a href={mailtoOf(full)} onClick={keep} className={light}><ExternalLink className="h-4 w-4" />Open in Mail</a>
      <button type="button" onClick={() => { keep(); onSent(); }} className={`${dark} ml-auto`} data-testid="email-sent"><Check className="h-4 w-4" />{sentLabel}</button>
    </div>}>
    <div className="space-y-3" data-testid="email-writer">
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="How it sounds" data-testid="email-tones">
        <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">Sounds</span>
        {EMAIL_TONES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tone === t.id} onClick={() => pickTone(t.id)} className={`h-9 rounded-full px-3.5 text-sm font-semibold transition ${tone === t.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`} data-testid={`email-tone-${t.id}`}>{t.label}</button>)}
      </div>
      {alsoLabel && <label className="flex items-start gap-2.5 rounded-2xl bg-violet-50/70 p-3 text-sm text-slate-800 ring-1 ring-violet-100"><input type="checkbox" checked={also} onChange={toggleAlso} className="mt-0.5 h-4 w-4 accent-violet-600" data-testid="email-also-ask" /><span>{alsoLabel}</span></label>}
      {about && about.length > 0 && <div className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">About</p><ul className="mt-1 space-y-0.5">{about.map((i) => <li key={i.id}>{i.assignment} <span className="text-slate-400">· {i.course}{i.block ? ` · ${i.block}` : ""}</span></li>)}</ul></div>}
      <div className="space-y-2">{fields.map((f, n) => <div key={f.label} className="flex items-center gap-2">
        <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500 sm:w-32">{f.role === "to" ? "To" : "Cc"} · {f.label}</span>
        <input value={vals[n]} onChange={(e) => setVals(vals.map((v, j) => (j === n ? e.target.value : v)))} placeholder={f.optional ? "Optional" : f.hint ? `${f.hint}'s email` : f.label === "Parents" ? "Parents' emails" : `${f.label} email`} className={`${field} ${split(vals[n]).length || f.optional ? "" : "border-amber-300 bg-amber-50/60"}`} data-testid={`email-${f.label.toLowerCase()}`} />
        {f.suggest && !vals[n].trim() ? <button type="button" onClick={() => setVals(vals.map((v, j) => (j === n ? f.suggest! : v)))} className={`${btn} shrink-0 bg-white px-3 text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50`} data-testid="email-add-teachers"><Plus className="h-4 w-4" />Add them</button> : <CopyBtn text={vals[n]} label={`${f.label} email`} />}
      </div>)}</div>
      {missing.length > 0 && <p className="text-xs text-amber-800">No email yet for {missing.map((m) => (m.hint ? `${m.hint} (${m.label.toLowerCase()})` : m.label.toLowerCase())).join(", ")}. Type it once and it's kept for next time.</p>}
      <div className="flex items-center gap-2"><span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500 sm:w-32">Subject</span><input value={subject} onChange={(e) => setSubject(e.target.value)} className={field} /><CopyBtn text={subject} label="subject" /></div>
      <div><div className="mb-1 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">Message</span><CopyBtn text={full.body} label="message" /></div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" data-testid="email-body" /></div>
      {ai && <AiPolish student={ai.student} current={{ label: "the retakes update", subject, body }} other={ai.other} onResult={(sub, text) => { setSubject(sub); setBody(text); }} />}
      {!sender && <label className="flex items-center gap-2"><span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500 sm:w-32">Your name</span><input value={me} onChange={(e) => setMe(e.target.value)} placeholder="How you sign your emails" className={field} /></label>}
    </div>
  </HubModal>;
}

function UpdateWriter({ student, pull, items, who, sender, saveParents, saveAdvisory, onSender, onSent, onClose, weekly }: {
  student: string; pull: Pull; items: RetakeItem[]; who: ReturnType<typeof emailWho>; sender: string; saveParents: (v: string) => void; saveAdvisory: (v: string) => void;
  /** This week's parent update for the student (from logged minutes and notes), to merge into this email. */ weekly: Draft | null;
  onSender: (v: string) => void; onSent: () => void; onClose: () => void;
}) {
  const mine = items.filter((i) => nameKey(i.student) === nameKey(student));
  const teacherEmails = [...new Set(mine.map((i) => who.teacherEmail(i.teacher)).filter(Boolean))].join(", ");
  // Other work still waiting on a teacher's answer: the same email can ask about it.
  const open = mine.filter((i) => !pull.items.some((p) => p.itemId === i.id) && (i.stage === "ask" || i.stage === "waiting"));
  return <EmailWriter title={`Email ${first(student)}'s family`} make={(tone, also) => updateEmail(student, pull, items, who, sender, false, tone, also)} sender={sender} onSender={onSender} sentLabel="I sent it" onSent={onSent} onClose={onClose} ai={{ student, other: weekly }}
    about={mine.filter((i) => pull.items.some((p) => p.itemId === i.id))}
    {...(open.length ? { alsoLabel: `Also ask ${[...new Set(open.map((i) => personName(i.teacher) || "the teacher"))].join(" and ")} about ${open.map((i) => i.assignment).join(", ")}` } : {})}
    fields={[
      { role: "to", label: "Parents", value: who.parents(student).emails.join(", "), hint: who.parents(student).names, save: saveParents },
      { role: "cc", label: "Advisory", value: who.advisory(student).email, hint: who.advisory(student).name, save: saveAdvisory },
      { role: "cc", label: "Teachers", value: "", hint: "", save: () => {}, optional: true, ...(teacherEmails ? { suggest: teacherEmails } : {}) },
    ]} />;
}

// ─── The teacher's answer ───────────────────────────────────────────────────

function AnswerPanel({ i, onClose, onSave }: { i: RetakeItem; onClose: () => void; onSave: (c: Partial<RetakeItem>) => void }) {
  const [stage, setStage] = useState<Stage>(i.stage === "ask" ? "waiting" : i.stage);
  const [deadline, setDeadline] = useState(i.deadline || "");
  const [access, setAccess] = useState(i.access || "");
  const [answer, setAnswer] = useState(i.answer || "");
  const [newGrade, setNewGrade] = useState(i.newGrade || "");
  const choices: [Stage, string, string][] = [
    ["waiting", "Still waiting", "No answer yet"], ["can", "Yes, it can be made up", "Set the deadline and how to get it"], ["no", "No, it can't be made up", "Close it out"],
    ["turned-in", "It was turned in", "Not graded yet"], ["graded", "Turned in and graded", "The new grade and where to see it"],
  ];
  const pick = stage === "scheduled" || stage === "done" ? "can" : stage;
  return <HubModal title="The teacher's answer" label={`${i.assignment} · ${i.course}`} onClose={onClose} footer={
    <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className={light}>Cancel</button>
      <button type="button" onClick={() => onSave({ stage: pick === "can" && (i.stage === "scheduled" || i.stage === "done") ? i.stage : pick, deadline: deadline || undefined, access: access.trim() || undefined, answer: answer.trim() || undefined, newGrade: newGrade.trim() || undefined, ...(i.askedOn ? {} : { askedOn: new Date().toISOString().slice(0, 10) }) })} className={dark} data-testid="answer-save"><Check className="h-4 w-4" />Save</button></div>}>
    <div className="space-y-4" data-testid="answer-panel">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="What the teacher said">{choices.map(([v, t, sub]) => <button key={v} type="button" role="radio" aria-checked={pick === v} onClick={() => setStage(v)}
        className={`flex min-h-14 items-start gap-3 rounded-2xl p-3 text-left ring-1 transition ${pick === v ? "bg-violet-50 ring-2 ring-violet-500" : "bg-white ring-slate-200 hover:bg-slate-50"}`}>
        <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ${pick === v ? "bg-violet-600 ring-violet-600" : "ring-slate-300"}`}>{pick === v && <Check className="h-3 w-3 text-white" />}</span>
        <span><span className="block text-sm font-bold text-slate-900">{t}</span><span className="block text-xs text-slate-500">{sub}</span></span>
      </button>)}</div>
      {pick === "can" && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label><span className={label}>Deadline</span><input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={field} data-testid="answer-deadline" /></label>
        <label className="sm:col-span-2"><span className={label}>How to get it and give it</span><input value={access} onChange={(e) => setAccess(e.target.value)} placeholder="Paper copy in her mailbox; give it with notes; 45 minutes" className={field} data-testid="answer-access" /></label>
      </div>}
      {pick === "graded" && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label><span className={label}>New grade</span><input value={newGrade} onChange={(e) => setNewGrade(e.target.value)} placeholder="85%" className={field} /></label>
        <label className="sm:col-span-2"><span className={label}>Where to see it</span><input value={access} onChange={(e) => setAccess(e.target.value)} placeholder="Updated in Infinite Campus" className={field} /></label>
      </div>}
      {pick === "turned-in" && <label className="block"><span className={label}>Where it is</span><input value={access} onChange={(e) => setAccess(e.target.value)} placeholder="Turned in on Google Classroom Dec 2" className={field} /></label>}
      <label className="block"><span className={label}>The teacher's notes</span><textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3} placeholder="Only the short-answer part; open notes are fine" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>
    </div>
  </HubModal>;
}

// ─── Planning a pull ────────────────────────────────────────────────────────

function PullPlanner({ items, preset, schedules, events, pulls, today, where: lastWhere, onClose, onSave }: {
  items: RetakeItem[]; preset: string[]; schedules: Workspace["schedules"]; events: HubEvent[]; pulls: Pull[]; today: string; where: string;
  onClose: () => void; onSave: (p: Omit<Pull, "id" | "updated" | "createdAt">, opts: { calendar: boolean; todo: boolean }) => void;
}) {
  const ready = items.filter((i) => i.stage === "can" || preset.includes(i.id));
  const [picked, setPicked] = useState<string[]>(() => (preset.length ? preset : []).filter((id) => ready.some((i) => i.id === id)));
  const chosen = ready.filter((i) => picked.includes(i.id));
  const studs = pullStudents(chosen);
  const until = chosen.map((i) => i.deadline).filter(Boolean).sort()[0];
  const slots = useMemo(() => suggestPulls({ students: studs, courses: chosen.map((i) => i.course), schedules, events, pulls, from: today, nowTime: nowClock(), until, max: 8 }), [picked.join(","), schedules, events, pulls, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [slot, setSlot] = useState<number | "own">(0);
  const [own, setOwn] = useState({ date: today, start: "", end: "", during: "" });
  const [where, setWhere] = useState(lastWhere);
  const [calendar, setCalendar] = useState(true);
  const [todo, setTodo] = useState(true);
  const toggle = (i: RetakeItem) => setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]));
  const blocked = (i: RetakeItem) => !picked.includes(i.id) && studs.length >= MAX_PER_PULL && !studs.includes(i.student);
  const when = slot === "own" || !slots.length ? own : slots[slot as number] ?? own;
  const can = chosen.length > 0 && !!when.date && !!when.start;
  const groups = [...new Set(ready.map((i) => i.student))].sort();
  return <HubModal title="Plan a pull" label="Missing work & retakes" size="lg" onClose={onClose} footer={
    <div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={calendar} onChange={(e) => setCalendar(e.target.checked)} className="h-4 w-4 accent-violet-600" />Add to my calendar</label>
      <label className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} className="h-4 w-4 accent-violet-600" />Add to my to-do list</label>
      <button type="button" disabled={!can} onClick={() => onSave({ date: when.date, start: when.start, end: when.end, during: when.during, where: where.trim(), items: chosen.map((i) => ({ itemId: i.id, outcome: "", note: "" })), notes: "" }, { calendar, todo })} className={`${dark} ml-auto`} data-testid="pull-save"><CalendarPlus className="h-4 w-4" />Schedule the pull</button>
    </div>}>
    <div className="space-y-5" data-testid="pull-planner">
      <section>
        <h4 className="text-sm font-bold text-slate-900">1. What to work on <span className="font-medium text-slate-500">(up to {MAX_PER_PULL} students)</span></h4>
        {!ready.length ? <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Nothing is ready to pull yet. When a teacher says work can be made up, record their answer and it shows here.</p>
          : <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">{groups.map((st) => <div key={st} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><Users className="h-4 w-4 text-slate-400" />{st}</p>
            <ul className="mt-1.5 space-y-1">{ready.filter((i) => i.student === st).map((i) => <li key={i.id}><label className={`flex min-h-10 items-center gap-2.5 rounded-lg px-2 text-sm ${blocked(i) ? "opacity-40" : "hover:bg-slate-50"}`}>
              <input type="checkbox" checked={picked.includes(i.id)} disabled={blocked(i)} onChange={() => toggle(i)} className="h-4 w-4 accent-violet-600" />
              <span className="min-w-0 flex-1"><span className="font-semibold text-slate-900">{i.assignment}</span> <span className="whitespace-nowrap text-slate-500">· {i.course}</span>{i.deadline && <span className="ml-1 whitespace-nowrap text-xs font-semibold text-violet-700">due {shortDay(i.deadline)}</span>}</span>
            </label></li>)}</ul>
          </div>)}</div>}
        {studs.length >= MAX_PER_PULL && <p className="mt-2 text-xs text-slate-500">That's {MAX_PER_PULL} students, the most for one pull.</p>}
      </section>

      <section>
        <h4 className="text-sm font-bold text-slate-900">2. When <span className="font-medium text-slate-500">{studs.length ? `· from ${studs.map(first).join(" and ")}'s schedule${studs.length > 1 ? "s" : ""}${until ? `, by ${shortDay(until)}` : ""}` : ""}</span></h4>
        {!chosen.length ? <p className="mt-2 text-sm text-slate-500">Pick what to work on first.</p> : <>
          {slots.length > 0 ? <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Suggested times">{slots.map((s, n) => <button key={`${s.date}${s.start}`} type="button" role="radio" aria-checked={slot === n} onClick={() => setSlot(n)} data-testid="pull-slot"
            className={`flex items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ${slot === n ? "bg-violet-50 ring-2 ring-violet-500" : "bg-white ring-slate-200 hover:bg-slate-50"}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ${slot === n ? "bg-violet-600 ring-violet-600" : "ring-slate-300"}`}>{slot === n && <Check className="h-3 w-3 text-white" />}</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{slotWords(s)}</span><span className="block truncate text-xs text-slate-500">During {s.during}</span></span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${s.score <= 1 ? "bg-emerald-50 text-emerald-700" : s.score <= 3 ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-800"}`}>{s.note}</span>
          </button>)}</div>
            : <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{schedules.some((s) => studs.some((st) => nameKey(st) === nameKey(s.student))) ? "No open times found by the deadline. Pick your own time below." : `No schedule for ${studs.map(first).join(" or ")} yet. Add it in Student schedules for suggested times, or pick your own below.`}</p>}
          <button type="button" role="radio" aria-checked={slot === "own" || !slots.length} onClick={() => setSlot("own")} className={`mt-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ${slot === "own" || !slots.length ? "bg-violet-50 ring-2 ring-violet-500" : "bg-white ring-slate-200 hover:bg-slate-50"}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ${slot === "own" || !slots.length ? "bg-violet-600 ring-violet-600" : "ring-slate-300"}`}>{(slot === "own" || !slots.length) && <Check className="h-3 w-3 text-white" />}</span>
            <span className="text-sm font-bold text-slate-900">Pick my own time</span>
          </button>
          {(slot === "own" || !slots.length) && <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label><span className={label}>Day</span><input type="date" value={own.date} onChange={(e) => setOwn({ ...own, date: e.target.value })} className={field} /></label>
            <label><span className={label}>Starts</span><input type="time" value={own.start} onChange={(e) => setOwn({ ...own, start: e.target.value })} className={field} data-testid="pull-own-start" /></label>
            <label><span className={label}>Ends</span><input type="time" value={own.end} onChange={(e) => setOwn({ ...own, end: e.target.value })} className={field} /></label>
            <label><span className={label}>During (class)</span><input value={own.during} onChange={(e) => setOwn({ ...own, during: e.target.value })} placeholder="Advisory" className={field} /></label>
          </div>}
        </>}
      </section>

      <section><h4 className="text-sm font-bold text-slate-900">3. Where</h4>
        <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="My room (Rm 206)" className={`${field} mt-2 max-w-sm`} /></section>
    </div>
  </HubModal>;
}

// ─── How the pull went ──────────────────────────────────────────────────────

function OutcomeRecorder({ pull, items, onClose, onSave }: { pull: Pull; items: RetakeItem[]; onClose: () => void; onSave: (p: Pull) => void }) {
  const [rows, setRows] = useState(pull.items);
  const [notes, setNotes] = useState(pull.notes);
  const set = (id: string, c: Partial<Pull["items"][number]>) => setRows((rs) => rs.map((r) => (r.itemId === id ? { ...r, ...c } : r)));
  const done = rows.every((r) => r.outcome);
  return <HubModal title="How did the pull go?" label={slotWords(pull)} size="lg" onClose={onClose} footer={
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-500">{done ? "Anything not submitted goes back to “Can be made up” for another pull." : "Pick how each one went."}</p>
      <div className="flex gap-2"><button type="button" onClick={onClose} className={light}>Cancel</button><button type="button" disabled={!done} onClick={() => onSave({ ...pull, items: rows, notes: notes.trim() })} className={dark} data-testid="outcome-save"><Check className="h-4 w-4" />Save</button></div></div>}>
    <div className="space-y-3" data-testid="outcome-recorder">
      {rows.map((r) => { const i = items.find((x) => x.id === r.itemId); if (!i) return null; return <div key={r.itemId} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
        <p className="text-sm font-bold text-slate-900">{first(i.student)} · {i.assignment} <span className="font-medium text-slate-500">· {i.course}</span></p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label={`How ${i.assignment} went`}>{(Object.keys(OUTCOME_LABEL) as Exclude<PullOutcome, "">[]).map((o) => <button key={o} type="button" role="radio" aria-checked={r.outcome === o} onClick={() => set(r.itemId, { outcome: o })} data-testid={`outcome-${o}`}
          className={`min-h-11 rounded-xl px-2 text-xs font-bold ring-1 ${r.outcome === o ? (o === "submitted" ? "bg-emerald-600 text-white ring-emerald-600" : "bg-slate-900 text-white ring-slate-900") : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>{OUTCOME_LABEL[o]}</button>)}</div>
        <input value={r.note} onChange={(e) => set(r.itemId, { note: e.target.value })} placeholder="What you did (finished part B, read aloud, got 85%…)" className={`${field} mt-2`} />
      </div>; })}
      <label className="block"><span className={label}>Notes for the family email</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Worked hard and stayed focused the whole time." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>
    </div>
  </HubModal>;
}
