import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent, type ComponentType } from "react";
import { useScrollSpot } from "@/lib/scrollSpots";
import { trackStep } from "@/lib/userSteps";
import { keepWelcomeNudges } from "@/lib/welcomeNudges";
import { setLaunchHub } from "@/lib/launchBoard";
import { openMailLater } from "@/lib/mailOpen";
import { openMakerLater } from "@/lib/makerOpen";
import { useAppFeel } from "@/lib/appFeel";
import { haptic } from "@/lib/haptics";
import { NativeSheet, SheetGroup, SheetRow, SheetSwitch } from "@/components/NativeSheet";
import { friendlyDate } from "@shared/hubDates";
import { CalendarDays as SheetCalIcon, Clock as SheetClockIcon, Repeat as SheetRepeatIcon, List as SheetListIcon, Flag as SheetFlagIcon, ChevronsUpDown as SheetUpDown } from "lucide-react";
import { MenuTile } from "@/components/MenuTile";
import { groupMenu, isEssential as isMenuEssential, splitMenuEssentials } from "@shared/menuGroups";
import { PinStar, useOpenMenuGroups, closeAllMenuGroups, usePinnedPlugins } from "@/components/family-hub/MenuGroupHead";
import { fillDaily } from "@shared/dailySettings";
import { AI_LINK_EVENT, listenForDuoLinks, openAi } from "@/lib/duoLinks";
import { focusTask } from "@/lib/taskFocus";
import AllAccessPopup from "@/components/AllAccessPopup";
import ShareNews from "@/components/family-hub/ShareNews";
import { Redirect, useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import { BankBridgeContext, useBankFeed } from "@/lib/bankBridge";
import { BankReviewBanner, BankReviewSheet } from "@/components/bank/BankReview";
import { opensBankReview } from "@shared/bankFeed";
import { useTodoCloud } from "@/lib/useTodoCloud";
import { smartDate, smartLabel } from "@shared/smartDate";
import { REMINDERS_CONNECTED, appleRemindersAvailable, appleRemindersOn, readAppleReminders, rememberReminders, seenReminders, setAppleReminderDone, type PhoneReminder } from "@/lib/nativeAppleReminders";
import { useSavedChoice } from "@/lib/useSavedChoice";
import { useBackToStart } from "@/lib/useBackToStart";
import { useStayOnRefresh } from "@/lib/useStayOnRefresh";

import { goToReader, goToSignIn, readerNotInThisApp, rememberHub } from "@/lib/hubs";
import {
  ArrowLeft, CalendarDays, Check, CheckCircle2, CheckSquare,
  Circle, Clock3, FileUp, FolderPlus, Heart, Home, ListTodo,
  Pencil, Plus, Repeat2, Search, Sparkles, Trash2, Users, X,
  Sun, CalendarClock, CheckCheck, Download, ShieldCheck, Cloud, CloudOff, LogOut, RefreshCw, AlertCircle,
  CalendarRange, Smile, Vote, Bell, BookOpen, Pill as PillIcon, Plane, Wallet, StickyNote, Settings2, Moon, Apple, Target, Droplets, SmilePlus, Newspaper,
  ChevronUp, ChevronDown, MoreHorizontal, Save, NotebookPen, Hourglass, ShoppingCart, Wind, BookMarked, Quote, History, TrendingUp, Shuffle, HeartHandshake, BookOpenText, Link2,
  Puzzle,
  ShoppingBag,
  Folder as Folder, ChevronRight as ChevronRight,
  Archive, ArchiveRestore,
  Table, FolderOpen, QrCode,
  Lock, Rocket, Columns2,
} from "lucide-react";
import Randomizer from "@/components/family-hub/Randomizer";
import Relationships from "@/components/family-hub/Relationships";
import Dictionary from "@/components/family-hub/Dictionary";
import LinkPage from "@/components/family-hub/LinkPage";
import { LinkPageWidgetFeed } from "@/components/family-hub/LinkPageCard";
import DuoSetup, { duoSetupDone, rememberDuoSetupDone } from "@/components/DuoSetup";
import { fetchSeen } from "@/lib/seenOnce";
import { useLilacColor } from "@/lib/lilacColor";
import { useNativeBackdrop } from "@/lib/nativeBackdrop";
import LifePlanApp, { PLAN_FOCUS_KEY } from "@/components/family-hub/LifePlanApp";
import LinkedProfiles from "@/components/family-hub/LinkedProfiles";
import FamilyShared from "@/components/family-hub/FamilyShared";
import FamilyInvite, { type FamilyInviteInfo } from "@/components/family-hub/FamilyInvite";
import MoveBetweenHubs, { MoveAppButton } from "@/components/family-hub/MoveBetweenHubs";
import Recaps from "@/components/family-hub/Recaps";
import { useFamilyTransfer, useFamilyCopies } from "@/lib/useFamilyTransfer";
import type { HubWorkspace } from "@shared/hubMove";
import { JOIN_PENDING_KEY, linksApi } from "@/lib/profileLinks";
import { FP_JOIN_PENDING_KEY, FP_OPEN_KEY } from "@shared/familyPhotos";
import StickyBoard, { ADD_STICKY_EVENT } from "@/components/family-hub/StickyBoard";
import { addPageSticky, useStickyPlugins, useStickyScreen } from "@/lib/stickyPage";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import { LIFE_VIEWS } from "@/components/family-hub/lifeApps";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { useMiniApps } from "@/lib/miniApps";
import { KIT_DEFS, isKitLifeId, kitDef, type KitLifeId } from "@shared/pluginKit";
import Allowance from "@/components/family-hub/Allowance";
import GiftCards from "@/components/family-hub/GiftCards";
import Ious from "@/components/family-hub/Ious";
import KitchenTimers from "@/components/family-hub/KitchenTimers";
import { ListMusic as ListMusicNav3, Podcast as PodcastNav3 } from "lucide-react";
import { SunMoon, MessagesSquare as TeamChatNav } from "lucide-react";
import { Lightbulb as TipsBulb } from "lucide-react";
import { Gamepad2 as GamesNav } from "lucide-react";
import { GAMES_GROUP, GAMES_FOLDER_ID, GAMES_PAGE_APP, gameOfPlugin, isGamePluginId, withGamesFolder, withoutGamesFolder } from "@shared/arcade/hubArcade";
import { MessengerMark, QuizzesMark } from "@/components/AppMarks";
import LoanCalculator from "@/components/family-hub/LoanCalculator";
import MedicalInfo from "@/components/family-hub/MedicalInfo";
import Mileage from "@/components/family-hub/Mileage";
import Milestones from "@/components/family-hub/Milestones";
import Routines from "@/components/family-hub/Routines";
import SleepApp from "@/components/family-hub/sleep/SleepApp";
import Warranties from "@/components/family-hub/Warranties";
import WorkoutLog from "@/components/family-hub/WorkoutLog";
import WorldClock from "@/components/family-hub/WorldClock";
import { Trophy as SportsNav } from "lucide-react";
import { BookCopy as StudyNav } from "lucide-react";
import { BadgeCheck as BadgeCheckNav4, Sunrise as SunriseNav, Smartphone as SmartphoneFeedNav, Globe2 as WikiNav, Clapperboard as ClapperNav, Swords as SwordsNav, Disc3 as SpinnerNav, CircleCheckBig as CheckinNav, ShieldCheck as SafetyNav, ClipboardCheck as QuizNav } from "lucide-react";
import Spinners from "@/components/Spinners";
import OnlineQuizzes from "@/components/OnlineQuizzes";
import TeamChat from "@/components/TeamChat";
import { CallRinger } from "@/components/TeamCall";
import { openTeamChat } from "@/lib/teamChatLink";
import DailyCheckinPage from "@/components/daily/DailyCheckinPage";
import type { DailyInput } from "@/components/daily/useDailyCheckins";
import { Coins as CoinsNav2, CreditCard as CreditCardNav2, Dumbbell as DumbbellNav2, Gauge as GaugeNav2, Globe as GlobeNav2, GraduationCap as GraduationCapNav2, Hammer as HammerNav2, HandCoins as HandCoinsNav2, Handshake as HandshakeNav2, Heart as HeartNav2, HeartPulse as HeartPulseNav2, Landmark as LandmarkNav2, ListChecks as ListChecksNav2, Moon as MoonNav2, ShieldCheck as ShieldCheckNav2, Sparkles as SparklesNav2, Star as StarNav2, Stethoscope as StethoscopeNav2, Timer as TimerNav2, Utensils as UtensilsNav2 } from "lucide-react";
import Birthdays from "@/components/family-hub/Birthdays";
import CareTracker from "@/components/family-hub/CareTracker";
import Collection from "@/components/family-hub/Collection";
import Contacts from "@/components/family-hub/Contacts";
import Converter from "@/components/family-hub/Converter";
import Focus from "@/components/family-hub/Focus";
import Gratitude from "@/components/family-hub/Gratitude";
import Habits from "@/components/family-hub/Habits";
import SavingsJars from "@/components/family-hub/SavingsJars";
import Subscriptions from "@/components/family-hub/Subscriptions";
import TipCalculator from "@/components/family-hub/TipCalculator";
import Weather from "@/components/family-hub/weather/WeatherPlan";
import { ArrowLeftRight as ArrowLeftRightNav, BookOpen as BookOpenNav, Cake as CakeNav, Calculator as CalculatorNav, Car as CarNav, ChefHat as ChefHatNav, CloudSun as CloudSunNav, CreditCard as CreditCardNav, Flower2 as Flower2Nav, Gift as GiftNav, Heart as HeartNav, Mountain as MountainNav, PawPrint as PawPrintNav, Phone as PhoneNav, PiggyBank as PiggyBankNav, Repeat as RepeatNav, Timer as TimerNav, Tv as TvNav, UtensilsCrossed as UtensilsCrossedNav, Wrench as WrenchNav } from "lucide-react";
import Journal from "@/components/family-hub/Journal";
import Countdowns from "@/components/family-hub/Countdowns";
import Grocery from "@/components/family-hub/Grocery";
import Meditate from "@/components/family-hub/Meditate";
import Bible from "@/components/family-hub/Bible";
import Quotes from "@/components/family-hub/Quotes";
import TodayInHistory from "@/components/family-hub/TodayInHistory";
import Trending from "@/components/family-hub/Trending";
import PluginStore, { ICONS as STORE_ICONS } from "@/components/plugin-store/PluginStore";
import { RETIRED_IDS, OPEN_STORE_KEY, PLUGIN_COUNT_LABEL, PLUGINS, driveAppPlugin, dropAppPlugin, isAddable, isConnection, lifeInstalled, pluginsFor, notesAppPlugin, officeAppPlugin, essentialsIds, pluginOpens, setKitInstalled, setLifeNotesApp, setLifePlugin, setLifeSheetsApp, sheetsAppPlugin, type Plugin } from "@shared/pluginStore";
import OfficeApp from "@/components/office/OfficeApp";
import { SHEETS, legacySheets } from "@/components/office/officeKinds";
import DriveApp from "@/components/family-hub/DriveApp";
import HubTables from "@/components/templates/HubTables";
import { TemplateIcon } from "@/components/templates/templateCatalog";
import { cleanTables, tableFromTemplate } from "@shared/hubTemplates";
import DropApp from "@/components/family-hub/DropApp";
import { cleanSpreadsheets, type Spreadsheet } from "@shared/sheetsApp";
import { cleanDriveFiles } from "@shared/driveApp";
import NotesKitApp from "@/components/plugin-kit/NotesKitApp";
import { LEARNING_APPS, LearningIcon, openLearning, useLearningAccess } from "@/components/hub-pieces/LearningApps";
import { PlanCard, UpgradeHost, appsBlocked, appsFull, openUpgrade, otherApps, useTodoPlan } from "@/components/hub-pieces/TodoPlan";
import { parentOf } from "@shared/appBundles";
import { openBundleTab } from "@/lib/bundleTab";
import { appsIn, countsAsApp, FREE_APPS } from "@shared/todoPlan";
import { addDays, eventsOn, choreDoneOn, choreDueOn, choreOwner, toggleChore, cleanFamily, cleanSectionOrder, emptyFamily, FAMILY_SECTIONS, isCurrentFamily, isOn, orderedToggleable, TOGGLEABLE, ADD_ON_SECTIONS, type Family, type FamilySection } from "@shared/familyHub";
import FamilyHome, { type FamilySpot } from "@/components/family-hub/FamilyHome";
import { initialsOf, tasksLeft, type SpotTaskLike } from "@shared/spotlight";
import { startQuickNote } from "@/lib/quickNote";
import Chores from "@/components/family-hub/Chores";
import Behavior from "@/components/family-hub/Behavior";
import FamilyCalendar, { withPhoneEvents } from "@/components/family-hub/FamilyCalendar";
import { readIphoneEvents } from "@/lib/nativeCalendar";
import { useParaTeamAutoAdd } from "@/lib/paraTeam";
import { useReaderAutoAdd } from "@/lib/readerAutoAdd";
import Polls from "@/components/family-hub/Polls";
import { ShareButton } from "@/components/family-hub/ShareLink";
import Trips from "@/components/family-hub/Trips";
import Money from "@/components/family-hub/Money";
import Notes from "@/components/family-hub/Notes";
import Health from "@/components/family-hub/Health";
import Goals from "@/components/family-hub/Goals";
import Cycle from "@/components/family-hub/Cycle";
import Pills from "@/components/family-hub/Pills";
import { dosesOn } from "@shared/pills";
import Mood from "@/components/family-hub/Mood";
import News from "@/components/family-hub/News";
import NotificationSettings from "@/components/family-hub/NotificationSettings";
import { HubAutoOpenSettings } from "@/components/duo/HubAutoOpenSettings";
import { saveHubOpenCopy } from "@/lib/hubAutoOpen";
import { usePluginDots } from "@/lib/pluginDots";
import { HubTasksContext, type HubTasksBridge } from "@/lib/hubTasksBridge";
import { attachDoc } from "@shared/googleConnect";
import { useEmailInbox } from "@/components/family-hub/EmailForward";
import { useLifeFeed } from "@/components/family-hub/useLifeFeed";
import type { Forecast } from "@shared/lifePlugins";
import { setAppBadge, publishWidgets } from "@/lib/widgets";
import { refreshLaunchWidget } from "@/lib/duoLaunch";
import { duoBoard, publishDuoBoard, publishDuoLinks, publishLifeWidgets, watchHubWidgetTaps } from "@/lib/duoBoard";
import { sharedMessage, sharedTodos } from "@shared/shareTodos";
import { scrollToFocus, setIntent } from "@/lib/deepLink";
import { rememberPlayed, usePremiumWidgets } from "@/lib/premiumWidgets";
import { isPremiumWidget } from "@shared/widgets";
import { publishWatchPart, watchActions } from "@/lib/watch";
import { TASK_EDITS, applyLifeWatch, lifeWatchPart } from "@shared/watchDuo";
import { applyWatchToLife } from "@shared/watchEdits";
import { applyDuoWidgetTaps, duoWidgetSlots } from "@/lib/duoWidgets";
import { homeWidget } from "@shared/homeWidgets";
import { FOCUS_MINUTES, focusSupported, listenForFocusLinks, readFocus, startFocus, stopFocus, type FocusNow } from "@/lib/duoFocus";
import Members, { SECTION_INFO } from "@/components/family-hub/Members";

/** LifeHub is yours alone, so its Notes and Calendar are titled for you; FamilyHub keeps "Family notes" and "Family calendar". */
const LIFE_HEADINGS = {
  notes: { title: "My notes", blurb: "Everything you keep needing to look up: codes, contacts, lists and ideas. Pinned notes also show on Home." },
  calendar: { title: "My calendar", blurb: "Your plans, appointments and reminders in one place. Switch calendars on or off to see just what you need." },
};
import { collapseGroups, groupLabel, groupMembers, groupOf, leadOf } from "@shared/appGroups";
import { LockButton, LockedApp, PrivacyLockProvider } from "@/components/lock/PrivacyLock";
import { HubMoreMenu, PluginStoreButton, hubMoreGroups, openNotificationBell } from "@/components/HubMoreMenu";
import { takeGuestPlugin } from "@/lib/guestPlugin";
import QuietMenuResizer from "@/components/QuietMenuResizer";
import AppItemMenu from "@/components/hub-pieces/AppItemMenu";
import { DEFAULT_ACCENT, HUB_ACCENTS, deepenAccent } from "@shared/hubAccent";
import { textOn } from "@shared/hubPins";
import { HubModal } from "@/components/teacher-hub/HubModal";
import AppleRemindersCard from "@/components/teacher-hub/HubApple";
import GoogleCard, { GoogleRecentDocs, useGoogleStatus } from "@/components/teacher-hub/HubGoogle";
import SameBothHubs from "@/components/SameBothHubs";
import AppWalkthrough, { walkthroughDone } from "@/components/AppWalkthrough";
import { SHARED_LOOK_EVENT, followAccountNight, nightAuto, pushAccountNight, readNight, stampLook, systemDark, withNight, withSharedLook, writeNight, writeNightAuto } from "@/lib/sharedLook";
import { API_BASE } from "@/lib/queryClient";
import SnoozeBar from "@/components/SnoozeBar";
import { startingRole } from "@shared/gettingStarted";
import { appLocked } from "@shared/privacyLock";
import { Avatar, Modal } from "@/components/family-hub/ui";
import CustomizeSheet, { CustomizeGroup } from "@/components/CustomizeSheet";
import DuoControls, { DuoHeaderButton } from "@/components/DuoControls";
import { LayoutGrid as LayoutGridIcon, PanelLeft, Palette } from "lucide-react";
import { usePluginPageColor } from "@/lib/pluginPageColor";
import { isPluginApp, isSuperApp, type SuperAppId } from "@shared/superApps";
import AriseFeed from "@/components/family-hub/AriseFeed";
import WikiFeed from "@/components/family-hub/WikiFeed";
import ScreenFeed from "@/components/family-hub/ScreenFeed";
import Wartime from "@/components/Wartime";
import { Medal as WarMedalNav, Flag as WarFlagNav, Shield as WarShieldNav, Plane as WarPlaneNav } from "lucide-react";
import { isWarKey, warOfKey } from "@shared/warList";
import GetTodoApp from "@/components/GetTodoApp";
import AddPluginsCard from "@/components/AddPluginsCard";
import LauncherHome from "@/components/launcher/LauncherHome";
import MarqueeHome from "@/components/marquee/MarqueeHome";
import { useNightChrome } from "@/lib/nightChrome";
import QuietHubTitle from "@/components/QuietHubTitle";
import { SHOPPING_LIST_ID } from "@shared/shoppingTasks";
import { marqueeToday } from "@shared/marquee";
import { mergeOrder } from "@/lib/holdToMove";
import { launcherNext } from "@shared/launcher";
import { forgetDuoPodPush } from "@/components/super-apps/podsterLink";
import { SuperBoundary } from "@/components/super-apps/SuperBoundary";
import { SuperHeadExtra } from "@/components/super-apps/superHeadExtra";
// Today's check-ins keep their done list current for reminders (components/daily/useDailyCheckins.ts).
const DailyDoneSync = lazy(() => import("@/components/daily/WithDaily").then((m) => ({ default: m.SafeDailyDoneSync })));
// Cooked, Personal Training, Arise Notes and Podster as plugins inside To Do (each loaded when it's first opened).
// A plugin by Arise from the server (shared/webPlugins.ts), in its sealed window.
const MiniAppHost = lazy(() => import("@/components/mini-apps/MiniAppHost"));
const FitTrackerInDuo = lazy(() => import("@/components/super-apps/CookedInDuo").then((m) => ({ default: m.FitTrackerInDuo })));
const CookedPtInDuo = lazy(() => import("@/components/super-apps/CookedPtInDuo"));
const NotesInDuo = lazy(() => import("@/components/super-apps/NotesInDuo"));
const PodsterInDuo = lazy(() => import("@/components/super-apps/PodsterInDuo"));
import { BookOpen as BookOpenNav5, GraduationCap as GraduationCapNav5, MessageCircle as MessageCircleNav5, Music as MusicNav5, Radio as RadioNav5 } from "lucide-react";
import { MEDIA_PLUGIN_BY_ID, type MediaPluginId } from "@shared/mediaPlugins";
import { playsAudio } from "@shared/hubMultitask";
import { closeNowPlaying, installNowPlaying, setNowPlayingPlace, useNowPlaying } from "@/lib/nowPlaying";
import { NowPlayingBar } from "@/components/hub-pieces/NowPlayingBar";
import { PluginSwitcherHost } from "@/components/hub-pieces/PluginSwitcher";
// Premium plugins (Potty Training, Water, Sleep…) open inside LifeHub, with the menu beside them, not on a page of their own.
const ProAppInHub = lazy(() => import("@/pages/ProApps").then((m) => ({ default: m.ProAppInHub })));
const proAppOf = (href: string) => /^#\/pro\?app=([a-z0-9-]+)/i.exec(href)?.[1] ?? "";
import QuickAddMenu, { type QuickItem } from "@/components/hub-pieces/QuickAddMenu";
import { FIT_PLUGIN_BY_ID, allFitPlugins, combinedFitInMenu, fitBundleOn, fitInstalledOn, fitTrackersOn, homeFitTracker, mergeFitTrackers, partForAction, setFitInstalled, splitCombinedFit, trackerForPart } from "@shared/fitGroups";
import { PhoneMenu, usePhoneMenu, type PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import { OPEN_APPS_EVENT, PhoneTabBar } from "@/components/family-hub/PhoneTabBar";
import { DeskSidePicker, FolderEditor, ThemePicker } from "@/components/HubCustomizeExtras";
import { keepMenuStill, noteMenuOpen, useMenuUse } from "@/lib/menuUse";
import { foldMenu } from "@shared/hubLayout";
import { dropInMenu, moveInMenu, orderMenu, saveMenuOrder } from "@shared/menuOrder";
import { hubThemeOf } from "@shared/appThemes";
import { tileColorOf } from "@/components/teacher-hub/HubHomeEdit";
import { HubSearch, HubSearchButton, type HubSearchEntry } from "@/components/HubSearch";
import { STORE_KIND } from "@shared/hubSearch";
import { DailyBrief, useMorningBrief } from "@/components/DailyBrief";
import { AriseTips } from "@/components/AriseTips";
import { NotificationBell } from "@/components/NotificationBell";
import { useMinWidth } from "@/lib/useMinWidth";
import { quietMenu } from "@shared/hubLayout";
import { Search as QuietSearch, Sparkles as QuietSparkles } from "lucide-react";
import { lifeAlerts } from "@shared/lifeAlerts";
import { buildLifeBrief } from "@shared/dailyBrief";
import { LifeAssistant, type AssistantApp } from "@/components/LifeAssistant";
import { HUB_THEMES, type HubThemeId } from "@shared/appThemes";
import { setTheme } from "@shared/hubLayout";
import { HOME_SIZES, MENU_CLOSES, MENU_SIDES, moveSection, pinId, resizeSection, showSection, sizeOf } from "@shared/hubLayout";
import { LIFE_PARTS, cleanLifeLayout, type LifeLayout } from "@shared/lifeLayout";
import HubSwitch from "@/components/HubSwitch";
import { PhoneLookMenu, PhoneRailStrip, PhoneSideRail, usePhoneLookMenu } from "@/components/family-hub/PhoneLookMenu";
import { phoneLookOf, setMenuLook, sortByUse } from "@shared/hubLayout";
import { HubMenuHide, HubMenuShow, useHubMenu } from "@/components/HubMenuToggle";
import { FocusButton, FocusExit } from "@/components/FocusMode";
import { AriseLink } from "@/lib/ariseLink";
import { useHubSetupSource, useHubSpace, useHubSpaces } from "@/lib/hubSpaces";
import { roleOf } from "@shared/hubMirror";
import { lifeSetup } from "@shared/hubSpaces";
import { useKitFlowSource } from "@/components/plugin-kit/kitFlow";
import { hubPeople, lifeItems, linkables, setLifeItems } from "@shared/ariseLink";

import HeaderShortcut from "@/components/HeaderShortcut";
import { useAutoHideHeader } from "@/hooks/useAutoHideHeader";
import HubMark from "@/components/HubMark";
import { HubTrialNote } from "@/components/HubTrialNote";
import { useLifeHubTrial } from "@/components/TodoGate";

// The parents' Arise Reader tab, built from LifeHub parts (loaded when opened).
const Reader = lazy(() => import("@/components/family-hub/Reader"));
const LifeTasksScreen = lazy(() => import("@/components/family-hub/LifeTasksScreen"));
import "./todoNight.css";
import "@/nightGaps.css";
import "./hubThemes.css";
import { HubWaiting } from "@/lib/hubBackdrop";
import { LookTaskList, useHubLook } from "@/components/HubLook";
import { onAskFinished, openAsk, startTaskAsk, useAriseAsks } from "@/lib/ariseAsks";
import { isAskId } from "@shared/ariseAsks";
import { LookDock, LookOS, LookYou, type OsScreen } from "@/components/look-os/LookOS";
import "./ariseDuo.css";
import { inDuoPane, useAriseDuo, type DuoChoice } from "@/lib/useAriseDuo";
import "@/components/teacher-hub/darkPalette.css";
import AccountPrivacy from "@/components/AccountPrivacy";
import { nextDue } from "@shared/hubTasks";
import { applyWorkTasksToLife, lifeTasksToWork, workspaceFromLifeTasks } from "@shared/hubSwap";
import { tagHubKey, useTaskTagSync } from "@/lib/taskTags";
import { isNativeApp } from "@/lib/nativeApp";
import { closeNativeTasks, nativeTasksAvailable, nativeTasksPluginThere, openNativeTasks, takeNativeTaskActions, tasksPayload, updateNativeTasks } from "@/lib/nativeTasks";
import { isSampleMode } from "@/lib/sampleMode";
import { REMINDERS_CHANGED, installReminderTaps, scheduleNativeReminders } from "@/lib/nativeReminders";
import { installLegendsTaps, installPreventionTaps } from "@/lib/legendsTaps";
import AutomationsHost, { announceFired } from "@/components/AutomationsHost";
import FeedbackHost from "@/components/FeedbackHost";
import { runOnChange } from "@shared/automations";
import { hubToast, useAiOff } from "@/lib/aiOff";
import { AI_OFF_MESSAGE } from "@shared/aiOff";

type Priority = "low" | "normal" | "high";
type Repeat = "none" | "daily" | "weekly" | "monthly";
type View = "all" | "today" | "upcoming" | "completed" | "archived";
type List = { id: string; name: string; color: string };
type Task = {
  id: string; title: string; notes: string; listId: string; assignee: string;
  due: string; time: string; priority: Priority; repeat: Repeat;
  done: boolean; createdAt: string; completedAt?: string;
  /** Tucked out of every list (including Completed) without being deleted. Can always be brought back. */
  archived?: boolean;
  /** Repeats only on certain weekdays ("Days:1,3,5"); `repeat` is "weekly" then. */
  repeatDays?: string;
};
// Version 2 adds the Family Hub beside the lists and tasks. Version 1 workspaces open as version 2.
type Data = { version: 2; lists: List[]; tasks: Task[]; family: Family };

const STORE = "arise-todo-v1";
const COLORS = ["#7566e8", "#f59e72", "#36b6a5", "#619ee6", "#db77ac", "#e5b04f"];
const DEFAULT_LISTS: List[] = [
  { id: "personal", name: "Personal", color: COLORS[0] },
  { id: "work", name: "Work", color: COLORS[1] },
  { id: "family", name: "Family", color: COLORS[2] },
];
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const uid = () => typeof crypto !== "undefined" && "randomUUID" in crypto
  ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const short = (value: unknown, max: number) => typeof value === "string" ? value.slice(0, max) : "";
const isDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T12:00:00"));
const fresh = (): Data => ({ version: 2, lists: DEFAULT_LISTS.map(list => ({ ...list })), tasks: [], family: emptyFamily() });
const validate = (value: unknown): Data => {
  if (!value || typeof value !== "object") throw new Error("This is not an Arise LifeHub backup.");
  const raw = value as Record<string, unknown>;
  if ((raw.version !== 1 && raw.version !== 2) || !Array.isArray(raw.lists) || !Array.isArray(raw.tasks) || raw.tasks.length > 5000 || raw.lists.length > 100) {
    throw new Error("This backup is not supported or is too large.");
  }
  const lists = raw.lists.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map(item => ({ id: short(item.id, 100), name: short(item.name, 60), color: short(item.color, 20) }))
    .filter(item => item.id && item.name && /^#[0-9a-f]{6}$/i.test(item.color));
  const uniqueLists = [...new Map(lists.map(item => [item.id, item])).values()];
  if (!uniqueLists.length) throw new Error("This backup has no usable lists.");
  const validIds = new Set(uniqueLists.map(item => item.id));
  const tasks = raw.tasks.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map(item => ({
      id: short(item.id, 100) || uid(),
      title: short(item.title, 200).trim(),
      notes: short(item.notes, 2000),
      listId: validIds.has(short(item.listId, 100)) ? short(item.listId, 100) : uniqueLists[0].id,
      assignee: short(item.assignee, 100),
      due: isDate(item.due) ? String(item.due) : "",
      time: typeof item.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : "",
      priority: (["low", "normal", "high"].includes(String(item.priority)) ? item.priority : "normal") as Priority,
      repeat: (["none", "daily", "weekly", "monthly"].includes(String(item.repeat)) ? item.repeat : "none") as Repeat,
      done: item.done === true,
      createdAt: short(item.createdAt, 40) || new Date().toISOString(),
      completedAt: short(item.completedAt, 40) || undefined,
      archived: item.archived === true,
      ...(typeof item.repeatDays === "string" && /^Days:[0-6](,[0-6]){0,6}$/.test(item.repeatDays) ? { repeatDays: item.repeatDays } : {}),
    })).filter(item => item.title);
  return { version: 2, lists: uniqueLists, tasks: [...new Map(tasks.map(item => [item.id, item])).values()], family: cleanFamily(raw.family) };
};
const read = (): Data => {
  try {
    const stored = localStorage.getItem(STORE);
    return stored ? validate(JSON.parse(stored)) : fresh();
  } catch { return fresh(); }
};
const isValidTodo = (value: unknown): value is Data => {
  try {
    const data = validate(value);
    return !!data.lists.length && data.tasks.length <= 5000;
  } catch { return false; }
};
const mergeTodo = (cloud: Data, old: Data): Data => {
  const lists = cloud.lists.map(list => ({ ...list }));
  const listIds = new Set(lists.map(list => list.id));
  const rename = new Map<string, string>();
  for (const list of old.lists) {
    const byName = lists.find(row => row.name.toLowerCase() === list.name.toLowerCase());
    if (byName) { rename.set(list.id, byName.id); continue; }
    const key = listIds.has(list.id) ? uid() : list.id;
    lists.push({ ...list, id: key });
    listIds.add(key);
    rename.set(list.id, key);
  }
  const tasks = cloud.tasks.map(task => ({ ...task }));
  const existing = new Map(tasks.map(task => [task.id, JSON.stringify(task)]));
  for (const task of old.tasks) {
    const candidate = { ...task, listId: rename.get(task.listId) || lists[0].id };
    const duplicate = existing.get(candidate.id);
    if (duplicate === JSON.stringify(candidate)) continue;
    candidate.id = duplicate ? uid() : candidate.id;
    tasks.push(candidate);
    existing.set(candidate.id, JSON.stringify(candidate));
  }
  return { ...cloud, version: 2, lists, tasks };
};
/** The cloud may still hold a version 1 workspace (no family yet): open it as version 2. */
/** Opens any saved workspace in today's shape: version 1 (no family yet) and version 2 data saved by an
 *  older page (missing newer parts like calorie plans) are filled in. The same input always gives the
 *  same object back, so nothing is saved again just for being opened. */
const upgraded = new WeakMap<object, Data>();
const upgrade = (value: Data | Record<string, unknown>): Data => {
  const d = value as Data;
  if (d.version === 2 && isCurrentFamily(d.family)) return d;
  const known = upgraded.get(value as object);
  if (known) return known;
  const next = d.version === 2 && d.family ? { ...d, family: cleanFamily(d.family) } : validate(value);
  upgraded.set(value as object, next);
  return next;
};
const SECTION_ICONS: Record<FamilySection, ComponentType<{ className?: string }>> = {
  home: Home, sports: SportsNav, study: StudyNav, lifescore: GaugeNav2, mindset: SunriseNav, feed: SmartphoneFeedNav, wiki: WikiNav, screen: ClapperNav, wartime: SwordsNav, ww1: WarMedalNav, civilwar: WarFlagNav, koreanwar: WarShieldNav, vietnamwar: WarPlaneNav, spinners: SpinnerNav, quizzes: QuizzesMark, stepquizzes: QuizNav, teamchat: MessengerMark, checkin: CheckinNav, safety: SafetyNav, tasks: ListTodo, start: Rocket, chores: Sparkles, calendar: CalendarRange, behavior: Smile, health: Apple, goals: Target, cycle: Droplets, mood: SmilePlus, news: Newspaper, notifications: Bell, reader: BookOpen, pills: PillIcon,
  polls: Vote, trips: Plane, money: Wallet, notes: StickyNote, family: Settings2,
  journal: NotebookPen, countdowns: Hourglass, grocery: ShoppingCart, meditate: Wind, bible: BookMarked, quotes: Quote, history: History, trending: TrendingUp,
  randomizer: Shuffle, relationships: HeartHandshake, dictionary: BookOpenText, links: Link2, lifeplan: Sparkles, linked: Users,
  habits: RepeatNav, gratitude: HeartNav, focus: TimerNav, bucket: MountainNav, recipes: ChefHatNav, meals: UtensilsCrossedNav, upkeep: WrenchNav, plants: Flower2Nav, birthdays: CakeNav, gifts: GiftNav, pets: PawPrintNav, contacts: PhoneNav, subscriptions: CreditCardNav, jars: PiggyBankNav, tips: CalculatorNav, reading: BookOpenNav, watchlist: TvNav, weather: CloudSunNav, convert: ArrowLeftRightNav, car: CarNav,
  wishlist: HeartNav2, restaurants: UtensilsNav2, learning: GraduationCapNav2, projects: HammerNav2, loans: HandshakeNav2, cleaning: SparklesNav2, checkups: StethoscopeNav2, sleep: MoonNav2, sleepfinder: ListMusicNav3, earshot: PodcastNav3, workouts: DumbbellNav2, routines: ListChecksNav2, milestones: StarNav2, ious: HandCoinsNav2, allowance: CoinsNav2, giftcards: CreditCardNav2, warranties: ShieldCheckNav2, mileage: GaugeNav2, mortgage: LandmarkNav2, clocks: GlobeNav2, timers: TimerNav2, medical: HeartPulseNav2, accountability: BadgeCheckNav4,
  healthlite: HeartPulseNav2, inspire: NotebookPen, kitchen: ChefHatNav, moneyhub: Wallet, homehub: WrenchNav, datehub: CakeNav, dailyhub: Newspaper, listhub: ListTodo, focushub: TimerNav,
  cooked: DumbbellNav2, cookedpt: HeartHandshake, arisenotes: NotebookPen, podster: PodcastNav3,
  audiobooks: BookOpenNav5, music: MusicNav5, radio: RadioNav5, studypod: GraduationCapNav5,
  ...(Object.fromEntries(KIT_DEFS.filter((d) => d.hub === "life").map((d) => [d.id, kitIcon(d.icon)])) as Record<KitLifeId, typeof Home>),
};
// Home, Reader, Tasks, Notifications and Family & settings stay put; everything between
// Tasks and Notifications is the family's own toggleable block, in the order they chose.
const sectionOrderFor = (family: Family): FamilySection[] => ["home", "reader", "tasks", ...orderedToggleable(family), "linked", "notifications", "family"];
const SECTION_KEY = "arise-todo-section";
const FAMILY_SECTION_KEY = "arise-family-section";
const NIGHT_KEY = "arise-todo-night";
const nextDate = (due: string, repeat: Repeat): string => {
  if (!isDate(due) || repeat === "none") return "";
  const date = new Date(`${due}T12:00:00`);
  if (repeat === "daily") date.setDate(date.getDate() + 1);
  if (repeat === "weekly") date.setDate(date.getDate() + 7);
  if (repeat === "monthly") {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const emptyTask = (listId: string): Task => ({
  id: uid(), title: "", notes: "", listId, assignee: "", due: "", time: "",
  priority: "normal", repeat: "none", done: false, createdAt: new Date().toISOString(),
});
const prettyDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const inputClass = "w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const buttonClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500";

/** An App Store app's own icon (a cloud and sun for Standby, a moon for Sleep Studio…), not a generic sparkle. */
function OfficeAppIcon({ icon, className }: { icon: string; className?: string }) { const Icon = STORE_ICONS[icon] ?? Sparkles; return <Icon className={className} />; }

/** LifeHub is the person's own; FamilyHub ("family") is the same hub, shared by everyone in their family
 *  (server/familySpace.ts). `onFamilyPeople` opens the family's people and code (pages/FamilyHub.tsx). */
/** The premium plugins and their widgets' keys (premiumKey in shared/premiumWidgets.ts, which loads later). */
const PREMIUM_LIFE = PLUGINS.filter((p) => p.hub === "life" && p.tier === "premium" && !RETIRED_IDS.has(p.id));
const premiumKeyOf = (id: string) => id.replace(/^(life|work)-/, "");

export default function AriseTodo({ space = "life", onFamilyPeople, familyInvite }: { space?: "life" | "family" | `custom:${string}`; onFamilyPeople?: () => void;
  /** FamilyHub's code and how many others are in it, for the invite card on Home (components/family-hub/FamilyInvite.tsx). */
  familyInvite?: FamilyInviteInfo } = {}) {
  const familySpace = space === "family";
  /** Which hub's plugins this is, for Free's 3 (shared/todoPlan.ts): FamilyHub's count too since Dec 22, 2026. */
  const planHub = familySpace ? "family" as const : "life" as const;
  /** One of your own hubs that's like LifeHub (shared/hubSpaces.ts, pages/HubSpacePage.tsx): its own saved things;
   *  the phone's reminders, widgets, the watch, email, Apple Reminders and Arise Link stay with LifeHub itself. */
  const customSpace = useHubSpace();
  const { looks: hubLooks } = useHubSpaces();
  const custom = space.startsWith("custom:") && !!customSpace;
  // Pages opened from here on their own address (AI tools, Office, premium plugins) come back here, not to WorkHub.
  useEffect(() => { if (!inDuoPane() && !custom) rememberHub(familySpace ? "family" : "life"); }, [familySpace, custom]);
  // Arise Intelligence asked for while this hub doesn't have it: added, then opened (aiAdd is set further down).
  const aiAdd = useRef<() => void>(() => {});
  useEffect(() => { const add = () => aiAdd.current(); window.addEventListener(AI_LINK_EVENT, add); return () => window.removeEventListener(AI_LINK_EVENT, add); }, []);
  const hubTitle = custom ? customSpace!.name : familySpace ? "FamilyHub" : "LifeHub";
  const [location, navigate] = useLocation();
  const { user, token, logout } = useAuth();
  const onTodoSite = /^(www\.)?(arisetodo|todosuperapp)\.com$/i.test(window.location.hostname);
  const goToSiteHome = () => onTodoSite ? window.location.assign("/") : navigate("/");
  /** The plugin waiting on "Remove it from your menu?" (asked in the page; see removeFromMenu). */
  const [removing, setRemoving] = useState<{ label: string; run: () => void } | null>(null);
  // A mirrored sub-hub (shared/hubMirror.ts) is kept live, and a viewer's changes are never saved.
  const mirrorRole = custom && customSpace!.mirror && user ? roleOf(customSpace!, Number(user.id)) : null;
  const sync = useTodoCloud<Data>({ userId: user?.id, token: user ? token : null, blank: fresh, isValid: isValidTodo, space, live: !!mirrorRole, viewOnly: mirrorRole === "viewer" });
  const data = useMemo(() => upgrade(sync.workspace), [sync.workspace]);
  // In the iPhone app, reminders are scheduled on the phone and redone a few seconds after each change.
  useEffect(() => {
    if (!user || !isNativeApp() || custom) return;
    const t = window.setTimeout(() => { void scheduleNativeReminders(familySpace ? "family" : "life", data).catch(() => { /* tried again on the next change */ }); }, 4000);
    return () => window.clearTimeout(t);
  }, [data, user, familySpace]);
  // Where new users stop (shared/userSteps.ts): "open" once a day, and the welcome mornings kept up to date
  // (lib/welcomeNudges.ts); and a first task, however it was added.
  useEffect(() => {
    if (!user) return;
    const seen = () => { if (document.visibilityState === "visible") { trackStep(user.id, "open"); void keepWelcomeNudges(user.id); } };
    seen(); document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [user?.id]);
  useEffect(() => { if (user && data.tasks.length > 0) trackStep(user.id, "first_task"); }, [user?.id, data.tasks.length]);
  // ...and again when reminders are switched on (in either hub) and whenever the app comes back to the front.
  const remindData = useRef(data); remindData.current = data;
  useEffect(() => {
    if (!user || !isNativeApp() || custom) return;
    installReminderTaps(); installLegendsTaps(); installPreventionTaps();
    // FamilyHub schedules its own shared check-ins and chores (kind "family"); LifeHub keeps its own.
    const again = () => { void scheduleNativeReminders(familySpace ? "family" : "life", remindData.current).catch(() => {}); };
    const front = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener(REMINDERS_CHANGED, again); document.addEventListener("visibilitychange", front);
    return () => { window.removeEventListener(REMINDERS_CHANGED, again); document.removeEventListener("visibilitychange", front); };
  }, [user]);
  const rawSet = sync.setWorkspace;
  // Todo Super App Free: up to 3 App Store apps across LifeHub and WorkHub (shared/todoPlan.ts). A
  // change that would add a 4th is held back here, quietly (so a save never fails over it). The upgrade
  // box only opens when the person taps Add on a 4th plugin (togglePlugin) or runs out of AI tries:
  // never from a background save (the owner, Dec 11, 2026).
  const todoPlan = useTodoPlan();
  // AI off (lib/aiOff.ts): the assistant, its tab and AI buttons are hidden, and opening the AI says why.
  const aiOff = useAiOff();
  const todoPlanRef = useRef(todoPlan);
  todoPlanRef.current = todoPlan;
  const setData = useCallback((next: Data | ((previous: Data) => Data)) => {
    rawSet(previous => {
      let value = typeof next === "function" ? next(upgrade(previous)) : next;
      // Automations: a task just finished or added runs its rules here, the moment it happens (shared/automations.ts).
      if ((value as unknown) !== previous) { const ran = runOnChange("life", previous, value, today()); if (ran.fired.length) { value = ran.workspace; announceFired(ran.fired); } }
      const plan = todoPlanRef.current;
      // Free's 3 plugins are across every hub, FamilyHub's included (Dec 22, 2026). Until the plan loads nothing is undone
      // here (adding a plugin is still checked by appsFull, and the server checks every save).
      if ((value as unknown) === previous || !plan || plan.unlimited) return value;
      if (!appsBlocked(plan, planHub, appsIn(planHub, previous), appsIn(planHub, value))) return value;
      return previous;
    });
  }, [rawSet, planHub]);
  // Tagging people on to-dos (shared/taskTags.ts): the to-dos tagged here are kept up to date on the server, and what
  // tagged people did (a check, someone leaving) comes back onto them, whichever section is open.
  const tagTasks = useMemo(() => lifeTasksToWork(data.tasks), [data.tasks]);
  useTaskTagSync({ token: user ? token : null, me: user?.id, hub: custom ? tagHubKey("life", customSpace!.id) : familySpace ? "family" : "life", tasks: tagTasks, ready: !!user && sync.loaded && !sync.recovery,
    setTasks: (fn) => setData((prev) => { const was = workspaceFromLifeTasks(prev); return applyWorkTasksToLife(prev, was, { ...was, tasks: fn(was.tasks) }, new Date().toISOString()); }) });
  const setFamily = useCallback((update: (family: Family) => Family) => {
    // Unchanged family (e.g. an Apple Health check with nothing new) is not saved again.
    setData(previous => { const family = update(previous.family); return family === previous.family ? previous : { ...previous, family }; });
  }, [setData]);
  const [section, setSectionState] = useState<FamilySection>(() => {
    // A pane of the split screen (/duo) opens the section in its address: #/lifehub?pane=notes.
    const paneAsk = /[?&]pane=([\w-]{1,40})/.exec(window.location.hash)?.[1];
    if (paneAsk && (FAMILY_SECTIONS as readonly string[]).includes(paneAsk)) return paneAsk as FamilySection;
    // The old parent dashboard address opens the Reader tab (see OpenHubTab in App.tsx).
    try {
      const requested = sessionStorage.getItem("lifehub_tab");
      if (requested === "home" || requested === "reader") {
        sessionStorage.removeItem("lifehub_tab");
        return requested;
      }
    } catch { /* fine */ }
    // Sign-in opens LifeHub Home with its Reader menu visible; the user can
    // enter Reader from the navigation rather than losing the hub sidebar.
    const first: FamilySection = "home";
    try { const saved = localStorage.getItem(familySpace ? FAMILY_SECTION_KEY : SECTION_KEY) as FamilySection | null; return saved && (FAMILY_SECTIONS as readonly string[]).includes(saved) ? saved : first; } catch { return first; }
  });
  const [draggingSection, setDraggingSection] = useState<string | null>(null);
  // Holding an app in the menu on a touch screen asks to remove it (removeFromMenu).
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);
  // The Arise App Store. It opens straight away when the person switched here from WorkHub's store.
  // The key is cleared after the hub has drawn, not while working out the first draw: a first draw that was set aside
  // and done again lost it, so picking another hub in the store opened that hub without the store (Dec 5, 2026).
  const [store, setStore] = useState(() => { try { return sessionStorage.getItem(OPEN_STORE_KEY) === "1"; } catch { return false; } });
  useEffect(() => { try { sessionStorage.removeItem(OPEN_STORE_KEY); } catch { /* nothing kept */ } }, []);
  // Going back to the old parent dashboard address while LifeHub is open lands on the Reader tab.
  useEffect(() => {
    try { if (sessionStorage.getItem("lifehub_tab") === "reader") { sessionStorage.removeItem("lifehub_tab"); setSectionState("reader"); } } catch { /* fine */ }
  }, [location]);
  /** Opens a Health & Fitness tracker (set up below, once the open app's state exists). */
  const openFitRef = useRef<(part?: string | null) => void>(() => {});
  const setSection = (next: FamilySection) => {
    // The old all-in-one Arise Health & Fitness app is gone: anything still pointing at it opens a tracker instead.
    if (next === "cooked") { openFitRef.current(null); return; }
    setSectionState(next);
    try { if (!inDuoPane()) localStorage.setItem(familySpace ? FAMILY_SECTION_KEY : SECTION_KEY, next); } catch {}
  };
  // A tapped AI Reminders phone notification opens "#/lifehub?plan=<id>": go to AI Reminders with that
  // reminder picked out (LifePlanApp reads it), then tidy the address so a refresh doesn't do it again.
  useEffect(() => {
    const open = () => {
      const m = /[?&]plan=([\w-]{1,40})/.exec(window.location.hash);
      if (!m) return;
      try { sessionStorage.setItem(PLAN_FOCUS_KEY, m[1]); } catch { /* it still opens AI Reminders */ }
      dismissOverlays();
      setSection("lifeplan");
      window.dispatchEvent(new Event("arise-lifeplan-focus"));
      try { window.history.replaceState(null, "", window.location.hash.replace(/([?&])plan=[\w-]{1,40}&?/, "$1").replace(/[?&]$/, "")); } catch { /* fine */ }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  // A join link opened while signed out waits in storage; once they're in, take them back to accept it.
  useEffect(() => {
    if (!user) return;
    let t = ""; try { t = localStorage.getItem(JOIN_PENDING_KEY) || ""; } catch { /* none */ }
    if (/^[a-f0-9]{44}$/.test(t)) navigate(`/join/${t}`);
  }, [user?.id]);
  // A Family Photos link opened while signed out (pages/FamilyPhotosShare.tsx): once they're in, they join that
  // family's feed and the plugin opens on it, so videos, hearts and comments work for them right away.
  useEffect(() => {
    if (!user || !token) return;
    let t = ""; try { t = localStorage.getItem(FP_JOIN_PENDING_KEY) || ""; localStorage.removeItem(FP_JOIN_PENDING_KEY); } catch { /* none */ }
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(t)) return;
    fetch(`${API_BASE}/api/family-photos/join`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ token: t }) })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => { if (!ok || !d?.feed) return; try { localStorage.setItem(FP_OPEN_KEY, d.feed); } catch { /* opens on their own feed */ } navigate(`${location.split("?")[0] || "/lifehub"}?go=pro&app=family-photos`); })
      .catch(() => { /* the link still works later */ });
  }, [user?.id, token]);
  // Cooked, Personal Training, Arise Notes and Podster opened from a link or a notification: the page, episode or
  // trainer's invite to open them on (#/to-do?go=podster&s=…&e=…, go=cooked&coach=…, go=arisenotes&page=record).
  const [superStart, setSuperStart] = useState<{ app: SuperAppId; page: string | null; s: string | null; e: string | null; coach: string | null; at: number } | null>(null);
  /** A purchase notification's pop-up to confirm or deny new bank purchases (components/bank/BankReview.tsx). */
  const [bankReview, setBankReview] = useState(false);
  /** The sections that are on (read by the "?go=" handler below, which is set up once). */
  const sectionsNow = useRef<readonly string[]>([]);
  const openPluginNow = useRef<((key: string) => void) | null>(null);
  // A tapped reminder opens "#/lifehub?go=<section>[&view=today]" (shared/todoReminders.ts goUrl):
  // straight to the screen it's about, then the address is tidied so a refresh doesn't do it again.
  useEffect(() => {
    const open = () => {
      const hash = window.location.hash, q = hash.indexOf("?");
      if (q < 0) return;
      const params = new URLSearchParams(hash.slice(q + 1));
      let go = params.get("go");
      if (!go) return;
      // A link or reminder made for the old Arise Health & Fitness app (a meal, a trainer's message): the tracker for it.
      if (go === "cooked") { dismissOverlays(); openFitRef.current(params.get("page") || (params.get("coach") ? "coach" : partForAction(params.get("do")))); params.delete("do"); go = "fit"; }
      // A Home Screen widget (lib/duoFocus.ts listenForWidgetGo): Add opens a new task, a task opens that task, and
      // the calendar falls back to upcoming tasks when the Calendar is switched off.
      const widgetTask = params.get("task");
      if (go === "add") { dismissOverlays(); setSection("tasks"); setTimeout(() => latest.current.openAdd(), 0); }
      // The full-screen quick launch widgets (native/widget-extension/DuoLaunch.swift, Dec 20, 2026): Search, You,
      // Settings, Templates and the Marketplace. Notes is turned on if it was off, like Messenger below.
      if (go === "search") { dismissOverlays(); setSearching(true); }
      // A "file is waiting" notification from Send Files (server/dropApp.ts): open it.
      if (go === "drop") { dismissOverlays(); closeApps(); setDropOpen(true); }
      if (go === "you") { dismissOverlays(); setYouOpen(true); }
      if (go === "settings") { dismissOverlays(); setCustomizing(true); }
      if (go === "templates" || go === "market") { dismissOverlays(); setStoreSharedBy(""); setStoreOpenApp(go === "templates" ? "@templates" : "@market"); setStore(true); }
      if (go === "notes") setFamily((f) => (f.sections.notes ? f : { ...f, sections: { ...f.sections, notes: true } }));
      if (go === "calendar" && !sectionsNow.current.includes("calendar")) { go = "tasks"; params.set("view", "upcoming"); }
      if (go === "tasks" && widgetTask) {
        dismissOverlays();
        // A to-do on the widget: Tasks scrolls straight to it and lights it up (lib/taskFocus.ts); if the list
        // isn't drawn yet (the tap started the app), it does so as soon as it is.
        focusTask(widgetTask);
      }
      if ((FAMILY_SECTIONS as readonly string[]).includes(go)) {
        dismissOverlays();
        // An Accountability invite or nudge: the app is turned on for them if it wasn't yet.
        if (go === "accountability" || go === "linked" || go === "teamchat") setFamily((f) => (f.sections[go] ? f : { ...f, sections: { ...f.sections, [go]: true } }));
        // A chat message (server/teamChat.ts): Chat, opened on that chat and message.
        // "&call=1": a call's notification, or Answer on the ringer: the call opens too.
        if (go === "teamchat") { const c = params.get("c"); if (c) openTeamChat(c, params.get("m") || undefined, params.get("call") === "1"); }
        // Cooked, Personal Training, Notes and Podster too (a coach's message, a new episode): turned on if they weren't,
        // and opened on the page, episode or trainer's invite the link is about.
        if (isSuperApp(go)) {
          setFamily((f) => (f.sections[go] ? f : { ...f, sections: { ...f.sections, [go]: true } }));
          setSuperStart({ app: go, page: params.get("page"), s: params.get("s"), e: params.get("e"), coach: params.get("coach"), at: Date.now() });
        }
        setSection(go as FamilySection);
        const v = params.get("view");
        if (go === "tasks" && (v === "today" || v === "upcoming" || v === "all")) setView(v);
        // The exact place (shared/notifyLinks.ts): a log form to open ("dinner for Sam"), a day, or one item to
        // scroll to and light up (lib/deepLink.ts).
        const focus = params.get("focus") || "", log = params.get("log") || "", who = params.get("who") || "", day = params.get("date") || "";
        if (log || who || day || focus) setIntent({ section: go, ...(log ? { log } : {}), ...(who ? { who } : {}), ...(day ? { date: day } : {}), ...(focus ? { focus } : {}) });
        if (focus) scrollToFocus(focus);
        // A new bank purchase (server/plaidBank.ts sendPurchaseAlert): its confirm or deny pop-up opens on top,
        // whichever Money tab was showing.
        if (opensBankReview(go, focus)) setBankReview(true);
      }
      // A premium plugin (Potty Training's timer, a widget): opened inside LifeHub, menu and all.
      if (go === "pro") {
        const app = (params.get("app") || "").replace(/[^a-z0-9-]/gi, "");
        if (app) { dismissOverlays(); setNotesAppOpenState(null); setSheetsAppOpenState(null); setDriveOpenState(false); setDropOpenState(false); setKitOpenState(`pro:${app}`); }
        // A new-email notification: Mail opens on that exact email (lib/mailOpen.ts).
        if (app === "mail" && params.get("mail")) openMailLater(params.get("mail") || "");
        // A Plugin Maker reminder: that plugin opens (lib/makerOpen.ts).
        if (app === "plugin-maker" && params.get("maker")) openMakerLater(params.get("maker") || "");
        params.delete("app"); params.delete("mail"); params.delete("maker");
      }
      // Something shared with them (server/profileLinks.ts, shared/sharedStoreLink.ts): the Plugin Store, open on that
      // plugin, saying who shared it, so they can add it if they don't have it yet (the owner, Dec 12, 2026).
      if (go === "store") {
        const plugin = (params.get("plugin") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);
        dismissOverlays();
        setStoreSharedBy((params.get("by") || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60));
        setStoreOpenApp(plugin || null);
        setStore(true);
      }
      // A premium plugin's widget (lib/premiumWidgets.ts): that plugin, or its Plugin Store page if it isn't added. The
      // hub may still be opening (the tap started the app), so it waits for the first full drawing.
      if (go === "plugin") {
        const key = (params.get("plugin") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 80);
        const tryOpen = (left: number) => { const f = openPluginNow.current; if (f) { dismissOverlays(); f(key); } else if (left > 0) window.setTimeout(() => tryOpen(left - 1), 200); };
        if (key) tryOpen(75);
      }
      // An "@arise" ask is ready (a notification from server/todoAsks.ts): Tasks, on the Arise tab, opened on it.
      if (go === "asks") {
        dismissOverlays();
        setSection("tasks");
        const askId = params.get("ask");
        openAsk(askId && isAskId(askId) ? askId : "");
      }
      // Accountability reads its own "task" (the to-do a notification is about) once its data is in, so it stays.
      params.delete("go"); params.delete("view"); params.delete("ask"); params.delete("plugin"); params.delete("by"); params.delete("c"); params.delete("m"); if (go !== "accountability") params.delete("task"); for (const k of ["page", "s", "e", "coach", "focus", "log", "who", "date"]) params.delete(k);
      const rest = params.toString();
      try { window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash.slice(0, q)}${rest ? `?${rest}` : ""}`); } catch { /* fine */ }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Goes to Home and scrolls to one of its parts once it has rendered (a part that's hidden, e.g. not yet added, has nothing to scroll to). */
  const goToHomePart = (id: string) => {
    setSection("home");
    window.setTimeout(() => document.querySelector(`[data-home-part="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
  };
  const [memberFilter, setMemberFilter] = useState("");
  // Forwarded emails become tasks in an "Email" list (made the first time one arrives).
  useEmailInbox(user ? token : null, !!user && sync.loaded && !sync.recovery && !custom, items => {
    setData(previous => {
      let lists = previous.lists;
      let email = lists.find(list => list.name.toLowerCase() === "email");
      if (!email) { email = { id: uid(), name: "Email", color: "#619ee6" }; lists = [...lists, email]; }
      const have = new Set(previous.tasks.map(task => task.id));
      const fresh = items.filter(item => !have.has(`email-${item.id}`)).map(item => ({
        id: `email-${item.id}`.slice(0, 100), title: (item.subject || `Email from ${item.from}`).slice(0, 200),
        notes: [`From: ${item.from}`, item.sent ? `Sent: ${item.sent}` : "", "", (item.message || item.body || "").trim()].filter((line, i) => i === 2 || line).join("\n").slice(0, 2000),
        listId: email!.id, assignee: "", due: "", time: "", priority: "normal" as Priority, repeat: "none" as Repeat, done: false, createdAt: new Date().toISOString(),
      }));
      if (!fresh.length) return previous;
      setMessage(`${fresh.length} forwarded email${fresh.length === 1 ? "" : "s"} added to your Email list`);
      return { ...previous, lists, tasks: [...previous.tasks, ...fresh] };
    });
  });
  // Apple Reminders, read on the iPhone (lib/nativeAppleReminders.ts): once connected, the reminders that
  // aren't done come into a "Reminders" list each time the app opens or comes back, and a check-off in
  // the Reminders app is kept in step. One deleted here isn't brought back.
  const remindersTick = useRef(0);
  const pullReminders = useCallback(async (say = false) => {
    if (custom || !appleRemindersAvailable() || !appleRemindersOn() || Date.now() - remindersTick.current < 20_000) return;
    remindersTick.current = Date.now();
    let items: PhoneReminder[] = [];
    try { items = await readAppleReminders(); } catch { return; }
    const seen = seenReminders();
    let added = 0;
    setData(previous => {
      let lists = previous.lists;
      let list = lists.find(l => l.name.toLowerCase() === "reminders");
      const byId = new Map(previous.tasks.map(t => [t.id, t]));
      const tasks = previous.tasks.map(t => {
        if (!t.id.startsWith("apple-")) return t;
        const r = items.find(x => `apple-${x.key}` === t.id);
        if (!r) return t;
        return t.done === r.done && t.title === r.title && t.due === r.due && t.time === r.time ? t : { ...t, title: r.title, due: r.due, time: r.time, done: r.done, ...(r.done && !t.done ? { completedAt: new Date().toISOString() } : {}) };
      });
      const fresh = items.filter(r => !r.done && !byId.has(`apple-${r.key}`) && !seen.has(r.key));
      if (fresh.length && !list) { list = { id: uid(), name: "Reminders", color: "#e5b04f" }; lists = [...lists, list]; }
      for (const r of fresh) tasks.push({ id: `apple-${r.key}`, title: r.title, notes: r.notes, listId: list!.id, assignee: "", due: r.due, time: r.time, priority: "normal", repeat: "none", done: false, createdAt: new Date().toISOString() });
      added = fresh.length;
      const changed = fresh.length || tasks.some((t, i) => t !== previous.tasks[i]);
      return changed ? { ...previous, lists, tasks } : previous;
    });
    rememberReminders(items.map(r => r.key));
    if (say || added) setMessage(added ? `${added} reminder${added === 1 ? "" : "s"} from Apple Reminders added to your Reminders list` : "Apple Reminders is connected. Nothing new to bring in.");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user || !sync.loaded || sync.recovery) return;
    void pullReminders();
    const back = () => { if (document.visibilityState === "visible") void pullReminders(); };
    const connected = () => { remindersTick.current = 0; void pullReminders(true); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener(REMINDERS_CONNECTED, connected);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener(REMINDERS_CONNECTED, connected); };
  }, [user, sync.loaded, sync.recovery, pullReminders]);
  // Night mode: remembered on this device. Everyone starts in day mode (a new account too), even
  // when the phone itself is set to dark mode; night mode is only on once someone switches it on.
  // Night mode is shared with WorkHub until "Same settings in both hubs" is turned off (lib/sharedLook.ts).
  const [night, setNight] = useState(() => readNight("life", NIGHT_KEY));
  useEffect(() => followAccountNight(token, API_BASE), [token]);
  // Day, Night, or Automatic (follows the phone's or computer's own light/dark; lib/sharedLook.ts).
  const [autoNight, setAutoNight] = useState(nightAuto);
  const setNightMode = (mode: "day" | "night" | "auto") => {
    if (mode === "auto") { writeNightAuto(true); const on = systemDark(); pushAccountNight(token, on, API_BASE, true); setNight(on); setAutoNight(true); return; }
    const on = mode === "night"; writeNight("life", on, NIGHT_KEY); pushAccountNight(token, on, API_BASE); setNight(on); setAutoNight(false); if (!familySpace) setFamily((f) => ({ ...f, layout: withNight(f.layout as LifeLayout, on) }));
  };
  const toggleNight = () => setNightMode(night ? "day" : "night");
  const [, setLookTick] = useState(0);
  useEffect(() => { const f = () => { setNight(readNight("life", NIGHT_KEY)); setAutoNight(nightAuto()); setLookTick((x) => x + 1); }; window.addEventListener(SHARED_LOOK_EVENT, f); window.addEventListener("storage", f); return () => { window.removeEventListener(SHARED_LOOK_EVENT, f); window.removeEventListener("storage", f); }; }, []);
  const [legacy, setLegacy] = useState<Data | null>(() => {
    const old = read();
    return old.tasks.length || old.lists.some(list => !DEFAULT_LISTS.some(def => def.id === list.id && def.name === list.name)) ? old : null;
  });
  const [skipLegacy, setSkipLegacy] = useState(false);
  // The list and view picked stay picked (on this device) until they're changed.
  const [selectedList, setSelectedList] = useSavedChoice<string>("life-todo-list", "all");
  const [view, setView] = useSavedChoice<View>("life-todo-view", "all", ["all", "today", "upcoming", "completed", "archived"]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Task | null>(null);
  // "@arise" asks (lib/ariseAsks.ts): kept fresh while one is being made; one finishing while the app is open says so.
  const ariseAsks = useAriseAsks(user ? token : null);
  useEffect(() => onAskFinished((a) => setMessage(a.status === "done" ? `Arise finished: ${a.title || a.ask}. It's in Tasks › Arise asks.` : `Arise couldn't make "${a.ask.slice(0, 60)}". Open Tasks › Arise asks to try again.`)), []);
  // Refreshing with a to-do open opens it again once the lists have loaded.
  const [openTaskId, setOpenTaskId] = useStayOnRefresh<string | null>("life-task", null);
  const reopened = useRef(false);
  useEffect(() => { if (reopened.current) setOpenTaskId(editing && data.tasks.some((t) => t.id === editing.id) ? editing.id : null); }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (reopened.current || !sync.loaded) return;
    reopened.current = true;
    const t = openTaskId ? data.tasks.find((x) => x.id === openTaskId) : undefined;
    if (t) setEditing({ ...t });
  }, [sync.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const [newListName, setNewListName] = useState("");
  const [addingList, setAddingList] = useState(false);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const currentDay = today();

  useEffect(() => {
    setSkipLegacy(!!user && localStorage.getItem(`arise-todo-legacy-dismissed:${user.id}`) === "1");
  }, [user?.id]);
  const dismissLegacy = () => {
    if (user) localStorage.setItem(`arise-todo-legacy-dismissed:${user.id}`, "1");
    setSkipLegacy(true);
  };
  const importOldTasks = () => {
    if (!legacy) return;
    const candidate = mergeTodo(data, legacy);
    if (candidate.tasks.length > 5000 || candidate.lists.length > 100 || new TextEncoder().encode(JSON.stringify(candidate)).length > 5_000_000) {
      setMessage("Your old tasks exceed cloud storage limits. Please export a backup first."); return;
    }
    setData(candidate);
    dismissLegacy();
    setLegacy(null);
    setMessage("Old tasks added to your account. Cloud sync is saving them.");
  };
  const signOut = async () => {
    await sync.flush();
    if (sync.view.kind !== "saved" && !window.confirm("Some changes may not have reached the cloud. Sign out anyway? A local safety copy is kept on this device.")) return;
    logout();
    goToSignIn();
  };
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  const active = data.tasks.filter(task => !task.done && !task.archived);
  const countFor = (listId: string) => active.filter(task => task.listId === listId).length;
  const overdue = active.filter(task => task.due && task.due < currentDay);
  const dueToday = active.filter(task => task.due && task.due <= currentDay);
  const upcoming = active.filter(task => task.due && task.due > currentDay)
    .sort((a, b) => (a.due + a.time).localeCompare(b.due + b.time));
  const completed = data.tasks.filter(task => task.done && !task.archived).length;
  const archivedCount = data.tasks.filter(task => task.archived).length;
  const filtered = useMemo(() => data.tasks.filter(task => {
    if (selectedList !== "all" && task.listId !== selectedList) return false;
    if (view === "archived") { if (!task.archived) return false; }
    else {
      if (task.archived) return false;
      if (view === "completed" ? !task.done : task.done) return false;
      if (view === "today" && (!task.due || task.due > currentDay)) return false;
      if (view === "upcoming" && (!task.due || task.due <= currentDay)) return false;
    }
    if (memberFilter && task.assignee.trim().toLowerCase() !== memberFilter.toLowerCase()) return false;
    const q = search.trim().toLowerCase();
    return !q || [task.title, task.notes, task.assignee].some(text => text.toLowerCase().includes(q));
  }).sort((a, b) => {
    if (view === "completed" || view === "archived") return (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt);
    if (a.due && b.due) return (a.due + a.time).localeCompare(b.due + b.time);
    if (a.due) return -1;
    if (b.due) return 1;
    const priority = { high: 0, normal: 1, low: 2 };
    return priority[a.priority] - priority[b.priority] || b.createdAt.localeCompare(a.createdAt);
  }), [data.tasks, selectedList, view, search, currentDay, memberFilter]);

  // Smart dates (shared/smartDate.ts): "dentist tomorrow 3pm" fills in the due date and time as it's
  // typed. Only while the date hasn't been picked by hand; the words that said it come off the title on save.
  const smartRef = useRef<{ due: string; time: string } | null>(null);
  const typeTitle = (title: string) => {
    if (!editing) return;
    const found = smartDate(title);
    const auto = smartRef.current;
    const handPicked = !!editing.due && !(auto && auto.due === editing.due && auto.time === editing.time);
    if (found && !handPicked) {
      smartRef.current = { due: found.date, time: found.time };
      setEditing({ ...editing, title, due: found.date, time: found.time || editing.time });
    } else if (!found && auto && !handPicked) {
      smartRef.current = null;
      setEditing({ ...editing, title, due: "", time: "" });
    } else setEditing({ ...editing, title });
  };
  const smartFound = editing && smartRef.current && editing.due === smartRef.current.due ? smartDate(editing.title) : null;
  const saveTask = (event: FormEvent) => {
    event.preventDefault();
    if (!editing?.title.trim()) return;
    // A new "@arise" task goes to Arise's AI (lib/ariseAsks.ts); its task is added once Arise has it.
    // (A task being edited can hold one too: it then becomes what Arise is making.)
    {
      const isNew = !data.tasks.some((t) => t.id === editing.id);
      const typed = editing.title;
      const [y, m, d] = (editing.due || "").split("-").map(Number);
      const text = editing.due && !smartRef.current && !/\b(by|before|on|due)\b/i.test(typed) ? `${typed} by ${m}/${d}/${y}` : typed;
      const base = editing;
      const started = startTaskAsk(text, base.id, data.family.members.map((x) => x.name).filter(Boolean));
      if (started) {
        smartRef.current = null;
        setEditing(null);
        setMessage(started.task ? "Sending to Arise…" : "Asking Arise…");
        started.sent.then((a) => {
          const t = started.task;
          // A question is answered in the Arise tab; it isn't a to-do.
          if (!t) { setSection("tasks"); openAsk(a.id); } // the answer opens in the Arise tab, filling in when it's ready
          else if (!isNew) setData((previous) => ({ ...previous, tasks: previous.tasks.map((x) => (x.id === base.id ? { ...x, title: t.title, due: t.due, time: t.dueTime || "", notes: t.notes } : x)) }));
          else setData((previous) => ({ ...previous, tasks: [...previous.tasks, { ...base, title: t.title, due: t.due, time: t.dueTime || "", notes: t.notes, repeat: "none" }] }));
          setMessage(!t ? "Arise is looking into it. The answer will be in the Arise tab in a moment." : a.status === "scheduled" ? `Arise will make it ${a.when.replace(/^Made /, "")} and let you know.` : "Arise is on it. You'll get a notification when it's ready.");
        }).catch((err: Error) => setMessage(err.message || "Arise couldn't take that. Try again."));
        return;
      }
    }
    const smartTitle = smartFound?.title;
    smartRef.current = null;
    const clean = { ...editing, title: (smartTitle || editing.title).trim(), notes: editing.notes.trim(), assignee: editing.assignee.trim(), repeat: editing.due ? editing.repeat : "none" };
    setData(previous => ({
      ...previous,
      tasks: previous.tasks.some(task => task.id === clean.id)
        ? previous.tasks.map(task => task.id === clean.id ? clean : task)
        : [...previous.tasks, clean],
    }));
    setEditing(null);
    if (selectedList !== "all" && selectedList !== clean.listId) setSelectedList(clean.listId);
    if (view === "completed" || (view === "today" && (!clean.due || clean.due > currentDay)) || (view === "upcoming" && (!clean.due || clean.due <= currentDay))) setView("all");
    setMessage("Task saved");
  };
  // The focus timer on a task (iPhone app: Lock Screen and Dynamic Island; lib/duoFocus.ts).
  const [focus, setFocus] = useState<FocusNow | null>(null);
  const beginFocus = async (task: Task, minutes: number) => {
    try {
      setFocus(await startFocus(task, minutes));
      setEditing(null);
      setMessage(`Focus: ${minutes} minutes. It's on your Lock Screen and in the Dynamic Island.`);
    } catch (e: any) { setMessage(e?.message || "The focus timer couldn't start."); }
  };
  const endFocus = () => { setFocus(null); void stopFocus(); };
  const toggleDone = (task: Task) => {
    haptic(task.done ? "light" : "success");
    if (!task.done && focus?.id === task.id) endFocus();
    // A task from Apple Reminders is checked off (or back on) in the Reminders app too.
    if (task.id.startsWith("apple-")) void setAppleReminderDone(task.id.slice(6), !task.done);
    setData(previous => {
      const finished = !task.done;
      const tasks = previous.tasks.map(row => row.id === task.id
        ? { ...row, done: finished, completedAt: finished ? new Date().toISOString() : undefined }
        : row);
      if (finished && task.repeat !== "none" && task.due) {
        const next = nextDate(task.due, task.repeat);
        const onDays = task.repeatDays ? nextDue(task.due, task.repeatDays, task.due) : next;
        if (onDays) tasks.push({ ...task, id: uid(), due: onDays, done: false, completedAt: undefined, createdAt: new Date().toISOString() });
      }
      return { ...previous, tasks };
    });
    setMessage(task.done ? "Task reopened" : "Nice work! Task completed");
  };
  const removeTask = (task: Task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    setData(previous => ({ ...previous, tasks: previous.tasks.filter(item => item.id !== task.id) }));
    setEditing(null);
    setMessage("Task deleted");
  };
  const archiveTask = (task: Task) => {
    setData(previous => ({ ...previous, tasks: previous.tasks.map(item => item.id === task.id ? { ...item, archived: true } : item) }));
    setEditing(null);
    setMessage("Task archived");
  };
  const unarchiveTask = (task: Task) => {
    setData(previous => ({ ...previous, tasks: previous.tasks.map(item => item.id === task.id ? { ...item, archived: false } : item) }));
    setMessage("Task restored");
  };
  const createList = (event: FormEvent) => {
    event.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    if (data.lists.some(list => list.name.toLowerCase() === name.toLowerCase())) { setMessage("That list already exists."); return; }
    const id = uid();
    setData(previous => ({ ...previous, lists: [...previous.lists, { id, name: name.slice(0, 60), color: COLORS[previous.lists.length % COLORS.length] }] }));
    setSelectedList(id);
    setView("all");
    setNewListName("");
    setAddingList(false);
    setMessage("List created");
  };
  const removeList = (list: List) => {
    if (data.lists.length === 1) { setMessage("Keep at least one list."); return; }
    const destination = data.lists.find(other => other.id !== list.id)!;
    if (!window.confirm(`Delete "${list.name}"? Its tasks will move to "${destination.name}".`)) return;
    setData(previous => ({
      ...previous, lists: previous.lists.filter(row => row.id !== list.id),
      tasks: previous.tasks.map(task => task.listId === list.id ? { ...task, listId: destination.id } : task),
    }));
    setSelectedList(destination.id);
    setMessage("List removed; tasks moved safely");
  };
  const exportData = () => {
    const contents = JSON.stringify(data, null, 2);
    const blob = new Blob([contents], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `arise-todo-backup-${currentDay}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Backup downloaded");
  };
  const importData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5_000_000) { setMessage("File too large. Choose a LifeHub backup under 5 MB."); return; }
    try {
      const restored = validate(JSON.parse(await file.text()));
      if (!window.confirm(`Restore ${restored.tasks.length} tasks and ${restored.lists.length} lists? This replaces the tasks saved in your account across devices. Export a backup first if needed.`)) return;
      setData(restored);
      setSelectedList("all");
      setView("all");
      setMessage("Backup restored. Syncing it to your account…");
    } catch (error) { setMessage(error instanceof Error ? error.message : "This file is not a valid backup."); }
  };
  const selectedName = data.lists.find(list => list.id === selectedList)?.name || "All lists";
  const openAdd = () => setEditing(emptyTask(selectedList === "all" ? data.lists[0].id : selectedList));
  const viewTabs: { id: View; title: string; icon: typeof Home; count: number }[] = [
    { id: "all", title: "All tasks", icon: ListTodo, count: active.length },
    { id: "today", title: "Today", icon: Sun, count: dueToday.length },
    { id: "upcoming", title: "Upcoming", icon: CalendarClock, count: upcoming.length },
    { id: "completed", title: "Completed", icon: CheckCheck, count: completed },
    { id: "archived", title: "Archived", icon: Archive, count: archivedCount },
  ];

  const family = data.family;
  // Family today and Groceries widgets (iPhone, iPad, Mac and Apple HomeView, shared/homeWidgets.ts). Your own
  // hubs keep theirs to themselves; LifeHub or FamilyHub, whichever was open last, fills them.
  useEffect(() => {
    if (custom || !sync.loaded) return;
    const send = () => publishLifeWidgets({ home: homeWidget(family, new Date()) });
    send();
    const t = window.setInterval(send, 10 * 60_000); // so "what's next" moves along through the day
    return () => window.clearInterval(t);
  }, [custom, sync.loaded, family.events, family.groceries, family.members, family.calendars]); // eslint-disable-line react-hooks/exhaustive-deps
  // Arise Bank fills this hub's Budget & bills with bank spending, when the person has it on for this hub (lib/bankBridge.tsx).
  useBankFeed(space, token, setFamily, sync.loaded && !sync.recovery, !!data.family.sections.money);
  const [menuGroupsOpen, toggleMenuGroup] = useOpenMenuGroups();
  const bankBridge = useMemo(() => ({ space, hubName: hubTitle, bills: family.bills,
    addBill: (b: Omit<Family["bills"][number], "id" | "paid">) => setFamily((f) => ({ ...f, bills: [...f.bills, { ...b, id: uid(), paid: [] }] })) }), [space, hubTitle, family.bills, setFamily]);
  // Open hubs automatically (lib/hubAutoOpen.ts): this device keeps a copy of LifeHub's rules for every hub.
  useEffect(() => { if (!familySpace && user) saveHubOpenCopy(user.id, family.hubOpen); }, [familySpace, user?.id, family.hubOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const members = family.members;
  const memberByName = (name: string) => members.find(m => m.name.toLowerCase() === name.trim().toLowerCase());
  // The Arise Reader tab is the parent portal, so only parents have it.
  // Getting started was replaced by the first-run walkthrough (components/AppWalkthrough.tsx).
  // Arise Notes was replaced by Arise Docs (Dec 2, 2026): its section is never shown, even for someone who had added it.
  const sections = sectionOrderFor(family).filter(id => id !== "start" && id !== "arisenotes" && !parentOf(id) && isOn(id, family) && id !== "reader"); // Arise Reader is off every hub (the owner, Dec 6, 2026)
  // Health & Fitness is its trackers, each its own app (family.fitInstalled): the old all-in-one app stays out of the
  // menu once someone has them (its section stays on, so links into it still open it).
  const installedSections = sections.filter((id) => ADD_ON_SECTIONS.includes(id) && (id !== "cooked" || familySpace || combinedFitInMenu(family)));
  // Sharing ("linked") opens from Settings (the You sheet and Family & settings), not from the app list.
  // Family & settings is a setting, not a plugin: it opens from the ⋯ / You menu only (the owner, Dec 31, 2026:
  // "Family and settings shouldn't be a plugin or show as a plugin since it's already in the settings menu").
  const builtInSections = sections.filter((id) => !ADD_ON_SECTIONS.includes(id) && id !== "linked" && id !== "family");
  const trial = useLifeHubTrial();
  sectionsNow.current = sections;
  const shown: FamilySection = sections.includes(section) ? section : (parentOf(section) && sections.includes(parentOf(section) as FamilySection)) ? (parentOf(section) as FamilySection) : "home";
  // Every category folds once a plugin is opened (the owner, Jan 1, 2027).
  useEffect(() => { closeAllMenuGroups(); }, [shown, section]); // eslint-disable-line react-hooks/exhaustive-deps
  // One page of a bundle (Money's Gift cards, say) opens the bundle on that page (lib/bundleTab.ts).
  useEffect(() => { if (shown !== section && parentOf(section) === shown) openBundleTab(section); }, [section, shown]);
  // Haptics and motion for the whole hub (lib/appFeel.ts): the page fades in when another part of the hub opens.
  useAppFeel(shown);
  // Doses still to take today show on the Pills tab.
  const pillsDue = dosesOn(family, currentDay).filter((d) => !d.status).length;
  // Linked profiles: invites waiting for this person to accept, shown as a badge and a note on Home.
  const [linkInvites, setLinkInvites] = useState<{ ownerName: string }[]>([]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    linksApi(token).list().then((r) => { if (live) setLinkInvites(r.withMe.filter((l) => l.status === "pending").map((l) => ({ ownerName: l.ownerName }))); }).catch(() => {});
    return () => { live = false; };
  }, [token, shown === "home" || shown === "linked"]);
  // This hub's to-dos for plugins outside its own code, like Google (lib/hubTasksBridge.ts).
  const tasksBridge: HubTasksBridge = {
    hub: familySpace ? "family" : "life",
    tasks: data.tasks.map((t) => ({ id: t.id, title: t.title, done: t.done, dueDate: t.due, dueTime: t.time, notes: t.notes, completedAt: t.completedAt })),
    add: (title, notes, due) => {
      const nid = uid();
      setData((p) => ({ ...p, tasks: [...p.tasks, { id: nid, title: title.slice(0, 200), notes: notes.slice(0, 2000), listId: p.lists[0]?.id ?? "", assignee: "", due: due && isDate(due) ? due : "", time: "", priority: "normal" as Priority, repeat: "none" as Repeat, done: false, createdAt: new Date().toISOString() }] }));
      return nid;
    },
    attach: (taskId, file) => setData((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, notes: attachDoc(t.notes, file) } : t)) })),
    toggle: (taskId) => { const t = data.tasks.find((x) => x.id === taskId); if (t) toggleDone(t); },
    eventsBetween: (from, to) => {
      const out: { id: string; title: string; date: string; time?: string; color?: string }[] = [];
      for (let day = from, n = 0; day <= to && n < 62; day = addDays(day, 1), n++)
        for (const e of eventsOn(family, day)) out.push({ id: `${e.id}-${day}`, title: e.title, date: day, time: e.time || undefined, color: family.calendars.find((c) => c.id === e.calendarId)?.color });
      return out;
    },
  };
  // Red dots (shared/pluginDots.ts): a plugin with something still to track today.
  const pluginDots = usePluginDots();
  // Life Score put a number on the app's icon; it's hidden now (Dec 30, 2026), so the number goes too, once.
  useEffect(() => { try { if (!isNativeApp() || localStorage.getItem("arise-badge-cleared") === "1") return; localStorage.setItem("arise-badge-cleared", "1"); } catch { return; } void setAppBadge(0); }, []);
  const badge = (id: FamilySection) => id === "tasks" ? dueToday.length : id === "pills" ? pillsDue || (pluginDots.pills ?? 0) : id === "linked" ? linkInvites.length : (pluginDots[id] ?? 0);
  const dotted = (id: FamilySection) => id !== "tasks" && id !== "linked" && (pluginDots[id] ?? 0) > 0;
  // How the family arranged the hub (Customize): the phone menu and Home, the same choices as WorkHub.
  // Installed Notes apps may be pinned to Home (see FamilyHome), so Customize keeps and names their tiles too.
  const pinnableNotes = (family.notesInstalled ?? []).map((id) => notesAppPlugin("life", id)).filter((p): p is Plugin => !!p);
  // Installed Sheets apps and Drive (App Store add-ons) may also be pinned to Home and need a
  // menu entry, the same as a Notes-app install — see myNotesApps/phoneItems below.
  // The simple Sheets is retired (Arise Sheets is the one Sheets): it stays only for someone with sheets saved in it.
  const pinnableSheets = (family.sheetsInstalled ?? []).map((id) => sheetsAppPlugin("life", id)).filter((p): p is Plugin => !!p && (!p.retired || (family.sheets?.[p.id]?.length ?? 0) > 0));
  // What you share with your family lives in FamilyHub, not here (shared/familyTransfer.ts).
  useFamilyTransfer({ space: familySpace ? "family" : "life", on: sync.loaded && !sync.recovery && !custom, token, me: Number(user?.id), data: data as unknown as HubWorkspace, setData: setData as unknown as (fn: (d: HubWorkspace) => HubWorkspace) => void });
  // Apps copied to FamilyHub stay mirrored in LifeHub (shared/familyCopy.ts), and earlier moves become copies once.
  useFamilyCopies({ on: sync.loaded && !sync.recovery && !custom && !familySpace, token, me: Number(user?.id), data: data as unknown as HubWorkspace, setData: setData as unknown as (fn: (d: HubWorkspace) => HubWorkspace) => void });
  // "Move to FamilyHub" / "Move to LifeHub" at the top of each app (components/family-hub/MoveBetweenHubs.tsx).
  const moveButton = (TOGGLEABLE as readonly string[]).includes(shown)
    ? <MoveAppButton key={`move-${shown}`} space={familySpace ? "family" : "life"} token={token} userId={user?.id} section={shown as FamilySection} data={data as unknown as HubWorkspace} setData={setData as unknown as (fn: (d: HubWorkspace) => HubWorkspace) => void} say={setMessage} onMoved={() => setSection("home")} />
    : null;
  // Connections (Google…) aren't menu items: they're under ⋯ → Connections (Dec 2, 2026).
  const installedApps = (family.sheetsInstalled ?? []).map((id) => officeAppPlugin("life", id)).filter((p): p is Plugin => !!p && !isConnection(p) && !p.retired);
  // Arise Arcade's games, each its own plugin (Dec 16, 2026), sit together under Games in the menu, not one by one.
  const installedGames = installedApps.filter((p) => isGamePluginId(p.id));
  const installedOffice = installedApps.filter((p) => !isGamePluginId(p.id));
  const myGameIds = installedGames.map((p) => gameOfPlugin(p.id)!.id);
  const gameOpen = (p: Plugin) => kitOpen === `pro:${proAppOf(p.target.kind === "officeApp" ? p.target.href : "")}`;
  // A sub hub starts with just Home and Tasks (shared/subHubSetup.ts): Docs, Slides, Sheets and Designs are added there
  // from the Plugin Store like the rest.
  const lifeEssentials = (customSpace?.parent ? [] : essentialsIds("life")).map((id) => officeAppPlugin("life", id)).filter((p): p is Plugin => !!p && !installedOffice.some((x) => x.id === p.id));
  // Already on a para team: Para Team is added to LifeHub's apps once.
  // The old all-in-one Health & Fitness app becomes its trackers, each its own app, once (shared/fitGroups.ts
  // splitCombinedFit). Only after the account has loaded, so it acts on their real data.
  // (The app itself is retired, so this reads whether they'd had it rather than isOn.)
  const cookedOn = family.sections.cooked === true;
  useEffect(() => {
    if (familySpace || !sync.loaded || sync.recovery || !splitCombinedFit(family, cookedOn)) return;
    setFamily((f) => splitCombinedFit(f, f.sections.cooked === true) ?? f);
  }, [familySpace, sync.loaded, sync.recovery, cookedOn, family.fitSplit]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fitness Stats, Steps, Workout Friends and Form Check are inside Workouts now; Personal Trainer and Healthy Recipes
  // are gone (shared/fitGroups.ts mergeFitTrackers): anyone who had them gets Workouts, once, after the account loads.
  const fitMerge = mergeFitTrackers(family.fitInstalled);
  useEffect(() => {
    if (!sync.loaded || sync.recovery || !fitMerge) return;
    setFamily((f) => { const next = mergeFitTrackers(f.fitInstalled); return next ? { ...f, fitInstalled: next } : f; });
  }, [sync.loaded, sync.recovery, !!fitMerge]); // eslint-disable-line react-hooks/exhaustive-deps
  useParaTeamAutoAdd(!!user && sync.loaded && !sync.recovery && !custom, token, user?.id, "life", (family.sheetsInstalled ?? []).includes("life-para-team"), () => {
    const p = officeAppPlugin("life", "life-para-team");
    if (p) setFamily((f) => ({ ...f, sheetsInstalled: setLifeSheetsApp(f.sheetsInstalled, p, true) }));
  });
  // Arise Reader comes with a teacher or parent account: added when they arrive from arisereader.com, and once
  // otherwise, in LifeHub (not a family's shared FamilyHub or a custom hub; lib/readerAutoAdd.ts).
  useReaderAutoAdd(!!user && sync.loaded && !sync.recovery && !custom && !familySpace, user, "life", (family.sheetsInstalled ?? []).includes("life-reader"), () => {
    const p = officeAppPlugin("life", "life-reader");
    if (p) setFamily((f) => ({ ...f, sheetsInstalled: setLifeSheetsApp(f.sheetsInstalled, p, true) }));
  }, () => setKitOpen(`pro:${proAppOf("#/pro?app=reader")}`));
  // Arise Notes used to be an Office app here that opened its own page; it's its own plugin now, inside To Do
  // (shared/superApps.ts). Anyone who had added it keeps it, moved over once.
  const hadNotesOffice = (family.sheetsInstalled ?? []).includes("life-arise-notes");
  useEffect(() => {
    if (!user || !sync.loaded || sync.recovery || !hadNotesOffice) return;
    setFamily((f) => ({ ...f, sheetsInstalled: (f.sheetsInstalled ?? []).filter((id) => id !== "life-arise-notes"), sections: f.sections.arisenotes === undefined ? { ...f.sections, arisenotes: true } : f.sections }));
  }, [user?.id, sync.loaded, sync.recovery, hadNotesOffice]); // eslint-disable-line react-hooks/exhaustive-deps
  const drivePlugin = family.driveInstalled ? driveAppPlugin("life") : undefined;
  const dropPlugin = family.dropInstalled ? dropAppPlugin("life") : undefined;
  /** Kit plugins added from WorkHub's shelf. LifeHub's own kits are sections, so these are only
   *  the crossed-over ones; they open full-page like a Notes-app install. */
  // Health & fitness kits are gone (Cooked covers them): hidden from the menu even if added before.
  /** Health & Fitness trackers added as their own apps (shared/fitGroups.ts), in the gallery's order. Not in FamilyHub. */
  const myTrackers = familySpace ? [] : (family.fitInstalled ?? []).map((id) => FIT_PLUGIN_BY_ID.get(id)).filter((t): t is NonNullable<ReturnType<typeof FIT_PLUGIN_BY_ID.get>> => !!t);
  // Arise Link: mini plugins can fill a Child or Name box from the family, and send rows to each other.
  useKitFlowSource(useMemo(() => hubPeople(family.members), [family.members]), family.kitInstalled ?? []);
  // A new hub (the + in the hub switch) made from this one starts with its setup (shared/hubSpaces.ts).
  const setupFrom = useRef(data); setupFrom.current = data;
  useHubSetupSource(sync.loaded ? { hub: custom ? customSpace!.id : familySpace ? "family" : "life", base: "life", name: hubTitle, setup: () => lifeSetup(setupFrom.current as unknown as Record<string, any>, emptyFamily() as unknown as Record<string, unknown>) } : null);
  // Plugins by Arise from the server that this hub has added (Dec 29, 2026): each its own app in the menu.
  const webApps = useMiniApps();
  const myWebs = (family.webInstalled ?? []).map((id) => webApps.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  const myKits = (family.kitInstalled ?? []).map((k) => kitDef(k)).filter((d): d is NonNullable<ReturnType<typeof kitDef>> => !!d && d.category !== "Health & wellness");
  /** Tables made from Templates (components/templates): each one is its own app in the menu, with its own name,
   *  icon and color, like the other plugins (Dec 1, 2026). */
  const myTables = cleanTables(family.tables);
  const pinnableApps = [...pinnableNotes, ...pinnableSheets, ...(drivePlugin ? [drivePlugin] : []), ...(dropPlugin ? [dropPlugin] : [])];
  // FamilyHub's layout is the family's: it never sets your light/dark (one setting for every hub, Dec 1, 2026).
  const layout = withSharedLook(cleanLifeLayout(family.layout, pinnableApps.map((p) => p.id)), familySpace ? undefined : "life");
  // The computer's side menu is one list (shared/menuOrder.ts): built-in apps, Plugin Store apps and the other
  // plugins (Notes, Sheets and Office apps, Drive, Dropbox, kits) move up and down past each other freely.
  // Home and Tasks stay first, Notifications and Family & settings last. Keys: a section's id, or "x:" + the plugin's key.
  const lifeMovable = collapseGroups([...builtInSections, ...installedSections], sections).filter((id) => (TOGGLEABLE as readonly FamilySection[]).includes(id) && id !== "reader") as string[];
  const lifeNatural = [...lifeMovable, ...pinnableNotes.map((p) => `x:notes:${p.id}`), ...installedOffice.map((p) => `x:office:${p.id}`), ...(installedGames.length ? ["x:games"] : []), ...pinnableSheets.map((p) => `x:sheets:${p.id}`),
    ...(drivePlugin ? ["x:drive"] : []), ...(dropPlugin ? ["x:drop"] : []), ...myKits.map((d) => `x:kit:${d.id}`), ...myWebs.map((a) => `x:web:${a.id}`), ...myTrackers.map((t) => `x:fit:${t.id}`), ...myTables.map((t) => `x:table:${t.id}`)];
  const lifeOrder = orderMenu(lifeNatural, family.menuOrder);
  // Home and Tasks first, then the list you arrange, then Notifications and Family & settings.
  const lifeFixed = collapseGroups(builtInSections, sections).filter((id) => !(TOGGLEABLE as readonly FamilySection[]).includes(id) && id !== "reader");
  const lifeMenuKeys = [...lifeFixed.filter((id) => id === "home" || id === "tasks"), ...lifeOrder, ...lifeFixed.filter((id) => id !== "home" && id !== "tasks")];
  // Folders hold built-in apps only, as before (a saved folder that mixed in a Plugin Store app keeps it outside).
  const lifeFolders = layout.folders.map((f) => ({ ...f, items: f.items.filter((id) => builtInSections.includes(id as FamilySection)) }))
    .filter((f, i) => f.items.length > 0 || layout.folders[i].items.length === 0);
  const lifeFolderOf = (key: string) => lifeFolders.find((f) => f.items.includes(key))?.id;
  /** Saves a new menu order, and keeps sectionOrder (the phone menu's) matching it. */
  const saveLifeMenu = (next: string[]) => setFamily((f) => {
    const own = next.filter((k): k is FamilySection => (TOGGLEABLE as readonly string[]).includes(k));
    return { ...f, menuOrder: saveMenuOrder(next, f.menuOrder), sectionOrder: [...own, ...cleanSectionOrder(f.sectionOrder).filter((x) => !own.includes(x))] };
  });
  const canMoveLife = (key: string, dir: -1 | 1) => moveInMenu(lifeOrder, key, dir, lifeFolderOf) !== null;
  const moveSectionBy = (key: string, dir: -1 | 1) => { const next = moveInMenu(lifeOrder, key, dir, lifeFolderOf); if (next) saveLifeMenu(next); };
  const moveSectionTo = (key: string, before: string | null) => saveLifeMenu(dropInMenu(lifeOrder, key, before));
  // Setup shows once per account (lib/seenOnce.ts): on a device that hasn't seen it, ask the account
  // first; the walkthrough waits until that's known so it never jumps ahead of setup.
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupChecked, setSetupChecked] = useState(() => !user || isSampleMode() || duoSetupDone(user.id));
  useEffect(() => {
    if (!user || setupChecked) return;
    let gone = false;
    void fetchSeen().then((seen) => {
      if (gone) return;
      if (seen?.setup) rememberDuoSetupDone(user.id); else setSetupOpen(true);
      setSetupChecked(true);
    });
    return () => { gone = true; };
  }, [user?.id, setupChecked]);
  const setLayout = (next: LifeLayout) => { const stamped = stampLook(layout, next); setFamily((f) => ({ ...f, layout: stamped })); window.dispatchEvent(new Event(SHARED_LOOK_EVENT)); };
  // Stars are saved with this hub (after setLayout, which they use).
  const [menuPins, toggleMenuPin] = usePinnedPlugins(space === "life" ? "todo" : space === "family" ? "family" : `space:${space.slice(7)}`, { pins: layout.menuPins, save: (pins) => setLayout({ ...layout, menuPins: pins }) });
  // The current theme's structural feel, reused for the task list's row style below (see
  // shared/appThemes.ts's HubTheme.homeLayout) — "cards" (today's) for Classic/Sunrise/Forest,
  // a dense tap-chip wrap for Tile/Candy, bracketed text lines for Old Computer, and a quiet
  // thin-divider list for Minimalist.
  const hubLook = useHubLook(layout.theme, night, "todo-night");
  const hubRootRef = useRef<HTMLDivElement | null>(null);
  useLilacColor(layout.lilacBg); // the Lilac panel's background (Dec 13, 2026)
  useNativeBackdrop(hubRootRef, [night, layout.theme, layout.menuLook, layout.lilacBg, hubLook.look?.id, setupOpen]);
  const taskLayout = hubThemeOf(layout.theme).homeLayout ?? "cards";
  // The Tile theme is a Windows-Phone start screen: every app is a tile on Home, so there is no menu strip beside it.
  const tileMode = taskLayout === "tiles";
  const phone = usePhoneMenu(tileMode || hubLook.look ? "drawer" : layout.menuSide, layout.menuClose);
  // Todo Super App: the iPhone Duo's inner screen gets two panes that meet at the fold (see useAriseDuo).
  const duo = useAriseDuo();
  /** The floating tab bar on a phone (Customize → Menu on your phone → Tab bar, the default), with the phone look
   *  picked, inside a split-screen side too (the owner, Dec 5, 2026: a side showed the old look); there the split
   *  screen's one button stands in for the bar's Add and AI. Not in the Duo's book view, which has its own controls. */
  /** A look runs as its own system, everywhere but the Duo's book view and split-screen panes. */
  const osOn = !!hubLook.look && duo.mode !== "book" && !inDuoPane();
  // Tile has the floating black bar too (the owner, Dec 31, 2026: "Add to … tile theme").
  const tabBar = osOn || ((tileMode || layout.menuSide === "tabs") && duo.mode !== "book");
  // The page knows the bottom menu is showing, so a plugin's own player (Audiobooks) sits just above it.
  useEffect(() => { document.documentElement.classList.toggle("hub-tabbar", !!tabBar); return () => document.documentElement.classList.remove("hub-tabbar"); }, [tabBar]);
  const phoneSide = osOn || (tileMode && tabBar) ? "tabs" : tileMode ? "drawer" : layout.menuSide === "tabs" && !tabBar ? "drawer" : layout.menuSide;
  const [youOpen, setYouOpen] = useState(false);
  useEffect(() => {
    const before = document.title;
    document.title = "Todo Super App";
    return () => { document.title = before; };
  }, []);
  // The menu on a computer (Customize). Tasks keeps the full sidebar so its lists stay at hand. The Tile theme
  // keeps it too, as WorkHub does: the start screen's tiles sit beside the menu (it was hidden, so LifeHub had none).
  const dsk = osOn ? "drawer" : shown === "tasks" ? "left" : layout.deskSide;
  // Design #19, the quiet side menu, in LifeHub, FamilyHub and every hub of your own (the owner, Dec 3, 2026; Classic
  // in Customize brings the old menu back): on a computer the top bar goes and the sidebar holds everything.
  const wideLife = useMinWidth(1024);
  // Tile on a phone: one hub switcher, the one every other look has ("[L] LifeHub ⌄"), in the header in place of the
  // row of hub icons, and no second hub row under it leaving a gap (the owner, Dec 31, 2026).
  const tilePhone = tileMode && tabBar && !wideLife;
  // The phone look (shared/hubLayout.ts PhoneLook, Dec 3, 2026): the bottom bar's menus opened the way the computer's
  // menu style does on a phone. Classic and the older themes keep the phone as it was.
  const phoneLook = tabBar && !osOn && !wideLife ? phoneLookOf(layout.menuLook, night) : null;
  // The page behind the hub, the browser's controls and the status bar follow night mode, and the switch is instant.
  useNightChrome(night, hubRootRef, `${phoneLook}|${layout.menuLook}|${layout.theme}|${sync.loaded}`);
  const [lookMenu, setLookMenu] = usePhoneLookMenu();
  /** The side menu hidden or shown (components/HubMenuToggle.tsx): a button on the menu, kept with the account. */
  const hubMenu = useHubMenu();
  // The menu's plugins by use (Customize › Order of plugins in the menu, Dec 4, 2026), counted on this device: each
  // section opened, from the menu or anywhere else, counts.
  const useHub = custom ? customSpace!.id : familySpace ? "family" : "life";
  const byUse = !!layout.menuSort && layout.menuSort !== "set";
  const menuUse = useMenuUse(useHub, byUse);
  useEffect(() => { if (shown !== "home") noteMenuOpen(useHub, groupLabel(shown, sections, SECTION_INFO[shown]?.label ?? shown)); }, [shown, useHub]); // eslint-disable-line react-hooks/exhaustive-deps
  const quiet = wideLife && (dsk === "left" || dsk === "right") && !osOn && quietMenu(layout) && duo.mode !== "book";
  const deskAside = quiet ? "lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[var(--quiet-menu-w,260px)] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-b-0"
    : dsk === "drawer" ? "lg:hidden"
    : dsk === "top" ? "lg:sticky lg:top-16 lg:z-30 lg:block lg:w-full"
    : dsk === "compact" ? "lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh_-_4rem_-_var(--hub-banner-left,0px))] lg:w-[76px] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
    : `lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh_-_4rem_-_var(--hub-banner-left,0px))] lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-b-0 xl:w-72 ${dsk === "right" ? "lg:border-l" : "lg:border-r"}`;
  const [openFolders, setOpenFolders] = useState<string[]>([]);
  // Search everything in LifeHub (header button, Ctrl/⌘ K or "/") and the Daily Brief app.
  const [customizing, setCustomizing] = useState(false);
  // Which Customize tab to open on: the header's Duo button opens straight to "Split screen".
  const [customizeTab, setCustomizeTab] = useState<string | undefined>(undefined);
  const [lockSettings, setLockSettings] = useState(false);
  const [searching, setSearching] = useState(false);
  // Arise Tips (components/AriseTips.tsx): on in every hub until removed (Dec 20, 2026).
  const [tipsOpen, setTipsOpen] = useState(false);
  const showFromTip = (where: string) => { if (where === "store") setStore(true); else if (where === "ai") openAi(); else goSectionRef.current(where); };
  const [briefOpen, setBriefOpen] = useMorningBrief("life", currentDay, !!user && !family.briefOff && !setupOpen && walkthroughDone(user.id));
  /** Opening a menu section. Reading is a page of its own now (/reader), so that one leaves
   *  LifeHub rather than switching section; everything else behaves as it always did. */
  const goSection = (id: string) => {
    if (id === "reader") { goToReader(); return; }
    setSection(id as FamilySection);
  };
  // The iPhone app's Tasks tab is a native screen over the web app (native/arise-native). Everything it does comes back as
  // actions applied here; without the plugin (the website, an older app) the web Tasks screen is used.
  const nativeTasksOpen = useRef(false);
  const latest = useRef({ data, toggleDone, openAdd, goTasks: () => goSection("tasks") });
  latest.current = { data, toggleDone, openAdd, goTasks: () => goSection("tasks") };
  // Home Screen widgets: a tap opens that widget's section, and a link on the Link page widget opens in Safari.
  const goSectionRef = useRef(goSection);
  goSectionRef.current = goSection;
  useEffect(() => {
    if (!isNativeApp()) return;
    listenForDuoLinks((section) => {
      if (section === "tasks" && nativeTasksAvailable()) { latest.current.goTasks(); return; }
      if ((FAMILY_SECTIONS as readonly string[]).includes(section)) goSectionRef.current(section);
    });
  }, []);
  // The focus timer: what's running (read again whenever the app comes back), and its Done and Stop buttons.
  useEffect(() => {
    if (!focusSupported()) return;
    const read = () => { void readFocus().then(setFocus); };
    read();
    const visible = () => { if (document.visibilityState === "visible") read(); };
    document.addEventListener("visibilitychange", visible);
    listenForFocusLinks((link) => {
      // "go" (a widget tap) is handled for the whole app by listenForWidgetGo (main.tsx).
      if (link.kind === "open" || link.kind === "go") return;
      // The widgets' Add and Tasks buttons.
      if (link.kind === "add") { latest.current.openAdd(); return; }
      if (link.kind === "tasks") { latest.current.goTasks(); return; }
      if (link.kind === "done") {
        const t = latest.current.data.tasks.find((x) => x.id === link.id);
        if (t && !t.done) latest.current.toggleDone(t);
      }
      setFocus(null);
      void stopFocus();
    });
    return () => document.removeEventListener("visibilitychange", visible);
  }, []);
  useEffect(() => {
    if (shown !== "tasks" || nativeTasksOpen.current || !nativeTasksAvailable()) return;
    nativeTasksOpen.current = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    void (async () => {
      const ok = await openNativeTasks(tasksPayload(latest.current.data));
      if (!ok) { nativeTasksOpen.current = false; return; }
      timer = setInterval(async () => {
        for (const a of await takeNativeTaskActions()) {
          if (a.type === "toggle") { const t = latest.current.data.tasks.find((x) => x.id === a.id); if (t) latest.current.toggleDone(t); }
          else if (a.type === "delete") setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== a.id) }));
          else if (a.type === "add") setData((p) => ({ ...p, tasks: [...p.tasks, { id: makeId(), title: a.title, notes: "", listId: a.listId || p.lists[0]?.id || "", assignee: "", due: a.due, time: "", priority: "normal", repeat: "none", done: false, createdAt: new Date().toISOString() } as Task] }));
          else if (a.type === "closed") { if (timer) clearInterval(timer); timer = undefined; nativeTasksOpen.current = false; goSection("home"); }
        }
      }, 400);
    })();
    return () => { if (timer) clearInterval(timer); };
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (nativeTasksOpen.current) updateNativeTasks(tasksPayload(data)); }, [data.tasks, data.lists]);
  // With the native screen off: one opened by older web code stays over the app after a live update reloads the web
  // code, and nothing reads its taps any more (ticks and new to-dos went nowhere). Whatever was done there is applied
  // here, then it's closed, when the hub opens and each time the app comes back to the front.
  useEffect(() => {
    if (!user || !sync.loaded || sync.recovery || nativeTasksAvailable() || !nativeTasksPluginThere()) return;
    let busy = false;
    const sweep = async () => {
      if (busy || nativeTasksOpen.current) return;
      busy = true;
      try {
        const actions = await takeNativeTaskActions();
        for (const a of actions) {
          if (a.type === "toggle") { const t = latest.current.data.tasks.find((x) => x.id === a.id); if (t) latest.current.toggleDone(t); }
          else if (a.type === "delete") setData((p) => ({ ...p, tasks: p.tasks.filter((x) => x.id !== a.id) }));
          else if (a.type === "add") setData((p) => ({ ...p, tasks: [...p.tasks, { id: makeId(), title: a.title, notes: "", listId: a.listId || p.lists[0]?.id || "", assignee: "", due: a.due, time: "", priority: "normal", repeat: "none", done: false, createdAt: new Date().toISOString() } as Task] }));
        }
        await closeNativeTasks();
      } finally { busy = false; }
    };
    void sweep();
    const back = () => { if (document.visibilityState === "visible") void sweep(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [user, sync.loaded, sync.recovery]); // eslint-disable-line react-hooks/exhaustive-deps
  // Built when search opens (it uses the menu, defined further down), so it never runs before that exists.
  const buildSearchEntries = (): HubSearchEntry[] => {
    if (!searching || !user) return [];
    const out: HubSearchEntry[] = [], f = family;
    const dw = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
    // Apps: everything in the menu (sections and installed apps), with their icons, like a phone's search.
    for (const it of phoneItems) out.push({ id: `s-${it.id}`, kind: "Section", title: it.label, keywords: it.id === "app-store" ? "add plugins apps store" : undefined, icon: it.icon, color: it.color, open: it.onClick });
    // Apps not added yet: under "In the Plugin Store", opening straight on that app's page.
    for (const p of pluginsFor("life", { teacher: user.role === "teacher" || !!user.isAdmin, arise: user.role === "teacher" || user.role === "parent" || !!user.isAdmin })) {
      if (!isAddable(p) || lifeInstalled(p, family, family.notesInstalled, family.sheetsInstalled)) continue;
      const Icon = STORE_ICONS[p.icon] ?? kitIcon(p.icon);
      out.push({ id: `store-${p.id}`, kind: STORE_KIND, title: p.name, sub: p.tagline, keywords: `${p.category} ${p.description}`.slice(0, 300), icon: <Icon />, color: p.color, open: () => { setStoreOpenApp(p.id); setStore(true); } });
    }
    // Only when the Daily Brief app is added (App Store), so searching can't open something removed.
    if (!family.tipsOff) out.push({ id: "tips", kind: "Section", title: "Arise Tips", sub: "A tip of the day and every tip", keywords: "tips help how to learn tricks", icon: <TipsBulb />, open: () => setTipsOpen(true) });
    if (!family.briefOff) out.push({ id: "brief", kind: "Section", title: "Daily Brief", sub: "Today at a glance", keywords: "morning summary today brief", icon: <Sun />, open: () => setBriefOpen(true) });
    out.push({ id: "customize", kind: "Section", title: "Customize", sub: "Menu, folders and Home", keywords: "settings layout", icon: <Settings2 />, open: () => setCustomizing(true) });
    out.push({ id: "passcode", kind: "Section", title: "Passcode & locks", sub: "Lock plugins and notes", keywords: "lock passcode password privacy hide secure settings", icon: <Lock />, open: () => setLockSettings(true) });
    // The Plugin Store is in the menu (phoneItems "app-store"), so it is in search once already: only add it when it isn't.
    if (!phoneItems.some((it) => it.id === "app-store")) out.push({ id: "store", kind: "Section", title: "Plugin Store", keywords: "add plugins apps store", icon: <ShoppingBag />, open: () => setStore(true) });
    for (const t of data.tasks) out.push({ id: t.id, kind: "Tasks", title: t.title, sub: [t.done ? "Done" : "", t.due && `Due ${dw(t.due)}`].filter(Boolean).join(" · "), keywords: t.notes, open: () => goSection("tasks") });
    for (const e of f.events) out.push({ id: e.id, kind: "Calendar", title: e.title, sub: [dw(e.date), e.location].filter(Boolean).join(" · "), keywords: e.notes, open: () => goSection("calendar") });
    for (const n of f.notes) out.push({ id: n.id, kind: "Notes", title: n.locked ? n.title || "Locked note" : n.title || n.body.slice(0, 60) || "Note", keywords: n.locked ? "" : n.body.slice(0, 400), open: () => goSection("notes") });
    for (const m of f.members) out.push({ id: m.id, kind: "Family", title: m.name, sub: m.kind === "kid" ? "Kid" : "Adult", open: () => goSection("family") });
    for (const r of f.recipes) out.push({ id: r.id, kind: "Recipes", title: r.title, sub: r.tags, keywords: r.ingredients.join(" "), open: () => goSection("recipes") });
    for (const g of f.groceries) out.push({ id: g.id, kind: "Grocery list", title: g.name, sub: [g.qty, g.aisle, g.checked ? "In the cart" : ""].filter(Boolean).join(" · "), open: () => goSection("grocery") });
    for (const m of f.meals) out.push({ id: m.id, kind: "Meals", title: m.text || f.recipes.find((r) => r.id === m.recipeId)?.title || "Meal", sub: `${dw(m.date)} · ${m.slot}`, open: () => goSection("meals") });
    for (const c of f.contacts) out.push({ id: c.id, kind: "Contacts", title: c.name, sub: [c.role, c.phone].filter(Boolean).join(" · "), keywords: `${c.email} ${c.note}`, open: () => goSection("contacts") });
    for (const b of f.birthdays) out.push({ id: b.id, kind: "Birthdays", title: b.name, sub: `${b.month}/${b.day}`, open: () => goSection("birthdays") });
    for (const b of f.bills) out.push({ id: b.id, kind: "Bills", title: b.name, sub: `$${b.amount.toFixed(2)} · due the ${b.dueDay}`, keywords: b.category, open: () => goSection("money") });
    for (const c of f.chores) out.push({ id: c.id, kind: "Chores", title: c.title, open: () => goSection("chores") });
    for (const j of f.journal) out.push({ id: j.id, kind: "Journal", title: j.title || dw(j.date), sub: dw(j.date), keywords: j.body.slice(0, 300), open: () => goSection("journal") });
    for (const c of f.countdowns) out.push({ id: c.id, kind: "Countdowns", title: c.title, sub: dw(c.date), open: () => goSection("countdowns") });
    for (const t of f.trips) out.push({ id: t.id, kind: "Trips", title: t.name || "Trip", sub: [t.destination, dw(t.start)].filter(Boolean).join(" · "), open: () => goSection("trips") });
    return out;
  };
  const [storeOpenApp, setStoreOpenApp] = useState<string | null>(null);
  /** Who shared the plugin the store was opened on, from a share notification (shared/sharedStoreLink.ts). */
  const [storeSharedBy, setStoreSharedBy] = useState("");
  // A plugin a visitor picked in the public Plugin Store before signing up opens here (lib/guestPlugin.ts).
  useEffect(() => { const g = takeGuestPlugin("life"); if (!g) return; if (g.id) setStoreOpenApp(g.id); setStore(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [more, setMore] = useState(false);
  const headerHidden = useAutoHideHeader(!more && !searching && !customizing);
  const [privacy, setPrivacy] = useState(false);
  // Google & Apple Reminders in ⋯, as in WorkHub (Dec 11, 2026: every hub gets every hub feature).
  const [linksOpen, setLinksOpen] = useState(false);
  // The ⋯ on a plugin in the computer's menu (open, pin, move, remove), as in WorkHub (Dec 11, 2026).
  const [itemMenu, setItemMenu] = useState<string | null>(null);
  const google = useGoogleStatus(token && !isSampleMode() ? token : null);
  /** A Notes-app install (see shared/notesApp.ts; e.g. Work Notes, added from the App Store) open
   *  full-page, by its App Store plugin id. Not a FamilySection, so it sits alongside `section`. */
  const [notesAppOpen, setNotesAppOpenState] = useStayOnRefresh<string | null>(familySpace ? "family-notes-app" : "life-notes-app", null);
  const setNotesAppOpen = (id: string | null) => { setNotesAppOpenState(id); };
  /** Notes-app plugins this family added from the Store that aren't built into LifeHub. */
  const myNotesApps = pinnableNotes;
  const setNotesAppRecords = (pid: string, update: (all: Family["notesApps"][string]) => Family["notesApps"][string]) =>
    setFamily((f) => ({ ...f, notesApps: { ...f.notesApps, [pid]: update(f.notesApps[pid] ?? []) } }));
  /** Sheets, Drive, and Drop (App Store add-ons) open full-page, the same way a Notes-app install does. */
  const [sheetsAppOpen, setSheetsAppOpenState] = useStayOnRefresh<string | null>(familySpace ? "family-sheets-app" : "life-sheets-app", null);
  const setSheetsAppOpen = (id: string | null) => { setSheetsAppOpenState(id); };
  const [driveOpen, setDriveOpenState] = useStayOnRefresh("life-drive", false);
  const setDriveOpen = (on: boolean) => { setDriveOpenState(on); };
  const [dropOpen, setDropOpenState] = useStayOnRefresh("life-drop", false);
  const setDropOpen = (on: boolean) => { setDropOpenState(on); };
  /** A Kit plugin added from WorkHub's shelf (App Store), open full-page. LifeHub's own kit plugins
   *  are menu sections; these crossed-over ones work like a Notes-app install. */
  const [kitOpen, setKitOpenState] = useStayOnRefresh<string | null>(familySpace ? "family-kit" : "life-kit", null);
  // Each screen keeps where you scrolled, until the app is closed: going back to Home lands where you left it
  // (lib/scrollSpots.ts, the owner, Dec 31, 2026).
  useScrollSpot(`${familySpace ? "family" : "life"}|${shown}|${notesAppOpen ?? ""}|${sheetsAppOpen ?? ""}|${driveOpen ? 1 : 0}|${dropOpen ? 1 : 0}|${kitOpen ?? ""}`);
  const webOpen = kitOpen?.startsWith("web:") ? webApps.find((a) => `web:${a.id}` === kitOpen) ?? null : null;
  /** A game (or the Games page) is open: its Games group in the menu stays open. */
  const gamesOpen = kitOpen === `pro:${GAMES_PAGE_APP}` || installedGames.some(gameOpen);
  // Sticky notes on any page (components/PageStickies.tsx) belong to the screen they were put on.
  useStickyScreen(`${shown}-${kitOpen ?? ""}`);
  // One color from the top of the screen down while a plugin is open: the hub behind it takes the plugin's page color
  // (lib/pluginPageColor.ts; the owner, Jan 2, 2027: "Again another plugin with a gap color change").
  const contentRef = useRef<HTMLElement | null>(null);
  usePluginPageColor(contentRef, shown !== "home" || !!(kitOpen || notesAppOpen || sheetsAppOpen || driveOpen || dropOpen));
  // The plugins a sticky note can be pinned to (components/PageStickies.tsx "Show on"), by the names in the menu.
  useStickyPlugins(sections.map((id) => ({ key: `${id}-`, name: groupLabel(id, sections, SECTION_INFO[id]?.label ?? id) })));
  const setKitOpen = (id: string | null) => { setKitOpenState(id); };
  /** The floating add menu (bottom right), the same idea as WorkHub's: one button that adds
   *  anything, instead of a + wedged into the header beside the search, bell and ⋯ buttons. */
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!addMenu) return;
    const away = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.("[data-add-toggle]")) return; if (addRef.current && !addRef.current.contains(e.target as Node)) setAddMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAddMenu(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [addMenu]);
  /** Leaves whatever full-page app is open. Every nav entry calls this before opening its own, so
   *  one more app can never leave a stale one showing — which is what made tapping Home while Drop
   *  was open look like a frozen screen. */
  /** A Health & Fitness tracker: the one for this part (a meal opens Food Diary), or the Home card's. It's added to
   *  their apps if it wasn't, since they're using it. */
  const openFit = (part?: string | null) => {
    const id = part ? trackerForPart(part) : homeFitTracker(family.fitInstalled);
    setFamily((f) => (fitInstalledOn(f.fitInstalled, id) ? f : { ...f, fitInstalled: setFitInstalled(f.fitInstalled, id, true) }));
    setStore(false);
    setNotesAppOpenState(null); setSheetsAppOpenState(null); setDriveOpenState(false); setDropOpenState(false);
    setKitOpen(`fit:${id}`);
  };
  openFitRef.current = openFit;
  const closeApps = () => { setNotesAppOpenState(null); setSheetsAppOpenState(null); setDriveOpenState(false); setDropOpenState(false); setKitOpenState(null); };
  /** A tapped notification must land on its screen, not behind whatever was open: full-page apps, the task editor (it's
   *  kept for 12 hours and reopens by itself when the app starts), the Plugin Store, search, Customize and the menus. */
  const dismissOverlays = () => {
    closeApps();
    reopened.current = true; setOpenTaskId(null); setEditing(null);
    setStore(false); setCustomizing(false); setSearching(false); setAddMenu(false); setYouOpen(false); setLockSettings(false); setLookMenu(false);
  };
  // Tile theme: anything open on top of the start screen (a section, an app, the store) is "away" from Start.
  // The Start button, the phone's back button and the edge swipe all return to Home.
  const awayFromStart = tileMode && (shown !== "home" || !!notesAppOpen || !!sheetsAppOpen || driveOpen || dropOpen || !!kitOpen || store);
  const backToStart = useBackToStart(awayFromStart, () => { closeApps(); setStore(false); setSection("home"); });
  // The guided tour (WorkHubTour) opens real sections as it goes so each step points at the
  // actual screen; it asks with this event.
  useEffect(() => {
    const open = (e: Event) => {
      const want = (e as CustomEvent<{ section?: string }>).detail?.section as FamilySection | undefined;
      if (!want || !sectionOrderFor(family).includes(want)) return;
      closeApps();
      setCustomizing(false);
      setSection(want);
      phone.setRail(true);
    };
    window.addEventListener("arise-tour:open", open);
    return () => window.removeEventListener("arise-tour:open", open);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useMemo(() => cleanSpreadsheets(family.sheets?.["life-sheets"]), [family.sheets]);
  const setSheets = (update: (all: Spreadsheet[]) => Spreadsheet[]) =>
    setFamily((f) => ({ ...f, sheets: { ...(f.sheets ?? {}), "life-sheets": update(cleanSpreadsheets((f.sheets ?? {})["life-sheets"])) } }));
  const driveFiles = useMemo(() => cleanDriveFiles(family.drive), [family.drive]);
  const setDriveFiles = (update: (all: ReturnType<typeof cleanDriveFiles>) => ReturnType<typeof cleanDriveFiles>) =>
    setFamily((f) => ({ ...f, drive: update(cleanDriveFiles(f.drive)) }));
  const learningAccess = useLearningAccess(token);
  /** A program they don't have yet: a parent adds it on the Reader page (its Add-ons panel); anyone else, on the plan page. */
  const getLearning = user?.role === "parent" ? () => {
    closeApps(); setSection("reader");
    window.setTimeout(() => document.getElementById("parent-plans")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
  } : undefined;
  /** Arise Learning (Reader, Math, History, Connect) sits in LifeHub for parents. Teachers and admins have it in WorkHub. */
  const learningHere = user?.role === "parent" && !user?.isAdmin;
  /** Arise Reader: a parent's own Reader page here; for a teacher or admin, their Reader in WorkHub. */
  const readerHere = sections.includes("reader");
  // Arise Reader is its own page now (/reader), the same one for a parent and a teacher, so
  // this no longer forks between a section here and a tab over in WorkHub.
  const openReader = () => { closeApps(); goToReader(); };
  const phoneItems: PhoneMenuItem[] = [
    // Right below Home: Arise Reader, then Arise Learning (Math, History, Connect), for everyone.
    ...collapseGroups([...builtInSections, ...installedSections], sections).filter((id) => id !== "reader").flatMap((id): PhoneMenuItem[] => { const Icon = SECTION_ICONS[id]; const item: PhoneMenuItem = { id, label: groupLabel(id, sections, SECTION_INFO[id].label), icon: <Icon />, active: !notesAppOpen && !kitOpen && !sheetsAppOpen && leadOf(shown, sections) === id, badge: badge(id), onClick: () => { closeApps(); goSection(id); } };
      return id !== "home" || !learningHere ? [item] : [item,
        ...LEARNING_APPS.map((a) => ({ id: `learning-${a.id}`, label: a.short, icon: <a.icon className={a.text} />, active: false, color: a.color, onClick: () => openLearning(a.id, learningAccess[a.id], getLearning) }))]; }),
    ...(!family.tipsOff ? [{ id: "arise-tips", label: "Arise Tips", icon: <TipsBulb />, active: tipsOpen, color: "#6a55dc", onClick: () => { setTipsOpen(true); } }] : []),
    ...myNotesApps.map((p) => ({ id: `notes-app-${p.id}`, label: p.name, icon: <StickyNote />, active: notesAppOpen === p.id, color: p.color, onClick: () => { closeApps(); setNotesAppOpen(p.id); } })),
    ...pinnableSheets.map((p) => ({ id: `sheets-app-${p.id}`, label: p.name, icon: <Table />, active: sheetsAppOpen === p.id, color: p.color, onClick: () => { closeApps(); setSheetsAppOpen(p.id); } })),
    // Docs, Slides, Sheets and Designs come with LifeHub, each its own plugin (they were one, WorkHub Essentials,
    // until Dec 11, 2026); any of them added from the store sits with the other added apps instead.
    ...[...installedOffice, ...lifeEssentials].map((p) => { const pro = p.target.kind === "officeApp" ? proAppOf(p.target.href) : ""; return { id: `office-app-${p.id}`, label: p.name, icon: <OfficeAppIcon icon={p.icon} />, active: !!pro && kitOpen === `pro:${pro}`, color: p.color, onClick: () => { closeApps(); if (pro) setKitOpen(`pro:${pro}`); else if (p.target.kind === "officeApp") window.location.hash = p.target.href; } }; }),
    // Each added game (in the Games folder: lifeMenuFolders below).
    ...installedGames.map((p) => ({ id: `game-app-${p.id}`, label: p.name, icon: <GamesNav />, active: gameOpen(p), color: p.color, onClick: () => { closeApps(); setKitOpen(`pro:${proAppOf(p.target.kind === "officeApp" ? p.target.href : "")}`); } })),
    ...(drivePlugin ? [{ id: "drive-app", label: drivePlugin.name, icon: <FolderOpen />, active: driveOpen, color: drivePlugin.color, onClick: () => { closeApps(); setDriveOpen(true); } }] : []),
    ...(dropPlugin ? [{ id: "drop-app", label: dropPlugin.name, icon: <QrCode />, active: dropOpen, color: dropPlugin.color, onClick: () => { closeApps(); setDropOpen(true); } }] : []),
    ...myKits.map((d) => ({ id: `kit-${d.id}`, label: d.name, icon: <Puzzle />, active: kitOpen === d.id, color: d.color, onClick: () => { closeApps(); setKitOpen(d.id); } })),
    ...myWebs.map((a) => ({ id: `kit-web:${a.id}`, label: a.name, icon: (() => { const KI = kitIcon(a.icon); return <KI />; })(), active: kitOpen === `web:${a.id}`, color: a.color, onClick: () => { closeApps(); setKitOpen(`web:${a.id}`); } })),
    ...myTrackers.map((t) => ({ id: `kit-fit:${t.id}`, label: t.name, icon: <OfficeAppIcon icon={t.icon} />, active: kitOpen === `fit:${t.id}`, color: t.color, onClick: () => { closeApps(); setKitOpen(`fit:${t.id}`); } })),
    ...myTables.map((t) => ({ id: `kit-tables:${t.id}`, label: t.name, icon: <TemplateIcon name={t.icon} />, active: kitOpen === `tables:${t.id}`, color: t.color, onClick: () => { closeApps(); setKitOpen(`tables:${t.id}`); } })),
    // The App Store sits in the phone menu and the app drawer, not tucked away in the ⋯ menu.
    { id: "app-store", label: "Plugin Store", icon: <ShoppingBag />, active: false, color: "#6a55dc", onClick: () => setStore(true) },
  ];
  /** Taking a plugin out right in the phone menu (swipe its row left, or Edit; the menu asks first, Dec 26, 2026): the
   *  same as the computer menu's ×. Its data stays and adding it back brings it all back; a template table goes with its
   *  rows. Home, the Plugin Store, Arise Learning, Notifications and the hub's own apps can't be removed. */
  const phoneRemove = (id: string): { run: () => void; note?: string } | null => {
    const gone = (name: string) => setMessage(`${name} removed. Add it back any time from the Plugin Store.`);
    const plugin = (p: Plugin | undefined, after?: () => void) => p ? { run: () => { togglePlugin(p, false); after?.(); gone(p.name); } } : null;
    if ((TOGGLEABLE as readonly string[]).includes(id)) {
      // A group (two or more of its apps on) goes as the one row it is.
      const members = groupMembers(id, sections);
      const ids = (members.length > 1 ? members : [id as FamilySection]);
      const name = groupLabel(id, sections, SECTION_INFO[id as FamilySection].label);
      return { run: () => { setFamily((f) => ({ ...f, sections: { ...f.sections, ...Object.fromEntries(ids.map((k) => [k, false])) } })); if (ids.includes(shown)) goSection("home"); gone(name); } };
    }
    if (id === "arise-tips") return plugin(PLUGINS.find((p) => p.hub === "life" && p.target.kind === "tips"), () => setTipsOpen(false));
    if (id.startsWith("notes-app-")) return plugin(myNotesApps.find((p) => `notes-app-${p.id}` === id));
    if (id.startsWith("sheets-app-")) return plugin(pinnableSheets.find((p) => `sheets-app-${p.id}` === id));
    if (id.startsWith("office-app-")) { const p = installedOffice.find((x) => `office-app-${x.id}` === id); return plugin(p, () => { if (p && p.target.kind === "officeApp" && kitOpen === `pro:${proAppOf(p.target.href)}`) setKitOpen(null); }); }
    if (id.startsWith("game-app-")) { const p = installedGames.find((x) => `game-app-${x.id}` === id); return plugin(p, () => { if (p && gameOpen(p)) setKitOpen(null); }); }
    if (id === "drive-app") return plugin(drivePlugin, () => setDriveOpen(false));
    if (id === "drop-app") return plugin(dropPlugin, () => setDropOpen(false));
    if (id.startsWith("kit-web:")) {
      const a = myWebs.find((x) => `kit-web:${x.id}` === id); if (!a) return null;
      return { run: () => { setFamily((f) => ({ ...f, webInstalled: (f.webInstalled ?? []).filter((k) => k !== a.id) })); if (kitOpen === `web:${a.id}`) setKitOpen(null); gone(a.name); } };
    }
    if (id.startsWith("kit-fit:")) {
      const t = myTrackers.find((x) => `kit-fit:${x.id}` === id); if (!t) return null;
      return { run: () => { setFamily((f) => ({ ...f, fitInstalled: setFitInstalled(f.fitInstalled, t.id, false) })); if (kitOpen === `fit:${t.id}`) setKitOpen(null); gone(t.name); } };
    }
    if (id.startsWith("kit-tables:")) {
      const t = myTables.find((x) => `kit-tables:${x.id}` === id); if (!t) return null;
      return { note: "This deletes the table and everything in it.", run: () => { setFamily((f) => ({ ...f, tables: cleanTables(f.tables).filter((x) => x.id !== t.id) })); if (kitOpen === `tables:${t.id}`) setKitOpen(null); setMessage(`${t.name} removed.`); } };
    }
    if (id.startsWith("kit-")) {
      const d = myKits.find((x) => `kit-${x.id}` === id); if (!d) return null;
      return { run: () => { setFamily((f) => ({ ...f, kitInstalled: (f.kitInstalled ?? []).filter((k) => k !== d.id) })); if (kitOpen === d.id) setKitOpen(null); gone(d.name); } };
    }
    return null;
  };
  /** The phone menu's items, each with its remove when it has one. */
  const withRemove = (list: PhoneMenuItem[]): PhoneMenuItem[] => list.map((i) => { const r = phoneRemove(i.id); return r ? { ...i, onRemove: r.run, removeNote: r.note } : i; });
  /** The phone menu's and app drawer's folders: the person's own, plus Games holding every added game. */
  const lifeMenuFolders = withGamesFolder(layout.folders, installedGames.map((p) => `game-app-${p.id}`));
  // Passcode lock (components/lock/PrivacyLock.tsx): which app is open, and the apps that can be locked.
  const openAppId = notesAppOpen ? `notes-app-${notesAppOpen}` : sheetsAppOpen ? `sheets-app-${sheetsAppOpen}` : driveOpen ? "drive-app" : dropOpen ? "drop-app" : kitOpen ? `kit-${kitOpen}` : leadOf(shown, sections);
  const openAppName = phoneItems.find((i) => i.id === openAppId)?.label ?? SECTION_INFO[shown]?.label ?? "This app";
  const lockableApps = phoneItems.filter((i) => i.id !== "home" && i.id !== "app-store" && !/^(arise-|learning-|office-app-)/.test(i.id)).map((i) => ({ id: i.id, label: i.label }));
  const makeId = uid;
  const calendarTasks = data.tasks.map(task => ({ id: task.id, title: task.title, due: task.due, time: task.time, assignee: task.assignee, done: task.done }));
  const common = { family, setFamily, today: currentDay, makeId, say: setMessage };
  // Shared apps (components/family-hub/SharedApp.tsx): a Share button on each app, and when someone shares
  // this app with you, their copy (to use together, or look at) in place of yours if you choose it.
  // Sharing a LifeHub plugin with one person (the "… shares Kitchen with you" banner and each plugin's Share button)
  // is gone: sharing with family is FamilyHub, and only FamilyHub (the owner, Jan 1, 2027: "anything shared should be
  // in family hub"). Everyone who joins with the family code shares everything in it.
  const appProps = common;
  // Widgets (Home Screen and Lock Screen): agenda, to-dos, bills, goals, notes, countdowns, email and weather.
  const weatherFeed = useLifeFeed<Forecast>(family.weather.place ? `/api/lifehub/weather?place=${encodeURIComponent(family.weather.place)}&unit=${family.weather.unit}` : null, 0);
  // Worked out once typing or tapping pauses (not on every keystroke), so the page never waits on it.
  useEffect(() => {
    if (custom) return; // the iPhone widgets show LifeHub and FamilyHub, not your own hubs
    const t = window.setTimeout(() => {
      const listName = (id: string) => data.lists.find(l => l.id === id)?.name;
      publishWidgets(duoWidgetSlots(family, data.tasks.filter(t => !t.archived).map(t => ({ id: t.id, title: t.title, due: t.due, time: t.time, done: t.done, listName: listName(t.listId) })), currentDay, weatherFeed.data ?? null));
      // The iPhone widgets' 40 designs (native/widget-extension/DuoDesigns.swift) all read this one board.
      const live = data.tasks.filter(t => !t.archived);
      publishDuoBoard(duoBoard(live.map(t => ({ id: t.id, title: t.title, due: t.due, time: t.time, done: t.done, listName: listName(t.listId) })),
        data.lists.map(l => ({ name: l.name, color: l.color, count: live.filter(t => !t.done && t.listId === l.id).length })), currentDay));
      // The Links widget: your Link page's links, each opening in Safari.
      publishDuoLinks("life", family.linkPage?.links || []);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [family, data.tasks, data.lists, currentDay, weatherFeed.data]);
  // The full-screen quick launch widgets (lib/duoLaunch.ts): unread mail, the latest emails and unread chats, when
  // the app opens or comes back, and every five minutes while it's open.
  useEffect(() => {
    if (!user || !token || custom) return;
    const run = () => { if (document.visibilityState === "visible") void refreshLaunchWidget(familySpace ? "family" : "life", token); };
    run();
    const t = window.setInterval(run, 5 * 60_000);
    document.addEventListener("visibilitychange", run);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", run); };
  }, [user?.id, token, custom, familySpace]); // eslint-disable-line react-hooks/exhaustive-deps
  // The quick launch widgets on this hub's own Home (Widgets board, components/widgets/LaunchFaces.tsx): the same
  // board the iPhone widgets read, today's events, and a way to check a task off from the widget.
  const launchToggle = useRef<(id: string) => void>(() => {});
  launchToggle.current = (id: string) => { const t = data.tasks.find((x) => x.id === id); if (t && !t.done) toggleDone(t); };
  useEffect(() => {
    const t = window.setTimeout(() => {
      const listName = (id: string) => data.lists.find(l => l.id === id)?.name;
      const live = data.tasks.filter(x => !x.archived);
      const board = duoBoard(live.map(x => ({ id: x.id, title: x.title, due: x.due, time: x.time, done: x.done, listName: listName(x.listId) })),
        data.lists.map(l => ({ name: l.name, color: l.color, count: live.filter(x => !x.done && x.listId === l.id).length })), currentDay);
      const events = homeWidget(family, new Date()).events.filter((e) => !e.past).map((e) => ({ time: e.time, title: e.title, color: e.color }));
      setLaunchHub(familySpace ? "family" : "life", { board, events, check: (id) => launchToggle.current(id) });
    }, 600);
    return () => window.clearTimeout(t);
  }, [family, data.tasks, data.lists, currentDay, familySpace]); // eslint-disable-line react-hooks/exhaustive-deps
  // Circles tapped on the To-do and Chore checklist widgets: saved as done when the app opens.
  useEffect(() => watchHubWidgetTaps((t) => t.id !== "duo.worktodos" && t.id !== "duo.share.work", (taps) => {
    // Share to Todo Super App (the iPhone share sheet): to-dos read from a screenshot, text or link.
    const shared = sharedTodos(taps, "life");
    if (shared.length) {
      setData((p) => ({ ...p, tasks: [...p.tasks, ...shared.map((s) => ({ id: makeId(), title: s.title, notes: [s.notes, s.source ? `From a ${s.source.toLowerCase()} shared to Todo Super App` : ""].filter(Boolean).join("\n"), listId: p.lists[0]?.id || "", assignee: "", due: s.due, time: s.time, priority: "normal", repeat: "none", done: false, createdAt: new Date().toISOString() } as Task))] }));
      setMessage(sharedMessage(shared.length, "life"));
    }
    const tasks = latest.current.data.tasks.filter((t) => !t.archived).map((t) => ({ id: t.id, title: t.title, due: t.due, time: t.time, done: t.done }));
    const chores = taps.some((t) => t.id === "duo.chores" || t.id === "duo.grocery");
    const { done } = applyDuoWidgetTaps(taps, tasks, emptyFamily(), today(), makeId);
    for (const id of done) { const t = latest.current.data.tasks.find((x) => x.id === id); if (t && !t.done) latest.current.toggleDone(t); }
    // "Later" on a widget: the task moves to tomorrow.
    const later = new Set(taps.filter((t) => t.id === "duo.todos" && t.action === "later" && t.item).map((t) => t.item!));
    if (later.size) {
      const d = new Date(); d.setDate(d.getDate() + 1);
      const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      setData((p) => ({ ...p, tasks: p.tasks.map((t) => (later.has(t.id) && !t.done ? { ...t, due: tomorrow } : t)) }));
    }
    if (chores) setFamily((f) => applyDuoWidgetTaps(taps, [], f, today(), makeId).family);
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Apple Watch (native/duo-watch): the Life side of the watch (tasks, calendar, chores, groceries, habits,
  // medicine, bills and money, meals, countdowns, notes); what's done there comes back here (shared/watchDuo.ts).
  useEffect(() => {
    // FamilyHub is its own hub on the watch (it used to write over LifeHub's part). Your own hubs aren't on it.
    if (custom) return;
    const t = window.setTimeout(() => publishWatchPart(familySpace ? "family" : "life", lifeWatchPart(family, data.tasks, data.lists, currentDay), currentDay, (user?.displayName || "").split(" ")[0], { token, userId: Number(user?.id) || 0 }), 800);
    return () => window.clearTimeout(t);
  }, [data.tasks, data.lists, currentDay, family, user?.displayName, familySpace]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user || custom) return;
    return watchActions((actions) => {
      // Checking off goes through the page (its undo, haptics and Apple Reminders); "done" says which way, so a
      // change the watch also saved to the account isn't undone here.
      for (const a of actions) {
        if (a.type !== "toggle" || typeof a.id !== "string") continue;
        const t = latest.current.data.tasks.find((x) => x.id === a.id);
        if (t && (typeof a.done !== "boolean" || a.done !== t.done)) latest.current.toggleDone(t);
      }
      // Added, changed or deleted to-dos (shared/watchEdits.ts).
      const edits = actions.filter((a) => a.type === "add" || a.type === "edit" || a.type === "delete");
      if (edits.length) setData((p) => { const out = applyWatchToLife({ tasks: p.tasks, lists: p.lists }, edits, today(), new Date().toISOString(), makeId); return out.tasks === p.tasks ? p : { ...p, tasks: out.tasks as Task[] }; });
      // Chores, groceries, habits, medicine, bills, notes and events.
      const rest = actions.filter((a) => !TASK_EDITS.has(a.type));
      if (rest.length) setFamily((f) => applyLifeWatch(f, rest, today(), makeId));
    }, familySpace ? "family" : "life");
  }, [user?.id, familySpace]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where the Getting started page's buttons go (components/GettingStarted.tsx).
  const guideCanOpen = (t: string) => ["customize", "store", "search", "passcode", "notifications"].includes(t)
    || (t === "reader" ? sections.includes("reader") : (FAMILY_SECTIONS as readonly string[]).includes(t) && t !== "start");
  const guideOpen = (t: string) => {
    if (t === "customize") setCustomizing(true);
    else if (t === "store") setStore(true);
    else if (t === "search") setSearching(true);
    else if (t === "passcode") setLockSettings(true);
    else if (t === "reader") { closeApps(); setSection("reader"); }
    else if (sections.includes(t as FamilySection)) { closeApps(); goSection(t); }
    // An app they haven't added yet: its page in the App Store, ready to add.
    else { setStoreOpenApp(`life-${t}`); setStore(true); }
  };
  /** Apps that belong together (shared/appGroups.ts) share one menu tile; this strip switches between them. */
  /** This hub's daily check-ins (components/daily/): the Tasks list's rows, and the Daily Check-in plugin's card. */
  const lifeDaily: DailyInput = {
                family, setFamily, say: setMessage,
                settings: family.daily, setSettings: (update) => setFamily((f) => ({ ...f, daily: update(fillDaily(f.daily)) })),
                // LifeHub: your own (Cooked and Accountability are yours). FamilyHub: the family's, shared by everyone in it,
                // and each tick is saved under the name of whoever ticked it.
                // Each hub shows check-ins only from the plugins installed in that hub (Nov 25, 2026).
                on: { cooked: fitTrackersOn(family), accountability: isOn("accountability", family), habits: isOn("habits", family), routines: isOn("routines", family), pills: isOn("pills", family), chores: isOn("chores", family) },
                shared: familySpace, by: familySpace ? (user?.displayName || "") : "", writeDone: !familySpace,
                // Where a check-in is tracked in full: Cooked on the right screen, or Accountability on that task.
                open: (c) => {
                  if (c.open.section === "cooked") { openFit(c.open.app || null); return; }
                  if (c.open.acctTask) { const h = window.location.hash.split("?")[0] || "#/lifehub"; window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${h}?task=${encodeURIComponent(c.open.acctTask)}`); }
                  goSection(c.open.section);
                },
              };
  const stripIds = groupMembers(shown, sections);
  const appGroupStrip: ReactNode = stripIds.length > 1 ? (
    <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={groupOf(shown)?.label} data-testid="app-group-strip">
      {stripIds.map((id) => <button key={id} type="button" role="tab" aria-selected={id === shown} data-testid={`app-group-${id}`} onClick={() => { closeApps(); goSection(id); }}
        className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition ${id === shown ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{SECTION_INFO[id].label}{badge(id) > 0 && <span className="rounded-full bg-white/25 px-1.5 text-xs">{badge(id)}</span>}</button>)}
    </div>) : null;
  const startFor = (app: SuperAppId) => (superStart?.app === app ? superStart : null);
  const superWaiting = <div className="grid grid-cols-1 min-h-[40vh] place-items-center" role="status" aria-label="Opening"><RefreshCw className="animate-spin text-violet-600" size={30} /></div>;
  // The Arise Feed theme: Home is the swipe feed (its cards check off to-dos, move them and open where they came from).
  const feedHome = <AriseFeed {...appProps} token={token} lifeTasks={data.tasks as any} lists={data.lists} familySpace={familySpace} userName={(user?.displayName || "").split(" ")[0]}
    onToggleTask={(id) => { const task = data.tasks.find((row) => row.id === id); if (task) toggleDone(task); }}
    onMoveTask={(id, due) => setData((previous) => ({ ...previous, tasks: previous.tasks.map((row) => (row.id === id ? { ...row, due } : row)) }))}
    go={(next) => setSection(next as FamilySection)} onEditTheme={() => { setCustomizeTab("look"); setCustomizing(true); }} />;
  // Spotlight (components/spotlight/): Home's dark band and Overview, and the Tasks screen's dark header, on a phone
  // and on a computer, in the white panel beside the dark menu (the owner, Dec 25, 2026: the computer didn't look
  // like Spotlight).
  const spotOn = phoneLook === "spotlight" || (quiet && layout.menuLook === "spotlight");
  const noAppOver = !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && !store;
  const spotHome = spotOn && shown === "home" && noAppOver && layout.theme !== "feed";
  const spotTasks = spotOn && shown === "tasks" && noAppOver;
  const spotTasksData: SpotTaskLike[] = data.tasks.map((t) => ({ id: t.id, title: t.title, dueDate: t.due, dueTime: t.time, done: t.done, doneAt: t.completedAt, archived: t.archived, priority: t.priority, listId: t.listId }));
  const familySpot: FamilySpot | null = spotHome ? {
    hubLabel: custom ? customSpace!.name : familySpace ? "Family" : "Life",
    current: custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo",
    initials: initialsOf(user?.displayName || user?.username || ""),
    bell: () => bellFor("relative inline-flex items-center justify-center"),
    onYou: () => { setAddMenu(false); setLookMenu(false); setYouOpen(true); },
    onSearch: () => setSearching(true),
    onNewTask: openAdd,
    onQuickNote: () => { startQuickNote(); goSection("notes"); },
    onAddEvent: () => goSection("calendar"),
    tasks: spotTasksData,
    onOpenTask: (id) => { const task = data.tasks.find((t) => t.id === id); if (task) setEditing({ ...task }); },
    below: () => <>{homeExtras()}<HubTrialNote trial={trial} which="life" upgradeHref="#/billing" /></>,
  } : null;
  // "Add plugins" on Home for a new person's first 3 days (the owner, Dec 28, 2026); a pick opens the Store at it.
  // FamilyHub's code on Home until someone else has joined (the owner, Jan 1, 2027), in every look.
  const inviteCard = familySpace && familyInvite ? <FamilyInvite info={familyInvite} noPeople={!family.members.length} onAddPeople={() => goSection("family")} onWho={onFamilyPeople} /> : null;
  const addPlugins = <AddPluginsCard userId={user?.id} hub="life" onStore={(id) => { dismissOverlays(); setStoreSharedBy(""); setStoreOpenApp(id ?? null); setStore(true); }} />;
  // Launcher (Dec 29, 2026): on a phone, Home is a Home Screen of the plugins (components/launcher/LauncherHome.tsx).
  const launcherOn = phoneLook === "launcher" && shown === "home" && noAppOver && layout.theme !== "feed";
  const launcherLeft = launcherOn ? tasksLeft(spotTasksData, currentDay) : [];
  const nowHmL = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;
  const launcherHome = launcherOn ? <LauncherHome order={layout.drawerOrder} onArrange={(keys) => setLayout({ ...layout, drawerOrder: mergeOrder(keys, layout.drawerOrder) })} wallpaper={layout.wallpaper} apps={withRemove(sortByUse(phoneItems.filter((i) => i.id !== "home"), (i) => i.label, menuUse, layout.menuSort))}
    onOpen={(item) => { noteMenuOpen(useHub, item.label); item.onClick(); }} onLibrary={() => { setAddMenu(false); setYouOpen(false); setLookMenu(true); }}
    next={launcherNext(family.events.map((e) => ({ title: e.title, date: e.date, time: e.time })), currentDay, nowHmL)}
    tasks={launcherLeft.slice(0, 3).map((t) => ({ id: t.id, title: t.title, onToggle: () => { const task = data.tasks.find((row) => row.id === t.id); if (task) toggleDone(task); } }))}
    left={launcherLeft.length} onTasks={() => goSection("tasks")}
    below={<>{inviteCard}{addPlugins}<HubTrialNote trial={trial} which="life" upgradeHref="#/billing" /></>} /> : null;
  // Marquee (Dec 29, 2026): Home is a big poster hello, today's banner, the next to-dos and every plugin as a poster,
  // on a phone and a computer (components/marquee/MarqueeHome.tsx).
  const mqHome = (phoneLook === "marquee" || (quiet && layout.menuLook === "marquee")) && shown === "home" && noAppOver && layout.theme !== "feed";
  const marqueeHome = mqHome ? <MarqueeHome hubLabel={custom ? customSpace!.name : familySpace ? "Family" : "Life"}
    current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"}
    name={(user?.displayName || user?.username || "").trim().split(/\s+/)[0] || ""}
    bell={() => bellFor("relative inline-flex items-center justify-center")} onSearch={() => setSearching(true)}
    today={marqueeToday(spotTasksData, currentDay)} todayIso={currentDay}
    onToggle={(id) => { const task = data.tasks.find((row) => row.id === id); if (task) toggleDone(task); }} onTasks={() => goSection("tasks")}
    apps={withRemove(sortByUse(phoneItems.filter((i) => i.id !== "home"), (i) => i.label, menuUse, layout.menuSort))}
    onOpen={(item) => { noteMenuOpen(useHub, item.label); item.onClick(); }}
    below={() => <>{inviteCard}{addPlugins}{homeExtras()}<HubTrialNote trial={trial} which="life" upgradeHref="#/billing" /></>}
    grid={layout.homeGrid ?? null} onGrid={(g) => setLayout({ ...layout, homeGrid: g })} /> : null;
  const familyContent: ReactNode = launcherHome ? launcherHome : marqueeHome ? marqueeHome : shown === "home" && layout.theme === "feed" ? feedHome : shown === "home" ? <FamilyHome {...common} setupFamily={familySpace} invite={inviteCard} spot={familySpot} first={addPlugins} openShopping={() => { setSelectedList(SHOPPING_LIST_ID); goSection("tasks"); }} recap={<Recaps family={family} setFamily={setFamily} tasks={data.tasks} go={goSection} flush />} openFitness={!familySpace && fitTrackersOn(family) ? () => openFit(null) : undefined} tasks={calendarTasks} go={setSection} name={(user?.displayName || "").split(" ")[0]} onToggleTask={id => { const task = data.tasks.find(row => row.id === id); if (task) toggleDone(task); }} openNotesApp={setNotesAppOpen} appTiles={phoneItems.filter((i) => i.id !== "home").map((i) => ({ id: `app-${i.id}`, label: i.label, icon: i.icon, color: i.color, badge: i.badge, onClick: i.onClick }))} />
    : shown === "calendar" ? <FamilyCalendar {...appProps} heading={familySpace ? undefined : LIFE_HEADINGS.calendar} tasks={calendarTasks} onOpenTasks={() => { setSection("tasks"); setView("today"); }} />
    : shown === "reader" ? <Suspense fallback={<div className="grid grid-cols-1 min-h-[40vh] place-items-center"><RefreshCw className="animate-spin text-violet-600" size={30} /></div>}><Reader say={setMessage} night={night} /></Suspense>
    : shown === "lifeplan" ? <LifePlanApp {...common} go={setSection} openStore={() => setStore(true)} />
    // Cooked, Personal Training, Arise Notes and Podster (shared/superApps.ts): their own screens, signed in with this account, in To Do's look.
    : shown === "cookedpt" ? <SuperHeadExtra.Provider value={moveButton}><SuperBoundary key="cookedpt" name="Personal Trainer Hub"><Suspense fallback={superWaiting}><CookedPtInDuo key={startFor("cookedpt")?.at ?? 0} say={setMessage} night={night} start={startFor("cookedpt")?.page} /></Suspense></SuperBoundary></SuperHeadExtra.Provider>
    : shown === "arisenotes" ? <SuperHeadExtra.Provider value={moveButton}><SuperBoundary key="arisenotes" name="Arise Notes"><Suspense fallback={superWaiting}><NotesInDuo key={startFor("arisenotes")?.at ?? 0} family={family} setFamily={setFamily} night={night} start={startFor("arisenotes")?.page} /></Suspense></SuperBoundary></SuperHeadExtra.Provider>
    // Podcasts and its parts are drawn in the audio plugins' own spot (audioPage, Now Playing, Dec 30, 2026).
    : shown === "podster" ? null
    // Audiobooks, Music, Radio, Study Podster and Arise Social: parts of Podcasts that are their own plugins (Dec 12, 2026).
    : MEDIA_PLUGIN_BY_ID.has(shown) ? null
    // Arise Feed: the week as a swipe feed; its cards check off to-dos and move them, and open the part they came from.
    : shown === "wiki" ? <WikiFeed say={appProps.say} token={token} student={user?.role === "student"} userId={user?.id} />
    : shown === "screen" ? <ScreenFeed say={appProps.say} token={token} student={user?.role === "student"} userId={user?.id} />
    // Wartime: World War II on the same day it happened; its daily reminder is a check-in in this hub's list.
    // Daily Check-in: the check-in card, a plugin people add (off for everyone until they do, Nov 30, 2026).
    : shown === "checkin" ? <DailyCheckinPage input={lifeDaily} />
    // Fidget Spinners: ten full-screen spinners with haptics (components/Spinners.tsx).
    : shown === "spinners" ? <Spinners />
    : shown === "quizzes" ? <OnlineQuizzes token={token} />
    : shown === "stepquizzes" ? <OnlineQuizzes token={token} variant="steps" />
    : shown === "teamchat" ? <TeamChat token={token} hub={familySpace ? "family" : "life"} />
    : shown === "wartime" ? <Wartime say={appProps.say} token={token} userId={user?.id} today={currentDay} daily={family.daily} setDaily={(fn) => setFamily((f) => ({ ...f, daily: fn(f.daily) }))} />
    // The other History plugins (shared/warList.ts): the same page for World War I, the Civil War, Korea and Vietnam.
    : isWarKey(shown) ? <Wartime key={shown} war={warOfKey(shown)!.id} say={appProps.say} token={token} userId={user?.id} today={currentDay} daily={family.daily} setDaily={(fn) => setFamily((f) => ({ ...f, daily: fn(f.daily) }))} />
    // Arise Feed is a theme (Home above), not a section any more.
    // Family & settings ends with "Move between hubs" (LifeHub ⇄ FamilyHub).
    : shown === "notes" && !familySpace ? <Notes {...appProps} heading={LIFE_HEADINGS.notes} />
    : shown === "family" ? <div className="space-y-6">{familySpace ? LIFE_VIEWS.family!(appProps) : <Members {...appProps} personal />}{!familySpace && <HubAutoOpenSettings family={family} setFamily={setFamily} say={setMessage} />}<MoveBetweenHubs space={familySpace ? "family" : "life"} token={token} data={data as unknown as HubWorkspace} setData={setData as unknown as (fn: (d: HubWorkspace) => HubWorkspace) => void} say={setMessage} /></div>
    : LIFE_VIEWS[shown] ? <BankBridgeContext.Provider value={bankBridge}>{LIFE_VIEWS[shown]!(appProps)}</BankBridgeContext.Provider>
    : isKitLifeId(shown) && kitDef(shown) ? <KitPlugin key={shown} def={kitDef(shown)!} records={family.kit} setRecords={(update) => setFamily((f) => ({ ...f, kit: update(f.kit) }))} today={currentDay} makeId={makeId} say={setMessage} />
    : null;

  // Signed-out visitors always use the unified sign-in and account creation page.
  // Now Playing (shared/hubMultitask.ts, the owner, Dec 30, 2026): a plugin that plays audio (Podcasts and its parts,
  // Meditate, Sleep, Bible, Focus) is drawn in its own spot below, so when the person opens another plugin while it
  // plays, it stays open, hidden, and the sound goes on; the Now Playing bar shows it on every page until it's closed.
  const npName = shown === "podster" ? "Podcasts" : MEDIA_PLUGIN_BY_ID.get(shown)?.name ?? SECTION_INFO[shown]?.label ?? "";
  useEffect(() => { installNowPlaying(); return () => closeNowPlaying(); }, []);
  useEffect(() => { setNowPlayingPlace(shown, npName); }, [shown, npName]);
  const nowPlayingState = useNowPlaying();
  useEffect(() => { if (nowPlayingState) rememberPlayed(nowPlayingState.section, nowPlayingState.title, nowPlayingState.sub); }, [nowPlayingState?.section, nowPlayingState?.title, nowPlayingState?.sub]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every premium plugin's own widget, on the iPhone's Home Screen and on Home here (shared/premiumWidgets.ts).
  usePremiumWidgets({ on: !!user && sync.loaded && !custom, hub: familySpace ? "family" : "life", token, role: user?.role, today: currentDay, family, forecast: weatherFeed.data ?? null,
    // The Shopping list's widget is built in: every LifeHub and FamilyHub has it (Jan 1, 2027).
    keys: [...PREMIUM_LIFE.filter((p) => lifeInstalled(p, family, family.notesInstalled, family.sheetsInstalled)).map((p) => premiumKeyOf(p.id)), "shopping"],
    board: (family.widgetBoard ?? []).filter((w) => isPremiumWidget(w.type)).map((w) => w.type.slice(8)) });
  const audioSection: FamilySection | null = playsAudio(shown) ? shown : nowPlayingState && playsAudio(nowPlayingState.section) ? nowPlayingState.section as FamilySection : null;
  const audioPage = (s: FamilySection): ReactNode => s === "podster"
    ? <SuperHeadExtra.Provider value={moveButton}><SuperBoundary key="podster" name="Arise Podcasts"><Suspense fallback={superWaiting}><PodsterInDuo family={family} setFamily={setFamily} say={setMessage} night={night} start={startFor("podster")} /></Suspense></SuperBoundary></SuperHeadExtra.Provider>
    : MEDIA_PLUGIN_BY_ID.has(s) ? <SuperHeadExtra.Provider value={moveButton}><SuperBoundary key={s} name={MEDIA_PLUGIN_BY_ID.get(s)!.name}><Suspense fallback={superWaiting}><PodsterInDuo key={s} only={s as MediaPluginId} family={family} setFamily={setFamily} say={setMessage} night={night} /></Suspense></SuperBoundary></SuperHeadExtra.Provider>
    : LIFE_VIEWS[s] ? <BankBridgeContext.Provider value={bankBridge}>{LIFE_VIEWS[s]!(appProps)}</BankBridgeContext.Provider> : null;
  // The page container below leaves an audio plugin to that spot (so it's never drawn twice).
  const pageContent: ReactNode = audioSection && audioSection === shown ? null : familyContent;
  // The plugin switcher (hub-pieces/PluginSwitcher.tsx): the plugins opened lately on this device, in this hub.
  const [switcherOpen, setSwitcherOpen] = useState(false);
  if (!user) return <Redirect to="/signin" replace />;
  if (!sync.loaded && !sync.error) return <HubWaiting label="Opening your tasks…" />;
  if (!sync.loaded) return <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#f6f7fc] px-4 text-center text-slate-800">
    <CloudOff size={40} className="text-rose-500" /><h1 className="text-2xl font-black">We couldn't open your saved LifeHub lists.</h1><p className="max-w-md text-sm text-slate-600">{sync.error}</p><button onClick={sync.retry} className={buttonClass + " bg-violet-700 px-6 text-white"}><RefreshCw size={17} /> Try again</button><button onClick={() => void signOut()} className="text-sm font-bold text-slate-500">Switch account</button>
  </div>;
  const saveStatus = sync.view.kind === "saved" ? "Saved to account" : sync.view.kind === "waiting" ? "Saving soon…" : sync.view.kind === "saving" ? "Saving to cloud…" : sync.view.kind === "retrying" ? "Waiting for connection…" : "Needs your attention";

  /** Arise Learning, right below Home: Arise Reader, then Math, History and Connect, each in its own color. */
  const lifeLearning = <div className={dsk === "top" ? "flex shrink-0 items-center gap-1" : "pb-1 pt-2"} data-testid="life-learning">
    {dsk !== "top" && dsk !== "compact" && <div className="flex items-center gap-2 px-1 pb-1.5 pt-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Arise Learning</span>
      <span className="h-px flex-1 bg-gradient-to-r from-sky-300 via-amber-300 to-pink-300" aria-hidden />
    </div>}
    <div className={dsk === "top" ? "flex items-center gap-1" : "space-y-0.5"}>
      {LEARNING_APPS.map((a) => {
        const has = learningAccess[a.id];
        return <button key={a.id} type="button" onClick={() => openLearning(a.id, has, getLearning)} data-testid={`life-learning-${a.id}`} title={has ? `Open ${a.label}` : `${a.label}: add it from your plan page`}
          className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-slate-700 transition hover:bg-slate-50 hover:text-slate-950 ${dsk === "top" ? "" : "w-full"} ${dsk === "compact" ? "justify-center" : ""}`}>
          <LearningIcon id={a.id} />
          <span className={`min-w-0 flex-1 truncate ${dsk === "compact" ? "sr-only" : ""}`}>{a.label}</span>
          {!has && dsk !== "compact" && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: a.soft, color: a.color }}>Add-on</span>}
        </button>;
      })}
    </div>
  </div>;
  /** Adds or removes a Plugin Store app: used by the gallery and by the menu's remove buttons. */
  // Arise Intelligence opened from the tab bar, the menu, the iPhone widget or Siri in a hub that doesn't have it yet:
  // it's added (the same as from the Plugin Store, free plan's limit included), then it opens.
  aiAdd.current = () => { if (aiOff) { hubToast(AI_OFF_MESSAGE); return; } if (!family.widgets.chat) { const p = PLUGINS.find((x) => x.id === "life-assistant"); if (p) togglePlugin(p, true); } };
  /** Health & Fitness trackers (Water, Sleep, Food Diary, Workouts…) are each their own app (family.fitInstalled);
   *  the bundle is added when Health & Fitness itself is on or every tracker is. */
  const isInstalledHere = (p: Plugin) => p.id === "life-cooked" ? fitBundleOn(family.fitInstalled) : lifeInstalled(p, family, family.notesInstalled, family.sheetsInstalled);
  /** Opens an added plugin: from the Plugin Store, and from its widget (the "?go=plugin" links). */
  const openPlugin = (p: Plugin) => {
    const at = pluginOpens(p);
    // A Health & Fitness tracker is its own app.
    if (p.target.kind === "fitPart") { closeApps(); setKitOpen(`fit:${p.id}`); setStore(false); return; }
    if (at && "section" in at) setSection(at.section);
    if (p.target.kind === "brief") { setBriefOpen(true); setStore(false); return; }
    if (p.target.kind === "tips") { setTipsOpen(true); setStore(false); return; }
    if (p.target.kind === "sheetsApp") { setSheetsAppOpen(p.target.id); setStore(false); return; }
    if (p.target.kind === "officeApp") { setStore(false); const pro = proAppOf(p.target.href); if (pro) { closeApps(); setKitOpen(`pro:${pro}`); } else window.location.hash = p.target.href; return; }
    if (p.target.kind === "driveApp") { setDriveOpen(true); setStore(false); return; }
    if (p.target.kind === "dropApp") { setDropOpen(true); setStore(false); return; }
    if (p.target.kind === "kit") { closeApps(); setKitOpen(p.target.id); setStore(false); return; }
    if (p.target.kind === "webPlugin") { closeApps(); setKitOpen(`web:${p.target.id}`); setStore(false); return; }
    if (p.target.kind === "assistantPro") { setStore(false); navigate("/billing"); return; }
    // A widget's "section" is really Home, so land on its own part there once it has rendered,
    // instead of just the top of a Home that might be long.
    if (p.target.kind === "widget" && p.target.widget === "board") goToHomePart("widgets");
    setStore(false);
    if (p.target.kind === "assistant") setMessage("Tap the ✦ button at the bottom right to chat.");
  };
  openPluginNow.current = (key) => { if (key === "shopping") { closeApps(); setStore(false); setSelectedList(SHOPPING_LIST_ID); goSection("tasks"); return; } const p = PREMIUM_LIFE.find((x) => premiumKeyOf(x.id) === key); if (p && isInstalledHere(p)) openPlugin(p); else { setStoreSharedBy(""); setStoreOpenApp(`life-${key}`); setStore(true); } };
  // One "added" message (Dec 23, 2026: the owner saw two): in the Plugin Store, the store says it (and only once the
  // plugin really is in); from anywhere else (Ari, a pack, a link), the hub does.
  const sayAdded = (msg: string) => { if (!store) setMessage(msg); };
  const togglePlugin = (p: Plugin, on: boolean) => {
        // Every plugin uses one of Free's 3, Health & Fitness trackers included, in FamilyHub too (Dec 22, 2026).
        if (on && p.target.kind === "fitPart" && !family.fitSplit && appsFull(todoPlan, planHub, appsIn(planHub, data))) { openUpgrade("apps", p); return; }
        if (on && p.id === "life-cooked" && !todoPlan?.unlimited && !family.fitSplit) { openUpgrade("apps", p); return; }
        if (p.target.kind === "fitPart") {
          const id = p.id;
          setFamily((f) => ({ ...f, fitInstalled: setFitInstalled(f.fitInstalled, id, on) }));
          if (on) sayAdded(`${p.name} added. It's in your menu as its own app.`);
          else if (kitOpen === `fit:${id}`) setKitOpen(null);
          return;
        }
        // The Health and Fitness plugin bundle: every tracker, each added as its own app. Removing it removes them all
        // (and the combined Health & Fitness app, for anyone who had it).
        if (p.id === "life-cooked") {
          setFamily((f) => { const next = { ...f, fitInstalled: on ? allFitPlugins() : [] }; return on ? next : setLifePlugin(next, p, false); });
          if (on) sayAdded("All 22 Health & Fitness apps added. Each one is in your menu.");
          else if (kitOpen?.startsWith("fit:")) setKitOpen(null);
          return;
        }
        // Free has room for 3 App Store apps (across both hubs): a 4th opens the upgrade box instead.
        if (on && countsAsApp("life", p, family) && appsFull(todoPlan, planHub, appsIn(planHub, data))) { openUpgrade("apps", p); return; }
        // A plugin by Arise from the server: its own app in the menu, counted like the rest (Dec 29, 2026).
        if (p.target.kind === "webPlugin") {
          const webId = p.target.id;
          setFamily((f) => ({ ...f, webInstalled: on ? [...new Set([...(f.webInstalled ?? []), webId])] : (f.webInstalled ?? []).filter((k) => k !== webId) }));
          if (on) sayAdded(`${p.name} added. Find it in your menu.`);
          else if (kitOpen === `web:${webId}`) setKitOpen(null);
          return;
        }
        // A Kit plugin from WorkHub's shelf. LifeHub's own kits are sections and fall through to
        // setLifePlugin below, the same as before.
        if (p.target.kind === "kit") {
          const kitId = p.target.id;
          setFamily((f) => ({ ...f, kitInstalled: setKitInstalled(f.kitInstalled, p, on) }));
          if (on) sayAdded(`${p.name} added. Find it in your menu.`);
          else if (kitOpen === kitId) setKitOpen(null);
          return;
        }
        if (p.target.kind === "notesApp") {
          setFamily((f) => ({ ...f, notesInstalled: setLifeNotesApp(f.notesInstalled, p, on) }));
          if (on) sayAdded(`${p.name} added. Find it in your menu.`);
          else if (notesAppOpen === p.target.id) setNotesAppOpen(null);
          return;
        }
        if (p.target.kind === "sheetsApp" || p.target.kind === "officeApp") {
          setFamily((f) => ({ ...f, sheetsInstalled: setLifeSheetsApp(f.sheetsInstalled, p, on) }));
          // Adding never leaves the Plugin Store (Dec 13, 2026): it only opens when you tap Open, so you can keep adding.
          if (on) sayAdded(`${p.name} added. Find it in your menu.`);
          else if (p.target.kind === "sheetsApp" && sheetsAppOpen === p.target.id) setSheetsAppOpen(null);
          return;
        }
        setFamily((f) => setLifePlugin(f, p, on));
        // Podster taken out: its new-episode alerts stop on this iPhone too.
        if (p.target.kind === "section" && p.target.section === "podster" && !on) forgetDuoPodPush(token);
        if (p.target.kind === "driveApp" && !on) setDriveOpen(false);
        if (p.target.kind === "dropApp" && !on) setDropOpen(false);
        // A widget (like the Widgets board) is a part of Home, not its own section: adding it
        // should land you looking at it, the same as tapping Open does below, not leave you to
        // go find it yourself.
        if (p.target.kind === "widget" && p.target.widget === "board" && on) sayAdded("Widgets added to Home. Tap Add widget to pick your first one.");
      };
  /** Removes an app from the menu right where it is (no trip to the Plugin Store). Its saved data stays; adding it
   *  back from the Plugin Store brings everything back. */
  const removeFromMenu = (id: FamilySection) => {
    const label = SECTION_INFO[id].label;
    // Asked in the page, not with window.confirm: a browser told to stop a page's dialogs (and some phone
    // app views) answers "no" to that without showing anything, so the plugin silently stayed.
    setRemoving({ label, run: () => {
      setFamily((f) => ({ ...f, sections: { ...f.sections, [id]: false } }));
      if (shown === id) goSection("home");
    } });
  };
  /** Removes a Plugin Store app that isn't a menu section (a Notes or Sheets app, Drive, Drop, a kit), the same way the gallery does. */
  const removeApp = (p: Plugin) => setRemoving({ label: p.name, run: () => togglePlugin(p, false) });
  const removeX = (label: string, onClick: () => void, testId: string) => dsk === "compact" ? null : (
    <button type="button" onClick={onClick} aria-label={`Remove ${label} from the menu`} title="Remove from the menu" data-testid={testId}
      className="flex shrink-0 items-center justify-center self-center rounded-lg px-1.5 py-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 lg:opacity-0 lg:group-hover/navitem:opacity-100 lg:focus:opacity-100">
      <X className="h-4 w-4" />
    </button>
  );
  /** Holding an app in the menu (touch screens have no hover): asks to remove it. */
  const holdToRemove = (id: FamilySection) => ({
    onPointerDown: (e: RPointerEvent) => { if (e.pointerType === "mouse") return; held.current = false; holdTimer.current = window.setTimeout(() => { held.current = true; removeFromMenu(id); }, 650); },
    onPointerUp: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); },
    onPointerLeave: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); },
    onPointerCancel: () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); },
    onContextMenu: (e: RMouseEvent) => { e.preventDefault(); if (!held.current) removeFromMenu(id); },
  });
  // Every plugin besides the menu sections (Notes, Office and Sheets apps, Drive, Dropbox, kits), by its key in lifeOrder.
  const lifeExtras = new Map<string, { label: string; body: ReactNode }>();
  pinnableNotes.forEach((p) => lifeExtras.set(`x:notes:${p.id}`, { label: p.name, body: <>
              <button type="button" onClick={() => { closeApps(); setNotesAppOpen(p.id); }} aria-current={notesAppOpen === p.id ? "page" : undefined} data-testid={`lifehub-notes-app-${p.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${notesAppOpen === p.id ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={p.id}><StickyNote className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{p.name}</span>
              </button>{removeX(p.name, () => removeApp(p), `lifehub-remove-notes-app-${p.id}`)}
            </> }));
  installedOffice.forEach((p) => { const pro = p.target.kind === "officeApp" ? proAppOf(p.target.href) : ""; lifeExtras.set(`x:office:${p.id}`, { label: p.name, body: <>{pro ? <button type="button" onClick={() => { closeApps(); setKitOpen(`pro:${pro}`); }} aria-current={kitOpen === `pro:${pro}` ? "page" : undefined} data-testid={`lifehub-office-app-${p.id}`} className={`flex min-h-10 w-full min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === `pro:${pro}` ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}><MenuTile id={p.id}><OfficeAppIcon icon={p.icon} className="h-4 w-4 shrink-0" /></MenuTile><span className="truncate">{p.name}</span></button> : <a href={p.target.kind === "officeApp" ? p.target.href : "#/lifehub"} data-testid={`lifehub-office-app-${p.id}`} className="flex min-h-11 w-full min-w-0 flex-1 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-indigo-700"><MenuTile id={p.id}><OfficeAppIcon icon={p.icon} className="h-4 w-4 shrink-0" /></MenuTile><span className="truncate">{p.name}</span></a>}{removeX(p.name, () => { removeApp(p); if (kitOpen === `pro:${proAppOf(p.target.kind === "officeApp" ? p.target.href : "")}`) setKitOpen(null); }, `lifehub-remove-office-app-${p.id}`)}</> }); });
  // Games: one row in the computer's menu that opens out to the games added, like a folder (renderSectionItems).
  if (installedGames.length) { const open = openFolders.includes(GAMES_FOLDER_ID) || gamesOpen;
    lifeExtras.set("x:games", { label: GAMES_GROUP, body: <button type="button" onClick={() => setOpenFolders((x) => (x.includes(GAMES_FOLDER_ID) ? x.filter((y) => y !== GAMES_FOLDER_ID) : [...x, GAMES_FOLDER_ID]))} aria-expanded={open} data-testid="life-games-folder"
      className={`flex min-h-10 w-full min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === `pro:${GAMES_PAGE_APP}` ? "bg-[#292446] text-white" : gamesOpen ? "text-slate-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
      <MenuTile id="games" color="#5b4bd6"><GamesNav className="h-4 w-4" /></MenuTile><span className={`truncate ${dsk === "compact" ? "lg:sr-only" : ""}`}>{GAMES_GROUP}</span>
      <span className={`ml-auto text-xs font-semibold opacity-60 ${dsk === "compact" ? "lg:hidden" : ""}`}>{installedGames.length}</span><ChevronRight className={`h-4 w-4 shrink-0 transition ${open ? "rotate-90" : ""} ${dsk === "compact" ? "lg:hidden" : ""}`} />
    </button> });
    installedGames.forEach((p) => { const pro = proAppOf(p.target.kind === "officeApp" ? p.target.href : ""); lifeExtras.set(`x:game:${p.id}`, { label: p.name, body: <>
      <button type="button" onClick={() => { closeApps(); setKitOpen(`pro:${pro}`); }} aria-current={gameOpen(p) ? "page" : undefined} data-testid={`lifehub-game-${p.id}`}
        className={`flex min-h-10 w-full min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${gameOpen(p) ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
        <MenuTile id={p.id} color={p.color}><GamesNav className="h-4 w-4 shrink-0" /></MenuTile><span className={`truncate ${dsk === "compact" ? "lg:sr-only" : ""}`}>{p.name}</span>
      </button>{removeX(p.name, () => { removeApp(p); if (gameOpen(p)) setKitOpen(null); }, `lifehub-remove-game-${p.id}`)}
    </> }); });
  }
  pinnableSheets.forEach((p) => lifeExtras.set(`x:sheets:${p.id}`, { label: p.name, body: <>
              <button type="button" onClick={() => { closeApps(); setSheetsAppOpen(p.id); }} aria-current={sheetsAppOpen === p.id ? "page" : undefined} data-testid={`lifehub-sheets-app-${p.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${sheetsAppOpen === p.id ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={p.id}><Table className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{p.name}</span>
              </button>{removeX(p.name, () => removeApp(p), `lifehub-remove-sheets-app-${p.id}`)}
            </> }));
  if (drivePlugin) lifeExtras.set("x:drive", { label: drivePlugin.name, body: <>
              <button type="button" onClick={() => { closeApps(); setDriveOpen(true); }} aria-current={driveOpen ? "page" : undefined} data-testid="lifehub-drive-app"
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${driveOpen ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={"drive"}><FolderOpen className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{drivePlugin.name}</span>
              </button>{removeX(drivePlugin.name, () => removeApp(drivePlugin), "lifehub-remove-drive-app")}
            </> });
  if (dropPlugin) lifeExtras.set("x:drop", { label: dropPlugin.name, body: <>
              <button type="button" onClick={() => { closeApps(); setDropOpen(true); }} aria-current={dropOpen ? "page" : undefined} data-testid="lifehub-drop-app"
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${dropOpen ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id="drop"><QrCode className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{dropPlugin.name}</span>
              </button>{removeX(dropPlugin.name, () => removeApp(dropPlugin), "lifehub-remove-drop-app")}
            </> });
  myKits.forEach((d) => lifeExtras.set(`x:kit:${d.id}`, { label: d.name, body: <>
              <button type="button" onClick={() => { closeApps(); setKitOpen(d.id); }} aria-current={kitOpen === d.id ? "page" : undefined} data-testid={`lifehub-kit-${d.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === d.id ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={d.id} color={d.color}>{(() => { const KI = kitIcon(d.icon); return <KI className="h-4 w-4" />; })()}</MenuTile><span className="whitespace-nowrap">{d.name}</span>
              </button>{removeX(d.name, () => setRemoving({ label: d.name, run: () => { setFamily((f) => ({ ...f, kitInstalled: (f.kitInstalled ?? []).filter((k) => k !== d.id) })); if (kitOpen === d.id) setKitOpen(null); } }), `lifehub-remove-kit-${d.id}`)}
            </> }));
  myWebs.forEach((a) => lifeExtras.set(`x:web:${a.id}`, { label: a.name, body: <>
              <button type="button" onClick={() => { closeApps(); setKitOpen(`web:${a.id}`); }} aria-current={kitOpen === `web:${a.id}` ? "page" : undefined} data-testid={`lifehub-web-${a.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === `web:${a.id}` ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={`web-${a.id}`} color={a.color}>{(() => { const KI = kitIcon(a.icon); return <KI className="h-4 w-4" />; })()}</MenuTile><span className="whitespace-nowrap">{a.name}</span>
              </button>{removeX(a.name, () => setRemoving({ label: a.name, run: () => { setFamily((f) => ({ ...f, webInstalled: (f.webInstalled ?? []).filter((k) => k !== a.id) })); if (kitOpen === `web:${a.id}`) setKitOpen(null); } }), `lifehub-remove-web-${a.id}`)}
            </> }));
  myTrackers.forEach((t) => lifeExtras.set(`x:fit:${t.id}`, { label: t.name, body: <>
              <button type="button" onClick={() => { closeApps(); setKitOpen(`fit:${t.id}`); }} aria-current={kitOpen === `fit:${t.id}` ? "page" : undefined} data-testid={`lifehub-fit-${t.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === `fit:${t.id}` ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={t.id} color={t.color}><OfficeAppIcon icon={t.icon} className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{t.name}</span>
              </button>{removeX(t.name, () => setRemoving({ label: t.name, run: () => { setFamily((f) => ({ ...f, fitInstalled: setFitInstalled(f.fitInstalled, t.id, false) })); if (kitOpen === `fit:${t.id}`) setKitOpen(null); } }), `lifehub-remove-fit-${t.id}`)}
            </> }));
  myTables.forEach((t) => lifeExtras.set(`x:table:${t.id}`, { label: t.name, body: <>
              <button type="button" onClick={() => { closeApps(); setKitOpen(`tables:${t.id}`); }} aria-current={kitOpen === `tables:${t.id}` ? "page" : undefined} data-testid={`lifehub-table-${t.id}`}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:text-sm ${kitOpen === `tables:${t.id}` ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
                <MenuTile id={t.id} color={t.color}><TemplateIcon name={t.icon} className="h-4 w-4" /></MenuTile><span className="whitespace-nowrap">{t.name}</span>
              </button>{removeX(t.name, () => setRemoving({ label: t.name, run: () => { setFamily((f) => ({ ...f, tables: cleanTables(f.tables).filter((x) => x.id !== t.id) })); if (kitOpen === `tables:${t.id}`) setKitOpen(null); } }), `lifehub-remove-table-${t.id}`)}
            </> }));
  /** Up and down arrows on hover, for any item in the computer's side menu. */
  const lifeArrows = (key: string, label: string) => (
    <span className={`hidden shrink-0 flex-col justify-center opacity-0 transition group-hover/navitem:opacity-100 focus-within:opacity-100 ${dsk === "left" || dsk === "right" ? "lg:flex" : ""}`}>
      <button type="button" onClick={() => moveSectionBy(key, -1)} disabled={!canMoveLife(key, -1)} aria-label={`Move ${label} up`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"><ChevronUp className="h-3 w-3" /></button>
      <button type="button" onClick={() => moveSectionBy(key, 1)} disabled={!canMoveLife(key, 1)} aria-label={`Move ${label} down`} className="flex h-[18px] w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"><ChevronDown className="h-3 w-3" /></button>
    </span>
  );
  const lifeExtraRow = (key: string) => {
    const x = lifeExtras.get(key);
    if (!x) return null;
    return <div key={key} draggable onDragStart={(e) => { setDraggingSection(key); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDraggingSection(null)}
      onDragOver={draggingSection && draggingSection !== key ? (e) => e.preventDefault() : undefined}
      onDrop={draggingSection && draggingSection !== key ? (e) => { e.preventDefault(); moveSectionTo(draggingSection, key); setDraggingSection(null); } : undefined}
      className={`group/navitem flex shrink-0 items-stretch gap-0.5 rounded-xl transition ${dsk === "top" ? "" : "lg:w-full"} ${draggingSection === key ? "opacity-40" : ""}`}>
      {x.body}
      {dsk !== "compact" && dsk !== "top" && <AppItemMenu name={x.label} open={itemMenu === key} setOpen={(o) => setItemMenu(o ? key : null)} className="max-lg:hidden"
        actions={[{ label: menuPins.includes(key) ? "Unpin" : "Pin to the top", onPick: () => toggleMenuPin(key) },
          ...(canMoveLife(key, -1) ? [{ label: "Move up", onPick: () => moveSectionBy(key, -1) }] : []),
          ...(canMoveLife(key, 1) ? [{ label: "Move down", onPick: () => moveSectionBy(key, 1) }] : []),
          { label: "Customize menu", onPick: () => setCustomizing(true) }]} />}
      {lifeArrows(key, x.label)}
    </div>;
  };
  /** The computer's side menu: sections and plugins in one list (lifeOrder), folders holding built-in apps.
   *  A key starting "x:" is a plugin (lifeExtraRow). */
  /** A menu entry's name, for the quiet menu's A–Z order. */
  const quietLabel = (k: string) => k.startsWith("x:") ? lifeExtras.get(k)?.label ?? k : groupLabel(k as FamilySection, sections, SECTION_INFO[k as FamilySection]?.label ?? k);
  /** `flat`: folders opened out (the quiet menu lists every app A–Z). */
  const renderSectionItems = (ids: string[], flat = false) => <>
    {foldMenu(ids.filter((id) => id !== "reader").map((id) => ({ id })), flat ? [] : lifeFolders).filter((entry) => entry.kind === "item" || entry.items.length > 0 || entry.folder.items.length === 0).flatMap((entry) => {
            if (entry.kind === "item") return [entry.item.id];
            const f = entry.folder, here = entry.items.some((x) => x.id === shown), open = openFolders.includes(f.id) || here;
            return [<button key={`folder-${f.id}`} type="button" onClick={() => setOpenFolders((x) => (x.includes(f.id) ? x.filter((y) => y !== f.id) : [...x, f.id]))} aria-expanded={open} data-testid={`life-folder-${f.id}`}
              className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:gap-3 sm:px-4 sm:text-sm ${dsk === "top" ? "" : "lg:w-full"} ${dsk === "compact" ? "lg:justify-center lg:px-0" : ""} ${here ? "text-slate-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
              <Folder className="h-4 w-4 sm:h-[18px] sm:w-[18px]" /><span className={`whitespace-nowrap ${dsk === "compact" ? "lg:sr-only" : ""}`}>{f.name}</span><ChevronRight className={`ml-auto h-4 w-4 transition ${open ? "rotate-90" : ""} ${dsk === "compact" ? "lg:hidden" : ""}`} />
            </button>, ...(open ? entry.items.map((x) => `nested:${x.id}`) : [])];
          }).map((raw, i) => {
            if (typeof raw !== "string") return raw;
            // Plugins that open as apps (Arise Bank, Arise Mail…) count toward Most recent and Most used too: only
            // sections were counted, so the computer's menu stayed A–Z (Dec 5, 2026).
            if (raw === "x:games") return <Fragment key="x:games">{lifeExtraRow(raw)}{(openFolders.includes(GAMES_FOLDER_ID) || gamesOpen) && installedGames.map((p) =>
              <div key={`use-x:game:${p.id}`} className={`w-full ${dsk !== "top" && dsk !== "compact" ? "lg:pl-4" : ""}`} onClickCapture={() => noteMenuOpen(useHub, p.name)}>{lifeExtraRow(`x:game:${p.id}`)}</div>)}</Fragment>;
            if (raw.startsWith("x:")) return <div key={`use-${raw}`} className="contents" onClickCapture={() => noteMenuOpen(useHub, quietLabel(raw))}>{lifeExtraRow(raw)}</div>;
            const nested = raw.startsWith("nested:"), id = (nested ? raw.slice(7) : raw) as FamilySection;
            const Icon = SECTION_ICONS[id];
            const movable = (TOGGLEABLE as readonly FamilySection[]).includes(id);
            const el = (
              <div
                key={id}
                draggable={movable}
                onDragStart={movable ? (e) => { setDraggingSection(id); e.dataTransfer.effectAllowed = "move"; } : undefined}
                onDragEnd={movable ? () => setDraggingSection(null) : undefined}
                onDragOver={movable && draggingSection && draggingSection !== id ? (e) => e.preventDefault() : undefined}
                onDrop={movable && draggingSection && draggingSection !== id ? (e) => { e.preventDefault(); moveSectionTo(draggingSection, id); setDraggingSection(null); } : undefined}
                className={`group/navitem flex shrink-0 items-stretch gap-0.5 rounded-xl transition ${dsk === "top" ? "" : "lg:w-full"} ${nested && dsk !== "top" && dsk !== "compact" ? "lg:pl-4" : ""} ${draggingSection === id ? "opacity-40" : ""}`}
              >
                <button
                  onClick={() => { if (held.current) { held.current = false; return; } closeApps(); goSection(id); }}
                  {...(movable ? holdToRemove(id) : {})}
                  aria-current={!kitOpen && !notesAppOpen && !sheetsAppOpen && leadOf(shown, sections) === id ? "page" : undefined}
                  data-testid={`life-section-${id}`}
                  className={`flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 text-[13px] font-bold transition sm:min-h-11 sm:gap-3 sm:px-4 sm:text-sm ${dsk === "top" ? "" : "lg:w-full"} ${dsk === "compact" ? "lg:justify-center lg:px-0" : ""} ${movable ? "cursor-grab active:cursor-grabbing" : ""} ${!kitOpen && !notesAppOpen && !sheetsAppOpen && shown === id ? "bg-[#292446] text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}
                >
                  <MenuTile id={id}><Icon className="h-4 w-4" /></MenuTile><span className={`whitespace-nowrap ${dsk === "compact" ? "lg:sr-only" : ""}`}>{groupLabel(id, sections, SECTION_INFO[id].label)}</span>{dotted(id) ? <span className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-[#ff3b30] ring-2 ring-white/70" aria-label={`${badge(id)} to track`} data-testid={`life-dot-${id}`} />
                    : badge(id) > 0 && (<span className={`ml-auto rounded-lg px-1.5 text-xs font-semibold ${shown === id ? "text-white/70" : "opacity-65"}`}>{badge(id)}</span>)}
                </button>
                {dsk !== "compact" && dsk !== "top" && id !== "home" && <AppItemMenu name={SECTION_INFO[id].label} open={itemMenu === `s:${id}`} setOpen={(o) => setItemMenu(o ? `s:${id}` : null)} className="max-lg:hidden"
                  actions={[{ label: "Open", onPick: () => { closeApps(); goSection(id); } },
                    { label: menuPins.includes(id) ? "Unpin" : "Pin to the top", onPick: () => toggleMenuPin(id) },
                    ...(movable && canMoveLife(id, -1) ? [{ label: "Move up", onPick: () => moveSectionBy(id, -1) }] : []),
                    ...(movable && canMoveLife(id, 1) ? [{ label: "Move down", onPick: () => moveSectionBy(id, 1) }] : []),
                    { label: "Customize menu", onPick: () => setCustomizing(true) },
                    ...(movable ? [{ label: "Remove from menu", danger: true, onPick: () => removeFromMenu(id) }] : [])]} />}
                {movable && dsk !== "compact" && (
                  <button type="button" onClick={() => removeFromMenu(id)} aria-label={`Remove ${SECTION_INFO[id].label} from the menu`} title="Remove from the menu"
                    className="hidden shrink-0 items-center justify-center self-center rounded-lg px-1.5 py-1 text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover/navitem:opacity-100 focus:opacity-100 lg:flex" data-testid={`life-remove-${id}`}>
                    <X className="h-4 w-4" />
                  </button>
                )}
                {movable && lifeArrows(id, SECTION_INFO[id].label)}
              </div>
            );
            // Right below Home: Arise Reader and the Arise Learning programs.
            // Parents get Arise Learning here; teachers and admins have it in WorkHub instead.
            return id === "home" && learningHere ? <Fragment key="home-and-learning">{el}{lifeLearning}</Fragment> : el;
          })}
  </>;
  // The ⋯ menu and the tab bar's You sheet: notifications and every setting, the same as WorkHub's.
  const moreGroups = hubMoreGroups({
    openNotifications: openNotificationBell,
    notificationSettings: () => { closeApps(); goSection("notifications"); },
    customize: () => setCustomizing(true), night, toggleNight, lock: () => setLockSettings(true),
    gallery: () => setStore(true), privacy: () => setPrivacy(true), signOut: () => void signOut(),
    connections: () => { setStoreOpenApp("@connections"); setStore(true); },
    googleApple: () => setLinksOpen(true),
    extra: [
      // The phone looks have no top row for Share (SharedApp.tsx), so it's here, for the plugin on screen.
      { id: "sharing", label: "Sharing", detail: "Everyone you share with, and what", icon: <Users />, onClick: () => { closeApps(); goSection("linked"); } },
      { id: "family", label: "Family & settings", detail: "People, linked children and sections", icon: <Users />, onClick: () => { closeApps(); goSection("family"); } },
      ...(familySpace && onFamilyPeople ? [{ id: "family-people", label: "Who's in FamilyHub", detail: "Your family code, and who's in it", icon: <Users />, onClick: onFamilyPeople }] : []),
    ],
  });
  const inOtherApp = !!notesAppOpen || !!sheetsAppOpen || driveOpen || dropOpen || !!kitOpen;
  const osCore = osOn && !inOtherApp && (["home", "tasks", "calendar", "notes"] as FamilySection[]).includes(shown);
  const osGo = (s: OsScreen) => { closeApps(); setStore(false); setAddMenu(false); goSection(s); };
  const osAdd = (title?: string) => { if (title) setEditing({ ...emptyTask(data.lists[0].id), title: title.slice(0, 200) }); else setAddMenu((v) => !v); };
  const osOff = (["calendar", "notes"] as const).filter((s) => !sections.includes(s));
  const osApps = () => window.dispatchEvent(new Event(OPEN_APPS_EVENT));
  const osFirst = (user.displayName || "").split(" ")[0];
  const osDays = Array.from({ length: 35 }, (_, n) => {
    const date = addDays(currentDay, n), d = new Date(`${date}T12:00:00`);
    return { date, weekday: d.toLocaleDateString(undefined, { weekday: "short" }), day: String(d.getDate()), month: d.toLocaleDateString(undefined, { month: "short" }),
      items: [...eventsOn(family, date).map((e) => ({ id: e.id, time: e.time, title: e.title })), ...data.tasks.filter((t) => !t.done && t.due === date).map((t) => ({ id: t.id, time: t.time, title: t.title }))] };
  });
  const osTasks = data.tasks.map((task) => { const list = data.lists.find((row) => row.id === task.listId); return { id: task.id, title: task.title, done: task.done, due: task.due, late: !task.done && !!task.due && task.due < currentDay, dueLabel: task.due ? prettyDate(task.due) : "", listName: list?.name ?? "", color: list?.color ?? "", assignee: task.assignee ?? "", notes: task.notes ?? "" }; });
  /** Arise Intelligence's view of the app (components/LifeAssistant.tsx): the menu, the whole Plugin Store, the theme, and
   *  how to change them, the same way the gallery and Customize do. */
  const assistantApp = (): AssistantApp => {
    const gallery = pluginsFor("life", { teacher: user.role === "teacher" || !!user.isAdmin, arise: user.role === "teacher" || user.role === "parent" || !!user.isAdmin }).filter(isAddable);
    return {
      info: {
        apps: phoneItems.map((it) => ({ id: it.id, label: it.label })),
        gallery: gallery.map((p) => ({ id: p.id, name: p.name, tagline: p.tagline, category: p.category, installed: lifeInstalled(p, family, family.notesInstalled, family.sheetsInstalled) })),
        themes: HUB_THEMES.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline })),
        theme: layout.theme || "classic", night, nightAuto: autoNight,
        plan: todoPlan?.unlimited ? "Todo Super App Unlimited" : `Free (${FREE_APPS} plugins)`,
      },
      setPlugin: (id, on) => {
        const p = gallery.find((x) => x.id === id);
        if (!p) return { ok: false, label: "That plugin isn't in the gallery" };
        if (lifeInstalled(p, family, family.notesInstalled, family.sheetsInstalled) === on) return { ok: false, label: `${p.name} is already ${on ? "added" : "off"}` };
        if (on && countsAsApp("life", p, family) && appsFull(todoPlan, planHub, appsIn(planHub, data))) { openUpgrade("apps", p); return { ok: false, label: `Couldn't add ${p.name}: Free has room for ${FREE_APPS} plugins. Todo Super App Unlimited adds every plugin.` }; }
        togglePlugin(p, on);
        return { ok: true, label: on ? `Added ${p.name} from the Plugin Store` : `Removed ${p.name} (its data is kept)` };
      },
      setTheme: (id) => setLayout(setTheme(layout, id as HubThemeId)),
      setNight: (on) => setNightMode(on ? "night" : "day"),
      setNightAuto: () => setNightMode("auto"),
      open: (id) => { const it = phoneItems.find((x) => x.id === id); if (!it) return false; it.onClick(); return true; },
    };
  };
  // The bell: in the header, or in the themed top bar beside the Work/Life switch.
  const bellFor = (triggerClassName: string, label?: string) => <NotificationBell label={label}
            extraItems={lifeAlerts(family, calendarTasks, currentDay, Date.now(), pillsDue)}
            onNavigate={(type) => {
              // The same way in as a tapped reminder ("?go=<app>", read above): whatever is open on top closes and the
              // app opens, turned on if it needs to be. Before, only the section underneath changed (Dec 12, 2026).
              if (type.startsWith("life:")) { const base = (window.location.hash.split("?")[0] || "#/lifehub").replace(/^#/, ""); window.location.hash = `${base}?go=${encodeURIComponent(type.slice(5))}`; return true; }
              // The To Do app has no Reader inside (#/admin isn't one of its pages): the admin console in WorkHub.
              if (user.isAdmin && readerNotInThisApp()) { try { sessionStorage.setItem("workhub_tab", "admin"); } catch { /* WorkHub opens on Home */ } navigate("/workhub"); return true; }
              if (user.isAdmin) { navigate("/admin"); return true; }
              // Nowhere in LifeHub for it: the bell shows the whole notification instead.
              return false;
            }}
            onSettings={() => setSection("notifications")}
            triggerClassName={triggerClassName} />;
  const lifeBell = bellFor(`relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 ${shown === "notifications" ? "bg-[#292446] text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`);
  // What sits above Home (the app groups, the App Store card, FamilyHub's shared things, invites): under Spotlight's band instead.
  const homeExtras = () => <>{appGroupStrip}{/* The App Store app card on every hub's home, like WorkHub's (Dec 5, 2026); in the quiet looks it sits above the buttons and "Home", as in WorkHub. */}{shown === "home" && !quiet && <GetTodoApp className="mb-4" />}{/* The recap is one of Home's movable cards now (FamilyHome); the Feed look has no cards to move, so it keeps it here. */}{shown === "home" && layout.theme === "feed" && <Recaps family={family} setFamily={setFamily} tasks={data.tasks} go={goSection} />}{familySpace && shown === "home" && <FamilyShared go={goSection} openApp={(app) => { dismissOverlays(); setKitOpenState(`pro:${app}`); }} turnOn={(id) => { if ((FAMILY_SECTIONS as readonly string[]).includes(id)) setFamily((f) => (f.sections[id as FamilySection] ? f : { ...f, sections: { ...f.sections, [id]: true } })); }} />}{shown === "home" && linkInvites.length > 0 && <button type="button" onClick={() => setSection("linked")} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-left text-sm text-violet-900 hover:bg-violet-100" data-testid="link-invite-home"><Users size={18} className="shrink-0" /><span className="min-w-0 flex-1"><span className="font-bold">{linkInvites[0].ownerName}{linkInvites.length > 1 ? ` and ${linkInvites.length - 1} more` : ""}</span> {linkInvites.length > 1 ? "want" : "wants"} to share with you.</span><span className="font-bold">See it →</span></button>}</>;
  return <PrivacyLockProvider lock={family.lock} setLock={(lock) => setFamily((f) => ({ ...f, lock }))} apps={lockableApps} settings={lockSettings} onSettings={setLockSettings}><div ref={hubRootRef} data-phone-look={phoneLook ?? undefined} data-spot-top={phoneLook && (spotHome || spotTasks || (spotOn && store)) ? "" : undefined} data-phone-hub={phoneLook ? "life" : undefined} data-phone-night={phoneLook && night ? "" : undefined} data-quiet-page={quiet ? "" : undefined} data-quiet-look={quiet ? layout.menuLook ?? "quiet" : undefined} data-quiet-night={quiet && night ? "" : undefined} data-life-accent={layout.accent ? "" : undefined} style={layout.accent ? { ...hubLook.style, "--hub-accent": layout.accent, "--hub-accent-deep": deepenAccent(layout.accent) } as React.CSSProperties : hubLook.style} className={`min-h-screen bg-[#f6f7fc] text-slate-900 ${night && !hubLook.look ? "todo-night" : ""} ${layout.theme && layout.theme !== "classic" ? `hub-theme-${layout.theme}` : ""} ${hubLook.className}`}>
    {/* The iPhone Link page widget (Home Screen), kept up to date while there's a page with links. */}
    {isNativeApp() && family.linkPage.links.length > 0 && <LinkPageWidgetFeed page={family.linkPage} />}
    <UpgradeHost hub="life" planHub={planHub} free={{
      // Free's 3 here, for the "Make room" sheet: every plugin that counts (shared/todoPlan.ts), installed in this hub.
      mine: PLUGINS.filter((p) => p.hub === "life" && p.id !== "life-cooked" && countsAsApp("life", p, family) && !(p.target.kind === "fitPart" && family.fitSplit) && isInstalledHere(p)),
      here: appsIn(planHub, data), remove: (p) => togglePlugin(p, false),
      add: (id) => { const p = PLUGINS.find((x) => x.id === id); if (p) togglePlugin(p, true); } }} />
    <FeedbackHost hub={customSpace?.name ?? (familySpace ? "FamilyHub" : "LifeHub")} />
    <AutomationsHost hub={familySpace ? "family" : "life"} lists={data.lists} set={family.automations} onChange={(automations) => setFamily((f) => ({ ...f, automations }))} />
    {/* Until we know whether this account has done setup, cover Home, so a new account never sees Home for a second
        before "Choose your look" (the owner, Jan 1, 2027). Gives up after 5 seconds if the account can't be reached. */}
    {!setupChecked && !setupOpen && <SetupCover onGiveUp={() => setSetupChecked(true)} />}
    {setupOpen && <DuoSetup onFirstTask={(title) => setData((d) => ({ ...d, tasks: [...d.tasks, { ...emptyTask(d.lists[0]?.id ?? "personal"), title, due: currentDay }] }))} userId={user.id} layout={layout} setLayout={setLayout} plugins={pluginsFor("life", { teacher: user.role === "teacher" || !!user.isAdmin, arise: user.role === "teacher" || user.role === "parent" || !!user.isAdmin })} setFamily={setFamily as any} unlimited={!!todoPlan?.unlimited} room={Math.max(0, (todoPlan?.apps.limit ?? FREE_APPS) - appsIn(planHub, data) - otherApps(todoPlan, planHub))} lifeplanOn={isOn("lifeplan", family)} onConnectCalendar={async () => { const list = await readIphoneEvents(); setFamily((f) => withPhoneEvents(f, list, makeId)); return Math.min(list.length, 1000); }} onClose={() => setSetupOpen(false)} />}
    {!setupOpen && setupChecked && <AppWalkthrough userId={user.id} hub="life" space={familySpace ? "family" : "life"} arise={user.role === "teacher" || user.role === "parent"}
      place={store ? "store" : kitOpen ? (/^(fit|pro):/.test(kitOpen) ? kitOpen : `kit:${kitOpen}`) : shown === "home" ? "home" : `section:${shown}`}
      onGallery={() => setStore(true)} onCustomize={(t) => { setCustomizeTab(t); setCustomizing(true); }} onNotificationSettings={() => { closeApps(); goSection("notifications"); }}
      onConnectCalendar={async () => { const list = await readIphoneEvents(); setFamily((f) => withPhoneEvents(f, list, makeId)); return Math.min(list.length, 1000); }} />}
    {/* After the first-run walkthrough: the Todo Super App Unlimited pop-up, once (iPhone app only). */}
    <AllAccessPopup later userId={user.id} token={token} doneKey={`arise-walkthrough-v1:${user.id}`} intro={`Todo Super App is free with 3 plugins and 5 free tries of the AI. Todo Super App Unlimited unlocks all ${PLUGIN_COUNT_LABEL} plugins, Arise Intelligence and 50 GB of storage.`} />
    {removing && <div className="fixed inset-0 kb-sheet z-[120] flex items-end justify-center bg-slate-950/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="life-remove-title" data-testid="life-remove-confirm" onClick={() => setRemoving(null)}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="life-remove-title" className="text-base font-bold text-slate-900">Remove {removing.label} from your menu?</h2>
        <p className="mt-1.5 text-sm text-slate-600">Everything saved in it stays. Add it back any time from the Plugin Store.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" autoFocus onClick={() => setRemoving(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
          <button type="button" data-testid="life-remove-yes" onClick={() => { const r = removing; setRemoving(null); r.run(); setMessage(`${r.label} removed. Add it back any time from the Plugin Store.`); }} className="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700">Remove</button>
        </div>
      </div>
    </div>}
    {store && <PluginStore
      hub="life"
      onHome={() => { setStore(false); setSection("home"); }}
      familySpace={familySpace}
      initialOpen={storeOpenApp && !storeOpenApp.startsWith("@") ? storeOpenApp : undefined} sharedBy={storeSharedBy || undefined} initialSection={storeOpenApp === "@connections" ? "connections" : storeOpenApp === "@arcade" ? "arcade" : storeOpenApp === "@templates" ? "templates" : storeOpenApp === "@market" ? "market" : undefined}
      night={night}
      teacher={user.role === "teacher" || !!user.isAdmin}
      arise={user.role === "teacher" || user.role === "parent" || !!user.isAdmin}
      isInstalled={isInstalledHere}
      kit={{ records: family.kit, setRecords: (update) => setFamily((f) => ({ ...f, kit: update(f.kit) })), today: currentDay, makeId }}
      onToggle={togglePlugin}
      onOpen={openPlugin}
      onClose={() => { setStore(false); setStoreOpenApp(null); setStoreSharedBy(""); }}
      onUseTemplate={(t) => { const copy = tableFromTemplate(t); setFamily((f) => ({ ...f, tables: [copy, ...cleanTables(f.tables)] })); closeApps(); setKitOpen(`tables:${copy.id}`); setStore(false); setMessage(`${t.name} added. It's yours to change.`); }}
      notesApp={{
        notes: family.notesApps,
        setNotes: setNotesAppRecords,
        makeId,
      }}
    />}
    {customizing && <CustomizeSheet eyebrow="LifeHub" storageKey="life-customize-tab" initialTab={customizeTab} testId="life-customize-panel"
      onClose={() => { setCustomizing(false); setCustomizeTab(undefined); }}
      tabs={[
        { id: "look", label: "Look", icon: <Palette />, content: <>
          <CustomizeGroup title="Day or night" help="Night mode is easier on the eyes after dark. Automatic follows your phone or computer's own light or dark setting.">
            <div role="radiogroup" aria-label="Day or night" className="flex flex-wrap gap-2" data-testid="night-mode-choice">
              {([["day", "Day", <Sun key="d" size={16} />], ["night", "Night", <Moon key="n" size={16} />], ["auto", "Automatic", <SunMoon key="a" size={16} />]] as const).map(([value, label, icon]) => { const picked = autoNight ? value === "auto" : value === (night ? "night" : "day"); return <button key={label} type="button" role="radio" aria-checked={picked} onClick={() => { if (!picked) setNightMode(value); }} data-testid={`night-mode-${value}`}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold ring-1 ${picked ? "bg-[#292446] text-white ring-[#292446]" : "bg-white text-slate-600 ring-slate-200"}`}>{icon}{label}</button>; })}
            </div>
          </CustomizeGroup>
          <ThemePicker layout={layout} setLayout={setLayout} />
          {/* The accent colour, as in WorkHub (Dec 11, 2026: every hub gets every hub feature). Kept with this hub. */}
          <CustomizeGroup title="Accent colour" help="The one colour this hub is tinted with: the Add button, the Plugin Store button, Save buttons and anything chosen.">
            <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap items-center gap-2" data-testid="life-accent">
              {HUB_ACCENTS.map((c) => { const on = (layout.accent || DEFAULT_ACCENT) === c.hex;
                return <button key={c.hex} type="button" role="radio" aria-checked={on} aria-label={c.name} title={c.name}
                  onClick={() => setLayout({ ...layout, accent: c.hex === DEFAULT_ACCENT ? undefined : c.hex })} data-testid={`life-accent-${c.name.toLowerCase()}`}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-full border-2 ${on ? "border-slate-900" : "border-white ring-1 ring-slate-300"}`} style={{ backgroundColor: c.hex }}>
                  {on && <Check className="h-4 w-4" style={{ color: textOn(c.hex) }} />}
                </button>; })}
              <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">Any colour
                <input type="color" value={layout.accent || DEFAULT_ACCENT} aria-label="Pick any accent colour" data-testid="life-accent-any"
                  onChange={(e) => setLayout({ ...layout, accent: e.target.value })} className="h-11 w-14 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
              </label>
            </div>
          </CustomizeGroup>
        </> },
        { id: "duo", label: "Split screen", icon: <Columns2 />, content: <div data-testid="life-duo-choice"><DuoControls canWork={user.role === "teacher" || !!user.isAdmin} onClose={() => { setCustomizing(false); setCustomizeTab(undefined); }} /></div> },
        { id: "layout", label: "Layout", icon: <PanelLeft />, content: <>
          <SameBothHubs testId="life-same-both" />
          <CustomizeGroup title="Menu on your phone" help="Where it sits, and how it closes." testId="life-customize-phone-menu">
            <div role="radiogroup" aria-label="Where the menu sits" className="mb-3 flex flex-wrap gap-2">
              {MENU_SIDES.map((o) => <button key={o.id} type="button" role="radio" aria-checked={layout.menuSide === o.id} onClick={() => { setLayout({ ...layout, menuSide: o.id }); phone.setRail(true); }} data-testid={`life-menu-side-${o.id}`}
                className={`min-h-11 rounded-full px-4 text-sm font-bold ring-1 ${layout.menuSide === o.id ? "bg-[#292446] text-white ring-[#292446]" : "bg-white text-slate-600 ring-slate-200"}`}>{o.label}</button>)}
            </div>
            {layout.menuSide === "tabs" ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600" data-testid="life-menu-tabs-help">A bar floats along the bottom of the screen: Home, Tasks, the + button to add anything, Plugins for every section, and You for your account and settings.</p>
              : layout.menuSide === "drawer" ? <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">A round button at the bottom of the screen opens every section as app icons, with a search box. Swipe it up or tap it; swipe down or tap outside to close.</p>
              : <div role="radiogroup" aria-label="How the menu closes" className="grid grid-cols-1 gap-2">
                {MENU_CLOSES.map((o) => <button key={o.id} type="button" role="radio" aria-checked={layout.menuClose === o.id} onClick={() => { setLayout({ ...layout, menuClose: o.id }); phone.setRail(true); }} data-testid={`life-menu-close-${o.id}`}
                  className={`flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm ${layout.menuClose === o.id ? "border-[#292446] bg-slate-50" : "border-slate-200 bg-white"}`}>
                  <span className={`mt-0.5 inline-flex h-4 w-4 shrink-0 rounded-full border-2 ${layout.menuClose === o.id ? "border-[5px] border-[#292446]" : "border-slate-300"}`} aria-hidden />
                  <span><span className="block font-bold text-slate-900">{o.label}</span><span className="block text-xs text-slate-500">{o.detail}</span></span>
                </button>)}
              </div>}
          </CustomizeGroup>
          <DeskSidePicker layout={layout} setLayout={setLayout} />
          <FolderEditor layout={layout} setLayout={setLayout} makeId={makeId} items={sections.filter((x) => x !== "home").map((x) => ({ id: x, label: SECTION_INFO[x].label }))} />
        </> },
        { id: "more", label: "Plan & more", icon: <Sparkles />, content: <>
          <PlanCard hub={planHub} hubApps={appsIn(planHub, data)} />
          <CustomizeGroup title="Saving & backup" help="Everything saves to your account by itself and stays the same on every device you sign in on. Changes made offline go up as soon as you're back online.">
            <input ref={fileInput} type="file" accept=".json,application/json" className="hidden" onChange={event => void importData(event)} aria-label="Restore LifeHub backup" />
            <div className="flex flex-wrap gap-2"><button onClick={exportData} className={buttonClass + " border border-slate-200 bg-slate-50 text-slate-700"}><Download size={16} /> Back up</button><button onClick={() => fileInput.current?.click()} className={buttonClass + " border border-slate-200 bg-slate-50 text-slate-700"}><FileUp size={16} /> Restore</button></div>
          </CustomizeGroup>
          <CustomizeGroup title="More settings">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => { setCustomizing(false); setStore(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#292446] px-4 text-sm font-bold text-white"><ShoppingBag size={16} /> Plugin Store</button>
              <button type="button" onClick={() => { setCustomizing(false); setSection("family"); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200"><Settings2 size={16} /> Sections, family and settings</button>
              <button type="button" onClick={() => { setCustomizing(false); setLockSettings(true); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200"><Lock size={16} /> Passcode & locks</button>
              <button type="button" onClick={() => { setCustomizing(false); window.dispatchEvent(new Event("arise:walkthrough")); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-50 px-4 text-sm font-bold text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100" data-testid="life-take-tour">Take the tour again</button>
            </div>
          </CustomizeGroup>
        </> },
      ]} />}
    {/* The same header as WorkHub: the hub on the left, everything you do to it on the right. */}
    {!quiet && !phoneLook && <header className={`${osCore ? "los-ghost" : "sticky top-0 z-40"} h-[4.5rem] bg-[#f6f7fc] transition-transform duration-300 ease-out motion-reduce:transition-none ${!osCore && headerHidden ? "-translate-y-full lg:translate-y-0" : "translate-y-0"}`} data-testid="life-header" data-duo-chrome="" data-header-hidden={!osCore && headerHidden ? "true" : undefined}>
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5 lg:px-6">
        {tilePhone ? <PhoneRailStrip className="tile-hubline min-w-0 flex-1" current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} />
        : <button type="button" onClick={() => setSection("home")} className="flex min-w-0 items-center gap-2 rounded-xl" aria-label={`${hubTitle} home`}>
          <span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-xl shadow-[0_5px_14px_#6d5ce72b]"><HubMark tone={familySpace ? "family" : "life"} accent={custom ? customSpace!.color : hubLooks[familySpace ? "family" : "life"]?.color || undefined} className="h-full w-full" /></span>
          <span className="min-w-0 truncate whitespace-nowrap text-[12.5px] font-extrabold tracking-tight text-slate-700 sm:text-[15px]" data-testid="hub-name">{hubTitle}</span>
        </button>}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <DuoHeaderButton onOpen={() => { setCustomizeTab("duo"); setCustomizing(true); }} />
          {!tilePhone && (user.role === "teacher" || user.role === "parent" || user.role === "todo" || user.isAdmin) && <HubSwitch current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} night={night} />}
          <div className={layout.shortcut ? "contents" : "hidden sm:contents duo:hidden"}>
          {/* Not in the iPhone app: the app is the real thing, no Shortcut. */}{!isNativeApp() && <HeaderShortcut shortcut={layout.shortcut} choices={phoneItems} say={setMessage}
            onChange={(next) => setFamily((f) => { const { shortcut: _old, ...rest } = f.layout ?? layout; return { ...f, layout: next ? { ...rest, shortcut: next } : rest }; })} />}
          </div>
          {/* Tile on a phone: Home's Edit button sits in this bar, not on a row of its own (the owner, Jan 1, 2027: "There is
              a black gap on the top- I want it gone"). */}
          {tilePhone && shown === "home" && <span data-home-title-slot className="flex items-center" />}
          <HubSearchButton onOpen={() => setSearching(true)} />
          <span role="status" className={`hidden items-center gap-2 rounded-full px-3 py-2 text-xs font-bold sm:inline-flex ${sync.view.kind === "saved" ? "bg-emerald-50 text-emerald-700" : sync.view.kind === "blocked" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"} duo:hidden`}>{sync.view.kind === "saved" ? <Cloud size={14} /> : sync.view.kind === "blocked" ? <AlertCircle size={14} /> : <RefreshCw size={14} />}{saveStatus}</span>
          {!osCore && lifeBell}
          <LockButton className="hidden sm:inline-flex duo:hidden" />
          <FocusButton className="hidden lg:inline-flex duo:hidden" />
          <PluginStoreButton onClick={() => setStore(true)} testId="life-store-top" className="hidden sm:inline-flex" />
          {/* On a phone with the tab bar, You holds this same menu, so the name has room (Dec 2, 2026). */}
          <div className={tabBar && !osOn ? "hidden lg:contents" : "contents"}>
          <HubMoreMenu testId="life-more" open={more} setOpen={setMore} groups={moreGroups}
            buttonClass="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            status={<span className="inline-flex items-center gap-2">{sync.view.kind === "saved" ? <CheckCircle2 size={14} className="text-emerald-600" /> : sync.view.kind === "blocked" ? <AlertCircle size={14} className="text-rose-600" /> : <Save size={14} />}{saveStatus}</span>} />
          </div>
        </div>
      </div>
    </header>}
    {/* In one of your own hubs: which hub this is (and the hub it's inside), in its colour. */}
    <FocusExit hub={hubTitle} />
    {/* Arise Link: Notes, Journal, plugins and Templates kept the same in the hubs they're linked with (lib/ariseLink.tsx). */}
    {!custom && <AriseLink hub={familySpace ? "family" : "life"} ready={sync.loaded && !sync.recovery} doc={family} setDoc={setFamily} get={lifeItems} set={setLifeItems}
      things={linkables(family.kitInstalled ?? [], family.tables ?? [])} say={setMessage} />}
    {/* Arise Intelligence in LifeHub and in a shared FamilyHub (there, what it remembers is the family's; it says so). */}
    {family.widgets.chat && !aiOff && <LifeAssistant hub={familySpace ? "family" : "life"} token={token} accent="bg-[#7968e5]" lift raiseRem={(layout.menuSide === "bottom" && phone.open) || tabBar ? 4.9 : 0} name={user?.displayName || ""} data={data} setData={setData as any} app={assistantApp()} syncNow={sync.syncNow} />}
    {searching && <HubSearch entries={buildSearchEntries()} hubName={hubTitle} accent="bg-[#292446]" os={phoneLook === "launcher"} wallpaper={layout.wallpaper} onClose={() => setSearching(false)} />}
    {privacy && <AccountPrivacy onClose={() => setPrivacy(false)} />}
    {linksOpen && <HubModal title="Connected accounts" onClose={() => setLinksOpen(false)} closeOnBackdrop size="lg"><div className="space-y-4" data-testid="life-google-apple-settings">
      <AppleRemindersCard token={token} check={async () => { await pullReminders(true); return 0; }} />
      <GoogleCard token={token} bridge={tasksBridge} status={google.status} check={google.check} />
      <GoogleRecentDocs token={token} status={google.status} />
    </div></HubModal>}
    {/* One floating button that adds anything, mirroring WorkHub. It sits clear of the phone menu
        when that menu is along the bottom or the right, so it never covers the menu's own buttons. */}
    <div ref={addRef} data-duo-chrome="" className={`${osOn && hubLook.look ? "los-addwrap " : ""}fixed z-50 lg:bottom-[max(1.25rem,env(safe-area-inset-bottom))] lg:right-4 ${tabBar ? "max-lg:bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] max-lg:left-1/2 max-lg:right-auto" : layout.menuSide === "bottom" && phone.open ? "bottom-[calc(env(safe-area-inset-bottom,0px)+4.9rem)]" : "bottom-[max(1.25rem,env(safe-area-inset-bottom))]"} ${tabBar ? "lg:left-auto" : layout.menuSide === "right" && phone.open ? "right-[88px]" : "right-4"}`}>
      {addMenu && (
        (() => {
          // The + menu, which the person can edit (components/hub-pieces/QuickAddMenu.tsx): the hub's own items, and
          // any app in the menu as an "Open" shortcut.
          const own = [
            // On a phone the AI assistant opens from here, so only one round button sits over the page.
            ...(window.matchMedia?.("(max-width: 639px)").matches ? [{ key: "ai", label: "Arise Intelligence", detail: "Knows your day, updates your app", icon: <Sparkles size={16} />, go: () => openAi() }] : []),
            { key: "task", label: "Task", detail: "", icon: <CheckSquare size={16} />, go: openAdd },
            { key: "list", label: "List", detail: "A new list of tasks", icon: <FolderPlus size={16} />, go: () => setAddingList(true) },
            { key: "calendar", label: "Event", detail: "", icon: <CalendarDays size={16} />, go: () => goSection("calendar"), section: "calendar" },
            { key: "grocery", label: "Grocery item", detail: "", icon: <ShoppingCart size={16} />, go: () => goSection("grocery"), section: "grocery" },
            { key: "notes", label: "Note", detail: "", icon: <StickyNote size={16} />, go: () => goSection("notes"), section: "notes" },
            ...(family.widgets.stickies ? [{ key: "sticky", label: "Sticky note on Home", detail: "On your Home page", icon: <StickyNote size={16} />, go: () => { if (shown !== "home") setSection("home"); window.setTimeout(() => window.dispatchEvent(new Event(ADD_STICKY_EVENT)), shown === "home" ? 0 : 350); } }] : []),
            { key: "money", label: "Bill or expense", detail: "", icon: <Wallet size={16} />, go: () => goSection("money"), section: "money" },
            { key: "page-sticky", label: "Sticky note here", detail: "On this page, anywhere", icon: <StickyNote size={16} />, go: () => addPageSticky() },
          ].filter((item) => !item.section || sections.includes(item.section as FamilySection));
          const all: QuickItem[] = [...own.map(({ section: _s, ...i }: any) => i), ...phoneItems.filter((i) => i.id !== "home" && !own.some((o: any) => o.key === i.id)).map((i) => ({ key: `app:${i.id}`, label: i.label, detail: "Open it", icon: i.icon, go: i.onClick }))];
          return <QuickAddMenu all={all} saved={layout.quickAdd} defaults={own.map((i: any) => i.key)} onSave={(quickAdd) => setLayout({ ...layout, quickAdd })}
            onPick={(item) => { setAddMenu(false); closeApps(); item.go(); }} label="Add to your To Do" testId="life-add-menu" prefix="life"
            className={`absolute bottom-[calc(100%+0.6rem)] right-0 w-64 ${tabBar ? "max-lg:bottom-0 max-lg:right-auto max-lg:-translate-x-1/2" : ""} rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl`} />;
        })()
      )}
      <button type="button" onClick={() => setAddMenu((v) => !v)} aria-haspopup="menu" aria-expanded={addMenu}
        aria-label="Add to your To Do" data-testid="life-add-button"
        className={`${tabBar ? "max-lg:hidden" : ""} inline-flex h-14 items-center gap-2 rounded-full bg-[#6e5ae0] px-5 text-base font-semibold text-white shadow-lg transition hover:bg-[#5948c8]`}>
        <Plus className={`h-5 w-5 transition-transform ${addMenu ? "rotate-45" : ""}`} size={20} /> Add
      </button>
    </div>
    {osCore && hubLook.look && <LookOS bell={lifeBell} hubName={hubTitle} hubSwitch={(user.role === "teacher" || user.role === "parent" || user.role === "todo" || user.isAdmin) ? <HubSwitch current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} night={night} /> : null} look={hubLook.look} name={osFirst} dateLabel={new Date(`${currentDay}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
      addTask={() => setEditing(emptyTask(data.lists[0].id))} banner={<>{moveButton && <div className="flex justify-end">{moveButton}</div>}{shown === "home" && <GetTodoApp className="mb-4" />}{shown === "home" && <div className="mb-4">{addPlugins}</div>}{shown === "home" && <Recaps family={family} setFamily={setFamily} tasks={data.tasks} go={goSection} />}{familySpace && shown === "home" && <FamilyShared go={goSection} openApp={(app) => { dismissOverlays(); setKitOpenState(`pro:${app}`); }} turnOn={(id) => { if ((FAMILY_SECTIONS as readonly string[]).includes(id)) setFamily((f) => (f.sections[id as FamilySection] ? f : { ...f, sections: { ...f.sections, [id]: true } })); }} />}{shown === "home" && linkInvites.length > 0 && <button type="button" onClick={() => setSection("linked")} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-left text-sm text-violet-900 hover:bg-violet-100" data-testid="link-invite-home"><Users size={18} className="shrink-0" /><span className="min-w-0 flex-1"><span className="font-bold">{linkInvites[0].ownerName}{linkInvites.length > 1 ? ` and ${linkInvites.length - 1} more` : ""}</span> {linkInvites.length > 1 ? "want" : "wants"} to share with you.</span><span className="font-bold">See it →</span></button>}{family.widgets.stickies && <StickyBoard family={family} setFamily={setFamily} makeId={makeId}>{null}</StickyBoard>}</>} screen={shown as OsScreen} go={osGo} openApps={osApps} add={osAdd} tasks={osTasks} days={osDays} off={osOff} onYou={() => setYouOpen(true)}
      toggle={(id) => { const task = data.tasks.find((t) => t.id === id); if (task) toggleDone(task); }} openTask={(id) => { const task = data.tasks.find((t) => t.id === id); if (task) setEditing({ ...task }); }}
      notes={[...family.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))} lockedApps={family.lock?.apps}
      shortcuts={phoneItems.filter((i) => !["home", "tasks", "calendar", "notes", "notifications", "linked", "family"].includes(i.id)).slice(0, 4).map((i) => ({ id: i.id, label: i.label, onClick: i.onClick }))}
      content={<LockedApp locked={appLocked(family.lock, leadOf(shown, sections))} name={openAppName}>{shown === "calendar" || shown === "notes" ? familyContent : null}</LockedApp>} />}
    {osOn && !osCore && hubLook.look && <LookDock inApp look={hubLook.look} screen={null} go={osGo} openApps={osApps} add={osAdd} off={osOff} you={() => setYouOpen(true)} initial={(osFirst || "Y").charAt(0).toUpperCase()} />}
    {osOn && youOpen && hubLook.look && <LookYou look={hubLook.look} onClose={() => setYouOpen(false)} top={<><HubTrialNote trial={trial} which="life" upgradeHref="#/billing" /></>}
      items={[{ id: "search", label: "Search", detail: `Everything in ${hubTitle}`, onClick: () => setSearching(true) }, { id: "duo", label: "Split screen", onClick: () => { setCustomizeTab("duo"); setCustomizing(true); } }, ...moreGroups.flatMap((g) => g.items)]} />}
    {/* Now Playing and the plugin switcher (shared/hubMultitask.ts), in LifeHub and FamilyHub. */}
    <NowPlayingBar shown={audioSection === shown && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && !store ? shown : ""} tabs={!!tabBar}
      onOpen={(s) => { closeApps(); setStore(false); setAddMenu(false); goSection(s as FamilySection); }} />
    {/* A plugin picked in Recents opens in front: the Plugin Store (or search, Customize, You) used to stay on top of it,
        so tapping a recent from the store seemed to go nowhere (the owner, Jan 2, 2027). */}
    <PluginSwitcherHost hub="life" storeKey={familySpace ? "family" : space === "life" ? "life" : `life:${space}`} items={withRemove(phoneItems).map((it) => it.id === "app-store" ? it : { ...it, onClick: () => { setStore(false); setCustomizing(false); setSearching(false); setYouOpen(false); setLookMenu(false); it.onClick(); } })} openId={shown !== "home" ? shown : null} open={switcherOpen} onClose={() => setSwitcherOpen(false)} night={night} />
    {tabBar && !osOn && <PhoneTabBar onSwitcher={() => { setAddMenu(false); setSwitcherOpen(true); }} name={user.displayName || user.username || ""}
      home={shown === "home" && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && !store} tasks={shown === "tasks" && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && !store}
      addOpen={addMenu} onAdd={() => setAddMenu((v) => !v)}
      onHome={() => { closeApps(); setStore(false); setAddMenu(false); goSection("home"); }}
      onTasks={() => { closeApps(); setStore(false); setAddMenu(false); goSection("tasks"); }}
      store={store} onStore={() => { closeApps(); setAddMenu(false); setStoreOpenApp(null); setStore(true); }}
      calendar={shown === "calendar" && !notesAppOpen && !store} notes={shown === "notes" && !notesAppOpen && !store}
      onCalendar={() => { closeApps(); setStore(false); setAddMenu(false); goSection("calendar"); }}
      onNotes={() => { closeApps(); setStore(false); setAddMenu(false); goSection("notes"); }}
      onSearch={() => setSearching(true)}
        wallpaper={layout.wallpaper} onWallpaper={(wallpaper) => setLayout({ ...layout, wallpaper })}
      youOpen={youOpen} setYouOpen={(open) => { setYouOpen(open); if (open) { setAddMenu(false); setLookMenu(false); } }}
      you={moreGroups.flatMap((g) => g.items)} groups={moreGroups}
      look={phoneLook} night={night} pluginsOpen={lookMenu} onPlugins={() => { setAddMenu(false); setYouOpen(false); setLookMenu(!lookMenu); }}
      lookNow={night ? "night" : layout.menuLook === "finder" || layout.menuLook === "lilac" ? layout.menuLook : layout.menuLook === "quiet" || !layout.menuLook ? "quiet" : "other"}
      onPickLook={(id) => { if (id === "night") { setNightMode("night"); return; } setLayout(setMenuLook(layout, id)); if (night) setNightMode("day"); }}
      status={isSampleMode() ? "Sample profile: nothing is saved" : sync.view.kind === "saved" ? "Saved to your account" : sync.view.kind === "blocked" ? "Not saved yet" : "Saving…"} />}
    {phoneLook && <PhoneLookMenu look={phoneLook === "side" ? (night ? "night" : "quiet") : phoneLook} order={layout.drawerOrder} onArrange={(keys) => setLayout({ ...layout, drawerOrder: mergeOrder(keys, layout.drawerOrder) })} wallpaper={layout.wallpaper} open={lookMenu} onClose={() => setLookMenu(false)} items={withRemove([...phoneItems.filter((i) => i.id === "home"), ...sortByUse(phoneItems.filter((i) => i.id !== "home"), (i) => i.label, menuUse, layout.menuSort)])} byUse={byUse} onPick={(item) => noteMenuOpen(useHub, item.label)} hubName={hubTitle} owner={(user.displayName || "").split(" ")[0]}
      current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} canSwitch={user.role === "teacher" || user.role === "parent" || user.role === "todo" || !!user.isAdmin}
      onSearch={() => setSearching(true)} inbox={(cls) => bellFor(cls, "Notifications")}
      initials={initialsOf(user.displayName || user.username || "")} onLook={() => { setCustomizeTab("look"); setCustomizing(true); }} onSettings={() => setYouOpen(true)} />}
    {tipsOpen && <AriseTips hub="life" onClose={() => setTipsOpen(false)} onShow={showFromTip} />}
    {briefOpen && <DailyBrief hub="life" brief={buildLifeBrief(family, data.tasks, currentDay, new Date().getHours(), (user.displayName || "").split(" ")[0], !familySpace)} onClose={() => setBriefOpen(false)} onOpen={goSection} />}
    {/* On a computer the menu beside the page has Home, so the Start button is for phones and tablets. */}
    {awayFromStart && <button type="button" onClick={backToStart} aria-label="Back to Start" data-duo-chrome="" data-testid="life-start-back"
      className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 z-40 lg:hidden inline-flex h-14 items-center gap-1.5 rounded-full bg-[#292446] pl-4 pr-5 text-sm font-extrabold text-white shadow-xl transition active:scale-90"><ArrowLeft className="h-5 w-5" /> Start</button>}
    {duo.mode !== "book" && <PhoneMenu items={phoneItems} side={phoneSide} hideTab={osOn} hideLauncher={tileMode && !awayFromStart} close={layout.menuClose} open={phone.open} setRail={phone.setRail} afterPick={phone.afterPick} top={64} folders={lifeMenuFolders} onFolders={(next) => setLayout({ ...layout, folders: withoutGamesFolder(next) })} drawerOrder={layout.drawerOrder} drawerHidden={layout.drawerHidden} onArrange={(drawerOrder, drawerHidden) => setLayout({ ...layout, drawerOrder, drawerHidden })} deskDrawer={dsk === "drawer"} />}
    <div className={`flex min-h-[calc(100vh-4rem)] w-full flex-col ${dsk === "top" ? "" : dsk === "right" ? "lg:flex-row-reverse" : "lg:flex-row"} duo-book:flex-row`}>
      <aside data-hub-side="" className={`w-full border-b border-[#e4e6f0] bg-white lg:[&>*]:shrink-0 ${shown === "tasks" && !spotTasks ? (layout.menuSide === "bottom" || layout.menuSide === "tabs" ? "" : phone.pad) : "max-lg:hidden"} ${deskAside} duo-book:sticky duo-book:top-16 duo-book:flex duo-book:h-[calc(100dvh_-_4rem_-_var(--hub-banner-left,0px))] duo-book:w-[var(--duo-left)] duo-book:shrink-0 duo-book:flex-col duo-book:overflow-y-auto duo-book:border-b-0 duo-book:border-r duo-book:p-0 duo-book:pb-10 duo-book:[&>*]:shrink-0`} data-testid="life-side" data-duo-chrome="" data-quiet-menu={quiet ? "life" : undefined} onScroll={keepMenuStill} onClickCapture={quiet && store ? (e) => { if (!(e.target as HTMLElement).closest?.("[data-testid=\"hub-menu-hide\"]")) setStore(false); } : undefined}>
        {quiet && <QuietMenuResizer />}
        {quiet && <div className="quiet-top" data-testid="quiet-top">
          <div className="quiet-ws-row"><QuietHubTitle mark={hubTitle.slice(0, 1).toUpperCase()} owner={`${(user.displayName || "").split(" ")[0]}’s `} name={hubTitle}
            current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} canSwitch={user.role === "teacher" || user.role === "parent" || user.role === "todo" || !!user.isAdmin} onHome={() => setSection("home")} />
          <HubMenuHide onHide={hubMenu.hide} /></div>
          <button type="button" onClick={() => setSearching(true)} className="quiet-row" data-testid="quiet-search"><QuietSearch className="h-4 w-4 shrink-0" />Search</button>
          <button type="button" onClick={() => openAi()} className="quiet-row" data-testid="quiet-ask-ai"><QuietSparkles className="h-4 w-4 shrink-0" />Ask AI</button>
          {!osCore && bellFor("quiet-row", "Notifications")}
          {/* The Plugin Store, pinned for good right under the Inbox (the owner, Dec 11, 2026). */}
          <button type="button" onClick={() => setStore(true)} className="quiet-row" data-testid="life-quiet-store"><ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />Plugin Store</button>
          {(user.role === "teacher" || user.role === "parent" || user.role === "todo" || user.isAdmin) && <><div className="quiet-label quiet-spaces-label">Hubs</div>
          <HubSwitch current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} list /></>}
          <div className="quiet-label">{custom ? customSpace!.name : familySpace ? "Family" : "Life"}</div>
        </div>}
        <nav aria-label={hubTitle} className={`duo-book:flex duo-book:flex-col duo-book:gap-0.5 duo-book:overflow-visible duo-book:px-3 duo-book:pt-4 hidden gap-1 overflow-x-auto px-3 pb-2.5 pt-4 [scrollbar-width:none] sm:px-4 sm:pb-3 [&::-webkit-scrollbar]:hidden ${dsk === "top" ? "lg:flex lg:px-4 lg:py-2" : "lg:block lg:space-y-0.5 lg:px-3 lg:pb-0 lg:pt-6"}`}>
          {quiet ? <>
            {renderSectionItems(["home"], true)}
            {/* Tasks, Calendar and Notes in their own section under Home, always open (Dec 12, 2026). */}
            {(() => { const { essentials } = splitMenuEssentials(lifeMenuKeys, (k) => k); return essentials.length > 0 && <>
              <div className="quiet-group plm-pinned-head" data-testid="quiet-essentials">Essentials</div>
              {essentials.map((k) => <div key={`ess-${k}`} className="quiet-pinrow">{renderSectionItems([k], true)}<PinStar on={menuPins.includes(k)} label={quietLabel(k)} onToggle={() => toggleMenuPin(k)} /></div>)}
            </>; })()}
            {/* Pinned: starred plugins on top, 20 at most; then the plugins in groups, each folded under its name
                (shared/menuGroups.ts, Dec 7, 2026). */}
            {(() => { const pinned = menuPins.filter((k) => lifeMenuKeys.includes(k) && k !== "home"); return pinned.length > 0 && <>
              <div className="quiet-group plm-pinned-head" data-testid="quiet-pinned">Pinned</div>
              {pinned.map((k) => <div key={`pin-${k}`} className="quiet-pinrow">{renderSectionItems([k], true)}<PinStar on label={quietLabel(k)} onToggle={() => toggleMenuPin(k)} /></div>)}
            </>; })()}
            {groupMenu(sortByUse(lifeMenuKeys.flatMap((k) => (k === "x:games" ? installedGames.map((p) => `x:game:${p.id}`) : [k])).filter((k) => k !== "home").sort((a, b) => quietLabel(a).localeCompare(quietLabel(b), undefined, { sensitivity: "base" })), quietLabel, menuUse, layout.menuSort).filter((k) => !isMenuEssential(k)), (k) => k.replace(/^x:/, ""), quietLabel).map(({ group, items: keys }) => {
              const on = menuGroupsOpen.has(group);
              return <Fragment key={group}>
                <button type="button" className="quiet-group" aria-expanded={on} onClick={() => toggleMenuGroup(group)} data-testid={`quiet-group-${group}`}>
                  <span className="truncate">{group}</span><span className="plm-group-count">{keys.length}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ transform: on ? "rotate(90deg)" : undefined }}><path d="m9 6 6 6-6 6" /></svg>
                </button>
                {on && keys.map((k) => <div key={k} className="quiet-pinrow">{renderSectionItems([k], true)}<PinStar on={menuPins.includes(k)} label={quietLabel(k)} onToggle={() => toggleMenuPin(k)} /></div>)}
              </Fragment>;
            })}
          </> : <>
            {/* Classic menu: starred plugins in their own Pinned list on top too (Dec 13, 2026). Star one from its ⋯. */}
            {(() => { const pinned = (dsk === "left" || dsk === "right") ? menuPins.filter((k) => lifeMenuKeys.includes(k) && k !== "home") : []; return pinned.length > 0 && <div className="hidden w-full lg:block" data-testid="classic-pinned">
              <div className="classic-pinned-head">Pinned</div>
              {pinned.map((k) => <div key={`cpin-${k}`} className="classic-pinrow">{renderSectionItems([k], false)}<PinStar on label={quietLabel(k)} onToggle={() => toggleMenuPin(k)} /></div>)}
              <div className="classic-pinned-head">All plugins</div>
            </div>; })()}
            {renderSectionItems(lifeMenuKeys, false)}
          </>}

        </nav>
        {quiet && <div className="quiet-label">Settings</div>}
        <div className={`hidden px-3 pt-2 duo-book:block ${dsk === "left" || dsk === "right" ? "lg:block" : ""}`}><button type="button" onClick={() => setStore(true)} className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 text-sm font-bold text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-[#5f4dc8]" data-testid="lifehub-plugin-store"><MenuTile id="app-store" color="#6a55dc"><ShoppingBag /></MenuTile>Plugin Store</button></div>
        <div className={`mt-auto hidden px-5 pb-7 pt-6 ${(dsk === "left" || dsk === "right") && !quiet ? "lg:block" : ""}`}>
          <div className="rounded-2xl bg-[#f4f1ff] p-4">
            <div className="mb-2 inline-flex rounded-xl bg-white p-2 text-[#715fe3]"><Heart size={18} /></div>
            <p className="text-sm font-extrabold text-[#2d2555]">A calmer day starts here.</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Tasks, chores, calendars, plans and bills for the whole family in one simple space.</p>
          </div>
          <button onClick={goToSiteHome} className="mt-4 flex min-h-10 items-center gap-2 text-xs font-bold text-slate-500 hover:text-violet-700"><ArrowLeft size={15} /> {onTodoSite ? "Back to Todo Super App" : "Back to Arise Reader"}</button>
        </div>
      </aside>

      <HubTasksContext.Provider value={tasksBridge}><main ref={contentRef} data-tour="life-content" data-feel-pane="" data-tile-phone={tilePhone ? "" : undefined} className={`${quiet ? "quiet-main " : ""}min-w-0 flex-1 px-3 pb-28 sm:pb-10 sm:px-7 lg:px-9 xl:px-12 ${isPluginApp(shown) ? "pt-2 sm:pt-3 lg:pt-4" : "pt-4 sm:pt-6 lg:pt-10"} ${shown === "tasks" ? "duo-book:pt-4" : "duo:px-6"} duo-book:px-5 duo-book:pb-10 ${shown === "tasks" && layout.menuSide === "top" ? phone.pad.replace(/max-lg:pt-\S+/, "") : phone.pad}`}>
        {(phoneLook === "side" || (quiet && layout.menuLook === "side")) && <PhoneSideRail current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} mark={layout.sideMark ?? "circle"} night={night} onHome={() => { closeApps(); setStore(false); setAddMenu(false); goSection("home"); }} onHide={hubMenu.hide} />}
        {(quiet || phoneLook === "side") && <HubMenuShow hidden={hubMenu.hidden} onShow={hubMenu.show} />}
        {/* The hub line ("[L] Life ⌄") opens the hub menu in every look (the owner, Dec 7, 2026). */}
        {tilePhone && !isPluginApp(shown) && moveButton && <div className="flex justify-end">{moveButton}</div>}
        {/* In the Original look Home's Edit button sits at the end of this line, not on a row of its own under it (the
            owner, Jan 1, 2027: "In original theme get rid of this gap"). */}
        {!osCore && !spotHome && !spotTasks && !mqHome && !tilePhone && <div className="flex items-start gap-2"><PhoneRailStrip className="min-w-0 flex-1" current={custom ? `space:${customSpace!.id}` : familySpace ? "family" : "todo"} />{!osCore && !isPluginApp(shown) && moveButton}{!quiet && !phoneLook && shown === "home" && <span data-home-title-slot className="flex shrink-0 items-center pt-0.5" />}</div>}
        {/* The first thing on Home in the quiet looks, as in WorkHub (the owner, Dec 3, 2026; LifeHub and FamilyHub match it Dec 13, 2026). */}
        {quiet && shown === "home" && !osCore && <GetTodoApp className="mb-4" />}
        {/* On a computer the row with Settings, Sign out and the rest (the ⋯ menu) shows in every look, Marquee and Spotlight
            too (the owner, Dec 31, 2026: "on desktop the settings button isn't here along with the logout button … use the
            buttons that are on the lilac theme"). Those looks keep their own Home heading; on a phone they have You. */}
        {(quiet || (phoneLook && !spotHome && !spotTasks && !mqHome)) && <div className={`quiet-page-head${quiet ? "" : " plm-pagehead"}`} data-testid="quiet-page-head">
          {/* No "Life / Home" line (the owner, Dec 5, 2026): the row keeps only its buttons, on a computer. */}
          <div className="quiet-crumbs"><span className="flex-1" />
            <PluginStoreButton quiet onClick={() => setStore(true)} testId="life-store-top" />
            <span role="status" className="inline-flex items-center gap-1.5">{sync.view.kind === "saved" ? <CheckCircle2 size={16} className="text-emerald-600" /> : sync.view.kind === "blocked" ? <AlertCircle size={16} className="text-rose-600" /> : <Save size={16} />}{sync.view.kind === "saved" ? "Saved" : saveStatus}</span>
            <LockButton /><FocusButton />
            <HubMoreMenu testId="life-more" open={more} setOpen={setMore} groups={moreGroups}
              buttonClass="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#6b6a66] transition hover:bg-[#ebebea]"
              status={<span className="inline-flex items-center gap-2">{sync.view.kind === "saved" ? <CheckCircle2 size={14} className="text-emerald-600" /> : sync.view.kind === "blocked" ? <AlertCircle size={14} className="text-rose-600" /> : <Save size={14} />}{saveStatus}</span>} />
          </div>
          {!spotHome && !spotTasks && !mqHome && shown === "home" && !kitOpen && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && <h2 className="quiet-title flex items-center gap-3"><span className="min-w-0 flex-1">Home</span><span data-home-title-slot /></h2>}
        </div>}
        <div className="mx-auto max-w-[1250px]">

          <div className={osCore ? "los-alerts" : "contents"}>
          {sync.view.kind === "retrying" && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800"><CloudOff size={18} /> Connection interrupted. Your changes are kept on this device and will be retried. <button className="underline" onClick={sync.retry}>Retry now</button></div>}
          {sync.view.kind === "blocked" && <section className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800" role="alert">
            <div className="flex items-center gap-2"><AlertCircle size={18} /><strong>{sync.view.block === "conflict" ? "Tasks changed on another device" : "Cloud save needs attention"}</strong></div>
            <p className="mt-2 font-normal">{sync.view.message || "Your changes are not yet saved to the cloud."}</p>
            <div className="mt-3 flex flex-wrap gap-2">{sync.view.block === "conflict" ? <>
              <button onClick={() => void sync.useNewest().catch((e: Error) => setMessage(e.message))} className={buttonClass + " bg-white text-rose-800 ring-1 ring-rose-200"}>Use newest cloud copy</button>
              <button onClick={sync.keepMine} className={buttonClass + " bg-rose-700 text-white"}>Replace cloud copy with mine</button>
            </> : <button onClick={sync.retry} className={buttonClass + " bg-white text-rose-800 ring-1 ring-rose-200"}>Retry save</button>}</div>
          </section>}
          {sync.recovery && <section className="mt-4 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900" role="alert">
            <p className="font-black">Unsaved tasks found on this device</p><p className="mt-1">You have an older local draft that never finished syncing. Choose which copy to use.</p>
            <div className="mt-3 flex flex-wrap gap-2"><button onClick={sync.recoverMine} className={buttonClass + " bg-violet-700 text-white"}>Recover my local tasks</button><button onClick={sync.discardRecovery} className={buttonClass + " bg-white text-violet-700 ring-1 ring-violet-200"}>Use cloud tasks</button></div>
          </section>}
          {legacy && !skipLegacy && !sync.recovery && <section className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
            <p className="font-black">Move your old browser tasks to your account?</p><p className="mt-1">{legacy.tasks.length} tasks and {legacy.lists.length} lists were saved in this browser before account syncing. They won't be moved without your permission.</p>
            <div className="mt-3 flex flex-wrap gap-2"><button onClick={importOldTasks} className={buttonClass + " bg-indigo-700 text-white"}>Add old tasks to my account</button><button onClick={dismissLegacy} className={buttonClass + " bg-white text-indigo-700 ring-1 ring-indigo-200"}>Not now</button></div>
          </section>}

          </div>
          <SnoozeBar />
          {message && <div role="status" className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-[600] w-[min(92vw,440px)] -translate-x-1/2 rounded-2xl bg-[#292446] px-4 py-3 text-center text-sm font-semibold text-white shadow-[0_18px_40px_#16152a40]">{message}</div>}
          {!spotHome && <div className={spotTasks ? "" : "mt-4"}><HubTrialNote trial={trial} which="life" upgradeHref="#/billing" onUpgrade={user.role === "parent" ? () => { setSection("reader"); window.setTimeout(() => document.getElementById("parent-plans")?.scrollIntoView({ behavior: "smooth" }), 600); } : undefined} /></div>}
          <LockedApp locked={appLocked(family.lock, openAppId)} name={openAppName}>
          {notesAppOpen && notesAppPlugin("life", notesAppOpen) && <div className="mt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setNotesAppOpen(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Back</button>
              <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag size={16} /> Plugin Store</button>
            </div>
            <NotesKitApp key={notesAppOpen} name={notesAppPlugin("life", notesAppOpen)!.name} blurb={notesAppPlugin("life", notesAppOpen)!.description}
              notes={family.notesApps[notesAppOpen] ?? []} setNotes={(update) => setNotesAppRecords(notesAppOpen, update)} makeId={makeId} say={setMessage} />
          </div>}
          {sheetsAppOpen && <div className="mt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setSheetsAppOpen(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Back</button>
              <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag size={16} /> Plugin Store</button>
            </div>
            <OfficeApp config={SHEETS} legacy={legacySheets(sheets, (sid) => setSheets((all) => all.filter((x) => x.id !== sid)))} say={setMessage} />
          </div>}
          {driveOpen && <div className="mt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setDriveOpen(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Back</button>
              <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag size={16} /> Plugin Store</button>
            </div>
            <DriveApp files={driveFiles} setFiles={setDriveFiles} say={setMessage} token={token} />
          </div>}
          {dropOpen && <div className="mt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setDropOpen(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Back</button>
              <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag size={16} /> Plugin Store</button>
            </div>
            <DropApp say={setMessage} token={token} />
          </div>}
          {webOpen && <SuperBoundary key={kitOpen} name={webOpen.name}><Suspense fallback={null}><MiniAppHost app={webOpen} token={token} onClose={() => setKitOpen(null)} /></Suspense></SuperBoundary>}
          {kitOpen?.startsWith("fit:") && FIT_PLUGIN_BY_ID.get(kitOpen.slice(4)) && <div className="mt-2" data-testid="lifehub-fit-app">
            <SuperBoundary key={kitOpen} name={FIT_PLUGIN_BY_ID.get(kitOpen.slice(4))!.name}><Suspense fallback={superWaiting}><FitTrackerInDuo id={kitOpen.slice(4)} say={setMessage} night={night} /></Suspense></SuperBoundary>
          </div>}
          {(kitOpen === "tables" || kitOpen?.startsWith("tables:")) && <div className="mt-2" data-testid="lifehub-tables-app">
            <SuperBoundary key="tables" name="Tables"><HubTables hub={familySpace ? "family" : "life"} tables={family.tables} setTables={(update) => setFamily((f) => ({ ...f, tables: update(cleanTables(f.tables)) }))}
              openId={kitOpen.startsWith("tables:") ? kitOpen.slice(7) : null} setOpenId={(id) => setKitOpen(id ? `tables:${id}` : null)} asApp /></SuperBoundary>
          </div>}
          {kitOpen?.startsWith("pro:") && <div className="mt-2" data-testid="lifehub-pro-app">
            <SuperBoundary key={kitOpen} name="This app"><Suspense fallback={superWaiting}><BankBridgeContext.Provider value={bankBridge}><ProAppInHub id={kitOpen.slice(4)} onClose={closeApps} games={myGameIds} onMoreGames={() => { closeApps(); setStoreOpenApp("@arcade"); setStore(true); }} /></BankBridgeContext.Provider></Suspense></SuperBoundary>
          </div>}
          {kitOpen && kitDef(kitOpen) && <div className="mt-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setKitOpen(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Back</button>
              <button type="button" onClick={() => setStore(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><ShoppingBag size={16} /> Plugin Store</button>
            </div>
            <KitPlugin key={kitOpen} def={kitDef(kitOpen)!} records={family.kit} setRecords={(update) => setFamily((f) => ({ ...f, kit: update(f.kit) }))} today={currentDay} makeId={makeId} say={setMessage} />
          </div>}
          {!osCore && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && shown !== "tasks" && <div className={spotHome ? "" : "mt-2"}>{!spotHome && <>{appGroupStrip}{/* The App Store app card on every hub's home, like WorkHub's (Dec 5, 2026); in the quiet looks it sits above the buttons and "Home", as in WorkHub. */}{shown === "home" && !quiet && <GetTodoApp className="mb-4" />}{/* The recap is one of Home's movable cards now (FamilyHome); the Feed look has no cards to move, so it keeps it here. */}{shown === "home" && layout.theme === "feed" && <Recaps family={family} setFamily={setFamily} tasks={data.tasks} go={goSection} />}{familySpace && shown === "home" && <FamilyShared go={goSection} openApp={(app) => { dismissOverlays(); setKitOpenState(`pro:${app}`); }} turnOn={(id) => { if ((FAMILY_SECTIONS as readonly string[]).includes(id)) setFamily((f) => (f.sections[id as FamilySection] ? f : { ...f, sections: { ...f.sections, [id]: true } })); }} />}{shown === "home" && linkInvites.length > 0 && <button type="button" onClick={() => setSection("linked")} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-left text-sm text-violet-900 hover:bg-violet-100" data-testid="link-invite-home"><Users size={18} className="shrink-0" /><span className="min-w-0 flex-1"><span className="font-bold">{linkInvites[0].ownerName}{linkInvites.length > 1 ? ` and ${linkInvites.length - 1} more` : ""}</span> {linkInvites.length > 1 ? "want" : "wants"} to share with you.</span><span className="font-bold">See it →</span></button>}</>}{shown === "home" && family.widgets.stickies ? <StickyBoard family={family} setFamily={setFamily} makeId={makeId}>{pageContent}</StickyBoard> : pageContent}</div>}
          {/* The audio plugin's own spot: on screen when it's the one open, kept open and hidden while it plays behind another (Now Playing). */}
          {audioSection && (() => { const on = audioSection === shown && !osCore && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen;
            return <div className={on ? "mt-2" : ""} hidden={!on} aria-hidden={!on || undefined} data-testid="audio-plugin-spot" data-section={audioSection}>{audioPage(audioSection)}</div>; })()}
          {/* A new bank purchase to confirm or deny (Dec 11, 2026): a notice anywhere in the hub but Money, where the list is. */}
          {user && isOn("money", family) && shown !== "money" && <BankReviewBanner hidden={bankReview} open={() => setBankReview(true)} />}
          {user && bankReview && <BankReviewSheet family={family} setFamily={setFamily} say={setMessage} onClose={() => setBankReview(false)} />}
          {/* Someone calling in Arise Chat (a 1:1 chat): it rings anywhere in the hub while the app is open. */}
          {user && isOn("teamchat", family) && <CallRinger token={token} hub={familySpace ? "family" : "life"} answer={(r) => { window.location.hash = `#/${r.hub === "work" ? "workhub" : r.hub === "family" ? "familyhub" : "lifehub"}?go=teamchat&c=${encodeURIComponent(r.conv)}&call=1`; }} />}
          {/* Today's check-ins keep their done list current everywhere in LifeHub, so a meal logged in Health & Fitness
              stops its reminder, and the iPhone's Health & Fitness widget stays current (components/daily/useDailyCheckins.ts). */}
          {/* Also works out the red dots on plugins (shared/pluginDots.ts), in LifeHub and FamilyHub. */}
          {(fitTrackersOn(family) || ["habits", "routines", "pills", "chores"].some((x) => isOn(x as FamilySection, family))) && <Suspense fallback={null}><DailyDoneSync family={family} setFamily={setFamily}
            on={{ cooked: fitTrackersOn(family), habits: isOn("habits", family), routines: isOn("routines", family), pills: isOn("pills", family), chores: isOn("chores", family), accountability: false }} /></Suspense>}
          {!osCore && !notesAppOpen && !sheetsAppOpen && !driveOpen && !dropOpen && !kitOpen && shown === "tasks" && <>
            <Suspense fallback={<div className="grid min-h-[40vh] grid-cols-1 place-items-center"><RefreshCw className="animate-spin text-violet-600" size={30} /></div>}>
              <LifeTasksScreen onBack={() => goSection("home")} data={data} setData={setData} makeId={makeId} say={setMessage} view={view} setView={setView} list={selectedList} setList={setSelectedList} arise={{ asks: ariseAsks.asks, loaded: ariseAsks.loaded, open: ariseAsks.open, people: data.family.members.map((m) => m.name).filter(Boolean) }} daily={lifeDaily} riseCard={isOn("checkin" as FamilySection, family)} />
            </Suspense>
          </>}
          </LockedApp>
        </div>
      </main></HubTasksContext.Provider>
    </div>

    {/* A task's details, laid out like the iPhone's Reminders (components/NativeSheet.tsx), the same sheet as WorkHub's
        to-dos: Cancel and Add at the top, the title and notes, then grouped rows. It fills the phone under the clock
        and keeps its size when the keyboard comes up, so nothing jumps (Dec 25, 2026). */}
    {editing && (() => {
      const saved = data.tasks.some(item => item.id === editing.id);
      const list = data.lists.find(l => l.id === editing.listId);
      const chip = (active: boolean) => `inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium ${active ? "bg-[#6e5ae0] text-white" : "bg-[#f2f2f7] text-slate-800"}`;
      const submit = () => saveTask({ preventDefault: () => {} } as unknown as FormEvent);
      const setDue = (due: string) => { smartRef.current = null; setEditing({ ...editing, due, time: due ? editing.time : "", repeat: due ? editing.repeat : "none" }); };
      const repeatName = ({ none: "Never", daily: "Every day", weekly: "Every week", monthly: "Every month" } as Record<string, string>)[editing.repeat] || "Never";
      return <NativeSheet title={saved ? "Details" : "New Task"} onClose={() => setEditing(null)} onDone={submit} doneLabel={saved ? "Done" : "Add"} doneDisabled={!editing.title.trim()} testId="life-task-sheet" label={saved ? "Edit task" : "Add a new task"} zClass="z-[700]">
        <form onSubmit={saveTask} data-testid="life-task-form">
          <SheetGroup>
            <div className="px-4 py-3">
              <textarea data-autofocus required maxLength={200} rows={1} value={editing.title} onChange={event => typeTitle(event.target.value.replace(/\n/g, " "))} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); submit(); } }}
                placeholder="Title" aria-label="Task name" data-testid="life-task-title" className="block w-full resize-none bg-transparent text-[17px] font-semibold leading-snug outline-none [field-sizing:content] placeholder:text-slate-400" />
              {smartFound && <p className="mt-1 text-[13px] font-medium text-[#6e5ae0]" data-testid="life-task-smart">Due {smartLabel(smartFound)} · from “{smartFound.matched}”</p>}
            </div>
            <div className="px-4 py-3"><textarea rows={2} maxLength={2000} value={editing.notes} onChange={event => setEditing({ ...editing, notes: event.target.value })} placeholder="Notes" aria-label="Notes"
              className="block w-full resize-none bg-transparent text-[15px] leading-snug text-slate-700 outline-none [field-sizing:content] placeholder:text-slate-400" /></div>
          </SheetGroup>

          <SheetGroup>
            <SheetRow icon={<SheetCalIcon />} color="#ff3b30" label="Date" sub={editing.due ? friendlyDate(editing.due, currentDay) : undefined}
              right={<SheetSwitch on={!!editing.due} label="Due date" onChange={on => setDue(on ? currentDay : "")} testId="life-task-date-switch" />}>
              {editing.due && <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick due dates">
                  {([["Today", currentDay], ["Tomorrow", addDays(currentDay, 1)], ["Next week", addDays(currentDay, 7)]] as const).map(([label, value]) => <button key={label} type="button" data-haptic="select" className={chip(editing.due === value)} onClick={() => setDue(value)}>{label}</button>)}
                </div>
                <input type="date" aria-label="Due date" value={editing.due} onChange={event => setDue(event.target.value)} className="min-h-10 w-full rounded-[10px] bg-[#f2f2f7] px-3 text-[16px] outline-none" data-testid="life-task-due" />
              </div>}
            </SheetRow>
            <SheetRow icon={<SheetClockIcon />} color="#007aff" label="Time" sub={editing.time ? new Date(`2000-01-01T${editing.time}`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : undefined}
              right={<SheetSwitch on={!!editing.time} disabled={!editing.due} label="Due time (optional)" onChange={on => setEditing({ ...editing, time: on ? "09:00" : "" })} testId="life-task-time-switch" />}>
              {editing.time && <input type="time" aria-label="Due time" value={editing.time} onChange={event => setEditing({ ...editing, time: event.target.value })} className="min-h-10 w-full rounded-[10px] bg-[#f2f2f7] px-3 text-[16px] outline-none" />}
            </SheetRow>
            <SheetRow icon={<SheetRepeatIcon />} color="#8e8e93" label={<span className={editing.due ? "" : "text-slate-400"}>Repeat</span>}
              right={<label className={`relative flex min-h-11 max-w-[55%] items-center gap-1 text-[17px] ${editing.due ? "text-slate-500" : "text-slate-300"}`}><span className="truncate">{repeatName}</span><SheetUpDown className="h-4 w-4 shrink-0" />
                <select aria-label="Repeat" disabled={!editing.due} value={editing.repeat} onChange={event => setEditing({ ...editing, repeat: event.target.value as Repeat })} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default" data-testid="life-task-repeat">
                  <option value="none">Never</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option>
                </select></label>} />
          </SheetGroup>

          <SheetGroup>
            <SheetRow icon={<SheetListIcon />} color={list?.color || "#5856d6"} label="List"
              right={<label className="relative flex min-h-11 max-w-[55%] items-center gap-1 text-[17px] text-slate-500"><span className="truncate">{list?.name || "None"}</span><SheetUpDown className="h-4 w-4 shrink-0" />
                <select aria-label="List" value={editing.listId} onChange={event => setEditing({ ...editing, listId: event.target.value })} className="absolute inset-0 cursor-pointer opacity-0" data-testid="life-task-list">{data.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>} />
            <SheetRow icon={<SheetFlagIcon />} color="#ff9500" label="Priority">
              <div role="radiogroup" aria-label="Priority" className="grid grid-cols-3 rounded-[9px] bg-[#767680]/[.12] p-[2px]" data-testid="life-task-priority">
                {(["low", "normal", "high"] as Priority[]).map(p => <button key={p} type="button" role="radio" aria-checked={editing.priority === p} data-haptic="select" onClick={() => setEditing({ ...editing, priority: p })}
                  className={`min-h-8 rounded-[7px] text-[13px] font-semibold capitalize transition ${editing.priority === p ? "bg-white text-slate-900 shadow-[0_3px_8px_rgba(0,0,0,.12),0_3px_1px_rgba(0,0,0,.04)]" : "text-slate-600"}`}>{p}</button>)}
              </div>
            </SheetRow>
          </SheetGroup>

          <SheetGroup caption="Assigned to" note={members.length ? "Tap a family member, or type someone else's name." : "Add your family in “Family & settings” to pick them with one tap."}>
            <div className="space-y-2.5 px-4 py-3">
              {members.length > 0 && <div className="flex flex-wrap gap-1.5">
                <button type="button" data-haptic="select" onClick={() => setEditing({ ...editing, assignee: "" })} aria-pressed={!editing.assignee} className={chip(!editing.assignee)}>Nobody</button>
                {members.map(m => { const on = editing.assignee.trim().toLowerCase() === m.name.toLowerCase(); return <button type="button" key={m.id} aria-pressed={on} data-haptic="select" onClick={() => setEditing({ ...editing, assignee: on ? "" : m.name })} className={chip(on)} style={on ? { background: m.color } : undefined}><span className="text-base leading-none">{m.emoji || "🙂"}</span>{m.name}</button>; })}
              </div>}
              <input maxLength={100} value={editing.assignee} onChange={event => setEditing({ ...editing, assignee: event.target.value })} placeholder={members.length ? "Or type any name" : "Me, partner, kid's name…"} aria-label="Assigned to"
                className="min-h-10 w-full rounded-[10px] bg-[#f2f2f7] px-3 text-[16px] outline-none placeholder:text-slate-400" />
            </div>
          </SheetGroup>

          {focusSupported() && !editing.done && saved && <SheetGroup caption="Focus" note="A timer on your Lock Screen and in the Dynamic Island. Tap Done there when you finish.">
            <div className="px-4 py-3" data-testid="life-task-focus">
              {focus?.id === editing.id
                ? <div className="flex items-center gap-2"><TimerNav size={17} className="text-[#6e5ae0]" /><p className="min-w-0 flex-1 text-[15px] font-semibold">Focusing until {new Date(focus.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p><button type="button" onClick={endFocus} className="min-h-9 rounded-full bg-[#f2f2f7] px-3.5 text-[15px] font-medium text-[#ff3b30]">Stop</button></div>
                : <div className="flex flex-wrap gap-1.5">{FOCUS_MINUTES.map(m => <button key={m} type="button" data-haptic="select" onClick={() => { const task = data.tasks.find(item => item.id === editing.id); if (task) void beginFocus(task, m); }} className={chip(false)} data-testid={`life-task-focus-${m}`}>{m} min</button>)}</div>}
            </div>
          </SheetGroup>}

          {saved && <SheetGroup>
            {editing.archived
              ? <button type="button" onClick={() => unarchiveTask(editing)} className="flex min-h-[44px] w-full items-center justify-center gap-2 text-[17px] text-[#6e5ae0] active:bg-black/5"><ArchiveRestore className="h-4 w-4" /> Restore from Archive</button>
              : <button type="button" onClick={() => archiveTask(editing)} className="flex min-h-[44px] w-full items-center justify-center gap-2 text-[17px] text-[#6e5ae0] active:bg-black/5"><Archive className="h-4 w-4" /> Archive Task</button>}
            <button type="button" onClick={() => removeTask(editing)} data-haptic="warning" className="flex min-h-[44px] w-full items-center justify-center gap-2 text-[17px] text-[#ff3b30] active:bg-black/5" data-testid="life-task-delete"><Trash2 className="h-4 w-4" /> Delete Task</button>
          </SheetGroup>}
          <button type="submit" hidden />
        </form>
      </NativeSheet>;
    })()}
  <ShareNews token={token} />
  </div></PrivacyLockProvider>;
}

/** A plain page over Home while setup is being checked (white, or black when the phone is dark, like setup itself). */
function SetupCover({ onGiveUp }: { onGiveUp: () => void }) {
  useEffect(() => { const t = window.setTimeout(onGiveUp, 5000); return () => window.clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="fixed inset-0 z-[9998]" style={{ background: "#ffffff" }} aria-hidden="true" data-testid="setup-cover" />;
}
