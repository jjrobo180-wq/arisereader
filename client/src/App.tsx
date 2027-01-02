import EyeGazeCelebrations from "@/components/EyeGazeCelebrations";
import { isTodoHostName } from "@shared/todoHosts";
import { useEyeGaze } from "@/lib/eyeGazeMode";
import NativeBack from "@/components/NativeBack";
import { KidTour, ParentViewBar } from "@/components/family-hub/ChildAccess";
import { useHubAutoOpen } from "@/lib/hubAutoOpen";

import ForcePasswordChange from "@/components/ForcePasswordChange";
import { Switch, Route, Router, Redirect, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";

/** Hash routing that ignores a "?..." after the page name when matching routes, so links like
 *  #/signin?as=student, #/lifehub?mode=signup and #/admin-handoff?code=... open their page instead of
 *  "We can't find that page". Pages read their own options from window.location.hash. */
const useHashPathLocation = ((options?: any) => {
  const [location, navigate] = (useHashLocation as any)(options);
  return [String(location).split("?")[0] || "/", navigate];
}) as unknown as typeof useHashLocation;
Object.assign(useHashPathLocation as any, { hrefs: (useHashLocation as any).hrefs });
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import AiConsentSheet from "@/components/AiConsentSheet";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { lastKnownLocked, readerLocked, teacherLocked, usePlan } from "@/lib/plan";
import { useState, useEffect, lazy, Suspense, type ComponentType } from "react";
const PageStickies = lazy(() => import("./components/PageStickies"));
const UpdatePrompt = lazy(() => import("./components/UpdatePrompt"));
// Eye gaze mode for Arise Reader (shared/eyeGazeMode.ts): bigger, look to press, Up and Down, letter keys.
const ReaderEyeGaze = lazy(() => import("./components/eye-gaze/ReaderEyeGaze"));
const GazeHome = lazy(() => import("./components/eye-gaze/gaze/GazeHome"));
const FitApp = lazy(() => import("@/pages/fit/FitApp"));
// Not on anyone's first screen, so not in the code every app loads at start (tests/startup-size.test.ts).
const ReaderFirstRun = lazy(() => import("@/components/ReaderFirstRun"));
const AssessmentPopup = lazy(() => import("./components/AssessmentPopup"));
const ClassTeachersPopup = lazy(() => import("./components/ClassTeachersPopup"));
const PointsSideTab = lazy(() => import("./components/PointsSideTab"));
const AvatarWorldSideTab = lazy(() => import("./components/AvatarWorldSideTab"));
const AdvisoryChallengePopup = lazy(() => import("./components/AdvisoryChallenge"));
const TrainerApp = lazy(() => import("@/pages/trainer/TrainerApp"));
const TrainersPage = lazy(() => import("@/pages/coach/TrainersPage"));
const TrainerSitePage = lazy(() => import("@/pages/coach/TrainerSite"));
// TTS Buddy: worksheets read aloud on a student's laptop (shared/ttsBuddy.ts). No sign-in.
const TtsBuddyPage = lazy(() => import("@/pages/buddy/TtsBuddy"));
const TakeQuizPage = lazy(() => import("@/pages/TakeQuiz"));
const BrandAppPage = lazy(() => import("@/pages/coach/Brand"));
const NotesApp = lazy(() => import("@/components/arise-notes/NotesApp"));
const TalkApp = lazy(() => import("@/pages/talk/TalkApp"));
const UndercoverApp = lazy(() => import("@/undercover/UndercoverApp"));
const GoalQuizPage = lazy(() => import("@/pages/GoalQuizPage"));
import { API_BASE } from "./lib/queryClient";
import { startAccountPrefs } from "./lib/accountPrefs";
import ProfileSetupOverlay from "./components/ProfileSetupOverlay";
import EyeGazeSiteShell from "./components/EyeGazeSiteShell";
import { trackAuthenticatedNavigation } from "./lib/navigation";

const SESSION_COOKIE = "arise_session";
function getTokenFromCookie(): string | null {
  try {
    const cookies = document.cookie.split(";");
    for (let i = 0; i < cookies.length; i++) {
      const c = cookies[i].trim();
      if (c.startsWith(SESSION_COOKIE + "=")) {
        const raw = c.substring(SESSION_COOKIE.length + 1);
        const data = JSON.parse(atob(raw));
        return data.token || null;
      }
    }
  } catch {}
  return null;
}
import SignIn from "./pages/SignIn";
import NativeSignIn from "./pages/NativeSignIn";
import { allAccessFor } from "@/lib/allAccessFor";
import { ALL_ACCESS_APPS, type AllAccessApp } from "@shared/allAccess";
import { startAppleSync } from "./lib/appleStore";
import EyeGazeAccessGate from "./components/EyeGazeAccessGate";
import ClubPlayGate from "./components/ClubPlayGate";
import NotFound from "./pages/not-found";

// Keep the initial login/library bundle light. The 3D worlds load only when a student opens them.
const CHUNK_RELOAD_PREFIX = "arise_chunk_reload:";
function lazyPage(loader: () => Promise<{ default: ComponentType<any> }>) {
  // Once a page's code has arrived it is drawn straight away on every later visit, with no
  // loading spinner in between (React.lazy on its own still shows the fallback for a moment).
  // preload() fetches it ahead of time — the hubs preload each other so switching is instant.
  let ready: ComponentType<any> | null = null;
  let loading: Promise<{ default: ComponentType<any> }> | null = null;
  const load = () => loading ??= (async () => {
    const retryKey = typeof window !== "undefined" ? CHUNK_RELOAD_PREFIX + window.location.hash : "";
    try {
      const mod = await loader();
      if (retryKey) sessionStorage.removeItem(retryKey);
      ready = mod.default;
      return mod;
    } catch (error) {
      loading = null;
      const message = error instanceof Error ? error.message : String(error || "");
      const staleChunk = /failed to fetch dynamically imported module|importing a module script failed|chunkloaderror|loading chunk|dynamically imported module/i.test(message);
      if (staleChunk && typeof window !== "undefined" && retryKey && sessionStorage.getItem(retryKey) !== "1") {
        sessionStorage.setItem(retryKey, "1");
        window.location.reload();
        return await new Promise<never>(() => {});
      }
      if (retryKey) sessionStorage.removeItem(retryKey);
      throw error;
    }
  })();
  const Lazy = lazy(load);
  function Page(props: Record<string, unknown>) {
    // Decided once per visit, so a page never swaps from the lazy wrapper to the real one mid-visit.
    const [Ready] = useState(() => ready);
    return Ready ? <Ready {...props} /> : <Lazy {...props} />;
  }
  return Object.assign(Page, { preload: () => { void load().catch(() => {}); } });
}
const AvatarWorld = lazyPage(() => import("./pages/AvatarWorld"));
const Games = lazyPage(() => import("./pages/Games"));
const MeetingPoll = lazyPage(() => import("./pages/MeetingPoll"));
const RecoveryReferral = lazyPage(() => import("./pages/RecoveryReferral"));
const FillForm = lazyPage(() => import("./pages/FillForm"));
// Arise Bookings' public page (arisetodo.com/b/<name>) and a guest's own booking (Dec 20, 2026).
const BookPage = lazyPage(() => import("./pages/BookPage"));
const LessonPlansPublic = lazyPage(() => import("./pages/LessonPlansPublic"));
// Family Photos' share link (no account): the family's feed, and Add photos for guests. The website's page only.
const FamilyPhotosShare = lazyPage(() => import("./pages/FamilyPhotosShare"));
const TodoShare = lazyPage(() => import("./pages/TodoShare"));
const JoinFamily = lazyPage(() => import("./pages/JoinFamily"));
const DropReceive = lazyPage(() => import("./pages/DropReceive"));
const TryIepWriter = lazyPage(() => import("./pages/TryIepWriter"));
const DuoSplit = lazyPage(() => import("./pages/DuoSplit"));
const TvLink = lazyPage(() => import("./pages/TvLink"));
const AriseCity = lazyPage(() => import("./pages/AriseCity"));
const SmashRoom = lazyPage(() => import("./pages/play/SmashRoom"));
const BuildZone = lazyPage(() => import("./pages/play/BuildZone"));
const AriseNews = lazyPage(() => import("./pages/news/AriseNews"));
const WhatsNew = lazyPage(() => import("./pages/WhatsNew"));
const NewsArticle = lazyPage(() => import("./pages/news/NewsArticle"));
const ReadHub = lazyPage(() => import("./pages/reads/ReadHub"));
const BookReader = lazyPage(() => import("./pages/reads/BookReader"));
const PoemReader = lazyPage(() => import("./pages/reads/PoemReader"));
const ClubTheater = lazyPage(() => import("./pages/ClubTheater"));
const StudySquad = lazyPage(() => import("./pages/study/StudySquad"));
const HomeInterior = lazyPage(() => import("./pages/HomeInterior"));
const BoardGameWorld = lazyPage(() => import("./pages/BoardGameWorld"));
const MidnightMystery = lazyPage(() => import("./pages/MidnightMystery"));
const UltimateChess = lazyPage(() => import("./pages/UltimateChess"));
const PaintballArena = lazyPage(() => import("./pages/PaintballArena"));
const SkyboundSprint = lazyPage(() => import("./pages/SkyboundSprint"));
const AuroraRally = lazyPage(() => import("./pages/AuroraRally"));
const StandaloneGame = lazyPage(() => import("./pages/StandaloneGame"));
const TeacherHub = lazyPage(() => import("./pages/TeacherHub"));
const AriseTodo = lazyPage(() => import("./pages/AriseTodo"));
const FamilyHub = lazyPage(() => import("./pages/FamilyHub"));
// Your own hubs and sub-hubs (Dec 2, 2026, shared/hubSpaces.ts).
const HubSpacePage = lazyPage(() => import("./pages/HubSpacePage"));
const Register = lazyPage(() => import("./pages/Register"));
const TeacherSignup = lazyPage(() => import("./pages/TeacherSignup"));
const ParentSignup = lazyPage(() => import("./pages/ParentSignup"));
const QuizPermission = lazyPage(() => import("./pages/QuizPermission"));
const FamilyPortal = lazyPage(() => import("./pages/FamilyPortal"));
const ResetPassword = lazyPage(() => import("./pages/ResetPassword"));
const TodoAdmin = lazyPage(() => import("./pages/TodoAdmin"));
const AmbientStandby = lazyPage(() => import("./pages/AmbientStandby"));
const ClassGoalBoard = lazyPage(() => import("./pages/ClassGoalBoard"));
const MathLessons = lazyPage(() => import("./pages/MathLessons"));
const AriseOffice = lazyPage(() => import("./pages/AriseOffice"));
const AriseNotesPage = lazyPage(() => import("./pages/AriseNotesPage"));
const PremiumStudio = lazyPage(() => import("./pages/PremiumStudio"));
const ProApps = lazyPage(() => import("./pages/ProApps"));
const ParaTeamOpenInHub = lazyPage(() => import("./pages/ParaTeam").then((m) => ({ default: m.ParaTeamOpenInHub })));
const SignPage = lazyPage(() => import("./pages/SignPage"));
const StudentClass = lazyPage(() => import("./pages/StudentClass"));
const JoinParaTeam = lazyPage(() => import("./pages/ParaTeam").then((m) => ({ default: m.JoinParaTeam })));
// Arise Reader for teachers and parents, on its own page outside both hubs (pages/AriseReader.tsx).
const AriseReader = lazyPage(() => import("./pages/AriseReader"));
import TodoGate from "@/components/TodoGate";
import { HubWaiting } from "@/lib/hubBackdrop";
// The hub handoff's loading screen (signing in on arisereader.com → the hub): only on that one page, so not at startup.
const ReaderToHubHandoff = lazy(() => import("@/components/AdminDomainHandoff").then((m) => ({ default: m.ReaderToHubHandoff })));
// Read the one-use sign-in code as the app starts, before the screen above has loaded (lib/adminHandoffCode.ts).
import "@/lib/adminHandoffCode";
const TodoAdminHandoff = lazy(() => import("@/components/AdminDomainHandoff").then((m) => ({ default: m.TodoAdminHandoff })));
import { READER_APP, goToReader, goToSignIn, hubPathFor, isHubAccount, isReaderHost, isReaderPage, readerNotInThisApp } from "@/lib/hubs";
import { takeTeamReturn } from "@/lib/teamCheckout";
import NativePlans from "@/components/NativePlans";
import CallHost from "@/components/CallHost";
// The admin's word fixes, loaded just after start so the code every app loads first stays small.
const TextFixes = lazy(() => import("@/components/TextFixes"));
import { todoNativeAllows } from "@shared/todoNativeRoutes";
import { READER_FREE_FOR_ALL } from "@shared/readerFree";
import { isEyeGazerApp, isFitApp, isNativeApp, isNotesApp, isReaderApp, isTalkApp, isTrainerApp, isUndercoverApp, nativeFlavor } from "@/lib/nativeApp";
const TeacherScenes = lazyPage(() => import("./pages/TeacherScenes"));
const StudentSceneLive = lazyPage(() => import("./pages/StudentSceneLive"));
const Library = lazyPage(() => import("./pages/Library"));
const Quiz = lazyPage(() => import("./pages/Quiz"));
const ReadBook = lazyPage(() => import("./pages/ReadBook"));
const Profile = lazyPage(() => import("./pages/Profile"));
const Tutorial = lazyPage(() => import("./pages/Tutorial"));
const StudentShow = lazyPage(() => import("./pages/present/StudentShow"));
const LeaderboardPage = lazyPage(() => import("./pages/LeaderboardPage"));
const StudentProgress = lazyPage(() => import("./pages/StudentProgress"));
const Competition = lazyPage(() => import("./pages/Competition"));
const TimedCompetition = lazyPage(() => import("./pages/TimedCompetition"));
// The admin's own competitions (Admin → Competitions): a leaderboard page each.
const CompetitionPage = lazyPage(() => import("./pages/CompetitionPage"));
const Polls = lazyPage(() => import("./pages/Polls"));
const EnglishExplorer = lazyPage(() => import("./pages/EnglishExplorer"));
const Beginners = lazyPage(() => import("./pages/Beginners"));
const CoursePage = lazyPage(() => import("./pages/CoursePage"));
const ReadingAssessment = lazyPage(() => import("./pages/ReadingAssessment"));
const GrowthCheck = lazyPage(() => import("./pages/GrowthCheck"));
const EyeGazeQuiz = lazyPage(() => import("./pages/EyeGazeQuiz"));
const EyeGazeGames = lazyPage(() => import("./pages/EyeGazeGames"));
const EyeGazeHome = lazyPage(() => import("./pages/EyeGazeHome"));
// Arise Kids: the Arise AAC app's Home, Apps and Stickers (the prototype the owner chose, Nov 18, 2026).
const KidsApp = lazyPage(() => import("./pages/arise-kids/KidsApp"));
const KidsPlay = lazyPage(() => import("./pages/arise-kids/KidsPlay"));
const KidsLibrary = lazyPage(() => import("./pages/arise-kids/KidsLibrary"));
const EyeGazeLessons = lazyPage(() => import("./pages/EyeGazeLessons"));
const EyeGazeProgress = lazyPage(() => import("./pages/EyeGazeProgress"));
const EyeGazeAccount = lazyPage(() => import("./pages/EyeGazeAccount"));
const ARISECityComingLater = lazyPage(() => import("./pages/ARISECityComingLater"));
const ReadingLevelUp = lazyPage(() => import("./pages/ReadingLevelUp"));
const EyeGazeBuddyWorld = lazyPage(() => import("./pages/EyeGazeBuddyWorld"));
const EyeGazeMyWorld = lazyPage(() => import("./pages/EyeGazeMyWorld"));
const EyeGazeBuddy = lazyPage(() => import("./pages/EyeGazeBuddy"));
const EyeGazeWren = lazyPage(() => import("./pages/EyeGazeWren"));
const EyeGazePhotoTalk = lazyPage(() => import("./pages/EyeGazePhotoTalk"));
const EyeGazeTalker = lazyPage(() => import("./pages/EyeGazeTalker"));
const EyeGazeParentMode = lazyPage(() => import("./pages/EyeGazeParentMode"));
const EyeGazeTV = lazyPage(() => import("./pages/EyeGazeTV"));
const EyeGazeFlashcards = lazyPage(() => import("./pages/EyeGazeFlashcards"));
const EyeGazeFidgetLab = lazyPage(() => import("./pages/EyeGazeFidgetLab"));
const EyeGazeFarmWorld = lazyPage(() => import("./pages/EyeGazeFarmWorld"));
const EyeGazePottyCoach = lazyPage(() => import("./pages/EyeGazePottyCoach"));
const EyeGazeLifeSkills = lazyPage(() => import("./pages/EyeGazeLifeSkills"));
const EyeGazeParentControls = lazyPage(() => import("./pages/EyeGazeParentControls"));
const QuizBuilder = lazyPage(() => import("./pages/QuizBuilder"));
const LiveQuiz = lazyPage(() => import("./pages/LiveQuiz"));
const CustomEyeGazeQuiz = lazyPage(() => import("./pages/CustomEyeGazeQuiz"));
const EyeGazeCustomLesson = lazyPage(() => import("./pages/EyeGazeCustomLesson"));
const StudentProfileView = lazyPage(() => import("./pages/StudentProfileView"));
const StudentMessages = lazyPage(() => import("./pages/StudentMessages"));
const StudentCertificates = lazyPage(() => import("./pages/StudentCertificates"));
const About = lazyPage(() => import("./pages/About"));
const FypPage = lazyPage(() => import("./pages/FypPage"));
const FypSharePage = lazyPage(() => import("./pages/FypSharePage"));
const FypMyBooksPage = lazyPage(() => import("./pages/FypMyBooksPage"));
const ReadingClub = lazyPage(() => import("./pages/ReadingClub"));
const TeacherArise2 = lazyPage(() => import("./pages/TeacherArise2"));
const ParentArise2 = lazyPage(() => import("./pages/ParentArise2"));
const Pricing = lazyPage(() => import("./pages/Pricing"));
const Billing = lazyPage(() => import("./pages/Billing"));
const AllAccess = lazyPage(() => import("./pages/AllAccess"));
const ReaderSubscribe = lazyPage(() => import("./pages/ReaderSubscribe"));
const ReaderScholarship = lazyPage(() => import("./pages/ReaderScholarship"));

// Gate that shows profile setup overlay after student registration
function StudentSetupGate({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [showSetup, setShowSetup] = useState(false);
  const [bandInfo, setBandInfo] = useState<{ grade: string; band: string; bookCount: number } | null>(null);
  const [checked, setChecked] = useState(false);

  // Check sessionStorage synchronously on first render
  useEffect(() => {
    if (user && user.role === 'student' && !user.isAdmin) {
      const flag = sessionStorage.getItem('show_profile_setup');
      if (flag === 'true') {
        // Don't remove the flag yet - remove it when overlay completes
        const authToken = token || getTokenFromCookie();
        if (!authToken) {
          // No token yet, show overlay with default info
          setBandInfo({ grade: '0', band: 'K-2', bookCount: 0 });
          setShowSetup(true);
          setChecked(true);
          return;
        }
        // Fetch grade band info
        fetch(`${API_BASE}/api/grade-band-info`, {
          headers: { Authorization: `Bearer ${authToken}` }
        })
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (data && data.band) {
              setBandInfo({ grade: data.grade, band: data.band, bookCount: data.bookCount });
            } else {
              setBandInfo({ grade: '0', band: 'K-2', bookCount: 0 });
            }
            setShowSetup(true);
            setChecked(true);
          })
          .catch(() => {
            setBandInfo({ grade: '0', band: 'K-2', bookCount: 0 });
            setShowSetup(true);
            setChecked(true);
          });
        return;
      }
    }
    setChecked(true);
  }, [user, token]);

  // Show overlay
  if (showSetup && bandInfo) {
    return (
      <ProfileSetupOverlay
        grade={bandInfo.grade}
        band={bandInfo.band}
        bookCount={bandInfo.bookCount}
        onComplete={() => {
          sessionStorage.removeItem('show_profile_setup');
          setShowSetup(false);
          setBandInfo(null);
          setChecked(true);
        }}
      />
    );
  }

  // While checking, show a loading spinner (prevents redirect before overlay appears)
  if (!checked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-amber-50 to-blue-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}

/** "?signin=<code>" from the Reader iPhone app's plan button: one-use, so the person lands in Safari signed in. */
const readHandoffCode = () => { try { const c = new URLSearchParams(window.location.search).get("signin") || ""; return /^[a-f0-9]{64}$/.test(c) ? c : ""; } catch { return ""; } };
function WebHandoff({ app }: { app?: AllAccessApp } = {}) {
  const { completeWebHandoff } = useAuth();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const code = readHandoffCode();
    try { const u = new URL(window.location.href); u.searchParams.delete("signin"); window.history.replaceState(null, "", u.toString()); } catch { /* keep the address */ }
    completeWebHandoff(code).catch(() => setFailed(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed) return app ? <AllAccessSignIn app={app} /> : <div><p className="bg-violet-700 px-4 py-3 text-center text-sm font-bold text-white">Sign in with the account you already made. Your plan opens right after.</p><SignIn /></div>;
  return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;
}

/** Signed out on the All Access page: the sign-in of the app they came from (Arise's, Notes', Podster's),
 *  in its colors, never the To Do homepage. Signed in, the page shows the plan right here. */
function AllAccessSignIn({ app }: { app: AllAccessApp }) {
  const brand = ALL_ACCESS_APPS[app];
  const banner = <p className="px-4 py-3 text-center text-sm font-bold text-white" style={{ background: brand.from }} data-testid="all-access-signin-first">{app === "podster" ? "Sign in with the same email as your Podster account. All Access is $10 a month and opens right here." : `Sign in with your ${brand.name} account. All Access is $10 a month and opens right here.`}</p>;
  return app === "fit" || app === "notes"
    ? <div className="relative"><div className="fixed inset-x-0 top-0 z-[60]">{banner}</div><NativeSignIn flavor={app} /></div>
    : <div>{banner}<SignIn /></div>;
}

/** The parent and teacher Reader (/reader) sits outside ProtectedRoute, so it checks the Reader plan
 *  itself: a new account with no plan goes to the plan page before it sees anything. */
function ReaderPlanGate({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const onReader = !!user && !user.isAdmin && isReaderHost() && nativeFlavor() !== "eyegaze";
  const { plan, loading } = usePlan(onReader ? token : null);
  if (onReader && loading && !plan) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  }
  if (onReader && readerLocked(plan)) return <Redirect to="/subscribe" replace />;
  return <>{children}</>;
}

/** Arise Health & Fitness and Personal Training on the website: signed out, their own branded sign-in
 *  (?start=signup opens on making an account); signed in, the app. */
function AppSignInGate({ flavor, children }: { flavor: "fit" | "trainer"; children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="fixed inset-0" style={{ background: "#f2f2f4" }} />;
  if (user) return <>{children}</>;
  let start: "welcome" | "signup" = "welcome";
  try { if (new URLSearchParams(window.location.search).get("start") === "signup") start = "signup"; } catch { /* welcome */ }
  return <NativeSignIn flavor={flavor} start={start} />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading, token } = useAuth();
  const [location] = useLocation();
  // A teacher account is part of Premium. Once the admin turns plan rules on, a
  // teacher without it is sent to the plan page, the one place they can still use.
  const isPlanTeacher = !!user && user.role === "teacher" && !user.isAdmin;
  // Arise Reader is paid for accounts made from November 9, 2026 (older ones keep it free).
  // Only the Reader (arisereader.com and the Reader and Educator apps) is locked, never To Do or Arise AAC.
  const onReader = !!user && !user.isAdmin && isReaderHost() && nativeFlavor() !== "eyegaze";
  const { plan, loading: planLoading } = usePlan(isPlanTeacher || onReader ? token : null);
  // The page shows straight away and the plan arrives behind it. Only a teacher who
  // was locked last time waits, so they don't see a dashboard flash before the plan page.
  if (isLoading || (isPlanTeacher && planLoading && lastKnownLocked())) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-amber-50 to-blue-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (!user) return <Redirect to="/" replace />;
  if (onReader && readerLocked(plan) && !["/subscribe", "/billing", "/scholarship"].includes(location.split("?")[0])) return <Redirect to="/subscribe" replace />;
  if (isPlanTeacher && teacherLocked(plan) && location.split("?")[0] !== "/billing") return <Redirect to="/billing" replace />;
  // A linked parent can also open their child's talker and family tools.
  if (user.role === 'parent' && !user.isAdmin && !(isEyeGazerApp() && (location.startsWith('/eye-gaze') || location === '/my-world' || location === '/arise-city' || location === '/reading-level-up')) && !['/parent-dashboard', '/eye-gaze-parent', '/eye-gaze-parent-controls', '/eye-gaze-talker', '/my-world', '/eye-gaze-flashcards', '/eye-gaze-life-skills', '/eye-gaze-potty'].includes(location)) {
    return <Redirect to="/parent-dashboard" replace />;
  }
  return <>{children}</>;
}

/** Shown while the administrator views the app as a real teacher account (view only). */
function ViewAsTeacherBar() {
  const { realUser, viewAsTeacher, exitViewAsTeacher } = useAuth();
  const [location, navigate] = useLocation();
  // back in the admin console, the admin is themselves again
  useEffect(() => { if (viewAsTeacher && location === "/admin") exitViewAsTeacher(); }, [location, viewAsTeacher, exitViewAsTeacher]);
  if (!realUser?.isAdmin || !viewAsTeacher) return null;
  return (
    <div role="status" className="fixed left-1/2 top-2 z-[260] flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/95 py-1.5 pl-3 pr-1.5 text-white shadow-2xl backdrop-blur-xl">
      <span className="min-w-0 truncate text-xs font-bold"><span className="mr-1.5 text-[10px] font-black uppercase tracking-widest text-amber-300">Viewing as</span>{viewAsTeacher.displayName}{viewAsTeacher.schoolName ? <span className="text-slate-400"> · {viewAsTeacher.schoolName}</span> : null}<span className="ml-1.5 text-slate-400">· view only</span></span>
      {!/(^|\.)arisereader\.com$/i.test(window.location.hostname) && <button type="button" onClick={() => navigate("/workhub")} className="flex-shrink-0 rounded-xl px-2.5 py-2 text-xs font-black text-slate-200 hover:bg-white/10">Hub</button>}
      <button type="button" onClick={() => navigate("/reader")} className="flex-shrink-0 rounded-xl px-2.5 py-2 text-xs font-black text-slate-200 hover:bg-white/10">Reader</button>
      <button type="button" onClick={() => { exitViewAsTeacher(); navigate("/admin"); }} className="flex-shrink-0 rounded-xl bg-amber-300 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-200">Exit</button>
    </div>
  );
}

function AdminPreviewBar() {
  const { realUser, adminPreviewMode, startAdminPreview, exitAdminPreview } = useAuth();
  const [location, navigate] = useLocation();

  // Previewing "as a student" has no meaning inside the admin console or Arise
  // WorkHub (the admin's own tools) — if preview mode was left on from an
  // earlier visit, drop it the moment the admin lands back here, so it can't
  // keep silently narrowing what they can see on these pages.
  useEffect(() => {
    if (!adminPreviewMode) return;
    if (location === "/admin" || location === "/workhub" || location === "/lifehub" || location === "/familyhub") exitAdminPreview();
  }, [location, adminPreviewMode, exitAdminPreview]);

  if (!realUser?.isAdmin || !adminPreviewMode) return null;

  const switchMode = (mode: "regular" | "eye-gaze") => {
    startAdminPreview(mode);
    navigate(mode === "eye-gaze" ? "/eye-gaze-home" : "/profile");
  };

  return (
    <div className="fixed left-1/2 top-2 z-[260] -translate-x-1/2 rounded-2xl border border-white/15 bg-slate-950/95 p-1.5 text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center gap-1">
        <span className="hidden px-2 text-[10px] font-black uppercase tracking-widest text-amber-300 sm:inline">Admin Preview</span>
        <button
          type="button"
          onClick={() => switchMode("regular")}
          className={`rounded-xl px-3 py-2 text-xs font-black transition ${adminPreviewMode === "regular" ? "bg-white text-slate-950" : "text-slate-300 hover:bg-white/10"}`}
        >
          Non-Arise AAC
        </button>
        <button
          type="button"
          onClick={() => switchMode("eye-gaze")}
          className={`rounded-xl px-3 py-2 text-xs font-black transition ${adminPreviewMode === "eye-gaze" ? "bg-cyan-400 text-slate-950" : "text-slate-300 hover:bg-white/10"}`}
        >
          Arise AAC
        </button>
        <button
          type="button"
          onClick={() => { exitAdminPreview(); navigate("/admin"); }}
          className="rounded-xl px-3 py-2 text-xs font-black text-amber-300 hover:bg-white/10"
        >
          Exit
        </button>
      </div>
    </div>
  );
}

function AuthenticatedNavigationTracker() {
  const { user, realUser, adminPreviewMode } = useAuth();
  const [location] = useLocation();

  useEffect(() => {
    if (!user || (adminPreviewMode && realUser?.isAdmin)) return;
    trackAuthenticatedNavigation(location, user);
  }, [location, user?.id, user?.role, user?.isAdmin, user?.is_eye_gaze_user, realUser?.isAdmin, adminPreviewMode]);

  return null;
}

/** Opens a hub on one of its tabs (the tab is passed through this tab's session storage; the hub reads it
 *  when it opens and whenever the address changes, so going back to an old address lands in the hub too). */
function OpenHubTab({ to, storageKey, value }: { to: string; storageKey: "workhub_tab" | "lifehub_tab"; value: string }) {
  try { sessionStorage.setItem(storageKey, value); } catch { /* opens on its usual first tab */ }
  return <Redirect to={to} replace />;
}

function ReaderToTodoRedirect() {
  useEffect(() => {
    window.location.replace("https://arisetodo.com/app#/lifehub");
  }, []);
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f7fc] p-6 text-center text-slate-900">
    <h1 className="text-2xl font-black">Todo Super App has its own home.</h1>
    <p className="max-w-md text-sm text-slate-600">Your LifeHub workspace is now available at arisetodo.com. You can sign in with your existing A.R.I.S.E. account.</p>
    <a href="https://arisetodo.com/app#/lifehub" className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Open Todo Super App</a>
  </main>;
}

/** A student who signed in on arisetodo.com: student accounts live on Arise Reader. */
function StudentOnTodo() {
  const { logout } = useAuth();
  return <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#f6f7fc] p-6 text-center text-slate-900">
    <h1 className="text-2xl font-black">Student accounts open in Arise Reader</h1>
    <p className="max-w-md text-sm text-slate-600">arisetodo.com is for teachers and families. Your books, quizzes and games are on arisereader.com.</p>
    <button type="button" onClick={() => { logout(); window.location.assign(`${READER_APP}#/signin?as=student`); }} className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Go to Arise Reader</button>
  </main>;
}

/** Someone who is signed in reached the sign-in screen (or just signed in): open their place.
 *  Teachers, parents, LifeHub accounts and the administrator get their hub on arisetodo.com. */
function AfterSignIn({ onReaderDomain, onTodoDomain }: { onReaderDomain: boolean; onTodoDomain: boolean }) {
  const { user } = useAuth();
  if (!user) return null;
  // The Arise AAC app is its own place: whoever signs in (an Arise AAC account, a LifeHub or
  // teacher account, the administrator) opens the eye-gaze home, never a hub on arisetodo.com.
  if (isEyeGazerApp()) return <Redirect to={user.role === "parent" ? "/eye-gaze-parent" : "/eye-gaze-home"} replace />;
  // Signed in from a Para Team invite link: straight back to join that team.
  const paraJoin = pendingParaJoin();
  if (paraJoin && isHubAccount(user)) return <Redirect to={`/para-team/join/${paraJoin}`} replace />;
  // Started buying a Team plan on arisetodo.com/teams/ before signing in: back there to pay (website only).
  const teamReturn = isHubAccount(user) ? takeTeamReturn() : null;
  if (teamReturn) { window.location.replace(teamReturn); return null; }
  // Signed in to finish signing in an Apple TV (pages/TvLink.tsx): straight back to type the code.
  const tvCode = (() => { try { const c = sessionStorage.getItem("tv_link_code"); sessionStorage.removeItem("tv_link_code"); return c; } catch { return null; } })();
  if (tvCode !== null) return <Redirect to={`/tv${tvCode ? `?code=${encodeURIComponent(tvCode)}` : ""}`} replace />;
  if (isHubAccount(user)) {
    // A teacher, admin or parent who signs in on arisereader.com lands in their hub on arisetodo.com, Arise Reader
    // already added, after a short loading screen (Dec 22, 2026; shared/readerHandoff.ts). The Reader iPhone apps
    // stay in the Reader: they can't open arisetodo.com's web code.
    if (onReaderDomain && readerFirst(user)) return isReaderApp() ? <OpenReaderPage /> : <ReaderToHubHandoff />;
    if (onReaderDomain) return <ReaderToHubHandoff />;
    // A new sign-in always opens the person's hub Home, with Reader available
    // from that hub's menu; saved subpages remain available after they enter.
    if (user.role === "teacher") return <OpenHubTab to="/workhub" storageKey="workhub_tab" value="overview" />;
    if (user.role === "parent") return <OpenHubTab to="/lifehub" storageKey="lifehub_tab" value="home" />;
    return <Redirect to={hubPathFor(user)} replace />;
  }
  if (onTodoDomain) return <StudentOnTodo />;
  return <Redirect to="/" replace />;
}

/** The invite code someone was holding when they went to sign in or make an account (pages/ParaTeam.tsx). */
function pendingParaJoin(): string {
  try { const c = localStorage.getItem("para_team_join_code") || ""; return /^[a-z2-9]{12}$/.test(c) ? c : ""; } catch { return ""; }
}

/** A new account can land in a hub without passing the sign-in screen: send it on to join the team. */
function ParaJoinResume() {
  const { user } = useAuth();
  useEffect(() => {
    if (!user || !isHubAccount(user)) return;
    const code = pendingParaJoin();
    if (code && !window.location.hash.startsWith("#/para-team/join/")) window.location.hash = `/para-team/join/${code}`;
  }, [user]);
  return null;
}

/** A teacher, parent or the administrator on arisereader.com opens the Reader rather than a hub. */
const readerFirst = (user: { role?: string | null; isAdmin?: boolean } | null | undefined) => !!user && (user.isAdmin === true || user.role === "teacher" || user.role === "parent");

/** The admin console is in the Reader now: old #/admin links open it there. */
function OpenReaderAdmin() {
  useEffect(() => { try { sessionStorage.setItem("reader_page_view", "admin:overview"); } catch { /* opens on Overview */ } goToReader(); }, []);
  return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;
}

/** Leaves the app for the Reader's own page (/reader): a real page load, not a hash change. */
function OpenReaderPage() {
  useEffect(() => { goToReader(); }, []);
  return <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;
}

/** The retired dark To-Do marketing screen is no longer part of the app.
 * Visitors arriving at /app#/ are sent to the current white homepage,
 * while sign-in and authenticated Work/Life hubs keep their existing routes. */
function TodoPublicHomeRedirect() {
  useEffect(() => {
    if (window.location.protocol === "capacitor:") {
      window.location.hash = "#/signin";
    } else {
      window.location.replace("/");
    }
  }, []);
  return <main className="min-h-screen bg-[#f9fafc] p-8 text-center"><a href={window.location.protocol === "capacitor:" ? "#/signin" : "/"} className="font-semibold text-indigo-700 underline">Open Todo Super App</a></main>;
}

/** While a page's code arrives: the last hub's own background (never a white flash on a dark theme),
 *  and a loading circle only if it takes more than a moment — a quick switch shows nothing at all. */
function PageFallback({ path }: { path: string }) {
  const hub = /^\/(workhub|teacher-hub|lifehub|familyhub|to-do|duo|hub)(\/|$)/.test(path);
  return hub ? <HubWaiting /> : <div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" style={{ opacity: 0, animation: "spin 1s linear infinite, arise-fade-in .3s ease .6s forwards" }} /></div>;
}

function AppRoutes() {
  const { user, isLoading, token } = useAuth();
  // Eye gaze mode: a student's Library is the one built for eye gaze (components/eye-gaze/gaze/GazeHome.tsx).
  const [gazeRoutes] = useEyeGaze(user?.id, !!user?.is_eye_gaze_user);
  // In the iPhone apps: hand Apple's running Todo Super App Unlimited subscriptions (renewals) to the server.
  useEffect(() => { if (user && token) startAppleSync(token); }, [user, token]);
  // Todo Super App: open the hub a time or place rule picks when the app opens (lib/hubAutoOpen.ts).
  useHubAutoOpen(user?.id, !!user && !isLoading);
  // The routes below remount when the page changes. A page that redirects lands on another page that
  // often redirects too (a game → "/" → the hub); without a fresh mount React reused the first Redirect,
  // the next hop never ran, and the screen stayed blank.
  const [routePath] = useLocation();
  // Eye-gaze mode is only for non-privileged learner accounts. Admin,
  // teacher, and parent roles must always keep the standard site layout.
  const eyeGazerApp = isEyeGazerApp();
  const isEyeGazeStudent = !!user && user.role !== 'parent' && (eyeGazerApp || (!user.isAdmin && user.role !== 'teacher' && !!user.is_eye_gaze_user));
  const domain = typeof window === "undefined" ? "" : window.location.hostname.toLowerCase();
  // The two Arise Reader iPhone apps act as arisereader.com; the Todo Super App as arisetodo.com.
  const onReaderDomain = domain === "arisereader.com" || domain === "www.arisereader.com" || isReaderApp();
  const onTodoDomain = isTodoHostName(domain) || (window.location.protocol === "capacitor:" && !isReaderApp());
  // An adult in one hub is a tap away from the other (and from the split screen): fetch both hubs'
  // code, and the other hub's saved copy, as soon as the page has loaded, so switching between
  // Arise WorkHub and Arise LifeHub is instant — no white screen and no loading circle, even the
  // first time. (The copy waits a moment more, so the hub being opened gets the connection first.)
  // Arise Reader's plan lock, for every page (the Reader's own page at /reader skips the routes
  // below, so the lock can't live only in them): a new account with no plan sees only the plan page.
  const readerLockOn = !!user && !user.isAdmin && onReaderDomain && !eyeGazerApp;
  const { plan: readerPlan } = usePlan(readerLockOn ? token : null);
  const readerPlanLocked = readerLockOn && readerLocked(readerPlan);
  // The plan page is the first page a new family sees: have it ready so it opens with no loading spinner.
  // While Arise Reader is free (shared/readerFree.ts) a new parent goes from sign-up straight to the Reader's own page:
  // have that ready too, so no loading spinner shows in between.
  useEffect(() => { if (onReaderDomain) { ReaderSubscribe.preload(); if (READER_FREE_FOR_ALL) AriseReader.preload(); } }, [onReaderDomain]);
  // Views, sorts, the Tasks design, Ari's chats and the like follow the account (lib/accountPrefs.ts, Dec 5, 2026).
  useEffect(() => { startAccountPrefs(user ? token : null, user?.id); }, [token, user?.id]);
  const hubAdult = isHubAccount(user);
  const hubUserId = hubAdult ? user?.id : undefined;
  // Every hub's code and saved copy are made ready ahead, so switching hubs is instant (the owner, Dec 5, 2026: it took
  // seconds). On the website it waits until the page is idle. In the iPhone and iPad apps it waits longer and does one
  // thing at a time, spaced out: preparing all of it at once right after the app opened froze the screen for a moment.
  useEffect(() => {
    if (!hubAdult) return;
    const native = isNativeApp();
    const timers: number[] = [];
    let idle = 0, stopped = false;
    const after = (ms: number, fn: () => void) => { timers.push(window.setTimeout(() => { if (!stopped) fn(); }, ms)); };
    const whenIdle = (fn: () => void) => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
      if (ric) idle = ric(fn, { timeout: 4000 }); else after(1200, fn);
    };
    const data = () => {
      if (!token || !hubUserId) return;
      void import("@/components/teacher-hub/useHubWorkspace").then((m) => m.prefetchWorkHub(hubUserId, token)).catch(() => {});
      void import("@/lib/useTodoCloud").then((m) => { void m.prefetchLifeHub(hubUserId, token); void m.prefetchFamilyHub(hubUserId, token); }).catch(() => {});
      void import("@/pages/FamilyHub").then((m) => m.prefetchFamilyInfo(hubUserId, token)).catch(() => {});
      // Your own hubs and sub-hubs too (the hubs strip opens them).
      void fetch(`${API_BASE}/api/hub-spaces`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(async (body) => {
        const spaces = Array.isArray(body?.spaces) ? (body.spaces as { id?: unknown; base?: unknown }[]).slice(0, 20) : [];
        const [work, life] = await Promise.all([import("@/components/teacher-hub/useHubWorkspace"), import("@/lib/useTodoCloud")]);
        for (const x of spaces) {
          if (stopped || typeof x?.id !== "string") return;
          await (x.base === "work" ? work.prefetchWorkSpace(hubUserId, token, x.id) : life.prefetchLifeSpace(hubUserId, token, x.id)).catch(() => {});
        }
      }).catch(() => {});
    };
    const run = () => {
      if (native) {
        const steps = [() => AriseTodo.preload(), () => TeacherHub.preload(), () => FamilyHub.preload(), data];
        steps.forEach((step, i) => after(i * 1500, step));
      } else {
        TeacherHub.preload(); AriseTodo.preload(); DuoSplit.preload(); FamilyHub.preload();
        after(1500, () => whenIdle(data));
      }
    };
    const later = () => after(native ? 4000 : 1500, () => (native ? run() : whenIdle(run)));
    if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
    return () => {
      stopped = true;
      window.removeEventListener("load", later); timers.forEach((t) => window.clearTimeout(t));
      const cic = (window as any).cancelIdleCallback as undefined | ((id: number) => void);
      if (idle && cic) cic(idle);
    };
  }, [hubAdult, hubUserId, token]);
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-amber-50 to-blue-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  // TTS Buddy (arisereader.com/buddy) is free and needs no account: a student signed in to Arise Reader on a school
  // laptop still gets their worksheet, never the Reader plan page.
  const buddyPage = /^\/buddy(\/|$)/.test(routePath.split("?")[0]);
  if (readerPlanLocked && !buddyPage && !["/subscribe", "/billing", "/scholarship"].includes(routePath.split("?")[0])) {
    if (isReaderPage() && !isReaderApp()) { window.location.replace("/#/subscribe"); return null; }
    if (isReaderPage()) { window.location.hash = "#/subscribe"; return null; }
    return <Redirect to="/subscribe" replace />;
  }
  // Arise Reader has its own address (/reader), so it is answered here, before the hash
  // router — a page of its own rather than a screen inside the To-Do app. Signing in is still the
  // hub's, so a signed-out visitor is sent to that screen.
  // The To Do app has no Reader page in it (it was an empty screen): back to the hub.
  if (isReaderPage() && readerNotInThisApp()) { window.location.replace(`/#${user ? (user.isAdmin ? "/workhub" : hubPathFor(user)) : "/signin"}`); return null; }
  if (isReaderPage()) {
    // The Arise AAC app never shows Arise Reader: an old "#/reader" address opens Arise AAC.
    if (isEyeGazerApp()) { window.location.hash = user ? (user.role === "parent" ? "#/eye-gaze-parent" : "#/eye-gaze-home") : "#/signin"; return null; }
    if (!user) { goToSignIn(); return null; }
    // Its code may still be loading: show the spinner meanwhile (without a loading boundary here,
    // React stopped with error 426 and the Educator app showed "Something went wrong").
    return <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-background"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>}><AriseReader /></Suspense>;
  }
  // The To Do iPhone app opens only To Do's own pages (shared/todoNativeRoutes.ts).
  if (isNativeApp() && nativeFlavor() === "todo" && !todoNativeAllows(routePath)) return isLoading ? null : <Redirect key="todo-only" to={user ? hubPathFor(user) : "/signin"} replace />;
  return (
    <Suspense fallback={<PageFallback path={routePath} />}>
    <Switch key={routePath}>
      <Route path="/fit">
        {/* Signed out on the website: Arise Health & Fitness's own sign-in (from arisetodo.com/cooked/), not the To Do homepage. */}
        <AppSignInGate flavor="fit"><ProtectedRoute><FitApp /></ProtectedRoute></AppSignInGate>
      </Route>
      {/* Todo Super App Unlimited: one $10 plan for To Do, Notes, Fit and Podster (pages/AllAccess.tsx). */}
      <Route path="/all-access">
        {/* Signed out (from an app's "Get it on arisetodo.com" link): sign in or make a free account right here,
            then this same page shows the plan. Never the homepage. */}
        {/* A sign-in link from an app wins over whoever was signed in on this browser before. */}
        {readHandoffCode() ? <WebHandoff app={allAccessFor()} /> : user ? <AllAccess /> : <AllAccessSignIn app={allAccessFor()} />}
      </Route>
      {/* Arise Coaching: the public trainer directory, and Personal Training for coaches. */}
      <Route path="/trainers"><TrainersPage /></Route>
      {/* A trainer's own website, built in Personal Training (shared/coachSite.ts). No sign-in. */}
      <Route path="/t/:slug"><TrainerSitePage /></Route>
      {/* TTS Buddy (arisetodo.com/buddy): the teacher's phone and the student's laptop. No sign-in. */}
      <Route path="/buddy"><TtsBuddyPage /></Route>
      {/* An online quiz kids take on their laptops (arisetodo.com/q/CODE, shared/onlineQuiz.ts). No sign-in. */}
      <Route path="/q"><TakeQuizPage /></Route>
      <Route path="/q/:code">{(p: any) => <TakeQuizPage code={p.code} />}</Route>
      <Route path="/buddy/:mode">{(p: any) => <TtsBuddyPage mode={p.mode} />}</Route>
      {/* A trainer's own branded web app (shared/coachBrand.ts). No sign-in to see it. */}
      <Route path="/c/:slug"><BrandAppPage /></Route>
      {/* Arise Talk: the talking boards (no account needed). */}
      <Route path="/talk"><TalkApp /></Route>
      {/* A goal quiz a teacher sent as a link: no sign-in (shared/hubIep.ts). */}
      <Route path="/goal-quiz/:code"><GoalQuizPage /></Route>
      <Route path="/trainer">
        {/* Signed out on the website: Personal Training's own sign-in (from arisetodo.com/cooked-pt/). */}
        <AppSignInGate flavor="trainer"><ProtectedRoute><TrainerApp /></ProtectedRoute></AppSignInGate>
      </Route>
      <Route path="/lifehub">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : onReaderDomain && isHubAccount(user) ? <ReaderToHubHandoff /> : onReaderDomain && !user ? <Redirect to="/signin" replace /> : onReaderDomain ? <ReaderToTodoRedirect /> : <TodoGate><AriseTodo key="life" /></TodoGate>}
      </Route>
      <Route path="/hub/:id">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : !user ? <Redirect to="/signin" replace /> : <TodoGate><HubSpacePage /></TodoGate>}
      </Route>
      <Route path="/familyhub">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : onReaderDomain && isHubAccount(user) ? <ReaderToHubHandoff /> : onReaderDomain && !user ? <Redirect to="/signin" replace /> : onReaderDomain ? <ReaderToTodoRedirect /> : !user ? <Redirect to="/signin" replace /> : <FamilyHub />}
      </Route>
      <Route path="/to-do">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : onReaderDomain && isHubAccount(user) ? <ReaderToHubHandoff /> : onReaderDomain && !user ? <Redirect to="/signin" replace /> : onReaderDomain ? <ReaderToTodoRedirect /> : <TodoGate><AriseTodo /></TodoGate>}
      </Route>
      <Route path="/todo-admin">
        {user?.isAdmin ? <ProtectedRoute><TodoAdmin /></ProtectedRoute> : user ? <Redirect to="/" replace /> : <Redirect to="/signin" replace />}
      </Route>
      <Route path="/admin-handoff">
        {onTodoDomain ? <TodoAdminHandoff /> : <Redirect to="/signin" replace />}
      </Route>
      <Route path="/saved">
        {isEyeGazeStudent ? <Redirect to="/library" replace /> : <ProtectedRoute><FypMyBooksPage /></ProtectedRoute>}
      </Route>
      <Route path="/tv">
        <TvLink />
      </Route>
      <Route path="/signin">
        {user ? <AfterSignIn onReaderDomain={onReaderDomain} onTodoDomain={onTodoDomain} /> : isNativeApp() ? <NativeSignIn /> : <SignIn />}
      </Route>
      <Route path="/updates">
        <WhatsNew />
      </Route>
      <Route path="/explore-reader">
        <Redirect to="/" replace />
      </Route>
      <Route path="/">
        {onTodoDomain ? (!user ? <TodoPublicHomeRedirect /> : <Redirect key="home-to-hub" to={hubPathFor(user)} replace />) : user ? (eyeGazerApp ? <Redirect key="home-to-eyegaze" to={user.role === "parent" ? "/eye-gaze-parent" : "/eye-gaze-home"} replace /> : onReaderDomain && readerFirst(user) ? (isReaderApp() ? <OpenReaderPage /> : <ReaderToHubHandoff />) : isHubAccount(user) ? <Redirect key="home-to-hub" to={hubPathFor(user)} replace /> : isEyeGazeStudent ? <StudentSetupGate><Redirect to="/eye-gaze-home" replace /></StudentSetupGate> : <StudentSetupGate><Redirect to="/library" replace /></StudentSetupGate>) : isNativeApp() ? <Redirect to="/signin" replace /> : <iframe src="/reader-landing.html" title="Arise Reader — discover reading" style={{width:"100%",height:"100dvh",border:0,display:"block"}} />}
      </Route>
      <Route path="/register">
        {user ? (eyeGazerApp ? <Redirect to={user.role === "parent" ? "/eye-gaze-parent" : "/eye-gaze-home"} replace /> : isHubAccount(user) ? <Redirect to={hubPathFor(user)} replace /> : isEyeGazeStudent ? <StudentSetupGate><Redirect to="/eye-gaze-home" replace /></StudentSetupGate> : <StudentSetupGate><Redirect to="/library" replace /></StudentSetupGate>) : <Register />}
      </Route>
      <Route path="/register-independent">
        {user ? (eyeGazerApp ? <Redirect to={user.role === "parent" ? "/eye-gaze-parent" : "/eye-gaze-home"} replace /> : isHubAccount(user) ? <Redirect to={hubPathFor(user)} replace /> : isEyeGazeStudent ? <StudentSetupGate><Redirect to="/eye-gaze-home" replace /></StudentSetupGate> : <StudentSetupGate><Redirect to="/library" replace /></StudentSetupGate>) : <Redirect to="/parent-signup" replace />}
      </Route>
      {/* Arise Sign (pages/SignPage.tsx): the page a signer opens from their email. No account needed. */}
      {/* Arise Classroom (pages/StudentClass.tsx): students sign in with the class code and their own code. No account. */}
      <Route path="/class">
        <StudentClass />
      </Route>
      <Route path="/class/:code">
        <StudentClass />
      </Route>
      <Route path="/sign/:token">
        <SignPage />
      </Route>
      <Route path="/meet/:token">
        <MeetingPoll />
      </Route>
      <Route path="/recovery/:token">
        <RecoveryReferral />
      </Route>
      <Route path="/f/:token">
        <FillForm />
      </Route>
      <Route path="/book/manage/:token">
        <BookPage />
      </Route>
      <Route path="/book/:handle">
        <BookPage />
      </Route>
      <Route path="/plans/:token">
        <LessonPlansPublic />
      </Route>
      <Route path="/family-photos/:token">
        <FamilyPhotosShare />
      </Route>
      <Route path="/join/:token">
        <JoinFamily />
      </Route>
      <Route path="/share/:token">
        <TodoShare />
      </Route>
      <Route path="/duo">
        <DuoSplit />
      </Route>
      <Route path="/try/iep-writer">
        <TryIepWriter />
      </Route>
      <Route path="/drop/:code">
        <DropReceive />
      </Route>
      <Route path="/teacher-signup">
        <TeacherSignup />
      </Route>
      <Route path="/reset-password">
        <ResetPassword />
      </Route>
      <Route path="/parent-signup">
        <ParentSignup />
      </Route>
      {/* A parent answering a student's request for camera quizzes (from an email; no account needed). */}
      <Route path="/quiz-permission">
        <QuizPermission />
      </Route>
      {/* The family page: what teachers share about a child, and messages with them. Opens for a signed-in
          parent, or with a teacher's private family link (#/family?k=...) and no account at all. */}
      <Route path="/family">
        <FamilyPortal />
      </Route>
      {/* The parent portal and the teacher dashboard now live inside the hubs (Arise LifeHub and Arise WorkHub). */}
      <Route path="/parent-dashboard">
        <Redirect to="/reader" replace />
      </Route>
      <Route path="/teacher-dashboard">
        <Redirect to="/reader" replace />
      </Route>
      {/* Arise Reader's teacher and parent tools, on their own page rather than inside a hub.
          Signing in still happens in the hub, so a signed-out visitor goes to the sign-in screen. */}
      <Route path="/reader">
        {!user ? <Redirect to="/signin" replace /> : <ReaderPlanGate><AriseReader /></ReaderPlanGate>}
      </Route>
      {/* Office, the AI tools and the premium plugins open from the hubs' App Store, so they let in
          whoever the hubs do: teachers, parents, personal accounts and admins. They don't use
          ProtectedRoute, which sends parents to the Reader and plan-less teachers to Billing. */}
      <Route path="/ai-apps">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <PremiumStudio /> : <Redirect to="/" replace />}
      </Route>
      <Route path="/ambient">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <AmbientStandby /> : <Redirect to="/" replace />}
      </Route>
      <Route path="/class-goal">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <ClassGoalBoard /> : <Redirect to="/" replace />}
      </Route>
      <Route path="/math-lessons">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <MathLessons /> : <Redirect to="/" replace />}
      </Route>
      {/* Arise Notes, the AI note taker, inside Todo Super App (also on its own at /notes/). */}
      <Route path="/arise-notes">
        {!user ? <Redirect to="/signin" replace /> : <AriseNotesPage />}
      </Route>
      <Route path="/office">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <AriseOffice /> : <Redirect to="/" replace />}
      </Route>
      {/* Para Team (pages/ParaTeam.tsx): a teacher's shared space with their paras and 1:1s. The
          invite link opens the join page signed in or not; it brings them back here after signing in. */}
      <Route path="/para-team/join/:code">
        <JoinParaTeam />
      </Route>
      <Route path="/para-team">
        {!user ? <Redirect to="/signin" replace /> : <ParaTeamOpenInHub />}
      </Route>
      <Route path="/pro">
        {!user ? <Redirect to="/signin" replace /> : isHubAccount(user) ? <ProApps /> : <Redirect to="/" replace />}
      </Route>
      <Route path="/workhub">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : onReaderDomain && isHubAccount(user) ? <ReaderToHubHandoff /> : !user ? <Redirect to="/signin" replace /> : <TeacherHub />}
      </Route>
      <Route path="/teacher-hub">
        {eyeGazerApp ? <Redirect to={user ? "/eye-gaze-home" : "/signin"} replace /> : onReaderDomain && isHubAccount(user) ? <ReaderToHubHandoff /> : !user ? <Redirect to="/signin" replace /> : <TeacherHub />}
      </Route>
      <Route path="/hub">
        <Redirect to="/workhub" replace />
      </Route>
      <Route path="/teacher-scenes">
        {user && (user.role === "teacher" || user.isAdmin)
          ? <ProtectedRoute><TeacherScenes /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/scene-live">
        {user && user.role === "student" && !user.isAdmin
          ? <ProtectedRoute><StudentSceneLive /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      {/* Public: shareable with teachers who don't have an account yet. */}
      <Route path="/teacher-arise-2">
        <TeacherArise2 />
      </Route>
      <Route path="/for-teachers">
        <TeacherArise2 />
      </Route>
      {/* Public: shareable with parents who don't have an account yet. */}
      <Route path="/for-parents">
        <ParentArise2 />
      </Route>
      {/* Public: plans and pricing. */}
      <Route path="/pricing">
        {isNativeApp() ? <NativePlans /> : <Pricing />}
      </Route>
      {/* Arise Reader needs a plan: what it costs and how to get it. */}
      {/* Public: ask for Arise Reader free (a scholarship or a grant). */}
      <Route path="/scholarship">
        <ReaderScholarship />
      </Route>
      <Route path="/subscribe">
        {/* Signed out (a parent who tapped a plan in the app lands here in Safari): sign in first, then the
            same page opens to pay. Never a new account. */}
        {readHandoffCode() ? <WebHandoff /> : user ? <ReaderSubscribe /> : <div>
          <p className="bg-violet-700 px-4 py-3 text-center text-sm font-bold text-white" data-testid="subscribe-signin-first">Sign in with the account you already made. Your plan opens right after.</p>
          {isNativeApp() ? <NativeSignIn /> : <SignIn />}
        </div>}
      </Route>
      {/* A teacher's plan: what they have, and paying for Premium. */}
      <Route path="/billing">
        {/* Billing is the teacher's plan page. A parent (back from Stripe, say, after picking Arise Math)
            goes to LifeHub's Reader page, where their add-ons are, never the sign-in screen; a payment's
            ?paid= id rides along and is confirmed there (HubAddons). */}
        {isNativeApp() && user ? <NativePlans />
          : user && (user.role === "teacher" || user.isAdmin) ? <ProtectedRoute><Billing /></ProtectedRoute>
          : user && user.role === "parent" ? <OpenHubTab to="/lifehub" storageKey="lifehub_tab" value="reader" />
          : user && user.role === "todo" ? <Redirect to="/lifehub" replace />
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/tutorial">
        <Tutorial />
      </Route>
      {/* The five-minute welcome show for a room of students: public, nothing is saved. */}
      <Route path="/present">
        <StudentShow />
      </Route>
      <Route path="/tutorial/present">
        <StudentShow />
      </Route>
      <Route path="/tutorial/student">
        <Tutorial />
      </Route>
      <Route path="/tutorial/teacher">
        <Tutorial />
      </Route>
      <Route path="/tutorial/eye-gaze">
        <Tutorial />
      </Route>
      <Route path="/tutorial/parent">
        <Tutorial />
      </Route>
      <Route path="/leaderboard">
        {isEyeGazeStudent
          ? <ProtectedRoute><EyeGazeAccessGate path="/leaderboard"><EyeGazeProgress /></EyeGazeAccessGate></ProtectedRoute>
          : user && !user.isAdmin && user.role !== 'teacher' && user.role !== 'parent'
            ? <ProtectedRoute><StudentProgress /></ProtectedRoute>
            : <LeaderboardPage />}
      </Route>
      {/* A short competition with its own leaderboard: www.arisereader.com/#/fall-break */}
      <Route path="/fall-break">
        <TimedCompetition slug="fall-break" />
      </Route>
      <Route path="/competitions/:slug">
        {(params: { slug: string }) => <CompetitionPage slug={params.slug} />}
      </Route>
      <Route path="/competition">
        {isEyeGazeStudent ? <Redirect to="/eye-gaze-games" replace /> : <Competition />}
      </Route>
      <Route path="/about">
        <About />
      </Route>
      <Route path="/reading-club">
        {isEyeGazeStudent ? <Redirect to="/library" replace /> : <ReadingClub />}
      </Route>
      {/* A.R.I.S.E. Beginners: Reader for younger readers (K–3), same points, leaderboard and prizes. Staff and parents preview. */}
      <Route path="/beginners">
        <ProtectedRoute><Beginners /></ProtectedRoute>
      </Route>
      {/* English Explorer: the English-language-learner program (students a teacher turned it on for; staff can preview). */}
      <Route path="/english">
        <ProtectedRoute><EnglishExplorer /></ProtectedRoute>
      </Route>
      <Route path="/polls">
        {isEyeGazeStudent ? <Redirect to="/eye-gaze-home" replace /> : <ProtectedRoute><Polls /></ProtectedRoute>}
      </Route>
      <Route path="/library">
        <ProtectedRoute>{isEyeGazeStudent ? <Redirect to="/eye-gaze-lessons" replace /> : gazeRoutes.on && user?.role === "student" ? <Suspense fallback={null}><GazeHome /></Suspense> : <Library />}</ProtectedRoute>
      </Route>
      <Route path="/avatar-world">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user && !isReaderApp()
          ? <ProtectedRoute><AvatarWorld /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/my-home">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><HomeInterior /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/club-arise">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Redirect to="/games" replace /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/arise-arcade">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Redirect to="/games" replace /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/club-arise/theater">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><ClubTheater /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/city/smash">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><SmashRoom /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/city/build">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><BuildZone /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/city">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><AriseCity /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/games">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Games /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      {/* Study Squad: students play, teachers and admins also come here to add study sets. */}
      <Route path="/study">
        {user && user.role !== "parent" && !user.is_eye_gaze_user
          ? <ProtectedRoute><StudySquad /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/worlds">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Redirect to="/games" replace /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/neighborhood">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Redirect to="/city" replace /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/board-game-world">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><BoardGameWorld /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/halloread-mystery">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><MidnightMystery halloread /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/ultimate-chess">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><UltimateChess /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/paintball-arena">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><PaintballArena /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/skybound-sprint">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><SkyboundSprint /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/aurora-rally">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><AuroraRally /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/twinlight-run">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><StandaloneGame key="twinlight-run" file="twinlight-run" title="Twinlight Run" /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/chime-of-aoren">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><StandaloneGame key="chime-of-aoren" file="chime-of-aoren" title="Chime of Aoren" /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/laser-royale">
        {user && !user.isAdmin && user.role === "student" && !user.is_eye_gaze_user
          ? <ProtectedRoute><Redirect to="/games" replace /></ProtectedRoute>
          : <Redirect to="/" replace />}
      </Route>
      <Route path="/course/:id">
        <ProtectedRoute>{isEyeGazeStudent ? <EyeGazeAccessGate path="/library"><CoursePage /></EyeGazeAccessGate> : <CoursePage />}</ProtectedRoute>
      </Route>
      <Route path="/quiz/:id">
        <ProtectedRoute><Quiz /></ProtectedRoute>
      </Route>
      <Route path="/reads">
        <ProtectedRoute><ReadHub /></ProtectedRoute>
      </Route>
      <Route path="/reads/book/:id">
        <ProtectedRoute><BookReader /></ProtectedRoute>
      </Route>
      <Route path="/reads/poem/:slug">
        <ProtectedRoute><PoemReader /></ProtectedRoute>
      </Route>
      <Route path="/news">
        <ProtectedRoute><AriseNews /></ProtectedRoute>
      </Route>
      <Route path="/news/:slug">
        <ProtectedRoute><NewsArticle /></ProtectedRoute>
      </Route>
      <Route path="/read/:id">
        <ProtectedRoute>{isEyeGazeStudent ? <EyeGazeAccessGate path="/library"><ReadBook /></EyeGazeAccessGate> : <ReadBook />}</ProtectedRoute>
      </Route>
      <Route path="/profile">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      {/* The admin console lives in Arise WorkHub's Arise Reader group. */}
      <Route path="/admin">
        {user?.isAdmin ? <OpenReaderAdmin /> : user ? <Redirect to="/" replace /> : <Redirect to="/signin" replace />}
      </Route>
      {/* Rewards has its own menu: the Reward Store for a student, the family's rewards for a parent. */}
      <Route path="/rewards">
        {user?.role === "parent" ? <Redirect to="/reader?view=rewards" replace /> : <ProtectedRoute><StudentProgress view="rewards" /></ProtectedRoute>}
      </Route>
      <Route path="/progress">
        <ProtectedRoute>{isEyeGazeStudent ? <EyeGazeAccessGate path="/leaderboard"><EyeGazeProgress /></EyeGazeAccessGate> : <GrowthCheck />}</ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-home">
        <ProtectedRoute><KidsApp tab="home" /></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-apps">
        <ProtectedRoute><KidsApp tab="apps" /></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-stickers">
        <ProtectedRoute><KidsApp tab="stickers" /></ProtectedRoute>
      </Route>
      {/* Each game on its own page, from its own tile on the Apps page (Back goes to Apps). */}
      <Route path="/eye-gaze-play/:game">
        {(params) => <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games"><KidsPlay game={params.game} /></EyeGazeAccessGate></ProtectedRoute>}
      </Route>
      <Route path="/eye-gaze-quizzes">
        <ProtectedRoute><EyeGazeAccessGate path="/library"><KidsLibrary mode="quizzes" /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-books">
        <ProtectedRoute><EyeGazeAccessGate path="/library"><KidsLibrary mode="books" /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      {/* The earlier Arise AAC home, kept at its own address. */}
      <Route path="/eye-gaze-classic-home">
        <ProtectedRoute><EyeGazeHome /></ProtectedRoute>
      </Route>
      {/* Wren, the AI-voice talker, inside the Arise AAC app (same grown-up permission as My Talker). */}
      <Route path="/eye-gaze-wren">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-talker"><EyeGazeWren /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-buddy">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-buddy"><EyeGazeBuddy /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      {/* Lessons & books on their own page in the eye-gaze menu (same permission as the library). */}
      <Route path="/eye-gaze-lessons">
        <ProtectedRoute><EyeGazeAccessGate path="/library"><EyeGazeLessons /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-games">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games" anyOf={["/eye-gaze-games", "/library"]}><EyeGazeGames /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-tv">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-tv"><EyeGazeTV /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-flashcards">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-flashcards"><EyeGazeFlashcards /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-fidgets">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games"><EyeGazeFidgetLab /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-farm">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games"><EyeGazeFarmWorld /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/eye-gaze-life-skills">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-life-skills"><EyeGazeLifeSkills /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-potty">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-life-skills"><EyeGazePottyCoach /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-account">
        <ProtectedRoute><EyeGazeAccount /></ProtectedRoute>
      </Route>
      <Route path="/arise-city">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games"><ARISECityComingLater /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/reading-level-up">
        <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-games"><ReadingLevelUp /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/buddy-world">
        <Redirect to="/my-world" replace />
      </Route>
      <Route path="/eye-gaze-photo-talk">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-talker"><EyeGazePhotoTalk /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/my-world">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/my-world"><EyeGazeMyWorld /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-talker">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeAccessGate path="/eye-gaze-talker"><EyeGazeTalker /></EyeGazeAccessGate></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-parent">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeParentMode /></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-parent-controls">
        {isEyeGazeStudent || user?.role === 'parent' ? <ProtectedRoute><EyeGazeParentControls /></ProtectedRoute> : <Redirect to="/" replace />}
      </Route>
      <Route path="/eye-gaze-quiz/:id">
        <ProtectedRoute><EyeGazeAccessGate path="/library"><EyeGazeQuiz /></EyeGazeAccessGate></ProtectedRoute>
      </Route>
      <Route path="/quiz-builder">
        <ProtectedRoute><QuizBuilder /></ProtectedRoute>
      </Route>
      <Route path="/live-quiz">
        <ProtectedRoute><LiveQuiz /></ProtectedRoute>
      </Route>
      <Route path="/live-quiz/:id">
        <ProtectedRoute><LiveQuiz /></ProtectedRoute>
      </Route>
      <Route path="/quiz-builder/:id">
        <ProtectedRoute><QuizBuilder /></ProtectedRoute>
      </Route>
      <Route path="/custom-quiz/:id">
        <ProtectedRoute>{isEyeGazeStudent ? <EyeGazeAccessGate path="/library"><EyeGazeCustomLesson /></EyeGazeAccessGate> : <CustomEyeGazeQuiz />}</ProtectedRoute>
      </Route>
      <Route path="/student-profile/:id">
        <ProtectedRoute><StudentProfileView /></ProtectedRoute>
      </Route>
      <Route path="/messages/:id">
        <ProtectedRoute><StudentMessages /></ProtectedRoute>
      </Route>
      <Route path="/student-certificates/:id">
        <ProtectedRoute><StudentCertificates /></ProtectedRoute>
      </Route>
      <Route path="/fyp">
        {isEyeGazeStudent ? <Redirect to="/eye-gaze-home" replace /> : <ProtectedRoute><FypPage /></ProtectedRoute>}
      </Route>
      <Route path="/fyp/share/:token">
        {(params) => <FypSharePage token={params.token} />}
      </Route>
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

// Full-screen games need the whole screen: site tabs, banners and popups would cover their controls.
// Cooked, Personal Training, the trainer directory and Arise Talk are whole apps of their own on the
// website too, so the site's side tabs (points, Avatar World) and pop-ups stay off them.
const FULLSCREEN_GAME_ROUTES = ["/to-do", "/lifehub", "/familyhub", "/family", "/games", "/study", "/paintball-arena", "/aurora-rally", "/skybound-sprint", "/twinlight-run", "/chime-of-aoren", "/present", "/tutorial/present", "/fit", "/trainer", "/trainers", "/talk"];
// Sticky notes go on any page (the owner, Dec 13, 2026: "the sticky note doesn't show on LifeHub, only WorkHub"):
// LifeHub, FamilyHub, To Do, Cooked and Talk are on the full-screen list above for the site's pop-ups, but a note is
// yours, so it shows there too. Only the games (their controls fill the screen) and pages for someone else's visitors
// (a trainer's website, a client page, a buddy invite) leave them off.
const NO_STICKY_ROUTES = ["/games", "/study", "/paintball-arena", "/aurora-rally", "/skybound-sprint", "/twinlight-run", "/chime-of-aoren", "/present", "/tutorial/present"];
export const stickiesAllowedOn = (hash: string) => { const p = hash.replace(/^#/, "").split("?")[0]; return !(NO_STICKY_ROUTES.includes(p) || p.startsWith("/t/") || p.startsWith("/c/") || p === "/buddy" || p.startsWith("/buddy/")); };
function useStickiesAllowed() {
  const [on, setOn] = useState(() => stickiesAllowedOn(window.location.hash));
  useEffect(() => {
    const update = () => setOn(stickiesAllowedOn(window.location.hash));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return on;
}
function useFullscreenGameRoute() {
  // Trainer websites (#/t/<slug>) belong to the trainer: no Arise pop-ups or install prompts for their visitors.
  const read = () => { const p = window.location.hash.replace(/^#/, "").split("?")[0]; return FULLSCREEN_GAME_ROUTES.includes(p) || p.startsWith("/t/") || p.startsWith("/c/") || p === "/buddy" || p.startsWith("/buddy/"); };
  const [inGame, setInGame] = useState(read);
  useEffect(() => {
    const update = () => setInGame(read());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return inGame;
}


/** Cooked and Personal Training open on their theme's background (Light unless Dark was chosen), so there's no dark flash. */
function fitBootBg() {
  try { const t = localStorage.getItem("arise-fit-theme"); return t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches) ? "#15171b" : "#f2f2f4"; } catch { return "#f2f2f4"; }
}

function AppInner() {
  const { user, realUser, adminPreviewMode, token, parentViewing } = useAuth();
  const inGame = useFullscreenGameRoute();
  const stickiesHere = useStickiesAllowed();
  // The Reader first-run tour waits until the account has its plan (the plan page comes first).
  const { plan: readerPlan } = usePlan(isReaderApp() && user && !user.isAdmin ? token : null);
  const isStudent = user && !user.isAdmin && user.role !== 'teacher' && user.role !== 'parent' && user.role !== 'todo';
  const isEyeGazeStudent = !!isStudent && !!user?.is_eye_gaze_user;
  const isDemoStudent = !!isStudent && (
    !!user?.username?.startsWith('sample') || user?.username === 'tutorial-eye'
  );
  const isAdminPreview = !!realUser?.isAdmin && !!adminPreviewMode;
  // Eye gaze mode (shared/eyeGazeMode.ts) keeps the screen clear: no tabs on the right edge to press by looking.
  const [gazeSetting] = useEyeGaze(user?.id, !!user?.is_eye_gaze_user);

  // A student a teacher just bulk-added signs in with a default password (their
  // student number) and must replace it before doing anything else in the app.
  if (user?.mustChangePassword) return <ForcePasswordChange />;
  // The Cooked iPhone app is its own app: sign in, then Cooked (pages/fit/FitApp.tsx).
  // The Arise Notes iPhone app: sign in, then Arise Notes (components/arise-notes/NotesApp.tsx).
  if (isNotesApp()) return <Router hook={useHashPathLocation}><Suspense fallback={<div className="fixed inset-0" style={{ background: "#f5f4fb" }} />}>{user ? <NotesApp mode="standalone" /> : <NativeSignIn />}</Suspense></Router>;
  if (isFitApp()) return <Router hook={useHashPathLocation}><Suspense fallback={<div className="fixed inset-0" style={{ background: fitBootBg() }} />}>{user ? <FitApp /> : <NativeSignIn />}</Suspense></Router>;
  // The Arise Undercover iPhone app: sign in, then the chat in the look they picked (undercover/UndercoverApp.tsx).
  if (isUndercoverApp()) return <Router hook={useHashPathLocation}><Suspense fallback={<div className="fixed inset-0" style={{ background: "#fff" }} />}>{user ? <UndercoverApp /> : <NativeSignIn />}</Suspense></Router>;
  // The Arise Talk iPhone app opens straight to the boards: an account is optional (More → Backup).
  if (isTalkApp()) return <Suspense fallback={<div className="fixed inset-0" style={{ background: "#f5f4f1" }} />}><TalkApp /></Suspense>;
  // The Personal Training iPhone app: sign in, then Personal Training (pages/trainer/TrainerApp.tsx).
  if (isTrainerApp()) return <Router hook={useHashPathLocation}><Suspense fallback={<div className="fixed inset-0" style={{ background: fitBootBg() }} />}>{user ? <TrainerApp /> : <NativeSignIn />}</Suspense></Router>;

  // A parent looking at the app as their child sees the app, not the child's pop-ups (a short tour instead).
  const overlays = !inGame && !parentViewing;
  return (
    <>
      {/* The Reader iPhone app keeps the screen clean: no tabs on the right edge (points, Avatar World). */}
      <Suspense fallback={null}>
      {overlays && isStudent && !isEyeGazeStudent && !isReaderApp() && !gazeSetting.on && <PointsSideTab />}
      {overlays && isStudent && !isEyeGazeStudent && !isReaderApp() && !gazeSetting.on && <AvatarWorldSideTab />}
      {/* The Advisory Challenge pop-up replaces the Halloread welcome and the "your standing" pop-up
          (which still shows for students whose school has no challenge). */}
      {overlays && isStudent && !isEyeGazeStudent && !isAdminPreview && !isDemoStudent && <AdvisoryChallengePopup onNavigate={(path) => { window.location.hash = path; }} />}
      {overlays && isStudent && !isEyeGazeStudent && !isAdminPreview && !isDemoStudent && <AssessmentPopup onNavigate={(path) => { window.location.hash = path; }} />}
      {overlays && isStudent && !isEyeGazeStudent && !isAdminPreview && !isDemoStudent && <ClassTeachersPopup />}
      {/* The "add to Home Screen" shortcut pop-ups (WelcomeGuide, InstallAppPrompt) are switched off. */}
      {/* The Reader iPhone apps' first run: notifications (or a daily reading reminder) and a tour. */}
      {isReaderApp() && user && !isAdminPreview && !(nativeFlavor() === "reader" && !isStudent) && !readerLocked(readerPlan) && <ReaderFirstRun userId={user.id} />}
      </Suspense>
      <ParaJoinResume />
      <Router hook={useHashPathLocation}>
        <AuthenticatedNavigationTracker />
        {isReaderApp() && user && <NativeBack />}
        {/* A parent looking at the app as their child: the way back, and a short tour (family-hub/ChildAccess.tsx). */}
        <ParentViewBar />
        <KidTour />
        <AdminPreviewBar />
      <ViewAsTeacherBar />
        <EyeGazeSiteShell>
          <ClubPlayGate><AppRoutes /></ClubPlayGate>
          <EyeGazeCelebrations />
          {/* Eye gaze mode: Arise Reader only, for whoever turns it on in the Library's menu (on by default for an eye gaze account). */}
          {user && !isTodoHostName(window.location.hostname.toLowerCase()) && !(window.location.protocol === "capacitor:" && !isReaderApp()) && <Suspense fallback={null}><ReaderEyeGaze /></Suspense>}
          {/* Sticky notes on any page, LifeHub and FamilyHub too, for everyone signed in to Todo Super App (not students, not in a game). */}
          {stickiesHere && user && !isStudent && !isReaderApp() && <Suspense fallback={null}><PageStickies /></Suspense>}
          {/* The App Store has a newer Todo Super App: a pop-up asks to update (shared/appUpdate.ts). */}
          {isNativeApp() && nativeFlavor() === "todo" && <Suspense fallback={null}><UpdatePrompt /></Suspense>}
        </EyeGazeSiteShell>
      </Router>
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AiConsentSheet />
        <AuthProvider>
          <ErrorBoundary>
            <AppInner />
            {/* The call you're in, on every page (components/CallHost.tsx). */}
            <CallHost />
            {/* The admin's word fixes, on every page and in every app; "Fix words" for the admin (shared/textFixes.ts). */}
            <Suspense fallback={null}><TextFixes /></Suspense>
          </ErrorBoundary>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
