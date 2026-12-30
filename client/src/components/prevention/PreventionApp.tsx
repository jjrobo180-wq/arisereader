// Prevention & Health Screenings (Dec 30, 2026; prototype 1 "Plan first" with 5's daily steps on Home, Claude's pick
// when the owner said "you decide"). Five tabs: Plan (what's due, today's steps, your risks), Family (family history
// and a summary for your doctor), Health (Apple Health's last 30 days, and blood pressure typed in), Learn (real
// studies and MedlinePlus videos) and Me (about you, and the daily notification). A free plugin in every hub
// (#/pro?app=prevention, opened by pages/ProApps.tsx), full screen, day and night. Saved as app data "prevention".
// Rules and wording: shared/prevention.ts and shared/preventionStudies.ts. Look: prevention.css.
import "./prevention.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppData } from "@/lib/cloudDocs";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import { Sheet, newId, useToast } from "@/components/premium-kit/kit";
import { allowPreventionNotify, preventionNotifyAvailable, schedulePrevention } from "@/lib/preventionNotify";
import { connectLifeHealth, lifeHealthOn, lifeHealthPossible, readLifeHealth } from "@/lib/lifeScoreHealth";
import { SCREENINGS, type ScreeningId } from "@shared/lifeScore";
import {
  CONDITIONS, DEMENTIA_FACTORS, NOTIFY_HOURS, RELATIONS, ageOn, bpHigh, brcaCheck, cleanPrevention, clearDone, conditionName, doctorSummary, hoursText, latestBp,
  markDone, relationOf, relativeName, risksFor, screeningsFor, stepsFor, summarizeHealth, toggleStep,
  type ConditionId, type Diagnosis, type Nicotine, type PreventionData, type Relation, type Relative, type Risk, type Screening, type Sex,
} from "@shared/prevention";
import { GUIDES, STUDIES, STUDY_TOPICS, studyLink, type StudyTopic } from "@shared/preventionStudies";

type Tab = "plan" | "family" | "health" | "learn" | "me";
type Detail = { kind: "screening"; id: ScreeningId } | { kind: "risk"; id: Risk["id"] } | { kind: "study"; id: string } | { kind: "all" } | null;
type SheetKind = { kind: "relative"; id?: string } | { kind: "bp" } | { kind: "done"; id: ScreeningId } | null;
const pad = (n: number) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const longDate = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const shortDate = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" });
const hourLabel = (h: number) => (h === 12 ? "Noon" : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`);
const RISK_TOPIC: Record<Risk["id"], StudyTopic> = { breast: "cancer", colorectal: "cancer", prostate: "cancer", lung: "cancer", melanoma: "cancer", heart: "heart", diabetes: "diabetes", dementia: "dementia" };
const RISK_GUIDE: Record<Risk["id"], string> = { breast: "breast", colorectal: "colorectal", prostate: "prostate", lung: "lung", melanoma: "skin", heart: "heart", diabetes: "diabetes", dementia: "dementia" };
const SCREEN_GUIDE: Partial<Record<ScreeningId, string>> = { breast: "breast", colorectal: "colorectal", lung: "lung", cervical: "cervical", prostate: "prostate", bp: "bp", diabetes: "diabetes", skin: "skin" };

const Icon = ({ d, size = 22 }: { d: string; size?: number }) => <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const Chevron = () => <span className="pv-chev"><Icon d="M9 6l6 6-6 6" size={16} /></span>;
const TABS: { id: Tab; name: string; d: string }[] = [
  { id: "plan", name: "Plan", d: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" },
  { id: "family", name: "Family", d: "M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11.5a2.5 2.5 0 1 0 0-5M15 14.5c3 0 6 1.8 6 5" },
  { id: "health", name: "Health", d: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" },
  { id: "learn", name: "Learn", d: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" },
  { id: "me", name: "Me", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7" },
];

export default function PreventionApp({ onClose, inline }: { onClose?: () => void; inline?: boolean } = {}) {
  const body = <PreventionScreen onClose={onClose} />;
  useEffect(() => { if (inline) return; return lockPageScroll({ fixed: true }); }, [inline]);
  if (inline || typeof document === "undefined") return body;
  return createPortal(body, document.body);
}

function PreventionScreen({ onClose }: { onClose?: () => void }) {
  const { data, setData } = useAppData<PreventionData>("prevention", cleanPrevention);
  const [tab, setTab] = useState<Tab>("plan");
  const [detail, setDetail] = useState<Detail>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [topic, setTopic] = useState<StudyTopic | "you">("you");
  const [healthBusy, setHealthBusy] = useState(false);
  const { say: toast, node: toastNode } = useToast();
  const day = today();
  const age = ageOn(data, day);
  const screenings = useMemo(() => screeningsFor(data, day), [data, day]);
  const risks = useMemo(() => risksFor(data, day), [data, day]);
  const steps = useMemo(() => stepsFor(data, day), [data, day]);
  const doneToday = data.done[day] ?? [];

  useEffect(() => { void schedulePrevention(data); }, [data.notify.tip, data.notify.due, data.notify.hour, data.setupDone, JSON.stringify(data.screenings), data.profile.birthYear, data.profile.sex]); // eslint-disable-line react-hooks/exhaustive-deps
  // Apple Health, read again when the plugin opens (at most every 6 hours), once it's connected.
  useEffect(() => {
    if (!lifeHealthOn()) return;
    if (data.health && Date.now() - Date.parse(data.health.at) < 6 * 3600_000) return;
    void readHealth(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function readHealth(ask: boolean) {
    setHealthBusy(true);
    try {
      if (ask) await connectLifeHealth();
      const days = await readLifeHealth(30);
      const sum = summarizeHealth(days, new Date().toISOString());
      setData((d) => ({ ...d, health: sum }));
      if (ask) { haptic("success"); toast(sum.days ? "Apple Health connected" : "Connected. Nothing in Apple Health yet"); }
    } catch (e: any) { toast(e?.message || "Apple Health didn't answer. Try again."); }
    setHealthBusy(false);
  }

  const go = (t: Tab) => { haptic("light"); setTab(t); setDetail(null); document.querySelector(".pv-root")?.scrollTo({ top: 0 }); };
  const open = (d: Detail) => { haptic("light"); setDetail(d); document.querySelector(".pv-root")?.scrollTo({ top: 0 }); };
  const back = () => { haptic("light"); setDetail(null); document.querySelector(".pv-root")?.scrollTo({ top: 0 }); };

  if (!data.setupDone) return <div className="pv-root" data-testid="pro-app-prevention">
    <div className="pv-page"><Setup data={data} onClose={onClose} onDone={(profile) => { haptic("success"); setData((d) => ({ ...d, profile, setupDone: true })); }} /></div>
    {toastNode}
  </div>;

  const head = (title: string, kicker: string, right?: ReactNode) => <header className="pv-head">
    <div className="pv-head-row">
      {detail ? <button type="button" className="pv-round" aria-label="Back" onClick={back} data-testid="pv-back"><Icon d="M15 6l-6 6 6 6" size={18} /></button>
        : <button type="button" className="pv-round" aria-label="Close Prevention" onClick={() => onClose?.()} data-testid="pv-close"><Icon d="M18 6L6 18M6 6l12 12" size={18} /></button>}
      {right}
    </div>
    <p className="pv-kicker">{kicker}</p><h1>{title}</h1>
  </header>;

  const screenRow = (s: Screening) => <li key={s.id}><button type="button" className="pv-row" onClick={() => open({ kind: "screening", id: s.id })} data-testid={`pv-screen-${s.id}`}>
    <span className="pv-row-words"><span className="pv-row-name">{s.name}</span><span className="pv-row-sub">{s.done ? `Last ${shortDate(s.done)}${s.next ? ` · next ${shortDate(s.next)}` : ""}` : s.who.split(/[:;(]/)[0].split(",")[0].trim()}</span></span>
    <span className={`pv-tag ${s.due ? "is-due" : ""}`}>{s.due ? (s.done ? "Due" : "Due now") : shortDate(s.next || day)}</span>
  </button></li>;
  const riskRow = (r: Risk) => <li key={r.id}><button type="button" className="pv-row" onClick={() => open({ kind: "risk", id: r.id })} data-testid={`pv-risk-${r.id}`}>
    <span className={`pv-dot is-${r.level}`} aria-hidden />
    <span className="pv-row-words"><span className="pv-row-name">{r.name}</span><span className="pv-row-sub">{r.line}</span></span><Chevron />
  </button></li>;
  const studyRow = (id: string) => { const s = STUDIES.find((x) => x.id === id)!; return <li key={s.id}><button type="button" className="pv-row pv-row-study" onClick={() => open({ kind: "study", id: s.id })} data-testid={`pv-study-${s.id}`}>
    <span className="pv-row-words"><span className="pv-eyebrow">{s.kind} · {STUDY_TOPICS.find((t) => t.id === s.topic)!.name} · {s.year}</span><span className="pv-row-name">{s.title}</span><span className="pv-row-sub">{s.where}</span></span><Chevron />
  </button></li>; };
  const guideCard = (id: string) => { const g = GUIDES.find((x) => x.id === id); if (!g) return null; return <a key={g.id} className="pv-guide" href={g.url} target="_blank" rel="noreferrer" data-testid={`pv-guide-${g.id}`}>
    <span className="pv-guide-play" aria-hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
    <span className="pv-row-words"><span className="pv-row-name">{g.name}: videos and guide</span><span className="pv-row-sub">MedlinePlus · National Library of Medicine</span></span>
  </a>; };

  let page: ReactNode;
  if (detail?.kind === "screening") {
    const s = screenings.find((x) => x.id === detail.id) ?? { id: detail.id, name: SCREENINGS[detail.id].name, who: SCREENINGS[detail.id].who, why: SCREENINGS[detail.id].who, due: false, done: data.screenings[detail.id]?.date ?? "", next: "", kind: SCREENINGS[detail.id].kind ?? "cancer" } as Screening;
    page = <>{head(s.name, s.kind === "vaccine" ? "Vaccine" : s.kind === "checkup" ? "Checkup" : "Cancer screening")}
      <div className={`pv-hero ${s.due ? "is-due" : ""}`}><p className="pv-hero-kicker">{s.due ? "Due now" : "Up to date"}</p>
        <p className="pv-hero-big">{s.done ? `Last done ${longDate(s.done)}` : "Not marked done yet"}</p>
        {s.next && <p className="pv-hero-sub">Next: {longDate(s.next)}</p>}</div>
      <p className="pv-section">Who it's for</p><div className="pv-card"><p className="pv-text">{s.why}</p>{s.earlier && <p className="pv-text pv-strong">{s.earlier}</p>}</div>
      {s.id === "breast" && brcaCheck(data) && <><p className="pv-section">Family history</p><div className="pv-card"><p className="pv-text">The Task Force advises a risk check for women whose relatives had breast, ovarian, tubal or peritoneal cancer. If it shows higher risk, genetic counseling and possibly a BRCA test come next.</p></div></>}
      <button type="button" className="pv-primary" onClick={() => setSheet({ kind: "done", id: s.id })} data-testid="pv-mark-done">{s.done ? "I did it again" : "I've had this"}</button>
      {s.done && <button type="button" className="pv-quiet" onClick={() => { setData((d) => clearDone(d, s.id)); toast("Cleared"); }}>Clear the date</button>}
      {SCREEN_GUIDE[s.id] && <><p className="pv-section">Watch and read</p>{guideCard(SCREEN_GUIDE[s.id]!)}</>}
      <p className="pv-foot">From U.S. Preventive Services Task Force and CDC advice for people at average risk. Your doctor may advise differently.</p></>;
  } else if (detail?.kind === "risk") {
    const r = risks.find((x) => x.id === detail.id)!;
    const topicStudies = STUDIES.filter((s) => s.topic === RISK_TOPIC[r.id]).slice(0, 4);
    page = <>{head(r.name, "Your risk")}
      <div className={`pv-hero is-${r.level}`}><p className="pv-hero-kicker">{r.level === "higher" ? "Higher than typical" : r.level === "raised" ? "Somewhat raised" : "Typical"}</p><p className="pv-hero-big">{r.line.split(" · ")[1] ?? r.line}</p></div>
      {r.why.length > 0 && <><p className="pv-section">Why</p><ul className="pv-card pv-bullets">{r.why.map((w) => <li key={w}>{w}</li>)}</ul></>}
      {r.id === "dementia" ? <>
        <p className="pv-section">The 14 risk factors you can change</p>
        <ul className="pv-card pv-checks" data-testid="pv-factors">{DEMENTIA_FACTORS.map((f) => { const on = data.factors.includes(f.id); return <li key={f.id}>
          <button type="button" role="checkbox" aria-checked={on} onClick={() => setData((d) => ({ ...d, factors: on ? d.factors.filter((x) => x !== f.id) : [...d.factors, f.id] }))}>
            <span className="pv-box" aria-hidden>{on && <Icon d="M5 12l5 5 9-10" size={14} />}</span><span className="pv-row-words"><span className="pv-row-name">{f.name}</span><span className="pv-row-sub">{f.tip}</span></span>
          </button></li>; })}</ul>
        <p className="pv-foot">Tick the ones that apply to you. Blood pressure, smoking and exercise also come from your answers and Apple Health. From the 2024 Lancet Commission on dementia.</p>
      </> : <><p className="pv-section">What lowers it</p><ul className="pv-card pv-bullets">{r.lower.map((w) => <li key={w}>{w}</li>)}</ul></>}
      <p className="pv-section">Watch and read</p>{guideCard(RISK_GUIDE[r.id])}
      {topicStudies.length > 0 && <><p className="pv-section">The research</p><ul className="pv-card pv-list">{topicStudies.map((s) => studyRow(s.id))}</ul></>}
      <p className="pv-foot">Education, not a diagnosis. Arise can't measure your risk; only your doctor can. Bring this to your next visit.</p></>;
  } else if (detail?.kind === "study") {
    const s = STUDIES.find((x) => x.id === detail.id)!;
    page = <>{head(s.title, `${s.kind} · ${s.where} · ${s.year}`)}
      <p className="pv-section">What they found</p><div className="pv-card"><p className="pv-text">{s.found}</p></div>
      <p className="pv-section">What it means for you</p><div className="pv-card"><p className="pv-text pv-strong">{s.means}</p></div>
      <a className="pv-primary pv-link" href={studyLink(s)} target="_blank" rel="noreferrer" data-testid="pv-read-study">Read it on PubMed</a>
      <p className="pv-foot">Summaries are written by Arise in plain words. Read the paper for the full details.</p></>;
  } else if (detail?.kind === "all") {
    const kinds: { id: Screening["kind"]; name: string }[] = [{ id: "cancer", name: "Cancer screenings" }, { id: "checkup", name: "Checkups" }, { id: "vaccine", name: "Vaccines" }];
    page = <>{head("Every screening", age ? `For you at ${age}` : "Prevention")}
      {kinds.map((k) => { const list = screenings.filter((s) => s.kind === k.id); return list.length ? <div key={k.id}><p className="pv-section">{k.name}</p><ul className="pv-card pv-list">{list.map(screenRow)}</ul></div> : null; })}</>;
  } else if (tab === "family") {
    const gens: { name: string; gen: number }[] = [{ name: "Grandparents", gen: 2 }, { name: "Parents, aunts and uncles", gen: 1 }, { name: "You, brothers, sisters and cousins", gen: 0 }, { name: "Children", gen: -1 }];
    page = <>{head("Family History", "Prevention", <button type="button" className="pv-pill-dark" onClick={() => setSheet({ kind: "relative" })} data-testid="pv-add-relative">Add relative</button>)}
      {data.family.length === 0 ? <div className="pv-card pv-empty-card"><p className="pv-row-name">Who in your family had what?</p><p className="pv-text">Add your parents, grandparents, brothers and sisters, and what they had. It changes which screenings you need and when.</p>
        <button type="button" className="pv-primary" onClick={() => setSheet({ kind: "relative" })}>Add your first relative</button></div>
      : gens.map((g) => { const list = data.family.filter((r) => relationOf(r.relation).gen === g.gen); return list.length ? <div key={g.gen}><p className="pv-section">{g.name}</p>
        <ul className="pv-card pv-list">{list.map((r) => <li key={r.id}><button type="button" className="pv-row" onClick={() => setSheet({ kind: "relative", id: r.id })} data-testid="pv-relative">
          <span className={`pv-avatar ${r.conditions.length ? "is-marked" : ""}`} aria-hidden>{relativeName(r).slice(0, 1).toUpperCase()}</span>
          <span className="pv-row-words"><span className="pv-row-name">{relativeName(r)}{r.name ? <span className="pv-row-rel"> · {relationOf(r.relation).name}</span> : null}</span>
            <span className="pv-row-sub">{r.conditions.length ? r.conditions.map((c) => `${conditionName(c.condition)}${c.age ? ` at ${c.age}` : ""}`).join(", ") : "Nothing known"}</span></span><Chevron />
        </button></li>)}</ul></div> : null; })}
      {data.family.length > 0 && <>
        <p className="pv-section">What this means for you</p>
        <ul className="pv-card pv-list">{risks.filter((r) => r.why.some((w) => / had /.test(w))).map(riskRow)}</ul>
        {!risks.some((r) => r.why.some((w) => / had /.test(w))) && <p className="pv-foot">Nothing in your family history changes your plan so far.</p>}
        <button type="button" className="pv-secondary" onClick={() => void shareSummary(doctorSummary(data, day), toast)} data-testid="pv-share-doctor">Share with your doctor</button>
      </>}
      <p className="pv-foot">"Close relative" means a parent, brother, sister or child. Ask family members what they know: it's one of the best things you can bring to a checkup.</p></>;
  } else if (tab === "health") {
    const h = data.health; const bp = latestBp(data);
    const tile = (label: string, value: string, note: string, tone: "ok" | "warn" | "" = "") => <div className="pv-tile"><p className="pv-tile-label">{label}</p><p className="pv-tile-value">{value}</p><p className={`pv-tile-note ${tone ? `is-${tone}` : ""}`}>{note}</p></div>;
    page = <>{head("Health Signals", "Prevention")}
      <p className="pv-health-from"><span className={`pv-dot ${h?.days ? "is-typical" : ""}`} aria-hidden />{h?.days ? `From Apple Health · last 30 days · ${new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : lifeHealthPossible() ? "Apple Health isn't connected" : "Apple Health works in the iPhone app"}</p>
      {lifeHealthPossible() && <button type="button" className="pv-secondary" disabled={healthBusy} onClick={() => void readHealth(!lifeHealthOn())} data-testid="pv-connect-health">{healthBusy ? "Reading Apple Health…" : lifeHealthOn() ? "Read Apple Health again" : "Connect Apple Health"}</button>}
      <div className="pv-tiles" data-testid="pv-tiles">
        {tile("Steps a day", h?.steps ? h.steps.toLocaleString() : "–", "Goal 8,000+", h?.steps ? (h.steps >= 8000 ? "ok" : "warn") : "")}
        {tile("Exercise a week", h?.exMinWeek != null ? `${h.exMinWeek} min` : "–", "Goal 150 min", h?.exMinWeek != null ? (h.exMinWeek >= 150 ? "ok" : "warn") : "")}
        {tile("Blood pressure", bp ? `${bp.sys}/${bp.dia}` : "–", bp ? (bpHigh(bp) ? "Goal: under 130/80" : "Under 130/80") : "Add a reading", bp ? (bpHigh(bp) ? "warn" : "ok") : "")}
        {tile("Sleep a night", h?.sleepHours ? hoursText(h.sleepHours) : "–", h?.sleepHours ? (h.sleepHours >= 7 ? "7 hours or more" : "Under 7 hours") : "Goal 7+ hours", h?.sleepHours ? (h.sleepHours >= 7 ? "ok" : "warn") : "")}
        {tile("Resting heart rate", h?.rhr ? `${h.rhr}` : "–", h?.rhr ? (h.rhr <= 100 ? "In the normal range" : "Above 100") : "Beats a minute", h?.rhr ? (h.rhr <= 100 ? "ok" : "warn") : "")}
        {tile("Weight", h?.weightLb ? `${h.weightLb} lb` : "–", "From Apple Health")}
      </div>
      <button type="button" className="pv-secondary" onClick={() => setSheet({ kind: "bp" })} data-testid="pv-add-bp">Add a blood pressure reading</button>
      {data.bp.length > 0 && <><p className="pv-section">Your readings</p><ul className="pv-card pv-list">{data.bp.slice(0, 8).map((b, i) => <li key={`${b.date}-${i}`} className="pv-row pv-row-static">
        <span className="pv-row-words"><span className="pv-row-name">{b.sys}/{b.dia}</span><span className="pv-row-sub">{longDate(b.date)}</span></span>
        <span className={`pv-tag ${bpHigh(b) ? "is-due" : ""}`}>{bpHigh(b) ? "High" : "OK"}</span></li>)}</ul></>}
      <button type="button" className="pv-research" onClick={() => open({ kind: "study", id: "steps-2022" })}>
        <span className="pv-eyebrow">What the research says</span>
        <span className="pv-research-text">In a 2022 study of 47,471 adults, more steps a day went with a lower risk of dying early, leveling off around 8,000 to 10,000 for adults under 60.</span>
        <span className="pv-row-sub">The Lancet Public Health, 2022 · Read more</span>
      </button>
      <p className="pv-foot">Read only: nothing is written to Apple Health, and your health data is never sold or shared.</p></>;
  } else if (tab === "learn") {
    const mine = new Set(risks.filter((r) => r.level !== "typical").map((r) => RISK_TOPIC[r.id]));
    const list = STUDIES.filter((s) => (topic === "you" ? mine.size === 0 || mine.has(s.topic) || s.topic === "everyday" : s.topic === topic));
    const guides = GUIDES.filter((g) => (topic === "you" ? mine.size === 0 || mine.has(g.topic) || g.topic === "everyday" : g.topic === topic));
    page = <>{head("Studies & Videos", "Prevention")}
      <div className="pv-chips pv-topics" role="tablist" aria-label="Topics">{[{ id: "you" as const, name: "For you" }, ...STUDY_TOPICS].map((t) => <button key={t.id} type="button" role="tab" aria-selected={topic === t.id} onClick={() => setTopic(t.id)} data-testid={`pv-topic-${t.id}`}>{t.name}</button>)}</div>
      <p className="pv-section">Videos and guides</p><div className="pv-guides">{guides.map((g) => guideCard(g.id))}</div>
      <p className="pv-section">Studies and guidelines</p><ul className="pv-card pv-list" data-testid="pv-studies">{list.map((s) => studyRow(s.id))}</ul>
      <p className="pv-foot">Real, published research. Summaries are Arise's, in plain words.</p></>;
  } else if (tab === "me") {
    page = <>{head("About You", "Prevention")}
      <Profile data={data} onSave={(profile) => { setData((d) => ({ ...d, profile })); haptic("success"); toast("Saved"); }} />
      <p className="pv-section">Notifications</p>
      <div className="pv-card pv-list">
        <Switch label="When screenings are due" sub="On Mondays, while something's due" on={data.notify.due} testId="pv-notify-due" onChange={(v) => void setNotify({ due: v })} />
        <Switch label="A daily tip from the research" sub="Small things that lower your risks" on={data.notify.tip} testId="pv-notify-tip" onChange={(v) => void setNotify({ tip: v })} />
      </div>
      <p className="pv-section">Time</p>
      <div className="pv-chips pv-chips-grid" role="radiogroup" aria-label="Time">{NOTIFY_HOURS.map((h) => <button key={h} type="button" role="radio" aria-checked={data.notify.hour === h} onClick={() => void setNotify({ hour: h })} data-testid={`pv-hour-${h}`}>{hourLabel(h)}</button>)}</div>
      {!preventionNotifyAvailable() && <p className="pv-foot">Notifications come on the Todo Super App for iPhone. Your choices are saved to your account.</p>}
      <p className="pv-section">About this plugin</p>
      <div className="pv-card"><p className="pv-text">Prevention shows what major U.S. guidelines advise for someone like you, and what research says lowers risk. It doesn't diagnose anything or replace your doctor. In an emergency, call 911.</p></div>
      <button type="button" className="pv-quiet" onClick={() => { if (window.confirm?.("Start over? Your family history, readings and dates will be cleared.") ?? true) { setData(() => cleanPrevention(null)); setTab("plan"); } }} data-testid="pv-reset">Start over</button></>;
  } else {
    const due = screenings.filter((s) => s.due);
    const soon = screenings.filter((s) => !s.due && s.next).sort((a, b) => a.next.localeCompare(b.next));
    const doneCount = steps.filter((s) => doneToday.includes(s.id)).length;
    const shown = [...due, ...soon].slice(0, 5);
    page = <>{head("My Plan", new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }))}
      <div className="pv-hero is-dark" data-testid="pv-summary"><p className="pv-hero-kicker">Due for you{age ? `, age ${age}` : ""}</p>
        <p className="pv-hero-big">{due.length ? `${due.length} due${soon.length ? `, ${soon.length} coming up` : ""}` : "You're up to date"}</p>
        <p className="pv-hero-sub">Guidelines, family history{data.health?.days ? " and Apple Health" : ""}</p></div>
      <p className="pv-section">Today</p>
      <div className="pv-card pv-today" data-testid="pv-today">
        <div className="pv-ring-row">
          <svg role="img" aria-label={`${doneCount} of ${steps.length} done`} width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="none" className="pv-ring-bg" strokeWidth="8" /><circle cx="32" cy="32" r="27" fill="none" className="pv-ring-fg" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(doneCount / Math.max(1, steps.length)) * 169.6} 169.6`} transform="rotate(-90 32 32)" /></svg>
          <div><p className="pv-row-name">{doneCount === steps.length ? "All done today" : `${doneCount} of ${steps.length} done`}</p><p className="pv-row-sub">Small things that lower your risks</p></div>
        </div>
        <ul className="pv-checks">{steps.map((s) => { const on = doneToday.includes(s.id); return <li key={s.id}><button type="button" role="checkbox" aria-checked={on} onClick={() => { haptic(on ? "light" : "success"); setData((d) => toggleStep(d, day, s.id)); }} data-testid="pv-step">
          <span className="pv-box is-round" aria-hidden>{on && <Icon d="M5 12l5 5 9-10" size={14} />}</span><span className="pv-row-words"><span className={`pv-row-name ${on ? "is-done" : ""}`}>{s.title}</span><span className="pv-row-sub">{s.line}</span></span>
        </button></li>; })}</ul>
      </div>
      <p className="pv-section">Screenings</p>
      <ul className="pv-card pv-list" data-testid="pv-screenings">{shown.length ? shown.map(screenRow) : <li className="pv-row pv-row-static"><span className="pv-row-sub">Add your birth year in Me to see your screenings.</span></li>}</ul>
      {screenings.length > shown.length && <button type="button" className="pv-more" onClick={() => open({ kind: "all" })} data-testid="pv-all">See all {screenings.length}</button>}
      <p className="pv-section">Your risks, and what lowers them</p>
      <ul className="pv-card pv-list" data-testid="pv-risks">{risks.map(riskRow)}</ul>
      {data.family.length === 0 && <button type="button" className="pv-secondary" onClick={() => go("family")}>Add your family history</button>}
      <p className="pv-foot">Education, not a diagnosis. Talk with your doctor before changing any care.</p></>;
  }

  async function setNotify(n: Partial<PreventionData["notify"]>) {
    const next = { ...data.notify, ...n };
    if ((n.tip || n.due) && preventionNotifyAvailable()) {
      const ok = await allowPreventionNotify();
      if (!ok) { toast("Turn on notifications for Todo Super App in iPhone Settings"); return; }
    }
    setData((d) => ({ ...d, notify: next }));
    haptic("light");
  }

  return <div className="pv-root" data-testid="pro-app-prevention">
    <div className="pv-page">{page}</div>
    <nav className="pv-tabs" aria-label="Prevention">{TABS.map((t) => <button key={t.id} type="button" aria-current={tab === t.id && !detail ? "page" : undefined} className={tab === t.id ? "is-on" : ""} onClick={() => go(t.id)} data-testid={`pv-tab-${t.id}`}><Icon d={t.d} size={24} /><span>{t.name}</span></button>)}</nav>
    {sheet?.kind === "relative" && <RelativeSheet relative={data.family.find((r) => r.id === sheet.id)} onClose={() => setSheet(null)}
      onSave={(r) => { setData((d) => ({ ...d, family: d.family.some((x) => x.id === r.id) ? d.family.map((x) => (x.id === r.id ? r : x)) : [...d.family, r] })); haptic("success"); toast("Saved"); setSheet(null); }}
      onDelete={(id) => { setData((d) => ({ ...d, family: d.family.filter((x) => x.id !== id) })); toast("Removed"); setSheet(null); }} />}
    {sheet?.kind === "bp" && <BpSheet onClose={() => setSheet(null)} onSave={(b) => { setData((d) => ({ ...d, bp: [b, ...d.bp].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 200) })); haptic("success"); toast(bpHigh(b) ? "Saved. That's over the goal of under 130/80" : "Saved"); setSheet(null); }} />}
    {sheet?.kind === "done" && <DoneSheet id={sheet.id} current={data.screenings[sheet.id]?.years} onClose={() => setSheet(null)} onSave={(date, years) => { setData((d) => markDone(d, sheet.id, date, years)); haptic("success"); toast("Marked done"); setSheet(null); }} />}
    {toastNode}
  </div>;
}

async function shareSummary(text: string, toast: (t: string) => void) {
  try { if (navigator.share) { await navigator.share({ title: "My family health history", text }); return; } } catch (e: any) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); toast("Copied. Paste it in a message or your patient portal"); } catch { toast("Couldn't share from here"); }
}

function Switch({ label, sub, on, onChange, testId }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} className="pv-row pv-switch" onClick={() => onChange(!on)} data-testid={testId}>
    <span className="pv-row-words"><span className="pv-row-name">{label}</span>{sub && <span className="pv-row-sub">{sub}</span>}</span><span className="pv-switch-track" aria-hidden><span /></span>
  </button>;
}

const NICOTINE: { id: Nicotine; name: string }[] = [{ id: "never", name: "Never" }, { id: "quit5", name: "Quit 5+ years ago" }, { id: "quit1", name: "Quit 1 to 5 years ago" }, { id: "quitRecent", name: "Quit this year" }, { id: "current", name: "I smoke or vape" }];
function ProfileFields({ p, set }: { p: PreventionData["profile"]; set: (p: PreventionData["profile"]) => void }) {
  const year = new Date().getFullYear();
  return <>
    <label className="pv-field"><span>Birth year</span><input inputMode="numeric" pattern="[0-9]*" maxLength={4} value={p.birthYear ?? ""} placeholder={String(year - 40)} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); set({ ...p, birthYear: n >= 1900 && n <= year ? n : undefined }); }} data-testid="pv-birth-year" /></label>
    <p className="pv-section">Sex at birth</p>
    <div className="pv-chips" role="radiogroup" aria-label="Sex at birth">{([["female", "Female"], ["male", "Male"]] as [Sex, string][]).map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={p.sex === id} onClick={() => set({ ...p, sex: id })} data-testid={`pv-sex-${id}`}>{name}</button>)}</div>
    <p className="pv-hint">Screenings like mammograms and Pap tests follow the body you were born with.</p>
    <p className="pv-section">Smoking</p>
    <div className="pv-chips" role="radiogroup" aria-label="Smoking">{NICOTINE.map((n) => <button key={n.id} type="button" role="radio" aria-checked={p.nicotine === n.id} onClick={() => set({ ...p, nicotine: n.id })}>{n.name}</button>)}</div>
    {p.nicotine && p.nicotine !== "never" && <button type="button" role="checkbox" aria-checked={!!p.heavySmoker} className="pv-row pv-checkline" onClick={() => set({ ...p, heavySmoker: !p.heavySmoker || undefined })}>
      <span className="pv-box" aria-hidden>{p.heavySmoker && <Icon d="M5 12l5 5 9-10" size={14} />}</span><span className="pv-row-words"><span className="pv-row-name">I smoked a lot</span><span className="pv-row-sub">About a pack a day for 20 years or more, and smoked in the last 15 years</span></span></button>}
    <button type="button" role="checkbox" aria-checked={!!p.overweight} className="pv-row pv-checkline" onClick={() => set({ ...p, overweight: !p.overweight || undefined })}>
      <span className="pv-box" aria-hidden>{p.overweight && <Icon d="M5 12l5 5 9-10" size={14} />}</span><span className="pv-row-words"><span className="pv-row-name">My weight is above the healthy range</span><span className="pv-row-sub">A BMI of 25 or more. It's used for the diabetes test.</span></span></button>
  </>;
}
function Setup({ data, onDone, onClose }: { data: PreventionData; onDone: (p: PreventionData["profile"]) => void; onClose?: () => void }) {
  const [p, setP] = useState(data.profile);
  return <div className="pv-setup" data-testid="pv-setup">
    <div className="pv-head-row"><button type="button" className="pv-round" aria-label="Close Prevention" onClick={() => onClose?.()}><Icon d="M18 6L6 18M6 6l12 12" size={18} /></button></div>
    <p className="pv-kicker">Prevention</p><h1 className="pv-setup-title">Catch things early, or stop them before they start</h1>
    <p className="pv-text pv-setup-sub">Three questions, and you'll see which screenings you're due for, what your family history means, and small things that lower your risk of cancer, dementia, heart disease and diabetes.</p>
    <ProfileFields p={p} set={setP} />
    <button type="button" className="pv-primary" disabled={!p.birthYear || !p.sex} onClick={() => onDone(p)} data-testid="pv-start">See my plan</button>
    <p className="pv-foot">Education, not a diagnosis. Based on U.S. Preventive Services Task Force and CDC advice. Saved to your account only.</p>
  </div>;
}
function Profile({ data, onSave }: { data: PreventionData; onSave: (p: PreventionData["profile"]) => void }) {
  const [p, setP] = useState(data.profile);
  const changed = JSON.stringify(p) !== JSON.stringify(data.profile);
  return <div className="pv-profile"><ProfileFields p={p} set={setP} />{changed && <button type="button" className="pv-primary" disabled={!p.birthYear} onClick={() => onSave(p)} data-testid="pv-save-profile">Save</button>}</div>;
}

function RelativeSheet({ relative, onClose, onSave, onDelete }: { relative?: Relative; onClose: () => void; onSave: (r: Relative) => void; onDelete: (id: string) => void }) {
  const [relation, setRelation] = useState<Relation>(relative?.relation ?? "mother");
  const [name, setName] = useState(relative?.name ?? "");
  const [conds, setConds] = useState<Diagnosis[]>(relative?.conditions ?? []);
  const has = (c: ConditionId) => conds.some((x) => x.condition === c);
  const toggle = (c: ConditionId) => setConds((l) => (l.some((x) => x.condition === c) ? l.filter((x) => x.condition !== c) : [...l, { condition: c, age: null }]));
  return <Sheet title={relative ? "Edit relative" : "Add a relative"} onClose={onClose} testId="pv-relative-sheet">
    <div className="pv-sheet">
      <p className="pv-section">Who</p>
      <div className="pv-chips" role="radiogroup" aria-label="Relation">{RELATIONS.map((r) => <button key={r.id} type="button" role="radio" aria-checked={relation === r.id} onClick={() => setRelation(r.id)} data-testid={`pv-rel-${r.id}`}>{r.name}</button>)}</div>
      <label className="pv-field"><span>Name (optional)</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Grandma Rose" /></label>
      <p className="pv-section">What they had</p>
      <div className="pv-chips" aria-label="Conditions">{CONDITIONS.map((c) => <button key={c.id} type="button" aria-pressed={has(c.id)} onClick={() => toggle(c.id)} data-testid={`pv-cond-${c.id}`}>{c.name}</button>)}</div>
      {conds.length > 0 && <><p className="pv-section">Age when it was found (if you know)</p>
        <div className="pv-ages">{conds.map((c) => <label key={c.condition} className="pv-field pv-field-row"><span>{conditionName(c.condition)}</span>
          <input inputMode="numeric" pattern="[0-9]*" maxLength={3} value={c.age ?? ""} placeholder="Age" onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); setConds((l) => l.map((x) => (x.condition === c.condition ? { ...x, age: n > 0 && n <= 120 ? n : null } : x))); }} data-testid={`pv-age-${c.condition}`} /></label>)}</div></>}
      <button type="button" className="pv-primary" onClick={() => onSave({ id: relative?.id ?? `rel-${newId()}`, relation, name: name.trim(), conditions: conds })} data-testid="pv-save-relative">Save</button>
      {relative && <button type="button" className="pv-quiet" onClick={() => onDelete(relative.id)}>Remove {relativeName(relative)}</button>}
    </div>
  </Sheet>;
}

function BpSheet({ onClose, onSave }: { onClose: () => void; onSave: (b: { date: string; sys: number; dia: number }) => void }) {
  const [sys, setSys] = useState(""); const [dia, setDia] = useState(""); const [date, setDate] = useState(today());
  const s = Number(sys), d = Number(dia); const ok = s >= 60 && s <= 260 && d >= 30 && d <= 160 && /^\d{4}-\d{2}-\d{2}$/.test(date);
  return <Sheet title="Blood pressure" onClose={onClose} testId="pv-bp-sheet">
    <div className="pv-sheet">
      <div className="pv-bp-inputs"><label className="pv-field"><span>Top number</span><input inputMode="numeric" maxLength={3} value={sys} onChange={(e) => setSys(e.target.value.replace(/\D/g, ""))} placeholder="120" data-testid="pv-bp-sys" /></label>
        <span className="pv-bp-slash">/</span>
        <label className="pv-field"><span>Bottom number</span><input inputMode="numeric" maxLength={3} value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ""))} placeholder="80" data-testid="pv-bp-dia" /></label></div>
      <label className="pv-field"><span>Date</span><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <button type="button" className="pv-primary" disabled={!ok} onClick={() => onSave({ date, sys: s, dia: d })} data-testid="pv-bp-save">Save reading</button>
      <p className="pv-foot">Under 130/80 is the goal for most adults. A top number of 180 or more, or a bottom number of 120 or more, with chest pain, shortness of breath or trouble speaking, is an emergency: call 911.</p>
    </div>
  </Sheet>;
}

function DoneSheet({ id, current, onClose, onSave }: { id: ScreeningId; current?: number; onClose: () => void; onSave: (date: string, years: number) => void }) {
  const s = SCREENINGS[id];
  const [date, setDate] = useState(today());
  const [years, setYears] = useState(current ?? s.years);
  return <Sheet title={s.name} onClose={onClose} testId="pv-done-sheet">
    <div className="pv-sheet">
      <label className="pv-field"><span>When did you have it?</span><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} data-testid="pv-done-date" /></label>
      {s.options.length > 1 && <><p className="pv-section">Which one</p><div className="pv-chips" role="radiogroup" aria-label="Which test">{s.options.map((o) => <button key={o.label} type="button" role="radio" aria-checked={years === o.years} onClick={() => setYears(o.years)}>{o.label}</button>)}</div></>}
      <button type="button" className="pv-primary" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(date)} onClick={() => onSave(date, years)} data-testid="pv-done-save">Save</button>
    </div>
  </Sheet>;
}
