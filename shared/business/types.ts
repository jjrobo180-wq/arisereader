// Arise Business Hub (Dec 12, 2026): a company's workspace, its people, teams and invites.
//
// Unlike LifeHub, FamilyHub and WorkHub (each one saved as a single file), a business is kept row by row in
// its own tables (migrations/business_suite.sql), so fifty people can work at once without overwriting each
// other, and a guest can be handed one project without seeing the rest. The server checks every read and
// write with shared/business/roles.ts.
//
// Who gets it: only people who signed up as a business (the sign-up's "For my business" choice makes their
// workspace) and the people they invite. Personal accounts don't see the hub (the owner, Dec 12, 2026).
import { BIZ_ROLES, cleanPermEdits, isBizRole, type BizPerm, type BizPermEdits, type BizRole } from "./roles";

export const BIZ_ACCENT = "#2f5bea";
/** Workspaces one person can own (someone who signed up as a business can start a second company). */
export const BIZ_MAX_OWNED = 5;
export const BIZ_MAX_MEMBERS = 500;
export const BIZ_MAX_TEAMS = 100;
export const BIZ_MAX_OPEN_INVITES = 200;
/** An emailed invite works once; a link works for many people until it runs out. */
export const BIZ_EMAIL_INVITE_DAYS = 14;
export const BIZ_LINK_INVITE_DAYS = 7;
export const BIZ_LINK_MAX_USES = 100;

export const BIZ_COLORS = ["#2f5bea", "#0f766e", "#7c3aed", "#db2777", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#475569", "#111827"] as const;

export type BizWorkspaceRow = { id: string; name: string; color: string; owner_id: number; created_at: string; settings: Record<string, unknown> };
export type BizMemberStatus = "active" | "removed";
export type BizMemberRow = {
  workspace_id: string; user_id: number; role: BizRole; perms: BizPermEdits; title: string;
  status: BizMemberStatus; joined_at: string; invited_by: number | null;
};
export type BizInviteRow = {
  id: string; workspace_id: string; email: string | null; role: BizRole; team_ids: string[];
  created_by: number; created_at: string; expires_at: string; max_uses: number; uses: number; revoked: boolean;
  /** A guest invited to one item (shared/business/items.ts): joining shares it with them at this level. */
  object_id?: string | null; share_level?: "view" | "comment" | "edit" | null;
};
export type BizTeamRow = { id: string; workspace_id: string; name: string; color: string; created_at: string };
export type BizTeamMemberRow = { team_id: string; workspace_id: string; user_id: number; lead: boolean };

/** The workspaces I'm in, for the hub switcher. */
export type BizMine = { id: string; name: string; color: string; role: BizRole };
export type BizMe = { workspaces: BizMine[]; canStart: boolean };

export type BizPerson = { userId: number; name: string; email?: string | null; role: BizRole; title: string; perms: BizPermEdits; joinedAt: string; teams: string[] };
export type BizTeamView = { id: string; name: string; color: string; members: { userId: number; lead: boolean }[] };
export type BizInviteView = { code: string; email: string | null; role: BizRole; teamIds: string[]; expiresAt: string; uses: number; maxUses: number; link: boolean; by: number };
export type BizWorkspaceView = {
  id: string; name: string; color: string; ownerId: number; createdAt: string;
  me: { userId: number; role: BizRole; perms: BizPerm[]; title: string };
  people: BizPerson[]; teams: BizTeamView[];
  /** Only for people who can invite. */ invites: BizInviteView[];
};
/** What someone holding an invite code is shown before joining. */
export type BizInvitePreview = { code: string; workspace: { id: string; name: string; color: string }; role: BizRole; from: string; already: boolean; item?: { title: string; kind: string } | null };

// --- cleaning what comes in ---

const squash = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export const cleanBizName = (v: unknown): string => squash(v, 60);
export const cleanTeamName = (v: unknown): string => squash(v, 40);
export const cleanTitle = (v: unknown): string => squash(v, 60);
export const cleanBizColor = (v: unknown): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : BIZ_ACCENT);
export const cleanInviteEmail = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s.length <= 160 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s) ? s : null;
};

// Ids are made on the server; codes leave out letters that look alike (0/O, 1/I/L).
const ID_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const pick = (chars: string, n: number, rand: (n: number) => number) => Array.from({ length: n }, () => chars[rand(chars.length)]).join("");
const mathRand = (n: number) => Math.floor(Math.random() * n);
/** "w" + 13 characters for a workspace, "t" for a team. */
export const makeBizId = (kind: "w" | "t", rand: (n: number) => number = mathRand) => kind + pick(ID_CHARS, 13, rand);
export const isBizId = (v: unknown, kind?: "w" | "t"): v is string => typeof v === "string" && /^[wt][a-z2-9]{13}$/.test(v) && (!kind || v[0] === kind);
/** 10 characters: about 50 bits, and wrong guesses are limited on the server. */
export const makeInviteCode = (rand: (n: number) => number = mathRand) => pick(CODE_CHARS, 10, rand);
export const cleanInviteCode = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim().toUpperCase().replace(/[\s-]/g, "") : "";
  return /^[A-HJ-NP-Z2-9]{10}$/.test(s) ? s : null;
};

export function cleanMemberRow(v: any): BizMemberRow | null {
  if (!v || typeof v !== "object" || !isBizId(v.workspace_id, "w") || !Number.isSafeInteger(Number(v.user_id)) || !isBizRole(v.role)) return null;
  return {
    workspace_id: v.workspace_id, user_id: Number(v.user_id), role: v.role, perms: cleanPermEdits(v.perms), title: cleanTitle(v.title),
    status: v.status === "removed" ? "removed" : "active", joined_at: String(v.joined_at || ""), invited_by: v.invited_by == null ? null : Number(v.invited_by),
  };
}

/** Is this invite still good at `now`? */
export const inviteOpen = (i: Pick<BizInviteRow, "revoked" | "expires_at" | "uses" | "max_uses">, now: number) =>
  !i.revoked && i.uses < i.max_uses && Date.parse(i.expires_at) > now;

/** Where an invite opens: the Business Hub, which asks to join. */
export const inviteLink = (origin: string, code: string) => `${origin.replace(/\/+$/, "")}/app#/businesshub?join=${code}`;

export { BIZ_ROLES };
