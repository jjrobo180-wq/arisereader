// Period Tracker, layout D (the owner's pick on the canvas of 5 layouts per plugin, Dec 31, 2026): the cycle as a
// ring, period, fertile window and the rest, with where you are today and when the next period comes; logging flow
// and symptoms, the calendar, insights and settings sit in the sheet under it. Built on the shared iOS kit; the data
// and predictions are shared/fitCycle.ts and shared/familyCycle.ts, the same as before.
import { useEffect, useMemo, useState } from "react";
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Droplet, Plus } from "lucide-react";
import HealthSources from "@/components/HealthSources";
import { dayKey, type FitData } from "@shared/fit";
import { FLOWS, SYMPTOMS, cycleHistory, cycleReminders, cycleRing, entryOn, setEntry, summaryOf, symptomPatterns, type CycleEntry, type FitCycle } from "@shared/fitCycle";
import { predictedDays } from "@shared/familyCycle";
import type { Flow } from "@shared/familyHub";
import { IosButton, IosCard, IosChips, IosCircle, IosEmpty, IosGroup, IosHeader, IosHero, IosNav, IosPage, IosRow, IosSheet, IosSwitch, IosTabs } from "@/components/ios/IosKit";
import { haptic } from "./fitUi";
import { scheduleCycleReminders } from "./FitTrackers";
import type { Update } from "./fitStore";

export const PERIOD_ACCENT = { day: "#D70045", night: "#FF375F" };
const ARC_COLOR = { period: "#FF375F", follicular: "#C9C2EE", fertile: "#5AC8FA", luteal: "#FFB1C3" } as const;
const FLOW_WORD: Record<Flow, string> = { none: "None", spotting: "Spotting", light: "Light", medium: "Medium", heavy: "Heavy" };
const DROPS: Record<Flow, number> = { none: 1, spotting: 1, light: 1, medium: 2, heavy: 3 };
const shift = (day: string, n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return dayKey(d); };
const pretty = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
type Tab = "today" | "calendar" | "insights" | "settings";

function Ring({ arcs, at, size = 228, stroke = 22, children }: { arcs: ReturnType<typeof cycleRing>["arcs"]; at: number | null; size?: number; stroke?: number; children: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, gap = 0.006;
  const pos = at === null ? null : { x: size / 2 + r * Math.sin(at * 2 * Math.PI), y: size / 2 - r * Math.cos(at * 2 * Math.PI) };
  return <div style={{ position: "relative", width: size, height: size }} role="img" aria-label="Your cycle">
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden>
      {arcs.map((a) => <circle key={a.kind} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ARC_COLOR[a.kind]} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${Math.max(0.001, (a.to - a.from - gap * 2)) * c} ${c}`} strokeDashoffset={-(a.from + gap) * c} />)}
    </svg>
    {pos && <span style={{ position: "absolute", left: pos.x - 17, top: pos.y - 17, width: 34, height: 34, borderRadius: "50%", background: "var(--bg)", border: "4px solid var(--label)", boxShadow: "0 2px 8px rgba(0,0,0,.2)" }} data-testid="period-today-dot" />}
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}><div style={{ lineHeight: 1.25 }}>{children}</div></div>
  </div>;
}

export function PeriodIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  const today = dayKey();
  const [tab, setTab] = useState<Tab>("today");
  const [date, setDate] = useState(today);
  const cycle = data.cycle;
  const s = useMemo(() => summaryOf(cycle, today), [cycle, today]);
  const ring = useMemo(() => cycleRing(s), [s]);
  const entry = entryOn(cycle, date);
  const [note, setNote] = useState(entry.note);
  useEffect(() => setNote(entryOn(cycle, date).note), [date]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (patch: Partial<CycleEntry>) => update((d) => ({ ...d, cycle: setEntry(d.cycle, { ...entryOn(d.cycle, date), ...patch }) }));
  // The reminders go on the phone and follow the predictions as more is logged.
  const remindKey = JSON.stringify(cycleReminders(cycle, s, today));
  useEffect(() => { void scheduleCycleReminders(cycle, s, today); }, [remindKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setRemind = (patch: Partial<FitCycle>) => update((d) => ({ ...d, cycle: { entries: d.cycle?.entries ?? [], remind: !!d.cycle?.remind, ...(d.cycle?.remindFertile ? { remindFertile: true } : {}), ...patch } }));

  const centre = !s.lastStart ? <><div style={{ fontSize: 15, color: "var(--sec)" }}>No period logged</div><div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.15, margin: "2px 0" }}>Log day 1</div><div style={{ fontSize: 15, color: "var(--sec)" }}>to see predictions</div></>
    : s.onPeriod ? <><div style={{ fontSize: 15, color: "var(--sec)" }}>Period</div><div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05 }}>Day {s.dayOfCycle}</div><div style={{ fontSize: 15, color: "var(--sec)" }}>of about {s.periodLength}</div></>
    : s.late ? <><div style={{ fontSize: 15, color: "var(--sec)" }}>Period is</div><div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.05 }}>{s.late} day{s.late === 1 ? "" : "s"} late</div><div style={{ fontSize: 15, color: "var(--sec)" }}>Cycle day {s.dayOfCycle}</div></>
    : <><div style={{ fontSize: 15, color: "var(--sec)" }}>{s.daysUntil === 0 ? "Period" : "Period in"}</div><div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05 }} data-testid="period-days">{s.daysUntil === 0 ? "Today" : `${s.daysUntil} day${s.daysUntil === 1 ? "" : "s"}`}</div><div style={{ fontSize: 15, color: "var(--sec)" }}>Cycle day {s.dayOfCycle}{s.phase === "fertile" ? " · fertile window" : ""}</div></>;

  return <IosPage accent={PERIOD_ACCENT} testId="period-tracker">
    <IosHero height={392}>
      <IosNav title="Period Tracker" right={<IosCircle label="Calendar" onClick={() => setTab("calendar")} testId="period-calendar-btn"><CalendarDays size={18} /></IosCircle>} />
      <div style={{ display: "grid", placeItems: "center", paddingTop: 14 }}><Ring arcs={ring.arcs} at={ring.at}>{centre}</Ring></div>
    </IosHero>
    <IosSheet testId="period-sheet">
      <IosTabs value={tab} onChange={setTab} label="Period Tracker pages" tabs={[{ id: "today", label: "Today", testId: "period-tab-today" }, { id: "calendar", label: "Calendar", testId: "period-tab-calendar" }, { id: "insights", label: "Insights", testId: "period-tab-insights" }, { id: "settings", label: "Settings", testId: "period-tab-settings" }]} />

      {tab === "today" && <div data-testid="period-log">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px 0" }}>
          <button type="button" onClick={() => setDate(shift(date, -1))} aria-label="Day before" style={{ color: "var(--a)" }}><ChevronLeft size={22} /></button>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{date === today ? "Log today" : pretty(date)}</div>
          <button type="button" onClick={() => setDate(shift(date, 1))} disabled={date >= today} aria-label="Next day" style={{ color: "var(--a)", opacity: date >= today ? 0.3 : 1 }}><ChevronRight size={22} /></button>
        </div>
        <IosHeader>Flow</IosHeader>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, padding: "0 16px" }}>{(["none", ...FLOWS] as Flow[]).map((f) => { const on = entry.flow === f;
          return <button key={f} type="button" onClick={() => { haptic("light"); save({ flow: f }); }} aria-pressed={on} data-testid={`period-flow-${f}`}
            style={{ borderRadius: 12, padding: "10px 0 8px", background: on ? "var(--atint)" : "var(--card)", boxShadow: on ? "inset 0 0 0 1.5px var(--a)" : undefined, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ display: "flex", gap: 1, color: f === "none" ? "var(--sec)" : "var(--a)" }}>{Array.from({ length: DROPS[f] }, (_, i) => <Droplet key={i} size={f === "spotting" ? 11 : 15} fill={on && f !== "none" ? "currentColor" : "none"} />)}</span>
            <span style={{ fontSize: 13, color: "var(--label)" }}>{FLOW_WORD[f]}</span></button>; })}</div>
        <IosHeader>Symptoms</IosHeader>
        <div className="period-chips">{SYMPTOMS.map((x) => { const on = entry.symptoms.includes(x);
          return <button key={x} type="button" className={`ios-pill ${on ? "is-fill" : ""}`} aria-pressed={on} onClick={() => save({ symptoms: on ? entry.symptoms.filter((y) => y !== x) : [...entry.symptoms, x] })}>{x}</button>; })}</div>
        <IosHeader>Note</IosHeader>
        <div style={{ padding: "0 16px" }}><input value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== entry.note && save({ note })} placeholder="Anything to remember" maxLength={300} aria-label="Note"
          style={{ width: "100%", height: 44, borderRadius: 10, background: "var(--card)", border: 0, padding: "0 12px", fontSize: 17, color: "var(--label)" }} /></div>
        {entryOn(cycle, today).flow === "none" && <div style={{ padding: "16px 16px 0" }}><IosButton onClick={() => { haptic("success"); setDate(today); update((d) => ({ ...d, cycle: setEntry(d.cycle, { ...entryOn(d.cycle, today), flow: "medium" }) })); say("Period logged for today."); }} testId="period-start"><Plus size={18} />Period Started Today</IosButton></div>}
      </div>}

      {tab === "calendar" && <PeriodCalendar cycle={cycle} today={today} onPick={(d) => { setDate(d); setTab("today"); }} />}

      {tab === "insights" && <PeriodInsights cycle={cycle} today={today} />}

      {tab === "settings" && <div data-testid="period-settings">
        <IosHeader>Reminders</IosHeader>
        <IosGroup>
          <IosRow title="Before my period" sub="Two days before, and on the day" lead={<Bell size={20} color="var(--a)" />} end={<IosSwitch on={!!cycle?.remind} onChange={(v) => setRemind({ remind: v })} label="Remind me before my period" testId="period-remind" />} />
          <IosRow title="Fertile window" sub="The day it starts" lead={<Bell size={20} color="#5AC8FA" />} end={<IosSwitch on={!!cycle?.remindFertile} onChange={(v) => setRemind({ remindFertile: v })} label="Remind me when the fertile window starts" testId="period-remind-fertile" />} />
        </IosGroup>
        <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Predictions are estimates from your own history, for planning. They are not birth control or medical advice. Your records stay in your own account.</p>
        <div style={{ padding: "8px 32px 0" }}><HealthSources topics={["cycle"]} label="Cycle information sources" tone={{ link: "var(--a)", soft: "var(--sec)", ink: "var(--label)" }} /></div>
      </div>}
    </IosSheet>
    <style>{`.ios .period-chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 16px}`}</style>
  </IosPage>;
}

function PeriodCalendar({ cycle, today, onPick }: { cycle: FitCycle | undefined; today: string; onPick: (d: string) => void }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const s = useMemo(() => summaryOf(cycle, today), [cycle, today]);
  const pred = useMemo(() => predictedDays(s, 200), [s]);
  const logged = new Map((cycle?.entries ?? []).map((e) => [e.date, e]));
  const first = new Date(`${month}-01T12:00:00`), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const move = (k: number) => { const d = new Date(first); d.setMonth(d.getMonth() + k); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  return <div data-testid="period-calendar" style={{ padding: "14px 16px 0" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <span style={{ fontSize: 20, fontWeight: 700 }}>{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
      <span style={{ display: "flex", gap: 14, color: "var(--a)" }}><button type="button" onClick={() => move(-1)} aria-label="Month before"><ChevronLeft size={22} /></button><button type="button" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={22} /></button></span>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", textAlign: "center", fontSize: 13, color: "var(--sec)", margin: "10px 0 4px" }}>{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 6 }}>{cells.map((d, i) => {
      if (!d) return <span key={i} />;
      const e = logged.get(d), flow = !!e && e.flow !== "none";
      const future = d > today, pPeriod = future && pred.period.has(d), pFertile = future && pred.fertile.has(d), pOv = future && pred.ovulation.has(d);
      return <button key={d} type="button" onClick={() => onPick(d)} aria-label={new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" })}
        style={{ position: "relative", justifySelf: "center", width: 40, height: 40, borderRadius: "50%", fontSize: 17, fontWeight: d === today ? 700 : 400,
          background: flow ? ARC_COLOR.period : pFertile ? "rgba(90,200,250,.22)" : "transparent", color: flow ? "#fff" : d === today ? "var(--a)" : "var(--label)",
          boxShadow: pPeriod ? `inset 0 0 0 2px ${ARC_COLOR.period}` : d === today && !flow ? "inset 0 0 0 1.5px var(--a)" : undefined }}>
        {Number(d.slice(8))}{pOv && <span style={{ position: "absolute", bottom: 4, left: "50%", marginLeft: -2, width: 4, height: 4, borderRadius: 2, background: "#0A84FF" }} />}{e?.symptoms.length ? <span style={{ position: "absolute", top: 3, right: 5, width: 6, height: 6, borderRadius: 3, background: "#FF9500" }} /> : null}
      </button>; })}</div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 13, color: "var(--sec)", marginTop: 14 }}>
      {([["Period", { background: ARC_COLOR.period }], ["Predicted", { boxShadow: `inset 0 0 0 2px ${ARC_COLOR.period}` }], ["Fertile window", { background: "rgba(90,200,250,.5)" }], ["Symptoms", { background: "#FF9500", width: 6, height: 6 }]] as const).map(([l, st]) => <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 5, ...st }} />{l}</span>)}
    </div>
  </div>;
}

function PeriodInsights({ cycle, today }: { cycle: FitCycle | undefined; today: string }) {
  const s = useMemo(() => summaryOf(cycle, today), [cycle, today]);
  const hist = cycleHistory(s), pats = symptomPatterns(cycle, s);
  if (!hist.length) return <IosEmpty title="Nothing to show yet">Log a period and your cycles show here: how long each lasted, your average and your patterns.</IosEmpty>;
  return <div data-testid="period-insights">
    <div className="ios-stack" style={{ paddingTop: 14 }}><div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
      <IosCard tight><div style={{ fontSize: 13, color: "var(--sec)" }}>Cycle</div><div style={{ fontSize: 24, fontWeight: 700 }}>{s.cycleLength}<span style={{ fontSize: 13, color: "var(--sec)", fontWeight: 500 }}> days</span></div></IosCard>
      <IosCard tight><div style={{ fontSize: 13, color: "var(--sec)" }}>Period</div><div style={{ fontSize: 24, fontWeight: 700 }}>{s.periodLength}<span style={{ fontSize: 13, color: "var(--sec)", fontWeight: 500 }}> days</span></div></IosCard>
      <IosCard tight><div style={{ fontSize: 13, color: "var(--sec)" }}>Regular</div><div style={{ fontSize: 17, fontWeight: 700, marginTop: 4 }}>{s.regular == null ? "Not sure yet" : s.regular ? "Yes" : "No"}</div></IosCard>
    </div></div>
    {!s.fromHistory && <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Using a 28-day cycle until you've logged a few.</p>}
    {s.nextStart && <><IosHeader>Coming up</IosHeader><IosGroup>
      <IosRow title="Next period" end={pretty(s.nextStart)} />
      {s.fertileStart && s.fertileEnd && <IosRow title="Fertile window" end={`${pretty(s.fertileStart)} – ${pretty(s.fertileEnd).replace(/^\w+, /, "")}`} />}
    </IosGroup></>}
    {pats.length > 0 && <><IosHeader>Your patterns</IosHeader><IosGroup>{pats.map((p) => <IosRow key={p.symptom} title={p.symptom} end={`${p.days ? `usually ${p.days} · ` : ""}${p.count}×`} />)}</IosGroup></>}
    <IosHeader>Cycles</IosHeader>
    <IosGroup>{hist.map((h) => <IosRow key={h.start} title={new Date(`${h.start}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} end={`${h.periodDays}-day period · ${h.cycleDays ? `${h.cycleDays}-day cycle` : "now"}`} />)}</IosGroup>
  </div>;
}
