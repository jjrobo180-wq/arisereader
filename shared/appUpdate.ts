// The "update the app" pop-up in the Todo Super App iPhone app, and the admin's own notifications.
// The owner (Dec 29, 2026): "put a update app pop up for arise todo and for me to send notifications out myself,
// without needing you all the time".
//
// The pop-up asks people to get the newer version from the App Store; the app itself never downloads code (App
// Review 2.5.2). Which version is newest comes from Apple (the App Store's lookup), so it works by itself: once Apple
// approves a version, everyone on an older one is asked. The admin can switch it off, add a line about what's new, or
// say that versions below one number must update (no "Later").

export type UpdateSettings = { on: boolean; message: string; minVersion: string };
export type UpdateInfo = UpdateSettings & { version: string; url: string };
export const DEFAULT_UPDATE: UpdateSettings = { on: true, message: "", minVersion: "" };
export const UPDATE_LATER_MS = 3 * 24 * 3600 * 1000;
export const UPDATE_CHECK_MS = 6 * 3600 * 1000;

const VERSION = /^\d{1,4}(\.\d{1,4}){0,3}$/;
export const isVersion = (v: unknown): v is string => typeof v === "string" && VERSION.test(v.trim());

/** -1, 0 or 1: 1.0.16 is newer than 1.0.9, and 1.1 is the same as 1.1.0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function cleanUpdateSettings(raw: unknown): UpdateSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    on: o.on !== false,
    message: typeof o.message === "string" ? o.message.trim().slice(0, 240) : "",
    minVersion: isVersion(o.minVersion) ? String(o.minVersion).trim() : "",
  };
}

/** What the app shows: nothing, a pop-up with "Later", or one that has to be answered. A version the person said
 *  "Later" to is asked about again after three days; a newer one at once. */
export function updateDecision(info: UpdateInfo | null, mine: string, later: { version: string; until: number } | null, now = Date.now()): "none" | "later" | "required" {
  if (!info || !info.on || !isVersion(mine) || !isVersion(info.version)) return "none";
  if (compareVersions(info.version, mine) <= 0) return "none"; // up to date, or a TestFlight build ahead of the store
  if (info.minVersion && compareVersions(mine, info.minVersion) < 0) return "required";
  if (later && later.version === info.version && now < later.until) return "none";
  return "later";
}

// The admin's notifications.
// "parents": only Arise Reader parents (role parent), on any device (Jan 1, 2027).
export type NotifyTo = "iphone" | "all" | "parents";
export type NotifyDraft = { title: string; body: string; path: string; to: NotifyTo };
/** Where a notification can open (a tap on it). */
export const NOTIFY_PLACES: { path: string; label: string }[] = [
  { path: "/#/lifehub", label: "LifeHub" },
  { path: "/#/workhub", label: "WorkHub" },
  { path: "/#/familyhub", label: "FamilyHub" },
  { path: "/#/reader", label: "Arise Reader (parents)" },
];

export function cleanNotifyDraft(raw: unknown): NotifyDraft | { error: string } {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = typeof o.title === "string" ? o.title.trim() : "";
  const body = typeof o.body === "string" ? o.body.trim() : "";
  if (!title) return { error: "Add a title." };
  if (!body) return { error: "Add a message." };
  if (title.length > 60) return { error: "Keep the title to 60 characters." };
  if (body.length > 200) return { error: "Keep the message to 200 characters." };
  const path = NOTIFY_PLACES.some((p) => p.path === o.path) ? String(o.path) : "/#/lifehub";
  const to: NotifyTo = o.to === "all" ? "all" : o.to === "parents" ? "parents" : "iphone";
  return { title, body, path, to };
}
