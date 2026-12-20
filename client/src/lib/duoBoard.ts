// What the Todo Super App iPhone widgets draw (native/widget-extension/DuoDesigns.swift): the 40 designs for
// small, medium, large and the Lock Screen all read this one "board" of the person's tasks: the counts, the
// tasks that matter now, this week and this month. Sent as a slot named "duo.board" next to the other slots.
// Pure (apart from publishDuoBoard), so it's tested.
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";
import { setAppBadge, watchWidgetActions, type WidgetTap } from "@/lib/widgets";
import { cleanLifeWidgets } from "@shared/lifeWidgets";

export type BoardTask = { id: string; title: string; due: string; time: string; done: boolean; listName?: string; completedAt?: string };
export type BoardList = { name: string; color: string; count: number };
export type DuoBoard = {
  date: string; weekday: string; month: string;
  open: number; today: number; todayDone: number; overdue: number; upcoming: number; done: number; asks: number;
  /** Which hub the board is from (the widget's Show choice: Work, Life or both). */
  hub: "life" | "work";
  tasks: { id: string; title: string; label: string; late: boolean; done: boolean; today: boolean; list: string; hub: "life" | "work" }[];
  week: { label: string; day: string; count: number; today: boolean; late: boolean; titles: string[] }[];
  lists: BoardList[];
  monthFirst: number; monthDays: number; monthToday: number; dots: number[];
};

const at = (d: string) => new Date(`${d}T12:00:00`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (d: string, n: number) => { const x = at(d); x.setDate(x.getDate() + n); return iso(x); };
const clock = (t: string) => { if (!/^\d{1,2}:\d{2}/.test(t)) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** When a task is due, said the way a widget has room for. */
function labelOf(t: BoardTask, today: string): string {
  if (!t.due) return t.done ? "Done" : "No date";
  if (t.due === today) return t.done ? "Done" : clock(t.time) || "Today";
  if (t.due === plus(today, -1)) return "Yesterday";
  if (t.due === plus(today, 1)) return `Tomorrow${t.time ? ` · ${clock(t.time)}` : ""}`;
  const d = at(t.due), days = Math.round((d.getTime() - at(today).getTime()) / 864e5);
  if (Math.abs(days) < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function duoBoard(tasks: BoardTask[], lists: { name: string; color: string; count: number }[], today: string, asks = 0, hub: "life" | "work" = "life"): DuoBoard {
  const open = tasks.filter((t) => !t.done);
  const late = open.filter((t) => t.due && t.due < today).sort((a, b) => (a.due + a.time).localeCompare(b.due + b.time));
  const dueToday = tasks.filter((t) => t.due === today);
  const todayOpen = dueToday.filter((t) => !t.done).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const todayDone = dueToday.filter((t) => t.done);
  const later = open.filter((t) => t.due && t.due > today).sort((a, b) => (a.due + a.time).localeCompare(b.due + b.time));
  const undated = open.filter((t) => !t.due);
  const pick = [...late, ...todayOpen, ...todayDone, ...later, ...undated].slice(0, 10);
  const d = at(today), dow = (d.getDay() + 6) % 7, monday = plus(today, -dow);
  const week = [0, 1, 2, 3, 4].map((i) => {
    const day = plus(monday, i), on = open.filter((t) => t.due === day);
    return { label: at(day).toLocaleDateString("en-US", { weekday: "short" }), day: String(at(day).getDate()), count: on.length, today: day === today, late: day < today && on.length > 0, titles: on.slice(0, 3).map((t) => cut(t.title, 28)) };
  });
  const first = new Date(d.getFullYear(), d.getMonth(), 1), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const ym = today.slice(0, 7);
  const dots = [...new Set(open.filter((t) => t.due.startsWith(ym)).map((t) => Number(t.due.slice(8, 10))))].sort((a, b) => a - b);
  return {
    hub,
    date: d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
    weekday: d.toLocaleDateString("en-US", { weekday: "long" }), month: d.toLocaleDateString("en-US", { month: "long" }),
    open: open.length, today: dueToday.length, todayDone: todayDone.length, overdue: late.length, upcoming: later.length,
    done: tasks.filter((t) => t.done).length, asks: Math.max(0, Math.round(asks) || 0),
    tasks: pick.map((t) => ({ id: t.id, title: cut(t.title, 60), label: labelOf(t, today), late: !t.done && !!t.due && t.due < today, done: t.done, today: t.due === today, list: cut(t.listName || "", 20), hub })),
    week, lists: lists.slice(0, 4).map((l) => ({ name: cut(l.name, 18), color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : "#7c6cf0", count: l.count })),
    monthFirst: first.getDay(), monthDays: days, monthToday: d.getDate(), dots,
  };
}

const PLUGIN = /arise.?widgets/i;
const sent = new Map<string, string>();
/** Saves a slot as it is (the board and the focus timer have their own shapes, not the simple slot's). */
export function publishRaw(slot: Record<string, unknown> & { id: string }): void {
  if (!isNativeApp() || !hasNativePlugin(PLUGIN)) return;
  const j = JSON.stringify(slot);
  if (sent.get(slot.id) === j) return;
  sent.set(slot.id, j);
  void nativeCall(PLUGIN, "AriseWidgets", "publish", { slots: [slot] }).catch(() => sent.delete(slot.id));
}

/** LifeHub's board is "duo.board", WorkHub's "duo.board.work"; each widget shows one or both (its Show choice). */
export function publishDuoBoard(board: DuoBoard): void {
  publishRaw({ id: board.hub === "work" ? "duo.board.work" : "duo.board", title: "Tasks", value: String(board.open), board });
}

/** The widget slot a hub's Done and Later taps come back under. */
export const tapSlot = (hub: "life" | "work") => (hub === "work" ? "duo.worktodos" : "duo.todos");

// Taps on the widgets come back all together, to whichever hub is open: the other hub's are kept here until
// that hub opens (both hubs run in the same app, so they share this storage).
const STASH = "duo-widget-taps";
const readStash = (): WidgetTap[] => { try { const v = JSON.parse(localStorage.getItem(STASH) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeStash = (t: WidgetTap[]) => { try { localStorage.setItem(STASH, JSON.stringify(t.slice(-200))); } catch { /* lost: the widget shows it again */ } };
/** Widget taps for this hub (`mine` picks them); the rest wait for the other hub. */
export function watchHubWidgetTaps(mine: (t: WidgetTap) => boolean, handle: (taps: WidgetTap[]) => void): () => void {
  const deliver = (taps: WidgetTap[]) => {
    const all = [...readStash(), ...taps];
    const own = all.filter(mine), rest = all.filter((t) => !mine(t));
    writeStash(rest);
    if (own.length) handle(own);
  };
  const stashed = readStash().filter(mine);
  if (stashed.length) deliver([]);
  return watchWidgetActions(deliver);
}

/** The focus timer, for the widgets that show it (the Live Activity has its own copy). */
export function publishFocusNow(focus: { id: string; title: string; startedAt: number; endsAt: number } | null): void {
  publishRaw({ id: "duo.focusnow", title: focus ? "Focus" : "", value: "", focus: focus ? { id: focus.id, title: cut(focus.title, 60), startedAt: focus.startedAt, endsAt: focus.endsAt } : null });
}

/** The links the Links widget shows (web links only: each button opens Safari). Pure, so it's tested. */
export function duoLinks(links: { id: string; title: string; url: string; emoji?: string }[]): { id: string; title: string; url: string; emoji: string }[] {
  return links
    .filter((l) => /^https?:\/\/[^\s]+$/i.test(String(l.url || "").trim()))
    .slice(0, 40)
    .map((l) => ({ id: String(l.id).slice(0, 80), title: cut(String(l.title || "").trim(), 40), url: String(l.url).trim().slice(0, 2000), emoji: String(l.emoji || "").slice(0, 8) }));
}

/** LifeHub's Link page is "duo.links", WorkHub's "duo.links.work" (the Links widget's Show choice picks one or both). */
export function publishDuoLinks(hub: "life" | "work", links: { id: string; title: string; url: string; emoji?: string }[]): void {
  const list = duoLinks(links);
  publishRaw({ id: hub === "work" ? "duo.links.work" : "duo.links", title: "Links", value: String(list.length), links: list });
}

/** The Life Score widgets (native/widget-extension/DuoScores.swift) read this one "duo.scores" slot (made by
 *  shared/lifeInsights.ts lifeWidgetData). */
/** Todo Super App's food and fitness widgets (native/widget-extension/DuoFit.swift): one slot, "duo.fit". */
export function publishFitWidgets(fit: import("@/lib/fitWidgets").FitWidgetData): void {
  publishRaw({ id: "duo.fit", title: "Health & Fitness", value: `${fit.food.left}`, fit });
}

/** Accountability, Chores and Sleep (native/widget-extension/DuoLife.swift): one slot, "duo.life". Each plugin sends its
 *  own part and the parts sent before are kept, so the widgets always have all three. */
const lifeParts: Omit<import("@shared/lifeWidgets").LifeWidgetData, "date"> = {};
export function publishLifeWidgets(part: Omit<import("@shared/lifeWidgets").LifeWidgetData, "date">): void {
  Object.assign(lifeParts, part);
  const d = new Date();
  const life = cleanLifeWidgets({ date: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), ...lifeParts });
  publishRaw({ id: "duo.life", title: "Life", value: life.acct ? `${life.acct.done}/${life.acct.due}` : "", life });
}

export function publishLifeScores(scores: ReturnType<typeof import("@shared/lifeInsights").lifeWidgetData>): void {
  publishRaw({ id: "duo.scores", title: "Life Score", value: `${scores.today}`, scores: {
    ...scores, next: cut(scores.next, 70), tip: cut(scores.tip, 80),
    left: scores.left.map((l) => ({ ...l, what: cut(l.what, 70) })),
  } });
  // And on the app icon, the way Messages shows unread ones (native/arise-widgets: setBadge).
  void setAppBadge(scores.leftCount);
}
