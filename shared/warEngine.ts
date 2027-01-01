// The engine of every History plugin (shared/warList.ts): one war, told on the date it happened. It knows nothing about
// a particular war; each war is data (its dates, fronts, stories and stretches), so World War II, World War I, the Civil
// War, the Korean War and the Vietnam War all work the same. Plain logic, so the app, the server and the tests agree.
//
// A library may hold a few stories from just before the war began or just after it ended (the road to war, the peace):
// they are told on their own date, marked "Before the war" or "After the war", and never counted as a war day.

export type Level = "family" | "full";
export type WarEvent<F extends string = string> = { d: string; f: F; t: string; b: string; big?: true; mature?: true };
export type Phase = { from: string; to: string; title: string; text: string };
/** Where a date falls: in the war, or before or after it. */
export type Span = "before" | "war" | "after";

export type WarLibrary<F extends string = string> = {
  start: string; end: string;
  fronts: Record<F, string>;
  events: readonly WarEvent<F>[];
  /** The war in stretches, end to end, so every day of it can say where things stood. */
  phases: readonly Phase[];
  /** Where things stood on a story's day before the war began, and after it ended. */
  before?: { title: string; text: string };
  after?: { title: string; text: string };
  /** Questions to sit with, by front; `any` for a front with none of its own. */
  prompts: Partial<Record<F | "any", string[]>>;
};

const DAY = 86_400_000;
const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(at(d)) && iso(at(d)) === d;
export const addDays = (d: string, n: number) => iso(at(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const weekday = (d: string) => WEEKDAYS[new Date(at(d)).getUTCDay()];
export const monthName = (m: number) => MONTHS[m - 1] ?? "";
/** "November 29" */
export const monthDay = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
/** "Saturday, November 29, 1941" */
export const longDate = (d: string) => `${weekday(d)}, ${monthDay(d)}, ${d.slice(0, 4)}`;
/** "Sep 1, 1939" */
export const shortDate = (d: string) => `${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`;
export const fmt = (n: number) => n.toLocaleString("en-US");

/** A story's id: its date and the start of its title ("1941-12-07:pearl-harbor"). Saved stories and photos use it. */
export const eventId = (ev: Pick<WarEvent, "d" | "t">) => `${ev.d}:${ev.t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32)}`;
export const shown = (level: Level) => (ev: Pick<WarEvent, "mature">) => level === "full" || !ev.mature;

export type Near = { ev: WarEvent; days: number };
export type YearStory = {
  year: number; date: string;
  /** The day of the war (1 = the first). Before the war it's 0 or less, after it more than the war's days. */
  day: number;
  span: Span;
  weekday: string; phase: Phase;
  events: WarEvent[];
  /** A day with no story of its own points to the closest one. */
  near: Near | null;
  /** The next turning point after this day. */
  next: Near | null;
};

export type War = ReturnType<typeof makeWar>;

export function makeWar<F extends string>(lib: WarLibrary<F>) {
  const START = lib.start, END = lib.end;
  const FIRST = +START.slice(0, 4);
  /** Every day of the war, the first and last both counted. */
  const DAYS = daysBetween(START, END) + 1;
  const events = [...lib.events] as WarEvent[];
  const byDate = new Map<string, WarEvent[]>();
  for (const ev of events) byDate.set(ev.d, [...(byDate.get(ev.d) ?? []), ev]);
  const years = events.length ? [Math.min(FIRST, +events[0].d.slice(0, 4)), Math.max(+END.slice(0, 4), +events[events.length - 1].d.slice(0, 4))] : [FIRST, +END.slice(0, 4)];

  const spanOf = (date: string): Span => (date < START ? "before" : date > END ? "after" : "war");
  /** Which day of the war a date was (1 = the first), or null outside it. */
  const warDay = (date: string): number | null => (!isDay(date) || date < START || date > END ? null : daysBetween(START, date) + 1);
  /** The date of a war day number. */
  const warDate = (day: number) => addDays(START, Math.max(1, Math.min(DAYS, Math.round(day))) - 1);
  /** "Day 821", or "Before the war" / "After the war". */
  const dayLabel = (date: string) => { const s = spanOf(date); return s === "war" ? `Day ${fmt(warDay(date)!)}` : s === "before" ? "Before the war" : "After the war"; };

  const phaseOn = (date: string): Phase | null => {
    const p = lib.phases.find((x) => date >= x.from && date <= x.to);
    if (p) return p;
    const s = spanOf(date);
    if (s === "war") return null;
    const w = s === "before" ? lib.before ?? { title: "The road to war", text: "The war has not begun yet." } : lib.after ?? { title: "After the war", text: "The fighting is over." };
    return { from: s === "before" ? "0000-01-01" : addDays(END, 1), to: s === "before" ? addDays(START, -1) : "9999-12-31", ...w };
  };

  const eventsOn = (date: string, level: Level = "full") => (byDate.get(date) ?? []).filter(shown(level));

  /** The closest story to a date in the same year (within two weeks), for a day with none of its own. */
  function nearest(date: string, level: Level = "full", within = 14): Near | null {
    let best: Near | null = null;
    for (const ev of events) {
      if (!shown(level)(ev) || ev.d === date || ev.d.slice(0, 4) !== date.slice(0, 4)) continue;
      const days = daysBetween(date, ev.d);
      if (Math.abs(days) > within) continue;
      // Coming up beats an equally close one that's past: the reader can wait for it.
      if (!best || Math.abs(days) < Math.abs(best.days) || (Math.abs(days) === Math.abs(best.days) && days > 0)) best = { ev, days };
    }
    return best;
  }

  /** The next turning point after a date. */
  function nextBig(date: string, level: Level = "full"): Near | null {
    const ev = events.find((x) => x.big && x.d > date && shown(level)(x));
    return ev ? { ev, days: daysBetween(date, ev.d) } : null;
  }

  /** One date, told: where it falls, where things stood, what happened, what's next. A day of the war always has a
   *  story; a day before or after it only when something in the library happened on it. */
  function storyOf(date: string, level: Level = "full"): YearStory | null {
    if (!isDay(date)) return null;
    const span = spanOf(date);
    const events = eventsOn(date, level);
    if (span !== "war" && !events.length) return null;
    const phase = phaseOn(date);
    if (!phase) return null;
    return { year: +date.slice(0, 4), date, day: daysBetween(START, date) + 1, span, weekday: weekday(date), phase, events, near: events.length ? null : nearest(date, level), next: nextBig(date, level) };
  }

  /** This calendar day (month and day of `today`) in every year of the war, and on the road to it or after it when a
   *  story happened on that very date. */
  function sameDay(today: string, level: Level = "full"): YearStory[] {
    const md = today.slice(5, 10);
    const out: YearStory[] = [];
    for (let y = years[0]; y <= years[1]; y++) {
      if (md === "02-29" && (y % 4 || (y % 100 === 0 && y % 400))) continue;
      const s = storyOf(`${y}-${md}`, level);
      if (s) out.push(s);
    }
    return out;
  }

  /** The year to open on: one with a story of its own (a turning point first), else the latest. */
  function bestYear(stories: YearStory[]): number {
    const withBig = stories.find((s) => s.events.some((e) => e.big));
    return (withBig ?? stories.find((s) => s.events.length) ?? stories[stories.length - 1])?.year ?? FIRST;
  }

  /** Everything that happened on this calendar day across the war, by front. */
  function frontsOn(today: string, level: Level = "full"): { front: F; label: string; events: WarEvent[] }[] {
    const md = today.slice(5, 10);
    const all = events.filter((e) => e.d.slice(5, 10) === md && shown(level)(e));
    return (Object.keys(lib.fronts) as F[]).map((front) => ({ front, label: lib.fronts[front], events: all.filter((e) => e.f === front) })).filter((g) => g.events.length);
  }

  /** The turning points that fell in a month, any year. */
  const turningPoints = (month: number, level: Level = "full") =>
    events.filter((e) => e.big && +e.d.slice(5, 7) === month && shown(level)(e)).sort((a, b) => a.d.slice(8).localeCompare(b.d.slice(8)) || a.d.localeCompare(b.d));

  /** The war's milestones, for the timeline. */
  const milestones = (level: Level = "full") => events.filter((e) => e.big && shown(level)(e));

  /** A question to sit with, for a day: from its front, so it fits what happened. */
  function promptFor(story: YearStory): string {
    const ev = story.events[0] ?? story.near?.ev;
    const list = (ev && lib.prompts[ev.f as F]) || lib.prompts.any || Object.values<string[] | undefined>(lib.prompts).find((x) => x?.length) || ["What would you have done that day?"];
    return list[Math.abs(story.day) % list.length];
  }

  /* ---------------- day-by-day mode ---------------- */

  /** The first war year that has this month and day (World War II: September 1 on is 1939, anything before is 1940). */
  const firstWarYear = (md: string) => (`${FIRST}-${md}` >= START ? FIRST : FIRST + 1);
  /** Day-by-day mode: the day you started is Day 1 (START), and every real day moves forward one war day
   *  (Day 1, Day 2, Day 3…), independent of today's date in your year. Days the app wasn't opened still count,
   *  and it stops at the last day of the war. */
  function realTimeDate(start: string, today: string): string {
    if (!isDay(start) || !isDay(today)) return START;
    return warDate(Math.max(0, daysBetween(start, today)) + 1);
  }
  /** The start date that puts today on a given war date (for starting over on Day 1, or stepping to any day). */
  const startFor = (warDateWanted: string, today: string) => addDays(today, -((warDay(warDateWanted) ?? 1) - 1));

  return {
    START, END, DAYS, FRONTS: lib.fronts, EVENTS: events, PHASES: lib.phases,
    spanOf, warDay, warDate, dayLabel, phaseOn, eventsOn, nearest, nextBig, storyOf, sameDay, bestYear, frontsOn, turningPoints, milestones, promptFor,
    firstWarYear, realTimeDate, startFor,
    /** A story by its id (eventId), or undefined. */
    byId: (id: string) => events.find((e) => eventId(e) === id),
  };
}
