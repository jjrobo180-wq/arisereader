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
  MAX_PLACES, SAFETY_URL, alertFor, applyFix, cleanFamily, cleanFix, cleanMember, cleanPlace, emptyFamily, setSharing,
  type FamilySafety, type MemberSafety, type SafetyEvent,
} from "../shared/familySafety";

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
const NO_FAMILY: Reply = { status: 404, body: { code: "NO_FAMILY", message: "Family Safety works inside a FamilyHub family. Start or join one in FamilyHub first." } };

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
      if (e.kind === "arrive" || e.kind === "leave") { const theirs = await readMember(deps, m.id); if (!theirs.alerts) continue; }
      try { await deps.notify(m.id, { ...words, url: SAFETY_URL, tag: e.kind === "sos" || e.kind === "safe" ? `safety-sos-${from}` : `safety-${from}` }); }
      catch (err: any) { console.error("[family-safety] notify failed", err?.message); }
    }
  }
}

/** What one person sees: everyone in the family, where those sharing are, the places, the latest alerts, their own
 *  drives, and the drives others chose to show. */
export async function safetyView(deps: SafetyDeps, me: number): Promise<Reply> {
  const fam = await deps.family(me);
  if (!fam) return NO_FAMILY;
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
  }));
  const events = people.flatMap(({ s }) => s.events).filter((e) => now - e.at < 7 * 24 * 3600_000).sort((a, b) => b.at - a.at).slice(0, 40);
  return { status: 200, body: { family: { name: fam.name }, me, members, places: family.places, events, settings: { sharing: mine.sharing, shareDrives: mine.shareDrives, alerts: mine.alerts }, now } };
}

export async function safetySettings(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await deps.family(me);
  if (!fam) return NO_FAMILY;
  let m = await readMember(deps, me);
  if (typeof body?.sharing === "boolean") m = setSharing(m, body.sharing);
  if (typeof body?.shareDrives === "boolean") m = { ...m, shareDrives: body.shareDrives };
  if (typeof body?.alerts === "boolean") m = { ...m, alerts: body.alerts };
  await deps.kv.set(memberKey(me), m);
  return { status: 200, body: { settings: { sharing: m.sharing, shareDrives: m.shareDrives, alerts: m.alerts } } };
}

/** A location reading (or several queued while offline, oldest first) from my phone or browser. */
export async function safetyLocation(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const now = (deps.now ?? Date.now)();
  const raw = Array.isArray(body?.fixes) ? body.fixes.slice(-50) : [body];
  const fixes = raw.map((r: any) => cleanFix(r, now)).filter(Boolean).sort((a: any, b: any) => a.at - b.at);
  if (!fixes.length) return { status: 400, body: { message: "That isn't a location." } };
  const fam = await deps.family(me);
  if (!fam) return NO_FAMILY;
  let m = await readMember(deps, me);
  // Sharing is off: nothing is kept, and the phone is told to stop sending.
  if (!m.sharing) return { status: 200, body: { sharing: false } };
  const { places } = await readFamily(deps, fam.ownerId);
  const events: SafetyEvent[] = [];
  for (const fix of fixes) { const r = applyFix(m, fix, me, places, newId); m = r.member; events.push(...r.events); }
  await deps.kv.set(memberKey(me), m);
  await tell(deps, fam, me, events.filter((e) => e.kind !== "drive"));
  return { status: 200, body: { sharing: true, places: places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, radius: p.radius })) } };
}

/** Adds or changes a place (anyone in the family), or removes one (`remove: id`). */
export async function safetyPlaces(deps: SafetyDeps, me: number, body: any): Promise<Reply> {
  const fam = await deps.family(me);
  if (!fam) return NO_FAMILY;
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
  const fam = await deps.family(me);
  if (!fam) return NO_FAMILY;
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
}
