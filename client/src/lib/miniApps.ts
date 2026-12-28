// Mini apps in the app (shared/webPlugins.ts): their listings and pages from arisetodo.com, kept on this device so
// they work offline, and each one's own saved data (only it can read it back). Links to arisetodo.com/mini-apps/<id>
// (the public index, App Store guideline 4.7.4) open the mini app in the Plugin Store.
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { nativeCall, nativeListen } from "@/lib/nativeApp";
import { cleanMiniApp, MINI_LIMITS, type MiniApp } from "@shared/webPlugins";

const LIST_KEY = "arise-mini-apps";
const PAGE_KEY = (id: string) => `arise-mini-page:${id}`;
const DATA_KEY = (id: string) => `arise-mini:${id}`;
export const MINI_OPEN_EVENT = "arise-mini-open";
const PENDING = "arise-mini-pending";

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

let mem: { apps: MiniApp[]; at: number } | null = null;
const savedList = (): MiniApp[] => (mem?.apps ?? read<unknown[]>(LIST_KEY, []).map(cleanMiniApp).filter((a): a is MiniApp => !!a));

/** The mini apps, from the server (at most every 2 minutes), else the ones kept here. */
export function useMiniApps(): MiniApp[] {
  const [apps, setApps] = useState<MiniApp[]>(savedList);
  useEffect(() => {
    if (mem && Date.now() - mem.at < 120_000) { setApps(mem.apps); return; }
    let live = true;
    fetch(`${API_BASE}/api/mini-apps`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (!b) return;
      const list = (Array.isArray(b.apps) ? b.apps : []).map(cleanMiniApp).filter((a: MiniApp | null): a is MiniApp => !!a);
      mem = { apps: list, at: Date.now() }; write(LIST_KEY, list); if (live) setApps(list);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return apps;
}

/** A mini app's page: fresh from the server when online, else the copy kept from last time. */
export async function miniPage(app: MiniApp): Promise<string | null> {
  const kept = read<{ v: number; html: string } | null>(PAGE_KEY(app.id), null);
  try {
    const r = await fetch(`${API_BASE}/api/mini-apps/${encodeURIComponent(app.id)}/page`, { cache: "no-store" });
    if (r.ok) { const b = await r.json(); if (typeof b?.html === "string") { write(PAGE_KEY(app.id), { v: app.version, html: b.html }); return b.html; } }
  } catch { /* offline */ }
  return kept?.html ?? null;
}

/** A mini app's own saved data (only it reads it back). */
export function miniGet(id: string, key: string): unknown { return read<Record<string, unknown>>(DATA_KEY(id), {})[key] ?? null; }
export function miniSet(id: string, key: string, value: unknown): boolean {
  const all = { ...read<Record<string, unknown>>(DATA_KEY(id), {}), [key]: value };
  const text = JSON.stringify(all);
  return text.length <= MINI_LIMITS.data && write(DATA_KEY(id), all);
}

/** Opens a mini app from a link (arisetodo.com/mini-apps/<id>): the Plugin Store picks it up. */
export const miniIdFromUrl = (url: string) => /\/mini-apps\/([a-z0-9][a-z0-9-]{1,47})(?:[/?#]|$)/.exec(url)?.[1] ?? null;
export function takePendingMini(): string | null { try { const v = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return v; } catch { return null; } }
export function listenForMiniAppLinks(): void {
  const run = (url?: string) => {
    const id = url ? miniIdFromUrl(url) : null;
    if (!id) return;
    try { sessionStorage.setItem(PENDING, id); } catch { /* the event still opens it */ }
    window.dispatchEvent(new CustomEvent(MINI_OPEN_EVENT, { detail: id }));
    if (!/go=store/.test(location.hash)) location.hash = "#/lifehub?go=store";
  };
  nativeCall(/^App$/, "App", "getLaunchUrl").then((r: any) => run(r?.url)).catch(() => {});
  void nativeListen("App", "appUrlOpen", (e: any) => run(e?.url));
}
