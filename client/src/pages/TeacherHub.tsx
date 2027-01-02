import { plainName } from "@shared/plainNames";
import { usePluginPageColor } from "@/lib/pluginPageColor";
import { useScrollSpot } from "@/lib/scrollSpots";
import { useAutoHideHeader } from "@/hooks/useAutoHideHeader";
import { trackStep } from "@/lib/userSteps";
import { keepWelcomeNudges } from "@/lib/welcomeNudges";
import { setLaunchHub } from "@/lib/launchBoard";
import { refreshLaunchWidget } from "@/lib/duoLaunch";
import { addPageSticky, useStickyPlugins, useStickyScreen } from "@/lib/stickyPage";
import { useAppFeel } from "@/lib/appFeel";
import { haptic } from "@/lib/haptics";
import { MenuTile } from "@/components/MenuTile";
import { groupMenu, splitMenuEssentials } from "@shared/menuGroups";
import { PinStar, useOpenMenuGroups, closeAllMenuGroups, usePinnedPlugins } from "@/components/family-hub/MenuGroupHead";
import { scrollToFocus } from "@/lib/deepLink";
import { WithDaily } from "@/components/daily/WithDaily";
import { fillDaily } from "@shared/dailySettings";
import { EmailWords, ForwardingCard, OPEN_EMAIL_EVENT, openHubEmail, useHubInbox } from "@/components/teacher-hub/HubInbox";
import { PICTURE_ART } from "@/lib/pictureArt";
import { useParaTeamAutoAdd } from "@/lib/paraTeam";
import { markEmailRead } from "@shared/hubInbox";
import { createPortal } from "react-dom";
import QuickAddMenu, { type QuickItem } from "@/components/hub-pieces/QuickAddMenu";
import AriseFeed from "@/components/family-hub/AriseFeed";
import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { DeskSidePicker, FolderEditor, ThemePicker } from "@/components/HubCustomizeExtras";
import { keepMenuStill, noteMenuOpen, useMenuUse } from "@/lib/menuUse";
import CustomizeSheet, { CustomizeGroup } from "@/components/CustomizeSheet";
import DuoControls, { DuoHeaderButton } from "@/components/DuoControls";
import { Palmtree, Lightbulb, NotebookPen, Bell, Columns2, LayoutGrid, PanelLeft, Palette, DoorOpen, Newspaper } from "lucide-react";
import { SunMoon, Trophy as SportsTrophy, BookCopy as StudyIcon, BookMarked as BibleIcon, CloudSun as WeatherIcon } from "lucide-react";
import { usePremiumWidgets } from "@/lib/premiumWidgets";
import { useLifeFeed } from "@/components/family-hub/useLifeFeed";
import WeatherPlan, { workWeatherProps } from "@/components/family-hub/weather/WeatherPlan";
import { PluginSwitcherHost } from "@/components/hub-pieces/PluginSwitcher";
import { Gamepad2 as GamesIcon } from "lucide-react";
import { GAMES_FOLDER_ID, gameOfPlugin, isGamePluginId, withGamesFolder, withoutGamesFolder } from "@shared/arcade/hubArcade";
import { cleanHubNotify, onVacation } from "@shared/hubNotify";
import { HubTasksContext, type HubTasksBridge } from "@/lib/hubTasksBridge";
import { expandEvents } from "@shared/hubRepeat";
import { attachDoc } from "@shared/googleConnect";
import { hubThemeOf } from "@shared/appThemes";
import { HubSearch, HubSearchButton, type HubSearchEntry } from "@/components/HubSearch";
import { STORE_KIND } from "@shared/hubSearch";
import { DailyBrief, useMorningBrief } from "@/components/DailyBrief";
import { AriseTips } from "@/components/AriseTips";
import { Lightbulb as TipsBulb } from "lucide-react";
import { buildWorkBrief } from "@shared/dailyBrief";
import { foldMenu, type MenuEntry, type MenuFolder } from "@shared/hubLayout";
import { dropInMenu, moveInMenu, orderMenu, saveMenuOrder } from "@shared/menuOrder";
import {
  AlertTriangle,
  ArrowLeft,
  Archive,
  ArchiveRestore,
  ListTodo,
  FolderPlus,
  Circle,
  Search,
  BookHeart,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Check,
  CheckSquare,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ClipboardCheck, ClipboardList, Calculator,
  Clock3,
  GraduationCap,
  Home,
  ImagePlus,
  Link2,
  ListChecks,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Settings2,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  Flag,
  Target,
  Timer,
  ShieldAlert,
  MessagesSquare,
  FileCheck,
  Moon,
  Sun,
  Repeat,
  Users,
  WandSparkles,
  X,
  MoreHorizontal,
  Swords, Disc3, CircleCheckBig,
  ArrowUpDown,
  List as ListIcon,
  ChevronLeft as RailHide, ChevronRight as RailShow, LayoutGrid as AppsIcon, Search as AppsSearch,
  Trophy, Clapperboard, ShoppingBag, Folder as FolderIcon, ChevronRight as FolderChevron,
  Table, FolderOpen, QrCode, ShieldCheck,
  type LucideIcon,
  Lock, Rocket, Heart, HeartHandshake,
} from "lucide-react";
import PluginStore, { ICONS as STORE_ICONS } from "@/components/plugin-store/PluginStore";
import OfficeApp from "@/components/office/OfficeApp";
import { SHEETS, legacySheets } from "@/components/office/officeKinds";
import DriveApp from "@/components/family-hub/DriveApp";
import DropApp from "@/components/family-hub/DropApp";
import { cleanSpreadsheets, type Spreadsheet } from "@shared/sheetsApp";
import HubTables from "@/components/templates/HubTables";
import { TemplateIcon } from "@/components/templates/templateCatalog";
import { cleanTables, tableFromTemplate } from "@shared/hubTemplates";
import { addDriveFile, cleanDriveFiles } from "@shared/driveApp";
import { AI_LINK_EVENT, openAi } from "@/lib/duoLinks";
import { FillWithAiButton } from "@/components/FillWithAi";
import { HubMenuHide, HubMenuShow, useHubMenu } from "@/components/HubMenuToggle";
import { RETIRED_IDS, OPEN_STORE_KEY, PLUGIN_COUNT_LABEL, PLUGINS, driveAppPlugin, dropAppPlugin, isAddable, isConnection, notesAppPlugin, pluginOpens, pluginsFor, setKitInstalled, setWorkKit, setWorkNotesApp, setWorkPlugin, setWorkSheetsApp, sheetsAppPlugin, officeAppPlugin, splitEssentials, workInstalled, type Plugin } from "@shared/pluginStore";
import { cleanNotesApp } from "@shared/notesApp";
import { cleanKit, kitDef, type KitRecord } from "@shared/pluginKit";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import { LinkPageEditor } from "@/components/family-hub/LinkPage";
import { WidgetLinksProvider } from "@/components/widgets/linkWidgets";
import { cleanLinkPage, type Family } from "@shared/familyHub";
import type { Forecast } from "@shared/lifePlugins";
import { workLinkPage } from "@shared/workLinks";
import NotesKitApp from "@/components/plugin-kit/NotesKitApp";
import { LifeAssistant } from "@/components/LifeAssistant";
import { applyWorkData, lifeToWork, workPicture, workToLife } from "@shared/workAssistant";
import { HUB_THEMES as WORK_THEMES_ALL, type HubThemeId } from "@shared/appThemes";
import { setTheme as setHubTheme } from "@shared/hubLayout";
import WidgetBoard from "@/components/widgets/WidgetBoard";
import { cleanWidgets, isPremiumWidget } from "@shared/widgets";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { useMiniApps } from "@/lib/miniApps";
import { tagHubKey, useTaskTagSync } from "@/lib/taskTags";
import { useAuth } from "@/context/AuthContext";
import { Redirect, useLocation } from "wouter";
import { appHref, goToReader, goToSignIn, isHubAccount, readerNotInThisApp, rememberHub } from "@/lib/hubs";
import { usePlan } from "@/lib/plan";
import { PLANS, usd } from "@shared/plans";
import { addDays, dueState, friendlyDate, relativeDays, type DueState } from "@shared/hubDates";
import { TASK_LIST_COLORS, TASK_SORTS, TASK_VIEWS, archiveTask, arrangeTasks, cleanTaskLists, clearDone, removeTaskList, restoreTasks, saveTask, taskCounts, undoTask, viewCounts, viewTasks, type TaskFields, type TaskFilter, type TaskSort, type TaskView } from "@shared/hubTasks";
import { useSavedChoice } from "@/lib/useSavedChoice";
import HubLessons from "@/components/teacher-hub/HubLessons";
import { HubClassesCard } from "@/components/teacher-hub/HubClassesCard";
import HubGoalBoard from "@/components/teacher-hub/HubGoalBoard";
import { cleanSenderName } from "@shared/hubMeetings";
import { deadlineLabel, meetingDeadline } from "@shared/meetingDeadline";
import { cleanGroupOrder, HUB_GROUPS, SUB_LABELS, groupLabel, groupOf, groupTabs, openGroup, visibleGroups, type HubGroupId } from "@shared/hubTabGroups";
import "@/components/teacher-hub/hubNight.css";
import "@/nightGaps.css";
import "./hubThemes.css";
import { useLilacColor } from "@/lib/lilacColor";
import { useNativeBackdrop } from "@/lib/nativeBackdrop";
import { useHubLook } from "@/components/HubLook";
import { focusTask } from "@/lib/taskFocus";
import { duoBoard, publishDuoBoard, publishDuoLinks, watchHubWidgetTaps } from "@/lib/duoBoard";
import { sharedMessage, sharedTodos } from "@shared/shareTodos";
import { HubWaiting } from "@/lib/hubBackdrop";
import { LookDock, LookOS, LookYou, type OsScreen } from "@/components/look-os/LookOS";
import { calendarEvents } from "@shared/hubHidden";
import { toggleTask } from "@shared/hubTasks";
import "@/components/teacher-hub/hubPaper.css";
import "@/components/teacher-hub/darkPalette.css";
import "@/components/teacher-hub/hubLifeLook.css";
import { Stat as LifeStat } from "@/components/family-hub/ui";
import { GoalsTab, MinutesTab } from "@/components/teacher-hub/HubProgress";
import { IepPage } from "@/components/teacher-hub/HubIep";
import WorkspaceBanner from "@/components/teacher-hub/HubBanner";
import { HomeParts, WORK_PARTS, type HomePart } from "@/components/teacher-hub/HubHomeEdit";
import { HOME_SECTIONS, WORK_STATS, MENU_CLOSES, MENU_SIDES, cleanLayout, isPinId, moveSection, pinId, showSection, unpinId, type HomeSection, type HubLayout } from "@shared/hubLayout";
import { HubModal } from "@/components/teacher-hub/HubModal";
import {
  HUB_IMPORT, HUB_IMPORT_KINDS, clock12, cleanHubImport, describeHubAdded, mergeHubImport, updateStudent, type HubImportKind,
  WORK_ADD_ON_TABS, type AttendanceEntry, type HubImportItems, type HubTab, type Student, type Task, type Workspace,
  HUB_TABS, isTabOn,
  replaceCalendarEvents,
} from "@shared/teacherHub";
import { addStudentWithTeam, draftHasAnyone, emptyTeamDraft, teamDraft, teamMembers, updateStudentWithTeam, type StudentDetails, type TeamDraft } from "@shared/hubStudentTeam";
import { StudentTeamFields, StudentTeamSummary } from "@/components/teacher-hub/HubStudentTeam";
import { levelLabel } from "@shared/levelWorksheets";
import { deleteRow, deleteStudentRecords, studentRecordCount, undoDelete, type Deleted } from "@shared/hubDelete";
import { BottomStack, useToasts, type ToastAction } from "@/components/teacher-hub/HubToast";
import { publishWatchPart, watchActions } from "@/lib/watch";
import { applyWorkWatch, workWatchPart } from "@shared/watchDuo";
import { ConflictDialog, HubDataPanel, SaveBadge, SaveNotice, SizeNotice, downloadHubCopy } from "@/components/teacher-hub/HubSaveUI";
import { useHubWorkspace } from "@/components/teacher-hub/useHubWorkspace";
import HubSetupBanner from "@/components/teacher-hub/HubSetupBanner";
import { Tasks, TaskRow, NewChip } from "@/components/teacher-hub/HubTasks";
import { Card, Empty, Field, GhostButton, Labeled, LevelSelect, PronounSelect, PrimaryButton, Select, TextArea } from "@/components/teacher-hub/ui";
import HubMeetingPolls, { type PollStart } from "@/components/teacher-hub/HubMeetingPoll";
import HubQuickAddStudent, { AddStudentButton } from "@/components/teacher-hub/HubQuickAddStudent";
import type { WizardState } from "@/components/teacher-hub/HubMeetingSteps";
import { STEP_COUNT, resumeStep, stepsDone } from "@shared/meetingSteps";
import HubNotifySettings from "@/components/teacher-hub/HubNotifySettings";
import { isWorkRead, type WorkRead } from "@shared/workReads";
const WorkReadsApp = lazy(() => import("@/components/teacher-hub/WorkReadsApp"));
// A plugin by Arise from the server (shared/webPlugins.ts), in its sealed window.
const MiniAppHost = lazy(() => import("@/components/mini-apps/MiniAppHost"));
import { NotificationBell } from "@/components/NotificationBell";
import { workAlerts } from "@shared/hubAlerts";
import HubImport, { localDay } from "@/components/teacher-hub/HubImport";
import HubParentUpdate from "@/components/teacher-hub/HubParentUpdate";
import HubSchedulePhoto from "@/components/teacher-hub/HubSchedulePhoto";
import HubScheduleBoard from "@/components/teacher-hub/HubScheduleBoard";
import HubRetakes from "@/components/teacher-hub/HubRetakes";
import HubRecovery from "@/components/teacher-hub/HubRecovery";
import { scheduleClashes, type ScheduleClash } from "@shared/hubSchedulePhoto";
import ScheduleClashes from "@/components/teacher-hub/ScheduleClashes";
import HubIncidents from "@/components/teacher-hub/HubIncidents";
import HubOneOnOne from "@/components/teacher-hub/HubOneOnOne";
import HubProfiles from "@/components/teacher-hub/HubProfiles";
import HubTeachCoach from "@/components/teacher-hub/HubCoach";
import HubMakeups from "@/components/teacher-hub/HubMakeups";
import HubGradePlans from "@/components/teacher-hub/HubGradePlans";
import HubProblemSolver from "@/components/teacher-hub/HubProblemSolver";
import { addSupplementary, studentsWithoutProfiles } from "@shared/hubSupplementary";
import { COVERS, coverFor, daysWord, longDate, matchCard, nextReview, sortCards, urgency, type CardSort } from "@shared/hubStudentCards";
import { FocusTimer } from "@/components/family-hub/Focus";
import { focusSupported, listenForFocusLinks, stopFocus } from "@/lib/duoFocus";
import { RecentlyDone, TaskModal, taskChecker } from "@/components/teacher-hub/HubTaskEdit";
import { useStayOnRefresh } from "@/lib/useStayOnRefresh";
import { onAskFinished, openAsk, startTaskAsk, useAriseAsks } from "@/lib/ariseAsks";
import { isAskId, parseTaskAsk } from "@shared/ariseAsks";
import { inDuoPane, useAriseDuo } from "@/lib/useAriseDuo";
import { OPEN_APPS_EVENT, PhoneTabBar } from "@/components/family-hub/PhoneTabBar";
import { PhoneLookMenu, PhoneRailStrip, PhoneSideRail, usePhoneLookMenu } from "@/components/family-hub/PhoneLookMenu";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import { arrangeDrawer, phoneLookOf, setMenuLook, sortByUse } from "@shared/hubLayout";
import { AppDrawerGrid, type DrawerItem } from "@/components/family-hub/AppDrawerGrid";
import { HubMoreMenu, PluginStoreButton, hubMoreGroups, openNotificationBell } from "@/components/HubMoreMenu";
import { takeGuestPlugin } from "@/lib/guestPlugin";
import { useReaderAutoAdd } from "@/lib/readerAutoAdd";
import QuietMenuResizer from "@/components/QuietMenuResizer";
import SameBothHubs from "@/components/SameBothHubs";
import AppWalkthrough, { walkthroughDone } from "@/components/AppWalkthrough";
import AllAccessPopup from "@/components/AllAccessPopup";
import { SHARED_LOOK_EVENT, followAccountNight, nightAuto, pushAccountNight, readNight, stampLook, systemDark, withNight, withSharedLook, writeNight, writeNightAuto } from "@/lib/sharedLook";
import { boardGoals } from "@shared/hubGoalBoard";
import { HubLinkProvider, ItemConnections } from "@/components/teacher-hub/HubLinks";
import { API_BASE } from "@/lib/queryClient";
import { goalQuizzes, resolveLink, type HubLink } from "@shared/hubLinks";
import GettingStarted from "@/components/GettingStarted";
import SnoozeBar from "@/components/SnoozeBar";
import { startingRole } from "@shared/gettingStarted";
import { LockButton, LockedApp, PrivacyLockProvider } from "@/components/lock/PrivacyLock";
import { appLocked } from "@shared/privacyLock";
import HubLifeScreen from "@/components/teacher-hub/HubLifeScreens";
import StudentProfileView from "@/components/teacher-hub/HubStudentProfile";
import HubAgenda from "@/components/teacher-hub/HubAgenda";
import SpotlightHome from "@/components/spotlight/SpotlightHome";
import { initialsOf, spotHello, spotSummary, spotWhen, tasksLeft, workCards, type SpotTaskLike } from "@shared/spotlight";
import { startQuickNote } from "@/lib/quickNote";
import HubPageHead from "@/components/teacher-hub/HubPageHead";
import { PrepChecklist } from "@/components/teacher-hub/HubPrep";
import { weekStart, weeklyMinutes } from "@shared/hubProgress";

/** A wash behind a student's initials, keyed by the area their goals are in. */
const AREA_TINT: Record<string, { bg: string; ink: string }> = {
  Reading: { bg: "#efebff", ink: "#4a2fc2" },
  Math: { bg: "#e4f4f7", ink: "#0e6b7a" },
  Writing: { bg: "#fbeae1", ink: "#9a3412" },
  Behavior: { bg: "#e6f2e8", ink: "#166534" },
  Communication: { bg: "#fdf0e3", ink: "#92400e" },
};
const tintFor = (area: string) => AREA_TINT[area] || { bg: "#f1f0f4", ink: "#4d4859" };
import { HUB_ACCENTS, DEFAULT_ACCENT, cleanAccent, deepenAccent } from "@shared/hubAccent";
import { textOn } from "@shared/hubPins";
import AppleRemindersCard, { useAppleInbox } from "@/components/teacher-hub/HubApple";
import GoogleCard, { GoogleRecentDocs, useClassroomSync, useGoogleStatus } from "@/components/teacher-hub/HubGoogle";
import PollAnswers, { usePollAnswers } from "@/components/teacher-hub/HubPollBell";
import { AddEventModal, useCalendarRefresh } from "@/components/teacher-hub/HubCalendar";
import { addQuickItems, quickAddedMessage, type QuickItems } from "@shared/hubQuickAdd";
import { addEmailToTasks, arrangeEmails, emailCounts, emailTask, toggleEmailFlag, type EmailFilter } from "@shared/hubEmails";
import PinBanners, { PinButton } from "@/components/teacher-hub/HubPins";
import HubSwitch from "@/components/HubSwitch";
import { useMinWidth } from "@/lib/useMinWidth";
import { quietMenu } from "@shared/hubLayout";
import { FocusButton, FocusExit } from "@/components/FocusMode";
import { AriseLink } from "@/lib/ariseLink";
import { useHubSetupSource, useHubSpace, useHubSpaces } from "@/lib/hubSpaces";
import { roleOf } from "@shared/hubMirror";
import { workSetup } from "@shared/hubSpaces";
import { useKitFlowSource } from "@/components/plugin-kit/kitFlow";
import { cleanClasses as cleanLessonClasses } from "@shared/lessonPlanner";
import { hubPeople, linkables, setWorkItems, workItems } from "@shared/ariseLink";
import HeaderShortcut, { type ShortcutChoice } from "@/components/HeaderShortcut";
import { smartDate } from "@shared/smartDate";
import { IPHONE_CALENDAR_URL, isIphoneCalendar, readIphoneEvents } from "@/lib/nativeCalendar";
import HubMark from "@/components/HubMark";
import { AdminTab } from "@/components/teacher-hub/HubReader";
import WhatsNew from "@/pages/WhatsNew";
import { LEARNING_APPS, LearningIcon, openLearning, useLearningAccess } from "@/components/hub-pieces/LearningApps";
import { PlanCard, UpgradeHost, appsBlocked, appsFull, openUpgrade, useTodoPlan } from "@/components/hub-pieces/TodoPlan";
import { appsIn, countsAsApp } from "@shared/todoPlan";
import { ADMIN_SECTIONS, SETTINGS_SECTIONS, adminSectionLabel, settingsSectionLabel, type AdminSection, type SettingsSection } from "@/lib/adminSections";
import HubBehavior from "@/components/teacher-hub/HubBehavior";
import HubHallPasses from "@/components/teacher-hub/HubHallPasses";
import ScreenFeed from "@/components/family-hub/ScreenFeed";
import Wartime from "@/components/Wartime";
import { Medal as WarMedal, Flag as WarFlag, Shield as WarShield, Plane as WarPlane } from "lucide-react";
import { isWarKey, warOfKey } from "@shared/warList";
import FamilySafety from "@/components/family-hub/FamilySafety";
import Sports from "@/components/family-hub/Sports";
import { emptySports } from "@shared/todoSports";
import StudyApp from "@/components/study/StudyApp";
import Bible from "@/components/family-hub/Bible";
import Spinners from "@/components/Spinners";
import OnlineQuizzes from "@/components/OnlineQuizzes";
import TeamChat from "@/components/TeamChat";
import { CallRinger } from "@/components/TeamCall";
import { openTeamChat } from "@/lib/teamChatLink";
import { MessagesSquare as TeamChatIcon } from "lucide-react";
import { MessengerMark, QuizzesMark } from "@/components/AppMarks";
import DailyCheckinPage from "@/components/daily/DailyCheckinPage";
import type { DailyInput } from "@/components/daily/useDailyCheckins";
import GetTodoApp from "@/components/GetTodoApp";
import AddPluginsCard from "@/components/AddPluginsCard";
import LauncherHome from "@/components/launcher/LauncherHome";
import MarqueeHome from "@/components/marquee/MarqueeHome";
import { useNightChrome } from "@/lib/nightChrome";
import QuietHubTitle from "@/components/QuietHubTitle";
import { marqueeToday } from "@shared/marquee";
import { mergeOrder } from "@/lib/holdToMove";
import { launcherNext } from "@shared/launcher";
import HubClassAttendance from "@/components/teacher-hub/HubClassAttendance";
import HubClassGradebook from "@/components/teacher-hub/HubClassGradebook";
import HubStudentWall from "@/components/teacher-hub/HubStudentWall";
import ReaderTools, { READER_TABS, isReaderTab, type ReaderTab } from "@/components/teacher-hub/HubReaderTools";
import { HubEndedNote, HubTrialNote, useHubTrial } from "@/components/HubTrialNote";
import AccountPrivacy from "@/components/AccountPrivacy";
import { isNativeApp } from "@/lib/nativeApp";
import { REMINDERS_CHANGED, installReminderTaps, scheduleNativeReminders } from "@/lib/nativeReminders";
import { installLegendsTaps, installPreventionTaps } from "@/lib/legendsTaps";
import { lockPageScroll } from "@/lib/scrollLock";
import AppItemMenu from "@/components/hub-pieces/AppItemMenu";
import AutomationsHost, { announceFired, localToday } from "@/components/AutomationsHost";
import FeedbackHost from "@/components/FeedbackHost";
import { runOnChange } from "@shared/automations";
import { hubToast, useAiOff } from "@/lib/aiOff";
import { AI_OFF_MESSAGE } from "@shared/aiOff";
// Arise Notes and the premium plugins (Potty Training, Water…) open inside WorkHub with the menu beside them, like any
// plugin, not on a page of their own.
const NotesInWork = lazy(() => import("@/components/super-apps/NotesInWork"));
const ProAppInHub = lazy(() => import("@/pages/ProApps").then((m) => ({ default: m.ProAppInHub })));
/** "in:notes" or "in:pro:<id>" for an app link that opens inside WorkHub, else "". */
const inHubOf = (href: string) => /^#\/arise-notes(?:[?/]|$)/.test(href) ? "in:notes" : (/^#\/pro\?app=([a-z0-9-]+)/i.exec(href)?.[1] ? `in:pro:${/^#\/pro\?app=([a-z0-9-]+)/i.exec(href)![1]}` : "");

// Today where the teacher is (not in London: an evening in Denver is already tomorrow there).
const TODAY = () => localDay();
/** The premium plugins and their widgets' keys (premiumKey in shared/premiumWidgets.ts, which loads later). */
const PREMIUM_WORK = PLUGINS.filter((p) => p.hub === "work" && p.tier === "premium" && !RETIRED_IDS.has(p.id));
const WORK_WEATHER = PLUGINS.find((p) => p.id === "work-weather")!;
const premiumKeyOf = (id: string) => id.replace(/^(life|work)-/, "");
const id = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const TAB_META: Array<{ id: HubTab; label: string; icon: ReactNode }> = [
  { id: "overview", label: "Home", icon: <Home className="h-4 w-4" /> },
  { id: "start", label: "Getting started", icon: <Rocket className="h-4 w-4" /> },
  { id: "calendar", label: "Calendar", icon: <Calendar className="h-4 w-4" /> },
  { id: "caseload", label: "Caseload", icon: <Users className="h-4 w-4" /> },
  { id: "goals", label: "Goals", icon: <Target className="h-4 w-4" /> },
  { id: "minutes", label: "Minutes", icon: <Timer className="h-4 w-4" /> },
  { id: "iep", label: "IEP", icon: <CalendarDays className="h-4 w-4" /> },
  { id: "lessons", label: "Lessons", icon: <BookOpen className="h-4 w-4" /> },
  { id: "tasks", label: "Tasks", icon: <CheckSquare className="h-4 w-4" /> },
  { id: "notes", label: "Notes", icon: <StickyNote className="h-4 w-4" /> },
  { id: "journal", label: "Journal", icon: <NotebookPen className="h-4 w-4" /> },
  { id: "reader", label: "Overview", icon: <BookHeart className="h-4 w-4" /> },
  { id: "readerLive", label: "Live quiz", icon: <Trophy className="h-4 w-4" /> },
  { id: "readerScenes", label: "Scenes", icon: <Clapperboard className="h-4 w-4" /> },
  { id: "readerStudents", label: "My Students", icon: <Users className="h-4 w-4" /> },
  { id: "readerAdvisory", label: "View all students", icon: <Users className="h-4 w-4" /> },
  { id: "readerApprovals", label: "Approvals", icon: <CheckCircle2 className="h-4 w-4" /> },
  { id: "readerParents", label: "Parents", icon: <MessageSquare className="h-4 w-4" /> },
  { id: "readerQuizzes", label: "Quizzes & grading", icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: "readerGames", label: "Game time", icon: <Timer className="h-4 w-4" /> },
  { id: "readerPrizes", label: "Prizes", icon: <Sparkles className="h-4 w-4" /> },
  { id: "readerCatalog", label: "Book catalog", icon: <BookOpen className="h-4 w-4" /> },
  { id: "arise", label: "Reading records", icon: <BookHeart className="h-4 w-4" /> },
  { id: "admin", label: "Admin console", icon: <Settings2 className="h-4 w-4" /> },
  { id: "behavior", label: "Behavior", icon: <Sparkles className="h-4 w-4" /> },
  { id: "passes", label: "Hall passes", icon: <DoorOpen className="h-4 w-4" /> },
  { id: "screen", label: "Arise Movies", icon: <Clapperboard className="h-4 w-4" /> },
  { id: "wartime", label: "Wartime", icon: <Swords className="h-4 w-4" /> },
  // The other History plugins (shared/warList.ts), the same as in LifeHub and FamilyHub.
  { id: "ww1", label: "World War I, Day by Day", icon: <WarMedal className="h-4 w-4" /> },
  { id: "civilwar", label: "The Civil War, Day by Day", icon: <WarFlag className="h-4 w-4" /> },
  { id: "koreanwar", label: "The Korean War, Day by Day", icon: <WarShield className="h-4 w-4" /> },
  { id: "vietnamwar", label: "The Vietnam War, Day by Day", icon: <WarPlane className="h-4 w-4" /> },
  { id: "spinners", label: "Fidget Spinners", icon: <Disc3 className="h-4 w-4" /> },
  { id: "quizzes", label: "Arise Quizzes", icon: <QuizzesMark className="h-4 w-4" /> },
  { id: "stepquizzes", label: "Step-by-step quizzes", icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: "teamchat", label: "Arise Messenger", icon: <MessengerMark className="h-4 w-4" /> },
  { id: "checkin", label: "Daily Check-in", icon: <CircleCheckBig className="h-4 w-4" /> },
  { id: "safety", label: "Family Safety", icon: <ShieldCheck className="h-4 w-4" /> },
  { id: "sports", label: "Sports", icon: <SportsTrophy className="h-4 w-4" /> },
  { id: "weather", label: "Weather", icon: <WeatherIcon className="h-4 w-4" /> },
  { id: "study", label: "Study", icon: <StudyIcon className="h-4 w-4" /> },
  { id: "bible", label: "Bible", icon: <BibleIcon className="h-4 w-4" /> },
  { id: "attendance", label: "Attendance", icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: "gradebook", label: "Gradebook", icon: <GraduationCap className="h-4 w-4" /> },
  { id: "wall", label: "Student wall", icon: <Newspaper className="h-4 w-4" /> },
  { id: "parents", label: "Parents", icon: <MessageSquare className="h-4 w-4" /> },
  { id: "schedules", label: "Schedules", icon: <Clock3 className="h-4 w-4" /> },
  { id: "prep", label: "Prep", icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: "focus", label: "Focus", icon: <Timer className="h-4 w-4" /> },
  { id: "incidents", label: "Incident reports", icon: <ShieldAlert className="h-4 w-4" /> },
  { id: "oneonone", label: "1-on-1 meetings", icon: <MessagesSquare className="h-4 w-4" /> },
  { id: "profiles", label: "Student profiles", icon: <Users className="h-4 w-4" /> },
  { id: "makeups", label: "Makeup tests", icon: <FileCheck className="h-4 w-4" /> },
  { id: "retakes", label: "Missing work & retakes", icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: "gradeplans", label: "Grade Plans", icon: <ClipboardList className="h-4 w-4" /> },
  { id: "solver", label: "Problem Solver", icon: <Calculator className="h-4 w-4" /> },
  { id: "coach", label: "Coach", icon: <Lightbulb className="h-4 w-4" /> },
  { id: "email", label: "Email", icon: <Mail className="h-4 w-4" /> },
];
// The same plain plugin names as the Plugin Store and the other hubs (shared/plainNames.ts).
for (const t of TAB_META) t.label = plainName(t.label);

/** The icon for each place in the menu (see shared/hubTabGroups.ts for which tabs share a place). */
const GROUP_ICON: Record<HubGroupId, ReactNode> = {
  start: <Rocket className="h-4 w-4" />,
  schedules: <Clock3 className="h-4 w-4" />, goals: <Target className="h-4 w-4" />, prep: <ClipboardCheck className="h-4 w-4" />, focus: <Timer className="h-4 w-4" />, incidents: <ShieldAlert className="h-4 w-4" />, oneonone: <MessagesSquare className="h-4 w-4" />, profiles: <Users className="h-4 w-4" />, makeups: <FileCheck className="h-4 w-4" />, gradeplans: <ClipboardList className="h-4 w-4" />, solver: <Calculator className="h-4 w-4" />, coach: <Lightbulb className="h-4 w-4" />,
  notes: <StickyNote className="h-4 w-4" />, journal: <NotebookPen className="h-4 w-4" />, lessons: <BookOpen className="h-4 w-4" />, gradebook: <GraduationCap className="h-4 w-4" />,
  attendance: <ClipboardCheck className="h-4 w-4" />, parents: <MessageSquare className="h-4 w-4" />, email: <Mail className="h-4 w-4" />,
  home: <Home className="h-4 w-4" />, calendar: <Calendar className="h-4 w-4" />,
  iep: <CalendarDays className="h-4 w-4" />, tasks: <CheckSquare className="h-4 w-4" />,
  behavior: <Sparkles className="h-4 w-4" />, passes: <DoorOpen className="h-4 w-4" />, wall: <Newspaper className="h-4 w-4" />,
  arise: <BookHeart className="h-4 w-4" />,
  records: <BookHeart className="h-4 w-4" />,
  admin: <ShieldCheck className="h-4 w-4" />,
  // Arise's own premium plugins show their mark; the rest use their tab's icon (they were blank in the menu).
  quizzes: <QuizzesMark className="h-5 w-5" />, teamchat: <MessengerMark className="h-5 w-5" />, stepquizzes: <ClipboardCheck className="h-4 w-4" />,
  retakes: <ClipboardCheck className="h-4 w-4" />, screen: <Clapperboard className="h-4 w-4" />, wartime: <Swords className="h-4 w-4" />, ww1: <WarMedal className="h-4 w-4" />, civilwar: <WarFlag className="h-4 w-4" />, koreanwar: <WarShield className="h-4 w-4" />, vietnamwar: <WarPlane className="h-4 w-4" />, safety: <ShieldCheck className="h-4 w-4" />, sports: <SportsTrophy className="h-4 w-4" />, study: <StudyIcon className="h-4 w-4" />, bible: <BibleIcon className="h-4 w-4" />, weather: <WeatherIcon className="h-4 w-4" />, spinners: <Disc3 className="h-4 w-4" />, checkin: <CircleCheckBig className="h-4 w-4" />,
};
const tabIcon = (tab: HubTab) => TAB_META.find((t) => t.id === tab)?.icon;

function dateValue(date: string) {
  const t = Date.parse(date);
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

// Signed-out visitors get the shared sign-in screen (pages/SignIn.tsx); see AppRoutes.

/** Shown to a teacher without a Arise WorkHub plan. */
function HubPaywall({ isAdmin, embedded = false }: { isAdmin: boolean; embedded?: boolean }) {
  const H = PLANS.hub;
  const features = [
    "Caseloads with accommodations, IEP and reevaluation dates",
    "IEP and meeting timelines",
    "Lesson plans, reminders and to-dos",
    "Check-ins, concerns and meeting notes",
    "Attendance with CSV export, a gradebook and behavior points",
    "Parent contact logs, weekly schedules and an email organizer",
    "Add with AI: paste a list, snap a screenshot, or upload Excel, Word or PDF",
    "Connect your Google, Outlook or Apple calendar",
  ];
  return (
    <div className={embedded ? "" : "min-h-screen bg-slate-100 px-3 py-6 sm:px-5 sm:py-12"}>
      <div className="mx-auto grid grid-cols-1 max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl sm:rounded-[2rem] md:grid-cols-[minmax(0,1.05fr)_.95fr]">
        <div className="bg-slate-950 p-6 text-white sm:p-8 md:p-12">
          <div className="mb-6 flex flex-wrap items-center gap-3 md:mb-12">
            <span className="text-xs font-semibold uppercase tracking-[.28em] text-slate-500">A.R.I.S.E.</span>
            <span className="rounded-full border border-teal-300/50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-teal-200">Add-on</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">Arise WorkHub</h1>
          <p className="mt-4 text-base leading-7 text-slate-300">Your private teacher workspace, saved to your account and waiting on any device.</p>
          <ul className="mt-6 space-y-3 text-sm leading-6 text-slate-200">
            {features.map((f) => (
              <li key={f} className="flex gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-300" />{f}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-5 p-6 sm:p-8 md:p-12">
          <div>
            <p className="text-sm font-semibold text-slate-500">Arise WorkHub is a paid add-on</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Get Arise WorkHub</h2>
          </div>
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 p-4">
              <div><div className="font-semibold text-slate-950">One teacher</div><div className="mt-1 text-sm text-slate-600">Up to {H.studentsPerBlock} students. Add {usd(H.monthlyCents)} a month for each extra {H.studentsPerBlock}.</div></div>
              <div className="shrink-0 text-right"><div className="text-xl font-bold text-slate-950">{usd(H.monthlyCents)}</div><div className="text-xs text-slate-500">a month</div></div>
            </div>
            <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 p-4">
              <div><div className="font-semibold text-slate-950">Whole school</div><div className="mt-1 text-sm text-slate-600">Every teacher gets their own Hub, up to {H.schoolStudentCap.toLocaleString("en-US")} students.</div></div>
              <div className="shrink-0 text-right"><div className="text-xl font-bold text-slate-950">{usd(H.schoolYearlyCents)}</div><div className="text-xs text-slate-500">a year</div></div>
            </div>
            <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 p-4">
              <div><div className="font-semibold text-slate-950">Whole district</div><div className="mt-1 text-sm text-slate-600">Every school on one license, up to {H.districtStudentCap.toLocaleString("en-US")} students.</div></div>
              <div className="shrink-0 text-right"><div className="text-xl font-bold text-slate-950">{usd(H.districtYearlyCents)}</div><div className="text-xs text-slate-500">a year</div></div>
            </div>
          </div>
          <p className="text-sm text-slate-600">Arise WorkHub is sold on its own, and isn't included with A.R.I.S.E. Premium or a free school account. Everything you saved is kept if you add it later.</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {!isAdmin && <a href="#/billing" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-slate-950 px-5 text-base font-semibold text-white hover:bg-slate-800" data-testid="hub-get">Get Arise WorkHub</a>}
            {!embedded && <a href="#/workhub" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-200 px-5 text-base font-semibold text-slate-700 hover:bg-slate-50">Back to WorkHub</a>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** WorkHub once the free month is over: the Arise Reader tools stay, everything else is locked. */
/** Which Arise Reader tab an old teacher-dashboard link means ("comprehension", "parents"...). */
function readerTabFor(old: string | null): ReaderTab {
  try { sessionStorage.removeItem("teacher_dashboard_tab"); } catch { /* fine */ }
  const map: Record<string, ReaderTab> = {
    students: "readerStudents", "all-students": "readerStudents", pending: "readerApprovals", "book-requests": "readerApprovals", "grade-changes": "readerApprovals",
    parents: "readerParents", proctor: "readerQuizzes", "camera-quizzes": "readerQuizzes", comprehension: "readerQuizzes", "growth-check": "readerQuizzes",
    "club-controls": "readerGames", prizes: "readerPrizes", catalog: "readerCatalog",
  };
  return (old && map[old]) || "reader";
}

/** WorkHub once the free month is over: the Arise Reader tabs stay, everything else is locked. */
function ReaderOnly({ signOut, isAdmin }: { signOut: () => void; isAdmin: boolean }) {
  const [plans, setPlans] = useState(false);
  const [tab, setTab] = useState<ReaderTab>(() => { try { return readerTabFor(sessionStorage.getItem("teacher_dashboard_tab")); } catch { return "reader"; } });
  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-clip bg-slate-100 text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="min-w-0"><div className="text-xs font-bold uppercase tracking-[.22em] text-slate-500">Arise</div><div className="truncate text-lg font-bold tracking-tight sm:text-xl">WorkHub</div></div>
          <div className="flex shrink-0 items-center gap-2">
            <HubSwitch current="hub" />
            <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-50"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] space-y-4 px-4 py-4 pb-[max(5rem,env(safe-area-inset-bottom))] md:px-6" data-testid="workhub-reader-only">
        <HubEndedNote which="work" upgradeHref="#/billing">
          <button type="button" onClick={() => setPlans((v) => !v)} aria-expanded={plans} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{plans ? "Hide plans" : "See plans"}</button>
        </HubEndedNote>
        {plans && <div className="-mx-3 sm:mx-0"><HubPaywall isAdmin={isAdmin} embedded /></div>}
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Arise Reader">
          {READER_TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`flex min-h-11 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition ${tab === t ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
              {tabIcon(t)} {SUB_LABELS[t] ?? t}
            </button>
          ))}
        </div>
        <ReaderTools tab={tab} openTab={(t) => { if (isReaderTab(t)) setTab(t); }} night={false} />
      </main>
    </div>
  );
}

/** An App Store app's own icon (a cloud and sun for Standby, a moon for Sleep Studio…), not a generic sparkle. */
function OfficeAppIcon({ icon, className }: { icon: string; className?: string }) { const Icon = STORE_ICONS[icon] ?? Sparkles; return <Icon className={className} />; }

/** What "Read with AI" asks about a document: goals first, then everything else worth keeping. */
const READ_DOC_ASK = "Read this document. Pull out each student's IEP goals (the goal in its own words, the baseline, the target, the unit and the dates), any progress-monitoring or meeting dates as reminders or meetings, and anything else worth keeping in my Hub.";

/** homeTask value meaning "a new to-do" (the full form opened from Home's quick add with More). */
const NEW_TASK = "__new__";

export default function TeacherHub() {
  const { user } = useAuth();
  // One of your own hubs that's like WorkHub (pages/HubSpacePage.tsx), or WorkHub itself.
  const space = useHubSpace();
  // Signing in as someone else starts with a clean page, so one teacher's Hub is never shown to the next.
  // Pages opened from here on their own address come back to WorkHub (lib/hubs.ts backToHub).
  useEffect(() => { if (!inDuoPane() && !space) rememberHub("work"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <TeacherHubPage key={`${user?.id ?? "signed-out"}:${space?.id ?? "work"}`} />;
}

function TeacherHubPage() {
  const { user, token, logout } = useAuth();
  /** One of your own hubs (shared/hubSpaces.ts): its own saved things; the phone's reminders, the watch, forwarded
   *  email, Apple Reminders, Classroom and Arise Link stay with WorkHub itself. */
  const space = useHubSpace();
  const { looks: hubLooks } = useHubSpaces();
  // Coming back from connecting a mailbox lands on the meetings tab, where the polls are.
  // The old teacher dashboard address opens the Arise Reader tab (see OpenHubTab in App.tsx).
  // Which tab is showing is remembered per account (sessionStorage key below), so a
  // browser refresh lands back where the teacher/parent actually was instead of
  // always resetting to Overview.
  const lastTabKey = `workhub_last_tab_${user?.id ?? "x"}${space ? `_${space.id}` : ""}`;
  const [tab, setTabState] = useState<HubTab>(() => {
    if (/[?&]mailbox=/.test(window.location.search)) return "iep";
    try {
      const asked = sessionStorage.getItem("workhub_tab");
      sessionStorage.removeItem("workhub_tab");
      if (asked === "admin") return asked;
      if (asked === "overview") return "overview";
      // Nothing asks for a Reader tab any more: the Reader has its own page (/reader).
      const remembered = sessionStorage.getItem(lastTabKey);
      if (remembered) return remembered as HubTab;
    } catch { /* Home */ }
    return "overview";
  });
  const setTab = useCallback((next: HubTab | ((prev: HubTab) => HubTab)) => {
    setTabState((prev) => {
      const value = typeof next === "function" ? (next as (prev: HubTab) => HubTab)(prev) : next;
      try { sessionStorage.setItem(lastTabKey, value); } catch { /* not remembered */ }
      return value;
    });
  }, [lastTabKey]);
  // Getting started is gone (the first-run walkthrough replaced it): a saved spot on it opens Home.
  useEffect(() => { if (tab === "start") setTab("overview"); }, [tab, setTab]);
  // Going to an old address (the old dashboard, #/admin, or back to one) while WorkHub is open picks the tab here.
  const [location, navigate] = useLocation();
  useEffect(() => {
    try {
      const asked = sessionStorage.getItem("workhub_tab");
      if (!asked) return;
      sessionStorage.removeItem("workhub_tab");
      if (asked === "admin") setTab("admin");
    } catch { /* stays where it is */ }
  }, [location]);
  // Anything that still asks WorkHub for the admin console (an old #/admin link) opens it in the Reader. In the To Do
  // app there's no Reader inside, so the console opens right here in WorkHub (AdminTab, below).
  useEffect(() => {
    if (tab !== "admin" || readerNotInThisApp()) return;
    setTab("overview");
    try { sessionStorage.setItem("reader_page_view", "admin:overview"); } catch { /* opens on Overview */ }
    goToReader();
  }, [tab, setTab]);
  const [customize, setCustomize] = useState(false);
  /** The phone side menu's Edit sheet (move apps up and down, remove them). */
  const [railEdit, setRailEdit] = useState(false);
  // Which Customize tab to open on: the header's Duo button opens straight to "Split screen".
  const [customizeTab, setCustomizeTab] = useState<string | undefined>(undefined);
  const [lockSettings, setLockSettings] = useState(false);
  /** Bumped to reopen the notes board on a note a link points at. */
  const [notesKey, setNotesKey] = useState(0);
  // The Arise App Store. It opens straight away when the person switched here from LifeHub's store.
  // The key is cleared after the hub has drawn, not while working out the first draw: a first draw that was set aside
  // and done again lost it, so picking another hub in the store opened that hub without the store (Dec 5, 2026).
  const [store, setStore] = useState(() => { try { return sessionStorage.getItem(OPEN_STORE_KEY) === "1"; } catch { return false; } });
  useEffect(() => { try { sessionStorage.removeItem(OPEN_STORE_KEY); } catch { /* nothing kept */ } }, []);
  /** An app to open the App Store on (search's "In the Plugin Store" results). */
  const [storeOpenApp, setStoreOpenApp] = useState<string | null>(null);
  // A plugin a visitor picked in the public Plugin Store before signing up opens here (lib/guestPlugin.ts).
  useEffect(() => { const g = takeGuestPlugin("work"); if (!g) return; if (g.id) setStoreOpenApp(g.id); setStore(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The "⋯" menu on one app in the side menu (or press and hold it on a phone): which one is open.
  const [itemMenu, setItemMenu] = useState<string | null>(null);
  const holdTimer = useRef<number | null>(null), held = useRef(false);
  // Arise Intelligence asked for while this hub doesn't have it: added, then opened (aiAdd is set further down).
  const aiAdd = useRef<() => void>(() => {});
  useEffect(() => { const add = () => aiAdd.current(); window.addEventListener(AI_LINK_EVENT, add); return () => window.removeEventListener(AI_LINK_EVENT, add); }, []);
  const holdFor = (id: string) => ({
    onContextMenu: (e: { preventDefault: () => void }) => { e.preventDefault(); setItemMenu(id); },
    onTouchStart: () => { held.current = false; if (holdTimer.current) window.clearTimeout(holdTimer.current); holdTimer.current = window.setTimeout(() => { held.current = true; if (window.matchMedia?.("(max-width: 767px)").matches) setRailEdit(true); else setItemMenu(id); }, 500); },
    onTouchEnd: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); holdTimer.current = null; },
    onTouchMove: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); holdTimer.current = null; },
  });
  /** A tap that ended a press-and-hold opened the menu; it doesn't also open the app. */
  const wasHeld = () => { const h = held.current; held.current = false; return h; };
  // On a phone the header keeps the essentials, and the rest sits under "More".
  const [more, setMore] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  /** The menu strip down the left side on a phone: shown, or tucked away behind a small tab. Remembered on this device. */
  // In a pane of the Todo Super App split screen the menu starts tucked away (and that isn't remembered).
  const [rail, setRailState] = useState(() => { if (inDuoPane()) return false; try { return localStorage.getItem("arise-hub-rail") !== "closed"; } catch { return true; } });
  /** A WorkHub plugin (from the Plugin Kit) open as its own page. Picking any tab closes it. */
  const [kitOpen, setKitOpen] = useStayOnRefresh<string | null>("work-kit", null);
  // Sticky notes on any page (components/PageStickies.tsx) belong to the screen they were put on.
  useStickyScreen(`${tab}-${kitOpen ?? ""}`);
  const [menuGroupsOpen, toggleMenuGroup] = useOpenMenuGroups();
  // Every category folds once a plugin is opened (the owner, Jan 1, 2027).
  useEffect(() => { closeAllMenuGroups(); }, [tab, kitOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A Notes-app install (see shared/notesApp.ts) open full-page, by its App Store plugin id. */
  const [notesAppOpen, setNotesAppOpen] = useStayOnRefresh<string | null>("work-notes-app", null);
  // Each screen keeps where you scrolled, until the app is closed (lib/scrollSpots.ts, Dec 31, 2026).
  useScrollSpot(`work|${tab}|${kitOpen ?? ""}|${notesAppOpen ?? ""}`);
  /** Sheets, Drive and Drop: built for LifeHub, offered here too (App Store). Each opens full-page
   *  the same way a Kit plugin or a Notes-app install does. */
  const [sheetsAppOpen, setSheetsAppOpen] = useStayOnRefresh<string | null>("work-sheets-app", null);
  const [driveOpen, setDriveOpen] = useStayOnRefresh("work-drive", false);
  const [dropOpen, setDropOpen] = useStayOnRefresh("work-drop", false);
  // One color from the top of the screen down while a plugin is open, as in LifeHub and FamilyHub (lib/pluginPageColor.ts,
  // Jan 2, 2027). WorkHub's menu bar is at the bottom below 768 px.
  const contentRef = useRef<HTMLElement | null>(null);
  usePluginPageColor(contentRef, tab !== "overview" || !!(kitOpen || notesAppOpen || sheetsAppOpen || driveOpen || dropOpen), 768);
  // Haptics and motion for the whole hub (lib/appFeel.ts): the page fades in when a plugin or app opens or closes.
  useAppFeel(`${kitOpen ?? ""}|${notesAppOpen ?? ""}|${sheetsAppOpen ?? ""}|${driveOpen}|${dropOpen}`);
  /** The app drawer is open (the "App drawer" menu choice). */
  const [apps, setApps] = useState(false);
  const [appsQuery, setAppsQuery] = useState("");
  /** The folder opened in the app drawer's grid (drilled into by tapping it). Closed drawer or a search clears it. */
  const [hubGridFolder, setHubGridFolder] = useState<string | null>(null);
  useEffect(() => {
    if (!apps) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setApps(false); };
    const unlock = lockPageScroll();
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); unlock(); setAppsQuery(""); setHubGridFolder(null); };
  }, [apps]);
  const appsSwipe = useRef<number | null>(null);
  // The tab bar's Apps button opens the app drawer.
  useEffect(() => {
    const show = () => setApps(true);
    window.addEventListener(OPEN_APPS_EVENT, show);
    return () => window.removeEventListener(OPEN_APPS_EVENT, show);
  }, []);
  const [youOpen, setYouOpen] = useState(false);
  // Todo Super App: on the iPhone Duo's inner screen the header keeps its extra buttons in ⋯ More.
  const duo = useAriseDuo();
  const setRail = (open: boolean) => { setRailState(open); if (inDuoPane()) return; try { localStorage.setItem("arise-hub-rail", open ? "open" : "closed"); } catch { /* not remembered */ } };
  // The ⋯ menu (components/HubMoreMenu.tsx) closes itself on a tap outside it or Escape.
  // Night mode: the choice is remembered on this phone or computer.
  // Night mode is shared with LifeHub until "Same settings in both hubs" is turned off (lib/sharedLook.ts).
  const [night, setNight] = useState(() => readNight("work"));
  useEffect(() => followAccountNight(token, API_BASE), [token]);
  // Day, Night, or Automatic (follows the phone's or computer's own light/dark; lib/sharedLook.ts).
  const [autoNight, setAutoNight] = useState(nightAuto);
  function setNightMode(mode: "day" | "night" | "auto") {
    if (mode === "auto") { writeNightAuto(true); const on = systemDark(); pushAccountNight(token, on, API_BASE, true); setNight(on); setAutoNight(true); return; }
    const on = mode === "night"; writeNight("work", on); pushAccountNight(token, on, API_BASE); setNight(on); setAutoNight(false); setWorkspace((p) => ({ ...p, layout: withNight((p.layout || {}) as HubLayout, on) }));
  }
  function toggleNight() { setNightMode(night ? "day" : "night"); }
  const [, setLookTick] = useState(0);
  useEffect(() => { const f = () => { setNight(readNight("work")); setAutoNight(nightAuto()); setLookTick((x) => x + 1); }; window.addEventListener(SHARED_LOOK_EVENT, f); window.addEventListener("storage", f); return () => { window.removeEventListener(SHARED_LOOK_EVENT, f); window.removeEventListener("storage", f); }; }, []);
  // "Add with AI": the panel that reads pasted text, photos and files into the Hub.
  /** "Add with AI": how it opens, a document handed to it (from Drive or a student's profile), and what everything it adds gets linked to. */
  const [adding, setAdding] = useState<{ start?: "photo" | "file"; preload?: { file?: File; text?: string; title?: string }; links?: HubLink[]; /** One plugin's "Fill with AI". */ only?: HubImportKind } | null>(null);
  const [added, setAdded] = useState<{ words: string; tab: HubTab | null } | null>(null);
  // The tab used last in each group, so tapping the group opens it again.
  const [lastInGroup, setLastInGroup] = useState<Partial<Record<HubGroupId, HubTab>>>({});
  // Which menu item is being dragged. Must stay with the other hooks: anything
  // below the early returns changes the hook count between renders and React throws.
  const [draggingGroup, setDraggingGroup] = useState<string | null>(null);
  // The group's categories dropdown (replaces a second row of sub-tabs). Hooks stay up here:
  // anything below the early returns changes the hook count between renders and React throws.
  const [subMenu, setSubMenu] = useState(false);
  // The quick-add menu: one button for anything that can be added to the Hub.
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  // Which admin-console section the Reader menu has open (the console no longer has its own menu).
  const [adminSection, setAdminSection] = useStayOnRefresh<AdminSection>("work-admin", "overview");
  const [adminSettings, setAdminSettings] = useStayOnRefresh<SettingsSection>("work-admin-settings", "alerts");
  const subRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!addMenu) return;
    const close = (e: Event) => { if ((e.target as Element | null)?.closest?.("[data-add-toggle]")) return; if (!addRef.current?.contains(e.target as Node)) setAddMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAddMenu(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [addMenu]);
  useEffect(() => {
    if (!subMenu) return;
    const close = (e: Event) => { if (!subRef.current?.contains(e.target as Node)) setSubMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSubMenu(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [subMenu]);
  useEffect(() => { setLastInGroup((prev) => (prev[groupOf(tab).id] === tab ? prev : { ...prev, [groupOf(tab).id]: tab })); }, [tab]);

  // WorkHub is for anyone with an adult account, personal Todo Super App accounts included —
  // which is what the server has always said (hubAccessFor in shared/plans.ts: "Both hubs are for
  // anyone with an adult account"). This gate disagreed and turned those people away at the door.
  // What stays paid is the A.R.I.S.E. programs inside, not the hub itself.
  const canUseHub = isHubAccount(user);
  // Opening the Hub and keeping it saved (see useHubWorkspace).
  // A mirrored sub-hub (shared/hubMirror.ts) is kept live, and a viewer's changes are never saved.
  const mirrorRole = space?.mirror && user ? roleOf(space, Number(user.id)) : null;
  const sync = useHubWorkspace({ enabled: canUseHub, token, userId: user?.id, space: space?.id, live: !!mirrorRole, viewOnly: mirrorRole === "viewer" });
  const { workspace, setWorkspace: setWorkspaceRaw, loaded, loadError, needsPlan, seats, view, bytes } = sync;
  // The plugins a sticky note can be pinned to (components/PageStickies.tsx "Show on").
  useStickyPlugins(TAB_META.filter((t) => isTabOn(t.id, { ...workspace.visibleTabs, admin: !!user?.isAdmin }, !!user?.isAdmin && (workspace as any).adminPicksTabs !== true)).map((t) => ({ key: `${t.id}-`, name: t.label })));
  // In the iPhone app, reminders are scheduled on the phone and redone a few seconds after each change.
  useEffect(() => {
    if (!loaded || !isNativeApp() || space) return;
    const t = window.setTimeout(() => { void scheduleNativeReminders("work", workspace).catch(() => { /* tried again on the next change */ }); }, 4000);
    return () => window.clearTimeout(t);
  }, [workspace, loaded]);
  // Where new users stop (shared/userSteps.ts): "open" once a day, the welcome mornings kept up to date
  // (lib/welcomeNudges.ts), and a first task, however it was added.
  useEffect(() => {
    if (!user) return;
    const seen = () => { if (document.visibilityState === "visible") { trackStep(user.id, "open"); void keepWelcomeNudges(user.id); } };
    seen(); document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [user?.id]);
  useEffect(() => { if (user && loaded && (workspace.tasks?.length ?? 0) > 0) trackStep(user.id, "first_task"); }, [user?.id, loaded, workspace.tasks?.length]);
  // ...and again when reminders are switched on (in either hub) and whenever the app comes back to the front.
  const remindWorkspace = useRef(workspace); remindWorkspace.current = workspace;
  useEffect(() => {
    if (!user || !isNativeApp() || space) return;
    installReminderTaps(); installLegendsTaps(); installPreventionTaps();
    const again = () => { void scheduleNativeReminders("work", remindWorkspace.current).catch(() => {}); };
    const front = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener(REMINDERS_CHANGED, again); document.addEventListener("visibilitychange", front);
    return () => { window.removeEventListener(REMINDERS_CHANGED, again); document.removeEventListener("visibilitychange", front); };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  // Todo Super App Free: up to 3 App Store apps across WorkHub and LifeHub (shared/todoPlan.ts). A
  // change that would add a 4th is held back here (so a save never fails over it), and the
  // upgrade box opens, at most once every ten minutes so a background refresh can't keep popping it.
  const todoPlan = useTodoPlan();
  // AI off (lib/aiOff.ts): the assistant, its tab and Fill with AI are hidden, and opening the AI says why.
  const aiOff = useAiOff();
  const todoPlanRef = useRef(todoPlan);
  todoPlanRef.current = todoPlan;
  const setWorkspace = useCallback((next: Workspace | ((prev: Workspace) => Workspace)) => setWorkspaceRaw((prev) => {
    let value = typeof next === "function" ? next(prev) : next;
    // Automations: a to-do just finished or added runs its rules here, the moment it happens (shared/automations.ts).
    if (value !== prev) { const ran = runOnChange("work", prev, value, localToday()); if (ran.fired.length) { value = ran.workspace; announceFired(ran.fired); } }
    const plan = todoPlanRef.current;
    if (value === prev || !plan || plan.unlimited) return value;
    // Held back quietly: the upgrade box opens only when the person taps Add on a 4th plugin, never from a background save.
    if (!appsBlocked(plan, "work", appsIn("work", prev), appsIn("work", value))) return value;
    return prev;
  }), [setWorkspaceRaw]);
  // Tagging people on to-dos (shared/taskTags.ts): kept up to date on the server whichever screen is open.
  useTaskTagSync({ token, me: user?.id, hub: tagHubKey("work", space?.id), tasks: workspace.tasks, ready: canUseHub && loaded && !loadError && !needsPlan,
    setTasks: (fn) => setWorkspace((p) => ({ ...p, tasks: fn(p.tasks) })) });
  /** "Add with AI" is part of Unlimited: on Free it opens the upgrade box instead. */
  /** The plugin open now, when it can be filled with AI (shared/teacherHub.ts HUB_IMPORT: each list and its screen). */
  const fillKind: HubImportKind | null = HUB_IMPORT_KINDS.find((k) => k !== "emails" && k !== "tasks" && HUB_IMPORT[k].tab === tab) ?? null; // Tasks has its own, beside Customize
  const startAdding = (x: { start?: any; only?: HubImportKind; preload?: any; links?: any }) => { if (aiOff) { hubToast(AI_OFF_MESSAGE); return; } if (todoPlan && !todoPlan.unlimited && todoPlan.ai.left <= 0) openUpgrade("ai"); else setAdding(x); };
  // The teacher's accent, handed to the stylesheet as a pair of custom properties.
  const accent = cleanAccent(workspace.profile.accent) || DEFAULT_ACCENT;
  // Left for pages outside the hub (the Reader page reads it as ACCENT_KEY) so they can match.
  useEffect(() => { try { localStorage.setItem("arise-hub-accent", accent); } catch { /* they use the default */ } }, [accent]);
  const trial = useHubTrial(token, "work", canUseHub && !user?.isAdmin);
  const toasts = useToasts();
  const latest = useRef(workspace);
  latest.current = workspace;

  // The "added" message belongs to the screen it appeared on.
  // Picking any tab leaves whichever full-page app was open. It used to clear only the Kit view,
  // so tapping a tab while a Notes app, Sheets, Drive or Drop was open left the screen on that app.
  useEffect(() => { setAdded(null); closeApps(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Connected calendars are read again when the Hub opens.
  useCalendarRefresh(loaded && !loadError && !needsPlan && canUseHub, token, workspace.calendars, setWorkspace, id);
  // Reminders sent from the Apple Reminders app (by an iPhone Shortcut) become to-dos.
  const checkApple = useAppleInbox(loaded && !loadError && !needsPlan && canUseHub && !space, token, TODAY, workspace, setWorkspace, id, (text) => { toasts.show(text, []); });
  // Google: Classroom assignments come into the to-dos by themselves once Classroom is connected.
  const google = useGoogleStatus(loaded && !loadError && !needsPlan && canUseHub ? token : null);
  const syncClassroom = useClassroomSync(loaded && !loadError && !needsPlan && canUseHub && !space && !!google.status?.features.includes("classroom"), token, setWorkspace, id, (text) => { toasts.show(text, []); });
  // Work emails forwarded to the teacher's Hub address land in Emails, flagged, and on the to-do list.
  useHubInbox(loaded && !loadError && !needsPlan && canUseHub && !space, token, workspace, setWorkspace, id, TODAY, (n) => toasts.show(n === 1 ? "A forwarded email was added to your to-do list." : `${n} forwarded emails were added to your to-do list.`, [{ label: "View", run: () => setTab("tasks") }]));

  // "Open email" on a to-do: go to Emails with that email open, and it is no longer new.
  const [openEmailId, setOpenEmailId] = useStayOnRefresh<string | null>("work-email", null);
  useEffect(() => {
    const open = (event: Event) => {
      const emailId = String((event as CustomEvent).detail || "");
      if (!emailId) return;
      setWorkspace((p) => markEmailRead(p, emailId));
      setOpenEmailId(emailId);
      setTab("email");
    };
    window.addEventListener(OPEN_EMAIL_EVENT, open);
    return () => window.removeEventListener(OPEN_EMAIL_EVENT, open);
  }, []);

  const [classesOpen, setClassesOpen] = useState(false);
  const [quickEvent, setQuickEvent] = useState(false);
  /** The student whose profile is open on the Caseload tab. It stays open while the teacher looks at another tab and comes back. */
  const [profileStudent, setProfileStudent] = useStayOnRefresh<string | null>("work-student", null);
  /** Checks a to-do off (or back on) and offers Undo for a few seconds. It can also be undone from "Done in the last day". */
  const checkTask = taskChecker(() => workspace.tasks, setWorkspace, (text, actions) => { toasts.show(text, actions); });
  // The focus timer's Done button (Lock Screen and Dynamic Island, iPhone app; HubTaskFocus.tsx) checks the to-do off.
  const focusRef = useRef({ tasks: workspace.tasks, checkTask });
  focusRef.current = { tasks: workspace.tasks, checkTask };
  useEffect(() => {
    if (!focusSupported()) return;
    listenForFocusLinks((link) => {
      // Only the timer's own Done and Stop end it (the widgets' taps open sections: listenForWidgetGo, main.tsx).
      if (link.kind !== "done" && link.kind !== "stop") return;
      if (link.kind === "done") {
        const t = focusRef.current.tasks.find((x) => x.id === link.id);
        if (t && !t.done) focusRef.current.checkTask(t);
      }
      void stopFocus();
    });
  }, []);
  // Apple Watch (native/duo-watch): the Work side of the watch (to-dos, the week's calendar, notes); a to-do
  // checked off or added there comes back here (shared/watchDuo.ts).
  useEffect(() => {
    if (!loaded || !user || space) return;
    const t = window.setTimeout(() => publishWatchPart("work", workWatchPart(workspace, TODAY()), TODAY(), (user.displayName || "").split(" ")[0], { token, userId: Number(user.id) || 0 }), 1000);
    return () => window.clearTimeout(t);
  }, [workspace.tasks, workspace.events, workspace.notes, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded || !user || space) return;
    return watchActions((actions) => setWorkspace((p) => applyWorkWatch(p, actions, TODAY(), id)), "work");
  }, [loaded, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const undoCheck = (taskId: string) => setWorkspace((p) => ({ ...p, tasks: undoTask(p.tasks, taskId, Date.now()) }));
  /** The to-do being changed from the To do card on Home. */
  const [homeTask, setHomeTask] = useStayOnRefresh<string | null>("work-home-task", null);
  const [homeQuick, setHomeQuick] = useState("");
  // "@arise" asks (lib/ariseAsks.ts), the same as in To Do: typing "@arise ..." in a to-do sends it to Arise's AI.
  const openPluginNow = useRef<((key: string) => void) | null>(null);
  /** The tabs that are off (read by the "?go=" handler below, which is set up once). */
  const workOffNow = useRef<readonly string[]>([]);
  /** Whether Chat is added (for a chat notification's link). */
  const teamChatOn = useRef(false);
  // The ones asked from here open here (the notification's link is "#/workhub?go=asks&ask=...").
  const ariseAsks = useAriseAsks(user ? token : null);
  useEffect(() => onAskFinished((a) => toasts.show(a.status === "done" ? `Arise finished: ${a.title || a.ask}. It's in Tasks › Arise asks.` : `Arise couldn't make "${a.ask.slice(0, 60)}". Open Tasks › Arise asks to try again.`, [{ label: a.status === "done" ? "See it" : "Try again", run: () => { setTab("tasks"); openAsk(a.id); } }])), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const open = () => {
      const hash = window.location.hash, q = hash.indexOf("?");
      if (q < 0) return;
      const params = new URLSearchParams(hash.slice(q + 1));
      const go = params.get("go");
      // A link or notification lands on its screen, not behind the phone's open menu (the owner's audit, Dec 13, 2026).
      if (go) setLookMenu(false);
      if (go === "asks") {
        setTab("tasks");
        const askId = params.get("ask");
        openAsk(askId && isAskId(askId) ? askId : "");
      } else if (go === "teamchat") {
        // A chat message (server/teamChat.ts): Chat, opened on that chat and message.
        closeApps();
        const c = params.get("c");
        // "&call=1": a call's notification, or Answer on the ringer: the call opens too.
        if (c) openTeamChat(c, params.get("m") || undefined, params.get("call") === "1");
        // Not added yet: the Plugin Store opens on Chat, to add it (then the chat opens).
        if (!teamChatOn.current) { setStoreOpenApp("work-teamchat"); setStore(true); } else setTab("teamchat");
      } else if (isWarKey(go)) {
        // A History plugin's daily reminder (shared/notifyLinks.ts): straight to today's story in that war ("wartime",
        // "ww1", "civilwar", "koreanwar", "vietnamwar").
        closeApps();
        setTab(go);
      } else if (go === "wall") {
        // A family wrote (server/classRecords.ts): the Student wall's messages.
        closeApps();
        try { localStorage.setItem("arise-choice:hub-wall-tab", "messages"); } catch { /* fine */ }
        setTab("wall");
      } else if (go === "tasks" || go === "calendar" || go === "add" || go === "links" || go === "home") {
        // A Home Screen widget (lib/duoFocus.ts listenForWidgetGo): the section it shows, the task it's about, or a new to-do.
        closeApps();
        const task = params.get("task");
        if (go === "links") openKit("link-page");
        else if (go === "home") setTab("overview");
        else setTab(go === "calendar" && !workOffNow.current.includes("calendar") ? "calendar" : "tasks");
        if (go === "add") { setHomeQuick(""); setHomeTask(NEW_TASK); }
        // A to-do on the widget: Tasks scrolls straight to it and lights it up (lib/taskFocus.ts).
        else if (task) { setHomeTask(null); focusTask(task); }
        // A reminder about one item (shared/hubReminders.ts): a check-in or an event, scrolled to and lit up.
        const focus = params.get("focus");
        if (focus) scrollToFocus(focus);
        if (!task && !focus) window.scrollTo({ top: 0 });
      } else if (go === "search" || go === "you" || go === "settings" || go === "store" || go === "templates" || go === "market" || go === "notes") {
        // The full-screen quick launch widgets (native/widget-extension/DuoLaunch.swift, Dec 20, 2026).
        closeApps();
        if (go === "search") setSearching(true);
        else if (go === "you") setYouOpen(true);
        else if (go === "settings") setCustomize(true);
        else if (go === "notes") guideOpenNow.current("notes");
        // "&plugin=": a shared plugin or a link straight to one opens the Plugin Store on it, as in LifeHub.
        else { const plugin = (params.get("plugin") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80); setStoreOpenApp(go === "templates" ? "@templates" : go === "market" ? "@market" : plugin || null); setStore(true); }
      } else if (go === "notifications") {
        // News's bell (components/family-hub/reads/ReadsKit.tsx): WorkHub's Notification settings.
        setNotifyOpen(true);
      } else if (go === "pro") {
        // A premium plugin (Para Team, Arise Sign…): opened inside WorkHub, menu and all.
        const app = (params.get("app") || "").replace(/[^a-z0-9-]/gi, "");
        if (app) { closeApps(); setKitOpen(`in:pro:${app}`); }
        params.delete("app");
      } else if (go === "plugin") {
        // A premium plugin's widget (lib/premiumWidgets.ts): that plugin, or its Plugin Store page if it isn't added.
        const key = (params.get("plugin") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);
        const tryOpen = (left: number) => { const f = openPluginNow.current; if (f) f(key); else if (left > 0) window.setTimeout(() => tryOpen(left - 1), 200); };
        if (key) tryOpen(75);
      } else return;
      params.delete("go"); params.delete("ask"); params.delete("task"); params.delete("view"); params.delete("focus"); params.delete("c"); params.delete("m"); params.delete("plugin");
      const rest = params.toString();
      try { window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash.slice(0, q)}${rest ? `?${rest}` : ""}`); } catch { /* fine */ }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Sends an "@arise" to-do typed on Home to Arise; its to-do is added once Arise has it. False when it isn't one. */
  const sendHomeAsk = (text: string, priority = false, existingId?: string): boolean => {
    if (!parseTaskAsk(text)) return false;
    const nid = existingId || id();
    const started = startTaskAsk(text, nid, [], "work");
    if (!started) return false;
    setHomeQuick(""); setHomeTask(null);
    toasts.show(started.task ? "Sending to Arise…" : "Asking Arise…", []);
    started.sent.then((a) => {
      const t = started.task;
      if (!t) openAsk(a.id); // a question: the answer opens in the Arise tab, filling in when it's ready
      else if (existingId) setWorkspace((p) => ({ ...p, tasks: p.tasks.map((x) => (x.id === nid ? { ...x, title: t.title, dueDate: t.due, dueTime: t.dueTime || undefined, notes: t.notes, ...(priority ? { priority: "high" as const } : {}) } : x)) })); // editing a to-do: it becomes what Arise is making
      else setWorkspace((p) => ({ ...p, tasks: [...p.tasks, { id: nid, title: t.title, dueDate: t.due, ...(t.dueTime ? { dueTime: t.dueTime } : {}), recurring: "", done: false, notes: t.notes, ...(priority ? { priority: "high" as const } : {}) }] }));
      toasts.show(!t ? "Arise is looking into it. The answer will be in the Arise tab in a moment." : a.status === "scheduled" ? `Arise will make it ${a.when.replace(/^Made /, "")} and let you know.` : "Arise is on it. You'll get a notification when it's ready.", [{ label: "See it", run: () => { setTab("tasks"); openAsk(a.id); } }]);
    }).catch((err: Error) => toasts.show(err.message || "Arise couldn't take that. Try again.", []));
    return true;
  };
  const openTasks = workspace.tasks.filter((t) => !t.done && !t.archived).length;
  /** The WorkHub apps this teacher added from the App Store, in the order they were added. They get their own place in the menu. */
  // Plugins by Arise from the server that WorkHub has added (Dec 29, 2026): each its own app in the menu.
  const webApps = useMiniApps();
  const webIds: string[] = Array.isArray((workspace as any).webInstalled) ? (workspace as any).webInstalled : [];
  const myWebs = webIds.map((id) => webApps.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  const webOpen = kitOpen?.startsWith("web:") ? webApps.find((a) => `web:${a.id}` === kitOpen) ?? null : null;
  const myKits = ((workspace as any).kitInstalled as string[] | undefined ?? []).map((k) => kitDef(k)).filter((d): d is NonNullable<ReturnType<typeof kitDef>> => !!d); // WorkHub's own, and any linked in from LifeHub (Arise Link)
  const kitRecords = cleanKit((workspace as any).kitRecords, 8000);
  // A new hub (the + in the hub switch) made from this one starts with its setup (shared/hubSpaces.ts).
  useHubSetupSource(loaded ? { hub: space?.id ?? "work", base: "work", name: space?.name ?? "WorkHub", setup: () => workSetup(latest.current as unknown as Record<string, unknown>) } : null);
  // Arise Link: mini plugins can fill a Student box from the caseload and class rosters, and send rows to each other.
  useKitFlowSource(useMemo(() => hubPeople(workspace.students, cleanLessonClasses((workspace as any).lessonClasses).flatMap((c) => c.students)), [workspace.students, (workspace as any).lessonClasses]), // eslint-disable-line react-hooks/exhaustive-deps
    ((workspace as any).kitInstalled as string[] | undefined) ?? []);
  const setKitRecords = (update: (all: KitRecord[]) => KitRecord[]) => setWorkspace((prev) => ({ ...prev, kitRecords: cleanKit(update(cleanKit((prev as any).kitRecords, 8000)), 8000) }));
  const openKit = (k: string | null) => { setKitOpen(k); };
  // The WorkHub's own Link page (workspace.linkPage). It is separate from the LifeHub's: nothing is shared between them.
  // Links saved by the first version of this plugin (a plain list) show up here until the page is first changed.
  const workLinks = useMemo(() => workLinkPage((workspace as any).linkPage, kitRecords), [(workspace as any).linkPage, kitRecords]); // eslint-disable-line react-hooks/exhaustive-deps
  const setWorkLinks = (update: (page: ReturnType<typeof cleanLinkPage>) => ReturnType<typeof cleanLinkPage>) => setWorkspace((prev) => ({ ...prev, linkPage: cleanLinkPage(update(workLinkPage((prev as any).linkPage, cleanKit((prev as any).kitRecords, 8000)))) }));
  /** Notes-app plugins (LifeHub Notes, installed here from the Store) this teacher added, same idea as myKits. */
  const myNotesApps = ((workspace as any).notesInstalled as string[] | undefined ?? []).map((id) => notesAppPlugin("work", id)).filter((p): p is Plugin => !!p && !p.retired);
  const notesAppRecords = Object.fromEntries(Object.entries((workspace as any).notesApps ?? {}).map(([pid, list]) => [pid, cleanNotesApp(list)])) as Record<string, ReturnType<typeof cleanNotesApp>>;
  const setNotesAppRecords = (pid: string, update: (all: ReturnType<typeof cleanNotesApp>) => ReturnType<typeof cleanNotesApp>) =>
    setWorkspace((prev) => ({ ...prev, notesApps: { ...(prev as any).notesApps, [pid]: update(cleanNotesApp(((prev as any).notesApps ?? {})[pid])) } }));
  const openNotesApp = (k: string | null) => { setNotesAppOpen(k); };
  /** Tables made from Templates (components/templates): each one is its own app in the menu, with its own name,
   *  icon and color, like the other plugins (Dec 1, 2026). */
  const myTables = cleanTables((workspace as any).tables);
  const mySheetsApps = ((workspace as any).sheetsInstalled as string[] | undefined ?? []).map((id) => sheetsAppPlugin("work", id)).filter((p): p is Plugin => !!p);
  // Connections (Google…) aren't menu items: they're under ⋯ → Connections (Dec 2, 2026).
  const myAddedApps = ((workspace as any).sheetsInstalled as string[] | undefined ?? []).map((id) => officeAppPlugin("work", id)).filter((p): p is Plugin => !!p && !isConnection(p) && !p.retired);
  // Arise Arcade's games, each its own plugin (Dec 16, 2026), sit together under Games in the menu, not one by one.
  const myGames = myAddedApps.filter((p) => isGamePluginId(p.id));
  const myOfficeApps = myAddedApps.filter((p) => !isGamePluginId(p.id));
  const myGameIds = myGames.map((p) => gameOfPlugin(p.id)!.id);
  // WorkHub Essentials became four plugins (Dec 11, 2026): anyone who'd added it has Docs, Slides, Sheets and Designs
  // instead, once (each is one of Free's plugins: shared/todoPlan.ts).
  const hadEssentials = (((workspace as any).sheetsInstalled as string[] | undefined) ?? []).includes("work-office-home");
  useEffect(() => {
    if (!loaded || loadError || !hadEssentials) return;
    setWorkspace((prev) => { const next = splitEssentials("work", (prev as any).sheetsInstalled); return next ? ({ ...prev, sheetsInstalled: next } as Workspace) : prev; });
  }, [loaded, loadError, hadEssentials]); // eslint-disable-line react-hooks/exhaustive-deps
  // Already on a para team: Para Team is added to WorkHub's apps once.
  useParaTeamAutoAdd(loaded && !loadError && !needsPlan && canUseHub && !space, token, user?.id, "work", (((workspace as any).sheetsInstalled as string[] | undefined) ?? []).includes("work-para-team"), () => {
    const p = officeAppPlugin("work", "work-para-team");
    if (p) setWorkspace((prev) => ({ ...prev, sheetsInstalled: setWorkSheetsApp((prev as any).sheetsInstalled, p, true) } as Workspace));
  });
  // Arise Reader comes with the account: added when they arrive from arisereader.com, and once otherwise (lib/readerAutoAdd.ts).
  useReaderAutoAdd(loaded && !loadError && !needsPlan && canUseHub && !space, user, "work", (((workspace as any).sheetsInstalled as string[] | undefined) ?? []).includes("work-reader"), () => {
    const p = officeAppPlugin("work", "work-reader");
    if (p) setWorkspace((prev) => ({ ...prev, sheetsInstalled: setWorkSheetsApp((prev as any).sheetsInstalled, p, true) } as Workspace));
  }, () => setKitOpen(inHubOf("#/pro?app=reader")));
  const drivePlugin = (workspace as any).driveInstalled ? driveAppPlugin("work") : undefined;
  const dropPlugin = (workspace as any).dropInstalled ? dropAppPlugin("work") : undefined;
  const hubSheets = cleanSpreadsheets(((workspace as any).sheets ?? {})["work-sheets"]);
  const setHubSheets = (update: (all: Spreadsheet[]) => Spreadsheet[]) =>
    setWorkspace((prev) => ({ ...prev, sheets: { ...((prev as any).sheets ?? {}), "work-sheets": update(cleanSpreadsheets(((prev as any).sheets ?? {})["work-sheets"])) } }));
  const hubDrive = cleanDriveFiles((workspace as any).drive);
  const setHubDrive = (update: (all: ReturnType<typeof cleanDriveFiles>) => ReturnType<typeof cleanDriveFiles>) =>
    setWorkspace((prev) => ({ ...prev, drive: update(cleanDriveFiles((prev as any).drive)) }));
  /** Leaves whichever full-page app is open, so opening one never leaves another behind it. */
  const closeApps = () => { setKitOpen(null); setNotesAppOpen(null); setSheetsAppOpen(null); setDriveOpen(false); setDropOpen(false); };
  // How the teacher arranged the Hub (Customize): where the phone menu sits, how it closes, and what Home shows.
  // Every added Kit plugin and Notes app may be pinned to Home as its own tile (myKits/myNotesApps, just above).
  const pinnableApps = [...myKits.map((d) => d.id), ...myNotesApps.map((p) => p.id)];
  const layout = withSharedLook(cleanLayout(workspace.layout, pinnableApps), "work");
  // The iPhone widgets (native/widget-extension/DuoDesigns.swift): WorkHub's own board, so a widget can show Work,
  // Life or both; and its Done / Later taps, done here.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const live = (workspace.tasks || []).filter((x) => !x.archived);
      const lists = workspace.taskLists || [];
      const listName = (id?: string) => lists.find((l) => l.id === id)?.name;
      publishDuoBoard(duoBoard(live.map((x) => ({ id: x.id, title: x.title, due: x.dueDate || "", time: x.dueTime || "", done: x.done, listName: listName(x.listId) })),
        lists.map((l) => ({ name: l.name, color: l.color, count: live.filter((x) => !x.done && x.listId === l.id).length })), TODAY(), 0, "work"));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [workspace.tasks, workspace.taskLists]);
  // The full-screen quick launch widgets (lib/duoLaunch.ts): unread mail, the latest emails and unread chats, when
  // the app opens or comes back, and every five minutes while it's open.
  useEffect(() => {
    if (!user || !token) return;
    const run = () => { if (document.visibilityState === "visible") void refreshLaunchWidget("work", token); };
    run();
    const t = window.setInterval(run, 5 * 60_000);
    document.addEventListener("visibilitychange", run);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", run); };
  }, [user?.id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  // The quick launch widgets on WorkHub's own Home (Widgets board, components/widgets/LaunchFaces.tsx): WorkHub's board,
  // today's events, and a way to check a to-do off from the widget.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const live = (workspace.tasks || []).filter((x) => !x.archived);
      const lists = workspace.taskLists || [];
      const listName = (lid?: string) => lists.find((l) => l.id === lid)?.name;
      const today = TODAY();
      const board = duoBoard(live.map((x) => ({ id: x.id, title: x.title, due: x.dueDate || "", time: x.dueTime || "", done: x.done, listName: listName(x.listId) })),
        lists.map((l) => ({ name: l.name, color: l.color, count: live.filter((x) => !x.done && x.listId === l.id).length })), today, 0, "work");
      const nowHm = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;
      const events = (workspace.events || []).filter((e) => e.date === today && (!e.start || (e.end || e.start) >= nowHm))
        .sort((a, b) => (a.start || "").localeCompare(b.start || ""))
        .map((e) => ({ time: e.start ? clock12(e.start) : "All day", title: e.title, color: "#6D5DF6" }));
      setLaunchHub("work", { board, events, check: (tid) => setWorkspace((p) => { const task = p.tasks.find((x) => x.id === tid); return task && !task.done ? { ...p, tasks: toggleTask(p.tasks, tid, TODAY()).tasks } : p; }) });
    }, 600);
    return () => window.clearTimeout(t);
  }, [workspace.tasks, workspace.taskLists, workspace.events]); // eslint-disable-line react-hooks/exhaustive-deps
  // The Links widget: WorkHub's Link page, each link opening in Safari.
  useEffect(() => { const t = window.setTimeout(() => publishDuoLinks("work", workLinks.links || []), 1500); return () => window.clearTimeout(t); }, [workLinks]);
  useEffect(() => watchHubWidgetTaps((t) => t.id === "duo.worktodos" || t.id === "duo.share.work", (taps) => {
    // Share to Todo Super App (the iPhone share sheet), when WorkHub was picked: to-dos read from a screenshot.
    const shared = sharedTodos(taps, "work");
    if (shared.length) toasts.show(sharedMessage(shared.length, "work"), [{ label: "View", run: () => setTab("tasks") }]);
    if (shared.length) setWorkspace((p) => ({ ...p, tasks: [...p.tasks, ...shared.map((s) => ({ id: id(), title: s.title, dueDate: s.due, ...(s.time ? { dueTime: s.time } : {}), recurring: "", done: false, notes: [s.notes, s.source ? `From a ${s.source.toLowerCase()} shared to Todo Super App` : ""].filter(Boolean).join("\n") }))] }));
    const today = TODAY(), d = new Date(); d.setDate(d.getDate() + 1);
    const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setWorkspace((p) => {
      let tasks = p.tasks;
      for (const tap of taps) {
        const task = tasks.find((x) => x.id === tap.item);
        if (!task || task.done) continue;
        if (tap.action === "check") tasks = toggleTask(tasks, task.id, today).tasks;
        else if (tap.action === "later") tasks = tasks.map((x) => (x.id === task.id ? { ...x, dueDate: tomorrow } : x));
      }
      return tasks === p.tasks ? p : { ...p, tasks };
    });
  }), [setWorkspace]); // eslint-disable-line react-hooks/exhaustive-deps
  const hubLook = useHubLook(layout.theme, night, "hub-night");
  const hubRootRef = useRef<HTMLDivElement | null>(null);
  // The page behind the hub, the browser's controls and the status bar follow night mode, and the switch is instant.
  useNightChrome(night, hubRootRef, `${layout.menuLook}|${layout.theme}|${hubLook.className}|${loaded}`);
  // WorkHub never scrolls sideways: a trackpad swipe used to slide the whole page left (the menu's icons and the
  // WorkHub name cut off), because "100vw" counts the scrollbar and anything a pixel too wide let the page move.
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const before = [html.style.overflowX, body.style.overflowX];
    html.style.overflowX = "clip"; body.style.overflowX = "clip";
    if (window.scrollX) window.scrollTo({ left: 0, top: window.scrollY });
    return () => { html.style.overflowX = before[0]; body.style.overflowX = before[1]; };
  }, []);
  useLilacColor(layout.lilacBg); // the Lilac panel's background (Dec 13, 2026)
  useNativeBackdrop(hubRootRef, [night, layout.theme, layout.menuLook, layout.lilacBg, hubLook.look?.id]);
  const setLayout = (next: HubLayout) => { const stamped = stampLook(layout, next); setWorkspace((p) => ({ ...p, layout: stamped })); window.dispatchEvent(new Event(SHARED_LOOK_EVENT)); };
  // Stars are saved with this hub (after setLayout, which they use).
  const [menuPins, toggleMenuPin] = usePinnedPlugins(space ? `space:${space.id}` : "hub", { pins: layout.menuPins, save: (pins) => setLayout({ ...layout, menuPins: pins }) });
  /** A look runs as its own system, everywhere but the Duo's book view and split-screen panes. */
  const osOn = !!hubLook.look && duo.mode !== "book" && !inDuoPane();
  const workHeaderHidden = useAutoHideHeader(true);
  const side = osOn ? "tabs" : layout.menuSide;
  /** The menu runs across the screen (top or bottom) instead of down a side. */
  const across = side === "top" || side === "bottom";
  /** A menu item's name on a phone: up to two short lines under its icon (one letter and dots told you nothing). On a computer, the full name. */
  const MENU_LABEL = `${across ? "w-[72px]" : "w-[66px]"} line-clamp-2 break-words text-[10px] leading-[1.15] md:w-auto md:max-w-none md:line-clamp-none md:text-sm md:leading-normal`;
  /** The app drawer: no menu on screen, just a button that opens every section as app icons. */
  /** The floating tab bar (Home, Tasks, Add, Apps, You), the phone default, and the phone look picked with it, inside a
   *  split-screen side too (the owner, Dec 5, 2026: a side showed the old look). There the split screen's one button
   *  stands in for the bar's Add and AI (index.css, lib/duoPaneBridge.ts). */
  const tabBar = side === "tabs";
  // The page knows the bottom menu is showing, so a plugin's own player (Audiobooks) sits just above it.
  useEffect(() => { document.documentElement.classList.toggle("hub-tabbar", tabBar); return () => document.documentElement.classList.remove("hub-tabbar"); }, [tabBar]);
  const [lookMenu, setLookMenu] = usePhoneLookMenu();
  // The menu's plugins by use (Customize › Order of plugins in the menu, Dec 4, 2026), counted on this device.
  const useHub = space?.id ?? "work";
  const byUse = !!layout.menuSort && layout.menuSort !== "set";
  const menuUse = useMenuUse(useHub, byUse);
  const drawerMenu = side === "drawer" || side === "tabs";
  const menuOpen = (layout.menuClose === "always" && !inDuoPane()) || rail;
  const canHide = layout.menuClose !== "always";
  /** On a phone the menu may close by itself once a section is picked. */
  const afterPick = () => { if (layout.menuClose === "auto" && typeof window !== "undefined" && window.innerWidth < 768) setRail(false); };
  const pagePad = tabBar ? "px-3 sm:px-4 max-md:pb-28" : drawerMenu ? "px-3 sm:px-4" : side === "top" ? `px-3 sm:px-4 ${menuOpen ? "!pt-[84px] md:!pt-4" : "!pt-9 md:!pt-4"}` : side === "bottom" ? "px-3 sm:px-4" : side === "right" ? `pl-3 sm:pl-4 ${menuOpen ? "pr-[80px] sm:pr-[84px]" : "pr-9 sm:pr-10"}` : `pr-3 sm:pr-4 ${menuOpen ? "pl-[80px] sm:pl-[84px]" : "pl-9 sm:pl-10"}`;
  const asidePhone = drawerMenu ? "hidden md:block" : side === "top"
    ? `inset-x-0 top-[65px] border-b px-2 pt-1.5 ${menuOpen ? "translate-y-0" : "-translate-y-full"}`
    : side === "bottom"
    ? `inset-x-0 bottom-0 border-t px-2 pt-1.5 ${menuOpen ? "translate-y-0" : "translate-y-full"}`
    : `bottom-0 top-[65px] w-[72px] ${side === "right" ? "right-0 border-l pr-[env(safe-area-inset-right)]" : "left-0 border-r pl-[env(safe-area-inset-left)]"} ${menuOpen ? "translate-x-0" : side === "right" ? "translate-x-full" : "-translate-x-full"}`;
  // Where the menu sits on a computer (Customize): sidebar left or right, icons only, a top bar, or the app drawer.
  const desk = osOn ? "drawer" : layout.deskSide;
  const deskDrawer = desk === "drawer", deskTop = desk === "top", deskCompact = desk === "compact";
  // On a computer the sidebar sits like LifeHub's: full height, flush to the edge, white with a hairline,
  // and the page beside it gets LifeHub's roomy padding. The top bar and app drawer keep the centred page.
  const deskSidebar = !deskDrawer && !deskTop;
  // Design #19, the quiet side menu (the owner, Dec 3, 2026; everyone's default, Classic in Customize brings the old one back): on a computer with the sidebar, the top bar goes away and
  // the sidebar holds everything (Search, Ask AI, Inbox, Spaces, every plugin A–Z, Settings). quiet-menu.css has its look.
  const wideScreen = useMinWidth(768);
  const quiet = wideScreen && deskSidebar && !deskCompact && !osOn && quietMenu(layout);
  const deskGrid = quiet ? "md:grid-cols-[var(--quiet-menu-w,260px)_minmax(0,1fr)]" : deskDrawer || deskTop ? "md:grid-cols-[minmax(0,1fr)]" : deskCompact ? "md:grid-cols-[76px_minmax(0,1fr)]" : desk === "right" ? "md:grid-cols-[minmax(0,1fr)_240px] lg:grid-cols-[minmax(0,1fr)_256px] xl:grid-cols-[minmax(0,1fr)_288px]" : "md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[256px_minmax(0,1fr)] xl:grid-cols-[288px_minmax(0,1fr)]";
  const deskAside = quiet ? "md:top-0 md:h-screen md:self-start" : deskDrawer ? "md:hidden" : deskTop ? "md:top-[65px] md:h-auto md:self-auto" : `md:top-[65px] md:h-[calc(100vh_-_65px_-_var(--hub-banner-left,0px))] md:self-start ${desk === "right" ? "md:order-2" : ""}`;
  const deskList = deskTop ? "md:h-auto md:flex-row md:items-center md:gap-1 md:overflow-x-auto md:rounded-2xl md:border md:border-slate-200 md:bg-white md:p-1.5 md:shadow-sm" : `md:h-full md:flex-col md:gap-0.5 md:overflow-y-auto md:rounded-none md:border-0 md:bg-white md:px-3 md:pb-3 md:pt-6 ${desk === "right" ? "md:border-l" : "md:border-r"} md:border-[#e4e6f0]`;
  const [openFolders, setOpenFolders] = useState<string[]>([]);
  /** Whether "Arise Reader" is expanded in the sidebar to show its tabs (Live quiz, Scenes, Students...) nested underneath, folder-style. */
  const learningAccess = useLearningAccess(token);
  const { plan: readerPlan } = usePlan(token);
  // Reader classroom tools are part of the Class/School Premium plan. The free
  // student book library is unchanged; only teacher navigation shows its Add-on.
  const readerNeedsPremium = user?.role === "teacher" && !user?.isAdmin && !!readerPlan?.enforced && !readerPlan.premium;
  const openReaderOrPlan = () => { if (readerNeedsPremium) window.location.href = appHref("/billing"); else goToReader(); };
  // The guided tour (WorkHubTour) opens real sections as it goes, so a step can point at the
  // actual screen instead of describing it. It asks with this event; the menu is shown too, so
  // the item it highlights is on screen even when the phone menu was tucked away.
  useEffect(() => {
    const open = (e: Event) => {
      const want = (e as CustomEvent<{ tab?: string }>).detail?.tab;
      if (!want || !TAB_META.some((m) => m.id === want)) return;
      closeApps();
      setCustomize(false);
      setTab(want as HubTab);
      setRail(true);
    };
    window.addEventListener("arise-tour:open", open);
    return () => window.removeEventListener("arise-tour:open", open);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const [searching, setSearching] = useState(false);
  const [pollsOpen, setPollsOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  /** The side menu hidden or shown (components/HubMenuToggle.tsx): a button on the menu, kept with the account. */
  const hubMenu = useHubMenu();
  /** Google and Apple Reminders, in Settings only (the owner, Dec 5, 2026: not under Tasks or on Home any more). */
  const [linksOpen, setLinksOpen] = useState(false);
  const hubReady = canUseHub && loaded && !loadError && !needsPlan;
  const pollAnswers = usePollAnswers(token, user?.id, hubReady);
  // Arise Tips (components/AriseTips.tsx): on in every hub until removed (Dec 20, 2026).
  const [tipsOpen, setTipsOpen] = useState(false);
  const tipsOn = !(workspace as any).tipsOff;
  const [briefOpen, setBriefOpen] = useMorningBrief("work", TODAY(), loaded && !loadError && !needsPlan && !(workspace as any).briefOff && !!user && walkthroughDone(user.id));
  const listPhone = across ? "snap-x gap-1 overflow-x-auto" : "h-full touch-pan-y flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1.5";
  /** A reminder added from the pop-up lands on another screen, so say where it went. */
  const reminderAdded = (items: QuickItems) => { toasts.show(quickAddedMessage(items), tab === "tasks" ? [] : [{ label: "View", run: () => setTab("tasks") }]); };

  /** Adds what the teacher checked in "Add with AI", and says what happened. */
  function addFound(items: HubImportItems) {
    const safe = cleanHubImport(items, TODAY());
    const links = adding?.links;
    const result = mergeHubImport(workspace, safe, id, seats, links);
    setWorkspace((prev) => mergeHubImport(prev, safe, id, seats, links).workspace);
    const most = HUB_IMPORT_KINDS.filter((kind) => result.added[kind]).sort((a, b) => (result.added[b] || 0) - (result.added[a] || 0))[0];
    setAdded({ words: describeHubAdded(result), tab: most ? HUB_IMPORT[most].tab : null });
    setAdding(null);
  }

  const upcomingMeetings = useMemo(
    () => workspace.meetings.filter((m) => !m.done).sort((a, b) => dateValue(a.date) - dateValue(b.date)).slice(0, 5),
    [workspace.meetings],
  );

  // The to-do just added from Home always shows in Home's list, even when six others come before it.
  const [freshTask, setFreshTask] = useState<string | null>(null);
  const dueTasks = useMemo(() => {
    const open = workspace.tasks.filter((t) => !t.done && !t.archived).sort((a, b) => dateValue(a.dueDate) - dateValue(b.dueDate));
    const top = open.slice(0, 6);
    const fresh = freshTask ? open.find((t) => t.id === freshTask) : undefined;
    return fresh && !top.includes(fresh) ? [...top.slice(0, 5), fresh] : top;
  }, [workspace.tasks, freshTask]);
  /** Adds a to-do from Home (quick add or More) and says so. */
  const addHomeTask = (fields: TaskFields) => {
    if (!fields.title.trim()) return;
    // A new "@arise" to-do from the pop-up: its due date, if one was picked, is the "by" day.
    const [y, m, d] = (fields.dueDate || "").split("-").map(Number);
    if (sendHomeAsk(fields.dueDate && !/\b(by|before|on|due)\b/i.test(fields.title) ? `${fields.title} by ${m}/${d}/${y}` : fields.title, fields.priority)) return;
    const nid = id();
    setWorkspace((p) => ({ ...p, tasks: saveTask(p.tasks, null, fields, () => nid) }));
    setFreshTask(nid);
    setHomeQuick("");
    toasts.show(`Added “${fields.title.trim().slice(0, 60)}”${fields.dueDate ? ` · due ${friendlyDate(fields.dueDate, TODAY())}` : ""}`, [{ label: "View", run: () => setTab("tasks") }]);
  };

  const behaviorTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const entry of workspace.behavior) totals[entry.student] = (totals[entry.student] || 0) + Number(entry.points || 0);
    return totals;
  }, [workspace.behavior]);

  // Real clashes only, once per pair for all its days (shared/hubSchedulePhoto.ts scheduleClashes).
  const scheduleWarnings = useMemo(() => scheduleClashes(workspace.schedules, (workspace as any).scheduleOk ?? []), [workspace.schedules, (workspace as any).scheduleOk]);

  function update<K extends keyof Workspace>(key: K, value: Workspace[K]) {
    setWorkspace((prev) => ({ ...prev, [key]: value }));
  }

  /** Deletes a row and says so with an Undo button, so one wrong tap costs nothing. */
  function remove<K extends keyof Workspace>(key: K, rowId: string) {
    const result = deleteRow(workspace, key, rowId);
    if (!result) return;
    setWorkspace((prev) => deleteRow(prev, key, rowId)?.workspace ?? prev);
    const actions: ToastAction[] = [{ label: "Undo", run: () => setWorkspace((prev) => undoDelete(prev, result.deleted)) }];
    let text = result.deleted.label;
    let records = 0;
    if (key === "students") {
      const name = String((result.deleted.parts[0].rows[0].row as Student).name);
      records = studentRecordCount(result.workspace, name);
      // Their notes, grades and the rest stay until the teacher says to clear them.
      if (records) {
        text += ` · ${records} ${records === 1 ? "record" : "records"} in your other tabs kept`;
        actions.push({ label: records === 1 ? "Delete it too" : "Delete them too", run: () => clearStudentRecords(name, result.deleted) });
      }
    }
    toasts.show(text, actions, records ? 15_000 : 10_000);
  }

  /** Clears what the other tabs kept under a deleted student's name. One Undo brings back the student and all of it. */
  function clearStudentRecords(name: string, studentDeleted: Deleted) {
    const result = deleteStudentRecords(latest.current, name);
    if (!result) return;
    setWorkspace((prev) => deleteStudentRecords(prev, name)?.workspace ?? prev);
    const count = result.deleted.parts.reduce((total, part) => total + part.rows.length, 0);
    const both: Deleted = { label: `Deleted ${name} and ${count} ${count === 1 ? "record" : "records"}`, parts: [...studentDeleted.parts, ...result.deleted.parts] };
    toasts.show(both.label, [{ label: "Undo", run: () => setWorkspace((prev) => undoDelete(prev, both)) }]);
  }

  function studentOptions(includeAll = false) {
    return (
      <>
        <option value="">Choose student</option>
        {includeAll && <option value="Whole group">Whole group</option>}
        {workspace.students.map((student) => (
          <option key={student.id} value={student.name}>{student.name}{student.supplementary ? " (supplementary)" : ""}</option>
        ))}
      </>
    );
  }

  function exportAttendance() {
    const rows = [["Date", "Student", "Class", "Status"], ...workspace.attendance.map((a) => [a.date, a.student, a.className, a.status])];
    const csv = rows.map((row) => row.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "teacher-hub-attendance.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  /** Anything still waiting is saved before the sign-out. */
  async function signOut() {
    await sync.flush();
    logout();
    goToSignIn();
  }

  /** guideOpen as it is now, for the "?go=" handler (set up once): a widget's Notes button opens Notes, or its page in the store.
   *  Made here, above the early returns: made after them, WorkHub broke on every open with React error 310 (Dec 20, 2026). */
  const guideOpenNow = useRef<(t: string) => void>(() => {});
  // The plugin switcher (hub-pieces/PluginSwitcher.tsx, Dec 30, 2026), open or not; above the early returns too.
  const [switcherOpen, setSwitcherOpen] = useState(false);
  /** Opens an added plugin: from the Plugin Store, and from its widget (the "?go=plugin" links). */
  const openPlugin = (p: Plugin) => { if (p.target.kind === "webPlugin") { closeApps(); openKit(`web:${p.target.id}`); setStore(false); return; } const at = pluginOpens(p); if (at && "tab" in at) setTab(at.tab); if (p.target.kind === "widget") setTab("overview"); if (p.target.kind === "tips") { setTipsOpen(true); setStore(false); return; } if (p.target.kind === "brief") setBriefOpen(true); if (p.target.kind === "sheetsApp") { closeApps(); setSheetsAppOpen(p.target.id); } if (p.target.kind === "officeApp") { closeApps(); const inHub = inHubOf(p.target.href); if (inHub) setKitOpen(inHub); else window.location.hash = p.target.href; } if (p.target.kind === "driveApp") { closeApps(); setDriveOpen(true); } if (p.target.kind === "dropApp") { closeApps(); setDropOpen(true); } setStore(false); if (p.target.kind === "assistant") toasts.show("Tap the ✦ button at the bottom right to chat.", []); if (p.target.kind === "assistantPro") window.location.hash = "#/billing"; };
  const isInstalledHere = (p: Plugin) => p.target.kind === "webPlugin" ? webIds.includes(p.target.id) : workInstalled(p, workspace.visibleTabs, (workspace as any).kitInstalled, !!(workspace as any).aiChat, !!(workspace as any).widgetsOn, (workspace as any).notesInstalled, !!(workspace as any).briefOff, (workspace as any).sheetsInstalled, !!(workspace as any).driveInstalled, !!(workspace as any).dropInstalled, !!(workspace as any).tipsOff);
  openPluginNow.current = !loaded ? null : (key) => { const p = PREMIUM_WORK.find((x) => premiumKeyOf(x.id) === key); if (p && isInstalledHere(p)) openPlugin(p); else { setStoreOpenApp(`work-${key}`); setStore(true); } };
  // Every premium plugin's own widget, on the iPhone's Home Screen and on Home here (shared/premiumWidgets.ts).
  const workPlace = workspace.weather?.place ?? "";
  const workForecast = useLifeFeed<Forecast>(workPlace && isInstalledHere(WORK_WEATHER) ? `/api/lifehub/weather?place=${encodeURIComponent(workPlace)}&unit=${workspace.weather?.unit ?? "F"}` : null, 0);
  usePremiumWidgets({ on: !!user && loaded && canUseHub && !space, hub: "work", token, role: user?.role, today: TODAY(), family: workspace as unknown as Family, forecast: workForecast.data ?? null,
    keys: PREMIUM_WORK.filter(isInstalledHere).map((p) => premiumKeyOf(p.id)),
    board: cleanWidgets((workspace as any).widgetItems).filter((w) => isPremiumWidget(w.type)).map((w) => w.type.slice(8)) });
  if (!user) return <Redirect to="/signin" replace />;

  if (!canUseHub) {
    return (
      <div className="min-h-screen bg-slate-100 px-5 py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-2xl font-bold text-slate-950">This one's for grown-ups</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Arise WorkHub comes with any Todo Super App account — yours, a parent's or a teacher's. Student accounts are for reading, so sign in with an adult account to open it.</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <GhostButton onClick={() => { logout(); goToSignIn(); }}><LogOut className="h-4 w-4" /> Sign out</GhostButton>
            <a href="#/signin?mode=signup" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Create an account</a>
          </div>
        </div>
      </div>
    );
  }

  if (!loaded) return <HubWaiting label="Opening your Arise WorkHub…" fallbackBg="#f1f5f9" />;

  // After the free month: only the Arise Reader tools stay (the rest of WorkHub is kept, but locked).
  if (needsPlan) return <ReaderOnly signOut={signOut} isAdmin={!!user.isAdmin} />;

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-100 px-5 py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-2xl font-bold text-slate-950">Arise WorkHub could not open</h1>
          <p className="mt-2 text-sm text-slate-600">{loadError}</p>
          <button className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white" onClick={sync.reload}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  // The admin console shows for admins only.
  const visible = { ...workspace.visibleTabs, admin: !!user.isAdmin };
  /** WorkHub's daily check-ins (components/daily/): the Tasks list's rows, and the Daily Check-in plugin's card. */
  const workDaily: DailyInput = {
            // WorkHub: the check-ins you add here, kept with WorkHub. Each hub shows check-ins only from plugins installed in it, and Health & Fitness and Accountability are LifeHub plugins (Nov 25, 2026).
            family: null, setFamily: () => {}, say: (text) => toasts.show(text),
            settings: workspace.daily, setSettings: (update) => setWorkspace((p) => ({ ...p, daily: update(fillDaily(p.daily)) })),
            on: { cooked: false, accountability: false, habits: false, routines: false, pills: false, chores: false },
            // Cooked and Accountability live in LifeHub, so a row's "Open" goes there.
            open: (c) => { window.location.hash = c.open.acctTask ? `#/lifehub?go=accountability&task=${encodeURIComponent(c.open.acctTask)}` : `#/lifehub?go=${c.open.section}`; },
          };
  // An admin sees every plugin page until they remove one: from then on the menu is their own choice, like
  // anyone's (before, an admin's Remove was saved but every page still showed, so nothing could be removed).
  const seeAll = !!user.isAdmin && (workspace as any).adminPicksTabs !== true;
  /** The visible tabs after a change, for an admin first keeping every page they can see now. */
  const pickTabs = (prev: Workspace, change: Partial<Record<HubTab, boolean>>): Workspace => {
    const vt: Partial<Record<HubTab, boolean>> = { ...prev.visibleTabs };
    if (user.isAdmin && (prev as any).adminPicksTabs !== true) for (const t of WORK_ADD_ON_TABS) vt[t] = true;
    return { ...prev, visibleTabs: { ...vt, ...change }, ...(user.isAdmin ? { adminPicksTabs: true } : {}) } as Workspace;
  };
  const menu = visibleGroups(visible, workspace.groupOrder, seeAll);
  // App Store tab groups belong below My Apps, not among the hub’s built-in navigation.
  // This is a presentation split only: existing visibility, order, folders and saved data stay intact.
  const isStoreGroup = (entry: (typeof menu)[number]) => entry.tabs.some((t) => WORK_ADD_ON_TABS.includes(t));
  const coreMenu = menu.filter((entry) => !isStoreGroup(entry));
  const installedMenu = menu.filter(isStoreGroup);
  // The side menu is one list (shared/menuOrder.ts): built-in apps, Plugin Store apps and the other
  // plugins (kits, Notes, Sheets and Office apps, Drive, Dropbox) move up and down past each other freely.
  // Home stays first. Keys: a group's id, or "x:" + the plugin's key.
  const extraKeys = [...myOfficeApps.map((a) => `office:${a.id}`), ...myGames.map((a) => `game:${a.id}`), ...myKits.map((d) => `kit:${d.id}`), ...myWebs.map((a) => `web:${a.id}`), ...myNotesApps.map((p) => `notes:${p.id}`),
    ...mySheetsApps.map((a) => `sheets:${a.id}`), ...(drivePlugin ? ["drive"] : []), ...(dropPlugin ? ["drop"] : []), ...myTables.map((t) => `table:${t.id}`)];
  const oldAppsOrder: string[] = Array.isArray((workspace as any).myAppsOrder) ? (workspace as any).myAppsOrder : [];
  const extraRank = (k: string) => { const i = oldAppsOrder.indexOf(k); return i < 0 ? 1000 + extraKeys.indexOf(k) : i; };
  const naturalMenu = [...coreMenu, ...installedMenu].map((m) => m.id as string).filter((g) => g !== "home" && g !== "arise" && g !== "admin")
    .concat([...extraKeys].sort((a, b) => extraRank(a) - extraRank(b)).map((k) => `x:${k}`));
  const menuOrder = orderMenu(naturalMenu, (workspace as any).menuOrder);
  // Folders hold built-in apps only, as before (a saved folder that mixed in a Plugin Store app keeps it outside).
  // Plus Games, holding every added game (shared/arcade/hubArcade.ts withGamesFolder).
  const menuFolders = withGamesFolder(layout.folders.map((f) => ({ ...f, items: f.items.filter((id) => coreMenu.some((m) => m.id === id)) }))
    .filter((f, i) => f.items.length > 0 || layout.folders[i].items.length === 0), myGames.map((a) => `x:game:${a.id}`));
  const folderOf = (key: string) => menuFolders.find((f) => f.items.includes(key))?.id;
  /** Saves a new menu order, and keeps the older orders (the app drawer's groupOrder, myAppsOrder) matching it. */
  const saveMenu = (next: string[]) => setWorkspace((prev) => {
    const groups = next.filter((k) => !k.startsWith("x:"));
    const restGroups = cleanGroupOrder(prev.groupOrder).filter((g) => !groups.includes(g));
    return { ...prev, menuOrder: saveMenuOrder(next, (prev as any).menuOrder), groupOrder: [...groups, ...restGroups],
      myAppsOrder: next.filter((k) => k.startsWith("x:")).map((k) => k.slice(2)) } as typeof prev;
  });
  const canMove = (key: string, dir: -1 | 1) => moveInMenu(menuOrder, key, dir, folderOf) !== null;
  const moveMenuBy = (key: string, dir: -1 | 1) => { const next = moveInMenu(menuOrder, key, dir, folderOf); if (next) saveMenu(next); };
  const moveMenuTo = (key: string, before: string | null) => saveMenu(dropInMenu(menuOrder, key, before));
  /** Adds or removes a Plugin Store app: used by the gallery and by the menu's "Remove app". */
  // Arise Intelligence opened from the tab bar, the menu, the iPhone widget or Siri while WorkHub doesn't have it yet:
  // it's added (the same as from the Plugin Store, free plan's limit included), then it opens.
  aiAdd.current = () => { if (aiOff) { hubToast(AI_OFF_MESSAGE); return; } if (!(workspace as any).aiChat) { const p = PLUGINS.find((x) => x.id === "work-assistant"); if (p) toggleWorkPlugin(p, true); } };
  // One "added" message (Dec 23, 2026: the owner saw two): in the Plugin Store, the store says it (and only once the
  // plugin really is in); from anywhere else (Ari, a pack, a link), the hub does.
  const sayAdded = (msg: string) => { if (!store) toasts.show(msg, []); };
  const toggleWorkPlugin = (p: Plugin, on: boolean) => {
          // Free has room for 3 App Store apps (across both hubs): a 4th opens the upgrade box instead.
          if (on && countsAsApp("work", p) && appsFull(todoPlan, "work", appsIn("work", workspace))) { openUpgrade("apps", p); return; }
          // The Widgets board is a part of Home: adding it shows that part, removing it hides it again.
          setWorkspace((prev) => (p.target.kind === "brief" ? { ...prev, briefOff: !on }
            : p.target.kind === "tips" ? { ...prev, tipsOff: !on }
            : (p.target.kind === "sheetsApp" || p.target.kind === "officeApp") ? { ...prev, sheetsInstalled: setWorkSheetsApp((prev as any).sheetsInstalled, p, on) }
            : p.target.kind === "driveApp" ? { ...prev, driveInstalled: on }
            : p.target.kind === "dropApp" ? { ...prev, dropInstalled: on }
            : p.target.kind === "widget" ? { ...prev, widgetsOn: on, layout: showSection(cleanLayout(prev.layout), "widgets", on) } : p.target.kind === "assistant" ? { ...prev, aiChat: on }
            : p.target.kind === "webPlugin" ? { ...prev, webInstalled: on ? [...new Set([...(((prev as any).webInstalled as string[] | undefined) ?? []), (p.target as { id: string }).id])] : (((prev as any).webInstalled as string[] | undefined) ?? []).filter((k) => k !== (p.target as { id: string }).id) }
            : p.target.kind === "kit"
            ? { ...prev, kitInstalled: setWorkKit((prev as any).kitInstalled, p, on) } : p.target.kind === "notesApp"
            ? { ...prev, notesInstalled: setWorkNotesApp((prev as any).notesInstalled, p, on) }
            : on ? { ...prev, visibleTabs: setWorkPlugin(prev.visibleTabs, p, on) }
            // Removing a page: the same as the menu's Remove (an admin's menu then keeps to their choices).
            : (() => {
                const vt = setWorkPlugin(prev.visibleTabs, p, false);
                const changed = Object.fromEntries(Object.entries(vt).filter(([t, v]) => v !== prev.visibleTabs[t as HubTab]));
                return pickTabs(prev, { ...changed, ...(p.target.kind === "tab" ? { [p.target.tab]: false } : {}) });
              })()));
          if (p.target.kind === "assistant" && on) sayAdded("AI assistant added. Tap the ✦ button at the bottom right to chat.");
          if (p.target.kind === "widget" && on) sayAdded("Widgets added to Home. Tap Add widget to pick your first one.");
          if (p.target.kind === "kit") { if (on) sayAdded(`${p.name} added. Find it in your menu.`); else if (kitOpen === p.target.id) setKitOpen(null); }
          if (p.target.kind === "notesApp" && on) sayAdded(`${p.name} added. Find it in your menu.`);
          if (p.target.kind === "webPlugin") { if (on) sayAdded(`${p.name} added. Find it in your menu.`); else if (kitOpen === `web:${p.target.id}`) setKitOpen(null); }
          if (p.target.kind === "sheetsApp" || p.target.kind === "officeApp" || p.target.kind === "driveApp" || p.target.kind === "dropApp") {
            // Adding never leaves the Plugin Store (Dec 13, 2026): it only opens when you tap Open, so you can keep adding.
            if (on) sayAdded(`${p.name} added. Find it in your menu.`); else closeApps();
          }
        };
  /** "Remove app" on a My plugins item that isn't a menu group (Notes, Sheets and Office apps, Drive, Dropbox), with Undo. */
  const removeWorkApp = (p: Plugin) => {
    toggleWorkPlugin(p, false);
    toasts.show(`${p.name} removed. Add it back any time from the Plugin Store.`, [{ label: "Undo", run: () => toggleWorkPlugin(p, true) }]);
  };
  /** A template table out of the menu (it goes with its rows), with Undo. */
  const removeWorkTable = (t: { id: string; name: string }) => {
    const before = (workspace as any).tables;
    setWorkspace((prev) => ({ ...prev, tables: cleanTables((prev as any).tables).filter((x) => x.id !== t.id) } as Workspace));
    if (kitOpen === `tables:${t.id}`) setKitOpen(null);
    toasts.show(`${t.name} removed.`, [{ label: "Undo", run: () => setWorkspace((prev) => ({ ...prev, tables: before } as Workspace)) }]);
  };
  /** A plugin by Arise out of the menu, with Undo. */
  const removeWorkWeb = (a: { id: string; name: string }) => {
    const before: string[] = webIds;
    setWorkspace((prev) => ({ ...prev, webInstalled: (((prev as any).webInstalled as string[] | undefined) ?? []).filter((k) => k !== a.id) } as typeof prev));
    if (kitOpen === `web:${a.id}`) setKitOpen(null);
    toasts.show(`${a.name} removed. Add it back any time from the Plugin Store.`, [{ label: "Undo", run: () => setWorkspace((prev) => ({ ...prev, webInstalled: before } as typeof prev)) }]);
  };
  /** A kit out of the menu, with Undo. */
  const removeWorkKit = (d: { id: string; name: string }) => {
    const before: string[] | undefined = (workspace as any).kitInstalled;
    setWorkspace((prev) => ({ ...prev, kitInstalled: ((prev as any).kitInstalled as string[] | undefined ?? []).filter((k) => k !== d.id) } as typeof prev));
    if (kitOpen === d.id) setKitOpen(null);
    toasts.show(`${d.name} removed. Add it back any time from the Plugin Store.`, [{ label: "Undo", run: () => setWorkspace((prev) => ({ ...prev, kitInstalled: before ?? [] } as typeof prev)) }]);
  };
  /** Hide (a built-in app) or remove (an app from the Plugin Store) one app of the menu, with Undo. */
  const dropGroup = (item: (typeof menu)[number], removing: boolean) => {
    const before = { visibleTabs: workspace.visibleTabs, adminPicksTabs: (workspace as any).adminPicksTabs };
    setWorkspace((prev) => pickTabs(prev, Object.fromEntries(item.tabs.map((t) => [t, false]))));
    if (group.id === item.id) setTab("overview");
    const name = groupLabel(item.id, visible);
    toasts.show(removing ? `${name} removed. Add it back any time from the Plugin Store.` : `${name} hidden. Show it again in Customize.`,
      [{ label: "Undo", run: () => setWorkspace((prev) => ({ ...prev, ...before } as Workspace)) }]);
  };
  const hiddenLearning: string[] = Array.isArray((workspace as any).hiddenLearning) ? (workspace as any).hiddenLearning : [];
  const setLearningHidden = (id: string, hide: boolean) => setWorkspace((prev) => {
    const cur: string[] = Array.isArray((prev as any).hiddenLearning) ? (prev as any).hiddenLearning : [];
    return { ...prev, hiddenLearning: hide ? [...new Set([...cur, id])] : cur.filter((x) => x !== id) } as typeof prev;
  });
  // Search everything in the Hub (header button, Ctrl/⌘ K or "/") and the Daily Brief app.
  const goTab = (t: HubTab) => { setTab(t); closeApps(); };
  // Opening a linked thing (components/teacher-hub/HubLinks.tsx): each kind goes where it lives.
  const openLink = (l: HubLink) => {
    if (l.kind === "file") {
      const f = cleanDriveFiles((workspace as any).drive).find((x) => x.id === l.id);
      if (!f || !token) { toasts.show("That file isn't in Drive any more.", []); return; }
      // Opened straight away (before the link arrives) so the browser doesn't block the new tab.
      const win = window.open("about:blank", "_blank");
      fetch(`${API_BASE}/api/lifehub/drive/url`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ path: f.path }) })
        .then((r) => r.json()).then((j) => { if (j?.url) { if (win) win.location.href = j.url; else window.open(j.url, "_blank", "noopener"); } else { win?.close(); toasts.show("Couldn't open that file. Try again.", []); } })
        .catch(() => { win?.close(); toasts.show("Couldn't open that file. Try again.", []); });
      return;
    }
    if (l.kind === "task") { setHomeTask(l.id); return; }
    const studentByName = (name: string) => workspace.students.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (l.kind === "student" || l.kind === "quiz") {
      const sid = l.kind === "student" ? l.id : studentByName(goalQuizzes(workspace).find((q) => q.id === l.id)?.student || "")?.id;
      if (!sid) return;
      if (!isTabOn("caseload", visible, seeAll)) { setStoreOpenApp("work-caseload"); setStore(true); return; }
      setHomeTask(null); setProfileStudent(sid); goTab("caseload"); return;
    }
    if (l.kind === "note") { try { sessionStorage.setItem("arise-stay:work-note", JSON.stringify(l.id)); } catch { /* opens the board */ } setHomeTask(null); setNotesKey((k) => k + 1); goTab("notes"); return; }
    const tabFor: Partial<Record<HubLink["kind"], HubTab>> = { goal: "goals", meeting: "iep", lesson: "lessons" };
    const t = tabFor[l.kind];
    if (!t) return;
    if (l.kind === "goal") try { sessionStorage.setItem("arise-goal-focus", l.id); } catch { /* fine */ }
    if (l.kind === "meeting") try { sessionStorage.setItem("arise-meeting-focus", l.id); } catch { /* fine */ }
    setHomeTask(null);
    if (isTabOn(t, visible, seeAll)) goTab(t); else { setStoreOpenApp(`work-${t}`); setStore(true); }
  };
  // Where the Getting started page's buttons go (components/GettingStarted.tsx).
  const guideCanOpen = (t: string) => ["customize", "store", "search", "passcode", "notifications", "reader"].includes(t)
    || ((HUB_TABS as readonly string[]).includes(t) && t !== "start" && t !== "admin");
  const guideOpen = (t: string) => {
    if (t === "customize") setCustomize(true);
    else if (t === "store") setStore(true);
    else if (t === "search") setSearching(true);
    else if (t === "passcode") setLockSettings(true);
    else if (t === "notifications") setNotifyOpen(true);
    else if (t === "reader") openReaderOrPlan();
    else if (isTabOn(t as HubTab, visible, seeAll)) goTab(t as HubTab);
    // A screen they haven't added yet: its page in the App Store, ready to add.
    else { setStoreOpenApp(`work-${t}`); setStore(true); }
  };
  guideOpenNow.current = guideOpen;
  /** Everything the header's ⚡ shortcut can open (components/HeaderShortcut.tsx): each menu tab, Arise Reader, and installed apps. */
  const shortcutChoices = (): ShortcutChoice[] => [
    ...menu.flatMap((g): ShortcutChoice[] => g.id === "arise"
      ? [{ id: "group:arise", label: g.label, icon: GROUP_ICON[g.id], onClick: () => goGroup(g.id) }]
      : g.tabs.map((t) => ({ id: `tab:${t}`, label: g.tabs.length > 1 ? (SUB_LABELS[t] ?? t) : g.label, icon: tabIcon(t), onClick: () => goTab(t) }))),
    ...myWebs.map((a): ShortcutChoice => { const Icon = kitIcon(a.icon); return { id: `web:${a.id}`, label: a.name, icon: <Icon />, onClick: () => { closeApps(); openKit(`web:${a.id}`); } }; }),
    ...myKits.map((d): ShortcutChoice => { const Icon = kitIcon(d.icon); return { id: `kit:${d.id}`, label: d.name, icon: <Icon />, onClick: () => { closeApps(); openKit(d.id); } }; }),
    ...myNotesApps.map((p): ShortcutChoice => ({ id: `notes:${p.id}`, label: p.name, icon: <StickyNote />, onClick: () => { closeApps(); openNotesApp(p.id); } })),
  ];
  /** Opening a menu item. Arise Reader is a page of its own now (/reader), so that one item
   *  leaves the hub rather than switching tab; everything else behaves as it always did. */
  const goGroup = (id: HubGroupId) => {
    // Arise Reader is its own address, not a route inside this app, so this leaves for it.
    if (id === "arise") { openReaderOrPlan(); return; }
    setTab(openGroup(id, visible, lastInGroup, !!user.isAdmin));
    closeApps();
  };
  // The bell: what needs doing today, the answers to meeting polls, and the Reader's own notifications.
  const openAlert = (type: string) => {
    if (type.startsWith("work:")) {
      const where = type.slice(5);
      if (where === "polls") setPollsOpen(true); else setTab(where as HubTab);
      closeApps();
      return;
    }
    // A LifeHub app's notice (Accountability: a partner did something, or asked for something) opens it in LifeHub.
    if (type.startsWith("life:")) { navigate(`/lifehub?go=${encodeURIComponent(type.slice(5))}`); return; }
    // Anything else is the account's own (the Reader's approvals, quizzes, messages), or the admin's.
    if (user?.isAdmin) { try { sessionStorage.setItem("admin_notif", JSON.stringify({ type, id: 0 })); } catch { /* fine */ } navigate("/admin"); return; }
    if (readerNeedsPremium) { window.location.href = appHref("/billing"); return; }
    const reader: Record<string, ReaderTab> = { user: "readerApprovals", request: "readerApprovals", grade_change: "readerApprovals", unlisted: "readerApprovals", ai_quiz: "readerApprovals", review: "readerQuizzes", club: "readerGames", message: "readerStudents", eye_gaze: "readerStudents" };
    if (type === "ai_quiz") { try { sessionStorage.setItem("reader-sub-approvals", "quizzes"); } catch { /* fine */ } }
    if (type === "request") { try { sessionStorage.setItem("reader-sub-approvals", "books"); } catch { /* fine */ } }
    setTab(reader[type] ?? "reader");
    closeApps();
  };

  const searchEntries = ((): HubSearchEntry[] => {
    if (!searching) return [];
    const out: HubSearchEntry[] = [];
    const dateWord = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
    for (const g of menu) for (const t of groupTabs(g.id, visible, seeAll)) out.push({ id: `tab-${t}`, kind: "Section", icon: tabIcon(t), title: TAB_META.find((m) => m.id === t)?.label || t, sub: groupLabel(g.id, visible), open: () => goTab(t) });
    // Only when the Daily Brief app is added (App Store), so searching can't open something removed.
    if (tipsOn) out.push({ id: "tips", kind: "Section", title: "Arise Tips", sub: "A tip of the day and every tip", keywords: "tips help how to learn tricks", icon: <TipsBulb className="h-4 w-4" />, open: () => setTipsOpen(true) });
    if (!(workspace as any).briefOff) out.push({ id: "brief", kind: "Section", title: "Daily Brief", sub: "Today at a glance", keywords: "morning summary today brief", icon: <Sun className="h-4 w-4" />, open: () => setBriefOpen(true) });
    out.push({ id: "customize", kind: "Section", title: "Customize", sub: "Menu, folders and Home", keywords: "settings layout", icon: <Settings2 className="h-4 w-4" />, open: () => setCustomize(true) });
    out.push({ id: "notify", kind: "Section", title: "Notification settings", sub: "Morning summary, heads-ups and vacation mode", keywords: "notifications reminders alerts push phone bell vacation holiday break away out of office pause", icon: <Bell className="h-4 w-4" />, open: () => setNotifyOpen(true) });
    out.push({ id: "passcode", kind: "Section", title: "Passcode & locks", sub: "Lock screens and notes", keywords: "lock passcode password privacy hide secure settings", icon: <Lock className="h-4 w-4" />, open: () => setLockSettings(true) });
    out.push({ id: "store", kind: "Section", title: "Plugin Store", keywords: "add plugins apps store", icon: <ShoppingBag className="h-4 w-4" />, open: () => setStore(true) });
    // Installed apps are Apps too (not a separate "Plugins" group), with their icons and colours.
    for (const a of myWebs) { const Icon = kitIcon(a.icon); out.push({ id: `web-${a.id}`, kind: "App", title: a.name, sub: a.tagline, icon: <Icon />, color: a.color, open: () => { closeApps(); openKit(`web:${a.id}`); } }); }
    for (const d of myKits) { const Icon = kitIcon(d.icon); out.push({ id: `kit-${d.id}`, kind: "App", title: d.name, sub: d.tagline, icon: <Icon />, color: d.color, open: () => openKit(d.id) }); }
    for (const p of myNotesApps) out.push({ id: `notes-app-${p.id}`, kind: "App", title: p.name, icon: <StickyNote />, color: p.color, open: () => openNotesApp(p.id) });
    // Every other app in the menu too (Dec 13, 2026: "I clearly have Arise Docs but it doesn't exist in search"): Docs,
    // Slides, Sign and the other office apps, Sheets apps, tables, Drive and Drop.
    for (const a of myOfficeApps) { const inHub = a.target.kind === "officeApp" ? inHubOf(a.target.href) : "";
      out.push({ id: `office-${a.id}`, kind: "App", title: a.name, sub: a.tagline, icon: <OfficeAppIcon icon={a.icon} />, color: a.color,
        open: () => { if (inHub) { closeApps(); setKitOpen(inHub); } else if (a.target.kind === "officeApp") window.location.hash = a.target.href.replace(/^#/, ""); } }); }
    for (const a of myGames) { const inHub = a.target.kind === "officeApp" ? inHubOf(a.target.href) : "";
      out.push({ id: `game-${a.id}`, kind: "App", title: a.name, sub: a.tagline, icon: <GamesIcon />, color: a.color, open: () => { if (inHub) { closeApps(); setKitOpen(inHub); } } }); }
    for (const a of mySheetsApps) out.push({ id: `sheets-app-${a.id}`, kind: "App", title: a.name, sub: a.tagline, color: a.color, open: () => { closeApps(); setSheetsAppOpen(a.id); } });
    for (const t of myTables) out.push({ id: `table-${t.id}`, kind: "App", title: t.name, sub: "Table", color: (t as any).color, open: () => { closeApps(); setKitOpen(`tables:${t.id}`); } });
    if (drivePlugin) out.push({ id: "drive-app", kind: "App", title: drivePlugin.name, sub: drivePlugin.tagline, color: drivePlugin.color, open: () => { closeApps(); setDriveOpen(true); } });
    if (dropPlugin) out.push({ id: "drop-app", kind: "App", title: dropPlugin.name, sub: dropPlugin.tagline, color: dropPlugin.color, open: () => { closeApps(); setDropOpen(true); } });
    // Apps not added yet: under "In the Plugin Store", opening straight on that app's page.
    for (const p of pluginsFor("work", { teacher: user.role === "teacher" || !!user.isAdmin, arise: user.role === "teacher" || user.role === "parent" || !!user.isAdmin })) {
      if (!isAddable(p) || workInstalled(p, workspace.visibleTabs, (workspace as any).kitInstalled, !!(workspace as any).aiChat, !!(workspace as any).widgetsOn, (workspace as any).notesInstalled, !!(workspace as any).briefOff, (workspace as any).sheetsInstalled, !!(workspace as any).driveInstalled, !!(workspace as any).dropInstalled, !!(workspace as any).tipsOff)) continue;
      const Icon = STORE_ICONS[p.icon] ?? kitIcon(p.icon);
      out.push({ id: `store-${p.id}`, kind: STORE_KIND, title: p.name, sub: p.tagline, keywords: `${p.category} ${p.description}`.slice(0, 300), icon: <Icon />, color: p.color, open: () => { setStoreOpenApp(p.id); setStore(true); } });
    }
    for (const st of workspace.students) out.push({ id: st.id, kind: "Students", title: st.name, sub: [st.grade && `Grade ${st.grade}`, st.iepDate && `IEP ${dateWord(st.iepDate)}`].filter(Boolean).join(" · "), keywords: `${st.disability1 || ""} ${st.disability2 || ""}`, open: () => goTab("caseload") });
    for (const t of workspace.tasks) out.push({ id: t.id, kind: "To-dos", title: t.title, sub: [t.done ? "Done" : "", t.dueDate && `Due ${dateWord(t.dueDate)}${t.dueTime ? ` at ${clock12(t.dueTime)}` : ""}`].filter(Boolean).join(" · "), keywords: t.notes || "", open: () => goTab("tasks") });
    for (const m of workspace.meetings) out.push({ id: m.id, kind: "Meetings", title: `${m.type}: ${m.student}`, sub: [m.date && dateWord(m.date), m.room].filter(Boolean).join(" · "), keywords: m.notes, open: () => goTab("iep") });
    for (const e of workspace.events) out.push({ id: e.id, kind: "Calendar", title: e.title, sub: [dateWord(e.date), e.location].filter(Boolean).join(" · "), keywords: e.notes, open: () => goTab("calendar") });
    for (const n of workspace.notes) out.push({ id: n.id, kind: "Notes", title: n.locked ? n.title || "Locked note" : n.title || (n.body || "").slice(0, 60) || "Note", sub: [n.student, dateWord(n.date)].filter(Boolean).join(" · "), keywords: n.locked ? "" : n.body.slice(0, 400), open: () => goTab("notes") });
    for (const l of workspace.lessons) out.push({ id: l.id, kind: "Lessons", title: l.title, sub: [l.subject, l.group, dateWord(l.date)].filter(Boolean).join(" · "), keywords: `${l.objective} ${l.materials}`, open: () => goTab("lessons") });
    for (const g of workspace.goals) out.push({ id: g.id, kind: "Goals", title: `${g.student}: ${g.area}`, sub: g.text.slice(0, 90), keywords: g.text, open: () => goTab("goals") });
    for (const em of workspace.emails) out.push({ id: em.id, kind: "Email", title: em.subject || "(no subject)", sub: em.from, keywords: em.body.slice(0, 300), open: () => goTab("email") });
    return out;
  })();
  const group = groupOf(tab);
  // Dragging (or the ⋯ menu's Move up / Move down, or the arrows on hover) reorders the menu: one list,
  // so an app moves past any other app you can see (moveMenuBy / moveMenuTo above). Home never moves.
  const subTabs = groupTabs(group.id, visible, seeAll);

  // Passcode lock (components/lock/PrivacyLock.tsx): the screens that can be locked.
  const lockableApps = menu.flatMap((g) => groupTabs(g.id, visible, seeAll)).filter((t) => t !== "overview" && t !== "admin").map((t) => ({ id: t, label: TAB_META.find((m) => m.id === t)?.label || t }));
  // The ⋯ menu and the tab bar's You sheet: notifications and every setting, the same as LifeHub's.
  const moreGroups = hubMoreGroups({
    openNotifications: openNotificationBell, notificationSettings: () => setNotifyOpen(true),
    customize: () => setCustomize(true), night, toggleNight, lock: () => setLockSettings(true),
    gallery: () => setStore(true), privacy: () => setPrivacy(true), signOut: () => void signOut(),
    connections: () => { setStoreOpenApp("@connections"); setStore(true); },
    googleApple: () => setLinksOpen(true),
    // The admin console is on the website only, never in the iPhone app.
    extra: user.isAdmin && !isNativeApp() ? [{ id: "admin", label: "To-Do admin", icon: <ShieldCheck />, onClick: () => { window.location.hash = "/todo-admin"; } }] : [],
  });
  const osReady = osOn && canUseHub && loaded && !loadError && !needsPlan;
  const osTab: OsScreen | null = tab === "overview" ? "home" : tab === "tasks" || tab === "calendar" || tab === "notes" ? tab : null;
  const osCore = osReady && !!osTab && !kitOpen && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen;
  const osGo = (s: OsScreen) => { setStore(false); setAddMenu(false); goTab(s === "home" ? "overview" : s); };
  const osAdd = (title?: string) => { if (title) { setHomeQuick(title.slice(0, 200)); setHomeTask(NEW_TASK); } else setAddMenu((v) => !v); };
  const osApps = () => setApps(true);
  const osOff = (["tasks", "calendar", "notes"] as const).filter((t) => !isTabOn(t, visible, seeAll));
  workOffNow.current = osOff;
  teamChatOn.current = isTabOn("teamchat", visible, seeAll);
  const osFirst = (user.displayName || "").split(" ")[0];
  const osToday = TODAY();
  const osEvents = osCore ? calendarEvents(workspace, osToday, addDays(osToday, 34)) : [];
  const osDays = !osCore ? [] : Array.from({ length: 35 }, (_, n) => {
    const date = addDays(osToday, n), d = new Date(`${date}T12:00:00`);
    return { date, weekday: d.toLocaleDateString(undefined, { weekday: "short" }), day: String(d.getDate()), month: d.toLocaleDateString(undefined, { month: "short" }),
      items: [...osEvents.filter((e) => e.date === date).map((e) => ({ id: e.id, time: e.start, title: e.title })),
        ...workspace.meetings.filter((m) => !m.done && m.date === date).map((m) => ({ id: m.id, time: m.time ?? "", title: m.type || "Meeting" })),
        ...workspace.tasks.filter((t) => !t.done && !t.archived && t.dueDate === date).map((t) => ({ id: t.id, time: t.dueTime ?? "", title: t.title }))] };
  });
  const osLists = cleanTaskLists(workspace.taskLists);
  const osTasks = workspace.tasks.filter((t) => !t.archived).map((t) => { const list = osLists.find((l) => l.id === t.listId); return { id: t.id, title: t.title, done: t.done, due: t.dueDate, late: !t.done && !!t.dueDate && t.dueDate < osToday, dueLabel: t.dueDate ? new Date(`${t.dueDate}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "", listName: list?.name ?? "", color: list?.color ?? "", assignee: "", notes: t.notes ?? "" }; });
  // Notes about a student show only their title outside the Notes app, so nothing private sits on Home.
  const osNotes = [...workspace.notes].sort((a, b) => (b.date || "").localeCompare(a.date || "")).map((n) => ({ id: n.id, title: n.title || n.type || "Note", body: n.student ? "" : n.body, locked: n.locked, when: n.date }));
  const osShortcuts = [{ id: "classes", label: "Classes", onClick: () => setClassesOpen(true) }, ...(["caseload", "lessons", "iep", "goals"] as const).filter((t) => isTabOn(t, visible, seeAll)).map((t) => ({ id: t, label: TAB_META.find((m) => m.id === t)?.label || t, onClick: () => goTab(t) }))];
  // Vacation mode (shared/hubNotify.ts): the bell goes quiet too, not just the phone notifications.
  const workVacation = (() => { const v = cleanHubNotify(workspace.notify).vacation; return onVacation({ vacation: v }, osToday) ? (v.until ? `WorkHub notifications are paused through ${new Date(`${v.until}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}.` : "WorkHub notifications are paused until you turn vacation off.") : ""; })();
  // WorkHub's to-dos for plugins outside its own code, like Google (lib/hubTasksBridge.ts).
  const tasksBridge: HubTasksBridge = {
    hub: "work",
    tasks: workspace.tasks.filter((t) => !t.archived).map((t) => ({ id: t.id, title: t.title, done: t.done, dueDate: t.dueDate, dueTime: (t as any).dueTime, notes: t.notes, completedAt: t.done ? (t as any).lastDone || undefined : undefined })),
    add: (title, notes, due) => { const nid = id(); setWorkspace((p) => ({ ...p, tasks: [...p.tasks, { id: nid, title, notes, dueDate: due && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : "", recurring: "", done: false }] })); return nid; },
    toggle: (taskId) => { const t = workspace.tasks.find((x) => x.id === taskId); if (t) checkTask(t); },
    eventsBetween: (from, to) => expandEvents(workspace.events, from, to).sort((a, b) => `${a.date}${a.start || "99"}`.localeCompare(`${b.date}${b.start || "99"}`)).slice(0, 200).map((e) => ({ id: `${e.id}-${e.date}`, title: e.title, date: e.date, time: e.start || undefined })),
    attach: (taskId, file) => setWorkspace((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, notes: attachDoc(t.notes, file) } : t)) })),
    syncClassroom,
  };
  // The bell: in the header, or in the themed top bar beside the Work/Life switch.
  const bellFor = (triggerClassName: string, label?: string) => <NotificationBell label={label}
              extraItems={hubReady ? workAlerts(workspace, TODAY(), Date.now(), pollAnswers.unread, pollAnswers.replies.filter((r) => r.unread).map((r) => r.at).sort().pop() || "") : undefined}
              onNavigate={openAlert}
              onSettings={() => setNotifyOpen(true)}
              paused={workVacation ? { note: workVacation, onResume: () => setWorkspace((w) => ({ ...w, notify: { ...cleanHubNotify(w.notify), vacation: { on: false, until: "" } } })) } : undefined}
              triggerClassName={triggerClassName} />;
  const workBell = bellFor("relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-700 transition hover:bg-slate-50");
  // Every app in the drawer (and in the phone look's menu), in one list, so they can all be arranged.
  const workDrawerItems: DrawerItem[] = [
                      ...((user.role === "teacher" || !!user.isAdmin) ? LEARNING_APPS.map((a) => { const Icon = a.icon; const has = learningAccess[a.id]; return { id: `learning-${a.id}`, label: a.label, icon: <Icon />, background: `linear-gradient(135deg, ${a.color}, ${a.color}cc)`,
                        corner: !has ? <span className="absolute -right-1 -top-1 rounded-full bg-white px-1.5 text-[9px] font-bold shadow" style={{ color: a.color }}>Add</span> : undefined, onClick: () => openLearning(a.id, has) }; }) : []),
                      { id: "store", label: "Plugin Store", icon: <ShoppingBag />, background: "var(--hub-accent, #5b3be0)", fixed: true, onClick: () => setStore(true) },
                      ...menu.map((m) => ({ id: m.id, label: groupLabel(m.id, visible), icon: GROUP_ICON[m.id], active: group.id === m.id, fixed: m.id === "home",
                        corner: m.id === "arise" && readerNeedsPremium ? <span className="absolute -right-2 -top-1 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-bold text-violet-800 shadow">Add-on</span> : undefined, onClick: () => goGroup(m.id) })),
                      ...myWebs.map((a) => { const Icon = kitIcon(a.icon); return { id: `kit-web:${a.id}`, label: a.name, icon: <Icon />, background: a.color, onClick: () => { closeApps(); openKit(`web:${a.id}`); } }; }),
                      ...myKits.map((d) => { const Icon = kitIcon(d.icon); return { id: `kit-${d.id}`, label: d.name, icon: <Icon />, background: d.color, onClick: () => openKit(d.id) }; }),
                      ...(tipsOn ? [{ id: "arise-tips", label: "Arise Tips", icon: <TipsBulb />, background: "#6a55dc", onClick: () => setTipsOpen(true) }] : []),
                      ...myNotesApps.map((p) => ({ id: `notes-app-${p.id}`, label: p.name, icon: <StickyNote />, background: p.color, onClick: () => openNotesApp(p.id) })),
                      ...myTables.map((t) => ({ id: `kit-tables:${t.id}`, label: t.name, icon: <TemplateIcon name={t.icon} />, background: t.color, onClick: () => { closeApps(); setKitOpen(`tables:${t.id}`); } })),
                      ...mySheetsApps.map((a) => ({ id: `sheets-app-${a.id}`, label: a.name, icon: <Table />, background: a.color, onClick: () => { closeApps(); setSheetsAppOpen(a.id); } })),
                      ...myGames.map((a) => ({ id: `game-app-${a.id}`, label: a.name, icon: <GamesIcon />, background: a.color, onClick: () => { closeApps(); if (a.target.kind !== "officeApp") return; const inHub = inHubOf(a.target.href); if (inHub) setKitOpen(inHub); } })),
                      ...myOfficeApps.map((a) => ({ id: `office-app-${a.id}`, label: a.name, icon: <OfficeAppIcon icon={a.icon} />, background: a.color, onClick: () => { closeApps(); if (a.target.kind !== "officeApp") return; const inHub = inHubOf(a.target.href); if (inHub) setKitOpen(inHub); else window.location.hash = a.target.href; } })),
                      ...(drivePlugin ? [{ id: "drive-app", label: drivePlugin.name, icon: <FolderOpen />, background: drivePlugin.color, onClick: () => { closeApps(); setDriveOpen(true); } }] : []),
                      ...(dropPlugin ? [{ id: "drop-app", label: dropPlugin.name, icon: <QrCode />, background: dropPlugin.color, onClick: () => { closeApps(); setDropOpen(true); } }] : []),
                    ];
  // The phone look (shared/hubLayout.ts PhoneLook, Dec 3, 2026): the bottom bar's menus opened the way the computer's
  // menu style does on a phone, with the same items as the app drawer. Classic and the older themes keep the phone as it was.
  const phoneLook = tabBar && !osOn && !wideScreen ? phoneLookOf(layout.menuLook, night) : null;
  const drawerNow = arrangeDrawer(workDrawerItems, layout.drawerOrder ?? [], layout.drawerHidden ?? []);
  /** Taking a plugin out right in the phone menu (swipe its row left, or Edit; the menu asks first, Dec 26, 2026): the
   *  same as the computer menu's ×, with Undo. Built-in apps (Home, Tasks…), the Plugin Store and Arise Learning stay. */
  const workPhoneRemove = (id: string): { run: () => void; note?: string } | null => {
    const entry = menu.find((m) => m.id === id);
    if (entry) return isStoreGroup(entry) ? { run: () => dropGroup(entry, true) } : null;
    const closeIn = (p: Plugin) => { if (p.target.kind !== "officeApp") return; const inHub = inHubOf(p.target.href); if (inHub && kitOpen === inHub) setKitOpen(null); };
    const app = (p: Plugin | undefined, after?: (p: Plugin) => void) => p ? { run: () => { removeWorkApp(p); after?.(p); } } : null;
    if (id === "arise-tips") return app(PLUGINS.find((x) => x.hub === "work" && x.target.kind === "tips"), () => setTipsOpen(false));
    if (id.startsWith("notes-app-")) return app(myNotesApps.find((x) => `notes-app-${x.id}` === id));
    if (id.startsWith("sheets-app-")) return app(mySheetsApps.find((x) => `sheets-app-${x.id}` === id));
    if (id.startsWith("game-app-")) return app(myGames.find((x) => `game-app-${x.id}` === id), closeIn);
    if (id.startsWith("office-app-")) return app(myOfficeApps.find((x) => `office-app-${x.id}` === id), closeIn);
    if (id === "drive-app") return app(drivePlugin, () => setDriveOpen(false));
    if (id === "drop-app") return app(dropPlugin, () => setDropOpen(false));
    if (id.startsWith("kit-web:")) { const a = myWebs.find((x) => `kit-web:${x.id}` === id); return a ? { run: () => removeWorkWeb(a) } : null; }
    if (id.startsWith("kit-tables:")) { const t = myTables.find((x) => `kit-tables:${x.id}` === id); return t ? { note: "This deletes the table and everything in it.", run: () => removeWorkTable(t) } : null; }
    if (id.startsWith("kit-")) { const d = myKits.find((x) => `kit-${x.id}` === id); return d ? { run: () => removeWorkKit(d) } : null; }
    return null;
  };
  const phoneLookItems: PhoneMenuItem[] = [...drawerNow.filter((d) => d.id === "home"), ...sortByUse(drawerNow.filter((d) => d.id !== "home"), (d) => d.label, menuUse, layout.menuSort)]
    .map((d) => { const r = workPhoneRemove(d.id); return { id: d.id, label: d.label, icon: d.icon, active: !!d.active, badge: d.badge, color: typeof d.background === "string" && d.background.startsWith("#") ? d.background : undefined, onClick: d.onClick, ...(r ? { onRemove: r.run, removeNote: r.note } : {}) }; });
  // Spotlight (components/spotlight/): Home's dark band and Overview, and Tasks' dark header, as in LifeHub, on a phone
  // and on a computer (in the white panel beside the dark menu).
  const spotOn = phoneLook === "spotlight" || (quiet && layout.menuLook === "spotlight");
  const noAppOverW = !kitOpen && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !store;
  const spotHome = spotOn && tab === "overview" && layout.theme !== "feed" && noAppOverW;
  // Marquee (Dec 29, 2026): Home is the poster Home, as in LifeHub (components/marquee/MarqueeHome.tsx).
  const mqHome = (phoneLook === "marquee" || (quiet && layout.menuLook === "marquee")) && tab === "overview" && layout.theme !== "feed" && noAppOverW;
  const spotTasks = spotOn && tab === "tasks" && noAppOverW;
  return (
    <HubTasksContext.Provider value={tasksBridge}><PrivacyLockProvider lock={workspace.lock ?? null} setLock={(lock) => setWorkspace((p) => ({ ...p, lock }))} apps={lockableApps} settings={lockSettings} onSettings={setLockSettings}><HubLinkProvider workspace={workspace} openLink={openLink} token={token} addDriveFile={(f) => setWorkspace((w) => ({ ...w, drive: addDriveFile(cleanDriveFiles((w as any).drive), f) } as Workspace))} readDocument={(student) => {
      const sid = student ? workspace.students.find((x) => x.name === student)?.id : undefined;
      setAdding({ start: "file", preload: { text: student ? `These are ${student}'s documents (IEP, goal pages, progress reports). Pull out ${student}'s IEP goals with the baseline, target, unit and dates, any progress-monitoring or meeting dates as reminders or meetings, and anything else worth keeping.` : READ_DOC_ASK }, links: sid ? [{ kind: "student", id: sid }] : [] });
    }}><WidgetLinksProvider page={workLinks} open={() => openKit("link-page")}>
    <div ref={hubRootRef} data-phone-look={phoneLook ?? undefined} data-spot-top={phoneLook && (spotHome || spotTasks || (spotOn && store)) ? "" : undefined} data-phone-hub={phoneLook ? "work" : undefined} data-phone-night={phoneLook && night ? "" : undefined} data-quiet-page={quiet ? "" : undefined} data-quiet-look={quiet ? layout.menuLook ?? "quiet" : undefined} data-quiet-night={quiet && night ? "" : undefined} className={`${hubLook.look ? "" : "hub-paper hub-lifelook "}min-h-screen w-full max-w-full overflow-x-clip bg-slate-100 text-slate-950 ${night && !hubLook.look ? "hub-night" : ""} ${layout.theme && layout.theme !== "classic" ? `hub-theme-${layout.theme}` : ""} ${hubLook.className}`}
      style={{ ...hubLook.style, "--hub-accent": accent, "--hub-accent-deep": deepenAccent(accent) } as React.CSSProperties}>
      <UpgradeHost hub="work" free={{
        // Free's 3 here, for the "Make room" sheet: every plugin that counts (shared/todoPlan.ts), installed in WorkHub.
        mine: PLUGINS.filter((p) => p.hub === "work" && countsAsApp("work", p) && workInstalled(p, workspace.visibleTabs, (workspace as any).kitInstalled, !!(workspace as any).aiChat, !!(workspace as any).widgetsOn, (workspace as any).notesInstalled, !!(workspace as any).briefOff, (workspace as any).sheetsInstalled, !!(workspace as any).driveInstalled, !!(workspace as any).dropInstalled, !!(workspace as any).tipsOff)),
        here: appsIn("work", workspace), remove: (p) => toggleWorkPlugin(p, false),
        add: (id) => { const p = PLUGINS.find((x) => x.id === id); if (p) toggleWorkPlugin(p, true); } }} />
      <FeedbackHost hub={space?.name ?? "WorkHub"} />
      <AutomationsHost hub="work" lists={workspace.taskLists ?? []} set={(workspace as any).automations} onChange={(automations) => setWorkspace((prev) => ({ ...prev, automations }))} />
      {canUseHub && loaded && !loadError && !needsPlan && <AppWalkthrough userId={user.id} hub="work" space="work" arise={user.role === "teacher" || user.role === "parent"}
        place={store ? "store" : kitOpen ? (/^(fit|pro):/.test(kitOpen) ? kitOpen : `kit:${kitOpen}`) : tab === "overview" ? "home" : `tab:${tab}`}
        onGallery={() => setStore(true)} onCustomize={(t) => { setCustomizeTab(t); setCustomize(true); }} onNotificationSettings={() => setNotifyOpen(true)}
        onConnectCalendar={async () => {
          // Same as Calendar → Connect iPhone Calendar (teacher-hub/HubCalendar.tsx).
          const events = await readIphoneEvents();
          setWorkspace((prev) => { const had = prev.calendars.find((c) => isIphoneCalendar(c.url)); return replaceCalendarEvents(prev, { id: had?.id || id(), name: "iPhone Calendar", url: IPHONE_CALENDAR_URL, syncedAt: new Date().toISOString() }, events, id); });
          return events.length;
        }} />}
      {/* After the first-run walkthrough: the Todo Super App Unlimited pop-up, once (iPhone app only). The same one LifeHub shows. */}
      {canUseHub && loaded && !loadError && !needsPlan && <AllAccessPopup later userId={user.id} token={token} doneKey={`arise-walkthrough-v1:${user.id}`} intro={`Todo Super App is free with 3 plugins and 5 free tries of the AI. Todo Super App Unlimited unlocks all ${PLUGIN_COUNT_LABEL} plugins, Arise Intelligence and 50 GB of storage.`} />}
      {store && canUseHub && loaded && !loadError && !needsPlan && <PluginStore
        hub="work"
        onHome={() => { setStore(false); closeApps(); setTab("overview"); }}
        initialOpen={storeOpenApp && !storeOpenApp.startsWith("@") ? storeOpenApp : undefined} initialSection={storeOpenApp === "@connections" ? "connections" : storeOpenApp === "@arcade" ? "arcade" : storeOpenApp === "@templates" ? "templates" : storeOpenApp === "@market" ? "market" : undefined}
        night={night}
        accent={accent}
        teacher
        teacherApps={user.role === "teacher" || !!user.isAdmin}
        arise={user.role === "teacher" || user.role === "parent" || !!user.isAdmin}
        isInstalled={isInstalledHere}
        onToggle={toggleWorkPlugin}
        kit={{
          records: kitRecords,
          setRecords: setKitRecords,
          today: TODAY(),
          makeId: id,
        }}
        notesApp={{
          notes: notesAppRecords,
          setNotes: setNotesAppRecords,
          makeId: id,
        }}
        onOpen={openPlugin}
        onClose={() => { setStore(false); setStoreOpenApp(null); }}
        onUseTemplate={(t) => { const copy = tableFromTemplate(t); setWorkspace((p) => ({ ...p, tables: [copy, ...cleanTables((p as any).tables)] } as Workspace)); closeApps(); setKitOpen(`tables:${copy.id}`); setStore(false); toasts.show(`${t.name} added. It's yours to change.`, []); }}
      />}
      {/* Blends into the page (no white bar or line), and slides away as you scroll down on a phone. */}
      {!quiet && !phoneLook && <header className={`${osCore ? "los-ghost" : "sticky top-0 z-40"} bg-slate-100 py-1 transition-transform duration-300 ease-out motion-reduce:transition-none ${!osCore && workHeaderHidden ? "-translate-y-full lg:translate-y-0" : "translate-y-0"}`} data-duo-chrome="" data-header-hidden={!osCore && workHeaderHidden ? "true" : undefined}>
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-4 sm:py-3 md:px-6">
          <a href="#/workhub" onClick={(e) => { e.preventDefault(); setTab("overview"); }} className="flex min-w-0 items-center gap-2 rounded-xl" aria-label="WorkHub home" title="WorkHub home">
            <span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-xl shadow-[0_5px_14px_#6d5ce72b]"><HubMark tone="work" accent={space ? space.color : hubLooks.work?.color || undefined} className="h-full w-full" /></span>
            <span className="min-w-0 truncate whitespace-nowrap text-[12.5px] font-extrabold tracking-tight text-slate-700 sm:text-[15px]" data-testid="hub-name">{space?.name ?? "WorkHub"}</span>
          </a>
          {/* The same spacing as LifeHub's and FamilyHub's header, so the hub switch sits in the same spot in every hub. */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* The To-Do Admin (people, plans, payments) lives in WorkHub's header, not LifeHub's. */}
            {user.isAdmin && !isNativeApp() && <a href="#/todo-admin" aria-label="To-Do Admin" title="To-Do Admin" className="hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 text-sm font-bold text-violet-800 transition hover:bg-violet-100 duo:hidden" data-testid="todo-admin-link"><ShieldCheck className="h-4 w-4" /> <span className="hidden lg:inline">Admin</span></a>}
            <DuoHeaderButton onOpen={() => { setCustomizeTab("duo"); setCustomize(true); }} />
            <HubSwitch current={space ? `space:${space.id}` : "hub"} night={night} />
            {/* The ⚡ shortcut: on a phone only once one is set, so the name "WorkHub" fits in the header. */}
            <div className={layout.shortcut ? "contents" : "hidden sm:contents duo:hidden"}>
            {/* Not in the iPhone app: the app is the real thing, no Shortcut. */}{!isNativeApp() && <HeaderShortcut shortcut={layout.shortcut} choices={shortcutChoices()} say={(m) => toasts.show(m, [])}
              onChange={(next) => setWorkspace((p) => { const { shortcut: _old, ...rest } = p.layout ?? layout; return { ...p, layout: (next ? { ...rest, shortcut: next } : rest) as HubLayout }; })} />}
            </div>
            <HubSearchButton onOpen={() => setSearching(true)} />
            <span className="hidden sm:contents duo:hidden"><SaveBadge view={view} /></span>
            {!osCore && workBell}

            <LockButton className="hidden sm:inline-flex duo:hidden" />
            <FocusButton className="hidden lg:inline-flex duo:hidden" />
            <PluginStoreButton onClick={() => setStore(true)} testId="hub-store-top" className="hidden sm:inline-flex" />
            {/* On a phone with the tab bar, You holds this same menu, so the name has room (Dec 2, 2026). */}
            <div className={tabBar && !osOn ? "hidden md:contents" : "contents"}>
            <HubMoreMenu testId="hub-more" open={more} setOpen={setMore} groups={moreGroups}
              buttonClass="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
              status={view.kind === "retrying" || view.kind === "blocked" ? <span className="inline-flex items-center gap-2 font-semibold text-red-700"><AlertTriangle className="h-4 w-4 text-red-600" />Not saved</span>
                : view.kind === "waiting" || view.kind === "saving" ? <span className="inline-flex items-center gap-2"><Save className="h-4 w-4" />Saving…</span>
                : <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Saved</span>} />
            </div>
          </div>
        </div>
      </header>}
      {/* In one of your own hubs: which hub this is (and the hub it's inside), in its colour. */}

      <div data-duo-grid="" className={`mx-auto grid grid-cols-[minmax(0,1fr)] gap-3 py-3 transition-[padding] duration-200 sm:gap-4 sm:py-4 ${pagePad} ${deskGrid} ${deskSidebar ? "md:!gap-0 md:!px-0 md:!py-0" : "max-w-[1500px] md:px-6"}`}>
        {!menuOpen && !drawerMenu && <button type="button" onClick={() => setRail(true)} aria-label="Show menu" data-testid="hub-rail-show" data-duo-chrome=""
          className={`fixed z-30 inline-flex items-center justify-center border border-slate-200 bg-white text-slate-600 shadow-md md:hidden ${side === "top" ? "left-1/2 top-[65px] h-7 w-14 -translate-x-1/2 rounded-b-xl border-t-0" : side === "bottom" ? "bottom-0 left-1/2 h-7 w-14 -translate-x-1/2 rounded-t-xl border-b-0 pb-[env(safe-area-inset-bottom)]" : side === "right" ? "right-0 top-[77px] h-14 w-7 rounded-l-xl border-r-0" : "left-0 top-[77px] h-14 w-7 rounded-r-xl border-l-0"}`}>
          {side === "top" ? <ChevronDown className="h-5 w-5" /> : side === "bottom" ? <ChevronUp className="h-5 w-5" /> : side === "right" ? <RailHide className="h-5 w-5" /> : <RailShow className="h-5 w-5" />}</button>}
        {(drawerMenu || deskDrawer) && !apps && !osOn && (
          <button type="button" onClick={() => setApps(true)} aria-label="Open all sections" data-testid="hub-apps-open" data-duo-chrome=""
            onTouchStart={(e) => { appsSwipe.current = e.touches[0].clientY; }} onTouchMove={(e) => { if (appsSwipe.current !== null && appsSwipe.current - e.touches[0].clientY > 30) { appsSwipe.current = null; setApps(true); } }}
            className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-40 h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-slate-950 text-white shadow-xl transition active:scale-90 ${drawerMenu && !tabBar ? "inline-flex" : "hidden"} ${deskDrawer ? "md:inline-flex" : "md:hidden"}`}>
            <AppsIcon className="h-6 w-6" />
          </button>
        )}
        {(drawerMenu || deskDrawer) && (
          <div className={`fixed inset-0 z-[70] ${drawerMenu ? "" : "max-md:hidden"} ${deskDrawer ? "" : "md:hidden"} ${apps ? "" : "pointer-events-none"}`} aria-hidden={!apps}>
            <div className={`absolute inset-0 bg-slate-950/30 transition-opacity duration-200 ${apps ? "opacity-100" : "opacity-0"}`} onClick={() => setApps(false)} />
            <div role="dialog" aria-modal="true" aria-label="All sections" data-testid="hub-apps"
              className={`absolute inset-x-0 bottom-0 top-[max(2.5rem,var(--sat,env(safe-area-inset-top,0px)))] mx-auto flex max-w-3xl flex-col rounded-t-[2rem] md:top-16 bg-white shadow-2xl transition-transform duration-300 ease-out ${apps ? "translate-y-0" : "translate-y-full"}`}
              onTouchStart={(e) => { appsSwipe.current = e.touches[0].clientY; }}
              onTouchEnd={(e) => { const from = appsSwipe.current; appsSwipe.current = null; const list = document.getElementById("hub-apps-list"); if (from !== null && e.changedTouches[0].clientY - from > 90 && (!list || list.scrollTop <= 0)) setApps(false); }}>
              <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-slate-300" aria-hidden />
              {(() => {
                const hubSearching = appsQuery.trim().length > 0;
                const drawerFolders = withGamesFolder(layout.folders, myGames.map((a) => `game-app-${a.id}`));
                const hubOpenFolder: MenuFolder | null = !hubSearching && hubGridFolder ? drawerFolders.find((f) => f.id === hubGridFolder) ?? null : null;
                return (<>
                  <div className="flex items-center gap-2 px-4 pb-3 pt-3">
                    {hubOpenFolder && <button type="button" onClick={() => setHubGridFolder(null)} aria-label="Back to all sections" tabIndex={apps ? 0 : -1} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" data-testid="hub-apps-back"><ArrowLeft className="h-5 w-5" /></button>}
                    <label className="flex min-h-11 flex-1 items-center gap-2 rounded-2xl bg-slate-100 px-3">
                      <AppsSearch className="h-4 w-4 shrink-0 text-slate-500" />
                      <input value={appsQuery} onChange={(e) => setAppsQuery(e.target.value)} placeholder={hubOpenFolder ? `Search ${hubOpenFolder.name}` : "Search"} aria-label="Search sections" tabIndex={apps ? 0 : -1} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-500" />
                    </label>
                    <button type="button" onClick={() => setApps(false)} aria-label="Close" tabIndex={apps ? 0 : -1} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
                  </div>
                  {(() => {
                    // Every app in the drawer, in one list, so they can all be arranged: the learning apps, the Plugin Store,
                    // the hub's sections, then every app added from the App Store (components/family-hub/AppDrawerGrid.tsx).
                    const drawerItems = workDrawerItems;
                    return <AppDrawerGrid items={drawerItems} folders={drawerFolders} onFolders={(next) => setLayout({ ...layout, folders: withoutGamesFolder(next) })}
                      order={layout.drawerOrder} hidden={layout.drawerHidden} onArrange={(drawerOrder, drawerHidden) => setLayout({ ...layout, drawerOrder, drawerHidden })}
                      open={apps} onClose={() => setApps(false)} query={appsQuery} gridFolder={hubGridFolder} setGridFolder={setHubGridFolder}
                      prefix="hub" base="#020617" activeBg="#0f766e" listId="hub-apps-list" />;
                  })()}
                </>);
              })()}
            </div>
          </div>
        )}
        <aside data-tour="hub-menu" data-hub-side="" data-duo-chrome="" data-quiet-menu={quiet ? "work" : undefined} onScroll={keepMenuStill} onClickCapture={quiet && store ? (e) => { if (!(e.target as HTMLElement).closest?.("[data-testid=\"hub-menu-hide\"]")) setStore(false); } : undefined} className={`fixed z-30 min-w-0 transition-transform duration-200 ${asidePhone} border-slate-200 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))] md:sticky md:left-auto md:right-auto md:w-auto md:translate-x-0 md:translate-y-0 md:border-0 md:px-0 md:pt-0 md:inset-x-auto md:bottom-auto md:z-30 md:border-0 md:bg-transparent md:p-0 ${deskAside}`} aria-hidden={menuOpen ? undefined : true}>
          {quiet && <QuietMenuResizer />}
          <div className={`flex ${listPhone} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${deskList}`}>
            {canHide && <button type="button" onClick={() => setRail(false)} aria-label="Hide menu" className={`flex min-h-11 ${across ? "min-w-11 px-2" : "w-full"} shrink-0 flex-col items-center justify-center rounded-xl text-[10px] font-semibold text-slate-500 hover:bg-slate-100 md:hidden`} data-testid="hub-rail-hide">{side === "top" ? <ChevronUp className="h-5 w-5" /> : side === "bottom" ? <ChevronDown className="h-5 w-5" /> : side === "right" ? <RailShow className="h-5 w-5" /> : <RailHide className="h-5 w-5" />}Hide</button>}
            {!quiet && <div className={`hidden px-3 py-3 ${deskTop || deskCompact ? "" : "md:block"}`}>
              <p className="truncate text-sm font-semibold text-slate-900">{user.displayName}</p>
              <p className="truncate text-xs text-slate-500">@{user.username}</p>
            </div>}
            {quiet && <div className="quiet-top" data-testid="quiet-top">
              <div className="quiet-ws-row"><QuietHubTitle mark={(space?.name ?? "WorkHub").slice(0, 1).toUpperCase()} owner={`${(user.displayName || "").split(" ")[0]}’s `} name={space?.name ?? "WorkHub"}
                current={space ? `space:${space.id}` : "hub"} onHome={() => { closeApps(); setTab("overview"); }} />
              <HubMenuHide onHide={hubMenu.hide} /></div>
              <button type="button" onClick={() => setSearching(true)} className="quiet-row" data-testid="quiet-search"><Search className="h-4 w-4 shrink-0" />Search</button>
              <button type="button" onClick={() => openAi()} className="quiet-row" data-testid="quiet-ask-ai"><Sparkles className="h-4 w-4 shrink-0" />Ask AI</button>
              {!osCore && bellFor("quiet-row", "Notifications")}
          {/* The Plugin Store, pinned for good right under the Inbox (the owner, Dec 11, 2026). */}
          <button type="button" onClick={() => setStore(true)} className="quiet-row" data-testid="hub-quiet-store"><ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />Plugin Store</button>
              <div className="quiet-label quiet-spaces-label">Hubs</div>
              <HubSwitch current={space ? `space:${space.id}` : "hub"} list />
              <div className="quiet-label">{space?.name ?? "Work"}</div>
            </div>}
            {(() => {
              const navItem = (item: (typeof menu)[number], i: number, nested = false) => {
              const movable = item.id !== "home";
              return (
                <div
                  key={item.id}
                  draggable={movable}
                  onDragStart={movable ? (e) => { setDraggingGroup(item.id); e.dataTransfer.effectAllowed = "move"; } : undefined}
                  onDragEnd={movable ? () => setDraggingGroup(null) : undefined}
                  onDragOver={movable && draggingGroup && draggingGroup !== item.id ? (e) => e.preventDefault() : undefined}
                  onDrop={movable && draggingGroup && draggingGroup !== item.id ? (e) => { e.preventDefault(); moveMenuTo(draggingGroup, item.id); setDraggingGroup(null); } : undefined}
                  className={`group/navitem flex ${across ? "snap-start" : "w-full"} shrink-0 items-stretch ${deskTop ? "md:w-auto" : "md:w-full"} ${nested && !deskTop && !deskCompact ? "md:pl-4" : ""} gap-0.5 rounded-xl transition ${draggingGroup === item.id ? "opacity-40" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => { if (wasHeld()) return; goGroup(item.id); afterPick(); }}
                    {...(movable ? holdFor(`g:${item.id}`) : {})}
                    aria-current={group.id === item.id && !kitOpen ? "page" : undefined}
                    data-testid={`hub-menu-${item.id}`}
                    data-hub-nav
                    className={`flex min-h-[52px] min-w-0 flex-1 cursor-grab flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition active:cursor-grabbing md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${group.id === item.id && !kitOpen ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}
                  >
                    <MenuTile id={item.id}>{GROUP_ICON[item.id]}</MenuTile>
                    <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{groupLabel(item.id, visible)}</span>
                  </button>
                  {movable && <AppItemMenu name={groupLabel(item.id, visible)} open={itemMenu === `g:${item.id}`} setOpen={(o) => setItemMenu(o ? `g:${item.id}` : null)}
                    className={deskTop || deskCompact ? "md:hidden" : ""}
                    actions={[
                      { label: "Open", onPick: () => { goGroup(item.id); afterPick(); } },
                      // Pin from the ⋯ too, in every hub (Dec 11, 2026), so it's there wherever the star isn't.
                      { label: menuPins.includes(item.id) ? "Unpin" : "Pin to the top", onPick: () => toggleMenuPin(item.id) },
                      ...(canMove(item.id, -1) ? [{ label: "Move up", onPick: () => moveMenuBy(item.id, -1) }] : []),
                      ...(canMove(item.id, 1) ? [{ label: "Move down", onPick: () => moveMenuBy(item.id, 1) }] : []),
                      isStoreGroup(item) ? { label: "Remove app", danger: true, onPick: () => dropGroup(item, true) } : { label: "Hide from menu", onPick: () => dropGroup(item, false) },
                      { label: "Customize menu", onPick: () => setCustomize(true) },
                    ]} />}
                  {movable && isStoreGroup(item) && !deskTop && !deskCompact && <button type="button" onClick={() => dropGroup(item, true)} aria-label={`Remove ${groupLabel(item.id, visible)} from the menu`} title="Remove from the menu" data-testid={`hub-remove-${item.id}`}
                    className="hidden shrink-0 items-center justify-center self-center rounded-lg px-1.5 py-1 text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover/navitem:opacity-100 focus:opacity-100 md:flex"><X className="h-4 w-4" /></button>}
                  {movable && (
                    <span className={`hidden shrink-0 flex-col justify-center opacity-0 transition group-hover/navitem:opacity-100 focus-within:opacity-100 ${deskTop || deskCompact || nested ? "" : "md:flex"}`}>
                      <button type="button" onClick={() => moveMenuBy(item.id, -1)} disabled={!canMove(item.id, -1)} aria-label={`Move ${groupLabel(item.id, visible)} up`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"><ChevronUp className="h-3 w-3" /></button>
                      <button type="button" onClick={() => moveMenuBy(item.id, 1)} disabled={!canMove(item.id, 1)} aria-label={`Move ${groupLabel(item.id, visible)} down`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"><ChevronDown className="h-3 w-3" /></button>
                    </span>
                  )}
                </div>
              );
              };
              /** Arise Reader's own row: one sub-item, folder-style, for each of its tabs. */
              const subItem = (t: HubTab, nested: boolean) => (
                <div key={t} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"} ${nested && !deskTop && !deskCompact ? "md:pl-4" : ""}`}>
                  <button type="button" onClick={() => { setTab(t); closeApps(); afterPick(); }} aria-current={tab === t && !kitOpen ? "page" : undefined} data-testid={`hub-menu-${t}`} data-hub-nav
                    className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${tab === t && !kitOpen ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                    <MenuTile id={groupOf(t).id}>{tabIcon(t)}</MenuTile>
                    <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{SUB_LABELS[t] ?? TAB_META.find((m) => m.id === t)?.label ?? t}</span>
                  </button>
                </div>
              );
              /** One of the admin console's sections (depth 2) or one of Settings' parts (depth 3), nested under Admin console. Desktop only. */
              const adminItem = (s: { id: string; label: string; icon: LucideIcon }, depth: 2 | 3, on: boolean, pick: () => void, testId: string) => (
                <div key={testId} className={`hidden ${deskTop ? "md:w-auto" : "md:w-full"} shrink-0 md:flex ${deskTop || deskCompact ? "" : depth === 2 ? "md:pl-8" : "md:pl-12"}`}>
                  <button type="button" onClick={() => { pick(); closeApps(); afterPick(); }} aria-current={on ? "page" : undefined} title={s.label} data-testid={testId} data-hub-nav
                    className={`flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition ${deskCompact ? "justify-center" : "justify-start"} ${depth === 3 ? "text-[13px]" : ""} ${on ? "font-semibold" : "font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-950"}`}>
                    <s.icon className={`${depth === 3 ? "h-3.5 w-3.5" : "h-4 w-4"} shrink-0`} />
                    <span className={`truncate ${deskCompact ? "sr-only" : ""}`}>{s.label}</span>
                  </button>
                </div>
              );
              /** Arise Reader, at the top of Arise Learning. It is a page of its own now
               *  (/reader), so this leaves the hub rather than opening tabs inside it — there is
               *  nothing left to expand underneath, which is why the chevron is gone. */
              const readerBlock = (() => {
                  return <Fragment key="group-arise">
                    <div className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                      {/* Same style as the other Arise Learning programs (a colored icon tile). Pressing it
                          jumps straight to the Reader Overview, so a teacher always lands somewhere. */}
                      <button type="button" onClick={() => { afterPick(); openReaderOrPlan(); }} data-testid="hub-menu-arise" data-hub-nav
                        title={readerNeedsPremium ? "Arise Reader: add it from the Class plan" : "Open Arise Reader"}
                        className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2.5 md:px-3 md:py-1.5 md:text-left md:text-sm text-slate-700 hover:text-slate-950 md:hover:bg-slate-100`}>
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm" style={{ background: "linear-gradient(135deg, #6d28d9, #6d28d9cc)" }}>{GROUP_ICON.arise}</span>
                        <span className={`${MENU_LABEL} md:hidden`}>Reader</span>
                        {readerNeedsPremium && <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-800 md:hidden">Add-on</span>}
                        <span className={`hidden truncate md:inline ${deskCompact ? "md:sr-only" : ""}`}>Arise Reader</span>
                        {readerNeedsPremium && <span className={`hidden shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800 md:ml-auto ${deskCompact || deskTop ? "" : "md:inline"}`} data-testid="hub-reader-addon">Add-on</span>}
                      </button>
                    </div>
                  </Fragment>;
              })();
              // The admin console lives in Arise Reader now (its menu, for admins), not in WorkHub.
              const adminBlock = null;
              // Para Team (pages/ParaTeam.tsx): the teacher's shared space with their paras and 1:1s.
              // Everyone gets it: teachers make a team, paras (often free To-Do accounts) join one.
              // Para Team is in the Plugin Store now (it shows under My apps once added).
              const _paraBlock = <div key="para-team" className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { afterPick(); navigate("/para-team"); }} data-testid="hub-para-team" data-hub-nav title="Para Team: your paras and 1:1s, all in one place"
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold text-slate-700 transition hover:text-slate-950 md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2.5 md:px-3 md:py-1.5 md:text-left md:text-sm md:hover:bg-slate-100`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white shadow-sm"><HeartHandshake className="h-4 w-4" /></span>
                  <span className={`${MENU_LABEL} md:hidden`}>Para Team</span>
                  <span className={`hidden truncate md:inline ${deskCompact ? "md:sr-only" : ""}`}>Para Team</span>
                </button>
              </div>;
              // Arise Reader is off every hub's menu (the owner, Dec 6, 2026).
              const learningRows: { label: string; node: ReactNode }[] = []; void readerBlock;
              const learning = <Fragment key="learning">
                <div className={`hidden items-center gap-2 px-3 pb-1 pt-4 ${deskTop || deskCompact ? "" : "md:flex"}`} data-testid="hub-learning-heading">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Arise Learning</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-sky-300 via-amber-300 to-pink-300" aria-hidden />
                </div>
                {LEARNING_APPS.filter((a) => !hiddenLearning.includes(a.id)).map((a) => {
                  const has = learningAccess[a.id];
                  const row = (
                    <div key={`learn-${a.id}`} className={`group/navitem flex items-center ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                      <button type="button" onClick={() => { if (wasHeld()) return; afterPick(); openLearning(a.id, has); }} {...holdFor(`l:${a.id}`)} data-testid={`hub-learning-${a.id}`} data-hub-nav
                        title={has ? `Open ${a.label}` : `${a.label}: add it from your plan page`}
                        className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold text-slate-700 transition hover:text-slate-950 md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2.5 md:px-3 md:py-1.5 md:text-left md:text-sm md:hover:bg-slate-100`}>
                        <LearningIcon id={a.id} />
                        <span className={`${MENU_LABEL} md:hidden`}>{a.short}</span>
                        <span className={`hidden truncate md:inline ${deskCompact ? "md:sr-only" : ""}`}>{a.label}</span>
                        {!has && <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold md:ml-auto ${deskCompact || deskTop ? "" : "md:inline"}`} style={{ background: a.soft, color: a.color }}>Add-on</span>}
                      </button>
                      <AppItemMenu name={a.label} open={itemMenu === `l:${a.id}`} setOpen={(o) => setItemMenu(o ? `l:${a.id}` : null)} className={deskTop || deskCompact ? "md:hidden" : ""}
                        actions={[{ label: "Open", onPick: () => { afterPick(); openLearning(a.id, has); } }, { label: "Hide from menu", onPick: () => { setLearningHidden(a.id, true); toasts.show(`${a.label} hidden. Show it again in Customize.`, [{ label: "Undo", run: () => setLearningHidden(a.id, false) }]); } }]} />
                    </div>
                  );
                  learningRows.push({ label: a.label, node: row });
                  return row;
                })}
              </Fragment>;
              // Every plugin besides the menu groups (kits like IEP, Notes, Sheets and Office apps, Drive, Dropbox).
              const extras: { key: string; label: string; node: any; remove?: () => void }[] = [];
              myOfficeApps.forEach((a) => { const inHub = a.target.kind === "officeApp" ? inHubOf(a.target.href) : ""; const cls = `flex min-h-[52px] min-w-0 ${across ? "snap-start" : "w-full"} shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2 md:px-3 md:text-left md:text-sm ${inHub && kitOpen === inHub ? "bg-indigo-600 text-white md:bg-indigo-600" : "text-slate-600 hover:text-indigo-700 md:hover:bg-slate-100"}`; const inner = <><MenuTile id={a.id}><OfficeAppIcon icon={a.icon} className="h-4 w-4 shrink-0" /></MenuTile><span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{a.name}</span></>;
                extras.push({ key: `office:${a.id}`, label: a.name, remove: () => { removeWorkApp(a); if (inHub && kitOpen === inHub) setKitOpen(null); }, node: inHub
                  ? <button key={a.id} type="button" onClick={() => { closeApps(); setKitOpen(inHub); afterPick(); }} aria-current={kitOpen === inHub ? "page" : undefined} data-testid={`hub-office-app-${a.id}`} data-hub-nav title={a.name} className={cls}>{inner}</button>
                  : <a key={a.id} href={a.target.kind === "officeApp" ? a.target.href : "#/workhub"} data-testid={`hub-office-app-${a.id}`} data-hub-nav title={a.name} className={cls}>{inner}</a> }); });
              myGames.forEach((a) => { const inHub = a.target.kind === "officeApp" ? inHubOf(a.target.href) : ""; const on = !!inHub && kitOpen === inHub;
                extras.push({ key: `game:${a.id}`, label: a.name, remove: () => { removeWorkApp(a); if (on) setKitOpen(null); }, node: <button key={a.id} type="button" onClick={() => { closeApps(); if (inHub) setKitOpen(inHub); afterPick(); }} aria-current={on ? "page" : undefined} data-testid={`hub-game-${a.id}`} data-hub-nav title={a.name}
                  className={`flex min-h-[52px] min-w-0 ${across ? "snap-start" : "w-full"} shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2 md:px-3 md:text-left md:text-sm ${on ? "bg-indigo-600 text-white md:bg-indigo-600" : "text-slate-600 hover:text-indigo-700 md:hover:bg-slate-100"}`}>
                  <MenuTile id={a.id} color={a.color}><GamesIcon className="h-4 w-4 shrink-0" /></MenuTile><span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{a.name}</span>
                </button> }); });
              myTables.forEach((t) => { const on = kitOpen === `tables:${t.id}`; extras.push({ key: `table:${t.id}`, label: t.name, remove: () => removeWorkTable(t), node: (<div key={`table-${t.id}`} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { closeApps(); setKitOpen(`tables:${t.id}`); afterPick(); }} aria-current={on ? "page" : undefined} data-testid={`hub-table-${t.id}`} data-hub-nav title={t.name}
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${on ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: t.color }}><TemplateIcon name={t.icon} className="h-3.5 w-3.5" /></span>
                  <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{t.name}</span>
                </button>
              </div>) }); });
              myWebs.forEach((a) => { const Icon = kitIcon(a.icon); const on = kitOpen === `web:${a.id}`; extras.push({ key: `web:${a.id}`, label: a.name, remove: () => removeWorkWeb(a), node: (<div key={`web-${a.id}`} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                  <button type="button" onClick={() => { closeApps(); openKit(`web:${a.id}`); afterPick(); }} aria-current={on ? "page" : undefined} data-testid={`hub-web-${a.id}`} data-hub-nav
                    className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${on ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: a.color }}><Icon className="h-3.5 w-3.5" /></span>
                    <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{a.name}</span>
                  </button>
                </div>) }); });
              myKits.forEach((d) => { const Icon = kitIcon(d.icon); extras.push({ key: `kit:${d.id}`, label: d.name, remove: () => removeWorkKit(d), node: (<div key={`kit-${d.id}`} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                  <button type="button" onClick={() => { closeApps(); openKit(d.id); afterPick(); }} aria-current={kitOpen === d.id ? "page" : undefined} data-testid={`hub-kit-${d.id}`} data-hub-nav
                    className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${kitOpen === d.id ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: d.color }}><Icon className="h-3.5 w-3.5" /></span>
                    <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{d.name}</span>
                  </button>
                </div>) }); });
              myNotesApps.forEach((p) => extras.push({ key: `notes:${p.id}`, label: p.name, remove: () => removeWorkApp(p), node: (<div key={`notes-app-${p.id}`} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { closeApps(); openNotesApp(p.id); afterPick(); }} aria-current={notesAppOpen === p.id ? "page" : undefined} data-testid={`hub-notes-app-${p.id}`} data-hub-nav
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${notesAppOpen === p.id ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: p.color }}><StickyNote className="h-3.5 w-3.5" /></span>
                  <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{p.name}</span>
                </button>
              </div>) }));
              mySheetsApps.forEach((a) => extras.push({ key: `sheets:${a.id}`, label: a.name, remove: () => removeWorkApp(a), node: (<div key={`sheets-app-${a.id}`} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { closeApps(); setSheetsAppOpen(a.id); afterPick(); }} aria-current={sheetsAppOpen === a.id ? "page" : undefined} data-testid={`hub-sheets-app-${a.id}`} data-hub-nav
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${sheetsAppOpen === a.id ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: a.color }}><Table className="h-3.5 w-3.5" /></span>
                  <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{a.name}</span>
                </button>
              </div>) }));
              if (drivePlugin) extras.push({ key: "drive", label: drivePlugin.name, remove: () => removeWorkApp(drivePlugin), node: (<div key={"drive-app"} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { closeApps(); setDriveOpen(true); afterPick(); }} aria-current={driveOpen ? "page" : undefined} data-testid={"hub-drive-app"} data-hub-nav
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${driveOpen ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: drivePlugin.color }}><FolderOpen className="h-3.5 w-3.5" /></span>
                  <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{drivePlugin.name}</span>
                </button>
              </div>) });
              if (dropPlugin) extras.push({ key: "drop", label: dropPlugin.name, remove: () => removeWorkApp(dropPlugin), node: (<div key={"drop-app"} className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                <button type="button" onClick={() => { closeApps(); setDropOpen(true); afterPick(); }} aria-current={dropOpen ? "page" : undefined} data-testid={"hub-drop-app"} data-hub-nav
                  className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${dropOpen ? "" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: dropPlugin.color }}><QrCode className="h-3.5 w-3.5" /></span>
                  <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{dropPlugin.name}</span>
                </button>
              </div>) });
              const extraRow = (x: (typeof extras)[number]) => { const k = `x:${x.key}`; return <div key={x.key} className={`group/navitem relative flex items-center ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"} ${draggingGroup === k ? "opacity-40" : ""}`} {...holdFor(`x:${x.key}`)}
                draggable onDragStart={(e) => { setDraggingGroup(k); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDraggingGroup(null)}
                onDragOver={draggingGroup && draggingGroup !== k ? (e) => e.preventDefault() : undefined}
                onDrop={draggingGroup && draggingGroup !== k ? (e) => { e.preventDefault(); moveMenuTo(draggingGroup, k); setDraggingGroup(null); } : undefined}>
                <div className="min-w-0 flex-1" onClickCapture={(e) => { if (wasHeld()) { e.stopPropagation(); e.preventDefault(); } }}>{x.node}</div>
                <AppItemMenu name={x.label} open={itemMenu === `x:${x.key}`} setOpen={(o) => setItemMenu(o ? `x:${x.key}` : null)} className={deskTop || deskCompact ? "md:hidden" : ""}
                  actions={[{ label: menuPins.includes(k) ? "Unpin" : "Pin to the top", onPick: () => toggleMenuPin(k) }, ...(canMove(k, -1) ? [{ label: "Move up", onPick: () => moveMenuBy(k, -1) }] : []), ...(canMove(k, 1) ? [{ label: "Move down", onPick: () => moveMenuBy(k, 1) }] : []), ...(x.remove ? [{ label: "Remove app", danger: true, onPick: x.remove }] : []), { label: "Customize menu", onPick: () => setCustomize(true) }]} />
                {x.remove && !deskTop && !deskCompact && <button type="button" onClick={x.remove} aria-label={`Remove ${x.label} from the menu`} title="Remove from the menu" data-testid={`hub-remove-${x.key}`}
                  className="hidden shrink-0 items-center justify-center self-center rounded-lg px-1.5 py-1 text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover/navitem:opacity-100 focus:opacity-100 md:flex"><X className="h-4 w-4" /></button>}
                {!deskTop && !deskCompact && <span className="hidden shrink-0 flex-col justify-center opacity-0 transition group-hover/navitem:opacity-100 focus-within:opacity-100 md:flex">
                  <button type="button" onClick={() => moveMenuBy(k, -1)} disabled={!canMove(k, -1)} aria-label={`Move ${x.label} up`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"><ChevronUp className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => moveMenuBy(k, 1)} disabled={!canMove(k, 1)} aria-label={`Move ${x.label} down`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"><ChevronDown className="h-3.5 w-3.5" /></button>
                </span>}
              </div>; };
              const byId = new Map(menu.map((m) => [m.id as string, m]));
              const extraByKey = new Map(extras.map((x) => [`x:${x.key}`, x]));
              const home = byId.get("home");
              // The phone's Edit sheet (and press-and-hold): move apps up and down and remove them, like the app drawer.
              const railLabel = (k: string) => extraByKey.get(k)?.label ?? (byId.get(k) ? groupLabel(k as any, visible) : k);
              const railRemove = (k: string): (() => void) | null => { const x = extraByKey.get(k); if (x) return x.remove ?? null; const g = byId.get(k); return g ? () => dropGroup(g, isStoreGroup(g)) : null; };
              const railEditor = railEdit && createPortal(<div className="fixed inset-0 kb-sheet z-[490] flex items-end justify-center bg-slate-950/40 md:hidden" onClick={() => setRailEdit(false)}>
                <div role="dialog" aria-modal="true" aria-label="Edit the menu" data-testid="hub-rail-editor" onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
                  <div className="flex items-center gap-2 px-5 pb-2 pt-4"><h2 className="flex-1 text-lg font-extrabold text-slate-900">Edit the menu</h2>
                    <button type="button" onClick={() => setRailEdit(false)} className="min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Done</button></div>
                  <p className="px-5 pb-2 text-sm text-slate-500">Move apps up and down, or remove them. Hidden apps come back from Customize menu.</p>
                  <ul className="flex-1 overflow-y-auto overscroll-contain px-3">
                    {menuOrder.filter((k) => byId.has(k) || extraByKey.has(k)).map((k) => { const rm = railRemove(k); return <li key={k} className="flex min-h-14 items-center gap-2 rounded-2xl px-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{railLabel(k)}</span>
                      <button type="button" onClick={() => moveMenuBy(k, -1)} disabled={!canMove(k, -1)} aria-label={`Move ${railLabel(k)} up`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ChevronUp className="h-5 w-5" /></button>
                      <button type="button" onClick={() => moveMenuBy(k, 1)} disabled={!canMove(k, 1)} aria-label={`Move ${railLabel(k)} down`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ChevronDown className="h-5 w-5" /></button>
                      {rm && <button type="button" onClick={rm} aria-label={`Remove ${railLabel(k)} from the menu`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50"><X className="h-4 w-4" /></button>}
                    </li>; })}
                  </ul>
                  <button type="button" onClick={() => { setRailEdit(false); setCustomize(true); }} className="mx-5 mt-2 min-h-11 rounded-xl bg-slate-100 text-sm font-semibold text-slate-800">Customize menu</button>
                </div>
              </div>, document.body);
              // The quiet side menu (design #19): Home, then every plugin A–Z, folders opened out, Arise Learning among them.
              if (quiet) {
                const rows: { label: string; node: ReactNode; id?: string; on?: boolean }[] = [];
                if (user.role === "teacher" || user.isAdmin) { void learning; rows.push(...learningRows); }
                foldMenu(menuOrder.map((id) => ({ id })), menuFolders).forEach((entry) => {
                  const ids = entry.kind === "item" ? [entry.item.id] : entry.items.map((x) => x.id);
                  ids.forEach((mid) => {
                    const x = extraByKey.get(mid);
                    if (x) { rows.push({ id: mid, label: x.label, node: extraRow(x) }); return; }
                    const g = byId.get(mid);
                    if (g && g.id !== "home") rows.push({ id: g.id, label: groupLabel(g.id, visible), node: navItem(g, menu.indexOf(g)), on: g.id === group.id && !kitOpen });
                  });
                });
                rows.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
                // Tasks, Calendar and Notes in their own section under Home, always open (Dec 12, 2026).
                const { essentials, rest } = splitMenuEssentials(rows, (r) => r.id ?? "");
                return <>
                  {home && navItem(home, menu.indexOf(home))}
                  {essentials.length > 0 && <>
                    <div className="quiet-group plm-pinned-head" data-testid="quiet-essentials">Essentials</div>
                    {essentials.map((r) => <div key={`ess-${r.id}`} className="quiet-pinrow" onClickCapture={() => noteMenuOpen(useHub, r.label)}>{r.node}<PinStar on={menuPins.includes(r.id ?? r.label)} label={r.label} onToggle={() => toggleMenuPin(r.id ?? r.label)} /></div>)}
                  </>}
                  {/* Pinned: starred plugins on top, 20 at most; then the plugins in groups, each folded under its
                      name (shared/menuGroups.ts, Dec 7, 2026). */}
                  {(() => { const pinned = menuPins.map((id) => rows.find((r) => (r.id ?? r.label) === id)).filter((r): r is (typeof rows)[number] => !!r); return pinned.length > 0 && <>
                    <div className="quiet-group plm-pinned-head" data-testid="quiet-pinned">Pinned</div>
                    {pinned.map((r) => <div key={`pin-${r.id ?? r.label}`} className="quiet-pinrow" onClickCapture={() => noteMenuOpen(useHub, r.label)}>{r.node}<PinStar on label={r.label} onToggle={() => toggleMenuPin(r.id ?? r.label)} /></div>)}
                  </>; })()}
                  {groupMenu(sortByUse(rest, (r) => r.label, menuUse, layout.menuSort), (r) => r.id ?? r.label, (r) => r.label).map(({ group: name, items: inGroup }) => {
                    const on = menuGroupsOpen.has(name);
                    return <Fragment key={name}>
                      <button type="button" className="quiet-group" aria-expanded={on} onClick={() => toggleMenuGroup(name)} data-testid={`quiet-group-${name}`}>
                        <span className="truncate">{name}</span><span className="plm-group-count">{inGroup.length}</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ transform: on ? "rotate(90deg)" : undefined }}><path d="m9 6 6 6-6 6" /></svg>
                      </button>
                      {on && inGroup.map((r, i) => <div key={`az-${r.label}-${i}`} className="quiet-pinrow" onClickCapture={() => noteMenuOpen(useHub, r.label)}>{r.node}<PinStar on={menuPins.includes(r.id ?? r.label)} label={r.label} onToggle={() => toggleMenuPin(r.id ?? r.label)} /></div>)}
                    </Fragment>;
                  })}
                  {railEditor}
                </>;
              }
              // Home, then Arise Learning (teachers and admins; parents have it in LifeHub), then everything else in
              // one list, in the order you set: no line between built-in apps and plugins.
              // Classic menu on a computer: starred plugins in their own Pinned list on top too (Dec 13, 2026).
              const classicPins = !across && !deskTop && !deskCompact ? menuPins.filter((k) => k !== "home" && (extraByKey.has(k) || byId.has(k))) : [];
              return <>
                {home && <Fragment key="home-and-learning">{navItem(home, menu.indexOf(home))}{(user.role === "teacher" || user.isAdmin) && learning}{adminBlock}</Fragment>}
                {classicPins.length > 0 && <div key="classic-pinned" className="hidden w-full md:block" data-testid="classic-pinned">
                  <div className="classic-pinned-head">Pinned</div>
                  {classicPins.map((k) => { const x = extraByKey.get(k); const g = byId.get(k); const label = x ? x.label : g ? groupLabel(g.id, visible) : k;
                    return <div key={`cpin-${k}`} className="classic-pinrow">{x ? extraRow(x) : g ? navItem(g, menu.indexOf(g)) : null}<PinStar on label={label} onToggle={() => toggleMenuPin(k)} /></div>; })}
                  <div className="classic-pinned-head">All plugins</div>
                </div>}
                {foldMenu(menuOrder.map((id) => ({ id })), menuFolders)
                  .filter((entry) => entry.kind === "item" || entry.items.length > 0 || entry.folder.items.length === 0)
                  .map((entry) => {
                    if (entry.kind === "item") {
                      const x = extraByKey.get(entry.item.id);
                      if (x) return extraRow(x);
                      const g = byId.get(entry.item.id);
                      return g ? navItem(g, menu.indexOf(g)) : null;
                    }
                    const f = entry.folder, games = f.id === GAMES_FOLDER_ID;
                    const here = games ? !!kitOpen && myGames.some((a) => a.target.kind === "officeApp" && inHubOf(a.target.href) === kitOpen) : entry.items.some((x) => x.id === group.id) && !kitOpen;
                    const open = openFolders.includes(f.id) || here;
                    return <Fragment key={`folder-${f.id}`}>
                      <div className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${deskTop ? "md:w-auto" : "md:w-full"}`}>
                        <button type="button" onClick={() => setOpenFolders((x) => (x.includes(f.id) ? x.filter((y) => y !== f.id) : [...x, f.id]))} aria-expanded={open} data-testid={`hub-folder-${f.id}`} data-hub-nav
                          className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold transition md:min-h-11 md:flex-row ${deskCompact ? "md:justify-center" : "md:justify-start"} md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium ${here ? "text-slate-950" : "text-slate-500 hover:text-slate-950 md:hover:bg-slate-100"}`}>
                          {games ? <GamesIcon className="h-4 w-4" /> : <FolderIcon className="h-4 w-4" />}
                          <span className={`${MENU_LABEL} ${deskCompact ? "md:sr-only" : ""}`}>{f.name}</span>
                          <FolderChevron className={`hidden h-3.5 w-3.5 shrink-0 transition md:ml-auto ${deskCompact || deskTop ? "" : "md:block"} ${open ? "rotate-90" : ""}`} />
                        </button>
                      </div>
                      {open && entry.items.map((x) => { const e = extraByKey.get(x.id); if (e) return <div key={`in-${x.id}`} className={`${across ? "" : "w-full"} ${deskTop || deskCompact ? "" : "md:pl-4"}`}>{extraRow(e)}</div>;
                        const item = byId.get(x.id); return item ? navItem(item, menu.indexOf(item), true) : null; })}
                    </Fragment>;
                  })}
                <div className={`flex ${across ? "snap-start" : "w-full"} shrink-0 md:hidden`}>
                  <button type="button" onClick={() => setRailEdit(true)} aria-label="Edit the menu" data-testid="hub-rail-edit"
                    className="flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold text-slate-500 hover:bg-slate-100"><Pencil className="h-5 w-5" /><span className={MENU_LABEL}>Edit</span></button>
                </div>
                {railEditor}
              </>;
            })()}
            {quiet && <div className="quiet-label">Settings</div>}
            {quiet && user.isAdmin && !isNativeApp() && <a href="#/todo-admin" className="quiet-row" data-testid="quiet-admin"><ShieldCheck className="h-4 w-4 shrink-0" />Admin</a>}
            <div className={`flex ${across ? "snap-start" : "w-full"} shrink-0 ${quiet ? "" : "md:mt-2 md:border-t md:border-slate-100 md:pt-2"} md:w-full`}>
              <button type="button" onClick={() => { setStore(true); afterPick(); }} data-testid="hub-menu-app-store" data-hub-store
                className="flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[10px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 md:min-h-11 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2 md:text-left md:text-sm md:font-medium">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-black/5 [&_svg]:h-4 [&_svg]:w-4" style={{ backgroundColor: "var(--hub-accent, #5b3be0)" }}><ShoppingBag className="h-3.5 w-3.5" /></span>
                <span className={`${MENU_LABEL}`}>Plugin Store</span>
              </button>
            </div>
          </div>
        </aside>
        {(quiet || phoneLook === "side") && <HubMenuShow hidden={hubMenu.hidden} onShow={hubMenu.show} />}

        <main ref={contentRef} data-tour="hub-content" data-feel-pane="" className={`min-w-0 space-y-7 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)] sm:pb-[max(5rem,env(safe-area-inset-bottom))] sm:space-y-9 ${quiet ? "quiet-main" : deskSidebar ? "md:px-7 md:pt-6 lg:px-9 lg:pt-10 xl:px-12" : ""} ${(kitOpen && (kitDef(kitOpen) || kitOpen.startsWith("in:") || kitOpen.startsWith("tables"))) || (notesAppOpen && notesAppPlugin("work", notesAppOpen)) || sheetsAppOpen || driveOpen || dropOpen ? "[&>*:not([data-kit-view]):not(.plm-side)]:hidden" : ""}`}>
          {(phoneLook === "side" || (quiet && layout.menuLook === "side")) && <PhoneSideRail current={space ? `space:${space.id}` : "hub"} mark={layout.sideMark ?? "circle"} night={night} onHome={() => { setAddMenu(false); goGroup("home"); }} onHide={hubMenu.hide} />}
          {/* The hub line ("[W] Work ⌄") opens the hub menu in every look (the owner, Dec 7, 2026). */}
          {/* In the Original look Home's Edit button sits at the end of this line, not on a row of its own (Jan 1, 2027). */}
          {!osOn && !spotHome && !spotTasks && !mqHome && (!quiet && !phoneLook && tab === "overview"
            ? <div className="flex items-start gap-2"><PhoneRailStrip className="min-w-0 flex-1" current={space ? `space:${space.id}` : "hub"} /><span data-home-title-slot className="flex shrink-0 items-center pt-0.5" /></div>
            : <PhoneRailStrip current={space ? `space:${space.id}` : "hub"} />)}
          {quiet && tab === "overview" && <GetTodoApp className="mb-4" />}
          {/* On a computer the row with Settings, Sign out and the rest (the ⋯ menu) shows in every look, Marquee and Spotlight
              too (the owner, Dec 31, 2026: "on desktop the settings button isn't here along with the logout button … use the
              buttons that are on the lilac theme"). Those looks keep their own Home heading; on a phone they have You. */}
          {(quiet || (phoneLook && !spotHome && !spotTasks && !mqHome)) && <div className={`quiet-page-head${quiet ? "" : " plm-pagehead"}`} data-testid="quiet-page-head">
            {/* No "Work / Home" line (the owner, Dec 5, 2026): the row keeps only its buttons, on a computer. */}
            <div className="quiet-crumbs"><span className="flex-1" />
              <PluginStoreButton quiet onClick={() => setStore(true)} testId="hub-store-top" />
              <SaveBadge view={view} /><LockButton /><FocusButton />
              <HubMoreMenu testId="hub-more" open={more} setOpen={setMore} groups={moreGroups}
                buttonClass="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#6b6a66] transition hover:bg-[#ebebea]"
                status={view.kind === "retrying" || view.kind === "blocked" ? <span className="inline-flex items-center gap-2 font-semibold text-red-700"><AlertTriangle className="h-4 w-4 text-red-600" />Not saved</span>
                  : view.kind === "waiting" || view.kind === "saving" ? <span className="inline-flex items-center gap-2"><Save className="h-4 w-4" />Saving…</span>
                  : <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Saved</span>} />
            </div>
            {!spotHome && !spotTasks && !mqHome && tab === "overview" && !kitOpen && !store && <h2 className="quiet-title flex items-center gap-3"><span className="min-w-0 flex-1">Home</span><span data-home-title-slot /></h2>}
          </div>}
          {/* Fill with AI (the owner, Dec 5, 2026): on a plugin that can be filled, one button reads a paste, a photo or a
              file into that plugin's own list. It took the place of the hub-wide "Add with AI". */}
          {fillKind && !aiOff && tab !== "calendar" && !kitOpen && !store && <div className="flex justify-end" data-testid="fill-with-ai-row"><FillWithAiButton onClick={() => startAdding({ only: fillKind })} label={HUB_IMPORT[fillKind].label} /></div>}
          {/* Vacation mode (shared/hubNotify.ts): a quiet note while WorkHub's notifications are paused. */}
          {(() => { const v = cleanHubNotify(workspace.notify).vacation; const d = new Date(); const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            if (!v.on || (v.until && v.until < today)) return null;
            return <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-teal-50 px-4 py-3 text-sm text-teal-900 ring-1 ring-teal-100" data-testid="hub-vacation-banner">
              <Palmtree className="h-5 w-5 shrink-0 text-teal-600" aria-hidden />
              <span className="min-w-0 flex-1"><b>On vacation.</b> No WorkHub notifications{v.until ? ` through ${new Date(`${v.until}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}` : " until you turn it off"}.</span>
              <button type="button" onClick={() => setWorkspace((w) => ({ ...w, notify: { ...cleanHubNotify(w.notify), vacation: { on: false, until: "" } } }))} className="min-h-9 rounded-full bg-white px-3 font-semibold text-teal-700 ring-1 ring-teal-200">I'm back</button>
            </div>; })()}
          {kitOpen?.startsWith("in:") && (
            <div data-kit-view data-testid="hub-in-app-view">
              <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening…</p>}>
                {kitOpen === "in:notes"
                  ? <NotesInWork night={night} picked={(workspace as any).superPages?.arisenotes} savePicked={(ids) => setWorkspace((p) => ({ ...p, superPages: { ...((p as any).superPages ?? {}), arisenotes: ids } } as any))} />
                  // News, Today in history, What's trending and Dictionary (Dec 16, 2026), on WorkHub's own copy.
                  : isWorkRead(kitOpen.slice("in:pro:".length)) ? <WorkReadsApp id={kitOpen.slice("in:pro:".length) as WorkRead} workspace={workspace} setWorkspace={setWorkspace} say={(m) => toasts.show(m, [])} />
                  : <ProAppInHub id={kitOpen.slice("in:pro:".length)} onClose={closeApps} games={myGameIds} onMoreGames={() => { closeApps(); setStoreOpenApp("@arcade"); setStore(true); }} />}
              </Suspense>
            </div>
          )}
          {webOpen && <Suspense fallback={null}><MiniAppHost app={webOpen} token={token} onClose={() => setKitOpen(null)} /></Suspense>}
          {(kitOpen === "tables" || kitOpen?.startsWith("tables:")) && (
            <div data-kit-view data-testid="hub-tables-view">
              <HubTables hub="work" tables={(workspace as any).tables} setTables={(update) => setWorkspace((p) => ({ ...p, tables: update(cleanTables((p as any).tables)) } as Workspace))}
                openId={kitOpen.startsWith("tables:") ? kitOpen.slice(7) : null} setOpenId={(tid) => setKitOpen(tid ? `tables:${tid}` : null)} asApp />
            </div>
          )}
          {kitOpen && kitDef(kitOpen) && (
            <div data-kit-view className="space-y-3" data-testid="hub-kit-view">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setKitOpen(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><RailHide className="h-4 w-4" /> Back</button>
                <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag className="h-4 w-4" /> Plugin Store</button>
              </div>
              {kitOpen === "link-page"
                ? <LinkPageEditor page={workLinks} update={setWorkLinks} makeId={id} say={(m) => toasts.show(m, [])} where="work" />
                : <KitPlugin key={kitOpen} def={kitDef(kitOpen)!} records={kitRecords} setRecords={setKitRecords} today={TODAY()} makeId={id} say={(m) => toasts.show(m, [])} />}
            </div>
          )}
          {notesAppOpen && notesAppPlugin("work", notesAppOpen) && (
            <div data-kit-view className="space-y-3" data-testid="hub-notes-app-view">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setNotesAppOpen(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><RailHide className="h-4 w-4" /> Back</button>
                <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag className="h-4 w-4" /> Plugin Store</button>
              </div>
              <NotesKitApp key={notesAppOpen} name={notesAppPlugin("work", notesAppOpen)!.name} blurb={notesAppPlugin("work", notesAppOpen)!.description}
                notes={notesAppRecords[notesAppOpen] ?? []} setNotes={(update) => setNotesAppRecords(notesAppOpen, update)} makeId={id} say={(m) => toasts.show(m, [])} />
            </div>
          )}
          {sheetsAppOpen && (
            <div data-kit-view className="space-y-3" data-testid="hub-sheets-app-view">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={closeApps} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><RailHide className="h-4 w-4" /> Back</button>
                <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag className="h-4 w-4" /> Plugin Store</button>
              </div>
              <OfficeApp config={SHEETS} legacy={legacySheets(hubSheets, (sid) => setHubSheets((all) => all.filter((x) => x.id !== sid)))} say={(m) => toasts.show(m, [])} />
            </div>
          )}
          {driveOpen && (
            <div data-kit-view className="space-y-3" data-testid="hub-drive-app-view">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={closeApps} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><RailHide className="h-4 w-4" /> Back</button>
                <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag className="h-4 w-4" /> Plugin Store</button>
              </div>
              <DriveApp files={hubDrive} setFiles={setHubDrive} say={(m) => toasts.show(m, [])} token={token}
                onReadWithAI={(f, blob) => setAdding({ preload: { file: new File([blob], f.name, { type: f.contentType || blob.type }), text: READ_DOC_ASK }, links: [{ kind: "file", id: f.id }] })} />
            </div>
          )}
          {dropOpen && (
            <div data-kit-view className="space-y-3" data-testid="hub-drop-app-view">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={closeApps} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><RailHide className="h-4 w-4" /> Back</button>
                <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag className="h-4 w-4" /> Plugin Store</button>
              </div>
              <DropApp say={(m) => toasts.show(m, [])} token={token} />
            </div>
          )}
          {!spotHome && <HubTrialNote trial={trial} which="work" upgradeHref="#/billing" />}
          <HubSetupBanner token={token} isAdmin={!!user.isAdmin} />
          <PinBanners workspace={workspace} setWorkspace={setWorkspace} />
          <SizeNotice bytes={bytes} onDownload={() => downloadHubCopy(workspace)} />
          {added && (
            <div className="flex flex-col gap-2 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950 sm:flex-row sm:items-center sm:justify-between" role="status" data-testid="hub-added">
              <span>{added.words}</span>
              <span className="flex shrink-0 items-center gap-2">
                {added.tab && added.tab !== tab && (
                  <button type="button" onClick={() => { setTab(added.tab!); setAdded(null); }} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800">
                    Open {TAB_META.find((t) => t.id === added.tab)?.label}
                  </button>
                )}
                <button type="button" onClick={() => setAdded(null)} aria-label="Dismiss" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-teal-900 hover:bg-teal-100"><X className="h-4 w-4" /></button>
              </span>
            </div>
          )}
          {customize && <CustomizeSheet eyebrow="WorkHub" storageKey="work-customize-tab" initialTab={customizeTab} dark="#020617" testId="customize-layout"
            onClose={() => { setCustomize(false); setCustomizeTab(undefined); }}
            tabs={[
              { id: "look", label: "Look", icon: <Palette />, content: <>
                <CustomizeGroup title="Day or night" help="Night mode is easier on the eyes after dark. Automatic follows your phone or computer's own light or dark setting.">
                  <div role="radiogroup" aria-label="Day or night" className="flex flex-wrap gap-2" data-testid="night-mode-choice">
                    {([["day", "Day", <Sun key="d" className="h-4 w-4" />], ["night", "Night", <Moon key="n" className="h-4 w-4" />], ["auto", "Automatic", <SunMoon key="a" className="h-4 w-4" />]] as const).map(([value, label, icon]) => { const picked = autoNight ? value === "auto" : value === (night ? "night" : "day"); return <button key={label} type="button" role="radio" aria-checked={picked} onClick={() => { if (!picked) setNightMode(value); }} data-testid={`night-mode-${value}`}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${picked ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{icon}{label}</button>; })}
                  </div>
                </CustomizeGroup>
                <CustomizeGroup title="Accent colour" help="The one colour the Hub is tinted with: buttons, links, today's bar and anything chosen.">
                <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap items-center gap-2">
                  {HUB_ACCENTS.map((c) => (
                    <button key={c.hex} type="button" role="radio" aria-checked={accent === c.hex} aria-label={c.name} title={c.name}
                      onClick={() => setWorkspace((p) => ({ ...p, profile: { ...p.profile, accent: c.hex } }))}
                      data-testid={`hub-accent-${c.name.toLowerCase()}`}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border-2 ${accent === c.hex ? "border-slate-900" : "border-white ring-1 ring-slate-300"}`}
                      style={{ backgroundColor: c.hex }}>
                      {accent === c.hex && <Check className="h-4 w-4" style={{ color: textOn(c.hex) }} />}
                    </button>
                  ))}
                  <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">Any colour
                    <input type="color" value={accent} aria-label="Pick any accent colour" data-testid="hub-accent-any"
                      onChange={(e) => setWorkspace((p) => ({ ...p, profile: { ...p.profile, accent: e.target.value } }))}
                      className="h-11 w-14 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
                  </label>
                </div>
                </CustomizeGroup>
                <ThemePicker layout={layout} setLayout={setLayout} dark="#020617" />
              </> },
              { id: "tabs", label: "Tabs", icon: <ListChecks />, content: <CustomizeGroup title="Tabs" help="Hide anything you do not use. Hiding a tab does not delete its records. To reorder the menu, drag an item in it (or use its arrows on hover).">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {cleanGroupOrder(workspace.groupOrder).map((id) => HUB_GROUPS.find((g) => g.id === id)!)
                  .map((g) => ({ ...g, tabs: g.tabs.filter((t) => !isReaderTab(t) && t !== "admin") })).filter((g) => g.tabs.length)
                  .map((g) => {
                    return (
                      <div key={g.id} className="rounded-xl border border-slate-200 p-2" data-testid={`customize-${g.id}`}>
                        {g.tabs.length > 1 && <div className="flex items-center gap-2 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{GROUP_ICON[g.id]}{g.label}</div>}
                        {g.tabs.map((t) => (
                          <label key={t} className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-1 text-sm">
                            <span className="flex items-center gap-2">{g.tabs.length > 1 ? tabIcon(t) : GROUP_ICON[g.id]}{g.tabs.length > 1 ? SUB_LABELS[t] : g.label}</span>
                            <input
                              type="checkbox" className="h-5 w-5 shrink-0"
                              checked={isTabOn(t, workspace.visibleTabs, seeAll)}
                              onChange={(e) => setWorkspace((prev) => pickTabs(prev, { [t]: e.target.checked }))}
                            />
                          </label>
                        ))}
                      </div>
                    );
                  })}
              </div>
              </CustomizeGroup> },
              { id: "duo", label: "Split screen", icon: <Columns2 />, content: <DuoControls canWork onClose={() => { setCustomize(false); setCustomizeTab(undefined); }} dark="#020617" /> },
              { id: "layout", label: "Layout", icon: <PanelLeft />, content: <>
                <SameBothHubs testId="hub-same-both" />
                <CustomizeGroup title="Menu on your phone" help="Where it sits, and how it closes.">
                  <div role="radiogroup" aria-label="Where the menu sits" className="mb-3 flex flex-wrap gap-2">
                    {MENU_SIDES.map((o) => <button key={o.id} type="button" role="radio" aria-checked={layout.menuSide === o.id} onClick={() => { setLayout({ ...layout, menuSide: o.id }); setRail(true); }} data-testid={`menu-side-${o.id}`}
                      className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${layout.menuSide === o.id ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{o.label}</button>)}
                  </div>
                  {layout.menuSide === "tabs" ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600" data-testid="menu-tabs-help">A bar floats along the bottom of the screen: Home, Tasks, the + button to add anything, Plugins for every section, and You for your account and settings.</p>
                    : layout.menuSide === "drawer" ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">A round button at the bottom of the screen opens every section as app icons, with a search box. Swipe it up or tap it; swipe down or tap outside to close.</p> : <div role="radiogroup" aria-label="How the menu closes" className="grid grid-cols-1 gap-2">
                    {MENU_CLOSES.map((o) => <button key={o.id} type="button" role="radio" aria-checked={layout.menuClose === o.id} onClick={() => { setLayout({ ...layout, menuClose: o.id }); setRail(true); }} data-testid={`menu-close-${o.id}`}
                      className={`flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm ${layout.menuClose === o.id ? "border-slate-950 bg-slate-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
                      <span className={`mt-0.5 inline-flex h-4 w-4 shrink-0 rounded-full border-2 ${layout.menuClose === o.id ? "border-[5px] border-slate-950" : "border-slate-300"}`} aria-hidden />
                      <span><span className="block font-semibold text-slate-900">{o.label}</span><span className="block text-xs text-slate-500">{o.detail}</span></span>
                    </button>)}
                  </div>}
                </CustomizeGroup>
                <DeskSidePicker layout={layout} setLayout={setLayout} dark="#020617" />
                <FolderEditor layout={layout} setLayout={setLayout} makeId={id} items={menu.filter((m) => m.id !== "home").map((m) => ({ id: m.id, label: groupLabel(m.id, visible) }))} />
              </> },
              { id: "more", label: "Plan & data", icon: <Sparkles />, content: <>
                <PlanCard hub="work" hubApps={appsIn("work", workspace)} />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => { setStore(true); setCustomize(false); }} className="flex min-h-11 items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3 text-left text-sm text-slate-600 hover:bg-slate-50" data-testid="customize-plugin-store"><ShoppingBag className="h-5 w-5 shrink-0 text-slate-500" /><span><span className="block font-semibold text-slate-900">Browse the Plugin Store</span>Add plugins, tabs and connections.</span></button>
                  <button type="button" onClick={() => { setCustomize(false); window.dispatchEvent(new Event("arise:walkthrough")); }} className="flex min-h-11 items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 text-left text-sm font-semibold text-violet-900 hover:bg-violet-100" data-testid="hub-take-tour"><Sparkles className="h-4 w-4 shrink-0" /> Take the tour again</button>
                </div>
                <HubDataPanel workspace={workspace} bytes={bytes} token={token} onAdopt={sync.adopt} />
              </> },
            ]} />}

          {subTabs.length > 1 && group.id !== "iep" && (
            // On desktop the sidebar lists every Arise Reader sub-tab, and under Admin console
            // its sections and Settings' parts, so this dropdown would only repeat them there. It
            // earns its keep on phones, and on desktop only in the drawer layout, which has no
            // sidebar showing.
            <div ref={subRef} className={`relative ${deskDrawer ? "" : "md:hidden"}`} data-testid="hub-subtabs">
              <button type="button" onClick={() => setSubMenu((v) => !v)} aria-haspopup="menu" aria-expanded={subMenu} aria-label={`${group.label} categories`} data-testid="hub-subtabs-button"
                className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-left text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 sm:px-4">
                {tabIcon(tab)}
                <span className="min-w-0 flex-1 truncate">{tab === "admin" ? `Admin console · ${adminSectionLabel(adminSection)}${adminSection === "settings" ? ` · ${settingsSectionLabel(adminSettings)}` : ""}` : SUB_LABELS[tab] ?? group.label}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${subMenu ? "rotate-180" : ""}`} />
              </button>
              {subMenu && (
                <div role="menu" aria-label={group.label} data-testid="hub-subtabs-menu"
                  className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-40 max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {subTabs.filter((t) => t !== "admin").map((t) => (
                    <button key={t} type="button" role="menuitem" aria-current={tab === t ? "page" : undefined} onClick={() => { setTab(t); setSubMenu(false); }} data-testid={`hub-subtab-${t}`}
                      className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold transition ${tab === t ? "bg-slate-950 text-white" : "text-slate-700 hover:bg-slate-50"}`}>
                      {tabIcon(t)} {SUB_LABELS[t] ?? t}
                    </button>
                  ))}

                </div>
              )}
            </div>
          )}

          {!osCore && <LockedApp locked={tab !== "overview" && appLocked(workspace.lock, tab)} name={TAB_META.find((m) => m.id === tab)?.label || "This screen"}>
          {/* The Arise Feed theme: Home is the swipe feed of WorkHub's to-dos, notes and the rest. */}
          {/* The App Store app, on the website only (components/GetTodoApp.tsx; same card in LifeHub and FamilyHub). */}
          {tab === "overview" && !quiet && <GetTodoApp className="mb-4" />}
          {tab === "overview" && layout.theme === "feed" && (() => { const life = workToLife(workspace); return <AriseFeed family={life.family} today={TODAY()} makeId={id} say={(m) => toasts.show(m)}
            setFamily={(fn: any) => setWorkspace((p) => { const l = workToLife(p); return lifeToWork(p, { ...l, family: typeof fn === "function" ? fn(l.family) : fn }); })}
            token={token} lifeTasks={life.tasks as any} lists={life.lists} userName={(user.displayName || "").split(" ")[0]}
            onToggleTask={(tid) => { const was = workspace.tasks.find((t) => t.id === tid)?.done; haptic(was ? "light" : "success"); setWorkspace((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === tid ? { ...t, done: !t.done, ...(t.done ? {} : { doneAt: new Date().toISOString() }) } : t)) }))}}
            onMoveTask={(tid, due) => setWorkspace((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === tid ? { ...t, dueDate: due } : t)) }))}
            go={() => goTab("tasks")} onEditTheme={() => { setCustomizeTab("look"); setCustomize(true); }} />; })()}
          {tab === "overview" && layout.theme !== "feed" && (
            <>
              {(() => {
                // Home in the teacher's order. Press and hold (or Edit Home) to arrange it right here; Customize sets the same order.
                // Widened past Record<HomeSection, ...> below so a pinned Kit plugin or Notes app (see pinId) can add its own entry.
                const part: Record<string, ReactNode> = {
                  // The same greeting as LifeHub's Home: the date, a hello and one line on the day.
                  day: (() => {
                    const hour = new Date().getHours();
                    const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
                    const first = (user.displayName || "").split(" ")[0];
                    const hello_ = <header className="flex flex-wrap items-start justify-between gap-4" data-testid="home-greeting">
                      <div><p className="mb-1.5 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7] sm:mb-2">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
                        <h1 className="text-2xl font-black tracking-tight text-[#232139] sm:text-4xl">{hello}{first ? `, ${first}` : ""}<span className="text-[#7866e1]">.</span></h1>
                        <p className="mt-1.5 text-sm leading-6 text-slate-500 sm:mt-2">Here's what's happening in your workspace today.</p></div>
                    </header>;
                    // "Add plugins" under the hello for a new person's first 3 days, as in LifeHub (the owner, Dec 28, 2026).
                    return <div className="space-y-4">{hello_}<AddPluginsCard userId={user.id} hub="work" onStore={(pid) => { setStoreOpenApp(pid ?? null); setStore(true); }} /></div>;
                  })(),
                  // LifeHub's quick counts, with WorkHub's numbers, each its own card to move (Dec 13, 2026). Each one opens its screen.
                  ...(() => {
                    const today = TODAY();
                    const eventsToday = workspace.events.filter((e) => e.date === today).length + workspace.meetings.filter((m) => !m.done && m.date === today).length;
                    const tile = (label: string, value: number, icon: ReactNode, tint: string, go: () => void, testid: string) =>
                      <button type="button" onClick={go} className="block w-full text-left" data-testid={testid}><LifeStat label={label} value={value} icon={icon} tint={tint} /></button>;
                    return {
                      "stat-tasks": tile("To-dos open", openTasks, <CheckSquare size={17} />, "bg-violet-50 text-violet-600", () => setTab("tasks"), "home-stat-tasks"),
                      "stat-events": tile("Events today", eventsToday, <CalendarDays size={17} />, "bg-sky-50 text-sky-600", () => setTab("calendar"), "home-stat-events"),
                      // Students and meetings only once those screens are added (nothing assumes a teacher).
                      "stat-people": isTabOn("caseload", visible, seeAll)
                        ? tile("Students", workspace.students.length, <Users size={17} />, "bg-emerald-50 text-emerald-600", () => setTab("caseload"), "home-stat-students")
                        : tile("Notes", workspace.notes.length, <StickyNote size={17} />, "bg-emerald-50 text-emerald-600", () => setTab("notes"), "home-stat-notes"),
                      "stat-goals": isTabOn("iep", visible, seeAll)
                        ? tile("Meetings ahead", workspace.meetings.filter((m) => !m.done).length, <Calendar size={17} />, "bg-rose-50 text-rose-600", () => setTab("iep"), "home-stat-meetings")
                        : tile("Goals", boardGoals(workspace).length + workspace.goals.length, <Target size={17} />, "bg-rose-50 text-rose-600", () => setTab("goals"), "home-stat-goals"),
                    };
                  })(),
                  picture: (
              <WorkspaceBanner workspace={workspace} setWorkspace={setWorkspace} firstName={(user.displayName || "").split(" ")[0]} stats={isTabOn("caseload", visible, seeAll) ? [{ label: "Students", value: workspace.students.length }, { label: "Open to-dos", value: openTasks }, { label: "Meetings ahead", value: upcomingMeetings.length }] : [{ label: "Open to-dos", value: openTasks }, { label: "Notes", value: workspace.notes.length }, { label: "Events", value: workspace.events.length }]} />
                  ),
                  agenda: (
              <HubAgenda workspace={workspace} onOpenCalendar={() => setTab("calendar")} onOpenMeetings={() => setTab("iep")} />
                  ),
                  // "Add things fast" (Add with AI) is gone (the owner, Dec 5, 2026): each plugin that can be filled has its own Fill with AI.
                  add: null,
                  calendar: (
              // The same calendar as the Calendar tab (Home still showed the older one).
              <div data-testid="home-calendar"><HubLifeScreen which="calendar" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} openTasks={() => setTab("tasks")} /></div>
                  ),
                  // IEP meetings and the school profile are for teachers: off for everyone else, unless they already use them.
                  meetings: !(user.role === "teacher" || user.isAdmin || upcomingMeetings.length) ? null : (
              <Card title="Upcoming IEP / reevaluation meetings" collapseKey="home-meetings">
                {upcomingMeetings.length ? (
                  <div className="space-y-2">
                    {upcomingMeetings.map((m) => (
                      <button key={m.id} onClick={() => setTab("iep")} className="flex w-full items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-3 text-left hover:bg-slate-100">
                        <div className="min-w-0 flex-1"><div className="break-words font-medium">{m.student || "Student"}</div><div className="text-xs text-slate-500">{m.type}</div></div>
                        <div className="max-w-[50%] text-right text-sm font-semibold text-slate-700">{m.date ? friendlyDate(m.date, TODAY()) : "No date"}{m.time ? ` · ${clock12(m.time)}` : ""}</div>
                      </button>
                    ))}
                  </div>
                ) : <Empty>No upcoming meetings yet.</Empty>}
              </Card>
                  ),
                  todo: (
              <Card title="To do" collapseKey="home-todo" right={<button type="button" onClick={() => setTab("tasks")} className="min-h-11 shrink-0 text-sm font-medium text-teal-800 underline decoration-teal-200 underline-offset-4" data-testid="home-tasks-all">See all{openTasks > dueTasks.length ? ` ${openTasks}` : ""}</button>}>
                <form onSubmit={(e) => { e.preventDefault(); const title = homeQuick.trim(); if (!title) return; if (sendHomeAsk(title)) return; const found = smartDate(title); addHomeTask(found ? { title: found.title, dueDate: found.date, dueTime: found.time, recurring: "", priority: false } : { title, dueDate: "", recurring: "", priority: false }); }} className="mb-3 flex gap-2" data-testid="home-task-add">
                  <Field placeholder="Add a to-do, like “Call Ms. Lee tomorrow 3pm”" aria-label="Quick add a to-do" value={homeQuick} onChange={(e) => setHomeQuick(e.target.value)} maxLength={200} />
<button type="button" onClick={() => setHomeTask(NEW_TASK)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50" aria-label="More options: due date, time, notes, repeat" title="Add a due date, time, notes or repeat" data-testid="home-task-more"><MoreHorizontal className="h-4 w-4" /> More</button>
                  <PrimaryButton type="submit" disabled={!homeQuick.trim()}>Add</PrimaryButton>
                </form>
                {dueTasks.length ? (
                  <ul className="space-y-2">
                    {dueTasks.map((task) => <TaskRow key={task.id} task={task} today={TODAY()} workspace={workspace} setWorkspace={setWorkspace} makeId={id} onToggle={checkTask} onEdit={(t) => setHomeTask(t.id)} onDelete={(t) => remove("tasks", t.id)} />)}
                  </ul>
                ) : <Empty>Nothing due right now.</Empty>}
                <RecentlyDone tasks={workspace.tasks} onUndo={undoCheck} limit={4} />
              </Card>
                  ),
                  widgets: (workspace as any).widgetsOn ? (
              <WidgetBoard items={(workspace as any).widgetItems} makeId={id} accent="bg-slate-950"
                setItems={(update) => setWorkspace((prev) => ({ ...prev, widgetItems: update(cleanWidgets((prev as any).widgetItems)) }))} />
                  ) : null,
                  profile: !(user.role === "teacher" || user.isAdmin || workspace.profile.school || workspace.profile.gradeBand || workspace.profile.subject) ? null : (
              <Card title="Workspace profile" collapseKey="home-profile">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field placeholder="School" value={workspace.profile.school} onChange={(e) => setWorkspace((p) => ({ ...p, profile: { ...p.profile, school: e.target.value } }))} />
                  <Field placeholder="Grade / band" value={workspace.profile.gradeBand} onChange={(e) => setWorkspace((p) => ({ ...p, profile: { ...p.profile, gradeBand: e.target.value } }))} />
                  <Field placeholder="Subject / role" value={workspace.profile.subject} onChange={(e) => setWorkspace((p) => ({ ...p, profile: { ...p.profile, subject: e.target.value } }))} />
                </div>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <h3 className="mb-2 text-sm font-bold text-slate-900">Classes, subjects &amp; teachers</h3>
                  <HubClassesCard workspace={workspace} setWorkspace={setWorkspace} makeId={id} />
                </div>
              </Card>
                  ),
                };
                // Any added Kit plugin or Notes app can be pinned to Home too (see pinnableApps, above):
                // a small tile that opens straight into it, same as tapping it in the menu or app drawer.
                const pinTile = (Icon: typeof StickyNote, color: string, title: string, tagline: string, onClick: () => void) => (
                  <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-left transition hover:bg-slate-50">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ backgroundColor: color }} aria-hidden><Icon className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{title}</span><span className="block truncate text-sm text-slate-500">{tagline}</span></span>
                  </button>
                );
                const pinnedCatalog: HomePart[] = [
                  ...myKits.map((d) => ({ id: pinId(d.id), label: d.name, icon: kitIcon(d.icon) })),
                  ...myNotesApps.map((p) => ({ id: pinId(p.id), label: p.name, icon: StickyNote })),
                ];
                for (const d of myKits) part[pinId(d.id)] = pinTile(kitIcon(d.icon), d.color, d.name, d.tagline, () => openKit(d.id));
                for (const p of myNotesApps) part[pinId(p.id)] = pinTile(StickyNote, p.color, p.name, p.tagline, () => openNotesApp(p.id));
                const quick = pluginsFor("work", { teacher: user.role === "teacher" || !!user.isAdmin, arise: user.role === "teacher" || user.role === "parent" || !!user.isAdmin }).filter((p) => isAddable(p) && (p.target.kind === "tab" || p.target.kind === "kit" || p.target.kind === "assistant" || p.target.kind === "widget") && !workInstalled(p, workspace.visibleTabs, (workspace as any).kitInstalled, !!(workspace as any).aiChat, !!(workspace as any).widgetsOn))
                  .map((plugin) => ({ plugin, onAdd: () => {
                    setWorkspace((prev) => (plugin.target.kind === "widget" ? { ...prev, widgetsOn: true, layout: showSection(cleanLayout(prev.layout), "widgets", true) } : plugin.target.kind === "assistant" ? { ...prev, aiChat: true } : plugin.target.kind === "kit" ? { ...prev, kitInstalled: setWorkKit((prev as any).kitInstalled, plugin, true) } : { ...prev, visibleTabs: setWorkPlugin(prev.visibleTabs, plugin, true) }));
                    toasts.show(plugin.target.kind === "widget" ? "Widgets added to Home." : `${plugin.name} added to your menu.`, []);
                  } }));
                // LifeHub's Home look (see hubLifeLook.css): soft white cards on the same ground.
                // The Tiles look: each part's tile shows what's in it, live (the Picture box shows the picture).
                const openT = workspace.tasks.filter((t) => !t.done), todayKey = new Date().toISOString().slice(0, 10);
                const dueT = openT.filter((t) => t.dueDate && t.dueDate <= todayKey);
                const nextM = workspace.meetings.filter((m) => !(m as any).done && m.date >= todayKey).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")))[0];
                const bannerImg = (workspace.profile as any)?.banner?.image as string | undefined;
                const partLive: Record<string, { faces?: { big?: string; text: string }[]; photos?: string[] }> = {
                  picture: { photos: bannerImg ? [bannerImg] : PICTURE_ART },
                  day: { faces: [{ big: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), text: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) }] },
                  "stat-tasks": { faces: [{ big: String(openT.length), text: openT.length === 1 ? "open task" : "open tasks" }] },
                  "stat-people": { faces: [{ big: String(workspace.students.length), text: workspace.students.length === 1 ? "student" : "students" }] },
                  todo: { faces: [{ big: String(openT.length), text: "to do" }, ...(dueT.length ? [{ big: String(dueT.length), text: "due today or late" }] : []), ...openT.slice(0, 2).map((t) => ({ text: t.title }))] },
                  agenda: { faces: [{ big: String(dueT.length), text: dueT.length ? `due today: ${dueT[0].title}` : "nothing due today" }] },
                  calendar: { faces: [{ big: String(new Date().getDate()), text: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long" }) }] },
                  meetings: { faces: nextM ? [{ big: new Date(`${nextM.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }), text: `${nextM.type} · ${nextM.student}` }] : [{ text: "No meetings coming up" }] },
                };
                if (spotHome) for (const k of ["day", "stat-tasks", "stat-events", "stat-people", "stat-goals", "agenda"]) part[k] = null;
                // Launcher (Dec 29, 2026): on a phone, Home is a Home Screen of the plugins, as in LifeHub.
                if (phoneLook === "launcher" && noAppOverW) {
                  const today = TODAY();
                  const now = new Date();
                  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                  const left = tasksLeft(workspace.tasks as SpotTaskLike[], today);
                  return <LauncherHome order={layout.drawerOrder} onArrange={(keys) => setLayout({ ...layout, drawerOrder: mergeOrder(keys, layout.drawerOrder) })} wallpaper={layout.wallpaper} apps={phoneLookItems.filter((i) => i.id !== "home")} onOpen={(item) => { noteMenuOpen(useHub, item.label); item.onClick(); }}
                    onLibrary={() => { setAddMenu(false); setYouOpen(false); setLookMenu(true); }}
                    next={launcherNext(workspace.events.map((e) => ({ title: e.title, date: e.date, time: e.start })), today, nowHm)}
                    tasks={left.slice(0, 3).map((t) => ({ id: t.id, title: t.title, onToggle: () => setWorkspace((p) => ({ ...p, tasks: toggleTask(p.tasks, t.id, today).tasks })) }))}
                    left={left.length} onTasks={() => goTab("tasks")} below={<HubTrialNote trial={trial} which="work" upgradeHref="#/billing" />} />;
                }
                if (mqHome) {
                  const today = TODAY();
                  return <MarqueeHome hubLabel={space?.name ?? "Work"} current={space ? `space:${space.id}` : "hub"} name={(user.displayName || "").trim().split(/\s+/)[0] || ""}
                    bell={() => bellFor("relative inline-flex items-center justify-center")} onSearch={() => setSearching(true)}
                    today={marqueeToday(workspace.tasks as SpotTaskLike[], today)} todayIso={today}
                    onToggle={(tid) => setWorkspace((p) => ({ ...p, tasks: toggleTask(p.tasks, tid, today).tasks }))} onTasks={() => goTab("tasks")}
                    apps={phoneLookItems.filter((i) => i.id !== "home")} onOpen={(item) => { noteMenuOpen(useHub, item.label); item.onClick(); }}
                    below={() => <HubTrialNote trial={trial} which="work" upgradeHref="#/billing" />}
                    grid={layout.homeGrid ?? null} onGrid={(g) => setLayout({ ...layout, homeGrid: g })} />;
                }
                const spotTop = spotHome ? (() => {
                  const today = TODAY();
                  const now = new Date();
                  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                  const evs = [
                    ...workspace.events.filter((e) => e.date === today).map((e) => ({ id: `e-${e.id}`, title: e.title || "Untitled", time: e.start || "", where: e.location || "", color: "#6d5dfc", go: () => setTab("calendar") })),
                    ...workspace.meetings.filter((m) => !m.done && m.date === today).map((m) => ({ id: `m-${m.id}`, title: [m.type, m.student].filter(Boolean).join(" · ") || "Meeting", time: m.time || "", where: m.room || "", color: "#f59e0b", go: () => setTab(isTabOn("iep", visible, seeAll) ? "iep" : "calendar") })),
                  ].sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
                  const spotTasksData = workspace.tasks as SpotTaskLike[];
                  const left = tasksLeft(spotTasksData, today);
                  const next = evs.find((e) => e.time && e.time >= nowHm) || null;
                  const sunday = (() => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
                  const weekM = workspace.meetings.filter((m) => !m.done && m.date >= today && m.date <= sunday).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
                  const cards = workCards({ meetingsThisWeek: weekM.length, nextMeeting: weekM[0] ? `Next: ${new Date(`${weekM[0].date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" })}${weekM[0].time ? ` ${clock12(weekM[0].time)}` : ""}` : "",
                    eventsToday: evs.length, students: isTabOn("caseload", visible, seeAll) ? workspace.students.length : null, notes: workspace.notes.length, unread: workspace.emails.filter((e) => (e as { unread?: boolean }).unread).length }, spotTasksData, today);
                  const goCard: Record<string, () => void> = { tasks: () => goTab("tasks"), iep: () => setTab(isTabOn("iep", visible, seeAll) ? "iep" : "calendar"), calendar: () => setTab("calendar"), caseload: () => setTab("caseload"), notes: () => setTab("notes") };
                  return <SpotlightHome hubLabel={space?.name ?? "Work"} current={space ? `space:${space.id}` : "hub"} date={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
                    hello={spotHello(now.getHours(), (user.displayName || "").split(" ")[0])} summary={spotSummary(left.length, next ? { title: next.title, time: next.time } : null)}
                    events={evs.map((e) => ({ id: e.id, title: e.title, when: [e.time ? clock12(e.time) : "All day", e.where].filter(Boolean).join(" · "), color: e.color, onClick: e.go }))}
                    onAddEvent={() => setQuickEvent(true)} onNewTask={() => { setHomeQuick(""); setHomeTask(NEW_TASK); }} onQuickNote={() => { startQuickNote(); setTab("notes"); }}
                    bell={bellFor("relative inline-flex items-center justify-center")} initials={initialsOf(user.displayName || user.username || "")}
                    onYou={() => { setAddMenu(false); setLookMenu(false); setYouOpen(true); }} onSearch={() => setSearching(true)}
                    stats={cards.map((c) => ({ ...c, onClick: goCard[c.go] }))}
                    upNext={left.slice(0, 3).map((t) => ({ id: t.id, title: t.title, when: spotWhen(t, today).replace(/^Overdue · /, ""), late: t.dueDate < today,
                      onToggle: () => setWorkspace((p) => ({ ...p, tasks: toggleTask(p.tasks, t.id, today).tasks })), onOpen: () => setHomeTask(t.id) }))}
                    onSeeAll={() => goTab("tasks")} below={<HubTrialNote trial={trial} which="work" upgradeHref="#/billing" />} />;
                })() : null;
                return <>{spotTop}<div className="hub-home-life"><HomeParts parts={part} partLive={partLive} layout={layout} onChange={setLayout} widgets={{ items: (workspace as any).widgetItems, makeId: id, setItems: (update) => setWorkspace((prev) => ({ ...prev, widgetItems: update(cleanWidgets((prev as any).widgetItems)) })) }} plugins={quick} onOpenStore={() => setStore(true)} catalog={[...WORK_PARTS, ...pinnedCatalog]} counts={WORK_STATS} accent="bg-[#292446]" homeLayout={hubThemeOf(layout.theme).homeLayout} /></div></>;
              })()}
            </>
          )}

          {/* No big title on Tasks (its look has its own top), the class-records plugins, Grade Plans and Online quizzes
              (each has its own title, so it showed twice). */}
          {tab !== "overview" && tab !== "caseload" && tab !== "minutes" && tab !== "calendar" && tab !== "notes" && tab !== "journal" && !isReaderTab(tab) && tab !== "admin"
            && tab !== "tasks" && tab !== "behavior" && tab !== "passes" && tab !== "attendance" && tab !== "gradebook" && tab !== "wall" && tab !== "gradeplans" && tab !== "quizzes" && tab !== "stepquizzes" && tab !== "teamchat" && (
            <HubPageHead tab={tab} title={TAB_META.find((m) => m.id === tab)?.label ?? groupLabel(group.id, visible)} workspace={workspace} />
          )}

          {false && tab === "start" && <GettingStarted hub="work" startRole={startingRole(user, "work")} canOpen={guideCanOpen} onOpen={guideOpen}
            onRemove={() => { setWorkspace((p) => ({ ...p, visibleTabs: { ...p.visibleTabs, start: false } })); setTab("overview"); toasts.show("Getting started removed. Add it back any time from the Plugin Store.", [{ label: "Open Plugin Store", run: () => setStore(true) }]); }} />}
          {tab === "calendar" && <HubLifeScreen which="calendar" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} openTasks={() => setTab("tasks")} onFill={fillKind && !aiOff ? () => startAdding({ only: fillKind }) : undefined} />}
          {tab === "goals" && <>{boardGoals(workspace).length > 0 && <HubGoalBoard workspace={workspace} setWorkspace={setWorkspace} makeId={id} today={TODAY()} />}{(isTabOn("caseload", visible, seeAll) || workspace.goals.length > 0 || !boardGoals(workspace).length) && <GoalsTab workspace={workspace} setWorkspace={setWorkspace} remove={remove} makeId={id} today={TODAY()} />}</>}
          {(tab === "iep" || tab === "caseload" || tab === "minutes") && <IepPage key={tab} start={tab === "caseload" ? "profile" : tab === "minutes" ? "minutes" : "overview"} startStudent={tab === "caseload" ? profileStudent : null} workspace={workspace} setWorkspace={setWorkspace} makeId={id} today={TODAY()} token={token}
            meetings={<Meetings workspace={workspace} setWorkspace={setWorkspace} remove={remove} seats={seats} studentOptions={studentOptions} token={token} makeId={id} account={{ name: cleanSenderName(String((user as any)?.displayName || (user as any)?.username || "")), email: String((user as any)?.email || "") }} />}
            caseload={(studentId, onPick) => <Caseload workspace={workspace} setWorkspace={setWorkspace} remove={remove} seats={seats} profileId={studentId} setProfileId={onPick} openTab={setTab} />}
            goals={<>{boardGoals(workspace).length > 0 && <HubGoalBoard workspace={workspace} setWorkspace={setWorkspace} makeId={id} today={TODAY()} />}<GoalsTab workspace={workspace} setWorkspace={setWorkspace} remove={remove} makeId={id} today={TODAY()} /></>}
            minutes={<MinutesTab workspace={workspace} setWorkspace={setWorkspace} remove={remove} makeId={id} today={TODAY()} token={token} />} />}
          {tab === "lessons" && <HubLessons workspace={workspace} setWorkspace={setWorkspace} token={token} makeId={id} say={(text) => toasts.show(text, [])} />}
          {tab === "tasks" && <><WithDaily input={workDaily}>{(daily) => <Tasks riseCard={workspace.visibleTabs?.checkin === true} workspace={workspace} onBack={() => goTab("overview")} setWorkspace={setWorkspace} remove={remove} makeId={id} toast={(text, actions) => { toasts.show(text, actions); }} arise={{ asks: ariseAsks.asks, loaded: ariseAsks.loaded, open: ariseAsks.open, people: [], hub: "work" }} daily={daily} />}</WithDaily></>}
          {tab === "notes" && <HubLifeScreen key={notesKey} which="notes" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} />}
          {tab === "journal" && <HubLifeScreen which="journal" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} />}
          {tab === "admin" && user.isAdmin && adminSection === "updates" && <WhatsNew embedded />}
          {tab === "admin" && user.isAdmin && adminSection !== "updates" && <AdminTab night={night} section={adminSection} onSection={setAdminSection} settingsPart={adminSettings} onSettingsPart={setAdminSettings} settingsInSidebar={!deskDrawer} />}
          {tab === "arise" && <Arise workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} />}
          {tab === "behavior" && <HubBehavior legacy={<Behavior workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} totals={behaviorTotals} />} />}
          {tab === "passes" && <HubHallPasses />}
          {tab === "screen" && <ScreenFeed say={(t) => toasts.show(t, [])} token={token} userId={user?.id} />}
          {/* Wartime: the same plugin as in LifeHub; its daily reminder is a check-in in WorkHub's list. */}
          {tab === "spinners" && <Spinners />}
          {tab === "quizzes" && <><HubRecovery say={(t) => toasts.show(t, [])} /><OnlineQuizzes token={token} /></>}
          {tab === "stepquizzes" && <OnlineQuizzes token={token} variant="steps" />}
          {tab === "teamchat" && <TeamChat token={token} hub="work" />}
          {tab === "checkin" && <DailyCheckinPage input={workDaily} />}
          {tab === "safety" && <FamilySafety inHub say={(t) => toasts.show(t, [])} />}
          {tab === "sports" && <Sports data={workspace.sports ?? emptySports()} say={(t) => toasts.show(t, [])} today={TODAY()} makeId={id}
            setData={(fn) => setWorkspace((w) => ({ ...w, sports: fn(w.sports ?? emptySports()) }))}
            addEvent={(e) => setWorkspace((w) => ({ ...w, events: [...w.events, { id: id(), title: e.title, date: e.date, start: e.time, end: e.end, location: e.location, notes: e.notes }] }))} />}
          {tab === "study" && <StudyApp say={(t) => toasts.show(t, [])} today={TODAY()} />}
          {tab === "bible" && <Bible today={TODAY()} say={(t) => toasts.show(t, [])} />}
          {tab === "weather" && <WeatherPlan {...workWeatherProps(workspace.weather, (weather) => setWorkspace((w) => ({ ...w, weather })), (t) => toasts.show(t, []), TODAY())} />}
          {tab === "wartime" && <Wartime say={(t) => toasts.show(t, [])} token={token} userId={user?.id} today={TODAY()} daily={workspace.daily} setDaily={(fn) => setWorkspace((w) => ({ ...w, daily: fn(w.daily) }))} />}
          {/* The other History plugins: the same page, for their war. */}
          {isWarKey(tab) && tab !== "wartime" && <Wartime key={tab} war={warOfKey(tab)!.id} say={(t) => toasts.show(t, [])} token={token} userId={user?.id} today={TODAY()} daily={workspace.daily} setDaily={(fn) => setWorkspace((w) => ({ ...w, daily: fn(w.daily) }))} />}
          {tab === "attendance" && <><HubClassAttendance />{workspace.attendance.length > 0 && <EarlierRecords label="the earlier attendance list"><Attendance workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} exportAttendance={exportAttendance} /></EarlierRecords>}</>}
          {tab === "gradebook" && <><HubClassGradebook />{(workspace.assignments.length > 0 || workspace.gradeScores.length > 0) && <EarlierRecords label="the earlier gradebook"><Gradebook workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} /></EarlierRecords>}</>}
          {tab === "wall" && <HubStudentWall />}
          {tab === "parents" && <Parents workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} />}
          {tab === "prep" && <PrepChecklist workspace={workspace} setWorkspace={setWorkspace} makeId={id} today={TODAY()} />}
          {tab === "oneonone" && <HubOneOnOne workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])}
            students={[...workspace.students.map((s) => s.name)].sort((a, b) => a.localeCompare(b))}
            openStudent={(name) => { const st = workspace.students.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase()); if (st) { setProfileStudent(st.id); goTab("caseload"); } }} />}
          {tab === "coach" && <HubTeachCoach workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])} token={token} />}
          {tab === "solver" && <HubProblemSolver workspace={workspace} setWorkspace={setWorkspace} token={token} makeId={id} say={(t) => toasts.show(t, [])} />}
          {tab === "gradeplans" && <HubGradePlans workspace={workspace} setWorkspace={setWorkspace} token={token} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])} />}
          {tab === "retakes" && <><HubRetakes workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])} /></>}
          {tab === "makeups" && <HubMakeups workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])}
            openStudent={(name) => { const st = workspace.students.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase()); if (st) { setProfileStudent(st.id); goTab("caseload"); } }} />}
          {tab === "profiles" && <HubProfiles workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} seats={seats} onOpenTab={goTab} onEdit={() => goTab("caseload")} />}
          {tab === "incidents" && <HubIncidents workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(t) => toasts.show(t, [])}
            students={[...new Set([...workspace.students.map((s) => s.name), ...workspace.schedules.map((s) => s.student)].filter(Boolean))].sort((a, b) => a.localeCompare(b))}
            openStudent={(name) => { const st = workspace.students.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase()); if (st) { setProfileStudent(st.id); goTab("caseload"); } }} />}
          {tab === "focus" && <FocusTimer log={Array.isArray((workspace as any).focusLog) ? (workspace as any).focusLog : []} today={TODAY()} say={(t) => toasts.show(t, [])}
            onFocused={(minutes) => setWorkspace((p) => ({ ...p, focusLog: [...(Array.isArray((p as any).focusLog) ? (p as any).focusLog : []), { id: id(), date: TODAY(), minutes }].slice(-500) } as typeof p))} />}
          {tab === "schedules" && <Schedules workspace={workspace} setWorkspace={setWorkspace} remove={remove} studentOptions={studentOptions} warnings={scheduleWarnings} seats={seats}
            reader={<HubSchedulePhoto workspace={workspace} setWorkspace={setWorkspace} token={token} seats={seats} makeId={id} say={(t) => toasts.show(t, [])} students={[...new Set([...workspace.students.map((s) => s.name), ...workspace.schedules.map((s) => s.student)].filter(Boolean))].sort((a, b) => a.localeCompare(b))} />} />}
          {tab === "email" && <ForwardingCard token={token} isAdmin={!!user?.isAdmin} />}
          {tab === "email" && <Emails workspace={workspace} setWorkspace={setWorkspace} remove={remove} toast={(text, actions) => { toasts.show(text, actions); }} onViewTasks={() => setTab("tasks")} openId={openEmailId} />}
          </LockedApp>}
        </main>
      </div>
      <FocusExit hub={"WorkHub"} />
      {/* Arise Link: Notes, Journal, plugins and Templates kept the same in the hubs they're linked with (lib/ariseLink.tsx). */}
      {canUseHub && !needsPlan && !space && <AriseLink hub="work" ready={loaded && !loadError} doc={workspace} setDoc={(u) => setWorkspace((p) => u(p))}
        get={workItems as any} set={(w: any, k, items) => setWorkItems(w, k, items, TODAY()) as any}
        things={linkables(((workspace as any).kitInstalled as string[] | undefined) ?? [], Array.isArray((workspace as any).tables) ? (workspace as any).tables : [])} say={(t) => toasts.show(t, [])} />}
      {/* Arise Intelligence, WorkHub edition: its to-dos and notes, meetings, lessons, emails and schedule (students' records
          only when turned on), night mode, theme and opening tabs (shared/workAssistant.ts). */}
      {canUseHub && loaded && !loadError && !needsPlan && (workspace as any).aiChat && !aiOff && <LifeAssistant hub="work" token={token} accent="bg-teal-700" lift raiseRem={(side === "bottom" && menuOpen) || tabBar ? 4.9 : 0}
        name={user?.displayName || ""} data={workToLife(workspace) as any} syncNow={sync.syncNow}
        setData={(fn) => setWorkspace((p) => lifeToWork(p, fn(workToLife(p))))}
        app={{
          info: { apps: TAB_META.filter((t) => t.id !== "start" && isTabOn(t.id, visible, seeAll)).map((t) => ({ id: t.id, label: t.label })), gallery: [], themes: WORK_THEMES_ALL.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline })), theme: layout.theme || "classic", night, nightAuto: autoNight, plan: "WorkHub" },
          setPlugin: () => ({ ok: false, label: "Add WorkHub plugins from the Plugin Store" }),
          setTheme: (tid) => setLayout(setHubTheme(layout, tid as HubThemeId)),
          setNight: (on) => setNightMode(on ? "night" : "day"),
          setNightAuto: () => setNightMode("auto"),
          open: (tid) => { if (!TAB_META.some((t) => t.id === tid)) return false; goTab(tid as HubTab); return true; },
        }}
        extra={{
          picture: (prefs) => workPicture(workspace, TODAY(), prefs),
          apply: (a, refs, prefs) => {
            // The same new id both times, so what's shown and what's saved are the same item.
            const nid = id(), mk = () => nid;
            const d = applyWorkData(workspace, a as any, refs, prefs, mk);
            if (!d) return null;
            setWorkspace((p) => applyWorkData(p, a as any, refs, prefs, mk)?.ws ?? p);
            return { label: d.label, undo: () => setWorkspace((p) => d.undo(p)) };
          },
        }} />}
      {searching && <HubSearch entries={searchEntries} hubName="WorkHub" accent="bg-teal-700" os={phoneLook === "launcher"} wallpaper={layout.wallpaper} onClose={() => setSearching(false)} />}
      {privacy && <AccountPrivacy onClose={() => setPrivacy(false)} />}
      {pollsOpen && <PollAnswers replies={pollAnswers.replies} markRead={pollAnswers.markRead} onClose={() => setPollsOpen(false)} onOpenMeetings={() => setTab("iep")} />}
      {classesOpen && <HubModal title="Classes, subjects & teachers" size="lg" closeOnBackdrop onClose={() => setClassesOpen(false)}><HubClassesCard workspace={workspace} setWorkspace={setWorkspace} makeId={id} /></HubModal>}
      {linksOpen && <HubModal title="Connected accounts" onClose={() => setLinksOpen(false)} closeOnBackdrop size="lg"><div className="space-y-4" data-testid="google-apple-settings">
        <AppleRemindersCard token={token} check={checkApple} />
        <GoogleCard token={token} bridge={tasksBridge} status={google.status} check={google.check} />
        <GoogleRecentDocs token={token} status={google.status} />
      </div></HubModal>}
      {notifyOpen && <HubModal title="Notification settings" onClose={() => setNotifyOpen(false)} closeOnBackdrop size="lg"><HubNotifySettings token={token} workspace={workspace} setWorkspace={setWorkspace} inModal /></HubModal>}
      {tipsOpen && <AriseTips hub="work" onClose={() => setTipsOpen(false)} onShow={(where) => { if (where === "store") setStore(true); else if (where === "ai") openAi(); else setTab(where as any); }} />}
      {briefOpen && canUseHub && loaded && !loadError && <DailyBrief hub="work" brief={buildWorkBrief(workspace, TODAY(), new Date().getHours(), (user.displayName || "").split(" ")[0])} onClose={() => setBriefOpen(false)} onOpen={(t) => goTab(t as HubTab)} tint="from-teal-900 via-teal-700 to-amber-500" />}
      {canUseHub && loaded && !loadError && !needsPlan && (
        <div ref={addRef} data-duo-chrome="" className={`${osOn ? "los-addwrap " : ""}fixed z-50 md:bottom-[max(1.25rem,env(safe-area-inset-bottom))] md:right-4 ${tabBar ? "max-md:bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] max-md:left-1/2 max-md:right-auto md:left-auto" : side === "bottom" && menuOpen ? "bottom-[calc(env(safe-area-inset-bottom,0px)+4.9rem)]" : "bottom-[max(1.25rem,env(safe-area-inset-bottom))]"} ${tabBar ? "" : side === "right" && menuOpen ? "right-[88px]" : "right-4"}`}>
          {addMenu && (
            (() => {
              // The + menu, which the person can edit (components/hub-pieces/QuickAddMenu.tsx): WorkHub's own items, and
              // any app in the menu as an "Open" shortcut.
              const own = [
                // On a phone the AI assistant opens from here, so only one round button sits over the page.
                ...(window.matchMedia?.("(max-width: 639px)").matches ? [{ key: "chat", label: "Arise Intelligence", detail: "Knows your work, updates WorkHub", icon: <Sparkles className="h-4 w-4" />, go: () => openAi() }] : []),
                { key: "event", label: "Event or reminder", detail: "", icon: <Calendar className="h-4 w-4" />, go: () => setQuickEvent(true) },
                { key: "task", label: "To-do", detail: "", icon: <CheckSquare className="h-4 w-4" />, go: () => setTab("tasks"), tab: "tasks" as HubTab },
                { key: "student", label: "Student", detail: "", icon: <Users className="h-4 w-4" />, go: () => setTab("caseload"), tab: "caseload" as HubTab },
                { key: "minutes", label: "Service minutes", detail: "", icon: <Timer className="h-4 w-4" />, go: () => setTab("minutes"), tab: "minutes" as HubTab },
                { key: "meeting", label: "Meeting", detail: "", icon: <CalendarDays className="h-4 w-4" />, go: () => setTab("iep"), tab: "iep" as HubTab },
                { key: "goal", label: "Goal", detail: "", icon: <Target className="h-4 w-4" />, go: () => setTab("goals"), tab: "goals" as HubTab },
                { key: "note", label: "Note", detail: "", icon: <StickyNote className="h-4 w-4" />, go: () => setTab("notes"), tab: "notes" as HubTab },
                { key: "page-sticky", label: "Sticky note here", detail: "On this page, anywhere", icon: <StickyNote className="h-4 w-4" />, go: () => addPageSticky() },
              ].filter((item) => !item.tab || visible[item.tab] !== false);
              const all: QuickItem[] = [...own.map(({ tab: _t, ...i }: any) => i), ...menu.filter((m) => m.id !== "home").map((m) => ({ key: `app:${m.id}`, label: groupLabel(m.id, visible), detail: "Open it", icon: GROUP_ICON[m.id], go: () => goGroup(m.id) }))];
              return <QuickAddMenu all={all} saved={layout.quickAdd} defaults={own.map((i: any) => i.key)} onSave={(quickAdd) => setLayout({ ...layout, quickAdd })}
                onPick={(item) => { setAddMenu(false); item.go(); }} label="Add to your Hub" testId="quick-add-menu" prefix="quick"
                className={`absolute bottom-[calc(100%+0.6rem)] right-0 w-64 ${tabBar ? "max-md:bottom-0 max-md:right-auto max-md:-translate-x-1/2" : ""} rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl`} />;
            })()
          )}
          <button type="button" onClick={() => setAddMenu((v) => !v)} aria-haspopup="menu" aria-expanded={addMenu}
            aria-label="Add to your Hub" data-testid="quick-add-event"
            className={`${tabBar ? "max-md:hidden" : ""} inline-flex h-14 items-center gap-2 rounded-full bg-teal-600 px-5 text-base font-semibold text-white shadow-lg hover:bg-teal-700`}>
            <Plus className={`h-5 w-5 transition-transform ${addMenu ? "rotate-45" : ""}`} /> Add
          </button>
        </div>
      )}
      {osCore && hubLook.look && <LookOS bell={workBell} hubName={space?.name ?? "WorkHub"} hubSwitch={<HubSwitch current={space ? `space:${space.id}` : "hub"} night={night} />} look={hubLook.look} name={osFirst} dateLabel={new Date(`${osToday}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        screen={osTab!} go={osGo} openApps={osApps} add={osAdd} addTask={() => { setHomeQuick(""); setHomeTask(NEW_TASK); }} tasks={osTasks} days={osDays} notes={osNotes} shortcuts={osShortcuts} off={osOff} lockedApps={workspace.lock?.apps} onYou={() => setYouOpen(true)}
        toggle={(tid) => setWorkspace((p) => ({ ...p, tasks: toggleTask(p.tasks, tid, TODAY()).tasks }))} openTask={setHomeTask}
        content={<LockedApp locked={appLocked(workspace.lock, tab)} name={TAB_META.find((m) => m.id === tab)?.label || "This screen"}>{tab === "calendar" ? <HubLifeScreen which="calendar" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} openTasks={() => setTab("tasks")} onFill={fillKind && !aiOff ? () => startAdding({ only: fillKind }) : undefined} /> : tab === "notes" ? <HubLifeScreen key={notesKey} which="notes" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} /> : tab === "journal" ? <HubLifeScreen which="journal" workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} say={(text) => toasts.show(text, [])} /> : null}</LockedApp>} />}
      {osReady && !osCore && hubLook.look && <LookDock inApp look={hubLook.look} screen={null} go={osGo} openApps={osApps} add={osAdd} off={osOff} you={() => setYouOpen(true)} initial={(osFirst || "Y").charAt(0).toUpperCase()} />}
      {osReady && youOpen && hubLook.look && <LookYou look={hubLook.look} onClose={() => setYouOpen(false)} top={<><HubTrialNote trial={trial} which="work" upgradeHref="#/billing" /></>}
        items={[{ id: "search", label: "Search", detail: "Everything in WorkHub", onClick: () => setSearching(true) }, ...moreGroups.flatMap((g) => g.items)]} />}
      {canUseHub && loaded && !loadError && !needsPlan && <PluginSwitcherHost hub="work" storeKey={space ? `work:${space.id}` : "work"} items={phoneLookItems.map((it) => it.id === "app-store" || it.id === "store" ? it : { ...it, onClick: () => { setStore(false); setStoreOpenApp(null); it.onClick(); } })} open={switcherOpen} onClose={() => setSwitcherOpen(false)} night={night} />}
      {canUseHub && loaded && !loadError && !needsPlan && tabBar && !osOn && <PhoneTabBar hub="work" onSwitcher={() => { setAddMenu(false); setSwitcherOpen(true); }} name={user.displayName || user.username || ""}
        home={group.id === "home" && !store} tasks={tab === "tasks" && !store} addOpen={addMenu} onAdd={() => setAddMenu((v) => !v)}
        onHome={() => { setAddMenu(false); goGroup("home"); }}
        onTasks={() => { setAddMenu(false); if (visible.tasks !== false) goTab("tasks"); else { setStoreOpenApp("work-tasks"); setStore(true); } }}
        store={store} onStore={() => { closeApps(); setAddMenu(false); setStoreOpenApp(null); setStore(true); }}
        calendar={tab === "calendar"} notes={tab === "notes"}
        onCalendar={visible.calendar !== false ? () => { setAddMenu(false); goTab("calendar"); } : undefined}
        onNotes={visible.notes !== false ? () => { setAddMenu(false); goTab("notes"); } : undefined}
        onSearch={() => setSearching(true)}
        wallpaper={layout.wallpaper} onWallpaper={(wallpaper) => setLayout({ ...layout, wallpaper })}
        youOpen={youOpen} setYouOpen={(open) => { setYouOpen(open); if (open) { setAddMenu(false); setLookMenu(false); } }}
        you={moreGroups.flatMap((g) => g.items)} groups={moreGroups}
        look={phoneLook} night={night} pluginsOpen={lookMenu} onPlugins={() => { setAddMenu(false); setYouOpen(false); setLookMenu(!lookMenu); }}
        lookNow={night ? "night" : layout.menuLook === "finder" || layout.menuLook === "lilac" ? layout.menuLook : layout.menuLook === "quiet" || !layout.menuLook ? "quiet" : "other"}
        onPickLook={(id) => { if (id === "night") { setNightMode("night"); return; } setLayout(setMenuLook(layout, id)); if (night) setNightMode("day"); }}
        status={view.kind === "retrying" || view.kind === "blocked" ? "Not saved yet" : view.kind === "waiting" || view.kind === "saving" ? "Saving…" : "Saved to your account"} />}
      {canUseHub && loaded && !loadError && !needsPlan && phoneLook && <PhoneLookMenu look={phoneLook === "side" ? (night ? "night" : "quiet") : phoneLook} order={layout.drawerOrder} onArrange={(keys) => setLayout({ ...layout, drawerOrder: mergeOrder(keys, layout.drawerOrder) })} wallpaper={layout.wallpaper} open={lookMenu} onClose={() => setLookMenu(false)} items={phoneLookItems} byUse={byUse} onPick={(item) => noteMenuOpen(useHub, item.label)}
        hubName={space?.name ?? "WorkHub"} owner={(user.displayName || "").split(" ")[0]} current={space ? `space:${space.id}` : "hub"} canSwitch
        onSearch={() => setSearching(true)} inbox={(cls) => bellFor(cls, "Notifications")}
        initials={initialsOf(user.displayName || user.username || "")} onLook={() => { setCustomizeTab("look"); setCustomize(true); }} onSettings={() => setYouOpen(true)} />}
      {quickEvent && <AddEventModal onClose={() => setQuickEvent(false)} onAdd={(items) => { setWorkspace((p) => addQuickItems(p, items, id)); if (items.task) reminderAdded(items); }} />}
      {homeTask === NEW_TASK && <TaskModal task={null} startTitle={homeQuick} today={TODAY()} lists={cleanTaskLists(workspace.taskLists)}
        onSave={addHomeTask} onClose={() => setHomeTask(null)} />}
      {homeTask && workspace.tasks.some((t) => t.id === homeTask) && <TaskModal task={workspace.tasks.find((t) => t.id === homeTask) || null} today={TODAY()}
        onSave={(fields) => { const [y, m, d] = (fields.dueDate || "").split("-").map(Number); if (sendHomeAsk(fields.dueDate && !/\b(by|before|on|due)\b/i.test(fields.title) ? `${fields.title} by ${m}/${d}/${y}` : fields.title, fields.priority, homeTask)) return; setWorkspace((p) => ({ ...p, tasks: saveTask(p.tasks, homeTask, fields, id) })); }} onClose={() => setHomeTask(null)} onDelete={() => remove("tasks", homeTask)} />}
      {adding && <HubImport token={token} students={workspace.students.map((s) => s.name)} start={adding.start} preload={adding.preload} only={adding.only} onAdd={addFound} onClose={() => setAdding(null)} />}
      {view.kind === "blocked" && view.block === "conflict" && <ConflictDialog onUseNewest={sync.useNewest} onKeepMine={sync.keepMine} onDownload={() => downloadHubCopy(workspace)} />}
      <SnoozeBar />
      {/* Someone calling in Arise Chat (a 1:1 chat): it rings anywhere in WorkHub while the app is open. */}
      {teamChatOn.current && <CallRinger token={token} hub="work" answer={(r) => { window.location.hash = `#/${r.hub === "work" ? "workhub" : r.hub === "family" ? "familyhub" : "lifehub"}?go=teamchat&c=${encodeURIComponent(r.conv)}&call=1`; }} />}
      <BottomStack toasts={toasts}><SaveNotice view={view} onRetry={sync.retryNow} onDownload={() => downloadHubCopy(workspace)} /></BottomStack>
    </div></WidgetLinksProvider></HubLinkProvider></PrivacyLockProvider></HubTasksContext.Provider>
  );
}

/** One to-do, the same on every screen: check it off, tap it to change it, pin it, delete it. */

function QuickAdd({ icon, title, detail, onClick }: { icon: ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-left transition hover:border-teal-300 hover:bg-teal-50">
      <span className="shrink-0 text-teal-700">{icon}</span>
      <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900">{title}</span><span className="block text-xs text-slate-500">{detail}</span></span>
    </button>
  );
}

type SectionProps = {
  workspace: Workspace;
  setWorkspace: React.Dispatch<React.SetStateAction<Workspace>>;
  remove: <K extends keyof Workspace>(key: K, rowId: string) => void;
};

const NO_DETAILS: StudentDetails = { name: "", grade: "", accommodations: "", iepDate: "", reevalDate: "", readingLevel: "", mathLevel: "", notes: "", disability1: "", disability2: "" };

function Caseload({ workspace, setWorkspace, remove, seats, profileId, setProfileId, openTab }: SectionProps & { seats: number | null; profileId: string | null; setProfileId: (studentId: string | null) => void; openTab: (tab: HubTab) => void }) {
  const [form, setForm] = useState<StudentDetails>({ ...NO_DETAILS });
  // The student whose details are showing. The caseload is a list of names; one opens at a time.
  const [openId, setOpenId] = useState<string | null>(null);
  // Which service area the list is filtered to, or "all".
  const [area, setArea] = useState("all");
  // Caseload, supplementary students, or both (shared/hubSupplementary.ts).
  const [kind, setKind] = useState<"all" | "caseload" | "supplementary">("all");
  const [fromClasses, setFromClasses] = useState<string[] | null>(null);
  // The add form opens over the list instead of sitting on it.
  const [addOpen, setAddOpen] = useState(false);
  // The new student's IEP team. It is typed in the same form and saved with the student, by the one "Add student" button.
  const [formTeam, setFormTeam] = useState<TeamDraft>(emptyTeamDraft);
  // The disabilities and team part of the add form stays folded away until it is asked for, or has something in it.
  const [more, setMore] = useState(false);
  const moreFilled = !!form.disability1 || !!form.disability2 || draftHasAnyone(formTeam);
  const moreOpen = more || moreFilled;
  // The plan covers this many students; the caseload can't grow past it.
  const full = seats !== null && workspace.students.length >= seats;
  // The reason a student could not be added (a name already on the caseload, say).
  const [addError, setAddError] = useState("");
  function add(e: FormEvent) {
    e.preventDefault();
    if (full) return;
    const result = addStudentWithTeam(workspace, form, formTeam, id, seats);
    if (!result.ok) { setAddError(result.message); return; }
    setWorkspace((p) => { const next = addStudentWithTeam(p, form, formTeam, id, seats); return next.ok ? next.workspace : p; });
    setForm({ ...NO_DETAILS });
    setFormTeam(emptyTeamDraft());
    setMore(false);
    setAddError("");
    setAddOpen(false);
  }

  // The student being changed and what has been typed so far. One at a time.
  const [editing, setEditing] = useState<{ id: string; form: StudentDetails; team: TeamDraft; error: string; /** Where typing starts: the name, or the disabilities and team. */ start: "name" | "team" } | null>(null);
  function startEdit(student: Student, start: "name" | "team" = "name") {
    const { id: studentId, team: _team, ...saved } = student;
    // A student saved long ago, or read in from a file, may be missing a field.
    setEditing({ id: studentId, form: { ...NO_DETAILS, ...saved }, team: teamDraft(workspace, student.name), error: "", start });
  }
  function typed(change: Partial<StudentDetails>) {
    setEditing((now) => (now ? { ...now, form: { ...now.form, ...change }, error: "" } : now));
  }
  function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const result = updateStudentWithTeam(workspace, editing.id, editing.form, editing.team, id);
    if (!result.ok) { setEditing({ ...editing, error: result.message }); return; }
    setWorkspace((p) => { const saved = updateStudentWithTeam(p, editing.id, editing.form, editing.team, id); return saved.ok ? saved.workspace : p; });
    setEditing(null);
  }
  // A new name is carried to the student's meetings, notes, grades and the rest; say so before it is saved.
  const preview = editing ? updateStudent(workspace, editing.id, editing.form) : null;
  const following = preview && preview.ok ? preview.moved : 0;

  // Each row carries this week's service minutes against what the IEPs ask for, and the area the
  // student's goals sit in — read from the teacher's own plans, logs and goals, not made up.
  const weekFrom = weekStart(TODAY());
  const weekTo = (() => { const d = new Date(`${weekFrom}T12:00:00`); d.setDate(d.getDate() + 6); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); })();
  const metrics = new Map(workspace.students.map((s) => {
    const owed = workspace.services.filter((p) => p.student === s.name).reduce((n, p) => n + weeklyMinutes(p), 0);
    const met = workspace.serviceLogs
      .filter((l) => l.student === s.name && l.date >= weekFrom && l.date <= weekTo && !l.notMet)
      .reduce((n, l) => n + (Number(l.minutes) || 0), 0);
    return [s.name, { owed, met, area: workspace.goals.find((g) => g.student === s.name)?.area || "", pct: owed ? Math.min(100, Math.round((met / owed) * 100)) : 0, short: owed > 0 && met / owed < 0.7 }] as const;
  }));
  const mOf = (name: string) => metrics.get(name) ?? { owed: 0, met: 0, area: "", pct: 0, short: false };
  const areas = Array.from(new Set(workspace.students.map((s) => mOf(s.name).area).filter(Boolean))).sort();
  const supCount = workspace.students.filter((s) => s.supplementary).length;
  const unlisted = studentsWithoutProfiles(workspace);
  const roster = workspace.students.filter((s) => (area === "all" || mOf(s.name).area === area) && (kind === "all" || (kind === "supplementary") === !!s.supplementary));
  const pill = (on: boolean) => `inline-flex min-h-[34px] items-center rounded-full border px-3.5 text-xs font-semibold transition ${on ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 text-slate-900 hover:bg-slate-50"}`;

  // Cards (a cover, the next review and how many days away it is) or the plain list.
  const today = TODAY();
  const [view, setView] = useState<"cards" | "list">(() => { try { return localStorage.getItem("hub:caseloadView") === "list" ? "list" : "cards"; } catch { return "cards"; } });
  const pickView = (v: "cards" | "list") => { setView(v); try { localStorage.setItem("hub:caseloadView", v); } catch { /* private mode */ } };
  const [sort, setSort] = useState<CardSort>("soonest");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const shown = sortCards(roster.filter((s) => matchCard(s, query, today)), sort, today);
  const SORT_WORD: Record<CardSort, string> = { soonest: "Soonest first", latest: "Latest first", name: "A to Z" };
  // A student's details, edit and delete: inline under a list row, or in a pop-up from a card's "..." button.
  const quick = (s: Student) => (
            <div className="pb-4">
            <div className="-mt-1 mb-3 flex items-center gap-1">
              <button type="button" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950" onClick={() => startEdit(s)} data-testid="hub-student-edit"><Pencil className="h-4 w-4" /> Edit</button>
              <button type="button" aria-label="Delete" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("students", s.id)}><Trash2 className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <Info label="Grade" value={s.grade || "—"} />
              <Info label="Reading" value={s.readingLevel ? levelLabel(s.readingLevel) : "—"} />
              <Info label="Math" value={s.mathLevel ? levelLabel(s.mathLevel) : "—"} />
              <Info label="IEP deadline" value={s.iepDate || "—"} />
              <Info label="Reeval deadline" value={s.reevalDate || "—"} />
              <Info label="Accommodations" value={s.accommodations || "—"} />
              {s.disability1 && <Info label="Disability 1" value={s.disability1} />}
              {s.disability2 && <Info label="Disability 2" value={s.disability2} />}
            </div>
            <StudentTeamSummary workspace={workspace} student={s.name} />
            {!s.disability1 && !s.disability2 && teamMembers(workspace, s.name).length === 0 && (
              <button type="button" onClick={() => startEdit(s, "team")} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50" data-testid="hub-student-add-team"><Plus className="h-4 w-4" /> Add disabilities and IEP team</button>
            )}
            {s.notes && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{s.notes}</div>}
            <button type="button" onClick={() => setProfileId(s.id)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 text-sm font-semibold text-teal-900 hover:bg-teal-100" data-testid="hub-student-profile"><Users className="h-4 w-4" /> See everything for {s.name.split(/\s+/)[0]}</button>
            </div>
  );

  // One student's whole picture takes the place of the list until the teacher goes back.
  if (profileId && workspace.students.some((s) => s.id === profileId)) {
    return <StudentProfileView workspace={workspace} setWorkspace={setWorkspace} studentId={profileId} today={TODAY()} makeId={id} onBack={() => setProfileId(null)} onPick={setProfileId} onOpenTab={openTab}
      onEdit={(studentId) => { const student = workspace.students.find((s) => s.id === studentId); setProfileId(null); if (student) startEdit(student); }} />;
  }

  return (
    <>
      <section className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex items-baseline gap-3">
            <h1 className="hub-figure text-[40px] leading-none sm:text-[46px]">Caseload</h1>
            <span className="hub-figure text-[20px] text-slate-500">{workspace.students.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-1 sm:gap-3">
            {seats !== null && <span className="text-xs font-medium text-slate-500">{workspace.students.length} of {seats.toLocaleString("en-US")} seats</span>}
            {searching || query ? (
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onBlur={() => { if (!query) setSearching(false); }} onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setSearching(false); } }}
                placeholder="Search students" aria-label="Search students" data-testid="caseload-search" className="h-11 w-44 rounded-full border border-slate-200 px-4 text-sm outline-none focus:border-slate-400" />
            ) : (
              <button type="button" onClick={() => setSearching(true)} aria-label="Search students" title="Search" data-testid="caseload-search" className="grid h-11 w-11 place-items-center rounded-full text-sky-700 hover:bg-slate-100"><Search className="h-[18px] w-[18px]" /></button>
            )}
            <button type="button" onClick={() => setSort(sort === "soonest" ? "latest" : sort === "latest" ? "name" : "soonest")} title={`Sort: ${SORT_WORD[sort]}`} data-testid="caseload-sort"
              className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-sky-700 hover:bg-slate-100"><ArrowUpDown className="h-[18px] w-[18px]" /><span className="hidden sm:inline">{SORT_WORD[sort]}</span></button>
            <div className="inline-flex rounded-full border border-slate-200 p-0.5" role="group" aria-label="Show as">
              <button type="button" onClick={() => pickView("cards")} aria-pressed={view === "cards"} aria-label="Cards" title="Cards" className={`grid h-10 w-10 place-items-center rounded-full ${view === "cards" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}><LayoutGrid className="h-4 w-4" /></button>
              <button type="button" onClick={() => pickView("list")} aria-pressed={view === "list"} aria-label="List" title="List" className={`grid h-10 w-10 place-items-center rounded-full ${view === "list" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}><ListIcon className="h-4 w-4" /></button>
            </div>
            {unlisted.length > 0 && <button type="button" onClick={() => setFromClasses(unlisted)} data-testid="caseload-from-classes"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
              <Users className="h-4 w-4" /> Add students from my classes ({unlisted.length})
            </button>}
            <button type="button" onClick={() => setAddOpen(true)} disabled={full} data-testid="caseload-add-open"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Plus className="h-4 w-4" /> Add student
            </button>
          </div>
        </div>
        {supCount > 0 && (
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Caseload or supplementary">
            <button type="button" onClick={() => setKind("all")} aria-pressed={kind === "all"} className={pill(kind === "all")}>Everyone {workspace.students.length}</button>
            <button type="button" onClick={() => setKind("caseload")} aria-pressed={kind === "caseload"} className={pill(kind === "caseload")}>Caseload {workspace.students.length - supCount}</button>
            <button type="button" onClick={() => setKind("supplementary")} aria-pressed={kind === "supplementary"} className={pill(kind === "supplementary")} data-testid="caseload-kind-supplementary">Supplementary {supCount}</button>
          </div>
        )}
        {areas.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by area">
            <button type="button" onClick={() => setArea("all")} aria-pressed={area === "all"} className={pill(area === "all")}>All {workspace.students.length}</button>
            {areas.map((a) => (
              <button key={a} type="button" onClick={() => setArea(a)} aria-pressed={area === a} className={pill(area === a)}>{a}</button>
            ))}
          </div>
        )}
      </section>
      {fromClasses && (
        <HubModal title="Add students from my classes" size="lg" closeOnBackdrop onClose={() => setFromClasses(null)}>
          <p className="mb-3 text-sm text-slate-600">These students are in your class notes, lessons, schedules, grades or other tabs but have no profile yet. They're added as <span className="font-semibold">supplementary</span> students: a full profile and every student list, left out of IEP lists. You can move anyone to your caseload later.</p>
          <div className="mb-2 flex gap-2 text-xs"><button type="button" className="font-semibold text-teal-800 underline" onClick={() => setFromClasses(unlisted)}>Select all</button><button type="button" className="font-semibold text-slate-600 underline" onClick={() => setFromClasses([])}>Select none</button></div>
          <div className="grid max-h-[50vh] grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2" data-testid="from-classes-list">
            {unlisted.map((n) => { const on = fromClasses.includes(n); return (
              <label key={n} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm text-slate-800 hover:bg-slate-50"><input type="checkbox" className="h-5 w-5" checked={on} onChange={() => setFromClasses(on ? fromClasses.filter((x) => x !== n) : [...fromClasses, n])} />{n}</label>); })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <PrimaryButton type="button" disabled={!fromClasses.length} data-testid="from-classes-add" onClick={() => {
              const names = fromClasses;
              let result = { added: 0, full: false };
              setWorkspace((p) => { const r = addSupplementary(p, names, id, seats); result = r; return r.workspace; });
              setFromClasses(null);
              setKind("supplementary");
              window.setTimeout(() => setAddError(result.full ? "Your plan's student seats filled up before everyone was added." : ""), 0);
            }}><Plus className="h-4 w-4" /> Add {fromClasses.length} as supplementary</PrimaryButton>
            <GhostButton onClick={() => setFromClasses(null)}>Cancel</GhostButton>
          </div>
        </HubModal>
      )}
      {addOpen && (
        <HubModal title="Add a student" size="lg" closeOnBackdrop onClose={() => setAddOpen(false)}>
        {full && (
          <div className="mb-4 flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <span>Your plan covers {seats!.toLocaleString("en-US")} students, and your caseload is full.</span>
            <a href="#/billing" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white">Add {PLANS.hub.studentsPerBlock} more</a>
          </div>
        )}
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Field placeholder="Student name" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setAddError(""); }} required aria-label="Student name" aria-invalid={!!addError} />
          <Field placeholder="Grade" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} />
          <LevelSelect placeholder="Reading level" value={form.readingLevel} onChange={(v) => setForm({ ...form, readingLevel: v })} aria-label="Reading level" />
          <LevelSelect placeholder="Math level" value={form.mathLevel} onChange={(v) => setForm({ ...form, mathLevel: v })} aria-label="Math level" />
          <PronounSelect value={form.pronouns || ""} onChange={(v) => setForm({ ...form, pronouns: v || undefined })} aria-label="Pronouns" />
          <Labeled label="IEP deadline"><Field type="date" value={form.iepDate} onChange={(e) => setForm({ ...form, iepDate: e.target.value })} /></Labeled>
          <Labeled label="Reevaluation deadline"><Field type="date" value={form.reevalDate} onChange={(e) => setForm({ ...form, reevalDate: e.target.value })} /></Labeled>
          <Field placeholder="Accommodations" value={form.accommodations} onChange={(e) => setForm({ ...form, accommodations: e.target.value })} className="md:col-span-2" />
          <TextArea placeholder="Quick notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="md:col-span-4" />
          <div className="rounded-2xl border border-slate-200 bg-slate-50 md:col-span-4" data-testid="hub-student-more">
            {/* Once something is typed in it, it stays open, so nothing is saved that can't be seen. */}
            <button type="button" aria-expanded={moreOpen} disabled={moreFilled} onClick={() => setMore(!more)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-slate-800 sm:px-4" data-testid="hub-student-more-toggle">
              <span>Disabilities and IEP team <span className="font-normal text-slate-500">(optional)</span></span>
              {!moreFilled && <span className="shrink-0 font-medium text-teal-800 underline decoration-teal-200 underline-offset-4">{moreOpen ? "Hide" : "Add"}</span>}
            </button>
            {moreOpen && <div className="border-t border-slate-200 p-3 sm:p-4"><StudentTeamFields details={form} onDetails={(change) => { setForm((p) => ({ ...p, ...change })); setAddError(""); }} draft={formTeam} onDraft={(draft) => { setFormTeam(draft); setAddError(""); }} contacts={workspace.spedContacts} /></div>}
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700 md:col-span-4">
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={!!form.supplementary} onChange={(e) => setForm({ ...form, supplementary: e.target.checked || undefined })} data-testid="student-supplementary" />
            <span><span className="font-semibold">Supplementary student</span> <span className="text-slate-500">(not on my IEP caseload, like a gen ed student in a push-in class: a full profile, left out of IEP lists)</span></span>
          </label>
          {addError && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 md:col-span-4" role="alert">{addError}</div>}
          <div className="md:col-span-4"><PrimaryButton type="submit"><Plus className="h-4 w-4" /> Add student</PrimaryButton></div>
        </form>
        </HubModal>
      )}
      {editing && (() => { const s = workspace.students.find((x) => x.id === editing.id); return s ? (
        <div className="mt-6 min-w-0">
          <Card key={s.id} title={`Edit ${s.name}`}>
            <form onSubmit={saveEdit} onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); }} className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="hub-student-edit-form">
              <Labeled label="Student name"><Field value={editing.form.name} onChange={(e) => typed({ name: e.target.value })} required autoFocus={editing.start === "name"} /></Labeled>
              <Labeled label="Grade"><Field value={editing.form.grade} onChange={(e) => typed({ grade: e.target.value })} /></Labeled>
              <Labeled label="Reading level"><LevelSelect value={editing.form.readingLevel} onChange={(v) => typed({ readingLevel: v })} /></Labeled>
              <Labeled label="Math level"><LevelSelect value={editing.form.mathLevel} onChange={(v) => typed({ mathLevel: v })} /></Labeled>
              <Labeled label="Pronouns"><PronounSelect value={editing.form.pronouns || ""} onChange={(v) => typed({ pronouns: v || undefined })} /></Labeled>
              <Labeled label="IEP deadline"><Field type="date" value={editing.form.iepDate} onChange={(e) => typed({ iepDate: e.target.value })} /></Labeled>
              <Labeled label="Reevaluation deadline"><Field type="date" value={editing.form.reevalDate} onChange={(e) => typed({ reevalDate: e.target.value })} /></Labeled>
              <Labeled label="Accommodations" className="sm:col-span-2"><Field value={editing.form.accommodations} onChange={(e) => typed({ accommodations: e.target.value })} /></Labeled>
              <Labeled label="Quick notes" className="sm:col-span-2"><TextArea value={editing.form.notes} onChange={(e) => typed({ notes: e.target.value })} /></Labeled>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2 sm:p-4">
                <div className="mb-3 text-sm font-semibold text-slate-800">Disabilities and IEP team <span className="font-normal text-slate-500">(optional)</span></div>
                <StudentTeamFields details={editing.form} onDetails={typed} draft={editing.team} onDraft={(team) => setEditing((now) => (now ? { ...now, team, error: "" } : now))} contacts={workspace.spedContacts} autoFocus={editing.start === "team"} />
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700 sm:col-span-2">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={!!editing.form.supplementary} onChange={(e) => typed({ supplementary: e.target.checked || undefined })} />
                <span><span className="font-semibold">Supplementary student</span> <span className="text-slate-500">(not on my IEP caseload)</span></span>
              </label>
              {following > 0 && (
                <p className="text-sm text-slate-600 sm:col-span-2">
                  {following === 1 ? "1 record" : `${following} records`} for {s.name} in your other tabs will show the new name too.
                </p>
              )}
              {editing.error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{editing.error}</div>}
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <PrimaryButton type="submit"><Save className="h-4 w-4" /> Save changes</PrimaryButton>
                <GhostButton onClick={() => setEditing(null)}>Cancel</GhostButton>
              </div>
            </form>
          </Card>
        </div>) : null; })()}
      {view === "cards" ? (
        <div className="mt-6 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" data-testid="caseload-cards">
          {shown.length ? shown.map((s) => { const r = nextReview(s, today); const u = urgency(r ? r.days : null); return (
            <div key={s.id} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:shadow-[0_6px_18px_rgba(15,23,42,0.10)]" data-focus={`student:${s.id}`}>
              <button type="button" onClick={() => setProfileId(s.id)} aria-label={`Open everything for ${s.name}`} data-testid={`hub-student-row-${s.id}`} className="block w-full text-left">
                <span aria-hidden="true" className="block h-[118px] w-full" style={{ background: COVERS[coverFor(s)].css }} />
                <span className="block px-4 pb-4 pt-3">
                  <span className="block text-[17px] font-semibold leading-snug text-slate-900">
                    {s.name}{r ? ` ${r.kind}` : ""}
                    {s.supplementary && <span className="ml-2 inline-block rounded-full bg-sky-50 px-2 py-0.5 align-middle text-[10.5px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-sky-200">Supplementary</span>}
                  </span>
                  {r ? <>
                    <span className={`mt-3 flex items-center gap-2 text-[14px] ${u === "overdue" ? "font-semibold text-red-700" : u === "soon" ? "font-semibold text-amber-800" : "text-slate-700"}`}>
                      <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${u === "overdue" ? "bg-red-600" : u === "soon" ? "bg-amber-500" : u === "near" ? "bg-sky-500" : "bg-emerald-500"}`} />
                      {daysWord(r.days)}
                    </span>
                    <span className="mt-2 block text-[14px] text-slate-700">{longDate(r.date)}</span>
                  </> : <span className="mt-3 block text-[14px] text-slate-500">No IEP or reevaluation date yet</span>}
                  {mOf(s.name).owed > 0 && <span className="mt-3 block h-[4px] overflow-hidden rounded-full bg-slate-100" title={`${mOf(s.name).met} of ${mOf(s.name).owed} minutes this week`}><span className="block h-full rounded-full" style={{ width: `${mOf(s.name).pct}%`, background: mOf(s.name).short ? "#c2410c" : "var(--hub-accent, #5b3be0)" }} /></span>}
                </span>
              </button>
              <button type="button" onClick={() => setOpenId(s.id)} aria-label={`Quick details for ${s.name}`} title="More" data-testid={`hub-student-quick-${s.id}`}
                className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-lg bg-white/90 text-slate-700 shadow-sm opacity-100 transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </div>); }) : <div className="col-span-full"><Empty>{query ? `No students match "${query}".` : "Add students to start your caseload."}</Empty></div>}
          {(() => { const s = workspace.students.find((x) => x.id === openId); return s && !editing ? (
            <HubModal title={s.name} size="lg" closeOnBackdrop onClose={() => setOpenId(null)}>
              <div className="mb-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Cover</div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Cover">
                  {COVERS.map((c, i) => <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={coverFor(s) === i} onClick={() => setWorkspace((p) => ({ ...p, students: p.students.map((x) => x.id === s.id ? { ...x, cover: i } : x) }))}
                    className={`h-10 w-14 rounded-lg ring-offset-2 ${coverFor(s) === i ? "ring-2 ring-slate-900" : "ring-1 ring-slate-200"}`} style={{ background: c.css }} />)}
                </div>
              </div>
              {quick(s)}
            </HubModal>) : null; })()}
        </div>
      ) : (
      <div className="mt-4 min-w-0">
        {shown.length ? shown.map((s) => (
          <div key={s.id} className="border-b border-slate-100">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setProfileId(s.id)} aria-label={`Open everything for ${s.name}`}
                data-testid={`hub-student-row-${s.id}`}
                className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 text-left">
                <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-[12.5px] font-bold"
                  style={{ background: tintFor(mOf(s.name).area).bg, color: tintFor(mOf(s.name).area).ink }}>
                  {s.name.split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2"><span className="truncate text-[15px] font-semibold text-slate-900">{s.name}</span>{s.supplementary && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-sky-200">Supplementary</span>}</span>
                  <span className="block truncate text-[12.5px] text-slate-600">
                    {[s.grade && `Grade ${s.grade}`, mOf(s.name).area, mOf(s.name).owed > 0 ? `${mOf(s.name).owed}/wk` : ""].filter(Boolean).join(" · ") || "No details yet"}
                  </span>
                </span>
                {mOf(s.name).owed > 0 && (
                  <span className="w-[66px] flex-none text-right">
                    <span className={`hub-figure block text-[13px] ${mOf(s.name).short ? "text-[#9a3412]" : "text-slate-900"}`}>{mOf(s.name).met}/{mOf(s.name).owed}</span>
                    <span className="mt-1.5 block h-[4px] overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full" style={{ width: `${mOf(s.name).pct}%`, background: mOf(s.name).short ? "#c2410c" : "var(--hub-accent, #5b3be0)" }} />
                    </span>
                  </span>
                )}
              </button>
              <button type="button" onClick={() => setOpenId(openId === s.id ? null : s.id)} aria-expanded={openId === s.id} aria-label={`Quick details for ${s.name}`} title="Quick details"
                className="grid h-11 w-11 flex-none place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700" data-testid={`hub-student-quick-${s.id}`}>
                <ChevronDown className={`h-4 w-4 transition-transform ${openId === s.id ? "" : "-rotate-90"}`} />
              </button>
            </div>
            {openId === s.id && quick(s)}
          </div>
        )) : <Empty>{query ? `No students match "${query}".` : "Add students to start your caseload."}</Empty>}
      </div>
      )}
    </>
  );
}

/** A heading with a button beside it; the form it holds opens over the page rather than
 *  sitting open on it. The form closes the pop-up when it is submitted. */
function AddCard({ title, label, children }: { title: string; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <section className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
          <h2 className="hub-card-title font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={() => setOpen(true)} data-testid={`add-card-${label.toLowerCase().replace(/\s+/g, "-")}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700">
            <Plus className="h-4 w-4" /> {label}
          </button>
        </div>
      </section>
      {open && (
        <HubModal title={title} size="lg" closeOnBackdrop onClose={() => setOpen(false)}>
          <div onSubmit={() => setOpen(false)}>{children}</div>
        </HubModal>
      )}
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 text-slate-700">{value}</div></div>;
}

function Meetings({ workspace, setWorkspace, remove, seats, studentOptions, token, makeId, account }: SectionProps & { seats: number | null; studentOptions: () => ReactNode; token: string | null; makeId: () => string; account: { name: string; email: string } }) {
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [pollStart, setPollStart] = useState<PollStart>(null);
  const [wizard, setWizard] = useState<WizardState | null>(null);
  return (
    <>
      <Card title="IEP, reevaluation & meeting timeline" right={<div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setAddStudentOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal-300 px-4 text-sm font-semibold text-teal-800 hover:bg-teal-50" data-testid="iep-add-student-open"><Plus className="h-4 w-4" /> Add student</button>
        <PrimaryButton onClick={() => setWizard({ step: 1, meetingId: null })}><Plus className="h-4 w-4" /> Add meeting</PrimaryButton>
      </div>}>
        <p className="text-sm text-slate-600">Tap “Add meeting”. A short guide walks you through the steps, from picking a time with everyone to sending the final copy. You can skip any step and come back to it.</p>
      </Card>
      <Card title="Timeline">
        {workspace.meetings.length ? <div className="space-y-2">{[...workspace.meetings].sort((a,b)=>Number(a.done)-Number(b.done)||dateValue(a.date)-dateValue(b.date)).map((m) => (
          <div key={m.id} className="flex items-start gap-3 border-b border-slate-100 py-4 sm:items-center">
            <div className="w-11 flex-none text-center">
              <div className={`hub-figure text-[20px] leading-none ${m.done ? "text-slate-400" : "text-slate-900"}`}>{m.date ? Number(m.date.slice(8, 10)) : "—"}</div>
              <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.1em] text-slate-500">
                {m.date ? new Date(`${m.date}T12:00:00`).toLocaleDateString(undefined, { month: "short" }) : ""}
              </div>
            </div>
            <span aria-hidden="true" className="w-[3px] flex-none self-stretch rounded-full" style={{ background: m.done ? "#e4e0ef" : m.date && m.date <= TODAY() ? "#c2410c" : "var(--hub-accent, #5b3be0)" }} />
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={m.done} onChange={() => setWorkspace((p) => ({ ...p, meetings: p.meetings.map((x) => x.id === m.id ? { ...x, done: !x.done } : x) }))} />
            <div className="min-w-0 flex-1">
              <div className={`font-semibold ${m.done ? "text-slate-400 line-through" : ""}`}>{m.student} · {m.type}</div>
              <div className="mt-1 text-sm text-slate-500">{m.date ? `${friendlyDate(m.date, TODAY())}${m.date >= TODAY() ? ` (${relativeDays(m.date, TODAY())})` : ""}` : "No meeting date yet"}{m.time ? ` · ${clock12(m.time)}` : ""}{m.room ? ` · ${m.room}` : ""}{m.notes ? ` · ${m.notes}` : ""}</div>
              {meetingDeadline(workspace, m) && <div className="mt-0.5 text-xs font-medium text-slate-600" data-testid="meeting-deadline">{deadlineLabel(m.type).replace(/ date$/, "")}: {friendlyDate(meetingDeadline(workspace, m), TODAY())}{!m.done && meetingDeadline(workspace, m) >= TODAY() ? ` (${relativeDays(meetingDeadline(workspace, m), TODAY())})` : ""}</div>}
              <button type="button" onClick={() => setWizard({ step: resumeStep(m.plan, !!m.date), meetingId: m.id })} className="mt-1 mr-4 min-h-11 text-sm font-medium text-teal-800 underline decoration-teal-200 underline-offset-4" data-testid="open-steps">{stepsDone(m.plan) ? `Steps: ${stepsDone(m.plan)} of ${STEP_COUNT} done` : "Start the steps"}</button>
              {!m.done && <button type="button" onClick={() => setPollStart({ meetingId: m.id, title: `${m.type}${m.student ? ` for ${m.student.split(" ")[0]}` : ""}` })} className="mt-1 min-h-11 text-sm font-medium text-teal-800 underline decoration-teal-200 underline-offset-4">Find a time with everyone</button>}
              <ItemConnections kind="meeting" id={m.id} text={`${m.student} ${m.type} ${m.notes}`} setWorkspace={(u) => setWorkspace((p) => u(p))} focusKey="arise-meeting-focus" />
            </div>
            <PinButton workspace={workspace} setWorkspace={setWorkspace} kind="meeting" refId={m.id} title={`${m.student} ${m.type}`} makeId={makeId} />
            <button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("meetings", m.id)}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}</div> : <Empty>No meetings added.</Empty>}
      </Card>
      {addStudentOpen && <HubModal title="Add student to IEP & Meetings" size="lg" closeOnBackdrop onClose={() => setAddStudentOpen(false)}>
        <HubQuickAddStudent workspace={workspace} setWorkspace={setWorkspace} makeId={makeId} seats={seats} onCancel={() => setAddStudentOpen(false)} onAdded={() => setAddStudentOpen(false)} />
      </HubModal>}
      <HubMeetingPolls token={token} workspace={workspace} setWorkspace={setWorkspace} seats={seats} makeId={makeId} start={pollStart} onStarted={() => setPollStart(null)} account={account} wizard={wizard} setWizard={setWizard} studentOptions={studentOptions} />
    </>
  );
}

function Arise({ workspace, setWorkspace, remove, studentOptions }: SectionProps & { studentOptions: () => ReactNode }) {
  const [form, setForm] = useState({ student: "", book: "", score: "", points: "", date: TODAY() });
  function add(e: FormEvent) {
    e.preventDefault();
    setWorkspace((p) => ({ ...p, ariseRecords: [{ id: id(), ...form }, ...p.ariseRecords] }));
    setForm({ student: "", book: "", score: "", points: "", date: TODAY() });
  }
  return (
    <>
      <AddCard title="A.R.I.S.E. reading records" label="Add record">
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <Select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })} required>{studentOptions()}</Select>
          <Field placeholder="Book / text" value={form.book} onChange={(e) => setForm({ ...form, book: e.target.value })} className="md:col-span-2" required />
          <Field placeholder="Score" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} />
          <Field placeholder="Points" value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} />
          <Field type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Add record</PrimaryButton>
        </form>
      </AddCard>
      <Card title="Reading history">
        {workspace.ariseRecords.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="pb-2">Student</th><th>Book</th><th>Score</th><th>Points</th><th>Date</th><th /></tr></thead><tbody>{workspace.ariseRecords.map((r) => <tr key={r.id} className="border-t border-slate-100"><td className="py-3 font-medium">{r.student}</td><td>{r.book}</td><td>{r.score}</td><td>{r.points}</td><td>{r.date}</td><td><button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("ariseRecords", r.id)}><Trash2 className="h-4 w-4" /></button></td></tr>)}</tbody></table></div> : <Empty>No A.R.I.S.E. records yet.</Empty>}
      </Card>
    </>
  );
}

function Behavior({ workspace, setWorkspace, remove, studentOptions, totals }: SectionProps & { studentOptions: (all?: boolean) => ReactNode; totals: Record<string, number> }) {
  const [form, setForm] = useState({ student: "", points: 1, reason: "", date: TODAY() });
  function add(e: FormEvent) {
    e.preventDefault();
    setWorkspace((p) => ({ ...p, behavior: [{ id: id(), ...form, points: Number(form.points) || 0 }, ...p.behavior] }));
    setForm({ student: "", points: 1, reason: "", date: TODAY() });
  }
  return (
    <>
      <AddCard title="Behavior points" label="Record points">
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <Select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })} required>{studentOptions(true)}</Select>
          <Field type="number" value={form.points} onChange={(e) => setForm({ ...form, points: Number(e.target.value) })} />
          <Field placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="md:col-span-2" />
          <Field type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Record points</PrimaryButton>
        </form>
      </AddCard>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,.7fr)_1.3fr]">
        <Card title="Totals">
          {Object.keys(totals).length ? <div className="space-y-2">{Object.entries(totals).sort((a,b)=>b[1]-a[1]).map(([name,total]) => <div key={name} className="flex justify-between rounded-xl bg-slate-50 px-3 py-2"><span>{name}</span><strong>{total > 0 ? "+" : ""}{total}</strong></div>)}</div> : <Empty>No points yet.</Empty>}
        </Card>
        <Card title="Point history">
          {workspace.behavior.length ? <div className="space-y-2">{workspace.behavior.map((b) => <div key={b.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><div className={`w-12 text-center text-lg font-bold ${b.points >= 0 ? "text-emerald-600" : "text-red-600"}`}>{b.points >= 0 ? "+" : ""}{b.points}</div><div className="min-w-0 flex-1"><div className="font-medium">{b.student}</div><div className="text-xs text-slate-500">{b.reason || "No reason"} · {b.date}</div></div><button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("behavior", b.id)}><Trash2 className="h-4 w-4" /></button></div>)}</div> : <Empty>No behavior points yet.</Empty>}
        </Card>
      </div>
    </>
  );
}

/** What a teacher kept in the old Attendance and Gradebook lists, under the new plugin, until they no longer need it. */
function EarlierRecords({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <section className="mt-6 rounded-2xl border border-[#e7e8f0] bg-white p-5 dark:border-white/10 dark:bg-white/[.03]">
    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-sm font-semibold text-slate-900 dark:text-white">{open ? "Hide" : "Show"} {label}</button>
    {open && <div className="mt-4">{children}</div>}
  </section>;
}

function Attendance({ workspace, setWorkspace, remove, studentOptions, exportAttendance }: SectionProps & { studentOptions: () => ReactNode; exportAttendance: () => void }) {
  const [form, setForm] = useState<{ student: string; date: string; status: AttendanceEntry["status"]; className: string }>({ student: "", date: TODAY(), status: "Present", className: "" });
  function add(e: FormEvent) {
    e.preventDefault();
    setWorkspace((p) => ({ ...p, attendance: [{ id: id(), ...form }, ...p.attendance] }));
  }
  return (
    <>
      <Card title="Attendance" right={<GhostButton onClick={exportAttendance}>Export CSV</GhostButton>}>
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <Select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })} required>{studentOptions()}</Select>
          <Field type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <Field placeholder="Class / block" value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} />
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceEntry["status"] })}><option>Present</option><option>Absent</option><option>Tardy</option><option>Excused</option></Select>
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Mark</PrimaryButton>
        </form>
      </Card>
      <Card title="Attendance log">
        {workspace.attendance.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="pb-2">Date</th><th>Student</th><th>Class</th><th>Status</th><th /></tr></thead><tbody>{workspace.attendance.map((a) => <tr key={a.id} className="border-t border-slate-100"><td className="py-3">{a.date}</td><td className="font-medium">{a.student}</td><td>{a.className}</td><td>{a.status}</td><td><button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("attendance", a.id)}><Trash2 className="h-4 w-4" /></button></td></tr>)}</tbody></table></div> : <Empty>No attendance entries yet.</Empty>}
      </Card>
    </>
  );
}

function Gradebook({ workspace, setWorkspace, remove, studentOptions }: SectionProps & { studentOptions: () => ReactNode }) {
  const [assignment, setAssignment] = useState({ title: "", category: "Classwork", points: 10, date: TODAY() });
  const [score, setScore] = useState({ assignmentId: "", student: "", score: "", missing: false, excused: false });
  function addAssignment(e: FormEvent) {
    e.preventDefault();
    if (!assignment.title.trim()) return;
    setWorkspace((p) => ({ ...p, assignments: [...p.assignments, { id: id(), ...assignment, points: Number(assignment.points) || 0 }] }));
    setAssignment({ title: "", category: "Classwork", points: 10, date: TODAY() });
  }
  function addScore(e: FormEvent) {
    e.preventDefault();
    if (!score.assignmentId || !score.student) return;
    setWorkspace((p) => ({ ...p, gradeScores: [...p.gradeScores, { id: id(), assignmentId: score.assignmentId, student: score.student, score: score.score === "" ? null : Number(score.score), missing: score.missing, excused: score.excused }] }));
    setScore({ assignmentId: "", student: "", score: "", missing: false, excused: false });
  }
  const averages = workspace.students.map((student) => {
    const rows = workspace.gradeScores.filter((g) => g.student === student.name && !g.excused && !g.missing && g.score != null);
    let earned = 0, possible = 0;
    for (const row of rows) {
      const a = workspace.assignments.find((x) => x.id === row.assignmentId);
      if (!a) continue;
      earned += Number(row.score || 0); possible += Number(a.points || 0);
    }
    return { student: student.name, average: possible ? Math.round((earned / possible) * 100) : null };
  });
  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Assignments">
          <form onSubmit={addAssignment} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field placeholder="Assignment" value={assignment.title} onChange={(e) => setAssignment({ ...assignment, title: e.target.value })} required />
            <Select value={assignment.category} onChange={(e) => setAssignment({ ...assignment, category: e.target.value })}><option>Classwork</option><option>Quiz</option><option>Test</option><option>Homework</option><option>Project</option></Select>
            <Field type="number" min="0" value={assignment.points} onChange={(e) => setAssignment({ ...assignment, points: Number(e.target.value) })} />
            <Field type="date" value={assignment.date} onChange={(e) => setAssignment({ ...assignment, date: e.target.value })} />
            <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Add assignment</PrimaryButton>
          </form>
          <div className="mt-4 space-y-2">{workspace.assignments.map((a) => <div key={a.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm"><div><div className="font-medium">{a.title}</div><div className="text-xs text-slate-500">{a.category} · {a.points} pts · {a.date}</div></div><button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("assignments", a.id)}><Trash2 className="h-4 w-4" /></button></div>)}</div>
        </Card>
        <Card title="Enter score">
          <form onSubmit={addScore} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select value={score.assignmentId} onChange={(e) => setScore({ ...score, assignmentId: e.target.value })} required><option value="">Choose assignment</option>{workspace.assignments.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</Select>
            <Select value={score.student} onChange={(e) => setScore({ ...score, student: e.target.value })} required>{studentOptions()}</Select>
            <Field type="number" placeholder="Points earned" value={score.score} onChange={(e) => setScore({ ...score, score: e.target.value })} />
            <div className="flex min-h-11 flex-wrap items-center gap-4 rounded-xl border border-slate-200 px-3 py-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" checked={score.missing} onChange={(e) => setScore({ ...score, missing: e.target.checked })} /> Missing</label><label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" checked={score.excused} onChange={(e) => setScore({ ...score, excused: e.target.checked })} /> Excused</label></div>
            <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Save score</PrimaryButton>
          </form>
        </Card>
      </div>
      <Card title="Student averages">
        {averages.length ? <div className="grid grid-cols-1 gap-2 md:grid-cols-3">{averages.map((a) => <div key={a.student} className="rounded-xl bg-slate-50 p-4"><div className="font-medium">{a.student}</div><div className="mt-1 text-2xl font-bold">{a.average == null ? "—" : `${a.average}%`}</div></div>)}</div> : <Empty>Add students to see grade averages.</Empty>}
      </Card>
    </>
  );
}

function Parents({ workspace, setWorkspace, remove, studentOptions }: SectionProps & { studentOptions: () => ReactNode }) {
  const [form, setForm] = useState({ student: "", guardian: "", message: "", status: "Sent", date: TODAY() });
  function add(e: FormEvent) {
    e.preventDefault();
    if (!form.message.trim()) return;
    setWorkspace((p) => ({ ...p, parentLogs: [{ id: id(), ...form }, ...p.parentLogs] }));
    setForm({ student: "", guardian: "", message: "", status: "Sent", date: TODAY() });
  }
  return (
    <>
      <HubParentUpdate workspace={workspace} setWorkspace={setWorkspace} today={TODAY()} makeId={id} />
      <AddCard title="Parent communication" label="Log contact">
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })}>{studentOptions()}</Select>
          <Field placeholder="Parent / guardian" value={form.guardian} onChange={(e) => setForm({ ...form, guardian: e.target.value })} />
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option>Sent</option><option>Called</option><option>Left voicemail</option><option>Replied</option><option>Acknowledged</option><option>Needs follow-up</option></Select>
          <Field type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <TextArea placeholder="Message / class feed post / contact note" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="md:col-span-4" />
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Save contact log</PrimaryButton>
        </form>
      </AddCard>
      <Card title="Contact log">
        {workspace.parentLogs.length ? <div className="space-y-3">{workspace.parentLogs.map((p) => <div key={p.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex justify-between gap-3"><div><div className="font-semibold">{p.student || "General"} · {p.guardian || "Guardian"}</div><div className="text-xs text-slate-500">{p.status} · {p.date}</div></div><button aria-label="Delete" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("parentLogs", p.id)}><Trash2 className="h-4 w-4" /></button></div><p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{p.message}</p></div>)}</div> : <Empty>No parent communication saved yet.</Empty>}
      </Card>
    </>
  );
}

// Student schedules: the schedules first; reading one with AI and adding a class are two buttons that open above them.
function Schedules({ workspace, setWorkspace, remove, studentOptions, warnings, seats, reader }: SectionProps & { studentOptions: () => ReactNode; warnings: ScheduleClash[]; seats: number | null; reader: ReactNode }) {
  const [form, setForm] = useState({ student: "", day: "Monday", start: "08:00", end: "08:30", label: "" });
  const [panel, setPanel] = useState<"" | "ai" | "add">(() => (workspace.schedules.length ? "" : "ai"));
  function add(e: FormEvent) {
    e.preventDefault();
    setWorkspace((p) => ({ ...p, schedules: [...p.schedules, { id: id(), ...form }] }));
    setForm({ student: "", day: "Monday", start: "08:00", end: "08:30", label: "" });
  }
  const pill = (v: "ai" | "add", icon: ReactNode, label: string) => <button type="button" onClick={() => setPanel(panel === v ? "" : v)} aria-expanded={panel === v} data-testid={`schedules-${v}`}
    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold ${panel === v ? "bg-slate-950 text-white" : "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{icon}{label}</button>;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {pill("ai", <Sparkles className="h-4 w-4" />, "Read a schedule with AI")}
        {pill("add", <Plus className="h-4 w-4" />, "Add a class")}
      </div>
      {panel === "ai" && reader}
      {panel === "add" && <Card title="Add a class yourself">
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="flex gap-1.5 md:col-span-1"><Select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })} required>{studentOptions()}</Select>
            <AddStudentButton workspace={workspace} setWorkspace={setWorkspace} makeId={id} seats={seats} label="" className="inline-flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onAdded={(name) => setForm((f) => ({ ...f, student: name }))} /></div>
          <Select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })}><option>Monday</option><option>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option></Select>
          <Field type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
          <Field type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
          <Field placeholder="Class / service" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Add block</PrimaryButton>
        </form>
      </Card>}
      {/* Closed with X: stays closed until a clash shows up that wasn't there when it was closed. */}
      {warnings.some((c) => !(((workspace as any).scheduleClashHide as string[] | undefined) ?? []).includes(c.key)) && <ScheduleClashes clashes={warnings}
        onFine={(key) => setWorkspace((w) => ({ ...w, scheduleOk: [...(((w as any).scheduleOk as string[]) ?? []), key].slice(-300) } as any))}
        onClose={() => setWorkspace((w) => ({ ...w, scheduleClashHide: warnings.map((c) => c.key).slice(-300) } as any))} />}
      <HubScheduleBoard workspace={workspace} setWorkspace={setWorkspace} />
    </>
  );
}

function Emails({ workspace, setWorkspace, remove, toast, onViewTasks, openId }: SectionProps & { toast: (text: string, actions?: ToastAction[]) => void; onViewTasks: () => void; openId?: string | null }) {
  // The email opened from a to-do is shown and scrolled to.
  useEffect(() => {
    if (!openId) return;
    const timer = window.setTimeout(() => document.querySelector(`[data-email-id="${CSS.escape(openId)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => window.clearTimeout(timer);
  }, [openId]);
  const [form, setForm] = useState({ from: "", subject: "", body: "", action: "", draft: "", date: TODAY() });
  // What to do with a new email as it is saved.
  const [also, setAlso] = useState({ todo: false, flag: false });
  const [filter, setFilter] = useSavedChoice<EmailFilter>("hub-email-filter", "all", ["all", "flagged", "todo"]);
  const counts = emailCounts(workspace);
  const shown = arrangeEmails(workspace, filter);
  const added = (text: string) => toast(text, [{ label: "View", run: onViewTasks }]);
  function add(e: FormEvent) {
    e.preventDefault();
    if (!form.body.trim() && !form.subject.trim()) return;
    const emailId = id(), taskId = id();
    const email = { id: emailId, ...form, ...(also.flag ? { flagged: true } : {}) };
    setWorkspace((p) => {
      const saved = { ...p, emails: [email, ...p.emails] };
      return also.todo ? addEmailToTasks(saved, emailId, () => taskId).workspace : saved;
    });
    if (also.todo) added("Saved, and added to Reminders & to-dos.");
    setForm({ from: "", subject: "", body: "", action: "", draft: "", date: TODAY() });
    setAlso({ todo: false, flag: false });
  }
  /** Puts a saved email on the to-do list (once: an email already waiting there is not added again). */
  function toTodo(emailId: string) {
    const result = addEmailToTasks(workspace, emailId, id);
    if (!result.added) return;
    setWorkspace((p) => addEmailToTasks(p, emailId, () => result.taskId!).workspace);
    added("Added to Reminders & to-dos.");
  }
  const chip = (active: boolean) => `inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold ${active ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;
  const act = "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50";
  return (
    <>
      <Card title="Email organizer">
        <p className="mb-4 text-sm text-slate-600">Paste important school emails here, pull out the action you need to take, and keep a reply draft beside it. Flag the ones that matter, or put them on your to-do list.</p>
        <form onSubmit={add} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Field placeholder="From" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
          <Field placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="md:col-span-2" />
          <Field type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <TextArea placeholder="Paste email here" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="md:col-span-2" />
          <TextArea placeholder="Action item / what I need to do" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} />
          <TextArea placeholder="Reply draft" value={form.draft} onChange={(e) => setForm({ ...form, draft: e.target.value })} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 md:col-span-4">
            <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700"><input type="checkbox" className="h-5 w-5 shrink-0" checked={also.todo} onChange={(e) => setAlso({ ...also, todo: e.target.checked })} data-testid="email-also-todo" /> Add it to my to-dos</label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700"><input type="checkbox" className="h-5 w-5 shrink-0" checked={also.flag} onChange={(e) => setAlso({ ...also, flag: e.target.checked })} data-testid="email-also-flag" /> Flag it</label>
          </div>
          <PrimaryButton type="submit"><Plus className="h-4 w-4" /> Save email</PrimaryButton>
        </form>
      </Card>
      <Card title="Saved emails">
        {workspace.emails.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
            <button type="button" className={chip(filter === "all")} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All <span className="opacity-70">{counts.all}</span></button>
            <button type="button" className={chip(filter === "flagged")} aria-pressed={filter === "flagged"} onClick={() => setFilter("flagged")}><Flag className="h-3.5 w-3.5" />Flagged <span className="opacity-70">{counts.flagged}</span></button>
            <button type="button" className={chip(filter === "todo")} aria-pressed={filter === "todo"} onClick={() => setFilter("todo")}><CheckSquare className="h-3.5 w-3.5" />On my to-do list <span className="opacity-70">{counts.todo}</span></button>
          </div>
        )}
        {shown.length ? (
          <div className="space-y-3">
            {shown.map((e) => {
              const task = emailTask(workspace, e.id);
              return (
                <div key={e.id} className={`scroll-mt-24 rounded-2xl border p-4 ${openId === e.id ? "border-teal-400 ring-2 ring-teal-200" : e.flagged ? "border-amber-300 bg-amber-50/60" : "border-slate-200"}`} data-testid="email-row" data-email-id={e.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="break-words font-semibold">{e.unread && <NewChip />}{e.flagged && <Flag className="mr-1 inline h-4 w-4 text-amber-600" aria-label="Flagged" />}{e.subject || "Untitled email"}</div><div className="text-xs text-slate-500">{e.from || "Unknown sender"} · {e.sent ? <>Sent {e.sent}</> : e.date}</div></div>
                    <button type="button" aria-label={`Delete ${e.subject || "email"}`} className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => remove("emails", e.id)}><Trash2 className="h-4 w-4" /></button>
                  </div>
                  {e.action && <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><strong>Action:</strong> {e.action}</div>}
                  {e.message ? (
                    <>
                      <details className="mt-3 text-sm text-slate-700" open={openId === e.id} onToggle={(ev) => { if ((ev.currentTarget as HTMLDetailsElement).open && e.unread) setWorkspace((p) => markEmailRead(p, e.id)); }} data-testid="email-message">
                        <summary className="cursor-pointer font-medium text-slate-700">Message</summary>
                        <EmailWords text={e.message} className="mt-2 leading-6" />
                      </details>
                      {e.body && e.body !== e.message && <details className="mt-2 text-sm text-slate-600"><summary className="cursor-pointer font-medium text-slate-500">Whole email, with the forwarding notes</summary><EmailWords text={e.body} className="mt-2 leading-6" /></details>}
                    </>
                  ) : e.body && <details className="mt-3 text-sm text-slate-600" open={openId === e.id} onToggle={(ev) => { if ((ev.currentTarget as HTMLDetailsElement).open && e.unread) setWorkspace((p) => markEmailRead(p, e.id)); }}><summary className="cursor-pointer font-medium text-slate-700">Original email</summary><EmailWords text={e.body} className="mt-2 leading-6" /></details>}
                  {e.draft && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><strong>Reply draft</strong><p className="mt-1 whitespace-pre-wrap">{e.draft}</p></div>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" aria-pressed={!!e.flagged} aria-label={`${e.flagged ? "Take the flag off" : "Flag"} ${e.subject || "this email"}`} onClick={() => setWorkspace((p) => toggleEmailFlag(p, e.id))} className={act} data-testid="email-flag"><Flag className={`h-4 w-4 ${e.flagged ? "text-amber-600" : ""}`} />{e.flagged ? "Flagged" : "Flag"}</button>
                    {task && !task.done
                      ? <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-teal-50 px-3 text-sm font-semibold text-teal-800" data-testid="email-on-list"><CheckSquare className="h-4 w-4" />On your to-do list</span>
                      : <button type="button" aria-label={`Add ${e.subject || "this email"} to my to-dos`} onClick={() => toTodo(e.id)} className={act} data-testid="email-to-todo"><Plus className="h-4 w-4" />{task ? "Add to my to-dos again" : "Add to my to-dos"}</button>}
                    {task?.done && <span className="text-xs font-medium text-slate-500" data-testid="email-done">Done on your to-do list</span>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : <Empty>{workspace.emails.length ? (filter === "flagged" ? "No flagged emails." : "No emails are waiting on your to-do list.") : "No emails saved yet."}</Empty>}
      </Card>
    </>
  );
}
