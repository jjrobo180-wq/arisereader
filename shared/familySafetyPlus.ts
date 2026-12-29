// Family Safety's extra features (the owner, Dec 29, 2026: "all" of them): check-in, trips with a live ETA and a
// late alert, a day of location history, low battery and speed alerts, crash checks, alerts only at chosen times,
// an emergency info card, and links that end by themselves. The rules are pure so tests/family-safety.test.ts runs
// them; server/familySafety.ts keeps the records and sends the notifications.
import { distanceM, type SafetyFix, type SafetyPlace } from "./familySafety";

export type TrailPoint = { lat: number; lng: number; at: number };
/** A trip to one of the family's places: family sees an ETA, and is told if it's late or when it's done. */
export type SafetyTrip = { placeId: string; placeName: string; lat: number; lng: number; radius: number; started: number; due: number; eta: number | null; lateSent: boolean };
/** A sudden stop from driving speed: the person is asked "Are you OK?", and family gets an SOS if they don't answer. */
export type CrashCheck = { at: number; lat: number; lng: number };
/** Alerts about arrivals and departures only on these days (0 = Sunday) and between these minutes of the day. */
export type AlertSchedule = { on: boolean; days: number[]; from: number; to: number; tz: string };
export type EmergencyInfo = { allergies: string; meds: string; conditions: string; blood: string; contacts: { name: string; phone: string }[] };
export type PlusEventKind = "checkin" | "lowBattery" | "speed" | "crash" | "tripDone" | "tripLate";

export const TRAIL_HOURS = 24;
export const MAX_TRAIL = 400;
export const LOW_BATTERY = 0.15;
export const CRASH_WAIT_MS = 2 * 60_000;
export const SPEED_EVERY_MS = 15 * 60_000;
export const MPS_TO_MPH = 2.236936;

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function cleanTrail(raw: unknown, now: number): TrailPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((p: any) => p && num(p.lat) !== null && num(p.lng) !== null && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && num(p.at) !== null && now - p.at <= TRAIL_HOURS * 3600_000)
    .map((p: any) => ({ lat: p.lat, lng: p.lng, at: p.at })).slice(-MAX_TRAIL);
}
export function cleanTrip(raw: any): SafetyTrip | null {
  if (!raw || typeof raw !== "object" || typeof raw.placeId !== "string" || num(raw.lat) === null || num(raw.lng) === null || num(raw.due) === null) return null;
  return { placeId: raw.placeId.slice(0, 40), placeName: text(raw.placeName, 40) || "a place", lat: raw.lat, lng: raw.lng, radius: Math.max(50, Math.min(2000, num(raw.radius) ?? 150)), started: num(raw.started) ?? 0, due: raw.due, eta: num(raw.eta), lateSent: raw.lateSent === true };
}
export function cleanCrash(raw: any): CrashCheck | null {
  return raw && num(raw.at) !== null && num(raw.lat) !== null && num(raw.lng) !== null ? { at: raw.at, lat: raw.lat, lng: raw.lng } : null;
}
export function cleanSchedule(raw: any): AlertSchedule {
  const days = Array.isArray(raw?.days) ? [...new Set(raw.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))] as number[] : [1, 2, 3, 4, 5];
  const mins = (v: unknown, d: number) => { const n = num(v); return n === null ? d : Math.max(0, Math.min(1439, Math.round(n))); };
  const tz = typeof raw?.tz === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(raw.tz) && raw.tz.length <= 60 ? raw.tz : "America/Chicago";
  return { on: raw?.on === true, days: days.sort(), from: mins(raw?.from, 15 * 60), to: mins(raw?.to, 18 * 60), tz };
}
export function cleanInfo(raw: any): EmergencyInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const contacts = (Array.isArray(raw.contacts) ? raw.contacts : []).map((c: any) => ({ name: text(c?.name, 40), phone: text(c?.phone, 30).replace(/[^\d+()\-. ]/g, "") })).filter((c: { name: string; phone: string }) => c.name || c.phone).slice(0, 3);
  const info = { allergies: text(raw.allergies, 200), meds: text(raw.meds, 200), conditions: text(raw.conditions, 200), blood: text(raw.blood, 6), contacts };
  return info.allergies || info.meds || info.conditions || info.blood || contacts.length ? info : null;
}

/** Whether alerts may go now under this schedule (always, when it's off). */
export function alertsNow(s: AlertSchedule | null | undefined, now: number): boolean {
  if (!s?.on) return true;
  let day = 0, mins = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: s.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    mins = Number(get("hour")) * 60 + Number(get("minute"));
  } catch { return true; }
  if (!s.days.includes(day)) return false;
  return s.from <= s.to ? mins >= s.from && mins <= s.to : mins >= s.from || mins <= s.to;
}

/** Keeps a point when they moved 75 m or 10 minutes went by, for one day. */
export function addToTrail(trail: TrailPoint[], fix: SafetyFix): TrailPoint[] {
  const last = trail[trail.length - 1];
  const next = !last || distanceM(last, fix) >= 75 || fix.at - last.at >= 10 * 60_000 ? [...trail, { lat: fix.lat, lng: fix.lng, at: fix.at }] : trail;
  return next.filter((p) => fix.at - p.at <= TRAIL_HOURS * 3600_000).slice(-MAX_TRAIL);
}

/** About how long to get there: straight-line distance a third longer, at the speed they're going (or walking pace). */
export function etaFor(trip: SafetyTrip, fix: SafetyFix): number {
  const m = distanceM(trip, fix) * 1.3;
  const speed = fix.speed !== null && fix.speed > 1.5 ? fix.speed : 1.4;
  return fix.at + Math.round((m / speed) * 1000);
}

export type PlusState = { trail: TrailPoint[]; lowBatterySent: boolean; speedAlertAt: number; crash: CrashCheck | null; trip: SafetyTrip | null };
export type PlusEvent = { kind: PlusEventKind; at: number; mph?: number; placeName?: string; lat?: number; lng?: number; battery?: number };

/** What one new reading changes (prev is the reading before it). */
export function stepPlus(s: PlusState, prev: SafetyFix | null, fix: SafetyFix, opts: { speedMph: number }): { state: PlusState; events: PlusEvent[] } {
  const events: PlusEvent[] = [];
  let { lowBatterySent, speedAlertAt, crash, trip } = s;
  const trail = addToTrail(s.trail, fix);
  if (fix.battery !== null) {
    if (fix.battery <= LOW_BATTERY && !lowBatterySent) { lowBatterySent = true; events.push({ kind: "lowBattery", at: fix.at, battery: fix.battery }); }
    else if (fix.battery >= 0.3) lowBatterySent = false;
  }
  if (opts.speedMph > 0 && fix.speed !== null && fix.speed * MPS_TO_MPH > opts.speedMph && fix.at - speedAlertAt >= SPEED_EVERY_MS) {
    speedAlertAt = fix.at; events.push({ kind: "speed", at: fix.at, mph: Math.round(fix.speed * MPS_TO_MPH), lat: fix.lat, lng: fix.lng });
  }
  // A sudden stop: from 30 mph or more to nearly still, slowing faster than 7 m/s² (a hard brake is about 3.5).
  if (!crash && prev && prev.speed !== null && fix.speed !== null && prev.speed >= 13.4 && fix.speed <= 1.5) {
    const dt = (fix.at - prev.at) / 1000;
    if (dt >= 0.5 && dt <= 10 && (prev.speed - fix.speed) / dt >= 7) { crash = { at: fix.at, lat: fix.lat, lng: fix.lng }; events.push({ kind: "crash", at: fix.at, lat: fix.lat, lng: fix.lng }); }
  }
  if (trip) {
    if (distanceM(trip, fix) <= trip.radius) { events.push({ kind: "tripDone", at: fix.at, placeName: trip.placeName }); trip = null; }
    else trip = { ...trip, eta: etaFor(trip, fix) };
  }
  return { state: { trail, lowBatterySent, speedAlertAt, crash, trip }, events };
}

/** The notification words for the extra alerts. */
export function plusAlert(e: PlusEvent, who: string): { title: string; body: string } {
  switch (e.kind) {
    case "checkin": return { title: `${who} checked in`, body: `${who} says they're OK.` };
    case "lowBattery": return { title: `${who}'s phone is low`, body: `${who}'s battery is at ${Math.round((e.battery ?? 0) * 100)}%. Their location may stop soon.` };
    case "speed": return { title: `${who} is going ${e.mph} mph`, body: `${who} went over your family's speed alert.` };
    case "crash": return { title: `${who} may have been in a crash`, body: `${who}'s phone stopped suddenly from driving speed and they didn't answer. Tap to see where they are.` };
    case "tripDone": return { title: `${who} got to ${e.placeName}`, body: `${who}'s trip to ${e.placeName} is done.` };
    case "tripLate": return { title: `${who} isn't at ${e.placeName} yet`, body: `${who} meant to get to ${e.placeName} by now. Tap to see where they are.` };
  }
}

/** Links that end by themselves. */
export const LINK_ENDS = { "1h": 3600_000, "8h": 8 * 3600_000 } as const;

/** Every n-th point, so a long trail still fits on the map picture. */
export function thin<T>(xs: T[], most: number): T[] {
  if (xs.length <= most) return xs;
  const step = (xs.length - 1) / (most - 1);
  return Array.from({ length: most }, (_, i) => xs[Math.round(i * step)]);
}
export type { SafetyPlace };
