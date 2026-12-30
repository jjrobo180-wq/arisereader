// Arise Family Safety (FamilyHub, LifeHub and WorkHub plugin "safety"): live location sharing in the family,
// arrival and departure alerts for places the family saves, driving reports and an SOS alert to the family.
// The rules here are pure, so they're tested (tests/family-safety.test.ts); server/familySafety.ts keeps the
// records and sends the alerts, and native/arise-location sends the phone's location while the app is closed.
//
// Sharing is each person's own choice: nobody's location is kept or shown until that person turns sharing on for
// themselves, on their own device, and turning it off stops it and clears where they were. Drives are kept only
// while sharing is on, and the family sees them only when the driver chooses to show them.
//
// SOS sends a notification with the person's location to everyone in their family. It does not contact emergency
// services: the screen offers a Call 911 button that opens the phone's dialer, and the person places that call.

import {
  cleanCrash, cleanInfo, cleanSchedule, cleanTrail, cleanTrip, plusAlert,
  type AlertSchedule, type CrashCheck, type EmergencyInfo, type PlusEvent, type PlusEventKind, type SafetyTrip, type TrailPoint,
} from "./familySafetyPlus";
export const SAFETY_SECTION = "safety";
/** Where a tapped alert opens: Family Safety in FamilyHub. */
export const SAFETY_URL = "/#/familyhub?go=safety";

export type SafetyPlace = { id: string; name: string; lat: number; lng: number; /** meters */ radius: number };
/** One location reading from a phone. `speed` is meters a second (null when the phone doesn't know). */
export type SafetyFix = { lat: number; lng: number; acc: number; speed: number | null; at: number; battery: number | null };
export type SafetyEventKind = "arrive" | "leave" | "sos" | "safe" | "drive" | PlusEventKind;
export type SafetyEvent = { id: string; kind: SafetyEventKind; userId: number; at: number; placeId?: string; placeName?: string; lat?: number; lng?: number; mph?: number; battery?: number; note?: string };
/** A finished drive. Speeds are km/h, distance km. Hard brakes and hard starts are estimated from the speed the
 *  phone reports between readings a few seconds apart, so they're a guide, not a measurement. */
export type SafetyDrive = { id: string; start: number; end: number; km: number; topKph: number; avgKph: number; hardBrakes: number; hardStarts: number; fastKm: number; from?: string; to?: string };
/** A drive still going. */
export type DriveState = { start: number; lastAt: number; lat: number; lng: number; km: number; topKph: number; hardBrakes: number; hardStarts: number; fastKm: number; speed: number; slowSince: number | null; from?: string };
export type SafetySos = { at: number; lat?: number; lng?: number; note?: string };

/** What the server keeps for one person (only they write it). */
export type MemberSafety = {
  sharing: boolean;
  /** Show my driving reports to my family. */
  shareDrives: boolean;
  /** Show me to people my family added by link, too (each person's own choice; off until they turn it on). The one
   *  who sent a link is always shown on it. */
  linkVisible: boolean;
  /** Send me arrival and departure alerts about my family. */
  alerts: boolean;
  fix: SafetyFix | null;
  inside: string[];
  drive: DriveState | null;
  drives: SafetyDrive[];
  events: SafetyEvent[];
  sos: SafetySos | null;
  // The extra features (shared/familySafetyPlus.ts).
  /** Where I went today, kept only while I share. */
  trail: TrailPoint[];
  lowBatterySent: boolean;
  speedAlertAt: number;
  crash: CrashCheck | null;
  trip: SafetyTrip | null;
  schedule: AlertSchedule;
  info: EmergencyInfo | null;
};
/** Someone added with a link (Dec 29, 2026, the owner: "send a message with link & the person receiving shouldn't
 *  have to log in"). They open the link in any browser: they see where the person who sent it is, and can share where
 *  they are back, while the page is open. Only a hash of the link's secret is kept (`key`). */
export type SafetyGuest = { id: string; name: string; key: string; by: number; fromName: string; created: number; sharing: boolean; fix: SafetyFix | null;
  /** The link ends by itself at this time, or when the one who sent it gets to this place. */ endsAt?: number; untilPlace?: string; untilName?: string };
/** What the family shares: the places that send alerts, and the people added by link. */
export type FamilySafety = { places: SafetyPlace[]; guests: SafetyGuest[]; /** Tell the family when someone drives faster than this (0 = off). */ speedMph: number };
export const MAX_GUESTS = 30;

export const MAX_PLACES = 20;
export const MAX_DRIVES = 30;
export const MAX_EVENTS = 60;
export const MIN_RADIUS = 75;
export const MAX_RADIUS = 2000;
/** Faster than this (m/s, about 15 mph) for a reading means a drive has started. */
export const DRIVE_START_MS = 6.7;
/** Slower than this (m/s) for DRIVE_STOP_MIN minutes ends it. */
export const DRIVE_SLOW_MS = 2;
export const DRIVE_STOP_MIN = 4;
/** A gap this long between readings ends a drive where it was last seen. */
export const DRIVE_GAP_MIN = 15;
/** Change of speed, m/s², that counts as a hard brake or a hard start (about 8 mph a second). */
export const HARD_MS2 = 3.5;
/** Above this many km/h counts toward "fast" distance (about 80 mph). */
export const FAST_KPH = 129;

export const emptyMember = (): MemberSafety => ({ sharing: false, shareDrives: false, linkVisible: false, alerts: true, fix: null, inside: [], drive: null, drives: [], events: [], sos: null,
  trail: [], lowBatterySent: false, speedAlertAt: 0, crash: null, trip: null, schedule: cleanSchedule(null), info: null });
export const emptyFamily = (): FamilySafety => ({ places: [], guests: [], speedMph: 0 });

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const idOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v);

/** Distance in meters between two points (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A location reading from a phone or browser, or null when it isn't one. Readings far in the future are refused;
 *  ones without a time get `now`. */
export function cleanFix(raw: any, now: number): SafetyFix | null {
  if (!raw || typeof raw !== "object") return null;
  const lat = num(raw.lat), lng = num(raw.lng);
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const acc = Math.max(0, Math.min(5000, num(raw.acc) ?? 50));
  const sp = num(raw.speed);
  const at = num(raw.at) ?? now;
  if (at > now + 5 * 60_000 || at < now - 7 * 24 * 3600_000) return null;
  const b = num(raw.battery);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: Math.round(acc), speed: sp !== null && sp >= 0 && sp < 100 ? sp : null, at, battery: b !== null && b >= 0 && b <= 1 ? Math.round(b * 100) / 100 : null };
}

export function cleanPlace(raw: any): SafetyPlace | null {
  if (!raw || typeof raw !== "object" || !idOk(raw.id)) return null;
  const name = text(raw.name, 40);
  const lat = num(raw.lat), lng = num(raw.lng);
  if (!name || lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const radius = Math.round(Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, num(raw.radius) ?? 150)));
  return { id: raw.id, name, lat, lng, radius };
}

export function cleanFamily(raw: any): FamilySafety {
  const places: SafetyPlace[] = [];
  const seen = new Set<string>();
  for (const p of Array.isArray(raw?.places) ? raw.places : []) {
    const c = cleanPlace(p);
    if (c && !seen.has(c.id) && places.length < MAX_PLACES) { seen.add(c.id); places.push(c); }
  }
  const guests: SafetyGuest[] = [];
  for (const g of Array.isArray(raw?.guests) ? raw.guests : []) {
    const c = cleanGuest(g);
    if (c && !seen.has(c.id) && guests.length < MAX_GUESTS) { seen.add(c.id); guests.push(c); }
  }
  const sp = num(raw?.speedMph);
  return { places, guests, speedMph: sp !== null && sp >= 25 && sp <= 120 ? Math.round(sp) : 0 };
}

export function cleanGuest(raw: any): SafetyGuest | null {
  if (!raw || typeof raw !== "object" || !idOk(raw.id) || typeof raw.key !== "string" || !/^[a-f0-9]{64}$/.test(raw.key)) return null;
  const name = text(raw.name, 40), by = num(raw.by), created = num(raw.created) ?? 0;
  if (!name || by === null || !Number.isSafeInteger(by)) return null;
  const sharing = raw.sharing === true;
  return { id: raw.id, name, key: raw.key, by, fromName: text(raw.fromName, 40) || "Someone", created, sharing, fix: sharing && raw.fix ? cleanFix(raw.fix, num(raw.fix?.at) ?? 0) : null , ...(num(raw.endsAt) !== null ? { endsAt: raw.endsAt } : {}), ...(idOk(raw.untilPlace) ? { untilPlace: raw.untilPlace, untilName: text(raw.untilName, 40) || "a place" } : {}) };
}

/** The words that go with a link, ready for a text message. */
export function inviteMessage(guestName: string, fromName: string, url: string): string {
  const first = guestName.trim().split(/\s+/)[0] || "Hi";
  return `${first}, here's where I am, live: ${url}\nTap it to see me on a map. You can share where you are back if you want. No app or sign-in needed. – ${fromName}`;
}

/** A stored record read back (anything missing or broken falls back to the defaults). */
export function cleanMember(raw: any): MemberSafety {
  const m = emptyMember();
  if (!raw || typeof raw !== "object") return m;
  m.sharing = raw.sharing === true;
  m.shareDrives = raw.shareDrives === true;
  m.linkVisible = raw.linkVisible === true;
  m.alerts = raw.alerts !== false;
  m.fix = m.sharing && raw.fix ? cleanFix(raw.fix, Number.isFinite(raw.fix?.at) ? raw.fix.at : 0) : null;
  m.inside = m.sharing && Array.isArray(raw.inside) ? raw.inside.filter(idOk).slice(0, MAX_PLACES) : [];
  m.drive = m.sharing && raw.drive && typeof raw.drive === "object" && Number.isFinite(raw.drive.start) ? raw.drive as DriveState : null;
  m.drives = Array.isArray(raw.drives) ? raw.drives.filter((d: any) => d && idOk(d.id) && Number.isFinite(d.start) && Number.isFinite(d.end)).slice(0, MAX_DRIVES) : [];
  m.events = Array.isArray(raw.events) ? raw.events.filter((e: any) => e && idOk(e.id) && Number.isFinite(e.at)).slice(0, MAX_EVENTS) : [];
  m.sos = raw.sos && Number.isFinite(raw.sos.at) ? { at: raw.sos.at, ...(num(raw.sos.lat) !== null && num(raw.sos.lng) !== null ? { lat: raw.sos.lat, lng: raw.sos.lng } : {}), ...(text(raw.sos.note, 200) ? { note: text(raw.sos.note, 200) } : {}) } : null;
  // A day back from the newest point (each new reading trims it again, shared/familySafetyPlus.ts addToTrail).
  const newest = Array.isArray(raw.trail) ? raw.trail.reduce((t: number, p: any) => (typeof p?.at === "number" && p.at > t ? p.at : t), 0) : 0;
  m.trail = m.sharing ? cleanTrail(raw.trail, newest) : [];
  m.lowBatterySent = raw.lowBatterySent === true;
  m.speedAlertAt = num(raw.speedAlertAt) ?? 0;
  m.crash = m.sharing ? cleanCrash(raw.crash) : null;
  m.trip = m.sharing ? cleanTrip(raw.trip) : null;
  m.schedule = cleanSchedule(raw.schedule);
  m.info = cleanInfo(raw.info);
  return m;
}

/** Turning sharing off stops it and forgets where I was and the drive in progress (saved drives stay until deleted). */
export function setSharing(m: MemberSafety, on: boolean): MemberSafety {
  return on ? { ...m, sharing: true } : { ...m, sharing: false, fix: null, inside: [], drive: null, trail: [], crash: null, trip: null };
}

/** The places a reading is in. Leaving needs the reading to be clearly outside (the radius plus its accuracy, at
 *  least 50 m more), so a wobbly reading at the edge doesn't send arrive, leave, arrive. */
export function placesAt(fix: SafetyFix, places: readonly SafetyPlace[], wasInside: readonly string[]): string[] {
  const out: string[] = [];
  for (const p of places) {
    const d = distanceM(fix, p);
    const was = wasInside.includes(p.id);
    if (was ? d <= p.radius + Math.max(50, Math.min(fix.acc, 500)) : d + Math.min(fix.acc, p.radius) / 2 <= p.radius && fix.acc <= Math.max(p.radius * 2, 200)) out.push(p.id);
  }
  return out;
}

const kph = (ms: number) => ms * 3.6;

/** Moves a drive along with one reading. Returns the drive still going (or null) and a drive that just ended. */
export function stepDrive(state: DriveState | null, fix: SafetyFix, placeName: string | undefined, makeId: () => string): { drive: DriveState | null; done: SafetyDrive | null } {
  const finish = (s: DriveState, end: number, to?: string): SafetyDrive | null => {
    const mins = (end - s.start) / 60_000;
    if (s.km < 0.5 || mins < 2) return null;
    return { id: makeId(), start: s.start, end, km: Math.round(s.km * 10) / 10, topKph: Math.round(s.topKph), avgKph: Math.round(s.km / (mins / 60)), hardBrakes: s.hardBrakes, hardStarts: s.hardStarts, fastKm: Math.round(s.fastKm * 10) / 10, ...(s.from ? { from: s.from } : {}), ...(to ? { to } : {}) };
  };
  if (state && fix.at - state.lastAt > DRIVE_GAP_MIN * 60_000) {
    // The phone went quiet: the drive ended where it was last seen, and this reading may start another.
    const done = finish(state, state.lastAt);
    const next = stepDrive(null, fix, placeName, makeId);
    return { drive: next.drive, done };
  }
  if (!state) {
    const sp = fix.speed;
    if (sp === null || sp < DRIVE_START_MS || fix.acc > 100) return { drive: null, done: null };
    return { drive: { start: fix.at, lastAt: fix.at, lat: fix.lat, lng: fix.lng, km: 0, topKph: kph(sp), hardBrakes: 0, hardStarts: 0, fastKm: 0, speed: sp, slowSince: null, ...(placeName ? { from: placeName } : {}) }, done: null };
  }
  if (fix.at <= state.lastAt) return { drive: state, done: null };
  const dt = (fix.at - state.lastAt) / 1000;
  const legM = distanceM(state, fix);
  // A reading that jumps faster than any car (a bad fix) is skipped.
  if (legM / dt > 70 && fix.acc > 30) return { drive: state, done: null };
  const sp = fix.speed ?? legM / dt;
  const s: DriveState = { ...state, lastAt: fix.at, lat: fix.lat, lng: fix.lng, km: state.km + legM / 1000, topKph: Math.max(state.topKph, fix.acc <= 50 ? kph(sp) : 0), speed: sp };
  if (kph(sp) > FAST_KPH) s.fastKm += legM / 1000;
  if (dt <= 15 && fix.speed !== null) {
    const a = (sp - state.speed) / dt;
    if (a <= -HARD_MS2) s.hardBrakes += 1;
    else if (a >= HARD_MS2) s.hardStarts += 1;
  }
  if (sp < DRIVE_SLOW_MS) {
    s.slowSince = state.slowSince ?? fix.at;
    if (fix.at - s.slowSince >= DRIVE_STOP_MIN * 60_000) return { drive: null, done: finish(s, s.slowSince, placeName) };
  } else s.slowSince = null;
  return { drive: s, done: null };
}

/** One reading taken in: where I am now, the places I arrived at or left, and a drive that ended. */
export function applyFix(m: MemberSafety, fix: SafetyFix, userId: number, places: readonly SafetyPlace[], makeId: () => string): { member: MemberSafety; events: SafetyEvent[]; drive: SafetyDrive | null } {
  if (!m.sharing) return { member: m, events: [], drive: null };
  // An older reading than the one kept (a queued one sent late) doesn't move me back.
  if (m.fix && fix.at < m.fix.at) return { member: m, events: [], drive: null };
  const known = new Set(places.map((p) => p.id));
  const was = m.inside.filter((id) => known.has(id));
  const now = placesAt(fix, places, was);
  const name = (id: string) => places.find((p) => p.id === id)?.name ?? "a place";
  const events: SafetyEvent[] = [
    ...was.filter((id) => !now.includes(id)).map((id): SafetyEvent => ({ id: makeId(), kind: "leave", userId, at: fix.at, placeId: id, placeName: name(id) })),
    ...now.filter((id) => !was.includes(id)).map((id): SafetyEvent => ({ id: makeId(), kind: "arrive", userId, at: fix.at, placeId: id, placeName: name(id) })),
  ];
  const here = now[0] ? name(now[0]) : undefined;
  const { drive, done } = stepDrive(m.drive, fix, here, makeId);
  if (done) events.push({ id: makeId(), kind: "drive", userId, at: done.end });
  return {
    member: { ...m, fix, inside: now, drive, drives: done ? [done, ...m.drives].slice(0, MAX_DRIVES) : m.drives, events: [...events.slice().reverse(), ...m.events].slice(0, MAX_EVENTS) },
    events, drive: done,
  };
}

export const KM_PER_MILE = 1.609344;
export const miles = (km: number) => Math.round((km / KM_PER_MILE) * 10) / 10;
export const mph = (kmh: number) => Math.round(kmh / KM_PER_MILE);

/** How far, said the way people say it: "300 ft", "0.4 mi", "12 mi". */
export function sayDistance(m: number): string {
  const ft = m * 3.28084;
  if (ft < 1000) return `${Math.max(10, Math.round(ft / 10) * 10)} ft`;
  const mi = m / 1609.344;
  return mi < 10 ? `${Math.round(mi * 10) / 10} mi` : `${Math.round(mi)} mi`;
}

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function sayAgo(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

/** The notification an event sends to the rest of the family (a finished drive sends none). */
export function alertFor(e: SafetyEvent, who: string): { title: string; body: string } | null {
  if (e.kind === "checkin" || e.kind === "lowBattery" || e.kind === "speed" || e.kind === "crash" || e.kind === "tripDone" || e.kind === "tripLate") return plusAlert({ ...e, kind: e.kind } as PlusEvent, who);
  if (e.kind === "arrive") return { title: `${who} got to ${e.placeName ?? "a saved place"}`, body: `${who} arrived at ${e.placeName ?? "a saved place"}.` };
  if (e.kind === "leave") return { title: `${who} left ${e.placeName ?? "a saved place"}`, body: `${who} left ${e.placeName ?? "a saved place"}.` };
  if (e.kind === "sos") return { title: `SOS from ${who}`, body: `${who} pressed SOS in Family Safety${e.lat !== undefined ? ". Tap to see where they are." : "."}${e.note ? ` "${e.note}"` : ""}` };
  if (e.kind === "safe") return { title: `${who} is safe`, body: `${who} turned off their SOS alert.` };
  return null;
}

/** An Apple Maps link to a point (opens Maps on iPhone, the Apple Maps website elsewhere). */
export const mapsLink = (lat: number, lng: number, label?: string) => `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(label || "Location")}`;

/** The words the iPhone asks with (arisetodo/ios-app/configure-ios.py reads the same sentences from here in tests). */
export const LOCATION_ALWAYS_REASON = "If you turn on location sharing in Family Safety, Todo Super App shares your location with your FamilyHub family and the people you add in Family Safety, even when the app is closed, so they can see where you are, get an alert when you arrive at or leave a place your family saved, like home or school, and see your driving reports if you choose to show them. You can turn sharing off at any time in Family Safety.";
