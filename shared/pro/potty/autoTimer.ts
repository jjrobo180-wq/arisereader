// Potty Training's timer thinks for itself (the owner, Jan 1, 2027: "when a person tracks food, the timer should
// start on its own… it's not smart enough and it doesn't seem to have logic overall"). What was logged decides the
// next potty try:
//   a potty trip, a try, an accident, a dry check or a diaper change → the child's usual gap (tripInterval) from then;
//   eating → 20 minutes after (the gut wakes up after a meal, the best time to catch a poop);
//   a drink → 20 minutes after (it reaches the bladder in 15 to 30);
//   waking from a nap or the night → 10 minutes after.
// Eating and drinking only bring the timer sooner, never push it later. Something logged for earlier than when
// the try would already be past, and notes, leave the timer as it is. The parent can turn this off in Settings.
import { earnsSticker, isAccident, isSuccess, type Child, type Entry, type Kind } from "./model";

export type PottyTimer = { kid: string; endAt: number; minutes: number; why?: string };
export const AFTER_MEAL_MIN = 20, AFTER_DRINK_MIN = 20, AFTER_WAKE_MIN = 10;

/** The timer after logging `kind` at `at`: a new one, or `current` left as it is. */
export function timerAfter(kind: Kind, o: { kid: string; at: number; now: number; interval: number; current: PottyTimer | null }): PottyTimer | null {
  const { kid, at, now, interval, current } = o;
  const mine = current && current.kid === kid ? current : null;
  let minutes = 0, why = "", sooner = false;
  if (isSuccess(kind) || isAccident(kind) || kind === "try" || kind === "dry" || kind === "diaper-wet" || kind === "diaper-dirty") { minutes = interval; why = isAccident(kind) ? "after the accident" : kind === "dry" ? "after the dry check" : kind.startsWith("diaper") ? "after the change" : "since the last trip"; }
  else if (kind === "food") { minutes = AFTER_MEAL_MIN; why = "after eating"; sooner = true; }
  else if (kind === "drink") { minutes = AFTER_DRINK_MIN; why = "after a drink"; sooner = true; }
  else if (kind === "nap-dry" || kind === "nap-wet" || kind === "night-dry" || kind === "night-wet") { minutes = AFTER_WAKE_MIN; why = kind.startsWith("nap") ? "after the nap" : "after waking up"; }
  if (!minutes) return current;
  const endAt = Math.min(at, now) + minutes * 60_000;
  if (endAt <= now) return current;
  // One timer at a time: the child just logged for takes it. Eating or drinking never puts off a sooner try.
  if (sooner && mine && mine.endAt <= endAt) return current;
  return { kid, endAt, minutes, why };
}

/** The words under the clock: "every 90 min" or "after eating". */
export const timerWhy = (t: PottyTimer) => t.why && t.why !== "since the last trip" ? t.why : `every ${t.minutes} min`;

// ─── Wins toward the prize (in place of stickers, Jan 1, 2027) ───
// Every potty win counts by itself: pee or poop in the potty, a dry check, a dry nap or night, and tries too when
// the parent counts them. The prize comes at the child's goal; claiming it starts the count again.
export const isWin = (kind: Kind, kid: Pick<Child, "tryStickers">) => earnsSticker(kind) || (kind === "try" && !!kid.tryStickers);
export function winsSincePrize(logs: Entry[], prizes: { kid: string; at: number }[], kid: Child): number {
  const last = prizes.filter((p) => p.kid === kid.id).reduce((m, p) => Math.max(m, p.at), 0);
  return logs.filter((e) => e.kid === kid.id && e.at > last && isWin(e.kind, kid)).length;
}
