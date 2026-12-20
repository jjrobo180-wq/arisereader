// The page a school opens from a teacher's lesson plan link (no sign-in): the week's lessons, day by day, each one
// in clear sections (overview, lesson flow, details, files & links, and the students and notes when the teacher
// shares them). Every file opens: links, uploads, and the worksheets and slides made in the app (view, print,
// present, download). Read only. See shared/lessonShare.ts.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRoute } from "wouter";
import {
  AlertTriangle, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Download, ExternalLink, Eye, FileText,
  Layers, Link2, ListOrdered, Maximize2, NotebookPen, Presentation, Printer, RotateCcw, Target, Users, X,
} from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { downloadPptx, downloadWorksheetDoc, printHtml, worksheetHtml } from "@/lib/lessonExport";
import type { SharePlans, ShareLesson, ShareMaterial, ShareClass } from "@shared/lessonShare";
import type { GenSlide } from "@shared/lessonPlanner";

const DOT: Record<string, string> = { teal: "bg-teal-500", sky: "bg-sky-500", violet: "bg-violet-500", rose: "bg-rose-500", amber: "bg-amber-500", emerald: "bg-emerald-500", indigo: "bg-indigo-500", orange: "bg-orange-500", slate: "bg-slate-500" };
const BAR: Record<string, string> = { teal: "bg-teal-500", sky: "bg-sky-500", violet: "bg-violet-500", rose: "bg-rose-500", amber: "bg-amber-500", emerald: "bg-emerald-500", indigo: "bg-indigo-500", orange: "bg-orange-500", slate: "bg-slate-400" };
const STATUS_LOOK: Record<string, string> = { Taught: "bg-emerald-50 text-emerald-700 ring-emerald-200", "Didn't finish": "bg-orange-50 text-orange-700 ring-orange-200", Ready: "bg-sky-50 text-sky-700 ring-sky-200", Planned: "bg-slate-100 text-slate-600 ring-slate-200" };
const MARK_LOOK: Record<string, string> = { Mastered: "bg-emerald-50 text-emerald-700", "Did good": "bg-sky-50 text-sky-700", "Needs reteach": "bg-rose-50 text-rose-700", Absent: "bg-slate-100 text-slate-500" };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (s: string) => new Date(`${s}T12:00:00`);
const plus = (s: string, n: number) => { const d = at(s); d.setDate(d.getDate() + n); return ymd(d); };
const monday = (s: string) => { const d = at(s); const w = d.getDay(); return plus(s, w === 0 ? -6 : 1 - w); };
const nice = (s: string, o: Intl.DateTimeFormatOptions) => at(s).toLocaleDateString("en-US", o);

/** Opens a made-in-the-app page (a worksheet) in a new tab to read, without printing. */
function viewHtml(html: string) { const w = window.open("", "_blank"); if (!w) return false; w.document.open(); w.document.write(html); w.document.close(); return true; }

export default function LessonPlansPublic() {
  const [, params] = useRoute("/plans/:token");
  const token = params?.token || "";
  const today = ymd(new Date());
  const [week, setWeek] = useState(() => monday(today));
  const [data, setData] = useState<SharePlans | null>(null);
  const [error, setError] = useState("");
  const [cls, setCls] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [present, setPresent] = useState<GenSlide[] | null>(null);
  useEffect(() => {
    let live = true; setError("");
    fetch(`${API_BASE}/api/public/lesson-plans/${encodeURIComponent(token)}?from=${plus(week, -28)}&to=${plus(week, 34)}`)
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || "These lesson plans couldn't be opened."); return d; })
      .then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [token, week]);
  useEffect(() => { document.title = data ? `Lesson plans · ${data.teacher}` : "Lesson plans"; }, [data]);
  const days = [0, 1, 2, 3, 4].map((i) => plus(week, i));
  const classOf = (id?: string) => data?.classes.find((c) => c.id === id);
  const shown = useMemo(() => (data?.lessons ?? []).filter((l) => l.date >= days[0] && l.date <= days[4] && (!cls || l.classId === cls)), [data, week, cls]); // eslint-disable-line react-hooks/exhaustive-deps
  // A few lessons open by themselves; a full week starts as a list to pick from.
  const isOpen = (id: string) => open[id] ?? shown.length <= 3;
  const allOpen = shown.length > 0 && shown.every((l) => isOpen(l.id));
  const setAll = (v: boolean) => setOpen(Object.fromEntries(shown.map((l) => [l.id, v])));
  const jump = (d: string) => document.getElementById(`day-${d}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (error) return <main className="grid min-h-[100dvh] place-items-center bg-[#f5f6f4] px-6 text-center"><div><BookOpen className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 text-base font-semibold text-slate-900">{error}</p></div></main>;
  return <main className="min-h-[100dvh] bg-[#f5f6f4] pb-20 text-slate-900 print:bg-white" data-testid="lesson-plans-public">
    <header className="border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)] print:border-0">
      <div className="mx-auto max-w-4xl px-4 pb-5 pt-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-teal-700">Lesson plans</p>
            <h1 className="mt-1 text-[30px] font-bold leading-tight tracking-tight">{data?.teacher ?? "…"}</h1>
            <p className="mt-1 text-sm text-slate-500">Week of {nice(days[0], { month: "long", day: "numeric" })} – {nice(days[4], { month: days[0].slice(5, 7) === days[4].slice(5, 7) ? undefined : "long", day: "numeric", year: "numeric" })}</p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button type="button" onClick={() => setWeek(plus(week, -7))} aria-label="Week before" className="grid h-10 w-10 place-items-center rounded-full bg-white ring-1 ring-slate-200 hover:bg-slate-50"><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" onClick={() => setWeek(monday(today))} className="min-h-10 rounded-full bg-white px-3.5 text-sm font-semibold ring-1 ring-slate-200 hover:bg-slate-50">This week</button>
            <button type="button" onClick={() => setWeek(plus(week, 7))} aria-label="Week after" className="grid h-10 w-10 place-items-center rounded-full bg-white ring-1 ring-slate-200 hover:bg-slate-50"><ChevronRight className="h-5 w-5" /></button>
            <button type="button" onClick={() => { setAll(true); setTimeout(() => window.print(), 50); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"><Printer className="h-4 w-4" />Print</button>
          </div>
        </div>
        {/* The week at a glance: tap a day to go to it. */}
        <nav className="mt-5 grid grid-cols-5 gap-1.5 print:hidden" aria-label="Days">
          {days.map((d) => {
            const n = shown.filter((l) => l.date === d).length, ab = data?.ab?.[d];
            return <button key={d} type="button" onClick={() => jump(d)} className={`rounded-2xl px-1 py-2.5 text-center ring-1 transition hover:bg-slate-50 ${d === today ? "bg-teal-50 ring-teal-300" : "bg-white ring-slate-200"}`}>
              <span className={`block text-[11px] font-bold uppercase tracking-wider ${d === today ? "text-teal-700" : "text-slate-500"}`}>{nice(d, { weekday: "short" })}</span>
              <span className="block text-xl font-bold leading-tight">{at(d).getDate()}</span>
              <span className="mt-0.5 block text-[11px] text-slate-500">{ab === "off" ? "No school" : `${n} lesson${n === 1 ? "" : "s"}`}</span>
              {ab && ab !== "off" && <span className={`mt-1 inline-block rounded-full px-1.5 text-[10px] font-bold text-white ${ab === "A" ? "bg-indigo-600" : "bg-amber-500"}`}>{ab} day</span>}
            </button>;
          })}
        </nav>
        <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
          {data && data.classes.length > 1 && [{ id: "", name: "All classes", color: "" }, ...data.classes].map((c) => <button key={c.id || "all"} type="button" onClick={() => setCls(c.id)} aria-pressed={cls === c.id} className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium ring-1 ${cls === c.id ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>{c.color && <span className={`h-2 w-2 rounded-full ${DOT[c.color] ?? "bg-slate-400"}`} />}{c.name}</button>)}
          {shown.length > 0 && <button type="button" onClick={() => setAll(!allOpen)} className="ml-auto min-h-9 rounded-full px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50" data-testid="public-expand-all">{allOpen ? "Collapse all" : "Expand all"}</button>}
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-4xl px-4 sm:px-6">
      {!data ? <p className="mt-12 text-center text-sm text-slate-500">Loading…</p> : <div className="mt-6 space-y-9">
        {days.map((d) => {
          const list = shown.filter((l) => l.date === d), ab = data.ab?.[d];
          return <section key={d} id={`day-${d}`} aria-label={nice(d, { weekday: "long" })} className="scroll-mt-4">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[.14em] text-slate-500">
              {nice(d, { weekday: "long", month: "short", day: "numeric" })}
              {d === today && <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] tracking-wider text-white">Today</span>}
              {ab && <span className={`rounded-full px-2 py-0.5 text-[10px] tracking-wider ${ab === "A" ? "bg-indigo-600 text-white" : ab === "B" ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-600"}`}>{ab === "off" ? "No school" : `${ab} day`}</span>}
              <span className="h-px flex-1 bg-slate-200" />
            </h2>
            {list.length ? <div className="mt-3 space-y-3">{list.map((l) => <LessonCard key={l.id} l={l} cls={classOf(l.classId)} token={token} open={isOpen(l.id)} onToggle={() => setOpen((o) => ({ ...o, [l.id]: !isOpen(l.id) }))} onPresent={setPresent} />)}</div>
              : <p className="mt-3 rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-400">{ab === "off" ? "No school." : "No lesson planned."}</p>}
          </section>;
        })}
      </div>}
      <footer className="mt-16 text-center text-xs text-slate-400 print:hidden">Shared from Todo Super App · read only</footer>
    </div>
    {present && <Slideshow slides={present} onClose={() => setPresent(null)} />}
  </main>;
}

function Section({ icon, title, children, count }: { icon: ReactNode; title: string; children: ReactNode; count?: number }) {
  return <section className="border-t border-slate-100 px-5 py-4 sm:px-6">
    <h4 className="mb-3 flex items-center gap-2 text-[12px] font-bold uppercase tracking-[.12em] text-slate-500"><span className="text-teal-700">{icon}</span>{title}{count ? <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500">{count}</span> : null}</h4>
    {children}
  </section>;
}
const Prose = ({ text }: { text: string }) => <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">{text}</p>;

function LessonCard({ l, cls, token, open, onToggle, onPresent }: { l: ShareLesson; cls?: ShareClass; token: string; open: boolean; onToggle: () => void; onPresent: (s: GenSlide[]) => void }) {
  const meta = [cls?.grade ? `Grade ${cls.grade}` : "", l.subject || cls?.subject, l.minutes ? `${l.minutes} min` : "", cls?.room ? `Room ${cls.room}` : "", cls?.teacher || ""].filter(Boolean);
  const overview = l.parts.filter((p) => p.group === "overview"), flow = l.parts.filter((p) => p.group === "flow"), extra = l.parts.filter((p) => p.group === "extra");
  const counts = [l.materials.length && `${l.materials.length} file${l.materials.length === 1 ? "" : "s"}`, l.students?.length && `${l.students.length} students`, l.notes?.length && "notes"].filter(Boolean);
  return <article className="break-inside-avoid overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(15,23,42,.05)] ring-1 ring-slate-200/80 print:shadow-none" data-testid="public-lesson">
    <div className={`h-1.5 ${BAR[cls?.color ?? ""] ?? "bg-slate-300"}`} aria-hidden />
    <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-4 text-left sm:px-6">
      <div className="min-w-0 flex-1">
        {cls && <p className="text-[12px] font-bold uppercase tracking-[.1em] text-slate-500">{cls.name}{cls.rotation ? ` · ${cls.rotation} days` : ""}</p>}
        <h3 className="mt-0.5 text-[19px] font-bold leading-snug tracking-tight">{l.reteach && <RotateCcw className="mr-1.5 inline h-4 w-4 text-rose-600" aria-label="Reteach" />}{l.title}</h3>
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[12px] text-slate-600">
          {meta.map((m) => <span key={m} className="rounded-full bg-slate-100 px-2 py-0.5">{m}</span>)}
          {l.unit && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">{/^unit\b/i.test(l.unit) ? l.unit : `Unit: ${l.unit}`}</span>}
          {!open && counts.length > 0 && <span className="px-1 py-0.5 text-slate-400">{counts.join(" · ")}</span>}
        </div>
      </div>
      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${STATUS_LOOK[l.status] ?? STATUS_LOOK.Planned}`}>{l.status}</span>
      <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-slate-400 transition print:hidden ${open ? "rotate-180" : ""}`} />
    </button>

    <div className={open ? "" : "hidden print:block"}>
      {l.stopped && <div className="mx-5 mb-4 flex gap-3 rounded-2xl bg-orange-50 p-3.5 ring-1 ring-orange-200 sm:mx-6" data-testid="public-stopped">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
        <div className="min-w-0 text-sm text-orange-950"><p className="font-bold">Taught, but not finished{l.stopped.why ? `: ${l.stopped.why}` : ""}</p>{l.stopped.at && <p className="mt-0.5 whitespace-pre-wrap">Stopped at: {l.stopped.at}</p>}</div>
      </div>}

      {(overview.length > 0 || l.standards.length > 0) && <Section icon={<Target className="h-4 w-4" />} title="Overview">
        <div className="space-y-3">{overview.map((p) => <div key={p.label}><p className="text-[12px] font-semibold text-slate-500">{p.label}</p><Prose text={p.text} /></div>)}</div>
        {l.standards.length > 0 && <div className="mt-3"><p className="text-[12px] font-semibold text-slate-500">Standards</p><div className="mt-1 flex flex-wrap gap-1.5">{l.standards.map((s) => <span key={s} className="rounded-lg bg-slate-50 px-2 py-1 text-[12px] leading-5 text-slate-700 ring-1 ring-slate-200">{s}</span>)}</div></div>}
      </Section>}

      {flow.length > 0 && <Section icon={<ListOrdered className="h-4 w-4" />} title="Lesson flow">
        <ol className="relative space-y-4">{flow.map((p, i) => <li key={p.label} className="relative flex gap-3">
          {i < flow.length - 1 && <span className="absolute left-[13px] top-8 h-[calc(100%-8px)] w-px bg-slate-200" aria-hidden />}
          <span className="z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-600 text-xs font-bold text-white">{i + 1}</span>
          <div className="min-w-0 flex-1 pt-0.5"><p className="text-sm font-bold text-slate-900">{p.label}</p><Prose text={p.text} /></div>
        </li>)}</ol>
      </Section>}

      {extra.length > 0 && <Section icon={<ClipboardList className="h-4 w-4" />} title="Details">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{extra.map((p) => <div key={p.label} className="rounded-2xl bg-slate-50 p-3.5"><p className="text-[12px] font-bold text-slate-600">{p.label}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{p.text}</p></div>)}</div>
      </Section>}

      {l.materials.length > 0 && <Section icon={<Layers className="h-4 w-4" />} title="Files & links" count={l.materials.length}>
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">{l.materials.map((m) => <Material key={m.id} m={m} lesson={l} token={token} className={cls?.name || ""} color={cls?.color} onPresent={onPresent} />)}</ul>
      </Section>}

      {l.students && <Section icon={<Users className="h-4 w-4" />} title="Students" count={l.students.length}>
        {!l.students.length ? <p className="text-sm text-slate-400">No students on this lesson.</p> : <>
          <div className="mb-2 flex flex-wrap gap-1.5">{Object.entries(l.students.reduce<Record<string, number>>((n, s) => { if (s.status) n[s.status] = (n[s.status] ?? 0) + 1; return n; }, {})).map(([k, n]) => <span key={k} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${MARK_LOOK[k] ?? "bg-slate-100"}`}>{k}: {n}</span>)}</div>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl ring-1 ring-slate-200" data-testid="public-students">{l.students.map((s) => <li key={s.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-sm">
            <span className="min-w-[9rem] flex-1 font-semibold text-slate-900">{s.name}</span>
            {s.status && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${MARK_LOOK[s.status] ?? "bg-slate-100"}`}>{s.status}</span>}
            {s.score && <span className="text-xs tabular-nums text-slate-600">Score {s.score}</span>}
            {s.participation && <span className="text-xs text-slate-500">Participation: {s.participation}</span>}
            {s.behavior && <span className="text-xs text-slate-500">Behavior: {s.behavior}</span>}
            {s.note && <p className="w-full text-xs text-slate-600">{s.note}</p>}
          </li>)}</ul>
        </>}
      </Section>}

      {l.notes && l.notes.length > 0 && <Section icon={<NotebookPen className="h-4 w-4" />} title="Teacher notes" count={l.notes.length}>
        <div className="space-y-2.5">{l.notes.map((n, i) => <div key={i} className="rounded-2xl bg-amber-50/70 p-3.5 ring-1 ring-amber-100"><p className="text-[12px] font-bold text-amber-900">{n.title}{n.date ? ` · ${nice(n.date, { month: "short", day: "numeric" })}` : ""}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{n.text}</p></div>)}</div>
      </Section>}

      {!l.parts.length && !l.materials.length && !l.stopped && !l.students && !l.notes?.length && <p className="border-t border-slate-100 px-6 py-4 text-sm text-slate-400">Nothing written for this lesson yet.</p>}
    </div>
  </article>;
}

const btn = "inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50";
function Material({ m, lesson, token, className, color, onPresent }: { m: ShareMaterial; lesson: ShareLesson; token: string; className: string; color?: string; onPresent: (s: GenSlide[]) => void }) {
  const href = m.file ? `${API_BASE}/api/public/lesson-plans/${encodeURIComponent(token)}/file/${encodeURIComponent(lesson.id)}/${encodeURIComponent(m.id)}` : m.url;
  const key = m.kind === "answerKey";
  const icon = m.slides || m.kind === "slides" ? <Presentation className="h-5 w-5" /> : m.url && !m.file ? <Link2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />;
  const tint = m.slides || m.kind === "slides" ? "bg-amber-50 text-amber-700" : key ? "bg-rose-50 text-rose-700" : m.url && !m.file ? "bg-sky-50 text-sky-700" : "bg-teal-50 text-teal-700";
  return <li className="flex flex-col rounded-2xl p-3 ring-1 ring-slate-200" data-testid="public-material">
    <div className="flex items-start gap-3">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tint}`}>{icon}</span>
      <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold leading-snug text-slate-900">{m.name}</p><p className="text-xs text-slate-500">{m.kindLabel}{m.worksheet || m.slides ? " · made in the app" : ""}{m.url && !m.file ? ` · ${(() => { try { return new URL(m.url).hostname.replace(/^www\./, ""); } catch { return "link"; } })()}` : ""}</p></div>
    </div>
    {m.text && !m.worksheet && !m.slides && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-2.5 text-sm leading-6 text-slate-700">{m.text}</p>}
    <div className="mt-2.5 flex flex-wrap gap-1.5 print:hidden">
      {href && <a href={href} target="_blank" rel="noopener" className={btn}><ExternalLink className="h-3.5 w-3.5" />Open</a>}
      {m.worksheet && <>
        <button type="button" className={btn} onClick={() => viewHtml(worksheetHtml(m.worksheet!, { answers: key, className }))}><Eye className="h-3.5 w-3.5" />View</button>
        <button type="button" className={btn} onClick={() => printHtml(worksheetHtml(m.worksheet!, { answers: key, className }))}><Printer className="h-3.5 w-3.5" />Print</button>
        <button type="button" className={btn} onClick={() => downloadWorksheetDoc(m.worksheet!, key, className)}><Download className="h-3.5 w-3.5" />Word</button>
      </>}
      {m.slides && <>
        <button type="button" className={btn} onClick={() => onPresent(m.slides!)}><Maximize2 className="h-3.5 w-3.5" />Present</button>
        <button type="button" className={btn} onClick={() => downloadPptx(m.name, m.slides!, color)}><Download className="h-3.5 w-3.5" />PowerPoint</button>
      </>}
    </div>
  </li>;
}

function Slideshow({ slides, onClose }: { slides: GenSlide[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const s = slides[Math.min(i, slides.length - 1)];
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (["ArrowRight", " ", "PageDown"].includes(e.key)) setI((n) => Math.min(slides.length - 1, n + 1)); if (["ArrowLeft", "PageUp"].includes(e.key)) setI((n) => Math.max(0, n - 1)); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [slides.length, onClose]);
  return <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white" role="dialog" aria-label="Slides" data-testid="public-slideshow">
    <div className="flex items-center justify-between px-4 py-3 text-sm text-white/70"><span>{i + 1} / {slides.length}</span><button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button></div>
    <div className="flex flex-1 items-center justify-center px-6"><div className="w-full max-w-4xl">
      <h2 className="text-3xl font-bold leading-tight sm:text-5xl">{s.title}</h2>
      {s.bullets.length > 0 && <ul className="mt-6 space-y-3 text-xl leading-relaxed text-white/90 sm:text-2xl">{s.bullets.map((b, j) => <li key={j} className="flex gap-3"><span className="mt-3 h-2 w-2 shrink-0 rounded-full bg-teal-400" />{b}</li>)}</ul>}
    </div></div>
    <div className="flex justify-center gap-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="min-h-11 rounded-full bg-white/10 px-5 font-semibold disabled:opacity-40">Back</button>
      <button type="button" disabled={i >= slides.length - 1} onClick={() => setI(i + 1)} className="min-h-11 rounded-full bg-teal-500 px-5 font-semibold text-slate-950 disabled:opacity-40">Next</button>
    </div>
  </div>;
}
