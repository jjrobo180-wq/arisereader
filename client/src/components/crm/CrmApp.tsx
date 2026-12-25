// Arise CRM (Dec 24, 2026): the owner's pick, the "Executive" Home refined to look like Apple made it. A dark panel
// with the greeting and today's agenda, and on the right the month's numbers, revenue won, priorities and the largest
// deals; plus a deal board and contacts. A premium plugin in every hub (#/pro?app=crm, opened inside the hub by
// pages/ProApps.tsx). Saved to the person's account (app data "crm"). The rules: shared/ariseCrm.ts. Look: crm.css.
import "./crm.css";
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { Sheet, newId, useToast } from "@/components/premium-kit/kit";
import {
  OPEN_STAGES, STAGES, STAGE_LABEL, agenda, chartPaths, cleanCrm, daySummary, emptyCrm, greeting, homeKpis, largestOpen, localDay, monogram, moveDeal,
  priorities, removeContact, removeDeal, revenueByMonth, sampleCrm, searchCrm, shortDate, stageTotals, timeLabel, toggleTask, usd, usdShort,
  type Contact, type CrmData, type Deal, type Meeting, type Stage, type Task,
} from "@shared/ariseCrm";

type View = "overview" | "deals" | "contacts";
type Open = { kind: "deal"; id: string | null; stage?: Stage } | { kind: "contact"; id: string | null } | { kind: "task" } | { kind: "meeting" } | { kind: "log" } | null;

/** Re-renders each minute, so "next" in the agenda and the greeting move on by themselves. */
function useMinute() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 30_000); return () => window.clearInterval(t); }, []);
  return now;
}

export default function CrmApp({ start = "overview" }: { start?: View } = {}) {
  const { data, setData, loaded } = useAppData<CrmData>("crm", cleanCrm);
  const { user } = useAuth();
  const now = useMinute();
  const today = localDay(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [view, setView] = useState<View>(start);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const { say, node: toast } = useToast();
  const update = (fn: (d: CrmData) => CrmData) => setData((d) => cleanCrm(fn(d)));
  const first = ((user as any)?.displayName || (user as any)?.name || "").trim().split(/\s+/)[0] || "";
  const empty = !data.deals.length && !data.contacts.length && !data.tasks.length && !data.meetings.length;

  const move = (id: string, stage: Stage) => {
    const d = data.deals.find((x) => x.id === id);
    update((x) => moveDeal(x, id, stage, today, new Date().toISOString(), newId));
    if (d && stage === "won") say(`Won: ${d.title || d.company}, ${usd(d.value)}.`);
  };

  if (!loaded && empty) return <div className="crm-root py-16 text-center crm-faint">Opening Arise CRM…</div>;
  return <div className="crm-root pk-root mx-auto max-w-6xl px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#5b3df5" }} data-testid="crm-app">
    <div className="crm-shell">
      <Panel first={first} data={data} today={today} nowMin={nowMin} hour={now.getHours()}
        onNewDeal={() => setOpen({ kind: "deal", id: null })} onLog={() => setOpen({ kind: "log" })} onAddMeeting={() => setOpen({ kind: "meeting" })} />
      <main className="crm-main">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em]">{view === "overview" ? "Overview" : view === "deals" ? "Deals" : "Contacts"}</h2>
          {view === "overview" && <span className="crm-faint text-[0.9375rem]">{now.toLocaleDateString("en-US", { month: "long" })}</span>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="crm-tabs" role="group" aria-label="CRM pages">
              {(["overview", "deals", "contacts"] as const).map((v) => <button key={v} type="button" className="crm-tab" aria-pressed={view === v} onClick={() => setView(v)} data-testid={`crm-tab-${v}`}>{v === "overview" ? "Overview" : v === "deals" ? "Deals" : "Contacts"}</button>)}
            </div>
            {view !== "overview" && <label className="crm-search w-48 sm:w-56">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="crm-faint" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={view === "deals" ? "Search deals" : "Search contacts"} aria-label={view === "deals" ? "Search deals" : "Search contacts"} data-testid="crm-search" />
            </label>}
          </div>
        </div>
        {view === "overview" && (empty
          ? <Welcome onSample={() => { update(() => sampleCrm(today, new Date().toISOString())); say("Sample deals added. Clear them any time in Deals."); }} onNewDeal={() => setOpen({ kind: "deal", id: null })} onContact={() => setOpen({ kind: "contact", id: null })} />
          : <Overview data={data} today={today} onToggle={(id) => update((x) => toggleTask(x, id, today))} onOpenDeal={(id) => setOpen({ kind: "deal", id })} onAddTask={() => setOpen({ kind: "task" })} onAllDeals={() => setView("deals")} />)}
        {view === "deals" && <Board data={data} q={q} onOpen={(id) => setOpen({ kind: "deal", id })} onNew={(stage) => setOpen({ kind: "deal", id: null, stage })} onMove={move}
          onClear={() => { if (window.confirm("Clear everything in your CRM? Deals, contacts, tasks, meetings and activity are all removed.")) { update(() => emptyCrm()); setView("overview"); say("Your CRM is empty again."); } }} />}
        {view === "contacts" && <Contacts data={data} q={q} onOpen={(id) => setOpen({ kind: "contact", id })} onNew={() => setOpen({ kind: "contact", id: null })} />}
      </main>
    </div>

    {open?.kind === "deal" && <DealSheet data={data} id={open.id} stage={open.stage} onClose={() => setOpen(null)} onMove={move}
      onSave={(d, isNew) => {
        const added = { ...d, closedOn: d.stage === "won" || d.stage === "lost" ? today : "" };
        update((x) => ({ ...x, deals: isNew ? [added, ...x.deals] : x.deals.map((y) => (y.id === d.id ? { ...d, stage: y.stage, closedOn: y.closedOn } : y)), activity: isNew ? [{ id: newId(), at: new Date().toISOString(), text: `New deal: ${d.title || d.company}`, dealId: d.id }, ...x.activity] : x.activity }));
        setOpen(null); say(isNew ? "Deal added." : "Deal saved.");
      }}
      onDelete={(id) => { update((x) => removeDeal(x, id)); setOpen(null); say("Deal deleted."); }} />}
    {open?.kind === "contact" && <ContactSheet data={data} id={open.id} onClose={() => setOpen(null)} onOpenDeal={(id) => setOpen({ kind: "deal", id })}
      onSave={(c, isNew) => { update((x) => ({ ...x, contacts: isNew ? [c, ...x.contacts] : x.contacts.map((y) => (y.id === c.id ? c : y)) })); setOpen(null); say(isNew ? "Contact added." : "Contact saved."); }}
      onDelete={(id) => { update((x) => removeContact(x, id)); setOpen(null); say("Contact deleted."); }} />}
    {open?.kind === "task" && <TaskSheet data={data} today={today} onClose={() => setOpen(null)} onSave={(t) => { update((x) => ({ ...x, tasks: [t, ...x.tasks] })); setOpen(null); say("Task added."); }} />}
    {open?.kind === "meeting" && <MeetingSheet today={today} onClose={() => setOpen(null)} onSave={(m) => { update((x) => ({ ...x, meetings: [...x.meetings, m] })); setOpen(null); say("Meeting added."); }} />}
    {open?.kind === "log" && <LogSheet data={data} onClose={() => setOpen(null)} onSave={(text, dealId) => { update((x) => ({ ...x, activity: [{ id: newId(), at: new Date().toISOString(), text, dealId }, ...x.activity] })); setOpen(null); say("Logged."); }} />}
    {toast}
  </div>;
}

// ─── The dark panel: greeting, today's agenda, two actions ──────────────────
function Panel({ first, data, today, nowMin, hour, onNewDeal, onLog, onAddMeeting }: { first: string; data: CrmData; today: string; nowMin: number; hour: number; onNewDeal: () => void; onLog: () => void; onAddMeeting: () => void }) {
  const items = agenda(data, today, nowMin);
  const date = new Date(`${today}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return <aside className="crm-panel" aria-label="Today">
    <div className="flex items-center gap-2.5">
      <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-[#5b3df5]" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg></span>
      <span className="text-[0.9375rem] font-semibold">Arise CRM</span>
    </div>
    <p className="mt-10 text-[0.9375rem] text-[#a1a1a6] lg:mt-16">{date}</p>
    <h1 className="mt-1.5 text-[2.125rem] font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-[2.375rem]" data-testid="crm-greeting">{greeting(hour)}{first ? <>,<br />{first}.</> : "."}</h1>
    <p className="mt-3.5 text-[0.9375rem] leading-relaxed text-[#a1a1a6]" data-testid="crm-summary">{daySummary(data, today, nowMin)}</p>

    <div className="mt-9 flex items-baseline justify-between lg:mt-11">
      <span className="text-[0.8125rem] font-semibold">Today</span>
      <button type="button" onClick={onAddMeeting} className="rounded-md px-1 text-[0.8125rem] text-[#a1a1a6] hover:text-white" data-testid="crm-add-meeting">{items.length ? `${items.length} ${items.length === 1 ? "event" : "events"} · Add` : "Add a meeting"}</button>
    </div>
    <div className="mt-2.5 grid gap-1" data-testid="crm-agenda">
      {items.length === 0 && <p className="py-3 text-[0.875rem] text-[#8e8e93]">Nothing on the calendar today.</p>}
      {items.map((m) => <div key={m.id} className="crm-agenda" data-state={m.state}>
        <span className="crm-num pt-px text-[0.8125rem]" style={{ color: m.state === "past" ? "#8e8e93" : "#d1d1d6" }}>{timeLabel(m.start)}</span>
        <span className="rounded-sm" style={{ background: m.state === "next" ? "#a294ff" : m.state === "past" ? "#48484a" : "#636366" }} aria-hidden="true" />
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-[0.9375rem] font-medium" style={{ color: m.state === "past" ? "#8e8e93" : "#f5f5f7" }}>
            <span className="truncate">{m.title}</span>
            {m.state === "next" && <span className="rounded-lg bg-[rgba(162,148,255,.18)] px-[7px] py-0.5 text-[0.6875rem] font-semibold text-[#c4baff]">Next</span>}
          </span>
          {m.who && <span className="mt-0.5 block truncate text-[0.8125rem] text-[#8e8e93]">{m.who}</span>}
        </span>
      </div>)}
    </div>

    <div className="mt-8 flex gap-2.5 lg:mt-auto lg:pt-8">
      <button type="button" className="crm-pill crm-pill-light flex-1" onClick={onNewDeal} data-testid="crm-new-deal">New deal</button>
      <button type="button" className="crm-pill crm-pill-glass flex-1 font-medium" onClick={onLog} data-testid="crm-log">Log activity</button>
    </div>
  </aside>;
}

// ─── Overview ───────────────────────────────────────────────────────────────
function Overview({ data, today, onToggle, onOpenDeal, onAddTask, onAllDeals }: { data: CrmData; today: string; onToggle: (id: string) => void; onOpenDeal: (id: string) => void; onAddTask: () => void; onAllDeals: () => void }) {
  const kpis = homeKpis(data, today);
  const months = revenueByMonth(data, today);
  const prio = priorities(data, today);
  const big = largestOpen(data);
  const company = (d: Deal) => d.company || data.contacts.find((c) => c.id === d.contactId)?.company || d.title;
  return <div className="crm-fade">
    <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-testid="crm-kpis">
      {kpis.map((k) => <div key={k.id} className="crm-card min-w-0 px-4 py-4 sm:px-5 sm:py-[1.125rem]">
        <div className="crm-sub truncate text-[0.8125rem]">{k.label}</div>
        <div className="crm-num mt-1.5 truncate text-[1.5rem] font-semibold tracking-[-0.03em] sm:text-[1.75rem] 2xl:text-[1.875rem]">{k.value}</div>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {k.change && <span className="crm-chip"><svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ transform: k.change.up ? undefined : "rotate(180deg)" }}><path d="M5 8.5v-7M2 4.5l3-3 3 3" /></svg>{k.change.text}</span>}
          <span className="crm-faint text-xs">{k.sub}</span>
        </div>
      </div>)}
    </div>
    <RevenueChart months={months} />
    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      <section className="crm-card px-2 pb-2 pt-4" aria-labelledby="crm-prio">
        <div className="flex items-baseline px-3.5 pb-1.5"><h3 id="crm-prio" className="text-[1.0625rem] font-semibold tracking-[-0.015em]">Priorities</h3><span className="crm-faint ml-auto text-[0.8125rem]">{prio.left} left</span><button type="button" onClick={onAddTask} className="crm-accent ml-3 text-[0.8125rem] font-medium" data-testid="crm-add-task">Add</button></div>
        {prio.list.length === 0 && <p className="crm-sub px-3.5 py-6 text-sm">You're all caught up. Add a task for what's next.</p>}
        {prio.list.map((t) => <TaskRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} />)}
      </section>
      <section className="crm-card px-2 pb-2 pt-4" aria-labelledby="crm-big">
        <div className="flex items-baseline px-3.5 pb-1.5"><h3 id="crm-big" className="text-[1.0625rem] font-semibold tracking-[-0.015em]">Largest deals</h3><button type="button" onClick={onAllDeals} className="crm-accent ml-auto text-[0.8125rem] font-medium">See all</button></div>
        {big.length === 0 && <p className="crm-sub px-3.5 py-6 text-sm">No open deals. Tap New deal to add one.</p>}
        {big.map((d) => <button key={d.id} type="button" className="crm-row h-[3.4375rem]" onClick={() => onOpenDeal(d.id)} data-testid="crm-big-deal">
          <span className="crm-mono">{monogram(company(d))}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{company(d)}</span><span className="crm-sub mt-px block truncate text-xs">{d.title && d.title !== company(d) ? `${d.title} · ` : ""}{STAGE_LABEL[d.stage]}</span></span>
          <span className="text-right"><span className="crm-num block text-sm font-semibold">{usd(d.value)}</span>{d.closeOn && <span className="crm-faint mt-px block text-xs">{shortDate(d.closeOn)}</span>}</span>
          <Chevron />
        </button>)}
      </section>
    </div>
  </div>;
}

function TaskRow({ t, today, onToggle }: { t: Task; today: string; onToggle: () => void }) {
  const late = !t.done && t.due < today;
  return <label className="crm-row h-11 cursor-pointer" data-testid="crm-task">
    <span className="crm-circle" data-on={t.done}>
      <input type="checkbox" checked={t.done} onChange={onToggle} aria-label={t.text} />
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg>
    </span>
    <span className={`min-w-0 flex-1 truncate text-sm ${t.done ? "crm-sub line-through" : ""}`}>{t.text}</span>
    <span className={`crm-num text-[0.8125rem] ${late ? "crm-late" : "crm-sub"}`}>{late ? "Overdue" : t.time ? timeLabel(t.time) : "Today"}</span>
  </label>;
}

function RevenueChart({ months }: { months: { month: string; label: string; value: number }[] }) {
  const values = months.map((m) => m.value);
  const p = useMemo(() => chartPaths(values), [values.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = values[values.length - 1], before = values[values.length - 2] ?? 0;
  const change = before > 0 ? Math.round(((last - before) / before) * 100) : null;
  const total = values.reduce((a, v) => a + v, 0);
  return <section className="crm-card mt-4 px-[1.375rem] pb-4 pt-5" aria-labelledby="crm-rev" data-testid="crm-chart">
    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <h3 id="crm-rev" className="text-[1.0625rem] font-semibold tracking-[-0.015em]">Revenue won</h3>
      <span className="crm-sub text-[0.8125rem]">{change === null ? (total ? `${usd(last)} this month` : "Won deals show here") : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% from ${months[months.length - 2].label}`}</span>
      <span className="crm-faint ml-auto hidden text-[0.8125rem] sm:inline">Last 6 months</span>
    </div>
    <div className="mt-3.5 flex">
      <div className="relative h-44 w-11 shrink-0" aria-hidden="true">{p.grid.map((g) => <span key={g.value} className="crm-faint crm-num absolute left-0 -translate-y-1/2 text-[0.6875rem]" style={{ top: `${(g.y / 180) * 100}%` }}>{usdShort(g.value)}</span>)}</div>
      <div className="relative h-44 flex-1">
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`Revenue won by month: ${months.map((m) => `${m.label} ${usd(m.value)}`).join(", ")}`}>
          <defs><linearGradient id="crm-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c-accent)" stopOpacity="0.16" /><stop offset="1" stopColor="var(--c-accent)" stopOpacity="0" /></linearGradient></defs>
          {p.grid.map((g) => <line key={g.value} x1="0" x2="600" y1={g.y} y2={g.y} stroke="var(--c-line)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
          <path d={p.area} fill="url(#crm-fill)" />
          <path d={p.line} fill="none" stroke="var(--c-accent)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] bg-[var(--c-card)]" style={{ left: `${(p.last.x / 600) * 100}%`, top: `${(p.last.y / 180) * 100}%`, borderColor: "var(--c-accent)", boxShadow: "0 0 0 6px color-mix(in srgb, var(--c-accent) 14%, transparent)" }} aria-hidden="true" />
        {last > 0 && <span className="crm-num crm-tip absolute whitespace-nowrap rounded-lg px-[9px] py-[5px] text-xs font-semibold" style={{ left: `${(p.last.x / 600) * 100}%`, top: `${(p.last.y / 180) * 100}%`, transform: "translate(calc(-100% - 10px), -150%)" }} aria-hidden="true">{usd(last)}</span>}
      </div>
    </div>
    <div className="crm-faint ml-11 mt-2 flex justify-between text-xs">{months.map((m) => <span key={m.month}>{m.label}</span>)}</div>
  </section>;
}

function Welcome({ onSample, onNewDeal, onContact }: { onSample: () => void; onNewDeal: () => void; onContact: () => void }) {
  return <div className="crm-card crm-fade mt-5 px-6 py-12 text-center" data-testid="crm-welcome">
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--c-chip)]"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg></span>
    <h3 className="mt-4 text-xl font-semibold tracking-[-0.02em]">Your sales, all in one place</h3>
    <p className="crm-sub mx-auto mt-1.5 max-w-md text-[0.9375rem] leading-relaxed">Add the deals you're working on and the people behind them. Your pipeline, this month's wins and your win rate add themselves up.</p>
    <div className="mt-6 flex flex-wrap justify-center gap-2.5">
      <button type="button" className="crm-pill crm-pill-accent" onClick={onNewDeal}>Add a deal</button>
      <button type="button" className="crm-pill crm-pill-quiet" onClick={onContact}>Add a contact</button>
      <button type="button" className="crm-pill crm-pill-quiet" onClick={onSample} data-testid="crm-sample">Try it with sample deals</button>
    </div>
  </div>;
}

// ─── Deals board ────────────────────────────────────────────────────────────
function Board({ data, q, onOpen, onNew, onMove, onClear }: { data: CrmData; q: string; onOpen: (id: string) => void; onNew: (s: Stage) => void; onMove: (id: string, s: Stage) => void; onClear: () => void }) {
  const [over, setOver] = useState<Stage | null>(null);
  const [closed, setClosed] = useState(false);
  const found = searchCrm(data, q).deals;
  const totals = stageTotals({ ...data, deals: found });
  const cols: readonly Stage[] = closed ? ["won", "lost"] : OPEN_STAGES;
  const drop = (s: Stage) => (e: DragEvent) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, s); };
  return <div className="crm-fade mt-5">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="crm-tabs" role="group" aria-label="Which deals"><button type="button" className="crm-tab" aria-pressed={!closed} onClick={() => setClosed(false)}>Open</button><button type="button" className="crm-tab" aria-pressed={closed} onClick={() => setClosed(true)} data-testid="crm-closed">Won and lost</button></div>
      <span className="crm-sub text-[0.8125rem]">{closed ? "" : `${usd(totals.reduce((a, t) => a + t.value, 0))} open · drag a deal to move it`}</span>
      <button type="button" className="crm-faint ml-auto text-[0.8125rem] hover:underline" onClick={onClear}>Clear CRM</button>
    </div>
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2" data-testid="crm-board">
      {cols.map((s) => {
        const xs = found.filter((d) => d.stage === s).sort((a, b) => b.value - a.value);
        const total = xs.reduce((a, d) => a + d.value, 0);
        return <section key={s} className="crm-col" data-over={over === s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))} onDrop={drop(s)} aria-label={STAGE_LABEL[s]} data-testid={`crm-col-${s}`}>
          <div className="flex items-baseline gap-2 px-1.5 pb-2.5 pt-1"><h3 className="text-sm font-semibold">{STAGE_LABEL[s]}</h3><span className="crm-faint text-xs">{xs.length}</span><span className="crm-sub crm-num ml-auto text-xs font-medium">{usd(total)}</span></div>
          <div className="grid gap-2">
            {xs.map((d) => <button key={d.id} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", d.id); e.dataTransfer.effectAllowed = "move"; }} className="crm-deal" onClick={() => onOpen(d.id)} data-testid="crm-deal">
              <span className="block truncate text-sm font-medium">{d.title || d.company}</span>
              {d.title && d.company && <span className="crm-sub mt-0.5 block truncate text-xs">{d.company}</span>}
              <span className="mt-2 flex items-center"><span className="crm-num text-sm font-semibold">{usd(d.value)}</span><span className={`ml-auto text-xs ${s !== "won" && s !== "lost" && d.closeOn && d.closeOn < localDay() ? "crm-late" : "crm-faint"}`}>{s === "won" || s === "lost" ? shortDate(d.closedOn) : d.closeOn ? `Closes ${shortDate(d.closeOn)}` : ""}</span></span>
            </button>)}
            {!closed && <button type="button" className="crm-faint rounded-lg py-2 text-[0.8125rem] font-medium hover:text-[var(--c-text)]" onClick={() => onNew(s)}>+ Add deal</button>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}

// ─── Contacts ───────────────────────────────────────────────────────────────
function Contacts({ data, q, onOpen, onNew }: { data: CrmData; q: string; onOpen: (id: string) => void; onNew: () => void }) {
  const xs = [...searchCrm(data, q).contacts].sort((a, b) => (a.name || a.company).localeCompare(b.name || b.company));
  return <div className="crm-fade mt-5">
    <section className="crm-card px-2 pb-2 pt-4">
      <div className="flex items-baseline px-3.5 pb-1.5"><h3 className="text-[1.0625rem] font-semibold tracking-[-0.015em]">People</h3><span className="crm-faint ml-2 text-[0.8125rem]">{xs.length}</span><button type="button" className="crm-accent ml-auto text-[0.8125rem] font-medium" onClick={onNew} data-testid="crm-new-contact">Add</button></div>
      {xs.length === 0 && <p className="crm-sub px-3.5 py-6 text-sm">{q ? "No one matches that." : "No contacts yet. Add the people you sell to."}</p>}
      {xs.map((c) => { const n = data.deals.filter((d) => d.contactId === c.id).length; return <button key={c.id} type="button" className="crm-row h-[3.4375rem]" onClick={() => onOpen(c.id)} data-testid="crm-contact">
        <span className="crm-mono">{monogram(c.name || c.company)}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.name || c.company}</span><span className="crm-sub mt-px block truncate text-xs">{[c.role, c.name ? c.company : ""].filter(Boolean).join(" · ")}</span></span>
        {n > 0 && <span className="crm-faint text-xs">{n} {n === 1 ? "deal" : "deals"}</span>}
        <Chevron />
      </button>; })}
    </section>
  </div>;
}

const Chevron = () => <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="#c7c7cc" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 1.5L6.5 6 2 10.5" /></svg>;
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="pk-label">{label}</span>{children}</label>;

// ─── Sheets ─────────────────────────────────────────────────────────────────
function DealSheet({ data, id, stage, onClose, onSave, onMove, onDelete }: { data: CrmData; id: string | null; stage?: Stage; onClose: () => void; onSave: (d: Deal, isNew: boolean) => void; onMove: (id: string, s: Stage) => void; onDelete: (id: string) => void }) {
  const was = id ? data.deals.find((d) => d.id === id) : undefined;
  const [d, setD] = useState<Deal>(() => was ?? { id: newId(), title: "", company: "", contactId: "", value: 0, stage: stage ?? "lead", closeOn: "", closedOn: "", note: "", createdAt: new Date().toISOString() });
  const [value, setValue] = useState(was ? String(was.value || "") : "");
  const live = was ? data.deals.find((x) => x.id === was.id) ?? was : null;
  const log = live ? data.activity.filter((a) => a.dealId === live.id).slice(0, 8) : [];
  const ok = !!(d.title.trim() || d.company.trim());
  const set = (p: Partial<Deal>) => setD((x) => ({ ...x, ...p }));
  return <Sheet title={was ? was.title || was.company : "New deal"} onClose={onClose} testId="crm-deal-sheet">
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ ...d, value: Number(value.replace(/[^0-9.]/g, "")) || 0 }, !was); }}>
      <Field label="Deal"><input className="pk-input" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Office plan, 30 seats" autoFocus={!was} data-testid="crm-deal-title" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company"><input className="pk-input" value={d.company} onChange={(e) => set({ company: e.target.value })} placeholder="Cedar & Co. Law" data-testid="crm-deal-company" /></Field>
        <Field label="Value"><input className="pk-input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="$0" data-testid="crm-deal-value" /></Field>
        <Field label="Contact"><select className="pk-input" value={d.contactId} onChange={(e) => { const c = data.contacts.find((x) => x.id === e.target.value); set({ contactId: e.target.value, company: d.company || c?.company || "" }); }}><option value="">No one yet</option>{data.contacts.map((c) => <option key={c.id} value={c.id}>{c.name || c.company}</option>)}</select></Field>
        <Field label="Expected close"><input className="pk-input" type="date" value={d.closeOn} onChange={(e) => set({ closeOn: e.target.value })} /></Field>
      </div>
      {!was && <Field label="Stage"><select className="pk-input" value={d.stage} onChange={(e) => set({ stage: e.target.value as Stage })}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></Field>}
      <Field label="Notes"><textarea className="pk-input" value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder="What they need, who decides, what's next" /></Field>
      {live && <div>
        <span className="pk-label">Stage</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stage">{STAGES.map((s) => <button key={s} type="button" className="pk-chip" aria-pressed={live.stage === s} onClick={() => onMove(live.id, s)} data-testid={`crm-stage-${s}`}>{STAGE_LABEL[s]}</button>)}</div>
      </div>}
      {log.length > 0 && <div><span className="pk-label">Activity</span><ul className="grid gap-1.5 text-sm">{log.map((a) => <li key={a.id} className="flex gap-2"><span className="pk-sub flex-1">{a.text}</span><span className="pk-faint shrink-0 text-xs">{shortDate(a.at.slice(0, 10))}</span></li>)}</ul></div>}
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="submit" className="pk-btn pk-primary flex-1" disabled={!ok} data-testid="crm-deal-save">{was ? "Save" : "Add deal"}</button>
        {was && <button type="button" className="pk-btn pk-danger" onClick={() => { if (window.confirm("Delete this deal?")) onDelete(was.id); }}>Delete</button>}
      </div>
    </form>
  </Sheet>;
}

function ContactSheet({ data, id, onClose, onSave, onDelete, onOpenDeal }: { data: CrmData; id: string | null; onClose: () => void; onSave: (c: Contact, isNew: boolean) => void; onDelete: (id: string) => void; onOpenDeal: (id: string) => void }) {
  const was = id ? data.contacts.find((c) => c.id === id) : undefined;
  const [c, setC] = useState<Contact>(() => was ?? { id: newId(), name: "", company: "", role: "", email: "", phone: "", createdAt: new Date().toISOString() });
  const set = (p: Partial<Contact>) => setC((x) => ({ ...x, ...p }));
  const deals = was ? data.deals.filter((d) => d.contactId === was.id) : [];
  const ok = !!(c.name.trim() || c.company.trim());
  return <Sheet title={was ? was.name || was.company : "New contact"} onClose={onClose} testId="crm-contact-sheet">
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(c, !was); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="pk-input" value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="Elena Cruz" autoFocus={!was} data-testid="crm-contact-name" /></Field>
        <Field label="Company"><input className="pk-input" value={c.company} onChange={(e) => set({ company: e.target.value })} placeholder="Cedar & Co. Law" /></Field>
        <Field label="Role"><input className="pk-input" value={c.role} onChange={(e) => set({ role: e.target.value })} placeholder="Office manager" /></Field>
        <Field label="Email"><input className="pk-input" type="email" value={c.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@company.com" /></Field>
        <Field label="Phone"><input className="pk-input" type="tel" value={c.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
      </div>
      {(c.email || c.phone) && was && <div className="flex flex-wrap gap-2">{c.email && <a className="pk-btn pk-second" href={`mailto:${c.email}`}>Email</a>}{c.phone && <a className="pk-btn pk-second" href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`}>Call</a>}</div>}
      {deals.length > 0 && <div><span className="pk-label">Deals</span><div className="grid gap-1">{deals.map((d) => <button key={d.id} type="button" className="pk-row pk-raised" onClick={() => onOpenDeal(d.id)}><span className="flex-1 truncate text-sm font-semibold">{d.title || d.company}</span><span className="pk-sub text-xs">{STAGE_LABEL[d.stage]} · {usd(d.value)}</span></button>)}</div></div>}
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="submit" className="pk-btn pk-primary flex-1" disabled={!ok} data-testid="crm-contact-save">{was ? "Save" : "Add contact"}</button>
        {was && <button type="button" className="pk-btn pk-danger" onClick={() => { if (window.confirm("Delete this contact? Their deals stay.")) onDelete(was.id); }}>Delete</button>}
      </div>
    </form>
  </Sheet>;
}

function TaskSheet({ data, today, onClose, onSave }: { data: CrmData; today: string; onClose: () => void; onSave: (t: Task) => void }) {
  const [t, setT] = useState<Task>({ id: newId(), text: "", dealId: "", due: today, time: "", done: false, doneOn: "" });
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }));
  return <Sheet title="New task" onClose={onClose} testId="crm-task-sheet">
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (t.text.trim()) onSave(t); }}>
      <Field label="Task"><input className="pk-input" value={t.text} onChange={(e) => set({ text: e.target.value })} placeholder="Send the contract" autoFocus data-testid="crm-task-text" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Due"><input className="pk-input" type="date" value={t.due} onChange={(e) => set({ due: e.target.value })} /></Field>
        <Field label="Time (optional)"><input className="pk-input" type="time" value={t.time} onChange={(e) => set({ time: e.target.value })} /></Field>
      </div>
      <Field label="Deal (optional)"><select className="pk-input" value={t.dealId} onChange={(e) => set({ dealId: e.target.value })}><option value="">None</option>{data.deals.filter((d) => d.stage !== "won" && d.stage !== "lost").map((d) => <option key={d.id} value={d.id}>{d.title || d.company}</option>)}</select></Field>
      <button type="submit" className="pk-btn pk-primary mt-1" disabled={!t.text.trim()} data-testid="crm-task-save">Add task</button>
    </form>
  </Sheet>;
}

function MeetingSheet({ today, onClose, onSave }: { today: string; onClose: () => void; onSave: (m: Meeting) => void }) {
  const [m, setM] = useState<Meeting>({ id: newId(), title: "", who: "", date: today, start: "", minutes: 30 });
  const set = (p: Partial<Meeting>) => setM((x) => ({ ...x, ...p }));
  const ok = !!(m.title.trim() && m.date && m.start);
  return <Sheet title="New meeting" onClose={onClose} testId="crm-meeting-sheet">
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(m); }}>
      <Field label="What"><input className="pk-input" value={m.title} onChange={(e) => set({ title: e.target.value })} placeholder="Pricing call" autoFocus data-testid="crm-meeting-title" /></Field>
      <Field label="With"><input className="pk-input" value={m.who} onChange={(e) => set({ who: e.target.value })} placeholder="Marcus Hill · Oakline Realty" /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Day"><input className="pk-input" type="date" value={m.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Starts"><input className="pk-input" type="time" value={m.start} onChange={(e) => set({ start: e.target.value })} data-testid="crm-meeting-start" /></Field>
        <Field label="Minutes"><select className="pk-input" value={m.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>
      </div>
      <button type="submit" className="pk-btn pk-primary mt-1" disabled={!ok} data-testid="crm-meeting-save">Add meeting</button>
    </form>
  </Sheet>;
}

function LogSheet({ data, onClose, onSave }: { data: CrmData; onClose: () => void; onSave: (text: string, dealId: string) => void }) {
  const [kind, setKind] = useState("Call");
  const [text, setText] = useState("");
  const [dealId, setDealId] = useState("");
  const full = `${kind}: ${text.trim()}`;
  return <Sheet title="Log activity" onClose={onClose} testId="crm-log-sheet">
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave(full, dealId); }}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind">{["Call", "Email", "Meeting", "Note"].map((k) => <button key={k} type="button" className="pk-chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}</div>
      <Field label="What happened"><textarea className="pk-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="18 minutes. Wants 30 seats and yearly billing." autoFocus data-testid="crm-log-text" /></Field>
      <Field label="Deal (optional)"><select className="pk-input" value={dealId} onChange={(e) => setDealId(e.target.value)}><option value="">None</option>{data.deals.map((d) => <option key={d.id} value={d.id}>{d.title || d.company}</option>)}</select></Field>
      <button type="submit" className="pk-btn pk-primary mt-1" disabled={!text.trim()} data-testid="crm-log-save">Log it</button>
    </form>
  </Sheet>;
}
