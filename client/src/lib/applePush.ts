// Apple push notifications in the Todo Super App iPhone app (plugin: @capacitor/push-notifications).
// Reminders are scheduled on the phone (nativeReminders.ts); these are the notifications only the
// server knows about (a message, something shared with you, a test). The app hands the server its
// Apple device token once notifications are allowed; tapping a notification opens its page.
import { apiRequest } from "@/lib/queryClient";
import { hasNativePlugin, isNativeApp, nativeCall, nativeFlavor, nativeListen, notificationHash } from "@/lib/nativeApp";
import { duoLinkFor } from "@shared/superApps";

/** Which app the server sends to (Todo Super App unless this is the Educator app). */
const appKey = () => { const f = nativeFlavor(); return f === "educator" || f === "eyegaze" || f === "fit" || f === "trainer" || f === "notes" || f === "reader" ? f : undefined; };

const PLUGIN = /^pushnotif/i;
const NAME = "PushNotifications";
let started = false;
let lastToken = "";
/** Why this iPhone isn't signed up yet, in words (Apple's error, or the server's). */
let lastProblem = "";
let tokenWaiters: ((ok: boolean) => void)[] = [];
const settle = (ok: boolean) => { const w = tokenWaiters; tokenWaiters = []; w.forEach((f) => f(ok)); };
export const applePushProblem = () => lastProblem;
/** This iPhone's token, kept for the device (not an account) so signing out can always forget it. */
const TOKEN_KEY = "arise-apns-token";

export const applePushAvailable = (): boolean => hasNativePlugin(PLUGIN);
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const open = (url: string) => {
  if (!url) return;
  // In Todo Super App, Cooked, Personal Training, Arise Notes and Podster are plugins: a coach's message (#/fit), a
  // client's request (#/trainer) or a Notes alert opens that plugin here, not the app's own screens.
  const inDuo = nativeFlavor() === "todo" ? duoLinkFor(url) : null;
  if (inDuo) { window.location.hash = inDuo; return; }
  // Arise Notes links to its own page (/notes/#/usage); the Notes iPhone app is that page.
  const notes = /^\/notes\/#(.*)$/.exec(url);
  if (notes && nativeFlavor() === "notes") { window.location.hash = notes[1] || "/"; return; }
  const hash = notificationHash(url);
  if (hash !== null) window.location.hash = hash;
};

/** A reply typed on a notification: an email answers the email, a chat message goes into that chat. If it can't be
 *  sent, the phone says so with a notification, so a reply never disappears without a word. */
export async function sendQuickReply(reply: { kind?: string; id?: string }, text: string): Promise<boolean> {
  const words = text.trim();
  if (!words || !reply?.id) return false;
  try {
    if (reply.kind === "mail") await apiRequest("POST", "/api/mail/quick-reply", { id: reply.id, text: words });
    else if (reply.kind === "chat") await apiRequest("POST", `/api/team-chat/c/${encodeURIComponent(reply.id)}/messages`, { text: words });
    else return false;
    return true;
  } catch {
    void nativeCall(/localnotif/i, "LocalNotifications", "schedule", { notifications: [{ id: 930_001, title: "Your reply wasn't sent", body: `“${words.slice(0, 80)}” Open the app to try again.`, schedule: { at: new Date(Date.now() + 1000) } }] }).catch(() => {});
    return false;
  }
}

/** Signs this iPhone up with the server. Asks iOS first only when `ask` (a person turning notifications on). */
export async function startApplePush(ask = false): Promise<boolean> {
  if (!isNativeApp() || !applePushAvailable()) return false;
  try {
    const now = await nativeCall(PLUGIN, NAME, "checkPermissions");
    let state = String(now?.receive ?? "");
    if (state !== "granted" && ask) state = String((await nativeCall(PLUGIN, NAME, "requestPermissions"))?.receive ?? "");
    if (state !== "granted") return false;
    if (!started) {
      started = true;
      const add = (event: string, fn: (e: any) => void) => nativeListen(NAME, event, fn);
      await add("registration", (t: { value?: string }) => {
        const token = String(t?.value || "");
        if (!token) return;
        try { localStorage.setItem(TOKEN_KEY, token); } catch { /* still sent to the server */ }
        // Ready once the server has it (Apple gives the same token again on each launch).
        void apiRequest("POST", "/api/push/apple", { token, timeZone: zone(), app: appKey() })
          .then(() => { lastToken = token; lastProblem = ""; settle(true); })
          .catch((e: any) => { lastToken = ""; lastProblem = `The server didn't save this iPhone (${String(e?.message || "no connection").replace(/^\d+:\s*/, "").slice(0, 120)}).`; settle(false); });
      });
      await add("registrationError", (e: any) => { lastProblem = `Apple didn't give this iPhone a notification address (${String(e?.error || e?.message || "unknown error").slice(0, 120)}).`; settle(false); });
      await add("pushNotificationActionPerformed", (e: any) => {
        // Held down and replied (Dec 31, 2026): send what was typed, like Messages, without opening the app's page.
        const reply = e?.notification?.data?.reply;
        if (e?.actionId === "reply" && reply && typeof e?.inputValue === "string") { void sendQuickReply(reply, e.inputValue); return; }
        open(String(e?.notification?.data?.url || e?.notification?.data?.aps?.url || ""));
      });
    }
    await nativeCall(PLUGIN, NAME, "register");
    return true;
  } catch {
    return false;
  }
}

/** Someone just signed in (or the app opened signed in): hand the server this iPhone's token for that
 *  account, if notifications are already allowed. Asks nothing. */
export async function syncApplePush(): Promise<void> {
  if (lastToken || !isNativeApp() || !applePushAvailable()) return;
  await startApplePush(false);
}

/** True once this iPhone has handed the server its Apple device token in this launch. */
export const applePushReady = (): boolean => !!lastToken;

/** Signs this iPhone up if it isn't yet, and waits (up to `ms`) for the server to have it. */
export async function ensureApplePush(ms = 10_000): Promise<boolean> {
  if (lastToken) return true;
  const waiting = new Promise<boolean>((resolve) => { tokenWaiters.push(resolve); setTimeout(() => resolve(!!lastToken), ms); });
  const asked = await startApplePush(true);
  if (!asked) { if (!lastProblem) lastProblem = "Notifications are off for Todo Super App in iPhone Settings."; settle(false); }
  return waiting;
}

/** Asks the server to send a real test through Apple to this person's phones. Resolves with how many
 *  phones Apple accepted it for; throws with the server's own words when it couldn't. */
export async function sendAppleTest(): Promise<number> {
  const res = await apiRequest("POST", "/api/arise-todo/push/test", {});
  const data = await res.json().catch(() => ({}));
  return Number(data?.apple ?? 0);
}

/** Stops this iPhone's server notifications (turning notifications off, or signing out). */
export async function stopApplePush(): Promise<void> {
  if (!lastToken) return;
  const token = lastToken;
  lastToken = "";
  await apiRequest("POST", "/api/push/apple/forget", { token, app: appKey() }).catch(() => {});
}

/** Signing out: tells the server to stop sending the account signing out to this iPhone. Uses the
 *  outgoing account's own sign-in (passed in, since it's being cleared), and the token kept for the
 *  device, so it works even when notifications weren't started in this launch. Never throws. */
export async function forgetAppleDevice(authToken: string, apiBase = ""): Promise<void> {
  let token = lastToken;
  if (!token) { try { token = localStorage.getItem(TOKEN_KEY) || ""; } catch { token = ""; } }
  lastToken = "";
  if (!token || !authToken) return;
  await fetch(`${apiBase}/api/push/apple/forget`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ token, app: appKey() }),
    keepalive: true,
  }).catch(() => {});
}
