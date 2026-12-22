// Signing in on arisereader.com as a teacher, staff member, admin or parent (the owner, Dec 22, 2026: "their new
// landing page for when they sign in will be arisetodo with the arisereader already downloaded … let them know in an
// in-between page that you're loading their hub — make the loading screen short but look legit").
//
// The website carries the sign-in over to arisetodo.com with a one-use code (server/adminHandoff.ts) and shows the
// loading screen on both sides (client/src/components/AdminDomainHandoff.tsx); the hub then adds the Arise Reader
// plugin (shared/pluginStore.ts, `${hub}-reader`) if it isn't there, and opens it. Students are never sent; the Reader iPhone apps
// stay in the Reader (they can't open arisetodo.com's web code: no live updates).
import { readerRole } from "./readerPlugin";

export type HandoffHub = "work" | "life";
type HubUser = { role?: string | null; isAdmin?: boolean | null } | null | undefined;

/** The hub a Reader account lands in: WorkHub for teachers, LifeHub for everyone else (as client/src/lib/hubs.ts). */
export const handoffHub = (user: HubUser): HandoffHub => (user?.role === "teacher" ? "work" : "life");
export const HUB_NAMES: Record<HandoffHub, string> = { work: "WorkHub", life: "LifeHub" };
/** The `to=` part of the handoff link, read back on arisetodo.com before the sign-in is redeemed. */
export const readHandoffHub = (hash: string): HandoffHub | null => (hash.match(/[?&]to=(work|life)(?:&|$)/)?.[1] as HandoffHub | undefined) ?? null;

/** The Reader plugin's id in a hub. */
export const readerPluginId = (hub: HandoffHub) => `${hub}-reader` as const;
/** Set by the arisetodo.com side of the handoff: the hub adds the Reader plugin when it opens. */
export const READER_HANDOFF_KEY = "arise-reader-handoff";
/** Remembered per account and hub once the Reader plugin was added, so taking it away afterwards is kept. */
export const readerAddedKey = (hub: HandoffHub, userId: number | string) => `arise-reader-added:${hub}:${userId}`;

/**
 * Should the hub add the Reader plugin now? Only for a Reader account (staff or parent), only if it isn't there, and
 * then once per account and hub, or again each time they arrive from arisereader.com (they came for the Reader).
 */
export function shouldAddReader(o: { user: HubUser; installed: boolean; addedBefore: boolean; fromReader: boolean }): boolean {
  if (readerRole(o.user) === "none" || o.installed) return false;
  return o.fromReader || !o.addedBefore;
}

/** Arriving from arisereader.com, the hub opens the Reader plugin for a Reader account (staff or parent). */
export const opensReader = (user: HubUser) => readerRole(user) !== "none";

/** The loading screen's three steps, and how far along each side of the handoff starts and ends. */
export function handoffSteps(hub: HandoffHub): string[] {
  return ["Signing you in", "Adding Arise Reader", `Opening Arise Reader in your ${HUB_NAMES[hub]}`];
}
export const HANDOFF_STAGES = {
  /** arisereader.com: signed in, carrying the sign-in over. */
  reader: { from: 8, to: 62, step: 1, minMs: 500 },
  /** arisetodo.com: redeeming the code, then into the hub. */
  todo: { from: 62, to: 100, step: 2, minMs: 350 },
} as const;
