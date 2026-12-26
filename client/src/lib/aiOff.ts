// AI off in the app (shared/aiOff.ts): the account's switch, remembered on this device so screens know right away,
// and loaded from the server so it's the same on every phone and computer. Every screen that offers the AI reads
// useAiOff() and hides it. If something still asks the AI, the server refuses and a short note says why.
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { AI_OFF, AI_OFF_MESSAGE } from "@shared/aiOff";

const KEY = "arise-ai-off";
export const AI_OFF_EVENT = "arise:ai-off";
/** A short note for the hub's toast (components/AutomationsHost.tsx shows it). */
export const HUB_TOAST_EVENT = "arise:hub-toast";
export const hubToast = (text: string) => window.dispatchEvent(new CustomEvent(HUB_TOAST_EVENT, { detail: { text } }));

export function aiOffNow(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
function remember(off: boolean) {
  try { localStorage.setItem(KEY, off ? "1" : "0"); } catch { /* this device only forgets it */ }
  window.dispatchEvent(new CustomEvent(AI_OFF_EVENT, { detail: { off } }));
}

let loaded = false;
/** Whether the AI is switched off for this account. */
export function useAiOff(): boolean {
  const { token } = useAuth();
  const [off, setOff] = useState(aiOffNow);
  useEffect(() => {
    const on = (e: Event) => setOff(!!(e as CustomEvent).detail?.off);
    window.addEventListener(AI_OFF_EVENT, on);
    return () => window.removeEventListener(AI_OFF_EVENT, on);
  }, []);
  useEffect(() => {
    if (!token || loaded) return;
    loaded = true;
    watchAiOff();
    fetch(`${API_BASE}/api/ai-off`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && typeof d.off === "boolean" && d.off !== aiOffNow()) remember(d.off); })
      .catch(() => { loaded = false; });
  }, [token]);
  return off;
}

/** Switches the AI off or on for the account. False when it couldn't be saved. */
export async function setAiOff(off: boolean, token: string | null | undefined): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}/api/ai-off`, { method: "PUT", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ off }) });
    if (!r.ok) return false;
    remember(off);
    return true;
  } catch { return false; }
}

/** When the server refuses the AI because it's off (a screen that didn't hide it), a note says why. Installed once. */
let watching = false;
function watchAiOff() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const real = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const res = await real(...args);
    if (res.status === 403) res.clone().json().then((d: any) => { if (d?.code === AI_OFF) { remember(true); hubToast(AI_OFF_MESSAGE); } }).catch(() => {});
    return res;
  };
}
