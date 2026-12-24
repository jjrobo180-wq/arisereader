// Arise Quit Coach (Dec 20, 2026): quit smoking, vaping or other nicotine, like Smoke Free. A premium plugin in every
// hub (#/pro?app=quit, opened inside the hub by pages/ProApps.tsx). Saved to the person's account (app data "quit").
// The rules are shared/quitCoach.ts; colours come from components/premium-kit/pk.css.
import { useEffect, useMemo, useRef, useState } from "react";
import { Award, BarChart3, BookHeart, CigaretteOff, Clock, DollarSign, Gift, HeartPulse, LifeBuoy, Phone, Plus, RotateCcw, Settings2, ShieldCheck, Sparkles, Trash2, Wind } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { AppHead, Empty, Seg, Sheet, newId, useToast } from "@/components/premium-kit/kit";
import {
  DISTRACTIONS, PRODUCTS, TRIGGERS, badges, cleanQuit, cravingDays, cravingHours, cutAllowance, durationWords, emptyQuit, lifeWords, localDay,
  milestonesFor, quitStats, rewardBank, triggerCounts, type Craving, type Product, type QuitData, type QuitSetup,
} from "@shared/quitCoach";

type Tab = "today" | "cravings" | "health" | "journal" | "rewards";
const money = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: n >= 100 ? 0 : 2 });
const MOODS = ["😣", "😕", "😐", "🙂", "😄"];

/** Re-renders every `ms`, so the counters tick. */
function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}

export default function QuitApp() {
  const { data, setData, loaded } = useAppData<QuitData>("quit", cleanQuit);
  const [tab, setTab] = useState<Tab>("today");
  const [sos, setSos] = useState(false);
  const [editPlan, setEditPlan] = useState(false);
  const { say, node: toast } = useToast();
  const update = (fn: (d: QuitData) => QuitData) => setData((d) => cleanQuit(fn(d)));

  if (!loaded && !data.setup) return <div className="pk-root py-16 text-center pk-faint" style={{ ["--pk-accent" as any]: "#0f9d76" }}>Opening Quit Coach…</div>;
  return <div className="pk-root mx-auto max-w-3xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#0f9d76" }} data-testid="quit-app">
    {!data.setup || editPlan
      ? <PlanSetup start={data.setup} onCancel={data.setup ? () => setEditPlan(false) : undefined} onReset={() => { if (window.confirm("Start over? This clears your plan, cravings, journal, reasons and rewards.")) { update(() => emptyQuit()); setEditPlan(false); say("Everything is cleared."); } }} onSave={(s) => { update((d) => ({ ...d, setup: s })); setEditPlan(false); say(data.setup ? "Your plan is updated." : "You're set. One day at a time."); }} />
      : <>
        <AppHead icon={<CigaretteOff className="h-6 w-6" />} title="Quit Coach" sub={`${PRODUCTS[data.setup.product].label} · ${data.setup.mode === "cut" ? "cutting down" : "quit plan"}`}
          right={<><button type="button" className="pk-btn pk-primary" onClick={() => setSos(true)} data-testid="quit-sos"><LifeBuoy className="h-4 w-4" />Craving help</button>
            <button type="button" className="pk-icon-btn" aria-label="Change my plan" onClick={() => setEditPlan(true)} data-testid="quit-edit-plan"><Settings2 className="h-5 w-5" /></button></>} />
        <Seg label="Quit Coach pages" value={tab} onChange={setTab} options={[
          { id: "today", label: "Today" }, { id: "cravings", label: "Cravings" }, { id: "health", label: "Health" }, { id: "journal", label: "Journal" }, { id: "rewards", label: "Rewards" },
        ]} />
        {tab === "today" && <Today data={data} update={update} say={say} onSos={() => setSos(true)} />}
        {tab === "cravings" && <Cravings data={data} update={update} say={say} />}
        {tab === "health" && <Health data={data} />}
        {tab === "journal" && <Journal data={data} update={update} say={say} />}
        {tab === "rewards" && <Rewards data={data} update={update} say={say} />}
      </>}
    {sos && data.setup && <Sos data={data} onClose={() => setSos(false)} onLog={(c) => { update((d) => ({ ...d, cravings: [...d.cravings, c] })); setSos(false); say(c.outcome === "resisted" ? "You beat that craving. That's real progress." : "Logged. A slip isn't the end: keep going."); }} />}
    {toast}
  </div>;
}

// ─── Setting up (or changing) the plan ───────────────────────────────────────
function PlanSetup({ start, onSave, onCancel, onReset }: { start: QuitSetup | null; onSave: (s: QuitSetup) => void; onCancel?: () => void; onReset: () => void }) {
  const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [product, setProduct] = useState<Product>(start?.product ?? "cigarettes");
  const [mode, setMode] = useState<"quit" | "cut">(start?.mode ?? "quit");
  const [when, setWhen] = useState(start ? toLocal(start.quitAt) : toLocal(new Date().toISOString()));
  const [weeks, setWeeks] = useState(2);
  const p = PRODUCTS[product];
  const [perDay, setPerDay] = useState(String(start?.perDay ?? p.perDay));
  const [perPack, setPerPack] = useState(String(start?.perPack ?? p.perPack));
  const [cost, setCost] = useState(String(start?.packCost ?? p.packCost));
  const pick = (x: Product) => { setProduct(x); if (!start) { setPerDay(String(PRODUCTS[x].perDay)); setPerPack(String(PRODUCTS[x].perPack)); setCost(String(PRODUCTS[x].packCost)); } };
  const save = () => {
    const now = new Date();
    const quitAt = mode === "cut" ? (start?.mode === "cut" ? start.quitAt : new Date(now.getTime() + weeks * 7 * 86_400_000).toISOString()) : new Date(when).toISOString();
    onSave({ product, mode, quitAt, perDay: Number(perDay) || p.perDay, perPack: Number(perPack) || p.perPack, packCost: Number(cost) || 0, ...(mode === "cut" ? { cutStart: start?.cutStart ?? now.toISOString() } : {}) });
  };
  return <div className="space-y-4" data-testid="quit-setup">
    <div className="pk-hero p-5">
      <span className="pk-icon mb-3 h-12 w-12"><CigaretteOff className="h-6 w-6" /></span>
      <h1 className="text-2xl font-black">{start ? "Change your plan" : "Let's make your quit plan"}</h1>
      <p className="pk-sub mt-1 text-sm">Quit Coach counts your time free, the money you keep and the health you get back, and helps you through every craving.</p>
    </div>
    <div className="pk-card space-y-4 p-5">
      <div><p className="pk-label">What are you quitting?</p>
        <div className="flex flex-wrap gap-2">{(Object.keys(PRODUCTS) as Product[]).map((x) => <button key={x} type="button" className="pk-chip" aria-pressed={product === x} onClick={() => pick(x)} data-testid={`quit-product-${x}`}>{PRODUCTS[x].label}</button>)}</div></div>
      <div><p className="pk-label">How?</p>
        <Seg label="Quit or cut down" value={mode} onChange={setMode} options={[{ id: "quit", label: "Stop on a set day" }, { id: "cut", label: "Cut down first" }]} /></div>
      {mode === "quit"
        ? <label className="block"><span className="pk-label">My quit time</span><input type="datetime-local" className="pk-input" value={when} onChange={(e) => setWhen(e.target.value)} data-testid="quit-when" /><span className="pk-faint mt-1 block text-xs">Already stopped? Put when you had your last one.</span></label>
        : start?.mode === "cut" ? <p className="pk-sub text-sm">Your plan reaches zero on {new Date(start.quitAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}.</p>
        : <label className="block"><span className="pk-label">Get to zero in</span>
          <select className="pk-input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} data-testid="quit-weeks">{[1, 2, 3, 4, 6, 8].map((w) => <option key={w} value={w}>{w} week{w === 1 ? "" : "s"}</option>)}</select>
          <span className="pk-faint mt-1 block text-xs">Each day you're allowed a little less, and it reaches zero on your quit day.</span></label>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className="pk-label">{p.units[0].toUpperCase() + p.units.slice(1)} a day</span><input inputMode="decimal" className="pk-input" value={perDay} onChange={(e) => setPerDay(e.target.value.replace(/[^\d.]/g, ""))} data-testid="quit-per-day" /></label>
        <label><span className="pk-label">In a {p.pack}</span><input inputMode="numeric" className="pk-input" value={perPack} onChange={(e) => setPerPack(e.target.value.replace(/[^\d]/g, ""))} /></label>
        <label><span className="pk-label">A {p.pack} costs ($)</span><input inputMode="decimal" className="pk-input" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))} data-testid="quit-cost" /></label>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {start && <button type="button" className="pk-btn pk-danger mr-auto" onClick={onReset}><Trash2 className="h-4 w-4" />Start over</button>}
        {onCancel && <button type="button" className="pk-btn pk-second" onClick={onCancel}>Cancel</button>}
        <button type="button" className="pk-btn pk-primary" onClick={save} data-testid="quit-save-plan">{start ? "Save my plan" : "Start my plan"}</button>
      </div>
    </div>
    <QuitlineCard />
  </div>;
}

function QuitlineCard() {
  return <div className="pk-card flex items-start gap-3 p-4 text-sm">
    <span className="pk-icon h-10 w-10"><Phone className="h-5 w-5" /></span>
    <div className="min-w-0"><p className="font-bold">Free help from a quit coach (US)</p>
      <p className="pk-sub">Call <a className="pk-accent-text font-bold underline" href="tel:18007848669">1-800-QUIT-NOW</a> (1-800-784-8669), or visit <a className="pk-accent-text font-bold underline" href="https://smokefree.gov" target="_blank" rel="noreferrer">smokefree.gov</a>. Talk to your doctor or pharmacist about nicotine replacement and other medicines that can double your chances.</p></div>
  </div>;
}

// ─── Today ───────────────────────────────────────────────────────────────────
function Today({ data, update, say, onSos }: { data: QuitData; update: (fn: (d: QuitData) => QuitData) => void; say: (m: string) => void; onSos: () => void }) {
  const now = useNow();
  const s = data.setup!;
  const st = quitStats(data, now);
  const p = PRODUCTS[s.product];
  const [slip, setSlip] = useState(false);
  const today = localDay(now);
  const allowed = cutAllowance(s, now), used = data.cutLog[today] ?? 0;
  const reason = data.reasons.length ? data.reasons[Math.floor(now / 60_000 / 20) % data.reasons.length] : null;
  const next = milestonesFor(s.product).find((m) => m.afterMs > st.freeMs);
  const prevAt = milestonesFor(s.product).filter((m) => m.afterMs <= st.freeMs).pop()?.afterMs ?? 0;
  return <div className="space-y-4">
    {st.upcoming && s.mode === "quit"
      ? <div className="pk-hero p-6 text-center" data-testid="quit-countdown"><p className="pk-sub text-sm font-bold uppercase tracking-wide">Your quit day is coming</p><p className="mt-2 text-4xl font-black">{durationWords(Date.parse(s.quitAt) - now)}</p><p className="pk-sub mt-2 text-sm">Get ready: tell a friend, clear out lighters and ashtrays, and list your reasons below.</p></div>
      : st.upcoming
        ? <div className="pk-hero p-6" data-testid="quit-cut-today">
          <p className="pk-sub text-sm font-bold uppercase tracking-wide">Cutting down · today</p>
          <p className="mt-1 text-4xl font-black">{used} <span className="pk-sub text-2xl">of {allowed} {p.units}</span></p>
          <div className="pk-bar mt-3"><span style={{ width: `${allowed ? Math.min(100, (used / allowed) * 100) : 100}%`, background: used > allowed ? "var(--pk-bad)" : undefined }} /></div>
          <p className="pk-sub mt-2 text-sm">{used > allowed ? "Over today's amount. Tomorrow is a fresh start." : `${allowed - used} left today. Zero on ${new Date(s.quitAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="pk-btn pk-second" onClick={() => update((d) => ({ ...d, cutLog: { ...d.cutLog, [today]: (d.cutLog[today] ?? 0) + 1 } }))} data-testid="quit-log-one"><Plus className="h-4 w-4" />I had one</button>
            {used > 0 && <button type="button" className="pk-btn pk-second" onClick={() => update((d) => ({ ...d, cutLog: { ...d.cutLog, [today]: Math.max(0, (d.cutLog[today] ?? 0) - 1) } }))}><RotateCcw className="h-4 w-4" />Undo</button>}
          </div>
        </div>
        : <div className="pk-hero p-6 text-center" data-testid="quit-free-time">
          <p className="pk-sub text-sm font-bold uppercase tracking-wide">{p.smoke ? "Smoke-free" : "Nicotine-free"} for</p>
          <p className="mt-2 text-4xl font-black tabular-nums sm:text-5xl">{durationWords(st.freeMs)}</p>
          <p className="pk-faint mt-1 text-sm">since {new Date(s.quitAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
        </div>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat icon={<DollarSign className="h-4 w-4" />} label="Money kept" value={money(st.saved)} testId="quit-saved" />
      <Stat icon={<ShieldCheck className="h-4 w-4" />} label={`${p.units[0].toUpperCase() + p.units.slice(1)} not used`} value={st.avoided.toLocaleString()} />
      {p.smoke ? <Stat icon={<Clock className="h-4 w-4" />} label="Life back (est.)" value={lifeWords(st.lifeMinutes)} /> : <Stat icon={<Clock className="h-4 w-4" />} label="Days free" value={String(st.days)} />}
      <Stat icon={<Award className="h-4 w-4" />} label="Cravings beaten" value={String(st.resisted)} />
    </div>
    {next && !st.upcoming && <div className="pk-card p-4"><div className="flex items-center gap-3"><span className="pk-icon h-10 w-10"><HeartPulse className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-sm font-bold">Next: {next.title}</p><p className="pk-sub text-sm">{next.text}</p></div><span className="pk-faint text-xs font-bold">in {durationWords(next.afterMs - st.freeMs)}</span></div>
      <div className="pk-bar mt-3"><span style={{ width: `${Math.min(100, ((st.freeMs - prevAt) / (next.afterMs - prevAt)) * 100)}%` }} /></div></div>}
    <div className="pk-card p-4">
      <div className="flex items-center justify-between gap-2"><p className="font-black">Why I'm quitting</p><ReasonAdd onAdd={(t) => update((d) => ({ ...d, reasons: [...d.reasons, { id: newId(), text: t }] }))} /></div>
      {reason ? <p className="mt-2 text-lg font-bold" data-testid="quit-reason">“{reason.text}”</p> : <p className="pk-sub mt-2 text-sm">Add your reasons: your kids, your lungs, the money, the smell. Quit Coach shows them when you need them most.</p>}
      {data.reasons.length > 1 && <ul className="mt-3 space-y-1">{data.reasons.map((r) => <li key={r.id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1">{r.text}</span><button type="button" className="pk-icon-btn h-8 w-8" aria-label={`Remove ${r.text}`} onClick={() => update((d) => ({ ...d, reasons: d.reasons.filter((x) => x.id !== r.id) }))}><Trash2 className="h-4 w-4" /></button></li>)}</ul>}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" className="pk-card pk-row" onClick={onSos}><span className="pk-icon h-11 w-11"><Wind className="h-5 w-5" /></span><span><span className="block font-bold">Having a craving?</span><span className="pk-sub block text-sm">Breathe, distract, and let it pass.</span></span></button>
      {s.mode === "quit" && !st.upcoming && <button type="button" className="pk-card pk-row" onClick={() => setSlip(true)} data-testid="quit-slip"><span className="pk-icon h-11 w-11"><RotateCcw className="h-5 w-5" /></span><span><span className="block font-bold">I slipped</span><span className="pk-sub block text-sm">It happens. Log it and keep going.</span></span></button>}
    </div>
    <QuitlineCard />
    {slip && <SlipSheet unit={p.units} onClose={() => setSlip(false)} onSave={(units, restart, trigger) => {
      update((d) => ({
        ...d, cravings: [...d.cravings, { id: newId(), at: new Date().toISOString(), strength: 4, trigger, outcome: "slipped", units, note: "" }],
        ...(restart && d.setup ? { setup: { ...d.setup, quitAt: new Date().toISOString() }, restarts: [...d.restarts, { at: new Date().toISOString(), from: d.setup.quitAt }] } : {}),
      }));
      setSlip(false); say(restart ? "Your clock starts again now. You've done it before, you can do it again." : "Logged. Your streak keeps going.");
    }} />}
  </div>;
}

function Stat({ icon, label, value, testId }: { icon: React.ReactNode; label: string; value: string; testId?: string }) {
  return <div className="pk-card p-4" data-testid={testId}><span className="pk-accent-text flex items-center gap-1.5 text-xs font-bold">{icon}{label}</span><p className="mt-1 truncate text-xl font-black tabular-nums">{value}</p></div>;
}

function ReasonAdd({ onAdd }: { onAdd: (t: string) => void }) {
  const [open, setOpen] = useState(false); const [t, setT] = useState("");
  if (!open) return <button type="button" className="pk-btn pk-second min-h-9 px-3" onClick={() => setOpen(true)} data-testid="quit-add-reason"><Plus className="h-4 w-4" />Add</button>;
  return <form className="flex w-full max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onAdd(t.trim()); setT(""); setOpen(false); } }}>
    <input autoFocus className="pk-input" value={t} onChange={(e) => setT(e.target.value)} placeholder="To see my grandkids grow up" maxLength={300} data-testid="quit-reason-input" />
    <button type="submit" className="pk-btn pk-primary">Add</button>
  </form>;
}

function SlipSheet({ unit, onSave, onClose }: { unit: string; onSave: (units: number, restart: boolean, trigger: string) => void; onClose: () => void }) {
  const [n, setN] = useState(1); const [restart, setRestart] = useState(false); const [trigger, setTrigger] = useState("");
  return <Sheet title="A slip, not a fall" onClose={onClose}>
    <p className="pk-sub text-sm">Most people who quit for good slipped along the way. What matters is the next one you don't have.</p>
    <label className="mt-4 block"><span className="pk-label">How many {unit}?</span>
      <div className="flex items-center gap-2"><button type="button" className="pk-btn pk-second w-12" onClick={() => setN(Math.max(1, n - 1))} aria-label="Fewer">−</button><span className="w-10 text-center text-xl font-black">{n}</span><button type="button" className="pk-btn pk-second w-12" onClick={() => setN(n + 1)} aria-label="More">+</button></div></label>
    <p className="pk-label mt-4">What set it off?</p>
    <div className="flex flex-wrap gap-2">{TRIGGERS.map((t) => <button key={t} type="button" className="pk-chip" aria-pressed={trigger === t} onClick={() => setTrigger(trigger === t ? "" : t)}>{t}</button>)}</div>
    <label className="mt-4 flex items-center gap-3 text-sm font-semibold"><input type="checkbox" className="pk-check" checked={restart} onChange={(e) => setRestart(e.target.checked)} />Start my clock again from now</label>
    <div className="mt-5 flex justify-end gap-2"><button type="button" className="pk-btn pk-second" onClick={onClose}>Cancel</button><button type="button" className="pk-btn pk-primary" onClick={() => onSave(n, restart, trigger)} data-testid="quit-slip-save">Log it</button></div>
  </Sheet>;
}

// ─── Craving help ────────────────────────────────────────────────────────────
function Sos({ data, onClose, onLog }: { data: QuitData; onClose: () => void; onLog: (c: Craving) => void }) {
  const [left, setLeft] = useState(180);
  const [done, setDone] = useState(false);
  const [strength, setStrength] = useState(3);
  const [trigger, setTrigger] = useState("");
  const [note, setNote] = useState("");
  const tips = useMemo(() => [...DISTRACTIONS].sort(() => Math.random() - 0.5).slice(0, 4), []);
  const started = useRef(Date.now());
  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => { const l = Math.max(0, 180 - Math.floor((Date.now() - started.current) / 1000)); setLeft(l); if (!l) setDone(true); }, 250);
    return () => window.clearInterval(t);
  }, [done]);
  // Breathe in 4 s, hold 4 s, out 6 s.
  const phaseAt = Math.floor((180 - left) % 14);
  const phase = phaseAt < 4 ? "Breathe in" : phaseAt < 8 ? "Hold" : "Breathe out";
  const scale = phaseAt < 4 ? 0.6 + (phaseAt / 4) * 0.4 : phaseAt < 8 ? 1 : 1 - ((phaseAt - 8) / 6) * 0.4;
  const reason = data.reasons.length ? data.reasons[Math.floor((180 - left) / 15) % data.reasons.length] : null;
  const log = (outcome: "resisted" | "slipped") => onLog({ id: newId(), at: new Date().toISOString(), strength, trigger, outcome, units: outcome === "slipped" ? 1 : 0, note: note.trim() });
  return <Sheet title="Craving help" onClose={onClose} testId="quit-sos-sheet">
    {!done ? <div className="text-center">
      <p className="pk-sub text-sm">Cravings usually pass in a few minutes. Stay with this one.</p>
      <div className="mx-auto my-6 grid h-44 w-44 place-items-center rounded-full" style={{ background: "var(--pk-soft)" }}>
        <div className="grid h-36 w-36 place-items-center rounded-full text-center transition-transform duration-1000 ease-in-out motion-reduce:transition-none" style={{ background: "var(--pk-accent)", color: "var(--pk-on-accent)", transform: `scale(${scale})` }}>
          <span className="text-base font-black">{phase}</span>
        </div>
      </div>
      <p className="text-3xl font-black tabular-nums" data-testid="quit-sos-timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
      {reason && <p className="mt-3 text-lg font-bold">“{reason.text}”</p>}
      <div className="mt-4 grid gap-2 text-left">{tips.map((t) => <p key={t} className="pk-raised px-4 py-3 text-sm font-semibold">{t}</p>)}</div>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" className="pk-btn pk-primary" onClick={() => setDone(true)} data-testid="quit-sos-passed">It passed</button>
        <a className="pk-btn pk-second" href="tel:18007848669"><Phone className="h-4 w-4" />Call a quit coach</a>
      </div>
    </div> : <div>
      <p className="text-lg font-black">How did it go?</p>
      <p className="pk-label mt-4">How strong was it?</p>
      <div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="pk-chip w-11 justify-center" aria-pressed={strength === n} onClick={() => setStrength(n)}>{n}</button>)}</div>
      <p className="pk-label mt-4">What set it off?</p>
      <div className="flex flex-wrap gap-2">{TRIGGERS.map((t) => <button key={t} type="button" className="pk-chip" aria-pressed={trigger === t} onClick={() => setTrigger(trigger === t ? "" : t)}>{t}</button>)}</div>
      <label className="mt-4 block"><span className="pk-label">A note (optional)</span><textarea className="pk-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></label>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="pk-btn pk-second" onClick={() => log("slipped")} data-testid="quit-sos-slipped">I gave in</button>
        <button type="button" className="pk-btn pk-primary" onClick={() => log("resisted")} data-testid="quit-sos-resisted">I beat it</button>
      </div>
    </div>}
  </Sheet>;
}

function Cravings({ data, update, say }: { data: QuitData; update: (fn: (d: QuitData) => QuitData) => void; say: (m: string) => void }) {
  const days = cravingDays(data.cravings, 14);
  const hours = cravingHours(data.cravings);
  const triggers = triggerCounts(data.cravings).slice(0, 6);
  const top = Math.max(1, ...days.map((d) => d.resisted + d.slipped));
  const topHour = Math.max(1, ...hours);
  const busiest = hours.indexOf(Math.max(...hours));
  const st = quitStats(data);
  const rate = data.cravings.length ? Math.round((st.resisted / data.cravings.length) * 100) : 0;
  if (!data.cravings.length) return <Empty icon={<BarChart3 className="h-6 w-6" />} title="No cravings logged yet" text="When a craving hits, tap Craving help. Quit Coach learns your triggers and your hardest hours, so you can plan for them." />;
  return <div className="space-y-4">
    <div className="grid grid-cols-3 gap-3"><Stat icon={<ShieldCheck className="h-4 w-4" />} label="Beaten" value={String(st.resisted)} /><Stat icon={<RotateCcw className="h-4 w-4" />} label="Slips" value={String(data.cravings.length - st.resisted)} /><Stat icon={<Sparkles className="h-4 w-4" />} label="Beaten rate" value={`${rate}%`} /></div>
    <div className="pk-card p-4"><p className="font-black">The last 2 weeks</p>
      <div className="mt-3 flex h-28 items-end gap-1" aria-label="Cravings each day">{days.map((d) => <div key={d.day} className="flex flex-1 flex-col justify-end" title={`${d.day}: ${d.resisted} beaten, ${d.slipped} slips`}>
        <span style={{ height: `${(d.slipped / top) * 100}%`, background: "var(--pk-bad)" }} className="block rounded-t" />
        <span style={{ height: `${(d.resisted / top) * 100}%`, background: "var(--pk-accent)" }} className="block rounded-t" /></div>)}</div>
      <p className="pk-faint mt-2 text-xs">Green: beaten. Red: slips.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="pk-card p-4"><p className="font-black">Your triggers</p>{triggers.length ? <ul className="mt-3 space-y-2">{triggers.map((t) => <li key={t.trigger}><div className="flex justify-between text-sm font-semibold"><span>{t.trigger}</span><span>{t.count}</span></div><div className="pk-bar mt-1"><span style={{ width: `${(t.count / triggers[0].count) * 100}%` }} /></div></li>)}</ul> : <p className="pk-sub mt-2 text-sm">Pick a trigger when you log a craving to see them here.</p>}</div>
      <div className="pk-card p-4"><p className="font-black">Hardest time of day</p><p className="pk-sub text-sm">Around {new Date(2000, 0, 1, busiest).toLocaleTimeString(undefined, { hour: "numeric" })}</p>
        <div className="mt-3 flex h-20 items-end gap-px">{hours.map((h, i) => <span key={i} className="flex-1 rounded-t" style={{ height: `${(h / topHour) * 100}%`, minHeight: 2, background: i === busiest ? "var(--pk-accent)" : "var(--pk-line)" }} />)}</div>
        <div className="pk-faint mt-1 flex justify-between text-[10px]"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div></div>
    </div>
    <div className="pk-card p-2"><p className="px-3 pt-2 font-black">Every craving</p>
      <ul>{[...data.cravings].reverse().slice(0, 60).map((c) => <li key={c.id} className="pk-row"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.outcome === "resisted" ? "var(--pk-accent)" : "var(--pk-bad)" }} />
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{c.outcome === "resisted" ? "Beaten" : `Slip${c.units > 1 ? ` (${c.units})` : ""}`}{c.trigger ? ` · ${c.trigger}` : ""} · strength {c.strength}</span><span className="pk-faint block truncate text-xs">{new Date(c.at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}{c.note ? ` · ${c.note}` : ""}</span></span>
        <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Delete" onClick={() => { update((d) => ({ ...d, cravings: d.cravings.filter((x) => x.id !== c.id) })); say("Deleted."); }}><Trash2 className="h-4 w-4" /></button></li>)}</ul></div>
  </div>;
}

function Health({ data }: { data: QuitData }) {
  const now = useNow(30_000);
  const s = data.setup!;
  const st = quitStats(data, now);
  const list = milestonesFor(s.product);
  const b = badges(data, now);
  return <div className="space-y-4">
    <div className="pk-card p-4"><p className="font-black">Your body is healing</p><p className="pk-faint text-xs">From the WHO's and the NHS's timelines for quitting{PRODUCTS[s.product].smoke ? " smoking" : " and what quit services describe for nicotine"}. Everyone is different.</p>
      <ol className="mt-4 space-y-3" data-testid="quit-milestones">{list.map((m) => { const got = st.freeMs >= m.afterMs; const prog = Math.min(1, st.freeMs / m.afterMs); return <li key={m.title} className="flex gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-black" style={{ background: got ? "var(--pk-accent)" : "var(--pk-raised)", color: got ? "var(--pk-on-accent)" : "var(--pk-faint)" }}>{got ? "✓" : `${Math.floor(prog * 100)}%`}</span>
        <div className="min-w-0 flex-1"><p className="text-sm font-black">{m.title}</p><p className="pk-sub text-sm">{m.text}</p>{!got && <div className="pk-bar mt-1.5"><span style={{ width: `${prog * 100}%` }} /></div>}</div></li>; })}</ol></div>
    <div className="pk-card p-4"><p className="font-black">Achievements</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{b.map((x) => <div key={x.id} className="pk-raised p-3 text-center" style={{ opacity: x.got ? 1 : 0.55 }}><Award className="mx-auto h-6 w-6" style={{ color: x.got ? "var(--pk-accent)" : "var(--pk-faint)" }} /><p className="mt-1 text-xs font-bold">{x.title}</p>{!x.got && <div className="pk-bar mt-1.5"><span style={{ width: `${x.progress * 100}%` }} /></div>}</div>)}</div></div>
  </div>;
}

function Journal({ data, update, say }: { data: QuitData; update: (fn: (d: QuitData) => QuitData) => void; say: (m: string) => void }) {
  const [mood, setMood] = useState(3); const [text, setText] = useState("");
  const today = localDay(Date.now());
  const done = data.journal.some((j) => localDay(Date.parse(j.at)) === today);
  return <div className="space-y-4">
    <form className="pk-card space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); update((d) => ({ ...d, journal: [...d.journal, { id: newId(), at: new Date().toISOString(), mood, text: text.trim() }] })); setText(""); say("Saved to your journal."); }}>
      <p className="font-black">{done ? "Another check-in" : "Today's check-in"}</p>
      <div className="flex gap-2" role="group" aria-label="How do you feel?">{MOODS.map((m, i) => <button key={m} type="button" className="pk-chip h-11 w-11 justify-center p-0 text-xl" aria-pressed={mood === i + 1} aria-label={`Mood ${i + 1} of 5`} onClick={() => setMood(i + 1)}>{m}</button>)}</div>
      <textarea className="pk-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="How's it going? What helped today?" maxLength={1000} data-testid="quit-journal-text" />
      <div className="flex justify-end"><button type="submit" className="pk-btn pk-primary" data-testid="quit-journal-save"><BookHeart className="h-4 w-4" />Save</button></div>
    </form>
    {data.journal.length ? <ul className="space-y-2">{[...data.journal].reverse().map((j) => <li key={j.id} className="pk-card flex gap-3 p-4"><span className="text-2xl">{MOODS[j.mood - 1]}</span><div className="min-w-0 flex-1"><p className="pk-faint text-xs font-bold">{new Date(j.at).toLocaleString(undefined, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>{j.text && <p className="mt-1 whitespace-pre-wrap text-sm">{j.text}</p>}</div>
      <button type="button" className="pk-icon-btn h-8 w-8" aria-label="Delete entry" onClick={() => update((d) => ({ ...d, journal: d.journal.filter((x) => x.id !== j.id) }))}><Trash2 className="h-4 w-4" /></button></li>)}</ul>
      : <p className="pk-sub text-center text-sm">Check in each day. Looking back shows how far you've come.</p>}
  </div>;
}

function Rewards({ data, update, say }: { data: QuitData; update: (fn: (d: QuitData) => QuitData) => void; say: (m: string) => void }) {
  const bank = rewardBank(data);
  const [name, setName] = useState(""); const [cost, setCost] = useState("");
  return <div className="space-y-4">
    <div className="pk-hero p-5"><p className="pk-sub text-sm font-bold">Ready to spend on yourself</p><p className="text-4xl font-black" data-testid="quit-bank">{money(bank)}</p><p className="pk-sub mt-1 text-sm">The money you haven't spent on {PRODUCTS[data.setup!.product].units}, less the rewards you've bought.</p></div>
    <form className="pk-card flex flex-wrap items-end gap-2 p-4" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; update((d) => ({ ...d, rewards: [...d.rewards, { id: newId(), name: name.trim(), cost: Number(cost) || 0 }] })); setName(""); setCost(""); }}>
      <label className="min-w-[12rem] flex-1"><span className="pk-label">Something to save for</span><input className="pk-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New running shoes" maxLength={80} data-testid="quit-reward-name" /></label>
      <label className="w-28"><span className="pk-label">Cost ($)</span><input inputMode="decimal" className="pk-input" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))} data-testid="quit-reward-cost" /></label>
      <button type="submit" className="pk-btn pk-primary"><Gift className="h-4 w-4" />Add</button>
    </form>
    {data.rewards.length ? <ul className="space-y-2">{data.rewards.map((r) => { const got = !!r.boughtAt; const pct = r.cost ? Math.min(100, (bank / r.cost) * 100) : 100; return <li key={r.id} className="pk-card p-4">
      <div className="flex items-center gap-3"><Gift className="h-5 w-5 shrink-0" style={{ color: "var(--pk-accent)" }} /><span className="min-w-0 flex-1 font-bold">{r.name}</span><span className="text-sm font-black">{money(r.cost)}</span>
        <button type="button" className="pk-icon-btn h-8 w-8" aria-label={`Remove ${r.name}`} onClick={() => update((d) => ({ ...d, rewards: d.rewards.filter((x) => x.id !== r.id) }))}><Trash2 className="h-4 w-4" /></button></div>
      {got ? <p className="pk-good mt-2 text-sm font-bold">Bought {new Date(r.boughtAt!).toLocaleDateString()} · you earned it</p>
        : <><div className="pk-bar mt-3"><span style={{ width: `${pct}%` }} /></div>
          <div className="mt-2 flex items-center justify-between gap-2"><span className="pk-sub text-sm">{pct >= 100 ? "You can afford it now!" : `${money(Math.max(0, r.cost - bank))} to go`}</span>
            {pct >= 100 && <button type="button" className="pk-btn pk-primary min-h-9" onClick={() => { update((d) => ({ ...d, rewards: d.rewards.map((x) => (x.id === r.id ? { ...x, boughtAt: new Date().toISOString() } : x)) })); say(`Enjoy your ${r.name}!`); }}>I bought it</button>}</div></>}
    </li>; })}</ul> : <p className="pk-sub text-center text-sm">Pick a treat. Watching the money pile up toward it helps on hard days.</p>}
  </div>;
}
