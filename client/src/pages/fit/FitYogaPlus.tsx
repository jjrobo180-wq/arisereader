// Yoga's Build a flow, 30-day challenge and daily reminder (shared/yogaPlus.ts, Dec 31, 2026).
import { useState } from "react";
import { Bell, Flower2, Sparkles, Trophy } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { SESSION_BY_ID, type Session } from "@shared/fitSessions";
import { YOGA_FOCUS, YOGA_LENGTHS, buildFlow, builtMinutes, challengeDay, type YogaFocus } from "@shared/yogaPlus";
import { COURSES, mindCourseNext } from "@shared/meditatePlus";
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import type { Update } from "./fitStore";
import { Btn, C, Card, Chips, Sheet } from "./fitUi";

const LEVELS: Session["level"][] = ["Beginner", "Intermediate", "Advanced"];
const YOGA_NOTIFY_ID = 960_001;

export async function scheduleYogaReminder(r: { on: boolean; time: string } | undefined) {
  if (!isNativeApp()) return;
  const call = (m: string, o?: unknown) => nativeCall(/localnotif/i, "LocalNotifications", m, o).catch(() => {});
  await call("cancel", { notifications: [{ id: YOGA_NOTIFY_ID }] });
  if (!r?.on) return;
  const [hour, minute] = r.time.split(":").map(Number);
  await call("schedule", { notifications: [{ id: YOGA_NOTIFY_ID, title: "Time for yoga", body: "Even ten minutes on the mat helps. Your flow is ready.", schedule: { on: { hour, minute }, allowWhileIdle: true }, extra: { url: "/#/lifehub?go=cooked&page=yoga" } }] });
}

export function YogaExtras({ data, update, say, doneDays, onPlay }: { data: FitData; update: Update; say: (m: string) => void; doneDays: Set<string>; onPlay: (s: Session) => void }) {
  const [building, setBuilding] = useState(false);
  const today = dayKey();
  const plan = data.yoga;
  const ch = challengeDay(plan, doneDays, today);
  const remind = plan?.remind ?? { on: false, time: "07:00" };
  const setPlan = (patch: Partial<NonNullable<FitData["yoga"]>>) => update((d) => ({ ...d, yoga: { favs: d.yoga?.favs ?? [], ...(d.yoga ?? {}), ...patch } }));
  const flow = ch ? SESSION_BY_ID.get(ch.flow) : undefined;
  return <div className="mt-3 space-y-2">
    <Card onClick={() => setBuilding(true)} className="flex items-center gap-3 !p-4" testId="fit-yoga-build">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px]" style={{ background: C.card2 }}><Sparkles className="h-5 w-5" style={{ color: C.lime }} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">Build a flow</span><span className="block text-[13px]" style={{ color: C.dim }}>Pick how long, a focus and a level</span></span>
    </Card>
    {ch ? <Card className="!p-4" testId="fit-yoga-challenge">
      <div className="flex items-center gap-3"><Trophy className="h-5 w-5 shrink-0" style={{ color: C.lime }} />
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{ch.finished ? "30 days done" : `30-day challenge · day ${ch.day}`}</span><span className="block text-[13px]" style={{ color: C.dim }}>{ch.done} of 30 days{flow && !ch.finished ? ` · today: ${flow.name}` : ""}</span></span></div>
      <div className="mt-3 grid grid-cols-10 gap-1" aria-label={`${ch.done} of 30 days done`}>{Array.from({ length: 30 }, (_, i) => <span key={i} className="h-2 rounded-full" style={{ background: i < ch.done ? C.lime : C.track }} />)}</div>
      <div className="mt-3 flex gap-2">{flow && !ch.finished && !doneDays.has(today) && <Btn className="flex-1" onClick={() => onPlay(flow)} testId="fit-yoga-challenge-start">Start day {ch.day}</Btn>}
        <Btn kind="soft" onClick={() => { setPlan({ challenge: undefined }); say("Challenge stopped."); }}>{ch.finished ? "Done" : "Stop"}</Btn></div>
    </Card> : <Card onClick={() => { setPlan({ challenge: { start: today } }); say("Day 1 starts today. One flow a day for 30 days."); }} className="flex items-center gap-3 !p-4" testId="fit-yoga-challenge-join">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px]" style={{ background: C.card2 }}><Trophy className="h-5 w-5" style={{ color: C.lime }} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">30-day yoga challenge</span><span className="block text-[13px]" style={{ color: C.dim }}>One flow a day, gentle first and stronger as you go</span></span>
    </Card>}
    <Card className="!p-3" testId="fit-yoga-remind">
      <div className="flex items-center gap-3"><Bell className="h-5 w-5 shrink-0" style={{ color: remind.on ? C.lime : C.dim }} />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Daily yoga reminder</span><span className="block text-[12.5px]" style={{ color: C.dim }}>{remind.on ? `Every day at ${new Date(`2026-01-01T${remind.time}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "A nudge at the time you pick"}</span></span>
        {remind.on && <input type="time" value={remind.time} onChange={(e) => { if (!e.target.value) return; const r = { on: true, time: e.target.value }; setPlan({ remind: r }); void scheduleYogaReminder(r); }} aria-label="Reminder time" className="h-9 rounded-[10px] px-2 text-[14px]" style={{ background: C.card2, color: C.text }} />}
        <Btn kind="soft" className="!min-h-9 !px-3 !text-[13px]" onClick={() => { const r = { on: !remind.on, time: remind.time }; setPlan({ remind: r }); void scheduleYogaReminder(r); }} testId="fit-yoga-remind-on">{remind.on ? "Off" : "Turn on"}</Btn>
      </div>
    </Card>
    {building && <BuildFlow onClose={() => setBuilding(false)} onPlay={(s) => { setBuilding(false); onPlay(s); }} />}
  </div>;
}

function BuildFlow({ onClose, onPlay }: { onClose: () => void; onPlay: (s: Session) => void }) {
  const [minutes, setMinutes] = useState<number>(20);
  const [focus, setFocus] = useState<YogaFocus>("all");
  const [level, setLevel] = useState<Session["level"]>("Beginner");
  const flow = buildFlow({ minutes, focus, level, date: dayKey() });
  return <Sheet title="Build a flow" onClose={onClose} testId="fit-yoga-builder">
    <div className="space-y-4">
      <div><p className="mb-1.5 text-[13px] font-semibold" style={{ color: C.dim }}>How long</p><Chips label="How long" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} items={YOGA_LENGTHS.map((m) => ({ id: String(m), label: `${m} min` }))} /></div>
      <div><p className="mb-1.5 text-[13px] font-semibold" style={{ color: C.dim }}>Focus</p><Chips label="Focus" value={focus} onChange={setFocus} items={YOGA_FOCUS.map((f) => ({ id: f.id, label: f.label }))} /></div>
      <div><p className="mb-1.5 text-[13px] font-semibold" style={{ color: C.dim }}>Level</p><Chips label="Level" value={level} onChange={setLevel} items={LEVELS.map((l) => ({ id: l, label: l }))} /></div>
      <Card className="!p-3"><div className="flex items-center gap-2"><Flower2 className="h-5 w-5" style={{ color: C.lime }} /><span className="text-[16px] font-semibold">{flow.name} · {builtMinutes(flow)} min</span></div>
        <p className="mt-1 text-[13px] leading-relaxed" style={{ color: C.dim }}>{flow.phases.map((p) => p.name).join(" · ")}</p></Card>
      <Btn className="w-full" onClick={() => onPlay(flow)} testId="fit-yoga-build-start">Start this flow</Btn>
    </div>
  </Sheet>;
}

// ─── Breathing & Meditation: courses, progress and a daily reminder (shared/meditatePlus.ts, Dec 31, 2026) ───
const MIND_NOTIFY_ID = 970_101;
export async function scheduleMindReminder(r: { on: boolean; time: string } | undefined) {
  if (!isNativeApp()) return;
  const call = (m: string, o?: unknown) => nativeCall(/localnotif/i, "LocalNotifications", m, o).catch(() => {});
  await call("cancel", { notifications: [{ id: MIND_NOTIFY_ID }] });
  if (!r?.on) return;
  const [hour, minute] = r.time.split(":").map(Number);
  await call("schedule", { notifications: [{ id: MIND_NOTIFY_ID, title: "A few minutes of calm", body: "Your meditation is ready when you are.", schedule: { on: { hour, minute }, allowWhileIdle: true }, extra: { url: "/#/lifehub?go=cooked&page=mind" } }] });
}

export function MindExtras({ data, update, say, onPlay }: { data: FitData; update: Update; say: (m: string) => void; onPlay: (s: Session, course?: { id: string; day: number }) => void }) {
  const plan = data.mind;
  const remind = plan?.remind ?? { on: false, time: "21:00" };
  const setPlan = (patch: Partial<NonNullable<FitData["mind"]>>) => update((d) => ({ ...d, mind: { courses: d.mind?.courses ?? {}, ...(d.mind ?? {}), ...patch } }));
  // Minutes a day for two weeks, from the sessions saved.
  const mine = data.workouts.filter((w) => w.programId === "session-meditation");
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); const k = dayKey(d); return { k, label: d.toLocaleDateString(undefined, { weekday: "narrow" }), min: Math.round(mine.filter((w) => dayKey(new Date(w.date)) === k).reduce((n, w) => n + w.secs, 0) / 60) }; });
  const top = Math.max(10, ...days.map((d) => d.min));
  return <div className="mt-3 space-y-2">
    <p className="px-1 pt-2 text-[13px] font-semibold uppercase tracking-[.08em]" style={{ color: C.dim }}>Courses</p>
    {COURSES.map((c) => { const pr = mindCourseNext(plan, c); const s = SESSION_BY_ID.get(c.days[pr.next - 1]);
      return <Card key={c.id} onClick={() => s && onPlay(s, { id: c.id, day: pr.next })} className="!p-4" testId={`fit-mind-course-${c.id}`}>
        <div className="flex items-center gap-3"><span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{c.name}</span>
          <span className="block text-[13px]" style={{ color: C.dim }}>{pr.finished ? "Finished. Tap to go again." : `Day ${pr.next} of ${c.days.length}${s ? `: ${s.name}` : ""}`}</span></span>
          <span className="text-[13px] font-semibold tabular-nums" style={{ color: C.dim }}>{pr.done}/{c.days.length}</span></div>
        <div className="mt-2 flex gap-1">{c.days.map((_, i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: (plan?.courses[c.id] ?? []).includes(i + 1) ? C.lime : C.track }} />)}</div>
      </Card>; })}
    <Card className="!p-4" testId="fit-mind-progress"><p className="text-[13px] font-semibold" style={{ color: C.dim }}>Minutes a day, two weeks</p>
      {days.every((d) => !d.min) ? <p className="mt-1 text-[14px]" style={{ color: C.dim }}>Finish a session and your minutes show here, day by day.</p> : <>
      <div className="mt-2 flex h-20 items-end gap-1" role="img" aria-label={`Minutes a day: ${days.map((d) => d.min).join(", ")}`}>{days.map((d) => <span key={d.k} className="flex-1 rounded-t-[3px]" style={{ height: `${Math.max(4, (d.min / top) * 100)}%`, background: d.min ? C.lime : C.track }} />)}</div>
      <div className="mt-1 flex gap-1">{days.map((d) => <span key={d.k} className="flex-1 text-center text-[10px]" style={{ color: C.dim }}>{d.label}</span>)}</div></>}
    </Card>
    <Card className="!p-3" testId="fit-mind-remind">
      <div className="flex items-center gap-3"><Bell className="h-5 w-5 shrink-0" style={{ color: remind.on ? C.lime : C.dim }} />
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Daily reminder</span><span className="block text-[12.5px]" style={{ color: C.dim }}>{remind.on ? `Every day at ${new Date(`2026-01-01T${remind.time}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "A nudge at the time you pick"}</span></span>
        {remind.on && <input type="time" value={remind.time} onChange={(e) => { if (!e.target.value) return; const r = { on: true, time: e.target.value }; setPlan({ remind: r }); void scheduleMindReminder(r); }} aria-label="Reminder time" className="h-9 rounded-[10px] px-2 text-[14px]" style={{ background: C.card2, color: C.text }} />}
        <Btn kind="soft" className="!min-h-9 !px-3 !text-[13px]" onClick={() => { const r = { on: !remind.on, time: remind.time }; setPlan({ remind: r }); void scheduleMindReminder(r); if (r.on) say("You'll get a reminder each day."); }} testId="fit-mind-remind-on">{remind.on ? "Off" : "Turn on"}</Btn>
      </div>
    </Card>
  </div>;
}
