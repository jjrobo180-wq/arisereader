// The phone's note of the "Add plugins" card on Home (components/AddPluginsCard.tsx, shared/addPluginsCard.ts).
import type { AddPluginsState } from "@shared/addPluginsCard";

const KEY = (userId: number | string) => `arise-add-plugins:${userId}`;
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const readAddPlugins = (userId: number | string): AddPluginsState | null => { try { return JSON.parse(localStorage.getItem(KEY(userId)) || "null"); } catch { return null; } };
export const writeAddPlugins = (userId: number | string, state: AddPluginsState) => { try { localStorage.setItem(KEY(userId), JSON.stringify(state)); } catch { /* not kept */ } };

/** Called when setup finishes: the card shows from today for 3 days. */
export function startAddPlugins(userId: number | string): void {
  if (!readAddPlugins(userId)) writeAddPlugins(userId, { from: todayStr() });
}
