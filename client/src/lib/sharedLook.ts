// LifeHub and WorkHub share night mode, the theme and where the menu sits, until the person turns "Same settings in
// both hubs" off in Customize. Each hub saves its look in its layout on the account (with lookAt, when it was picked,
// and night), and this device keeps a copy so the other hub can use it at once. The newest choice wins: a theme picked
// on the phone shows on the computer, and a stale copy on one device no longer overrides the account (that kept the
// computer on Classic while the phone had Corkboard).
import { MENU_LOOKS, SHOWN_THEMES } from "@shared/hubLayout";

const SAME_KEY = "arise-same-both-hubs";
const NIGHT_KEY = "arise-night";
const LOOK_KEY = "arise-shared-look";
const OLD_NIGHT = { life: "arise-todo-night", work: "arise-hub-night" } as const;
export type Hub = keyof typeof OLD_NIGHT;
const LOOK_PARTS = ["theme", "menuSide", "deskSide", "menuClose", "menuLook", "sideMark", "lilacBg", "wallpaper"] as const;
type Look = Partial<Record<(typeof LOOK_PARTS)[number], string>> & { at?: string; night?: boolean };
export const SHARED_LOOK_EVENT = "arise:shared-look";

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };
const readLocal = (): Look => { try { return JSON.parse(get(LOOK_KEY) || "{}") || {}; } catch { return {}; } };
const time = (s: unknown) => (typeof s === "string" ? Date.parse(s) || 0 : 0);

/** Whether the two hubs share these settings (yes, until the person says otherwise). */
export const sameBothHubs = () => get(SAME_KEY) !== "0";
export function setSameBothHubs(on: boolean) { set(SAME_KEY, on ? "1" : "0"); window.dispatchEvent(new Event(SHARED_LOOK_EVENT)); }

// ── Automatic: follow the phone's or computer's own light/dark setting (Nov 30, 2026) ───────────────
// A third choice beside Day and Night. While it's on, night mode is whatever the device is set to, and it changes by
// itself when the device does (at sunset, if the phone does that). Picking Day or Night turns it off.
const AUTO_KEY = "arise-night-auto";
/** Whether light/dark follows the device. */
export const nightAuto = () => get(AUTO_KEY) === "1";
/** Whether the device itself is set to dark. */
export const systemDark = () => { try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; } };
/** Turns Automatic on or off (on: night mode follows the device from now on). */
export function writeNightAuto(on: boolean) { set(AUTO_KEY, on ? "1" : "0"); window.dispatchEvent(new Event(SHARED_LOOK_EVENT)); }
// When the device switches between light and dark, everything following it switches too.
try {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const changed = () => { if (nightAuto()) window.dispatchEvent(new Event(SHARED_LOOK_EVENT)); };
  if (mq.addEventListener) mq.addEventListener("change", changed); else (mq as any).addListener?.(changed);
} catch { /* no window (tests) */ }

// Night mode is ONE setting for LifeHub, FamilyHub and WorkHub (the owner, Dec 1, 2026: it must carry over between
// hubs). "Same settings in both hubs" still decides the theme and the menu, never light/dark. The hub arguments stay
// for the callers, and the old per-hub keys are only read when the one setting was never saved.
export function readNight(hub: Hub, oldKey: string = OLD_NIGHT[hub]): boolean {
  if (nightAuto()) return systemDark();
  const v = get(NIGHT_KEY);
  if (v !== null) return v === "1";
  return get(oldKey) === "1";
}
/** Light/dark as it is on this device now (the one setting every hub shares). */
export function currentNight(): boolean {
  const v = get(NIGHT_KEY);
  return v !== null ? v === "1" : get(OLD_NIGHT.life) === "1" || get(OLD_NIGHT.work) === "1";
}
const withoutNight = (l: object) => { const { night: _n, ...rest } = l as any; return rest; };

/** Day or Night, picked by the person (turns Automatic off). */
export function writeNight(hub: Hub, on: boolean, oldKey: string = OLD_NIGHT[hub]) {
  set(AUTO_KEY, "0");
  const v = on ? "1" : "0";
  set(oldKey, v); set(NIGHT_KEY, v); set(OLD_NIGHT.life, v); set(OLD_NIGHT.work, v);
  const l = readLocal(); set(LOOK_KEY, JSON.stringify({ ...l, night: on, at: new Date().toISOString() }));
  window.dispatchEvent(new Event(SHARED_LOOK_EVENT));
}

/**
 * A hub's layout with the newest look on top. When the account's layout is newer than this device's copy (picked on
 * another device), the account wins and this device's copy (and night mode) catch up; otherwise this device's copy
 * (picked in the other hub, or just now) is used.
 */
export function withSharedLook<T extends object>(layout: T, hub?: Hub): T {
  const l: any = layout;
  const local = readLocal();
  if (time(l.lookAt) > time(local.at)) {
    const look: Look = { at: l.lookAt };
    for (const k of LOOK_PARTS) if (typeof l[k] === "string") look[k] = l[k];
    // Your own hub's layout (newer, from another device) sets light/dark for every hub at once. FamilyHub's layout is
    // the whole family's, so it's read without a hub and never sets yours (it switched you to someone else's choice).
    if (hub && typeof l.night === "boolean") { look.night = l.night; if (readNight(hub) !== l.night) { const v = l.night ? "1" : "0"; set(NIGHT_KEY, v); set(OLD_NIGHT.life, v); set(OLD_NIGHT.work, v); setTimeout(() => window.dispatchEvent(new Event(SHARED_LOOK_EVENT)), 0); } }
    else if (typeof local.night === "boolean") look.night = local.night;
    set(LOOK_KEY, JSON.stringify(look));
    return layout;
  }
  if (!sameBothHubs()) return layout;
  const out: any = { ...layout };
  for (const k of LOOK_PARTS) if (typeof local[k] === "string" && (k in out || k === "menuLook" || k === "sideMark" || k === "lilacBg" || k === "wallpaper")) out[k] = local[k];
  // A menu style and another theme never mix (shared/hubLayout.ts): a quiet style keeps Classic's colors. A hidden
  // theme remembered on this device goes back to Original's own colors, like one saved on the account.
  if (out.menuLook === "classic" && typeof out.theme === "string" && !SHOWN_THEMES.includes(out.theme) && !out.theme.startsWith("s-")) out.theme = "classic";
  // A menu style that was taken away (Quiet on Jan 1, 2027; Mac Finder, iPad, Menu on the right, Simple list before it)
  // goes to Original, the look everyone starts on now.
  if (typeof out.menuLook === "string" && !MENU_LOOKS.some((m) => m.id === out.menuLook)) { out.menuLook = "classic"; out.theme = "classic"; }
  if (out.menuLook !== "classic") out.theme = "classic";
  return out;
}
/** A layout about to be saved, stamped when its look changed (theme, menu) so it wins on every device; remembered here too. */
export function stampLook<T extends object>(prev: T, next: T): T {
  const a: any = prev, b: any = next;
  const changed = LOOK_PARTS.some((k) => a[k] !== b[k]);
  // The stamp makes this layout the newest look everywhere, and withSharedLook then takes its `night` too. So it
  // carries light/dark as it is NOW, not as this hub last saved it: a theme picked in WorkHub after switching to
  // Night in LifeHub (or in FamilyHub, or from another device) put the old Day back on every hub, and switching
  // "refused" to stick (the owner, Jan 1, 2027). With Automatic on, no Day or Night is stamped at all.
  const out: any = changed ? { ...withoutNight(next), lookAt: new Date().toISOString(), ...(nightAuto() ? {} : { night: currentNight() }) } : next;
  rememberLook(out);
  return out;
}
/** Night mode saved with the account's layout (so the other device follows). */
export const withNight = <T extends object>(layout: T, on: boolean): T => ({ ...layout, night: on, lookAt: new Date().toISOString() });
/** Remembers a hub's look for the other hub (when they're shared). */
export function rememberLook(layout: object) {
  const l: any = layout, local = readLocal();
  if (!sameBothHubs() && !l.lookAt) return;
  const look: Look = { ...local };
  for (const k of LOOK_PARTS) if (typeof l[k] === "string") look[k] = l[k];
  if (l.lookAt && time(l.lookAt) >= time(local.at)) look.at = l.lookAt;
  set(LOOK_KEY, JSON.stringify(look));
}

// ── Night mode on the account ──────────────────────────────────────────────
// Each hub's layout only reaches the devices that open that same hub, so light/dark also lives on the
// account (server/accountLook.ts): every device and both hubs follow the newest choice.

/** Saves night mode on the account (light, dark, or Automatic), stamped now so it wins everywhere. */
export function pushAccountNight(token: string | null | undefined, on: boolean, apiBase = "", auto = false) {
  if (!token) return;
  const at = new Date().toISOString();
  void fetch(`${apiBase}/api/account/look`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ night: on, auto, at }) }).catch(() => {});
}
/**
 * Asks the account for the newest light/dark choice; when it is newer than this device's, this device follows
 * (both hubs, at once). Returns the choice that now applies, or null when nothing changed.
 */
export async function pullAccountNight(token: string | null | undefined, apiBase = ""): Promise<boolean | null> {
  if (!token) return null;
  try {
    const r = await fetch(`${apiBase}/api/account/look`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!r.ok) return null;
    const look = await r.json();
    if (typeof look?.night !== "boolean" || typeof look?.at !== "string") return null;
    const local = readLocal();
    if (time(look.at) <= time(local.at)) return null;
    const v = look.night ? "1" : "0";
    set(NIGHT_KEY, v); set(OLD_NIGHT.life, v); set(OLD_NIGHT.work, v);
    set(AUTO_KEY, look.auto === true ? "1" : "0");
    set(LOOK_KEY, JSON.stringify({ ...local, night: look.night, at: look.at }));
    window.dispatchEvent(new Event(SHARED_LOOK_EVENT));
    return look.night;
  } catch { return null; }
}
/** Keeps a page in step with the account's light/dark choice: asks now, and each time the app comes back to the front. */
export function followAccountNight(token: string | null | undefined, apiBase = ""): () => void {
  if (!token) return () => {};
  const pull = () => { if (document.visibilityState !== "hidden") void pullAccountNight(token, apiBase); };
  pull();
  window.addEventListener("focus", pull);
  document.addEventListener("visibilitychange", pull);
  return () => { window.removeEventListener("focus", pull); document.removeEventListener("visibilitychange", pull); };
}

