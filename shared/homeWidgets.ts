// Family today and Groceries widgets (native/widget-extension/DuoLife.swift HomeFamilyView, HomeGroceryView), made
// for Apple HomeView's kitchen screen as much as the iPhone (the owner, Dec 13, 2026). HomeView has no App Store but
// shows iPhone widgets, so these are how Todo Super App gets there. Sent in the "duo.life" slot as `home`
// (lib/duoBoard.ts publishLifeWidgets), worked out here so the widgets only draw.
import { addDays, eventsOn, type Family } from "./familyHub";
import { clock12 } from "./dailyBrief";

export type HomeWidgetEvent = { id: string; time: string; title: string; who: string; color: string; past: boolean };
export type HomeWidget = {
  /** Today's events in order (up to 10); `more` is how many didn't fit. */
  events: HomeWidgetEvent[]; more: number;
  /** Tomorrow's first few. */
  tomorrow: HomeWidgetEvent[];
  /** Groceries still to get, by aisle (up to 20), and how many in all. */
  groceries: { id: string; name: string; qty: string; aisle: string }[]; groceryLeft: number;
};

const cut = (s: unknown, n: number) => { const t = String(s ?? "").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function homeWidget(f: Family, now: Date): HomeWidget {
  const today = dayOf(now), nowHm = hm(now);
  const color = (calendarId: string) => f.calendars.find((c) => c.id === calendarId)?.color || "#64748b";
  const who = (ids: string[]) => ids.map((id) => f.members.find((m) => m.id === id)?.emoji || "").filter(Boolean).slice(0, 4).join("");
  const row = (e: Family["events"][number], past: boolean): HomeWidgetEvent => ({
    id: cut(e.id, 60), time: e.time ? clock12(e.time) : "All day", title: cut(e.title, 40), who: who(e.memberIds || []), color: color(e.calendarId), past,
  });
  // An event is over once its end (or, without one, its start) has passed; all-day events last the day.
  const all = eventsOn(f, today).map((e) => row(e, !!e.time && (e.endTime || e.time) < nowHm));
  const tomorrow = eventsOn(f, addDays(today, 1)).slice(0, 3).map((e) => row(e, false));
  const open = f.groceries.filter((g) => !g.checked);
  const groceries = [...open].sort((a, b) => (a.aisle || "~").localeCompare(b.aisle || "~")).slice(0, 20)
    .map((g) => ({ id: cut(g.id, 60), name: cut(g.name, 30), qty: cut(g.qty, 10), aisle: cut(g.aisle, 20) }));
  return { events: all.slice(0, 10), more: Math.max(0, all.length - 10), tomorrow, groceries, groceryLeft: open.length };
}

/** A grocery checked off on the widget: marked as got (once; a second tap or one already checked does nothing). */
export function checkGroceryFromWidget(f: Family, id: string): Family {
  const g = f.groceries.find((x) => x.id === id);
  return g && !g.checked ? { ...f, groceries: f.groceries.map((x) => (x.id === id ? { ...x, checked: true } : x)) } : f;
}
