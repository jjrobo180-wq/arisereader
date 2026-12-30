// Kept apart from lib/legendsNotify.ts so the hubs load only this, not the quotes.
import { isNativeApp, nativeListen } from "@/lib/nativeApp";

let installed = false;
/** Tapping the morning quote opens Famous Quotes & Life Lessons in the hub that's open (or LifeHub). Set up by each hub. */
export function installLegendsTaps(): void {
  if (installed || !isNativeApp()) return;
  installed = true;
  void nativeListen("LocalNotifications", "localNotificationActionPerformed", (e: any) => {
    if (!e?.notification?.extra?.drakeQuote) return;
    const hub = /^#\/(workhub|teacher-hub)/.test(window.location.hash) ? "workhub" : "lifehub";
    window.location.hash = `#/${hub}?go=pro&app=drake`;
  });
}
