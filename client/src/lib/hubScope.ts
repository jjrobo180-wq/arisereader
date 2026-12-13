// Which sub hub is open (shared/subHubScope.ts), from the address: #/hub/<id> of a hub that is a sub hub.
// Read from the address so a page that is opening never sees the hub that was open before it.
import { subHubOf } from "@shared/subHubScope";

const subHubs = new Set<string>();
/** HubSpacePage says which of the hubs it opens are sub hubs (before anything inside them asks). */
export const markSubHub = (id: string, isSub: boolean) => { if (isSub) subHubs.add(id); else subHubs.delete(id); };

export function openSubHub(): string | null {
  if (typeof window === "undefined") return null;
  const m = /^#\/hub\/([a-z0-9]+)/.exec(window.location.hash || "");
  const id = subHubOf(m?.[1]);
  return id && subHubs.has(id) ? id : null;
}

/** `path` with ?sub=<id> (or &sub=) added when a sub hub is open. */
export function withSubHub(path: string, sub = openSubHub()): string {
  if (!sub) return path;
  return `${path}${path.includes("?") ? "&" : "?"}sub=${sub}`;
}
