// Smart notifications on the Notifications page (Dec 13, 2026): what Arise Intelligence reminds you about (AI
// Reminders' plan) and the daily check-ins (food, workouts, weigh-ins, habits, routines), on a timeline for today
// and in lists to change. Every change goes into the same settings those apps use (shared/smartNotify.ts), so this,
// the AI Reminders app, the check-ins and the phone notifications always match.
import { type ReactNode } from "react";
import { Apple, BookOpen, Brain, CalendarClock, CircleCheck, Clock, Coffee, Dumbbell, Flame, HandHeart, Heart, Home, Hourglass, Moon, PersonStanding, Repeat, Scale, Sun, Target, TriangleAlert, Utensils, UtensilsCrossed, Wallet, Wind, type LucideIcon } from "lucide-react";
import { applySmartEdit, smartView, type SmartEdit, type SmartItem, type WorkSmart } from "@shared/smartNotify";
import type { Family } from "@shared/familyHub";
import { clock12 } from "@shared/lifePlan";
import { Panel, Toggle, type SectionProps } from "./ui";

// Days of the week, Monday first (the owner picked "Days of the week", Dec 26, 2026: each reminder shows the days it
// comes, and a tap turns a day off or on, for AI Reminders and check-ins alike).
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The time as a neat chip (the owner, Dec 13, 2026: the iPhone's own time boxes were small, their numbers sat at
 *  the top and they didn't line up). Tapping it opens the iPhone's time picker; the chip shows the time we draw. */
function TimeChip({ value, label, dim, onChange }: { value: string; label: string; dim?: boolean; onChange: (v: string) => void }) {
  return <label className={`relative inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition focus-within:ring-2 focus-within:ring-violet-500 ${dim ? "bg-slate-50 text-slate-500" : "bg-slate-100 text-slate-700"}`} data-testid="smart-time">
    <Clock size={12} aria-hidden className="shrink-0" />
    <span className="tabular-nums leading-none">{clock12(value)}</span>
    <input type="time" value={value} aria-label={label} onChange={(e) => e.target.value && onChange(e.target.value)}
      className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0" />
  </label>;
}
const minutesOf = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };

/** A plain icon for each reminder, in a soft violet tile (no emoji: the owner wanted it to look less AI). */
const AREA_ICON: Record<string, LucideIcon> = { faith: HandHeart, body: Dumbbell, food: Utensils, sleep: Moon, mind: Brain, family: Heart, work: Target, money: Wallet, learning: BookOpen, home: Home };
const CHECKIN_ICON: Record<string, LucideIcon> = {
  "cooked:breakfast": Coffee, "cooked:lunch": Utensils, "cooked:dinner": UtensilsCrossed, "cooked:snack": Apple, "cooked:workout": Dumbbell, "cooked:weight": Scale,
  "cooked:sleep": Moon, "cooked:yoga": PersonStanding, "cooked:breathe": Wind, "cooked:stretch": PersonStanding, "cooked:fast": Hourglass,
};
function iconFor(x: SmartItem): LucideIcon {
  if (x.source === "plan") return (x.area && AREA_ICON[x.area]) || Sun;
  return CHECKIN_ICON[x.id] ?? (x.id.startsWith("habit:") ? Flame : x.id.startsWith("routine:") ? Repeat : x.id.startsWith("chore:") ? Home : CircleCheck);
}

export default function SmartNotifications({ family, setFamily, today }: Pick<SectionProps, "family" | "setFamily" | "today">) {
  return <SmartPanel view={smartView(family, today)} onEdit={(e) => setFamily((f) => applySmartEdit(f, e))} />;
}

/** WorkHub's Notifications page: the same panel, with its own check-ins (WorkHub has no AI Reminders plan). */
export function WorkSmartNotifications<W extends WorkSmart>({ workspace, setWorkspace, today, Frame }: { workspace: W; setWorkspace: (fn: (w: W) => W) => void; today: string;
  Frame?: (p: { title: string; children: ReactNode }) => JSX.Element }) {
  return <SmartPanel view={smartView(workspace, today, true)} work Frame={Frame} onEdit={(e) => setWorkspace((w) => applySmartEdit(w as W & { daily?: Family["daily"] }, e))} />;
}

function SmartPanel({ view: v, onEdit: edit, work = false, Frame }: { view: ReturnType<typeof smartView>; onEdit: (e: SmartEdit) => void; work?: boolean; Frame?: (p: { title: string; children: ReactNode }) => JSX.Element }) {
  const body = <>
    <div className="mb-4 flex items-start justify-between gap-3">
      <p className="text-sm leading-6 text-slate-500">{work ? "Your check-ins with a time, and the days they remind you. Tap a day to turn it off or on." : "What the AI reminds you about and your daily check-ins, and the days each one comes. Tap a day to turn it off or on."}</p>
      <span className="shrink-0 rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700" data-testid="smart-count">{v.today.length} today</span>
    </div>

    <NextUp items={v.today} />

    {/* AI Reminders: the plan Arise Intelligence built (LifeHub and FamilyHub). */}
    {!work && <Group icon={<Brain size={18} />} title="AI Reminders" detail={v.hasPlan ? "Built for the life you're working toward" : "Not set up yet"}
      on={v.planOn} canToggle={v.hasPlan} onToggle={(on) => edit({ kind: "plan-on", on })} testid="smart-plan">
      {!v.hasPlan ? <div className="rounded-2xl bg-slate-50 p-4">
        <p className="text-sm leading-6 text-slate-600">Tell Arise Intelligence the life you're driving toward, and it plans reminders for food, movement, sleep, faith, focus and more, each with the reason it helps.</p>
        <button type="button" onClick={() => { window.location.hash = "#/to-do?go=lifeplan"; }} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-violet-600 px-4 text-sm font-bold text-white hover:bg-violet-700">Build my plan</button>
      </div> : <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-3 ring-1 ring-slate-100">
        {v.plan.map((x) => <Item key={x.id} x={x} groupOn={v.planOn} onEdit={edit} />)}
      </ul>}
    </Group>}

    {/* Daily check-ins: food, workouts, weigh-ins, habits, routines, your own. */}
    <Group icon={<CalendarClock size={18} />} title="Check-in reminders" detail={!v.checkinsShown ? "Check-ins are hidden from your list" : work ? "Your own check-ins with a time" : "Meals, workouts, weigh-ins, habits and routines with a time"}
      on={v.checkinsOn} canToggle={v.checkinsShown} onToggle={(on) => edit({ kind: "checkins-on", on })} testid="smart-checkins">
      {v.checkins.length === 0 ? <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">{work ? "No check-ins with a time yet. Add one from your to-do list's check-ins." : "No check-ins with a time yet. Add Health & Fitness, habits or routines, or give a check-in a time in your list."}</p>
        : <ul className="divide-y divide-slate-100 rounded-2xl bg-white px-3 ring-1 ring-slate-100">{v.checkins.map((x) => <Item key={x.id} x={x} groupOn={v.checkinsOn} onEdit={edit} />)}</ul>}
    </Group>

    {!work && v.hasPlan && <button type="button" onClick={() => { window.location.hash = "#/to-do?go=lifeplan"; }} className="mt-4 text-sm font-bold text-violet-700 hover:underline">Rebuild or change the plan in AI Reminders</button>}
  </>;
  if (Frame) return <div data-testid="smart-notify">{Frame({ title: "Smart notifications", children: body })}</div>;
  return <div data-testid="smart-notify"><Panel eyebrow="Arise Intelligence" title="Smart notifications" focus="smart-notify">{body}</Panel></div>;
}

/** What comes next today, plainly: the next reminder's name and time, and how many are left. */
function NextUp({ items }: { items: SmartItem[] }) {
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const left = items.filter((x) => minutesOf(x.time) >= nowM);
  const next = left[0];
  return <div className="mb-5 rounded-2xl bg-slate-50 p-4" data-testid="smart-today">
    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Today</p>
    <p className="mt-1 text-[17px] font-bold text-slate-900">{next ? `Next: ${next.title}, ${clock12(next.time)}` : items.length ? "That's everything for today" : "Nothing scheduled today"}</p>
    {items.length > 0 && <p className="mt-0.5 text-sm text-slate-500">{left.length} of {items.length} still to come</p>}
  </div>;
}

function Group({ icon, title, detail, on, canToggle, onToggle, children, testid }: { icon: ReactNode; title: string; detail: string; on: boolean; canToggle: boolean; onToggle: (on: boolean) => void; children: ReactNode; testid: string }) {
  return <section className="mt-5 first-of-type:mt-0" data-testid={testid}>
    <div className="mb-2 flex items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-slate-900">{title}</span><span className="block text-xs leading-5 text-slate-500">{detail}</span></span>
      {canToggle && <Toggle on={on} label={`${title} notifications`} onChange={onToggle} />}
    </div>
    <div className={on || !canToggle ? "" : "opacity-60"}>{children}</div>
  </section>;
}

/** One smart notification: its icon, name, time, the days of the week it comes (tap one to turn it off or on), and a switch. */
function Item({ x, groupOn, onEdit }: { x: SmartItem; groupOn: boolean; onEdit: (e: SmartEdit) => void }) {
  const live = x.own && groupOn;
  const Icon = iconFor(x);
  return <li id={`smart-${x.source}-${x.id}`} className="py-3.5" data-testid={`smart-item-${x.id}`}>
    <div className="flex items-start gap-3">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${live ? "bg-violet-50 text-violet-700" : "bg-slate-50 text-slate-400"}`}><Icon size={18} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-semibold leading-6 ${live ? "text-slate-900" : "text-slate-500"}`}>{x.title}</span>
        {x.why && <span className="line-clamp-2 block text-xs leading-5 text-slate-500">{x.why}</span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-2">
          <TimeChip value={x.time} label={`Time for ${x.title}`} dim={!live} onChange={(time) => onEdit({ kind: "time", source: x.source, id: x.id, time })} />
          {x.clash && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"><TriangleAlert size={12} />During {x.clash}</span>}
        </span>
      </span>
      <Toggle on={x.own} label={x.title} onChange={(on) => onEdit({ kind: "item-on", source: x.source, id: x.id, on })} />
    </div>
    <div className="mt-2.5 flex items-center gap-1.5 pl-[3.25rem]" role="group" aria-label={`Days for ${x.title}`} data-testid="smart-days">
      {WEEK.map((i) => { const on = x.days.includes(i), last = on && x.days.length === 1;
        return <button key={i} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]} disabled={last} title={last ? "It needs at least one day" : undefined}
          onClick={() => onEdit({ kind: "days", source: x.source, id: x.id, days: on ? x.days.filter((n) => n !== i) : [...x.days, i] })}
          className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold transition ${on ? (live ? "bg-violet-600 text-white" : "bg-slate-300 text-white") : "bg-slate-100 text-slate-500"}`}>{DAY_LETTERS[i]}</button>; })}
    </div>
  </li>;
}
