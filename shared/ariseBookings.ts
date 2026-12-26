// Arise Bookings (Dec 20, 2026): a booking page like Calendly. The owner sets their meeting types and the hours they're
// open; anyone with the link (arisetodo.com/b/<name>) picks a time in their own time zone, with no account. Bookings go
// on the owner's LifeHub or WorkHub calendar, never over something already on it, and both sides get an email with a
// link to cancel. Server: server/ariseBookings.ts. Owner's screen: client/src/components/bookings/BookingsApp.tsx.
// Public page: client/src/pages/BookPage.tsx.
import { slugOk, slugify, validTimeZone, type Busy } from "./ariseSites";

export { slugOk, slugify, validTimeZone };
export type TimeWindow = { start: string; end: string };
export type LocationKind = "video" | "phone" | "inperson" | "custom";
export type Question = { id: string; label: string; required: boolean };
export type MeetingType = {
  id: string; name: string; minutes: number; color: string; description: string; active: boolean;
  location: { kind: LocationKind; detail: string };
  /** Free time kept before and after each booking. */
  bufferBefore: number; bufferAfter: number;
  /** How soon someone can book (hours from now), and how far ahead (days). */
  noticeHours: number; daysAhead: number;
  /** At most this many a day (0: no limit). */
  maxPerDay: number;
  /** Start times every this many minutes. */
  step: number;
  askPhone: boolean;
  questions: Question[];
};
export type BookingConfig = {
  handle: string; name: string; about: string; timeZone: string;
  /** Where bookings go and whose busy times count. */
  calendar: "life" | "work";
  /** Open hours by weekday, 0 = Sunday. */
  weekly: TimeWindow[][];
  /** Dates with different hours; no windows means closed that day. */
  overrides: { date: string; windows: TimeWindow[] }[];
  types: MeetingType[];
  confirmMessage: string;
  /** Not taking bookings for now. */
  paused: boolean;
  /** Reminders: an email to the guest a day before, and a notification to the owner an hour before. On unless turned off. */
  reminders: boolean;
};
export type BookingStatus = "confirmed" | "cancelled";
export type Booking = {
  id: string; token: string; typeId: string; typeName: string; minutes: number;
  /** The owner's local day and times. */
  date: string; start: string; end: string;
  /** The same moment as a UTC time (ms). */
  at: number;
  name: string; email: string; phone: string; notes: string; answers: Record<string, string>;
  /** The guest's time zone, for their emails. */
  guestZone: string;
  location: { kind: LocationKind; detail: string };
  status: BookingStatus; createdAt: string; cancelledAt?: string; cancelledBy?: "owner" | "guest"; cancelReason?: string;
  inCalendar: boolean;
  /** Reminders already sent. */
  remindedGuest?: boolean; remindedOwner?: boolean;
};

export const BOOK_LIMITS = { types: 20, questions: 6, windows: 6, overrides: 120, bookings: 3000, name: 80, about: 1000, description: 1000, detail: 300, label: 160, answer: 1000, notes: 2000 } as const;
export const TYPE_COLORS = ["#4f46e5", "#0891b2", "#16a34a", "#ea580c", "#db2777", "#7c3aed", "#ca8a04", "#0f172a"] as const;
export const LOCATION_LABEL: Record<LocationKind, string> = { video: "Video call", phone: "Phone call", inperson: "In person", custom: "Other" };
export const TOKEN = /^[a-f0-9]{32}$/;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const line = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const para = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const num = (v: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const id = (v: unknown, d: string) => line(v, 24).replace(/[^a-zA-Z0-9_-]/g, "") || d;
export const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

export function cleanWindows(raw: unknown): TimeWindow[] {
  const out = (Array.isArray(raw) ? raw : []).map((w: any) => ({ start: String(w?.start ?? ""), end: String(w?.end ?? "") }))
    .filter((w) => TIME.test(w.start) && TIME.test(w.end) && toMin(w.end) > toMin(w.start)).sort((a, b) => toMin(a.start) - toMin(b.start));
  // Overlapping windows are joined.
  const joined: TimeWindow[] = [];
  for (const w of out) { const last = joined[joined.length - 1]; if (last && toMin(w.start) <= toMin(last.end)) { if (toMin(w.end) > toMin(last.end)) last.end = w.end; } else joined.push({ ...w }); }
  return joined.slice(0, BOOK_LIMITS.windows);
}

export function cleanType(raw: any, i: number): MeetingType | null {
  const name = line(raw?.name, BOOK_LIMITS.name);
  if (!name) return null;
  const kind: LocationKind = raw?.location?.kind in LOCATION_LABEL ? raw.location.kind : "video";
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map((q: any, n: number) => ({ id: id(q?.id, `q${n + 1}`), label: line(q?.label, BOOK_LIMITS.label), required: !!q?.required }))
    .filter((q: Question) => q.label).slice(0, BOOK_LIMITS.questions);
  return {
    id: id(raw?.id, `t${i + 1}`), name, minutes: num(raw?.minutes, 5, 480, 30), color: TYPE_COLORS.includes(raw?.color) ? raw.color : TYPE_COLORS[i % TYPE_COLORS.length],
    description: para(raw?.description, BOOK_LIMITS.description), active: raw?.active !== false,
    location: { kind, detail: line(raw?.location?.detail, BOOK_LIMITS.detail) },
    bufferBefore: num(raw?.bufferBefore, 0, 120, 0), bufferAfter: num(raw?.bufferAfter, 0, 120, 0),
    noticeHours: num(raw?.noticeHours, 0, 24 * 14, 4), daysAhead: num(raw?.daysAhead, 1, 365, 60), maxPerDay: num(raw?.maxPerDay, 0, 50, 0),
    step: [10, 15, 20, 30, 45, 60, 90, 120].includes(Number(raw?.step)) ? Number(raw.step) : 30, askPhone: !!raw?.askPhone, questions,
  };
}

export function emptyConfig(name = "", timeZone = "America/Denver"): BookingConfig {
  const day = [{ start: "09:00", end: "17:00" }];
  return {
    handle: slugify(name), name: line(name, BOOK_LIMITS.name), about: "", timeZone: validTimeZone(timeZone), calendar: "life",
    weekly: [[], day, day, day, day, day, []].map((w) => w.map((x) => ({ ...x }))), overrides: [],
    types: [
      cleanType({ id: "t1", name: "30-minute meeting", minutes: 30, description: "A quick call to talk things through.", location: { kind: "video", detail: "" } }, 0)!,
      cleanType({ id: "t2", name: "1-hour meeting", minutes: 60, description: "Time to go deeper.", location: { kind: "video", detail: "" }, active: false }, 1)!,
    ],
    confirmMessage: "Thanks for booking! You'll get an email with the details.", paused: false, reminders: true,
  };
}

export function cleanConfig(raw: any): BookingConfig {
  const e = emptyConfig();
  if (!raw || typeof raw !== "object") return e;
  const seen = new Set<string>();
  const types = (Array.isArray(raw.types) ? raw.types : []).map((t: any, i: number) => cleanType(t, i)).filter((t: MeetingType | null): t is MeetingType => {
    if (!t) return false; while (seen.has(t.id)) t.id += "x"; seen.add(t.id); return true;
  }).slice(0, BOOK_LIMITS.types);
  const weekly = Array.from({ length: 7 }, (_, d) => cleanWindows(Array.isArray(raw.weekly) ? raw.weekly[d] : []));
  const overrides = (Array.isArray(raw.overrides) ? raw.overrides : []).filter((o: any) => DAY.test(String(o?.date ?? "")))
    .map((o: any) => ({ date: String(o.date), windows: cleanWindows(o.windows) })).sort((a: any, b: any) => a.date.localeCompare(b.date))
    .filter((o: any, i: number, all: any[]) => i === 0 || all[i - 1].date !== o.date).slice(-BOOK_LIMITS.overrides);
  const handle = line(raw.handle, 40).toLowerCase();
  return {
    handle: slugOk(handle) ? handle : "", name: line(raw.name, BOOK_LIMITS.name), about: para(raw.about, BOOK_LIMITS.about), timeZone: validTimeZone(raw.timeZone),
    calendar: raw.calendar === "work" ? "work" : "life", weekly, overrides, types,
    confirmMessage: para(raw.confirmMessage, 500), paused: !!raw.paused, reminders: raw.reminders !== false,
  };
}

/** What's wrong before the page can take bookings, or "". */
export function configProblem(c: BookingConfig): string {
  if (!c.name) return "Add your name, the way people know you.";
  if (!slugOk(c.handle)) return "Pick your link: 3 to 40 letters, numbers and dashes.";
  if (!c.types.some((t) => t.active)) return "Turn on at least one meeting type.";
  if (!c.weekly.some((w) => w.length) && !c.overrides.some((o) => o.windows.length)) return "Add the hours you're open.";
  return "";
}

// ─── Time zones ──────────────────────────────────────────────────────────────
/** Today's date and the minute of the day in a time zone. */
export function nowIn(timeZone: string, at = Date.now()): { date: string; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minute: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
/** How far a zone is ahead of UTC at a moment, in minutes. */
export function zoneOffset(timeZone: string, at: number): number {
  const n = nowIn(timeZone, at);
  const local = Date.UTC(Number(n.date.slice(0, 4)), Number(n.date.slice(5, 7)) - 1, Number(n.date.slice(8, 10)), Math.floor(n.minute / 60), n.minute % 60);
  return Math.round((local - Math.floor(at / 60000) * 60000) / 60000);
}
/** A wall-clock day and time in a zone as a UTC moment (ms). Handles daylight-saving changes. */
export function zonedToUtc(date: string, time: string, timeZone: string): number {
  const guess = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), Number(time.slice(0, 2)), Number(time.slice(3, 5)));
  let at = guess - zoneOffset(timeZone, guess) * 60000;
  at = guess - zoneOffset(timeZone, at) * 60000;
  return at;
}

// ─── Free times ──────────────────────────────────────────────────────────────
export type Slot = { date: string; time: string; at: number };

/** Open hours on one day: a date's own hours if it has some set, otherwise that weekday's. */
export const windowsOn = (c: BookingConfig, date: string) => (c.overrides.find((o) => o.date === date)?.windows ?? c.weekly[weekday(date)] ?? []);

/** The start times someone can book for a meeting type: inside the open hours, after the notice, within how far ahead,
 *  never overlapping the calendar's timed events or other bookings (with the buffers), and under the day's limit. */
export function freeTimes(c: BookingConfig, t: MeetingType, now: number, busy: Busy[], bookings: Booking[]): Slot[] {
  const today = nowIn(c.timeZone, now);
  const out: Slot[] = [];
  const taken = new Map<string, [number, number][]>();
  const push = (date: string, s: number, e: number) => taken.set(date, [...(taken.get(date) ?? []), [s, e]]);
  for (const b of busy) if (TIME.test(b.start)) { const s = toMin(b.start); push(b.date, s, TIME.test(b.end) && toMin(b.end) > s ? toMin(b.end) : s + 60); }
  const live = bookings.filter((b) => b.status === "confirmed");
  // Bookings are already on the calendar, but a calendar copy can lag: count them here too.
  for (const b of live) push(b.date, toMin(b.start), toMin(b.end));
  const perDay = new Map<string, number>();
  for (const b of live) if (b.typeId === t.id) perDay.set(b.date, (perDay.get(b.date) ?? 0) + 1);
  const earliest = now + t.noticeHours * 3600_000;
  for (let d = 0; d <= t.daysAhead; d++) {
    const date = addDays(today.date, d);
    if (t.maxPerDay && (perDay.get(date) ?? 0) >= t.maxPerDay) continue;
    const day = taken.get(date) ?? [];
    for (const w of windowsOn(c, date)) {
      for (let s = toMin(w.start); s + t.minutes <= toMin(w.end); s += t.step) {
        const at = zonedToUtc(date, fromMin(s), c.timeZone);
        if (at < earliest) continue;
        const from = s - t.bufferBefore, to = s + t.minutes + t.bufferAfter;
        if (day.some(([bs, be]) => from < be && bs < to)) continue;
        out.push({ date, time: fromMin(s), at });
      }
    }
  }
  return out;
}

// ─── Words and links ─────────────────────────────────────────────────────────
export const whenIn = (at: number, timeZone: string, o: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) =>
  new Intl.DateTimeFormat("en-US", { ...o, timeZone }).format(new Date(at));
export const zoneName = (timeZone: string, at = Date.now()) => new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(new Date(at)).find((p) => p.type === "timeZoneName")?.value || timeZone;

const icsDate = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** The booking as a calendar file anyone's calendar can add. */
export function bookingIcs(b: Booking, owner: string, manageUrl: string): string {
  const where = b.location.detail || LOCATION_LABEL[b.location.kind];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Arise//Bookings//EN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${b.id}@arisetodo.com`, `DTSTAMP:${icsDate(Date.parse(b.createdAt) || b.at)}`,
    `DTSTART:${icsDate(b.at)}`, `DTEND:${icsDate(b.at + b.minutes * 60000)}`, `SUMMARY:${icsText(`${b.typeName} with ${owner}`)}`, `LOCATION:${icsText(where)}`,
    `DESCRIPTION:${icsText(`${b.notes ? `${b.notes}\n\n` : ""}Change or cancel: ${manageUrl}`)}`, b.status === "cancelled" ? "STATUS:CANCELLED" : "STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
export const googleCalendarLink = (b: Booking, owner: string) =>
  `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${b.typeName} with ${owner}`)}&dates=${icsDate(b.at)}/${icsDate(b.at + b.minutes * 60000)}&details=${encodeURIComponent(b.notes || "")}&location=${encodeURIComponent(b.location.detail || LOCATION_LABEL[b.location.kind])}`;

/** What the public page may know about a meeting type. */
export const publicType = (t: MeetingType) => ({ id: t.id, name: t.name, minutes: t.minutes, color: t.color, description: t.description, location: { kind: t.location.kind, detail: t.location.kind === "inperson" ? t.location.detail : "" }, askPhone: t.askPhone, questions: t.questions });
export type PublicType = ReturnType<typeof publicType>;

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
/** A guest's details, checked. */
export function cleanGuest(t: MeetingType, raw: any): { name: string; email: string; phone: string; notes: string; answers: Record<string, string>; guestZone: string } | { error: string } {
  const name = line(raw?.name, BOOK_LIMITS.name), email = line(raw?.email, 254).toLowerCase(), phone = line(raw?.phone, 40);
  if (!name) return { error: "Please add your name." };
  if (!EMAIL.test(email)) return { error: "Please add an email address we can send the details to." };
  if (t.askPhone && phone.replace(/\D/g, "").length < 7) return { error: "Please add a phone number." };
  const answers: Record<string, string> = {};
  for (const q of t.questions) {
    const a = para(raw?.answers?.[q.id], BOOK_LIMITS.answer);
    if (q.required && !a) return { error: `Please answer: ${q.label}` };
    if (a) answers[q.id] = a;
  }
  return { name, email, phone, notes: para(raw?.notes, BOOK_LIMITS.notes), answers, guestZone: validTimeZone(raw?.guestZone) };
}

/** Upcoming first (soonest first), then past (latest first). */
export function sortBookings(list: Booking[], now = Date.now()) {
  const up = list.filter((b) => b.at + b.minutes * 60000 >= now).sort((a, b) => a.at - b.at);
  const past = list.filter((b) => b.at + b.minutes * 60000 < now).sort((a, b) => b.at - a.at);
  return { up, past };
}

// ─── Reminders (Dec 24, 2026; the owner: "fix the things to know") ───
/** One booking still to be reminded about, in the bookings bucket's due.json. */
export type DueReminder = { owner: number; id: string; at: number; made: number; guest?: boolean; host?: boolean };
export const REMIND = { guestBefore: 24 * 3600_000, ownerBefore: 3600_000, freshBooking: 4 * 3600_000, late: 15 * 60_000 } as const;

/**
 * Which reminders are due now. The guest gets an email about a day before (not if they booked in the last few hours, as
 * they've just had the confirmation, and not once the meeting is under 15 minutes away); the owner gets a notification
 * about an hour before. Entries whose meeting has started are dropped.
 */
export function dueReminders(list: DueReminder[], now: number) {
  const guest: DueReminder[] = [], host: DueReminder[] = [], keep: DueReminder[] = [];
  for (const d of list) {
    if (!d || !Number.isFinite(d.at) || d.at <= now) continue;
    const left = d.at - now;
    if (!d.guest && left <= REMIND.guestBefore && left > REMIND.late) {
      if (!(now - Number(d.made) < REMIND.freshBooking)) guest.push(d);
    }
    if (!d.host && left <= REMIND.ownerBefore) host.push(d);
    keep.push(d);
  }
  return { guest, host, keep };
}
