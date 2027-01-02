// Potty Training on the Kindle Fridge Screen (the owner, Jan 2, 2027: "is potty training plugin built into kindle …
// and a timer and yes"). The fridge screen shows each child's next potty try, today's wins, accidents and tries, how
// far to the prize, and big buttons to log Pee, Poop, Tried and Accident, saved to the same data the phone's Potty
// Training uses (app data "pro-potty"), with the same rules: a log moves the reminder timer like the phone's log does
// (autoTimer.ts) and counts toward the prize (winsSincePrize). A sit can be timed from the Kindle too: a few minutes
// by the child's age (sitMinutes), then "Done, wash hands". Pure, so it's tested; server/kindleCards.ts draws it.
import { timerAfter, winsSincePrize, type PottyTimer } from "./autoTimer";
import { tripInterval } from "./agenda";
import { KINDS, ageMonths, cleanData, isAccident, isSuccess, sitMinutes, type Child, type Entry, type Kind, type PottyData } from "./model";

/** What the Kindle's buttons log. */
export const KINDLE_POTTY_KINDS = ["pee", "poop", "try", "acc-pee"] as const;
export type KindlePottyKind = (typeof KINDLE_POTTY_KINDS)[number];
export const KINDLE_POTTY_WORDS: Record<KindlePottyKind, string> = { pee: "Pee", poop: "Poop", try: "Tried", "acc-pee": "Accident" };
/** A Kindle shows up to this many children. */
export const KINDLE_POTTY_KIDS = 3;

const MIN = 60_000;
/** The Kindle's clock, as minutes east of UTC: worked out from its local time of day ("2:15 PM") and now. */
export function offsetFrom(time: string, now: number): number {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(time.trim());
  if (!m) return 0;
  let h = Number(m[1]) % (m[3] ? 12 : 24);
  if (m[3] && m[3].toUpperCase() === "PM") h += 12;
  const local = h * 60 + Number(m[2]);
  const d = new Date(now), utc = d.getUTCHours() * 60 + d.getUTCMinutes();
  let off = local - utc;
  while (off > 14 * 60) off -= 1440;
  while (off < -12 * 60) off += 1440;
  return Math.round(off / 15) * 15;
}
const localDay = (ms: number, off: number) => new Date(ms + off * MIN).toISOString().slice(0, 10);
/** "2:15 PM" on the Kindle's clock. */
export function clockAt(ms: number, off: number): string {
  const d = new Date(ms + off * MIN), h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
const trip = (k: Kind) => isSuccess(k) || isAccident(k) || k === "try" || k === "dry" || k === "diaper-wet" || k === "diaper-dirty";

export type KindlePottyKid = {
  id: string; name: string;
  /** When the next try is (the phone's timer for this child, else the usual gap after the last trip), or null. */
  next: { at: number; words: string; now: boolean; why: string } | null;
  wins: number; accidents: number; tries: number;
  prize: { have: number; goal: number; prize: string };
  /** A sit timed from the Kindle: minutes left (rounded up), or done. */
  sit: { left: number; done: boolean; minutes: number } | null;
  sitFor: number;
  last: string;
};

/** What the Kindle shows for each child (up to three), on the Kindle's day. */
export function pottyOnKindle(raw: unknown, now: number, day: string, off: number): KindlePottyKid[] {
  const data = cleanData(raw);
  return data.kids.filter((k) => k.name.trim()).slice(0, KINDLE_POTTY_KIDS).map((kid) => {
    const mine = data.logs.filter((e) => e.kid === kid.id);
    const today = mine.filter((e) => localDay(e.at, off) === day);
    const lastTrip = mine.filter((e) => trip(e.kind) && e.at <= now).reduce<Entry | null>((a, e) => (!a || e.at > a.at ? e : a), null);
    let next: KindlePottyKid["next"] = null;
    const t = data.timer && data.timer.kid === kid.id && data.timer.endAt > now - 30 * MIN ? data.timer : null;
    const gap = tripInterval(data.logs, kid, now);
    const at = t ? t.endAt : lastTrip && localDay(lastTrip.at, off) === day ? lastTrip.at + gap * MIN : 0;
    if (at) {
      const left = Math.ceil((at - now) / MIN);
      next = { at, now: left <= 0, words: left <= 0 ? "Time to try now" : `Next try at ${clockAt(at, off)}`, why: left <= 0 ? "" : left < 60 ? `in ${left} min` : `in ${Math.floor(left / 60)} h ${left % 60} min` };
    }
    const sitRaw = data.sit && data.sit.kid === kid.id && now - data.sit.endAt < 20 * MIN ? data.sit : null;
    const sit = sitRaw ? { left: Math.max(0, Math.ceil((sitRaw.endAt - now) / MIN)), done: now >= sitRaw.endAt, minutes: sitRaw.minutes } : null;
    const lastAny = today.filter((e) => KINDS[e.kind].group === "potty" || KINDS[e.kind].group === "accident").sort((a, b) => b.at - a.at)[0];
    return {
      id: kid.id, name: kid.name.trim(), next,
      wins: today.filter((e) => isSuccess(e.kind)).length, accidents: today.filter((e) => isAccident(e.kind)).length, tries: today.filter((e) => e.kind === "try").length,
      prize: { have: winsSincePrize(data.logs, data.prizes, kid), goal: kid.goal, prize: kid.prize },
      sit, sitFor: sitMinutes(ageMonths(kid.birth, now)),
      last: lastAny ? `${KINDS[lastAny.kind].short} at ${clockAt(lastAny.at, off)}` : "",
    };
  });
}

/** Whether the Kindle should refresh every minute: a sit is being timed, or a try is due within the hour. */
export const pottyIsSoon = (kids: KindlePottyKid[], now: number) => kids.some((k) => !!k.sit || (!!k.next && k.next.at - now < 60 * MIN && k.next.at - now > -30 * MIN));

export type PottyChange = { data: PottyData; message: string; created?: string } | { error: string };

/** A log from the Kindle, exactly as the phone's Log does it: the entry, the reminder timer moved, the sit ended. */
export function pottyLogFromKindle(raw: unknown, o: { kid: string; kind: KindlePottyKind; now: number; by: string; id: string }, off = 0): PottyChange {
  const data = cleanData(raw);
  const kid = data.kids.find((k) => k.id === o.kid);
  if (!kid) return { error: "That child isn't in Potty Training any more." };
  if (!(KINDLE_POTTY_KINDS as readonly string[]).includes(o.kind)) return { error: "That can't be logged here." };
  const e: Entry = { id: o.id, kid: kid.id, at: o.now, kind: o.kind, ...(data.sit?.kid === kid.id ? { init: "schedule" as const } : {}), ...(o.by ? { by: o.by.slice(0, 40) } : {}) };
  const interval = tripInterval(data.logs, kid, o.now);
  const timer: PottyTimer | null = data.autoTimer ? timerAfter(o.kind, { kid: kid.id, at: o.now, now: o.now, interval, current: data.timer })
    : data.timer?.kid === kid.id ? { kid: kid.id, endAt: o.now + interval * MIN, minutes: interval } : data.timer;
  const next: PottyData = { ...data, logs: [...data.logs, e], timer, sit: data.sit?.kid === kid.id ? null : data.sit };
  const moved = timer && timer !== data.timer ? ` · next try at ${clockAt(timer.endAt, off)}` : "";
  const wins = winsSincePrize(next.logs, next.prizes, kid);
  const message = isSuccess(o.kind) || (o.kind === "try" && kid.tryStickers)
    ? `Nice, ${kid.name}! ${wins >= kid.goal ? `${kid.prize} earned` : `${wins} of ${kid.goal} to ${kid.prize}`}${moved}`
    : `${KINDS[o.kind].short} logged for ${kid.name}${moved}`;
  return { data: next, message, created: e.id };
}

/** Takes a Kindle log back (Undo). The timer is left as it is. */
export function pottyUndoFromKindle(raw: unknown, entryId: string): PottyChange {
  const data = cleanData(raw);
  const e = data.logs.find((x) => x.id === entryId);
  if (!e) return { error: "That's already gone." };
  return { data: { ...data, logs: data.logs.filter((x) => x !== e) }, message: `Taken back: ${KINDS[e.kind].short}` };
}

/** Starts timing a sit for a child (their age's length, 2 to 10 minutes), or stops it. */
export function pottySitFromKindle(raw: unknown, o: { kid: string; now: number; stop?: boolean }): PottyChange {
  const data = cleanData(raw);
  const kid: Child | undefined = data.kids.find((k) => k.id === o.kid);
  if (!kid) return { error: "That child isn't in Potty Training any more." };
  if (o.stop) return { data: { ...data, sit: data.sit?.kid === kid.id ? null : data.sit }, message: "Sit timer stopped" };
  const minutes = sitMinutes(ageMonths(kid.birth, o.now));
  return { data: { ...data, sit: { kid: kid.id, endAt: o.now + minutes * MIN, minutes } }, message: `Sit timer: ${minutes} min for ${kid.name}` };
}
