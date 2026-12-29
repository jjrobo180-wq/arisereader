// Where new users stop (shared/userSteps.ts): the app tells the server the first time this account reaches a step,
// once per account on this phone (and "open" once a day, with the phone's own date). Quiet: it never shows anything
// or holds anything up, and a step that couldn't be sent is tried again the next time.
import type { AppStep } from "@shared/userSteps";
import { API_BASE, apiAuthToken } from "@/lib/queryClient";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const KEY = (userId: number | string, step: AppStep) => `arise-step:${userId}:${step}`;

/** Notes a step for this account (once; "open" once a day). Without its id, the sign-in stands for the account. */
export function trackStep(userId: number | string | null | undefined, step: AppStep): void {
  const token = apiAuthToken();
  if (!token) return;
  if (userId == null || userId === "") userId = `t${token.slice(-12)}`;
  const day = today();
  const mark = step === "open" ? day : "1";
  try { if (localStorage.getItem(KEY(userId, step)) === mark) return; } catch { /* send it anyway */ }
  void fetch(`${API_BASE}/api/me/step`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ step, ...(step === "open" ? { day } : {}) }), keepalive: true,
  }).then((r) => { if (r.ok) { try { localStorage.setItem(KEY(userId, step), mark); } catch { /* sent again next time */ } } }).catch(() => { /* next time */ });
}
