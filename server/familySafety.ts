// Arise Family Safety (shared/familySafety.ts): each person's location, places, drives and SOS, kept as small JSON
// records in the settings table (server/fitKv.ts): one per person, written only by that person, and one per
// family for the places it saved. The family is the FamilyHub one (server/familySpace.ts); nobody outside it sees
// anything, and a person's location is kept only while that person has sharing turned on.
//
// The answers are worked out in plain functions over `deps` (tests/family-safety.test.ts runs them on an in-memory
// store); registerFamilySafetyRoutes only puts them on the web.
import type { Express, RequestHandler } from "express";
import crypto from "node:crypto";
import type { FitKv } from "./fitKv";
import {
  MAX_GUESTS, MAX_PLACES, SAFETY_URL, alertFor, applyFix, cleanFamily, cleanFix, cleanMember, cleanPlace, emptyFamily, setSharing,
  type FamilySafety, type MemberSafety, type SafetyEvent, type SafetyGuest,
} from "../shared/familySafety";
import { linkPage } from "./familySafetyLink";
import { CRASH_WAIT_MS, LINK_ENDS, alertsNow, cleanInfo, cleanSchedule, etaFor, stepPlus, thin, type PlusEvent } from "../shared/familySafetyPlus";

export type SafetyFamily = { ownerId: number; name: string; members: { id: number; name: string }[] };
export type SafetyDeps = {
  kv: FitKv;
  /** The person's FamilyHub family, or null. */
  family: (userId: number) => Promise<SafetyFamily | null>;
  /** Sends a notification to every device of one person. */
  notify: (userId: number, m: { title: string; body: string; url: string; tag?: string }) => Promise<unknown>;
  now?: () => number;
};
type Reply = { status: number; body: any };

const memberKey = (userId: number) => `family_safety_member_${userId}`;
const familyKey = (ownerId: number) => `family_safety_family_${ownerId}`;
const newId = () => crypto.randomBytes(9).toString("base64url");
const linkKey = (key: string) => `family_safety_link_${key}`;
const hashOf = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const TOKEN_OK = /^[A-Za-z0-9_-]{20,64}$/;

/** My circle: my FamilyHub family, or, with none, just me (Dec 29, 2026: it works without a FamilyHub family, and
 *  people are added by link). */
async function circleOf(deps: SafetyDeps, me: number): Promise<SafetyFamily & { solo: boolean }> {
  const fam = await deps.family(me);
  return fam ? { ...fam, solo: false } : { ownerId: me, name: "Your people", members: [{ id: me, name: "You" }], solo: true };
}

/** Trips and crash checks waiting on a time, so they're looked at once a minute (safetyTick). */
const TIMERS = "family_safety_timers";
type Timer = { u: number; kind: "trip" | "crash"; due: number };
async function addTimer(deps: SafetyDeps, t: Timer): Promise<void> {
  const list: Timer[] = Array.isArray(await deps.kv.get(TIMERS)) ? await deps.kv.get(TIMERS) as Timer[] : [];
  await deps.kv.set(TIMERS, [...list.filter((x) => !(x.u === t.u && x.kind === t.kind)), t].slice(-500));
}
const plusToEvent = (e: PlusEvent, userId: number): SafetyEvent => ({ id: newId(), userId, kind: e.kind, at: e.at, ...(e.placeName ? { placeName: e.placeName } : {}), ...(e.lat !== undefined ? { lat: e.lat, lng: e.lng } : {}), ...(e.mph !== undefined ? { mph: e.mph } : {}), ...(e.battery !== undefined ? { battery: e.battery } : {}) });

async function readMember(deps: SafetyDeps, userId: number): Promise<MemberSafety> { return cleanMember(await deps.kv.get(memberKey(userId))); }
async function readFamily(deps: SafetyDeps, ownerId: number): Promise<FamilySafety> { return cleanFamily(await deps.kv.get(familyKey(ownerId)) ?? emptyFamily()); }

/** Tells everyone else in the family, each by their own choice for arrivals and departures (SOS always goes). */
async function tell(deps: SafetyDeps, fam: SafetyFamily, from: number, events: SafetyEvent[]): Promise<void> {
  const who = fam.members.find((m) => m.id === from)?.name || "Someone in your family";
  for (const e of events) {
    const words = alertFor(e, who);
    if (!words) continue;
    for (const m of fam.members) {
      if (m.id === from) continue;
      // Arrivals, departures, finished trips, low battery and speed follow each person's alert choice and times;
      // SOS, a possible crash, a late trip and a check-in always go.
      if (e.kind === "arrive" || e.kind === "leave" || e.kind === "tripDone" || e.kind === "lowBattery" || e.kind === "speed") {
        const theirs = await readMember(deps, m.id);
        if (!theirs.alerts || !alertsNow(theirs.schedule, e.at)) continue;
      }
      try { await deps.notify(m.id, { ...words, url: SAFETY_URL, tag: e.kind === "sos" || e.kind === "safe" ? `safety-sos-${from}` : `safety-${from}` }); }
      catch (err: any) { console.error("[family-safety] notify failed", err?.message); }
    }
  }
}

/** What one person sees: everyone in the family, where those sharing are, the places, the latest alerts, their own
 *  drives, and the drives others chose to show. */
export async function safetyView(deps: SafetyDeps, me: number): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const now = (deps.now ?? Date.now)();
  const family = await readFamily(deps, fam.ownerId);
  const people = await Promise.all(fam.members.map(async (p) => ({ p, s: await readMember(deps, p.id) })));
  const mine = people.find((x) => x.p.id === me)?.s ?? await readMember(deps, me);
  const members = people.map(({ p, s }) => ({
    id: p.id, name: p.name, me: p.id === me, sharing: s.sharing,
    fix: s.sharing ? s.fix : null,
    inside: s.sharing ? s.inside : [],
    driving: s.sharing && !!s.drive,
    sos: s.sos,
    drives: p.id === me || s.shareDrives ? s.drives : [],
    shareDrives: s.shareDrives,
    trail: s.sharing ? thin(s.trail, 120) : [],
    trip: s.sharing ? s.trip : null,
    crash: s.sharing ? s.crash : null,
    info: s.info,
  }));
  const events = people.flatMap(({ s }) => s.events).filter((e) => now - e.at < 7 * 24 * 3600_000).sort((a, b) => b.at - a.at).slice(0, 40);
  // People added by link: everyone in the circle sees where they are while they share.
  const guests = family.guests.map((g) => ({ id: g.id, name: g.name, by: g.by, mine: g.by === me, sharing: g.sharing, fix: g.sharing ? g.fix : null, created: g.created,
    ended: !!g.endsAt && g.endsAt <= now, ...(g.endsAt ? { endsAt: g.endsAt } : {}), ...(g.untilName ? { untilName: g.untilName } : {}) }));
  return { status: 200, body: { family: { name: fam.name }, solo: fam.solo, me, members, guests, places: family.places, events, settings: { sharing: mine.sharing, shareDrives: mine.shareDrives, alerts: mine.alerts, linkVisible: mine.linkVisible, schedule: mine.schedule, info: mine.info }, speedMph: family.speedMph, now } };
}

export async function safetySettings(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  let m = await readMember(deps, me);
  if (typeof body?.sharing === "boolean") m = setSharing(m, body.sharing);
  if (typeof body?.shareDrives === "boolean") m = { ...m, shareDrives: body.shareDrives };
  if (typeof body?.linkVisible === "boolean") m = { ...m, linkVisible: body.linkVisible };
  if (body?.schedule && typeof body.schedule === "object") m = { ...m, schedule: cleanSchedule(body.schedule) };
  if (body?.info !== undefined) m = { ...m, info: cleanInfo(body.info) };
  if (typeof body?.alerts === "boolean") m = { ...m, alerts: body.alerts };
  await deps.kv.set(memberKey(me), m);
  return { status: 200, body: { settings: { sharing: m.sharing, shareDrives: m.shareDrives, alerts: m.alerts, linkVisible: m.linkVisible, schedule: m.schedule, info: m.info } } };
}

/** A location reading (or several queued while offline, oldest first) from my phone or browser. */
export async function safetyLocation(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const now = (deps.now ?? Date.now)();
  const raw = Array.isArray(body?.fixes) ? body.fixes.slice(-50) : [body];
  const fixes = raw.map((r: any) => cleanFix(r, now)).filter(Boolean).sort((a: any, b: any) => a.at - b.at);
  if (!fixes.length) return { status: 400, body: { message: "That isn't a location." } };
  const fam = await circleOf(deps, me);
  let m = await readMember(deps, me);
  // Sharing is off: nothing is kept, and the phone is told to stop sending.
  if (!m.sharing) return { status: 200, body: { sharing: false } };
  const family = await readFamily(deps, fam.ownerId);
  const { places } = family;
  const events: SafetyEvent[] = [];
  let crashNow = false;
  for (const fix of fixes) {
    const prev = m.fix;
    const r = applyFix(m, fix, me, places, newId); m = r.member; events.push(...r.events);
    if (!m.fix || m.fix.at !== fix.at) continue;
    const p = stepPlus({ trail: m.trail, lowBatterySent: m.lowBatterySent, speedAlertAt: m.speedAlertAt, crash: m.crash, trip: m.trip }, prev, fix, { speedMph: family.speedMph });
    const extra = p.events.map((e) => plusToEvent(e, me));
    if (extra.some((e) => e.kind === "crash")) crashNow = true;
    m = { ...m, ...p.state, events: [...extra.filter((e) => e.kind !== "crash").reverse(), ...m.events].slice(0, 60) };
    events.push(...extra);
  }
  await deps.kv.set(memberKey(me), m);
  await tell(deps, fam, me, events.filter((e) => e.kind !== "drive" && e.kind !== "crash"));
  // A sudden stop: ask me first; my family gets an SOS if I don't answer in 2 minutes (safetyTick).
  if (crashNow && m.crash) {
    await addTimer(deps, { u: me, kind: "crash", due: m.crash.at + CRASH_WAIT_MS });
    try { await deps.notify(me, { title: "Are you OK?", body: "Your phone stopped suddenly from driving speed. Tap to tell your family you're OK, or they'll get an SOS in 2 minutes.", url: SAFETY_URL, tag: `safety-crash-${me}` }); } catch { /* the phone may be off */ }
  }
  // Links that end when I get to a place.
  const arrived = new Set(events.filter((e) => e.kind === "arrive").map((e) => e.placeId));
  if (arrived.size && family.guests.some((g) => g.by === me && g.untilPlace && arrived.has(g.untilPlace) && !g.endsAt)) {
    const f = await readFamily(deps, fam.ownerId);
    f.guests = f.guests.map((g) => (g.by === me && g.untilPlace && arrived.has(g.untilPlace) && !g.endsAt ? { ...g, endsAt: now, sharing: false, fix: null } : g));
    await deps.kv.set(familyKey(fam.ownerId), f);
  }
  return { status: 200, body: { sharing: true, places: places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, radius: p.radius })) } };
}

/** Adds or changes a place (anyone in the family), or removes one (`remove: id`). */
export async function safetyPlaces(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const f = await readFamily(deps, fam.ownerId);
  if (typeof body?.remove === "string") {
    f.places = f.places.filter((p) => p.id !== body.remove);
  } else {
    const place = cleanPlace({ ...body?.place, id: typeof body?.place?.id === "string" && body.place.id ? body.place.id : newId() });
    if (!place) return { status: 400, body: { message: "A place needs a name and a spot on the map." } };
    const at = f.places.findIndex((p) => p.id === place.id);
    if (at < 0 && f.places.length >= MAX_PLACES) return { status: 409, body: { message: `A family can save up to ${MAX_PLACES} places.` } };
    f.places = at < 0 ? [...f.places, place] : f.places.map((p, i) => (i === at ? place : p));
  }
  await deps.kv.set(familyKey(fam.ownerId), f);
  return { status: 200, body: { places: f.places } };
}

/** SOS: tells everyone in my family, with where I am if my phone could tell. It does not contact emergency
 *  services. `safe: true` clears it and tells them I'm safe. */
export async function safetySos(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const now = (deps.now ?? Date.now)();
  let m = await readMember(deps, me);
  if (body?.safe === true) {
    if (!m.sos) return { status: 200, body: { sos: null } };
    const e: SafetyEvent = { id: newId(), kind: "safe", userId: me, at: now };
    m = { ...m, sos: null, events: [e, ...m.events].slice(0, 60) };
    await deps.kv.set(memberKey(me), m);
    await tell(deps, fam, me, [e]);
    return { status: 200, body: { sos: null } };
  }
  const fix = body?.fix ? cleanFix(body.fix, now) : null;
  const note = typeof body?.note === "string" ? body.note.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const sos = { at: now, ...(fix ? { lat: fix.lat, lng: fix.lng } : {}), ...(note ? { note } : {}) };
  const e: SafetyEvent = { id: newId(), kind: "sos", userId: me, at: now, ...(fix ? { lat: fix.lat, lng: fix.lng } : {}), ...(note ? { note } : {}) };
  m = { ...m, sos, events: [e, ...m.events].slice(0, 60) };
  await deps.kv.set(memberKey(me), m);
  await tell(deps, fam, me, [e]);
  return { status: 200, body: { sos, told: fam.members.filter((x) => x.id !== me).length } };
}

/** Adds someone by link: a new secret for them, kept only as a hash. The answer has the secret once, for the link. */
export async function safetyInvite(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const name = typeof body?.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  if (!name) return { status: 400, body: { message: "Type their name first." } };
  const f = await readFamily(deps, fam.ownerId);
  if (f.guests.length >= MAX_GUESTS) return { status: 409, body: { message: `You can add up to ${MAX_GUESTS} people by link. Remove someone first.` } };
  const fromName = (fam.solo ? "" : fam.members.find((m) => m.id === me)?.name) || (typeof body?.fromName === "string" ? body.fromName.replace(/\s+/g, " ").trim().slice(0, 40) : "") || "Someone";
  const token = crypto.randomBytes(18).toString("base64url");
  const created = (deps.now ?? Date.now)();
  const ends = body?.ends;
  const until = typeof ends === "object" && ends && typeof ends.placeId === "string" ? f.places.find((p) => p.id === ends.placeId) : undefined;
  const guest: SafetyGuest = { id: newId(), name, key: hashOf(token), by: me, fromName, created, sharing: false, fix: null,
    ...(ends === "1h" || ends === "8h" ? { endsAt: created + LINK_ENDS[ends as "1h" | "8h"] } : {}), ...(until ? { untilPlace: until.id, untilName: until.name } : {}) };
  f.guests = [...f.guests, guest];
  await deps.kv.set(familyKey(fam.ownerId), f);
  await deps.kv.set(linkKey(guest.key), { ownerId: fam.ownerId, guestId: guest.id });
  return { status: 200, body: { token, guest: { id: guest.id, name, by: me, mine: true, sharing: false, fix: null, created: guest.created } } };
}

/** Removes someone added by link (their link stops working), or gives them a new link (`renew`). */
export async function safetyGuests(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const f = await readFamily(deps, fam.ownerId);
  const id = typeof body?.remove === "string" ? body.remove : typeof body?.renew === "string" ? body.renew : "";
  const g = f.guests.find((x) => x.id === id);
  if (!g) return { status: 404, body: { message: "That person isn't here anymore." } };
  await deps.kv.set(linkKey(g.key), null);
  if (body?.remove) {
    f.guests = f.guests.filter((x) => x.id !== id);
    await deps.kv.set(familyKey(fam.ownerId), f);
    return { status: 200, body: { ok: true } };
  }
  const token = crypto.randomBytes(18).toString("base64url");
  const key = hashOf(token);
  f.guests = f.guests.map((x) => (x.id === id ? { ...x, key, endsAt: undefined, untilPlace: undefined, untilName: undefined, by: me, fromName: x.by === me ? x.fromName : (fam.members.find((m) => m.id === me)?.name || x.fromName) } : x));
  await deps.kv.set(familyKey(fam.ownerId), f);
  await deps.kv.set(linkKey(key), { ownerId: fam.ownerId, guestId: id });
  return { status: 200, body: { token } };
}

/** The link's own side, with no sign-in: who sent it and where they are (only while they share). */
async function byLink(deps: SafetyDeps, token: string): Promise<{ ownerId: number; f: FamilySafety; g: SafetyGuest } | null> {
  if (!TOKEN_OK.test(token)) return null;
  const key = hashOf(token);
  const rec: any = await deps.kv.get(linkKey(key));
  if (!rec || !Number.isSafeInteger(rec.ownerId)) return null;
  const f = await readFamily(deps, rec.ownerId);
  const g = f.guests.find((x) => x.id === rec.guestId && x.key === key);
  if (!g || (g.endsAt && g.endsAt <= (deps.now ?? Date.now)())) return null;
  return { ownerId: rec.ownerId, f, g };
}
const GONE: Reply = { status: 404, body: { message: "This link isn't working anymore. Ask for a new one." } };

export async function linkView(deps: SafetyDeps, token: string): Promise<Reply> {
  const r = await byLink(deps, token);
  if (!r) return GONE;
  // The one who sent it, and anyone in their family who chose to be seen by people added by link (the owner, Dec 29,
  // 2026: "i cant see the phone battery and other features of my family with the link"): where they are, at which
  // saved place, driving or not, battery, and when their phone last checked in.
  const fam = await circleOf(deps, r.g.by);
  const shown = await Promise.all(fam.members.map(async (p) => ({ p, s: await readMember(deps, p.id) })));
  const card = (name: string, s: MemberSafety, sender: boolean) => ({
    name, sender, sharing: s.sharing && !!s.fix,
    ...(s.sharing && s.fix ? { lat: s.fix.lat, lng: s.fix.lng, acc: s.fix.acc, at: s.fix.at, battery: s.fix.battery, driving: !!s.drive, place: r.f.places.find((pl) => s.inside.includes(pl.id))?.name ?? null } : {}),
    sos: s.sos ? { at: s.sos.at } : null,
    // Emergency info shows on a link only while that person has SOS on.
    info: s.sos && s.info ? s.info : null,
  });
  const sender = shown.find((x) => x.p.id === r.g.by);
  const people = [
    card(r.g.fromName, sender?.s ?? await readMember(deps, r.g.by), true),
    ...shown.filter((x) => x.p.id !== r.g.by && x.s.linkVisible && x.s.sharing && x.s.fix).map((x) => card(x.p.name, x.s, false)),
  ];
  const them = people[0];
  return { status: 200, body: { from: r.g.fromName, name: r.g.name, people, ...(r.g.endsAt ? { endsAt: r.g.endsAt } : {}), ...(r.g.untilName ? { untilName: r.g.untilName } : {}), them: them.sharing ? { lat: them.lat, lng: them.lng, acc: them.acc, at: them.at } : null, sharing: r.g.sharing, now: (deps.now ?? Date.now)() } };
}

/** Where the person with the link is, from their browser; the one who sent it is told the first time. */
export async function linkLocation(deps: SafetyDeps, token: string, body: any): Promise<Reply> {
  const r = await byLink(deps, token);
  if (!r) return GONE;
  const now = (deps.now ?? Date.now)();
  const fix = cleanFix({ lat: body?.lat, lng: body?.lng, acc: body?.acc, speed: body?.speed, battery: body?.battery, at: now }, now);
  if (!fix) return { status: 400, body: { message: "That isn't a location." } };
  if (r.g.sharing && r.g.fix && now - r.g.fix.at < 8000) return { status: 200, body: { ok: true } };
  const started = !r.g.sharing;
  r.f.guests = r.f.guests.map((x) => (x.id === r.g.id ? { ...x, sharing: true, fix } : x));
  await deps.kv.set(familyKey(r.ownerId), r.f);
  if (started) {
    try { await deps.notify(r.g.by, { title: `${r.g.name} is sharing where they are`, body: `Open Family Safety to see ${r.g.name} on the map.`, url: SAFETY_URL, tag: `safety-guest-${r.g.id}` }); }
    catch (err: any) { console.error("[family-safety] notify failed", err?.message); }
  }
  return { status: 200, body: { ok: true } };
}

export async function linkStop(deps: SafetyDeps, token: string): Promise<Reply> {
  const r = await byLink(deps, token);
  if (!r) return GONE;
  r.f.guests = r.f.guests.map((x) => (x.id === r.g.id ? { ...x, sharing: false, fix: null } : x));
  await deps.kv.set(familyKey(r.ownerId), r.f);
  return { status: 200, body: { ok: true } };
}

/** "I'm OK": tells everyone, with where I am if my phone could tell. */
export async function safetyCheckIn(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const now = (deps.now ?? Date.now)();
  const fix = body?.fix ? cleanFix(body.fix, now) : null;
  const e: SafetyEvent = { id: newId(), kind: "checkin", userId: me, at: now, ...(fix ? { lat: fix.lat, lng: fix.lng } : {}) };
  const m = await readMember(deps, me);
  await deps.kv.set(memberKey(me), { ...m, events: [e, ...m.events].slice(0, 60) });
  await tell(deps, fam, me, [e]);
  return { status: 200, body: { told: fam.members.filter((x) => x.id !== me).length } };
}

/** A trip to a saved place, due by a time: family sees an ETA, and is told if I'm late. `cancel: true` ends it. */
export async function safetyTrip(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const now = (deps.now ?? Date.now)();
  let m = await readMember(deps, me);
  if (body?.cancel) { m = { ...m, trip: null }; await deps.kv.set(memberKey(me), m); return { status: 200, body: { trip: null } }; }
  if (!m.sharing) return { status: 409, body: { message: "Turn on sharing first, so your family can follow your trip." } };
  const { places } = await readFamily(deps, fam.ownerId);
  const place = places.find((p) => p.id === body?.placeId);
  if (!place) return { status: 400, body: { message: "Pick one of your saved places." } };
  const due = Number(body?.due);
  if (!Number.isFinite(due) || due < now + 60_000 || due > now + 24 * 3600_000) return { status: 400, body: { message: "Pick a time later today." } };
  const trip = { placeId: place.id, placeName: place.name, lat: place.lat, lng: place.lng, radius: place.radius, started: now, due, eta: null as number | null, lateSent: false };
  if (m.fix) trip.eta = etaFor(trip, { ...m.fix, at: now });
  m = { ...m, trip };
  await deps.kv.set(memberKey(me), m);
  await addTimer(deps, { u: me, kind: "trip", due });
  return { status: 200, body: { trip } };
}

/** My answer to "Are you OK?": `ok` clears it; `help` sends the SOS now. */
export async function safetyCrash(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const m = await readMember(deps, me);
  if (!m.crash) return { status: 200, body: { crash: null } };
  if (body?.help) { const c = m.crash; await deps.kv.set(memberKey(me), { ...m, crash: null }); return safetySos(deps, me, { fix: { lat: c.lat, lng: c.lng, acc: 50, at: c.at }, note: "Possible crash" }); }
  await deps.kv.set(memberKey(me), { ...m, crash: null });
  return { status: 200, body: { crash: null } };
}

/** The family's speed alert (anyone in it can change it; 0 turns it off). */
export async function safetyFamilySettings(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await circleOf(deps, me);
  const f = await readFamily(deps, fam.ownerId);
  const sp = Number(body?.speedMph);
  f.speedMph = Number.isFinite(sp) && sp >= 25 && sp <= 120 ? Math.round(sp) : 0;
  await deps.kv.set(familyKey(fam.ownerId), f);
  return { status: 200, body: { speedMph: f.speedMph } };
}

/** Once a minute: trips that are late, and crash checks nobody answered (they become an SOS). */
export async function safetyTick(deps: SafetyDeps): Promise<number> {
  const now = (deps.now ?? Date.now)();
  const list: Timer[] = Array.isArray(await deps.kv.get(TIMERS)) ? await deps.kv.get(TIMERS) as Timer[] : [];
  const due = list.filter((t) => t.due <= now);
  if (!due.length) return 0;
  await deps.kv.set(TIMERS, list.filter((t) => t.due > now));
  for (const t of due) {
    const m = await readMember(deps, t.u);
    const fam = await circleOf(deps, t.u);
    if (t.kind === "trip" && m.trip && !m.trip.lateSent && m.trip.due <= now) {
      const e: SafetyEvent = { id: newId(), kind: "tripLate", userId: t.u, at: now, placeName: m.trip.placeName, ...(m.fix ? { lat: m.fix.lat, lng: m.fix.lng } : {}) };
      await deps.kv.set(memberKey(t.u), { ...m, trip: { ...m.trip, lateSent: true }, events: [e, ...m.events].slice(0, 60) });
      await tell(deps, fam, t.u, [e]);
    }
    if (t.kind === "crash" && m.crash && m.crash.at + CRASH_WAIT_MS <= now) {
      const c = m.crash;
      const e: SafetyEvent = { id: newId(), kind: "crash", userId: t.u, at: now, lat: c.lat, lng: c.lng };
      await deps.kv.set(memberKey(t.u), { ...m, crash: null, sos: { at: now, lat: c.lat, lng: c.lng, note: "Possible crash" }, events: [e, ...m.events].slice(0, 60) });
      await tell(deps, fam, t.u, [e]);
    }
  }
  return due.length;
}

/** Forgets everything Family Safety kept about me (sharing off, location, drives, alerts). */
export async function safetyForget(deps: SafetyDeps, me: number): Promise<Reply> {
  await deps.kv.set(memberKey(me), null);
  return { status: 200, body: { ok: true } };
}

export function registerFamilySafetyRoutes(app: Express, authMiddleware: RequestHandler, deps: SafetyDeps) {
  const run = (fn: (me: number, req: any) => Promise<Reply>) => async (req: any, res: any) => {
    const id = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(id)) return res.status(403).json({ message: "Sign in to your own account to use Family Safety." });
    res.set("Cache-Control", "no-store");
    try { const r = await fn(id, req); return res.status(r.status).json(r.body); }
    catch (e: any) { console.error("[family-safety]", e?.message); return res.status(503).json({ message: "Family Safety can't be reached right now. Please try again." }); }
  };
  app.get("/api/family-safety", authMiddleware, run((me) => safetyView(deps, me)));
  app.post("/api/family-safety/settings", authMiddleware, run((me, req) => safetySettings(deps, me, req.body)));
  app.post("/api/family-safety/location", authMiddleware, run((me, req) => safetyLocation(deps, me, req.body)));
  app.post("/api/family-safety/places", authMiddleware, run((me, req) => safetyPlaces(deps, me, req.body)));
  app.post("/api/family-safety/sos", authMiddleware, run((me, req) => safetySos(deps, me, req.body)));
  app.delete("/api/family-safety/me", authMiddleware, run((me) => safetyForget(deps, me)));
  app.post("/api/family-safety/invite", authMiddleware, run((me, req) => safetyInvite(deps, me, req.body)));
  app.post("/api/family-safety/guests", authMiddleware, run((me, req) => safetyGuests(deps, me, req.body)));
  app.post("/api/family-safety/checkin", authMiddleware, run((me, req) => safetyCheckIn(deps, me, req.body)));
  app.post("/api/family-safety/trip", authMiddleware, run((me, req) => safetyTrip(deps, me, req.body)));
  app.post("/api/family-safety/crash", authMiddleware, run((me, req) => safetyCrash(deps, me, req.body)));
  app.post("/api/family-safety/family", authMiddleware, run((me, req) => safetyFamilySettings(deps, me, req.body)));
  // Late trips and unanswered crash checks, looked at once a minute.
  const ticker = setInterval(() => { void safetyTick(deps).catch((e) => console.error("[family-safety tick]", e?.message)); }, 60_000);
  (ticker as any).unref?.();

  // The link (no sign-in): a page anyone can open, and its two calls. A few calls a minute from one address at most.
  const hits = new Map<string, { n: number; at: number }>();
  const slow = (req: any) => {
    const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "?"), now = Date.now();
    const h = hits.get(ip);
    if (!h || now - h.at > 60_000) { hits.set(ip, { n: 1, at: now }); if (hits.size > 5000) hits.clear(); return false; }
    return ++h.n > 40;
  };
  const open = (fn: (token: string, req: any) => Promise<Reply>) => async (req: any, res: any) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" });
    if (slow(req)) return res.status(429).json({ message: "Too many tries. Wait a minute." });
    try { const r = await fn(String(req.params.token || ""), req); return res.status(r.status).json(r.body); }
    catch (e: any) { console.error("[family-safety link]", e?.message); return res.status(503).json({ message: "This can't be reached right now. Please try again." }); }
  };
  app.get("/api/safety-link/:token", open((t) => linkView(deps, t)));
  app.post("/api/safety-link/:token/location", open((t, req) => linkLocation(deps, t, req.body)));
  app.post("/api/safety-link/:token/stop", open((t) => linkStop(deps, t)));
  app.get("/where/:token", (req: any, res: any) => {
    res.set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
    res.send(linkPage(String(req.params.token || "")));
  });
}
