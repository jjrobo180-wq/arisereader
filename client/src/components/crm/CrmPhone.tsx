// Arise CRM on a phone (Dec 25, 2026; the owner: the phone version must be built for the phone, not the desktop
// stacked up). The same look as the "Executive" prototype: a dark graphite header with the greeting and what's up
// next, white cards on Apple's light grey, one purple accent. An iPhone tab bar (Home, Deals, Contacts) and a + for
// adding anything. Deals by stage with a stage picker you swipe; contacts in A–Z groups. Sheets and the data are the
// same as on a computer (CrmApp.tsx).
import { useMemo, useState } from "react";
import {
  OPEN_STAGES, STAGE_LABEL, agenda, daySummary, greeting, homeKpis, largestOpen, monogram, priorities, revenueByMonth, searchCrm, shortDate, timeLabel, usd,
  type CrmData, type Deal, type Stage,
} from "@shared/ariseCrm";
import { Bell, Chevron, RevenueChart, SampleBanner, TaskRow, Welcome } from "./CrmApp";

export type PhoneView = "overview" | "deals" | "contacts";
export type PhoneAdd = "deal" | "contact" | "task" | "meeting" | "log";

type Props = {
  data: CrmData; today: string; nowMin: number; hour: number; first: string; fullName: string; empty: boolean;
  view: PhoneView; onView: (v: PhoneView) => void; onClose?: () => void;
  onOpenDeal: (id: string) => void; onOpenContact: (id: string) => void; onNewDeal: (stage?: Stage) => void;
  onAdd: (what: PhoneAdd) => void; onToggleTask: (id: string) => void; onSample: () => void; onClear: () => void;
  /** Sample deals are in: show the way out. */
  demo?: boolean; onStartOwn?: () => void;
};

export default function CrmPhone(p: Props) {
  const [adding, setAdding] = useState(false);
  return <div className="crm-m" data-testid="crm-phone">
    <Hero {...p} />
    <div className="crm-m-body">
      {p.demo && p.onStartOwn && <SampleBanner onStartOwn={p.onStartOwn} />}
      {p.view === "overview" && (p.empty
        ? <Welcome onSample={p.onSample} onNewDeal={() => p.onNewDeal()} onContact={() => p.onAdd("contact")} />
        : <Home {...p} />)}
      {p.view === "deals" && <PhoneDeals {...p} />}
      {p.view === "contacts" && <PhoneContacts {...p} />}
    </div>

    <button type="button" className="crm-m-fab" aria-label="Add" aria-expanded={adding} onClick={() => setAdding(true)} data-testid="crm-m-add">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
    {adding && <AddSheet onClose={() => setAdding(false)} onPick={(w) => { setAdding(false); w === "deal" ? p.onNewDeal() : p.onAdd(w); }} />}

    <nav className="crm-m-tabs" aria-label="Arise CRM">
      {([["overview", "Home", HomeIcon], ["deals", "Deals", DealsIcon], ["contacts", "Contacts", PeopleIcon]] as const).map(([v, label, Icon]) =>
        <button key={v} type="button" aria-current={p.view === v ? "page" : undefined} onClick={() => p.onView(v)} data-testid={`crm-m-tab-${v}`}><Icon />{label}</button>)}
    </nav>
  </div>;
}

// ─── The dark header ────────────────────────────────────────────────────────
function Hero(p: Props) {
  const [all, setAll] = useState(false);
  const items = agenda(p.data, p.today, p.nowMin);
  const next = items.find((m) => m.state === "next");
  const left = items.filter((m) => m.state !== "past").length;
  const date = new Date(`${p.today}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const open = p.data.deals.filter((d) => d.stage !== "won" && d.stage !== "lost");
  const home = p.view === "overview";
  return <header className="crm-m-hero" data-compact={!home}>
    <div className="flex items-center gap-2.5">
      {p.onClose && <button type="button" className="crm-back" onClick={p.onClose} aria-label="Close Arise CRM" data-testid="crm-close"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 2L3.5 6l4 4" /></svg></button>}
      <img src="/app-icons/todo.svg" alt="" className="h-6 w-6 rounded-md" />
      <span className="text-[15px] font-semibold">Todo Super App</span>
      <div className="ml-auto flex items-center gap-2">
        <Bell data={p.data} today={p.today} nowMin={p.nowMin} onOpenDeal={p.onOpenDeal} dark />
        <span className="crm-avatar !h-8 !w-8" aria-label={p.fullName || "You"} role="img">{monogram(p.fullName || "You")}</span>
      </div>
    </div>

    {home ? <>
      <p className="mt-6 text-[13px] text-[#a1a1a6]">{date}</p>
      <h1 className="mt-1 text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] text-white" data-testid="crm-greeting">{greeting(p.hour)}{p.first ? <>,<br />{p.first}.</> : "."}</h1>
      <p className="mt-2 text-[15px] leading-snug text-[#a1a1a6]" data-testid="crm-summary">{daySummary(p.data, p.today, p.nowMin)}</p>

      <div className="crm-m-next" data-testid="crm-agenda">
        {items.length === 0
          ? <div className="flex items-center gap-3"><span className="text-[15px] text-[#a1a1a6]">Nothing on the calendar today.</span><button type="button" className="ml-auto text-[15px] font-semibold text-[#c4baff]" onClick={() => p.onAdd("meeting")} data-testid="crm-add-meeting">Add</button></div>
          : <>
            <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setAll((a) => !a)} aria-expanded={all} data-testid="crm-m-agenda-toggle">
              <span className="w-[3px] self-stretch rounded-sm" style={{ background: next ? "#a294ff" : "#48484a" }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[.04em] text-[#a1a1a6]">{next ? <>Up next · <span className="crm-num">{timeLabel(next.start)}</span></> : "Today's done"}</span>
                <span className="mt-0.5 block truncate text-[17px] font-semibold text-white">{next ? next.title : `${items.length} ${items.length === 1 ? "meeting" : "meetings"} today`}</span>
                {next?.who && <span className="block truncate text-[13px] text-[#a1a1a6]">{next.who}</span>}
              </span>
              <span className="shrink-0 text-[13px] text-[#a1a1a6]">{left > 1 ? `+${left - 1}` : ""}</span>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#8e8e93" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" style={{ transform: all ? "rotate(180deg)" : undefined, transition: "transform .2s ease" }}><path d="M2.5 4.5L6 8l3.5-3.5" /></svg>
            </button>
            {all && <div className="mt-3 grid gap-1 border-t border-white/10 pt-2">
              {items.map((m) => <div key={m.id} className="crm-agenda !mx-0 !px-0 !py-2" data-state={m.state === "next" ? "plain" : m.state}>
                <span className="crm-num pt-px text-[13px]" style={{ color: m.state === "past" ? "#8e8e93" : "#d1d1d6" }}>{timeLabel(m.start)}</span>
                <span className="rounded-sm" style={{ background: m.state === "next" ? "#a294ff" : m.state === "past" ? "#48484a" : "#636366" }} aria-hidden="true" />
                <span className="min-w-0"><span className="block truncate text-[15px] font-medium" style={{ color: m.state === "past" ? "#8e8e93" : "#f5f5f7" }}>{m.title}</span>{m.who && <span className="block truncate text-[13px] text-[#8e8e93]">{m.who}</span>}</span>
              </div>)}
              <button type="button" className="py-2 text-left text-[15px] font-semibold text-[#c4baff]" onClick={() => p.onAdd("meeting")} data-testid="crm-add-meeting">Add a meeting</button>
            </div>}
          </>}
      </div>

      <div className="mt-3.5 flex gap-2.5">
        <button type="button" className="crm-pill crm-pill-light flex-1" onClick={() => p.onNewDeal()} data-testid="crm-new-deal">New deal</button>
        <button type="button" className="crm-pill crm-pill-glass flex-1 font-medium" onClick={() => p.onAdd("log")} data-testid="crm-log">Log activity</button>
      </div>
    </> : <>
      <h1 className="mt-5 text-[30px] font-semibold leading-tight tracking-[-0.03em] text-white">{p.view === "deals" ? "Deals" : "Contacts"}</h1>
      <p className="mt-0.5 text-[15px] text-[#a1a1a6]">{p.view === "deals" ? `${usd(open.reduce((a, d) => a + d.value, 0))} open in ${open.length} ${open.length === 1 ? "deal" : "deals"}` : `${p.data.contacts.length} ${p.data.contacts.length === 1 ? "person" : "people"}`}</p>
    </>}
  </header>;
}

// ─── Home ───────────────────────────────────────────────────────────────────
function Home(p: Props) {
  const kpis = homeKpis(p.data, p.today);
  const prio = priorities(p.data, p.today, 5);
  const big = largestOpen(p.data);
  return <div className="crm-fade grid grid-cols-1 gap-4">
    <div className="grid grid-cols-2 gap-3" data-testid="crm-kpis">
      {kpis.map((k) => <div key={k.id} className="crm-card min-w-0 px-4 py-3.5">
        <div className="crm-sub truncate text-[12px]">{k.label}</div>
        <div className="crm-num mt-1 truncate text-[22px] font-semibold tracking-[-0.03em]">{k.value}</div>
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          {k.change && <span className="crm-chip"><svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ transform: k.change.up ? undefined : "rotate(180deg)" }}><path d="M5 8.5v-7M2 4.5l3-3 3 3" /></svg>{k.change.text}</span>}
          <span className="crm-faint truncate text-[11px]">{k.sub}</span>
        </div>
      </div>)}
    </div>
    <RevenueChart months={revenueByMonth(p.data, p.today)} />
    <section className="crm-card px-1.5 pb-1.5 pt-3.5" aria-labelledby="crm-m-prio">
      <div className="flex items-baseline px-3.5 pb-1"><h3 id="crm-m-prio" className="text-[17px] font-semibold tracking-[-0.015em]">Priorities</h3><span className="crm-faint ml-auto text-[13px]">{prio.left} left</span><button type="button" onClick={() => p.onAdd("task")} className="crm-accent -my-2 ml-1 grid h-9 w-9 place-items-center text-[22px] font-light leading-none" aria-label="Add a task" data-testid="crm-add-task">+</button></div>
      {prio.list.length === 0 && <p className="crm-sub px-3.5 py-5 text-[15px]">You're all caught up.</p>}
      {prio.list.map((t) => <TaskRow key={t.id} t={t} today={p.today} onToggle={() => p.onToggleTask(t.id)} />)}
    </section>
    <section className="crm-card px-1.5 pb-1.5 pt-3.5" aria-labelledby="crm-m-big">
      <div className="flex items-baseline px-3.5 pb-1"><h3 id="crm-m-big" className="text-[17px] font-semibold tracking-[-0.015em]">Largest deals</h3><button type="button" onClick={() => p.onView("deals")} className="crm-accent ml-auto text-[15px] font-medium">See all</button></div>
      {big.length === 0 && <p className="crm-sub px-3.5 py-5 text-[15px]">No open deals yet.</p>}
      {big.map((d) => <DealRow key={d.id} d={d} data={p.data} onOpen={() => p.onOpenDeal(d.id)} sub={STAGE_LABEL[d.stage]} />)}
    </section>
  </div>;
}

function DealRow({ d, data, onOpen, sub }: { d: Deal; data: CrmData; onOpen: () => void; sub: string }) {
  const company = d.company || data.contacts.find((c) => c.id === d.contactId)?.company || d.title;
  return <button type="button" className="crm-row min-h-[60px] py-2" onClick={onOpen} data-testid="crm-big-deal">
    <span className="crm-mono !h-10 !w-10">{monogram(company)}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{company}</span><span className="crm-sub mt-px block truncate text-[13px]">{d.title && d.title !== company ? `${d.title} · ` : ""}{sub}</span></span>
    <span className="text-right"><span className="crm-num block text-[15px] font-semibold">{usd(d.value)}</span>{d.closeOn && <span className="crm-faint mt-px block text-[12px]">{shortDate(d.closeOn)}</span>}</span>
    <Chevron />
  </button>;
}

// ─── Deals: one stage at a time ─────────────────────────────────────────────
const PHONE_STAGES: readonly Stage[] = [...OPEN_STAGES, "won", "lost"];
function PhoneDeals(p: Props) {
  const [q, setQ] = useState("");
  const counts = useMemo(() => Object.fromEntries(PHONE_STAGES.map((s) => [s, p.data.deals.filter((d) => d.stage === s).length])), [p.data.deals]);
  const [stage, setStage] = useState<Stage>(() => OPEN_STAGES.find((s) => counts[s] > 0) ?? "lead");
  const found = q.trim() ? searchCrm(p.data, q).deals : p.data.deals.filter((d) => d.stage === stage);
  const xs = [...found].sort((a, b) => b.value - a.value);
  const total = xs.reduce((a, d) => a + d.value, 0);
  return <div className="crm-fade grid grid-cols-1 gap-3">
    <Search value={q} onChange={setQ} placeholder="Search deals" />
    {!q.trim() && <div className="crm-m-stages" role="tablist" aria-label="Stage">
      {PHONE_STAGES.map((s) => <button key={s} type="button" role="tab" aria-selected={stage === s} onClick={() => setStage(s)} data-testid={`crm-m-stage-${s}`}>{STAGE_LABEL[s]}<span>{counts[s]}</span></button>)}
    </div>}
    <section className="crm-card px-1.5 pb-1.5 pt-3.5" data-testid="crm-board">
      <div className="flex items-baseline px-3.5 pb-1"><h3 className="text-[17px] font-semibold tracking-[-0.015em]">{q.trim() ? "Results" : STAGE_LABEL[stage]}</h3><span className="crm-sub crm-num ml-auto text-[13px]">{xs.length} · {usd(total)}</span></div>
      {xs.length === 0 && <p className="crm-sub px-3.5 py-5 text-[15px]">{q.trim() ? "No deals match." : `No deals in ${STAGE_LABEL[stage]}.`}</p>}
      {xs.map((d) => <DealRow key={d.id} d={d} data={p.data} onOpen={() => p.onOpenDeal(d.id)} sub={q.trim() ? STAGE_LABEL[d.stage] : d.stage === "won" || d.stage === "lost" ? shortDate(d.closedOn) : d.closeOn ? `Closes ${shortDate(d.closeOn)}` : "No close date"} />)}
      {!q.trim() && stage !== "won" && stage !== "lost" && <button type="button" className="crm-row crm-accent h-12 text-[15px] font-medium" onClick={() => p.onNewDeal(stage)}>+ Add a deal to {STAGE_LABEL[stage]}</button>}
    </section>
    <p className="crm-faint px-2 text-center text-[13px]">Tap a deal to move it to another stage.</p>
    <button type="button" className="crm-faint mx-auto py-2 text-[13px]" onClick={p.onClear}>Clear CRM</button>
  </div>;
}

// ─── Contacts: A–Z ──────────────────────────────────────────────────────────
function PhoneContacts(p: Props) {
  const [q, setQ] = useState("");
  const xs = [...searchCrm(p.data, q).contacts].sort((a, b) => (a.name || a.company).localeCompare(b.name || b.company));
  const groups = new Map<string, typeof xs>();
  for (const c of xs) { const k = ((c.name || c.company).trim()[0] || "#").toUpperCase(); const key = /[A-Z]/.test(k) ? k : "#"; groups.set(key, [...(groups.get(key) ?? []), c]); }
  return <div className="crm-fade grid grid-cols-1 gap-3">
    <Search value={q} onChange={setQ} placeholder="Search contacts" />
    {xs.length === 0 && <section className="crm-card px-5 py-8 text-center"><p className="crm-sub text-[15px]">{q ? "No one matches that." : "No contacts yet. Add the people you sell to."}</p>{!q && <button type="button" className="crm-pill crm-pill-accent mt-4" onClick={() => p.onAdd("contact")}>Add a contact</button>}</section>}
    {Array.from(groups.entries()).map(([letter, cs]) => <section key={letter} aria-label={letter}>
      <h3 className="crm-sub px-4 pb-1.5 text-[13px] font-semibold">{letter}</h3>
      <div className="crm-card px-1.5 py-1.5">
        {cs.map((c) => { const n = p.data.deals.filter((d) => d.contactId === c.id).length; return <button key={c.id} type="button" className="crm-row min-h-[60px] py-2" onClick={() => p.onOpenContact(c.id)} data-testid="crm-contact">
          <span className="crm-mono !h-10 !w-10">{monogram(c.name || c.company)}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{c.name || c.company}</span><span className="crm-sub mt-px block truncate text-[13px]">{[c.role, c.name ? c.company : ""].filter(Boolean).join(" · ")}</span></span>
          {n > 0 && <span className="crm-faint text-[13px]">{n} {n === 1 ? "deal" : "deals"}</span>}
          <Chevron />
        </button>; })}
      </div>
    </section>)}
  </div>;
}

function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="crm-search !order-none !h-10 !w-full !rounded-xl">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6e6e73" strokeWidth="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="!text-[16px]" data-testid="crm-search" />
  </label>;
}

// ─── The + sheet ────────────────────────────────────────────────────────────
function AddSheet({ onClose, onPick }: { onClose: () => void; onPick: (w: PhoneAdd) => void }) {
  const rows: [PhoneAdd, string, string][] = [["deal", "New deal", "M3 7h18v12H3zM8 7V5h8v2"], ["contact", "New contact", "M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"], ["task", "Add a task", "M5 12l4 4 10-10"], ["meeting", "Add a meeting", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"], ["log", "Log activity", "M4 5h16v11H8l-4 4z"]];
  return <div className="crm-m-sheetback" onClick={onClose}>
    <div className="crm-m-sheet" role="dialog" aria-label="Add" onClick={(e) => e.stopPropagation()} data-testid="crm-m-addsheet">
      <span className="mx-auto mb-2 block h-1.5 w-10 rounded-full bg-[var(--c-line)]" aria-hidden="true" />
      {rows.map(([w, label, d]) => <button key={w} type="button" className="crm-row h-14 text-[17px]" onClick={() => onPick(w)} data-testid={`crm-m-add-${w}`}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--c-chip)]"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg></span>{label}
      </button>)}
      <button type="button" className="crm-pill crm-pill-quiet mt-2 w-full" onClick={onClose}>Cancel</button>
    </div>
  </div>;
}

const HomeIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 10.5L12 4l8.5 6.5V20a1 1 0 01-1 1H15v-6H9v6H4.5a1 1 0 01-1-1z" /></svg>;
const DealsIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></svg>;
const PeopleIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.8 3.6-5.5 6.5-5.5s5.5 1.7 6.5 5.5" /><path d="M16 4.8a3.3 3.3 0 010 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" /></svg>;
