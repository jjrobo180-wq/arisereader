// The Tasks designs list the day's check-ins (shared/dailyCheckins.ts) as to-dos of today (Dec 5, 2026), so one
// list holds everything to do. A check-in row has an id starting "checkin:"; it is drawn like a to-do but is never
// saved as one, and ticking or opening it goes to the check-in.
import type { Checkin } from "./dailyCheckins";
import type { Task } from "./teacherHub";

export const CHECKIN_PREFIX = "checkin:";
export const isCheckinTask = (id: string) => id.startsWith(CHECKIN_PREFIX);
export const checkinIdOf = (taskId: string) => taskId.slice(CHECKIN_PREFIX.length);

export function checkinTasks(items: Checkin[], today: string): Task[] {
  return items.map((c) => ({ id: `${CHECKIN_PREFIX}${c.id}`, title: c.title, dueDate: today, ...(c.time ? { dueTime: c.time } : {}), recurring: "", done: c.done, ...(c.detail ? { notes: c.detail } : {}) }));
}
