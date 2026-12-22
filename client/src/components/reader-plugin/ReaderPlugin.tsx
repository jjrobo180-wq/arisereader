// The Arise Reader plugin, inside every hub (#/pro?app=reader; shared/readerPlugin.ts says what it is).
// The owner's pick, Dec 22, 2026: "The Collection", the best of five layouts in one, in the hub's default look.
// Teachers and the admin get the class Overview built here, and the Reader's own pages behind the tabs
// (components/teacher-hub/HubReaderTools.tsx). Parents get their children's reading (components/family-hub/Reader.tsx).
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronDown, ClipboardCheck, Inbox, LayoutGrid, List, MessageSquare, Search, Trophy, UserPlus, Users, X, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { hubNightOn } from "@/lib/hubNight";
import { useAdvisoryChallenge } from "@/lib/advisoryChallenge";
import { useTopReader } from "@/lib/topReader";
import { dayLabel, ordinal } from "@shared/advisoryChallenge";
import { nameWords } from "@shared/classTeachers";
import { topReaderDates, topReaderWinners } from "@shared/topReader";
import {
  READER_PLUGIN_TABS, STATUS_LABEL, byPoints, classGlance, cleanStudents, countLines, filterRoster, greeting, helloName, isReaderPluginTab, needsToday,
  readerRole, shortSchool, studentStatus, waitingFor, type BoardCard, type ClassStudent, type ReaderPluginTab, type RosterFilter, type StudentStatus,
} from "@shared/readerPlugin";
import type { HubTab } from "@shared/teacherHub";

const ReaderTools = lazy(() => import("@/components/teacher-hub/HubReaderTools"));
const ParentReader = lazy(() => import("@/components/family-hub/Reader"));

const TAB_KEY = "reader_plugin_tab";
const ink = "text-[#232139]";
const card = "rounded-[1.25rem] border border-[#e7e8f0] bg-white shadow-[0_8px_28px_#17152b08]";
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50";
const COLORS = ["#f97316", "#3b82f6", "#ec4899", "#10b981", "#8b5cf6", "#eab308", "#06b6d4", "#ef4444"];
const STATUS_TONE: Record<StudentStatus, string> = { track: "bg-emerald-50 text-emerald-700", waiting: "bg-violet-50 text-violet-700", nudge: "bg-amber-50 text-amber-800" };

function Loading({ what }: { what: string }) {
  return <div className="flex min-h-[30vh] items-center justify-center gap-3 text-sm font-semibold text-slate-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-violet-600 border-t-transparent" />{what}</div>;
}

function Head({ title, blurb, actions }: { title: string; blurb: string; actions?: ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      <p className="mb-2 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7]">Arise Reader</p>
      <h1 className={`text-3xl font-black tracking-tight sm:text-4xl ${ink}`}>{title}<span className="text-[#7866e1]">.</span></h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{blurb}</p>
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>;
}

export default function ReaderPlugin() {
  const { user } = useAuth();
  const role = readerRole(user);
  // Signing in as someone else starts clean.
  if (role === "staff") return <StaffReader key={user?.id} />;
  if (role === "parent") return <ParentView key={user?.id} />;
  return <div className="space-y-6" data-testid="reader-plugin">
    <Head title="Arise Reader" blurb="Reading quizzes, points and challenges for a class or a family." />
    <div className={`${card} flex flex-col items-center px-6 py-10 text-center`}>
      <span className="rounded-2xl bg-violet-50 p-4 text-violet-600"><BookOpen className="h-7 w-7" /></span>
      <p className={`mt-4 text-lg font-extrabold ${ink}`}>Arise Reader comes with a teacher or parent account</p>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">Teachers see their class here: who's reading, what needs approving and grading, and the school's reading challenges. Parents see their children's reading.</p>
    </div>
  </div>;
}

/** A parent: their children's reading, under the same heading. */
function ParentView() {
  const { user } = useAuth();
  const [flash, setFlash] = useState("");
  useEffect(() => { if (!flash) return; const t = window.setTimeout(() => setFlash(""), 3200); return () => window.clearTimeout(t); }, [flash]);
  const hello = helloName(user?.displayName);
  return <div className="space-y-6" data-testid="reader-plugin">
    <Head title={`${greeting(new Date().getHours())}${hello ? `, ${hello}` : ""}`} blurb={`${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · your children's reading, quizzes and points.`} />
    {flash && <p role="status" className="rounded-xl bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800">{flash}</p>}
    <Suspense fallback={<Loading what="Opening your children's reading…" />}><ParentReader say={setFlash} night={hubNightOn()} /></Suspense>
  </div>;
}

type Data = { students: ClassStudent[]; joining: any[]; gradeChanges: any[]; answers: any[]; answersPending: number; books: any[]; locked: boolean };

function StaffReader() {
  const { user, token } = useAuth();
  const [tab, setTabState] = useState<ReaderPluginTab>(() => { try { const t = sessionStorage.getItem(TAB_KEY); return isReaderPluginTab(t) ? t : "reader"; } catch { return "reader"; } });
  const top = useRef<HTMLDivElement>(null);
  const setTab = (t: ReaderPluginTab) => {
    setTabState(t);
    try { sessionStorage.setItem(TAB_KEY, t); } catch { /* this visit only */ }
    top.current?.scrollIntoView({ block: "start" });
  };
  const [school, setSchool] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [flash, setFlash] = useState<{ good: boolean; text: string } | null>(null);
  useEffect(() => { if (!flash) return; const t = window.setTimeout(() => setFlash(null), 3200); return () => window.clearTimeout(t); }, [flash]);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const r = await fetch(`${API_BASE}${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(d?.message || "Something went wrong. Please try again."); e.code = d?.code; throw e; }
    return d;
  }, [token]);

  const load = useCallback(async () => {
    let locked = false;
    const safe = <T,>(p: Promise<T>, fallback: T) => p.catch((e) => { if (e?.code === "premium_required") locked = true; return fallback; });
    const [mine, waiting, grades, books, review] = await Promise.all([
      safe(request("/api/teacher/students"), []),
      safe(request("/api/teacher/pending-students"), []),
      safe(request("/api/grade-change-requests"), { requests: [] }),
      safe(request("/api/teacher-admin/book-requests"), { requests: [] }),
      safe(request("/api/comprehension/review?limit=20"), { pending: 0, items: [] }),
    ]);
    setData({
      students: cleanStudents(mine), joining: Array.isArray(waiting) ? waiting : [], gradeChanges: Array.isArray(grades?.requests) ? grades.requests : [],
      books: Array.isArray(books?.requests) ? books.requests : [], answers: Array.isArray(review?.items) ? review.items : [], answersPending: Number(review?.pending) || 0, locked,
    });
  }, [request]);

  useEffect(() => { if (tab === "reader") void load(); }, [tab, load]);
  useEffect(() => {
    if (!user?.schoolId) return;
    request("/api/schools").then((list: any[]) => {
      const s = Array.isArray(list) ? list.find((x) => x.id === user.schoolId) : null;
      if (s?.name) setSchool(shortSchool(String(s.name)));
    }).catch(() => {});
  }, [user?.schoolId, request]);

  const board = useMemo(() => needsToday(data ?? {}), [data]);
  const approveCount = (data?.joining.length ?? 0) + (data?.gradeChanges.length ?? 0);
  const gradeCount = Math.max(data?.answersPending ?? 0, data?.answers.filter((a) => a.status !== "graded").length ?? 0);
  const badge = (id: ReaderPluginTab) => (id === "readerApprovals" ? approveCount : id === "readerQuizzes" ? gradeCount : 0);

  const act = async (c: BoardCard, yes: boolean) => {
    try {
      if (c.kind === "join") { await request(`/api/teacher/approve/${c.id}`, { method: "POST" }); setFlash({ good: true, text: `${c.title} joined your class.` }); }
      else if (c.kind === "grade-change") { await request(`/api/grade-change-requests/${c.id}`, { method: "POST", body: JSON.stringify({ action: yes ? "approve" : "deny" }) }); setFlash({ good: true, text: yes ? "Grade change approved." : "Grade change denied." }); }
      else if (c.kind === "book") { await request("/api/notifications/mark-seen", { method: "POST", body: JSON.stringify({ id: c.id }) }); setFlash({ good: true, text: "Book request marked done." }); }
      await load();
    } catch (e) { setFlash({ good: false, text: e instanceof Error ? e.message : "That didn't go through. Please try again." }); }
  };

  const hello = helloName(user?.displayName);
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const students = data?.students.length ?? 0;
  const blurb = [today, school, data ? `${students} ${students === 1 ? "student" : "students"}` : ""].filter(Boolean).join(" · ");

  return <div className="space-y-5" data-testid="reader-plugin" ref={top}>
    <Head title={`${greeting(new Date().getHours())}${hello ? `, ${hello}` : ""}`} blurb={blurb}
      actions={<>
        <button type="button" className={`${btn} bg-[#6e5ae0] text-white hover:bg-[#5948c8]`} onClick={() => setTab("readerLive")} data-testid="reader-plugin-live"><Zap className="h-4 w-4" />Start a live quiz</button>
        <button type="button" className={`${btn} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`} onClick={() => setTab("readerStudents")}><UserPlus className="h-4 w-4" />Add students</button>
      </>} />
    <Tabs tab={tab} setTab={setTab} badge={badge} />
    {flash && <p role="status" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${flash.good ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{flash.text}</p>}
    {tab === "reader"
      ? (data ? <Overview data={data} board={board} approveCount={approveCount} gradeCount={gradeCount} act={act} setTab={setTab} /> : <Loading what="Opening your class…" />)
      : <Suspense fallback={<Loading what="Opening…" />}><ReaderTools key={tab} tab={tab} openTab={(t: HubTab) => { if (isReaderPluginTab(t)) setTab(t); }} night={hubNightOn()} /></Suspense>}
  </div>;
}

/** The Reader's pages, in the hub's gray tab bar. Pages past the first few sit under More. */
function Tabs({ tab, setTab, badge }: { tab: ReaderPluginTab; setTab: (t: ReaderPluginTab) => void; badge: (t: ReaderPluginTab) => number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const main = READER_PLUGIN_TABS.filter((t) => !("more" in t));
  const more = READER_PLUGIN_TABS.filter((t) => "more" in t);
  const inMore = more.find((t) => t.id === tab);
  const item = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${on ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-900"}`;
  return <div className="relative">
    <nav role="tablist" aria-label="Arise Reader" className="flex gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {main.map((t, i) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`reader-plugin-tab-${t.id}`}
        className={`${item(tab === t.id)} ${i > 2 ? "hidden sm:inline-flex" : ""}`}>
        {t.label}{!!badge(t.id) && <span className="rounded-full bg-violet-100 px-1.5 text-[11px] font-bold leading-5 text-violet-700">{badge(t.id)}</span>}
      </button>)}
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={`${item(!!inMore)} ml-auto`} data-testid="reader-plugin-more">
        {inMore ? inMore.label : "More"}<ChevronDown className="h-4 w-4" />
      </button>
    </nav>
    {open && <>
      <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
        {[...main.slice(3).map((t) => ({ ...t, phoneOnly: true })), ...more.map((t) => ({ ...t, phoneOnly: false }))].map((t) =>
          <button key={t.id} type="button" role="menuitem" onClick={() => { setOpen(false); setTab(t.id); }}
            className={`${t.phoneOnly ? "flex sm:hidden" : "flex"} w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${tab === t.id ? "bg-violet-50 text-violet-800" : "text-slate-700 hover:bg-slate-50"}`}>
            {t.label}{!!badge(t.id) && <span className="rounded-full bg-violet-100 px-1.5 text-[11px] font-bold leading-5 text-violet-700">{badge(t.id)}</span>}
          </button>)}
      </div>
    </>}
  </div>;
}

function Overview({ data, board, approveCount, gradeCount, act, setTab }: { data: Data; board: ReturnType<typeof needsToday>; approveCount: number; gradeCount: number; act: (c: BoardCard, yes: boolean) => Promise<void>; setTab: (t: ReaderPluginTab) => void }) {
  const oldest = [...data.joining, ...data.gradeChanges].map((r) => r.createdAt || r.created_at).filter(Boolean).sort()[0];
  const newest = [...data.books].map((b) => b.createdAt).filter(Boolean).sort().pop();
  const lines = countLines({ students: data.students.length, reading: data.students.filter((s) => s.quizzes > 0).length, approve: approveCount, grade: gradeCount, books: data.books.length, oldestApprove: waitingFor(oldest), newestBook: waitingFor(newest) });
  const counts: Array<{ label: string; value: number; line: string; dot: string; go: ReaderPluginTab }> = [
    { label: "My students", value: data.students.length, line: lines.students, dot: "#4f46e5", go: "readerStudents" },
    { label: "To approve", value: approveCount, line: lines.approve, dot: "#7c3aed", go: "readerApprovals" },
    { label: "To grade", value: gradeCount, line: lines.grade, dot: "#ea580c", go: "readerQuizzes" },
    { label: "Book requests", value: data.books.length, line: lines.books, dot: "#0891b2", go: "readerApprovals" },
  ];
  const waitingIds = useMemo(() => new Set<number>(data.answers.filter((a) => a.status !== "graded").map((a) => Number(a.studentId))), [data.answers]);
  return <div className="space-y-5">
    {data.locked && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Your school's Arise Reader plan isn't active, so some of your class can't be shown. Ask your school's Arise admin.</p>}
    <div className={`${card} grid grid-cols-2 overflow-hidden sm:grid-cols-4`} data-testid="reader-plugin-counts">
      {counts.map((c, i) => <button key={c.label} type="button" onClick={() => setTab(c.go)}
        className={`flex flex-col gap-0.5 px-4 py-3.5 text-left transition hover:bg-slate-50 ${i % 2 ? "border-l border-[#f0f0f5]" : ""} ${i > 1 ? "border-t border-[#f0f0f5] sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}>
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-500"><i className="h-[7px] w-[7px] rounded-full" style={{ background: c.dot }} />{c.label}</span>
        <b className={`text-[26px] font-black leading-tight ${ink}`}>{c.value}</b>
        <small className="text-[11px] font-semibold text-slate-400">{c.line}</small>
      </button>)}
    </div>
    <Challenges />
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className={`text-base font-extrabold ${ink}`}>Needs you today</h2>
        <span className="text-xs font-bold text-violet-700">{board.some((c) => c.total) ? "Tap Yes and it's done" : ""}</span>
      </div>
      {board.every((c) => !c.total)
        ? <div className={`${card} flex items-center gap-3 px-5 py-4 text-sm text-slate-600`}><span className="rounded-xl bg-emerald-50 p-2 text-emerald-600"><Check className="h-5 w-5" /></span>Nothing is waiting on you. Nice work.</div>
        : <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible">
          {board.map((col) => <div key={col.id} className="w-[78%] shrink-0 snap-start rounded-2xl bg-slate-100/80 p-2 sm:w-auto" data-testid={`reader-plugin-col-${col.id}`}>
            <h3 className="flex items-center justify-between px-1.5 pb-2 pt-1 text-[13px] font-extrabold text-slate-700">{col.title}<span className="font-bold text-slate-400">{col.total}</span></h3>
            <div className="space-y-2">
              {col.cards.map((c) => <BoardItem key={c.key} card={c} act={act} setTab={setTab} />)}
              {col.more > 0 && <button type="button" onClick={() => setTab(col.id === "grade" ? "readerQuizzes" : "readerApprovals")} className="w-full rounded-xl bg-white px-3 py-2.5 text-left text-[13px] font-bold text-slate-700 shadow-sm">+{col.more} more</button>}
              {!col.total && <p className="px-2 pb-2 text-[13px] text-slate-400">All done</p>}
            </div>
          </div>)}
        </div>}
    </section>
    <div className="grid gap-3 sm:grid-cols-2">
      <Glance students={data.students} />
      <TopReaders students={data.students} />
    </div>
    <Roster students={data.students} waitingIds={waitingIds} setTab={setTab} />
  </div>;
}

function BoardItem({ card: c, act, setTab }: { card: BoardCard; act: (c: BoardCard, yes: boolean) => Promise<void>; setTab: (t: ReaderPluginTab) => void }) {
  const [busy, setBusy] = useState(false);
  const run = async (yes: boolean) => { setBusy(true); try { await act(c, yes); } finally { setBusy(false); } };
  const small = "inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-extrabold disabled:opacity-50";
  return <div className="rounded-xl bg-white px-3 py-2.5 shadow-sm">
    <b className={`block truncate text-[13px] font-extrabold ${ink}`}>{c.title}</b>
    <span className="block truncate text-xs text-slate-500">{c.sub}</span>
    <div className="mt-2 flex gap-1.5">
      {c.kind === "join" && <button type="button" disabled={busy} onClick={() => void run(true)} className={`${small} bg-emerald-50 text-emerald-700`}><Check className="h-3.5 w-3.5" />Yes</button>}
      {c.kind === "grade-change" && <>
        <button type="button" disabled={busy} onClick={() => void run(true)} className={`${small} bg-emerald-50 text-emerald-700`}><Check className="h-3.5 w-3.5" />Yes</button>
        <button type="button" disabled={busy} onClick={() => void run(false)} className={`${small} bg-slate-100 text-slate-600`}><X className="h-3.5 w-3.5" />No</button>
      </>}
      {c.kind === "answer" && <button type="button" onClick={() => setTab("readerQuizzes")} className={`${small} bg-violet-50 text-violet-700`}><ClipboardCheck className="h-3.5 w-3.5" />Grade</button>}
      {c.kind === "book" && <>
        <button type="button" onClick={() => setTab("readerCatalog")} className={`${small} bg-cyan-50 text-cyan-800`}><Search className="h-3.5 w-3.5" />Find it</button>
        <button type="button" disabled={busy} onClick={() => void run(true)} className={`${small} bg-slate-100 text-slate-600`}><Check className="h-3.5 w-3.5" />Done</button>
      </>}
    </div>
  </div>;
}

/** The school's two races as slim notes; tapping one shows its standings. */
function Challenges() {
  const { user, token } = useAuth();
  const challenge = useAdvisoryChallenge(token);
  const topReader = useTopReader(token);
  const [open, setOpen] = useState<"race" | "advisory" | null>(null);
  const mine = useMemo(() => {
    if (!challenge?.challenge || !user) return null;
    const words = nameWords(user.displayName || "");
    const last = words[words.length - 1];
    if (!last) return null;
    return challenge.standings.find((s) => [s.name, ...(s.advisories || [])].some((name) => name.toLowerCase().split(/\s*&\s*/).some((n) => n === last))) || null;
  }, [challenge, user]);
  const race = topReader?.challenge;
  const adv = challenge?.challenge;
  if (!race && !adv) return null;
  const note = "flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-[13px]";
  return <div className="space-y-2">
    <div className="grid gap-2.5 sm:grid-cols-2">
      {race && topReader && <button type="button" onClick={() => setOpen(open === "race" ? null : "race")} aria-expanded={open === "race"} className={`${note} bg-emerald-50 text-emerald-900`} data-testid="reader-plugin-race">
        <Trophy className="h-4 w-4 shrink-0 text-emerald-600" />
        <span className="min-w-0 flex-1"><b className="font-extrabold">{race.title}</b> · {race.phase === "over"
          ? `winners: ${topReaderWinners(topReader.standings, race.winners).map((w) => w.name).join(", ") || "no one scored"}`
          : `top ${race.winners} win ${race.prize}`}<span className="block text-xs text-emerald-800/70">{topReaderDates(race)} · {topReader.racers.toLocaleString()} scored so far</span></span>
        <span className="shrink-0 text-xs font-extrabold text-emerald-700">Leaders</span>
      </button>}
      {adv && challenge && <button type="button" onClick={() => setOpen(open === "advisory" ? null : "advisory")} aria-expanded={open === "advisory"} className={`${note} bg-amber-50 text-amber-950`} data-testid="reader-plugin-advisory">
        <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="min-w-0 flex-1"><b className="font-extrabold">{adv.title}</b> · {mine && mine.points > 0 ? `your advisory is ${ordinal(mine.rank)} of ${challenge.standings.length}` : `${challenge.standings.length} advisories racing`}
          <span className="block text-xs text-amber-900/70">{adv.phase === "live" ? (adv.daysLeft ? `${adv.daysLeft} ${adv.daysLeft === 1 ? "day" : "days"} left` : "Last day") : adv.phase === "soon" ? `Starts ${dayLabel(adv.starts, true)}` : `Prize day ${dayLabel(adv.prizeDay, true)}`}</span></span>
        <span className="shrink-0 text-xs font-extrabold text-amber-700">Standings</span>
      </button>}
    </div>
    {open && <div className={`${card} px-4 py-2`}>
      {(open === "race" ? (topReader?.standings ?? []).slice(0, 5).map((r) => ({ key: `${r.rank}${r.name}`, rank: r.rank, name: r.name, points: r.points, me: false }))
        : (challenge?.standings ?? []).slice(0, 5).map((s) => ({ key: s.name, rank: s.rank, name: s.name, points: s.points, me: s.name === mine?.name })))
        .map((r) => <div key={r.key} className={`flex items-center gap-3 border-b border-slate-100 py-2 text-sm last:border-0 ${r.me ? "font-extrabold" : ""}`}>
          <span className="w-8 text-xs font-bold text-slate-400">{ordinal(r.rank)}</span><span className="min-w-0 flex-1 truncate text-slate-800">{r.name}{r.me ? " (yours)" : ""}</span><b className="text-slate-900">{Math.round(r.points).toLocaleString()} pts</b>
        </div>)}
      {open === "race" && !(topReader?.standings ?? []).length && <p className="py-2 text-sm text-slate-500">No one has scored yet.</p>}
    </div>}
  </div>;
}

function Glance({ students }: { students: ClassStudent[] }) {
  const g = classGlance(students);
  const bar = (v: number, max: number, color: string) => <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100"><i className="block h-full rounded-full" style={{ width: `${max ? Math.min(100, Math.round((v / max) * 100)) : 0}%`, background: color }} /></span>;
  return <section className={`${card} p-4`} data-testid="reader-plugin-glance">
    <h3 className="flex justify-between text-[13px] font-extrabold text-slate-600">Your class at a glance<span className={ink}>{g.points.toLocaleString()} pts</span></h3>
    <div className="mt-3 space-y-3 text-sm">
      <div><span className="flex justify-between text-slate-600">Reading (took a quiz)<b className={ink}>{g.reading} of {g.students}</b></span>{bar(g.reading, g.students, "#6e5ae0")}</div>
      <div><span className="flex justify-between text-slate-600">Quizzes passed<b className={ink}>{g.passed} of {g.quizzes}</b></span>{bar(g.passed, g.quizzes, "#10b981")}</div>
      <div><span className="flex justify-between text-slate-600">Pass rate<b className={ink}>{g.passRate}%</b></span>{bar(g.passRate, 100, "#f59e0b")}</div>
    </div>
  </section>;
}

function TopReaders({ students }: { students: ClassStudent[] }) {
  const top = byPoints(students).filter((s) => s.points > 0).slice(0, 3);
  return <section className={`${card} p-4`} data-testid="reader-plugin-top">
    <h3 className="flex justify-between text-[13px] font-extrabold text-slate-600">Top readers<span className="text-slate-400">by points</span></h3>
    {top.length ? <ol className="mt-2">{top.map((s, i) => <li key={s.id} className="flex items-center gap-3 border-b border-slate-100 py-2 last:border-0">
      <span className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-black text-white" style={{ background: COLORS[i] }}>{i + 1}</span>
      <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{s.name}</span><b className={`text-sm ${ink}`}>{Math.round(s.points).toLocaleString()} pts</b>
    </li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No points yet. The first quiz passed puts a reader here.</p>}
  </section>;
}

/** The class list: a table or cards, with quick filters and a search. */
function Roster({ students, waitingIds, setTab }: { students: ClassStudent[]; waitingIds: ReadonlySet<number>; setTab: (t: ReaderPluginTab) => void }) {
  const [view, setView] = useState<"table" | "cards">(() => { try { return localStorage.getItem("reader_plugin_view") === "cards" ? "cards" : "table"; } catch { return "table"; } });
  const pick = (v: "table" | "cards") => { setView(v); try { localStorage.setItem("reader_plugin_view", v); } catch { /* this visit */ } };
  const [filter, setFilter] = useState<RosterFilter>("all");
  const [q, setQ] = useState("");
  const list = filterRoster(students, filter, waitingIds, q);
  const nudge = students.filter((s) => studentStatus(s, waitingIds) === "nudge").length;
  const max = Math.max(1, ...students.map((s) => s.points));
  const initial = (n: string) => n.trim().charAt(0).toUpperCase() || "?";
  const chip = (on: boolean) => `rounded-lg px-2.5 py-1 text-xs font-bold ${on ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600"}`;
  return <section className={`${card} px-4 pb-3 pt-3 sm:px-5`} data-testid="reader-plugin-roster">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className={`text-base font-extrabold ${ink}`}>My students</h2>
      <div className="ml-auto flex rounded-xl bg-slate-100 p-0.5" role="tablist" aria-label="Show students as">
        <button type="button" role="tab" aria-selected={view === "table"} onClick={() => pick("table")} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${view === "table" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><List className="h-3.5 w-3.5" />Table</button>
        <button type="button" role="tab" aria-selected={view === "cards"} onClick={() => pick("cards")} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${view === "cards" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><LayoutGrid className="h-3.5 w-3.5" />Cards</button>
      </div>
    </div>
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={() => setFilter("all")} className={chip(filter === "all")}>All {students.length}</button>
      <button type="button" onClick={() => setFilter("nudge")} className={chip(filter === "nudge")}>Needs a nudge {nudge}</button>
      <button type="button" onClick={() => setFilter("top")} className={chip(filter === "top")}>Top 10</button>
      <label className="relative ml-auto w-full sm:w-48"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a student" aria-label="Find a student" className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-xs outline-none focus:border-violet-400" /></label>
    </div>
    {!students.length ? <div className="flex flex-col items-center py-8 text-center"><span className="rounded-2xl bg-violet-50 p-3 text-violet-600"><Users className="h-6 w-6" /></span><p className={`mt-3 font-extrabold ${ink}`}>No students yet</p><button type="button" onClick={() => setTab("readerStudents")} className={`${btn} mt-3 bg-[#6e5ae0] text-white`}><UserPlus className="h-4 w-4" />Add students</button></div>
      : !list.length ? <p className="py-6 text-center text-sm text-slate-500">No one matches.</p>
      : view === "table" ? <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[30rem] text-sm">
        <thead><tr className="text-left text-[11px] font-bold uppercase tracking-wide text-slate-400"><th className="py-2 pr-2 font-bold">Student</th><th className="px-2 font-bold">Points</th><th className="px-2 font-bold">Quizzes passed</th><th className="pl-2 font-bold">Status</th></tr></thead>
        <tbody>{list.slice(0, 40).map((s, i) => { const st = studentStatus(s, waitingIds); return <tr key={s.id} className="border-t border-slate-100">
          <td className="py-2 pr-2"><span className="flex items-center gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-black text-white" style={{ background: COLORS[i % COLORS.length] }}>{initial(s.name)}</span><span className="truncate text-slate-800">{s.name}</span></span></td>
          <td className="px-2"><span className="flex items-center gap-2"><span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100"><i className="block h-full rounded-full bg-[#6e5ae0]" style={{ width: `${Math.round((s.points / max) * 100)}%` }} /></span><span className="tabular-nums text-slate-700">{Math.round(s.points)}</span></span></td>
          <td className="px-2 tabular-nums text-slate-700">{s.passed} of {s.quizzes}</td>
          <td className="pl-2"><span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[st]}`}>{STATUS_LABEL[st]}</span></td>
        </tr>; })}</tbody>
      </table></div>
      : <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{list.slice(0, 40).map((s, i) => { const st = studentStatus(s, waitingIds); return <div key={s.id} className="rounded-2xl border border-slate-100 p-3">
        <span className="grid h-8 w-8 place-items-center rounded-full text-xs font-black text-white" style={{ background: COLORS[i % COLORS.length] }}>{initial(s.name)}</span>
        <b className={`mt-2 block truncate text-sm font-extrabold ${ink}`}>{s.name}</b>
        <span className="block text-xs text-slate-500">{Math.round(s.points)} pts · {s.passed} passed</span>
        <span className={`mt-2 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[st]}`}>{STATUS_LABEL[st]}</span>
      </div>; })}</div>}
    {list.length > 40 && <button type="button" onClick={() => setTab("readerStudents")} className="mt-2 w-full rounded-xl py-2 text-sm font-bold text-violet-700 hover:bg-violet-50">See all {list.length} in Students</button>}
    <div className="mt-2 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
      <button type="button" onClick={() => setTab("readerParents")} className={`${btn} min-h-9 bg-cyan-50 text-cyan-800`}><MessageSquare className="h-4 w-4" />Message parents</button>
      <button type="button" onClick={() => setTab("readerApprovals")} className={`${btn} min-h-9 bg-violet-50 text-violet-700`}><Inbox className="h-4 w-4" />Approvals</button>
    </div>
  </section>;
}
