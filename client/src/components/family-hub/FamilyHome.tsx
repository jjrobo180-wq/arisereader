// Family Hub home: today across every switched-on part of the hub.
// Its parts can be arranged right here, like WorkHub's Home: press and hold (or Edit Home) to drag, resize or remove them.
import { AlarmClock, Apple, CalendarDays, Check, History, Megaphone, ChevronRight, Clock, CloudSun, LayoutGrid, Link2, ListTodo, Plane, Receipt, Smile, Sparkles, Star, StickyNote, Sun, Target, UserPlus, Vote } from "lucide-react";
import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { Flame, ShoppingCart } from "lucide-react";
import ShoppingCard from "./ShoppingCard";
const FitHomeCard = lazy(() => import("@/components/super-apps/FitHomeCard"));
const FitTileBody = lazy(() => import("@/components/super-apps/FitHomeCard").then((m) => ({ default: m.FitTileBody })));
import { HomeParts, type HomePart, type StartTile } from "@/components/teacher-hub/HubHomeEdit";
import { LinkPageCard } from "./LinkPageCard";
import { LIFE_PARTS, LIFE_STATS, cleanLifeLayout, hidePart, keepPart, type LifePart } from "@shared/lifeLayout";
import { withSharedLook } from "@/lib/sharedLook";
import { pinId, type HomeSize } from "@shared/hubLayout";
import { addDays, billDue, billState, choreDoneOn, choreDueOn, choreOwner, daysBetween, eventsOn, isOn, money, starBalance, tally, toggleChore, type Family, type FamilySection } from "@shared/familyHub";
import { notesAppPlugin, type Plugin } from "@shared/pluginStore";
import { hubThemeOf } from "@shared/appThemes";
import { HubLookHero, useActiveLook } from "@/components/HubLook";
import { liveFaces } from "@shared/liveTiles";
import type { Forecast } from "@shared/lifePlugins";
import { useLifeFeed } from "./useLifeFeed";
import { ClockBody, WeatherBody, useDrivePhotos } from "./LiveBodies";
import { pollIsOpen } from "./Polls";
import { MOODS } from "./Mood";
import { goalProgress } from "./Goals";
import { caloriesLeft, dayTotals, goalsFor, healthPeople } from "@shared/familyHealth";
import type { CalendarTask } from "./FamilyCalendar";
import WidgetBoard from "@/components/widgets/WidgetBoard";
import { WidgetLinksProvider } from "@/components/widgets/linkWidgets";
import FamilyBulletins from "./FamilyBulletins";
import { cleanWidgets } from "@shared/widgets";
import { Avatar, Bar, Panel, Stat, clock12, memberOf, primary, shortDate, type SectionProps } from "./ui";
import SpotlightHome from "@/components/spotlight/SpotlightHome";
import type { HubSwitchCurrent } from "@/components/HubSwitch";
import { familyCards, spotHello, spotSummary, spotWhen, tasksLeft, type SpotTaskLike } from "@shared/spotlight";

const PART_ICONS: Record<LifePart, HomePart["icon"]> = { bulletins: Megaphone, recap: History, fitness: Flame, greeting: Sun, widgets: AlarmClock, "stat-tasks": ListTodo, "stat-chores": Sparkles, "stat-events": CalendarDays, "stat-bills": Receipt, shopping: ShoppingCart, agenda: CalendarDays, chores: Sparkles, polls: Vote, trip: Plane, mood: Smile, goals: Target, health: Apple, stars: Star, bills: Receipt, notes: StickyNote, links: Link2 };
const CATALOG: HomePart[] = LIFE_PARTS.map((p) => ({ id: p.id, label: p.label, icon: PART_ICONS[p.id] }));

/** Spotlight on a phone (components/spotlight/SpotlightHome.tsx): what the hub hands Home for its top. */
export type FamilySpot = {
  hubLabel: string; current: HubSwitchCurrent; initials: string; bell: () => ReactNode; onYou: () => void; onSearch: () => void;
  onNewTask: () => void; onQuickNote: () => void; onAddEvent: () => void;
  /** The to-dos with what the cards need (when each was checked off, its list). */
  tasks: SpotTaskLike[]; onOpenTask: (id: string) => void;
  /** Shown right under the band (the trial note). */
  below?: () => ReactNode;
};

export default function FamilyHome({ family, setFamily, today, makeId, say, tasks, go, onToggleTask, name, openNotesApp, appTiles, openFitness, setupFamily = false, recap = null, spot = null, first = null, openShopping, shopping = null }: SectionProps & {
  /** Opens Tasks on the Shopping list (shared/shoppingTasks.ts). */
  openShopping?: () => void;
  /** Someone's shared Kitchen in use (lib/sharedShopping.ts): the card shows and changes their list. */
  shopping?: { owner: string | null; groceries: Family["groceries"]; setGroceries: (update: (g: Family["groceries"]) => Family["groceries"]) => void } | null;
  /** Shown right under the hello (the "Add plugins" card of a new person's first days, components/AddPluginsCard.tsx). */
  first?: ReactNode;
  /** Spotlight's Home top in place of the hello, the counts and the agenda (the rest of Home stays below it). */
  spot?: FamilySpot | null;
  /** The recap card (Yesterday / Last 7 days, components/family-hub/Recaps.tsx): one more card of Home to move. */
  recap?: ReactNode;
  /** Health & Fitness is on in this space (LifeHub in To Do): Home shows its stats card, and opens it on a tap. */
  openFitness?: () => void;
  /** Show "Set up your family" while nobody is added: FamilyHub only (Nov 23, 2026). LifeHub is one
   *  person's own space, so it doesn't ask. */
  setupFamily?: boolean;
  tasks: CalendarTask[]; go: (section: FamilySection) => void; onToggleTask: (id: string) => void; name: string;
  /** Opens an installed Notes app (see shared/notesApp.ts) full-page, by its App Store plugin id. */
  openNotesApp: (id: string) => void;
  /** The Tile theme's start screen: every app of the hub as a tile, so no menu is needed beside Home. */
  appTiles?: StartTile[];
}) {
  const on = (s: FamilySection) => isOn(s, family);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const events = on("calendar") ? eventsOn(family, today, true) : [];
  const dueTasks = tasks.filter((t) => !t.done && t.due && t.due <= today).sort((a, b) => (a.due + a.time).localeCompare(b.due + b.time));
  const chores = on("chores") ? family.chores.filter((c) => choreDueOn(c, today, family.choreDone)) : [];
  const choresLeft = chores.filter((c) => !choreDoneOn(family, c.id, today));
  const month = today.slice(0, 7);
  const nextMonth = addDays(`${month}-28`, 7).slice(0, 7);
  const bills = on("money") ? family.bills.flatMap((b) => [month, nextMonth].map((m) => ({ b, m, due: billDue(b, m), state: billState(b, m, today) })))
    .filter((x) => x.state !== "paid" && daysBetween(today, x.due) <= 7).sort((a, b) => a.due.localeCompare(b.due)) : [];
  const polls = on("polls") ? family.polls.filter((p) => pollIsOpen(p, today)) : [];
  const trip = on("trips") ? [...family.trips].filter((t) => t.start && (t.end || t.start) >= today).sort((a, b) => a.start.localeCompare(b.start))[0] : undefined;
  const pinned = on("notes") ? family.notes.filter((n) => n.pinned).slice(0, 4) : [];
  const kids = family.members.filter((m) => m.kind === "kid");

  /** Installed Notes apps (LifeHub Notes/Work Notes cross-installed from the Store) this family can pin to Home. */
  const myNotesApps = (family.notesInstalled ?? []).map((id) => notesAppPlugin("life", id)).filter((p): p is Plugin => !!p);
  // The look the whole hub is showing, which can come from the other hub (lib/sharedLook.ts). Home read only
  // this hub's saved one, so after Tile was picked in WorkHub the hub hid its menu for Tile's start screen
  // while Home still drew the ordinary page, without the app tiles: no way to get anywhere.
  // In FamilyHub the layout is the family's: it never sets your light/dark (Dec 1, 2026).
  const layout = withSharedLook(cleanLifeLayout(family.layout, myNotesApps.map((p) => p.id)), setupFamily ? undefined : "life");
  // Widened past Record<LifePart, ...> below so a pinned Notes app (see pinId) can add its own entry.
  const look = useActiveLook();
  const tileMode = hubThemeOf(layout.theme).homeLayout === "tiles";
  const part: Record<string, ReactNode | null> = {
    greeting: look ? <HubLookHero look={look} date={shortDate(today, { weekday: "long", month: "long", day: "numeric" })} greeting={`${greeting}${name ? `, ${name}` : ""}.`}
      primary={{ label: dueTasks.length ? `${dueTasks.length} task${dueTasks.length === 1 ? "" : "s"} due` : "See your tasks", onClick: () => go("tasks") }}
      links={[on("calendar") && { label: "Calendar", onClick: () => go("calendar") }, on("chores") && { label: "Chores", onClick: () => go("chores") }, on("notes") && { label: "Notes", onClick: () => go("notes") }].filter((x): x is { label: string; onClick: () => void } => !!x)} /> : <><header className="flex flex-wrap items-start justify-between gap-4" data-testid="home-greeting">
      <div><p className="mb-1.5 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7] sm:mb-2">{shortDate(today, { weekday: "long", month: "long", day: "numeric" })}</p><h1 className="text-2xl font-black tracking-tight text-[#232139] sm:text-4xl">{greeting}{name ? `, ${name}` : ""}<span className="text-[#7866e1]">.</span></h1><p className="mt-1.5 text-sm leading-6 text-slate-500 sm:mt-2">{setupFamily ? "Here's what's happening with your family today." : "Here's what's on your plate today."}</p></div>
    </header></>,
    widgets: family.widgets.board ? <WidgetBoard items={family.widgetBoard} makeId={makeId} accent="bg-[#292446]"
      setItems={(update) => setFamily((f) => ({ ...f, widgetBoard: update(cleanWidgets(f.widgetBoard)) }))} /> : null,
    // As many columns as there are tiles (two tiles were squeezed into half of a four-column row), and two in
    // half of the open iPhone Duo, where the screen is wide but the pane isn't.
    // FamilyHub only: the family's bulletin board, at the top of Home to start with (Dec 2, 2026).
    bulletins: setupFamily && !tileMode ? <FamilyBulletins family={family} setFamily={setFamily} today={today} makeId={makeId} say={say} name={name} /> : null,
    // Nothing when recaps are switched off (its gear's "Show recaps on Home"), so no empty space is left for it.
    recap: family.recaps?.on === false ? null : recap,
    // Health & Fitness: in the Tiles look it is the live tile up front instead (see startLeads).
    fitness: openFitness && !tileMode ? <Suspense fallback={null}><FitHomeCard onOpen={openFitness} /></Suspense> : null,
    // The quick counts, each its own card (half the width to start with, see HomeParts' counts), so each moves on its own.
    "stat-tasks": <button onClick={() => go("tasks")} className="block w-full text-left"><Stat label="Tasks due" value={dueTasks.length} icon={<ListTodo size={17} />} tint="bg-violet-50 text-violet-600" /></button>,
    "stat-chores": on("chores") ? <button onClick={() => go("chores")} className="block w-full text-left"><Stat label="Chores left today" value={choresLeft.length} icon={<Sparkles size={17} />} tint="bg-emerald-50 text-emerald-600" /></button> : null,
    "stat-events": on("calendar") ? <button onClick={() => go("calendar")} className="block w-full text-left"><Stat label="Events today" value={events.length} icon={<CalendarDays size={17} />} tint="bg-sky-50 text-sky-600" /></button> : null,
    "stat-bills": on("money") ? <button onClick={() => go("money")} className="block w-full text-left"><Stat label="Bills due this week" value={bills.length} icon={<Receipt size={17} />} tint="bg-rose-50 text-rose-600" /></button> : null,
    agenda: <><Panel eyebrow="Today" title="Agenda" right={<Sun size={18} className="text-amber-500" />} collapseKey="home-agenda">
          {events.length || dueTasks.length ? <ul className="space-y-2">
            {events.map((e) => <li key={e.id}><button onClick={() => go("calendar")} className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:border-violet-200">
              <span className="w-16 shrink-0 text-xs font-black text-violet-600">{e.time ? clock12(e.time) : "All day"}</span>
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: family.calendars.find((c) => c.id === e.calendarId)?.color || "#94a3b8" }} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{e.title}</span>{e.location && <span className="block truncate text-[11px] text-slate-500">{e.location}</span>}</span>
              <span className="flex -space-x-1">{e.memberIds.slice(0, 4).map((m) => <Avatar key={m} member={memberOf(family, m)} size="sm" />)}</span>
            </button></li>)}
            {dueTasks.slice(0, 8).map((t) => <li key={t.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
              <button onClick={() => onToggleTask(t.id)} aria-label={`Complete ${t.title}`} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 border-slate-300 text-transparent hover:border-violet-500 hover:text-violet-500"><Check size={14} /></button>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{t.title}</span><span className="text-[11px] font-semibold text-slate-500">{t.due < today ? <span className="text-rose-600">Overdue · {shortDate(t.due, { month: "short", day: "numeric" })}</span> : t.time ? clock12(t.time) : "Today"}{t.assignee ? ` · ${t.assignee}` : ""}</span></span>
            </li>)}
          </ul> : <p className="text-sm text-slate-500">A clear day. Nothing scheduled and no tasks due.</p>}
        </Panel></>,
    chores: (on("chores") && chores.length > 0 && <Panel eyebrow="Chores" title={choresLeft.length ? `${choresLeft.length} left today` : "All chores done! 🎉"} right={<button onClick={() => go("chores")} className="text-xs font-bold text-violet-600">Chore chart</button>} collapseKey="home-chores">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{chores.map((c) => {
            const done = !!choreDoneOn(family, c.id, today);
            const owner = memberOf(family, choreOwner(c, today));
            return <button key={c.id} onClick={() => { setFamily((f) => toggleChore(f, c, today, makeId)); if (!done) say(`${c.title} done${c.points ? ` · +${c.points} ⭐` : ""}`); }} aria-pressed={done} className={`flex items-center gap-3 rounded-xl border p-2.5 text-left ${done ? "border-emerald-200 bg-emerald-50" : "border-slate-100 hover:border-violet-200"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent"}`}><Check size={14} /></span>
              <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${done ? "text-emerald-800 line-through" : ""}`}>{c.title}</span>
              {owner ? <Avatar member={owner} size="sm" /> : <span className="text-[11px] font-bold text-slate-400">Anyone</span>}
            </button>;
          })}</div>
        </Panel>) || null,
    polls: (polls.length > 0 && <Panel eyebrow="Vote" title="Open polls" right={<button onClick={() => go("polls")} className="text-xs font-bold text-violet-600">All polls</button>} collapseKey="home-polls">
          <ul className="space-y-2">{polls.slice(0, 3).map((p) => {
            const t = tally(p);
            const waiting = family.members.filter((m) => !p.votes[m.id]);
            return <li key={p.id}><button onClick={() => go("polls")} className="flex w-full items-center gap-3 rounded-xl bg-slate-50 p-3 text-left hover:bg-violet-50">
              <Vote size={18} className="shrink-0 text-violet-500" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{p.question}</span><span className="text-[11px] text-slate-500">{t.leaders[0] ? `Leading: ${t.leaders[0].label}` : "No votes yet"}{waiting.length ? ` · ${waiting.length} still to vote` : " · everyone voted"}</span></span>
              <ChevronRight size={16} className="text-slate-400" />
            </button></li>;
          })}</ul>
        </Panel>) || (on("polls") && !polls.length && family.members.length > 1 && <button onClick={() => go("polls")} className={primary + " w-full"}><Vote size={16} /> Start a dinner poll</button>) || null,
    trip: (trip && <button onClick={() => go("trips")} className="block w-full overflow-hidden rounded-[1.5rem] bg-[linear-gradient(115deg,#2b2a8f,#6d4fd8_60%,#f29a14_130%)] p-5 text-left text-white shadow-[0_12px_24px_#2924461f]">
          <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-white/75"><Plane size={14} /> Next trip</p>
          <p className="mt-2 text-xl font-black">{trip.name}</p>
          <p className="mt-1 text-sm text-white/80">{daysBetween(today, trip.start) > 0 ? `${daysBetween(today, trip.start)} day${daysBetween(today, trip.start) === 1 ? "" : "s"} to go` : "Happening now"} · {shortDate(trip.start, { month: "short", day: "numeric" })}</p>
          {trip.packing.length > 0 && <div className="mt-3"><div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${(trip.packing.filter((p) => p.packed).length / trip.packing.length) * 100}%` }} /></div><p className="mt-1 text-[11px] text-white/70">{trip.packing.filter((p) => p.packed).length} of {trip.packing.length} packed</p></div>}
        </button>) || null,
    mood: (on("mood") && (() => {
          const me = { id: "me" };
          const todayMood = family.moods.find((m) => m.memberId === me.id && m.date === today);
          return <Panel eyebrow="Mood" title={todayMood ? `Feeling ${MOODS[todayMood.mood - 1].label.toLowerCase()} today` : "How are you today?"} right={<button onClick={() => go("mood")} className="text-xs font-bold text-violet-600">Tracker</button>} collapseKey="home-mood">
            <div className="grid grid-cols-5 gap-1">{MOODS.map((m) => <button key={m.value} aria-pressed={todayMood?.mood === m.value} aria-label={m.label} title={m.label}
              onClick={() => { setFamily((f) => { const id = `${me.id}:${today}`; const old = f.moods.find((x) => x.id === id); return { ...f, moods: [...f.moods.filter((x) => x.id !== id), { id, memberId: me.id, date: today, tags: [], note: "", ...old, mood: m.value }] }; }); say(`Mood logged: ${m.label}`); }}
              className="rounded-xl py-2 text-2xl transition hover:bg-slate-50" style={todayMood?.mood === m.value ? { background: m.color + "22", boxShadow: `inset 0 0 0 2px ${m.color}` } : undefined}>{m.face}</button>)}</div>
          </Panel>;
        })()) || null,
    goals: (on("goals") && family.goals.some((g) => !g.done) && <Panel eyebrow="Goals" title="In progress" right={<button onClick={() => go("goals")} className="text-xs font-bold text-violet-600">All goals</button>} collapseKey="home-goals">
          <ul className="space-y-3">{family.goals.filter((g) => !g.done).slice(0, 4).map((g) => <li key={g.id}><button onClick={() => go("goals")} className="block w-full text-left">
            <div className="mb-1 flex justify-between gap-2 text-xs"><span className="truncate font-bold text-slate-700">{g.title}</span><span className="font-black text-violet-600">{Math.round(goalProgress(g) * 100)}%</span></div><Bar value={goalProgress(g)} max={1} /></button></li>)}</ul>
        </Panel>) || null,
    health: (on("health") && <Panel eyebrow="Food & fitness" title="Today" right={<button onClick={() => go("health")} className="text-xs font-bold text-violet-600">Diary</button>} collapseKey="home-health">
          <ul className="space-y-2.5">{healthPeople(family, name).map((m) => {
            const t = dayTotals(family.health, m.id, today);
            const g = goalsFor(family.health, m);
            const left = caloriesLeft(g.calories, t);
            return <li key={m.id} className="flex items-center gap-3"><Avatar member={m} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{m.name}</span>
                <span className="text-[11px] text-slate-500">{m.kind === "kid" ? `${t.fruitVeg}/${g.fruitVeg} fruits & veggies · ${t.water}/${g.water} water` : !family.health.profiles[m.id] ? "Set up a calorie plan" : t.items ? `${t.food.calories.toLocaleString()} eaten · ${t.water}/${g.water} water` : "Nothing logged yet"}</span></span>
              {m.kind === "kid" ? <Apple size={16} className={t.fruitVeg >= g.fruitVeg ? "text-emerald-500" : "text-slate-300"} />
                : !family.health.profiles[m.id] ? null : <span className={`text-right text-xs font-black ${left < 0 ? "text-rose-600" : "text-slate-700"}`}>{Math.abs(left).toLocaleString()}<span className="block text-[10px] font-bold text-slate-400">{left < 0 ? "over" : "cal left"}</span></span>}
            </li>;
          })}</ul>
        </Panel>) || null,
    stars: (on("behavior") && kids.length > 0 && <Panel eyebrow="Stars" title="Kids' stars" right={<button onClick={() => go("behavior")} className="text-xs font-bold text-violet-600">Tracker</button>} collapseKey="home-stars">
          <ul className="space-y-2.5">{kids.map((k) => <li key={k.id} className="flex items-center gap-3"><Avatar member={k} /><span className="min-w-0 flex-1 truncate text-sm font-bold">{k.name}</span><span className="inline-flex items-center gap-1 text-sm font-black text-amber-600"><Star size={15} className="fill-amber-400 text-amber-400" />{starBalance(family, k.id).balance}</span></li>)}</ul>
        </Panel>) || null,
    bills: (on("money") && <Panel eyebrow="Bills" title="Due soon" right={<button onClick={() => go("money")} className="text-xs font-bold text-violet-600">Money hub</button>} collapseKey="home-bills">
          {bills.length ? <ul className="space-y-2">{bills.slice(0, 5).map(({ b, due, state }) => <li key={b.id + due} className="flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 shrink-0 rounded-full ${state === "late" ? "bg-rose-500" : "bg-amber-400"}`} /><span className="min-w-0 flex-1 truncate font-semibold">{b.name}</span>
            <span className={`text-xs font-bold ${state === "late" ? "text-rose-600" : "text-slate-500"}`}>{state === "late" ? "Past due" : due === today ? "Today" : shortDate(due, { month: "short", day: "numeric" })}</span><span className="w-16 text-right text-xs font-black">{money(b.amount)}</span>
          </li>)}</ul> : <p className="text-xs text-slate-500">No bills due in the next week.</p>}
          {family.bills.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3"><p className="mb-1.5 text-[11px] font-bold text-slate-500">Paid this month</p><Bar value={family.bills.filter((b) => b.paid.includes(month)).length} max={family.bills.length} color="#22c55e" /></div>}
        </Panel>) || null,
    shopping: <ShoppingCard groceries={shopping?.owner ? shopping.groceries : family.groceries} setGroceries={shopping?.owner ? shopping.setGroceries : (u) => setFamily((f) => ({ ...f, groceries: u(f.groceries) }))} makeId={makeId} onOpen={openShopping ?? (() => go("tasks"))} owner={shopping?.owner ?? null} />,
    notes: (pinned.length > 0 && <Panel eyebrow="Pinned" title="Notes" right={<StickyNote size={17} className="text-violet-500" />} collapseKey="home-notes">
          <div className="space-y-2">{pinned.map((n) => <button key={n.id} onClick={() => go("notes")} className="note-card block w-full rounded-xl p-3 text-left" style={{ background: n.color }}>
            {n.title && <p className="truncate text-sm font-black">{n.title}</p>}{n.body && <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-xs text-slate-600">{n.body}</p>}
          </button>)}</div>
        </Panel>) || null,
    // The Link page: a card of the page with copy, share, open and edit, and the links as tiles below.
    // Nothing here until there are links.
    links: (on("links") && family.linkPage.links.length > 0 && <Panel eyebrow="Link page" title="My link page" right={<Link2 size={17} className="text-violet-500" />} collapseKey="home-links">
          <LinkPageCard page={family.linkPage} say={say} onEdit={() => go("links")} />
        </Panel>) || null,
  };
  // A pinned Notes app gets a small tile that opens straight into it, same as tapping it in the menu.
  for (const p of myNotesApps) part[pinId(p.id)] = (
    <button onClick={() => openNotesApp(p.id)} className="flex w-full items-center gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-left transition hover:bg-slate-50">
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ backgroundColor: p.color }} aria-hidden><StickyNote size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block truncate font-black text-slate-900">{p.name}</span><span className="block truncate text-sm text-slate-500">{p.tagline}</span></span>
    </button>
  );
  const pinnedCatalog: HomePart[] = myNotesApps.map((p) => ({ id: pinId(p.id), label: p.name, icon: StickyNote }));
  // ─── The Tile theme's live tiles ───
  // A beat each minute keeps "next event" and the like current; the clock inside its tile ticks by itself.
  const [, beat] = useState(0);
  useEffect(() => { if (!tileMode) return; const t = window.setInterval(() => beat((n) => n + 1), 60_000); return () => clearInterval(t); }, [tileMode]);
  const place = family.weather.place;
  const weatherOn = on("weather");
  const feed = useLifeFeed<Forecast>(tileMode && weatherOn && place ? `/api/lifehub/weather?place=${encodeURIComponent(place)}&unit=${family.weather.unit}` : null);
  const photos = useDrivePhotos(family.drive, tileMode && !!family.driveInstalled);
  const faces = tileMode ? liveFaces(family, tasks, today, Date.now()) : {};
  const openWeather = () => { if (!weatherOn) setFamily((f) => ({ ...f, sections: { ...f.sections, weather: true } })); go("weather"); };
  const clockTile: StartTile = { id: "live-clock", label: "Clock", icon: <Clock />, size: "medium", color: "#1b6ec2", onClick: () => go(on("clocks") ? "clocks" : "calendar"), body: (size) => <ClockBody size={size} /> };
  const weatherTile: StartTile = { id: "live-weather", label: "Weather", icon: <CloudSun />, size: "medium", color: "#0e8a8a", onClick: openWeather,
    body: (size) => <WeatherBody size={size} w={weatherOn ? { data: feed.data, busy: feed.busy, error: feed.error, place } : { data: null, busy: false, error: "", place: "" }} /> };
  const startLeads: StartTile[] = [
    ...(setupFamily && !family.members.length ? [{ id: "setup-family", label: "Set up your family", sub: "Add each person once. Then you can assign tasks and chores, track stars, and let everyone vote.", icon: <UserPlus />, size: "large" as const, color: "#f2600c", onClick: () => go("family") }] : []),
    clockTile, weatherTile,
    ...(openFitness ? [{ id: "live-fitness", label: "Health & Fitness", icon: <Flame />, size: "medium" as const, color: "#ff5a1f", onClick: openFitness, body: (size: HomeSize) => <Suspense fallback={null}><FitTileBody size={size} /></Suspense> }] : []),
  ];
  /** Each app's tile with what it has to say; the weather is its own tile above, and Drive's tile becomes the photo slideshow. */
  const liveApps = (appTiles ?? []).filter((t) => t.id !== "app-weather").map((t) => {
    const key = t.id.replace(/^app-/, "");
    const shots = key === "drive-app" ? photos : undefined;
    return { ...t, faces: faces[key], photos: shots?.length ? shots : undefined };
  });
  if (spot && !tileMode) for (const k of ["greeting", "stat-tasks", "stat-chores", "stat-events", "stat-bills", "agenda"]) part[k] = null;
  // Under the hello, moving with it; with no hello on Home (Spotlight, the tiles) it goes on top.
  const firstOnTop = !!first && (!!spot || tileMode || !part.greeting);
  if (first && !firstOnTop) part.greeting = <div className="space-y-4">{part.greeting}{first}</div>;
  const spotTop = spot && !tileMode ? (() => {
    const now = new Date();
    const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const calName = (id: string) => family.calendars.find((c) => c.id === id)?.name || "";
    const left = tasksLeft(spot.tasks, today);
    const next = events.find((e) => e.time && e.time >= nowHm) || null;
    const people = family.health.days.filter((d) => d.date === today && d.steps > 0);
    const best = people.sort((a, b) => b.steps - a.steps)[0];
    const cards = familyCards({
      on: (sec) => on(sec as FamilySection), expenses: family.expenses, budget: family.budget,
      steps: best ? { today: best.steps, goal: family.health.goals[best.memberId]?.steps || 10000 } : null,
      groceries: family.groceries, choresLeft: choresLeft.length, eventsToday: events.length, billsThisWeek: bills.length, notes: family.notes.length,
    }, spot.tasks, today);
    return { left, next, cards, calName };
  })() : null;
  return <WidgetLinksProvider page={family.linkPage} open={() => go("links")}><div className="space-y-4 sm:space-y-6">
    {spot && spotTop && <SpotlightHome hubLabel={spot.hubLabel} current={spot.current} date={shortDate(today, { weekday: "long", month: "long", day: "numeric" })}
      hello={spotHello(new Date().getHours(), name)} summary={spotSummary(spotTop.left.length, spotTop.next ? { title: spotTop.next.title, time: spotTop.next.time } : null)}
      events={events.map((e) => ({ id: e.id, title: e.title, when: [e.time ? clock12(e.time) : "All day", e.location || spotTop.calName(e.calendarId)].filter(Boolean).join(" · "), color: family.calendars.find((c) => c.id === e.calendarId)?.color || "#a1a1aa", onClick: () => go("calendar") }))}
      onAddEvent={spot.onAddEvent} onNewTask={spot.onNewTask} onQuickNote={spot.onQuickNote}
      bell={spot.bell()} initials={spot.initials} onYou={spot.onYou} onSearch={spot.onSearch}
      stats={spotTop.cards.map((c) => ({ ...c, onClick: () => go(c.go as FamilySection) }))}
      upNext={spotTop.left.slice(0, 3).map((t) => ({ id: t.id, title: t.title, when: spotWhen(t, today).replace(/^Overdue · /, ""), late: t.dueDate < today, onToggle: () => onToggleTask(t.id), onOpen: () => spot.onOpenTask(t.id) }))}
      onSeeAll={() => go("tasks")} below={spot.below?.()} />}
    {firstOnTop && first}
    {setupFamily && !family.members.length && !tileMode && <section className="flex flex-col gap-4 rounded-[1.5rem] bg-[#292446] p-5 text-white sm:flex-row sm:items-center">
      <span className="self-start rounded-2xl bg-white/10 p-3 text-[#bcb2ff] sm:self-auto"><UserPlus size={26} /></span>
      <div className="min-w-0 flex-1"><p className="text-lg font-black">Set up your family</p><p className="mt-1 text-sm text-slate-300">Add each person once. Then you can assign tasks and chores, track stars, and let everyone vote.</p></div>
      <button onClick={() => go("family")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#a38cfa] px-5 text-sm font-bold text-[#1d1838] hover:bg-[#b6a4ff]">Add your family <ChevronRight size={16} /></button>
    </section>}
    <HomeParts parts={part} layout={setupFamily ? layout : hidePart(layout, "bulletins")} onChange={(next) => setFamily((f) => ({ ...f, layout: setupFamily ? next : keepPart(layout, next, "bulletins") }))} widgets={{ items: family.widgetBoard, makeId, setItems: (update) => setFamily((f) => ({ ...f, widgetBoard: update(cleanWidgets(f.widgetBoard)) })) }} catalog={[...CATALOG, ...pinnedCatalog]} accent="bg-[#292446]" homeLayout={hubThemeOf(layout.theme).homeLayout} counts={LIFE_STATS}
      leadTiles={tileMode ? startLeads : undefined} appTiles={tileMode ? liveApps : undefined}
      partLive={tileMode ? { greeting: { faces: [{ big: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), text: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) }] }, "stat-tasks": { faces: faces.tasks }, "stat-chores": { faces: faces.chores }, "stat-events": { faces: faces.calendar }, "stat-bills": { faces: faces.money }, agenda: { faces: faces.calendar }, chores: { faces: faces.chores }, bills: { faces: faces.money } } : undefined} />
  </div></WidgetLinksProvider>;
}
