// Arise WorkHub: Grade Plans (a Plugin Store plugin). Upload grades; the AI finds missing and failed
// work; pick what to act on; the AI writes each student's plan with emails to the class teacher (retake
// and where to find it), the parents and the advisor. Pick an open time from the calendar to pull the
// student: it goes on the calendar and Makeup tests, and the to-dos go on Tasks. The rules are
// shared/gradePlans.ts and the AI is server/gradePlans.ts.
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { CalendarPlus, Check, ChevronDown, ClipboardCheck, Clock3, Copy, FileText, ListTodo, Mail, MailCheck, Reply, RotateCcw, Send, Settings2, Sparkles, Trash2, Upload, X } from "lucide-react";
import { UPLOAD_ACCEPT, UPLOAD_LIMITS, type UploadedFile } from "@shared/uploads";
import {
  CONCERN_LABEL, FOLLOW_UP_DAYS, byStudent, concernsFor, daysWaiting, emailState, emailTally, fillEmail, cleanGradePlans, cleanSettings, contactEmail, fillRetake, followUp, freeSlots, isWaiting, mailto, matchStudent, niceTime,
  parentEmailsFor, planEmails, retakeWords, type Concern, type EmailState, type GradePlan, type GradePlanSettings, type PlanEmail, type Retake, type Slot,
} from "@shared/gradePlans";
import { cleanMakeups, type Makeup } from "@shared/hubMakeups";
import { EMAIL_TONES, cleanTone, type EmailTone } from "@shared/hubRetakes";
import type { HubEvent, Task, Workspace } from "@shared/teacherHub";
import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";

type Props = { workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>>; token: string | null; today: string; makeId: () => string; say: (text: string) => void };

// One calm look for the whole plugin (Dec 1, 2026: "make it better and professional looking").
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const dark = btn + " bg-slate-900 text-white hover:bg-slate-800";
const light = btn + " border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
const ai = btn + " bg-violet-700 text-white shadow-sm hover:bg-violet-800";
const field = "block min-h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const panel = "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)]";
const eyebrow = "text-[11px] font-bold uppercase tracking-[.08em] text-slate-500";
const KIND_LOOK: Record<Concern["kind"], string> = { missing: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", failed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200", low: "bg-orange-50 text-orange-700 ring-1 ring-orange-200" };
type Shown = "open" | "waiting" | "scheduled" | "done";
/** What a plan shows as: done, then waiting on a reply, then a retake on the calendar, else it still needs a time. */
const shownAs = (p: GradePlan): Shown => (p.status === "done" ? "done" : isWaiting(p) ? "waiting" : p.status === "scheduled" ? "scheduled" : "open");
const SHOWN_LOOK: Record<Shown, string> = { open: "bg-slate-100 text-slate-700", waiting: "bg-amber-100 text-amber-900", scheduled: "bg-sky-100 text-sky-800", done: "bg-emerald-100 text-emerald-800" };
const SHOWN_LABEL: Record<Shown, string> = { open: "Needs a retake time", waiting: "Waiting on a reply", scheduled: "Retake scheduled", done: "Done" };
const STATE_LOOK: Record<EmailState, string> = { draft: "bg-slate-100 text-slate-600", sent: "bg-amber-100 text-amber-900", replied: "bg-emerald-100 text-emerald-800" };
const initials = (n: string) => n.split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const dayShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const waitWords = (days: number) => (days === 0 ? "sent today" : days === 1 ? "1 day" : `${days} days`);

async function askGradeAi(token: string | null, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${API_BASE}/api/teacher-hub/grade-plans/ai`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "The AI helper couldn't answer right now. Try again.");
  return data;
}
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
const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default function HubGradePlans({ workspace, setWorkspace, token, today, makeId, say }: Props) {
  const plans = useMemo(() => cleanGradePlans((workspace as any).gradePlans), [(workspace as any).gradePlans]);
  const settings = useMemo(() => cleanSettings((workspace as any).gradePlanSettings), [(workspace as any).gradePlanSettings]);
  const roster = useMemo(() => workspace.students.map((s) => s.name), [workspace.students]);
  const [showSettings, setShowSettings] = useState(false);
  /** The student these grades are for ("" = a report for several students). */
  const [forStudent, setForStudent] = useState("");
  // Step 1: the grades.
  const [text, setText] = useState("");
  const [links, setLinks] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [photos, setPhotos] = useState<{ name: string; data: string }[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  // Step 2: what was found, and which are picked.
  const [found, setFound] = useState<Concern[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [making, setMaking] = useState("");
  // How the emails sound: the same choice as Missing work & retakes' emails.
  const [tone, setToneState] = useState<EmailTone>(() => { try { return cleanTone(localStorage.getItem("hub-retake-email-tone")); } catch { return "warm"; } });
  const setTone = (t: EmailTone) => { setToneState(t); try { localStorage.setItem("hub-retake-email-tone", t); } catch { /* not kept */ } };
  const [filter, setFilter] = useState<Shown | "active" | "all">("active");
  const [openPlan, setOpenPlan] = useState<string | null>(null);
  const hasGrades = !!(text.trim() || links.trim() || files.length || photos.length);

  const setSettings = (next: GradePlanSettings) => setWorkspace((w) => ({ ...w, gradePlanSettings: next } as Workspace));
  const savePlans = (fn: (all: GradePlan[]) => GradePlan[]) => setWorkspace((w) => ({ ...w, gradePlans: fn(cleanGradePlans((w as any).gradePlans)) } as Workspace));

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const f = [...files], p = [...photos];
    for (const file of [...list]) {
      if (/\.(png|jpe?g|webp)$/i.test(file.name) || file.type.startsWith("image/")) {
        if (p.length >= UPLOAD_LIMITS.photos) { setError(`Up to ${UPLOAD_LIMITS.photos} photos at a time.`); continue; }
        try { p.push({ name: file.name, data: await shrinkPhoto(file) }); } catch { setError(`“${file.name}” couldn’t be read.`); }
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
    setReading(true); setError(""); setFound(null);
    try {
      // PDFs are read here in the browser (the same reader as the Exemplar Maker): words as text, a scan as pictures.
      const ready = await pdfsForAi(files, Math.max(0, UPLOAD_LIMITS.photos - photos.length)).catch(() => ({ files, images: [] as string[] }));
      const data = await askGradeAi(token, { mode: "read", student: forStudent, text, links, files: ready.files, images: [...photos.map((x) => x.data), ...ready.images] });
      const list: Concern[] = (data.concerns || []).map((c: Concern, i: number) => ({ ...c, id: `${Date.now()}-${i}`, student: forStudent || matchStudent(c.student, roster) || c.student }));
      setFound(list);
      setPicked(new Set(list.filter((c) => c.kind !== "low").map((c) => c.id)));
      if (!list.length) setError("Nothing missing or failing in those grades.");
    } catch (e: any) { setError(e.message); } finally { setReading(false); }
  }

  async function askPlan(student: string, concerns: Concern[], how: EmailTone) {
    const s = workspace.students.find((x) => x.name === student);
    const parents = parentEmailsFor(student, workspace.guides || []);
    const data = await askGradeAi(token, {
      mode: "plan", firstName: student.split(/[\s,]+/)[0], pronouns: s?.pronouns || "", grade: s?.grade || "", accommodations: s?.accommodations || "",
      concerns: concerns.map(({ assignment, subject, teacher, score, kind, due }) => ({ assignment, subject, teacher, score, kind, due })),
      sender: workspace.profile.senderName || "", senderRole: workspace.profile.role || "", parentNames: parents.names, advisorName: settings.advisorName, tone: how,
    });
    return { data, parents };
  }
  /** A plan made before (or in another tone): its emails written again in the tone picked; addresses kept. */
  async function rewriteEmails(plan: GradePlan, how: EmailTone) {
    const { data } = await askPlan(plan.student, plan.concerns, how);
    const fresh: PlanEmail[] = (data.teacherEmails || []).map((e: any) => ({ to: contactEmail(e.name || "", workspace.spedContacts || []), name: e.name || "", subject: e.subject || "", body: e.body || "" }));
    if (!fresh.length && !data.parentEmail?.body) throw new Error("The AI didn't send the emails. Try again.");
    savePlans((all) => all.map((x) => (x.id !== plan.id ? x : {
      ...x,
      teacherEmails: fresh.map((e, i) => ({ ...e, to: x.teacherEmails.find((o) => o.name && o.name === e.name)?.to || x.teacherEmails[i]?.to || e.to })),
      parentEmail: { ...x.parentEmail, subject: data.parentEmail?.subject || x.parentEmail.subject, body: data.parentEmail?.body || x.parentEmail.body },
      advisorEmail: { ...x.advisorEmail, subject: data.advisorEmail?.subject || x.advisorEmail.subject, body: data.advisorEmail?.body || x.advisorEmail.body },
    })));
  }
  async function makePlan(student: string, concerns: Concern[]) {
    const { data, parents } = await askPlan(student, concerns, tone);
    const teacherEmails: PlanEmail[] = (data.teacherEmails || []).map((e: any) => ({ to: contactEmail(e.name || "", workspace.spedContacts || []), name: e.name || "", subject: e.subject || "", body: e.body || "" }));
    const plan: GradePlan = {
      id: makeId(), student, concerns, summary: data.summary || "", steps: data.steps || [], teacherEmails,
      parentEmail: { to: parents.emails.join(", "), name: parents.names, subject: data.parentEmail?.subject || "", body: data.parentEmail?.body || "" },
      advisorEmail: { to: settings.advisorEmail, name: settings.advisorName, subject: data.advisorEmail?.subject || "", body: data.advisorEmail?.body || "" },
      todos: (data.todos || []).map((t: string) => ({ text: t })), status: "open", createdAt: new Date().toISOString(),
    };
    savePlans((all) => [plan, ...all]);
    setOpenPlan(plan.id); // the new plan opens, ready to send
  }

  async function makePlans(groups: { student: string; concerns: Concern[] }[]) {
    setError("");
    let made = 0;
    for (const [i, g] of groups.entries()) {
      setMaking(`Writing plan ${i + 1} of ${groups.length}: ${g.student}…`);
      try { await makePlan(g.student, g.concerns); made++; } catch (e: any) { setError(`${g.student}: ${e.message}`); break; }
    }
    setMaking("");
    if (made) { say(`${made} plan${made === 1 ? "" : "s"} made.`); setFound(null); setText(""); setLinks(""); setFiles([]); setPhotos([]); }
  }

  const groups = found ? byStudent(found) : [];
  const pickedGroups = groups.map((g) => ({ student: g.student, concerns: g.concerns.filter((c) => picked.has(c.id)) })).filter((g) => g.concerns.length);
  const counts = { active: plans.filter((p) => p.status !== "done").length, waiting: plans.filter((p) => shownAs(p) === "waiting").length, scheduled: plans.filter((p) => shownAs(p) === "scheduled").length, done: plans.filter((p) => p.status === "done").length, open: plans.filter((p) => shownAs(p) === "open").length, all: plans.length };
  const shown = plans.filter((p) => filter === "all" || (filter === "active" ? p.status !== "done" : shownAs(p) === filter));
  const FILTERS: { id: typeof filter; label: string }[] = [{ id: "active", label: "Active" }, { id: "waiting", label: "Waiting on a reply" }, { id: "open", label: "Needs a time" }, { id: "scheduled", label: "Scheduled" }, { id: "done", label: "Done" }, { id: "all", label: "All" }];
  const step = found && found.length ? 3 : hasGrades ? 2 : 1;

  return (
    <div className="mx-auto max-w-5xl space-y-6" data-testid="grade-plans">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className={eyebrow}>Students & IEPs</p>
          <h2 className="mt-1 text-[26px] font-bold leading-tight tracking-tight text-slate-950">Grade Plans</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">Upload a student's grades. The AI finds missing and failed work and writes the plan and the emails. You send them, mark them sent, and track the replies.</p>
        </div>
        <button type="button" className={light} onClick={() => setShowSettings(!showSettings)} aria-expanded={showSettings}><Settings2 className="h-4 w-4" /> Settings</button>
      </header>

      {/* Where things stand */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="grade-plans-stats">
        {([["active", "Active plans", counts.active, "text-slate-950"], ["waiting", "Waiting on a reply", counts.waiting, "text-amber-700"], ["scheduled", "Retakes scheduled", counts.scheduled, "text-sky-700"], ["done", "Done", counts.done, "text-emerald-700"]] as const).map(([id, label, n, tone]) => (
          <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id}
            className={`${panel} px-4 py-3 text-left transition hover:border-violet-300 ${filter === id ? "ring-2 ring-violet-200" : ""}`}>
            <span className={`block text-2xl font-bold tabular-nums ${tone}`}>{n}</span>
            <span className="mt-0.5 block text-xs font-semibold text-slate-500">{label}</span>
          </button>
        ))}
      </div>

      {showSettings && <section className={`${panel} p-5`}>
        <div className="flex items-center justify-between gap-2"><h3 className="text-base font-bold text-slate-950">Settings</h3><button type="button" onClick={() => setShowSettings(false)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close settings"><X className="h-4 w-4" /></button></div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-xs font-semibold text-slate-600">School day starts<input type="time" value={settings.dayStart} onChange={(e) => setSettings({ ...settings, dayStart: e.target.value })} className={field + " mt-1"} /></label>
          <label className="text-xs font-semibold text-slate-600">School day ends<input type="time" value={settings.dayEnd} onChange={(e) => setSettings({ ...settings, dayEnd: e.target.value })} className={field + " mt-1"} /></label>
          <label className="text-xs font-semibold text-slate-600">Retake length<select value={settings.minutes} onChange={(e) => setSettings({ ...settings, minutes: Number(e.target.value) })} className={field + " mt-1"}>{[20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Where retakes happen<input value={settings.where} onChange={(e) => setSettings({ ...settings, where: e.target.value })} placeholder="Room 112" className={field + " mt-1"} /></label>
          <label className="text-xs font-semibold text-slate-600">Advisor's name<input value={settings.advisorName} onChange={(e) => setSettings({ ...settings, advisorName: e.target.value })} placeholder="Ms. Lopez" className={field + " mt-1"} /></label>
          <label className="text-xs font-semibold text-slate-600">Advisor's email<input type="email" value={settings.advisorEmail} onChange={(e) => setSettings({ ...settings, advisorEmail: e.target.value })} placeholder="advisor@school.org" className={field + " mt-1"} /></label>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">Parent emails come from each student's IEP checklist, and class teachers' emails from your saved contacts. You can type any address on a plan.</p>
      </section>}

      {/* New plan */}
      <section className={panel} aria-labelledby="gp-new">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h3 id="gp-new" className="text-base font-bold text-slate-950">New plan</h3>
          <ol className="flex items-center gap-1.5 text-xs font-semibold" aria-label="Steps">
            {["Student", "Grades", "Pick the work"].map((label, i) => <li key={label} className="flex items-center gap-1.5">
              <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${step > i + 1 ? "bg-emerald-600 text-white" : step === i + 1 ? "bg-violet-700 text-white" : "bg-slate-100 text-slate-500"}`}>{step > i + 1 ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
              <span className={step === i + 1 ? "text-slate-900" : "text-slate-500"}>{label}</span>
              {i < 2 && <span className="mx-1 h-px w-4 bg-slate-200" aria-hidden />}
            </li>)}
          </ol>
        </div>
        <div className="space-y-5 px-5 py-5">
          <div>
            <p className={eyebrow}>1 · Student</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Which student">
              {roster.map((n) => <button key={n} type="button" role="radio" aria-checked={forStudent === n} onClick={() => setForStudent(forStudent === n ? "" : n)}
                className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold transition ${forStudent === n ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"}`}>{n}</button>)}
              <button type="button" role="radio" aria-checked={!forStudent} onClick={() => setForStudent("")}
                className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold transition ${!forStudent ? "border-slate-900 bg-slate-900 text-white" : "border-dashed border-slate-300 bg-white text-slate-600 hover:border-slate-500"}`}>Several students (one report)</button>
            </div>
          </div>
          <div>
            <p className={eyebrow}>2 · Grades {forStudent ? `for ${forStudent.split(" ")[0]}` : ""}</p>
            <label className="mt-2 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center transition hover:border-violet-300 hover:bg-violet-50/40">
              <Upload className="h-5 w-5 text-violet-700" />
              <span className="text-sm font-bold text-slate-900">Upload grades</span>
              <span className="text-xs text-slate-500">A gradebook export, PDF, screenshot or photo</span>
              <input type="file" multiple hidden accept={UPLOAD_ACCEPT} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} data-testid="grades-upload" />
            </label>
            {(files.length > 0 || photos.length > 0) && <div className="mt-2 flex flex-wrap gap-1.5">
              {[...files.map((f, i) => ({ k: `f${i}`, name: f.name, drop: () => setFiles(files.filter((_, j) => j !== i)) })), ...photos.map((p, i) => ({ k: `p${i}`, name: p.name, drop: () => setPhotos(photos.filter((_, j) => j !== i)) }))].map((x) => (
                <span key={x.k} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-semibold text-slate-800"><FileText className="h-3.5 w-3.5" />{x.name}<button type="button" onClick={x.drop} aria-label={`Remove ${x.name}`} className="grid h-6 w-6 place-items-center rounded-full text-slate-500 hover:bg-white hover:text-rose-600"><X className="h-3 w-3" /></button></span>
              ))}
            </div>}
            <details className="mt-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-semibold text-slate-700">Paste grades or link a Google Sheet instead</summary>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={20000} placeholder="Paste a gradebook, a progress report or a missing-work list" className={field + " mt-2 py-2"} />
              <input value={links} onChange={(e) => setLinks(e.target.value)} inputMode="url" placeholder="https://docs.google.com/spreadsheets/… (Anyone with the link)" className={field + " mt-2"} />
            </details>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={ai} disabled={!hasGrades || reading} onClick={() => void read()} data-testid="grades-read"><Sparkles className="h-4 w-4" />{reading ? "Reading the grades…" : forStudent ? `Find ${forStudent.split(" ")[0]}'s missing and failing work` : "Find missing and failing work"}</button>
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
          </div>

          {found && found.length > 0 && <div className="border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={eyebrow}>3 · Pick the work to plan for</p>
              <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="How the emails sound" data-testid="grades-tone">
                <span className="mr-1 text-xs font-semibold text-slate-500">Emails sound</span>
                {EMAIL_TONES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tone === t.id} onClick={() => setTone(t.id)} className={`h-8 rounded-full px-3 text-xs font-semibold transition ${tone === t.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{t.label}</button>)}
              </div>
            </div>
            <div className="mt-3 space-y-3">
              {groups.map((g) => <div key={g.student} className="overflow-hidden rounded-xl border border-slate-200">
                <div className="flex items-center gap-2 bg-slate-50 px-3 py-2">
                  <span className="text-sm font-bold text-slate-900">{g.student}</span>
                  {!roster.includes(g.student) && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">not on your caseload</span>}
                </div>
                <ul className="divide-y divide-slate-100">
                  {g.concerns.map((c) => <li key={c.id}><label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm hover:bg-slate-50">
                    <input type="checkbox" className="h-4 w-4 accent-violet-700" checked={picked.has(c.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(c.id); else n.delete(c.id); setPicked(n); }} />
                    <span className={`w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${KIND_LOOK[c.kind]}`}>{CONCERN_LABEL[c.kind]}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{c.assignment}</span>
                    <span className="hidden shrink-0 text-xs text-slate-500 sm:inline">{[c.subject, c.teacher].filter(Boolean).join(" · ")}</span>
                    {c.score && c.kind !== "missing" && <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-700">{c.score}</span>}
                  </label></li>)}
                </ul>
              </div>)}
            </div>
            <div className="mt-4 flex justify-end">
              <button type="button" className={ai} disabled={!pickedGroups.length || !!making} onClick={() => void makePlans(pickedGroups)} data-testid="grades-plan-all"><Sparkles className="h-4 w-4" />{making || `Make ${pickedGroups.length} plan${pickedGroups.length === 1 ? "" : "s"}`}</button>
            </div>
          </div>}
        </div>
      </section>

      {/* Plans */}
      <section aria-labelledby="gp-plans" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="gp-plans" className="text-lg font-bold text-slate-950">Plans</h3>
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Show plans">
            {FILTERS.map((f) => <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition ${filter === f.id ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{f.label}<span className="ml-1.5 tabular-nums text-slate-400">{counts[f.id]}</span></button>)}
          </div>
        </div>
        {shown.length ? shown.map((p) => { const expanded = openPlan === p.id || (openPlan === null && shown.length === 1); return <PlanCard key={p.id} plan={p} expanded={expanded} toggle={() => setOpenPlan(expanded ? "" : p.id)} settings={settings} workspace={workspace} setWorkspace={setWorkspace} today={today} makeId={makeId} say={say} savePlans={savePlans} tone={tone} setTone={setTone} rewrite={rewriteEmails} />; })
          : <div className={`${panel} px-5 py-10 text-center`}><p className="text-sm font-semibold text-slate-800">{plans.length ? "No plans here." : "No plans yet."}</p><p className="mt-1 text-sm text-slate-500">{plans.length ? "Try another filter above." : "Upload a student's grades above to make the first one."}</p></div>}
      </section>
    </div>
  );
}

function PlanCard({ plan, expanded, toggle, settings, workspace, setWorkspace, today, makeId, say, savePlans, tone, setTone, rewrite }: {
  plan: GradePlan; expanded: boolean; toggle: () => void; settings: GradePlanSettings; workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>>; today: string; makeId: () => string; say: (t: string) => void;
  savePlans: (fn: (all: GradePlan[]) => GradePlan[]) => void;
  tone: EmailTone; setTone: (t: EmailTone) => void; rewrite: (plan: GradePlan, tone: EmailTone) => Promise<void>;
}) {
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState("");
  const [showTone, setShowTone] = useState(false);
  async function rewriteNow() {
    setRewriting(true); setRewriteError("");
    try { await rewrite(plan, tone); say("Emails rewritten. Check them before you send."); } catch (e: any) { setRewriteError(e.message || "That didn't work. Try again."); } finally { setRewriting(false); }
  }
  const [tab, setTab] = useState<string>("");
  const [custom, setCustom] = useState({ date: "", start: "" });
  const [where, setWhere] = useState(settings.where);
  const patch = (p: Partial<GradePlan>) => savePlans((all) => all.map((x) => (x.id === plan.id ? { ...x, ...p } : x)));
  const slots = useMemo(() => freeSlots(workspace.events || [], today, settings, { days: 8, perDay: 3, nowTime: nowTime() }), [workspace.events, today, settings]);
  const setEmail = (key: string, n: PlanEmail) => {
    if (key === "parent") patch({ parentEmail: n });
    else if (key === "advisor") patch({ advisorEmail: n });
    else { const i = Number(key.slice(1)); patch({ teacherEmails: plan.teacherEmails.map((x, j) => (j === i ? n : x)) }); }
  };
  const emails = planEmails(plan).map((x) => ({ ...x, about: x.who === "teacher" ? concernsFor(x.email.name, plan.concerns) : plan.concerns }));
  // The first one not sent yet, so the next thing to do is what's open.
  const open = emails.find((e) => e.key === tab) || emails.find((e) => !e.email.sentAt) || emails[0];
  const tally = emailTally(plan, today);
  const as = shownAs(plan);
  const first = plan.student.split(/[\s,]+/)[0];
  const kinds = (["missing", "failed", "low"] as const).map((k) => [k, plan.concerns.filter((c) => c.kind === k).length] as const).filter(([, n]) => n);

  /** The retake goes on the calendar and on Makeup tests. */
  function schedule(slot: Slot) {
    const r: Retake = { date: slot.date, start: slot.start, end: slot.end, where };
    const what = plan.concerns.map((c) => c.assignment).join(", ");
    setWorkspace((w) => {
      const eventId = makeId(), makeupId = makeId(), at = new Date().toISOString();
      const old = plan.retake;
      const event: HubEvent = { id: eventId, title: `Retake: ${first} — ${what}`.slice(0, 160), date: r.date, start: r.start, end: r.end, location: r.where, notes: `Grade plan: pull ${plan.student} to retake or finish ${what}.`, students: [plan.student] } as HubEvent;
      const s = w.students.find((x) => x.name === plan.student);
      const makeup: Makeup = { id: makeupId, students: [plan.student], test: what.slice(0, 160), subject: plan.concerns[0]?.subject || "", missedOn: plan.concerns[0]?.due || today, reason: plan.concerns.every((c) => c.kind === "missing") ? "Other" : "Retake",
        date: r.date, start: r.start, end: r.end, where: r.where, proctor: workspace.profile.senderName || "", accommodations: s?.accommodations || "", status: "scheduled", scores: {}, notes: plan.summary, links: [], eventId, createdAt: at, updatedAt: at };
      const makeups = cleanMakeups((w as any).makeups).filter((m) => m.id !== old?.makeupId);
      const gradePlans = cleanGradePlans((w as any).gradePlans).map((x) => (x.id === plan.id ? { ...x, retake: { ...r, eventId, makeupId }, status: "scheduled" as const } : x));
      return { ...w, events: [...w.events.filter((e) => e.id !== old?.eventId), event], makeups: [makeup, ...makeups], gradePlans } as Workspace;
    });
    say(`Retake on the calendar and in Makeup tests: ${retakeWords(r)}.`);
  }
  function addTodo(i: number) {
    const t = plan.todos[i];
    if (!t || t.taskId) return;
    const id = makeId();
    const task: Task = { id, title: `${t.text} (${first})`.slice(0, 200), dueDate: plan.retake?.date || today, recurring: "", done: false, notes: `From ${plan.student}'s grade plan.` };
    setWorkspace((w) => ({ ...w, tasks: [task, ...w.tasks], gradePlans: cleanGradePlans((w as any).gradePlans).map((x) => (x.id === plan.id ? { ...x, todos: x.todos.map((y, j) => (j === i ? { ...y, taskId: id } : y)) } : x)) } as Workspace));
  }
  function addAllTodos() {
    const at = plan.todos.map((t) => (t.taskId ? t : { ...t, taskId: makeId() }));
    const tasks: Task[] = at.filter((t, i) => !plan.todos[i].taskId).map((t) => ({ id: t.taskId!, title: `${t.text} (${first})`.slice(0, 200), dueDate: plan.retake?.date || today, recurring: "", done: false, notes: `From ${plan.student}'s grade plan.` }));
    if (!tasks.length) return;
    setWorkspace((w) => ({ ...w, tasks: [...tasks, ...w.tasks], gradePlans: cleanGradePlans((w as any).gradePlans).map((x) => (x.id === plan.id ? { ...x, todos: at } : x)) } as Workspace));
    say(`${tasks.length} to-do${tasks.length === 1 ? "" : "s"} added to Tasks.`);
  }
  async function copyText(text: string, done: string) {
    try { await navigator.clipboard.writeText(text); say(done); } catch { say("Couldn't copy on this device. Select the text and copy it."); }
  }
  const copy = (e: PlanEmail, about: Concern[]) => copyText(`${fillRetake(e.subject, plan.retake)}\n\n${fillEmail(e.body, about, plan.retake)}`, "Email copied. Paste it into your email, then mark it sent.");
  /** Sent, waiting, replied: marked by the teacher, who sends from their own email. */
  const markSent = (key: string, e: PlanEmail) => { setEmail(key, { ...e, sentAt: today, repliedAt: undefined, replyNote: undefined }); say(`Marked sent. Waiting on ${e.name || "a reply"}.`); };
  const markReplied = (key: string, e: PlanEmail) => { setEmail(key, { ...e, repliedAt: today }); say(`Reply from ${e.name || "them"} marked.`); };
  const undoState = (key: string, e: PlanEmail) => setEmail(key, e.repliedAt ? { ...e, repliedAt: undefined, replyNote: undefined } : { ...e, sentAt: undefined });
  const remove = () => {
    if (!window.confirm(`Delete ${plan.student}'s plan? The calendar time and to-dos stay.`)) return;
    savePlans((all) => all.filter((x) => x.id !== plan.id));
  };

  return (
    <article className={`${panel} overflow-hidden`} data-testid="grade-plan">
      {/* The plan at a glance */}
      <button type="button" onClick={toggle} aria-expanded={expanded} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50/70 sm:px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-800" aria-hidden>{initials(plan.student)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[15px] font-bold text-slate-950">{plan.student}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${SHOWN_LOOK[as]}`}>{SHOWN_LABEL[as]}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            {kinds.map(([k, n]) => `${n} ${CONCERN_LABEL[k].toLowerCase()}`).join(" · ")}
            {tally.total > 0 && ` · ${tally.sent} of ${tally.total} emails sent`}
            {tally.waiting > 0 && ` · waiting on ${tally.waitingOn.join(", ")}${tally.longest ? ` (${waitWords(tally.longest)})` : ""}`}
            {plan.retake && ` · retake ${dayShort(plan.retake.date)}, ${niceTime(plan.retake.start)}`}
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {expanded && <div className="space-y-6 border-t border-slate-100 px-4 py-5 sm:px-5">
        {/* The work, and the retake */}
        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-4">
            <div>
              <p className={eyebrow}>The work</p>
              <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {plan.concerns.map((c) => <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <span className={`w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${KIND_LOOK[c.kind]}`}>{CONCERN_LABEL[c.kind]}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-900">{c.assignment}</span>{(c.subject || c.teacher) && <span className="block truncate text-xs text-slate-500">{[c.subject, c.teacher].filter(Boolean).join(" · ")}</span>}</span>
                  {c.score && c.kind !== "missing" && <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700">{c.score}</span>}
                </li>)}
              </ul>
            </div>
            {plan.summary && <p className="text-sm leading-relaxed text-slate-700">{plan.summary}</p>}
            {plan.steps.length > 0 && <div>
              <p className={eyebrow}>Steps</p>
              <ol className="mt-2 space-y-2">{plan.steps.map((s, i) => <li key={i} className="flex gap-3 text-sm text-slate-800"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">{i + 1}</span><span className="leading-relaxed">{s}</span></li>)}</ol>
            </div>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><CalendarPlus className="h-4 w-4 text-violet-700" /> Retake time</p>
            {plan.retake ? <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-800 ring-1 ring-sky-200">{retakeWords(plan.retake)}</p>
              : <p className="mt-1 text-xs text-slate-500">Pick a time to pull {first}. It goes on your calendar and Makeup tests.</p>}
            <label className="mt-3 block text-xs font-semibold text-slate-600">Where<input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Room" className={field + " mt-1"} /></label>
            <p className="mt-3 text-xs font-semibold text-slate-600">Open times ({settings.minutes} min){plan.retake ? ": pick one to move it" : ""}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {slots.map((s) => <button key={`${s.date}${s.start}`} type="button" onClick={() => schedule(s)} className={`min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition ${plan.retake?.date === s.date && plan.retake?.start === s.start ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-violet-400 hover:text-violet-700"}`}>{shortDay(s.date)} · {niceTime(s.start)}</button>)}
              {!slots.length && <span className="text-xs text-slate-500">No open times in the next two weeks. Pick one yourself:</span>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input type="date" value={custom.date} min={today} onChange={(e) => setCustom({ ...custom, date: e.target.value })} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-sm" aria-label="Retake date" />
              <input type="time" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} className="h-10 w-28 rounded-xl border border-slate-200 bg-white px-2 text-sm" aria-label="Retake time" />
              <button type="button" className={light} disabled={!custom.date || !custom.start} onClick={() => { const [h, m] = custom.start.split(":").map(Number); const e = h * 60 + m + settings.minutes; schedule({ date: custom.date, start: custom.start, end: `${String(Math.floor(e / 60) % 24).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}` }); }}>Use</button>
            </div>
          </div>
        </div>

        {/* Emails: write, send, track */}
        {emails.length > 0 && open && <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={eyebrow}>Emails · {tally.sent} of {tally.total} sent{tally.replied ? ` · ${tally.replied} replied` : ""}</p>
            <button type="button" onClick={() => setShowTone(!showTone)} aria-expanded={showTone} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 hover:bg-violet-50"><Sparkles className="h-3.5 w-3.5" /> Rewrite in another tone</button>
          </div>
          {showTone && <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-violet-50 p-2.5" role="radiogroup" aria-label="How the emails sound" data-testid="plan-rewrite">
            {EMAIL_TONES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tone === t.id} onClick={() => setTone(t.id)} className={`h-8 rounded-full px-3 text-xs font-semibold transition ${tone === t.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{t.label}</button>)}
            <button type="button" className={dark + " ml-auto min-h-9"} disabled={rewriting} onClick={() => void rewriteNow()} data-testid="plan-rewrite-go"><Sparkles className="h-4 w-4" />{rewriting ? "Rewriting…" : "Rewrite emails"}</button>
            {rewriteError && <span className="w-full px-1 text-sm text-rose-700">{rewriteError}</span>}
          </div>}
          <div className="mt-3 grid gap-3 lg:grid-cols-[250px_1fr]">
            {/* Who it goes to, and where each stands */}
            <ul className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="Emails">
              {emails.map((e) => { const st = emailState(e.email); const days = daysWaiting(e.email, today); return <li key={e.key} className="shrink-0 lg:shrink">
                <button type="button" onClick={() => setTab(e.key)} aria-current={open.key === e.key} className={`w-full min-w-[180px] rounded-xl border px-3 py-2.5 text-left transition ${open.key === e.key ? "border-violet-400 bg-violet-50/60 ring-1 ring-violet-200" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                  <span className="block truncate text-sm font-semibold text-slate-900">{e.label}</span>
                  <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATE_LOOK[st]}`} data-testid="email-state">
                    {st === "draft" ? "Not sent" : st === "sent" ? <><Clock3 className="h-3 w-3" /> Waiting · {waitWords(days)}</> : <><Check className="h-3 w-3" /> Replied {dayShort(e.email.repliedAt!)}</>}
                  </span>
                </button>
              </li>; })}
            </ul>

            <div className="min-w-0 rounded-xl border border-slate-200 p-3 sm:p-4">
              <div className="space-y-2">
                <input value={open.email.to} onChange={(e) => setEmail(open.key, { ...open.email, to: e.target.value })} placeholder="To (email address)" className={field} aria-label="To" />
                <input value={fillRetake(open.email.subject, plan.retake)} onChange={(e) => setEmail(open.key, { ...open.email, subject: e.target.value })} placeholder="Subject" className={field + " font-semibold"} aria-label="Subject" />
                <textarea value={fillEmail(open.email.body, open.about, plan.retake)} onChange={(e) => setEmail(open.key, { ...open.email, body: e.target.value })} rows={9} className={field + " py-2 leading-relaxed"} aria-label="Email" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className={light} onClick={() => void copy(open.email, open.about)}><Copy className="h-4 w-4" /> Copy</button>
                <a href={mailto(open.email, plan.retake, open.about)} className={light}><Mail className="h-4 w-4" /> Open in email</a>
                <span className="hidden flex-1 sm:block" />
                {emailState(open.email) === "draft" && <button type="button" className={dark} onClick={() => markSent(open.key, open.email)} data-testid="email-mark-sent"><Send className="h-4 w-4" /> Mark as sent</button>}
                {emailState(open.email) === "sent" && <button type="button" className={btn + " bg-emerald-700 text-white hover:bg-emerald-800"} onClick={() => markReplied(open.key, open.email)} data-testid="email-mark-replied"><Reply className="h-4 w-4" /> They replied</button>}
              </div>
              {/* Where this one stands */}
              {emailState(open.email) !== "draft" && <div className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${emailState(open.email) === "sent" ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"}`} data-testid="email-status">
                <div className="flex flex-wrap items-center gap-2">
                  {emailState(open.email) === "sent" ? <Clock3 className="h-4 w-4" /> : <MailCheck className="h-4 w-4" />}
                  <span className="font-semibold">{emailState(open.email) === "sent" ? `Sent ${dayShort(open.email.sentAt!)}. Waiting for a reply${daysWaiting(open.email, today) ? ` (${waitWords(daysWaiting(open.email, today))})` : ""}.` : `Sent ${dayShort(open.email.sentAt!)}, replied ${dayShort(open.email.repliedAt!)}.`}</span>
                  <button type="button" onClick={() => undoState(open.key, open.email)} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline"><RotateCcw className="h-3 w-3" /> Undo</button>
                </div>
                {emailState(open.email) === "sent" && daysWaiting(open.email, today) >= FOLLOW_UP_DAYS && (() => { const f = followUp(open.email, plan.student, workspace.profile.senderName || ""); return <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-amber-200 pt-2">
                  <span className="text-xs">No reply in {waitWords(daysWaiting(open.email, today))}. Send a short follow-up:</span>
                  <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300" onClick={() => void copyText(`${f.subject}\n\n${f.body}`, "Follow-up copied.")}><Copy className="h-3.5 w-3.5" /> Copy</button>
                  <a className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300" href={mailto({ ...open.email, subject: f.subject, body: f.body })} data-testid="email-follow-up"><Mail className="h-3.5 w-3.5" /> Open in email</a>
                </div>; })()}
                {emailState(open.email) === "replied" && <textarea value={open.email.replyNote || ""} onChange={(e) => setEmail(open.key, { ...open.email, replyNote: e.target.value })} rows={2} placeholder="What did they say? (where the test is, when it can be retaken…)" className="mt-2 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-emerald-100" aria-label="Their reply" />}
              </div>}
            </div>
          </div>
        </div>}

        {/* To-dos */}
        {plan.todos.length > 0 && <div>
          <div className="flex items-center justify-between gap-2">
            <p className={eyebrow}>To-dos</p>
            <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 hover:bg-violet-50 disabled:text-slate-400" disabled={plan.todos.every((t) => t.taskId)} onClick={addAllTodos}><ClipboardCheck className="h-3.5 w-3.5" /> Add all to Tasks</button>
          </div>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">{plan.todos.map((t, i) => <li key={i} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
            <ListTodo className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1 text-slate-800">{t.text}</span>
            {t.taskId ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" /> In Tasks</span>
              : <button type="button" className="text-xs font-semibold text-violet-700 hover:underline" onClick={() => addTodo(i)}>Add to Tasks</button>}
          </li>)}</ul>
        </div>}

        {/* The plan itself */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <button type="button" className={btn + " text-slate-500 hover:bg-rose-50 hover:text-rose-700"} onClick={remove}><Trash2 className="h-4 w-4" /> Delete plan</button>
          {plan.status !== "done" ? <button type="button" className={dark} onClick={() => patch({ status: "done" })}><Check className="h-4 w-4" /> Mark plan done</button>
            : <button type="button" className={light} onClick={() => patch({ status: plan.retake ? "scheduled" : "open" })}><RotateCcw className="h-4 w-4" /> Reopen</button>}
        </div>
      </div>}
    </article>
  );
}
