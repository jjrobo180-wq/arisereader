// The Plugin Store's layout from the server (shared/storeLayout.ts): the top card, the Discover rows and the pinned
// Plugin Maker plugins, as the admin last saved them. Kept on this device so the store looks the same offline, and
// checked again each time the store opens (at most every 2 minutes).
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { cleanStoreLayout, type StoreLayout } from "@shared/storeLayout";

const KEY = "arise-store-layout";
let mem: { layout: StoreLayout; at: number } | null = null;
const listeners = new Set<(l: StoreLayout) => void>();

function saved(): StoreLayout {
  if (mem) return mem.layout;
  try { return cleanStoreLayout(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { return {}; }
}
function keep(layout: StoreLayout) {
  mem = { layout, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* full: the last one still shows */ }
  listeners.forEach((f) => f(layout));
}

/** Fetches the layout now (or within 2 minutes of the last fetch, the kept one). */
export async function refreshStoreLayout(force = false): Promise<StoreLayout> {
  if (!force && mem && Date.now() - mem.at < 120_000) return mem.layout;
  try {
    const r = await fetch(`${API_BASE}/api/store/layout`, { cache: "no-store" });
    if (r.ok) { const layout = cleanStoreLayout((await r.json())?.layout); keep(layout); return layout; }
  } catch { /* offline: the kept one */ }
  return saved();
}

/** Saves a new layout for everyone (the admin only). */
export async function saveStoreLayout(token: string, layout: StoreLayout): Promise<StoreLayout> {
  const r = await fetch(`${API_BASE}/api/store/layout`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ layout }) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.message || "The store layout couldn't be saved. Try again.");
  const l = cleanStoreLayout(b.layout); keep(l); return l;
}

export function useStoreLayout(): StoreLayout {
  const [layout, setLayout] = useState<StoreLayout>(saved);
  useEffect(() => { listeners.add(setLayout); void refreshStoreLayout(true); return () => { listeners.delete(setLayout); }; }, []);
  return layout;
}
