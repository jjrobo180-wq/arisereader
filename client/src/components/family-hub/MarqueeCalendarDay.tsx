// The Calendar's Day view in the Marquee look (the owner, Dec 30, 2026: "the theme needs to actually change the todo /
// calendar"; canvas "Arise To Do poster theme", boards "Calendar · night" and "Calendar · day"): the month small, the
// day huge in poster type, a strip of the week's seven days to pick from (a dot where something's on), how many
// events with "Add an event", then each event as a color poster block: its time big, its end, its name in poster type
// and a big icon. Each calendar keeps one poster color, so events stay easy to tell apart. It takes the place of the
// Agenda view while the hub is in Marquee, in every hub (FamilyCalendar is every hub's Calendar).
import { BriefcaseBusiness, CalendarDays, CheckSquare, Plane, Plus, Receipt } from "lucide-react";
import { marqueeDayName, marqueeTileFor, marqueeWeek } from "@shared/marquee";
import { clock12 } from "@shared/teacherHub";

export type MarqueeDayItem = { key: string; kind: "event" | "task" | "bill" | "trip" | "hub"; title: string; time: string; color: string; end?: string; where?: string };

const ICON = { event: CalendarDays, task: CheckSquare, bill: Receipt, trip: Plane, hub: BriefcaseBusiness } as const;
const fromIso = (d: string) => new Date(`${d}T12:00:00`);
const plusDays = (d: string, n: number) => { const x = fromIso(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

export function MarqueeCalendarDay({ today, picked, onPick, itemsOn, onAdd, onOpen }: {
  today: string; picked: string; onPick: (date: string) => void; itemsOn: (date: string) => MarqueeDayItem[]; onAdd: (date: string) => void; onOpen: (key: string) => void;
}) {
  const items = itemsOn(picked);
  const week = marqueeWeek(picked);
  return <section className="mqc-day" aria-label="Day" data-testid="marquee-calendar-day">
    <p className="mqc-month">{fromIso(picked).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
    <h2 className="mqc-big" data-testid="marquee-calendar-dayname">{marqueeDayName(picked, today)}</h2>
    <div className="mqc-week" role="group" aria-label="Pick a day">
      <button type="button" className="mqc-step" aria-label="Previous week" onClick={() => onPick(plusDays(picked, -7))}>‹</button>
      {week.map((d) => <button key={d} type="button" className="mqc-wd" aria-pressed={d === picked} aria-current={d === today ? "date" : undefined} onClick={() => onPick(d)}
        aria-label={fromIso(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} data-testid={`marquee-day-${d}`}>
        <span className="mqc-wd-name">{fromIso(d).toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}</span>
        <span className="mqc-wd-num">{Number(d.slice(8))}</span>
        <span className="mqc-wd-dot" data-on={itemsOn(d).length > 0 ? "" : undefined} aria-hidden />
      </button>)}
      <button type="button" className="mqc-step" aria-label="Next week" onClick={() => onPick(plusDays(picked, 7))}>›</button>
    </div>
    <div className="mqc-countrow">
      <h3 className="mqc-count">{items.length === 1 ? "1 event" : `${items.length} events`}</h3>
      <button type="button" className="mqc-add" onClick={() => onAdd(picked)} data-testid="marquee-calendar-add"><Plus aria-hidden />Add an event</button>
    </div>
    {items.length ? <ul className="mqc-events">{items.map((it) => { const t = marqueeTileFor(it.color || it.kind); const Icon = ICON[it.kind];
      return <li key={it.key}><button type="button" className="mqc-event" style={{ background: t.bg }} onClick={() => onOpen(it.key)} data-testid="marquee-calendar-event">
        <Icon className="mqc-event-art" style={{ color: t.ink }} aria-hidden />
        <span className="mqc-event-when"><span className="mqc-event-time" data-allday={it.time ? undefined : ""}>{it.time ? clock12(it.time).replace(/ ?[AP]M$/, "") : "All day"}</span>{it.end && <span className="mqc-event-end">{clock12(it.end)}</span>}</span>
        <span className="mqc-event-what"><span className="mqc-event-title">{it.title}</span>{it.where && <span className="mqc-event-where">{it.where}</span>}</span>
      </button></li>; })}</ul>
      : <div className="mqc-empty"><p className="mqc-empty-big">Wide open</p><p className="mqc-empty-line">Nothing on this day yet.</p></div>}
  </section>;
}
