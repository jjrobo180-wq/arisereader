// "A new version is ready": shown in the Todo Super App iPhone app when the App Store has a newer version than the one
// running (shared/appUpdate.ts, server/appMessages.ts). It sends people to the App Store; the app never downloads code
// itself (App Review 2.5.2). Checked on start and when the app comes back, at most every six hours. "Later" waits three
// days for that version; a version the admin marked as a must-update has no "Later".
import { useCallback, useEffect, useState } from "react";
import { NativeSheet } from "@/components/NativeSheet";
import { API_BASE } from "@/lib/queryClient";
import { hasNativePlugin, isNativeApp, nativeCall, nativeFlavor, openOutside } from "@/lib/nativeApp";
import { UPDATE_CHECK_MS, UPDATE_LATER_MS, updateDecision, type UpdateInfo } from "@shared/appUpdate";

const LATER_KEY = "arise-update-later";
const CHECKED_KEY = "arise-update-checked";

const readLater = (): { version: string; until: number } | null => { try { const v = JSON.parse(localStorage.getItem(LATER_KEY) || "null"); return v && typeof v.version === "string" ? v : null; } catch { return null; } };

export default function UpdatePrompt() {
  const [shown, setShown] = useState<{ info: UpdateInfo; required: boolean } | null>(null);

  const check = useCallback(async (force = false) => {
    if (!isNativeApp() || nativeFlavor() !== "todo" || !hasNativePlugin(/^App$/)) return;
    try {
      const last = Number(localStorage.getItem(CHECKED_KEY) || 0);
      if (!force && Date.now() - last < UPDATE_CHECK_MS) return;
      localStorage.setItem(CHECKED_KEY, String(Date.now()));
      const mine = String((await nativeCall(/^App$/, "App", "getInfo"))?.version || "");
      const r = await fetch(`${API_BASE}/api/app-update/todo`, { cache: "no-store" });
      const info = (await r.json())?.update as UpdateInfo | null;
      const d = updateDecision(info, mine, readLater());
      if (d !== "none" && info) setShown({ info, required: d === "required" });
    } catch { /* no pop-up when the phone is offline or the app can't say its version */ }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void check(true), 4000); // after the app has opened
    const back = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [check]);

  if (!shown) return null;
  const later = () => { try { localStorage.setItem(LATER_KEY, JSON.stringify({ version: shown.info.version, until: Date.now() + UPDATE_LATER_MS })); } catch { /* asked again next time */ } setShown(null); };
  const update = () => { openOutside(shown.info.url); if (!shown.required) setShown(null); };
  return (
    <NativeSheet title="Update available" onClose={shown.required ? undefined : later} cancelLabel={shown.required ? "" : "Later"} doneLabel="" zClass="z-[900]" testId="update-prompt">
      <div className="space-y-4 px-5 py-6 text-center">
        <img src="/app-icons/todo-1024.png" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-md" />
        <div className="space-y-1">
          <p className="text-xl font-bold text-slate-900">Version {shown.info.version} is ready</p>
          <p className="text-[15px] text-slate-500">{shown.required ? "This version of Todo Super App needs an update to keep working well." : "Get the newest Todo Super App from the App Store."}</p>
        </div>
        {shown.info.message && <p className="rounded-2xl bg-slate-100 px-4 py-3 text-left text-[15px] text-slate-700">{shown.info.message}</p>}
        <button type="button" onClick={update} className="h-12 w-full rounded-2xl bg-[#007aff] text-[17px] font-semibold text-white active:opacity-80" data-testid="update-now">Update</button>
        {!shown.required && <button type="button" onClick={later} className="h-11 w-full rounded-2xl text-[17px] font-medium text-[#007aff] active:opacity-60">Not now</button>}
      </div>
    </NativeSheet>
  );
}
