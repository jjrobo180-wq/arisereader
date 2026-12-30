// Kept apart from lib/legendsNotify.ts and lib/preventionNotify.ts so the hubs load only this, not their data.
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

let preventionInstalled = false;
/** Tapping a Prevention & Health Screenings notification opens it in the hub that's open (or LifeHub). */
export function installPreventionTaps(): void {
  if (preventionInstalled || !isNativeApp()) return;
  preventionInstalled = true;
  void nativeListen("LocalNotifications", "localNotificationActionPerformed", (e: any) => {
    if (!e?.notification?.extra?.prevention) return;
    const hub = /^#\/(workhub|teacher-hub)/.test(window.location.hash) ? "workhub" : "lifehub";
    window.location.hash = `#/${hub}?go=pro&app=prevention`;
  });
}
