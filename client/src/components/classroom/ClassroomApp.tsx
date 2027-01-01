// Arise Classroom, the teacher's side (Dec 3, 2026): a Canvas-style course inside LifeHub, FamilyHub or WorkHub
// (#/pro?app=classroom). Courses, then in each: Home (what needs grading, what's due, announcements), Assignments
// (with rubrics, files and a SpeedGrader), Discussions, Grades (the gradebook, CSV), People (codes, login cards) and
// Settings (groups and weights). Students use arisetodo.com/class with the class code and their own code.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft, Bell, Check, ChevronLeft, ChevronRight, ClipboardList, Download, Eye, EyeOff, GraduationCap, Home, Loader2,
  Lock, MessageSquare, Paperclip, Pencil, Pin, Plus, Printer, RefreshCw, Settings, Table2, Trash2, Unlock, Users, X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  COURSE_COLORS, SUBMISSION_KINDS, courseGrade, gradebookCsv, needsGrading, rubricMax, rubricScore, starterRubric, subOf, workStatus,
  type Assignment, type Course, type Discussion, type FileRef, type Group, type Rubric, type SubmissionKind,
} from "@shared/classPortal";
import { agoText, dueText, teacherApi, type CourseSummary } from "@/lib/classApi";
import { Comments, FileChip, RichText, RubricEditor, RubricTable, StatusPill, initials } from "./parts";
import QuizBuilder from "./QuizBuilder";
import { MathText, useKatexCss } from "@/components/OnlineQuizzes";
import type { ClassQuiz } from "@shared/classPortal";

const BTN = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition disabled:opacity-50";
const PRIMARY = `${BTN} bg-slate-950 text-white hover:bg-slate-800`;
const SECOND = `${BTN} bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50`;
const INPUT = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base";
const CARD = "rounded-[22px] bg-white p-5 ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-22px_rgba(15,23,42,.25)]";
const STUDENT_SITE = "arisetodo.com/class";
const nowIso = () => new Date().toISOString();
const toLocal = (iso: string) => { if (!iso) return ""; const d = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : "");

type Api = ReturnType<typeof teacherApi>;
type Tab = "home" | "assignments" | "discussions" | "grades" | "people" | "settings";
const TABS: { id: Tab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home }, { id: "assignments", label: "Assignments", icon: ClipboardList }, { id: "discussions", label: "Discussions", icon: MessageSquare },
  { id: "grades", label: "Grades", icon: Table2 }, { id: "people", label: "People", icon: Users }, { id: "settings", label: "Settings", icon: Settings },
];

export default function ClassroomApp() {
  const { token } = useAuth();
  const api = useMemo(() => teacherApi(token), [token]);
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(() => { try { return sessionStorage.getItem("arise.classroom.open"); } catch { return null; } });
  const [making, setMaking] = useState(false);
  const [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);
  const load = useCallback(async () => { try { setCourses((await api.list()).courses); setError(""); } catch (e: any) { setError(e.message); } }, [api]);
  useEffect(() => { void load(); }, [load]);
  const open = (id: string | null) => { setOpenId(id); try { id ? sessionStorage.setItem("arise.classroom.open", id) : sessionStorage.removeItem("arise.classroom.open"); } catch { /* fine */ } };

  return <div className="text-slate-900" data-testid="classroom-app">
    {toast && <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[300] flex justify-center px-4" role="status"><p className="max-w-md rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg">{toast}</p></div>}
    {openId ? <CourseView key={openId} api={api} id={openId} say={setToast} onBack={() => { open(null); void load(); }} />
      : <>
        <section className="overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-950 via-violet-900 to-fuchsia-800 p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><GraduationCap size={24} /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[28px] font-semibold tracking-tight">Homeschool Classroom</h2>
              <p className="mt-1 max-w-xl text-sm text-violet-100/80">Assignments with rubrics, turned-in work, grades and discussions. Students sign in at <b className="text-white">{STUDENT_SITE}</b> with the class code and their own code. No email or account needed.</p>
            </div>
            <button type="button" onClick={() => setMaking(true)} className={`${BTN} min-h-11 bg-white text-slate-950 hover:bg-violet-50`} data-testid="classroom-new-course"><Plus size={16} /> New course</button>
          </div>
        </section>
        {error && !courses ? <div className={`${CARD} mt-4 text-center`}><p className="text-sm">{error}</p><button type="button" className={`${SECOND} mt-3`} onClick={() => void load()}>Try again</button></div>
          : !courses ? <p className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Loading your courses…</p>
          : !courses.length ? <div className="mt-4 rounded-[24px] border-2 border-dashed border-slate-200 p-10 text-center">
            <p className="text-lg font-semibold">Make your first course</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">A course is one class: its students, assignments, grades and discussions. Make one for each period or subject.</p>
            <button type="button" onClick={() => setMaking(true)} className={`${PRIMARY} mt-4`}><Plus size={16} /> New course</button>
          </div>
          : <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="classroom-courses">
            {courses.map((c) => <button key={c.id} type="button" onClick={() => open(c.id)} className="group overflow-hidden rounded-[22px] bg-white text-left ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg" data-testid="classroom-course">
              <div className="relative h-24 p-4 text-white" style={{ background: `linear-gradient(135deg, ${c.color}, ${c.color}cc)` }}>
                <p className="truncate text-lg font-semibold">{c.name}</p>
                <p className="truncate text-sm text-white/80">{c.section || " "}</p>
                {c.toGrade > 0 && <span className="absolute right-3 top-3 rounded-full bg-white px-2 py-0.5 text-xs font-bold" style={{ color: c.color }}>{c.toGrade} to grade</span>}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 p-4 text-sm text-slate-600">
                <span><b className="text-slate-900">{c.students}</b> students</span>
                <span><b className="text-slate-900">{c.assignments}</b> assignments</span>
                <span className="w-full truncate text-xs text-slate-500">{c.next ? `Next due: ${c.next.title}, ${dueText(c.next.due, false)}` : "Nothing due soon"}</span>
                <span className="font-mono text-xs text-slate-400">Code {c.code}</span>
              </div>
            </button>)}
          </div>}
      </>}
    {making && <NewCourse onCancel={() => setMaking(false)} onMade={async (b) => { try { const { course } = await api.create(b); setMaking(false); open(course.id); } catch (e: any) { setToast(e.message); } }} />}
  </div>;
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <div className="fixed inset-0 kb-sheet z-[200] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl ${wide ? "sm:max-w-3xl" : "sm:max-w-md"}`}>
      <div className="mb-4 flex items-center gap-2"><h3 className="min-w-0 flex-1 text-lg font-semibold">{title}</h3><button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100" aria-label="Close"><X size={18} /></button></div>
      {children}
    </div>
  </div>;
}

function NewCourse({ onCancel, onMade }: { onCancel: () => void; onMade: (b: { name: string; section: string; color: string }) => void }) {
  const [name, setName] = useState(""); const [section, setSection] = useState(""); const [color, setColor] = useState(COURSE_COLORS[0]);
  return <Modal title="New course" onClose={onCancel}>
    <label className="block text-sm font-semibold">Course name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Science 7" className={`${INPUT} mt-1`} autoFocus data-testid="classroom-course-name" /></label>
    <label className="mt-3 block text-sm font-semibold">Section or period (optional)<input value={section} onChange={(e) => setSection(e.target.value)} placeholder="Period 2" className={`${INPUT} mt-1`} /></label>
    <p className="mt-3 text-sm font-semibold">Color</p>
    <div className="mt-1 flex flex-wrap gap-2">{COURSE_COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c} className={`h-9 w-9 rounded-full ring-offset-2 ${color === c ? "ring-2 ring-slate-900" : ""}`} style={{ background: c }} />)}</div>
    <div className="mt-5 flex justify-end gap-2"><button type="button" className={SECOND} onClick={onCancel}>Cancel</button><button type="button" className={PRIMARY} disabled={!name.trim()} onClick={() => onMade({ name, section, color })} data-testid="classroom-course-make">Make course</button></div>
  </Modal>;
}

// ─── One course ───

function CourseView({ api, id, onBack, say }: { api: Api; id: string; onBack: () => void; say: (t: string) => void }) {
  const [c, setC] = useState<Course | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [grading, setGrading] = useState<string | null>(null);
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  useEffect(() => { api.get(id).then((r) => setC(r.course)).catch((e) => setError(e.message)); }, [api, id]);
  // Refresh now and then, so work turned in shows up.
  useEffect(() => { const t = setInterval(() => { api.get(id).then((r) => setC(r.course)).catch(() => {}); }, 45_000); return () => clearInterval(t); }, [api, id]);
  const run = useCallback(async <M,>(op: Record<string, unknown>, ok?: string): Promise<M | null> => {
    try { const r = await api.op<M>(id, op); setC(r.course); if (ok) say(ok); return r.made; } catch (e: any) { say(e.message); return null; }
  }, [api, id, say]);
  const openFile = useCallback((fid: string) => api.fileBlob(id, fid), [api, id]);

  if (error) return <div className={`${CARD} text-center`}><p>{error}</p><button type="button" className={`${SECOND} mt-3`} onClick={onBack}>Back to courses</button></div>;
  if (!c) return <p className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Opening the course…</p>;
  const now = nowIso();
  const toGrade = c.assignments.map((a) => ({ a, n: c.students.filter((s) => needsGrading(a, c.submissions[a.id]?.[s.id])).length })).filter((x) => x.n > 0);

  if (grading) { const a = c.assignments.find((x) => x.id === grading); if (a) return <SpeedGrader c={c} a={a} run={run} openFile={openFile} onBack={() => setGrading(null)} onEdit={() => { setGrading(null); setEditing(a); }} />; }
  if (editing) return <AssignmentEditor c={c} a={editing === "new" ? null : editing} api={api} say={say} onCancel={() => setEditing(null)}
    onSave={async (asg) => { const made = await run<Assignment>({ op: "saveAssignment", assignment: asg }, asg.published ? "Saved and posted to students." : "Saved as a draft."); if (made) setEditing(null); }}
    onDelete={editing !== "new" ? async () => { if (!confirm("Delete this assignment and everything turned in for it?")) return; await run({ op: "deleteAssignment", assignmentId: editing.id }, "Deleted."); setEditing(null); } : undefined} />;
  const d = thread ? c.discussions.find((x) => x.id === thread) : null;
  if (d) return <Thread c={c} d={d} run={run} onBack={() => setThread(null)} />;

  return <div>
    <div className="overflow-hidden rounded-[26px] text-white" style={{ background: `linear-gradient(135deg, ${c.color}, ${c.color}bb)` }}>
      <div className="flex flex-wrap items-start gap-3 p-5 sm:p-6">
        <button type="button" onClick={onBack} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25" aria-label="All courses"><ArrowLeft size={18} /></button>
        <div className="min-w-0 flex-1"><h2 className="truncate text-2xl font-semibold">{c.name}</h2><p className="text-sm text-white/80">{[c.section, `${c.students.length} students`].filter(Boolean).join(" · ")}</p></div>
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(c.code).then(() => say("Class code copied.")).catch(() => say(`Class code: ${c.code}`)); }} className="rounded-2xl bg-white/15 px-3 py-2 text-left hover:bg-white/25" data-testid="classroom-code">
          <span className="block text-[10px] font-semibold uppercase tracking-widest text-white/70">Class code</span><span className="block font-mono text-lg font-bold tracking-widest">{c.code}</span>
        </button>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3" role="tablist" aria-label="Course">
        {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`classroom-tab-${t.id}`}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition ${tab === t.id ? "bg-white text-slate-950" : "text-white/85 hover:bg-white/15"}`}><t.icon size={15} />{t.label}</button>)}
      </nav>
    </div>

    <div className="mt-4">
      {tab === "home" && <HomeTab c={c} run={run} toGrade={toGrade} onGrade={setGrading} onNew={() => setEditing("new")} now={now} />}
      {tab === "assignments" && <AssignmentsTab c={c} run={run} onGrade={setGrading} onEdit={setEditing} now={now} />}
      {tab === "discussions" && <DiscussionsTab c={c} run={run} onOpen={setThread} />}
      {tab === "grades" && <GradesTab c={c} run={run} now={now} onGrade={setGrading} />}
      {tab === "people" && <PeopleTab c={c} run={run} say={say} />}
      {tab === "settings" && <SettingsTab c={c} run={run} onDeleted={async () => { if (!confirm(`Delete ${c.name}? Its assignments, grades, discussions and student codes are gone for good.`)) return; try { await api.remove(c.id); say("Course deleted."); onBack(); } catch (e: any) { say(e.message); } }} />}
    </div>
  </div>;
}

type Run = <M = unknown>(op: Record<string, unknown>, ok?: string) => Promise<M | null>;

function HomeTab({ c, run, toGrade, onGrade, onNew, now }: { c: Course; run: Run; toGrade: { a: Assignment; n: number }[]; onGrade: (id: string) => void; onNew: () => void; now: string }) {
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [pinned, setPinned] = useState(false);
  const soon = c.assignments.filter((a) => a.published && a.due && a.due >= now).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const posts = [...c.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));
  return <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
    <div className="space-y-4">
      <div className={CARD}>
        <p className="flex items-center gap-2 font-semibold"><Bell size={16} className="text-violet-600" /> Post an announcement</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className={`${INPUT} mt-3`} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share something with the class…" rows={3} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" />
        <div className="mt-2 flex items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to the top</label><span className="flex-1" />
          <button type="button" className={PRIMARY} disabled={!title.trim() && !body.trim()} onClick={async () => { if (await run({ op: "announce", title, body, pinned }, "Posted.") !== null) { setTitle(""); setBody(""); setPinned(false); } }} data-testid="classroom-announce">Post</button></div>
      </div>
      {posts.map((n) => <article key={n.id} className={CARD}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1"><p className="font-semibold">{n.pinned && <Pin size={13} className="-mt-0.5 mr-1 inline text-violet-600" />}{n.title}</p><p className="text-xs text-slate-400">{agoText(n.at)}</p></div>
          <button type="button" onClick={() => run({ op: "editAnnouncement", announcementId: n.id, pinned: !n.pinned })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={n.pinned ? "Unpin" : "Pin"}><Pin size={15} /></button>
          <button type="button" onClick={() => { if (confirm("Delete this announcement?")) void run({ op: "deleteAnnouncement", announcementId: n.id }); }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete"><Trash2 size={15} /></button>
        </div>
        {n.body && <RichText text={n.body} className="mt-2 text-sm text-slate-700" />}
      </article>)}
    </div>
    <aside className="space-y-4">
      <div className={CARD}>
        <p className="font-semibold">To grade</p>
        {toGrade.length ? <ul className="mt-2 space-y-1">{toGrade.map(({ a, n }) => <li key={a.id}><button type="button" onClick={() => onGrade(a.id)} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50"><span className="min-w-0 flex-1 truncate font-medium">{a.title}</span><span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">{n}</span></button></li>)}</ul>
          : <p className="mt-1 text-sm text-slate-500">All caught up.</p>}
      </div>
      <div className={CARD}>
        <div className="flex items-center"><p className="flex-1 font-semibold">Coming up</p><button type="button" onClick={onNew} className="text-sm font-semibold text-violet-700">+ Assignment</button></div>
        {soon.length ? <ul className="mt-2 space-y-2">{soon.map((a) => <li key={a.id} className="text-sm"><p className="truncate font-medium">{a.title}</p><p className="text-xs text-slate-500">{dueText(a.due)}</p></li>)}</ul> : <p className="mt-1 text-sm text-slate-500">Nothing due soon.</p>}
      </div>
    </aside>
  </div>;
}

function AssignmentsTab({ c, run, onGrade, onEdit, now }: { c: Course; run: Run; onGrade: (id: string) => void; onEdit: (a: Assignment | "new") => void; now: string }) {
  return <div className="space-y-4">
    <div className="flex justify-end"><button type="button" className={PRIMARY} onClick={() => onEdit("new")} data-testid="classroom-new-assignment"><Plus size={16} /> New assignment</button></div>
    {c.groups.map((g) => {
      const list = c.assignments.filter((a) => a.groupId === g.id).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
      return <section key={g.id} className={CARD}>
        <p className="flex items-center gap-2 font-semibold">{g.name}{c.weighted && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{g.weight}% of grade</span>}</p>
        {list.length ? <ul className="mt-2 divide-y divide-slate-100">{list.map((a) => {
          const turned = c.students.filter((s) => c.submissions[a.id]?.[s.id]?.submittedAt).length;
          const waiting = c.students.filter((s) => needsGrading(a, c.submissions[a.id]?.[s.id])).length;
          return <li key={a.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="classroom-assignment">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.published ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-400"}`}><ClipboardList size={18} /></span>
            <button type="button" onClick={() => onGrade(a.id)} className="min-w-0 flex-1 text-left">
              <p className="truncate font-semibold">{a.title}{!a.published && <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">Draft</span>}</p>
              <p className="text-xs text-slate-500">{a.due ? `Due ${dueText(a.due)}` : "No due date"} · {a.points} pts{a.quiz ? ` · quiz, ${a.quiz.questions.length} questions` : a.rubric ? " · rubric" : ""} · {turned}/{c.students.length} turned in</p>
            </button>
            {waiting > 0 && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">{waiting} to grade</span>}
            <button type="button" onClick={() => run({ op: "saveAssignment", assignment: { id: a.id, published: !a.published } }, a.published ? "Hidden from students." : "Posted to students.")} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={a.published ? "Unpublish" : "Publish"} title={a.published ? "Posted. Tap to hide it." : "Draft. Tap to post it."}>{a.published ? <Eye size={16} /> : <EyeOff size={16} />}</button>
            <button type="button" onClick={() => onEdit(a)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Edit"><Pencil size={16} /></button>
          </li>;
        })}</ul> : <p className="mt-1 text-sm text-slate-500">No assignments in {g.name} yet.</p>}
      </section>;
    })}
  </div>;
}

function AssignmentEditor({ c, a, api, say, onSave, onCancel, onDelete }: { c: Course; a: Assignment | null; api: Api; say: (t: string) => void; onSave: (a: Partial<Assignment> & { id?: string }) => void; onCancel: () => void; onDelete?: () => void }) {
  const [title, setTitle] = useState(a?.title ?? "");
  const [instructions, setInstructions] = useState(a?.instructions ?? "");
  const [groupId, setGroupId] = useState(a?.groupId ?? c.groups[0]?.id ?? "");
  const [points, setPoints] = useState(String(a?.points ?? 10));
  const [due, setDue] = useState(toLocal(a?.due ?? ""));
  const [kinds, setKinds] = useState<SubmissionKind[]>(a?.kinds ?? ["text", "file"]);
  const [allowLate, setAllowLate] = useState(a?.allowLate ?? true);
  const [rubric, setRubric] = useState<Rubric | null>(a?.rubric ?? null);
  const [files, setFiles] = useState<FileRef[]>(a?.attachments ?? []);
  const [uploading, setUploading] = useState(false);
  const [quiz, setQuiz] = useState<ClassQuiz>(a?.quiz ?? { questions: [], shuffle: false, minutes: 0, attempts: 1, showAnswers: "after" });
  const isQuiz = kinds.includes("quiz");
  const body = (published: boolean) => ({ ...(a ? { id: a.id } : {}), title, instructions, groupId, points: Number(points) || 0, due: fromLocal(due), kinds, allowLate, rubric: isQuiz ? null : rubric, attachments: files, published, ...(isQuiz ? { quiz } : {}) });
  // A quiz or on paper stands alone; the others go together.
  const toggle = (k: SubmissionKind) => setKinds((ks) => (k === "paper" || k === "quiz" ? [k] : ks.includes(k) ? ks.filter((x) => x !== k) : [...ks.filter((x) => x !== "paper" && x !== "quiz"), k]));
  return <div className="space-y-4">
    <div className="flex items-center gap-2"><button type="button" onClick={onCancel} className={`${SECOND} px-3`} aria-label="Back"><ArrowLeft size={16} /></button><h2 className="flex-1 text-xl font-semibold">{a ? "Edit assignment" : "New assignment"}</h2>{onDelete && <button type="button" onClick={onDelete} className={`${SECOND} text-rose-600`}><Trash2 size={15} /> Delete</button>}</div>
    <div className={CARD}>
      <label className="block text-sm font-semibold">Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Lab report: plant growth" className={`${INPUT} mt-1`} data-testid="classroom-asg-title" /></label>
      <label className="mt-3 block text-sm font-semibold">Instructions<textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={7} placeholder="What to do, what to turn in, links…" className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-base" /></label>
      <div className="mt-3 flex flex-wrap gap-2">
        {files.map((f) => <FileChip key={f.id} file={f} open={(fid) => api.fileBlob(c.id, fid)} onRemove={() => setFiles((x) => x.filter((y) => y.id !== f.id))} />)}
        <label className={`${SECOND} cursor-pointer`}>{uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />} Attach a file
          <input type="file" hidden multiple onChange={async (e) => { const list = Array.from(e.target.files || []); e.target.value = ""; setUploading(true); for (const f of list) { try { const { file } = await api.upload(c.id, f); setFiles((x) => [...x, file].slice(0, 6)); } catch (err: any) { say(err.message); } } setUploading(false); }} /></label>
      </div>
    </div>
    <div className={`${CARD} grid gap-3 sm:grid-cols-3`}>
      <label className="block text-sm font-semibold">Points<input type="number" min={0} value={points} onChange={(e) => setPoints(e.target.value)} className={`${INPUT} mt-1`} /></label>
      <label className="block text-sm font-semibold">Due<input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={`${INPUT} mt-1`} /></label>
      <label className="block text-sm font-semibold">Group<select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={`${INPUT} mt-1`}>{c.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="sm:col-span-3">
        <p className="text-sm font-semibold">How students turn it in</p>
        <div className="mt-1 grid gap-2 sm:grid-cols-5">{SUBMISSION_KINDS.map((k) => <button key={k.id} type="button" aria-pressed={kinds.includes(k.id)} onClick={() => toggle(k.id)} className={`rounded-xl p-3 text-left text-sm ring-1 ${kinds.includes(k.id) ? "bg-violet-50 ring-violet-400" : "bg-white ring-slate-200"}`}><span className="flex items-center gap-1.5 font-semibold">{kinds.includes(k.id) && <Check size={14} className="text-violet-700" />}{k.label}</span><span className="text-xs text-slate-500">{k.blurb}</span></button>)}</div>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" checked={allowLate} onChange={(e) => setAllowLate(e.target.checked)} /> Take late work (marked late)</label>
    </div>
    {isQuiz && <div className={CARD}><p className="mb-3 font-semibold">Quiz questions</p><QuizBuilder value={quiz} onChange={setQuiz} points={Number(points) || 0} /></div>}
    {!isQuiz && <div className={CARD}>
      <div className="flex flex-wrap items-center gap-2"><p className="flex-1 font-semibold">Rubric</p>
        {!rubric && <button type="button" className={SECOND} onClick={() => setRubric(starterRubric(["Content", "Organization", "Conventions"], Math.max(1, Math.round((Number(points) || 12) / 3))))}>Start from a 3-part rubric</button>}
        {rubric && rubricMax(rubric) !== Number(points) && <button type="button" className={SECOND} onClick={() => setPoints(String(rubricMax(rubric)))}>Use the rubric total ({rubricMax(rubric)}) as points</button>}
      </div>
      <p className="mb-3 mt-0.5 text-sm text-slate-500">Students see it before they start. In the SpeedGrader, tap a rating in each row and the score adds itself up.</p>
      <RubricEditor value={rubric} onChange={setRubric} />
    </div>}
    <div className="flex flex-wrap justify-end gap-2 pb-6">
      <button type="button" className={SECOND} onClick={onCancel}>Cancel</button>
      <button type="button" className={SECOND} disabled={!title.trim()} onClick={() => onSave(body(false))}>Save as draft</button>
      <button type="button" className={PRIMARY} disabled={!title.trim()} onClick={() => onSave(body(true))} data-testid="classroom-asg-publish">{a?.published ? "Save" : "Save and post"}</button>
    </div>
  </div>;
}

function SpeedGrader({ c, a, run, openFile, onBack, onEdit }: { c: Course; a: Assignment; run: Run; openFile: (fid: string) => Promise<Blob>; onBack: () => void; onEdit: () => void }) {
  const now = nowIso();
  const order = useMemo(() => [...c.students].sort((x, y) => Number(needsGrading(a, c.submissions[a.id]?.[y.id])) - Number(needsGrading(a, c.submissions[a.id]?.[x.id])) || x.name.localeCompare(y.name)), [c.students.length, a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sid, setSid] = useState(order[0]?.id ?? "");
  const s = c.students.find((x) => x.id === sid);
  const sub = s ? subOf(c, a.id, s.id) : null;
  const [score, setScore] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setScore(sub?.score === null || sub?.score === undefined ? "" : String(sub.score)); setChosen(sub?.rubric ?? {}); setNote(""); }, [sid, sub?.gradedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const i = order.findIndex((x) => x.id === sid);
  const go = (d: number) => { const n = order[(i + d + order.length) % order.length]; if (n) setSid(n.id); };
  const save = async (extra: Record<string, unknown> = {}, next = false) => {
    if (!s) return; setBusy(true);
    const made = await run({ op: "grade", assignmentId: a.id, studentId: s.id, ...(a.rubric ? { rubric: chosen } : {}), score: score === "" ? null : Number(score), comment: note, ...extra }, "Saved.");
    setBusy(false);
    if (made !== null && next) go(1);
  };
  if (!c.students.length) return <div className={CARD}><button type="button" onClick={onBack} className={SECOND}><ArrowLeft size={16} /> Back</button><p className="mt-4">Add students on the People tab first.</p></div>;
  return <div data-testid="speedgrader">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onBack} className={`${SECOND} px-3`} aria-label="Back"><ArrowLeft size={16} /></button>
      <div className="min-w-0 flex-1"><h2 className="truncate text-xl font-semibold">{a.title}</h2><p className="text-sm text-slate-500">{a.due ? `Due ${dueText(a.due)}` : "No due date"} · {a.points} pts</p></div>
      <button type="button" onClick={onEdit} className={SECOND}><Pencil size={15} /> Edit</button>
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className={`${CARD} p-2 lg:max-h-[75vh] lg:overflow-y-auto`}>
        <ul>{order.map((st) => { const sb = c.submissions[a.id]?.[st.id]; const w = workStatus(a, sb, now); return <li key={st.id}><button type="button" onClick={() => setSid(st.id)} className={`flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm ${st.id === sid ? "bg-violet-50" : "hover:bg-slate-50"}`}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-700">{initials(st.name)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{st.name}</span>
          {w === "graded" ? <span className="text-xs font-bold tabular-nums">{sb!.score}</span> : <StatusPill status={w} />}
        </button></li>; })}</ul>
      </aside>
      {s && sub && <section className="space-y-4">
        <div className={CARD}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => go(-1)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Previous student"><ChevronLeft size={18} /></button>
            <p className="min-w-0 flex-1 truncate text-lg font-semibold">{s.name}</p>
            <StatusPill status={workStatus(a, sub, now)} />
            <button type="button" onClick={() => go(1)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Next student"><ChevronRight size={18} /></button>
          </div>
          {a.quiz && sub.quiz && (sub.submittedAt || sub.score !== null) ? <QuizAnswers a={a} sub={sub} onMark={(qid, mark) => run({ op: "markQuiz", assignmentId: a.id, studentId: s.id, questionId: qid, mark })} />
          : sub.submittedAt ? <div className="mt-3 space-y-3">
            <p className="text-xs text-slate-500">Turned in {new Date(sub.submittedAt).toLocaleString()}{sub.attempts > 1 ? ` · try ${sub.attempts}` : ""}</p>
            {sub.text && <RichText text={sub.text} className="rounded-2xl bg-slate-50 p-4 text-[15px] leading-7 text-slate-800" />}
            {sub.link && <a href={sub.link} target="_blank" rel="noreferrer noopener" className="block truncate rounded-xl bg-slate-50 px-3 py-2 text-sm font-medium text-violet-700 underline">{sub.link}</a>}
            {sub.files.length > 0 && <div className="flex flex-wrap gap-2">{sub.files.map((f) => <FileChip key={f.id} file={f} open={openFile} />)}</div>}
          </div> : <p className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">{a.kinds.every((k) => k === "paper") ? "Turned in on paper or in class. Grade it here." : a.quiz && sub.quiz?.startedAt ? "Taking the quiz now." : "Nothing turned in yet."}</p>}
        </div>
        {a.rubric && <div className={CARD}><p className="mb-2 font-semibold">Rubric</p><RubricTable rubric={a.rubric} chosen={chosen} onPick={(cid, rid) => { const next = { ...chosen, [cid]: chosen[cid] === rid ? "" : rid }; setChosen(next); const sc = rubricScore(a.rubric, next); if (sc !== null) setScore(String(sc)); }} /></div>}
        <div className={CARD}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold">Score<div className="mt-1 flex items-center gap-1"><input type="number" min={0} step="any" value={score} onChange={(e) => setScore(e.target.value)} className="min-h-11 w-24 rounded-xl border border-slate-300 px-3 text-lg font-bold" data-testid="speedgrader-score" /><span className="text-slate-500">/ {a.points}</span></div></label>
            <span className="flex-1" />
            <button type="button" className={SECOND} onClick={() => save({ excused: !sub.excused })}>{sub.excused ? "Un-excuse" : "Excuse"}</button>
            <button type="button" className={SECOND} onClick={() => save({ missing: sub.missing ? null : true })}>{sub.missing ? "Not missing" : "Mark missing"}</button>
          </div>
          <Comments comments={sub.comments} />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Feedback for the student (optional)" className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-base" />
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" className={SECOND} disabled={busy} onClick={() => save()}>Save</button>
            <button type="button" className={PRIMARY} disabled={busy} onClick={() => save({}, true)} data-testid="speedgrader-save-next">{busy && <Loader2 size={15} className="animate-spin" />} Save and next</button>
          </div>
        </div>
      </section>}
    </div>
  </div>;
}

/** A student's quiz, question by question: what they answered, right or wrong, the right answer. A written answer the
 *  quiz couldn't check waits for a Right or Wrong here; any mark can be changed. */
function QuizAnswers({ a, sub, onMark }: { a: Assignment; sub: ReturnType<typeof subOf>; onMark: (questionId: string, mark: 0 | 1) => void }) {
  useKatexCss();
  const marks = sub.quiz?.marks ?? {};
  const right = a.quiz!.questions.filter((q) => marks[q.id] === 1).length;
  const waiting = a.quiz!.questions.filter((q) => marks[q.id] === null).length;
  return <div className="mt-3 space-y-2" data-testid="quiz-answers">
    <p className="text-sm text-slate-500">{right} of {a.quiz!.questions.length} right{waiting ? ` · ${waiting} written ${waiting === 1 ? "answer waits" : "answers wait"} for you` : ""}{sub.quiz!.tries > 1 ? ` · try ${sub.quiz!.tries}` : ""}{sub.submittedAt ? ` · turned in ${new Date(sub.submittedAt).toLocaleString()}` : ""}</p>
    {a.quiz!.questions.map((q, i) => {
      const m = marks[q.id];
      return <div key={q.id} className={`rounded-2xl p-3 ring-1 ${m === 1 ? "bg-emerald-50/60 ring-emerald-200" : m === 0 ? "bg-rose-50/60 ring-rose-200" : "bg-amber-50 ring-amber-300"}`}>
        <p className="text-sm font-semibold text-slate-900">{i + 1}. <MathText text={q.prompt} /></p>
        <p className="mt-1 text-sm"><span className="text-slate-500">Answered:</span> <b><MathText text={sub.quiz!.answers[q.id] || "(blank)"} /></b></p>
        {m !== 1 && q.answer && <p className="text-sm text-slate-600"><span className="text-slate-500">Right answer:</span> <MathText text={q.answer} /></p>}
        <div className="mt-2 flex gap-1.5">
          <button type="button" onClick={() => onMark(q.id, 1)} aria-pressed={m === 1} className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${m === 1 ? "bg-emerald-600 text-white" : "bg-white ring-1 ring-slate-200"}`}><Check size={12} /> Right</button>
          <button type="button" onClick={() => onMark(q.id, 0)} aria-pressed={m === 0} className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${m === 0 ? "bg-rose-600 text-white" : "bg-white ring-1 ring-slate-200"}`}><X size={12} /> Wrong</button>
        </div>
      </div>;
    })}
  </div>;
}

function DiscussionsTab({ c, run, onOpen }: { c: Course; run: Run; onOpen: (id: string) => void }) {
  const [making, setMaking] = useState(false);
  const [title, setTitle] = useState(""); const [prompt, setPrompt] = useState(""); const [first, setFirst] = useState(true);
  return <div className="space-y-4">
    <div className="flex justify-end"><button type="button" className={PRIMARY} onClick={() => setMaking(true)} data-testid="classroom-new-discussion"><Plus size={16} /> New discussion</button></div>
    {c.discussions.length ? <div className={`${CARD} p-2`}><ul className="divide-y divide-slate-100">{[...c.discussions].reverse().map((d) => {
      const voices = new Set(d.posts.filter((p) => p.author !== "teacher").map((p) => p.author)).size;
      return <li key={d.id}><button type="button" onClick={() => onOpen(d.id)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-slate-50">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-50 text-fuchsia-700"><MessageSquare size={18} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{d.title}{d.locked && <Lock size={13} className="ml-1.5 inline text-slate-400" />}</span><span className="block text-xs text-slate-500">{d.posts.length} posts · {voices}/{c.students.length} students posted</span></span>
      </button></li>;
    })}</ul></div> : <div className="rounded-[22px] border-2 border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">Ask a question and let the class talk it through.</div>}
    {making && <Modal title="New discussion" onClose={() => setMaking(false)}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className={INPUT} autoFocus />
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="The question or prompt" rows={4} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" />
      <label className="mt-2 flex items-start gap-2 text-sm"><input type="checkbox" checked={first} onChange={(e) => setFirst(e.target.checked)} className="mt-1" /> <span>Students post before they see others' posts</span></label>
      <div className="mt-4 flex justify-end gap-2"><button type="button" className={SECOND} onClick={() => setMaking(false)}>Cancel</button><button type="button" className={PRIMARY} disabled={!title.trim()} onClick={async () => { const d = await run<Discussion>({ op: "saveDiscussion", title, prompt, mustPostFirst: first }, "Discussion posted."); if (d) { setMaking(false); setTitle(""); setPrompt(""); onOpen(d.id); } }}>Post</button></div>
    </Modal>}
  </div>;
}

function Thread({ c, d, run, onBack }: { c: Course; d: Discussion; run: Run; onBack: () => void }) {
  const [reply, setReply] = useState<{ parent: string; body: string }>({ parent: "", body: "" });
  const top = d.posts.filter((p) => !p.parent);
  const kids = (id: string) => d.posts.filter((p) => p.parent === id);
  const send = async () => { if (await run({ op: "post", discussionId: d.id, body: reply.body, parent: reply.parent }) !== null) setReply({ parent: "", body: "" }); };
  // A function, not a component, so the reply box keeps its focus while typing.
  const post = (p: Discussion["posts"][number], depth: number): ReactNode => <div key={p.id} className={depth ? "ml-5 border-l-2 border-slate-100 pl-4" : ""}>
    <div className="py-3">
      <div className="flex items-center gap-2"><span className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold ${p.author === "teacher" ? "bg-violet-600 text-white" : "bg-slate-200 text-slate-700"}`}>{initials(p.name)}</span>
        <p className="min-w-0 flex-1 text-sm"><b>{p.name}</b>{p.author === "teacher" && <span className="ml-1.5 rounded bg-violet-100 px-1 text-[10px] font-bold text-violet-700">TEACHER</span>} <span className="text-xs text-slate-400">· {agoText(p.at)}</span></p>
        <button type="button" onClick={() => setReply({ parent: p.id, body: "" })} className="text-xs font-semibold text-violet-700">Reply</button>
        <button type="button" onClick={() => { if (confirm("Delete this post and its replies?")) void run({ op: "deletePost", discussionId: d.id, postId: p.id }); }} className="text-slate-300 hover:text-rose-500" aria-label="Delete post"><Trash2 size={14} /></button></div>
      <RichText text={p.body} className="ml-10 mt-1 text-sm text-slate-800" />
      {reply.parent === p.id && <div className="ml-10 mt-2 flex gap-2"><input value={reply.body} onChange={(e) => setReply({ parent: p.id, body: e.target.value })} placeholder={`Reply to ${p.name}`} className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm" autoFocus /><button type="button" className={PRIMARY} disabled={!reply.body.trim()} onClick={send}>Reply</button></div>}
    </div>
    {kids(p.id).map((k) => post(k, depth + 1))}
  </div>;
  return <div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onBack} className={`${SECOND} px-3`} aria-label="Back"><ArrowLeft size={16} /></button>
      <h2 className="min-w-0 flex-1 truncate text-xl font-semibold">{d.title}</h2>
      <button type="button" className={SECOND} onClick={() => run({ op: "saveDiscussion", discussionId: d.id, locked: !d.locked }, d.locked ? "Open for posts." : "Closed for posts.")}>{d.locked ? <Unlock size={15} /> : <Lock size={15} />}{d.locked ? "Reopen" : "Close"}</button>
      <button type="button" className={`${SECOND} text-rose-600`} onClick={async () => { if (confirm("Delete this discussion?")) { await run({ op: "deleteDiscussion", discussionId: d.id }, "Deleted."); onBack(); } }}><Trash2 size={15} /></button>
    </div>
    <div className={`${CARD} mt-4`}>
      {d.prompt && <RichText text={d.prompt} className="rounded-2xl bg-fuchsia-50/60 p-4 text-[15px] text-slate-800" />}
      <p className="mt-2 text-xs text-slate-500">{d.mustPostFirst ? "Students post before they see others' posts." : "Students see every post."} {new Set(d.posts.filter((p) => p.author !== "teacher").map((p) => p.author)).size} of {c.students.length} students have posted.</p>
      <div className="mt-2 divide-y divide-slate-100">{top.map((p) => post(p, 0))}</div>
      <div className="mt-3 flex gap-2"><textarea value={reply.parent ? "" : reply.body} onChange={(e) => setReply({ parent: "", body: e.target.value })} rows={2} placeholder="Post to the discussion" className="min-w-0 flex-1 rounded-xl border border-slate-300 p-3 text-base" /><button type="button" className={`${PRIMARY} self-end`} disabled={!!reply.parent || !reply.body.trim()} onClick={send}>Post</button></div>
    </div>
  </div>;
}

function GradesTab({ c, run, now, onGrade }: { c: Course; run: Run; now: string; onGrade: (id: string) => void }) {
  const cols = c.assignments.filter((a) => a.published).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const [cell, setCell] = useState<{ aid: string; sid: string; v: string } | null>(null);
  const exportCsv = () => { const blob = new Blob([gradebookCsv(c, now)], { type: "text/csv" }); const u = URL.createObjectURL(blob); const el = document.createElement("a"); el.href = u; el.download = `${c.name} grades.csv`; el.click(); setTimeout(() => URL.revokeObjectURL(u), 30_000); };
  const tone = (st: string) => st === "missing" ? "bg-rose-50 text-rose-700" : st === "late" ? "bg-amber-50 text-amber-700" : st === "submitted" ? "bg-sky-50 text-sky-700" : st === "excused" ? "text-slate-400" : "";
  return <div className={`${CARD} p-0`}>
    <div className="flex flex-wrap items-center gap-2 p-4"><p className="flex-1 font-semibold">Gradebook</p><span className="text-xs text-slate-500">{c.missingZero ? "Missing counts as 0" : "Missing doesn't count yet"} · {c.weighted ? "weighted by group" : "by total points"}</span><button type="button" className={SECOND} onClick={exportCsv}><Download size={15} /> CSV</button></div>
    {!c.students.length ? <p className="px-4 pb-6 text-sm text-slate-500">Add students on the People tab.</p> : <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" data-testid="gradebook">
        <thead><tr className="border-y border-slate-200 bg-slate-50 text-left">
          <th className="sticky left-0 z-10 min-w-[160px] bg-slate-50 px-4 py-2 font-semibold">Student</th>
          <th className="px-3 py-2 text-right font-semibold">Total</th>
          {cols.map((a) => <th key={a.id} className="min-w-[96px] px-3 py-2 font-semibold"><button type="button" onClick={() => onGrade(a.id)} className="block max-w-[140px] truncate text-left hover:text-violet-700" title={a.title}>{a.title}</button><span className="text-xs font-normal text-slate-400">/{a.points}</span></th>)}
        </tr></thead>
        <tbody>{c.students.map((s) => {
          const g = courseGrade(c, s.id, now);
          return <tr key={s.id} className="border-b border-slate-100">
            <td className="sticky left-0 z-10 bg-white px-4 py-2 font-medium">{s.name}</td>
            <td className="px-3 py-2 text-right font-semibold tabular-nums">{g.percent === null ? "–" : `${g.percent}%`} <span className="text-slate-400">{g.letter}</span></td>
            {cols.map((a) => {
              const sb = c.submissions[a.id]?.[s.id]; const st = workStatus(a, sb, now);
              const on = cell?.aid === a.id && cell.sid === s.id;
              return <td key={a.id} className={`px-1 py-1 text-center tabular-nums ${tone(st)}`}>
                {on ? <input autoFocus type="number" min={0} step="any" value={cell.v} onChange={(e) => setCell({ ...cell, v: e.target.value })}
                  onBlur={() => { const v = cell.v; setCell(null); if (v !== (sb?.score ?? "").toString()) void run({ op: "grade", assignmentId: a.id, studentId: s.id, score: v === "" ? null : Number(v) }); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setCell(null); }} className="h-9 w-16 rounded-lg border border-violet-400 px-1 text-center" />
                  : <button type="button" onClick={() => setCell({ aid: a.id, sid: s.id, v: sb?.score === null || sb?.score === undefined ? "" : String(sb.score) })} className="h-9 w-full rounded-lg hover:bg-violet-50" title={st}>
                    {st === "graded" ? sb!.score : st === "excused" ? "EX" : st === "missing" ? "Missing" : st === "late" ? "Late" : st === "submitted" ? "In" : "–"}</button>}
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </div>;
}

function PeopleTab({ c, run, say }: { c: Course; run: Run; say: (t: string) => void }) {
  const [names, setNames] = useState("");
  const printCards = () => {
    const w = window.open("", "_blank"); if (!w) return say("Allow pop-ups to print the cards.");
    const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
    w.document.write(`<!doctype html><title>${esc(c.name)} sign-in cards</title><style>body{font-family:system-ui,sans-serif;margin:24px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.c{border:2px dashed #94a3b8;border-radius:14px;padding:14px;break-inside:avoid}.n{font-weight:700;font-size:16px}.s{color:#475569;font-size:12px;margin-top:6px}.k{font:700 20px/1.2 ui-monospace,monospace;letter-spacing:3px;margin-top:2px}</style><div class="g">${c.students.map((s) => `<div class="c"><div class="n">${esc(s.name)}</div><div class="s">${esc(c.name)} · go to ${STUDENT_SITE}</div><div class="s">Class code</div><div class="k">${c.code}</div><div class="s">Your code</div><div class="k">${s.code}</div></div>`).join("")}</div><script>print()</script>`);
    w.document.close();
  };
  return <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-2"><p className="flex-1 font-semibold">{c.students.length} students</p>{c.students.length > 0 && <button type="button" className={SECOND} onClick={printCards} data-testid="classroom-print-cards"><Printer size={15} /> Print sign-in cards</button>}</div>
      <ul className="mt-2 divide-y divide-slate-100">{c.students.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5" data-testid="classroom-student">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">{initials(s.name)}</span>
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block text-xs text-slate-500">{s.lastSeen ? `Last signed in ${agoText(s.lastSeen)}` : "Hasn't signed in yet"}</span></span>
        <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-sm font-bold tracking-widest">{s.code}</span>
        <button type="button" onClick={() => { const n = prompt("Name", s.name); if (n && n.trim() !== s.name) void run({ op: "renameStudent", studentId: s.id, name: n }); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={`Rename ${s.name}`}><Pencil size={15} /></button>
        <button type="button" onClick={() => { if (confirm(`Give ${s.name} a new code? The old one stops working.`)) void run({ op: "newStudentCode", studentId: s.id }, "New code made."); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label={`New code for ${s.name}`}><RefreshCw size={15} /></button>
        <button type="button" onClick={() => { if (confirm(`Remove ${s.name} and their work from this course?`)) void run({ op: "removeStudent", studentId: s.id }, "Removed."); }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove ${s.name}`}><Trash2 size={15} /></button>
      </li>)}</ul>
      {!c.students.length && <p className="mt-1 text-sm text-slate-500">Add your students. Each gets their own sign-in code.</p>}
    </section>
    <aside className="space-y-4">
      <div className={CARD}>
        <p className="font-semibold">Add students</p>
        <textarea value={names} onChange={(e) => setNames(e.target.value)} rows={6} placeholder={"One name a line\nAna Diaz\nBo Lee"} className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" data-testid="classroom-add-names" />
        <button type="button" className={`${PRIMARY} mt-2 w-full`} disabled={!names.trim()} onClick={async () => { const made = await run<unknown[]>({ op: "addStudents", names }); if (made) { say(`${made.length} added.`); setNames(""); } }} data-testid="classroom-add-students"><Plus size={15} /> Add</button>
      </div>
      <div className={CARD}>
        <p className="font-semibold">How students sign in</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600"><li>Go to <b>{STUDENT_SITE}</b></li><li>Type the class code <b className="font-mono">{c.code}</b></li><li>Type their own code (on their card)</li></ol>
        <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={c.selfJoin} onChange={(e) => run({ op: "settings", selfJoin: e.target.checked }, e.target.checked ? "Students can join with the class code and their name." : "Only students you add can sign in.")} className="mt-1" /><span>Let students join with just the class code and their name (they get their own code then)</span></label>
      </div>
    </aside>
  </div>;
}

function SettingsTab({ c, run, onDeleted }: { c: Course; run: Run; onDeleted: () => void }) {
  const [name, setName] = useState(c.name); const [section, setSection] = useState(c.section);
  const [groups, setGroups] = useState<Group[]>(c.groups);
  const total = groups.reduce((n, g) => n + (Number(g.weight) || 0), 0);
  return <div className="grid gap-4 lg:grid-cols-2">
    <section className={CARD}>
      <p className="font-semibold">Course</p>
      <label className="mt-3 block text-sm font-semibold">Name<input value={name} onChange={(e) => setName(e.target.value)} className={`${INPUT} mt-1`} /></label>
      <label className="mt-3 block text-sm font-semibold">Section<input value={section} onChange={(e) => setSection(e.target.value)} className={`${INPUT} mt-1`} /></label>
      <div className="mt-3 flex flex-wrap gap-2">{COURSE_COLORS.map((col) => <button key={col} type="button" onClick={() => run({ op: "settings", color: col })} aria-label={`Color ${col}`} aria-pressed={c.color === col} className={`h-9 w-9 rounded-full ring-offset-2 ${c.color === col ? "ring-2 ring-slate-900" : ""}`} style={{ background: col }} />)}</div>
      <button type="button" className={`${PRIMARY} mt-4`} onClick={() => run({ op: "settings", name, section }, "Saved.")}>Save</button>
      <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" checked={c.missingZero} onChange={(e) => run({ op: "settings", missingZero: e.target.checked }, "Saved.")} className="mt-1" /><span><b>Missing work counts as zero</b><br /><span className="text-slate-500">Past due and never turned in. Off: it shows as missing but doesn't count until you grade it.</span></span></label>
    </section>
    <section className={CARD}>
      <p className="font-semibold">Assignment groups</p>
      <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={c.weighted} onChange={(e) => run({ op: "settings", weighted: e.target.checked }, "Saved.")} /> Weight the final grade by group</label>
      <ul className="mt-3 space-y-2">{groups.map((g) => <li key={g.id} className="flex items-center gap-2">
        <input value={g.name} onChange={(e) => setGroups((x) => x.map((y) => (y.id === g.id ? { ...y, name: e.target.value } : y)))} className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-sm" aria-label="Group name" />
        {c.weighted && <span className="flex items-center gap-1"><input type="number" min={0} max={100} value={g.weight} onChange={(e) => setGroups((x) => x.map((y) => (y.id === g.id ? { ...y, weight: Number(e.target.value) || 0 } : y)))} className="h-10 w-16 rounded-xl border border-slate-300 px-2 text-sm" aria-label="Weight" />%</span>}
        {groups.length > 1 && <button type="button" onClick={() => setGroups((x) => x.filter((y) => y.id !== g.id))} className="rounded-lg p-2 text-slate-400 hover:text-rose-600" aria-label="Remove group"><Trash2 size={15} /></button>}
      </li>)}</ul>
      {c.weighted && <p className={`mt-2 text-xs ${total === 100 ? "text-slate-500" : "text-amber-700"}`}>Weights add up to {total}%.{total !== 100 ? " They don't have to be 100; each counts in proportion." : ""}</p>}
      <div className="mt-3 flex gap-2"><button type="button" className={SECOND} onClick={() => setGroups((x) => [...x, { id: Math.random().toString(36).slice(2, 10), name: "New group", weight: 0 }])}><Plus size={15} /> Group</button><button type="button" className={PRIMARY} onClick={() => run({ op: "settings", groups }, "Groups saved.")}>Save groups</button></div>
    </section>
    <section className={`${CARD} lg:col-span-2`}>
      <p className="font-semibold text-rose-700">Delete this course</p>
      <p className="mt-1 text-sm text-slate-500">Assignments, turned-in work, grades, discussions and student codes are deleted for good. Download the gradebook first if you need it.</p>
      <button type="button" className={`${SECOND} mt-3 text-rose-600`} onClick={onDeleted}><Trash2 size={15} /> Delete course</button>
    </section>
  </div>;
}

