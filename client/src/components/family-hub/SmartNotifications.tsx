// Smart notifications on the Notifications page (Dec 13, 2026): what Arise Intelligence reminds you about (AI
// Reminders' plan) and the daily check-ins (food, workouts, weigh-ins, habits, routines), on a timeline for today
// and in lists to change. Every change goes into the same settings those apps use (shared/smartNotify.ts), so this,
// the AI Reminders app, the check-ins and the phone notifications always match.
import { useState, type ReactNode } from "react";
import { BrainCircuit, CalendarClock, Clock, Sparkles, TriangleAlert } from "lucide-react";
import { applySmartEdit, smartView, type SmartEdit, type SmartItem, type WorkSmart } from "@shared/smartNotify";
import type { Family } from "@shared/familyHub";
import { clock12 } from "@shared/lifePlan";
import { Panel, Toggle, type SectionProps } from "./ui";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The time as a neat chip (the owner, Dec 13, 2026: the iPhone's own time boxes were small, their numbers sat at
 *  the top and they didn't line up). Tapping it opens the iPhone's time picker; the chip shows the time we draw. */
function TimeChip({ value, label, dim, onChange }: { value: string; label: string; dim?: boolean; onChange: (v: string) => void }) {
  return <label className={`relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold ring-1 transition focus-within:ring-2 focus-within:ring-violet-500 ${dim ? "bg-slate-50 text-slate-400 ring-slate-200" : "bg-violet-50 text-violet-800 ring-violet-200"}`} data-testid="smart-time">
    <Clock size={14} aria-hidden className="shrink-0" />
    <span className="tabular-nums leading-none">{clock12(value)}</span>
    <input type="time" value={value} aria-label={label} onChange={(e) => e.target.value && onChange(e.target.value)}
      className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0" />
  </label>;
}
const minutesOf = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };

export default function SmartNotifications({ family, setFamily, today }: Pick<SectionProps, "family" | "setFamily" | "today">) {
  return <SmartPanel view={smartView(family, today)} onEdit={(e) => setFamily((f) => applySmartEdit(f, e))} />;
}

/** WorkHub's Notifications page: the same panel, with its own check-ins (WorkHub has no AI Reminders plan). */
export function WorkSmartNotifications<W extends WorkSmart>({ workspace, setWorkspace, today, Frame }: { workspace: W; setWorkspace: (fn: (w: W) => W) => void; today: string;
  Frame?: (p: { title: string; children: ReactNode }) => JSX.Element }) {
  return <SmartPanel view={smartView(workspace, today, true)} work Frame={Frame} onEdit={(e) => setWorkspace((w) => applySmartEdit(w as W & { daily?: Family["daily"] }, e))} />;
}

function SmartPanel({ view: v, onEdit: edit, work = false, Frame }: { view: ReturnType<typeof smartView>; onEdit: (e: SmartEdit) => void; work?: boolean; Frame?: (p: { title: string; children: ReactNode }) => JSX.Element }) {
  const [lit, setLit] = useState("");
  const show = (x: SmartItem) => {
    setLit(`${x.source}:${x.id}`);
    document.getElementById(`smart-${x.source}-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setLit(""), 1800);
  };

  const body = <>
    <div className="mb-4 flex items-start justify-between gap-3">
      <p className="text-sm leading-6 text-slate-500">{work ? "Your check-ins with a time, as they'll remind you today. Change a time or turn one off here: your check-ins change with it." : "What the AI reminds you about, and your daily check-ins. Change a time, the days, or turn one off here: AI Reminders and your check-ins change with it."}</p>
      <span className="shrink-0 rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-700" data-testid="smart-count">{v.today.length} today</span>
    </div>

    <Timeline items={v.today} onPick={show} />

    {/* AI Reminders: the plan Arise Intelligence built (LifeHub and FamilyHub). */}
    {!work && <Group icon={<BrainCircuit size={18} />} tint="bg-violet-100 text-violet-700" title="AI Reminders" detail={v.hasPlan ? "Built for the life you're working toward" : "Not set up yet"}
      on={v.planOn} canToggle={v.hasPlan} onToggle={(on) => edit({ kind: "plan-on", on })} testid="smart-plan">
      {!v.hasPlan ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-violet-50 p-4">
        <p className="min-w-0 flex-1 text-sm text-violet-900">Tell Arise Intelligence the life you're driving toward, and it plans reminders for food, movement, sleep, faith, focus and more, each with the reason it helps.</p>
        <button type="button" onClick={() => { window.location.hash = "#/to-do?go=lifeplan"; }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white"><Sparkles size={15} />Build my plan</button>
      </div> : <ul className="divide-y divide-slate-100">
        {v.plan.map((x) => <Item key={x.id} x={x} lit={lit === `plan:${x.id}`} groupOn={v.planOn} onEdit={edit} />)}
      </ul>}
    </Group>}

    {/* Daily check-ins: food, workouts, weigh-ins, habits, routines, your own. */}
    <Group icon={<CalendarClock size={18} />} tint="bg-emerald-100 text-emerald-700" title="Check-ins" detail={!v.checkinsShown ? "Check-ins are hidden from your list" : work ? "Your own check-ins with a time" : "Food, workouts, weigh-ins, habits and routines with a time"}
      on={v.checkinsOn} canToggle={v.checkinsShown} onToggle={(on) => edit({ kind: "checkins-on", on })} testid="smart-checkins">
      {v.checkins.length === 0 ? <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">{work ? "No check-ins with a time yet. Add one from your to-do list's check-ins." : "No check-ins with a time yet. Add Health & Fitness, habits or routines, or give a check-in a time in your list."}</p>
        : <ul className="divide-y divide-slate-100">{v.checkins.map((x) => <Item key={x.id} x={x} lit={lit === `checkin:${x.id}`} groupOn={v.checkinsOn} onEdit={edit} />)}</ul>}
    </Group>

    {!work && v.hasPlan && <button type="button" onClick={() => { window.location.hash = "#/to-do?go=lifeplan"; }} className="mt-4 text-sm font-bold text-violet-700 hover:underline">Rebuild or change the plan in AI Reminders →</button>}
  </>;
  if (Frame) return <div data-testid="smart-notify">{Frame({ title: "Smart notifications", children: body })}</div>;
  return <div data-testid="smart-notify"><Panel eyebrow="Arise Intelligence" title="Smart notifications" focus="smart-notify">{body}</Panel></div>;
}

/** Today from morning to night, a bubble at each smart notification's time (tap one to find it below). */
function Timeline({ items, onPick }: { items: SmartItem[]; onPick: (x: SmartItem) => void }) {
  const times = items.map((x) => minutesOf(x.time));
  const from = Math.min(6 * 60, ...times.map((t) => Math.floor(t / 60) * 60));
  const to = Math.max(23 * 60, ...times.map((t) => Math.ceil((t + 1) / 60) * 60));
  const at = (m: number) => ((m - from) / (to - from)) * 100;
  const ticks: number[] = [];
  for (let h = Math.ceil(from / 180) * 3; h * 60 <= to; h += 3) ticks.push(h * 60);
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  // Bubbles close together go on alternating rows so none hides another.
  let lastAt = -100, row = 0;
  // Rows sit a whole bubble apart (they used to overlap), each with a stem down to its time on the line.
  const placed = items.map((x) => { const p = at(minutesOf(x.time)); row = p - lastAt < 9 ? (row + 1) % 3 : 0; lastAt = p; return { x, p, row }; });
  return <div className="mb-5 rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-600 p-4 text-white shadow-sm" data-testid="smart-timeline">
    <div className="mb-3 flex items-center justify-between"><p className="text-xs font-black uppercase tracking-[0.16em] text-violet-100">Today</p>
      <p className="text-xs font-semibold text-violet-100">{items.length ? `${items.length} reminder${items.length === 1 ? "" : "s"} · first at ${clock12(items[0].time)}` : "Nothing scheduled"}</p></div>
    <div className="relative h-[10.5rem] overflow-hidden">
      <div className="absolute inset-x-0 bottom-6 h-1 rounded-full bg-white/25" />
      {nowM >= from && nowM <= to && <div className="absolute bottom-4 h-5 w-0.5 rounded bg-amber-300" style={{ left: `${at(nowM)}%` }} title="Now" />}
      {ticks.map((t) => <span key={t} className="absolute bottom-0 -translate-x-1/2 text-[10px] font-bold text-violet-100" style={{ left: `${Math.min(94, Math.max(6, at(t)))}%` }}>{clock12(`${String(Math.floor(t / 60) % 24).padStart(2, "0")}:00`).replace(":00 ", "")}</span>)}
      {placed.map(({ x, p, row: r }) => { const left = `${Math.min(96, Math.max(4, p))}%`, bottom = 36 + r * 42, past = minutesOf(x.time) < nowM;
        return <div key={`${x.source}:${x.id}`}>
          <span className="absolute w-0.5 -translate-x-1/2 rounded bg-white/40" style={{ left, bottom: 26, height: bottom - 26 }} aria-hidden />
          <button type="button" onClick={() => onPick(x)} title={`${clock12(x.time)} · ${x.title}`} aria-label={`${clock12(x.time)}: ${x.title}`}
            className={`absolute grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-white text-[17px] leading-none shadow-md ring-2 transition hover:scale-110 ${x.source === "plan" ? "ring-violet-200" : "ring-emerald-300"} ${past ? "saturate-50" : ""}`}
            style={{ left, bottom }}>{x.emoji}</button>
        </div>; })}
    </div>
    <div className="mt-2 flex gap-4 text-[11px] font-semibold text-violet-100"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-white" />AI Reminders</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />Check-ins</span></div>
  </div>;
}

function Group({ icon, tint, title, detail, on, canToggle, onToggle, children, testid }: { icon: ReactNode; tint: string; title: string; detail: string; on: boolean; canToggle: boolean; onToggle: (on: boolean) => void; children: ReactNode; testid: string }) {
  return <section className="mt-5 first-of-type:mt-0" data-testid={testid}>
    <div className="mb-2 flex items-center gap-3">
      <span className={`shrink-0 rounded-xl p-2 ${tint}`}>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-black text-slate-900">{title}</span><span className="block text-xs text-slate-500">{detail}</span></span>
      {canToggle && <Toggle on={on} label={`${title} notifications`} onChange={onToggle} />}
    </div>
    <div className={on || !canToggle ? "" : "opacity-50"}>{children}</div>
  </section>;
}

/** One smart notification: its time, its days (AI Reminders), why it helps, and a switch. */
function Item({ x, lit, groupOn, onEdit }: { x: SmartItem; lit: boolean; groupOn: boolean; onEdit: (e: SmartEdit) => void }) {
  const switchedOn = x.own;
  // Title, reason and switch on top; the time and (for AI Reminders) the days on their own line, so nothing is squeezed on a phone.
  return <li id={`smart-${x.source}-${x.id}`} className={`py-3 transition ${lit ? "rounded-2xl bg-amber-50 px-2" : ""}`} data-testid={`smart-item-${x.id}`}>
    <div className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-lg">{x.emoji}</span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className={`block text-sm font-bold ${switchedOn && groupOn ? "text-slate-800" : "text-slate-400"}`}>{x.title}</span>
        {x.why && <span className="line-clamp-2 block text-xs leading-5 text-slate-500">{x.why}</span>}
      </span>
      <Toggle on={switchedOn} label={x.title} onChange={(on) => onEdit({ kind: "item-on", source: x.source, id: x.id, on })} />
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 pl-12">
      <TimeChip value={x.time} label={`Time for ${x.title}`} dim={!(switchedOn && groupOn)} onChange={(time) => onEdit({ kind: "time", source: x.source, id: x.id, time })} />
      {x.source === "plan" && <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Days for ${x.title}`}>
        {DAY_LETTERS.map((d, i) => { const on = x.days.includes(i);
          return <button key={i} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]} onClick={() => onEdit({ kind: "days", id: x.id, days: on ? x.days.filter((n) => n !== i) : [...x.days, i] })}
            className={`h-7 w-7 rounded-full text-[11px] font-black transition ${on ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-400"}`}>{d}</button>; })}
      </div>}
      {x.clash && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"><TriangleAlert size={12} />During {x.clash}</span>}
    </div>
  </li>;
}
