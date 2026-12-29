// Kept apart from lib/drakeNotify.ts so the hubs load only this, not the quotes.
import { isNativeApp, nativeListen } from "@/lib/nativeApp";

let installed = false;
/** Tapping the morning quote opens Drake Quotes in the hub that's open (or LifeHub). Set up by each hub. */
export function installDrakeTaps(): void {
  if (installed || !isNativeApp()) return;
  installed = true;
  void nativeListen("LocalNotifications", "localNotificationActionPerformed", (e: any) => {
    if (!e?.notification?.extra?.drakeQuote) return;
    const hub = /^#\/(workhub|teacher-hub)/.test(window.location.hash) ? "workhub" : "lifehub";
    window.location.hash = `#/${hub}?go=pro&app=drake`;
  });
}
