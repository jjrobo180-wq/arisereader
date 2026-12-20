// The full-screen quick launch widgets in the Todo Super App iPhone app (native/widget-extension/DuoLaunch.swift, the
// owner's ten designs, Dec 20, 2026). Tasks come from the board the task widgets already read (lib/duoBoard.ts) and
// the day's events from the Life slot (shared/homeWidgets.ts); this adds what only Mail and Messenger know: unread
// email, the latest emails, and unread chats. One slot per hub: "duo.launch" (LifeHub), "duo.launch.family"
// (FamilyHub) and "duo.launch.work" (WorkHub). launchData is pure, so it's tested.
import { hasNativePlugin, isNativeApp, nativeFlavor } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { publishRaw } from "@/lib/duoBoard";

export { launchData, launchSlot, mailTime, type LaunchData, type LaunchHub, type LaunchMail } from "@shared/launchWidget";
import { launchData, launchSlot, type LaunchHub } from "@shared/launchWidget";

/** Only the Todo Super App iPhone app has these widgets. */
const launchSupported = () => isNativeApp() && nativeFlavor() === "todo" && hasNativePlugin(/arise.?widgets/i);

let busy = false;
/** Asks Mail and Messenger and sends the widgets what they found. Quietly does nothing outside the iPhone app. */
export async function refreshLaunchWidget(hub: LaunchHub, token: string | null | undefined): Promise<void> {
  if (!token || busy || !launchSupported()) return;
  busy = true;
  try {
    const headers = { Authorization: `Bearer ${token}` };
    const get = async (path: string) => {
      const r = await fetch(`${API_BASE}${path}`, { cache: "no-store", headers });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const [mail, chat] = await Promise.allSettled([get("/api/mail"), get(`/api/team-chat/state?hub=${hub}`)]);
    const data = launchData(mail.status === "fulfilled" ? mail.value : null, chat.status === "fulfilled" ? chat.value : null, new Date());
    publishRaw({ id: launchSlot(hub), title: "Quick launch", value: String(data.mailUnread), launch: data });
  } catch { /* the widget keeps what it had */ } finally { busy = false; }
}
