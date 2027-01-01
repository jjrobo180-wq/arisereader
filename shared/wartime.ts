// Wartime: relive World War II on the same day it happened. On November 29 it tells November 29 in 1939, 1940,
// 1941 and on; in real-time mode the war date always has today's date (January 1 is January 1, 1940), and it moves
// a day every real day and a year every real year, whether or not the app was opened. Everything here is
// plain logic over the library (shared/wartimeEvents.ts), so the app, the server and the tests agree.
// Drawn by client/src/components/Wartime.tsx (LifeHub, FamilyHub and WorkHub); the profile is kept on the
// account by server/wartime.ts.

import { FRONTS, WAR_EVENTS, type Front, type WarEvent } from "./wartimeEvents";
import { fillDaily, type DailySettings } from "./dailySettings";

export { FRONTS, WAR_EVENTS, type Front, type WarEvent };

export const WAR_START = "1939-09-01";
export const WAR_END = "1945-09-02";
const DAY = 86_400_000;
const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(at(d));
export const addDays = (d: string, n: number) => iso(at(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY);
/** 2,194: September 1, 1939 to September 2, 1945, both counted. */
export const WAR_DAYS = daysBetween(WAR_START, WAR_END) + 1;

/** Which day of the war a date was (1 = September 1, 1939), or null outside it. */
export function warDay(date: string): number | null {
  if (!isDay(date) || date < WAR_START || date > WAR_END) return null;
  return daysBetween(WAR_START, date) + 1;
}
/** The date of a war day number. */
export const warDate = (day: number) => addDays(WAR_START, Math.max(1, Math.min(WAR_DAYS, Math.round(day))) - 1);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const weekday = (d: string) => WEEKDAYS[new Date(at(d)).getUTCDay()];
export const monthName = (m: number) => MONTHS[m - 1] ?? "";
/** "November 29" */
export const monthDay = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
/** "Saturday, November 29, 1941" */
export const longDate = (d: string) => `${weekday(d)}, ${monthDay(d)}, ${d.slice(0, 4)}`;
export const fmt = (n: number) => n.toLocaleString("en-US");

/* ---------------- where the war stood ---------------- */

export type Phase = { from: string; to: string; title: string; text: string };
/** The war in fifteen stretches, so every day of it can say where things stood. */
export const PHASES: Phase[] = [
  { from: "1939-09-01", to: "1939-10-06", title: "Poland falls", text: "Germany and then the Soviet Union overrun Poland in five weeks. Britain and France are at war but do little to help." },
  { from: "1939-10-07", to: "1940-04-08", title: "The Phoney War", text: "In the West, the armies wait and almost nothing happens. At sea the U-boat war is real, and from November 30 the Soviet Union fights Finland in the Winter War." },
  { from: "1940-04-09", to: "1940-06-25", title: "Blitzkrieg in the West", text: "Germany takes Denmark, Norway, the Netherlands, Belgium and France in a few weeks. Britain's army escapes at Dunkirk." },
  { from: "1940-06-26", to: "1940-10-31", title: "Britain alone", text: "The Battle of Britain is fought in the skies over England. If the RAF loses, Germany can invade." },
  { from: "1940-11-01", to: "1941-06-21", title: "The Blitz and the desert", text: "German bombers hit British cities night after night. War spreads to Greece, the Balkans and the North African desert." },
  { from: "1941-06-22", to: "1941-12-06", title: "Barbarossa", text: "Germany drives deep into the Soviet Union toward Leningrad, Moscow and Kyiv. The United States is not yet at war." },
  { from: "1941-12-07", to: "1942-06-03", title: "Japan's lightning conquests", text: "After Pearl Harbor, Japan takes Hong Kong, Malaya, Singapore, the Philippines and the Dutch East Indies. America is at war on two oceans." },
  { from: "1942-06-04", to: "1942-11-07", title: "The tide begins to turn", text: "Midway stops Japan's navy. Marines fight on Guadalcanal, Germany is stuck at Stalingrad, and Rommel is held at El Alamein." },
  { from: "1942-11-08", to: "1943-05-13", title: "Stalingrad and North Africa", text: "The Allies land in North Africa and clear it. A whole German army is trapped and destroyed at Stalingrad." },
  { from: "1943-05-14", to: "1943-09-08", title: "Kursk, Sicily and Italy's fall", text: "Germany's last great attack in the East fails at Kursk. The Allies take Sicily and Mussolini falls." },
  { from: "1943-09-09", to: "1944-06-05", title: "The long road back", text: "A slow, bloody climb up Italy. Island by island across the Pacific. The Red Army pushes west, and bombers hit Germany day and night." },
  { from: "1944-06-06", to: "1944-12-15", title: "D-Day and liberation", text: "The Allies land in Normandy and free France and Belgium. In the East, the Red Army destroys a German army group; in the Pacific, the Philippines are invaded." },
  { from: "1944-12-16", to: "1945-01-25", title: "The Battle of the Bulge", text: "Germany's last gamble in the West, through the snowy Ardennes, is stopped at Bastogne and pushed back." },
  { from: "1945-01-26", to: "1945-05-08", title: "The end in Europe", text: "The Allies cross the Rhine and the Red Army reaches Berlin. In the Pacific, Marines fight on Iwo Jima and Okinawa." },
  { from: "1945-05-09", to: "1945-09-02", title: "The last months", text: "Germany has surrendered. Japan fights on until two atomic bombs and the Soviet attack bring the surrender." },
];
export const phaseOn = (date: string): Phase | null => PHASES.find((p) => date >= p.from && date <= p.to) ?? null;

/* ---------------- what a date holds ---------------- */

export type Level = "family" | "full";
const ID = (ev: WarEvent) => `${ev.d}:${ev.t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32)}`;
export const eventId = ID;
export const shown = (level: Level) => (ev: WarEvent) => level === "full" || !ev.mature;
const BY_DATE = new Map<string, WarEvent[]>();
for (const ev of WAR_EVENTS) BY_DATE.set(ev.d, [...(BY_DATE.get(ev.d) ?? []), ev]);

export const eventsOn = (date: string, level: Level = "full") => (BY_DATE.get(date) ?? []).filter(shown(level));

/** The closest story to a date in the same year (within two weeks), for a day with none of its own. */
export function nearest(date: string, level: Level = "full", within = 14): { ev: WarEvent; days: number } | null {
  let best: { ev: WarEvent; days: number } | null = null;
  for (const ev of WAR_EVENTS) {
    if (!shown(level)(ev) || ev.d === date || ev.d.slice(0, 4) !== date.slice(0, 4)) continue;
    const days = daysBetween(date, ev.d);
    if (Math.abs(days) > within) continue;
    // Coming up beats an equally close one that's past: the reader can wait for it.
    if (!best || Math.abs(days) < Math.abs(best.days) || (Math.abs(days) === Math.abs(best.days) && days > 0)) best = { ev, days };
  }
  return best;
}

export type YearStory = {
  year: number; date: string; day: number; weekday: string; phase: Phase;
  events: WarEvent[];
  /** A day with no story of its own points to the closest one. */
  near: { ev: WarEvent; days: number } | null;
  /** The next turning point after this day. */
  next: { ev: WarEvent; days: number } | null;
};

/** The next turning point after a date. */
export function nextBig(date: string, level: Level = "full"): { ev: WarEvent; days: number } | null {
  const ev = WAR_EVENTS.find((x) => x.big && x.d > date && shown(level)(x));
  return ev ? { ev, days: daysBetween(date, ev.d) } : null;
}

/** One war date, told: where it falls, where things stood, what happened, what's next. */
export function storyOf(date: string, level: Level = "full"): YearStory | null {
  const day = warDay(date);
  const phase = phaseOn(date);
  if (!day || !phase) return null;
  const events = eventsOn(date, level);
  return { year: +date.slice(0, 4), date, day, weekday: weekday(date), phase, events, near: events.length ? null : nearest(date, level), next: nextBig(date, level) };
}

/** This calendar day (month and day of `today`) in every year of the war. */
export function sameDay(today: string, level: Level = "full"): YearStory[] {
  const md = today.slice(5, 10);
  const out: YearStory[] = [];
  for (let y = 1939; y <= 1945; y++) {
    if (md === "02-29" && y % 4) continue;
    const s = storyOf(`${y}-${md}`, level);
    if (s) out.push(s);
  }
  return out;
}

/** The year to open on: one with a story of its own (a turning point first), else the latest. */
export function bestYear(stories: YearStory[]): number {
  const withBig = stories.find((s) => s.events.some((e) => e.big));
  return (withBig ?? stories.find((s) => s.events.length) ?? stories[stories.length - 1])?.year ?? 1941;
}

/** Everything that happened on this calendar day across the war, by front. */
export function frontsOn(today: string, level: Level = "full"): { front: Front; label: string; events: WarEvent[] }[] {
  const md = today.slice(5, 10);
  const all = WAR_EVENTS.filter((e) => e.d.slice(5, 10) === md && shown(level)(e));
  return (Object.keys(FRONTS) as Front[]).map((front) => ({ front, label: FRONTS[front], events: all.filter((e) => e.f === front) })).filter((g) => g.events.length);
}

/** The turning points that fell in a month, any year. */
export const turningPoints = (month: number, level: Level = "full") =>
  WAR_EVENTS.filter((e) => e.big && +e.d.slice(5, 7) === month && shown(level)(e)).sort((a, b) => a.d.slice(8).localeCompare(b.d.slice(8)) || a.d.localeCompare(b.d));

/** The war's milestones, for the timeline. */
export const milestones = (level: Level = "full") => WAR_EVENTS.filter((e) => e.big && shown(level)(e));

/** A question to sit with, for a day: from its front, so it fits what happened. */
const PROMPTS: Record<Front, string[]> = {
  west: ["If you had been on the beach or in the plane that day, what would you have thought about?", "What do you think the soldiers wrote home about that night?"],
  east: ["How do people keep going through a winter like that?", "What would you have carried with you if you had to leave home that day?"],
  med: ["What would surprise you most about fighting in the desert or the mountains?", "How would you have felt hearing this news on the radio?"],
  pacific: ["What would you have said to your family before shipping out across the Pacific?", "Thousands of miles from home on a tiny island: how do you keep your spirits up?"],
  sea: ["Weeks at sea, never knowing when a torpedo might come: how would you have coped?", "What does courage look like when there's nowhere to run?"],
  home: ["What would you have given up at home to help the war effort?", "How would your family's day have changed when this news came?"],
  leaders: ["If you had been in the room, what would you have argued for?", "Which decision made that day still shapes the world now?"],
  holocaust: ["Why is it important to remember the people behind this day?", "What does it ask of us today?"],
};
export function promptFor(story: YearStory): string {
  const ev = story.events[0] ?? story.near?.ev;
  const list = PROMPTS[ev?.f ?? "home"];
  return list[story.day % list.length];
}

/* ---------------- real-time mode ---------------- */

/** The first war year that has this month and day (September 1 on is 1939, anything before is 1940). */
const firstWarYear = (md: string) => (`1939-${md}` >= WAR_START ? 1939 : 1940);
const realDay = (y: number, md: string) => (isDay(`${y}-${md}`) && `${y}-${md}`.slice(5) === md && new Date(at(`${y}-${md}`)).toISOString().slice(5, 10) === md ? `${y}-${md}` : `${y}-${md.slice(0, 3)}28`);
/** In real time, the war date for today: always today's month and day (the owner, Jan 1, 2027: "it should follow each
 *  day in real time ... even if the user doesn't keep track daily"). The day you started is that date in the war's
 *  first year that has it (November 29 is November 29, 1939; January 1 is January 1, 1940), and a year later it's a
 *  year later in the war. It goes by the calendar, so days the app wasn't opened still count. */
export function realTimeDate(start: string, today: string): string {
  if (!isDay(start) || !isDay(today)) return WAR_START;
  const shift = firstWarYear(start.slice(5)) - +start.slice(0, 4);
  const d = realDay(+today.slice(0, 4) + shift, today.slice(5));
  return d < WAR_START ? WAR_START : d > WAR_END ? WAR_END : d;
}
/** The start date that puts today in a given war year (today's month and day, in the year of `warDateWanted`). */
export function startFor(warDateWanted: string, today: string): string {
  const md = today.slice(5), wanted = isDay(warDateWanted) ? +warDateWanted.slice(0, 4) : firstWarYear(md);
  return realDay(+today.slice(0, 4) - (wanted - firstWarYear(md)), md);
}

/* ---------------- your profile ---------------- */

export type Mode = "date" | "real";
export type JournalEntry = { id: string; war: string; prompt: string; text: string; at: number };
export type WarProfile = {
  mode: Mode; level: Level;
  /** "HH:MM" for the day's reminder, or "" for none. */
  time: string;
  /** Real-time mode: the real day that was day 1. */
  start: string;
  /** Real days on which the day's story was read. */
  relived: string[];
  /** Event ids saved. */
  saved: string[];
  journal: JournalEntry[];
  /** Journal entries deleted (so another device doesn't bring them back). */
  gone: string[];
  /** When the settings (mode, level, time, start) were last changed. */
  setAt: number;
  /** Set up: the first screen has been gone through. */
  ready: boolean;
};
export const WAR_LIMITS = { relived: 2400, saved: 500, journal: 1000, gone: 1000, text: 4000 } as const;
export const newWarProfile = (today = ""): WarProfile => ({ mode: "date", level: "full", time: "", start: today, relived: [], saved: [], journal: [], gone: [], setAt: 0, ready: false });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const uniq = (xs: string[]) => [...new Set(xs)];
export function cleanWarProfile(raw: unknown): WarProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as any;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const gone = uniq(arr(r.gone).filter((x) => typeof x === "string" && x.length <= 60)).slice(-WAR_LIMITS.gone);
  return {
    mode: r.mode === "real" ? "real" : "date",
    level: r.level === "family" ? "family" : "full",
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : "",
    start: isDay(r.start) ? r.start : "",
    relived: uniq(arr(r.relived).filter(isDay)).sort().slice(-WAR_LIMITS.relived),
    saved: uniq(arr(r.saved).filter((x) => typeof x === "string" && x.length <= 60)).slice(-WAR_LIMITS.saved),
    journal: arr(r.journal)
      .map((j: any) => ({ id: str(j?.id, 60), war: isDay(j?.war) ? j.war : "", prompt: str(j?.prompt, 300), text: str(j?.text, WAR_LIMITS.text), at: Number.isFinite(j?.at) ? Math.max(0, Math.floor(j.at)) : 0 }))
      .filter((j) => j.id && j.war && j.text.trim() && !gone.includes(j.id))
      .slice(-WAR_LIMITS.journal),
    gone,
    setAt: Number.isFinite(r.setAt) ? Math.max(0, Math.floor(r.setAt)) : 0,
    ready: r.ready === true,
  };
}

/** Two copies of a profile (this device's and the account's) as one: lists join, the later settings win. */
export function mergeWarProfiles(a: WarProfile, b: WarProfile): WarProfile {
  const newer = a.setAt >= b.setAt ? a : b;
  const gone = uniq([...a.gone, ...b.gone]);
  const byId = new Map<string, JournalEntry>();
  for (const j of [...b.journal, ...a.journal]) { const had = byId.get(j.id); if (!had || j.at >= had.at) byId.set(j.id, j); }
  return cleanWarProfile({
    mode: newer.mode, level: newer.level, time: newer.time, start: newer.start, setAt: newer.setAt, ready: a.ready || b.ready,
    relived: [...a.relived, ...b.relived], saved: newer.saved, gone,
    journal: [...byId.values()].filter((j) => !gone.includes(j.id)).sort((x, y) => x.at - y.at),
  });
}

/** The war date the profile shows today. */
export const warTodayOf = (p: WarProfile, today: string) => (p.mode === "real" ? realTimeDate(p.start || today, today) : null);

/** Days in a row the story was read, counting today if it's been read and yesterday's run if not yet. */
export function streak(relived: string[], today: string): number {
  const set = new Set(relived);
  let n = 0;
  for (let d = set.has(today) ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) n++;
  return n;
}

/* ---------------- the day's reminder: a check-in in the hub's daily list ---------------- */

/** The check-in's id in the hub's daily settings: its reminder opens Wartime (shared/notifyLinks.ts). */
export const WAR_CHECKIN = "wartime";
export const WAR_CHECKIN_TITLE = "Relive today in the war";

/** Puts the day's story in the daily list at `time` (and so in reminders), or takes it out with "". */
export function withWarCheckin(given: DailySettings | undefined, time: string): DailySettings {
  const s = fillDaily(given);
  const others = s.custom.filter((c) => c.id !== WAR_CHECKIN);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    const log = Object.fromEntries(Object.entries(s.log).map(([d, row]) => { const { [WAR_CHECKIN]: _x, ...rest } = row; return [d, rest]; }).filter(([, row]) => Object.keys(row as object).length));
    return { ...s, custom: others, log };
  }
  return { ...s, custom: [...others, { id: WAR_CHECKIN, title: WAR_CHECKIN_TITLE, time, days: [0, 1, 2, 3, 4, 5, 6], by: "" }] };
}
/** Ticks today's check-in once the day's story has been read. Unchanged if it's already ticked or not set up. */
export function tickWarCheckin(given: DailySettings | undefined, date: string): DailySettings | null {
  const s = fillDaily(given);
  if (!s.custom.some((c) => c.id === WAR_CHECKIN) || s.log[date]?.[WAR_CHECKIN] !== undefined) return null;
  return { ...s, log: { ...s.log, [date]: { ...(s.log[date] ?? {}), [WAR_CHECKIN]: "" } } };
}
