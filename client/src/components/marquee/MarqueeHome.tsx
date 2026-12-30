// Marquee's Home (the owner, Dec 29, 2026: "add this as a theme looking exactly like what the prototype is"; canvas
// "Arise To Do poster theme", screen 1). A hub pill with search and the bell, the date and a big poster hello, a green
// banner with what's left today, the next three to-dos to tick off, and every plugin as a poster tile with its big
// icon, like the Plugin Store's posters. The same in LifeHub, FamilyHub and WorkHub, on a phone and a computer; night
// is the prototype, day is the same in black on paper white (marquee.css). Worked out in shared/marquee.ts.
import type { ReactNode } from "react";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import type { HubSwitchCurrent } from "@/components/HubSwitch";
import { SpotHubPill } from "@/components/spotlight/SpotlightHome";
import { splitMenuEssentials } from "@shared/menuGroups";
import { plainName } from "@shared/plainNames";
import { marqueeHello, marqueeTileFor, marqueeWhen, type marqueeToday } from "@shared/marquee";
import "@/marquee.css";

export default function MarqueeHome({ hubLabel, current, name, bell, onSearch, today, todayIso, onToggle, onTasks, apps, onOpen, below }: {
  hubLabel: string; current: HubSwitchCurrent;
  /** The person's first name for the hello, if there is one. */ name: string;
  bell?: () => ReactNode; onSearch: () => void;
  /** shared/marquee.ts marqueeToday, for today. */ today: ReturnType<typeof marqueeToday>; todayIso: string;
  onToggle: (id: string) => void; onTasks: () => void;
  /** The hub's plugins, as its menu lists them. */ apps: PhoneMenuItem[]; onOpen: (item: PhoneMenuItem) => void;
  /** Under the tiles (the "Add plugins" card, the trial note), drawn when Home is. */ below?: () => ReactNode;
}) {
  const now = new Date();
  const list = apps.filter((a) => a.id !== "home" && a.id !== "app-store" && a.id !== "store").map((a) => ({ ...a, label: plainName(a.label) }));
  const store = apps.find((a) => a.id === "app-store" || a.id === "store");
  const { essentials, rest } = splitMenuEssentials(list, (x) => x.id);
  const tiles = [...essentials, ...rest];
  const pct = today.total ? Math.round((today.done / today.total) * 100) : 0;
  return <div className="mq-home" data-testid="marquee-home" data-cg-skip="">
    <div className="mq-top">
      <SpotHubPill label={hubLabel} current={current} />
      <div className="mq-top-btns">
        <button type="button" className="mq-round" aria-label="Search" onClick={onSearch} data-testid="marquee-search">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </button>
        {bell && <span className="mq-round mq-bell">{bell()}</span>}
      </div>
    </div>
    <p className="mq-date">{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
    <h1 className="mq-type mq-hello" data-testid="home-greeting">{marqueeHello(now.getHours())}{name ? `, ${name}` : ""}</h1>

    <button type="button" className="mq-banner" onClick={onTasks} data-testid="marquee-banner">
      <svg className="mq-banner-art" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg>
      <span className="mq-type mq-banner-big">{today.banner}</span>
      <span className="mq-banner-line">{today.line}</span>
      <span className="mq-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
    </button>

    <div className="mq-head"><h2 className="mq-type">Up next</h2>
      <button type="button" className="mq-pill" onClick={onTasks}>All to-dos</button></div>
    {today.left.length ? <div className="mq-rows" data-testid="marquee-next">
      {today.left.slice(0, 3).map((t) => <button key={t.id} type="button" className="mq-row" onClick={() => onToggle(t.id)} aria-label={`Mark done: ${t.title}`}>
        <span className="mq-check" aria-hidden="true" />
        <span className="mq-row-text"><span className="mq-row-title">{t.title}</span><span className={`mq-row-when${marqueeWhen(t, todayIso) === "Overdue" ? " mq-late" : ""}`}>{marqueeWhen(t, todayIso)}</span></span>
      </button>)}
    </div> : <div className="mq-empty"><span className="mq-type">Wide open</span><span>Nothing left for today.</span></div>}

    <div className="mq-head"><h2 className="mq-type">Your hub</h2>
      {store && <button type="button" className="mq-pill mq-pill-on" onClick={() => onOpen(store)} data-testid="marquee-store">Plugin Store</button>}</div>
    <div className="mq-tiles" data-testid="marquee-tiles">
      {tiles.map((a) => { const c = marqueeTileFor(a.id);
        return <button key={a.id} type="button" className="mq-tile" style={{ background: c.bg, color: c.ink }} onClick={() => onOpen(a)} data-testid={`marquee-tile-${a.id}`}>
          <span className="mq-tile-art" aria-hidden="true">{a.icon}</span>
          {!!a.badge && <span className="mq-tile-badge">{a.badge}</span>}
          <span className="mq-type mq-tile-name">{a.label}</span>
        </button>; })}
    </div>
    {below && <div className="mq-below">{below()}</div>}
  </div>;
}
