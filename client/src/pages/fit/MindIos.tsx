// Breathing & Meditation, layout C (the owner's pick on the canvas of 5 layouts per plugin, Dec 31, 2026): courses and
// breathing as big calm cards you tap to start; the round button starts a silent timer. Sessions play on the
// Apple-style player (FitSession.tsx, ios). Courses, reminder and history are Health & Fitness's (data.mind, workouts).
import { useState } from "react";
import { Bell, Leaf, Moon, Sparkles, Sun, Timer, Wind, Target } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { SESSION_BY_ID, sessionMins, type Session } from "@shared/fitSessions";
import { COURSES, courseFirst, mindCourseNext, pickNow, silentSit, type Course } from "@shared/meditatePlus";
import { IosBars, IosButton, IosCard, IosChips, IosGroup, IosHeader, IosPage, IosRow, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import { SessionPlayer } from "./FitSession";
import { CounterCard, CounterScreen } from "./FitMindExtras";
import { scheduleMindReminder } from "./FitYogaPlus";
import { logSession } from "./FitTrain";
import { haptic } from "./fitUi";
import type { Update } from "./fitStore";

export const MIND_ACCENT = { day: "#0F6E7A", night: "#40C8E0", onNight: "#000000" };
const COURSE_LOOK: Record<string, { color: string; Icon: typeof Sun }> = { calm7: { color: "#2E7DA8", Icon: Sun }, sleep5: { color: "#4C46B8", Icon: Moon }, focus5: { color: "#2F8F6B", Icon: Target } };
const BREATHS = [["med-box", "#1F8EA3", Wind, "anytime"], ["med-478", "#5B4FC4", Moon, "before sleep"], ["med-sigh", "#2F8F6B", Leaf, "when it's a lot"], ["med-coherent", "#2E7DA8", Sparkles, "to steady your heart"]] as const;
type Tab = "today" | "courses" | "breathe";

export function MindIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  const [tab, setTab] = useState<Tab>("today");
  const [playing, setPlaying] = useState<{ s: Session; course?: { id: string; day: number } } | null>(null);
  const [timer, setTimer] = useState(false);
  const [mins, setMins] = useState("10");
  const [counter, setCounter] = useState(false);
  const plan = data.mind;
  const today = dayKey();
  const mine = data.workouts.filter((w) => w.programId === "session-meditation");
  const daysSet = new Set(mine.map((w) => dayKey(new Date(w.date))));
  let streak = 0; { const d = new Date(); if (!daysSet.has(dayKey(d))) d.setDate(d.getDate() - 1); while (daysSet.has(dayKey(d)) && streak < 366) { streak++; d.setDate(d.getDate() - 1); } }
  const h = new Date().getHours();
  const hello = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const first = courseFirst(plan);
  const others = COURSES.filter((c) => c.id !== first.id);
  const now = pickNow(h, today);
  const remind = plan?.remind ?? { on: false, time: "21:00" };
  const setRemind = (r: { on: boolean; time: string }) => { update((d) => ({ ...d, mind: { courses: d.mind?.courses ?? {}, ...(d.mind ?? {}), remind: r } })); void scheduleMindReminder(r); if (r.on && !remind.on) say("You'll get a reminder each day."); };
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = dayKey(d); return { l: d.toLocaleDateString(undefined, { weekday: "narrow" }), m: Math.round(mine.filter((w) => dayKey(new Date(w.date)) === k).reduce((n, w) => n + w.secs, 0) / 60) }; });
  const playCourse = (c: Course) => { const p = mindCourseNext(plan, c); const s = SESSION_BY_ID.get(c.days[p.next - 1]); if (s) { haptic("medium"); setPlaying({ s, course: { id: c.id, day: p.next } }); } };
  const finish = (x: Session, secs: number, course?: { id: string; day: number }) => {
    if (course && secs >= 60) update((d) => ({ ...d, mind: { ...(d.mind ?? { courses: {} }), courses: { ...(d.mind?.courses ?? {}), [course.id]: [...new Set([...(d.mind?.courses?.[course.id] ?? []), course.day])] } } }));
    logSession(update, x, secs); setPlaying(null); haptic("success"); say("Saved to your history.");
  };

  const card = (key: string, color: string, Icon: typeof Sun, title: string, sub: string, onClick: () => void, wide = false, testId?: string) =>
    <button key={key} type="button" onClick={onClick} className={`mind-card ${wide ? "is-wide" : ""}`} style={{ background: color }} data-testid={testId}>
      <Icon size={28} strokeWidth={1.7} /><span><span className="mind-card-title">{title}</span><span className="mind-card-sub">{sub}</span></span></button>;
  const courseCard = (c: Course, wide: boolean) => { const p = mindCourseNext(plan, c); const s = SESSION_BY_ID.get(c.days[p.next - 1]); const look = COURSE_LOOK[c.id] ?? { color: "#2E7DA8", Icon: Sun };
    return card(c.id, look.color, look.Icon, c.name, p.finished ? "Finished · go again" : p.done ? `Day ${p.next} of ${c.days.length}${s ? ` · ${sessionMins(s)} min` : ""}` : `${c.days.length} days`, () => playCourse(c), wide, `mind-course-${c.id}`); };

  return <IosPage accent={MIND_ACCENT} testId="mind">
    <IosTabs value={tab} onChange={setTab} label="Breathing & Meditation pages" tabs={[{ id: "today", label: "Today", testId: "mind-tab-today" }, { id: "courses", label: "Courses", testId: "mind-tab-courses" }, { id: "breathe", label: "Breathe", testId: "mind-tab-breathe" }]} />
    <div style={{ padding: "14px 16px 0" }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>Breathing &amp; Meditation</h1>
      <p style={{ fontSize: 15, color: "var(--sec)" }}>{hello}.{streak > 1 ? ` ${streak}-day streak.` : streak === 1 ? " One day so far." : ""}</p>
    </div>

    {tab === "today" && <div data-testid="mind-today">
      <div className="mind-grid">
        {courseCard(first, true)}
        {others.slice(0, 2).map((c) => courseCard(c, false))}
        {card("now", "#1F8EA3", Wind, now.name, `${sessionMins(now)} min · right now`, () => { haptic("medium"); setPlaying({ s: now }); }, true, "mind-now")}
      </div>
      <div className="ios-stack" style={{ paddingTop: 14 }}><IosCard testId="mind-week">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}><span style={{ fontSize: 17, fontWeight: 600 }}>This week</span><span style={{ fontSize: 15, color: "var(--sec)" }}>{week.reduce((t, d) => t + d.m, 0)} min</span></div>
        <IosBars values={week.map((d) => d.m)} labels={week.map((d) => d.l)} hi={6} height={70} label="Minutes a day this week" />
      </IosCard></div>
      <IosGroup style={{ marginTop: 14 }}>
        <IosRow lead={<IosTile color="#FF3B30"><Bell size={16} /></IosTile>} title="Daily Reminder" sub={remind.on ? `Every day at ${new Date(`2026-01-01T${remind.time}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "A nudge at the time you pick"}
          end={<IosSwitch on={remind.on} onChange={(v) => setRemind({ on: v, time: remind.time })} label="Daily reminder" testId="mind-remind" />} />
        {remind.on && <div className="ios-row"><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1 }}>Time</span><input type="time" value={remind.time} onChange={(e) => e.target.value && setRemind({ on: true, time: e.target.value })} aria-label="Reminder time" style={{ height: 34, borderRadius: 8, background: "var(--fill)", border: 0, padding: "0 10px", fontSize: 17 }} /></span></div>}
      </IosGroup>
    </div>}

    {tab === "courses" && <div data-testid="mind-courses">
      <div className="mind-grid">{COURSES.map((c) => courseCard(c, true))}</div>
      {COURSES.map((c) => { const p = mindCourseNext(plan, c); const done = new Set(plan?.courses[c.id] ?? []);
        return <div key={c.id}><IosHeader>{`${c.name} · ${p.done} of ${c.days.length}`}</IosHeader><IosGroup>{c.days.map((id, i) => { const s = SESSION_BY_ID.get(id); return s ? <IosRow key={i} onClick={() => { haptic("medium"); setPlaying({ s, course: { id: c.id, day: i + 1 } }); }}
          lead={<span style={{ width: 28, height: 28, borderRadius: 14, display: "grid", placeItems: "center", fontSize: 13, fontWeight: 600, background: done.has(i + 1) ? "var(--a)" : "var(--fill)", color: done.has(i + 1) ? "var(--ona)" : "var(--sec)" }}>{i + 1}</span>}
          title={s.name} sub={`${sessionMins(s)} min${i + 1 === p.next && !p.finished ? " · next" : ""}`} /> : null; })}</IosGroup></div>; })}
    </div>}

    {tab === "breathe" && <div data-testid="mind-breathe">
      <div className="mind-grid">{BREATHS.map(([id, color, Icon, when], i) => { const s = SESSION_BY_ID.get(id); return s ? card(id, color, Icon, s.name, `${sessionMins(s)} min · ${when}`, () => { haptic("medium"); setPlaying({ s }); }, i === 0 || (i === BREATHS.length - 1 && (BREATHS.length - 1) % 2 === 1), `mind-breath-${id}`) : null; })}</div>
      <div className="ios-stack" style={{ paddingTop: 14 }}><CounterCard kind="mind" onOpen={() => setCounter(true)} /></div>
    </div>}

    <button type="button" className="ios-fab" onClick={() => setTimer(true)} aria-label="Silent timer" data-testid="mind-timer"><Timer size={24} /></button>
    {timer && <div className="mind-timer-sheet" role="dialog" aria-label="Silent timer" onClick={() => setTimer(false)}>
      <div className="ios-card" style={{ width: "100%", maxWidth: 420, borderRadius: "20px 20px 0 0", padding: "18px 16px calc(env(safe-area-inset-bottom) + 18px)", background: "var(--sheet)" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Silent timer</div>
        <div style={{ fontSize: 15, color: "var(--sec)", margin: "2px 0 12px" }}>No voice. A bell when it's time.</div>
        <IosChips value={mins} onChange={setMins} label="How long" options={[["3", "3 min"], ["5", "5 min"], ["10", "10 min"], ["15", "15 min"], ["20", "20 min"], ["30", "30 min"]]} />
        <div style={{ marginTop: 14 }}><IosButton onClick={() => { setTimer(false); setPlaying({ s: silentSit(Number(mins)) }); }} testId="mind-timer-start">Start</IosButton></div>
      </div>
    </div>}
    {playing && <SessionPlayer session={playing.s} ios={{ accent: MIND_ACCENT, title: "Breathing & Meditation" }} onClose={() => setPlaying(null)} onDone={(secs) => finish(playing.s, secs, playing.course)} />}
    {counter && <CounterScreen kind="mind" update={update} say={say} onClose={() => setCounter(false)} />}
    <style>{`.ios .mind-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px 16px 0}.ios .mind-card{display:flex;flex-direction:column;justify-content:space-between;gap:28px;min-height:168px;padding:18px;border-radius:20px;color:#fff;text-align:left}.ios .mind-card.is-wide{grid-column:1/-1;min-height:168px}.ios .mind-card-title{display:block;font-size:22px;font-weight:700;line-height:1.15}.ios .mind-card-sub{display:block;font-size:15px;opacity:.85;margin-top:2px}.mind-timer-sheet{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.35);display:flex;align-items:flex-end;justify-content:center}`}</style>
  </IosPage>;
}
