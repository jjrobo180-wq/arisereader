// The two welcome mornings on the iPhone (shared/welcomeNudges.ts picks and words them): planned when setup finishes,
// scheduled on the phone, and re-checked each time the app comes to the front (a morning they've already opened the
// app on is dropped). Never asks for permission: setup's own Notifications page does that.
import { planWelcomeNudges, welcomeOver, WELCOME_IDS, type WelcomePlan } from "@shared/welcomeNudges";
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";
import { TODO_REMINDER_URL } from "@shared/todoReminders";

const PLUGIN = /localnotif/i;
const NAME = "LocalNotifications";
const KEY = (userId: number | string) => `arise-welcome:${userId}`;
const call = (method: string, options?: unknown) => nativeCall(PLUGIN, NAME, method, options);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Called when setup finishes: what the mornings should say. */
export function planWelcome(userId: number | string, plan: Omit<WelcomePlan, "made">): void {
  try { localStorage.setItem(KEY(userId), JSON.stringify({ ...plan, made: today() })); } catch { /* no mornings */ }
  void keepWelcomeNudges(userId);
}

/** Puts the mornings still to come on the phone (or takes them off once they're over). */
export async function keepWelcomeNudges(userId: number | string): Promise<void> {
  if (!isNativeApp() || !hasNativePlugin(PLUGIN)) return;
  let plan: WelcomePlan | null = null;
  try { plan = JSON.parse(localStorage.getItem(KEY(userId)) || "null"); } catch { plan = null; }
  if (!plan?.made) return;
  const now = new Date();
  await call("cancel", { notifications: WELCOME_IDS.map((id) => ({ id })) }).catch(() => {});
  if (welcomeOver(plan, now)) { try { localStorage.removeItem(KEY(userId)); } catch { /* fine */ } return; }
  let granted = false;
  try { const r: any = await call("checkPermissions"); granted = String(r?.display) === "granted"; } catch { granted = false; }
  if (!granted) return;
  const notifications = planWelcomeNudges(plan, now).map((n) => ({ id: n.id, title: n.title, body: n.body, threadIdentifier: "arise-welcome",
    schedule: { at: n.at, allowWhileIdle: true }, extra: { url: `${TODO_REMINDER_URL}?go=tasks&view=today` } }));
  if (notifications.length) await call("schedule", { notifications }).catch(() => {});
}
