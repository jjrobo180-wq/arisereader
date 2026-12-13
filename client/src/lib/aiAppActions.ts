// Arise Intelligence acting inside a premium plugin (Potty Training and every pro-… / notes-… app): the app's saved
// data is read, changed by shared/appActions.ts, and saved back exactly the way the app saves it. An open copy of
// the app reloads its data at once (APP_DATA_CHANGED, heard by lib/cloudDocs.ts useAppData), and a Potty reminder
// is handed to the phone so it rings even with Potty Training closed.
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp } from "@/lib/nativeApp";
import { premiumAppOf, runAppAct, type AppAct } from "@shared/appActions";
import { pluginsFor } from "@shared/pluginStore";
import { clockOf } from "@shared/pro/potty/model";
import { showRunningTimer, syncPottyTimer, turnOnPhone } from "@/lib/pottyPush";
import { APP_DATA_CHANGED } from "@/lib/cloudDocs";


async function call(token: string | null, path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message || "That app couldn't be reached. Try again.");
  return body;
}
const announce = (app: string) => { try { window.dispatchEvent(new CustomEvent(APP_DATA_CHANGED, { detail: { app } })); } catch { /* fine */ } };

/** The Potty reminder on the phone: rings with the app closed (iPhone app or web push), like the app's own timer. */
async function pottyToPhone(token: string | null, saved: any, timer: { kid: string; endAt: number; minutes: number } | null, kidName: string): Promise<any> {
  let data = saved;
  if (timer && !data?.notify && isNativeApp()) {
    // The Potty app turns phone notifications on when a reminder starts in the iPhone app; so does this.
    const p = await turnOnPhone(token).catch(() => "off");
    if (p === "on") { data = { ...data, notify: true }; await call(token, "/api/app-data/pro-potty", { method: "PUT", body: JSON.stringify({ data }) }).catch(() => {}); }
  }
  if (data?.notify || isNativeApp()) {
    await syncPottyTimer(token, timer, kidName).catch(() => false);
    if (timer) void showRunningTimer(kidName, clockOf(timer.endAt));
  }
  return data;
}

export type AppActDone = { ok: true; label: string; undo: () => Promise<void> } | { ok: false; why: string };

/** Runs one AI action in a premium plugin and saves it. */
export async function runAiAppAct(token: string | null, act: AppAct, appName = ""): Promise<AppActDone> {
  if (!token) return { ok: false, why: "Sign in so I can change your apps." };
  let before: unknown = null;
  try { before = (await call(token, `/api/app-data/${act.app}`)).data ?? null; }
  catch (e: any) { return { ok: false, why: e?.message || "That app couldn't be reached." }; }
  const r = runAppAct(act.app, before, act, Date.now(), appName);
  if (!r.ok) return r;
  try { await call(token, `/api/app-data/${act.app}`, { method: "PUT", body: JSON.stringify({ data: r.data }) }); }
  catch (e: any) { return { ok: false, why: e?.message || "That couldn't be saved. Try again." }; }
  if (r.potty) await pottyToPhone(token, r.data, r.potty.timer, r.potty.kidName).catch(() => {});
  announce(act.app);
  return {
    ok: true, label: r.label,
    undo: async () => {
      await call(token, `/api/app-data/${act.app}`, { method: "PUT", body: JSON.stringify({ data: before }) }).catch(() => {});
      if (r.potty) { const t = (before as any)?.timer ?? null; await syncPottyTimer(token, t && t.endAt > Date.now() ? t : null, r.potty.kidName).catch(() => false); }
      announce(act.app);
    },
  };
}

/** The premium plugins ("pro-potty"…) among the plugins they've added in this hub, from the Plugin Store. */
export function premiumAppsOn(info: { gallery: { id: string; installed: boolean }[] } | undefined, hub: "life" | "family" | "work"): string[] {
  if (!info?.gallery?.length) return [];
  const on = new Set(info.gallery.filter((g) => g.installed).map((g) => g.id));
  const out = new Set<string>();
  for (const p of pluginsFor(hub === "work" ? "work" : "life", { teacher: true, arise: true }) as any[]) {
    const app = on.has(p.id) ? premiumAppOf(p) : "";
    if (app) out.add(app);
  }
  return [...out].slice(0, 80);
}
