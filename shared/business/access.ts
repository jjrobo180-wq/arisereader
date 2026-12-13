// Arise Business Hub (Dec 12, 2026): who can open what. Every project, doc, wiki page and file is its own row
// (biz_objects), and this decides one person's access to one of them. The server runs it on every read and write.
//
//   none < view < comment < edit < full
//   full = edit, plus share it, change who can see it, and move it to the trash.
//
// Where access comes from, highest wins:
//  - The owner and admins: full on everything. Whoever made it: full.
//  - "See every project" (projects.seeAll): at least view on everything.
//  - Everyone in the company (not guests): the item's general access ("Everyone at <company>"), which an item
//    takes from the item it's inside unless it sets its own. "none" makes it private.
//  - Shares: to a person, to a team they're on, inherited from the items it's inside. Expired shares count for nothing.
//  - A guest gets only what is shared with them (never general access, never "see every project").
import { permsOf, type BizActor } from "./roles";

export const LEVELS = ["none", "view", "comment", "edit", "full"] as const;
export type BizLevel = (typeof LEVELS)[number];
/** What a share or general access can give (full is only for owners, admins and the maker). */
export const SHARE_LEVELS = ["view", "comment", "edit"] as const;
export type BizShareLevel = (typeof SHARE_LEVELS)[number];
export type BizGeneral = "none" | BizShareLevel;
export const isShareLevel = (v: unknown): v is BizShareLevel => typeof v === "string" && (SHARE_LEVELS as readonly string[]).includes(v);
export const isGeneral = (v: unknown): v is BizGeneral => v === "none" || isShareLevel(v);
export const rank = (l: BizLevel) => LEVELS.indexOf(l);
export const atLeast = (have: BizLevel, need: BizLevel) => rank(have) >= rank(need);
const best = (a: BizLevel, b: BizLevel): BizLevel => (rank(a) >= rank(b) ? a : b);

export const LEVEL_LABEL: Record<BizLevel, string> = { none: "No access", view: "Can view", comment: "Can comment", edit: "Can edit", full: "Full access" };

/** The parts of an item that decide access. `general: null` means "the same as the item it's inside". */
export type AccessItem = { id: string; parent_id: string | null; created_by: number; general: BizGeneral | null };
export type AccessShare = { object_id: string; to_kind: "user" | "team" | "link"; to_user: number | null; to_team: string | null; level: BizShareLevel; expires_at: string | null };

/** The item and the items it's inside, nearest first (stops at a loop or a missing parent). */
export function chainOf(id: string, byId: Map<string, AccessItem>, max = 32): AccessItem[] {
  const out: AccessItem[] = [];
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id) && out.length < max) { out.push(cur); seen.add(cur.id); cur = cur.parent_id ? byId.get(cur.parent_id) : undefined; }
  return out;
}

/** The general access in force for an item: its own, or the nearest one above it; "edit" at the top by default. */
export function generalOf(chain: AccessItem[]): BizGeneral {
  for (const it of chain) if (it.general) return it.general;
  return "edit";
}

/** One person's access to one item. */
export function accessTo(a: BizActor | null | undefined, chain: AccessItem[], shares: AccessShare[], teamIds: string[], now: number): BizLevel {
  if (!a || (a.status !== undefined && a.status !== "active") || !chain.length) return "none";
  if (a.role === "owner" || a.role === "admin") return "full";
  if (chain[0].created_by === a.userId) return "full";
  const guest = a.role === "guest";
  let level: BizLevel = "none";
  if (!guest) {
    if (permsOf(a).has("projects.seeAll")) level = "view";
    level = best(level, generalOf(chain));
  }
  const ids = new Set(chain.map((c) => c.id));
  const teams = new Set(teamIds);
  for (const s of shares) {
    if (!ids.has(s.object_id) || !isShareLevel(s.level)) continue;
    if (s.expires_at && Date.parse(s.expires_at) <= now) continue;
    const mine = (s.to_kind === "user" && s.to_user === a.userId) || (s.to_kind === "team" && !guest && !!s.to_team && teams.has(s.to_team));
    if (mine) level = best(level, s.level);
  }
  return level;
}

/** What someone at `level` may share an item at: never more than they have (full shares up to edit). */
export function canShareAt(level: BizLevel, give: BizShareLevel): boolean {
  if (level === "full") return true;
  return level === "edit" && rank(give) <= rank("edit");
}
