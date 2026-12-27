// What the Todo Super App iPhone app's build leaves out (vite.todo.config.ts): the pages and parts of the
// other products that share this web code (Arise Reader's student side, the games, the eye-gaze and AAC
// apps, Arise Talk, Arise Undercover, admin). None of them can be opened in To Do, so none of them goes
// into the app (App Review 2.5.19: no hidden or dormant features in the binary).
//
// A left-out file becomes a tiny stand-in: a component that shows nothing (or only what it wraps). They
// are imported only as whole components (their default export), so nothing To Do uses goes missing;
// the build fails if a To Do file asks a left-out file for anything else.

/** Folders left out whole (paths from the repository root). */
export const TODO_LEFT_OUT_DIRS = [
  "client/src/undercover/",
  "client/src/pages/talk/",
  "client/src/pages/arise-kids/",
  "client/src/pages/play/",
  "client/src/pages/news/",
  "client/src/pages/reads/",
  "client/src/pages/study/",
  "client/src/pages/present/",
];

/** Single files left out (without their .tsx/.ts ending). */
export const TODO_LEFT_OUT_FILES = [
  // Arise Reader's student side, its games and worlds. (WorkHub's Reader tools for teachers stay: they open
  // LiveQuiz, TeacherScenes and the student pages from inside WorkHub.)
  ...["AvatarWorld", "Games", "MeetingPoll", "RecoveryReferral", "FillForm", "LessonPlansPublic", "TvLink", "AriseCity", "ClubTheater", "HomeInterior",
    // (Aurora Racers, Prism Paintball, Skybound Sprint and the standalone games open in the hubs' Arise Arcade since
    // Dec 25, 2026, shared/arcade/adventure.ts, so they are in the app.)
    "BoardGameWorld", "MidnightMystery", "UltimateChess",
    "QuizPermission", "FamilyPhotosShare", "TodoAdmin", "AriseReader", "StudentSceneLive", "Library", "Quiz",
    "ReadBook", "Tutorial", "LeaderboardPage", "StudentProgress", "Competition", "TimedCompetition", "Polls", "EnglishExplorer",
    "Beginners", "CoursePage", "ReadingAssessment", "GrowthCheck", "ARISECityComingLater", "ReadingLevelUp", "QuizBuilder",
    "About", "FypPage", "FypSharePage",
    "FypMyBooksPage", "ReadingClub", "TeacherArise2", "ParentArise2", "Pricing", "Billing", "ReaderScholarship",
    "CustomEyeGazeQuiz",
    // Haven City's Reader Coin shops (the hubs' Haven City keeps them closed: shared/city/hubCity.ts).
    "CityShops"].map((p) => `client/src/pages/${p}`),
  // The eye-gaze and AAC apps (Arise AAC is its own app).
  ...["Account", "Buddy", "BuddyWorld", "CustomLesson", "FarmWorld", "FidgetLab", "Flashcards", "Games", "Home", "LearningZone",
    "Lessons", "LifeSkills", "MyWorld", "ParentControls", "ParentMode", "PhotoTalk", "PottyCoach", "Progress", "Quiz", "TV",
    "Talker", "Wren"].map((p) => `client/src/pages/EyeGaze${p}`),
  // Arise Reader's overlays and the eye-gaze and game wrappers.
  ...["EyeGazeCelebrations", "EyeGazeSiteShell", "EyeGazeAccessGate", "ClubPlayGate", "ReaderFirstRun", "AssessmentPopup",
    "PointsSideTab", "AvatarWorldSideTab", "AdvisoryChallenge"].map((p) => `client/src/components/${p}`),
  // Arise Reader's eye gaze mode (Dec 26, 2026): only the Reader turns it on.
  "client/src/components/eye-gaze/ReaderEyeGaze",
  "client/src/components/eye-gaze/gaze/GazeHome", "client/src/components/eye-gaze/gaze/GazeStory", "client/src/components/eye-gaze/gaze/GazeQuiz",
  "client/src/components/eye-gaze/gaze/GazeResult",
];

/** Files inside a left-out folder that To Do itself uses (the Plugin Store's Bookstore uses the reading fonts). */
export const TODO_KEPT = ["client/src/pages/reads/useReads"];

/** Is this file (an absolute path, or one from the repository root) left out of To Do? */
export function todoLeavesOut(file, root) {
  const rel = (root && file.startsWith(root) ? file.slice(root.length).replace(/^\/+/, "") : file).replace(/\\/g, "/");
  const bare = rel.replace(/\.(tsx|ts|jsx|js)$/, "");
  if (TODO_KEPT.includes(bare)) return false;
  if (TODO_LEFT_OUT_DIRS.some((d) => rel.startsWith(d))) return true;
  return TODO_LEFT_OUT_FILES.includes(bare);
}

/** The stand-in a left-out file becomes. */
export const TODO_STAND_IN = "export default function LeftOutOfToDuo(props) { return props && props.children !== undefined ? props.children : null; }\n";

/** Words that must never be in the To Do app: the build fails if any is (.github/scripts/prune_todo_bundle.sh). */
export const TODO_FORBIDDEN = ["browser-frame", "UndercoverApp", "decoy chat", "Quick hide", "looks like texting", "CapacitorUpdater", "/api/ota/", "notifyAppReady"];
