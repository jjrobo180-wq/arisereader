// Night Clock's alarm on the phone and its chime (Dec 31, 2026), shared by the scenic Standby page and the Night
// Clock plugin (components/night/NightClockApp.tsx).
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import type { NightAlarm } from "@shared/nightAlarm";

/** One soft chime; louder each time while the alarm rings. */
export function chime(volume: number) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext; const ctx = new Ctx();
    [523.25, 659.25, 783.99].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = f;
      const t0 = ctx.currentTime + i * 0.18; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(volume, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 1.7); });
    window.setTimeout(() => void ctx.close(), 2600);
  } catch { /* no sound here */ }
}
/** The alarm on the phone: one repeating notification for each day it rings (ids 980000 to 980006). */
export async function scheduleAlarm(a: NightAlarm) {
  if (!isNativeApp()) return;
  const call = (m: string, o?: unknown) => nativeCall(/localnotif/i, "LocalNotifications", m, o).catch(() => {});
  await call("cancel", { notifications: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ id: 980_000 + d })) });
  if (!a.on) return;
  const [hour, minute] = a.time.split(":").map(Number);
  await call("schedule", { notifications: a.days.map((d) => ({ id: 980_000 + d, title: "Good morning", body: "Your Night Clock alarm.", schedule: { on: { weekday: d + 1, hour, minute }, allowWhileIdle: true }, extra: { url: "/#/pro?app=nightclock" } })) });
}
