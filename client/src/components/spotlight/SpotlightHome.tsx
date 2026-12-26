// Spotlight on a phone (Dec 25, 2026; the owner: the first Spotlight was "trash", build the canvas "Spotlight theme"
// exactly). Home's top, the same in LifeHub, FamilyHub and WorkHub, each with its own numbers:
//   a dark band: the app's icon and name with the hub pill, the date, a big hello, one line on the day, today's
//   events, and New task / Quick note;
//   then Overview (This week, the bell, you), search, four cards of the hub's real numbers, and Up next.
// The rest of Home (whatever else the person keeps there) follows below. Styles: spotlight.css (.spot-*).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HUBS_OPEN_EVENT } from "@/lib/hubSpaces";
import { switchHub, type HubSwitchCurrent } from "@/components/HubSwitch";
import { useHubChips } from "@/components/family-hub/PhoneLookMenu";

export type SpotEvent = { id: string; title: string; when: string; color: string; onClick?: () => void };
export type SpotStat = {
  id: string; label: string; value: string; unit?: string;
  /** A small chip under the number ("↑ 3", "On budget"), with words after it ("vs last week"). */
  chip?: { text: string; tone?: "plain" | "good" | "bad" }; note?: string;
  /** A thin bar under the number (steps toward a goal), 0 to 1. */ bar?: number;
  onClick?: () => void;
};
export type SpotTask = { id: string; title: string; when: string; late?: boolean; onToggle: () => void; onOpen?: () => void };

export default function SpotlightHome(p: {
  hubLabel: string; date: string; hello: string; summary: string;
  /** The hub that's open, for the hub pill's menu (Life, Family, Work and your own hubs). */
  current: HubSwitchCurrent;
  events: SpotEvent[]; onAddEvent: () => void;
  onNewTask: () => void; onQuickNote: () => void;
  bell: ReactNode; initials: string; onYou: () => void; onSearch: () => void;
  stats: SpotStat[]; upNext: SpotTask[]; onSeeAll: () => void;
  /** Right under the band (the trial note), when there is one. */
  below?: ReactNode;
}) {
  const bleed = useBleed<HTMLDivElement>();
  return <div ref={bleed} className="spot-home spot-bleed" data-testid="spot-home">
    <section className="spot-band" data-testid="home-greeting">
      <div className="spot-row">
        <img src="/app-icons/todo.svg" alt="" className="spot-appicon" />
        <p className="spot-appname">Todo Super App</p>
        <SpotHubPill label={p.hubLabel} current={p.current} />
        {/* The bell at the top, beside the hub (the owner, Dec 25, 2026: "the notification bell needs to be at the top"). */}
        <span className="spot-bell spot-bell-top" data-testid="spot-bell">{p.bell}</span>
      </div>
      <p className="spot-date">{p.date}</p>
      <h1 className="spot-hello">{p.hello}</h1>
      <p className="spot-summary" data-testid="spot-summary">{p.summary}</p>
      <div className="spot-today-head"><h2>Today</h2><button type="button" onClick={p.onAddEvent} data-testid="spot-add-event">Add an event</button></div>
      <div className="spot-events" data-testid="spot-events">
        {p.events.length === 0 && <p className="spot-none">Nothing on the calendar.</p>}
        {p.events.slice(0, 3).map((e) => <button key={e.id} type="button" className="spot-event" onClick={e.onClick}>
          <span className="spot-event-bar" style={{ background: e.color }} aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="spot-event-title">{e.title}</span><span className="spot-event-when">{e.when}</span></span>
        </button>)}
      </div>
      <div className="spot-actions">
        <button type="button" className="spot-btn-light" onClick={p.onNewTask} data-testid="spot-new-task">New task</button>
        <button type="button" className="spot-btn-dark" onClick={p.onQuickNote} data-testid="spot-quick-note">Quick note</button>
      </div>
    </section>
    {p.below && <div className="spot-below">{p.below}</div>}

    <section className="spot-over">
      <div className="spot-over-head">
        <h2>Overview</h2><p>This week</p>
        <button type="button" className="spot-avatar" aria-label="You" onClick={p.onYou} data-testid="spot-you">{p.initials}</button>
      </div>
      <button type="button" className="spot-search" onClick={p.onSearch} data-testid="spot-search">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <span>Search tasks, notes and plugins</span>
      </button>
      <div className="spot-stats" data-testid="spot-stats">
        {p.stats.slice(0, 4).map((s) => <button key={s.id} type="button" className="spot-stat" onClick={s.onClick} data-testid={`spot-stat-${s.id}`}>
          <span className="spot-stat-label">{s.label}</span>
          <span className="spot-stat-value">{s.value}{s.unit && <span> {s.unit}</span>}</span>
          {s.bar !== undefined
            ? <span className="spot-stat-bar" aria-hidden="true"><span style={{ width: `${Math.round(Math.min(1, Math.max(0, s.bar)) * 100)}%` }} /></span>
            : (s.chip || s.note) && <span className="spot-stat-foot">{s.chip && <span className={`spot-chip spot-chip-${s.chip.tone ?? "plain"}`}>{s.chip.text}</span>}{s.note && <span className="spot-stat-note">{s.note}</span>}</span>}
        </button>)}
      </div>
      <div className="spot-next-head"><h2>Up next</h2><button type="button" onClick={p.onSeeAll} data-testid="spot-see-all">See all</button></div>
      <div className="spot-card spot-list" data-testid="spot-up-next">
        {p.upNext.length === 0 && <p className="spot-empty">Nothing left for today.</p>}
        {p.upNext.slice(0, 3).map((t) => <div key={t.id} className="spot-task">
          <button type="button" className="spot-circle" aria-label={`Done: ${t.title}`} onClick={t.onToggle} />
          <button type="button" className="spot-task-title" onClick={t.onOpen}>{t.title}</button>
          <span className={t.late ? "spot-late" : "spot-when"}>{t.when}</span>
        </div>)}
      </div>
    </section>
  </div>;
}

/** The hub pill: tapping it opens the hubs (Life, Family, Work, your own, and the open hub's sub-hubs), and one tap
 *  switches (the owner, Dec 25, 2026: "pressing Work does nothing like it's supposed to … switch the hubs"). New hub
 *  is at the bottom. */
export function SpotHubPill({ label, current }: { label: string; current: HubSwitchCurrent }) {
  const hubs = useHubChips(current);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const sub = hubs.find((h) => h.on)?.subs.find((k) => k.on);
  return <div className="spot-hubpick" ref={ref}>
    <button type="button" className="spot-pill" aria-haspopup="menu" aria-expanded={open} aria-label={`Switch hub, now ${label}`} onClick={() => setOpen((o) => !o)} data-testid="spot-hub">
      {label}<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .15s" }}><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {open && <div role="menu" aria-label="Switch hub" className="spot-menu spot-hubmenu" data-testid="spot-hub-menu">
      <p className="spot-menu-label">Switch hub</p>
      {hubs.map((h) => <Fragment key={h.id}>
        <a role="menuitem" href={h.href} aria-current={h.on && !sub ? "page" : undefined} onClick={(e) => { setOpen(false); switchHub(h.href as "#/workhub", e); }} data-testid={`spot-hub-${h.id}`}>
          <span className="spot-dot" style={{ background: h.color }} aria-hidden="true" /><span className="spot-menu-name">{h.name}</span>{h.on && !sub && <span className="spot-menu-check" aria-hidden="true">✓</span>}
        </a>
        {h.on && h.subs.map((k) => <a key={k.id} role="menuitem" href={k.href} aria-current={k.on ? "page" : undefined} className="spot-menu-sub" onClick={(e) => { setOpen(false); switchHub(k.href as "#/workhub", e); }} data-testid={`spot-hub-${k.id}`}>
          <span className="spot-dot" style={{ background: k.color }} aria-hidden="true" /><span className="spot-menu-name">{k.name}</span>{k.on && <span className="spot-menu-check" aria-hidden="true">✓</span>}
        </a>)}
      </Fragment>)}
      <span className="spot-menu-line" aria-hidden="true" />
      <button type="button" role="menuitem" onClick={() => { setOpen(false); window.dispatchEvent(new Event(HUBS_OPEN_EVENT)); }} data-testid="spot-hub-new">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg><span className="spot-menu-name">New hub</span>
      </button>
    </div>}
  </div>;
}

/** The band reaches the screen's own edges, whatever the page's side padding is on this phone (it stopped a few
 *  points short on an iPhone, Dec 25, 2026). */
export function useBleed<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // On a computer Spotlight sits in the page's white panel (spotlight.css), so it doesn't reach past it.
    if (!el.closest("[data-phone-look]")) return;
    const fit = () => {
      el.style.marginLeft = "0px"; el.style.marginRight = "0px";
      const r = el.getBoundingClientRect();
      if (!el.offsetWidth) return;
      const z = r.width / el.offsetWidth || 1;
      el.style.marginLeft = `${-r.left / z}px`;
      el.style.marginRight = `${-(document.documentElement.clientWidth - r.right) / z}px`;
      // The band and the parts under it are a touch smaller (zoom: .87, spotlight.css). iPhone Safari shrinks their
      // width with them, so they stopped 48px short of the right edge, a grey corner beside the band at the top (the
      // iPhone screen check, Dec 26, 2026): each is widened until it is as wide as the screen-wide box around it.
      const full = el.getBoundingClientRect().width;
      for (const kid of Array.from(el.children) as HTMLElement[]) {
        if (Number(getComputedStyle(kid).zoom || 1) === 1) continue;
        kid.style.width = "";
        const seen = kid.getBoundingClientRect().width, own = parseFloat(getComputedStyle(kid).width);
        if (seen > 0 && own > 0 && Math.abs(seen - full) > 1) kid.style.width = `${(own * full) / seen}px`;
      }
    };
    fit();
    window.addEventListener("resize", fit);
    const t = window.setTimeout(fit, 400);
    return () => { window.removeEventListener("resize", fit); window.clearTimeout(t); };
  }, []);
  return ref;
}
