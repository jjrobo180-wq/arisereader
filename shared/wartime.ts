// Wartime: relive World War II on the same day it happened. On November 29 it tells November 29 in 1939, 1940,
// 1941 and on; in real-time mode the war date always has today's date (January 1 is January 1, 1940), and it moves
// a day every real day and a year every real year, whether or not the app was opened. Everything here is
// plain logic over the library (shared/wartimeEvents.ts), so the app, the server and the tests agree.
// Drawn by client/src/components/Wartime.tsx (LifeHub, FamilyHub and WorkHub); the profile is kept on the
// account by server/wartime.ts.

import { FRONTS, WAR_EVENTS, type Front, type WarEvent } from "./wartimeEvents";
import { fillDaily, type DailySettings } from "./dailySettings";
import { makeWar, isDay, addDays, type Level, type Phase, type War } from "./warEngine";

export { FRONTS, WAR_EVENTS, type Front, type WarEvent };
// The engine every History plugin shares (shared/warEngine.ts); World War II is one of its wars (shared/wars.ts).
export { isDay, addDays, daysBetween, weekday, monthName, monthDay, longDate, shortDate, fmt, eventId, shown, makeWar, type Level, type Phase, type YearStory, type War, type Span } from "./warEngine";

export const WAR_START = "1939-09-01";
export const WAR_END = "1945-09-02";

/* ---------------- where the war stood ---------------- */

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

/** World War II on the engine. */
export const WW2 = makeWar<Front>({ start: WAR_START, end: WAR_END, fronts: FRONTS, events: WAR_EVENTS, phases: PHASES, prompts: PROMPTS });
/** 2,194: September 1, 1939 to September 2, 1945, both counted. */
export const WAR_DAYS = WW2.DAYS;
export const { warDay, warDate, phaseOn, eventsOn, nearest, nextBig, storyOf, sameDay, bestYear, frontsOn, turningPoints, milestones, promptFor, realTimeDate, startFor } = WW2;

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

/** The war date the profile shows today (World War II unless another war's engine is given). */
export const warTodayOf = (p: WarProfile, today: string, war: Pick<War, "realTimeDate"> = WW2) => (p.mode === "real" ? war.realTimeDate(p.start || today, today) : null);

/** Days in a row the story was read, counting today if it's been read and yesterday's run if not yet. */
export function streak(relived: string[], today: string): number {
  const set = new Set(relived);
  let n = 0;
  for (let d = set.has(today) ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) n++;
  return n;
}

/* ---------------- the day's reminder: a check-in in the hub's daily list ---------------- */

/** World War II's check-in id in the hub's daily settings: its reminder opens Wartime (shared/notifyLinks.ts). Every
 *  other war has its own (shared/warList.ts `checkin`), so each war's reminder opens that war. */
export const WAR_CHECKIN = "wartime";
export const WAR_CHECKIN_TITLE = "Relive today in the war";
export type WarCheckin = { checkin: string; checkinTitle: string };
const WW2_CHECKIN: WarCheckin = { checkin: WAR_CHECKIN, checkinTitle: WAR_CHECKIN_TITLE };

/** Puts the day's story in the daily list at `time` (and so in reminders), or takes it out with "". */
export function withWarCheckin(given: DailySettings | undefined, time: string, war: WarCheckin = WW2_CHECKIN): DailySettings {
  const s = fillDaily(given);
  const id = war.checkin;
  const others = s.custom.filter((c) => c.id !== id);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    const log = Object.fromEntries(Object.entries(s.log).map(([d, row]) => { const { [id]: _x, ...rest } = row; return [d, rest]; }).filter(([, row]) => Object.keys(row as object).length));
    return { ...s, custom: others, log };
  }
  return { ...s, custom: [...others, { id, title: war.checkinTitle, time, days: [0, 1, 2, 3, 4, 5, 6], by: "" }] };
}
/** Ticks today's check-in once the day's story has been read. Unchanged if it's already ticked or not set up. */
export function tickWarCheckin(given: DailySettings | undefined, date: string, war: WarCheckin = WW2_CHECKIN): DailySettings | null {
  const s = fillDaily(given);
  const id = war.checkin;
  if (!s.custom.some((c) => c.id === id) || s.log[date]?.[id] !== undefined) return null;
  return { ...s, log: { ...s.log, [date]: { ...(s.log[date] ?? {}), [id]: "" } } };
}
