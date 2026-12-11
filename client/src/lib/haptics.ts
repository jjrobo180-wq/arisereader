// Haptic feedback for the iPhone apps, through Capacitor's Haptics plugin (the Taptic Engine). Nothing happens
// on the website or in an app built without the plugin, and nothing ever throws. The same on/off switch as the
// interactive looks' touch setting (components/look-os/feel.ts, "arise-play-haptics"), so one switch turns
// every tap off.
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";

export type HapticKind = "selection" | "light" | "medium" | "heavy" | "success" | "warning" | "error";

const OFF_KEY = "arise-play-haptics";
let last = 0;

export function hapticsOn(): boolean {
  try { if (localStorage.getItem(OFF_KEY) === "0") return false; } catch { /* on */ }
  try { return isNativeApp() && hasNativePlugin(/haptics/i); } catch { return false; }
}

/** One tap you can feel. "selection" for moving between tabs and options, "light"/"medium"/"heavy" for bumps,
 *  "success", "warning" and "error" for how something turned out. */
export function haptic(kind: HapticKind = "light"): void {
  if (!hapticsOn()) return;
  const now = Date.now();
  // The Taptic Engine can't keep up with more, and one tap can reach this twice (a task's own handler and the
  // hub's listener in lib/appFeel.ts): the first one wins.
  if (now - last < 70) return;
  last = now;
  try {
    const call = kind === "selection" ? nativeCall(/haptics/i, "Haptics", "impact", { style: "LIGHT" })
      : kind === "success" || kind === "warning" || kind === "error" ? nativeCall(/haptics/i, "Haptics", "notification", { type: kind.toUpperCase() })
      : nativeCall(/haptics/i, "Haptics", "impact", { style: kind.toUpperCase() });
    void Promise.resolve(call).catch(() => {});
  } catch { /* no haptics here */ }
}
