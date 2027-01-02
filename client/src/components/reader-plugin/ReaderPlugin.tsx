// The Arise Reader plugin, inside every hub (#/pro?app=reader; shared/readerPlugin.ts says what it is).
// The owner's pick, Dec 22, 2026: "The Collection", the best of five layouts in one, in the hub's default look,
// with every page and setting of the Reader (the owner: "I need every page, every setting on the plugin"):
// a teacher's whole menu, the admin console with each part of its Settings (Banners included), and a parent's.
// The pages are the Reader's own: its tabs (components/teacher-hub/HubReaderTools.tsx), the admin console
// (components/teacher-hub/HubReader.tsx), English learners, Help & FAQ, What's new and Para Team; the
// Overview, Advisory Challenge, Leaderboard and the parent pages are drawn here, in the hub's light look.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, Check, ChevronDown, ClipboardCheck, Heart, Inbox, LayoutGrid, List, MessageSquare, Search, Trophy, UserPlus, Users, X, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { appHref } from "@/lib/hubs";
import { hubNightOn } from "@/lib/hubNight";
import { isNativeApp } from "@/lib/nativeApp";
import { usePrizeEligible } from "@/lib/prizeEligible";
import { useAdvisoryChallenge } from "@/lib/advisoryChallenge";
import { useTopReader } from "@/lib/topReader";
import { SupportMenuItem } from "@/components/SupportArise";
import { challengeEnded, dayLabel, ordinal, type ChallengeView } from "@shared/advisoryChallenge";
import { nameWords } from "@shared/classTeachers";
import { topReaderDates, topReaderWinners, type TopReaderView } from "@shared/topReader";
import { HOW_TO, KIT, PRIZES } from "@shared/readerKit";
import type { AdminSection, SettingsSection } from "@/lib/adminSections";
import type { HelpOpen } from "@shared/readerHelp";
import {
  READER_GROUPS, STATUS_LABEL, byPoints, classGlance, cleanStudents, countLines, filterRoster, greeting, helloName, isReaderPage, isToolTab, needsToday,
  readerPages, readerRole, shortSchool, studentStatus, waitingFor, type BoardCard, type ClassStudent, type ReaderPage, type RosterFilter, type StudentStatus,
} from "@shared/readerPlugin";
import type { HubTab } from "@shared/teacherHub";

declare const __TODO_APP__: boolean | undefined;
/** The To Do iPhone app (vite.todo.config.ts) has no website-only pages. */
const IN_TODO_APP = typeof __TODO_APP__ !== "undefined" && !!__TODO_APP__;

const ReaderTools = lazy(() => import("@/components/teacher-hub/HubReaderTools"));
const ParentReader = lazy(() => import("@/components/family-hub/Reader"));
const AdminConsole = lazy(() => import("@/components/teacher-hub/HubReader").then((m) => ({ default: m.AdminTab })));
const EnglishStaff = lazy(() => import("@/components/english/EnglishStaff"));
const ReaderHelp = lazy(() => import("@/components/reader/ReaderHelp"));
const WhatsNew = lazy(() => import("@/pages/WhatsNew"));
const ParaTeamInHub = lazy(() => import("@/pages/ParaTeam").then((m) => ({ default: m.ParaTeamInHub })));

type Go = string;
const PAGE_KEY = "reader_plugin_page";
const ink = "text-[#232139]";
const card = "rounded-[1.25rem] border border-[#e7e8f0] bg-white shadow-[0_8px_28px_#17152b08]";
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50";
const COLORS = ["#f97316", "#3b82f6", "#ec4899", "#10b981", "#8b5cf6", "#eab308", "#06b6d4", "#ef4444"];
const STATUS_TONE: Record<StudentStatus, string> = { track: "bg-emerald-50 text-emerald-700", waiting: "bg-violet-50 text-violet-700", nudge: "bg-amber-50 text-amber-800" };
/** The light colors for the Reader pages drawn in its dark colors (English learners, Help & FAQ). */
const LIGHT_VARS = {
  "--rd-card": "#ffffff", "--rd-raised": "#f8f7fc", "--rd-line": "#e7e8f0", "--rd-text": "#232139", "--rd-soft": "#64748b", "--rd-good": "#059669", "--rd-warn": "#b45309",
  "--rd-edge": "#dcdbe6", "--rd-link": "#5b46d6", "--rd-tint": "#f4f2fd", "--rd-strong": "#232139", "--rd-chip": "#6e5ae0", "--rd-chip-text": "#ffffff", "--rd-sub": "#64748b",
  "--rd-good-text": "#065f46", "--rd-warn-text": "#92400e", "--rd-dim": "#cbd5e1", color: "#232139",
} as CSSProperties;

function Loading({ what }: { what: string }) {
  return <div className="flex min-h-[30vh] items-center justify-center gap-3 text-sm font-semibold text-slate-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-violet-600 border-t-transparent" />{what}</div>;
}

function Head({ title, blurb, actions }: { title: string; blurb: string; actions?: ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      <p className="mb-2 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7]">Arise Reader</p>
      <h1 className={`text-3xl font-black tracking-tight sm:text-4xl ${ink}`}>{title}<span className="text-[#7866e1]">.</span></h1>
      {blurb && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{blurb}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>;
}
/** A page's own heading under the menu. */
const PageTitle = ({ children, line }: { children: ReactNode; line?: string }) => <div><h2 className={`text-2xl font-black tracking-tight ${ink}`}>{children}</h2>{line && <p className="mt-1 text-sm text-slate-500">{line}</p>}</div>;

export default function ReaderPlugin() {
  const { user } = useAuth();
  const role = readerRole(user);
  // Signing in as someone else starts clean.
  if (role !== "none") return <ReaderShell key={user?.id} />;
  return <div className="space-y-6" data-testid="reader-plugin">
    <Head title="Arise Reader" blurb="Reading quizzes, points and challenges for a class or a family." />
    <div className={`${card} flex flex-col items-center px-6 py-10 text-center`}>
      <span className="rounded-2xl bg-violet-50 p-4 text-violet-600"><BookOpen className="h-7 w-7" /></span>
      <p className={`mt-4 text-lg font-extrabold ${ink}`}>Arise Reader comes with a teacher or parent account</p>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">Teachers see their class here: who's reading, what needs approving and grading, and the school's reading races. Parents see their children's reading.</p>
    </div>
  </div>;
}

type Data = { students: ClassStudent[]; joining: any[]; gradeChanges: any[]; answers: any[]; answersPending: number; books: any[]; locked: boolean };

function ReaderShell() {
  const { user, token } = useAuth();
  const role = readerRole(user);
  const staff = role === "staff";
  const prizes = usePrizeEligible(role === "parent" ? token : null);
  const pages = useMemo(() => readerPages({ role, isAdmin: !!user?.isAdmin, prizes, app: IN_TODO_APP || isNativeApp() }), [role, user?.isAdmin, prizes]);
  const [page, setPageState] = useState<Go>(() => { try { const t = sessionStorage.getItem(PAGE_KEY); return t || "reader"; } catch { return "reader"; } });
  const shown = isReaderPage(page, pages) ? page : "reader";
  const top = useRef<HTMLDivElement>(null);
  const go = (t: Go) => {
    // Student progress and Polls are pages of their own on the website, as in the Reader.
    if (t === "adminlink:progress" || t === "adminlink:polls") { window.location.assign(appHref(t === "adminlink:progress" ? "/progress" : "/polls")); return; }
    setPageState(t);
    try { sessionStorage.setItem(PAGE_KEY, t); } catch { /* this visit only */ }
    top.current?.scrollIntoView({ block: "start" });
  };
  const [school, setSchool] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [flash, setFlash] = useState<{ good: boolean; text: string } | null>(null);
  useEffect(() => { if (!flash) return; const t = window.setTimeout(() => setFlash(null), 3200); return () => window.clearTimeout(t); }, [flash]);
  const challenge = useAdvisoryChallenge(token);
  const topReader = useTopReader(token);
  // The teacher's own advisory (or combined team), found by their last name ("Ms. Chase" → "Chase & Shuster").
  const mine = useMemo(() => {
    if (!staff || !challenge?.challenge || !user) return null;
    const words = nameWords(user.displayName || "");
    const last = words[words.length - 1];
    if (!last) return null;
    return challenge.standings.find((s) => [s.name, ...(s.advisories || [])].some((name) => name.toLowerCase().split(/\s*&\s*/).some((n) => n === last))) || null;
  }, [challenge, user, staff]);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const r = await fetch(`${API_BASE}${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(d?.message || "Something went wrong. Please try again."); e.code = d?.code; throw e; }
    return d;
  }, [token]);

  const load = useCallback(async () => {
    let locked = false;
    const safe = <T,>(p: Promise<T>, fallback: T) => p.catch((e) => { if (e?.code === "premium_required") locked = true; return fallback; });
    const [mineList, waiting, grades, books, review] = await Promise.all([
      safe(request("/api/teacher/students"), []),
      safe(request("/api/teacher/pending-students"), []),
      safe(request("/api/grade-change-requests"), { requests: [] }),
      safe(request("/api/teacher-admin/book-requests"), { requests: [] }),
      safe(request("/api/comprehension/review?limit=20"), { pending: 0, items: [] }),
    ]);
    setData({
      students: cleanStudents(mineList), joining: Array.isArray(waiting) ? waiting : [], gradeChanges: Array.isArray(grades?.requests) ? grades.requests : [],
      books: Array.isArray(books?.requests) ? books.requests : [], answers: Array.isArray(review?.items) ? review.items : [], answersPending: Number(review?.pending) || 0, locked,
    });
  }, [request]);

  useEffect(() => { if (staff && shown === "reader") void load(); }, [staff, shown, load]);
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
  const badge = (id: Go) => (id === "readerApprovals" ? approveCount : id === "readerQuizzes" ? gradeCount : 0);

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
  const blurb = staff ? [today, school, data ? `${students} ${students === 1 ? "student" : "students"}` : ""].filter(Boolean).join(" · ") : `${today} · your children's reading, quizzes and points.`;
  const labels = Object.fromEntries(pages.map((p) => [p.id, p.label])) as Partial<Record<HelpOpen, string>>;
  const night = hubNightOn();

  // Which admin console section (and which part of its Overview or Settings) a page is.
  const adminOf = (id: string): { section: AdminSection; part?: "home" | "attention" | "actions" | "leaderboard"; settings?: SettingsSection } | null =>
    id.startsWith("admin:") ? { section: id.slice(6) as AdminSection, part: id === "admin:overview" ? "home" : undefined }
      : id.startsWith("adminpart:") ? { section: "overview", part: id.slice(10) as "attention" | "actions" | "leaderboard" }
        : id.startsWith("settings:") ? { section: "settings", settings: id.slice(9) as SettingsSection } : null;
  const admin = adminOf(shown);

  let body: ReactNode;
  if (shown === "reader") body = staff
    ? (data ? <Overview data={data} board={board} approveCount={approveCount} gradeCount={gradeCount} act={act} setTab={go} /> : <Loading what="Opening your class…" />)
    : <ParentOverview go={go} challenge={challenge} prizes={prizes} />;
  else if (isToolTab(shown)) body = <ReaderTools key={shown} tab={shown} openTab={(t: HubTab) => { if (isReaderPage(t, pages)) go(t); }} night={night} />;
  else if (admin) body = <div className="min-w-0" data-testid="reader-plugin-admin"><AdminConsole key={shown} night={night} bare section={admin.section} overviewPart={admin.part}
    onSection={(next) => go(`admin:${next}`)} settingsPart={admin.settings ?? "programs"} onSettingsPart={(next) => go(`settings:${next}`)} settingsInSidebar /></div>;
  else if (shown === "english") body = <div style={night ? undefined : LIGHT_VARS}><EnglishStaff /></div>;
  else if (shown === "help") body = <div style={night ? undefined : LIGHT_VARS}><ReaderHelp onGo={(to) => go(to)} labels={labels} /></div>;
  else if (shown === "whatsnew") body = <div className={`${card} overflow-hidden`}><WhatsNew embedded /></div>;
  else if (shown === "paraTeam") body = <ParaTeamInHub />;
  else if (shown === "challenge") body = <ChallengeKit challenge={challenge} mineName={mine?.name} onStandings={() => go("leaderboard")} />;
  else if (shown === "leaderboard") body = staff ? <StaffLeaderboard challenge={challenge} topReader={topReader} mineName={mine?.name} /> : <ParentLeaderboards challenge={challenge} topReader={topReader} prizes={prizes} />;
  else if (shown === "children") body = <ParentReader say={(m) => setFlash({ good: true, text: m })} night={night} />;
  else if (shown === "prizes") body = <PrizesPage onStandings={() => go("leaderboard")} />;

  return <div className="space-y-5" data-testid="reader-plugin" data-reader-page={shown} ref={top}>
    <Head title={`${greeting(new Date().getHours())}${hello ? `, ${hello}` : ""}`} blurb={blurb}
      actions={staff ? <>
        <button type="button" className={`${btn} bg-[#6e5ae0] text-white hover:bg-[#5948c8]`} onClick={() => go("readerLive")} data-testid="reader-plugin-live"><Zap className="h-4 w-4" />Start a live quiz</button>
        <button type="button" className={`${btn} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`} onClick={() => go("readerStudents")}><UserPlus className="h-4 w-4" />Add students</button>
      </> : undefined} />
    <Nav pages={pages} page={shown} go={go} badge={badge} isAdmin={!!user?.isAdmin} />
    {flash && <p role="status" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${flash.good ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{flash.text}</p>}
    <Suspense fallback={<Loading what="Opening…" />}>{body}</Suspense>
  </div>;
}

/** The menu: a few pages in the hub's gray tab bar, and "All pages" with every page of the Reader, in groups. */
function Nav({ pages, page, go, badge, isAdmin }: { pages: ReaderPage[]; page: Go; go: (t: Go) => void; badge: (t: Go) => number; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const bar = pages.filter((p) => p.bar);
  const current = pages.find((p) => p.id === page);
  const offBar = current && !current.bar ? current : null;
  const item = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${on ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-900"}`;
  const count = (id: Go) => (badge(id) ? <span className="rounded-full bg-violet-100 px-1.5 text-[11px] font-bold leading-5 text-violet-700">{badge(id)}</span> : null);
  const groups = READER_GROUPS.map((g) => ({ g, list: pages.filter((p) => p.group === g) })).filter((x) => x.list.length);
  return <div className="relative">
    <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1">
    <nav role="tablist" aria-label="Arise Reader" className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {bar.map((t, i) => <button key={t.id} type="button" role="tab" aria-selected={page === t.id} onClick={() => go(t.id)} data-testid={`reader-plugin-tab-${t.id}`}
        className={`${item(page === t.id)} ${i > 2 ? "hidden sm:inline-flex" : ""}`}>{t.id === "readerQuizzes" ? "Grading" : t.id === "readerStudents" ? "Students" : t.label}{count(t.id)}</button>)}
      {offBar && <button type="button" role="tab" aria-selected className={item(true)}>{offBar.group.startsWith("Admin") ? `Admin: ${offBar.label}` : offBar.label}</button>}
    </nav>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={`${item(open)} shrink-0`} data-testid="reader-plugin-more">
        <span className="hidden min-[400px]:inline">All pages</span><span className="min-[400px]:hidden">More</span><ChevronDown className="h-4 w-4" />
      </button>
    </div>
    {open && <>
      <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      <div role="menu" aria-label="Every page of Arise Reader" data-testid="reader-plugin-menu"
        className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
        <div className={`grid gap-x-4 gap-y-3 ${groups.length > 2 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"}`}>
          {groups.map(({ g, list }) => <div key={g}>
            <p className="px-2 pb-1 text-[11px] font-extrabold uppercase tracking-[.14em] text-[#7869d7]">{g}</p>
            {list.map((t) => <button key={t.id} type="button" role="menuitem" onClick={() => { setOpen(false); go(t.id); }} data-testid={`reader-plugin-page-${t.id}`}
              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm font-semibold ${page === t.id ? "bg-violet-50 text-violet-800" : "text-slate-700 hover:bg-slate-50"}`}>
              {t.label}{count(t.id)}
            </button>)}
          </div>)}
        </div>
        <SupportMenuItem isAdmin={isAdmin} testId="reader-plugin-support" className="mt-3 flex w-full items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-left text-sm font-bold text-rose-700 hover:bg-rose-50">
          <Heart className="h-4 w-4 fill-current text-rose-500" /><span>Support A.R.I.S.E.</span>
        </SupportMenuItem>
      </div>
    </>}
  </div>;
}

function Overview({ data, board, approveCount, gradeCount, act, setTab }: { data: Data; board: ReturnType<typeof needsToday>; approveCount: number; gradeCount: number; act: (c: BoardCard, yes: boolean) => Promise<void>; setTab: (t: Go) => void }) {
  const oldest = [...data.joining, ...data.gradeChanges].map((r) => r.createdAt || r.created_at).filter(Boolean).sort()[0];
  const newest = [...data.books].map((b) => b.createdAt).filter(Boolean).sort().pop();
  const lines = countLines({ students: data.students.length, reading: data.students.filter((s) => s.quizzes > 0).length, approve: approveCount, grade: gradeCount, books: data.books.length, oldestApprove: waitingFor(oldest), newestBook: waitingFor(newest) });
  const counts: Array<{ label: string; value: number; line: string; dot: string; go: Go }> = [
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
    <Challenges go={setTab} />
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

function BoardItem({ card: c, act, setTab }: { card: BoardCard; act: (c: BoardCard, yes: boolean) => Promise<void>; setTab: (t: Go) => void }) {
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

/** The school's two races as slim notes; tapping one opens the Leaderboard. */
function Challenges({ go }: { go: (t: Go) => void }) {
  const { user, token } = useAuth();
  const challenge = useAdvisoryChallenge(token);
  const topReader = useTopReader(token);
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
  return <div className="grid gap-2.5 sm:grid-cols-2">
    {race && topReader && <button type="button" onClick={() => go("leaderboard")} className={`${note} bg-emerald-50 text-emerald-900`} data-testid="reader-plugin-race">
      <Trophy className="h-4 w-4 shrink-0 text-emerald-600" />
      <span className="min-w-0 flex-1"><b className="font-extrabold">{race.title}</b> · {race.phase === "over"
        ? `winners: ${topReaderWinners(topReader.standings, race.winners).map((w) => w.name).join(", ") || "no one scored"}`
        : `top ${race.winners} win ${race.prize}`}<span className="block text-xs text-emerald-800/70">{topReaderDates(race)} · {topReader.racers.toLocaleString()} scored so far</span></span>
      <span className="shrink-0 text-xs font-extrabold text-emerald-700">Leaders</span>
    </button>}
    {adv && challenge && <button type="button" onClick={() => go("leaderboard")} className={`${note} bg-amber-50 text-amber-950`} data-testid="reader-plugin-advisory">
      <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1"><b className="font-extrabold">{adv.title}</b> · {mine && mine.points > 0 ? `your advisory is ${ordinal(mine.rank)} of ${challenge.standings.length}` : `${challenge.standings.length} advisories racing`}
        <span className="block text-xs text-amber-900/70">{adv.phase === "live" ? (adv.daysLeft ? `${adv.daysLeft} ${adv.daysLeft === 1 ? "day" : "days"} left` : "Last day") : adv.phase === "soon" ? `Starts ${dayLabel(adv.starts, true)}` : `Prize day ${dayLabel(adv.prizeDay, true)}`}</span></span>
      <span className="shrink-0 text-xs font-extrabold text-amber-700">Standings</span>
    </button>}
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
function Roster({ students, waitingIds, setTab }: { students: ClassStudent[]; waitingIds: ReadonlySet<number>; setTab: (t: Go) => void }) {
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
      : view === "table" ? <>
        <ul className="mt-2 divide-y divide-slate-100 sm:hidden">
          {list.slice(0, 40).map((s, i) => {
            const st = studentStatus(s, waitingIds);
            return (
              <li key={s.id} className="flex items-start gap-2.5 py-2.5">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-black text-white" style={{ background: COLORS[i % COLORS.length] }}>{initial(s.name)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold text-slate-800">{s.name}</span>
                    <span className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[st]}`}>{STATUS_LABEL[st]}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-slate-100"><i className="block h-full rounded-full bg-[#6e5ae0]" style={{ width: `${Math.round((s.points / max) * 100)}%` }} /></span>
                    <span className="truncate tabular-nums"><b className="font-semibold text-slate-700">{Math.round(s.points).toLocaleString()}</b> pts · {s.passed} of {s.quizzes} passed</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 hidden overflow-x-auto sm:block"><table className="w-full min-w-[30rem] text-sm">
          <thead><tr className="text-left text-[11px] font-bold uppercase tracking-wide text-slate-400"><th className="py-2 pr-2 font-bold">Student</th><th className="px-2 font-bold">Points</th><th className="whitespace-nowrap px-2 font-bold">Quizzes passed</th><th className="pl-2 font-bold">Status</th></tr></thead>
          <tbody>{list.slice(0, 40).map((s, i) => { const st = studentStatus(s, waitingIds); return <tr key={s.id} className="border-t border-slate-100">
            <td className="py-2 pr-2"><span className="flex items-center gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-black text-white" style={{ background: COLORS[i % COLORS.length] }}>{initial(s.name)}</span><span className="truncate text-slate-800">{s.name}</span></span></td>
            <td className="px-2"><span className="flex items-center gap-2"><span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100"><i className="block h-full rounded-full bg-[#6e5ae0]" style={{ width: `${Math.round((s.points / max) * 100)}%` }} /></span><span className="tabular-nums text-slate-700">{Math.round(s.points)}</span></span></td>
            <td className="whitespace-nowrap px-2 tabular-nums text-slate-700">{s.passed} of {s.quizzes}</td>
            <td className="pl-2"><span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[st]}`}>{STATUS_LABEL[st]}</span></td>
          </tr>; })}</tbody>
        </table></div>
      </>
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


/** Standings, in the hub's look: place, name, points, with yours marked. */
function Standings({ rows, empty }: { rows: Array<{ key: string; rank: number; name: string; points: number; sub?: string; me?: boolean }>; empty: string }) {
  if (!rows.length) return <p className="py-2 text-sm text-slate-500">{empty}</p>;
  return <ol>{rows.map((r) => <li key={r.key} className={`flex items-center gap-3 border-b border-slate-100 py-2 text-sm last:border-0 ${r.me ? "rounded-lg bg-amber-50 px-2 font-extrabold" : ""}`}>
    <span className={`w-9 text-xs font-black ${r.rank <= 3 ? "text-amber-600" : "text-slate-400"}`}>{ordinal(r.rank)}</span>
    <span className="min-w-0 flex-1 truncate text-slate-800">{r.name}{r.me ? " · yours" : ""}{r.sub && <span className="block text-xs font-normal text-slate-500">{r.sub}</span>}</span>
    <b className="tabular-nums text-slate-900">{Math.round(r.points).toLocaleString()} pts</b>
  </li>)}</ol>;
}
const advisoryRows = (view: ChallengeView, mineName?: string | null) => view.standings.map((s) => ({ key: s.name, rank: s.rank, name: s.name, points: s.points, me: !!mineName && s.name === mineName,
  sub: [s.grade ? `Grade ${s.grade}` : "", s.room ? `Room ${s.room}` : "", `${s.students} ${s.students === 1 ? "student" : "students"}`, `${s.books} ${s.books === 1 ? "book" : "books"}`].filter(Boolean).join(" · ") }));
function challengeLine(view: ChallengeView): string {
  const c = view.challenge;
  if (!c) return "";
  if (c.phase === "soon") return `Starts ${dayLabel(c.starts)}. ${c.prize ? `Prize: ${c.prize}.` : ""}`;
  if (c.phase === "live") return `${c.daysLeft ? `${c.daysLeft} ${c.daysLeft === 1 ? "day" : "days"} left` : "Last day"} · ends ${dayLabel(c.lastDay)}. ${c.prize ? `Prize: ${c.prize}.` : ""}`;
  return `Over. ${c.prize ? `${c.prize} on ${dayLabel(c.prizeDay)}.` : ""}`;
}

/** The Top Reader race's leaders. */
function RaceCard({ view, child }: { view: TopReaderView; child?: string | null }) {
  const c = view.challenge!;
  const winners = topReaderWinners(view.standings, c.winners);
  return <section className={`${card} p-4 sm:p-5`} data-testid="reader-plugin-race-board">
    <p className="text-xs font-extrabold uppercase tracking-[.14em] text-emerald-700">{c.title} · {topReaderDates(c)}</p>
    <h3 className={`mt-1 text-lg font-extrabold ${ink}`}>{c.phase === "over" ? `Winners: ${winners.map((w) => w.name).join(", ") || "no one scored"}` : `The top ${c.winners} students with the most points each win ${c.prize}`}</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">{c.phase === "over" ? `Prizes go out ${dayLabel(c.prizeDay)}.` : `${view.racers.toLocaleString()} ${view.racers === 1 ? "student has" : "students have"} scored so far. Everyone started at 0.`}</p>
    <Standings rows={view.standings.slice(0, 25).map((r) => ({ key: `${r.rank}-${r.name}`, rank: r.rank, name: r.name, points: r.points, me: !!child && r.name === child }))} empty="No one has scored yet." />
  </section>;
}

function StaffLeaderboard({ challenge, topReader, mineName }: { challenge: ChallengeView | null | undefined; topReader: TopReaderView | null | undefined; mineName?: string | null }) {
  return <div className="space-y-4" data-testid="reader-plugin-leaderboard">
    <PageTitle>Leaderboard</PageTitle>
    {topReader?.challenge && <RaceCard view={topReader} />}
    {challenge?.challenge ? <section className={`${card} p-4 sm:p-5`}>
      <h3 className={`text-lg font-extrabold ${ink}`}>Advisory Challenge</h3>
      <p className="mb-3 mt-1 text-sm text-slate-500">{challengeLine(challenge)}</p>
      <Standings rows={advisoryRows(challenge, mineName)} empty="No advisories yet." />
    </section> : !topReader?.challenge && <p className="text-sm text-slate-500">{challenge === undefined ? "Loading…" : "Your school has no Advisory Challenge running."}</p>}
  </div>;
}

function ChallengeKit({ challenge, mineName, onStandings }: { challenge: ChallengeView | null | undefined; mineName?: string | null; onStandings: () => void }) {
  const site = isNativeApp() || IN_TODO_APP ? "https://www.arisereader.com" : "";
  return <div className="space-y-4" data-testid="reader-plugin-challenge">
    <PageTitle>Advisory Challenge</PageTitle>
    <section className="rounded-[1.25rem] border border-amber-200 bg-amber-50 px-5 py-4">
      <p className="text-sm font-extrabold text-amber-800">Oct 20 – Nov 19 · Pizza party Fri, Nov 20</p>
      <p className="mt-1 text-[15px] leading-relaxed text-amber-950">Every advisory races for reading points. Each quiz a student passes adds points to their advisory, and everyone started at 0 on October 20. The advisory with the most points at the end of November 19 wins a pizza party.</p>
      <button type="button" onClick={onStandings} className={`${btn} mt-3 bg-amber-400 font-extrabold text-amber-950 hover:bg-amber-300`}>See standings</button>
    </section>
    <section className={`${card} px-5 py-4`} data-testid="challenge-kit">
      <h3 className={`text-lg font-extrabold ${ink}`}>Posters, papers and the slide</h3>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {KIT.map((k) => <a key={k.href} href={`${site}${k.href}`} target={k.download ? undefined : "_blank"} rel="noopener" download={k.download ? "Advisory Challenge slide.pptx" : undefined}
          className="flex flex-col gap-1 rounded-xl border border-slate-200 px-4 py-3 hover:bg-slate-50">
          <span className={`text-[15px] font-extrabold ${ink}`}>{k.title}</span>
          <span className="text-[13px] text-slate-500">{k.detail}</span>
          <span className="mt-1 text-sm font-bold text-violet-700">{k.action}</span>
        </a>)}
      </div>
    </section>
    <section className={`${card} px-5 py-4`}>
      <h3 className={`text-lg font-extrabold ${ink}`}>How to run it with your advisory</h3>
      <ol className="mt-3 space-y-2.5">{HOW_TO.map((step, i) => <li key={i} className="flex gap-3 text-[15px] leading-snug text-slate-700">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6e5ae0] text-sm font-black text-white">{i + 1}</span><span className="pt-0.5">{step}</span>
      </li>)}</ol>
    </section>
    {challenge?.challenge && <section className={`${card} px-5 py-4`}>
      <h3 className={`mb-1 text-lg font-extrabold ${ink}`}>{challengeEnded(challenge.challenge.phase) ? "Final standings" : "Standings right now"}</h3>
      <p className="mb-3 text-sm text-slate-500">{challengeLine(challenge)}</p>
      <Standings rows={advisoryRows(challenge, mineName)} empty="No advisories yet." />
    </section>}
  </div>;
}

function PrizesPage({ onStandings }: { onStandings: () => void }) {
  return <div className="space-y-4" data-testid="reader-plugin-prizes">
    <PageTitle>Prizes to win</PageTitle>
    <section className="rounded-[1.25rem] border border-amber-200 bg-amber-50 px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-lg font-extrabold text-amber-900">What your reader can win</h3>
        <button type="button" onClick={onStandings} className="text-sm font-bold text-amber-800 underline underline-offset-4">See the leaderboards</button></div>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-3">{PRIZES.map((p) => <li key={p.title} className="rounded-xl bg-white px-3.5 py-3">
        <p className={`text-[15px] font-extrabold ${ink}`}>{p.title} <span className="text-xs font-bold text-amber-700">· {p.when}</span></p>
        <p className="mt-1 text-[13px] leading-snug text-slate-600">{p.detail}</p>
      </li>)}</ul>
    </section>
  </div>;
}

type Board = Array<{ id?: number; userId?: number; displayName: string; totalPoints: number }>;
const monthKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
function useGet() {
  const { token } = useAuth();
  return useCallback((path: string) => fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null), [token]);
}

/** Every leaderboard running now, for a parent, with their own children marked. */
function ParentLeaderboards({ challenge, topReader, prizes }: { challenge: ChallengeView | null | undefined; topReader: TopReaderView | null | undefined; prizes: boolean }) {
  const get = useGet();
  const [month, setMonth] = useState<Board | null>(null);
  const [year, setYear] = useState<Board | null>(null);
  const [kids, setKids] = useState<number[]>([]);
  useEffect(() => {
    void get(`/api/leaderboard?month=${monthKey()}`).then((d) => setMonth(Array.isArray(d) ? d : []));
    void get("/api/leaderboard").then((d) => setYear(Array.isArray(d) ? d : []));
    void get("/api/parent/students").then((d) => setKids(Array.isArray(d?.students) ? d.students.map((k: any) => Number(k.id)) : []));
  }, [get]);
  const monthName = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "long" }).format(new Date());
  const rows = (b: Board) => { const top = b.slice(0, 10); const extra = b.filter((r, i) => i >= 10 && kids.includes(Number(r.userId ?? r.id)));
    return [...top, ...extra].map((r) => { const i = b.indexOf(r); const me = kids.includes(Number(r.userId ?? r.id)); return { key: `${r.userId ?? r.id}-${i}`, rank: i + 1, name: `${r.displayName}${me ? " · your child" : ""}`, points: Number(r.totalPoints || 0), me: false }; }); };
  return <div className="space-y-4" data-testid="reader-plugin-leaderboard">
    <PageTitle line="Readers at your child's school. Points come from passing reading quizzes. Other children show by initials.">Leaderboards</PageTitle>
    {topReader?.challenge && <RaceCard view={topReader} child={topReader.mine?.name} />}
    {challenge?.challenge && <section className={`${card} p-4 sm:p-5`}>
      <h3 className={`text-lg font-extrabold ${ink}`}>Advisory Challenge · {challengeEnded(challenge.challenge.phase) ? "over" : "prize: pizza party"}</h3>
      <p className="mb-3 mt-1 text-sm text-slate-500">{challengeLine(challenge)}{challenge.mine?.advisory ? ` Your child's advisory is ${challenge.mine.advisory}.` : ""}</p>
      <Standings rows={advisoryRows(challenge, challenge.mine?.advisory)} empty="No advisories yet." />
    </section>}
    <section className={`${card} p-4 sm:p-5`}>
      <h3 className={`text-lg font-extrabold ${ink}`}>{monthName}'s top readers{prizes ? " · prize: DoorDash food" : ""}</h3>
      <p className="mb-3 mt-1 text-sm text-slate-500">Points from this month only. It starts over on the 1st.</p>
      {month ? <Standings rows={rows(month)} empty="No points yet this month." /> : <p className="text-sm text-slate-500">Loading…</p>}
    </section>
    <section className={`${card} p-4 sm:p-5`}>
      <h3 className={`text-lg font-extrabold ${ink}`}>School year top readers{prizes ? " · prize: AirPods" : ""}</h3>
      <p className="mb-3 mt-1 text-sm text-slate-500">{prizes ? "All points this school year. The top reader at the end of the year wins." : "All points this school year."}</p>
      {year ? <Standings rows={rows(year)} empty="No points yet." /> : <p className="text-sm text-slate-500">Loading…</p>}
    </section>
  </div>;
}

type Kid = { id: number; displayName: string; points: number; passed: number; month: number };
/** A parent's Overview: four counts, their readers, and the Advisory Challenge. The full child view is "My children". */
function ParentOverview({ go, challenge, prizes }: { go: (t: Go) => void; challenge: ChallengeView | null | undefined; prizes: boolean }) {
  const get = useGet();
  const [kids, setKids] = useState<Kid[] | null>(null);
  useEffect(() => {
    const ym = monthKey();
    (async () => {
      const list = (await get("/api/parent/students"))?.students || [];
      const inMonth = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7) === ym;
      setKids(await Promise.all(list.map(async (c: any) => {
        const p = await get(`/api/parent/student-profile?studentId=${c.id}`);
        const results: any[] = Array.isArray(p?.quizResults) ? p.quizResults : [];
        return { id: Number(c.id), displayName: String(c.displayName || c.username || "Your child"), points: Number(p?.totalPoints) || 0,
          passed: results.filter((r) => r.passed).length, month: results.filter((r) => r.completedAt && inMonth(r.completedAt)).reduce((n, r) => n + (Number(r.pointsEarned) || 0), 0) };
      })));
    })();
  }, [get]);
  const openChild = (id: number) => { try { sessionStorage.setItem("arise_parent_child_id", String(id)); } catch { /* the first child */ } go("children"); };
  const sum = (k: keyof Kid) => (kids || []).reduce((n, c) => n + Number(c[k] || 0), 0);
  const counts: Array<[string, number, Go]> = [["Readers", kids?.length ?? 0, "children"], ["Total points", sum("points"), "children"], ["Quizzes passed", sum("passed"), "children"], ["Points this month", sum("month"), "leaderboard"]];
  const mine = challenge?.mine;
  return <div className="space-y-5" data-testid="reader-plugin-parent">
    <div className={`${card} grid grid-cols-2 overflow-hidden sm:grid-cols-4`}>
      {counts.map(([label, value, to], i) => <button key={label} type="button" onClick={() => go(to)} className={`flex flex-col gap-0.5 px-4 py-3.5 text-left hover:bg-slate-50 ${i % 2 ? "border-l border-[#f0f0f5]" : ""} ${i > 1 ? "border-t border-[#f0f0f5] sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}>
        <span className="text-xs font-bold text-slate-500">{label}</span><b className={`text-[26px] font-black leading-tight ${ink}`}>{kids ? value.toLocaleString() : "…"}</b>
      </button>)}
    </div>
    <section className={`${card} px-4 py-3 sm:px-5`}>
      <h2 className={`pb-1 text-base font-extrabold ${ink}`}>Your readers</h2>
      {kids && !kids.length && <div className="flex items-center justify-between gap-3 border-t border-slate-100 py-2.5"><span className="text-sm text-slate-700">Add your child to see their reading here</span><button type="button" onClick={() => go("children")} className={`${btn} min-h-9 bg-violet-50 text-violet-700`}>Add child</button></div>}
      {(kids || []).map((k) => <div key={k.id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-2.5">
        <span className="text-sm text-slate-700"><b className={ink}>{k.displayName}</b> · {k.points.toLocaleString()} points · {k.passed} {k.passed === 1 ? "quiz" : "quizzes"} passed</span>
        <button type="button" onClick={() => openChild(k.id)} className={`${btn} min-h-9 bg-violet-50 text-violet-700`}>Open</button>
      </div>)}
      {prizes && <div className="flex items-center justify-between gap-3 border-t border-slate-100 py-2.5"><span className="text-sm text-slate-700">See what your reader can win</span><button type="button" onClick={() => go("prizes")} className={`${btn} min-h-9 bg-amber-50 text-amber-800`}>Open</button></div>}
    </section>
    {challenge?.challenge && <button type="button" onClick={() => go("leaderboard")} className="flex w-full items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-950" data-testid="reader-plugin-parent-challenge">
      <Trophy className="h-4 w-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1"><b className="font-extrabold">Advisory Challenge</b> · {mine?.advisory && mine.rank
        ? (challenge.standings.some((s) => s.points > 0) ? `your child's advisory is ${ordinal(mine.rank)} of ${challenge.standings.length}` : `your child's advisory, ${mine.advisory}, starts at 0`)
        : `${challenge.standings.length} advisories racing`}</span>
      <span className="shrink-0 text-xs font-extrabold text-amber-700">Standings</span>
    </button>}
  </div>;
}
