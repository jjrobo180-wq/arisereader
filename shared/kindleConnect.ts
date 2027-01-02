// Kindle Fridge Screen, Connect (the owner, Jan 2, 2027: "add qr code to the setup so users have 3 options of logging
// in - also allow qr code so users can easily switch to their personal hub … kind like the new apple homepod … a way for
// a user to use siri or their phone to add to the kindle … camera … photos … a way to turn on and off lights").
//
// What one Kindle knows (a device record on the server, server/kindleLink.ts): whose Kindle it is, the family members
// who added themselves (each may have a 4-digit PIN), whose day it's showing for a few minutes, an announcement, a
// shared photo. And what its owner set up (their Connect settings): what the fridge screen shows, a camera still, and
// smart-home buttons that call a web address. The addresses are secrets: they stay on the server (encrypted) and the
// phone only ever sees them masked. Pure, so it's tested.

export const SHOW_MINUTES = [2, 5, 10, 15] as const;
export const PHOTO_MINUTES = [10, 60, 0] as const; // 0: until it's taken down
export const ANNOUNCE_MINUTES = 30;
export const MAX_PEOPLE = 8;
export const MAX_BUTTONS = 8;
export const PIN_TRIES = 5;
export const PIN_LOCK_MS = 10 * 60_000;

export type KindlePerson = { id: number; name: string; /** "salt:hash" (server/kindleLink.ts), or "" for no PIN. */ pin: string };
export type Announcement = { id: string; text: string; by: string; at: number; until: number };
export type SharedPhoto = { id: string; by: string; at: number; /** 0: until it's taken down */ until: number };
export type KindleDevice = {
  v: 1;
  owner: number;
  name: string;
  people: KindlePerson[];
  show: { id: number; until: number } | null;
  ann: Announcement | null;
  photo: SharedPhoto | null;
  fails: Record<string, { n: number; until: number }>;
};

export const HOME_ICONS = ["bulb", "bulb-off", "scene", "lock", "fan", "power"] as const;
export type HomeIcon = (typeof HOME_ICONS)[number];
export const HOME_ICON_NAMES: Record<HomeIcon, string> = { bulb: "Lights on", "bulb-off": "Lights off", scene: "Scene", lock: "Lock", fan: "Fan", power: "Power" };
export type HomeButton = { id: string; name: string; icon: HomeIcon; method: "POST" | "GET"; /** encrypted on the server */ url: string; /** encrypted JSON body, or "" */ body: string };
export type ConnectShow = { faces: boolean; qr: boolean; minutes: (typeof SHOW_MINUTES)[number]; photos: boolean; camera: boolean; home: boolean; announce: boolean };
export type KindleConf = { show: ConnectShow; camera: { name: string; url: string } | null; buttons: HomeButton[] };

export const defaultShow = (): ConnectShow => ({ faces: true, qr: true, minutes: 5, photos: true, camera: true, home: true, announce: true });
export const defaultConf = (): KindleConf => ({ show: defaultShow(), camera: null, buttons: [] });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function newDevice(owner: number, name = "Kindle"): KindleDevice {
  return { v: 1, owner, name: str(name, 40) || "Kindle", people: [], show: null, ann: null, photo: null, fails: {} };
}

/** A saved device record made safe; null when it isn't one. */
export function cleanDevice(raw: unknown): KindleDevice | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, any>) : null;
  if (!r || !Number.isInteger(r.owner) || r.owner <= 0) return null;
  const seen = new Set<number>();
  const people: KindlePerson[] = [];
  for (const p of Array.isArray(r.people) ? r.people : []) {
    if (!p || !Number.isInteger(p.id) || p.id <= 0 || seen.has(p.id)) continue;
    seen.add(p.id);
    people.push({ id: p.id, name: str(p.name, 40) || "Someone", pin: typeof p.pin === "string" && /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(p.pin) ? p.pin : "" });
  }
  const ann = r.ann && typeof r.ann === "object" && str(r.ann.text, 200) ? { id: str(r.ann.id, 24) || "a", text: str(r.ann.text, 200), by: str(r.ann.by, 40), at: num(r.ann.at), until: num(r.ann.until) } : null;
  const photo = r.photo && typeof r.photo === "object" && str(r.photo.id, 24) ? { id: str(r.photo.id, 24), by: str(r.photo.by, 40), at: num(r.photo.at), until: num(r.photo.until) } : null;
  const fails: KindleDevice["fails"] = {};
  if (r.fails && typeof r.fails === "object") for (const [k, f] of Object.entries(r.fails as Record<string, any>)) if (/^\d{1,12}$/.test(k) && f) fails[k] = { n: Math.max(0, Math.min(99, Math.floor(num(f.n)))), until: num(f.until) };
  return {
    v: 1, owner: r.owner, name: str(r.name, 40) || "Kindle", people: people.slice(0, MAX_PEOPLE),
    show: r.show && Number.isInteger(r.show.id) && r.show.id > 0 ? { id: r.show.id, until: num(r.show.until) } : null,
    ann, photo, fails,
  };
}

export function cleanConf(raw: unknown): KindleConf {
  const d = defaultConf();
  const r = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const s = r.show && typeof r.show === "object" ? r.show : {};
  const bool = (v: unknown, or: boolean) => (typeof v === "boolean" ? v : or);
  const show: ConnectShow = {
    faces: bool(s.faces, d.show.faces), qr: bool(s.qr, d.show.qr), photos: bool(s.photos, d.show.photos), camera: bool(s.camera, d.show.camera),
    home: bool(s.home, d.show.home), announce: bool(s.announce, d.show.announce),
    minutes: (SHOW_MINUTES as readonly number[]).includes(s.minutes) ? s.minutes : d.show.minutes,
  };
  const camera = r.camera && typeof r.camera === "object" && typeof r.camera.url === "string" && r.camera.url ? { name: str(r.camera.name, 40) || "Camera", url: r.camera.url.slice(0, 4000) } : null;
  const ids = new Set<string>();
  const buttons: HomeButton[] = [];
  for (const b of Array.isArray(r.buttons) ? r.buttons : []) {
    if (!b || typeof b.url !== "string" || !b.url) continue;
    const id = str(b.id, 24) || Math.random().toString(36).slice(2, 10);
    if (ids.has(id)) continue;
    ids.add(id);
    buttons.push({ id, name: str(b.name, 30) || "Button", icon: (HOME_ICONS as readonly string[]).includes(b.icon) ? b.icon : "bulb", method: b.method === "GET" ? "GET" : "POST", url: b.url.slice(0, 4000), body: typeof b.body === "string" ? b.body.slice(0, 4000) : "" });
  }
  return { show, camera, buttons: buttons.slice(0, MAX_BUTTONS) };
}

/* ---------------- whose day is showing ---------------- */

/** The person whose day shows now, or null for the Kindle owner's family screen. */
export function showing(d: KindleDevice, now: number): KindlePerson | null {
  if (!d.show || d.show.until <= now) return null;
  return d.people.find((p) => p.id === d.show!.id) ?? null;
}
export function startShowing(d: KindleDevice, personId: number, minutes: number, now: number): KindleDevice {
  if (!d.people.some((p) => p.id === personId)) return d;
  const m = (SHOW_MINUTES as readonly number[]).includes(minutes) ? minutes : 5;
  return { ...d, show: { id: personId, until: now + m * 60_000 } };
}
export const stopShowing = (d: KindleDevice): KindleDevice => ({ ...d, show: null });

export function addPerson(d: KindleDevice, p: { id: number; name: string }): KindleDevice | null {
  if (d.people.some((x) => x.id === p.id)) return { ...d, people: d.people.map((x) => (x.id === p.id ? { ...x, name: str(p.name, 40) || x.name } : x)) };
  if (d.people.length >= MAX_PEOPLE) return null;
  return { ...d, people: [...d.people, { id: p.id, name: str(p.name, 40) || "Someone", pin: "" }] };
}
export function removePerson(d: KindleDevice, id: number): KindleDevice {
  const fails = { ...d.fails }; delete fails[String(id)];
  return { ...d, people: d.people.filter((p) => p.id !== id), show: d.show?.id === id ? null : d.show, fails };
}

/* ---------------- PINs ---------------- */

export const pinOk = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4}$/.test(pin);
/** Whether this person's PIN may be tried now (not locked after too many wrong tries). */
export function pinLocked(d: KindleDevice, id: number, now: number): boolean {
  const f = d.fails[String(id)];
  return !!f && f.n >= PIN_TRIES && f.until > now;
}
/** After a wrong PIN: one more try counted; the 5th locks it for 10 minutes. */
export function pinWrong(d: KindleDevice, id: number, now: number): KindleDevice {
  const f = d.fails[String(id)];
  const n = f && f.until > now ? f.n + 1 : 1;
  return { ...d, fails: { ...d.fails, [String(id)]: { n, until: now + PIN_LOCK_MS } } };
}
export function pinRight(d: KindleDevice, id: number): KindleDevice {
  const fails = { ...d.fails }; delete fails[String(id)];
  return { ...d, fails };
}

/* ---------------- announcements and photos ---------------- */

export function announce(d: KindleDevice, text: string, by: string, now: number, id: string): KindleDevice {
  const t = str(text, 200);
  if (!t) return d;
  return { ...d, ann: { id, text: t, by: str(by, 40), at: now, until: now + ANNOUNCE_MINUTES * 60_000 } };
}
export const activeAnnouncement = (d: KindleDevice, now: number): Announcement | null => (d.ann && d.ann.until > now ? d.ann : null);
export const activePhoto = (d: KindleDevice, now: number): SharedPhoto | null => (d.photo && (d.photo.until === 0 || d.photo.until > now) ? d.photo : null);
export function sharePhoto(d: KindleDevice, id: string, by: string, minutes: number, now: number): KindleDevice {
  const m = (PHOTO_MINUTES as readonly number[]).includes(minutes) ? minutes : 10;
  return { ...d, photo: { id, by: str(by, 40), at: now, until: m === 0 ? 0 : now + m * 60_000 } };
}

/** Changes whenever what the Kindle should show changes on its own (a new announcement or photo, a profile starting or
 *  running out), so the page's little check (/kindle/ping) reloads it then and only then. */
export function pingVersion(d: KindleDevice | null, now: number): string {
  if (!d) return "0";
  const who = showing(d, now);
  const a = activeAnnouncement(d, now), p = activePhoto(d, now);
  return [who ? who.id : 0, a ? a.id : "", p ? p.id : ""].join(".");
}

/* ---------------- web addresses (camera, buttons) ---------------- */

const PORTS = new Set(["", "443", "8123", "8443"]);
/** A camera or button address that may be called: https, a name (not a bare or private address is checked again on the
 *  server after DNS), no password in it, the usual ports. */
export function checkAddress(raw: unknown): { ok: true; url: string; host: string } | { ok: false; why: string } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return { ok: false, why: "Paste the address." };
  if (s.length > 2000) return { ok: false, why: "That address is too long." };
  let u: URL;
  try { u = new URL(s); } catch { return { ok: false, why: "That isn't a web address." }; }
  if (u.protocol !== "https:") return { ok: false, why: "It has to start with https:// so it's private on the way." };
  if (u.username || u.password) return { ok: false, why: "Leave the user name and password out of the address." };
  const h = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h || h === "localhost" || /\.(localhost|local|internal|lan|home|corp|arpa)$/.test(h) || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":"))
    return { ok: false, why: "Use an address on the internet (like a Home Assistant Cloud or IFTTT link). Addresses that only work at home can't be reached." };
  if (!PORTS.has(u.port)) return { ok: false, why: "That port isn't allowed. Use the normal https address." };
  return { ok: true, url: u.toString(), host: h };
}
/** What the phone shows of a saved address: where it goes, not the secret part. */
export function maskAddress(url: string): string {
  try { const u = new URL(url); return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}/…`; } catch { return "…"; }
}
/** A button's body: empty, or JSON (checked here so a typo shows on the phone, not when the button's tapped). */
export function checkBody(raw: unknown): { ok: true; body: string } | { ok: false; why: string } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return { ok: true, body: "" };
  if (s.length > 2000) return { ok: false, why: "That's too long." };
  try { JSON.parse(s); return { ok: true, body: s }; } catch { return { ok: false, why: "The body has to be JSON, like {\"entity_id\": \"light.kitchen\"}." }; }
}

/** "2 min ago" for the camera still. */
export function agoWords(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`;
}

/* ---------------- Siri (native/arise-intents/AriseKindleIntents.swift → client/src/lib/kindleLinks.ts) ---------------- */
export type KindleLink = { do: "note" | "add" | "announce"; text: string };
/** The Kindle link Siri opens the app with (arisetodo://kindle?do=…&text=…), or null. */
export function readKindleLink(url: string): KindleLink | null {
  const m = /^arisetodo:\/\/kindle\/?\?(.*)$/i.exec(String(url || "").trim());
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const what = q.get("do"), text = (q.get("text") || "").replace(/\s+/g, " ").trim().slice(0, 280);
  if (!text || (what !== "note" && what !== "add" && what !== "announce")) return null;
  return { do: what, text };
}

