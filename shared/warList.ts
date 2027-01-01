// The History plugins (the owner, Jan 1, 2027: "Create a plugin that matches ww2, make one for Vietnam, Korean War, ww1,
// the civil war, all different plugins in a category of their own"): five wars, each told day by day on the date it
// happened, each its own plugin in the Plugin Store's History category, in every hub. They all run on one engine
// (shared/warEngine.ts) and one screen (client/src/components/Wartime.tsx); each war is data.
//
// This file is only the list: names, dates, colors and ids, with no libraries, so the Plugin Store, the menus, the
// reminders and the links can know the wars without loading thousands of stories. The libraries are put together in
// shared/wars.ts.
//
// World War II was first (Nov 29, 2026) and keeps its ids: the section and tab "wartime", the plugins "life-wartime"
// and "work-wartime", the reminder "custom:wartime", the widget "wartime" and the profile "wartime_profile:<user>".

export type WarId = "ww2" | "ww1" | "civilwar" | "koreanwar" | "vietnamwar";
/** The hub section (LifeHub, FamilyHub), the WorkHub tab, the plugin key ("life-<key>", "work-<key>") and the widget. */
export type WarKey = "wartime" | "ww1" | "civilwar" | "koreanwar" | "vietnamwar";

export type WarMeta = {
  id: WarId; key: WarKey;
  /** The plugin's name everywhere ("World War I, Day by Day"). */
  name: string;
  /** The war on its own ("World War I"). */
  short: string;
  tagline: string;
  start: string; end: string;
  /** The tile color, and the accent on white: dark enough for white words on it. */
  color: string;
  /** A lucide icon (Plugin Store, menus) and an SF Symbol (the iPhone widget). */
  icon: string; symbol: string;
  /** The daily reminder: a check-in in the hub's daily list ("custom:<checkin>" reminds and opens it). */
  checkin: string; checkinTitle: string;
};

export const WAR_LIST: readonly WarMeta[] = [
  { id: "ww2", key: "wartime", name: "World War II, Day by Day", short: "World War II", tagline: "Relive World War II on the same day it happened",
    start: "1939-09-01", end: "1945-09-02", color: "#c8463b", icon: "Swords", symbol: "shield", checkin: "wartime", checkinTitle: "Relive today in the war" },
  { id: "ww1", key: "ww1", name: "World War I, Day by Day", short: "World War I", tagline: "Relive the Great War on the same day it happened",
    start: "1914-07-28", end: "1918-11-11", color: "#7c5a2e", icon: "Medal", symbol: "medal", checkin: "ww1", checkinTitle: "Relive today in World War I" },
  { id: "civilwar", key: "civilwar", name: "The Civil War, Day by Day", short: "the Civil War", tagline: "Relive the American Civil War on the same day it happened",
    start: "1861-04-12", end: "1865-05-26", color: "#3d5a80", icon: "Flag", symbol: "flag", checkin: "civilwar", checkinTitle: "Relive today in the Civil War" },
  { id: "koreanwar", key: "koreanwar", name: "The Korean War, Day by Day", short: "the Korean War", tagline: "Relive the Korean War on the same day it happened",
    start: "1950-06-25", end: "1953-07-27", color: "#2f6b6a", icon: "Shield", symbol: "mountain.2", checkin: "koreanwar", checkinTitle: "Relive today in the Korean War" },
  { id: "vietnamwar", key: "vietnamwar", name: "The Vietnam War, Day by Day", short: "the Vietnam War", tagline: "Relive the Vietnam War on the same day it happened",
    start: "1955-11-01", end: "1975-04-30", color: "#56702c", icon: "Plane", symbol: "airplane", checkin: "vietnamwar", checkinTitle: "Relive today in the Vietnam War" },
];

/** The Plugin Store category (and menu group) of their own. */
export const HISTORY_CATEGORY = "History";

export const WAR_IDS = WAR_LIST.map((w) => w.id) as readonly WarId[];
export const WAR_KEYS = WAR_LIST.map((w) => w.key) as readonly WarKey[];
export const isWarId = (v: unknown): v is WarId => typeof v === "string" && (WAR_IDS as readonly string[]).includes(v);
export const isWarKey = (v: unknown): v is WarKey => typeof v === "string" && (WAR_KEYS as readonly string[]).includes(v);
export const warMeta = (id: WarId): WarMeta => WAR_LIST.find((w) => w.id === id)!;
export const warOfKey = (key: string): WarMeta | undefined => WAR_LIST.find((w) => w.key === key);
/** The war whose daily check-in this is ("custom:ww1" → World War I), if any. */
export const warOfCheckin = (reminderId: string): WarMeta | undefined => WAR_LIST.find((w) => reminderId === `custom:${w.checkin}`);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The first year of the war that has this month and day ("01-01" in World War II is 1940: it began in September). */
export const firstYearOf = (w: Pick<WarMeta, "start">, md: string) => {
  const y = +w.start.slice(0, 4);
  return `${y}-${md}` >= w.start ? y : y + 1;
};
/** Real-time mode, in a line: "January 1 is January 1, 1940". */
export const realTimeLine = (w: Pick<WarMeta, "start">, md = "01-01") => {
  const day = `${MONTHS[+md.slice(0, 2) - 1]} ${+md.slice(3, 5)}`;
  return `${day} is ${day}, ${firstYearOf(w, md)}`;
};
/** "1914 to 1918" */
export const warYears = (w: Pick<WarMeta, "start" | "end">) => `${w.start.slice(0, 4)} to ${w.end.slice(0, 4)}`;
