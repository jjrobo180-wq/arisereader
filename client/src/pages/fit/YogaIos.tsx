// Yoga, the owner's pick on the canvas of 5 layouts per plugin (Dec 31, 2026): "D as home page and C as menu". It
// opens on D's focus: today's flow with its pose big and a Start button, the poses waiting in the sheet; a session
// plays on the same layout (FitSession.tsx, ios). C's grid of flow cards, browsed by time of day, is the Flows tab.
// Built on the shared iOS kit; the flows, challenge, builder and reminder are shared/yogaPlus.ts and
// shared/fitSessions.ts, and the history is Health & Fitness's (data.workouts).
import { useMemo, useState } from "react";
import { Bell, Flame, Moon, PersonStanding, Play, Plus, Sparkles, Star, Sunrise, Trophy, Wind } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { sessionMins, sessionsIn, SESSION_BY_ID, type Session } from "@shared/fitSessions";
import { YOGA_FOCUS, YOGA_LENGTHS, YOGA_SHELVES, buildFlow, builtMinutes, challengeDay, yogaToday, type YogaFocus, type YogaShelf } from "@shared/yogaPlus";
import { IosBars, IosButton, IosCard, IosChips, IosEmpty, IosFloat, IosGroup, IosHeader, IosHero, IosNav, IosCircle, IosPage, IosPill, IosRow, IosSheet, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import { SessionPlayer } from "./FitSession";
import { scheduleYogaReminder } from "./FitYogaPlus";
import { logSession } from "./FitTrain";
import { fmtDur, haptic } from "./fitUi";
import type { Update } from "./fitStore";

export const YOGA_ACCENT = { day: "#7E3FC2", night: "#BF5AF2" };
type Tab = "today" | "flows" | "progress";
type Shelf = "all" | YogaShelf;
const CARD_COLORS = ["#8E5BD9", "#3A7BD5", "#E07A5F", "#2A9D74", "#C2185B", "#5C6BC0", "#00897B", "#F4A300", "#6D4C41"];
const flowIcon = (id: string) => (id === "yoga-bedtime" ? Moon : id === "yoga-morning" ? Sunrise : id === "yoga-power" || id === "yoga-core" ? Flame : id === "yoga-back" || id === "yoga-flex" ? Wind : PersonStanding);
const poses = (s: Session) => s.phases.filter((p) => p.kind === "pose").length;

export function YogaIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  const list = useMemo(() => sessionsIn("yoga"), []);
  const [tab, setTab] = useState<Tab>("today");
  const [shelf, setShelf] = useState<Shelf>("all");
  const [playing, setPlaying] = useState<Session | null>(null);
  const [building, setBuilding] = useState(false);
  const [b, setB] = useState<{ minutes: number; focus: YogaFocus; level: Session["level"] }>({ minutes: 20, focus: "all", level: "Beginner" });
  const today = dayKey();
  const mine = data.workouts.filter((w) => w.programId === "session-yoga");
  const days = new Set(mine.map((w) => dayKey(new Date(w.date))));
  const plan = data.yoga;
  const ch = challengeDay(plan, days, today);
  const favs = plan?.favs ?? [];
  const now = yogaToday(list, ch && !ch.finished && !days.has(today) ? ch.flow : undefined, new Date().getHours(), favs);
  const doneToday = days.has(today);
  const remind = plan?.remind ?? { on: false, time: "07:00" };
  const setPlan = (patch: Partial<NonNullable<FitData["yoga"]>>) => update((d) => ({ ...d, yoga: { favs: d.yoga?.favs ?? [], ...(d.yoga ?? {}), ...patch } }));
  const setRemind = (r: { on: boolean; time: string }) => { setPlan({ remind: r }); void scheduleYogaReminder(r); if (r.on && !remind.on) say(`You'll get a reminder every day at ${timeWords(r.time)}.`); };
  const toggleFav = (id: string) => setPlan({ favs: favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id] });
  const play = (s: Session) => { haptic("medium"); setPlaying(s); };
  const built = buildFlow({ ...b, date: today });

  // Progress: this week's minutes by day, sessions, the streak.
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const k = dayKey(d); return { k, l: d.toLocaleDateString(undefined, { weekday: "narrow" }), m: Math.round(mine.filter((w) => dayKey(new Date(w.date)) === k).reduce((t, w) => t + w.secs, 0) / 60) }; });
  const weekMins = week.reduce((t, d) => t + d.m, 0);
  let streak = 0; { const d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); while (days.has(dayKey(d)) && streak < 366) { streak++; d.setDate(d.getDate() - 1); } }
  const shown = shelf === "all" ? [...list].sort((x, y) => Number(favs.includes(y.id)) - Number(favs.includes(x.id))) : list.filter((x) => YOGA_SHELVES[shelf].includes(x.id));

  const builder = <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard testId="yoga-builder">
    <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 10 }}>Build a flow</div>
    <div style={{ fontSize: 13, color: "var(--sec)", margin: "0 0 6px" }}>How long</div>
    <IosChips value={String(b.minutes)} onChange={(v) => setB({ ...b, minutes: Number(v) })} label="How long" options={YOGA_LENGTHS.map((m) => [String(m), `${m} min`] as [string, string])} />
    <div style={{ fontSize: 13, color: "var(--sec)", margin: "12px 0 6px" }}>Focus</div>
    <IosChips value={b.focus} onChange={(v) => setB({ ...b, focus: v })} label="Focus" options={YOGA_FOCUS.map((f) => [f.id, f.label] as [YogaFocus, string])} />
    <div style={{ fontSize: 13, color: "var(--sec)", margin: "12px 0 6px" }}>Level</div>
    <IosChips value={b.level} onChange={(v) => setB({ ...b, level: v })} label="Level" options={(["Beginner", "Intermediate", "Advanced"] as const).map((l) => [l, l] as [Session["level"], string])} />
    <div style={{ fontSize: 15, margin: "14px 0 4px", fontWeight: 600 }}>{built.name} · {builtMinutes(built)} min · {poses(built)} poses</div>
    <div style={{ fontSize: 13, color: "var(--sec)", lineHeight: 1.4 }}>{built.phases.map((p) => p.name).join(" · ")}</div>
    <div style={{ display: "flex", gap: 10, marginTop: 14 }}><IosButton kind="gray" onClick={() => setBuilding(false)}>Cancel</IosButton><IosButton onClick={() => { setBuilding(false); play(built); }} testId="yoga-build-start">Start</IosButton></div>
  </IosCard></div>;

  return <IosPage accent={YOGA_ACCENT} testId="yoga">
    <IosHero height={452}>
      <IosNav title="Yoga" right={<IosCircle label="Daily reminder" onClick={() => setTab("today")} testId="yoga-bell"><Bell size={18} fill={remind.on ? "currentColor" : "none"} /></IosCircle>} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "6px 24px 0" }}>
        <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: ".3px", color: "var(--a)" }} data-testid="yoga-kicker">{ch && !ch.finished && !doneToday ? `30-DAY CHALLENGE · DAY ${ch.day}` : doneToday ? "DONE TODAY · ANOTHER?" : new Date().getHours() < 11 ? "THIS MORNING" : new Date().getHours() >= 20 ? "TONIGHT" : "RIGHT NOW"}</div>
        <div style={{ width: 190, height: 190, borderRadius: "50%", background: "var(--atint)", display: "grid", placeItems: "center", margin: "16px 0 12px" }}>{(() => { const I = flowIcon(now.id); return <I size={90} strokeWidth={1.6} color="var(--a)" />; })()}</div>
        <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }} data-testid="yoga-today">{now.name}</div>
        <div style={{ fontSize: 15, color: "var(--sec)", marginTop: 4 }}>{sessionMins(now)} min · {poses(now)} poses · {now.level}</div>
        <div style={{ marginTop: 14 }}><IosPill kind="fill" onClick={() => play(now)} testId="yoga-start"><span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "0 10px", fontSize: 17 }}><Play size={16} fill="currentColor" />Start</span></IosPill></div>
      </div>
    </IosHero>

    <IosSheet testId="yoga-sheet">
      <IosTabs value={tab} onChange={setTab} label="Yoga pages" tabs={[{ id: "today", label: "Today", testId: "yoga-tab-today" }, { id: "flows", label: "Flows", testId: "yoga-tab-flows" }, { id: "progress", label: "Progress", testId: "yoga-tab-progress" }]} />

      {tab === "today" && <div data-testid="yoga-today-tab">
        <div style={{ padding: "14px 20px 0" }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Up next</div>
          {now.phases.slice(0, 6).map((p, j) => <div key={j} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: ".5px solid var(--sep)" }}>
            <span style={{ width: 22, textAlign: "center", fontSize: 13, color: "var(--sec)", fontVariantNumeric: "tabular-nums" }}>{j + 1}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 17 }}>{p.name}</span><span style={{ fontSize: 15, color: "var(--sec)", fontVariantNumeric: "tabular-nums" }}>{fmtDur(p.secs)}</span></div>)}
          {now.phases.length > 6 && <div style={{ fontSize: 15, color: "var(--sec)", padding: "10px 0 0 34px" }}>and {now.phases.length - 6} more</div>}
        </div>
        <IosHeader>Plan</IosHeader>
        <IosGroup>
          {ch ? <IosRow testId="yoga-challenge" lead={<IosTile color="#FF9500"><Trophy size={16} /></IosTile>} title={ch.finished ? "30 days done" : `30-day challenge · day ${ch.day}`}
            sub={`${ch.done} of 30 days${ch.finished ? "" : ` · today: ${SESSION_BY_ID.get(ch.flow)?.name ?? ""}`}`} end={<button type="button" className="ios-pill" onClick={() => { setPlan({ challenge: undefined }); say("Challenge stopped."); }}>{ch.finished ? "Done" : "Stop"}</button>} />
            : <IosRow testId="yoga-challenge-join" onClick={() => { setPlan({ challenge: { start: today } }); say("Day 1 starts today. One flow a day for 30 days."); }} lead={<IosTile color="#FF9500"><Trophy size={16} /></IosTile>} title="30-Day Challenge" sub="One flow a day, gentle first and stronger as you go" />}
          <IosRow testId="yoga-build" onClick={() => setBuilding((v) => !v)} lead={<IosTile color="var(--a)"><Sparkles size={16} /></IosTile>} title="Build a Flow" sub="Pick how long, a focus and a level" />
          <IosRow testId="yoga-remind" lead={<IosTile color="#FF3B30"><Bell size={16} /></IosTile>} title="Daily Reminder" sub={remind.on ? `Every day at ${timeWords(remind.time)}` : "A nudge at the time you pick"}
            end={<IosSwitch on={remind.on} onChange={(v) => setRemind({ on: v, time: remind.time })} label="Daily yoga reminder" testId="yoga-remind-on" />} />
          {remind.on && <div className="ios-row"><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1 }}>Time</span>
            <input type="time" value={remind.time} onChange={(e) => e.target.value && setRemind({ on: true, time: e.target.value })} aria-label="Reminder time" style={{ height: 34, borderRadius: 8, background: "var(--fill)", border: 0, padding: "0 10px", fontSize: 17 }} /></span></div>}
        </IosGroup>
        {building && builder}
      </div>}

      {tab === "flows" && <div data-testid="yoga-flows">
        <div style={{ padding: "14px 16px 0" }}>
          <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15 }}>Yoga</div>
          <div style={{ fontSize: 15, color: "var(--sec)" }}>Flows for every part of the day</div>
        </div>
        <div style={{ padding: "12px 0 0" }}><IosChips value={shelf} onChange={setShelf} label="Flows by time of day" options={[["all", "All"], ["morning", "Morning"], ["stretch", "Stretch"], ["strength", "Strength"], ["sleep", "Sleep"]]} /></div>
        {building && builder}
        <div className="yoga-grid">{shown.map((x) => { const I = flowIcon(x.id); const color = CARD_COLORS[list.indexOf(x) % CARD_COLORS.length];
          return <div key={x.id} className="yoga-card" data-testid="yoga-flow">
            <button type="button" onClick={() => play(x)} style={{ display: "block", width: "100%", textAlign: "left" }} aria-label={`Start ${x.name}`}>
              <span className="yoga-card-art" style={{ background: color }}><I size={56} strokeWidth={1.6} color="#fff" /></span>
              <span style={{ display: "block", padding: "10px 12px 12px" }}><span style={{ display: "block", fontSize: 17, fontWeight: 600, lineHeight: 1.2 }}>{x.name}</span><span style={{ display: "block", fontSize: 13, color: "var(--sec)", marginTop: 2 }}>{sessionMins(x)} min · {x.level}{days.has(today) && mine.some((w) => w.dayId === x.id && dayKey(new Date(w.date)) === today) ? " · done today" : ""}</span></span>
            </button>
            <button type="button" className="yoga-fav" onClick={() => toggleFav(x.id)} aria-pressed={favs.includes(x.id)} aria-label={favs.includes(x.id) ? `Take ${x.name} out of favorites` : `Add ${x.name} to favorites`} data-testid="yoga-fav"><Star size={18} fill={favs.includes(x.id) ? "currentColor" : "none"} /></button>
          </div>; })}</div>
        {!building && <IosFloat onClick={() => setBuilding(true)} testId="yoga-build-float"><Plus size={18} />Build a Flow</IosFloat>}
      </div>}

      {tab === "progress" && <div data-testid="yoga-progress">
        <div className="ios-stack" style={{ paddingTop: 14 }}>
          <IosCard>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", textAlign: "center" }}>
              {([["Minutes", weekMins], ["Sessions", mine.filter((w) => Date.parse(w.date) >= Date.now() - 7 * 864e5).length], ["Day streak", streak]] as const).map(([l, v]) => <div key={l}><div style={{ fontSize: 13, color: "var(--sec)" }}>{l}</div><div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{v}</div></div>)}
            </div>
            <div style={{ marginTop: 14 }}><IosBars values={week.map((d) => d.m)} labels={week.map((d) => d.l)} hi={6} height={80} label="Minutes of yoga, this week" /></div>
          </IosCard>
          {ch && <IosCard testId="yoga-challenge-grid">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}><span style={{ fontSize: 17, fontWeight: 600 }}>30-day challenge</span><span style={{ fontSize: 15, color: "var(--sec)" }}>{ch.done} of 30</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6 }}>{Array.from({ length: 30 }, (_, n) => <span key={n} style={{ height: 36, borderRadius: 8, display: "grid", placeItems: "center", fontSize: 13, fontWeight: 600, background: n < ch.done ? "var(--a)" : "var(--atint)", color: n < ch.done ? "var(--ona)" : "var(--a)", boxShadow: n === ch.day - 1 && !ch.finished && n >= ch.done ? "inset 0 0 0 2px var(--a)" : undefined }}>{n + 1}</span>)}</div>
          </IosCard>}
        </div>
        <IosHeader>Recent</IosHeader>
        {mine.length ? <IosGroup>{[...mine].reverse().slice(0, 12).map((w) => <IosRow key={w.id} chev={false} lead={<IosTile color="var(--a)" size={36} radius={10}><PersonStanding size={18} /></IosTile>}
          title={w.name} sub={new Date(w.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} end={`${Math.max(1, Math.round(w.secs / 60))} min`} />)}</IosGroup>
          : <IosEmpty title="No sessions yet">Your flows show here when you finish one.</IosEmpty>}
      </div>}
    </IosSheet>

    {playing && <SessionPlayer session={playing} ios={{ accent: YOGA_ACCENT, title: "Yoga" }} onClose={() => setPlaying(null)} onDone={(secs) => { logSession(update, playing, secs); setPlaying(null); haptic("success"); say("Saved to your history."); }} />}
    <style>{`.ios .yoga-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:14px 16px 0}.ios .yoga-card{position:relative;border-radius:16px;overflow:hidden;background:var(--card)}.ios .yoga-card-art{display:grid;place-items:center;height:132px}.ios .yoga-fav{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#fff;background:rgba(0,0,0,.18)}`}</style>
  </IosPage>;
}

const timeWords = (t: string) => new Date(`2026-01-01T${t}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
