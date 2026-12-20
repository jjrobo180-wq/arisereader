// Small pieces of Podster inside Todo Super App that To Do itself needs without loading Podster: this device's
// Podster id, and turning off new-episode alerts when Podster is taken out of To Do.
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp, nativeAppInfo } from "@/lib/nativeApp";

/** Where Podster's requests go: the app's server in the iPhone app (its page lives at capacitor://localhost, where
 *  there's no server), this site everywhere else. */
export function podsterBase(): string {
  if (isNativeApp()) return nativeAppInfo().api.replace(/\/$/, "");
  return (API_BASE || (typeof location !== "undefined" ? location.origin : "")).replace(/\/$/, "");
}

/** This device's Podster id (the same one the Podster website keeps), sent with every Podster request. */
export function podDevice(): string {
  try { const saved = localStorage.getItem("podscroll.device"); if (saved && /^[A-Za-z0-9_-]{16,40}$/.test(saved)) return saved; } catch { /* made below */ }
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try { localStorage.setItem("podscroll.device", id); } catch { /* used for this visit */ }
  return id;
}

/** The To Do iPhone app's notification token, once notifications are on (client/src/lib/applePush.ts). */
export function duoPushToken(): string | null {
  if (!isNativeApp()) return null;
  let t = ""; try { t = localStorage.getItem("arise-apns-token") || ""; } catch { /* not allowed */ }
  return /^[0-9a-f]{64,200}$/i.test(t) ? t : null;
}

const ALERTS_KEY = "arise-duo-podster-alerts";
/** Podster's new-episode alerts in To Do on this iPhone (on unless turned off in To Do's Notifications). */
export const duoPodAlertsOn = (): boolean => { try { return localStorage.getItem(ALERTS_KEY) !== "0"; } catch { return true; } };
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

/** Hands the server this iPhone's To Do token and the shows followed in To Do's Podster (server/podPush.ts),
 *  so a new episode is a To Do notification that opens it in Podster here. */
export function syncDuoPodPush(authToken: string | null | undefined, follows: string[]): void {
  const apns = duoPushToken();
  if (!apns || !duoPodAlertsOn()) return;
  const base = podsterBase();
  void fetch(`${base}/api/podscroll/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Podscroll-Device": podDevice(), ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: JSON.stringify({ token: apns, follows, timeZone: zone(), app: "todo" }),
  }).catch(() => {});
}

/** Turns Podster's alerts on or off for this iPhone (To Do's Notifications). */
export function setDuoPodAlerts(on: boolean, authToken: string | null | undefined, follows: string[]): void {
  try { localStorage.setItem(ALERTS_KEY, on ? "1" : "0"); } catch { /* this visit only */ }
  if (on) syncDuoPodPush(authToken, follows); else forgetDuoPodPush(authToken);
}

/** Podster was taken out of To Do: no more new-episode alerts on this iPhone (server/podPush.ts). */
export function forgetDuoPodPush(authToken: string | null | undefined): void {
  const apns = duoPushToken();
  if (!apns) return;
  const base = podsterBase();
  void fetch(`${base}/api/podscroll/push/forget`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Podscroll-Device": podDevice(), ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: JSON.stringify({ token: apns, app: "todo" }),
    keepalive: true,
  }).catch(() => {});
}
