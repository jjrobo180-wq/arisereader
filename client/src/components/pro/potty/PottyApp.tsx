// Potty Training — the premium plugin. This file is the shell: saved data, the child switcher and
// profile, setup for a new child, navigation, reminders (timer and today's schedule) and the
// child-facing overlays. Each screen lives in its own file.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { BookOpen, CalendarDays, Clock, HeartHandshake, Lightbulb, ListChecks, MessageCircle, PlayCircle, Route, Settings, Star, Sun, Timer, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { LIVE_TAG, clearPottyNotifications, showRunningTimer, syncPottySchedule, syncPottyTimer, turnOnPhone } from "@/lib/pottyPush";
import { isNativeApp } from "@/lib/nativeApp";
import { publishWidgets } from "@/lib/widgets";
import { uid, useTick } from "../kit";
import { DEFAULT_DATA, KINDS, isPeeEvent, isPoopEvent, isWin, timerAfter, tripInterval, winsSincePrize, METHOD_LIST, NEEDS, STAGES, ageMonths, ageText, blankChild, buildSchedule, cleanData, clockOf, dayOf, hm, isAccident, isSuccess, minsOf, sitMinutes, stageById, type Child, type Comms, type Entry, type Kind, type NeedId } from "@shared/pro/potty";
import { Ctx, type LogPrefill, type PottyCtx, type Tab } from "./ctx";
import { Alert, SitTimer } from "./KidMode";
import { LogSheet, PottyFormStyles } from "./LogSheet";
import { NativeSheet } from "@/components/NativeSheet";
import { PottyStyles } from "./theme";
import { POTTY_ACCENT, PottyFocus, PottyTodayList } from "./PottyIos";
import { IosGroup, IosHeader, IosHero, IosPage, IosRow, IosSeg, IosSheet, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import { Check, ChevronLeft, Minus, Plus } from "lucide-react";
import Today from "./Today";

const Simple = lazy(() => import("./Simple"));
const Agenda = lazy(() => import("./Agenda"));
const History = lazy(() => import("./History"));
const Program = lazy(() => import("./Program"));
const Coach = lazy(() => import("./Coach"));
const Schedule = lazy(() => import("./Schedule"));
const Videos = lazy(() => import("./Videos"));
const Learn = lazy(() => import("./Learn"));
const Needs = lazy(() => import("./Needs"));
const TryLearn = lazy(() => import("./TryLearn"));
const Rewards = lazy(() => import("./Rewards"));

const TABS: { id: Tab; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { id: "simple", label: "Simple", icon: Timer }, { id: "today", label: "Today", icon: Sun }, { id: "agenda", label: "Agenda", icon: ListChecks }, { id: "log", label: "Log & charts", icon: CalendarDays }, { id: "plan", label: "Plan", icon: Route },
  { id: "coach", label: "AI coach", icon: MessageCircle }, { id: "schedule", label: "Schedule", icon: Clock }, { id: "videos", label: "Videos", icon: PlayCircle },
  { id: "learn", label: "Learn", icon: BookOpen }, { id: "needs", label: "Additional needs", icon: HeartHandshake }, { id: "try", label: "Try & learn", icon: Lightbulb }, { id: "rewards", label: "Rewards", icon: Star },
];
const AVATARS = ["🧒", "👧", "👦", "👶", "🦁", "🐻", "🐰", "🦄", "🐶", "🐱", "🦖", "🐸"];
const COMMS: { id: Comms; label: string }[] = [{ id: "words", label: "Talks in sentences" }, { id: "few-words", label: "A few words" }, { id: "signs", label: "Signs" }, { id: "pictures", label: "Pictures / PECS" }, { id: "device", label: "Speech device (AAC)" }, { id: "none", label: "Not yet" }];

export default function PottyApp() {
  const { token, user } = useAuth();
  /** Who's logging, so the others who share the app see it (and hear about it: server/pottySync.ts). */
  const me = String(user?.displayName || user?.username || "").trim().split(/\s+/)[0].slice(0, 40);
  const { data, setData, state } = useAppData("pro-potty", cleanData);
  const set = useCallback((fn: (d: typeof DEFAULT_DATA) => typeof DEFAULT_DATA) => setData((d) => fn(d)), [setData]);
  const [tab, setTab] = useState<Tab>("simple"); const [sub, setSub] = useState("");
  const [logPre, setLogPre] = useState<LogPrefill | null>(null);
  // A short line on the page after logging (in place of the old full-screen sticker celebration, Jan 1, 2027).
  const [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(t); }, [toast]);
  const [sit, setSit] = useState(false);
  const [alertOn, setAlertOn] = useState(false);
  const [editing, setEditing] = useState<Child | null>(null);
  const [adding, setAdding] = useState(false);
  const kid = data.kids.find((k) => k.id === data.cur) || data.kids[0];
  const months = kid ? ageMonths(kid.birth) : null;
  const top = useRef<HTMLDivElement>(null);

  const putKid = useCallback((k: Child) => set((d) => ({ ...d, kids: d.kids.some((x) => x.id === k.id) ? d.kids.map((x) => (x.id === k.id ? k : x)) : [...d.kids, k], cur: k.id })), [set]);
  const startTimer = useCallback((minutes: number, kidId: string, why = "") => set((d) => ({ ...d, timer: { kid: kidId, endAt: Date.now() + minutes * 60_000, minutes, ...(why ? { why } : {}) } })), [set]);
  const intervalOf = (k: Child) => tripInterval(data.logs, k);

  const log = useCallback((kind: Kind, extra: Partial<Entry> = {}) => {
    if (!kid) return;
    const e: Entry = { id: uid(), kid: kid.id, at: extra.at ?? Date.now(), kind, ...(me ? { by: me } : {}), ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined && v !== "")) } as Entry;
    // What was logged moves the timer (autoTimer.ts): a trip starts the usual gap, eating or a drink brings the next
    // try to 20 minutes after, waking up to 10. With that turned off, a trip still restarts a timer that's running.
    const interval = intervalOf(kid), now = Date.now();
    const next = data.autoTimer ? timerAfter(kind, { kid: kid.id, at: e.at, now, interval, current: data.timer })
      : (isSuccess(kind) || isAccident(kind) || kind === "try") && data.timer?.kid === kid.id ? { kid: kid.id, endAt: now + interval * 60_000, minutes: interval } : data.timer;
    set((d) => ({ ...d, logs: [...d.logs, e], timer: next }));
    const moved = next && next !== data.timer ? ` · next try at ${clockOf(next.endAt)}` : "";
    if (isWin(kind, kid)) {
      const wins = winsSincePrize([...data.logs, e], data.prizes, kid);
      setToast(`Nice, ${kid.name}! ${wins >= kid.goal ? `${kid.prize} earned` : `${wins} of ${kid.goal} to ${kid.prize}`}${moved}`);
    } else setToast(`${KINDS[kind].short} logged${moved}`);
  }, [kid, set, data.autoTimer, data.timer, data.logs, data.prizes, me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reminder timer.
  useTick(!!data.timer || !!data.schedRun, 1000);
  useEffect(() => { if (data.timer && Date.now() >= data.timer.endAt && !alertOn) setAlertOn(true); });
  // Phone notification for the timer (when "Notify my phone" is on): the server is told when it ends, so a notification comes
  // even with the app closed, and a "timer running" notification shows on this phone while it counts down.
  const timerKey = data.timer ? `${data.timer.kid}:${data.timer.endAt}` : "";
  const timerKid = data.timer ? data.kids.find((k) => k.id === data.timer!.kid) : null;
  const synced = useRef(false);
  useEffect(() => {
    if (!token) return;
    if (!data.notify) { if (synced.current) { synced.current = false; void syncPottyTimer(token, null, ""); } return; }
    synced.current = true;
    let live = true, tries = 0;
    const send = async () => { const ok = await syncPottyTimer(token, data.timer, timerKid?.name || ""); if (!ok && live && ++tries <= 4) setTimeout(() => { if (live) void send(); }, 15_000 * tries); };
    void send();
    return () => { live = false; };
  }, [token, data.notify, timerKey]);
  useEffect(() => {
    if (!data.notify || !data.timer || data.timer.endAt <= Date.now()) { void clearPottyNotifications([LIVE_TAG]); return; }
    void showRunningTimer(timerKid?.name || "Your child", clockOf(data.timer.endAt));
  }, [data.notify, timerKey]);
  // In the iPhone app, starting a timer or the day's reminders turns phone notifications on (asking iOS once), so they ring with the app closed.
  useEffect(() => {
    if (!isNativeApp() || data.notify || (!data.timer && !data.schedRun)) return;
    void turnOnPhone(token).then((p) => { if (p === "on") set((d) => ({ ...d, notify: true })); }).catch(() => {});
  }, [token, data.notify, !!data.timer, !!data.schedRun]); // eslint-disable-line react-hooks/exhaustive-deps
  // Looking at the app's own alert: the phone's notifications are not needed too.
  useEffect(() => { if (alertOn) void clearPottyNotifications(); }, [alertOn]);
  // In the iPhone app, today's sit and prompt times are also scheduled on the phone, so they ring with the app closed.
  const schedKey = data.notify && data.schedRun ? `${data.schedRun.kid}:${data.schedRun.day}:${JSON.stringify(data.schedules[data.schedRun.kid]?.items ?? null)}` : "";
  useEffect(() => {
    const run = data.notify ? data.schedRun : null;
    const k = run ? data.kids.find((x) => x.id === run.kid) : null;
    if (!run || !k) { void syncPottySchedule("", null, ""); return; }
    const items = (data.schedules[k.id]?.items?.length ? data.schedules[k.id].items : buildSchedule(k)).filter((i) => i.kind === "sit" || i.kind === "prompt");
    void syncPottySchedule(k.name, items, dayOf(Date.now())); // from today, whatever day it was started
  }, [schedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Today's schedule as reminders: ring at each sit or prompt time.
  const rung = useRef<Set<string>>(new Set());
  useEffect(() => {
    const run = data.schedRun; if (!run || alertOn) return;
    const k = data.kids.find((x) => x.id === run.kid); if (!k) return;
    // A new day: with phone notifications on, the reminders carry on every day until stopped; otherwise they stop.
    if (run.day !== dayOf(Date.now())) { set((d) => ({ ...d, schedRun: d.notify ? { kid: run.kid, day: dayOf(Date.now()) } : null })); return; }
    const items = data.schedules[k.id]?.items?.length ? data.schedules[k.id].items : buildSchedule(k);
    const nowM = minsOf(hm(Date.now()));
    const due = items.find((i) => (i.kind === "sit" || i.kind === "prompt") && nowM >= minsOf(i.time) && nowM - minsOf(i.time) < 2 && !rung.current.has(`${run.day}:${i.id}`));
    if (due) { rung.current.add(`${run.day}:${due.id}`); if (data.cur !== k.id) set((d) => ({ ...d, cur: k.id })); setAlertOn(true); }
  });

  // Widgets (Home Screen and Lock Screen): the next sit, today's tally and the last pee.
  const widgetKey = JSON.stringify([kid?.id, data.timer?.kid === kid?.id ? data.timer?.endAt : 0, data.logs.length, data.logs[data.logs.length - 1]?.at]);
  useEffect(() => {
    if (!kid) return;
    const today = dayOf(Date.now());
    const mine = data.logs.filter((x) => x.kid === kid.id);
    const todays = mine.filter((x) => dayOf(x.at) === today);
    const pees = todays.filter((x) => isPeeEvent(x.kind)), poops = todays.filter((x) => isPoopEvent(x.kind)), oops = todays.filter((x) => isAccident(x.kind));
    const lastPee = mine.filter((x) => isPeeEvent(x.kind)).reduce((m, x) => Math.max(m, x.at), 0);
    const t = data.timer && data.timer.kid === kid.id && data.timer.endAt > Date.now() ? data.timer : null;
    publishWidgets([
      // One potty widget (it used to be three): the live countdown to the next sit, or today's count, with the day's details.
      { id: "duo.potty.next", title: `${kid.name}'s potty`, value: t ? clockOf(t.endAt) : `${pees.length} pee${pees.length === 1 ? "" : "s"}`,
        detail: t ? "until the next sit" : `${poops.length} poop${poops.length === 1 ? "" : "s"} · ${oops.length} accident${oops.length === 1 ? "" : "s"} today`, tint: "#f5b400", until: t?.endAt,
        lines: [`${pees.length} pees · ${poops.length} poops · ${oops.length} accidents`, lastPee ? `Last pee ${clockOf(lastPee)}` : "No pee yet today", ...todays.slice(-4).reverse().map((x) => `${clockOf(x.at)}  ${x.kind}`)] },
    ]);
  }, [widgetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The owner's pick, "D and A" (Dec 31, 2026): the sheet's four pages; "more" is any other page, opened from Settings.
  const [face, setFace] = useState<"today" | "rewards" | "charts" | "settings" | "more">("today");
  // Keep the current tab visible in the scrolling menu on a phone.
  useEffect(() => { document.querySelector<HTMLElement>(`[data-potty-tab="${tab}"]`)?.scrollIntoView?.({ inline: "center", block: "nearest", behavior: "smooth" }); }, [tab]);
  const go = useCallback((t: Tab, s = "") => { if (s === "add-child") { setAdding(true); return; } setTab(t); setSub(s); setFace(t === "today" ? "today" : t === "rewards" ? "rewards" : t === "log" ? "charts" : "more"); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []);
  const ctx: PottyCtx | null = useMemo(() => kid ? ({ data, set, kid, months, log, openLog: (p = {}) => setLogPre(p), celebrate: setToast, startSit: () => setSit(true), startTimer: (m: number) => startTimer(m, kid.id), interval: intervalOf(kid), go, sub, putKid, editKid: () => setEditing(kid), token }) : null, [data, set, kid, months, log, go, sub, putKid, token, startTimer]);

  if (!kid || adding) return <Setup first={!kid} onCancel={kid ? () => setAdding(false) : undefined} onDone={(k) => { putKid(k); setAdding(false); setTab("today"); setFace("today"); }} n={data.kids.length} />;

  const Screen = { simple: Simple, today: Today, agenda: Agenda, log: History, plan: Program, coach: Coach, schedule: Schedule, videos: Videos, learn: Learn, needs: Needs, try: TryLearn, rewards: Rewards }[tab];
  const stage = stageById(kid.stage);
  return <Ctx.Provider value={ctx}>
    <div ref={top}><IosPage accent={POTTY_ACCENT} testId="potty-app">
      <PottyStyles />
      <IosHero height={520}><PottyFocus /></IosHero>
      <IosSheet testId="potty-sheet">
        <IosTabs value={face} onChange={(f) => { setFace(f); if (f === "rewards") setTab("rewards"); if (f === "charts") setTab("log"); }} label="Potty Training pages"
          tabs={[{ id: "today", label: "Today", testId: "potty-tab-today" }, { id: "rewards", label: "Rewards", testId: "potty-tab-rewards" }, { id: "charts", label: "Charts", testId: "potty-tab-charts" }, { id: "settings", label: "Settings", testId: "potty-tab-settings" }]} />
        {data.schedRun && <p style={{ margin: "12px 16px 0", padding: "10px 14px", borderRadius: 12, background: "var(--card)", fontSize: 15, display: "flex", alignItems: "center", gap: 10 }}><span style={{ flex: 1 }}>Today's schedule is ringing reminders for {data.kids.find((k) => k.id === data.schedRun!.kid)?.name}.</span><button type="button" onClick={() => set((d) => ({ ...d, schedRun: null }))} style={{ color: "var(--a)", fontWeight: 600 }}>Stop</button></p>}
        {face === "today" && <PottyTodayList />}
        {face === "settings" && <div data-testid="potty-settings">
          <IosHeader>{kid.name}</IosHeader>
          <IosGroup>
            <IosRow onClick={() => setEditing(kid)} title="Profile and Routine" sub={[ageText(ageMonths(kid.birth)), stage.title].filter(Boolean).join(" · ")} />
            <IosRow onClick={() => setAdding(true)} title="Add a Child" />
            <IosRow title="Timer Starts by Itself" sub="After a trip, eating, a drink or waking up" end={<IosSwitch on={data.autoTimer} onChange={(v) => set((d) => ({ ...d, autoTimer: v }))} label="Timer starts by itself" testId="potty-auto-timer" />} />
            {data.timer && <IosRow onClick={() => set((d) => ({ ...d, timer: null }))} chev={false} title={<span style={{ color: "var(--red)" }}>Stop the Potty Timer</span>} />}
          </IosGroup>
          <IosHeader>More</IosHeader>
          <IosGroup>{TABS.filter((x) => x.id !== "today" && x.id !== "rewards" && x.id !== "log").map((x) => <IosRow key={x.id} onClick={() => { setTab(x.id); setFace("more"); }} lead={<IosTile color="var(--a)"><x.icon size={16} /></IosTile>} title={x.label} testId={`potty-more-${x.id}`} />)}</IosGroup>
          <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>{state === "saving" ? "Saving…" : state === "offline" ? "Offline: saved on this device" : state === "error" ? "Couldn't save" : "Saved to your account."}</p>
        </div>}
        {face === "rewards" && <Suspense fallback={null}><Rewards key={`rewards:${kid.id}`} /></Suspense>}
        {(face === "charts" || face === "more") && <div style={{ padding: "12px 16px 0" }} className="potty-app potty-legacy">
          {face === "more" && <button type="button" data-testid="potty-more-back" onClick={() => setFace("settings")} style={{ color: "var(--a)", fontSize: 17, display: "inline-flex", alignItems: "center", marginBottom: 8 }}><ChevronLeft size={22} />Settings</button>}
          <Suspense fallback={<p style={{ padding: "48px 0", textAlign: "center", fontSize: 15, color: "var(--sec)" }}>Opening…</p>}><Screen key={`${tab}:${kid.id}`} /></Suspense>
        </div>}
      </IosSheet>
    </IosPage></div>
    {logPre && <LogSheet pre={logPre} onClose={() => setLogPre(null)} />}
    {toast && <div role="status" data-testid="potty-toast" className="pt-toast">{toast}</div>}
    {sit && <SitTimer kid={kid} seconds={sitMinutes(months) * 60} videoYt={data.sitVideo} onClose={() => setSit(false)} onEnd={(r) => { setSit(false); log(r, { init: "schedule" }); }} />}
    {alertOn && (() => { const ak = (data.timer && data.kids.find((k) => k.id === data.timer!.kid)) || kid; return <Alert kid={ak} why={data.timer && data.timer.kid === ak.id ? data.timer.why : undefined} onClose={() => { setAlertOn(false); if (data.timer && data.timer.endAt <= Date.now()) startTimer(intervalOf(ak), ak.id); }} onAnswer={(a) => {
      setAlertOn(false);
      if (a === "stop") { set((d) => ({ ...d, timer: null })); setToast("Timer stopped"); return; }
      if (a === "snooze") { startTimer(5, ak.id, "5 more minutes"); return; }
      // Sitting down restarts the usual gap now; a logged answer moves the timer by itself (log, above).
      if (a === "sit" || !data.autoTimer) startTimer(intervalOf(ak), ak.id);
      if (ak.id !== kid.id) set((d) => ({ ...d, cur: ak.id }));
      if (a === "sit") setSit(true); else if (a === "went") log("pee", { init: "schedule" }); else if (a === "pooped") log("poop", { init: "schedule" }); else if (a === "tried") log("try", { init: "schedule" }); else log("acc-pee", { init: "schedule" });
    }} />; })()}
    {editing && <KidEditor k={editing} units={data.units} onUnits={(u) => set((d) => ({ ...d, units: u }))} onSave={(k) => { putKid(k); setEditing(null); }} onClose={() => setEditing(null)}
      onDelete={data.kids.length ? () => { if (window.confirm(`Remove ${editing.name} and everything logged for them? This can't be undone.`)) { set((d) => ({ ...d, kids: d.kids.filter((x) => x.id !== editing.id), logs: d.logs.filter((x) => x.kid !== editing.id), stickers: d.stickers.filter((x) => x.kid !== editing.id), cur: d.kids.find((x) => x.id !== editing.id)?.id || "", timer: d.timer?.kid === editing.id ? null : d.timer })); setEditing(null); } } : undefined} />}
  </Ctx.Provider>;
}

// ─── Setting up a child ───
// The owner, Jan 1, 2027: every area in the plugin's new look. Setup, the routine and the profile are iOS pages and
// sheets: grouped rows, pills, the accent, no emoji in the controls (a child's picture is theirs to pick).
function Setup({ first, n, onDone, onCancel }: { first: boolean; n: number; onDone: (k: Child) => void; onCancel?: () => void }) {
  const [k, setK] = useState<Child>(() => blankChild(uid(), n));
  const [step, setStep] = useState(0);
  const steps = ["About Your Child", "Any Additional Needs?", "Where Are You Now?", "Their Day", "Their Words"];
  const months = ageMonths(k.birth);
  const ok = step !== 0 || k.name.trim().length > 0;
  return <IosPage accent={POTTY_ACCENT} className="pt-form" testId="potty-setup">
    <div className="ios-nav">
      <div className="ios-nav-left">{step > 0 ? <button type="button" onClick={() => setStep(step - 1)} style={{ display: "flex", alignItems: "center" }}><ChevronLeft size={24} />Back</button> : onCancel ? <button type="button" onClick={onCancel}>Cancel</button> : null}</div>
      <div className="ios-nav-title">{`Step ${step + 1} of ${steps.length}`}</div>
      <div className="ios-nav-right" />
    </div>
    {first && step === 0 && <div style={{ textAlign: "center", padding: "12px 32px 4px" }}>
      <div style={{ width: 64, height: 64, borderRadius: 16, background: "var(--a)", color: "var(--ona)", display: "grid", placeItems: "center", margin: "0 auto" }}><Timer size={32} /></div>
      <h1 style={{ margin: "14px 0 4px", fontSize: 28, lineHeight: "34px", fontWeight: 700 }}>Potty training, planned around your child</h1>
      <p style={{ margin: 0, fontSize: 15, color: "var(--sec)" }}>A step-by-step plan, predictions from your child's own rhythm, a coach, real videos and guides for every kind of child. Two minutes to set up.</p>
    </div>}
    <div style={{ display: "flex", gap: 4, padding: "14px 16px 0" }}>{steps.map((x, i) => <span key={x} style={{ height: 4, flex: 1, borderRadius: 2, background: i <= step ? "var(--a)" : "var(--fill)" }} />)}</div>
    <div className="ios-large"><div><h1 style={{ fontSize: 28, lineHeight: "34px" }}>{steps[step]}</h1></div></div>
    {step === 0 && <>
      <IosGroup>
        <label className="pt-row"><span>Name</span><input autoFocus value={k.name} onChange={(e) => setK({ ...k, name: e.target.value })} className="pt-field" maxLength={40} placeholder="Name or nickname" data-testid="potty-setup-name" /></label>
        <label className="pt-row"><span>Birth month</span><input type="month" value={k.birth.slice(0, 7)} onChange={(e) => setK({ ...k, birth: e.target.value })} className="pt-field" /></label>
      </IosGroup>
      <p className="pt-foot">{months !== null ? `${ageText(months)} old. ` : ""}Used for sit length, timing and age-right advice.</p>
      <IosHeader>Picture</IosHeader>
      <div className="pt-pills">{AVATARS.map((a) => <button key={a} type="button" onClick={() => setK({ ...k, avatar: a })} aria-pressed={k.avatar === a} className="pt-avatar">{a}</button>)}</div>
      <IosHeader>Boy or girl tips (optional)</IosHeader>
      <div className="pt-pills">{([["boy", "Boy"], ["girl", "Girl"], ["", "Skip"]] as const).map(([v, l]) => <button key={l} type="button" className={`ios-pill ${k.sex === v ? "is-fill" : ""}`} aria-pressed={k.sex === v} onClick={() => setK({ ...k, sex: v })}>{l}</button>)}</div>
    </>}
    {step === 1 && <>
      <p className="pt-foot" style={{ paddingTop: 0 }}>Choose any that apply. The plan, the coach and the guides adapt to them. You can change this later.</p>
      <IosHeader>Additional needs</IosHeader>
      <div className="pt-pills">{NEEDS.map((x) => { const on = k.needs.includes(x.id); return <button key={x.id} type="button" className={`ios-pill ${on ? "is-fill" : ""}`} aria-pressed={on} onClick={() => setK({ ...k, needs: on ? k.needs.filter((y) => y !== x.id) : [...k.needs, x.id as NeedId] })}>{x.label}</button>; })}</div>
      <IosHeader>How your child communicates</IosHeader>
      <div className="pt-pills">{COMMS.map((c) => <button key={c.id} type="button" className={`ios-pill ${k.comms === c.id ? "is-fill" : ""}`} aria-pressed={k.comms === c.id} onClick={() => setK({ ...k, comms: c.id })}>{c.label}</button>)}</div>
    </>}
    {step === 2 && <>
      <IosGroup>{STAGES.map((s) => <button key={s.id} type="button" className="pt-row" aria-pressed={k.stage === s.id} onClick={() => setK({ ...k, stage: s.id, start: s.id === "ready" || s.id === "sits" ? "" : k.start || dayOf(Date.now()) })}>
        <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontWeight: 500 }}>{s.title}</span><span className="pt-sub">{s.summary}</span></span>
        {k.stage === s.id && <Check size={20} style={{ color: "var(--a)", flex: "none" }} />}</button>)}</IosGroup>
      <p className="pt-foot">Not sure? Choose Getting ready: the plan starts with a readiness check.</p>
    </>}
    {step === 3 && <RoutineEditor k={k} onChange={setK} />}
    {step === 4 && <>
      <p className="pt-foot" style={{ paddingTop: 0 }}>The words your family uses. The app, the sit timer and the social story use them.</p>
      <IosGroup>{(["pee", "poop", "potty"] as const).map((w) => <label key={w} className="pt-row"><span>{`For "${w}"`}</span><input value={k.words[w]} onChange={(e) => setK({ ...k, words: { ...k.words, [w]: e.target.value.slice(0, 20) } })} className="pt-field" /></label>)}</IosGroup>
      <IosHeader>Method</IosHeader>
      <IosGroup><label className="pt-row"><span>Method</span><select value={k.method} onChange={(e) => setK({ ...k, method: e.target.value as Child["method"] })} className="pt-select">{METHOD_LIST.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label></IosGroup>
      <p className="pt-foot">You can change it any time.</p>
    </>}
    <div style={{ padding: "24px 16px 0" }}>
      {step < steps.length - 1 ? <button type="button" className="ios-btn" disabled={!ok} onClick={() => setStep(step + 1)} data-testid="potty-setup-next">Next</button>
        : <button type="button" className="ios-btn" onClick={() => onDone({ ...k, name: k.name.trim() })} data-testid="potty-setup-start">Start {k.name.trim() ? `${k.name.trim()}'s` : "the"} Plan</button>}
    </div>
    <PottyFormStyles />
  </IosPage>;
}

function RoutineEditor({ k, onChange }: { k: Child; onChange: (k: Child) => void }) {
  const r = k.routine; const set = (p: Partial<Child["routine"]>) => onChange({ ...k, routine: { ...r, ...p } });
  const time = (v: string, f: (x: string) => void, label: string) => <label className="pt-row"><span>{label}</span><input type="time" value={v} onChange={(e) => f(e.target.value)} aria-label={label} /></label>;
  return <div data-testid="potty-routine">
    <p className="pt-foot" style={{ paddingTop: 0 }}>Used for predictions and the daily schedule. Rough times are fine.</p>
    <IosHeader>Day</IosHeader>
    <IosGroup>{time(r.wake, (x) => set({ wake: x }), "Wakes up")}{time(r.bed, (x) => set({ bed: x }), "Bedtime")}</IosGroup>
    <IosHeader>Meals and snacks</IosHeader>
    <IosGroup>
      {r.meals.map((m) => <div key={m.id} className="pt-row">
        <button type="button" aria-label={`Remove ${m.label}`} onClick={() => set({ meals: r.meals.filter((x) => x.id !== m.id) })} className="pt-minus"><Minus size={14} /></button>
        <input value={m.label} onChange={(e) => set({ meals: r.meals.map((x) => (x.id === m.id ? { ...x, label: e.target.value.slice(0, 30) } : x)) })} className="pt-field" style={{ textAlign: "left", flex: 1 }} aria-label="Meal name" />
        <input type="time" value={m.time} onChange={(e) => set({ meals: r.meals.map((x) => (x.id === m.id ? { ...x, time: e.target.value } : x)) })} aria-label="Meal time" /></div>)}
      <button type="button" className="pt-row" style={{ color: "var(--a)" }} onClick={() => set({ meals: [...r.meals, { id: uid(), label: "Snack", time: "16:00" }] })}><Plus size={18} />Add Meal or Snack</button>
    </IosGroup>
    <IosHeader>Naps</IosHeader>
    <IosGroup>
      {r.naps.map((nap) => <div key={nap.id} className="pt-row">
        <button type="button" aria-label="Remove nap" onClick={() => set({ naps: r.naps.filter((x) => x.id !== nap.id) })} className="pt-minus"><Minus size={14} /></button>
        <span style={{ flex: 1 }}>Nap</span>
        <input type="time" value={nap.from} onChange={(e) => set({ naps: r.naps.map((x) => (x.id === nap.id ? { ...x, from: e.target.value } : x)) })} aria-label="Nap starts" />
        <span style={{ color: "var(--sec)" }}>to</span>
        <input type="time" value={nap.to} onChange={(e) => set({ naps: r.naps.map((x) => (x.id === nap.id ? { ...x, to: e.target.value } : x)) })} aria-label="Nap ends" /></div>)}
      <button type="button" className="pt-row" style={{ color: "var(--a)" }} onClick={() => set({ naps: [...r.naps, { id: uid(), from: "13:00", to: "14:30" }] })}><Plus size={18} />Add Nap</button>
    </IosGroup>
    <IosHeader>Daycare</IosHeader>
    <IosGroup>
      <label className="pt-row"><span>Daycare, preschool or school</span><input type="checkbox" className="pt-switch" checked={r.daycare} onChange={(e) => set({ daycare: e.target.checked })} /></label>
      {r.daycare && <>{time(r.daycareFrom, (x) => set({ daycareFrom: x }), "Drop-off")}{time(r.daycareTo, (x) => set({ daycareTo: x }), "Pick-up")}</>}
    </IosGroup>
    {r.daycare && <div className="pt-pills" style={{ paddingTop: 10 }}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => { const on = r.daycareDays.includes(i); return <button key={d} type="button" className={`ios-pill ${on ? "is-fill" : ""}`} aria-pressed={on} onClick={() => set({ daycareDays: on ? r.daycareDays.filter((x) => x !== i) : [...r.daycareDays, i] })}>{d}</button>; })}</div>}
  </div>;
}

function KidEditor({ k, units, onUnits, onSave, onClose, onDelete }: { k: Child; units: "oz" | "ml"; onUnits: (u: "oz" | "ml") => void; onSave: (k: Child) => void; onClose: () => void; onDelete?: () => void }) {
  const [v, setV] = useState(k); const [tab, setTab] = useState<"about" | "routine" | "plan">("about");
  const pill = (on: boolean, l: string, pick: () => void) => <button key={l} type="button" className={`ios-pill ${on ? "is-fill" : ""}`} aria-pressed={on} onClick={pick}>{l}</button>;
  return <NativeSheet title={`${k.name}'s Profile`} onClose={onClose} onDone={() => { if (v.name.trim()) onSave({ ...v, name: v.name.trim() }); }} doneLabel="Save" doneDisabled={!v.name.trim()} testId="potty-kid-editor" zClass="z-[900]" rootClass="pt-sheet">
    <IosPage accent={POTTY_ACCENT} className="pt-form" style={{ paddingBottom: 28, minHeight: "100%" }}>
      <div style={{ paddingTop: 8 }}><IosSeg value={tab} onChange={setTab} label="Profile pages" options={[["about", "About"], ["routine", "Routine"], ["plan", "Plan"]]} /></div>
      {tab === "about" && <>
        <IosGroup>
          <label className="pt-row"><span>Name</span><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value.slice(0, 40) })} className="pt-field" /></label>
          <label className="pt-row"><span>Birth month</span><input type="month" value={v.birth.slice(0, 7)} onChange={(e) => setV({ ...v, birth: e.target.value })} className="pt-field" /></label>
        </IosGroup>
        <IosHeader>Picture</IosHeader>
        <div className="pt-pills">{AVATARS.map((a) => <button key={a} type="button" onClick={() => setV({ ...v, avatar: a })} aria-pressed={v.avatar === a} className="pt-avatar">{a}</button>)}</div>
        <IosHeader>Boy or girl tips</IosHeader>
        <div className="pt-pills">{pill(v.sex === "boy", "Boy", () => setV({ ...v, sex: "boy" }))}{pill(v.sex === "girl", "Girl", () => setV({ ...v, sex: "girl" }))}{pill(!v.sex, "Skip", () => setV({ ...v, sex: "" }))}</div>
        <IosHeader>Additional needs</IosHeader>
        <div className="pt-pills">{NEEDS.map((x) => { const on = v.needs.includes(x.id); return pill(on, x.label, () => setV({ ...v, needs: on ? v.needs.filter((y) => y !== x.id) : [...v.needs, x.id] })); })}</div>
        <IosHeader>Communicates with</IosHeader>
        <div className="pt-pills">{COMMS.map((c) => pill(v.comms === c.id, c.label, () => setV({ ...v, comms: c.id })))}</div>
        <IosHeader>Words</IosHeader>
        <IosGroup>{(["pee", "poop", "potty"] as const).map((w) => <label key={w} className="pt-row"><span>{`For "${w}"`}</span><input value={v.words[w]} onChange={(e) => setV({ ...v, words: { ...v.words, [w]: e.target.value.slice(0, 20) } })} className="pt-field" /></label>)}</IosGroup>
      </>}
      {tab === "routine" && <RoutineEditor k={v} onChange={setV} />}
      {tab === "plan" && <>
        <IosGroup>
          <label className="pt-row"><span>Stage</span><select value={v.stage} onChange={(e) => setV({ ...v, stage: e.target.value as Child["stage"] })} className="pt-select">{STAGES.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label className="pt-row"><span>Method</span><select value={v.method} onChange={(e) => setV({ ...v, method: e.target.value as Child["method"] })} className="pt-select">{METHOD_LIST.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <label className="pt-row"><span>Started on</span><input type="date" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} /></label>
          <label className="pt-row"><span>Reminder every</span><input type="number" min={0} max={240} value={v.interval} onChange={(e) => setV({ ...v, interval: Math.max(0, Math.min(240, Number(e.target.value) || 0)) })} className="pt-field" style={{ maxWidth: 70 }} /><span style={{ color: "var(--sec)", flex: "none" }}>min</span></label>
        </IosGroup>
        <p className="pt-foot">Leave the reminder at 0 to use the app's suggestion from your child's log.</p>
        <IosHeader>Drink sizes in</IosHeader>
        <div className="pt-pills">{pill(units === "oz", "Ounces", () => onUnits("oz"))}{pill(units === "ml", "Millilitres", () => onUnits("ml"))}</div>
      </>}
      {onDelete && <div style={{ marginTop: 28 }}><IosGroup><button type="button" className="pt-row" style={{ color: "var(--red)", justifyContent: "center" }} onClick={onDelete} data-testid="potty-remove-child">Remove {k.name}</button></IosGroup></div>}
      <PottyFormStyles />
    </IosPage>
  </NativeSheet>;
}
