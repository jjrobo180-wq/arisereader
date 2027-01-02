// Arise premium plugins (#/pro): a gallery of every app by group, and each app full-page at
// #/pro?app=<id>. Apps are installed from the App Store (shared/pluginStore.ts) and saved to the
// person's account (useAppData in lib/cloudDocs.ts).
import { GOAL_KIND_INFO, isGoalKind, type GoalKind } from "@shared/goalKits";
import { hubNightClass } from "@/lib/hubNight";
import { GAMES_PAGE_APP, gameOfApp, isWorldGame } from "@shared/arcade/hubArcade";
import { isRoadGame, isRoadside } from "@shared/arcade/roadTrip";
import { isAdventureGame } from "@shared/arcade/adventure";
import { Suspense, lazy, useEffect, useMemo, useState, type ComponentType } from "react";
import { ArrowLeft, Eye, Pencil, Search, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { backToHub, hubLabel } from "@/lib/hubs";
import { READ_ONLY_EVENT, SharedOwnerContext, type SharedOwner } from "@/lib/cloudDocs";
import { linksApi } from "@/lib/profileLinks";
import { appShareId } from "@shared/profileLinks";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { PRO_GROUPS, PRO_LIVE_GROUPS, liveProApps, proApp, type ProGroup } from "@shared/pro/apps";
const GooglePlugin = lazy(() => import("@/components/duo/GooglePlugin"));
const BuddyInDuo = lazy(() => import("@/components/super-apps/BuddyInDuo"));
// Para Team and Arise Sign open inside the hub like any plugin (Dec 3, 2026): the hub's own menu stays beside them.
const ParaTeamInHub = lazy(() => import("@/pages/ParaTeam").then((m) => ({ default: m.ParaTeamInHub })));
const SignApp = lazy(() => import("@/components/sign/SignApp"));
const ArcadeApp = lazy(() => import("@/components/arcade-hub/ArcadeApp"));
// Haven City, the hubs' open world (a game plugin, shared/city/hubCity.ts): the whole screen, Back returns to the hub.
const HubCity = lazy(() => import("@/game/city/CityPage"));
// The Road trip games (shared/arcade/roadTrip.ts): hands-free trivia, and Roadside History, each full screen.
const RoadTripGame = lazy(() => import("@/components/road-trip/RoadTripGame"));
const RoadsideHistory = lazy(() => import("@/components/road-trip/RoadsideHistory"));
// Arise Reader's premium action games (shared/arcade/adventure.ts), each full screen, played alone (Dec 25, 2026).
const AdventureGame = lazy(() => import("@/components/adventure/AdventureGame"));
// Arise Sites (Dec 11, 2026): your own website, link-in-bio page and Book now / Order, built in the hub.
const SitesApp = lazy(() => import("@/components/sites/SitesApp"));
const OfflineAiApp = lazy(() => import("@/components/offline-ai/OfflineAiApp"));
const NotetakerApp = lazy(() => import("@/components/notetaker/NotetakerApp"));
const MemoriesApp = lazy(() => import("@/components/memories/MemoriesApp"));
// Family Photos (Dec 14, 2026): the family's photo feed, with a share link guests can add photos from.
const FamilyPhotosApp = lazy(() => import("@/components/family-photos/FamilyPhotosApp"));
// Arise Local (Dec 12, 2026): places near you, Arise reviews, a map and trips.
const LocalApp = lazy(() => import("@/components/local/LocalApp"));
const NightClockApp = lazy(() => import("@/components/night/NightClockApp"));
const KindleApp = lazy(() => import("@/components/kindle/KindleApp"));
const MailApp = lazy(() => import("@/components/mail/MailApp"));
// The Dec 20, 2026 premium plugins: Arise Forms, PDF, Scan, Read Later, Bookings and Quit Coach.
const FormsApp = lazy(() => import("@/components/forms/FormsApp"));
const PdfApp = lazy(() => import("@/components/pdf/PdfApp"));
const ScanApp = lazy(() => import("@/components/scan/ScanApp"));
const ReadLaterApp = lazy(() => import("@/components/read-later/ReadLaterApp"));
const BookingsApp = lazy(() => import("@/components/bookings/BookingsApp"));
const QuitApp = lazy(() => import("@/components/quit/QuitApp"));
// Arise CRM (Dec 24, 2026): the owner's "Executive" Home, refined.
const CrmApp = lazy(() => import("@/components/crm/CrmApp"));
const LegendsApp = lazy(() => import("@/components/legends/LegendsApp"));
// Prevention & Health Screenings (Dec 30, 2026): screenings, family history, Apple Health, studies and daily steps.
const PreventionApp = lazy(() => import("@/components/prevention/PreventionApp"));
// The ten goal plugins (Dec 29, 2026): Yearly, Savings, Habit, Reading, Fitness, OKRs, Milestones, Bucket List,
// Deadlines and Life Wheel, black and white, full screen like Famous Quotes (components/goal-kits/GoalKitApp.tsx).
const GoalKitApp = lazy(() => import("@/components/goal-kits/GoalKitApp"));
const PREMIUM_20: Record<string, { App: typeof FormsApp; name: string }> = {
  forms: { App: FormsApp, name: "Arise Forms" }, pdf: { App: PdfApp, name: "Arise PDF" }, scan: { App: ScanApp, name: "Arise Scan" },
  readlater: { App: ReadLaterApp, name: "Arise Read Later" }, bookings: { App: BookingsApp, name: "Arise Bookings" }, quit: { App: QuitApp, name: "Arise Quit Coach" },
};
const BankApp = lazy(() => import("@/components/bank/BankApp"));
const ClassroomApp = lazy(() => import("@/components/classroom/ClassroomApp"));
// Arise Reader as a plugin (Dec 22, 2026): a teacher's class or a parent's children, in the hub's own look.
const ReaderPlugin = lazy(() => import("@/components/reader-plugin/ReaderPlugin"));
// Plugin Maker (Dec 22, 2026): build your own plugin, then use it or sell it in the store.
const MakerApp = lazy(() => import("@/components/plugin-maker/MakerApp"));
const PagesApp = lazy(() => import("@/components/plugin-maker/PagesApp"));
// WorkHub Essentials (Docs, Slides, Sheets, Designs) opens inside the hub too (the owner, Dec 6, 2026).
const Essentials = lazy(() => import("@/components/office/Essentials"));
const essentialsStart = (id: string) => { const k = id.replace(/^essentials-?/, ""); return k === "doc" || k === "sheet" || k === "slides" || k === "design" || k === "ai" ? k : "home"; };

type Bundle = Record<string, ComponentType>;
const LOADERS: Record<ProGroup, () => Promise<Bundle>> = {
  health: () => import("@/components/pro/apps/health").then((m) => m.HEALTH),
  fitness: () => import("@/components/pro/apps/fitness").then((m) => m.FITNESS),
  mind: () => import("@/components/pro/apps/mind").then((m) => m.MIND),
  work: () => import("@/components/pro/apps/work").then((m) => m.WORK),
  meetings: () => import("@/components/pro/apps/meetings").then((m) => m.MEETINGS),
  school: () => import("@/components/pro/apps/school").then((m) => m.SCHOOL),
  teaching: () => import("@/components/pro/apps/teaching").then((m) => m.TEACHING),
  money: () => import("@/components/pro/apps/money").then((m) => m.MONEY),
  create: () => import("@/components/pro/apps/create").then((m) => m.CREATE),
};
const cache = new Map<string, ComponentType>();
function appComponent(id: string): ComponentType | null {
  const meta = proApp(id);
  if (!meta) return null;
  if (!cache.has(id)) cache.set(id, lazy(() => LOADERS[meta.group]().then((b) => ({ default: b[id] || Missing }))));
  return cache.get(id)!;
}
const Missing = () => <p className="text-sm text-slate-500">This app isn't available yet.</p>;
const params = () => new URLSearchParams(window.location.hash.split("?")[1] || "");
const readApp = () => params().get("app") || "";

const readOwner = () => { const n = Number(params().get("owner")); return Number.isInteger(n) && n > 0 ? n : 0; };

export default function ProApps() {
  const { user, token } = useAuth();
  const [id, setId] = useState(readApp);
  const [ownerId, setOwnerId] = useState(readOwner);
  useEffect(() => { const on = () => { setId(readApp()); setOwnerId(readOwner()); }; window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  // Opened from "Shared with me" (Linked profiles): show the owner's copy of the app, if it's still shared.
  const [shared, setShared] = useState<SharedOwner | null | "loading" | "denied">(ownerId ? "loading" : null);
  useEffect(() => {
    if (!ownerId || ownerId === Number(user?.id)) { setShared(null); return; }
    let live = true;
    setShared("loading");
    linksApi(token).list().then((r) => {
      if (!live) return;
      const link = r.withMe.find((l) => l.ownerId === ownerId && l.status === "active");
      const access = link?.grants[appShareId(id)];
      setShared(link && access ? { ownerId, ownerName: link.ownerName, access } : "denied");
    }).catch(() => live && setShared("denied"));
    return () => { live = false; };
  }, [ownerId, id, token, user?.id]);
  // Back goes where the app was opened from: the hub (WorkHub or LifeHub) that launched it, or
  // the apps list when it was picked there. The list is never an unexpected stop on the way back.
  const fromHub = params().get("hub");
  const hub = fromHub === "work" ? "#/workhub" : fromHub === "life" ? "#/lifehub" : backToHub(user);
  const fromList = params().get("from") === "apps";
  // A LifeHub app opened from a link (a timer notification, a widget, an old bookmark): shown inside LifeHub with
  // its menu, like every other plugin, not on a page of its own. Someone else's shared copy still opens here.
  useEffect(() => {
    if (!id || fromHub === "work" || ownerId || fromList) return;
    // Arise Read Later's "save this page" link carries the page to save into the hub (ReadLaterApp reads it there).
    const save = params().get("save"); if (save) { try { sessionStorage.setItem("arise-readlater-save", save); } catch { /* it's just not saved */ } }
    window.location.replace(`#/lifehub?go=pro&app=${encodeURIComponent(id)}`);
  }, [id, fromHub, ownerId, fromList]);
  const found = id ? proApp(id) : undefined;
  const meta = found && PRO_LIVE_GROUPS.includes(found.group) ? found : undefined;
  const App = id ? appComponent(id) : null;
  const hubQ = fromHub ? `&hub=${fromHub}` : "";
  const go = (next: string) => { window.location.hash = next ? `#/pro?app=${next}&from=apps${hubQ}` : `#/pro${fromHub ? `?hub=${fromHub}` : ""}`; window.scrollTo({ top: 0 }); };
  return <main className={`${hubNightClass()} min-h-screen bg-slate-50 px-3 py-4 text-slate-900 sm:px-6 sm:py-6`}>
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        {meta && fromList ? <button type="button" onClick={() => go("")} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"><ArrowLeft size={15} />All apps</button>
          : <a href={hub} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"><ArrowLeft size={15} />Back to {hubLabel(hub)}</a>}
        {meta && fromList && <a href={hub} className="text-sm font-semibold text-slate-500 hover:underline">{hubLabel(hub)}</a>}
      </header>
      {meta && App ? <>
        <div className="flex items-center gap-3">
          <AppBadge icon={meta.icon} color={meta.color} size={48} />
          <div className="min-w-0"><h1 className="text-2xl font-black">{meta.name}</h1><p className="text-sm text-slate-500">{meta.tagline}</p></div>
        </div>
        {shared === "loading" ? <p className="py-10 text-center text-sm font-semibold text-slate-500">Opening the shared {meta.name}…</p>
          : shared === "denied" ? <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200" data-testid="shared-denied"><p className="font-bold">This isn't shared with you any more.</p><p className="mt-1 text-sm text-slate-500">Ask them to share it again from their Linked profiles.</p><a href="#/lifehub" className="mt-4 inline-flex text-sm font-bold text-indigo-700 hover:underline">Back to LifeHub</a></div>
          : <SharedOwnerContext.Provider value={shared}>
            {shared && <SharedBanner shared={shared} />}
            <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {meta.name}…</p>}><div data-testid={`pro-app-${meta.id}`}><App key={shared ? `of${shared.ownerId}` : "mine"} /></div></Suspense>
          </SharedOwnerContext.Provider>}
      </> : <Gallery onOpen={go} />}
    </div>
  </main>;
}

/** A premium plugin inside LifeHub or WorkHub (no page of its own): the hub's menu stays beside it, like any plugin. */
/** `onClose`: the hub closes the app (the Arcade's Back button). `games` and `onMoreGames`: the games added to this hub
 *  and the Plugin Store's Arcade section, for the menu's Games ("games"). */
export function ProAppInHub({ id, onClose, games, onMoreGames }: { id: string; onClose?: () => void; games?: readonly string[]; onMoreGames?: () => void }) {
  // TTS Buddy is its own app (pages/buddy/), shown in the hub page like the rest.
  // Google (Docs, Drive, Calendar, Gmail) works with the hub it's opened from (components/duo/GooglePlugin.tsx).
  if (id === "google") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Google…</p>}><GooglePlugin /></Suspense>;
  if (id === "pages") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Pages…</p>}><PagesApp /></Suspense>;
  if (id === "plugin-maker") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Plugin Maker…</p>}><MakerApp /></Suspense>;
  if (id === "reader") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Reader…</p>}><ReaderPlugin /></Suspense>;
  if (id === "offline-ai") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Offline AI…</p>}><OfflineAiApp /></Suspense>;
  if (id === "classroom") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Classroom…</p>}><ClassroomApp /></Suspense>;
  if (id === "para") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Para Team…</p>}><ParaTeamInHub /></Suspense>;
  if (id === "notetaker") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Notetaker…</p>}><NotetakerApp /></Suspense>;
  if (id === "sign") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Document Sign…</p>}><SignApp /></Suspense>;
  if (id === "arcade") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Arcade…</p>}><ArcadeApp onBack={onClose} /></Suspense>;
  // Each game is its own plugin (Dec 16, 2026): "game-four" opens that game's page, "games" the ones added (the menu's Games).
  if (id === GAMES_PAGE_APP) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening your games…</p>}><ArcadeApp onBack={onClose} games={games ?? []} onMoreGames={onMoreGames} /></Suspense>;
  const game = gameOfApp(id);
  if (game && isAdventureGame(game.id)) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {game.title}…</p>}><AdventureGame key={id} gameId={game.id} onExit={onClose} /></Suspense>;
  if (game && isRoadside(game.id)) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {game.title}…</p>}><RoadsideHistory key={id} onExit={onClose} /></Suspense>;
  if (game && isRoadGame(game.id)) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {game.title}…</p>}><RoadTripGame key={id} gameId={game.id} onExit={onClose} /></Suspense>;
  if (game && isWorldGame(game.id)) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {game.title}…</p>}><HubCity key={id} mode="hub" onExit={onClose} /></Suspense>;
  if (game) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {game.title}…</p>}><ArcadeApp key={id} onBack={onClose} only={game.id} /></Suspense>;
  if (id === "sites") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Website Maker…</p>}><SitesApp /></Suspense>;
  if (id === "family-photos") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Family Photos…</p>}><FamilyPhotosApp /></Suspense>;
  if (id === "memories") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Memories…</p>}><MemoriesApp /></Suspense>;
  // Night Clock & Sleep Sounds, the owner's pick "D and C" (Dec 31, 2026): inside the hub; the scenic Standby page is one tap from it.
  if (id === "nightclock") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Night Clock…</p>}><NightClockApp /></Suspense>;
  // Kindle Fridge Screen (Jan 1, 2027): the Kindle pages at arisetodo.com/kindle set up from here, with a live preview.
  if (id === "kindle") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Kindle Fridge Screen…</p>}><KindleApp /></Suspense>;
  if (id === "local") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Local…</p>}><LocalApp /></Suspense>;
  if (id === "bank") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Bank…</p>}><BankApp /></Suspense>;
  if (id === "essentials" || id.startsWith("essentials-")) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening…</p>}><Essentials key={id} start={essentialsStart(id)} /></Suspense>;
  if (id === "mail") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise Email…</p>}><MailApp /></Suspense>;
  // Arise CRM opens full screen over the hub, with its own way back (Dec 24, 2026).
  if (id.startsWith("goals-") && isGoalKind(id.slice(6))) { const kind = id.slice(6) as GoalKind; return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {GOAL_KIND_INFO[kind].name}…</p>}><GoalKitApp kind={kind} onClose={onClose} /></Suspense>; }
  if (id === "prevention") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Prevention…</p>}><PreventionApp onClose={onClose} /></Suspense>;
  if (id === "drake") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Famous Quotes…</p>}><LegendsApp inline onClose={onClose} /></Suspense>;
  if (id === "crm") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Arise CRM…</p>}><div data-testid="pro-app-crm"><CrmApp onClose={onClose} /></div></Suspense>;
  const p20 = PREMIUM_20[id];
  if (p20) return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {p20.name}…</p>}><div data-testid={`pro-app-${id}`}><p20.App /></div></Suspense>;
  if (id === "buddy") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening TTS Buddy…</p>}><BuddyInDuo /></Suspense>;
  const found = proApp(id);
  const meta = found && PRO_LIVE_GROUPS.includes(found.group) ? found : undefined;
  const App = meta ? appComponent(id) : null;
  if (!meta || !App) return <Missing />;
  return <SharedOwnerContext.Provider value={null}>
    <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening {meta.name}…</p>}><div data-testid={`pro-app-${meta.id}`}><App /></div></Suspense>
  </SharedOwnerContext.Provider>;
}

/** Whose app this is, and whether you can change it. With View only, a try to change something flashes a reminder. */
function SharedBanner({ shared }: { shared: SharedOwner }) {
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    let t = 0;
    const on = () => { setFlash(true); window.clearTimeout(t); t = window.setTimeout(() => setFlash(false), 2500); };
    window.addEventListener(READ_ONLY_EVENT, on);
    return () => { window.removeEventListener(READ_ONLY_EVENT, on); window.clearTimeout(t); };
  }, []);
  const edit = shared.access === "edit";
  return <div className={`sticky top-2 z-30 flex flex-wrap items-center gap-2 rounded-2xl px-4 py-3 text-sm shadow-sm ring-1 transition ${flash ? "bg-amber-100 ring-amber-300" : edit ? "bg-emerald-50 ring-emerald-200" : "bg-sky-50 ring-sky-200"}`} data-testid="shared-banner">
    <Users size={16} className="shrink-0" />
    <span className="min-w-0 flex-1"><span className="font-bold">{shared.ownerName}'s</span> {edit ? "— shared with you. Changes you make save to their account." : "— shared with you to look at."}</span>
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${edit ? "bg-emerald-600 text-white" : "bg-sky-600 text-white"}`}>{edit ? <><Pencil size={12} /> Can edit</> : <><Eye size={12} /> View only</>}</span>
    {flash && <span className="w-full text-xs font-semibold text-amber-900">You can look, but not change this. Ask {shared.ownerName} for Edit access.</span>}
  </div>;
}

export function AppBadge({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  const Icon = kitIcon(icon);
  return <span className="inline-flex shrink-0 items-center justify-center rounded-2xl text-white shadow-sm" style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}, ${color}cc)` }}><Icon size={size * 0.5} /></span>;
}

function Gallery({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const live = useMemo(liveProApps, []);
  const groups = useMemo(() => (Object.keys(PRO_GROUPS) as ProGroup[]).map((g) => ({ g, apps: live.filter((a) => a.group === g && (!q || `${a.name} ${a.tagline} ${a.description}`.toLowerCase().includes(q.toLowerCase()))) })).filter((x) => x.apps.length), [q, live]);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-3xl font-black">Arise Apps</h1><p className="text-sm text-slate-500">{live.length} apps for health, fitness, calm, work, meetings and school — more on the way. Everything saves to your account.</p></div>
      <div className="relative w-full sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps" aria-label="Search apps" className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-slate-400 focus:outline-none" /></div>
    </div>
    {groups.map(({ g, apps }) => <section key={g}>
      <h2 className="mb-2 text-sm font-black uppercase tracking-wide" style={{ color: PRO_GROUPS[g].color }}>{PRO_GROUPS[g].label}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{apps.map((a) => <button key={a.id} type="button" onClick={() => onOpen(a.id)} data-testid={`pro-open-${a.id}`} className="flex items-start gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md">
        <AppBadge icon={a.icon} color={a.color} />
        <span className="min-w-0"><span className="block font-black">{a.name}{a.ai && <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-violet-700">AI</span>}</span><span className="block text-xs text-slate-500">{a.tagline}</span></span>
      </button>)}</div>
    </section>)}
  </div>;
}
